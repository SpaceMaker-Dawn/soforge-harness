import { afterEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { SCHEMA_VERSION, WorkspaceDb } from '@host/main/workspace-db'

/**
 * 1127 I-10／I-11（1119 B3-T2）：去掉父运行列与父索引之后的结构基线钉。
 *
 * 判据取**产物列集／索引集读数**（`PRAGMA table_info` / `PRAGMA index_list`），不用 grep 命中数充当：
 * 源码注释里出现被删标识符是允许的，列集不会。抬版 7→8 不写任何 `ALTER TABLE` 迁移脚本，
 * 旧库命中即按现行约定隔离重建（1093 I-09／D-17=A）：原件改名留底、不删数据。
 *
 * 本文件里 `ALTER TABLE agent_runs ADD COLUMN parent_run_id` 是**夹具造旧库**的形制（注入 v7 形状），
 * 与「生产侧无迁移脚本」不矛盾——那条判据钉在 `host/src/main/workspace-db.ts` 源面上。
 */

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

const roots: string[] = []
const USER = 'user-1'
const AGENT_RUN_COLUMNS = [
  'agent_run_id',
  'user_id',
  'agent_id',
  'status',
  'input_json',
  'outputs_json',
  'error_json',
  'termination_reason',
  'verifier_id',
  'evidence_json',
  'created_at',
  'updated_at',
]

const sealedProtector: WorkspaceKeyProtector = {
  available: () => true,
  seal: (value) => Buffer.from(value, 'utf8').toString('base64'),
  open: (value) => Buffer.from(value, 'base64').toString('utf8'),
}

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-schema-db-'))
  roots.push(dir)
  return dir
}

/** 建一份当前基线库、写一条旧运行、导成明文 `workspace.db`，再手工抬成 v7 形制（补回被删的列与索引）。 */
function seedV7Archive(dataDir: string): void {
  const seed = new WorkspaceDb(dataDir, sealedProtector)
  seed.putAgentRun(USER, {
    agentRunId: 'legacy-run',
    agentId: 'agent-storyboard',
    status: 'succeeded',
    inputJson: JSON.stringify({ instruction: '旧库运行' }),
    createdAt: 10,
    updatedAt: 20,
  })
  seed.exportSnapshot(join(dataDir, 'workspace.db'))
  seed.close()
  rmSync(join(dataDir, 'workspace.db.enc'), { force: true })
  rmSync(join(dataDir, 'workspace.key.bin'), { force: true })
  const raw = new DatabaseSync(join(dataDir, 'workspace.db'))
  raw.exec('ALTER TABLE agent_runs ADD COLUMN parent_run_id TEXT')
  raw.exec('CREATE INDEX idx_agent_runs_parent ON agent_runs(parent_run_id)')
  raw.exec('PRAGMA user_version = 7')
  raw.close()
}

function structOf(dbPath: string) {
  const raw = new DatabaseSync(dbPath, { readOnly: true })
  const version = Number(
    (raw.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined)?.user_version ?? 0,
  )
  const tables = (raw
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as unknown as { name: string }[]).map((row) => row.name)
  const runColumns = (raw.prepare('PRAGMA table_info(agent_runs)').all() as unknown as { name: string }[]).map(
    (column) => column.name,
  )
  const runIndexes = (raw.prepare('PRAGMA index_list(agent_runs)').all() as unknown as { name: string }[])
    .map((row) => row.name)
    .filter((name) => !name.startsWith('sqlite_autoindex'))
  const runRows = (raw.prepare('SELECT agent_run_id FROM agent_runs').all() as unknown as { agent_run_id: string }[]).map(
    (row) => row.agent_run_id,
  )
  raw.close()
  return { version, tables, runColumns, runIndexes, runRows }
}

function freshShape(dataDir: string, protector: WorkspaceKeyProtector = sealedProtector) {
  const probe = join(tempRoot(), 'probe.db')
  const db = new WorkspaceDb(join(dataDir, 'fresh'), protector)
  db.exportSnapshot(probe)
  db.close()
  return structOf(probe)
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

describe('1134：agent_runs 结构基线（SCHEMA_VERSION 9、无父运行列与父索引）', () => {
  test('版本 9、仍 10 表；列集恰为十二列（三分治理列，不含父运行列），索引集只剩账号索引', () => {
    expect(SCHEMA_VERSION).toBe(9)
    const shape = freshShape(tempRoot())
    expect(shape.version).toBe(9)
    expect(shape.tables).toHaveLength(10)
    expect(new Set(shape.tables)).toEqual(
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
    expect(shape.runColumns).toEqual(AGENT_RUN_COLUMNS)
    expect(shape.runIndexes).toEqual(['idx_agent_runs_user'])
  })

  test('建库源面无迁移语句、无退场字面；10 张表的计数锚仍在', () => {
    const source = readFileSync(new URL('../../../host/src/main/workspace-db.ts', import.meta.url), 'utf8')
    expect(source.includes('CREATE TABLE IF NOT EXISTS agent_runs (')).toBe(true)
    for (const word of ['parent_run_id', 'idx_agent_runs_parent', 'listAgentRunsByParent', 'parentRunId']) {
      expect(source.includes(word), `workspace-db.ts 残留 ${word}`).toBe(false)
    }
    expect(/\bALTER TABLE\b/.test(source), '旧库不逐级迁移：建库源面不应出现 ALTER TABLE').toBe(false)
    expect(source.split('CREATE TABLE IF NOT EXISTS').length - 1).toBe(10)
  })

  test('v7 旧库命中即隔离重建：from 7、告知一次、密文留件在场且非空、新基线无父列', () => {
    const dataDir = join(tempRoot(), 'data')
    seedV7Archive(dataDir)
    expect(structOf(join(dataDir, 'workspace.db')).runColumns).toContain('parent_run_id')
    const originalSize = statSync(join(dataDir, 'workspace.db')).size

    const gateInfo: unknown[] = []
    const db = new WorkspaceDb(dataDir, sealedProtector, () => gateInfo.push({}))
    const notice = db.consumeStartupNotice()
    expect(notice?.kind).toBe('rebuilt')
    expect(notice?.from).toBe(7)
    expect(notice?.backup).toBeTruthy()
    const artifact = join(dataDir, notice!.backup!)
    expect(existsSync(artifact)).toBe(true)
    expect(statSync(artifact).size > 0).toBe(true)
    expect(gateInfo.length).toBe(1)
    expect(readdirSync(dataDir).some((name) => name.startsWith('workspace.db.quarantine-'))).toBe(true)
    // 原件不再留在原位：改名即去向，件名进告知面
    expect(existsSync(join(dataDir, 'workspace.db'))).toBe(false)
    // 留件是**原件**的封装件（信封只加头部与认证位，不吞数据）：尺寸不减 ⇒ 旧行没被就地清空
    expect(statSync(artifact).size >= originalSize).toBe(true)

    const probe = join(tempRoot(), 'probe.db')
    db.exportSnapshot(probe)
    db.close()
    const fresh = structOf(probe)
    expect(fresh.version).toBe(9)
    expect(fresh.runColumns).toEqual(AGENT_RUN_COLUMNS)
    expect(fresh.runIndexes).toEqual(['idx_agent_runs_user'])
  })
})
