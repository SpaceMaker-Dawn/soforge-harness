import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { AgentExecutor, AgentRegistry, type AgentGateway } from '@soforge/harness-agent'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { IPC, type AgentRunSnapshot } from '@soforge/harness-protocol'
import type { HarnessAuditEntry } from '@soforge/harness-runtime'
import { createAgentGateway } from '@host/main/harness-agent-host'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { WorkspaceDb } from '@host/main/workspace-db'

/**
 * 1117 I-03／I-04：原 1098 I-09／I-10 的**调起执行链**（包内调起工具、能力面并入腿、宿主调起支与
 * `AgentDispatchDeps` 端口）已整件退场，本文件因此只剩**父子运行的存储腿**——1106 DISPATCH-P C3 两臂。
 *
 * 保留理由：`executor.run(params)` 的 `dispatchedByRunId` 入参与 `agent_runs.parent_run_id` 的读写腿
 * 要到实施方案 I-05 才退场，这两枚用例是那一腿的**改前锁**（删了它，I-05 就没有可对照的现网形制）。
 * 改法：子运行不再由模型发起的调起产生，直接以带父 id 的 `run()` 驱动——断言集与落盘读数逐字保留。
 * 分层仍照同目录 `agent-load-skill-tier.test.ts`：假 runtime（只给 LLM 与记账），真 `WorkspaceDb`。
 */

const USER = 'user-1'

const productionRegistry = () => {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => AGENT_PRESET_MANIFEST.map((entry) => entry.preset) })
  return registry
}

function makeGateway(options: {
  llm?: (options: { messages: unknown[]; signal?: AbortSignal }) => Promise<{ text: string }>
  db?: unknown
} = {}) {
  const auditSink: HarnessAuditEntry[] = []
  const complete = options.llm ?? (async () => ({ text: '{"calls":[]}' }))
  const gateway = createAgentGateway(
    // 存储腿不触达 runtime：两枚运行都只经自主循环，模型回复零调用即收口
    {} as never,
    {
      configured: true,
      model: 'test-model',
      complete,
      /**
       * 1114 D-06：宿主的会话补全统一走流式腿。整段回一次增量＝「上游忽略 stream」的形制；
       * 替身缺这枚成员会把用例变成 TypeError 而不是可见断言。
       */
      completeStreaming: async (
        request: unknown,
        onDelta: (delta: { channel: string; text: string }) => void,
      ) => {
        const result = await complete(request as { messages: unknown[] })
        onDelta({ channel: 'content', text: result.text })
        return result
      },
    } as never,
    { currentUserId: () => USER } as never,
    { write: (entry: HarnessAuditEntry) => void auditSink.push(entry) },
    {
      db: (options.db ?? { listAgentSettings: () => [] }) as never,
      license: { requireAccess: () => ({ userId: USER }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
    },
    undefined,
  )
  return { auditSink, gateway }
}

/** 同账号串行：子运行排在父运行之后，故终态要轮询等而不是固定睡 */
async function settle(executor: AgentExecutor, agentRunId: string): Promise<AgentRunSnapshot['status']> {
  for (let i = 0; i < 80; i++) {
    const status = executor.getRun(agentRunId).status
    if (status === 'succeeded' || status === 'failed' || status === 'cancelled') return status
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  return executor.getRun(agentRunId).status
}

describe('1106 DISPATCH-P C3：父子运行落盘与列表透出', () => {
  const roots: string[] = []
  const tempRoot = () => {
    const dir = mkdtempSync(join(tmpdir(), 'sf-dispatch-parent-'))
    roots.push(dir)
    return dir
  }
  const sealedProtector: WorkspaceKeyProtector = {
    available: () => true,
    seal: (value) => Buffer.from(value, 'utf8').toString('base64'),
    open: (value) => Buffer.from(value, 'base64').toString('utf8'),
  }
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  it('带父 id 起子运行：落盘后 getAgentRun／agentRunsList 读到 parentRunId；父运行与顶层行不出键', async () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    const { gateway } = makeGateway({ db })
    const executor = new AgentExecutor({ gateway, registry: productionRegistry(), policy: { assertCanRun: () => {} } })
    const parent = executor.run({ presetId: 'agent-retail-ops', input: { instruction: '整理今日上新' } }, 'desktop')
    const child = executor.run(
      { presetId: 'agent-ecommerce', input: { instruction: '给新品做主图' }, dispatchedByRunId: parent.agentRunId },
      'desktop',
    )
    expect(await settle(executor, parent.agentRunId)).toBe('succeeded')
    expect(await settle(executor, child.agentRunId)).toBe('succeeded')
    await new Promise((resolve) => setTimeout(resolve, 60))

    // 执行器对外快照带父键；父运行快照不带
    expect(executor.getRun(child.agentRunId).parentRunId).toBe(parent.agentRunId)
    expect('parentRunId' in executor.getRun(parent.agentRunId)).toBe(false)

    // 落盘读回：getAgentRun 与 listAgentRunsByParent 均按账号读到父键
    const childRow = db.getAgentRun(USER, child.agentRunId)!.run as Record<string, unknown>
    expect(childRow.parentRunId).toBe(parent.agentRunId)
    const parentRow = db.getAgentRun(USER, parent.agentRunId)!.run as Record<string, unknown>
    expect('parentRunId' in parentRow).toBe(false)
    expect(db.listAgentRunsByParent(USER, parent.agentRunId).map((row) => row.agentRunId)).toEqual([child.agentRunId])

    // agents:runs-list 映射：有父行透出 parentRunId，无父行不出键
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        handlers.set(channel, fn)
      }) as never,
      {
        db,
        authStore: { currentUserId: () => USER },
        license: { requireAccess: () => ({ userId: USER }) },
        agents: () => executor,
      } as never,
    )
    const listAll = handlers.get(IPC.agentRunsList)!({} as never, USER, undefined) as Array<Record<string, unknown>>
    const listedChild = listAll.find((row) => row.agentRunId === child.agentRunId)!
    const listedParent = listAll.find((row) => row.agentRunId === parent.agentRunId)!
    expect(listedChild.parentRunId).toBe(parent.agentRunId)
    expect('parentRunId' in listedParent).toBe(false)
    const listByAgent = handlers.get(IPC.agentRunsList)!({} as never, USER, 'agent-ecommerce') as Array<Record<string, unknown>>
    expect(listByAgent).toHaveLength(1)
    expect(listByAgent[0]!.parentRunId).toBe(parent.agentRunId)
    await executor.dispose()
    db.close()
  })

  it('不派发子运行的顶层运行落盘与 agentRunsList 都不出现 parentRunId 键', async () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    const { gateway } = makeGateway({ db })
    const executor = new AgentExecutor({ gateway, registry: productionRegistry(), policy: { assertCanRun: () => {} } })
    const top = executor.run({ presetId: 'agent-retail-ops', input: { instruction: '只跑顶层' } }, 'desktop')
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(executor.getRun(top.agentRunId).status).toBe('succeeded')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect('parentRunId' in (db.getAgentRun(USER, top.agentRunId)!.run as Record<string, unknown>)).toBe(false)
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        handlers.set(channel, fn)
      }) as never,
      {
        db,
        authStore: { currentUserId: () => USER },
        license: { requireAccess: () => ({ userId: USER }) },
        agents: () => executor,
      } as never,
    )
    const rows = handlers.get(IPC.agentRunsList)!({} as never, USER) as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect('parentRunId' in rows[0]!).toBe(false)
    await executor.dispose()
    db.close()
  })
})
