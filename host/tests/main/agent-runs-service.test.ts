import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { createAgentHostPlugins } from '@host/main/harness-agent-host'

/**
 * 1127（1119 B2-T1/B2-T2）：`agent-runtime` 真装配面的两缝接线锁。
 *
 * - `ctx.runs`（RunScheduler）与 `ctx.agents`（runner）分体提供：runner 不再有 run/get/cancel/confirm；
 * - `auth/account-changed` 回调改调 `scheduler.cancelOwner`（action `account.change`）；
 * - `ctx.effect` 清理调 `scheduler.dispose()`（action `app.quit`）；
 * - 假库（无会话/工作区读取能力）不 provide `ctx.checkpoints`；真库/注入见 checkpoints-service.test.ts。
 */

const USER = 'user-1'

function mount(deps: { hang?: boolean; longTaskLedger?: unknown } = {}) {
  const provided = new Map<string, unknown>()
  const handlers = new Map<string, (arg: string) => void>()
  const effects: Array<() => void> = []
  const auditEntries: Array<Record<string, unknown>> = []
  const context = {
    harness: { listSkills: vi.fn(async () => []), invoke: vi.fn() },
    llm: {
      complete: vi.fn(),
      completeStreaming: (request: { signal?: AbortSignal }) => {
        if (deps.hang) {
          return new Promise((_resolve, reject) => {
            request.signal?.addEventListener('abort', () => reject(new Error('Aborted')), { once: true })
          })
        }
        return Promise.resolve({ text: '{"calls":[]}', model: 'test-model' })
      },
      model: 'test-model',
    },
    auth: { currentUserId: () => USER },
    audit: { write: (entry: Record<string, unknown>) => auditEntries.push(entry) },
    models: undefined,
    packages: { attach: () => () => {}, reconcileAll: () => [] },
    provide(name: string, value: unknown) {
      provided.set(name, value)
    },
    on(name: string, handler: (arg: string) => void) {
      handlers.set(name, handler)
    },
    effect(fn: () => () => void) {
      effects.push(fn())
    },
    get() {
      return undefined
    },
  }
  const plugins = createAgentHostPlugins({
    db: { listAgentSettings: () => [], interruptActiveAgentRuns: () => 0 } as never,
    license: { requireAccess: () => ({ userId: USER }) },
    broadcastStep: vi.fn(),
    broadcastToken: vi.fn(),
    ...(deps.longTaskLedger ? { longTaskLedger: deps.longTaskLedger as never } : {}),
  })
  plugins['agent-runtime']!.component.apply(context as never)
  for (const { pluginId } of AGENT_PRESET_MANIFEST) plugins[pluginId]!.component.apply(context as never)
  const runner = provided.get('agents') as {
    list(): { agents: Array<{ presetId: string; available: boolean }> }
    [key: string]: unknown
  }
  const runs = provided.get('runs') as {
    submit(params: { presetId: string; input: Record<string, unknown> }, client: string): { agentRunId: string }
    get(userId: string, id: string): { status: string }
    dispose(): Promise<void>
  }
  return { provided, handlers, effects, auditEntries, runner, runs }
}

async function waitFor(predicate: () => boolean, label: string, attempts = 200): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`等待超时：${label}`)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('agent-runtime：ctx.runs 与 ctx.agents 真分体', () => {
  it('runs/agents 两缝同时提供；runner 只剩目录 list，不再有 run/get/cancel/confirm；假库不 provide checkpoints', () => {
    const { provided, runner, runs } = mount()
    expect(runs, 'ctx.runs 必须随 agent-runtime 提供').toBeTruthy()
    expect(runner.list().agents.length).toBeGreaterThan(0)
    expect('run' in runner, 'runner 不得保留 run 门面').toBe(false)
    expect('submit' in runner, 'runner 不得保留 submit 门面').toBe(false)
    expect('get' in runner).toBe(false)
    expect('cancel' in runner).toBe(false)
    expect('confirm' in runner).toBe(false)
    expect('list' in runs, 'runs 不承接目录/历史列表').toBe(false)
    expect('checkpoints' in provided, '假库没有工作区读取能力时不得 provide checkpoints').toBe(false)
  })

  it('auth/account-changed 走 scheduler.cancelOwner；ctx.effect 清理走 scheduler.dispose（account.change / app.quit）', async () => {
    const { handlers, effects, auditEntries, runner, runs } = mount({ hang: true })
    const presetId = runner.list().agents.find((agent) => agent.available)!.presetId

    const first = runs.submit({ presetId, input: { instruction: '第一张' } }, 'desktop')
    await waitFor(() => runs.get(USER, first.agentRunId).status === 'running', '首个运行进入 running')
    const onAccountChanged = handlers.get('auth/account-changed')
    expect(onAccountChanged, 'agent-runtime 未订阅 auth/account-changed').toBeTruthy()
    onAccountChanged!(USER)
    expect(runs.get(USER, first.agentRunId).status).toBe('cancelled')
    expect(
      auditEntries.some(
        (entry) => entry.tool === 'account.change' && entry.status === 'cancelled' && entry.runId === first.agentRunId,
      ),
      '账号切换级联未落 account.change 审计',
    ).toBe(true)

    const second = runs.submit({ presetId, input: { instruction: '第二张' } }, 'desktop')
    await waitFor(() => runs.get(USER, second.agentRunId).status === 'running', '第二个运行进入 running')
    for (const dispose of effects.reverse()) dispose()
    expect(runs.get(USER, second.agentRunId).status).toBe('cancelled')
    expect(
      auditEntries.some(
        (entry) => entry.tool === 'app.quit' && entry.status === 'cancelled' && entry.runId === second.agentRunId,
      ),
      'ctx.effect 清理未走 scheduler.dispose（app.quit）',
    ).toBe(true)
  })
})
