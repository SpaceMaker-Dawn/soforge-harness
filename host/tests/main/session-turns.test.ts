import { afterEach, describe, expect, test, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_APP_CONFIG, type AgentRunSnapshot, type AppAgentConfig } from '@soforge/harness-protocol'
import {
  SESSION_EVENT_BATCH_MAX,
  SESSION_EVENT_MAX_PER_SESSION,
  sessionTurnEventInput,
  type SessionEventInput,
} from '@soforge/harness-domain'
import { WorkspaceDb } from '@host/main/workspace-db'
import {
  appendTurnEvent,
  readAgentHistory,
  resolveAgentHistoryLimits,
  settledAnswerTextOf,
  turnSessionIdOf,
} from '@host/main/session-turns'

/**
 * 1114 I-04／I-05：宿主写侧与历史读侧（真库，临时用户目录）。
 *
 * 纯逻辑（字节截断、均摊、轮数上限）在 `apps/desktop/tests/domain/session-history.test.ts`，
 * 本文件只证「读哪张表、写哪张表」这四件事：
 * 1. 轮次进 `session_events`，不给轮次另建表，也不从 `agent_runs.input_json` 反推；
 * 2. 同 `(runId, role)` 幂等——`persistRun` 在同一终态上会被打多次，双写会折出双份轮次；
 * 3. 轮次事件不可裁：超限先淘汰最旧的工具观测事件，淘汰不动时才整批拒写（写侧 fail closed）；
 * 4. 历史前缀只由事件重建，本轮自己（`excludeRunId`）不在其中。
 */

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

const roots: string[] = []
const USER = 'user-1'
const SESSION = '01K00000000000000000000E2'

const protector = {
  available: () => true,
  seal: (value: string) => Buffer.from(value, 'utf8').toString('base64'),
  open: (value: string) => Buffer.from(value, 'base64').toString('utf8'),
}

function openDb(): WorkspaceDb {
  const root = mkdtempSync(join(tmpdir(), 'sf-session-turns-'))
  roots.push(root)
  const db = new WorkspaceDb(join(root, 'data'), protector)
  db.putSession(USER, {
    schemaVersion: 1,
    id: SESSION,
    userId: USER,
    workspaceId: 'cloud',
    skill: 't2i',
    title: '轮次会话',
    cover: null,
    imageCount: 0,
    messages: [],
    createdAt: 1,
    updatedAt: 2,
    revision: 1,
    deletedAt: null,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
  })
  return db
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  vi.restoreAllMocks()
})

const runSnapshot = (overrides: Partial<AgentRunSnapshot> = {}): AgentRunSnapshot =>
  ({ agentRunId: 'run-x', steps: [], status: 'succeeded', ...overrides }) as AgentRunSnapshot

describe('1114 I-04 轮次写侧（落 session_events，幂等）', () => {
  test('一问一答各落一枚事件，重复调用同 (runId, role) 不再写', () => {
    const db = openDb()
    expect(appendTurnEvent(db, USER, SESSION, 'user', { text: '写一章血族夜巡', runId: 'run-a' })).toBe(true)
    expect(appendTurnEvent(db, USER, SESSION, 'assistant', { text: '第一章正文', runId: 'run-a' })).toBe(true)
    const rows = db.listSessionEvents(USER, SESSION)
    expect(rows.map((item) => item.kind)).toEqual(['turn/user', 'turn/assistant'])
    expect(rows.map((item) => item.seq)).toEqual([1, 2])
    // 同一终态被重复持久化（取消与结算竞态）：两枚写入各自幂等，事件不翻倍
    expect(appendTurnEvent(db, USER, SESSION, 'user', { text: '写一章血族夜巡', runId: 'run-a' })).toBe(false)
    expect(appendTurnEvent(db, USER, SESSION, 'assistant', { text: '第一章正文', runId: 'run-a' })).toBe(false)
    expect(db.listSessionEvents(USER, SESSION)).toHaveLength(2)
    expect(db.projectSession(USER, SESSION).turns).toMatchObject({ known: true, rounds: 1, userCount: 1, assistantCount: 1 })
    db.close()
  })

  test('正文为空的轮次整条不落；无会话归属即不写', () => {
    const db = openDb()
    for (const blank of ['', '   ', '\n']) {
      expect(appendTurnEvent(db, USER, SESSION, 'assistant', { text: blank, runId: 'run-b' })).toBe(false)
    }
    expect(db.listSessionEvents(USER, SESSION)).toEqual([])
    expect(appendTurnEvent(db, USER, '', 'user', { text: '没有会话归属', runId: 'run-b' })).toBe(false)
    db.close()
  })

  test('他人会话写不进、读不到（归属沿用 sessions 行）', () => {
    const db = openDb()
    expect(() => appendTurnEvent(db, 'user-2', SESSION, 'user', { text: '越权', runId: 'run-c' })).toThrow()
    expect(db.listSessionEvents(USER, SESSION)).toEqual([])
    db.close()
  })

  test('轮次事件不可裁：满仓先淘汰最旧工具观测，无工具观测可淘汰时整批拒写', () => {
    const db = openDb()
    const filler: SessionEventInput[] = Array.from({ length: SESSION_EVENT_MAX_PER_SESSION }, (_, index) =>
      index % 2 === 0 ? { kind: 'tool/call', payload: { tool: `t${index}` } } : { kind: 'tool/result', payload: { tool: `t${index}` } },
    )
    for (let start = 0; start < filler.length; start += SESSION_EVENT_BATCH_MAX) {
      db.appendSessionEvents(USER, SESSION, filler.slice(start, start + SESSION_EVENT_BATCH_MAX))
    }
    expect(db.listSessionEvents(USER, SESSION)).toHaveLength(SESSION_EVENT_MAX_PER_SESSION)
    // 满仓时写一枚轮次：淘汰 2 行工具观测 + 1 行标记 + 1 行轮次，总数回到上限，轮次照常落
    expect(appendTurnEvent(db, USER, SESSION, 'user', { text: '超限仍要记', runId: 'run-d' })).toBe(true)
    const rows = db.listSessionEvents(USER, SESSION)
    expect(rows).toHaveLength(SESSION_EVENT_MAX_PER_SESSION)
    expect(rows.filter((item) => item.kind === 'turn/user')).toHaveLength(1)
    expect(rows.some((item) => item.kind === 'system/trim')).toBe(true)
    // 全仓只剩轮次时没有可淘汰面 ⇒ 写侧 fail closed（由 persistRun 捕获并留痕，不静默）
    const onlyTurns = openDb()
    const turns = Array.from({ length: SESSION_EVENT_MAX_PER_SESSION }, () => sessionTurnEventInput('user', { text: '轮' }))
    for (let start = 0; start < turns.length; start += SESSION_EVENT_BATCH_MAX) {
      onlyTurns.appendSessionEvents(USER, SESSION, turns.slice(start, start + SESSION_EVENT_BATCH_MAX))
    }
    expect(onlyTurns.projectSession(USER, SESSION).turns.userCount).toBe(SESSION_EVENT_MAX_PER_SESSION)
    expect(() => appendTurnEvent(onlyTurns, USER, SESSION, 'user', { text: '挤不进去', runId: 'run-e' })).toThrow()
    expect(onlyTurns.projectSession(USER, SESSION).turns.userCount).toBe(SESSION_EVENT_MAX_PER_SESSION)
    db.close()
    onlyTurns.close()
  })
})

describe('1114 I-05 历史读侧（只由事件重建）', () => {
  test('终稿取文：从后往前第一条带非空 output.text 的步骤，与渲染层 agentAnswerOf 同口径', () => {
    expect(settledAnswerTextOf(runSnapshot({ steps: [] }))).toBe('')
    expect(
      settledAnswerTextOf(
        runSnapshot({
          steps: [
            { output: { text: '第一章正文' } },
            { output: { text: '   ' } },
            { output: { tool: 'image.t2i' } },
            { output: { text: '结算步终稿' } },
          ],
        } as never),
      ),
    ).toBe('结算步终稿')
    expect(
      settledAnswerTextOf(runSnapshot({ steps: [{ output: { text: '只有这一条' } }] } as never)),
    ).toBe('只有这一条')
  })

  test('会话归属取输入面，非串与空白一律视为无归属', () => {
    expect(turnSessionIdOf({ sessionId: ' 01K00000000000000000000E2 ' })).toBe(SESSION)
    for (const missing of [undefined, null, '', '   ', 42]) {
      expect(turnSessionIdOf({ sessionId: missing } as never)).toBe('')
    }
  })

  test('第二轮的历史含第一轮用户原文与助手终稿，且不含本轮自己', () => {
    const db = openDb()
    appendTurnEvent(db, USER, SESSION, 'user', { text: '第一问：主角是谁', runId: 'run-a' })
    appendTurnEvent(db, USER, SESSION, 'assistant', { text: '第一答：血族猎手', runId: 'run-a' })
    appendTurnEvent(db, USER, SESSION, 'user', { text: '第二问：给我一个开头', runId: 'run-b' })
    const history = readAgentHistory(db, USER, SESSION, 'run-b', { rounds: 6, maxChars: 8_000 })
    expect(history.messages).toEqual([
      { role: 'user', content: '第一问：主角是谁' },
      { role: 'assistant', content: '第一答：血族猎手' },
    ])
    // 本轮的用户轮已随首次持久化落库，但被 excludeRunId 摘掉——不重复喂当前输入
    expect(db.projectSession(USER, SESSION).turns.items.some((item) => item.text.includes('第二问'))).toBe(true)
    expect(history.droppedRounds).toBe(0)
    db.close()
  })

  test('超限只截正文不丢整轮：rounds=2 时最旧整轮出局、droppedRounds 可见', () => {
    const db = openDb()
    for (const [index, runId] of ['run-1', 'run-2', 'run-3'].entries()) {
      appendTurnEvent(db, USER, SESSION, 'user', { text: `问${index + 1}：${'长'.repeat(400)}`, runId })
      appendTurnEvent(db, USER, SESSION, 'assistant', { text: `答${index + 1}`, runId })
    }
    const assembly = readAgentHistory(db, USER, SESSION, '', { rounds: 2, maxChars: 8_000 })
    expect(assembly.droppedRounds).toBe(1)
    expect(assembly.messages.map((item) => item.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(assembly.messages[0].content.startsWith('问2')).toBe(true)
    const limited = readAgentHistory(db, USER, SESSION, '', { rounds: 3, maxChars: 600 })
    expect(limited.droppedRounds).toBe(0)
    expect(limited.chars).toBeLessThanOrEqual(600)
    expect(limited.messages).toHaveLength(6)
    db.close()
  })

  test('别人的会话读不到历史（归属面同样封闭）', () => {
    const db = openDb()
    appendTurnEvent(db, USER, SESSION, 'user', { text: '只属于 user-1', runId: 'run-z' })
    expect(readAgentHistory(db, 'user-2', SESSION, '', { rounds: 6, maxChars: 8_000 }).messages).toEqual([])
    db.close()
  })
})

describe('1114 I-05 历史上限装载处校验（越界回落内置默认并留痕）', () => {
  test('缺省配置 = 内置默认；合法部分覆盖逐键生效', () => {
    expect(resolveAgentHistoryLimits(undefined)).toEqual({
      rounds: DEFAULT_APP_CONFIG.agent.historyRounds,
      maxChars: DEFAULT_APP_CONFIG.agent.historyMaxChars,
    })
    expect(resolveAgentHistoryLimits({ historyRounds: 3, historyMaxChars: 1_200 })).toEqual({
      rounds: 3,
      maxChars: 1_200,
    })
    expect(resolveAgentHistoryLimits({ historyRounds: 2 })).toEqual({
      rounds: 2,
      maxChars: DEFAULT_APP_CONFIG.agent.historyMaxChars,
    })
  })

  test('跨字段下界不成立 ⇒ 整段回落默认 + 一条告警，不静默生效', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const bad: Partial<AppAgentConfig> = { historyRounds: 6, historyMaxChars: 100 }
    expect(resolveAgentHistoryLimits(bad)).toEqual({
      rounds: DEFAULT_APP_CONFIG.agent.historyRounds,
      maxChars: DEFAULT_APP_CONFIG.agent.historyMaxChars,
    })
    expect(warn.mock.calls.map((call) => call.join(' ')).join('\n')).toContain('[turns] 历史上限不合法')
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
