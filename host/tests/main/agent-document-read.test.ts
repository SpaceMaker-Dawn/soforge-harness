import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

import { projectSession, type SessionEventInput, type SessionEventRecord } from '@soforge/harness-domain'
import { createAgentGateway } from '@host/main/harness-agent-host'

/**
 * 1133：宿主 `callTool` 的 `read_document` 支路与 `exit_plan_mode` 长任务预算预检。
 *
 * - read_document 是纯内存切片：只从 token.documents 读取，不触 runtime、不触盘、不写事件；
 *   分页头尾、超限、越界、未知名与非法入参全部在调用边界收口。
 * - exit_plan_mode 在写任何计划/单元事件前做「清单单元数 ≤ maxTurns」预检：超限拒绝且零事件增长；
 *   预算内的对照臂照常落 plan/set、todo/write、plan/mode 并播种长任务 unit/progress 事件。
 */

const USER = 'user-1'
const SESSION = 'session-doc'

const noopDb = () => ({
  projectSession: () => ({ plan: { known: false, planning: false, review: 'none' } }),
  appendSessionEvents: vi.fn(),
})

function gatewayWith(db: Record<string, unknown> = noopDb()) {
  return createAgentGateway(
    {} as never,
    {} as never,
    { currentUserId: () => USER } as never,
    { write: () => {} },
    { db, broadcastStep: vi.fn(), broadcastToken: vi.fn() } as never,
  )
}

const token = (extra: Record<string, unknown> = {}) => ({ signal: new AbortController().signal, ...extra })

function fanwenText(length: number): string {
  return Array.from({ length }, (_, index) => String.fromCharCode(0x4e00 + (index % 500))).join('')
}

function expectInvalidArguments(promise: Promise<unknown>, pattern: RegExp) {
  return expect(promise).rejects.toMatchObject({
    code: 'invalid_arguments',
    message: expect.stringMatching(pattern),
  })
}

describe('1133 宿主 read_document：纯内存分页与边界拒绝', () => {
  it('按 offset/limit 分页读取 token.documents：缺省 offset=0 / limit 夹到 3000，文末带提示', async () => {
    const text = fanwenText(7000)
    const documents = [{ name: 'novel.txt', text }]
    const gateway = gatewayWith()

    const first = await gateway.callTool('read_document', { name: 'novel.txt' }, token({ documents }))
    expect(first.runId).toBe('document:novel.txt')
    const firstOutcome = await first.wait()
    expect(firstOutcome.status).toBe('succeeded')
    expect(firstOutcome.images).toEqual([])
    expect(firstOutcome.content?.split('\n')[0]).toBe('文档 novel.txt（第 1-3000 字 / 共 7000 字）')
    expect(firstOutcome.content).not.toContain('已到文末')
    expect(firstOutcome.content?.split('\n').slice(1).join('\n')).toBe(text.slice(0, 3000))

    const clamped = await gateway.callTool(
      'read_document',
      { name: 'novel.txt', offset: 3000, limit: 9999 },
      token({ documents }),
    )
    const clampedOutcome = await clamped.wait()
    expect(clampedOutcome.content?.split('\n')[0]).toBe('文档 novel.txt（第 3001-6000 字 / 共 7000 字）')
    expect(clampedOutcome.content).not.toContain('已到文末')

    const last = await gateway.callTool(
      'read_document',
      { name: 'novel.txt', offset: 6000, limit: 3000 },
      token({ documents }),
    )
    const lastOutcome = await last.wait()
    expect(lastOutcome.content?.split('\n')[0]).toBe('文档 novel.txt（第 6001-7000 字 / 共 7000 字）')
    expect(lastOutcome.content?.endsWith('\n（已到文末）')).toBe(true)

    const beyond = await gateway.callTool('read_document', { name: 'novel.txt', offset: 9000 }, token({ documents }))
    const beyondOutcome = await beyond.wait()
    expect(beyondOutcome.status).toBe('succeeded')
    expect(beyondOutcome.content).toMatch(/起始位置 9000 已超出总字数 7000/u)
    expect(beyondOutcome.content).toMatch(/全文已读完，无需继续读取/u)
  })

  it('非法入参、未知名与缺 documents 全部以 invalid_arguments 拒绝，且不触达 runtime', async () => {
    const gateway = gatewayWith()
    const documents = [{ name: 'novel.txt', text: '第一回正文' }]

    for (const args of [
      {},
      { name: '' },
      { name: '   ' },
      { name: 'novel.txt', offset: -1 },
      { name: 'novel.txt', offset: 1.5 },
      { name: 'novel.txt', limit: 0 },
      { name: 'novel.txt', limit: -10 },
    ]) {
      await expectInvalidArguments(
        gateway.callTool('read_document', args as never, token({ documents })),
        /read_document 需要非空 name 与可选非负整数 offset、正整数 limit/u,
      )
    }

    await expectInvalidArguments(
      gateway.callTool('read_document', { name: 'missing.txt' }, token({ documents })),
      /未找到附件文档：missing\.txt（可用：novel\.txt）/u,
    )
    await expectInvalidArguments(
      gateway.callTool('read_document', { name: 'novel.txt' }, token()),
      /未找到附件文档：novel\.txt$/u,
    )
  })
})

function statefulDb() {
  const events: SessionEventRecord[] = [
    { seq: 1, kind: 'plan/mode', payload: { active: true, review: 'none' }, createdAt: new Date().toISOString() },
  ]
  const appended: string[] = []
  let seq = 1
  const appendSessionEvents = vi.fn((_userId: string, _sessionId: string, inputs: readonly SessionEventInput[]) => {
    const ids: number[] = []
    for (const input of inputs) {
      seq += 1
      appended.push(input.kind)
      events.push({
        seq,
        kind: input.kind,
        payload: input.payload ?? {},
        createdAt: input.createdAt ?? new Date().toISOString(),
      })
      ids.push(seq)
    }
    return ids
  })
  return {
    db: {
      projectSession: () => projectSession(events),
      appendSessionEvents,
    },
    appendSessionEvents,
    appended,
    events,
  }
}

describe('1133 exit_plan_mode 长任务预算预检', () => {
  it('清单单元数超过 maxTurns：在写任何事件前以 invalid_arguments 拒绝，appendSessionEvents 零调用', async () => {
    const state = statefulDb()
    const gateway = gatewayWith(state.db)
    const plan = '# 多章节拆解计划\n- [ ] 第一章\n- [ ] 第二章\n- [ ] 第三章'

    await expectInvalidArguments(
      gateway.callTool(
        'exit_plan_mode',
        { plan },
        token({
          sessionId: SESSION,
          agentRunId: 'run-budget',
          unitTracking: true,
          longTaskMaxTurns: 2,
          longTaskUnitChars: 4000,
          longTaskProgressMode: 'unit',
        }),
      ),
      /超过本预设的回合预算 2 轮/u,
    )
    expect(state.appendSessionEvents).not.toHaveBeenCalled()
    expect(state.events).toHaveLength(1)
    expect(state.appended).toEqual([])
  })

  it('预算内的对照臂：提交计划成功并播种 plan/todo/mode 与长任务 unit/progress 事件', async () => {
    const state = statefulDb()
    const gateway = gatewayWith(state.db)
    const plan = '# 多章节拆解计划\n- [ ] 第一章\n- [ ] 第二章'

    const handle = await gateway.callTool(
      'exit_plan_mode',
      { plan },
      token({
        sessionId: SESSION,
        agentRunId: 'run-ok',
        unitTracking: true,
        longTaskMaxTurns: 2,
        longTaskUnitChars: 4000,
        longTaskProgressMode: 'unit',
      }),
    )
    const outcome = await handle.wait()
    expect(outcome.status).toBe('succeeded')
    expect(outcome.content).toBe('计划已提交评审：多章节拆解计划')
    expect(state.appended.slice(0, 3)).toEqual(['plan/set', 'todo/write', 'plan/mode'])
    expect(state.appended.filter((kind) => kind === 'unit')).toHaveLength(2)
    expect(state.appended.filter((kind) => kind === 'progress')).toHaveLength(1)
  })
})
