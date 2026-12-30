import assert from 'node:assert/strict'
import test from 'node:test'
import type { AgentRunInput, AgentStepSnapshot } from '@soforge/harness-protocol'
import { AgentExecutor } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { capabilitySurfaceOf, runAgentLoop } from '../src/loop.ts'
import {
  AGENT_PRE_STEP_PHASES,
  AgentHookRegistry,
  DEFAULT_PRE_STEP_TIMEOUT_MS,
  isAgentPreStepPhase,
  type AgentPolicySummary,
  type AgentPreStepPhase,
  type AgentPreStepResolution,
} from '../src/hooks.ts'
import { AgentError, type AgentAuditEntry, type AgentGateway, type AgentPreset, type AgentRunRecord, type AgentSessionEventInput } from '../src/preset.ts'
import type { AgentVerifier } from '../src/verification.ts'

/**
 * 1136 W2.2：按阶段工具暴露（阶段轴、pre-step 收窄、可见集提示词与调用边界、
 * `tool/visible` 变化写与容量跳过、超时降级审计、执行器 registerHook）。
 */

const USER = 'user-1'

function makePreset(): AgentPreset {
  return {
    descriptor: {
      presetId: 'agent-tv',
      name: '可见集测试智能体',
      description: '测试按阶段工具暴露',
      version: '1.0.0',
      capabilities: ['skills.invoke'],
      available: true,
      toolWhitelist: ['image.t2i'],
      skillBindings: [{ skillId: 't2i', toolId: 'image.t2i', responsibilities: ['main-visual'] }],
    } as AgentPreset['descriptor'],
    steps: [],
  }
}

function inputOf(patch: Record<string, unknown> = {}): AgentRunInput {
  return { instruction: '完成任务', sessionId: 'sess-1', ...patch } as AgentRunInput
}

const FULL_SURFACE_IDS = ['skill_load', 'enter_plan', 'exit_plan_mode', 'image.t2i']

interface GatewayOptions {
  replies: readonly string[]
  capacity?: number
}

function makeGateway(options: GatewayOptions) {
  let sequence = 0
  let llmCalls = 0
  const requests: Array<Array<{ role: string; content: string }>> = []
  const toolCalls: Array<{ name: string; args: unknown }> = []
  const events: Array<{ sessionId: string; kind: string; payload: Record<string, unknown> }> = []
  const audits: AgentAuditEntry[] = []
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText(messages) {
      llmCalls += 1
      requests.push(messages.map((message) => ({ role: message.role, content: message.content })))
      const reply = options.replies[llmCalls - 1] ?? '{"calls":[]}'
      return { text: reply }
    },
    async invokeSkill() {
      throw new AgentError('execution_failed', '测试桩不调用技能')
    },
    async callTool(name, args) {
      toolCalls.push({ name, args })
      const runId = `tool-${++sequence}`
      return {
        runId,
        wait: async () => ({ status: 'succeeded', images: [], content: 'ok' }),
      }
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun() {},
    async persistStep(_userId, _agentRunId, _step: AgentStepSnapshot) {},
    audit(entry) {
      audits.push(entry)
    },
    recordSessionEvents(sessionId, batch: readonly AgentSessionEventInput[]) {
      for (const event of batch) events.push({ sessionId, kind: event.kind, payload: event.payload })
    },
    sessionEventCapacity() {
      return options.capacity ?? 10
    },
  }
  return {
    gateway,
    requests,
    toolCalls,
    events,
    audits,
    llmCalls: () => llmCalls,
  }
}

function systemOf(request: Array<{ role: string; content: string }> | undefined): string {
  return request?.find((message) => message.role === 'system')?.content ?? ''
}

async function runLoop(options: {
  gateway: AgentGateway
  preset?: AgentPreset
  input?: AgentRunInput
  hooks?: AgentHookRegistry
  verifier?: AgentVerifier
}) {
  const steps: AgentStepSnapshot[] = []
  const result = await runAgentLoop({
    gateway: options.gateway,
    preset: options.preset ?? makePreset(),
    input: options.input ?? inputOf(),
    agentRunId: 'run-1',
    signal: new AbortController().signal,
    emitStep: (step) => steps.push(step),
    persistStep: () => Promise.resolve(),
    ...(options.hooks ? { hooks: options.hooks } : {}),
    ...(options.verifier ? { verifier: options.verifier } : {}),
  })
  return { result, steps }
}

test('钩子契约：阶段闭集、输入字段、交集收窄、越界告警与 promptPatch 拼接', async () => {
  assert.deepEqual([...AGENT_PRE_STEP_PHASES], ['planning', 'executing', 'verifying'])
  assert.equal(isAgentPreStepPhase('planning'), true)
  assert.equal(isAgentPreStepPhase('thinking'), false)
  assert.equal(new AgentHookRegistry().preStepTimeoutMs, DEFAULT_PRE_STEP_TIMEOUT_MS)
  assert.equal(new AgentHookRegistry({ preStepTimeoutMs: 0 }).preStepTimeoutMs, DEFAULT_PRE_STEP_TIMEOUT_MS)
  assert.equal(new AgentHookRegistry({ preStepTimeoutMs: Number.NaN }).preStepTimeoutMs, DEFAULT_PRE_STEP_TIMEOUT_MS)
  assert.equal(new AgentHookRegistry({ preStepTimeoutMs: 0.5 }).preStepTimeoutMs, DEFAULT_PRE_STEP_TIMEOUT_MS)
  assert.equal(new AgentHookRegistry({ preStepTimeoutMs: 120 }).preStepTimeoutMs, 120)

  const surface = capabilitySurfaceOf(makePreset())
  assert.deepEqual(surface.map((tool) => tool.id), FULL_SURFACE_IDS)
  const hooks = new AgentHookRegistry()
  const payloads: Array<{ runId: string; presetId: string; turn: number; sessionId?: string; phase: AgentPreStepPhase; policySummary: AgentPolicySummary }> = []
  hooks.register('agent/pre-step', (payload: any) => {
    payloads.push({
      runId: payload.runId,
      presetId: payload.presetId,
      turn: payload.turn,
      ...(payload.sessionId ? { sessionId: payload.sessionId } : {}),
      phase: payload.phase,
      policySummary: payload.policySummary,
    })
    return { visibleTools: ['skill_load', 'enter_plan', 'not-a-tool'], promptPatch: '第一条提示' }
  })
  hooks.register('agent/pre-step', () => ({ visibleTools: ['enter_plan', 'skill_load'], promptPatch: '第二条提示' }))
  hooks.register('agent/pre-step', () => undefined)

  const warnings: string[] = []
  const originalWarn = console.warn
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '))
  }
  let resolution: AgentPreStepResolution
  try {
    resolution = await hooks.runPreStep({
      runId: 'run-9',
      presetId: 'agent-tv',
      turn: 2,
      sessionId: 'sess-1',
      phase: 'planning',
      capabilitySurface: surface,
      policySummary: {
        tools: surface.map((tool) => ({
          toolId: tool.id,
          policy: tool.policy,
          ...(tool.riskTier ? { riskTier: tool.riskTier } : {}),
        })),
      },
    })
  } finally {
    console.warn = originalWarn
  }
  assert.deepEqual(resolution.visibleToolIds, ['skill_load', 'enter_plan'])
  assert.equal(resolution.promptPatch, '第一条提示\n\n第二条提示')
  assert.equal(resolution.degraded, undefined)
  assert.equal(payloads.length, 1)
  assert.equal(payloads[0]?.runId, 'run-9')
  assert.equal(payloads[0]?.presetId, 'agent-tv')
  assert.equal(payloads[0]?.turn, 2)
  assert.equal(payloads[0]?.sessionId, 'sess-1')
  assert.equal(payloads[0]?.phase, 'planning')
  assert.deepEqual(payloads[0]?.policySummary, {
    tools: surface.map((tool) => ({
      toolId: tool.id,
      policy: tool.policy,
      ...(tool.riskTier ? { riskTier: tool.riskTier } : {}),
    })),
  })
  assert.ok(warnings.some((line) => line.includes('越界工具') && line.includes('not-a-tool')))

  // 非法返回值：非对象、visibleTools 非数组只告警忽略，不扩大也不崩
  const badHooks = new AgentHookRegistry()
  badHooks.register('agent/pre-step', () => 'oops')
  badHooks.register('agent/pre-step', () => ({ visibleTools: 'skill_load' }))
  const badWarnings: string[] = []
  console.warn = (...args: unknown[]) => {
    badWarnings.push(args.map(String).join(' '))
  }
  let badResolution: AgentPreStepResolution
  try {
    badResolution = await badHooks.runPreStep({
      runId: 'r',
      presetId: 'p',
      turn: 1,
      phase: 'executing',
      capabilitySurface: surface,
      policySummary: { tools: [] },
    })
  } finally {
    console.warn = originalWarn
  }
  assert.deepEqual(badResolution.visibleToolIds, FULL_SURFACE_IDS)
  assert.equal(badResolution.degraded, undefined)
  assert.equal(badWarnings.length, 2)
})

test('钩子超时：挂起处理器在阈值内回落完整能力面并标记 degraded:timeout', async () => {
  const surface = capabilitySurfaceOf(makePreset())
  const hooks = new AgentHookRegistry({ preStepTimeoutMs: 10 })
  hooks.register('agent/pre-step', () => ({ visibleTools: ['skill_load'] }))
  hooks.register('agent/pre-step', () => new Promise(() => {}))
  const originalWarn = console.warn
  console.warn = () => {}
  let resolution: AgentPreStepResolution
  const started = Date.now()
  try {
    resolution = await hooks.runPreStep({
      runId: 'r',
      presetId: 'p',
      turn: 1,
      phase: 'executing',
      capabilitySurface: surface,
      policySummary: { tools: [] },
    })
  } finally {
    console.warn = originalWarn
  }
  assert.ok(Date.now() - started < 1000, '超时应在阈值附近回落，不无限等待')
  assert.equal(resolution.degraded, 'timeout')
  assert.deepEqual(resolution.visibleToolIds, FULL_SURFACE_IDS)
  assert.equal(resolution.promptPatch, undefined)
})

test('按阶段工具暴露：三阶段可见集驱动提示词与调用边界，并写 tool/visible 变化事件', async () => {
  const hooks = new AgentHookRegistry()
  const phases: AgentPreStepPhase[] = []
  hooks.register('agent/pre-step', (payload: any) => {
    phases.push(payload.phase)
    const byPhase: Record<AgentPreStepPhase, string[]> = {
      executing: ['skill_load', 'enter_plan'],
      planning: ['skill_load', 'exit_plan_mode'],
      verifying: ['skill_load'],
    }
    return { visibleTools: byPhase[payload.phase as AgentPreStepPhase], promptPatch: `阶段提示-${payload.phase}` }
  })
  const fake = makeGateway({
    replies: [
      JSON.stringify({ calls: [{ tool: 'enter_plan', args: {} }] }),
      JSON.stringify({ calls: [{ tool: 'exit_plan_mode', args: { plan: '# 计划\n正文' } }] }),
      '最终交付',
    ],
  })
  let verifyCalls = 0
  const verifier: AgentVerifier = {
    id: 'test-retryable',
    verify() {
      verifyCalls += 1
      return verifyCalls === 1
        ? { passed: false, retryable: true, reason: '先修正' }
        : { passed: true }
    },
  }
  const { result } = await runLoop({ gateway: fake.gateway, hooks, verifier })

  assert.equal(result.status, 'completed')
  assert.equal(result.turns, 3)
  assert.equal(fake.toolCalls.length, 2)
  assert.deepEqual(phases, ['executing', 'planning', 'verifying'])

  // 当轮系统提示词只序列化可见集目录（隐藏工具 id 不出现），并带 promptPatch
  const first = systemOf(fake.requests[0])
  assert.ok(first.includes('"id": "skill_load"') && first.includes('"id": "enter_plan"'))
  assert.equal(first.includes('"id": "exit_plan_mode"'), false)
  assert.equal(first.includes('"id": "image.t2i"'), false)
  assert.ok(first.includes('阶段提示-executing'))
  const second = systemOf(fake.requests[1])
  assert.ok(second.includes('"id": "exit_plan_mode"'))
  assert.equal(second.includes('"id": "enter_plan"'), false)
  assert.ok(second.includes('阶段提示-planning'))
  const third = systemOf(fake.requests[2])
  assert.ok(third.includes('"id": "skill_load"'))
  assert.equal(third.includes('"id": "enter_plan"'), false)
  assert.equal(third.includes('"id": "exit_plan_mode"'), false)
  assert.equal(third.includes('"id": "image.t2i"'), false)
  assert.ok(third.includes('阶段提示-verifying'))

  // tool/visible 只在变化时写：首轮相对完整能力面收窄、规划切换、验证阶段收窄共 3 条
  const visibleEvents = fake.events.filter((event) => event.kind === 'tool/visible')
  assert.equal(visibleEvents.length, 3)
  assert.equal(fake.events.filter((event) => event.kind === 'loop/state').length > 0, true)
  assert.deepEqual(visibleEvents[0]?.payload, {
    runId: 'run-1',
    phase: 'executing',
    tools: ['skill_load', 'enter_plan'],
    removed: ['exit_plan_mode', 'image.t2i'],
  })
  assert.deepEqual(visibleEvents[1]?.payload, {
    runId: 'run-1',
    phase: 'planning',
    tools: ['skill_load', 'exit_plan_mode'],
    added: ['exit_plan_mode'],
    removed: ['enter_plan'],
  })
  assert.deepEqual(visibleEvents[2]?.payload, {
    runId: 'run-1',
    phase: 'verifying',
    tools: ['skill_load'],
    removed: ['exit_plan_mode'],
  })
  assert.equal(fake.events.filter((event) => event.kind === 'tool/visible').every((event) => event.sessionId === 'sess-1'), true)
})

test('可见集同一集合跨轮不重复写事件；容量 <1 时跳过写入；无钩子/无裁剪目录逐字一致', async () => {
  // 容量为 0：裁剪发生但事件跳过，运行仍完成
  const capacityHooks = new AgentHookRegistry()
  capacityHooks.register('agent/pre-step', () => ({ visibleTools: ['skill_load'] }))
  const capacityFake = makeGateway({ replies: ['最终交付'], capacity: 0 })
  const capacityRun = await runLoop({ gateway: capacityFake.gateway, hooks: capacityHooks })
  assert.equal(capacityRun.result.status, 'completed')
  assert.equal(capacityFake.events.filter((event) => event.kind === 'tool/visible').length, 0)
  assert.equal(systemOf(capacityFake.requests[0]).includes('"id": "image.t2i"'), false)

  // 连续两轮返回同一裁剪集：只写一次事件
  const stableHooks = new AgentHookRegistry()
  stableHooks.register('agent/pre-step', () => ({ visibleTools: ['skill_load'] }))
  const stableFake = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'skill_load', args: { name: 'demo' } }] }), '最终交付'],
  })
  const stableRun = await runLoop({ gateway: stableFake.gateway, hooks: stableHooks })
  assert.equal(stableRun.result.status, 'completed')
  assert.equal(stableFake.events.filter((event) => event.kind === 'tool/visible').length, 1)

  // 无钩子 vs 返回完整能力面的无裁剪钩子：系统提示词逐字一致，且 0 条 tool/visible 事件
  const plainFake = makeGateway({ replies: ['最终交付'] })
  await runLoop({ gateway: plainFake.gateway })
  const fullHooks = new AgentHookRegistry()
  fullHooks.register('agent/pre-step', (payload: any) => ({
    visibleTools: payload.capabilitySurface.map((tool: any) => tool.id),
  }))
  const fullFake = makeGateway({ replies: ['最终交付'] })
  await runLoop({ gateway: fullFake.gateway, hooks: fullHooks })
  assert.equal(systemOf(fullFake.requests[0]), systemOf(plainFake.requests[0]))
  assert.deepEqual(fullFake.requests, plainFake.requests)
  assert.equal(plainFake.events.filter((event) => event.kind === 'tool/visible').length, 0)
  assert.equal(fullFake.events.filter((event) => event.kind === 'tool/visible').length, 0)
})

test('循环内钩子超时：回落完整能力面、写治理审计并继续完成', async () => {
  const hooks = new AgentHookRegistry({ preStepTimeoutMs: 10 })
  hooks.register('agent/pre-step', () => new Promise(() => {}))
  const fake = makeGateway({ replies: ['最终交付'] })
  const originalWarn = console.warn
  console.warn = () => {}
  let completed = false
  try {
    const run = await runLoop({ gateway: fake.gateway, hooks })
    completed = run.result.status === 'completed'
  } finally {
    console.warn = originalWarn
  }
  assert.equal(completed, true)
  assert.ok(systemOf(fake.requests[0]).includes('"id": "image.t2i"'), '超时后系统提示词仍用完整能力面目录')
  assert.ok(
    fake.audits.some(
      (entry) => entry.action === 'agent.pre-step.degraded'
        && entry.kind === 'governance'
        && entry.policyRef === 'pre-step.timeout'
        && entry.sessionId === 'sess-1',
    ),
    '超时降级应写治理审计行',
  )
})

test('执行器 registerHook：注册生效、撤销后不再生效、非法入参抛错', async () => {
  const fake = makeGateway({ replies: [JSON.stringify({ calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }] }), '最终交付'] })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset()] })
  const executor = new AgentExecutor({ gateway: fake.gateway, registry })
  assert.throws(
    () => executor.registerHook('agent/post-step' as never, () => {}),
    (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
  )
  let called = 0
  const off = executor.registerHook('agent/pre-step', () => {
    called += 1
    return { visibleTools: ['skill_load'] }
  })
  const record: AgentRunRecord = {
    snapshot: { agentRunId: 'run-exec-1', presetId: 'agent-tv', status: 'queued', steps: [] },
    userId: USER,
    client: 'test',
    input: inputOf(),
    controller: new AbortController(),
  }
  await executor.execute(record, makePreset())
  assert.equal(called, 1)
  assert.equal(record.snapshot.status, 'failed')
  assert.equal(record.snapshot.error?.code, 'invalid_arguments')
  assert.equal(fake.toolCalls.length, 0, '不可见工具不得触达工具管道')
  off()

  const second = makeGateway({ replies: ['最终交付'] })
  const executor2 = new AgentExecutor({ gateway: second.gateway, registry })
  const offSecond = executor2.registerHook('agent/pre-step', () => {
    called += 1
    return { visibleTools: ['skill_load'] }
  })
  offSecond()
  const record2: AgentRunRecord = {
    snapshot: { agentRunId: 'run-exec-2', presetId: 'agent-tv', status: 'queued', steps: [] },
    userId: USER,
    client: 'test',
    input: inputOf(),
    controller: new AbortController(),
  }
  await executor2.execute(record2, makePreset())
  assert.equal(called, 1, '撤销后的钩子不再触发')
  assert.equal(record2.snapshot.status, 'succeeded')
  assert.ok(systemOf(second.requests[0]).includes('"id": "image.t2i"'), '撤销后恢复默认能力面')
})
