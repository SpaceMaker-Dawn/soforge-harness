import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { AgentRunInput, AgentRunPolicy, AgentStepSnapshot } from '@soforge/harness-protocol'
import { AgentExecutor } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import {
  parseFreeCreateSuggestion,
  runFreeCreateChain,
  type FreeCreateChainOptions,
} from '../src/free-create-chain.ts'
import {
  AgentError,
  type AgentGateway,
  type AgentStepImage,
  type AgentTextCompletion,
  type AgentToolCallToken,
} from '../src/preset.ts'
import { artistPreset } from '../src/presets/artist.ts'
import * as barrel from '../src/index.ts'

/**
 * 1101a I-02／I-03：自由创作链与宿主确认门。
 *
 * 直接驱动 `runFreeCreateChain` 验证五步协议、建议卡解析、dispatches 过滤与失败不阻断；
 * 经 `AgentExecutor` 验证确认门的放行／拒绝／取消／无等待门拒绝与排队拉起。
 */

const USER = 'user-1'
const allowPolicy = { assertCanRun() {} }
const T2I_TOOL = 'image.t2i'
const EDIT_TOOL = 'image.edit'
const DISPATCH_TOOL = 'dispatch_agent'

function suggestionJson(patch: Record<string, unknown> = {}): string {
  return JSON.stringify({
    positive: '雪夜城门高落差俯视图，蓝灰冷调，电影感体积光',
    negative: '模糊，畸变',
    summary: '一张雪夜城门的高落差俯视成图',
    ...patch,
  })
}

interface ToolCallRecord {
  name: string
  args: Record<string, unknown>
  token: AgentToolCallToken
}

interface ToolInvocation {
  runId: string
  wait(): Promise<{ status: string; images: AgentStepImage[]; error?: string; content?: string }>
}

/**
 * 1114 D-06：夹具的第三枚入参直接取真实 seam 的形状，不另写一份——
 * 手写副本会让「channel 是闭集」这一约束在测试里静默放宽（`string` 比 `AgentTokenChannel` 宽）。
 */
type CompleteTextOptions = NonNullable<Parameters<AgentGateway['completeText']>[2]>

interface GatewayOptions {
  replies?: readonly string[]
  completeText?: (
    messages: readonly { role: 'system' | 'user' | 'assistant'; content: string }[],
    signal: AbortSignal,
    options?: CompleteTextOptions,
  ) => Promise<AgentTextCompletion> | AgentTextCompletion
  callTool?: (
    name: string,
    args: Record<string, unknown>,
    token: AgentToolCallToken,
  ) => Promise<ToolInvocation> | ToolInvocation
  artifacts?: Record<string, { bytes: Uint8Array; mimeType: string }>
  /** 1114 D-13：分析步返回前先推这批增量（推送腿是否真挂上的读数来源） */
  deltas?: readonly { channel: 'content' | 'reasoning'; text: string }[]
  /** 1114 R-05／R-12：结算读数携带的推理原文与残缺标记（缺席即不写键） */
  reasoning?: string
  incomplete?: boolean
}

function makeGateway(options: GatewayOptions = {}) {
  let sequence = 0
  const pushed: Array<{ stepId: string; channel: string; text: string }> = []
  /** 1114 D-04：按 stepId 累计落库次数——增量推送再多也不得把一次结算变成 N 次写 */
  const writes = new Map<string, number>()
  const calls = {
    llm: 0,
    llmRequests: [] as {
      messages: readonly { role: string; content: string }[]
      options: CompleteTextOptions | undefined
    }[],
    tools: [] as ToolCallRecord[],
    artifacts: [] as { runId: string; index: number }[],
    audits: [] as {
      client: string
      action: string
      agentId: string
      agentRunId?: string
      status?: string
      errorCode?: string
    }[],
    steps: [] as { agentRunId: string; step: AgentStepSnapshot }[],
  }
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText(messages, signal, textOptions) {
      calls.llm += 1
      calls.llmRequests.push({ messages, options: textOptions })
      if (options.completeText) return options.completeText(messages, signal, textOptions)
      for (const delta of options.deltas ?? []) textOptions?.onDelta?.(delta)
      const text = options.replies?.[calls.llm - 1] ?? suggestionJson()
      return {
        text,
        ...(options.reasoning ? { reasoning: options.reasoning } : {}),
        ...(options.incomplete ? { incomplete: true } : {}),
      }
    },
    async invokeSkill() {
      throw new Error('unused invokeSkill')
    },
    async readArtifact(runId, index) {
      calls.artifacts.push({ runId, index })
      return options.artifacts?.[`${runId}:${index}`] ?? { bytes: new Uint8Array([1, 2, 3]), mimeType: 'image/png' }
    },
    async persistRun() {},
    async persistStep(_userId, _agentRunId, step) {
      writes.set(step.stepId, (writes.get(step.stepId) ?? 0) + 1)
    },
    async callTool(name, args, token) {
      const argsRecord = args as unknown as Record<string, unknown>
      calls.tools.push({ name, args: argsRecord, token })
      if (options.callTool) return options.callTool(name, argsRecord, token)
      const runId = `${name}-${++sequence}`
      return {
        runId,
        wait: async () => ({
          status: 'succeeded',
          images:
            name === T2I_TOOL || name === EDIT_TOOL
              ? [{ runId, index: 0, filename: `${runId}.png`, url: `file:///${runId}.png`, mimeType: 'image/png' }]
              : [],
        }),
      }
    },
    onStep(agentRunId, step) {
      calls.steps.push({ agentRunId, step: { ...step } })
    },
    onToken(_agentRunId, chunk) {
      pushed.push(chunk)
    },
    audit(entry) {
      calls.audits.push(entry as (typeof calls.audits)[number])
    },
  }
  return { gateway, calls, pushed, writes }
}

function makeChainRun(gateway: AgentGateway, overrides: Partial<FreeCreateChainOptions> = {}) {
  const emitted: AgentStepSnapshot[] = []
  const persisted: AgentStepSnapshot[] = []
  const options: FreeCreateChainOptions = {
    gateway,
    preset: artistPreset,
    input: {instruction: '一张雪夜城门的高落差俯视图' },
    agentRunId: 'run-chain-1',
    signal: new AbortController().signal,
    emitStep: (step) => emitted.push({ ...step }),
    persistStep: async (step) => {
      persisted.push({ ...step })
    },
    awaitGate: async () => 'approve',
    ...overrides,
  }
  return { options, emitted, persisted }
}

function makeExecutor(gateway: AgentGateway): AgentExecutor {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [artistPreset] })
  return new AgentExecutor({ gateway, registry, policy: allowPolicy })
}

async function waitFor(predicate: () => boolean, label: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`等待超时：${label}`)
}

test('parseFreeCreateSuggestion：围栏/前后杂文、缺 positive/summary、非法 intent、details 截断与 dispatches 规范化', () => {
  const fenced = parseFreeCreateSuggestion(
    '先分析：\n```json\n' + JSON.stringify({
      positive: '  正向提示词  ',
      negative: ' 反向 ',
      summary: ' 成图说明 ',
      intent: { subject: '城门', lighting: '月光', bogus: '越界', style: '  ' },
      details: { keepPoints: '主体', changes: '补光', bogus: '越界' },
      revisePrompt: ' 改图要求 ',
      dispatches: [
        { presetId: ' agent-character ', text: ' 写角色 ' },
        { presetId: '', text: '空 id' },
        { presetId: 'agent-scene', text: '   ' },
        'not-an-object',
      ],
    }) + '\n```\n结束',
  )
  assert.deepEqual(fenced.intent, { subject: '城门', lighting: '月光' })
  assert.deepEqual(fenced.details, { keepPoints: '主体', changes: '补光' })
  assert.deepEqual(fenced.dispatches, [{ presetId: 'agent-character', text: '写角色' }])
  assert.equal(fenced.positive, '正向提示词')
  assert.equal(fenced.negative, '反向')
  assert.equal(fenced.summary, '成图说明')
  assert.equal(fenced.revisePrompt, '改图要求')

  const extraText = parseFreeCreateSuggestion('分析结果如下 {"positive":"A","summary":"B"} 以上。')
  assert.equal(extraText.positive, 'A')
  assert.equal(extraText.negative, '')
  assert.equal(extraText.revisePrompt, '')
  assert.equal('intent' in extraText, false)
  assert.equal('details' in extraText, false)
  assert.equal('dispatches' in extraText, false)

  for (const bad of ['{"summary":"B"}', '{"positive":"   ","summary":"B"}', '{"positive":"A"}', '{"positive":"A","summary":" "}']) {
    assert.throws(
      () => parseFreeCreateSuggestion(bad),
      (error: unknown) =>
        error instanceof AgentError &&
        error.code === 'execution_failed' &&
        error.message === '分析结果缺少正向提示词或总结',
      bad,
    )
  }
  for (const bad of ['not json', '[]', '"text"']) {
    assert.throws(
      () => parseFreeCreateSuggestion(bad),
      (error: unknown) =>
        error instanceof AgentError && error.code === 'execution_failed' && error.message === '分析结果不是合法 JSON',
      bad,
    )
  }

  const truncated = parseFreeCreateSuggestion(suggestionJson({
    details: { keepPoints: '字'.repeat(3000), changes: '改'.repeat(3000) },
  }))
  assert.ok(truncated.details)
  assert.ok(JSON.stringify(truncated.details).length <= 4096)
  assert.ok(truncated.details.keepPoints!.length > 0)
  assert.ok(truncated.details.changes!.length > 0)
})

test('runFreeCreateChain approve：分析→确认→文生图→改图 skipped→角色档案，步序/标题/无轮次字段与模板槽', async () => {
  const { gateway, calls } = makeGateway()
  let gateStep: AgentStepSnapshot | undefined
  const input: AgentRunInput = {instruction: '雪夜城门俯视图',
    promptPresetText: '预设风格原样带入',
    sessionId: 'sess-1',
  }
  const { options, emitted, persisted } = makeChainRun(gateway, {
    input,
    awaitGate: async (step) => {
      gateStep = { ...step }
      return 'approve'
    },
  })
  await runFreeCreateChain(options)

  assert.deepEqual(
    emitted.map((step) => `${step.key}:${step.status}`),
    [
      'analyze:running',
      'analyze:succeeded',
      'confirm:running',
      'confirm:running',
      'confirm:succeeded',
      'generate:running',
      'generate:succeeded',
      'revise:skipped',
      'archive:running',
      'archive:succeeded',
    ],
  )
  assert.equal(persisted.length, emitted.length)
  const titles: Record<string, string> = {
    analyze: '需求分析',
    confirm: '确认门',
    generate: '文生图',
    revise: '参考图编辑',
    archive: '角色档案',
  }
  for (const step of emitted) {
    assert.equal(step.title, titles[step.key], step.key)
    assert.equal('turnIndex' in step, false, `${step.key} 不应带 turnIndex`)
    assert.equal('callIndex' in step, false, `${step.key} 不应带 callIndex`)
    assert.equal(step.attempt, 1)
  }
  const kinds = Object.fromEntries(emitted.map((step) => [step.key, step.kind]))
  assert.deepEqual(kinds, { analyze: 'llm', confirm: 'gate', generate: 'skill', revise: 'skill', archive: 'persist' })
  const skipped = emitted.find((step) => step.key === 'revise')!
  assert.equal(skipped.status, 'skipped')
  assert.equal(skipped.output, undefined)
  assert.ok(skipped.endedAt && skipped.startedAt && typeof skipped.durationMs === 'number')

  // 分析步：system=预设步骤，user 模板两槽已替换，completeText 只带会话标识
  const request = calls.llmRequests[0]!
  assert.equal(request.messages[0]?.role, 'system')
  assert.equal(request.messages[0]?.content, (artistPreset.steps[0] as { system?: string }).system)
  assert.equal(request.messages[1]?.role, 'user')
  assert.ok(request.messages[1]?.content.includes('预设风格原样带入'))
  assert.ok(request.messages[1]?.content.includes('雪夜城门俯视图'))
  assert.equal(request.messages[1]?.content.includes('{{input.'), false)
  assert.equal(request.options?.sessionId, 'sess-1')
  assert.deepEqual(Object.keys(request.options ?? {}).sort(), ['onDelta', 'sessionId'])

  // 建议卡：gate 步 output 含 confirmText 与规范化 suggestion
  const confirmSpec = artistPreset.steps.find((step) => step.key === 'confirm') as { confirmText?: string }
  assert.ok(gateStep?.output)
  assert.equal((gateStep.output as { confirmText: string }).confirmText, confirmSpec.confirmText)
  assert.deepEqual((gateStep.output as { suggestion: unknown }).suggestion, {
    positive: '雪夜城门高落差俯视图，蓝灰冷调，电影感体积光',
    negative: '模糊，畸变',
    summary: '一张雪夜城门的高落差俯视成图',
    revisePrompt: '',
  })
  const analyzeSucceeded = emitted.find((step) => step.key === 'analyze' && step.status === 'succeeded')!
  // 1114 D-14 新增 `text`（原断言只有一枚 `suggestion` 键）：正文与卡片同源，逐字段取上面那枚已解析的建议
  assert.deepEqual(analyzeSucceeded.output, {
    text: '正向：雪夜城门高落差俯视图，蓝灰冷调，电影感体积光\n反向：模糊，畸变\n总结：一张雪夜城门的高落差俯视成图',
    suggestion: {
      positive: '雪夜城门高落差俯视图，蓝灰冷调，电影感体积光',
      negative: '模糊，畸变',
      summary: '一张雪夜城门的高落差俯视成图',
      revisePrompt: '',
    },
  })
  const archive = emitted.find((step) => step.key === 'archive' && step.status === 'succeeded')!
  assert.deepEqual(archive.output, { summary: '一张雪夜城门的高落差俯视成图' })

  // 技能调用：只有一枚文生图，参数取建议卡，token 带调用方身份与会话
  assert.equal(calls.tools.length, 1)
  const t2i = calls.tools[0]!
  assert.equal(t2i.name, T2I_TOOL)
  assert.deepEqual(t2i.args, {
    prompt: '雪夜城门高落差俯视图，蓝灰冷调，电影感体积光',
    negativePrompt: '模糊，畸变',
    count: 1,
    ratio: '3:4',
  })
  assert.equal(t2i.token.signal, options.signal)
  assert.equal(t2i.token.agentRunId, 'run-chain-1')
  assert.equal(t2i.token.callerPresetId, 'agent-artist')
  assert.equal(t2i.token.sessionId, 'sess-1')
  assert.equal('dispatchedByRunId' in t2i.token, false)
  assert.equal('policyOverride' in t2i.token, false)
})

test('runFreeCreateChain approve：有 revisePrompt 时以首张成图为参考编辑；无 sessionId 时 completeText/token 不带该键', async () => {
  const { gateway, calls } = makeGateway({
    replies: [suggestionJson({ revisePrompt: '把城门灯笼改成暖红光', negative: '' })],
  })
  const { options, emitted } = makeChainRun(gateway, {
    input: {instruction: '雪夜城门' },
  })
  await runFreeCreateChain(options)

  assert.deepEqual(
    emitted.map((step) => `${step.key}:${step.status}`),
    [
      'analyze:running',
      'analyze:succeeded',
      'confirm:running',
      'confirm:running',
      'confirm:succeeded',
      'generate:running',
      'generate:succeeded',
      'revise:running',
      'revise:succeeded',
      'archive:running',
      'archive:succeeded',
    ],
  )
  assert.equal('sessionId' in (calls.llmRequests[0]?.options ?? {}), false)
  assert.deepEqual(Object.keys(calls.llmRequests[0]?.options ?? {}), ['onDelta'])
  const t2i = calls.tools[0]!
  const edit = calls.tools[1]!
  assert.equal(t2i.name, T2I_TOOL)
  assert.equal(edit.name, EDIT_TOOL)
  const generated = emitted.find((step) => step.key === 'generate' && step.status === 'succeeded')!
  const generatedImages = (generated.output as { images: AgentStepImage[] }).images
  assert.equal(calls.artifacts.length, 1)
  assert.deepEqual(calls.artifacts[0], { runId: generatedImages[0]!.runId, index: 0 })
  assert.deepEqual(edit.args, {
    prompt: '把城门灯笼改成暖红光',
    negativePrompt: '',
    count: 1,
    ratio: '3:4',
    reference: {
      name: 'agent-ref-0.png',
      mimeType: 'image/png',
      dataBase64: Buffer.from([1, 2, 3]).toString('base64'),
    },
  })
  const revise = emitted.find((step) => step.key === 'revise' && step.status === 'succeeded')!
  const reviseOutput = revise.output as { tool: string; runId: string; status: string; images: AgentStepImage[] }
  assert.equal(reviseOutput.tool, EDIT_TOOL)
  assert.equal(reviseOutput.status, 'succeeded')
  assert.equal(reviseOutput.images.length, 1)
  assert.equal(reviseOutput.images[0]?.runId, reviseOutput.runId)
  assert.equal('sessionId' in t2i.token, false)
  assert.equal('sessionId' in edit.token, false)
})

test('runFreeCreateChain reject：不进入文生图、confirm 步 cancelled 不写 failed', async () => {
  const { gateway, calls } = makeGateway()
  const { options, emitted } = makeChainRun(gateway, { awaitGate: async () => 'reject' })
  await assert.rejects(
    () => runFreeCreateChain(options),
    (error: unknown) => error instanceof AgentError && error.message === '运行已取消',
  )
  assert.equal(calls.tools.some((call) => call.name === T2I_TOOL), false)
  assert.equal(emitted.some((step) => step.status === 'failed'), false)
  assert.equal(emitted[emitted.length - 1]?.key, 'confirm')
  assert.equal(emitted[emitted.length - 1]?.status, 'cancelled')
})

test('runFreeCreateChain 竞态：analyze 成功后写入期间取消 → 不开确认门、不调 awaitGate、不出图', async () => {
  const { gateway, calls } = makeGateway()
  const controller = new AbortController()
  let gateCalls = 0
  const { options, emitted } = makeChainRun(gateway, {
    signal: controller.signal,
    awaitGate: async () => {
      gateCalls += 1
      return 'approve'
    },
    persistStep: async (step) => {
      if (step.key === 'analyze' && step.status === 'succeeded') controller.abort()
    },
  })
  await assert.rejects(
    () => runFreeCreateChain(options),
    (error: unknown) => error instanceof AgentError && error.message === '运行已取消',
  )
  assert.equal(gateCalls, 0)
  assert.equal(emitted.some((step) => step.key === 'confirm'), false)
  assert.equal(calls.tools.length, 0)
  assert.deepEqual(
    emitted.map((step) => `${step.key}:${step.status}`),
    ['analyze:running', 'analyze:succeeded'],
  )
})

test('runFreeCreateChain 竞态：dispatch 成功后写入期间取消 → 不再进确认门、不调 awaitGate、不出图', async () => {
  const { gateway, calls } = makeGateway({
    replies: [suggestionJson({ dispatches: [{ presetId: 'agent-character', text: '写角色' }] })],
  })
  const controller = new AbortController()
  let gateCalls = 0
  const { options, emitted } = makeChainRun(gateway, {
    signal: controller.signal,
    awaitGate: async () => {
      gateCalls += 1
      return 'approve'
    },
    persistStep: async (step) => {
      if (step.key === 'dispatch-1' && step.status === 'succeeded') controller.abort()
    },
  })
  await assert.rejects(
    () => runFreeCreateChain(options),
    (error: unknown) => error instanceof AgentError && error.message === '运行已取消',
  )
  assert.equal(gateCalls, 0)
  assert.equal(emitted.some((step) => step.key === 'confirm'), false)
  assert.deepEqual(calls.tools.map((call) => call.name), [DISPATCH_TOOL])
  assert.equal(
    emitted.some((step) => step.key === 'dispatch-1' && step.status === 'succeeded'),
    true,
  )
  assert.equal(emitted.some((step) => step.key === 'generate'), false)
})

test('runFreeCreateChain 竞态：confirm 步首次 emit 后取消 → 不挂确认门、不调 awaitGate、不出图', async () => {
  const { gateway, calls } = makeGateway()
  const controller = new AbortController()
  let gateCalls = 0
  const { options, emitted } = makeChainRun(gateway, {
    signal: controller.signal,
    awaitGate: async () => {
      gateCalls += 1
      return 'approve'
    },
    persistStep: async (step) => {
      if (step.key === 'confirm' && step.status === 'running') controller.abort()
    },
  })
  await assert.rejects(
    () => runFreeCreateChain(options),
    (error: unknown) => error instanceof AgentError && error.message === '运行已取消',
  )
  assert.equal(gateCalls, 0)
  assert.equal(calls.tools.length, 0)
  assert.deepEqual(
    emitted.map((step) => `${step.key}:${step.status}`),
    ['analyze:running', 'analyze:succeeded', 'confirm:running'],
  )
})

test('runFreeCreateChain dispatches：越集/自身/空文本过滤，失败记 failed 但不阻断建议卡，token 透传策略与父运行', async () => {
  const { gateway, calls } = makeGateway({
    replies: [suggestionJson({
      dispatches: [
        { presetId: 'agent-character', text: '写角色' },
        { presetId: 'agent-ecommerce', text: '越集' },
        { presetId: 'agent-artist', text: '自调' },
        { presetId: 'agent-scene', text: '   ' },
        { presetId: 'agent-monster', text: '写怪物' },
        { presetId: 'agent-weapon', text: '写武器' },
      ],
    })],
    callTool(name, args) {
      if (name === DISPATCH_TOOL && args.presetId === 'agent-character') {
        throw new AgentError('invalid_arguments', '原画智能体不可调度该智能体：agent-character')
      }
      if (name === DISPATCH_TOOL && args.presetId === 'agent-monster') {
        return {
          runId: 'child-monster',
          wait: async () => ({ status: 'failed', images: [], error: '子运行失败' }),
        }
      }
      const runId = `ok-${String(args.presetId ?? name)}`
      return {
        runId,
        wait: async () => ({ status: 'succeeded', images: [], content: `已调起 ${String(args.presetId)}` }),
      }
    },
  })
  const policy: AgentRunPolicy = { policyOverride: 'ask', policyReason: 'auth.tier.standard' }
  const { options, emitted } = makeChainRun(gateway, {
    input: {instruction: '雪夜城门', sessionId: 'sess-9' },
    dispatchedByRunId: 'parent-run',
    policy,
  })
  await runFreeCreateChain(options)

  const dispatchCalls = calls.tools.filter((call) => call.name === DISPATCH_TOOL)
  assert.deepEqual(dispatchCalls.map((call) => call.args.presetId), ['agent-character', 'agent-monster', 'agent-weapon'])
  for (const call of dispatchCalls) {
    assert.deepEqual(Object.keys(call.args).sort(), ['presetId', 'text'])
    assert.equal(call.token.callerPresetId, 'agent-artist')
    assert.equal(call.token.agentRunId, 'run-chain-1')
    assert.equal(call.token.dispatchedByRunId, 'parent-run')
    assert.equal(call.token.policyOverride, 'ask')
    assert.equal(call.token.policyReason, 'auth.tier.standard')
    assert.equal(call.token.sessionId, 'sess-9')
  }
  const dispatchSteps = emitted.filter((step) => step.key.startsWith('dispatch-'))
  const lastByKey = (key: string) => [...dispatchSteps].reverse().find((step) => step.key === key)!
  assert.equal(lastByKey('dispatch-1').title, '调起子智能体：角色智能体')
  assert.equal(lastByKey('dispatch-1').kind, 'skill')
  assert.equal(lastByKey('dispatch-1').status, 'failed')
  assert.deepEqual(lastByKey('dispatch-1').error, {
    code: 'invalid_arguments',
    message: '原画智能体不可调度该智能体：agent-character',
  })
  assert.equal(lastByKey('dispatch-2').title, '调起子智能体：怪物智能体')
  assert.equal(lastByKey('dispatch-2').status, 'failed')
  assert.deepEqual(lastByKey('dispatch-2').error, { code: 'execution_failed', message: '子运行失败' })
  assert.equal(lastByKey('dispatch-3').title, '调起子智能体：武器智能体')
  assert.equal(lastByKey('dispatch-3').status, 'succeeded')
  assert.deepEqual(lastByKey('dispatch-3').output, {
    tool: DISPATCH_TOOL,
    presetId: 'agent-weapon',
    runId: 'ok-agent-weapon',
    status: 'succeeded',
  })
  // 失败不阻断：确认门与出图照常完成
  const t2iCalls = calls.tools.filter((call) => call.name === T2I_TOOL)
  assert.equal(t2iCalls.length, 1)
  assert.equal(t2iCalls[0]!.token.dispatchedByRunId, 'parent-run')
  assert.equal(t2iCalls[0]!.token.policyOverride, 'ask')
  assert.equal(emitted.some((step) => step.key === 'analyze' && step.status === 'succeeded'), true)
  assert.equal(emitted.some((step) => step.key === 'archive' && step.status === 'succeeded'), true)
})

test('原画预设五步、AGENT.md 镜像与导出：analyze/confirm/generate/revise/archive', () => {
  assert.deepEqual(
    artistPreset.steps.map((step) => `${step.key}:${step.kind}:${step.title}`),
    [
      'analyze:llm:需求分析',
      'confirm:gate:确认门',
      'generate:skill:文生图',
      'revise:skill:参考图编辑',
      'archive:persist:角色档案',
    ],
  )
  const analyze = artistPreset.steps[0] as {
    system?: string
    instruction: string
    expect?: string
    retries?: number
    timeoutMs?: number
  }
  assert.equal(analyze.expect, 'json')
  assert.ok(analyze.instruction.includes('{{input.promptPresetText}}'))
  assert.ok(analyze.instruction.includes('{{input.instruction}}'))
  assert.ok(analyze.instruction.includes('agent-character'))
  assert.ok(analyze.instruction.includes('默认最多调起一个子智能体'))
  for (const field of ['positive', 'negative', 'summary', 'intent', 'details', 'revisePrompt', 'dispatches']) {
    assert.ok(analyze.instruction.includes(`"${field}"`), `分析指令缺字段 ${field}`)
  }
  const generate = artistPreset.steps[2] as unknown as Record<string, unknown>
  assert.equal(generate.promptFrom, 'steps.analyze.positive')
  assert.equal(generate.negativeFrom, 'steps.analyze.negative')
  assert.equal(generate.ratio, '3:4')
  const revise = artistPreset.steps[3] as unknown as Record<string, unknown>
  assert.equal(revise.promptFrom, 'steps.analyze.revisePrompt')
  assert.equal(revise.when, 'steps.analyze.revisePrompt')
  assert.equal(revise.referenceFrom, 'steps.generate.images[0]')
  assert.equal(revise.optional, true)
  assert.deepEqual(artistPreset.descriptor.skillScope, ['t2i', 'edit'])
  assert.deepEqual(artistPreset.descriptor.toolWhitelist, ['image.t2i', 'image.edit'])
  assert.deepEqual(artistPreset.suggestedCalls, [
    { tool: 'image.t2i', title: '文生图' },
    { tool: 'image.edit', title: '参考图编辑', optional: true },
  ])

  const doc = readFileSync(new URL('../agents/artist/AGENT.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
  assert.ok(doc.includes('```text analyze\n' + (analyze.system ?? '') + '\n```'))
  assert.ok(doc.includes('| `analyze` | llm | — | — | 必做 | 需求分析 |'))
  assert.ok(doc.includes('| `revise` | skill | `edit` | `detail` | 可跳过 | 参考图编辑 |'))
  assert.equal(doc.includes('steps.refine'), false)
  assert.equal(doc.includes('refineInstruction'), false)
  assert.equal(typeof barrel.runFreeCreateChain, 'function')
  assert.equal(typeof barrel.parseFreeCreateSuggestion, 'function')
})

test('执行器确认门：approve 放行后继续到 succeeded，审计含 agents.run.settled', async () => {
  const { gateway, calls } = makeGateway()
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'awaiting-confirmation', '进入等待确认')
  const waiting = executor.getRun(run.agentRunId)
  const gateStep = waiting.steps.find((step) => step.key === 'confirm')
  assert.equal(gateStep?.status, 'running')
  assert.ok(gateStep?.output && (gateStep.output as { suggestion?: unknown }).suggestion)
  assert.equal(calls.tools.length, 0)

  const approved = await executor.confirmGate(run.agentRunId, 'approve')
  assert.equal(approved.status, 'awaiting-confirmation')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'succeeded', '运行完成')
  const final = executor.getRun(run.agentRunId)
  assert.deepEqual(final.steps.map((step) => step.key), ['analyze', 'confirm', 'generate', 'revise', 'archive'])
  assert.deepEqual(final.steps.map((step) => step.status), ['succeeded', 'succeeded', 'succeeded', 'skipped', 'succeeded'])
  assert.equal(final.steps.some((step) => 'turnIndex' in step || 'callIndex' in step), false)
  assert.deepEqual(calls.tools.map((call) => call.name), [T2I_TOOL])
  assert.equal(calls.tools[0]!.token.callerPresetId, 'agent-artist')
  const settled = calls.audits.find((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId)
  assert.equal(settled?.status, 'succeeded')
  assert.equal(calls.audits.some((entry) => entry.action === 'agents.run.cancel'), false)
})

test('执行器确认门：reject 后无 generate 步、状态 cancelled、审计含 agents.run.cancel，confirm 不写 failed', async () => {
  const { gateway, calls } = makeGateway()
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'awaiting-confirmation', '进入等待确认')
  const rejected = await executor.confirmGate(run.agentRunId, 'reject')
  assert.equal(rejected.status, 'cancelled')
  await waitFor(
    () => calls.audits.some((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId),
    '拒绝后收尾审计',
  )
  const final = executor.getRun(run.agentRunId)
  assert.equal(final.status, 'cancelled')
  assert.equal(final.error, undefined)
  assert.deepEqual(final.steps.map((step) => step.key), ['analyze', 'confirm'])
  assert.equal(final.steps.some((step) => step.key === 'generate'), false)
  assert.equal(final.steps.some((step) => step.status === 'failed'), false)
  assert.equal(final.steps.find((step) => step.key === 'confirm')?.status, 'cancelled')
  assert.equal(calls.tools.some((call) => call.name === T2I_TOOL), false)
  const cancelAudit = calls.audits.find((entry) => entry.action === 'agents.run.cancel' && entry.agentRunId === run.agentRunId)
  assert.equal(cancelAudit?.status, 'cancelled')
  const settled = calls.audits.find((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId)
  assert.equal(settled?.status, 'cancelled')
  const confirmEvents = calls.steps.filter((event) => event.step.key === 'confirm').map((event) => event.step.status)
  assert.equal(confirmEvents.includes('failed'), false)
  assert.equal(confirmEvents[confirmEvents.length - 1], 'cancelled')
})

test('执行器确认门：等待中 cancelRun 同口径（无 generate、cancelled、agents.run.cancel）', async () => {
  const { gateway, calls } = makeGateway()
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'awaiting-confirmation', '进入等待确认')
  const cancelled = await executor.cancelRun(run.agentRunId)
  assert.equal(cancelled.status, 'cancelled')
  await waitFor(
    () => calls.audits.some((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId),
    '取消后收尾审计',
  )
  const final = executor.getRun(run.agentRunId)
  assert.equal(final.status, 'cancelled')
  assert.equal(final.error, undefined)
  assert.equal(final.steps.some((step) => step.key === 'generate'), false)
  assert.equal(final.steps.some((step) => step.status === 'failed'), false)
  assert.equal(calls.tools.some((call) => call.name === T2I_TOOL), false)
  assert.equal(
    calls.audits.some((entry) => entry.action === 'agents.run.cancel' && entry.agentRunId === run.agentRunId),
    true,
  )
})

test('执行器确认门竞态：analyze 成功后、进入确认门前 cancelRun → 不写 awaiting-confirmation、无 generate、终态 cancelled', async () => {
  const { gateway, calls } = makeGateway()
  const executor = makeExecutor(gateway)
  const persisted: { status: string; steps: string[] }[] = []
  gateway.persistRun = async (record) => {
    persisted.push({
      status: record.snapshot.status,
      steps: record.snapshot.steps.map((step) => `${step.key}:${step.status}`),
    })
  }
  const baseOnStep = gateway.onStep
  let cancelled: Promise<unknown> | undefined
  const run = executor.run(
    { presetId: 'agent-artist', input: {instruction: '雪夜城门' } },
    'desktop',
  )
  gateway.onStep = (agentRunId, step) => {
    baseOnStep?.(agentRunId, step)
    if (step.key === 'analyze' && step.status === 'succeeded') {
      cancelled = executor.cancelRun(run.agentRunId)
    }
  }
  await waitFor(
    () =>
      calls.audits.some(
        (entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId,
      ),
    '取消后收尾审计',
  )
  await cancelled
  const final = executor.getRun(run.agentRunId)
  assert.equal(final.status, 'cancelled')
  assert.equal(final.error, undefined)
  assert.equal(final.steps.some((step) => step.key === 'confirm'), false)
  assert.equal(final.steps.some((step) => step.key === 'generate'), false)
  assert.equal(final.steps.some((step) => step.status === 'failed'), false)
  assert.equal(final.steps.find((step) => step.key === 'analyze')?.status, 'succeeded')
  assert.equal(calls.tools.some((call) => call.name === T2I_TOOL), false)
  assert.equal(calls.llm, 1)
  assert.equal(
    calls.audits.some(
      (entry) =>
        entry.action === 'agents.run.cancel' &&
        entry.agentRunId === run.agentRunId &&
        entry.status === 'cancelled',
    ),
    true,
  )
  assert.equal(
    calls.audits.find(
      (entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId,
    )?.status,
    'cancelled',
  )
  assert.equal(persisted.some((item) => item.status === 'awaiting-confirmation'), false)
  assert.equal(persisted.at(-1)?.status, 'cancelled')
  await assert.rejects(
    () => executor.confirmGate(run.agentRunId, 'approve'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
})

test('执行器确认门竞态：dispatch 成功后 cancelRun → 不写 awaiting-confirmation、无 confirm/generate、终态 cancelled', async () => {
  const { gateway, calls } = makeGateway({
    replies: [suggestionJson({ dispatches: [{ presetId: 'agent-character', text: '写角色' }] })],
  })
  const executor = makeExecutor(gateway)
  const persisted: { status: string; steps: string[] }[] = []
  gateway.persistRun = async (record) => {
    persisted.push({
      status: record.snapshot.status,
      steps: record.snapshot.steps.map((step) => `${step.key}:${step.status}`),
    })
  }
  const baseOnStep = gateway.onStep
  let cancelled: Promise<unknown> | undefined
  const run = executor.run(
    { presetId: 'agent-artist', input: {instruction: '雪夜城门' } },
    'desktop',
  )
  gateway.onStep = (agentRunId, step) => {
    baseOnStep?.(agentRunId, step)
    if (step.key === 'dispatch-1' && step.status === 'succeeded') {
      cancelled = executor.cancelRun(run.agentRunId)
    }
  }
  await waitFor(
    () =>
      calls.audits.some(
        (entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId,
      ),
    '取消后收尾审计',
  )
  await cancelled
  const final = executor.getRun(run.agentRunId)
  assert.equal(final.status, 'cancelled')
  assert.equal(final.error, undefined)
  assert.equal(final.steps.some((step) => step.key === 'confirm'), false)
  assert.equal(final.steps.some((step) => step.key === 'generate'), false)
  assert.equal(final.steps.some((step) => step.status === 'failed'), false)
  assert.deepEqual(
    final.steps.map((step) => `${step.key}:${step.status}`),
    ['analyze:succeeded', 'dispatch-1:succeeded'],
  )
  assert.deepEqual(calls.tools.map((call) => call.name), [DISPATCH_TOOL])
  assert.equal(
    calls.audits.some(
      (entry) =>
        entry.action === 'agents.run.cancel' &&
        entry.agentRunId === run.agentRunId &&
        entry.status === 'cancelled',
    ),
    true,
  )
  assert.equal(
    calls.audits.find(
      (entry) => entry.action === 'agents.run.settled' && entry.agentRunId === run.agentRunId,
    )?.status,
    'cancelled',
  )
  assert.equal(persisted.some((item) => item.status === 'awaiting-confirmation'), false)
  assert.equal(persisted.at(-1)?.status, 'cancelled')
  await assert.rejects(
    () => executor.confirmGate(run.agentRunId, 'approve'),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
})

test('执行器确认门：无等待门 confirmGate 抛 invalid_arguments（消息保持兼容）', async () => {
  const { gateway } = makeGateway({
    completeText: (_messages, signal) =>
      new Promise<AgentTextCompletion>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
      }),
  })
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'running', '运行中未到确认门')
  await assert.rejects(
    () => executor.confirmGate(run.agentRunId, 'approve'),
    (error: unknown) =>
      error instanceof AgentError &&
      error.code === 'invalid_arguments' &&
      error.message === '自主循环运行没有等待中的确认步骤',
  )
  await executor.cancelRun(run.agentRunId)
})

test('执行器排队：等待确认占用并发槽，放行后同账号排队运行被拉起', async () => {
  const { gateway, calls } = makeGateway()
  const executor = makeExecutor(gateway)
  const first = executor.run({ presetId: 'agent-artist', input: {instruction: '第一张' } }, 'desktop')
  await waitFor(() => executor.getRun(first.agentRunId).status === 'awaiting-confirmation', '首个运行进入等待确认')
  const second = executor.run({ presetId: 'agent-artist', input: {instruction: '第二张' } }, 'desktop')
  assert.equal(second.status, 'queued')
  assert.equal(executor.getRun(second.agentRunId).status, 'queued')
  assert.equal(executor.getRun(second.agentRunId).queuePosition, 1)
  assert.equal(calls.llm, 1)

  await executor.confirmGate(first.agentRunId, 'approve')
  await waitFor(() => executor.getRun(first.agentRunId).status === 'succeeded', '首个运行完成')
  await waitFor(() => executor.getRun(second.agentRunId).status === 'awaiting-confirmation', '第二个运行被拉起')
  assert.equal(calls.llm, 2)
  const t2iForSecond = calls.tools.filter(
    (call) => call.name === T2I_TOOL && call.token.agentRunId === second.agentRunId,
  )
  assert.equal(t2iForSecond.length, 0)
  await executor.cancelRun(second.agentRunId)
  await waitFor(
    () => calls.audits.some((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === second.agentRunId),
    '第二个运行取消收尾',
  )
})

test('执行器排队：等待中取消后同账号排队运行被拉起', async () => {
  const { gateway, calls } = makeGateway()
  const executor = makeExecutor(gateway)
  const first = executor.run({ presetId: 'agent-artist', input: {instruction: '第一张' } }, 'desktop')
  await waitFor(() => executor.getRun(first.agentRunId).status === 'awaiting-confirmation', '首个运行进入等待确认')
  const second = executor.run({ presetId: 'agent-artist', input: {instruction: '第二张' } }, 'desktop')
  assert.equal(second.status, 'queued')
  const cancelled = await executor.cancelRun(first.agentRunId)
  assert.equal(cancelled.status, 'cancelled')
  await waitFor(() => executor.getRun(second.agentRunId).status === 'awaiting-confirmation', '取消后第二个运行被拉起')
  assert.equal(calls.tools.some((call) => call.name === T2I_TOOL), false)
  await executor.cancelRun(second.agentRunId)
  await waitFor(
    () => calls.audits.some((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === first.agentRunId),
    '首个运行取消收尾',
  )
  await waitFor(
    () => calls.audits.some((entry) => entry.action === 'agents.run.settled' && entry.agentRunId === second.agentRunId),
    '第二个运行取消收尾',
  )
})

/**
 * 1114 D-13：流式射程覆盖**两条执行链**。上面的既有用例只驱动 `runFreeCreateChain` 本身，
 * 不证明这枚出口在生产路径上挂着——`agent-artist` 是经 `AgentExecutor` 起运行的，完整一条腿是
 * 「链 → 执行器注入的 emitToken → gateway.onToken」，所以下面这组的读数一律从网关的 `onToken`
 * 出口取、运行一律由执行器发起（只测循环链不证 `agent-artist` 挂上）。
 */
test('1114 D-13：自由创作链的分析步增量经执行器抵达网关出口，多帧只产生一次结算写', async () => {
  const json = suggestionJson()
  const chunks = [json.slice(0, 14), json.slice(14, 32), json.slice(32)]
  const { gateway, pushed, writes } = makeGateway({
    deltas: chunks.map((text) => ({ channel: 'content' as const, text })),
  })
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => executor.getRun(run.agentRunId).status === 'awaiting-confirmation', '自由创作链进入确认门')
  const analyze = executor.getRun(run.agentRunId).steps.find((step) => step.key === 'analyze')!
  assert.deepEqual(pushed.map((frame) => frame.channel), ['content', 'content', 'content'])
  assert.equal(new Set(pushed.map((frame) => frame.stepId)).size, 1, '一轮补全的增量只属于一枚步骤')
  assert.equal(pushed[0]!.stepId, analyze.stepId)
  assert.equal(pushed.map((frame) => frame.text).join(''), json)
  assert.equal(writes.get(analyze.stepId), 2, '落库只有开步与结算两次，推送帧不得追加')
  await executor.cancelRun(run.agentRunId)
})

test('1114 D-06：自由创作链的正文道与推理道分开送达，推理帧不并进正文', async () => {
  const { gateway, pushed } = makeGateway({
    deltas: [
      { channel: 'reasoning', text: '先定机位与冷调' },
      { channel: 'content', text: '{"positive": "雪夜城门' },
    ],
  })
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => pushed.length === 2, '两帧各按道推送')
  assert.deepEqual(pushed.map((frame) => `${frame.channel}:${frame.text}`), [
    'reasoning:先定机位与冷调',
    'content:{"positive": "雪夜城门',
  ])
  const analyze = executor.getRun(run.agentRunId).steps.find((step) => step.key === 'analyze')!
  // 结算正文取网关的返回体而非推送帧的拼接：半截 content 帧不得污染建议卡
  assert.equal(
    (analyze.output as { suggestion?: { positive?: string } }).suggestion?.positive,
    '雪夜城门高落差俯视图，蓝灰冷调，电影感体积光',
  )
  assert.equal((analyze.output as { reasoning?: string }).reasoning, '先定机位与冷调')
  await executor.cancelRun(run.agentRunId)
})

test('1114 R-05／R-12：自由创作链的推理原文与残缺标记随结算落盘，缺席即不写键', async () => {
  const withMeta = makeGateway({ replies: [suggestionJson()], reasoning: '先定主体，再定冷调与机位', incomplete: true })
  const drafted = makeChainRun(withMeta.gateway)
  await runFreeCreateChain(drafted.options)
  const settled = drafted.emitted.find((step) => step.key === 'analyze' && step.status === 'succeeded')!
  assert.deepEqual(Object.keys(settled.output ?? {}).sort(), ['incomplete', 'reasoning', 'suggestion', 'text'])

  const plain = makeGateway({ replies: [suggestionJson()] })
  const clean = makeChainRun(plain.gateway)
  await runFreeCreateChain(clean.options)
  const settledClean = clean.emitted.find((step) => step.key === 'analyze' && step.status === 'succeeded')!
  // 1114 D-14：正文自今批恒在场（解析成功即有 `positive`／`summary`），「不写键」只管推理与残缺两枚
  assert.deepEqual(Object.keys(settledClean.output ?? {}).sort(), ['suggestion', 'text'])
  assert.equal((settledClean.output as { reasoning?: unknown }).reasoning, undefined)
})

/**
 * 1114 D-14（用户 2026-12-17 拍板「补正文气泡」）：正文与建议卡**同源**——逐字段读同一枚已解析的
 * `suggestion`，空字段整行省略。原形制是结算步只写 `suggestion`，`agent-artist` 因此长不出正文气泡
 * （AC-19 停在 14/15）；重新解析模型原文会另生一条读法，卡片与气泡可能不一致，故此处按构造排除。
 */
test('1114 D-14：分析步正文逐字段取建议卡，负向为空即整行省略', async () => {
  const withNegative = makeGateway({ replies: [suggestionJson()] })
  const first = makeChainRun(withNegative.gateway)
  await runFreeCreateChain(first.options)
  const settled = first.emitted.find((step) => step.key === 'analyze' && step.status === 'succeeded')!
  const card = (settled.output as { suggestion: { positive: string; negative: string; summary: string } })
    .suggestion
  assert.deepEqual((settled.output as { text: string }).text.split('\n'), [
    `正向：${card.positive}`,
    `反向：${card.negative}`,
    `总结：${card.summary}`,
  ])

  const noNegative = makeGateway({ replies: [suggestionJson({ negative: '' })] })
  const second = makeChainRun(noNegative.gateway)
  await runFreeCreateChain(second.options)
  const settledNoNegative = second.emitted.find(
    (step) => step.key === 'analyze' && step.status === 'succeeded',
  )!
  assert.deepEqual((settledNoNegative.output as { text: string }).text.split('\n'), [
    `正向：${card.positive}`,
    `总结：${card.summary}`,
  ])
})

test('1114 AC-18：自由创作链在半截之后取消，已推送的正文随 cancelled 步骤落定并标不完整', async () => {
  const half = '{"positive": "雪夜城门'
  const { gateway, pushed, writes } = makeGateway({
    completeText: (_messages, signal, textOptions) => {
      textOptions?.onDelta?.({ channel: 'content', text: half })
      return new Promise<AgentTextCompletion>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
      })
    },
  })
  const executor = makeExecutor(gateway)
  const run = executor.run({ presetId: 'agent-artist', input: {instruction: '雪夜城门' } }, 'desktop')
  await waitFor(() => pushed.length > 0, '分析步推送了半截正文')
  const analyzeStepId = executor.getRun(run.agentRunId).steps.find((step) => step.key === 'analyze')!.stepId
  await executor.cancelRun(run.agentRunId)
  // 取消路径会把在途步骤就地改成 cancelled，「状态已是 cancelled」不证明 catch 分支的补写发生过——
  // 判据取第二次落库（开步 + 半截正文结算写），否则这条用例随时序抖动
  await waitFor(() => writes.get(analyzeStepId) === 2, '分析步随取消补写了半截正文')
  const analyze = executor.getRun(run.agentRunId).steps.find((step) => step.key === 'analyze')!
  assert.equal(analyze.status, 'cancelled')
  assert.equal((analyze.output as { text?: string }).text, half)
  assert.equal((analyze.output as { incomplete?: boolean }).incomplete, true)
  assert.equal(pushed[0]!.stepId, analyze.stepId)
})
