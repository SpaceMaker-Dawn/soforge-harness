import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL } from '@soforge/harness-tool'
import { AgentExecutor } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { type AgentGateway, type AgentPreset, type AgentToolCallToken } from '../src/preset.ts'
import { capabilitySurfaceOf, parseAgentReply } from '../src/loop.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'
import { AGENT_DISPATCH_TOOL_ID } from '../src/tools/dispatch-tools.ts'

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

async function settled(executor: AgentExecutor, agentRunId: string) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const snapshot = executor.getRun(agentRunId)
    if (snapshot.status !== 'queued' && snapshot.status !== 'running') return snapshot
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('run did not settle')
}

test('调用块解析：纯 JSON、围栏、前后说明文字与零调用', () => {
  assert.deepEqual(parseAgentReply('{"calls":[{"tool":"image.t2i","args":{"prompt":"a"}}]}'), {
    calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }],
    sawBlock: true,
  })
  assert.deepEqual(
    parseAgentReply('先说明。\n```json\n{"calls":[{"tool":"skill_load","args":{"name":"demo"}}]}\n```\n后记。'),
    { calls: [{ tool: 'skill_load', args: { name: 'demo' } }], sawBlock: true },
  )
  assert.deepEqual(parseAgentReply('本轮无需继续。'), { calls: [], sawBlock: false })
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
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run(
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
    const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
    const run = executor.run(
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
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run({ presetId: 'agent-loop', input: {instruction: '出两张图' } }, 'desktop')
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
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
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
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  const output = final.steps[0]!.output as Record<string, unknown>
  assert.equal(output.text, reply)
  assert.deepEqual(output.parsed, { info: { name: '测试' }, mainPrompt: 'p' })
  assert.equal(output.mainPrompt, 'p')
  assert.deepEqual((final.outputs as { structured?: unknown }).structured, { name: '测试' })
})

test('规划工具：enter_plan 不终止循环，exit_plan_mode 成功即收口且后续调用不执行', async () => {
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
  const enterExecutor = new AgentExecutor({ gateway: enter.gateway, registry: enterRegistry, policy: allowPolicy })
  const enterRun = enterExecutor.run(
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
  const exitExecutor = new AgentExecutor({ gateway: exit.gateway, registry: exitRegistry, policy: allowPolicy })
  const exitRun = exitExecutor.run(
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

test('取消在途运行：运行与进行中的步骤都落到 cancelled', async () => {
  const { gateway } = makeGateway({ hang: true })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  await new Promise((resolve) => setTimeout(resolve, 20))
  const cancelled = await executor.cancelRun(run.agentRunId)

  assert.equal(cancelled.status, 'cancelled')
  assert.equal(cancelled.steps[0]!.status, 'cancelled')
})

test('自主循环拒绝不在能力面里的工具', async () => {
  const { gateway, calls } = makeGateway({ replies: ['{"calls":[{"tool":"image.custom","args":{}}]}'] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'failed')
  assert.equal(final.error?.code, 'invalid_arguments')
  assert.deepEqual(calls.tools, [])
})

/**
 * 1098 I-07／I-08（AC-09／AC-10）：调度工具只随**非空可调集**进能力面，缺省与空数组都不进；
 * 集合缺省的预设强行发起 `dispatch_agent` 时，循环预检按既有面外串拒绝且不触达 `callTool`。
 * 第二条同时是 I-08 的装配锁：token 里的 `callerPresetId` 与子运行的 `dispatchedByRunId` 都真到得了宿主。
 */
test('调度工具面：集合缺省的预设看不到 dispatch_agent，强行调用按面外拒绝且不进管道', async () => {
  const surfaceOf = (patch: Record<string, unknown>) =>
    capabilitySurfaceOf(makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }], patch)).map((tool) => tool.id)
  assert.equal(surfaceOf({}).includes(AGENT_DISPATCH_TOOL_ID), false, '缺省集合不得并入调度工具')
  assert.equal(surfaceOf({ callablePresets: [] }).includes(AGENT_DISPATCH_TOOL_ID), false, '空数组不得并入调度工具')
  assert.deepEqual(surfaceOf({ callablePresets: ['agent-child'] }), [
    SKILL_LOAD_TOOL.id,
    ...PLAN_TOOL_IDS,
    AGENT_DISPATCH_TOOL_ID,
    'image.t2i',
  ])

  const { gateway, calls } = makeGateway({ replies: ['{"calls":[{"tool":"dispatch_agent","args":{"presetId":"agent-x","text":"去做"}}]}'] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset([{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }])] })
  const executor = new AgentExecutor({ gateway, registry, policy: allowPolicy })
  const run = executor.run({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop')
  const final = await settled(executor, run.agentRunId)

  assert.equal(final.status, 'failed')
  assert.equal(final.error?.code, 'invalid_arguments')
  assert.match(final.error?.message ?? '', /工具不在能力面内：dispatch_agent/)
  assert.deepEqual(calls.tools, [], '面外调用不得触达工具管道')
})

test('调度工具面：声明集合的预设可调起，token 带出 callerPresetId；子运行再带 dispatchedByRunId', async () => {
  const reply = '{"calls":[{"tool":"dispatch_agent","args":{"presetId":"agent-x","text":"去做"}}]}'
  const steps: AgentPreset['steps'] = [{ kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' }]
  const source = { list: () => [makePreset(steps, { callablePresets: ['agent-x'] })] }
  // 顶层运行：token 只带调用方身份，不带父运行 id
  const top = makeGateway({ replies: [reply, '{"calls":[]}'] })
  const topRegistry = new AgentRegistry()
  topRegistry.registerSource(source)
  const topExecutor = new AgentExecutor({ gateway: top.gateway, registry: topRegistry, policy: allowPolicy })
  const topLevel = await settled(topExecutor, topExecutor.run({ presetId: 'agent-loop', input: {instruction: 'x' } }, 'desktop').agentRunId)
  assert.equal(topLevel.status, 'succeeded')
  assert.deepEqual(top.calls.tools, [AGENT_DISPATCH_TOOL_ID])
  assert.equal(top.calls.tokens[0]!.callerPresetId, 'agent-loop', '调用方预设身份未随 token 出循环')
  assert.equal(top.calls.tokens[0]!.dispatchedByRunId, undefined, '顶层运行不得带父运行 id')

  // 子运行：执行器把内存记录位上的父 id 交给循环，循环原样并入 token（深度判据到得了宿主）
  const child = makeGateway({ replies: [reply, '{"calls":[]}'] })
  const childRegistry = new AgentRegistry()
  childRegistry.registerSource(source)
  const childExecutor = new AgentExecutor({ gateway: child.gateway, registry: childRegistry, policy: allowPolicy })
  const childSnapshot = await settled(childExecutor, childExecutor.run({ presetId: 'agent-loop', input: {instruction: 'x' }, dispatchedByRunId: 'run-parent' }, 'desktop').agentRunId)
  assert.equal(childSnapshot.status, 'succeeded')
  assert.equal('dispatchedByRunId' in childSnapshot, false, '父子关系不落快照（用户裁定：不落库）')
  assert.equal(child.calls.tokens[0]!.dispatchedByRunId, 'run-parent', '子运行的父 id 没经 token 交给宿主')
})

/**
 * 1114 I-07：循环链的增量腿。
 *
 * 这四条都跑在 `AgentExecutor` 上而不是直调 `runAgentLoop`——判据要的是**装配是否真挂上**
 * （循环 `emitToken` → 执行器 → `gateway.onToken`）：直调循环只能证明被包装体自己会回调，
 * 1097 第 18b/20 轮那类「写了但没挂上」正是这样躲过全绿闸门的。
 */
const CHAT_PRESET_STEPS: AgentPreset['steps'] = [
  { kind: 'llm', key: 'unused', title: '不再索引', instruction: 'x' },
]

function chatExecutor(gateway: AgentGateway) {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset(CHAT_PRESET_STEPS)] })
  return new AgentExecutor({ gateway, registry, policy: allowPolicy })
}

/** 同一枚网关配一条运行：执行器与 run id 成对返回，避免两个执行器错配同一运行 */
function chatRun(gateway: AgentGateway) {
  const executor = chatExecutor(gateway)
  return { executor, agentRunId: executor.run({ presetId: 'agent-loop', input: { instruction: 'x' } }, 'desktop').agentRunId }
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
  const turnStepId = executor.getRun(agentRunId).steps[0]!.stepId
  const cancelled = await executor.cancelRun(agentRunId)
  assert.equal(cancelled.status, 'cancelled')

  // `cancelRun` 只发中止信号，运行状态当场即为 cancelled；半截正文是循环 catch 分支里的第二次
  // 步骤写落定的，所以要等这枚写发生再读快照——按状态判收尾会读到还没补写的旧步骤
  for (let attempt = 0; attempt < 100 && writes.get(turnStepId) !== 2; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  assert.equal(writes.get(turnStepId), 2, '取消收尾未把半截正文落盘')
  const final = executor.getRun(agentRunId)
  assert.deepEqual(pushed.map((item) => item.text), ['已经看到的', '已经想到的'])
  assert.equal(final.steps[0]!.status, 'cancelled')
  assert.equal(final.steps[0]!.output?.text, '已经看到的', '取消把半截正文丢了（R-12 要求留住已看到的字）')
  assert.equal(final.steps[0]!.output?.reasoning, '已经想到的')
  assert.equal(final.steps[0]!.output?.incomplete, true)
})

/**
 * 1114 I-05：历史前缀腿。
 *
 * 同样跑在 `AgentExecutor` 上而不是直调循环——要证的是「执行器真的按会话取了数、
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
  const run = executor.run(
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
  const bareRun = bareExecutor.run(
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
  const legRun = legExecutor.run({ presetId: 'agent-loop', input: { instruction: 'x' } }, 'desktop')
  await settled(legExecutor, legRun.agentRunId)
  assert.equal(hits, 0, '无会话归属也去取历史，会把别的会话喂进请求')
  assert.deepEqual(
    (withLeg.requests[0] ?? []).map((message) => message.role),
    ['system', 'user'],
  )
})
