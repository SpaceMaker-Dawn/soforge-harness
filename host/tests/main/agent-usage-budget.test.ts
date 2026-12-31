import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createAgentGateway, createAgentHostPlugins } from '@host/main/harness-agent-host'
import type { AgentRunSnapshot } from '@soforge/harness-protocol'
import { HARNESS_ERROR_HINTS } from '@soforge/harness-protocol'

/**
 * 1135（I-10 · AC-06 宿主侧）：
 * - `createAgentGateway.completeText` 只透传有限数值的 promptTokens / completionTokens；
 * - `createAgentHostPlugins` 把 `deps.run` 的 maxTokens / maxDurationMs 装配进 AgentExecutor，
 *   预算超限经真实调度器跑到 failed / budget_exhausted 且 usage 进入内存快照；
 * - 用量只在内存快照，`putAgentRun` 持久化入参不携带 usage（AC-08 的宿主落库边界）。
 */

const USER = 'user-1'
const MESSAGES = [{ role: 'user' as const, content: '你好' }]

type CompleteStreamingResult = {
  text: string
  model?: string
  reasoning?: string
  incomplete?: boolean
  usage?: { promptTokens?: unknown; completionTokens?: unknown }
}

function gatewayOf(completeStreaming: (request: unknown, onDelta: (delta: { channel: string; text: string }) => void) => Promise<CompleteStreamingResult>) {
  return createAgentGateway(
    { invokeSkill: vi.fn() } as never,
    {
      complete: vi.fn(),
      completeStreaming,
      model: 'test-model',
    } as never,
    { currentUserId: () => USER } as never,
    { write: vi.fn() },
    {
      db: {} as never,
      license: { requireAccess: () => ({ userId: USER }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
    },
  )
}

describe('1135 宿主网关：completeText 的 usage 透传（AC-06）', () => {
  it('有限 promptTokens / completionTokens 原样透传，且保留 reasoning / incomplete 键', async () => {
    const gateway = gatewayOf(async () => ({
      text: '最终',
      model: 'test-model',
      reasoning: '先想',
      incomplete: true,
      usage: { promptTokens: 12, completionTokens: 8 },
    }))

    const result = await gateway.completeText(MESSAGES, new AbortController().signal)

    expect(result).toEqual({
      text: '最终',
      reasoning: '先想',
      incomplete: true,
      usage: { promptTokens: 12, completionTokens: 8 },
    })
    expect(Object.keys(result).sort()).toEqual(['incomplete', 'reasoning', 'text', 'usage'])
    expect(Object.keys((result as { usage: Record<string, unknown> }).usage).sort()).toEqual([
      'completionTokens',
      'promptTokens',
    ])
  })

  it('usage 缺失或两字段均非有限数时不产生 usage 键', async () => {
    const arms: Array<{ label: string; upstream: CompleteStreamingResult }> = [
      { label: '无 usage', upstream: { text: 'ok', model: 'test-model' } },
      {
        label: '两字段 NaN/Infinity',
        upstream: {
          text: 'ok',
          model: 'test-model',
          usage: { promptTokens: Number.NaN, completionTokens: Number.POSITIVE_INFINITY },
        },
      },
      {
        label: '两字段字符串',
        upstream: {
          text: 'ok',
          model: 'test-model',
          usage: { promptTokens: '5', completionTokens: '7' },
        },
      },
    ]

    for (const arm of arms) {
      const gateway = gatewayOf(async () => arm.upstream)
      const result = await gateway.completeText(MESSAGES, new AbortController().signal)
      expect(result, arm.label).toEqual({ text: 'ok' })
      expect('usage' in result, arm.label).toBe(false)
    }
  })

  it('只有单字段有限时只写该键；零值作为有限数保留', async () => {
    const arms: Array<{
      label: string
      usage: { promptTokens?: unknown; completionTokens?: unknown }
      expectedUsage: Record<string, number>
    }> = [
      {
        label: '仅 promptTokens 有限',
        usage: { promptTokens: 3, completionTokens: Number.NaN },
        expectedUsage: { promptTokens: 3 },
      },
      {
        label: '仅 completionTokens 有限',
        usage: { promptTokens: '9', completionTokens: 4 },
        expectedUsage: { completionTokens: 4 },
      },
      {
        label: '零值有限',
        usage: { promptTokens: 0, completionTokens: 0 },
        expectedUsage: { promptTokens: 0, completionTokens: 0 },
      },
    ]

    for (const arm of arms) {
      const gateway = gatewayOf(async () => ({ text: 'ok', model: 'test-model', usage: arm.usage }))
      const result = await gateway.completeText(MESSAGES, new AbortController().signal)
      expect(result, arm.label).toEqual({ text: 'ok', usage: arm.expectedUsage })
      const usage = (result as { usage: Record<string, unknown> }).usage
      expect(Object.keys(usage).sort(), arm.label).toEqual(Object.keys(arm.expectedUsage).sort())
      expect('promptTokens' in usage, arm.label).toBe(
        arm.expectedUsage.promptTokens !== undefined,
      )
      expect('completionTokens' in usage, arm.label).toBe(
        arm.expectedUsage.completionTokens !== undefined,
      )
    }
  })
})

interface SubmitParams {
  presetId: string
  input: Record<string, unknown>
}

interface RunsLike {
  submit(params: SubmitParams, client: string): { agentRunId: string }
  get(userId: string, agentRunId: string): AgentRunSnapshot
}

const stops: Array<() => void> = []

afterEach(() => {
  for (const stop of stops.splice(0)) stop()
  vi.restoreAllMocks()
})

function mountAgentRuntime(options: {
  completeStreaming: (request: unknown, onDelta: (delta: { channel: string; text: string }) => void) => Promise<CompleteStreamingResult>
  run?: { maxTokens?: number; maxDurationMs?: number }
}) {
  const provided = new Map<string, unknown>()
  const effects: Array<() => void> = []
  const auditEntries: Array<Record<string, unknown>> = []
  const putAgentRun = vi.fn()
  const putAgentSteps = vi.fn()
  const context = {
    harness: { invokeSkill: vi.fn() },
    llm: {
      complete: vi.fn(),
      completeStreaming: options.completeStreaming,
      model: 'test-model',
    },
    auth: { currentUserId: () => USER },
    audit: { write: (entry: Record<string, unknown>) => auditEntries.push(entry) },
    models: undefined,
    packages: { attach: () => () => {}, reconcileAll: () => [] },
    provide(name: string, value: unknown) {
      provided.set(name, value)
    },
    on() {},
    effect(fn: () => () => void) {
      effects.push(fn())
    },
    get() {
      return undefined
    },
  }
  const plugins = createAgentHostPlugins({
    db: {
      listAgentSettings: () => [],
      interruptActiveAgentRuns: () => 0,
      putAgentRun,
      putAgentSteps,
    } as never,
    license: { requireAccess: () => ({ userId: USER }) },
    broadcastStep: vi.fn(),
    broadcastToken: vi.fn(),
    ...(options.run ? { run: options.run } : {}),
  })
  plugins['agent-runtime']!.component.apply(context as never)
  plugins['agent-script']!.component.apply(context as never)
  stops.push(() => {
    for (const dispose of effects.reverse()) dispose()
  })
  return {
    runs: provided.get('runs') as RunsLike,
    putAgentRun,
    putAgentSteps,
    auditEntries,
  }
}

async function waitForTerminal(runs: RunsLike, agentRunId: string): Promise<AgentRunSnapshot> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const snapshot = runs.get(USER, agentRunId)
    if (snapshot.status !== 'queued' && snapshot.status !== 'running') return snapshot
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('等待运行终态超时')
}

function persistedPayloadOf(
  putAgentRun: ReturnType<typeof vi.fn>,
  agentRunId: string,
  status: string,
): Record<string, unknown> | undefined {
  for (const call of putAgentRun.mock.calls) {
    const payload = call[1] as Record<string, unknown>
    if (payload.agentRunId === agentRunId && payload.status === status) return payload
  }
  return undefined
}

async function waitForPersistedPayload(
  putAgentRun: ReturnType<typeof vi.fn>,
  agentRunId: string,
  status: string,
): Promise<Record<string, unknown>> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const payload = persistedPayloadOf(putAgentRun, agentRunId, status)
    if (payload) return payload
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`等待落库终态超时：${status}`)
}

function expectUsageShape(value: AgentRunSnapshot['usage']): Record<string, unknown> {
  expect(value, '内存快照缺少 usage').toBeTruthy()
  const usage = value as unknown as Record<string, unknown>
  expect(usage.turns).toBe(1)
  expect(typeof usage.durationMs).toBe('number')
  expect(Number.isFinite(usage.durationMs)).toBe(true)
  expect(Number.isInteger(usage.durationMs)).toBe(true)
  expect(usage.durationMs as number).toBeGreaterThanOrEqual(0)
  return usage
}

function expectNoUsagePersisted(payload: Record<string, unknown>): void {
  expect('usage' in payload).toBe(false)
  expect(JSON.stringify(payload)).not.toContain('"usage"')
}

describe('1135 宿主装配：run 预算两轴注入 AgentExecutor（AC-06 / AC-08）', () => {
  it('run.maxTokens 生效：超限以 failed / budget_exhausted 收口，usage 进内存快照但不落库', async () => {
    const completeStreaming = vi.fn(async () => ({
      text: '{"calls":[]}',
      model: 'test-model',
      usage: { promptTokens: 2, completionTokens: 2 },
    }))
    const mount = mountAgentRuntime({ completeStreaming, run: { maxTokens: 1 } })

    const submitted = mount.runs.submit({ presetId: 'agent-script', input: { instruction: '写一句' } }, 'desktop')
    const final = await waitForTerminal(mount.runs, submitted.agentRunId)

    expect(final.status).toBe('failed')
    expect(final.terminationReason).toBe('budget_exhausted')
    expect(final.error).toEqual({
      code: 'execution_failed',
      message: '自主循环超过 Token 预算上限（1）',
      ...HARNESS_ERROR_HINTS.execution_failed,
    })
    expect(completeStreaming).toHaveBeenCalledTimes(1)
    const usage = expectUsageShape(final.usage)
    expect(usage).toEqual({
      turns: 1,
      promptTokens: 2,
      completionTokens: 2,
      durationMs: expect.any(Number),
    })
    expect(Object.keys(usage).sort()).toEqual(['completionTokens', 'durationMs', 'promptTokens', 'turns'])

    const payload = await waitForPersistedPayload(mount.putAgentRun, submitted.agentRunId, 'failed')
    expect(payload).toMatchObject({
      agentRunId: submitted.agentRunId,
      agentId: 'agent-script',
      status: 'failed',
      terminationReason: 'budget_exhausted',
    })
    expectNoUsagePersisted(payload)
  })

  it('run.maxDurationMs 生效：延时回复跨过时长上限，以 failed / budget_exhausted 收口且 usage 无 token 键', async () => {
    const completeStreaming = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
      return { text: '{"calls":[]}', model: 'test-model' }
    })
    const mount = mountAgentRuntime({ completeStreaming, run: { maxDurationMs: 5 } })

    const submitted = mount.runs.submit({ presetId: 'agent-script', input: { instruction: '写一句' } }, 'desktop')
    const final = await waitForTerminal(mount.runs, submitted.agentRunId)

    expect(final.status).toBe('failed')
    expect(final.terminationReason).toBe('budget_exhausted')
    expect(final.error).toEqual({
      code: 'execution_failed',
      message: '自主循环超过时长预算上限（5）',
      ...HARNESS_ERROR_HINTS.execution_failed,
    })
    expect(completeStreaming).toHaveBeenCalledTimes(1)
    const usage = expectUsageShape(final.usage)
    expect(Object.keys(usage).sort()).toEqual(['durationMs', 'turns'])
    expect(usage.durationMs as number).toBeGreaterThan(5)
    expect('promptTokens' in usage).toBe(false)
    expect('completionTokens' in usage).toBe(false)

    const payload = await waitForPersistedPayload(mount.putAgentRun, submitted.agentRunId, 'failed')
    expect(payload).toMatchObject({
      agentRunId: submitted.agentRunId,
      status: 'failed',
      terminationReason: 'budget_exhausted',
    })
    expectNoUsagePersisted(payload)
  })

  it('未配置 run 预算：同形制回复成功收口且内存快照仍带 usage（含 token 读数），落库入参仍无 usage', async () => {
    const completeStreaming = vi.fn(async () => ({
      text: '{"calls":[]}',
      model: 'test-model',
      usage: { promptTokens: 5, completionTokens: 7 },
    }))
    const mount = mountAgentRuntime({ completeStreaming })

    const submitted = mount.runs.submit({ presetId: 'agent-script', input: { instruction: '写一句' } }, 'desktop')
    const final = await waitForTerminal(mount.runs, submitted.agentRunId)

    expect(final.status).toBe('succeeded')
    expect(final.terminationReason).toBe('verified')
    expect(final.error).toBeUndefined()
    expect(completeStreaming).toHaveBeenCalledTimes(1)
    const usage = expectUsageShape(final.usage)
    expect(usage).toEqual({
      turns: 1,
      promptTokens: 5,
      completionTokens: 7,
      durationMs: expect.any(Number),
    })
    expect(Object.keys(usage).sort()).toEqual(['completionTokens', 'durationMs', 'promptTokens', 'turns'])

    const payload = await waitForPersistedPayload(mount.putAgentRun, submitted.agentRunId, 'succeeded')
    expect(payload).toMatchObject({
      agentRunId: submitted.agentRunId,
      agentId: 'agent-script',
      status: 'succeeded',
      terminationReason: 'verified',
    })
    expectNoUsagePersisted(payload)
  })
})
