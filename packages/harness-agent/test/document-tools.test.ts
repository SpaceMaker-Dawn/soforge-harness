import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL } from '@soforge/harness-tool'
import { AgentRegistry } from '../src/registry.ts'
import { scriptPreset, storyboardPreset } from '../src/identity.ts'
import {
  payloadTextOf,
  validateInput,
} from '../src/executor.ts'
import { capabilitySurfaceOf } from '../src/loop.ts'
import { AgentError, type AgentGateway, type AgentRunRecord, type AgentToolCallToken } from '../src/preset.ts'
import { schedulerOf } from './run-runtime.ts'
import {
  RUN_DOCUMENTS_MAX_COUNT,
  RUN_DOCUMENT_MAX_CHARS,
  documentsManifestOf,
  normalizeRunDocuments,
} from '../src/documents.ts'
import {
  READ_DOCUMENT_DEFAULT_LIMIT,
  READ_DOCUMENT_MAX_LIMIT,
  READ_DOCUMENT_TOOL_ID,
  isReadDocumentInput,
  readDocumentSlice,
  type ReadDocumentRequest,
} from '../src/tools/document-tools.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'
import { REPORT_LONG_TASK_UNIT_TOOL_ID } from '../src/tools/long-task-tools.ts'

/**
 * 1133：小说文档附件的运行时闭环。
 *
 * 三组断言：
 * - 归一化与分页读取（纯函数）：上限、回落命名、CRLF 归一、offset/limit 夹取与越界提示；
 * - 能力面与载荷口径：仅带文档时暴露 read_document，文档文本计入载荷/预算但不直塞模型输入；
 * - 剧本统筹长任务仿真：带多章节文档提交计划后不提前收口，逐单元 read_document + report_unit，
 *   零调用轮才终态；每轮 token 带归一化文档，首轮输入只给清单不给全文。
 */

const USER = 'user-1'
const allowPolicy = { assertCanRun() {} }

function loopGateway(replies: readonly string[]) {
  const calls = {
    llm: 0,
    tools: [] as string[],
    args: [] as Record<string, unknown>[],
    tokens: [] as AgentToolCallToken[],
    contents: [] as string[],
  }
  const requests: Array<Array<{ role: string; content: string }>> = []
  let sequence = 0
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText(messages, signal) {
      calls.llm += 1
      requests.push(messages.map((message) => ({ role: message.role, content: message.content })))
      if (signal.aborted) throw new Error('Aborted')
      return { text: replies[calls.llm - 1] ?? '{"calls":[]}' }
    },
    async invokeSkill() {
      const runId = `skill-${++sequence}`
      return { runId, wait: async () => ({ status: 'succeeded', images: [] }) }
    },
    async callTool(name, args, token) {
      calls.tools.push(name)
      calls.args.push(args as Record<string, unknown>)
      calls.tokens.push(token)
      const runId = `tool-${++sequence}`
      if (name === READ_DOCUMENT_TOOL_ID) {
        const content = readDocumentSlice(token.documents ?? [], args as ReadDocumentRequest)
        calls.contents.push(content)
        return { runId, wait: async () => ({ status: 'succeeded', images: [], content }) }
      }
      return { runId, wait: async () => ({ status: 'succeeded', images: [] }) }
    },
    async readArtifact() {
      return { bytes: new Uint8Array([1]), mimeType: 'image/png' }
    },
    async persistRun(_record: Pick<AgentRunRecord, 'snapshot' | 'userId' | 'input'>) {},
    async persistStep() {},
    audit() {},
  }
  return { gateway, calls, requests }
}

async function settled(executor: ReturnType<typeof schedulerOf>, agentRunId: string) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const snapshot = executor.get(USER, agentRunId)
    if (snapshot.status !== 'queued' && snapshot.status !== 'running') return snapshot
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('run did not settle')
}

function fanwenText(length: number): string {
  return Array.from({ length }, (_, index) => String.fromCharCode(0x4e00 + (index % 500))).join('')
}

test('1133 文档归一化：非法条目丢弃、CRLF 归一、回落命名、名称与正文上限、清单不含正文', () => {
  assert.deepEqual(normalizeRunDocuments(undefined), [])
  assert.deepEqual(normalizeRunDocuments('not-array'), [])
  assert.deepEqual(normalizeRunDocuments({ name: 'a', text: 'x' }), [])

  assert.deepEqual(
    normalizeRunDocuments([
      null,
      'text',
      [],
      { name: 'no-text' },
      { name: 'blank', text: ' \r\n\t ' },
      { name: '  chapter1.txt  ', text: '第一行\r\n第二行\r第三行' },
      { text: '\t正文' },
    ]),
    [
      { name: 'chapter1.txt', text: '第一行\n第二行\n第三行' },
      { name: '文档 2', text: '\t正文' },
    ],
  )

  const many = Array.from({ length: 10 }, (_, index) => ({ name: `d${index}.txt`, text: `正文${index}` }))
  const clipped = normalizeRunDocuments(many)
  assert.equal(clipped.length, RUN_DOCUMENTS_MAX_COUNT)
  assert.deepEqual(clipped.map((doc) => doc.name), many.slice(0, RUN_DOCUMENTS_MAX_COUNT).map((doc) => doc.name))

  const longName = normalizeRunDocuments([{ name: `${'x'.repeat(250)}.txt`, text: '正文' }])
  assert.equal(longName[0]?.name.length, 200)

  const longText = normalizeRunDocuments([{ name: 'big.txt', text: '字'.repeat(RUN_DOCUMENT_MAX_CHARS + 50) }])
  assert.equal(longText[0]?.text.length, RUN_DOCUMENT_MAX_CHARS)

  const manifest = documentsManifestOf([{ name: 'novel.txt', text: '一二三四五' }])
  assert.deepEqual(manifest, [{ name: 'novel.txt', chars: 5 }])
  assert.equal(Object.prototype.hasOwnProperty.call(manifest[0], 'text'), false)
})

test('1133 read_document 入参校验：缺省 offset/limit 合法，负值/小数/空名/错型拒绝', () => {
  assert.equal(isReadDocumentInput({ name: 'novel.txt' }), true)
  assert.equal(isReadDocumentInput({ name: 'novel.txt', offset: 0, limit: 3000 }), true)
  assert.equal(isReadDocumentInput({ name: '  novel.txt  ' }), true)

  const invalid: unknown[] = [
    null,
    undefined,
    'novel.txt',
    [],
    {},
    { name: '' },
    { name: '   ' },
    { name: 1 },
    { name: 'novel.txt', offset: -1 },
    { name: 'novel.txt', offset: 1.5 },
    { name: 'novel.txt', offset: '0' },
    { name: 'novel.txt', limit: 0 },
    { name: 'novel.txt', limit: -5 },
    { name: 'novel.txt', limit: 2.5 },
    { name: 'novel.txt', limit: '3000' },
  ]
  for (const value of invalid) {
    assert.equal(isReadDocumentInput(value), false, `应拒绝 ${JSON.stringify(value)}`)
  }
})

test('1133 read_document 分页：默认 3000 字一页、limit 上限夹取、拼回全文、越界提示与未知名拒绝', () => {
  const text = fanwenText(7000)
  const documents = [{ name: 'novel.txt', text }]
  const bodyOf = (page: string) => {
    const newline = page.indexOf('\n')
    return page.slice(newline + 1).replace(/\n（已到文末）$/, '')
  }

  // 缺省 offset=0 / limit=3000
  const first = readDocumentSlice(documents, { name: 'novel.txt' })
  assert.equal(first.split('\n')[0], '文档 novel.txt（第 1-3000 字 / 共 7000 字）')
  assert.equal(first.includes('已到文末'), false)
  assert.equal(bodyOf(first), text.slice(0, 3000))

  // 超上限 limit=5000 被夹到 3000
  const second = readDocumentSlice(documents, { name: 'novel.txt', offset: 3000, limit: 5000 })
  assert.equal(second.split('\n')[0], '文档 novel.txt（第 3001-6000 字 / 共 7000 字）')
  assert.equal(second.includes('已到文末'), false)
  assert.equal(bodyOf(second), text.slice(3000, 6000))
  assert.equal(READ_DOCUMENT_MAX_LIMIT, 3000)
  assert.equal(READ_DOCUMENT_DEFAULT_LIMIT, 3000)

  const last = readDocumentSlice(documents, { name: 'novel.txt', offset: 6000, limit: 3000 })
  assert.equal(last.split('\n')[0], '文档 novel.txt（第 6001-7000 字 / 共 7000 字）')
  assert.ok(last.endsWith('\n（已到文末）'))
  assert.equal(bodyOf(last), text.slice(6000))
  assert.equal(bodyOf(first) + bodyOf(second) + bodyOf(last), text)

  // offset 正好等于总字数 / 超出总字数：返回提示而不抛错
  const atEnd = readDocumentSlice(documents, { name: 'novel.txt', offset: 7000 })
  assert.match(atEnd, /文档 novel\.txt：起始位置 7000 已超出总字数 7000/u)
  assert.match(atEnd, /全文已读完，无需继续读取/u)
  const beyond = readDocumentSlice(documents, { name: 'novel.txt', offset: 9000, limit: 3000 })
  assert.match(beyond, /起始位置 9000 已超出总字数 7000/u)

  // 未知名拒绝：invalid_arguments 并列出可用文档（经 normalizeRunDocuments 归一化后比对）
  assert.throws(
    () => readDocumentSlice(documents, { name: 'missing.txt' }),
    (error: unknown) => {
      assert.ok(error instanceof AgentError)
      assert.equal(error.code, 'invalid_arguments')
      assert.match(error.message, /未找到附件文档：missing\.txt（可用：novel\.txt）/u)
      return true
    },
  )
  // 原始条目名称先经 normalizeRunDocuments 归一化再匹配
  const normalizedLookup = readDocumentSlice([{ name: '  ch1.txt  ', text: '正文' }], { name: 'ch1.txt' })
  assert.equal(normalizedLookup.split('\n')[0], '文档 ch1.txt（第 1-2 字 / 共 2 字）')
  assert.throws(
    () => readDocumentSlice([], { name: 'missing.txt' }),
    (error: unknown) => {
      assert.ok(error instanceof AgentError)
      assert.equal(error.code, 'invalid_arguments')
      assert.equal(error.message, '未找到附件文档：missing.txt')
      return true
    },
  )
})

test('1133 能力面：仅带文档时在规划工具后、report_unit 前并入 read_document；无文档保持旧面', () => {
  const noDocs = capabilitySurfaceOf(scriptPreset).map((tool) => tool.id)
  assert.deepEqual(noDocs, [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS, REPORT_LONG_TASK_UNIT_TOOL_ID])
  assert.equal(noDocs.includes(READ_DOCUMENT_TOOL_ID), false)

  const emptyDocs = capabilitySurfaceOf(scriptPreset, []).map((tool) => tool.id)
  assert.deepEqual(emptyDocs, noDocs)

  const withDocs = capabilitySurfaceOf(scriptPreset, [{ name: 'novel.txt', text: '正文' }]).map((tool) => tool.id)
  assert.deepEqual(withDocs, [
    SKILL_LOAD_TOOL.id,
    ...PLAN_TOOL_IDS,
    READ_DOCUMENT_TOOL_ID,
    REPORT_LONG_TASK_UNIT_TOOL_ID,
  ])
})

test('1133 载荷口径：文档文本计入 payloadTextOf 与 validateInput，无文档行为逐字不变', () => {
  assert.equal(payloadTextOf({ instruction: '  画一只猫  ' }), '画一只猫')
  assert.equal(payloadTextOf({ chapterText: '商品资料正文' }), '商品资料正文')
  assert.equal(payloadTextOf({ instruction: '指令优先', chapterText: '章节文本' }), '指令优先')
  assert.equal(payloadTextOf({ instruction: '', chapterText: '章节文本' }), '章节文本')
  assert.equal(payloadTextOf({}), '')

  assert.equal(payloadTextOf({ documents: [{ name: 'novel.txt', text: '  第一回 正文  ' }] }), '第一回 正文')
  assert.equal(
    payloadTextOf({
      instruction: '请拆解这份小说',
      documents: [{ name: 'a.txt', text: '第一回' }, { name: 'b.txt', text: '第二回' }],
    }),
    '请拆解这份小说\n第一回\n第二回',
  )
  assert.equal(payloadTextOf({ instruction: '  ', documents: [{ name: 'blank.txt', text: ' \n ' }] }), '')

  // 声明 payloadRequired 的预设可仅凭文档通过校验；空白文档仍拒
  assert.doesNotThrow(() =>
    validateInput({ documents: [{ name: 'novel.txt', text: '第一章正文' }] }, storyboardPreset.descriptor),
  )
  assert.throws(
    () => validateInput({ documents: [{ name: 'blank.txt', text: ' \n ' }] }, storyboardPreset.descriptor),
    (error: unknown) => {
      assert.ok(error instanceof AgentError)
      assert.equal(error.code, 'invalid_arguments')
      assert.match(error.message, /需要先提供输入内容/u)
      return true
    },
  )
  assert.doesNotThrow(() => validateInput({ instruction: '画一张雨夜街景' }, storyboardPreset.descriptor))
})

test('1133 agent-script 长任务仿真：带文档提交计划后继续逐单元读取与回报，首轮只给清单，不提前收口', async () => {
  const secret = '秘密正文片段XYZ。'
  const novelText = `${secret}${'第一回夜色压城，灯火未熄。'.repeat(400)}`
  const total = novelText.length
  assert.ok(total > 3000)
  const replyPlan = JSON.stringify({
    calls: [
      { tool: 'enter_plan', args: {} },
      {
        tool: 'exit_plan_mode',
        args: { plan: '# 多章节拆解计划\n- [ ] 第一章 开端\n- [ ] 第二章 转折' },
      },
    ],
  })
  const replyRound1 = JSON.stringify({
    calls: [
      { tool: 'report_unit', args: { key: 'item-1', status: 'running', title: '第一章 开端' } },
      { tool: 'read_document', args: { name: 'novel.txt', offset: 0, limit: 3000 } },
    ],
  })
  const replyRound2 = JSON.stringify({
    calls: [
      { tool: 'report_unit', args: { key: 'item-1', status: 'done', conclusion: '开篇立住冲突' } },
      { tool: 'report_unit', args: { key: 'item-2', status: 'running', title: '第二章 转折' } },
    ],
  })
  const replyRound3 = JSON.stringify({
    calls: [
      { tool: 'read_document', args: { name: 'novel.txt', offset: 3000, limit: 3000 } },
      { tool: 'report_unit', args: { key: 'item-2', status: 'done', conclusion: '结尾抛出悬念' } },
    ],
  })
  const replyDone = JSON.stringify({ calls: [] })

  const { gateway, calls, requests } = loopGateway([replyPlan, replyRound1, replyRound2, replyRound3, replyDone])
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [scriptPreset] })
  const executor = schedulerOf(gateway, registry, allowPolicy)

  assert.deepEqual(scriptPreset.descriptor.longTask, {
    maxTurns: 120,
    unitChars: 4000,
    readScope: [],
    progressMode: 'unit',
  })

  const input = { instruction: '请拆解这份小说', documents: [{ name: 'novel.txt', text: novelText }] }
  const estimate = executor.estimateBudget('agent-script', input)
  assert.equal(estimate.estimatedTotalChars, payloadTextOf(input).length)
  assert.equal(estimate.estimatedUnits, Math.ceil(payloadTextOf(input).length / 4000))

  const run = executor.submit({ presetId: 'agent-script', input }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  // exit_plan_mode 之后没有提前收口：5 轮模型调用，最后一轮才是零调用终态
  assert.equal(calls.llm, 5)
  assert.deepEqual(calls.tools, [
    'enter_plan',
    'exit_plan_mode',
    'report_unit',
    'read_document',
    'report_unit',
    'report_unit',
    'read_document',
    'report_unit',
  ])
  assert.equal(final.steps.at(-1)?.output?.calls, 0)

  // 每次工具调用的 token 都带归一化文档与解析后的长任务预算/档位
  for (const token of calls.tokens) {
    assert.deepEqual(token.documents, [{ name: 'novel.txt', text: novelText }])
    assert.equal(token.callerPresetId, 'agent-script')
    assert.equal(token.unitTracking, true)
    assert.equal(token.longTaskMaxTurns, 120)
    assert.equal(token.longTaskUnitChars, 4000)
    assert.equal(token.longTaskProgressMode, 'unit')
    assert.equal(token.readScope, undefined)
  }

  // 分页读取走真实切片：第一页 1-3000，第二页 3001-文末
  assert.equal(calls.contents.length, 2)
  const page1 = calls.contents[0] ?? ''
  const page2 = calls.contents[1] ?? ''
  assert.equal(page1.split('\n')[0], `文档 novel.txt（第 1-3000 字 / 共 ${total} 字）`)
  assert.equal(page1.includes('已到文末'), false)
  assert.equal(page2.split('\n')[0], `文档 novel.txt（第 3001-${total} 字 / 共 ${total} 字）`)
  assert.ok(page2.endsWith('\n（已到文末）'))
  const bodyOf = (page: string) => page.slice(page.indexOf('\n') + 1).replace(/\n（已到文末）$/, '')
  assert.equal(bodyOf(page1) + bodyOf(page2), novelText)

  // 首轮系统提示词：文档规则 + read_document 进能力面 + 预算规则；不夹带文档全文
  const firstRequest = requests[0] ?? []
  const system = firstRequest.find((message) => message.role === 'system')?.content ?? ''
  assert.match(system, /本轮附带 1 份文档附件/u)
  assert.match(system, /只能用 read_document 按名称与 offset 分页读取，读完相关单元再下结论，不得臆造未读内容/u)
  assert.ok(system.includes('"id": "read_document"'))
  assert.match(system, /最多 120 轮；单个交付单元目标约 4000 字/u)
  assert.match(system, /本预设未声明工作区读取白名单（readScope 为空）/u)
  assert.equal(system.includes(secret), false)

  // 首轮用户消息：运行输入里只有文档清单（name + chars），绝不带全文
  const firstUser = firstRequest.find((message) => message.role === 'user')?.content ?? ''
  assert.ok(firstUser.startsWith('运行输入：\n'))
  assert.ok(firstUser.includes('"instruction": "请拆解这份小说"'))
  assert.ok(firstUser.includes(`"name": "novel.txt"`))
  assert.ok(firstUser.includes(`"chars": ${total}`))
  assert.equal(firstUser.includes(secret), false)

  // 对照臂：不带文档时不暴露 read_document，提示词也不追加文档规则
  const noDoc = loopGateway(['{"calls":[]}'])
  const noDocRegistry = new AgentRegistry()
  noDocRegistry.registerSource({ list: () => [scriptPreset] })
  const noDocExecutor = schedulerOf(noDoc.gateway, noDocRegistry, allowPolicy)
  const noDocRun = noDocExecutor.submit({ presetId: 'agent-script', input: { instruction: '只做单次快速判定' } }, 'desktop')
  const noDocFinal = await settled(noDocExecutor, noDocRun.agentRunId)
  assert.equal(noDocFinal.status, 'succeeded')
  assert.equal(noDoc.calls.llm, 1)
  assert.equal(noDoc.calls.tools.length, 0)
  const noDocSystem = noDoc.requests[0]?.find((message) => message.role === 'system')?.content ?? ''
  assert.equal(noDocSystem.includes('本轮附带'), false)
  assert.equal(noDocSystem.includes('"id": "read_document"'), false)
  const noDocUser = noDoc.requests[0]?.find((message) => message.role === 'user')?.content ?? ''
  assert.equal(noDocUser.includes('"documents"'), false)
})
