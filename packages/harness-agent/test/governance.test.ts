import assert from 'node:assert/strict'
import test from 'node:test'
import { SKILL_LOAD_TOOL } from '@soforge/harness-tool'
import type { AgentRunInput, AgentRunSnapshot, AgentStepSnapshot } from '@soforge/harness-protocol'
import { AgentExecutor, type AgentExecutorDeps } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { RunScheduler } from '../src/run-scheduler.ts'
import {
  AgentError,
  type AgentAuditEntry,
  type AgentGateway,
  type AgentHistoryTurn,
  type AgentPreset,
  type AgentSessionEventInput,
  type AgentToolCallToken,
} from '../src/preset.ts'
import { capabilitySurfaceOf, runAgentLoop } from '../src/loop.ts'
import {
  AgentCircuitBreaker,
  CIRCUIT_BREAKER_IMMEDIATE_CODES,
  CIRCUIT_BREAKER_THRESHOLD,
  errorCodeOf,
} from '../src/circuit-breaker.ts'
import {
  AGENT_HOOK_NAMES,
  AgentHookRegistry,
  isAgentHookName,
} from '../src/hooks.ts'
import {
  DEFAULT_VERIFIER_ID,
  createDefaultVerifierRegistry,
  type AgentVerifier,
  type AgentVerifierLookup,
} from '../src/verification.ts'
import type {
  AgentCompactionConfig,
  AgentCompactionMessage,
  AgentCompactionPort,
  AgentCompactionResult,
} from '../src/compaction.ts'

/**
 * 1134 I-11：Agent 循环治理（验证器、循环态事件、熔断、钩子、压缩、执行器快照与审计）。
 */

const USER = 'user-1'

function makePreset(descriptorPatch: Record<string, unknown> = {}): AgentPreset {
  return {
    descriptor: {
      presetId: 'agent-gov',
      name: '治理测试智能体',
      description: '验证治理底座',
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

function inputOf(patch: Record<string, unknown> = {}): AgentRunInput {
  return { instruction: '完成任务', ...patch } as AgentRunInput
}

interface GatewayOptions {
  replies?: readonly string[] | ((call: number) => string)
  history?: readonly AgentHistoryTurn[]
  capacity?: number | ((sessionId: string) => number)
  noCapacityPort?: boolean
  toolOutcome?: (
    name: string,
    args: unknown,
    callNumber: number,
  ) => Promise<{ status?: string; content?: string; error?: string }> | { status?: string; content?: string; error?: string }
}

function makeGateway(options: GatewayOptions = {}) {
  let sequence = 0
  let llmCalls = 0
  const requests: Array<Array<{ role: string; content: string }>> = []
  const toolCalls: Array<{ name: string; args: unknown; token: AgentToolCallToken }> = []
  const events: Array<{ sessionId: string; kind: string; payload: Record<string, unknown> }> = []
  const audits: AgentAuditEntry[] = []
  const persistedRuns: AgentRunSnapshot[] = []
  const persistedSteps: AgentStepSnapshot[] = []
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText(messages) {
      llmCalls += 1
      requests.push(messages.map((message) => ({ role: message.role, content: message.content })))
      const reply = typeof options.replies === 'function'
        ? options.replies(llmCalls)
        : options.replies?.[llmCalls - 1] ?? '{"calls":[]}'
      return { text: reply }
    },
    async invokeSkill() {
      throw new AgentError('execution_failed', '测试桩不调用技能')
    },
    async callTool(name, args, token) {
      const callNumber = toolCalls.length + 1
      toolCalls.push({ name, args, token })
      const runId = `tool-${++sequence}`
      return {
        runId,
        wait: async () => {
          const outcome = options.toolOutcome
            ? await options.toolOutcome(name, args, callNumber)
            : { status: 'succeeded', content: 'ok' }
          return {
            status: outcome.status ?? 'succeeded',
            images: [],
            ...(outcome.error !== undefined ? { error: outcome.error } : {}),
            ...(outcome.content !== undefined ? { content: outcome.content } : {}),
          }
        },
      }
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun(record) {
      persistedRuns.push(JSON.parse(JSON.stringify(record.snapshot)) as AgentRunSnapshot)
    },
    async persistStep(_userId, _agentRunId, step) {
      persistedSteps.push(JSON.parse(JSON.stringify(step)) as AgentStepSnapshot)
    },
    audit(entry) {
      audits.push(entry)
    },
    recordSessionEvents(sessionId, batch: readonly AgentSessionEventInput[]) {
      for (const event of batch) events.push({ sessionId, kind: event.kind, payload: event.payload })
    },
    ...(options.noCapacityPort
      ? {}
      : {
        sessionEventCapacity(sessionId: string) {
          if (typeof options.capacity === 'function') return options.capacity(sessionId)
          return options.capacity ?? 4
        },
      }),
    ...(options.history
      ? {
        sessionHistory() {
          return [...options.history!]
        },
      }
      : {}),
  }
  return {
    gateway,
    requests,
    toolCalls,
    events,
    audits,
    persistedRuns,
    persistedSteps,
    llmCalls: () => llmCalls,
  }
}

async function runLoop(options: {
  gateway: AgentGateway
  preset?: AgentPreset
  input?: AgentRunInput
  verifier?: AgentVerifier
  hooks?: AgentHookRegistry
  compaction?: AgentCompactionPort
  history?: readonly AgentHistoryTurn[]
  agentRunId?: string
}) {
  const steps: AgentStepSnapshot[] = []
  const agentRunId = options.agentRunId ?? 'run-1'
  const result = await runAgentLoop({
    gateway: options.gateway,
    preset: options.preset ?? makePreset(),
    input: options.input ?? inputOf({ sessionId: 'sess-1' }),
    agentRunId,
    signal: new AbortController().signal,
    emitStep: (step) => steps.push(step),
    persistStep: (step) => options.gateway.persistStep(USER, agentRunId, step),
    ...(options.verifier ? { verifier: options.verifier } : {}),
    ...(options.hooks ? { hooks: options.hooks } : {}),
    ...(options.compaction ? { compaction: options.compaction } : {}),
    ...(options.history ? { history: options.history } : {}),
  })
  return { result, steps }
}

function schedulerFor(options: {
  gateway: AgentGateway
  preset?: AgentPreset
  deps?: Partial<Omit<AgentExecutorDeps, 'gateway' | 'registry'>>
}): RunScheduler {
  const preset = options.preset ?? makePreset()
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [preset] })
  const runner = new AgentExecutor({ gateway: options.gateway, registry, ...options.deps })
  return new RunScheduler({
    runner,
    currentUser: () => options.gateway.currentUser(),
    presetOf: (presetId) => registry.get(presetId),
    assertCanRun() {},
    persistRun: (record) => options.gateway.persistRun(record),
    audit: (entry) => options.gateway.audit(entry),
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

const skillCall = JSON.stringify({ calls: [{ tool: 'skill_load', args: { name: 'demo' } }] })

function fakeCompaction(result?: (
  messages: readonly AgentCompactionMessage[],
  config: AgentCompactionConfig,
) => AgentCompactionResult) {
  const calls: Array<{ messages: readonly AgentCompactionMessage[]; config: AgentCompactionConfig }> = []
  const port: AgentCompactionPort = {
    enabled: true,
    budgetTokens: 120,
    activeWindow: 2,
    compact(messages, config) {
      calls.push({ messages: messages.map((message) => ({ ...message })), config })
      if (result) return result(messages, config)
      return {
        compacted: true,
        messages: [
          { role: 'system', content: '系统' },
          { role: 'user', content: '压缩摘要' },
          { role: 'assistant', content: '尾部' },
        ],
        dropped: 2,
        tokensBefore: 200,
        tokensAfter: 80,
        protectedKeys: ['system', 'initial-user'],
      }
    },
  }
  return { port, calls }
}

test('循环态与验证：默认验证器通过，写 loop/state 与 loop/verify 事件', async () => {
  const fake = makeGateway({ replies: ['最终交付'] })
  const { result } = await runLoop({ gateway: fake.gateway })
  assert.equal(result.status, 'completed')
  assert.equal(result.turns, 1)
  assert.equal(result.calls, 0)
  assert.equal(result.verifierId, DEFAULT_VERIFIER_ID)
  assert.deepEqual(result.evidence, {
    verifier: DEFAULT_VERIFIER_ID,
    checked: 'no-tool-call',
    turn: 1,
    candidateChars: '最终交付'.length,
  })

  assert.deepEqual(fake.events.map((event) => event.kind), [
    'loop/state',
    'loop/state',
    'loop/verify',
    'loop/state',
  ])
  assert.deepEqual(fake.events.filter((event) => event.kind === 'loop/state').map((event) => event.payload.state), [
    'thinking',
    'verifying',
    'settled',
  ])
  assert.deepEqual(fake.events[0]?.payload, { runId: 'run-1', state: 'thinking', turn: 1, maxTurns: 24 })
  assert.deepEqual(fake.events[2]?.payload, {
    runId: 'run-1',
    turn: 1,
    verifierId: DEFAULT_VERIFIER_ID,
    passed: true,
    terminationReason: 'verified',
  })
  assert.ok(fake.events.every((event) => event.sessionId === 'sess-1'))
})

test('可重试验证失败：注入纠正消息并继续，第二轮通过', async () => {
  let verifyCalls = 0
  const verifier: AgentVerifier = {
    id: 'v-custom',
    verify(request) {
      verifyCalls += 1
      if (request.turn === 1) return { passed: false, retryable: true, reason: '缺少结论' }
      return { passed: true, evidence: { checked: 'custom', chars: request.candidateText.length } }
    },
  }
  const fake = makeGateway({ replies: ['草稿一', '最终交付'] })
  const { result } = await runLoop({ gateway: fake.gateway, verifier })
  assert.equal(result.status, 'completed')
  assert.equal(result.verifierId, 'v-custom')
  assert.deepEqual(result.evidence, { checked: 'custom', chars: 4 })
  assert.equal(verifyCalls, 2)
  assert.equal(fake.llmCalls(), 2)
  const secondMessages = fake.requests[1] ?? []
  assert.ok(secondMessages.some((message) => message.role === 'assistant' && message.content === '草稿一'))
  assert.ok(secondMessages.some((message) =>
    message.role === 'user' && message.content.includes('验证器 v-custom 判定本轮完成候选未通过：缺少结论')))
  const verifyEvents = fake.events.filter((event) => event.kind === 'loop/verify')
  assert.equal(verifyEvents.length, 2)
  assert.deepEqual(verifyEvents[0]?.payload, {
    runId: 'run-1',
    turn: 1,
    verifierId: 'v-custom',
    passed: false,
    retryable: true,
    reason: '缺少结论',
  })
  assert.equal(verifyEvents[1]?.payload.passed, true)
  assert.equal(verifyEvents[1]?.payload.terminationReason, 'verified')
})

test('不可重试验证失败：抛 human_required，事件落 settled', async () => {
  const verifier: AgentVerifier = {
    id: 'v-hard',
    verify() {
      return { passed: false, retryable: false, reason: '需要人工介入', evidence: { flag: true } }
    },
  }
  const fake = makeGateway({ replies: ['草稿'] })
  await assert.rejects(
    () => runLoop({ gateway: fake.gateway, verifier }),
    (error: unknown) =>
      error instanceof AgentError
      && error.code === 'execution_failed'
      && error.terminationReason === 'human_required'
      && error.verifierId === 'v-hard'
      && error.evidence?.flag === true
      && error.message.includes('判定需人工介入：需要人工介入'),
  )
  assert.equal(fake.llmCalls(), 1)
  const verify = fake.events.find((event) => event.kind === 'loop/verify')
  assert.deepEqual(verify?.payload, {
    runId: 'run-1',
    turn: 1,
    verifierId: 'v-hard',
    passed: false,
    retryable: false,
    reason: '需要人工介入',
    terminationReason: 'human_required',
  })
  assert.deepEqual(fake.events.filter((event) => event.kind === 'loop/state').map((event) => event.payload.state), [
    'thinking',
    'verifying',
    'settled',
  ])
})

test('执行器：成功快照写 verified/verifierId/evidence 并审计 agents.run.settled', async () => {
  const fake = makeGateway({ replies: ['完成'] })
  const scheduler = schedulerFor({ gateway: fake.gateway })
  const run = scheduler.submit({ presetId: 'agent-gov', input: inputOf({ sessionId: 'sess-exec' }) }, 'desktop')
  const final = await settled(scheduler, run.agentRunId)
  assert.equal(final.status, 'succeeded')
  assert.equal(final.terminationReason, 'verified')
  assert.equal(final.verifierId, DEFAULT_VERIFIER_ID)
  assert.deepEqual(final.evidence, {
    verifier: DEFAULT_VERIFIER_ID,
    checked: 'no-tool-call',
    turn: 1,
    candidateChars: '完成'.length,
  })
  const settledAudit = fake.audits.find((entry) => entry.action === 'agents.run.settled')
  assert.ok(settledAudit)
  assert.equal(settledAudit!.kind, 'agents.run')
  assert.equal(settledAudit!.status, 'succeeded')
  assert.equal(settledAudit!.sessionId, 'sess-exec')
  assert.equal(settledAudit!.terminationReason, 'verified')
  assert.equal(settledAudit!.agentId, 'agent-gov')
  const persisted = fake.persistedRuns.at(-1)
  assert.equal(persisted?.status, 'succeeded')
  assert.equal(persisted?.terminationReason, 'verified')
  assert.equal(persisted?.verifierId, DEFAULT_VERIFIER_ID)
  assert.deepEqual(persisted?.evidence, final.evidence)
})

test('执行器：验证器覆盖优先级（运行 > 预设 > 默认），未注册预检拒绝且不调用模型', async () => {
  const verifiers = createDefaultVerifierRegistry()
  verifiers.register({
    id: 'preset-v',
    verify: () => ({ passed: true, evidence: { which: 'preset' } }),
  })
  verifiers.register({
    id: 'override-v',
    verify: () => ({ passed: true, evidence: { which: 'override' } }),
  })
  const fake = makeGateway({ replies: ['完成', '完成'] })
  const scheduler = schedulerFor({
    gateway: fake.gateway,
    preset: makePreset({ verifierId: 'preset-v' }),
    deps: { verifiers },
  })

  const first = scheduler.submit({ presetId: 'agent-gov', input: inputOf() }, 'desktop')
  const firstFinal = await settled(scheduler, first.agentRunId)
  assert.equal(firstFinal.status, 'succeeded')
  assert.equal(firstFinal.verifierId, 'preset-v')
  assert.deepEqual(firstFinal.evidence, { which: 'preset' })

  const second = scheduler.submit(
    { presetId: 'agent-gov', input: inputOf(), verifierId: 'override-v' },
    'desktop',
  )
  const secondFinal = await settled(scheduler, second.agentRunId)
  assert.equal(secondFinal.status, 'succeeded')
  assert.equal(secondFinal.verifierId, 'override-v')
  assert.deepEqual(secondFinal.evidence, { which: 'override' })

  // 运行覆盖项未注册 + 预设声明未注册：均在预检失败，不调用模型、不写步骤/事件
  const missingFake = makeGateway({ replies: ['不应被调用'] })
  const missingScheduler = schedulerFor({
    gateway: missingFake.gateway,
    preset: makePreset({ verifierId: 'missing-preset-verifier' }),
    deps: { verifiers: createDefaultVerifierRegistry() },
  })
  const badOverride = missingScheduler.submit(
    { presetId: 'agent-gov', input: inputOf(), verifierId: 'missing-run-verifier' },
    'desktop',
  )
  const badOverrideFinal = await settled(missingScheduler, badOverride.agentRunId)
  assert.equal(badOverrideFinal.status, 'failed')
  assert.equal(badOverrideFinal.error?.code, 'service_unavailable')
  assert.match(badOverrideFinal.error?.message ?? '', /验证器未注册：missing-run-verifier/)
  assert.equal(badOverrideFinal.terminationReason, undefined)
  assert.equal(missingFake.llmCalls(), 0)
  assert.equal(missingFake.events.length, 0)
  assert.equal(badOverrideFinal.steps.length, 0)

  const badPreset = missingScheduler.submit({ presetId: 'agent-gov', input: inputOf() }, 'desktop')
  const badPresetFinal = await settled(missingScheduler, badPreset.agentRunId)
  assert.equal(badPresetFinal.status, 'failed')
  assert.equal(badPresetFinal.error?.code, 'service_unavailable')
  assert.match(badPresetFinal.error?.message ?? '', /验证器未注册：missing-preset-verifier/)
  assert.equal(missingFake.llmCalls(), 0)
})

test('执行器：不可重试验证失败落快照 human_required 并审计 terminationReason', async () => {
  const verifiers: AgentVerifierLookup = {
    get(id) {
      if (id !== 'v-hard') return undefined
      return {
        id: 'v-hard',
        verify: () => ({ passed: false, retryable: false, reason: '缺少人工确认', evidence: { need: 'human' } }),
      }
    },
    defaultVerifierId: () => DEFAULT_VERIFIER_ID,
  }
  const fake = makeGateway({ replies: ['草稿'] })
  const scheduler = schedulerFor({
    gateway: fake.gateway,
    preset: makePreset({ verifierId: 'v-hard' }),
    deps: { verifiers },
  })
  const run = scheduler.submit({ presetId: 'agent-gov', input: inputOf({ sessionId: 'sess-hard' }) }, 'desktop')
  const final = await settled(scheduler, run.agentRunId)
  assert.equal(final.status, 'failed')
  assert.equal(final.error?.code, 'execution_failed')
  assert.match(final.error?.message ?? '', /判定需人工介入：缺少人工确认/)
  assert.equal(final.terminationReason, 'human_required')
  assert.equal(final.verifierId, 'v-hard')
  assert.deepEqual(final.evidence, { need: 'human' })
  assert.equal(fake.llmCalls(), 1)
  const audit = fake.audits.find((entry) => entry.action === 'agents.run.settled')
  assert.equal(audit?.status, 'failed')
  assert.equal(audit?.errorCode, 'execution_failed')
  assert.equal(audit?.terminationReason, 'human_required')
  assert.equal(audit?.sessionId, 'sess-hard')
})

test('熔断：同一工具连续失败 3 次触发 circuit_broken，已落步/事件保留', async () => {
  assert.equal(CIRCUIT_BREAKER_THRESHOLD, 3)
  assert.deepEqual([...CIRCUIT_BREAKER_IMMEDIATE_CODES], ['TOOL_APPROVAL_REJECTED', 'invalid_arguments', 'CONSTRAINT_VIOLATION'])
  const breaker = new AgentCircuitBreaker()
  assert.equal(breaker.recordFailure('t', new AgentError('execution_failed', 'x')).tripped, false)
  assert.equal(breaker.recordFailure('t', new AgentError('execution_failed', 'x')).tripped, false)
  assert.equal(breaker.recordFailure('t', new AgentError('execution_failed', 'x')).tripped, true)
  breaker.recordSuccess('t')
  assert.equal(breaker.consecutiveFailures('t'), 0)
  assert.equal(errorCodeOf({ code: 'invalid_arguments' }), 'invalid_arguments')

  const fake = makeGateway({
    replies: [skillCall, skillCall, skillCall],
    toolOutcome: () => ({ status: 'failed', error: '工具连续失败' }),
  })
  await assert.rejects(
    () => runLoop({ gateway: fake.gateway }),
    (error: unknown) =>
      error instanceof AgentError
      && error.code === 'execution_failed'
      && error.terminationReason === 'circuit_broken'
      && error.message.includes('连续失败触发熔断（3/3）')
      && error.message.includes('工具连续失败'),
  )
  assert.equal(fake.toolCalls.length, 3)
  assert.equal(fake.llmCalls(), 3)
  const failedSteps = fake.persistedSteps.filter((step) => step.status === 'failed' && step.kind === 'skill')
  assert.equal(failedSteps.length, 3)
  assert.equal(fake.events.some((event) => event.kind === 'loop/verify'), false)
  assert.equal(fake.events.filter((event) => event.kind === 'loop/state').at(-1)?.payload.state, 'settled')
})

test('熔断：成功调用清零连续失败计数', async () => {
  const outcomes = ['failed', 'failed', 'succeeded', 'failed', 'failed'] as const
  const fake = makeGateway({
    replies: [skillCall, skillCall, skillCall, skillCall, skillCall, '最终交付'],
    toolOutcome: (_name, _args, callNumber) => {
      const status = outcomes[callNumber - 1] ?? 'succeeded'
      return status === 'succeeded'
        ? { status, content: 'ok' }
        : { status, error: `失败 ${callNumber}` }
    },
  })
  const { result } = await runLoop({ gateway: fake.gateway })
  assert.equal(result.status, 'completed')
  assert.equal(fake.toolCalls.length, 5)
  assert.equal(fake.llmCalls(), 6)
  assert.equal(fake.persistedSteps.filter((step) => step.status === 'failed').length, 4)
  assert.equal(fake.persistedSteps.filter((step) => step.status === 'succeeded' && step.kind === 'skill').length, 1)
})

test('熔断：权限拒绝与约束违例即时触发（首败 1/3 即熔断）', async () => {
  for (const code of CIRCUIT_BREAKER_IMMEDIATE_CODES) {
    const fake = makeGateway({
      replies: [skillCall, skillCall],
      toolOutcome: () => {
        throw Object.assign(new Error(`拒绝：${code}`), { code })
      },
    })
    await assert.rejects(
      () => runLoop({ gateway: fake.gateway }),
      (error: unknown) =>
        error instanceof AgentError
        && error.code === 'execution_failed'
        && error.terminationReason === 'circuit_broken'
        && error.message.includes('（1/3，即时熔断）')
        && error.message.includes(`拒绝：${code}`),
    )
    assert.equal(fake.toolCalls.length, 1)
    assert.equal(fake.events.filter((event) => event.kind === 'loop/state').at(-1)?.payload.state, 'settled')
  }
})

test('钩子：闭集四名、注册/撤销/非法参数抛错、pre-step 交集收窄与抛错降级', async () => {
  assert.deepEqual([...AGENT_HOOK_NAMES], [
    'agent/pre-step',
    'tools/result',
    'compaction_starting',
    'compaction_complete',
  ])
  assert.equal(isAgentHookName('agent/pre-step'), true)
  assert.equal(isAgentHookName('agent/post-step'), false)

  const hooks = new AgentHookRegistry()
  assert.throws(
    () => hooks.register('agent/post-step' as never, () => {}),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  assert.throws(
    () => hooks.register('tools/result', 'not-a-function' as never),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )

  const surface = capabilitySurfaceOf(makePreset())
  const payloadOf = (patch: Record<string, unknown> = {}) => ({
    runId: 'run-1',
    presetId: 'agent-gov',
    turn: 1,
    phase: 'executing' as const,
    capabilitySurface: surface,
    policySummary: { tools: surface.map((tool) => ({ toolId: tool.id, policy: tool.policy })) },
    ...patch,
  })
  const seenIds: string[][] = []
  const offFilter = hooks.register('agent/pre-step', (payload: any) => {
    seenIds.push(payload.capabilitySurface.map((tool: any) => tool.id))
    return { visibleTools: ['skill_load', 'enter_plan'] }
  })
  const offNoop = hooks.register('agent/pre-step', (payload: any) => {
    seenIds.push(payload.capabilitySurface.map((tool: any) => tool.id))
    return undefined
  })
  assert.deepEqual(hooks.names(), ['agent/pre-step'])
  assert.equal(hooks.handlersOf('agent/pre-step').length, 2)
  const filtered = await hooks.runPreStep(payloadOf())
  assert.deepEqual(filtered.visibleToolIds, ['skill_load', 'enter_plan'])
  assert.equal(filtered.visibleTools.some((tool) => tool.id === 'image.t2i'), false)
  assert.equal(filtered.degraded, undefined)
  assert.ok(seenIds[0]?.includes('image.t2i'))
  assert.ok(seenIds[1]?.includes('image.t2i'))
  offFilter()
  offNoop()
  offNoop()
  assert.deepEqual(hooks.names(), [])

  let afterThrowCalled = false
  const degradeHooks = new AgentHookRegistry()
  degradeHooks.register('agent/pre-step', () => ({ visibleTools: ['skill_load'] }))
  degradeHooks.register('agent/pre-step', () => {
    throw new Error('pre-step 故障')
  })
  degradeHooks.register('agent/pre-step', () => {
    afterThrowCalled = true
    return { visibleTools: [] }
  })
  const degraded = await degradeHooks.runPreStep(payloadOf())
  assert.equal(degraded.degraded, 'error')
  assert.deepEqual(degraded.visibleToolIds, surface.map((tool) => tool.id))
  assert.equal(afterThrowCalled, false)

  // 抛错降级后主链继续：模型可正常调用原能力面工具并完成，并留下治理审计行
  const fake = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }] }), '最终交付'],
  })
  const loopHooks = new AgentHookRegistry()
  loopHooks.register('agent/pre-step', () => {
    throw new Error('pre-step 故障')
  })
  const { result } = await runLoop({ gateway: fake.gateway, hooks: loopHooks })
  assert.equal(result.status, 'completed')
  assert.equal(fake.toolCalls.length, 1)
  assert.equal(fake.llmCalls(), 2)
  assert.ok(
    fake.audits.some(
      (entry) => entry.action === 'agent.pre-step.degraded'
        && entry.kind === 'governance'
        && entry.policyRef === 'pre-step.error',
    ),
    '抛错降级应写治理审计行',
  )
})

test('钩子：pre-step 过滤后的能力面在循环调用边界生效', async () => {
  const hooks = new AgentHookRegistry()
  hooks.register('agent/pre-step', () => ({ visibleTools: ['skill_load', 'enter_plan', 'exit_plan_mode'] }))
  const fake = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }] })],
  })
  await assert.rejects(
    () => runLoop({ gateway: fake.gateway, hooks }),
    (error: unknown) =>
      error instanceof AgentError
      && error.code === 'invalid_arguments'
      && error.message.includes('工具不在能力面内：image.t2i'),
  )
  assert.equal(fake.toolCalls.length, 0)
})

test('钩子：tools/result 抛错只告警不打断主链', async () => {
  const seen: Array<Record<string, unknown>> = []
  const hooks = new AgentHookRegistry()
  hooks.register('tools/result', (payload: any) => {
    seen.push(payload)
    throw new Error('observer 故障')
  })
  const fake = makeGateway({ replies: [skillCall, '最终交付'] })
  const { result } = await runLoop({ gateway: fake.gateway, hooks })
  assert.equal(result.status, 'completed')
  assert.equal(fake.toolCalls.length, 1)
  assert.equal(seen.length, 1)
  assert.deepEqual(seen[0], {
    agentRunId: 'run-1',
    presetId: 'agent-gov',
    turn: 1,
    tool: SKILL_LOAD_TOOL.id,
    toolCallId: 'tool-1',
    status: 'succeeded',
  })
})

test('上下文压缩：容量充足时写配对事件、钩子与替换后的消息，模型看到压缩摘要', async () => {
  const history: AgentHistoryTurn[] = [
    { role: 'user', content: '旧问题' },
    { role: 'assistant', content: '旧回答' },
  ]
  const { port, calls } = fakeCompaction()
  const hooks = new AgentHookRegistry()
  const started: Array<Record<string, unknown>> = []
  const completed: Array<Record<string, unknown>> = []
  hooks.register('compaction_starting', (payload: any) => {
    started.push(payload)
  })
  hooks.register('compaction_complete', (payload: any) => {
    completed.push(payload)
  })
  const fake = makeGateway({ replies: ['完成'], capacity: 2 })
  const { result } = await runLoop({
    gateway: fake.gateway,
    input: inputOf({ sessionId: 'sess-c' }),
    hooks,
    compaction: port,
    history,
  })
  assert.equal(result.status, 'completed')
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0]?.config, { budgetTokens: 120, activeWindow: 2 })
  assert.equal(calls[0]?.messages.length, 4)
  assert.ok(calls[0]?.messages.some((message) => message.content.includes('旧问题')))

  const compactionEvents = fake.events.filter((event) =>
    event.kind === 'compaction_starting' || event.kind === 'compaction_complete')
  assert.deepEqual(compactionEvents.map((event) => event.kind), ['compaction_starting', 'compaction_complete'])
  assert.deepEqual(compactionEvents[0]?.payload, {
    runId: 'run-1',
    turn: 1,
    tokensBefore: 200,
    budgetTokens: 120,
    activeWindow: 2,
  })
  assert.deepEqual(compactionEvents[1]?.payload, {
    runId: 'run-1',
    turn: 1,
    dropped: 2,
    tokensBefore: 200,
    tokensAfter: 80,
    ok: true,
  })
  assert.deepEqual(started, [{
    runId: 'run-1',
    turn: 1,
    tokensBefore: 200,
    budgetTokens: 120,
    activeWindow: 2,
    agentRunId: 'run-1',
    presetId: 'agent-gov',
  }])
  assert.deepEqual(completed, [{
    runId: 'run-1',
    turn: 1,
    dropped: 2,
    tokensBefore: 200,
    tokensAfter: 80,
    ok: true,
    agentRunId: 'run-1',
    presetId: 'agent-gov',
  }])
  assert.deepEqual(fake.requests[0], [
    { role: 'system', content: '系统' },
    { role: 'user', content: '压缩摘要' },
    { role: 'assistant', content: '尾部' },
  ])
  assert.equal(fake.audits.some((entry) => entry.action === 'context.compaction.skipped'), false)
})

test('上下文压缩：容量不足或容量端口缺失时跳过并写 governance 审计（失败关闭）', async () => {
  const history: AgentHistoryTurn[] = [
    { role: 'user', content: '旧问题' },
    { role: 'assistant', content: '旧回答' },
  ]
  for (const variant of [
    { capacity: 1, noCapacityPort: false },
    { capacity: undefined, noCapacityPort: true },
  ]) {
    const { port, calls } = fakeCompaction()
    const fake = makeGateway({
      replies: ['完成'],
      history,
      ...(variant.noCapacityPort ? { noCapacityPort: true } : { capacity: variant.capacity }),
    })
    const { result } = await runLoop({
      gateway: fake.gateway,
      input: inputOf({ sessionId: 'sess-c' }),
      compaction: port,
      history,
    })
    assert.equal(result.status, 'completed')
    assert.equal(calls.length, 0)
    assert.equal(fake.events.some((event) => event.kind.startsWith('compaction_')), false)
    const skip = fake.audits.find((entry) => entry.action === 'context.compaction.skipped')
    assert.ok(skip, JSON.stringify(variant))
    assert.equal(skip!.kind, 'governance')
    assert.equal(skip!.policyRef, 'compaction.event-capacity')
    assert.equal(skip!.agentId, 'agent-gov')
    assert.equal(skip!.agentRunId, 'run-1')
    assert.equal(skip!.sessionId, 'sess-c')
    // 原始消息序列未被替换
    assert.equal(fake.requests[0]?.length, 4)
    assert.ok(fake.requests[0]?.some((message) => message.content.includes('旧问题')))
  }
})

test('上下文压缩：缺保护项/压缩抛错分别写审计并保持原消息', async () => {
  const history: AgentHistoryTurn[] = [
    { role: 'user', content: '旧问题' },
    { role: 'assistant', content: '旧回答' },
  ]

  const missing = fakeCompaction((messages) => ({
    compacted: false,
    reason: 'missing-protected-items',
    missingProtected: ['initial-user'],
    messages,
    dropped: 0,
    tokensBefore: 10,
    tokensAfter: 10,
  }))
  const fakeMissing = makeGateway({ replies: ['完成'], history, capacity: 2 })
  const missingRun = await runLoop({
    gateway: fakeMissing.gateway,
    input: inputOf({ sessionId: 'sess-c' }),
    compaction: missing.port,
    history,
  })
  assert.equal(missingRun.result.status, 'completed')
  assert.equal(missing.calls.length, 1)
  assert.equal(fakeMissing.events.some((event) => event.kind.startsWith('compaction_')), false)
  const missingAudit = fakeMissing.audits.find((entry) => entry.action === 'context.compaction.skipped')
  assert.equal(missingAudit?.policyRef, 'compaction.missing-protected')
  assert.equal(missingAudit?.kind, 'governance')
  assert.equal(fakeMissing.requests[0]?.some((message) => message.content.includes('旧问题')), true)

  const broken = fakeCompaction(() => {
    throw new Error('压缩故障')
  })
  const fakeBroken = makeGateway({ replies: ['完成'], history, capacity: 2 })
  const brokenRun = await runLoop({
    gateway: fakeBroken.gateway,
    input: inputOf({ sessionId: 'sess-c' }),
    compaction: broken.port,
    history,
  })
  assert.equal(brokenRun.result.status, 'completed')
  const brokenAudit = fakeBroken.audits.find((entry) => entry.action === 'context.compaction.skipped')
  assert.equal(brokenAudit?.policyRef, 'compaction.failed')
  assert.equal(fakeBroken.events.some((event) => event.kind.startsWith('compaction_')), false)
})

test('上下文压缩：禁用的压缩端口不调用不审计', async () => {
  const { port, calls } = fakeCompaction()
  const disabled: AgentCompactionPort = { ...port, enabled: false }
  const fake = makeGateway({ replies: ['完成'], capacity: 4 })
  const { result } = await runLoop({
    gateway: fake.gateway,
    input: inputOf({ sessionId: 'sess-c' }),
    compaction: disabled,
  })
  assert.equal(result.status, 'completed')
  assert.equal(calls.length, 0)
  assert.equal(fake.audits.some((entry) => entry.action === 'context.compaction.skipped'), false)
})
