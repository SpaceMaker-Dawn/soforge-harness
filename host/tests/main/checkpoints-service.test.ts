import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createAgentGateway, createAgentHostPlugins } from '@host/main/harness-agent-host'
import {
  LONG_TASK_LEDGER_MAX_BYTES,
  LONG_TASK_LEDGER_STATUSES,
  LONG_TASK_LEDGER_VERSION,
  type LongTaskLedgerRecord,
} from '@host/main/workspace-long-task'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'

/**
 * 1127（1119 B2-T2）：`ctx.checkpoints` 台账服务接线锁。
 *
 * - `agent-runtime` 解析一次 store：显式注入优先 → 真库自动构造 → 假库不挂；
 * - 同一实例既 `ctx.provide('checkpoints', store)` 又交给 `createAgentGateway`（`deps.longTaskLedger`）；
 * - 网关的 report_unit 写侧真的落到注入的 store 上（不是自建第二份）。
 * 台账 v1 形制／256 KiB／原子写／续跑语义由既有 `workspace-long-task.test.ts` 与
 * `agent-long-task-ledger.test.ts` 继续守，本文件只钉服务接线。
 */

const USER = 'user-1'
const SESSION = 'session-checkpoints'
const RUN = 'run-checkpoints'
const roots: string[] = []

afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function mount(deps: { db: unknown; longTaskLedger?: unknown }) {
  const provided = new Map<string, unknown>()
  const context = {
    harness: { listSkills: vi.fn(async () => []), invoke: vi.fn() },
    llm: { complete: vi.fn(), completeStreaming: vi.fn() },
    auth: { currentUserId: () => USER },
    audit: { write: vi.fn() },
    models: undefined,
    packages: { attach: () => () => {}, reconcileAll: () => [] },
    provide(name: string, value: unknown) {
      provided.set(name, value)
    },
    on() {},
    effect(fn: () => () => void) {
      fn()
    },
  }
  const plugins = createAgentHostPlugins({
    db: deps.db as never,
    license: { requireAccess: () => ({ userId: USER }) },
    broadcastStep: vi.fn(),
    broadcastToken: vi.fn(),
    ...(deps.longTaskLedger ? { longTaskLedger: deps.longTaskLedger as never } : {}),
  })
  plugins['agent-runtime']!.component.apply(context as never)
  for (const { pluginId } of AGENT_PRESET_MANIFEST) plugins[pluginId]!.component.apply(context as never)
  return { provided }
}

function ledgerOf(units: LongTaskLedgerRecord['units']): LongTaskLedgerRecord {
  return { version: LONG_TASK_LEDGER_VERSION, runId: RUN, sessionId: SESSION, units, updatedAt: '2026-12-18T00:00:00.000Z' }
}

describe('ctx.checkpoints：工作区台账服务接线', () => {
  it('台账常量形制不变：v1 / 256 KiB / 5 状态', () => {
    expect(LONG_TASK_LEDGER_VERSION).toBe(1)
    expect(LONG_TASK_LEDGER_MAX_BYTES).toBe(256 * 1024)
    expect([...LONG_TASK_LEDGER_STATUSES]).toEqual(['pending', 'running', 'done', 'skipped', 'failed'])
  })

  it('显式注入 store：ctx.checkpoints 就是该实例（同实例交网关的契约由下方 gateway 用例守）', () => {
    const store = {
      read: vi.fn(() => ({ ok: true as const, ledger: null })),
      write: vi.fn(() => ({ ok: true as const })),
      resume: vi.fn(() => ({ ok: true as const, ledger: null, repairs: [], changed: false, problems: [] })),
      checkArtifact: vi.fn(() => ({ ok: true as const, exists: true })),
    }
    const { provided } = mount({ db: { listAgentSettings: () => [] }, longTaskLedger: store })
    expect(provided.get('checkpoints')).toBe(store)
  })

  it('真库（有 sessionWorkspaceId + workspacePath）自动构造并 provide；可读写且落 `.soforge/long-task`', () => {
    const root = mkdtempSync(join(tmpdir(), 'sf-checkpoints-service-'))
    roots.push(root)
    const db = {
      listAgentSettings: () => [],
      sessionWorkspaceId: (_userId: string, sessionId: string) => (sessionId === SESSION ? 'ws-1' : null),
      workspacePath: (_userId: string, id: string) => (id === 'ws-1' ? root : null),
    }
    const { provided } = mount({ db })
    const checkpoints = provided.get('checkpoints') as {
      write(userId: string, ledger: LongTaskLedgerRecord): { ok: boolean }
      read(userId: string, input: { sessionId: string; runId: string }): { ok: boolean; ledger?: LongTaskLedgerRecord | null }
    }
    expect(checkpoints, '真库装配应 provide checkpoints').toBeTruthy()
    expect(checkpoints.write(USER, ledgerOf([{ key: 'item-1', title: '第一章', status: 'pending' }]))).toEqual({ ok: true })
    const read = checkpoints.read(USER, { sessionId: SESSION, runId: RUN })
    expect(read.ok).toBe(true)
    expect(read.ledger?.units).toEqual([{ key: 'item-1', title: '第一章', status: 'pending' }])
  })

  it('假库（缺工作区读取能力）不 provide checkpoints（既有事件谱不变）', () => {
    const { provided } = mount({ db: { listAgentSettings: () => [] } })
    expect('checkpoints' in provided).toBe(false)
  })

  it('createAgentGateway 经 `deps.longTaskLedger` 使用注入的同一 store（report_unit 触发 read + write）', async () => {
    const store = {
      read: vi.fn(() => ({ ok: true as const, ledger: null })),
      write: vi.fn(() => ({ ok: true as const })),
      resume: vi.fn(() => ({ ok: true as const, ledger: null, repairs: [], changed: false, problems: [] })),
      checkArtifact: vi.fn(() => ({ ok: true as const, exists: true })),
    }
    const db = {
      appendSessionEvents: vi.fn(() => []),
      projectSession: vi.fn(() => ({
        longTask: { known: true, units: [{ key: 'item-1', title: '第一章', status: 'running' }] },
      })),
    }
    const gateway = createAgentGateway(
      {} as never,
      {} as never,
      { currentUserId: () => USER } as never,
      { write: vi.fn() },
      { db: db as never, broadcastStep: vi.fn(), broadcastToken: vi.fn(), longTaskLedger: store as never },
    )
    const token = { signal: new AbortController().signal, sessionId: SESSION, agentRunId: RUN, unitTracking: true }
    const result = await gateway.callTool('report_unit', { key: 'item-1', status: 'running' }, token as never)
    await result.wait()
    expect(store.read).toHaveBeenCalledWith(USER, { sessionId: SESSION, runId: RUN })
    expect(store.write).toHaveBeenCalled()
    const written = store.write.mock.calls[0]?.[1] as unknown as LongTaskLedgerRecord
    expect(written.units[0]).toMatchObject({ key: 'item-1', status: 'running' })
  })
})
