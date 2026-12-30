import { afterEach, describe, expect, test, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { WorkspaceDb } from '@host/main/workspace-db'

/**
 * 1127 I-10：父子归因轴退场后的**行为**负向钉。原句（1106 DISPATCH-P C2）：「父运行列、索引、
 * 读写与旧库隔离重建……二次 upsert 保留首次写入的父列」——父列与按父查询都已删除，该正向断言
 * 无处成立，本文件因此改负向：历史调用面携带归因键时按忽略处置，出参键集不再含归因位。
 * 结构面（`SCHEMA_VERSION`／列集／索引集／表数／旧库隔离重建）改由 `workspace-db-schema.test.ts` 承载。
 */

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

const roots: string[] = []
const USER = 'user-1'
const OTHER = 'user-2'
const LEGACY_PARENT = 'run-legacy-parent'
/** 1134 之后 `getAgentRun().run` 的完整键集（十一枚：既有八枚 + 终止原因/验证器/证据，无归因位）。 */
const RUN_KEYS = [
  'agentRunId',
  'agentId',
  'status',
  'input',
  'outputs',
  'error',
  'createdAt',
  'updatedAt',
  'terminationReason',
  'verifierId',
  'evidence',
]

const sealedProtector: WorkspaceKeyProtector = {
  available: () => true,
  seal: (value) => Buffer.from(value, 'utf8').toString('base64'),
  open: (value) => Buffer.from(value, 'base64').toString('utf8'),
}

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-parent-db-'))
  roots.push(dir)
  return dir
}

/** 历史调用面的形状：带归因键的写入载荷（协议与列都已删该位，宿主不信上游、按忽略处置）。 */
function legacyPayload(agentRunId: string, overrides: Record<string, unknown> = {}) {
  return {
    agentRunId,
    agentId: 'agent-storyboard',
    status: overrides.status ?? 'queued',
    inputJson: JSON.stringify({ instruction: '历史载荷' }),
    createdAt: 10,
    updatedAt: overrides.updatedAt ?? 10,
    ...(overrides.outputsJson ? { outputsJson: overrides.outputsJson } : {}),
    parentRunId: LEGACY_PARENT,
    dispatchedByRunId: LEGACY_PARENT,
  }
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

describe('1127 I-10：agent_runs 归因轴退场（写入忽略、出参不出键、按父查询入口不存在）', () => {
  test('带历史归因键的 putAgentRun 不报错；读回键集恰为十一键、归因值不落任何字段', () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    db.putAgentRun(USER, legacyPayload('run-1') as never)
    const got = db.getAgentRun(USER, 'run-1')!.run
    expect(Object.keys(got).sort()).toEqual([...RUN_KEYS].sort())
    expect(JSON.stringify(got).includes(LEGACY_PARENT)).toBe(false)
    expect(got.status).toBe('queued')

    // 二次 upsert：仍按剩余列更新，且新携带的归因值依旧不落
    db.putAgentRun(
      USER,
      legacyPayload('run-1', { status: 'succeeded', updatedAt: 30, outputsJson: JSON.stringify({ ok: true }) }) as never,
    )
    const updated = db.getAgentRun(USER, 'run-1')!.run
    expect(Object.keys(updated).sort()).toEqual([...RUN_KEYS].sort())
    expect(updated.status).toBe('succeeded')
    expect(updated.outputs).toEqual({ ok: true })
    expect(JSON.stringify(updated).includes(LEGACY_PARENT)).toBe(false)
    db.close()
  })

  test('listAgentRuns 每行键集恰为十一键、不含归因值；账号隔离仍成立', () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    db.putAgentRun(USER, legacyPayload('run-a', { updatedAt: 100 }) as never)
    db.putAgentRun(USER, legacyPayload('run-b', { updatedAt: 300 }) as never)
    db.putAgentRun(OTHER, legacyPayload('run-other', { updatedAt: 500 }) as never)
    const listed = db.listAgentRuns(USER)
    expect(listed.map((row) => row.agentRunId)).toEqual(['run-b', 'run-a'])
    for (const row of listed) {
      expect(Object.keys(row).sort()).toEqual([...RUN_KEYS].sort())
      expect(JSON.stringify(row).includes(LEGACY_PARENT)).toBe(false)
    }
    expect(listed.some((row) => row.agentRunId === 'run-other')).toBe(false)
    db.close()
  })

  test('按父查询的方法不在实例上；存储、IPC、协议三面源码无归因字面', () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    expect(typeof (db as { listAgentRunsByParent?: unknown }).listAgentRunsByParent).toBe('undefined')
    db.close()

    const faces = [
      '../../../host/src/main/workspace-db.ts',
      '../../../host/src/main/bindings/ipc/agent-ipc.ts',
      '../../../host/src/main/harness-agent-host.ts',
      '../../../packages/harness-protocol/src/index.ts',
      '../../../packages/harness-protocol/src/desktop-ipc.ts',
    ]
    const words = ['parentRunId', 'dispatchedByRunId', 'listAgentRunsByParent', 'parent_run_id', 'idx_agent_runs_parent']
    for (const relative of faces) {
      // 读不到文件即抛：正向对照臂，锁不会因路径写错而恒真
      const source = readFileSync(new URL(relative, import.meta.url), 'utf8')
      expect(source.length > 0, `${relative} 读取为空`).toBe(true)
      expect(words.filter((word) => source.includes(word)), `${relative} 残留归因字面`).toEqual([])
    }
  })

  test('1134 终态字段落库：terminationReason/verifierId/evidence 经 put/get/list 原样读回', () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    db.putAgentRun(USER, {
      ...legacyPayload('run-gov', { status: 'failed', updatedAt: 40 }),
      terminationReason: 'human_required',
      verifierId: 'v-hard',
      evidenceJson: JSON.stringify({ need: 'human', turn: 2 }),
    } as never)
    const got = db.getAgentRun(USER, 'run-gov')!.run
    expect(Object.keys(got).sort()).toEqual([...RUN_KEYS].sort())
    expect(got.status).toBe('failed')
    expect(got.terminationReason).toBe('human_required')
    expect(got.verifierId).toBe('v-hard')
    expect(got.evidence).toEqual({ need: 'human', turn: 2 })

    const listed = db.listAgentRuns(USER).find((row) => row.agentRunId === 'run-gov')!
    expect(Object.keys(listed).sort()).toEqual([...RUN_KEYS].sort())
    expect(listed.terminationReason).toBe('human_required')
    expect(listed.verifierId).toBe('v-hard')
    expect(listed.evidence).toEqual({ need: 'human', turn: 2 })

    // 缺省写入：三个终态字段读回为 undefined，但键集仍为十一键
    db.putAgentRun(USER, legacyPayload('run-plain') as never)
    const plain = db.getAgentRun(USER, 'run-plain')!.run
    expect(Object.keys(plain).sort()).toEqual([...RUN_KEYS].sort())
    expect(plain.terminationReason).toBeUndefined()
    expect(plain.verifierId).toBeUndefined()
    expect(plain.evidence).toBeUndefined()
    db.close()
  })
})
