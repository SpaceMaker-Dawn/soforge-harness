import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { SCHEMA_VERSION, WorkspaceDb } from '@host/main/workspace-db'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

/**
 * 1135（AC-08 用量边界）：`AgentRunUsage` 只在内存快照/返回里，不落库。
 *
 * - `WorkspaceDb` 的 `putAgentRun` 即使调用方多塞 `usage` 也不写（schema 仍 12 列，`getAgentRun` /
 *   `listAgentRuns` 读回无 `usage` 键）；
 * - `AgentRunSnapshot` 恰好 11 个字段，`usage?: AgentRunUsage` 可选且只属于协议快照。
 */
const roots: string[] = []
const USER = 'user-1'
const RUN_ID = 'run-usage-boundary'

const sealedProtector: WorkspaceKeyProtector = {
  available: () => true,
  seal: (value) => Buffer.from(value, 'utf8').toString('base64'),
  open: (value) => Buffer.from(value, 'base64').toString('utf8'),
}

function tempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'sf-usage-db-'))
  roots.push(directory)
  return directory
}

const SNAPSHOT_FIELDS = [
  'agentRunId',
  'presetId',
  'status',
  'steps',
  'outputs',
  'error',
  'queuePosition',
  'terminationReason',
  'verifierId',
  'evidence',
  'usage',
]

const RUN_ROW_FIELDS = [
  'agentId',
  'agentRunId',
  'createdAt',
  'error',
  'evidence',
  'input',
  'outputs',
  'status',
  'terminationReason',
  'updatedAt',
  'verifierId',
]

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

describe('1135 用量边界：WorkspaceDb 不落 usage（AC-08）', () => {
  it('putAgentRun 忽略多塞的 usage；getAgentRun / listAgentRuns 读回行恰 11 键且无 usage', () => {
    const db = new WorkspaceDb(tempDirectory(), sealedProtector)
    try {
      expect(SCHEMA_VERSION).toBe(9)
      db.putAgentRun(USER, {
        agentRunId: RUN_ID,
        agentId: 'agent-script',
        status: 'succeeded',
        inputJson: JSON.stringify({ instruction: '写一句' }),
        outputsJson: JSON.stringify({ answer: '完成' }),
        terminationReason: 'verified',
        verifierId: 'default-no-tool-call',
        evidenceJson: JSON.stringify({ checked: 'default-no-tool-call' }),
        createdAt: 100,
        updatedAt: 200,
        // 反例：调用方多塞的内存用量对象不得进入持久化层
        usage: { turns: 2, promptTokens: 10, completionTokens: 5, durationMs: 42 },
      } as never)

      const loaded = db.getAgentRun(USER, RUN_ID)
      expect(loaded).not.toBeNull()
      expect(loaded?.steps).toEqual([])
      const run = loaded!.run
      expect(Object.keys(run).sort()).toEqual(RUN_ROW_FIELDS)
      expect('usage' in run).toBe(false)
      expect(run).toMatchObject({
        agentRunId: RUN_ID,
        agentId: 'agent-script',
        status: 'succeeded',
        input: { instruction: '写一句' },
        outputs: { answer: '完成' },
        terminationReason: 'verified',
        verifierId: 'default-no-tool-call',
        evidence: { checked: 'default-no-tool-call' },
        createdAt: 100,
        updatedAt: 200,
      })

      const listed = db.listAgentRuns(USER)
      expect(listed).toHaveLength(1)
      expect(Object.keys(listed[0] ?? {}).sort()).toEqual(RUN_ROW_FIELDS)
      expect('usage' in (listed[0] ?? {})).toBe(false)
      expect(listed[0]).toMatchObject({ agentRunId: RUN_ID, status: 'succeeded' })

      // 其它账号读不到也列不出
      expect(db.getAgentRun('user-2', RUN_ID)).toBeNull()
      expect(db.listAgentRuns('user-2')).toEqual([])
    } finally {
      db.close()
    }
  })

  it('agent_runs 建表源面与列集均无 usage 列（schema v9 基线不动）', () => {
    const source = readFileSync(new URL('../../../host/src/main/workspace-db.ts', import.meta.url), 'utf8')
    expect(source.includes('CREATE TABLE IF NOT EXISTS agent_runs (')).toBe(true)
    const match = /CREATE TABLE IF NOT EXISTS agent_runs \(([\s\S]*?)\);/.exec(source)
    expect(match).not.toBeNull()
    expect(match?.[1]?.toLowerCase()).not.toContain('usage')
  })
})

describe('1135 用量边界：AgentRunSnapshot 11 字段与 AgentRunUsage（AC-08）', () => {
  it('AgentRunSnapshot 恰 11 个字段（含可选 usage），AgentRunUsage 恰 turns/promptTokens/completionTokens/durationMs', () => {
    const source = readFileSync(new URL('../../../packages/harness-protocol/src/index.ts', import.meta.url), 'utf8')

    const snapshotMatch = /export interface AgentRunSnapshot \{([\s\S]*?)\r?\n\}/.exec(source)
    expect(snapshotMatch).not.toBeNull()
    const snapshotBody = snapshotMatch![1]!
    const snapshotFields = [...snapshotBody.matchAll(/^ {2}([A-Za-z_]\w*)(\??)\s*:/gm)].map((match) => ({
      name: match[1],
      optional: match[2] === '?',
    }))
    expect(snapshotFields.map((field) => field.name)).toEqual(SNAPSHOT_FIELDS)
    expect(snapshotFields).toHaveLength(11)
    expect(snapshotFields.find((field) => field.name === 'usage')).toEqual({ name: 'usage', optional: true })
    expect(snapshotFields.find((field) => field.name === 'agentRunId')).toEqual({ name: 'agentRunId', optional: false })
    expect(snapshotBody).toMatch(/usage\?:\s*AgentRunUsage/)

    const usageMatch = /export interface AgentRunUsage \{([\s\S]*?)\r?\n\}/.exec(source)
    expect(usageMatch).not.toBeNull()
    const usageBody = usageMatch![1]!
    const usageFields = [...usageBody.matchAll(/^ {2}([A-Za-z_]\w*)(\??)\s*:\s*([A-Za-z]+)/gm)].map((match) => ({
      name: match[1],
      optional: match[2] === '?',
      type: match[3],
    }))
    expect(usageFields).toEqual([
      { name: 'turns', optional: false, type: 'number' },
      { name: 'promptTokens', optional: true, type: 'number' },
      { name: 'completionTokens', optional: true, type: 'number' },
      { name: 'durationMs', optional: true, type: 'number' },
    ])
  })
})
