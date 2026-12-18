import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { AgentPresetDescriptor, AgentRunSnapshot } from '@soforge/harness-protocol'
import { AgentError, composePreset, type AgentGateway, type AgentPreset } from '../src/preset.ts'
import { AgentRegistry } from '../src/registry.ts'
import {
  AGENT_QUEUE_LIMIT,
  DEFAULT_RUN_LIMITS,
  RUN_LIMIT_RANGES,
  RUN_OCCUPIED_STATUSES,
  RunScheduler,
  type RunSchedulerDeps,
} from '../src/run-scheduler.ts'
import { schedulerOf } from './run-runtime.ts'

/**
 * 1127（1119 D-03）：`ctx.runs`（RunScheduler）迁移对照 10 条 + limits/config + estimateBudget。
 *
 * 走真 `RunScheduler` + 真 `AgentExecutor`（`schedulerOf`），不是旧 executor 门面；
 * 队列位次、awaiting-confirmation 占槽、取消级联、账号切换、双链分流与 1119 §4.5 一一对应。
 */

const USER = 'user-1'
const OTHER = 'user-2'

type AuditEntry = Parameters<AgentGateway['audit']>[0]

function makeGateway(options: { hang?: boolean; replies?: readonly string[] } = {}) {
  let currentUser = USER
  let sequence = 0
  const calls = {
    llm: 0,
    audits: [] as AuditEntry[],
    persisted: [] as AgentRunSnapshot[],
    toolCalls: 0,
  }
  const gateway: AgentGateway = {
    currentUser: () => currentUser,
    async completeText(_messages, signal) {
      calls.llm += 1
      if (options.hang) {
        await new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
        })
      }
      return { text: options.replies?.[calls.llm - 1] ?? '{"calls":[]}' }
    },
    async invokeSkill() {
      const runId = `skill-${++sequence}`
      return { runId, wait: async () => ({ status: 'succeeded', images: [] }) }
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun(record) {
      calls.persisted.push({ ...record.snapshot, steps: record.snapshot.steps.map((step) => ({ ...step })) })
    },
    async persistStep() {},
    async callTool(name) {
      calls.toolCalls += 1
      const runId = `${name}-${++sequence}`
      return {
        runId,
        wait: async () => ({
          status: 'succeeded',
          images:
            name === 'image.t2i' || name === 'image.edit'
              ? [{ runId, index: 0, filename: `${runId}.png`, url: `file:///${runId}.png`, mimeType: 'image/png' }]
              : [],
        }),
      }
    },
    audit(entry) {
      calls.audits.push({ ...entry })
    },
  }
  return {
    gateway,
    calls,
    switchUser(next: string) {
      currentUser = next
    },
  }
}

function planPreset(id = 'agent-test', patch: Partial<AgentPresetDescriptor> = {}): AgentPreset {
  return composePreset({
    descriptor: {
      presetId: id,
      name: `测试预设 ${id}`,
      version: '1.0.0',
      capabilities: ['skills.invoke'],
      available: true,
      ...patch,
    },
    plan: [{ kind: 'llm', key: 'build', title: '生成', instruction: '写一个提示词' }],
  })
}

const FREE_CREATE_ID = 'agent-free-create-fixture'

/** 1126 后 free-create 链休眠；本夹具只用于 R9「双链分流」与确认门占槽的回归。 */
const freeCreatePreset: AgentPreset = composePreset({
  descriptor: {
    presetId: FREE_CREATE_ID,
    name: '休眠链夹具',
    version: '1.0.0',
    capabilities: ['skills.invoke', 'llm.complete'],
    available: true,
    description: '自造夹具：仅用于驱动保留休眠的 free-create 链',
    sessionShape: 'free-create',
  },
  plan: [
    { kind: 'llm', key: 'analyze', title: '需求分析', instruction: '分析 {{input.instruction}}' },
    { kind: 'gate', key: 'confirm', title: '确认门', confirmText: '确认生成' },
    { kind: 'skill', key: 'generate', title: '文生图', skillId: 't2i', responsibility: 'main-visual' },
    { kind: 'skill', key: 'revise', title: '参考图编辑', skillId: 'edit', responsibility: 'detail', optional: true },
    { kind: 'persist', key: 'archive', title: '角色档案' },
  ],
})

const SUGGESTION = JSON.stringify({ positive: '雪夜城门', negative: '模糊', summary: '一张雪夜城门成图' })

async function waitFor(predicate: () => boolean, label: string, attempts = 200): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`等待超时：${label}`)
}

function registryOf(presets: readonly AgentPreset[]) {
  const registry = new AgentRegistry()
  const unregister = registry.registerSource({ list: () => [...presets] })
  return { registry, unregister }
}

test('迁移 1/2：每账号 1 活跃＋3 等待占满后第 5 次提交按 run_limit 拒绝；排队位次 1/2/3', async () => {
  const { gateway } = makeGateway({ hang: true })
  const { registry } = registryOf([planPreset()])
  const scheduler = schedulerOf(gateway, registry)
  const first = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')

  const queued = [1, 2, 3].map((index) =>
    scheduler.submit({ presetId: 'agent-test', input: { instruction: `q${index}` } }, 'desktop'),
  )
  for (const [index, snapshot] of queued.entries()) {
    assert.equal(snapshot.status, 'queued')
    assert.equal(scheduler.get(USER, snapshot.agentRunId).queuePosition, index + 1)
  }
  assert.throws(
    () => scheduler.submit({ presetId: 'agent-test', input: { instruction: 'overflow' } }, 'desktop'),
    (error: unknown) =>
      error instanceof AgentError &&
      error.code === 'run_limit' &&
      error.message === '队列已满（最多 3 个等待运行）',
  )
  assert.deepEqual(scheduler.liveRuns(USER).map((run) => run.status), ['running', 'queued', 'queued', 'queued'])
  assert.deepEqual(
    scheduler.liveRuns(USER).filter((run) => run.status === 'queued').map((run) => run.queuePosition),
    [1, 2, 3],
  )
  await scheduler.dispose()
})

test('迁移 3：跨账号隔离——A 账号满槽不影响 B 账号立即启动', async () => {
  const { gateway, switchUser } = makeGateway({ hang: true })
  const { registry } = registryOf([planPreset()])
  const scheduler = schedulerOf(gateway, registry)
  const first = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'running', 'A 首个运行进入 running')
  const aQueued = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a2' } }, 'desktop')
  assert.equal(aQueued.status, 'queued')

  switchUser(OTHER)
  const bFirst = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'b1' } }, 'desktop')
  await waitFor(() => scheduler.get(OTHER, bFirst.agentRunId).status === 'running', 'B 首个运行立即可运行')
  assert.equal(scheduler.liveRuns(USER).length, 2)
  assert.equal(scheduler.liveRuns(OTHER).length, 1)
  await scheduler.dispose()
})

test('迁移 4：awaiting-confirmation 仍占槽——第二个提交入队而非并行', async () => {
  const { gateway, calls } = makeGateway({ replies: [SUGGESTION, SUGGESTION] })
  const { registry } = registryOf([freeCreatePreset])
  const scheduler = schedulerOf(gateway, registry)
  const first = scheduler.submit({ presetId: FREE_CREATE_ID, input: { instruction: '第一张' } }, 'desktop')
  await waitFor(
    () => scheduler.get(USER, first.agentRunId).status === 'awaiting-confirmation',
    '首个运行进入等待确认',
  )
  const second = scheduler.submit({ presetId: FREE_CREATE_ID, input: { instruction: '第二张' } }, 'desktop')
  assert.equal(second.status, 'queued')
  assert.equal(scheduler.get(USER, second.agentRunId).queuePosition, 1)
  assert.equal(calls.llm, 1)

  await scheduler.confirm(USER, first.agentRunId, 'approve')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'succeeded', '首个运行完成')
  await waitFor(
    () => scheduler.get(USER, second.agentRunId).status === 'awaiting-confirmation',
    '第二个运行被拉起',
  )
  assert.equal(calls.llm, 2)
  await scheduler.dispose()
})

test('迁移 5：取消 queued——移出队列、后续位次前移，槽空出后下一位出队启动', async () => {
  const { gateway } = makeGateway({ hang: true })
  const { registry } = registryOf([planPreset()])
  const scheduler = schedulerOf(gateway, registry)
  const first = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
  const q1 = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'q1' } }, 'desktop')
  const q2 = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'q2' } }, 'desktop')
  const cancelled = await scheduler.cancel(USER, q1.agentRunId)
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(scheduler.get(USER, q2.agentRunId).queuePosition, 1)

  await scheduler.cancel(USER, first.agentRunId)
  await waitFor(() => scheduler.get(USER, q2.agentRunId).status === 'running', '下一位出队启动')
  assert.equal(scheduler.liveRuns(USER).filter((run) => run.status === 'cancelled').length, 0)
  await scheduler.dispose()
})

test('迁移 6：取消 running／awaiting——终态 cancelled 并出队拉起下一位', async () => {
  const running = (() => {
    const { gateway } = makeGateway({ hang: true })
    const { registry } = registryOf([planPreset()])
    return { gateway, registry }
  })()
  const runningScheduler = schedulerOf(running.gateway, running.registry)
  const first = runningScheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => runningScheduler.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
  const second = runningScheduler.submit({ presetId: 'agent-test', input: { instruction: 'b' } }, 'desktop')
  const cancelled = await runningScheduler.cancel(USER, first.agentRunId)
  assert.equal(cancelled.status, 'cancelled')
  await waitFor(() => runningScheduler.get(USER, second.agentRunId).status === 'running', '取消后下一位被拉起')
  await runningScheduler.dispose()

  const awaiting = makeGateway({ replies: [SUGGESTION, SUGGESTION] })
  const { registry } = registryOf([freeCreatePreset])
  const awaitingScheduler = schedulerOf(awaiting.gateway, registry)
  const waiting = awaitingScheduler.submit({ presetId: FREE_CREATE_ID, input: { instruction: '第一张' } }, 'desktop')
  await waitFor(
    () => awaitingScheduler.get(USER, waiting.agentRunId).status === 'awaiting-confirmation',
    '首个运行进入等待确认',
  )
  const queued = awaitingScheduler.submit({ presetId: FREE_CREATE_ID, input: { instruction: '第二张' } }, 'desktop')
  const rejected = await awaitingScheduler.confirm(USER, waiting.agentRunId, 'reject')
  assert.equal(rejected.status, 'cancelled')
  await waitFor(
    () => awaitingScheduler.get(USER, queued.agentRunId).status === 'awaiting-confirmation',
    '取消后下一位被拉起',
  )
  const cancelledAwaiting = await awaitingScheduler.cancel(USER, queued.agentRunId)
  assert.equal(cancelledAwaiting.status, 'cancelled')
  await awaitingScheduler.dispose()
})

test('迁移 7：账号切换 cancelOwner——该账号 live runs 全取消、队列清空，action=account.change', async () => {
  const { gateway, calls, switchUser } = makeGateway({ hang: true })
  const { registry } = registryOf([planPreset()])
  const scheduler = schedulerOf(gateway, registry)
  const first = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'running', 'A 首个运行进入 running')
  const second = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a2' } }, 'desktop')
  switchUser(OTHER)
  const bRun = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'b' } }, 'desktop')
  await waitFor(() => scheduler.get(OTHER, bRun.agentRunId).status === 'running', 'B 首个运行进入 running')

  scheduler.cancelOwner(USER)
  assert.equal(scheduler.get(USER, first.agentRunId).status, 'cancelled')
  assert.equal(scheduler.get(USER, second.agentRunId).status, 'cancelled')
  assert.equal(scheduler.liveRuns(USER).length, 0)
  assert.equal(scheduler.get(OTHER, bRun.agentRunId).status, 'running', '账号切换不得波及他人')
  for (const id of [first.agentRunId, second.agentRunId]) {
    assert.ok(
      calls.audits.some((entry) => entry.action === 'account.change' && entry.agentRunId === id && entry.status === 'cancelled'),
      `缺 account.change 审计：${id}`,
    )
  }
  await scheduler.dispose()
})

test('迁移 8：预设不可用——提交时 plugin_unavailable；出队时卸载/停用失败且不阻塞队列', async () => {
  const { gateway, calls } = makeGateway({ hang: true })
  let queuedPreset = planPreset('agent-queued')
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [planPreset(), queuedPreset] })
  const scheduler = schedulerOf(gateway, registry)

  const unavailable = planPreset('agent-unavailable', { available: false, unavailableReason: '坏包' })
  registry.registerSource({ list: () => [unavailable] })
  assert.throws(
    () => scheduler.submit({ presetId: 'agent-unavailable', input: { instruction: 'x' } }, 'desktop'),
    (error: unknown) =>
      error instanceof AgentError &&
      error.code === 'plugin_unavailable' &&
      error.message === '智能体不可用：坏包',
  )

  const first = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
  const queued = scheduler.submit({ presetId: 'agent-queued', input: { instruction: 'q' } }, 'desktop')
  assert.equal(queued.status, 'queued')
  // 排队期间被停用（目录包撤信/坏包）：该运行 failed 带原因，不阻塞队列
  queuedPreset = planPreset('agent-queued', { available: false, unavailableReason: '预设包未启用' })
  await scheduler.cancel(USER, first.agentRunId)
  await waitFor(() => scheduler.get(USER, queued.agentRunId).status === 'failed', '排队运行失败收口')
  const failed = scheduler.get(USER, queued.agentRunId)
  assert.equal(failed.error?.code, 'plugin_unavailable')
  assert.match(failed.error?.message ?? '', /智能体不可用：预设包未启用/)
  assert.ok(calls.persisted.some((snapshot) => snapshot.agentRunId === queued.agentRunId && snapshot.status === 'failed'))

  // 排队期间插件被卸载：registry.get 抛错 → 同样 failed，不阻塞队列
  const { gateway: gateway2 } = makeGateway({ hang: true })
  const removable = planPreset('agent-removable')
  const reg2 = new AgentRegistry()
  const unregister = reg2.registerSource({ list: () => [removable] })
  const scheduler2 = schedulerOf(gateway2, reg2)
  const head = scheduler2.submit({ presetId: 'agent-removable', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler2.get(USER, head.agentRunId).status === 'running', '首个运行进入 running')
  const tail = scheduler2.submit({ presetId: 'agent-removable', input: { instruction: 'b' } }, 'desktop')
  unregister()
  await scheduler2.cancel(USER, head.agentRunId)
  await waitFor(() => scheduler2.get(USER, tail.agentRunId).status === 'failed', '卸载后排队运行失败')
  assert.equal(scheduler2.get(USER, tail.agentRunId).error?.code, 'plugin_unavailable')
  assert.match(scheduler2.get(USER, tail.agentRunId).error?.message ?? '', /智能体已卸载/)
  await scheduler.dispose()
  await scheduler2.dispose()
})

test('迁移 9：双链分流——plan 走 runAgentLoop，free-create 走 runFreeCreateChain 并挂确认门', async () => {
  const plan = makeGateway({ replies: ['{"calls":[]}'] })
  const { registry } = registryOf([planPreset()])
  const planScheduler = schedulerOf(plan.gateway, registry)
  const planRun = planScheduler.submit({ presetId: 'agent-test', input: { instruction: '写一个' } }, 'desktop')
  await waitFor(() => planScheduler.get(USER, planRun.agentRunId).status === 'succeeded', 'plan 运行完成')
  assert.equal(plan.calls.llm, 1)

  const fc = makeGateway({ replies: [SUGGESTION] })
  const freeRegistry = registryOf([freeCreatePreset])
  const freeScheduler = schedulerOf(fc.gateway, freeRegistry.registry)
  const freeRun = freeScheduler.submit({ presetId: FREE_CREATE_ID, input: { instruction: '雪夜城门' } }, 'desktop')
  await waitFor(
    () => freeScheduler.get(USER, freeRun.agentRunId).status === 'awaiting-confirmation',
    'free-create 运行进入确认门',
  )
  assert.ok(freeScheduler.get(USER, freeRun.agentRunId).steps.some((step) => step.key === 'confirm'))
  assert.equal(fc.calls.llm, 1)
  await freeScheduler.confirm(USER, freeRun.agentRunId, 'reject')
  assert.equal(freeScheduler.get(USER, freeRun.agentRunId).status, 'cancelled')
  await planScheduler.dispose()
  await freeScheduler.dispose()
})

test('迁移 10：limits 默认 1/3、可配闭集与 0 值语义；越界/非整数/未知键/非对象→invalid_arguments', async () => {
  assert.deepEqual(RUN_OCCUPIED_STATUSES, ['running', 'awaiting-confirmation'])
  assert.deepEqual(DEFAULT_RUN_LIMITS, { maxOccupiedPerAccount: 1, maxQueuedPerAccount: 3 })
  assert.equal(AGENT_QUEUE_LIMIT, 3)
  assert.deepEqual(RUN_LIMIT_RANGES, { maxOccupiedPerAccount: [1, 4], maxQueuedPerAccount: [0, 16] })

  const zero = makeGateway({ hang: true })
  const zeroScheduler = schedulerOf(zero.gateway, registryOf([planPreset()]).registry)
  assert.deepEqual(zeroScheduler.limits(), { maxOccupiedPerAccount: 1, maxQueuedPerAccount: 3 })
  const zeroLimits = zeroScheduler.configureLimits({ maxQueuedPerAccount: 0 })
  assert.deepEqual(zeroLimits, { maxOccupiedPerAccount: 1, maxQueuedPerAccount: 0 })
  const zeroFirst = zeroScheduler.submit({ presetId: 'agent-test', input: { instruction: 'first' } }, 'desktop')
  await waitFor(() => zeroScheduler.get(USER, zeroFirst.agentRunId).status === 'running', '0 值下第 1 次提交仍启动')
  assert.throws(
    () => zeroScheduler.submit({ presetId: 'agent-test', input: { instruction: 'second' } }, 'desktop'),
    (error: unknown) =>
      error instanceof AgentError &&
      error.code === 'run_limit' &&
      error.message === '队列已满（最多 0 个等待运行）',
  )
  assert.doesNotThrow(() => zeroScheduler.configureLimits({ maxQueuedPerAccount: 1 }))
  const oneQueued = zeroScheduler.submit({ presetId: 'agent-test', input: { instruction: 'second' } }, 'desktop')
  assert.equal(oneQueued.status, 'queued')
  assert.throws(
    () => zeroScheduler.submit({ presetId: 'agent-test', input: { instruction: 'third' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'run_limit',
  )

  const before = zeroScheduler.limits()
  const invalid: Array<unknown> = [
    { maxOccupiedPerAccount: 0 },
    { maxOccupiedPerAccount: 5 },
    { maxQueuedPerAccount: -1 },
    { maxQueuedPerAccount: 17 },
    { maxQueuedPerAccount: 1.5 },
    { bogus: 1 },
    null,
  ]
  for (const next of invalid) {
    assert.throws(
      () => zeroScheduler.configureLimits(next as never),
      (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
      `应拒绝 limits 配置 ${JSON.stringify(next)}`,
    )
  }
  assert.deepEqual(zeroScheduler.limits(), before)
  const returned = zeroScheduler.limits()
  returned.maxQueuedPerAccount = 99
  assert.equal(zeroScheduler.limits().maxQueuedPerAccount, 1)
  await zeroScheduler.dispose()

  // 占用槽可配到 2：同账号两个并行，第三个才入队；调低不驱逐在途
  const wide = makeGateway({ hang: true })
  const wideScheduler = schedulerOf(wide.gateway, registryOf([planPreset()]).registry)
  wideScheduler.configureLimits({ maxOccupiedPerAccount: 2 })
  const w1 = wideScheduler.submit({ presetId: 'agent-test', input: { instruction: 'w1' } }, 'desktop')
  const w2 = wideScheduler.submit({ presetId: 'agent-test', input: { instruction: 'w2' } }, 'desktop')
  await waitFor(
    () =>
      wideScheduler.get(USER, w1.agentRunId).status === 'running' &&
      wideScheduler.get(USER, w2.agentRunId).status === 'running',
    '两个占用槽并行启动',
  )
  const w3 = wideScheduler.submit({ presetId: 'agent-test', input: { instruction: 'w3' } }, 'desktop')
  assert.equal(w3.status, 'queued')
  await wideScheduler.dispose()
})

test('estimateBudget：可估算／越界提示／no-long-task／empty-input／未知预设重抛／读取失败退化', async () => {
  const { gateway } = makeGateway()
  const budgetPreset = planPreset('agent-budget', { longTask: { maxTurns: 10, unitChars: 100 } })
  const { registry } = registryOf([budgetPreset, planPreset('agent-plain')])
  const scheduler = schedulerOf(gateway, registry)

  const estimated = scheduler.estimateBudget('agent-budget', { instruction: 'a'.repeat(250) })
  assert.deepEqual(estimated, {
    estimatedTotalChars: 250,
    maxTurns: 10,
    unitChars: 100,
    budgetLimitChars: 1000,
    estimatedUnits: 3,
    problem: null,
    degraded: null,
  })

  const over = scheduler.estimateBudget('agent-budget', { instruction: 'a'.repeat(1200) })
  assert.equal(over.estimatedUnits, 12)
  assert.equal(over.degraded, null)
  assert.match(over.problem ?? '', /超过本预设的回合预算 10 轮/)

  const noLongTask = scheduler.estimateBudget('agent-plain', { instruction: 'hello' })
  assert.equal(noLongTask.degraded, 'no-long-task')
  assert.equal(noLongTask.estimatedTotalChars, null)
  assert.equal(noLongTask.maxTurns, 24)
  assert.equal(noLongTask.unitChars, 1200)
  assert.equal(noLongTask.budgetLimitChars, 28800)

  const empty = scheduler.estimateBudget('agent-budget', { instruction: '   ' })
  assert.equal(empty.degraded, 'empty-input')
  assert.equal(empty.maxTurns, 10)
  assert.equal(empty.budgetLimitChars, 1000)

  // 载荷口径沿用 payloadTextOf：instruction 优先，chapterText 兜底
  const fallback = scheduler.estimateBudget('agent-budget', { instruction: '  ', chapterText: 'abcd' })
  assert.equal(fallback.estimatedTotalChars, 4)
  assert.equal(fallback.degraded, null)

  assert.throws(
    () => scheduler.estimateBudget('agent-missing', { instruction: 'x' }),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )

  // presetOf 非 invalid_arguments 失败 → estimate-unavailable（不抛）；policyReadFailure 优先于 no-long-task
  const failDeps = (presetOf: RunSchedulerDeps['presetOf']) =>
    new RunScheduler({
      runner: { execute: async () => {} },
      currentUser: () => USER,
      presetOf,
      assertCanRun() {},
      persistRun: async () => {},
      audit() {},
    })
  const readFailure = failDeps(() => {
    throw new Error('描述符读取失败')
  }).estimateBudget('agent-anything', { instruction: 'x' })
  assert.equal(readFailure.degraded, 'estimate-unavailable')
  assert.equal(readFailure.estimatedTotalChars, null)
  assert.equal(readFailure.maxTurns, 24)
  const agentFailure = failDeps(() => {
    throw new AgentError('execution_failed', '装载异常')
  }).estimateBudget('agent-anything', { instruction: 'x' })
  assert.equal(agentFailure.degraded, 'estimate-unavailable')
  const original = failDeps(() => {
    throw new AgentError('invalid_arguments', '智能体不存在')
  })
  assert.throws(
    () => original.estimateBudget('agent-anything', { instruction: 'x' }),
    (error: unknown) =>
      error instanceof AgentError && error.code === 'invalid_arguments' && error.message === '智能体不存在',
  )
  await scheduler.dispose()
})

test('服务面：liveRuns 只投影 live；get 归属/不存在；resume 次序；dispose 取消全部并 action=app.quit', async () => {
  const { gateway, calls } = makeGateway({ hang: true })
  const { registry } = registryOf([planPreset()])
  const scheduler = schedulerOf(gateway, registry)

  assert.throws(
    () => scheduler.get(USER, 'missing'),
    (error: unknown) => error instanceof AgentError && error.code === 'run_not_found',
  )
  const first = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'a' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
  const second = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'b' } }, 'desktop')
  assert.throws(
    () => scheduler.get(OTHER, first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  await assert.rejects(
    () => scheduler.cancel(OTHER, first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  assert.equal(scheduler.liveRuns(USER).length, 2)
  assert.deepEqual(scheduler.liveRuns(USER).map((run) => run.status), ['running', 'queued'])
  assert.equal(scheduler.liveRuns(OTHER).length, 0)

  await scheduler.dispose()
  assert.equal(scheduler.get(USER, first.agentRunId).status, 'cancelled')
  assert.equal(scheduler.get(USER, second.agentRunId).status, 'cancelled')
  assert.equal(scheduler.liveRuns(USER).length, 0)
  for (const id of [first.agentRunId, second.agentRunId]) {
    assert.ok(
      calls.audits.some((entry) => entry.action === 'app.quit' && entry.agentRunId === id && entry.status === 'cancelled'),
      `缺 app.quit 审计：${id}`,
    )
  }
  assert.throws(
    () => scheduler.submit({ presetId: 'agent-test', input: { instruction: 'late' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'execution_failed' && error.message === '桌面正在退出',
  )
  await assert.rejects(
    () => scheduler.resume(USER, first.agentRunId),
    (error: unknown) => error instanceof AgentError && error.code === 'execution_failed',
  )
})

test('服务面：终态记录保留可 get 但不进 liveRuns；resume 对已完成运行抛 invalid_arguments；未登录提交 forbidden', async () => {
  const { gateway, switchUser } = makeGateway()
  const { registry } = registryOf([planPreset()])
  const scheduler = schedulerOf(gateway, registry)
  const run = scheduler.submit({ presetId: 'agent-test', input: { instruction: 'x' } }, 'desktop')
  await waitFor(() => scheduler.get(USER, run.agentRunId).status === 'succeeded', '运行完成')
  assert.equal(scheduler.liveRuns(USER).length, 0)
  assert.equal(scheduler.get(USER, run.agentRunId).status, 'succeeded')
  await assert.rejects(
    () => scheduler.resume(USER, run.agentRunId),
    (error: unknown) =>
      error instanceof AgentError &&
      error.code === 'invalid_arguments' &&
      error.message === '自主循环运行不支持按静态步骤续跑',
  )

  switchUser('')
  assert.throws(
    () => scheduler.submit({ presetId: 'agent-test', input: { instruction: 'x' } }, 'desktop'),
    (error: unknown) => error instanceof AgentError && error.code === 'forbidden',
  )
  await scheduler.dispose()
})
