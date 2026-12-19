import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL, WORKSPACE_READ_TOOL_ID } from '@soforge/harness-tool'
import type { RunScheduler } from '../src/run-scheduler.ts'
import { schedulerOf } from './run-runtime.ts'
import { AgentRegistry } from '../src/registry.ts'
import { type AgentGateway, type AgentPreset, type AgentToolCallToken } from '../src/preset.ts'
import { BROKEN_BLOCK_RECOVERIES, capabilitySurfaceOf, parseAgentReply } from '../src/loop.ts'
import { REPORT_LONG_TASK_UNIT_TOOL_ID } from '../src/tools/long-task-tools.ts'
import { AGENT_IDENTITY_PRESETS, AGENT_IDENTITY_RECORDS } from '../src/identity.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'
import * as harnessAgent from '../src/index.ts'
import { existsSync } from 'node:fs'

/**
 * 1093 I-04：运行期自主循环。
 *
 * 这几条用例只咬实现方案 §I-04 的机械判据：调用块解析、一轮 N 调用、零调用完成、
 * 取消终态；宿主 session_events 的回环在 host 侧用例。
 */

const USER = 'user-1'
const allowPolicy = { assertCanRun() {} }

function makePreset(
  steps: AgentPreset['steps'] = [],
  descriptorPatch: Record<string, unknown> = {},
): AgentPreset {
  const descriptor = {
    presetId: 'agent-loop',
    name: '循环测试智能体',
    description: '负责验证自主循环的测试智能体',
    version: '1.0.0',
    capabilities: ['skills.invoke'] as const,
    available: true,
    toolWhitelist: ['image.t2i'],
    skillBindings: [{ skillId: 't2i', toolId: 'image.t2i', responsibilities: ['main-visual'] as const }],
    ...descriptorPatch,
  }
  return {
    descriptor: descriptor as AgentPreset['descriptor'],
    steps,
  }
}

function makeGateway(options: {
  replies?: readonly string[]
  hang?: boolean
  content?: string
  /** 1114 I-07：第 N 轮补全在返回之前先推这批增量（下标与 `replies` 对齐） */
  deltas?: readonly (readonly { channel: 'content' | 'reasoning'; text: string }[])[]
  /** 1114 R-05：结算读数携带的推理原文（缺席＝不写键，与真实适配层同形） */
  reasoning?: string
  /** 1114 R-12：流未收满的落定标记 */
  incomplete?: boolean
} = {}): {
  gateway: AgentGateway
  calls: { llm: number; tools: string[]; skills: string[]; tokens: AgentToolCallToken[] }
  emitted: Array<{ key: string; status: string; turnIndex?: number; callIndex?: number }>
  requests: Array<Array<{ role: string; content: string }>>
  /** 推送腿读数：网关 `onToken` 实际收到的每一帧 */
  pushed: Array<{ stepId: string; channel: string; text: string }>
  /** 每个 stepId 被 `persistStep` 写过的次数（判据「N 帧增量只产生一次结算写」） */
  writes: Map<string, number>
} {
  const calls = { llm: 0, tools: [] as string[], skills: [] as string[], tokens: [] as AgentToolCallToken[] }
  const emitted: Array<{ key: string; status: string; turnIndex?: number; callIndex?: number }> = []
  const requests: Array<Array<{ role: string; content: string }>> = []
  const pushed: Array<{ stepId: string; channel: string; text: string }> = []
  const writes = new Map<string, number>()
  let sequence = 0
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText(messages, signal, textOptions) {
      calls.llm += 1
      requests.push(messages.map((message) => ({ role: message.role, content: message.content })))
      for (const delta of options.deltas?.[calls.llm - 1] ?? []) textOptions?.onDelta?.(delta)
      if (options.hang) {
        await new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
        })
      }
      const text = options.replies?.[calls.llm - 1] ?? '{"calls":[]}'
      return {
        text,
        ...(options.reasoning ? { reasoning: options.reasoning } : {}),
        ...(options.incomplete ? { incomplete: true } : {}),
      }
    },
    async invokeSkill(args) {
      calls.skills.push(args.skillId)
      const runId = `skill-${++sequence}`
      return { runId, wait: async () => ({ status: 'succeeded', images: [] }) }
    },
    async callTool(name, _args, token) {
      calls.tools.push(name)
      calls.tokens.push(token)
      const runId = `tool-${++sequence}`
      return {
        runId,
        wait: async () => ({
          status: 'succeeded',
          images: [{
            runId,
            index: 0,
            filename: `${runId}.png`,
            url: `/artifacts/${runId}/0`,
            mimeType: 'image/png',
          }],
          ...(options.content ? { content: options.content } : {}),
        }),
      }
    },
    async readArtifact() {
      return { bytes: new Uint8Array([1]), mimeType: 'image/png' }
    },
    async persistRun() {},
    async persistStep(_userId, _agentRunId, step) {
      writes.set(step.stepId, (writes.get(step.stepId) ?? 0) + 1)
    },
    onStep(_agentRunId, step) {
      emitted.push({
        key: step.key,
        status: step.status,
        ...(typeof step.turnIndex === 'number' ? { turnIndex: step.turnIndex } : {}),
        ...(typeof step.callIndex === 'number' ? { callIndex: step.callIndex } : {}),
      })
    },
    onToken(_agentRunId, chunk) {
      pushed.push(chunk)
    },
    audit() {},
  }
  return { gateway, calls, emitted, requests, pushed, writes }
}

async function settled(executor: RunScheduler, agentRunId: string) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const snapshot = executor.get(USER, agentRunId)
    if (snapshot.status !== 'queued' && snapshot.status !== 'running') return snapshot
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('run did not settle')
}

test('调用块解析：纯 JSON、围栏、前后说明文字与零调用', () => {
  assert.deepEqual(parseAgentReply('{"calls":[{"tool":"image.t2i","args":{"prompt":"a"}}]}'), {
    calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }],
    sawBlock: true,
    sawBrokenBlock: false,
  })
  assert.deepEqual(
    parseAgentReply('先说明。\n```json\n{"calls":[{"tool":"skill_load","args":{"name":"demo"}}]}\n```\n后记。'),
    { calls: [{ tool: 'skill_load', args: { name: 'demo' } }], sawBlock: true, sawBrokenBlock: false },
  )
  assert.deepEqual(parseAgentReply('本轮无需继续。'), { calls: [], sawBlock: false, sawBrokenBlock: false })
})

/**
 * 1116：截断的调用块既不是「0 调用完成」也不能当终稿正文。
 * 实测：模型一次写十章，JSON 被输出上限截断，旧腿把它判成纯文本回复 ⇒ 运行标成功、
 * 气泡里铺出整坨协议字符。现在按 `sawBrokenBlock` 分流。
 */
test('调用块解析：截断的信封判为 broken，普通 JSON 正文不误伤', () => {
  const broken = parseAgentReply('{"calls":[{"tool":"write_article","args":{"content":"第一章正文')
  assert.equal(broken.calls.length, 0)
  assert.equal(broken.sawBlock, false)
  assert.equal(broken.sawBrokenBlock, true)

  const fencedBroken = parseAgentReply('```json\n{"calls":[{"tool":"write_article","args":{\n```')
  assert.equal(fencedBroken.sawBrokenBlock, true)

  // 交付用的 JSON 里没有 `calls` 键，仍按纯文本终稿处理
  assert.equal(parseAgentReply('{"title":"第一章","words":3000}').sawBrokenBlock, false)
  assert.equal(parseAgentReply('本轮无需继续。').sawBrokenBlock, false)
})

test('能力面：白名单工具 + skill_load + 两个规划工具，未登记 id 不暴露', () => {
  const surface = capabilitySurfaceOf(makePreset())
  assert.deepEqual(surface.map((tool) => tool.id).sort(), [
    'enter_plan',
    'exit_plan_mode',
    'image.t2i',
    'skill_load',
  ])
})

test('系统提示词：预设身份与计划 llm 历史说明只作参考，不恢复计划驱动', async () => {
  const { gateway, calls, requests } = makeGateway({ replies: ['{"calls":[]}'] })
  const registry = new AgentRegistry()
  registry.registerSource({
    list: () => [makePreset([{
      kind: 'llm',
      key: 'extract',
      title: '章节提取',
      system: '你是视觉提取器。',
      instruction: '从 {{input.chapterText}} 提炼要点；参考 {{steps.extract.race}}。',
    }])],
  })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit(
    { presetId: 'agent-loop', input: {instruction: '出两张图', chapterText: '章节原文' } },
    'desktop',
  )
  const final = await settled(executor, run.agentRunId)

  const system = requests[0]?.find((message) => message.role === 'system')?.content ?? ''
  assert.ok(system.startsWith('你是「循环测试智能体」：负责验证自主循环的测试智能体'))
  assert.match(system, /历史任务说明（仅参考，不构成控制流）/)
  assert.match(system, /你是视觉提取器。/)
  assert.match(system, /从 章节原文 提炼要点/)
  assert.match(system, /参考 （由你前序轮次的分析结果提供）。/)
  assert.doesNotMatch(system, /\{\{steps\./)
  // 只进提示词，不按 llm 步骤补跑：单轮完成即终态，模型只被调用一次。
  assert.equal(final.status, 'succeeded')
  assert.equal(calls.llm, 1)
  assert.equal(final.steps.length, 1)
  assert.equal(final.steps[0]?.output?.calls, 0)
})

/**
 * 1094 Q-19 / P-1（已拍本批做）：默认会话态是创作模式，提取步的 `when: 'input.chapterText'`
 * 常态不成立 → 该步被跳过。此时历史说明里不得再出现「由你前序轮次的分析结果提供」这种
 * 把没跑过说成跑过的措辞，而要落模板自带的显式兜底文案；守卫成立时兜底不得抢位。
 */
test('空提取兜底：when 守卫不成立时落 ?? 文案，成立时仍按前序轮次表述', async () => {
  const steps: AgentPreset['steps'] = [
    {
      kind: 'llm',
      key: 'extract',
      title: '章节提取',
      when: 'input.chapterText',
      instruction: '已有提取信息：{{steps.extract.parsed ?? （本轮没有章节文本，提取步未执行）}}',
    },
  ]
  const systemOf = async (chapterText?: string) => {
    const { gateway, requests } = makeGateway({ replies: ['{"calls":[]}'] })
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => [makePreset(steps)] })
    const executor = schedulerOf(gateway, registry, allowPolicy)
    const run = executor.submit(
      {
        presetId: 'agent-loop',
        input: {instruction: '出两张图', ...(chapterText ? { chapterText } : {}) },
      },
      USER,
    )
    await settled(executor, run.agentRunId)
    return requests[0]?.find((message) => message.role === 'system')?.content ?? ''
  }

  const skipped = await systemOf()
  assert.match(skipped, /已有提取信息：（本轮没有章节文本，提取步未执行）/)
  assert.doesNotMatch(skipped, /由你前序轮次的分析结果提供/)
  const kept = await systemOf('章节原文')
  assert.match(kept, /已有提取信息：（由你前序轮次的分析结果提供）/)
})

test('自主循环：一轮 N 个调用落成 N 条调用记录，零调用完成运行', async () => {
  const { gateway, calls, emitted } = makeGateway({
    replies: [
      '{"calls":[{"tool":"image.t2i","args":{"prompt":"a"}},{"tool":"image.t2i","args":{"prompt":"b"}}]}',
      '{"calls":[]}',
    ],
  })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: {instruction: '出两张图' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  assert.deepEqual(calls.tools, ['image.t2i', 'image.t2i'])
  assert.equal(calls.llm, 2)

  const callsSteps = final.steps.filter((step) => typeof step.callIndex === 'number')
  assert.deepEqual(
    callsSteps.map((step) => [step.turnIndex, step.callIndex, step.status]),
    [[1, 1, 'succeeded'], [1, 2, 'succeeded']],
  )
  const turnSteps = final.steps.filter((step) => typeof step.turnIndex === 'number' && step.callIndex == null)
  assert.deepEqual(turnSteps.map((step) => [step.turnIndex, step.status]), [[1, 'succeeded'], [2, 'succeeded']])
  assert.equal(((final.outputs as { images?: unknown[] }).images ?? []).length, 2)

  // agentStepEvent 的 step 载体：轮次与调用都带只增字段，调用记录成对出现
  const callEvents = emitted.filter((step) => typeof step.callIndex === 'number')
  assert.deepEqual(callEvents.map((step) => [step.key, step.status]), [
    ['turn-1-call-1', 'running'],
    ['turn-1-call-1', 'succeeded'],
    ['turn-1-call-2', 'running'],
    ['turn-1-call-2', 'succeeded'],
  ])
})

test('自主循环：回复没有调用块即完成，不调用任何工具且保留纯文本', async () => {
  const { gateway, calls } = makeGateway({ replies: ['任务已完成，没有需要调用的工具。'] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  assert.deepEqual(calls.tools, [])
  assert.equal(final.steps.length, 1)
  assert.equal(final.steps[0]!.output?.calls, 0)
  assert.equal(final.steps[0]!.output?.text, '任务已完成，没有需要调用的工具。')
  assert.equal(final.steps[0]!.output?.parsed, undefined)
})

test('自主循环：完成轮的 JSON 回复进入 parsed/平铺字段，outputs.structured 取到 info', async () => {
  const reply = '{"info":{"name":"测试"},"mainPrompt":"p"}'
  const { gateway } = makeGateway({ replies: [reply] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  const output = final.steps[0]!.output as Record<string, unknown>
  assert.equal(output.text, reply)
  assert.deepEqual(output.parsed, { info: { name: '测试' }, mainPrompt: 'p' })
  assert.equal(output.mainPrompt, 'p')
  assert.deepEqual((final.outputs as { structured?: unknown }).structured, { name: '测试' })
})

/** 1131 R-03 对照臂：未声明 `longTask` 的运行仍是 1093 I-05 的「提交计划即收口」。 */
test('规划工具（非长任务对照臂）：enter_plan 不终止循环，exit_plan_mode 成功即收口且后续调用不执行', async () => {
  const enter = makeGateway({
    replies: [
      '{"calls":[{"tool":"enter_plan","args":{}},{"tool":"image.t2i","args":{"prompt":"a"}}]}',
      '{"calls":[]}',
    ],
  })
  const enterRegistry = new AgentRegistry()
  enterRegistry.registerSource({
    list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])],
  })
  const enterExecutor = schedulerOf(enter.gateway, enterRegistry, allowPolicy)
  const enterRun = enterExecutor.submit(
    { presetId: 'agent-loop', input: {instruction: '先规划' } },
    'desktop',
  )
  const enterFinal = await settled(enterExecutor, enterRun.agentRunId)
  assert.equal(enterFinal.status, 'succeeded')
  assert.deepEqual(enter.calls.tools, ['enter_plan', 'image.t2i'])
  assert.equal(enter.calls.llm, 2)

  const exit = makeGateway({
    replies: [
      '{"calls":[{"tool":"exit_plan_mode","args":{"plan":"# 计划"}},{"tool":"image.t2i","args":{"prompt":"b"}}]}',
    ],
  })
  const exitRegistry = new AgentRegistry()
  exitRegistry.registerSource({
    list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])],
  })
  const exitExecutor = schedulerOf(exit.gateway, exitRegistry, allowPolicy)
  const exitRun = exitExecutor.submit(
    { presetId: 'agent-loop', input: {instruction: '提交计划' } },
    'desktop',
  )
  const exitFinal = await settled(exitExecutor, exitRun.agentRunId)
  assert.equal(exitFinal.status, 'succeeded')
  assert.deepEqual(exit.calls.tools, ['exit_plan_mode'])
  assert.equal(exit.calls.llm, 1)
  // 同一回复里的第二个调用不再执行，也没有第二条调用记录。
  assert.equal(exitFinal.steps.filter((step) => typeof step.callIndex === 'number').length, 1)
})

/**
 * 1131 R-03：声明 `longTask` 的运行**不在提交计划处收口**——`exit_plan_mode` 成功后同一回复里的
 * 后续调用必须照常执行，循环一路走到「零调用的那一轮」才 completed（否则一次运行只交付一份计划，
 * 与 `docs/DESIGN-LONG-TASK-SPEC.md` §2 的流程图相抵）。对照臂见上一例：两态配对才咬得住这条腿。
 */
test('规划工具（长任务臂）：声明 longTask 的运行提交计划后不断链，同轮后续调用继续执行', async () => {
  const preset = makePreset([], { longTask: { maxTurns: 4 } })
  const { gateway, calls } = makeGateway({
    replies: [
      '{"calls":[{"tool":"enter_plan","args":{}}]}',
      '{"calls":[{"tool":"exit_plan_mode","args":{"plan":"# 计划\\n- [ ] 第一章"}},{"tool":"image.t2i","args":{"prompt":"提交计划后仍须执行"}}]}',
      '{"calls":[]}',
    ],
  })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '写十章' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  assert.deepEqual(calls.tools, ['enter_plan', 'exit_plan_mode', 'image.t2i'], '提交计划后同轮后续调用被跳过＝长任务断链')
  assert.equal(calls.llm, 3, '提交计划即收口＝这一次运行没有走到交付清单')
  assert.equal(final.steps.filter((step) => typeof step.callIndex === 'number').length, 3)
})

test('取消在途运行：运行与进行中的步骤都落到 cancelled', async () => {
  const { gateway } = makeGateway({ hang: true })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  await new Promise((resolve) => setTimeout(resolve, 20))
  const cancelled = await executor.cancel(USER, run.agentRunId)

  assert.equal(cancelled.status, 'cancelled')
  assert.equal(cancelled.steps[0]!.status, 'cancelled')
})

test('自主循环拒绝不在能力面里的工具', async () => {
  const { gateway, calls } = makeGateway({ replies: ['{"calls":[{"tool":"image.custom","args":{}}]}'] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'failed')
  assert.equal(final.error?.code, 'invalid_arguments')
  assert.deepEqual(calls.tools, [])
})

/**
 * 1117 I-03（原 AC-09／AC-10 的反向锁）＋ I-02（声明位随之删除）：四条同咬一处能力面出口——
 * ① 调起工具模块不在册；② 包出口不再再导出该族符号；③ 在册描述符都不带 `callablePresets` 键；
 * ④ 按旧形制把该键塞进描述符，能力面仍逐字相等（＝无任何消费腿读它，正是原「并入工具」那一格的反向）。
 * ③ 之前这里是「声明位仍在但无人能调」的中间态判据，I-02 落码后该前提不再成立，故补 ③ 而非沿用。
 */
test('调起工具面退场：模块与包出口退场，声明位删除且旧键无消费腿', () => {
  const surfaceOf = (patch: Record<string, unknown>) =>
    capabilitySurfaceOf(makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }], patch)).map((tool) => tool.id)
  assert.equal(existsSync(new URL('../src/tools/dispatch-tools.ts', import.meta.url)), false, '调起工具模块应已整件退场')
  for (const symbol of ['AGENT_DISPATCH_TOOL_ID', 'DISPATCH_AGENT_TOOL', 'DISPATCH_TOOLS', 'DISPATCH_TOOL_IDS', 'isDispatchToolId', 'dispatchRunInputOf']) {
    assert.equal(symbol in harnessAgent, false, `包出口仍在再导出 ${symbol}`)
  }
  for (const record of AGENT_IDENTITY_RECORDS) {
    const descriptor = AGENT_IDENTITY_PRESETS[record.id].descriptor
    assert.equal('callablePresets' in descriptor, false, `${record.id} 的描述符仍在带 callablePresets`)
  }
  assert.deepEqual(surfaceOf({}), [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS, 'image.t2i'])
  assert.deepEqual(surfaceOf({ callablePresets: ['agent-child'] }), surfaceOf({}), '可调集声明不得再改变能力面')
})

/**
 * 1114 I-07：循环链的增量腿。
 *
 * 这四条都跑在 `RunScheduler` + `AgentExecutor` 上而不是直调 `runAgentLoop`——判据要的是**装配是否真挂上**
 * （循环 `emitToken` → 执行器 → `gateway.onToken`）：直调循环只能证明被包装体自己会回调，
 * 1097 第 18b/20 轮那类「写了但没挂上」正是这样躲过全绿闸门的。
 */
const CHAT_PRESET_STEPS: AgentPreset['steps'] = [
  { kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' },
]

function chatExecutor(gateway: AgentGateway) {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset(CHAT_PRESET_STEPS)] })
  return schedulerOf(gateway, registry, allowPolicy)
}

/** 同一枚网关配一条运行：执行器与 run id 成对返回，避免两个执行器错配同一运行 */
function chatRun(gateway: AgentGateway) {
  const executor = chatExecutor(gateway)
  return { executor, agentRunId: executor.submit({ presetId: 'agent-loop', input: { instruction: 'x' } }, 'desktop').agentRunId }
}

test('1114 增量腿：一轮多帧按道推送，合并正文等于结算正文，且只产生一次结算写', async () => {
  const frames = [
    { channel: 'content' as const, text: '银发' },
    { channel: 'reasoning' as const, text: '先确认主体' },
    { channel: 'content' as const, text: '少女站在' },
    { channel: 'content' as const, text: '庭院里。' },
  ]
  const { gateway, pushed, writes } = makeGateway({
    replies: ['银发少女站在庭院里。'],
    deltas: [frames],
  })
  const { executor, agentRunId } = chatRun(gateway)
  const final = await settled(executor, agentRunId)
  const turnStep = final.steps[0]!

  // 推送腿真挂上了网关成员：帧数与道别逐字对得上（漏挂时 pushed 恒空，此断言即红）
  assert.deepEqual(pushed.map((item) => [item.channel, item.text]), frames.map((f) => [f.channel, f.text]))
  assert.equal([...new Set(pushed.map((item) => item.stepId))].length, 1, '同一轮增量必须归到同一枚 stepId')
  assert.equal(turnStep.stepId, pushed[0]!.stepId, '推送的 stepId 不是本轮 llm 步骤')
  assert.equal(pushed.filter((item) => item.channel === 'content').map((item) => item.text).join(''), turnStep.output?.text)
  // 帧不落盘：一轮的步骤写只有「开步」与「结算」两次，与帧数无关
  assert.equal(writes.get(turnStep.stepId), 2, `增量进了持久化腿（写入 ${writes.get(turnStep.stepId)} 次）`)
})

test('1114 R-05：推理原文随结算步落盘；网关未给该字段时 output 里没有 reasoning 键', async () => {
  const withReasoning = makeGateway({
    replies: ['终稿正文'],
    deltas: [[{ channel: 'content', text: '终稿正文' }, { channel: 'reasoning', text: '按 10 头身补齐' }]],
    reasoning: '按 10 头身补齐',
  })
  const firstRun = chatRun(withReasoning.gateway)
  const settledWith = await settled(firstRun.executor, firstRun.agentRunId)
  assert.equal(settledWith.steps[0]!.output?.reasoning, '按 10 头身补齐')

  const without = makeGateway({ replies: ['终稿正文'], deltas: [[{ channel: 'content', text: '终稿正文' }]] })
  const secondRun = chatRun(without.gateway)
  const settledWithout = await settled(secondRun.executor, secondRun.agentRunId)
  assert.equal('reasoning' in (settledWithout.steps[0]!.output ?? {}), false, '缺席即不写键：空思考区不该凭空出现')
})

test('1114 R-12：流未收满时结算步带 incomplete，正常收满不带该键', async () => {
  const cut = makeGateway({ replies: ['写到一半'], incomplete: true })
  const cutRun = chatRun(cut.gateway)
  const cutFinal = await settled(cutRun.executor, cutRun.agentRunId)
  assert.equal(cutFinal.steps[0]!.output?.incomplete, true)
  assert.equal(cutFinal.status, 'succeeded', '残缺落定不是运行失败')

  const whole = makeGateway({ replies: ['完整回复'] })
  const wholeRun = chatRun(whole.gateway)
  const wholeFinal = await settled(wholeRun.executor, wholeRun.agentRunId)
  assert.equal('incomplete' in (wholeFinal.steps[0]!.output ?? {}), false)
})

test('1114 AC-18：取消发生在半截之后，已推送的正文随 cancelled 步骤落定并标不完整', async () => {
  const { gateway, pushed, writes } = makeGateway({
    hang: true,
    deltas: [[{ channel: 'content', text: '已经看到的' }, { channel: 'reasoning', text: '已经想到的' }]],
  })
  const { executor, agentRunId } = chatRun(gateway)
  await new Promise((resolve) => setTimeout(resolve, 20))
  const turnStepId = executor.get(USER, agentRunId).steps[0]!.stepId
  const cancelled = await executor.cancel(USER, agentRunId)
  assert.equal(cancelled.status, 'cancelled')

  // `cancelRun` 只发中止信号，运行状态当场即为 cancelled；半截正文是循环 catch 分支里的第二次
  // 步骤写落定的，所以要等这枚写发生再读快照——按状态判收尾会读到还没补写的旧步骤
  for (let attempt = 0; attempt < 100 && writes.get(turnStepId) !== 2; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.equal(writes.get(turnStepId), 2, '取消收尾未把半截正文落盘')
  const final = executor.get(USER, agentRunId)
  assert.deepEqual(pushed.map((item) => item.text), ['已经看到的', '已经想到的'])
  assert.equal(final.steps[0]!.status, 'cancelled')
  assert.equal(final.steps[0]!.output?.text, '已经看到的', '取消把半截正文丢了（R-12 要求留住已看到的字）')
  assert.equal(final.steps[0]!.output?.reasoning, '已经想到的')
  assert.equal(final.steps[0]!.output?.incomplete, true)
})

/**
 * 1114 I-05：历史前缀腿。
 *
 * 同样跑在 `RunScheduler` + `AgentExecutor` 上而不是直调循环——要证的是「执行器真的按会话取了数、
 * 循环真的把它排在本次输入之前」这两处接缝；直调 `runAgentLoop(options.history)` 只能
 * 证明被包装体自己会拼消息。
 */
test('1114 I-05 历史前缀：执行时按会话取数，排在本次输入之前', async () => {
  const { gateway, requests } = makeGateway({ replies: ['{"calls":[]}'] })
  const historyCalls: Array<{ sessionId: string; excludeRunId?: string }> = []
  gateway.sessionHistory = (sessionId, excludeRunId) => {
    historyCalls.push({ sessionId, ...(excludeRunId === undefined ? {} : { excludeRunId }) })
    return [
      { role: 'user', content: '第一问：主角是谁' },
      { role: 'assistant', content: '第一答：血族猎手' },
    ]
  }
  const executor = chatExecutor(gateway)
  const run = executor.submit(
    { presetId: 'agent-loop', input: { instruction: '给我一个开头', sessionId: 'sess-1' } },
    'desktop',
  )
  await settled(executor, run.agentRunId)

  assert.deepEqual(historyCalls, [{ sessionId: 'sess-1', excludeRunId: run.agentRunId }])
  const messages = requests[0] ?? []
  assert.deepEqual(
    messages.map((message) => message.role),
    ['system', 'user', 'assistant', 'user'],
    '历史没接进消息，或位置错了（必须在本次输入之前）',
  )
  assert.equal(messages[1]?.content, '第一问：主角是谁')
  assert.equal(messages[2]?.content, '第一答：血族猎手')
  // 本次输入仍是最后一条 user，且保持既有的「运行输入：」形制
  assert.match(messages[3]?.content ?? '', /^运行输入：/)
  assert.ok((messages[3]?.content ?? '').includes('给我一个开头'))
})

test('1114 I-05 没挂历史腿／没有会话归属时，消息形状与改动前逐字一致', async () => {
  // ① 装配没挂 `sessionHistory`（例如未配历史上限的宿主）：只有 system + 本次输入
  const bare = makeGateway({ replies: ['{"calls":[]}'] })
  const bareExecutor = chatExecutor(bare.gateway)
  const bareRun = bareExecutor.submit(
    { presetId: 'agent-loop', input: { instruction: 'x', sessionId: 'sess-1' } },
    'desktop',
  )
  await settled(bareExecutor, bareRun.agentRunId)
  assert.deepEqual(
    (bare.requests[0] ?? []).map((message) => message.role),
    ['system', 'user'],
  )

  // ② 挂了腿但运行没有会话归属（MCP 面／无会话调用）：一次都不调用
  const withLeg = makeGateway({ replies: ['{"calls":[]}'] })
  let hits = 0
  withLeg.gateway.sessionHistory = () => {
    hits += 1
    return []
  }
  const legExecutor = chatExecutor(withLeg.gateway)
  const legRun = legExecutor.submit({ presetId: 'agent-loop', input: { instruction: 'x' } }, 'desktop')
  await settled(legExecutor, legRun.agentRunId)
  assert.equal(hits, 0, '无会话归属也去取历史，会把别的会话喂进请求')
  assert.deepEqual(
    (withLeg.requests[0] ?? []).map((message) => message.role),
    ['system', 'user'],
  )
})

/**
 * 1116：截断调用块的运行期分流。
 *
 * 旧行为是「解析失败 ⇒ 0 调用 ⇒ 纯文本终稿」，于是运行标成功、气泡铺出整坨协议 JSON，
 * 长任务在这一步静默夭折。现在按补救轮处理，超过上限才按失败收口。
 */
test('截断调用块走补救轮：不写终稿正文、补救提示进历史、运行仍可收口', async () => {
  const broken = '{"calls":[{"tool":"write_article","args":{"content":"第一章正文'
  const { gateway, calls, requests } = makeGateway({ replies: [broken, '{"calls":[]}'] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([], { toolWhitelist: ['image.t2i', 'write_article'] })] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '续写十章' } }, USER)
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  assert.equal(calls.llm, 2)
  const turn1 = final.steps.find((step) => step.key === 'turn-1')
  // 半截协议 JSON 不写 `text`：它既是气泡的内容源，也会顺着历史腿喂回模型
  assert.equal(turn1?.output?.text, undefined)
  assert.equal(turn1?.output?.broken, true)
  assert.equal(turn1?.output?.incomplete, true)
  const second = requests[1] ?? []
  assert.ok(
    second.some((message) => message.role === 'user' && message.content.includes('调用块没有闭合')),
    '补救提示未进第二轮消息',
  )
  assert.ok(
    second.some((message) => message.role === 'assistant' && message.content.includes('write_article')),
    '上一轮的截断原文未随历史带回',
  )
})

test('连续截断超过补救上限按执行失败收口，不把未完成说成完成', async () => {
  const broken = '{"calls":[{"tool":"write_article","args":{"content":"正文'
  const replies = Array.from({ length: BROKEN_BLOCK_RECOVERIES + 2 }, () => broken)
  const { gateway, calls } = makeGateway({ replies })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([], { toolWhitelist: ['image.t2i', 'write_article'] })] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '续写十章' } }, USER)
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'failed')
  // 补救 N 次之后那一轮直接抛错，不再烧完整个轮次预算
  assert.equal(calls.llm, BROKEN_BLOCK_RECOVERIES + 1)
  assert.match(final.error?.message ?? '', /未闭合的调用块/)
})

/** 1116：交付格式与长任务规则是所有预设共享的，落盘细则只在能力面真有写盘工具时出现。 */
test('系统提示词带交付格式与长任务分步规则，写盘细则按能力面出现', async () => {
  const systemOf = async (preset: AgentPreset) => {
    const { gateway, requests } = makeGateway({ replies: ['{"calls":[]}'] })
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => [preset] })
    const executor = schedulerOf(gateway, registry, allowPolicy)
    const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '出两张图' } }, USER)
    await settled(executor, run.agentRunId)
    return requests[0]?.find((message) => message.role === 'system')?.content ?? ''
  }

  const plain = await systemOf(makePreset())
  assert.match(plain, /交付正文格式（面向用户的回答一律遵守）/)
  assert.match(plain, /一行只写一件事/)
  assert.match(plain, /回答里不得出现 JSON/)
  assert.match(plain, /长任务分步推进/)
  assert.match(plain, /一轮只写一章、只出一张图/)
  assert.match(plain, /不要以「超出上限」「一次写不完」为由收口/)
  assert.doesNotMatch(plain, /写进落盘工具的正文/)

  const writer = await systemOf(makePreset([], { toolWhitelist: ['image.t2i', 'write_article'] }))
  assert.match(writer, /写进落盘工具的正文用真实换行分段/)
})

/**
 * Agent Long Task 规范：预设级 `longTask` 覆写位在循环链上的四个生效点——
 * 回合预算驱动循环上界与超限文案（同源）、提示词注入实际预算/单元体量/读取白名单/进度档位、
 * 读工具只在非空 `readScope` 时进入能力面、readScope 随每次 callTool token 传到调用边界。
 */
test('Agent Long Task：longTask 覆写回合上限、提示词与 readScope token；读工具按 readScope 暴露', async () => {
  const longTask = { maxTurns: 2, unitChars: 500, readScope: ['outputs/articles'], progressMode: 'unit' }
  const arming = makePreset([], { longTask })
  assert.deepEqual(
    capabilitySurfaceOf(arming).map((tool) => tool.id),
    [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS, REPORT_LONG_TASK_UNIT_TOOL_ID, WORKSPACE_READ_TOOL_ID, 'image.t2i'],
  )
  assert.equal(
    capabilitySurfaceOf(makePreset()).some((tool) => tool.id === WORKSPACE_READ_TOOL_ID),
    false,
    '未声明 readScope 的预设不应暴露 read_workspace',
  )

  const loopingCall = '{"calls":[{"tool":"skill_load","args":{"name":"demo"}}]}'
  const { gateway, calls, requests } = makeGateway({ replies: [loopingCall, loopingCall, loopingCall] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [arming] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '写十章' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'failed')
  assert.match(final.error?.message ?? '', /超过最大轮次（2）/)
  assert.equal(calls.llm, 2, '循环上界未取 longTask.maxTurns')
  for (const token of calls.tokens) {
    assert.deepEqual(token.readScope, ['outputs/articles'], 'readScope 未随 callTool token 带到调用边界')
    assert.equal(token.unitTracking, true, '声明的 longTask 未随 token 启用单元跟踪')
    assert.equal(token.longTaskMaxTurns, 2, '解析后的回合预算未随 token 交宿主做计划预算预检')
    assert.equal(token.longTaskUnitChars, 500, '解析后的单元体量未随 token 交宿主做计划预算预检')
    assert.equal(token.longTaskProgressMode, 'unit', '解析后的进度档位未随 token 到调用边界（off 档无处生效）')
  }
  const system = requests[0]?.find((message) => message.role === 'system')?.content ?? ''
  assert.match(system, /最多 2 轮/)
  assert.match(system, /约 500 字/)
  assert.match(system, /outputs\/articles/)
  assert.match(system, /每完成一个交付单元回报一次/)
  assert.match(system, /每开始一个单元调用 report_unit/)
  assert.match(system, /artifactPath/)
})

/**
 * 1131 R-05：`progressMode` 只有随每次 `callTool` 的 token 带到调用边界，宿主才可能按档位真实
 * 收口事件写入（此前该档位在 `host/src`／渲染层读点为 0，三档只差一句提示词）。
 * 未声明 `longTask` 的运行不得凭空带上这一键（与 `unitTracking` 同一「声明即投影」口径）。
 */
test('Agent Long Task：progressMode 随 callTool token 到边界（off／unit 如实带出，未声明不写键）', async () => {
  const arms: Array<{ label: string; patch: Record<string, unknown>; expected: 'off' | 'unit' | undefined }> = [
    { label: 'off', patch: { longTask: { progressMode: 'off' } }, expected: 'off' },
    { label: 'unit', patch: { longTask: { progressMode: 'unit' } }, expected: 'unit' },
    { label: '未声明 longTask', patch: {}, expected: undefined },
  ]
  for (const arm of arms) {
    const { gateway, calls } = makeGateway({ replies: ['{"calls":[{"tool":"image.t2i","args":{"prompt":"x"}}]}', '{"calls":[]}'] })
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => [makePreset([], arm.patch)] })
    const executor = schedulerOf(gateway, registry, allowPolicy)
    const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '一次运行' } }, 'desktop')
    const final = await settled(executor, run.agentRunId)
    assert.equal(final.status, 'succeeded', `${arm.label}：运行未正常收口`)
    assert.ok(calls.tokens.length > 0, `${arm.label}：没有 callTool token 可取读数`)
    for (const token of calls.tokens) {
      assert.equal(token.longTaskProgressMode, arm.expected, `${arm.label}：token 档位读数与预设声明不符`)
    }
  }
})

test('Agent Long Task 声明校验：非法字段被门禁拒，运行期解析按字段回落默认', () => {
  assert.deepEqual(harnessAgent.longTaskPolicyProblems(undefined), [])
  assert.deepEqual(harnessAgent.longTaskPolicyProblems({ maxTurns: 18, unitChars: 1200, readScope: ['outputs/articles'], progressMode: 'unit' }), [])
  assert.ok(harnessAgent.longTaskPolicyProblems({ maxTurns: 0 }).some((item) => /maxTurns/.test(item)))
  assert.ok(harnessAgent.longTaskPolicyProblems({ extra: true }).some((item) => /未知键/.test(item)))
  assert.ok(harnessAgent.longTaskPolicyProblems({ readScope: ['../secret'] }).some((item) => /readScope/.test(item)))
  assert.ok(harnessAgent.longTaskPolicyProblems({ readScope: ['/abs'] }).some((item) => /readScope/.test(item)))
  assert.ok(harnessAgent.longTaskPolicyProblems({ progressMode: 'often' }).some((item) => /progressMode/.test(item)))
  const resolved = harnessAgent.resolveLongTaskPolicy({ maxTurns: -1, readScope: ['../x'] })
  assert.equal(resolved.maxTurns, 24)
  assert.deepEqual(resolved.readScope, [], '非法 readScope 整表清空（fail closed＝不可读）')
  assert.equal(resolved.progressMode, 'unit')
})

/**
 * Agent Long Task 规范：确认门落单元边界（运行面）。
 * 规则：单元执行中只有交付产物工具（write_article／图像工具）的 ask 可视为完成后确认，且每单元最多一次；
 * 非产物 ask 在活动单元中判「门落单元中间」；档位覆盖 allow/deny 时不产生确认，跳过边界判据。
 */
test('Agent Long Task 确认门边界：单元完成后产物确认放行（每单元一次），先 report_unit 收口再进下一单元', async () => {
  const preset = makePreset([], { longTask: { maxTurns: 6 }, toolWhitelist: ['write_article', 'image.t2i'] })
  const replies = [
    '{"calls":[{"tool":"report_unit","args":{"key":"item-1","status":"running"}},{"tool":"write_article","args":{"title":"第一章","content":"正文"}}]}',
    '{"calls":[{"tool":"report_unit","args":{"key":"item-1","status":"done"}}]}',
    '{"calls":[{"tool":"report_unit","args":{"key":"item-2","status":"running"}},{"tool":"image.t2i","args":{"prompt":"一张图"}}]}',
    '{"calls":[{"tool":"report_unit","args":{"key":"item-2","status":"done"}}]}',
    '{"calls":[]}',
  ]
  const { gateway, calls } = makeGateway({ replies })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '写两章' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)
  assert.equal(final.status, 'succeeded')
  assert.equal(calls.tools.filter((tool) => tool === 'write_article').length, 1)
  assert.equal(calls.tools.filter((tool) => tool === 'image.t2i').length, 1)
})

test('Agent Long Task 确认门边界：同一活动单元第二次产物 ask 被拒（先 report_unit(done) 才能开始下一单元）', async () => {
  const preset = makePreset([], { longTask: { maxTurns: 6 }, toolWhitelist: ['write_article', 'image.t2i'] })
  const replies = [
    '{"calls":[{"tool":"report_unit","args":{"key":"item-1","status":"running"}},{"tool":"write_article","args":{"title":"一","content":"正文一"}},{"tool":"write_article","args":{"title":"二","content":"正文二"}}]}',
  ]
  const { gateway, calls } = makeGateway({ replies })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '写两章' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)
  assert.equal(final.status, 'failed')
  assert.match(final.error?.message ?? '', /最多在完成后确认一次/)
  assert.deepEqual(calls.tools, ['report_unit', 'write_article'], '被拒的第二次产物 ask 不得触达网关')
})

test('Agent Long Task 确认门边界：档位覆盖 allow（免应答）时不按确认门拦截', async () => {
  const preset = makePreset([], { longTask: { maxTurns: 6 }, toolWhitelist: ['write_article', 'image.t2i'] })
  const replies = [
    '{"calls":[{"tool":"report_unit","args":{"key":"item-1","status":"running"}},{"tool":"write_article","args":{"title":"一","content":"正文一"}},{"tool":"write_article","args":{"title":"二","content":"正文二"}}]}',
    '{"calls":[]}',
  ]
  const { gateway, calls } = makeGateway({ replies })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  const executor = schedulerOf(gateway, registry, allowPolicy)
  const run = executor.submit({ presetId: 'agent-loop', input: { instruction: '写两章' } }, 'desktop', { policyOverride: 'allow' })
  const final = await settled(executor, run.agentRunId)
  assert.equal(final.status, 'succeeded')
  assert.equal(calls.tools.filter((tool) => tool === 'write_article').length, 2)
})
