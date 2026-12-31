import assert from 'node:assert/strict'
import test from 'node:test'
import { HARNESS_ERROR_HINTS, type AgentRunInput, type AgentStepSnapshot } from '@soforge/harness-protocol'
import { AgentExecutor } from '../src/executor.ts'
import { AgentRegistry } from '../src/registry.ts'
import { runAgentLoop } from '../src/loop.ts'
import { AgentError, type AgentGateway, type AgentPreset, type AgentRunRecord, type AgentTextUsage } from '../src/preset.ts'

/**
 * 1137（W2.3 可操作错误）：工具失败回喂与步骤错误、工具级 `errorHints` 覆盖、
 * 执行器失败快照（参数非法/审批拒绝熔断/预算耗尽）都带 `retryable`/`hint`。
 */

const USER = 'user-1'

function makePreset(): AgentPreset {
  return {
    descriptor: {
      presetId: 'agent-err',
      name: '可操作错误测试智能体',
      description: '测试可操作错误序列化',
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

interface GatewayOptions {
  replies: readonly string[]
  toolError?: unknown
  usages?: readonly (AgentTextUsage | undefined)[]
}

function makeGateway(options: GatewayOptions) {
  let llmCalls = 0
  let toolSequence = 0
  const requests: Array<Array<{ role: string; content: string }>> = []
  const toolCalls: string[] = []
  const persistedSnapshots: unknown[] = []
  const gateway: AgentGateway = {
    currentUser: () => USER,
    async completeText(messages) {
      llmCalls += 1
      requests.push(messages.map((message) => ({ role: message.role, content: message.content })))
      const text = options.replies[llmCalls - 1] ?? '{"calls":[]}'
      const usage = options.usages?.[llmCalls - 1]
      return { text, ...(usage ? { usage } : {}) }
    },
    async invokeSkill() {
      throw new AgentError('execution_failed', '测试桩不调用技能')
    },
    async callTool(name) {
      toolCalls.push(name)
      const runId = `tool-${++toolSequence}`
      return {
        runId,
        wait: async () => {
          if (options.toolError !== undefined) throw options.toolError
          return { status: 'succeeded' as const, images: [], content: 'ok' }
        },
      }
    },
    async readArtifact() {
      return { bytes: new Uint8Array(), mimeType: 'image/png' }
    },
    async persistRun(record) {
      persistedSnapshots.push(JSON.parse(JSON.stringify(record.snapshot)))
    },
    async persistStep() {},
    audit() {},
    recordSessionEvents() {},
    sessionEventCapacity() {
      return 10
    },
  }
  return {
    gateway,
    requests,
    toolCalls,
    persistedSnapshots,
  }
}

async function runLoop(gateway: AgentGateway) {
  const steps: AgentStepSnapshot[] = []
  const result = await runAgentLoop({
    gateway,
    preset: makePreset(),
    input: inputOf(),
    agentRunId: 'run-err-1',
    signal: new AbortController().signal,
    emitStep: (step) => steps.push(step),
    persistStep: () => Promise.resolve(),
  })
  return { result, steps }
}

function failedFeedbackOf(request: Array<{ role: string; content: string }> | undefined): Record<string, unknown> {
  const message = request?.at(-1)
  assert.ok(message && message.role === 'user', '应存在回喂工具结果的 user 消息')
  const prefix = '第 1 轮工具结果：\n'
  assert.ok(message.content.startsWith(prefix), `回喂消息应以工具结果前缀开头，实际：${message.content.slice(0, 40)}`)
  return JSON.parse(message.content.slice(prefix.length)) as Record<string, unknown>
}

test('工具失败回喂与步骤错误：工具级 errorHints 覆盖默认表', async () => {
  const fake = makeGateway({
    replies: [
      JSON.stringify({ calls: [{ tool: 'skill_load', args: { name: '' } }] }),
      '{"calls":[]}',
    ],
    toolError: new AgentError('TOOL_ARGS_INVALID', '技能名不能为空'),
  })
  const { result, steps } = await runLoop(fake.gateway)
  assert.equal(result.status, 'completed')
  assert.equal(fake.toolCalls.length, 1)

  const overrideHint = 'skill_load 需要非空 name 参数，请检查技能名后重试。'
  assert.notEqual(overrideHint, HARNESS_ERROR_HINTS.TOOL_ARGS_INVALID.hint, '夹具提示应与默认表不同')
  const feedback = failedFeedbackOf(fake.requests[1])
  assert.equal(feedback.tool, 'skill_load')
  assert.equal(feedback.status, 'failed')
  assert.equal(feedback.errorCode, 'TOOL_ARGS_INVALID')
  assert.equal(feedback.retryable, true)
  assert.equal(feedback.hint, overrideHint, '工具级 errorHints 应覆盖默认 hint')
  assert.equal(feedback.breakerFailures, 1)

  const callStep = steps.find((step) => step.key === 'turn-1-call-1')
  assert.ok(callStep, '缺少工具调用步骤')
  assert.equal(callStep.status, 'failed')
  assert.deepEqual(callStep.error, {
    code: 'TOOL_ARGS_INVALID',
    message: '技能名不能为空',
    retryable: true,
    hint: overrideHint,
  })
})

test('工具失败回喂与步骤错误：无工具级声明走默认表；错误显式覆盖优先于工具级与默认表', async () => {
  // 默认表（image.t2i 未声明 errorHints）
  const defaultCase = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }] }), '{"calls":[]}'],
    toolError: new AgentError('service_unavailable', '引擎未启动'),
  })
  const { result, steps } = await runLoop(defaultCase.gateway)
  assert.equal(result.status, 'completed')
  const feedback = failedFeedbackOf(defaultCase.requests[1])
  assert.equal(feedback.errorCode, 'service_unavailable')
  assert.equal(feedback.retryable, true)
  assert.equal(feedback.hint, HARNESS_ERROR_HINTS.service_unavailable.hint)
  assert.deepEqual(steps.find((step) => step.key === 'turn-1-call-1')?.error, {
    code: 'service_unavailable',
    message: '引擎未启动',
    retryable: true,
    hint: HARNESS_ERROR_HINTS.service_unavailable.hint,
  })

  // 显式覆盖（AgentError 构造位）压过工具级 errorHints 与默认表
  const overrideCase = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'skill_load', args: { name: 'x' } }] }), '{"calls":[]}'],
    toolError: new AgentError('TOOL_ARGS_INVALID', '缺参数', undefined, { retryable: false, hint: '显式提示' }),
  })
  const second = await runLoop(overrideCase.gateway)
  assert.equal(second.result.status, 'completed')
  const explicitFeedback = failedFeedbackOf(overrideCase.requests[1])
  assert.equal(explicitFeedback.retryable, false)
  assert.equal(explicitFeedback.hint, '显式提示')
  assert.equal(second.steps.find((step) => step.key === 'turn-1-call-1')?.error?.hint, '显式提示')
})

test('执行器失败快照：参数非法（不可见工具）带 invalid_arguments 默认 retryable/hint', async () => {
  const fake = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'image.t2i', args: { prompt: 'a' } }] }), '{"calls":[]}'],
  })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset()] })
  const executor = new AgentExecutor({ gateway: fake.gateway, registry })
  executor.registerHook('agent/pre-step', () => ({ visibleTools: ['skill_load'] }))
  const record: AgentRunRecord = {
    snapshot: { agentRunId: 'run-err-hidden', presetId: 'agent-err', status: 'queued', steps: [] },
    userId: USER,
    client: 'test',
    input: inputOf(),
    controller: new AbortController(),
  }
  await executor.execute(record, makePreset())
  assert.equal(record.snapshot.status, 'failed')
  assert.equal(record.snapshot.error?.code, 'invalid_arguments')
  assert.equal(record.snapshot.error?.retryable, true)
  assert.equal(record.snapshot.error?.hint, HARNESS_ERROR_HINTS.invalid_arguments.hint)
  assert.equal(fake.toolCalls.length, 0)
})

test('执行器失败快照：审批拒绝触发即时熔断，快照 error 带 execution_failed 默认 retryable/hint', async () => {
  const fake = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'skill_load', args: { name: 'x' } }] })],
    toolError: new AgentError('TOOL_APPROVAL_REJECTED', '用户拒绝本次工具调用'),
  })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset()] })
  const executor = new AgentExecutor({ gateway: fake.gateway, registry })
  const record: AgentRunRecord = {
    snapshot: { agentRunId: 'run-err-reject', presetId: 'agent-err', status: 'queued', steps: [] },
    userId: USER,
    client: 'test',
    input: inputOf(),
    controller: new AbortController(),
  }
  await executor.execute(record, makePreset())
  assert.equal(record.snapshot.status, 'failed')
  assert.equal(record.snapshot.terminationReason, 'circuit_broken')
  assert.equal(record.snapshot.error?.code, 'execution_failed')
  assert.ok(record.snapshot.error?.message.includes('TOOL_APPROVAL_REJECTED') || record.snapshot.error?.message.includes('用户拒绝'), '熔断文案应含拒绝原因')
  assert.equal(record.snapshot.error?.retryable, true)
  assert.equal(record.snapshot.error?.hint, HARNESS_ERROR_HINTS.execution_failed.hint)
  const failedStep = record.snapshot.steps.find((step) => step.key === 'turn-1-call-1')
  assert.equal(failedStep?.error?.code, 'TOOL_APPROVAL_REJECTED')
  assert.equal(failedStep?.error?.retryable, false)
  assert.equal(failedStep?.error?.hint, HARNESS_ERROR_HINTS.TOOL_APPROVAL_REJECTED.hint)
})

test('执行器失败快照：预算耗尽以 execution_failed / budget_exhausted 收口且快照 error 带 retryable/hint', async () => {
  const fake = makeGateway({
    replies: ['{"calls":[]}'],
    usages: [{ promptTokens: 4, completionTokens: 2 }],
  })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset()] })
  const executor = new AgentExecutor({ gateway: fake.gateway, registry, budget: { maxTokens: 5 } })
  const record: AgentRunRecord = {
    snapshot: { agentRunId: 'run-err-budget', presetId: 'agent-err', status: 'queued', steps: [] },
    userId: USER,
    client: 'test',
    input: inputOf(),
    controller: new AbortController(),
  }
  await executor.execute(record, makePreset())
  assert.equal(record.snapshot.status, 'failed')
  assert.equal(record.snapshot.terminationReason, 'budget_exhausted')
  assert.equal(record.snapshot.error?.code, 'execution_failed')
  assert.equal(record.snapshot.error?.message, '自主循环超过 Token 预算上限（5）')
  assert.equal(record.snapshot.error?.retryable, true)
  assert.equal(record.snapshot.error?.hint, HARNESS_ERROR_HINTS.execution_failed.hint)
  assert.equal(record.snapshot.usage?.promptTokens, 4)
  const persisted = fake.persistedSnapshots.at(-1) as { error?: { retryable?: boolean; hint?: string } } | undefined
  assert.equal(persisted?.error?.retryable, true)
  assert.equal(persisted?.error?.hint, HARNESS_ERROR_HINTS.execution_failed.hint)
})

test('失败步骤错误保留显式覆盖（不被默认表覆盖）', async () => {
  const fake = makeGateway({
    replies: [JSON.stringify({ calls: [{ tool: 'skill_load', args: { name: 'x' } }] })],
    toolError: new AgentError('TOOL_APPROVAL_REJECTED', '用户拒绝', undefined, { retryable: true, hint: '稍后可重试' }),
  })
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => [makePreset()] })
  const executor = new AgentExecutor({ gateway: fake.gateway, registry })
  const record: AgentRunRecord = {
    snapshot: { agentRunId: 'run-err-override', presetId: 'agent-err', status: 'queued', steps: [] },
    userId: USER,
    client: 'test',
    input: inputOf(),
    controller: new AbortController(),
  }
  await executor.execute(record, makePreset())
  assert.equal(record.snapshot.status, 'failed')
  const failedStep = record.snapshot.steps.find((step) => step.key === 'turn-1-call-1')
  assert.equal(failedStep?.error?.retryable, true)
  assert.equal(failedStep?.error?.hint, '稍后可重试')
})
