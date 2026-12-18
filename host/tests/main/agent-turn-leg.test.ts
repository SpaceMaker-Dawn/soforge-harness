import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AgentRunInput } from '@soforge/harness-protocol'
import { AgentRegistry, type AgentPreset, type RunScheduler } from '@soforge/harness-agent'
import { runHarnessOf } from './agent-run-harness'
import { WorkspaceDb } from '@host/main/workspace-db'
import { createAgentGateway } from '@host/main/harness-agent-host'

/**
 * 1114 I-04／I-05：网关这一侧的轮次腿装配锁（真库、临时用户目录）。
 *
 * 领域与纯函数用例只证「截断/上限/折叠」，本文件证的是**挂没挂上**：
 * `persistRun` 的轮次支是否真的往 `session_events` 写、`sessionHistory` 是否真的读同一张表、
 * 以及没配上限的装配是否退回「无历史」的空前缀（消息形状与改动前逐字一致）。
 * 漏挂时界面只是下一轮少一截上下文，不会有任何别的断言变红（1097 第 18b/20 轮那类）。
 */

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

const roots: string[] = []
const USER = 'user-1'
const SESSION = '01K00000000000000000000E3'
const LIMITS = { rounds: 6, maxChars: 8_000 }

const protector = {
  available: () => true,
  seal: (value: string) => Buffer.from(value, 'utf8').toString('base64'),
  open: (value: string) => Buffer.from(value, 'base64').toString('utf8'),
}

function makeGateway(
  options: { historyLimits?: typeof LIMITS; userId?: string | null; llm?: Record<string, unknown> } = {},
) {
  const root = mkdtempSync(join(tmpdir(), 'sf-agent-turn-leg-'))
  roots.push(root)
  const db = new WorkspaceDb(join(root, 'data'), protector)
  db.putSession(USER, {
    schemaVersion: 1,
    id: SESSION,
    userId: USER,
    workspaceId: 'cloud',
    skill: 't2i',
    title: '轮次腿会话',
    cover: null,
    imageCount: 0,
    messages: [],
    createdAt: 1,
    updatedAt: 2,
    revision: 1,
    deletedAt: null,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
  })
  const gateway = createAgentGateway(
    { invokeSkill: vi.fn() } as never,
    (options.llm ?? { configured: true, model: 'test-model' }) as never,
    { currentUserId: () => options.userId ?? USER } as never,
    { write: vi.fn() },
    {
      db,
      license: { requireAccess: (ownerId: string) => ({ userId: ownerId }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
      ...(options.historyLimits ? { historyLimits: options.historyLimits } : {}),
    },
  )
  return { db, gateway }
}

const input = (overrides: Partial<AgentRunInput> = {}): AgentRunInput =>
  ({ instruction: '写一章血族夜巡', sessionId: SESSION, ...overrides }) as AgentRunInput

type Gateway = ReturnType<typeof createAgentGateway>
type PersistSnapshot = Parameters<Gateway['persistRun']>[0]['snapshot']
type Step = PersistSnapshot['steps'][number]

/** 结算步的最小形制：`output.text` 是终稿取文唯一的读点 */
const textStep = (text: string): Step => ({
  stepId: `step-${text}`,
  key: 'turn',
  kind: 'llm',
  status: 'succeeded',
  attempt: 1,
  output: { text },
})

const snapshot = (overrides: Partial<PersistSnapshot> = {}): PersistSnapshot =>
  ({
    agentRunId: 'run-a',
    presetId: 'agent-novelist',
    status: 'running',
    steps: [],
    ...overrides,
  }) as PersistSnapshot

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  vi.restoreAllMocks()
})

describe('1114 I-04：persistRun 的轮次支', () => {
  it('用户轮随首次持久化落一枚；助手轮只在 succeeded 落，且重复终态不翻倍', async () => {
    const { db, gateway } = makeGateway({ historyLimits: LIMITS })
    await gateway.persistRun({ snapshot: snapshot({ status: 'queued' }), userId: USER, input: input() })
    expect(db.listSessionEvents(USER, SESSION).map((item) => item.kind)).toEqual(['turn/user'])

    await gateway.persistRun({
      snapshot: snapshot({ status: 'running', steps: [textStep('半截草稿')] }),
      userId: USER,
      input: input(),
    })
    expect(db.listSessionEvents(USER, SESSION).map((item) => item.kind)).toEqual(['turn/user'])

    await gateway.persistRun({
      snapshot: snapshot({ status: 'succeeded', steps: [textStep('第一章终稿')] }),
      userId: USER,
      input: input(),
    })
    expect(db.listSessionEvents(USER, SESSION).map((item) => item.kind)).toEqual(['turn/user', 'turn/assistant'])
    // 取消与结算竞态：同一终态再持久化一次，两枚写入都不重复
    await gateway.persistRun({
      snapshot: snapshot({ status: 'succeeded', steps: [textStep('第一章终稿')] }),
      userId: USER,
      input: input(),
    })
    expect(db.projectSession(USER, SESSION).turns).toMatchObject({ rounds: 1, userCount: 1, assistantCount: 1 })
    db.close()
  })

  it('助手轮取结算步终稿，不取半截正文；取消/失败整轮不进历史', async () => {
    const { db, gateway } = makeGateway({ historyLimits: LIMITS })
    await gateway.persistRun({ snapshot: snapshot({ status: 'queued' }), userId: USER, input: input() })
    await gateway.persistRun({
      snapshot: snapshot({
        status: 'cancelled',
        steps: [textStep('想到一半'), textStep('写到一半')],
      }),
      userId: USER,
      input: input(),
    })
    const rows = db.listSessionEvents(USER, SESSION)
    expect(rows.map((item) => item.kind)).toEqual(['turn/user'])
    expect(gateway.sessionHistory?.(SESSION, 'run-a')).toEqual([])
    db.close()
  })

  it('首笔即为 succeeded 也补齐用户轮（否则历史折出「只有答没有问」的一轮）', async () => {
    const { db, gateway } = makeGateway({ historyLimits: LIMITS })
    await gateway.persistRun({
      snapshot: snapshot({ status: 'succeeded', steps: [textStep('第一章终稿')] }),
      userId: USER,
      input: input(),
    })
    expect(db.listSessionEvents(USER, SESSION).map((item) => item.kind)).toEqual(['turn/user', 'turn/assistant'])
    // 本轮自己被 excludeRunId 摘掉后，前缀为空而不是剩一条空气泡
    expect(gateway.sessionHistory?.(SESSION, 'run-a')).toEqual([])
    db.close()
  })

  it('无会话归属（MCP 面／无会话调用）整条轮次面不参与，运行照常落库', async () => {
    const { db, gateway } = makeGateway({ historyLimits: LIMITS })
    await gateway.persistRun({
      snapshot: snapshot({ status: 'succeeded', steps: [textStep('终稿')] }),
      userId: USER,
      input: input({ sessionId: undefined }),
    })
    expect(db.listSessionEvents(USER, SESSION)).toEqual([])
    expect(db.getAgentRun(USER, 'run-a')).toBeTruthy()
    db.close()
  })

  it('空指令不落用户轮；写入越界只留痕不改变运行语义', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { db, gateway } = makeGateway({ historyLimits: LIMITS })
    await gateway.persistRun({
      snapshot: snapshot({ status: 'queued' }),
      userId: USER,
      input: input({ instruction: '   ' }),
    })
    expect(db.listSessionEvents(USER, SESSION)).toEqual([])
    // 1127 改签（收窄判据，不是放开）：本断言原写 `expect(warn).not.toHaveBeenCalled()`，
    // 会把台账端口的既有 fail-soft 告警 `[long-task] 续跑对账跳过：…`（firstPersist 无工作区绑定时必发，
    // AGENTS.md「台账写失败只告警不打断事件」）也算成轮次面留痕。轮次腿自己的零告警按前缀断，
    // 下方越界臂仍断 `[turns]` 告警在场 ⇒ 空指令无轮次事件 + 无轮次告警两条锁都在。
    expect(warn.mock.calls.map((call) => call.join(' ')).join('\n')).not.toContain('[turns]')
    // 越界形制：会话不存在（写侧抛错）→ persistRun 不回抛、只留一条 [turns] 告警
    await gateway.persistRun({
      snapshot: snapshot({ agentRunId: 'run-orphan', status: 'queued' }),
      userId: 'user-2',
      input: input(),
    })
    expect(warn.mock.calls.map((call) => call.join(' ')).join('\n')).toContain('[turns] 轮次事件写入失败 run=run-orphan')
    db.close()
  })
})

describe('1114 I-05：sessionHistory 只读腿', () => {
  it('带配置的装配按事件重建前缀，且摘掉本次运行自己', async () => {
    const { db, gateway } = makeGateway({ historyLimits: LIMITS })
    await gateway.persistRun({ snapshot: snapshot({ agentRunId: 'run-a', status: 'succeeded', steps: [textStep('第一答')] }), userId: USER, input: input() })
    expect(gateway.sessionHistory?.(SESSION, 'run-a')).toEqual([])
    await gateway.persistRun({ snapshot: snapshot({ agentRunId: 'run-b', status: 'queued' }), userId: USER, input: input({ instruction: '第二问' }) })
    expect(gateway.sessionHistory?.(SESSION, 'run-b')).toEqual([
      { role: 'user', content: '写一章血族夜巡' },
      { role: 'assistant', content: '第一答' },
    ])
    // 不落库、不写第二处真值：读一次历史之后事件数不变
    const before = db.listSessionEvents(USER, SESSION).length
    gateway.sessionHistory?.(SESSION, 'run-b')
    expect(db.listSessionEvents(USER, SESSION)).toHaveLength(before)
    db.close()
  })

  it('没配上限的装配返回空前缀；空会话／无当前用户同样返回空', () => {
    const unconfigured = makeGateway()
    expect(unconfigured.gateway.sessionHistory?.(SESSION, 'run-a')).toEqual([])
    expect(unconfigured.gateway.sessionHistory?.('', 'run-a')).toEqual([])
    unconfigured.db.close()

    const signedOut = makeGateway({ historyLimits: LIMITS, userId: null })
    expect(signedOut.gateway.sessionHistory?.(SESSION, 'run-a')).toEqual([])
    signedOut.db.close()
  })

  it('实现体不落库：源码里这一枚成员不出现任何写面', () => {
    const source = readFileSync(new URL('../../src/main/harness-agent-host.ts', import.meta.url), 'utf8')
    const lines = source.split(/\r?\n/)
    const at = lines.findIndex((entry) => entry.trim().startsWith('sessionHistory(sessionId'))
    expect(at, '网关成员 sessionHistory 的实现体不在宿主源码里').toBeGreaterThan(-1)
    const impl = lines.slice(at, at + 5).join('\n')
    for (const forbidden of ['put', 'append', 'persist', 'secrets']) {
      expect(impl, `历史腿出现写面／凭据面 ${forbidden}`).not.toContain(forbidden)
    }
  })
})

/**
 * AC-06 的宿主半段：把**生产网关 + 生产执行器 + 假模型**串起来跑两轮问答。
 *
 * 分层用例各自只证一段（写侧落库、读侧重建、循环拼消息），串起来才证得上「第二轮的模型消息
 * 含第一轮用户原文与助手终稿」这条判据真的挂在装配上；假 gateway 的调用次数在这里由
 * `requests` 现读复算，不靠任何计数常量。真机两问两答（模型应答面）仍记未执行。
 */
describe('1114 AC-06：同一会话两轮问答的模型可见面', () => {
  const preset = {
    descriptor: {
      presetId: 'agent-novelist',
      name: '小说家',
      description: '按章节创作长文',
      version: '1.0.0',
      capabilities: [],
      available: true,
      toolWhitelist: [],
      skillBindings: [],
    },
    steps: [],
  } as unknown as AgentPreset

  async function settled(executor: RunScheduler, agentRunId: string): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const snapshot = executor.get(USER, agentRunId)
      if (snapshot.status !== 'queued' && snapshot.status !== 'running') return
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error('run did not settle')
  }

  it('第一轮问答随第二轮请求带出，本轮输入仍排在最后', async () => {
    const requests: Array<Array<{ role: string; content: string }>> = []
    const replies = ['主角是血族猎手沈夜。', '第一章：夜巡开始。']
    let turn = 0
    const { db, gateway } = makeGateway({
      historyLimits: LIMITS,
      llm: {
        configured: true,
        model: 'test-model',
        completeStreaming: async (
          request: { messages: Array<{ role: string; content: string }> },
          onDelta: (delta: { channel: string; text: string }) => void,
        ) => {
          requests.push(request.messages.map((message) => ({ role: message.role, content: message.content })))
          const text = replies[turn] ?? '收尾。'
          turn += 1
          onDelta({ channel: 'content', text })
          return { text, model: 'test-model' }
        },
      },
    })
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => [preset] })
    const executor = runHarnessOf(gateway, registry).scheduler

    const first = executor.submit(
      { presetId: 'agent-novelist', input: { instruction: '主角是个血族猎手', sessionId: SESSION } },
      'desktop',
    )
    await settled(executor, first.agentRunId)
    const second = executor.submit(
      { presetId: 'agent-novelist', input: { instruction: '按你说的写第一章', sessionId: SESSION } },
      'desktop',
    )
    await settled(executor, second.agentRunId)

    // 事件面：两问两答按序落，无重复（AC-07 的事件臂）
    expect(db.projectSession(USER, SESSION).turns).toMatchObject({ rounds: 2, userCount: 2, assistantCount: 2 })
    expect(requests).toHaveLength(2)
    // 第一轮请求没有历史前缀（装配未落码时的形状逐字一致）
    expect(requests[0]!.map((message) => message.role)).toEqual(['system', 'user'])
    // 第二轮请求含第一轮的用户原文与助手终稿，且本轮输入仍是最后一条
    expect(requests[1]!.map((message) => message.role)).toEqual(['system', 'user', 'assistant', 'user'])
    expect(requests[1]![1]).toEqual({ role: 'user', content: '主角是个血族猎手' })
    expect(requests[1]![2]).toEqual({ role: 'assistant', content: '主角是血族猎手沈夜。' })
    expect(requests[1]![3]!.content).toContain('按你说的写第一章')
    db.close()
  })

  it('跨会话不串历史：另起会话的第二轮看不到前一会话的问答', async () => {
    const requests: Array<Array<{ role: string; content: string }>> = []
    const { db, gateway } = makeGateway({
      historyLimits: LIMITS,
      llm: {
        configured: true,
        model: 'test-model',
        completeStreaming: async (request: { messages: Array<{ role: string; content: string }> }) => {
          requests.push(request.messages.map((message) => ({ role: message.role, content: message.content })))
          return { text: '另一会话的回答。', model: 'test-model' }
        },
      },
    })
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => [preset] })
    const executor = runHarnessOf(gateway, registry).scheduler
    const inFirst = executor.submit(
      { presetId: 'agent-novelist', input: { instruction: '第一会话的问', sessionId: SESSION } },
      'desktop',
    )
    await settled(executor, inFirst.agentRunId)
    const other = '01K00000000000000000000E4'
    db.putSession(USER, {
      schemaVersion: 1,
      id: other,
      userId: USER,
      workspaceId: 'cloud',
      skill: 't2i',
      title: '另一会话',
      cover: null,
      imageCount: 0,
      messages: [],
      createdAt: 1,
      updatedAt: 2,
      revision: 1,
      deletedAt: null,
      sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
    })
    const inSecond = executor.submit(
      { presetId: 'agent-novelist', input: { instruction: '第二会话的问', sessionId: other } },
      'desktop',
    )
    await settled(executor, inSecond.agentRunId)
    expect(requests).toHaveLength(2)
    expect(requests[1]!.map((message) => message.role)).toEqual(['system', 'user'])
    expect(requests[1]!.some((message) => message.content.includes('第一会话的问'))).toBe(false)
    db.close()
  })
})
