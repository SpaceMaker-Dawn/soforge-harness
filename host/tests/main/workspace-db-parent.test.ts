import { afterEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { SCHEMA_VERSION, WorkspaceDb } from '@host/main/workspace-db'

/**
 * 1106 DISPATCH-P C2：父运行列、索引、读写与旧库隔离重建。
 *
 * 抬版 6→7 后 `agent_runs` 只增可空 `parent_run_id` 与 `idx_agent_runs_parent`；
 * 二次 upsert 保留首次写入的父列；无父记录不出现 `parentRunId` 键；按父查询按账号隔离。
 */

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

const roots: string[] = []
const USER = 'user-1'
const OTHER = 'user-2'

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

function seedRun(
  db: WorkspaceDb,
  agentRunId: string,
  overrides: Partial<{ userId: string; status: string; parentRunId: string; updatedAt: number }> = {},
): void {
  db.putAgentRun(overrides.userId ?? USER, {
    agentRunId,
    agentId: 'agent-storyboard',
    status: overrides.status ?? 'queued',
    inputJson: JSON.stringify({ mode: 'create', instruction: 'x' }),
    createdAt: 10,
    updatedAt: overrides.updatedAt ?? 10,
    ...(overrides.parentRunId ? { parentRunId: overrides.parentRunId } : {}),
  })
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('1106 DISPATCH-P C2：agent_runs 父列与索引（SCHEMA_VERSION 7）', () => {
  test('版本 7、仍 10 表，agent_runs 含可空 parent_run_id 与 idx_agent_runs_parent 索引', () => {
    expect(SCHEMA_VERSION).toBe(7)
    const dataDir = join(tempRoot(), 'data')
    const db = new WorkspaceDb(dataDir, sealedProtector)
    const probe = join(tempRoot(), 'probe.db')
    db.exportSnapshot(probe)
    db.close()

    const raw = new DatabaseSync(probe, { readOnly: true })
    const version = Number(
      (raw.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined)?.user_version ?? 0,
    )
    expect(version).toBe(7)

    const tables = (raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as unknown as { name: string }[]).map((row) => row.name)
    expect(tables).toHaveLength(10)
    expect(new Set(tables)).toEqual(
      new Set([
        'workspaces',
        'sessions',
        'sync_state',
        'skill_settings',
        'custom_skills',
        'assets',
        'agent_settings',
        'agent_runs',
        'agent_steps',
        'session_events',
      ]),
    )

    const columns = raw.prepare('PRAGMA table_info(agent_runs)').all() as unknown as {
      name: string
      type: string
      notnull: number
    }[]
    const parent = columns.find((column) => column.name === 'parent_run_id')
    expect(parent, 'agent_runs 缺 parent_run_id 列').toBeTruthy()
    expect(parent?.type).toBe('TEXT')
    expect(parent?.notnull).toBe(0)

    const indexes = (raw.prepare('PRAGMA index_list(agent_runs)').all() as unknown as { name: string }[]).map(
      (row) => row.name,
    )
    expect(indexes).toContain('idx_agent_runs_parent')
    raw.close()
  })

  test('带父写入可读回；二次 putAgentRun 改状态不覆盖父列（反向臂：也不被新父值改写）；无父不出键', () => {
    const dataDir = join(tempRoot(), 'data')
    const db = new WorkspaceDb(dataDir, sealedProtector)
    seedRun(db, 'run-child', { parentRunId: 'run-parent', updatedAt: 20 })
    seedRun(db, 'run-solo', { updatedAt: 10 })

    const child = db.getAgentRun(USER, 'run-child')!.run
    expect(child.parentRunId).toBe('run-parent')
    expect(child.status).toBe('queued')

    // 二次 upsert：只更新状态／产物／错误／时间；故意传另一父值，也不得覆盖已写父列
    db.putAgentRun(USER, {
      agentRunId: 'run-child',
      agentId: 'agent-storyboard',
      status: 'succeeded',
      inputJson: JSON.stringify({ mode: 'create', instruction: 'x' }),
      outputsJson: JSON.stringify({ ok: true }),
      createdAt: 10,
      updatedAt: 30,
      parentRunId: 'run-other-parent',
    })
    const updated = db.getAgentRun(USER, 'run-child')!.run
    expect(updated.status).toBe('succeeded')
    expect(updated.outputs).toEqual({ ok: true })
    expect(updated.parentRunId).toBe('run-parent')

    // 无父记录：getAgentRun 与 listAgentRuns 都不含 parentRunId 键
    const solo = db.getAgentRun(USER, 'run-solo')!.run
    expect('parentRunId' in solo).toBe(false)
    const listed = db.listAgentRuns(USER)
    const listedSolo = listed.find((row) => row.agentRunId === 'run-solo')!
    expect('parentRunId' in listedSolo).toBe(false)
    const listedChild = listed.find((row) => row.agentRunId === 'run-child')!
    expect(listedChild.parentRunId).toBe('run-parent')
    db.close()
  })

  test('listAgentRunsByParent 按 updated_at DESC、limit 生效、跨账号隔离（反向臂：别账号同父查 0 条）', () => {
    const dataDir = join(tempRoot(), 'data')
    const db = new WorkspaceDb(dataDir, sealedProtector)
    seedRun(db, 'child-a', { parentRunId: 'parent-1', updatedAt: 100 })
    seedRun(db, 'child-b', { parentRunId: 'parent-1', updatedAt: 300 })
    seedRun(db, 'child-c', { parentRunId: 'parent-1', updatedAt: 200 })
    seedRun(db, 'other-parent-child', { parentRunId: 'parent-2', updatedAt: 400 })
    seedRun(db, 'other-user-child', { userId: OTHER, parentRunId: 'parent-1', updatedAt: 500 })

    expect(db.listAgentRunsByParent(USER, 'parent-1').map((row) => row.agentRunId)).toEqual([
      'child-b',
      'child-c',
      'child-a',
    ])
    expect(db.listAgentRunsByParent(USER, 'parent-1', 2).map((row) => row.agentRunId)).toEqual(['child-b', 'child-c'])
    expect(db.listAgentRunsByParent(USER, 'parent-1', 1).map((row) => row.agentRunId)).toEqual(['child-b'])
    // 跨账号同父 id：不得命中
    expect(db.listAgentRunsByParent(USER, 'nobody-parent')).toEqual([])
    expect(db.listAgentRunsByParent(OTHER, 'parent-1').map((row) => row.agentRunId)).toEqual(['other-user-child'])
    expect(db.listAgentRunsByParent(USER, 'parent-2').map((row) => row.agentRunId)).toEqual(['other-parent-child'])
    // 同形记录：每条都带 parentRunId
    for (const row of db.listAgentRunsByParent(USER, 'parent-1')) {
      expect(row.parentRunId).toBe('parent-1')
    }
    db.close()
  })

  test('旧 v6 夹具打开命中隔离／重建并留告知（from 6、隔离件在场、新库带父列）', () => {
    const dataDir = join(tempRoot(), 'data')
    const seed = new WorkspaceDb(dataDir, sealedProtector)
    seedRun(seed, 'legacy-run', { parentRunId: 'legacy-parent' })
    seed.exportSnapshot(join(dataDir, 'workspace.db'))
    seed.close()
    rmSync(join(dataDir, 'workspace.db.enc'), { force: true })
    rmSync(join(dataDir, 'workspace.key.bin'), { force: true })

    // 把夹具降成真正的 v6 形状：无父列、无父索引、user_version=6
    const raw = new DatabaseSync(join(dataDir, 'workspace.db'))
    raw.exec('DROP INDEX idx_agent_runs_parent')
    raw.exec('ALTER TABLE agent_runs DROP COLUMN parent_run_id')
    raw.exec('PRAGMA user_version = 6')
    raw.close()

    const gateInfo: unknown[] = []
    const db = new WorkspaceDb(dataDir, sealedProtector, (info) => void gateInfo.push(info))
    const notice = db.consumeStartupNotice()
    expect(notice?.kind).toBe('rebuilt')
    expect(notice?.from).toBe(6)
    expect(notice?.backup).toBeTruthy()
    expect(existsSync(join(dataDir, notice!.backup!))).toBe(true)
    expect(gateInfo.length).toBe(1)
    expect(readdirSync(dataDir).some((name) => name.startsWith('workspace.db.quarantine-'))).toBe(true)

    // 重建后是新基线：父列和索引都在
    const probe = join(tempRoot(), 'probe.db')
    db.exportSnapshot(probe)
    db.close()
    const fresh = new DatabaseSync(probe, { readOnly: true })
    const cols = (fresh.prepare('PRAGMA table_info(agent_runs)').all() as unknown as { name: string }[]).map(
      (column) => column.name,
    )
    expect(cols).toContain('parent_run_id')
    const indexes = (fresh.prepare('PRAGMA index_list(agent_runs)').all() as unknown as { name: string }[]).map(
      (row) => row.name,
    )
    expect(indexes).toContain('idx_agent_runs_parent')
    expect(
      Number((fresh.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined)?.user_version ?? 0),
    ).toBe(7)
    fresh.close()
  })
})
