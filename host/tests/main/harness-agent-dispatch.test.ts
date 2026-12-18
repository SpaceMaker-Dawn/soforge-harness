import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { AgentRegistry, type AgentGateway, type RunScheduler } from '@soforge/harness-agent'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { IPC, type AgentRunSnapshot } from '@soforge/harness-protocol'
import type { HarnessAuditEntry } from '@soforge/harness-runtime'
import { createAgentGateway } from '@host/main/harness-agent-host'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { WorkspaceDb } from '@host/main/workspace-db'
import { runHarnessOf } from './agent-run-harness'

/**
 * 1117 I-03／I-04：原 1098 I-09／I-10 的**调起执行链**（包内调起工具、能力面并入腿、宿主调起支与
 * `AgentDispatchDeps` 端口）已整件退场，本文件当时只剩**父子运行的存储腿**——1106 DISPATCH-P C3 两臂。
 * 1127 I-10 把那条存储腿也删了（协议字段、落库列／索引、按父查询方法、通道映射四面同批退场），
 * 本文件因此改负向：整链跑完两次运行，快照／落盘行／`agents:runs-list` 出参都不再出现归因键。
 *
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

/** 同账号串行：后提交的运行排在前面那条之后，故终态要轮询等而不是固定睡 */
async function settle(executor: RunScheduler, agentRunId: string): Promise<AgentRunSnapshot['status']> {
  for (let i = 0; i < 80; i++) {
    const status = executor.get(USER, agentRunId).status
    if (status === 'succeeded' || status === 'failed' || status === 'cancelled') return status
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  return executor.get(USER, agentRunId).status
}

/** 只挂 `agents:runs-list` 所需依赖的 IPC 注册面，返回按通道取 handler 的表。 */
function ipcOf(db: WorkspaceDb, runner: ReturnType<typeof runHarnessOf>['runner']) {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  registerAgentIpc(
    ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
      handlers.set(channel, fn)
    }) as never,
    {
      db,
      authStore: { currentUserId: () => USER },
      license: { requireAccess: () => ({ userId: USER }) },
      agents: () => runner,
    } as never,
  )
  return handlers
}

describe('1127 I-10：父子归因轴退场后，运行链／落盘／列表通道三处都不出归因键', () => {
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
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })

  it('历史归因键随提交载荷带进来：两次运行各自成功，快照与落盘行与通道出参都不出该键', async () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    const { gateway } = makeGateway({ db })
    const { runner, scheduler: executor } = runHarnessOf(gateway, productionRegistry())
    const first = executor.submit({ presetId: 'agent-retail-ops', input: { instruction: '整理今日上新' } }, 'desktop')
    const second = executor.submit(
      {
        presetId: 'agent-artist',
        input: { instruction: '给新品做主图' },
        parentRunId: first.agentRunId,
        dispatchedByRunId: first.agentRunId,
      } as never,
      'desktop',
    )
    expect(await settle(executor, first.agentRunId)).toBe('succeeded')
    expect(await settle(executor, second.agentRunId)).toBe('succeeded')
    await new Promise((resolve) => setTimeout(resolve, 60))

    // 快照出参：两行都不出归因键（原句：子行 `parentRunId` 等于父 id）
    expect('parentRunId' in executor.get(USER, second.agentRunId)).toBe(false)
    expect('dispatchedByRunId' in executor.get(USER, second.agentRunId)).toBe(false)
    expect('parentRunId' in executor.get(USER, first.agentRunId)).toBe(false)

    // 落盘读回：列已删，携带的键值不落任何字段
    const secondRow = db.getAgentRun(USER, second.agentRunId)!.run as Record<string, unknown>
    expect('parentRunId' in secondRow).toBe(false)
    expect(JSON.stringify(secondRow).includes(first.agentRunId)).toBe(false)
    const firstRow = db.getAgentRun(USER, first.agentRunId)!.run as Record<string, unknown>
    expect('parentRunId' in firstRow).toBe(false)
    expect(typeof (db as { listAgentRunsByParent?: unknown }).listAgentRunsByParent).toBe('undefined')

    // agents:runs-list 原样透传：既不补键也不因删键而少行
    const handlers = ipcOf(db, runner)
    const listAll = handlers.get(IPC.agentRunsList)!({} as never, USER, undefined) as Array<Record<string, unknown>>
    const listedSecond = listAll.find((row) => row.agentRunId === second.agentRunId)!
    const listedFirst = listAll.find((row) => row.agentRunId === first.agentRunId)!
    expect(listedSecond).toBeTruthy()
    expect(listedFirst).toBeTruthy()
    expect('parentRunId' in listedSecond).toBe(false)
    expect('parentRunId' in listedFirst).toBe(false)
    const listByAgent = handlers.get(IPC.agentRunsList)!({} as never, USER, 'agent-artist') as Array<
      Record<string, unknown>
    >
    expect(listByAgent).toHaveLength(1)
    expect('parentRunId' in listByAgent[0]!).toBe(false)
    await executor.dispose()
    db.close()
  })

  it('不带归因键的顶层运行：落盘与 agentRunsList 同样不出该键（退场前后的共同形状）', async () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    const { gateway } = makeGateway({ db })
    const { runner, scheduler: executor } = runHarnessOf(gateway, productionRegistry())
    const top = executor.submit({ presetId: 'agent-retail-ops', input: { instruction: '只跑顶层' } }, 'desktop')
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(executor.get(USER, top.agentRunId).status).toBe('succeeded')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect('parentRunId' in (db.getAgentRun(USER, top.agentRunId)!.run as Record<string, unknown>)).toBe(false)
    const rows = ipcOf(db, runner).get(IPC.agentRunsList)!({} as never, USER) as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect('parentRunId' in rows[0]!).toBe(false)
    await executor.dispose()
    db.close()
  })
})
