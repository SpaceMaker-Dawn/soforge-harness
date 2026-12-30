import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type {
  AgentRunInput,
  AgentRunSnapshot,
  AgentRunUsage,
  AgentStepSnapshot,
} from '@soforge/harness-protocol'
import { AgentExecutor } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { RunScheduler } from '../src/run-scheduler.ts'
import { AgentHookRegistry } from '../src/hooks.ts'
import { runAgentLoop } from '../src/loop.ts'
import { longTaskPolicyProblems } from '../src/long-task.ts'
import {
  AgentError,
  type AgentGateway,
  type AgentPreset,
  type AgentRunBudget,
  type AgentTextUsage,
} from '../src/preset.ts'

/**
 * 1135 I-10（AC-05 / AC-06 / AC-07 / AC-08 · agent 包侧）：
 * 预算三轴（回合／Token／时长）与用量快照（内存侧）的定向单测。
 *
 * - 直调 `runAgentLoop` 覆盖三轴判定、检查点位置、消息逐字与 `AgentError.usage`；
 * - 经真 `AgentExecutor` + `RunScheduler` 覆盖内存快照 `record.snapshot.usage` 的写入。
 * 夹具复用 `loop.test.ts` ／ `executor.test.ts` ／ `governance.test.ts` 的假网关与预设形状。
 */

const USER = 'user-1'
const TOOL_CALL_REPLY = '{"calls":[{"tool":"image.t2i","args":{"prompt":"a"}}]}'
const LOOPING_REPLY = '{"calls":[{"tool":"skill_load","args":{"name":"demo"}}]}'

function makePreset(descriptorPatch: Record<string, unknown> = {}): AgentPreset {
  return {
    descriptor: {
      presetId: 'agent-budget',
      name: '预算测试智能体',
      description: '验证预算三轴与用量快照',
      version: '1.0.0',
      capabilities: ['skills.invoke'],
      available: true,
      toolWhitelist: ['image.t2i'],
      skillBindings: [{ skillId: 't2i', toolId: 'image.t2i', responsibilities: ['main-visual'] }],
      ...descriptorPatch,
    } as AgentPreset['descriptor'],
    steps: [],
  }
}

interface GatewayOptions {
  replies?: readonly string[]
  usages?: readonly (AgentTextUsage | undefined)[]
  /** `completeText` 返回前回调（用于在「模型回复后」检查点前推进注入时钟） */
  onComplete?: (callNumber: number) => void
  /** 假工具 `wait()` 返回前回调（用于把工具调用等待计入时长） */
  onToolWait?: (callNumber: number) => void
}

function makeGateway(options: GatewayOptions = {}) {
  let llmCalls = 0
  let toolSequence = 0
  let latestSnapshot: AgentRunSnapshot | undefined
  const toolCalls: string[] = []
  const persistedSteps: AgentStepSnapshot[] = []
  const persistedRuns: AgentRunSnapshot[] = []
  const events: Array<{ sessionId: string; kind: string; payload: Record<string, unknown> }> = []
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText() {
      llmCalls += 1
      options.onComplete?.(llmCalls)
      const text = options.replies?.[llmCalls - 1] ?? '{"calls":[]}'
      const usage = options.usages?.[llmCalls - 1]
      return { text, ...(usage ? { usage } : {}) }
    },
    async invokeSkill() {
      throw new AgentError('execution_failed', '测试桩不调用技能')
    },
    async callTool(name) {
      toolCalls.push(name)
      const runId = `tool-${++toolSequence}`
      const callNumber = toolCalls.length
      return {
        runId,
        wait: async () => {
          options.onToolWait?.(callNumber)
          return { status: 'succeeded', images: [], content: 'ok' }
        },
      }
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun(record) {
      latestSnapshot = record.snapshot
      persistedRuns.push(JSON.parse(JSON.stringify(record.snapshot)) as AgentRunSnapshot)
    },
    async persistStep(_userId, _agentRunId, step) {
      persistedSteps.push(JSON.parse(JSON.stringify(step)) as AgentStepSnapshot)
    },
    audit() {},
    recordSessionEvents(sessionId, batch) {
      for (const event of batch) events.push({ sessionId, kind: event.kind, payload: event.payload })
    },
  }
  return {
    gateway,
    llmCalls: () => llmCalls,
    toolCalls,
    persistedSteps,
    persistedRuns,
    recordSnapshot: () => latestSnapshot,
    events,
  }
}

/** 直调循环夹具：步骤持久化走假网关的 `persistStep`（落库副本与 emitted 引用分离）。 */
async function runLoop(options: {
  gateway: AgentGateway
  preset?: AgentPreset
  input?: AgentRunInput
  budget?: AgentRunBudget
  hooks?: AgentHookRegistry
  agentRunId?: string
}) {
  const steps: AgentStepSnapshot[] = []
  const agentRunId = options.agentRunId ?? 'run-budget'
  const result = await runAgentLoop({
    gateway: options.gateway,
    preset: options.preset ?? makePreset(),
    input: options.input ?? { instruction: '完成任务' },
    agentRunId,
    signal: new AbortController().signal,
    emitStep: (step) => steps.push(step),
    persistStep: (step) => options.gateway.persistStep(USER, agentRunId, step),
    ...(options.budget !== undefined ? { budget: options.budget } : {}),
    ...(options.hooks !== undefined ? { hooks: options.hooks } : {}),
  })
  return { result, steps }
}

/** 捕获预期失败（若意外成功直接判红）。 */
async function rejectionOf(run: Promise<unknown>): Promise<unknown> {
  try {
    await run
  } catch (error) {
    return error
  }
  assert.fail('预期运行以预算超限失败，但成功返回了')
}

/** 断言 usage 基础形状：turns 一致、durationMs 为非负整数、token 字段出现时必须有限。 */
function requireUsage(usage: AgentRunUsage | undefined, turns: number): AgentRunUsage {
  assert.ok(usage, 'usage 缺失')
  assert.equal(usage.turns, turns, 'usage.turns 与轮数不一致')
  assert.equal(typeof usage.durationMs, 'number', 'usage.durationMs 缺失或不是数值')
  assert.equal(Number.isFinite(usage.durationMs), true, 'usage.durationMs 不是有限数')
  assert.equal(Number.isInteger(usage.durationMs), true, 'usage.durationMs 应为取整毫秒')
  assert.ok((usage.durationMs ?? -1) >= 0, 'usage.durationMs 不应为负')
  if (usage.promptTokens !== undefined) {
    assert.equal(Number.isFinite(usage.promptTokens), true, 'usage.promptTokens 不是有限数')
  }
  if (usage.completionTokens !== undefined) {
    assert.equal(Number.isFinite(usage.completionTokens), true, 'usage.completionTokens 不是有限数')
  }
  return usage
}

function schedulerWithBudget(
  gateway: AgentGateway,
  preset: AgentPreset,
  budget?: AgentRunBudget,
): RunScheduler {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  const runner = new AgentExecutor({ gateway, registry, ...(budget ? { budget } : {}) })
  return new RunScheduler({
    runner,
    currentUser: () => gateway.currentUser(),
    presetOf: (presetId) => registry.get(presetId),
    assertCanRun() {},
    persistRun: (record) => gateway.persistRun(record),
    audit: (entry) => gateway.audit(entry),
  })
}

async function settled(scheduler: RunScheduler, agentRunId: string): Promise<AgentRunSnapshot> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const snapshot = scheduler.get(USER, agentRunId)
    if (snapshot.status !== 'queued' && snapshot.status !== 'running') return snapshot
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('run did not settle')
}

// ------------------------------------------------------------------
// AC-05 回合轴回归锁

test('AC-05 回合轴：超过 longTask.maxTurns 以 execution_failed / budget_exhausted 失败，文案与上限同源', async () => {
  const fake = makeGateway({ replies: [LOOPING_REPLY, LOOPING_REPLY, LOOPING_REPLY] })
  const preset = makePreset({ longTask: { maxTurns: 2 } })
  const error = await rejectionOf(runLoop({ gateway: fake.gateway, preset }))
  assert.ok(error instanceof AgentError, '应以 AgentError 失败')
  assert.equal(error.code, 'execution_failed')
  assert.equal(error.terminationReason, 'budget_exhausted')
  assert.equal(error.message, '自主循环超过最大轮次（2）')
  const usage = requireUsage(error.usage, 2)
  assert.deepEqual({ ...usage, durationMs: 0 }, { turns: 2, durationMs: 0 })
  assert.equal(fake.llmCalls(), 2, '第 N+1 轮模型不得被调用')
  assert.equal(fake.toolCalls.length, 2)
})

test('AC-05 AgentLongTaskPolicy 仍为四键闭集：maxTokens / maxDurationMs 不得挂进 longTask 声明', () => {
  for (const key of ['maxTokens', 'maxDurationMs']) {
    const problems = longTaskPolicyProblems({ [key]: 1 })
    assert.ok(
      problems.some((item) => item.includes('未知键') && item.includes(key)),
      `${key} 应按未知键被声明面拒绝，实际：${problems.join('；')}`,
    )
  }
  const source = readFileSync(new URL('../../harness-protocol/src/index.ts', import.meta.url), 'utf8')
  const match = /export interface AgentLongTaskPolicy \{([\s\S]*?)\r?\n\}/.exec(source)
  assert.ok(match, '未能定位协议中的 AgentLongTaskPolicy 接口')
  const keys = [...match[1]!.matchAll(/^\s*([A-Za-z0-9_]+)\??:/gm)].map((item) => item[1]!).sort()
  assert.deepEqual(keys, ['maxTurns', 'progressMode', 'readScope', 'unitChars'])
})

// ------------------------------------------------------------------
// AC-06 Token 预算轴

test('AC-06 Token 预算：累计恰好等于 maxTokens 不触发（严格大于），成功结果携带 usage', async () => {
  const fake = makeGateway({
    replies: ['{"calls":[]}'],
    usages: [{ promptTokens: 4, completionTokens: 6 }],
  })
  const { result } = await runLoop({ gateway: fake.gateway, budget: { maxTokens: 10 } })
  assert.equal(result.status, 'completed')
  assert.equal(result.turns, 1)
  const usage = requireUsage(result.usage, 1)
  assert.deepEqual({ ...usage, durationMs: 0 }, {
    turns: 1,
    promptTokens: 4,
    completionTokens: 6,
    durationMs: 0,
  })
})

test('AC-06 Token 预算：跨轮累计严格大于 maxTokens 失败，消息逐字一致且 usage 为累计值', async () => {
  const fake = makeGateway({
    replies: [TOOL_CALL_REPLY, '{"calls":[]}'],
    usages: [
      { promptTokens: 4, completionTokens: 6 }, // 第 1 轮恰好 10：不炸
      { promptTokens: 1, completionTokens: 0 }, // 第 2 轮合计 11：严格大于 10 才炸
    ],
  })
  const error = await rejectionOf(runLoop({
    gateway: fake.gateway,
    input: { instruction: '完成任务', sessionId: 'sess-budget' },
    budget: { maxTokens: 10 },
  }))
  assert.ok(error instanceof AgentError, '应以 AgentError 失败')
  assert.equal(error.code, 'execution_failed')
  assert.equal(error.terminationReason, 'budget_exhausted')
  assert.equal(error.message, '自主循环超过 Token 预算上限（10）')
  const usage = requireUsage(error.usage, 2)
  assert.deepEqual({ ...usage, durationMs: 0 }, {
    turns: 2,
    promptTokens: 5,
    completionTokens: 6,
    durationMs: 0,
  })
  assert.equal(fake.llmCalls(), 2)
  assert.deepEqual(fake.toolCalls, ['image.t2i'], '第 2 轮在解析/执行工具前即已超限')
  // 回合步骤在 Token 判定之前已落盘（超限不抹掉已落步骤）
  assert.deepEqual(
    fake.persistedSteps.filter((step) => step.key === 'turn-2').map((step) => step.status),
    ['running', 'succeeded'],
  )
  // 超限先落 settled 循环态事件再抛错
  const states = fake.events.filter((event) => event.kind === 'loop/state')
  assert.deepEqual(states.at(-1)?.payload, {
    runId: 'run-budget',
    state: 'settled',
    turn: 2,
    maxTurns: 24,
  })
})

test('AC-06 Token 预算缺失读数：网关不返回或字段非有限数时不伪造 token 键且不触发预算', async () => {
  // ① 网关完全不返回 usage：多轮跑完也不触发
  const bare = makeGateway({ replies: [TOOL_CALL_REPLY, '{"calls":[]}'] })
  const bareRun = await runLoop({ gateway: bare.gateway, budget: { maxTokens: 1 } })
  assert.equal(bareRun.result.status, 'completed')
  assert.equal(bareRun.result.turns, 2)
  assert.equal(bare.llmCalls(), 2)
  const bareUsage = requireUsage(bareRun.result.usage, 2)
  assert.deepEqual({ ...bareUsage, durationMs: 0 }, { turns: 2, durationMs: 0 })
  assert.equal('promptTokens' in bareUsage, false)
  assert.equal('completionTokens' in bareUsage, false)

  // ② usage 两字段均为非有限数：视为未累计，永不触发
  const nonFinite = makeGateway({
    replies: ['{"calls":[]}'],
    usages: [{ promptTokens: Number.NaN, completionTokens: Number.POSITIVE_INFINITY }],
  })
  const nonFiniteRun = await runLoop({ gateway: nonFinite.gateway, budget: { maxTokens: 1 } })
  assert.equal(nonFiniteRun.result.status, 'completed')
  const nonFiniteUsage = requireUsage(nonFiniteRun.result.usage, 1)
  assert.deepEqual({ ...nonFiniteUsage, durationMs: 0 }, { turns: 1, durationMs: 0 })

  // ③ 只有部分字段有限：只累计实际读到的字段，缺失/非有限字段不写键
  const partialArms: Array<{ usage: AgentTextUsage; expected: Record<string, number> }> = [
    { usage: { promptTokens: 3, completionTokens: Number.NaN }, expected: { promptTokens: 3 } },
    { usage: { completionTokens: 4 }, expected: { completionTokens: 4 } },
  ]
  for (const arm of partialArms) {
    const fake = makeGateway({ replies: ['{"calls":[]}'], usages: [arm.usage] })
    const { result } = await runLoop({ gateway: fake.gateway, budget: { maxTokens: 100 } })
    assert.equal(result.status, 'completed')
    const usage = requireUsage(result.usage, 1)
    assert.deepEqual({ ...usage, durationMs: 0 }, { turns: 1, ...arm.expected, durationMs: 0 })
    if (arm.usage.promptTokens === undefined || !Number.isFinite(arm.usage.promptTokens)) {
      assert.equal('promptTokens' in usage, false)
    }
    if (arm.usage.completionTokens === undefined || !Number.isFinite(arm.usage.completionTokens)) {
      assert.equal('completionTokens' in usage, false)
    }
  }
})

test('AC-06 Token 预算未配置或非法上限：一律视为未配置，不触发且成功结果仍带 turns/durationMs', async () => {
  const arms: Array<{ label: string; budget?: AgentRunBudget }> = [
    { label: 'budget 省略' },
    { label: 'budget 空对象', budget: {} },
    { label: 'maxTokens undefined', budget: { maxTokens: undefined } },
    { label: 'maxTokens 0', budget: { maxTokens: 0 } },
    { label: 'maxTokens -1', budget: { maxTokens: -1 } },
    { label: 'maxTokens NaN', budget: { maxTokens: Number.NaN } },
    { label: 'maxTokens Infinity', budget: { maxTokens: Number.POSITIVE_INFINITY } },
    { label: 'maxTokens 字符串', budget: { maxTokens: '1000' as never } },
  ]
  for (const arm of arms) {
    const fake = makeGateway({
      replies: [TOOL_CALL_REPLY, '{"calls":[]}'],
      usages: [
        { promptTokens: 1000, completionTokens: 1000 },
        { promptTokens: 1000, completionTokens: 1000 },
      ],
    })
    const { result } = await runLoop({
      gateway: fake.gateway,
      ...(arm.budget !== undefined ? { budget: arm.budget } : {}),
    })
    assert.equal(result.status, 'completed', `${arm.label}：不应触发 Token 预算`)
    assert.equal(result.turns, 2, `${arm.label}：轮数不符`)
    const usage = requireUsage(result.usage, 2)
    assert.equal(usage.promptTokens, 2000, `${arm.label}：累计 promptTokens 不符`)
    assert.equal(usage.completionTokens, 2000, `${arm.label}：累计 completionTokens 不符`)
  }
})

// ------------------------------------------------------------------
// AC-07 时长预算轴

test('AC-07 时长预算：模型回复后超时失败，已落回合步骤保留且工具不被执行', async () => {
  const clock = { t: 1000 }
  const fake = makeGateway({
    replies: [TOOL_CALL_REPLY],
    onComplete: () => {
      clock.t += 200
    },
  })
  const error = await rejectionOf(runLoop({
    gateway: fake.gateway,
    budget: { maxDurationMs: 100, now: () => clock.t },
  }))
  assert.ok(error instanceof AgentError, '应以 AgentError 失败')
  assert.equal(error.code, 'execution_failed')
  assert.equal(error.terminationReason, 'budget_exhausted')
  assert.equal(error.message, '自主循环超过时长预算上限（100）')
  const usage = requireUsage(error.usage, 1)
  assert.deepEqual(usage, { turns: 1, durationMs: 200 })
  assert.equal(fake.llmCalls(), 1)
  assert.deepEqual(fake.toolCalls, [], '回复后即超限，工具调用不得触达网关')
  const turnSteps = fake.persistedSteps.filter((step) => step.key === 'turn-1')
  assert.deepEqual(turnSteps.map((step) => step.status), ['running', 'succeeded'])
  assert.equal(turnSteps.at(-1)?.output?.calls, 1, '已落回合步骤保留解析结果，未被回滚')
  assert.equal(fake.persistedSteps.some((step) => typeof step.callIndex === 'number'), false)
})

test('AC-07 时长预算：工具调用等待计入时长，工具步骤落盘后失败且已落步骤与结果保留', async () => {
  const clock = { t: 1000 }
  const fake = makeGateway({
    replies: [TOOL_CALL_REPLY, '{"calls":[]}'],
    onToolWait: () => {
      clock.t += 200
    },
  })
  const error = await rejectionOf(runLoop({
    gateway: fake.gateway,
    budget: { maxDurationMs: 100, now: () => clock.t },
  }))
  assert.ok(error instanceof AgentError, '应以 AgentError 失败')
  assert.equal(error.code, 'execution_failed')
  assert.equal(error.terminationReason, 'budget_exhausted')
  assert.equal(error.message, '自主循环超过时长预算上限（100）')
  const usage = requireUsage(error.usage, 1)
  assert.deepEqual(usage, { turns: 1, durationMs: 200 })
  assert.equal(fake.llmCalls(), 1)
  assert.deepEqual(fake.toolCalls, ['image.t2i'])
  assert.deepEqual(
    fake.persistedSteps.filter((step) => step.key === 'turn-1').map((step) => step.status),
    ['running', 'succeeded'],
  )
  const callSteps = fake.persistedSteps.filter((step) => step.key === 'turn-1-call-1')
  assert.deepEqual(callSteps.map((step) => step.status), ['running', 'succeeded'])
  assert.equal(callSteps.at(-1)?.output?.tool, 'image.t2i', '已落工具结果保留')
  assert.equal(callSteps.at(-1)?.output?.status, 'succeeded', '已落工具结果保留')
  assert.equal(
    fake.persistedSteps.some((step) => step.status === 'failed' || step.status === 'cancelled'),
    false,
    '预算超限不得回写已落步骤为 failed/cancelled',
  )
})

test('AC-07 时长预算：每轮开始检查点同样生效（前一轮工具已落盘、下一轮不再调用模型）', async () => {
  const clock = { t: 1000 }
  const hooks = new AgentHookRegistry()
  // tools/result 钩子在 turn-1 的工具步骤落盘与当轮 checkDuration 之后、turn-2 开始检查之前触发
  hooks.register('tools/result', () => {
    clock.t += 200
  })
  const fake = makeGateway({ replies: [TOOL_CALL_REPLY, '{"calls":[]}'] })
  const error = await rejectionOf(runLoop({
    gateway: fake.gateway,
    hooks,
    budget: { maxDurationMs: 100, now: () => clock.t },
  }))
  assert.ok(error instanceof AgentError, '应以 AgentError 失败')
  assert.equal(error.code, 'execution_failed')
  assert.equal(error.terminationReason, 'budget_exhausted')
  assert.equal(error.message, '自主循环超过时长预算上限（100）')
  const usage = requireUsage(error.usage, 2)
  assert.deepEqual(usage, { turns: 2, durationMs: 200 })
  assert.equal(fake.llmCalls(), 1, '第 2 轮开始检查即超限，不得调用模型')
  assert.deepEqual(fake.toolCalls, ['image.t2i'])
  assert.deepEqual(
    fake.persistedSteps.filter((step) => step.key === 'turn-1-call-1').map((step) => step.status),
    ['running', 'succeeded'],
  )
  assert.equal(fake.persistedSteps.some((step) => step.key === 'turn-2'), false, '超限应在落 turn-2 步骤之前')
})

test('AC-07 时长预算未配置或非法上限：时钟大幅推进也不触发', async () => {
  const arms: Array<{ label: string; budget: (clock: { t: number }) => AgentRunBudget }> = [
    { label: '仅注入时钟', budget: (clock) => ({ now: () => clock.t }) },
    { label: 'maxDurationMs undefined', budget: (clock) => ({ maxDurationMs: undefined, now: () => clock.t }) },
    { label: 'maxDurationMs 0', budget: (clock) => ({ maxDurationMs: 0, now: () => clock.t }) },
    { label: 'maxDurationMs -1', budget: (clock) => ({ maxDurationMs: -1, now: () => clock.t }) },
    { label: 'maxDurationMs NaN', budget: (clock) => ({ maxDurationMs: Number.NaN, now: () => clock.t }) },
    { label: 'maxDurationMs Infinity', budget: (clock) => ({ maxDurationMs: Number.POSITIVE_INFINITY, now: () => clock.t }) },
    { label: 'maxDurationMs 字符串', budget: (clock) => ({ maxDurationMs: '100' as never, now: () => clock.t }) },
  ]
  for (const arm of arms) {
    const clock = { t: 0 }
    const fake = makeGateway({
      replies: ['{"calls":[]}'],
      onComplete: () => {
        clock.t += 1_000_000
      },
    })
    const { result } = await runLoop({ gateway: fake.gateway, budget: arm.budget(clock) })
    assert.equal(result.status, 'completed', `${arm.label}：不应触发时长预算`)
    assert.equal(result.turns, 1)
    const usage = requireUsage(result.usage, 1)
    assert.equal(usage.durationMs, 1_000_000, `${arm.label}：时长读数应来自注入时钟`)
  }
})

// ------------------------------------------------------------------
// AC-08 用量快照（内存侧，经 AgentExecutor）

test('AC-08 用量快照（成功）：执行器把 turns/promptTokens/completionTokens/durationMs 写入内存快照', async () => {
  const fake = makeGateway({
    replies: ['{"calls":[]}'],
    usages: [{ promptTokens: 5, completionTokens: 7 }],
  })
  const scheduler = schedulerWithBudget(fake.gateway, makePreset(), { maxTokens: 100 })
  const run = scheduler.submit({ presetId: 'agent-budget', input: { instruction: '写一句' } }, 'desktop')
  const final = await settled(scheduler, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  assert.equal(final.terminationReason, 'verified')
  assert.equal(fake.llmCalls(), 1)
  const usage = requireUsage(final.usage, 1)
  assert.deepEqual({ ...usage, durationMs: 0 }, {
    turns: 1,
    promptTokens: 5,
    completionTokens: 7,
    durationMs: 0,
  })
  const recordSnapshot = fake.recordSnapshot()
  assert.ok(recordSnapshot, 'persistRun 未收到快照')
  assert.ok(recordSnapshot.usage, 'record.snapshot.usage 缺失')
  assert.deepEqual({ ...recordSnapshot.usage, durationMs: 0 }, {
    turns: 1,
    promptTokens: 5,
    completionTokens: 7,
    durationMs: 0,
  })
  assert.deepEqual(recordSnapshot.usage, final.usage)
  const persisted = fake.persistedRuns.at(-1)
  assert.equal(persisted?.status, 'succeeded')
  assert.deepEqual(persisted?.usage, final.usage)
})

test('AC-08 用量快照（成功·网关无 usage）：只含 turns/durationMs，不伪造 token 键', async () => {
  const fake = makeGateway({ replies: ['{"calls":[]}'] })
  const scheduler = schedulerWithBudget(fake.gateway, makePreset(), { maxTokens: 1 })
  const run = scheduler.submit({ presetId: 'agent-budget', input: { instruction: '写一句' } }, 'desktop')
  const final = await settled(scheduler, run.agentRunId)

  assert.equal(final.status, 'succeeded')
  assert.equal(fake.llmCalls(), 1)
  const usage = requireUsage(final.usage, 1)
  assert.deepEqual({ ...usage, durationMs: 0 }, { turns: 1, durationMs: 0 })
  assert.equal('promptTokens' in usage, false)
  assert.equal('completionTokens' in usage, false)
  const recordSnapshot = fake.recordSnapshot()
  assert.ok(recordSnapshot?.usage, 'record.snapshot.usage 缺失')
  assert.deepEqual({ ...recordSnapshot.usage, durationMs: 0 }, { turns: 1, durationMs: 0 })
  assert.equal('promptTokens' in recordSnapshot.usage, false)
  assert.equal('completionTokens' in recordSnapshot.usage, false)
})

test('AC-08 用量快照（Token 预算失败）：状态 failed 且快照 usage 来自 AgentError.usage', async () => {
  const fake = makeGateway({
    replies: ['{"calls":[]}'],
    usages: [{ promptTokens: 4, completionTokens: 2 }],
  })
  const scheduler = schedulerWithBudget(fake.gateway, makePreset(), { maxTokens: 5 })
  const run = scheduler.submit({ presetId: 'agent-budget', input: { instruction: '写一句' } }, 'desktop')
  const final = await settled(scheduler, run.agentRunId)

  assert.equal(final.status, 'failed')
  assert.equal(final.error?.code, 'execution_failed')
  assert.equal(final.error?.message, '自主循环超过 Token 预算上限（5）')
  assert.equal(final.terminationReason, 'budget_exhausted')
  assert.equal(fake.llmCalls(), 1)
  const usage = requireUsage(final.usage, 1)
  assert.deepEqual({ ...usage, durationMs: 0 }, {
    turns: 1,
    promptTokens: 4,
    completionTokens: 2,
    durationMs: 0,
  })
  const recordSnapshot = fake.recordSnapshot()
  assert.ok(recordSnapshot, 'persistRun 未收到快照')
  assert.equal(recordSnapshot.status, 'failed')
  assert.ok(recordSnapshot.usage, '失败快照缺少 usage')
  assert.deepEqual({ ...recordSnapshot.usage, durationMs: 0 }, {
    turns: 1,
    promptTokens: 4,
    completionTokens: 2,
    durationMs: 0,
  })
  const persisted = fake.persistedRuns.at(-1)
  assert.equal(persisted?.status, 'failed')
  assert.deepEqual(persisted?.usage, final.usage)
  assert.equal(final.steps.find((step) => step.key === 'turn-1')?.status, 'succeeded')
})

test('AC-08 用量快照（时长预算失败）：状态 failed 且快照 usage 来自 AgentError.usage', async () => {
  const clock = { t: 1000 }
  const fake = makeGateway({
    replies: ['{"calls":[]}'],
    onComplete: () => {
      clock.t += 200
    },
  })
  const scheduler = schedulerWithBudget(fake.gateway, makePreset(), {
    maxDurationMs: 50,
    now: () => clock.t,
  })
  const run = scheduler.submit({ presetId: 'agent-budget', input: { instruction: '写一句' } }, 'desktop')
  const final = await settled(scheduler, run.agentRunId)

  assert.equal(final.status, 'failed')
  assert.equal(final.error?.code, 'execution_failed')
  assert.equal(final.error?.message, '自主循环超过时长预算上限（50）')
  assert.equal(final.terminationReason, 'budget_exhausted')
  assert.equal(fake.llmCalls(), 1)
  const usage = requireUsage(final.usage, 1)
  assert.deepEqual(usage, { turns: 1, durationMs: 200 })
  assert.equal('promptTokens' in usage, false)
  assert.equal('completionTokens' in usage, false)
  const recordSnapshot = fake.recordSnapshot()
  assert.ok(recordSnapshot, 'persistRun 未收到快照')
  assert.equal(recordSnapshot.status, 'failed')
  assert.ok(recordSnapshot.usage, '失败快照缺少 usage')
  assert.deepEqual(recordSnapshot.usage, { turns: 1, durationMs: 200 })
  const persisted = fake.persistedRuns.at(-1)
  assert.equal(persisted?.status, 'failed')
  assert.deepEqual(persisted?.usage, final.usage)
})
