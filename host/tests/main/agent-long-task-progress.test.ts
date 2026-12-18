import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

import { createAgentGateway } from '@host/main/harness-agent-host'
import {
  MAX_UNIT_CONCLUSION_CHARS,
  REPORT_LONG_TASK_UNIT_TOOL_ID,
  capabilitySurfaceOf,
  longTaskRulesOf,
  resolveLongTaskPolicy,
} from '@soforge/harness-agent'
import { projectSession, type SessionEventInput, type SessionEventRecord } from '@soforge/harness-domain'

/**
 * Agent Long Task 规范（细化批）：交付单元事件写侧从网关到 `session_events` 的整链取证。
 *
 * 假 DB 只实现两枚方法（`appendSessionEvent(s)` + `projectSession`），用真实
 * `projectSession` 折叠，避免依赖本机 sqlite 能力：
 * - `exit_plan_mode` 提交计划时把清单播种为 `unit` 事件（[x]→done／[ ]→pending）+ `progress` 当前单元；
 * - `report_unit` 更新状态（终态不回退）并经折叠返回 `已回报...done/total`；
 * - 未启用 `unitTracking` 的运行不写单元事件（默认计划写路径逐字不变）；
 * - 非法入参/未启用/未登录均在调用边界拒绝且事件零增长。
 */

const USER = 'user-1'
const SESSION = 'session-long-task'

function fakeDb() {
  const events: SessionEventRecord[] = []
  let seq = 0
  const push = (input: SessionEventInput): number => {
    seq += 1
    events.push({
      seq,
      kind: input.kind,
      payload: input.payload,
      createdAt: new Date(1_700_000_000_000 + seq).toISOString(),
    })
    return seq
  }
  const db = {
    projectSession: (_userId: string, _sessionId: string) => projectSession(events),
    appendSessionEvents: (_userId: string, _sessionId: string, inputs: readonly SessionEventInput[]) =>
      inputs.map((input) => push(input)),
    appendSessionEvent: (_userId: string, _sessionId: string, input: SessionEventInput) => push(input),
  }
  return { db, events }
}

function gatewayOf(db: unknown, currentUser: () => string = () => USER) {
  return createAgentGateway(
    {} as never,
    {} as never,
    { currentUserId: currentUser } as never,
    { write: vi.fn() },
    { db, broadcastStep: vi.fn(), broadcastToken: vi.fn() } as never,
  )
}

const token = (extra: Record<string, unknown> = {}) => ({
  signal: new AbortController().signal,
  sessionId: SESSION,
  agentRunId: 'run-long-task',
  unitTracking: true,
  ...extra,
})

const PLAN = '# 长跑计划\n\n- [ ] 第一章 初见\n- [x] 第二章 夜行\n- [ ] 第三章 归途'

describe('Agent Long Task 进度写侧（report_unit + 计划清单播种）', () => {
  it('exit_plan_mode 提交计划：清单播种为 unit 事件（[x]→done／[ ]→pending）并给 progress 当前单元', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db)
    const entered = await gateway.callTool('enter_plan', {}, token())
    await entered.wait()

    const submitted = await gateway.callTool('exit_plan_mode', { plan: PLAN }, token())
    await expect(submitted.wait()).resolves.toMatchObject({ status: 'succeeded', content: '计划已提交评审：长跑计划' })

    const kinds = events.map((event) => event.kind)
    expect(kinds).toContain('unit')
    expect(kinds).toContain('progress')
    const state = db.projectSession(USER, SESSION).longTask
    expect(state).toMatchObject({ known: true, total: 3, done: 1, currentKey: 'item-1' })
    expect(state.units).toEqual([
      { key: 'item-1', title: '第一章 初见', status: 'pending' },
      { key: 'item-2', title: '第二章 夜行', status: 'done' },
      { key: 'item-3', title: '第三章 归途', status: 'pending' },
    ])
  })

  it('report_unit：running 置当前单元、done 推进已完成数且终态不回退；返回折叠后的 done/total', async () => {
    const { db } = fakeDb()
    const gateway = gatewayOf(db)
    await (await gateway.callTool('enter_plan', {}, token())).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, token())).wait()

    const started = await gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'running' }, token())
    await expect(started.wait()).resolves.toMatchObject({ status: 'succeeded', content: '已回报交付单元 item-1（running）：1/3' })
    expect(db.projectSession(USER, SESSION).longTask.currentKey).toBe('item-1')

    const done = await gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'done' }, token())
    await expect(done.wait()).resolves.toMatchObject({ status: 'succeeded', content: '已回报交付单元 item-1（done）：2/3' })
    expect(db.projectSession(USER, SESSION).longTask).toMatchObject({ total: 3, done: 2, currentKey: null })

    // 终态不回退：对已 done 的单元再报 running 不改状态
    const rolledBack = await gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'running' }, token())
    await rolledBack.wait()
    const state = db.projectSession(USER, SESSION).longTask
    expect(state.units.find((unit) => unit.key === 'item-1')?.status).toBe('done')
    expect(state.done).toBe(2)

    // 新单元可带标题并成为当前单元
    const third = await gateway.callTool(
      REPORT_LONG_TASK_UNIT_TOOL_ID,
      { key: 'item-3', status: 'running', title: '第三章 归途（修订）' },
      token(),
    )
    await third.wait()
    expect(db.projectSession(USER, SESSION).longTask).toMatchObject({ currentKey: 'item-3' })
    expect(db.projectSession(USER, SESSION).longTask.units.find((unit) => unit.key === 'item-3')?.title)
      .toBe('第三章 归途（修订）')
  })

  it('1127 I-06：report_unit 的 conclusion 进 unit 事件 payload；播种腿不造结论、空串不写键、超长在调用边界拒', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db)
    await (await gateway.callTool('enter_plan', {}, token())).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, token())).wait()

    // 播种腿（计划清单）不伪造结论：清单写出的每一枚 unit 事件都无 conclusion 键
    const unitPayloads = () => events.filter((event) => event.kind === 'unit').map((event) => event.payload)
    expect(unitPayloads().every((payload) => !('conclusion' in payload))).toBe(true)

    await (await gateway.callTool(
      REPORT_LONG_TASK_UNIT_TOOL_ID,
      { key: 'item-1', status: 'running', conclusion: '  正文已起稿，留三处待核  ' },
      token(),
    )).wait()
    expect(unitPayloads().at(-1)).toMatchObject({ key: 'item-1', status: 'running', conclusion: '正文已起稿，留三处待核' })
    expect(db.projectSession(USER, SESSION).longTask.units.find((unit) => unit.key === 'item-1')?.conclusion)
      .toBe('正文已起稿，留三处待核')

    // 空串/纯空白在宿主归一为未提供：事件 payload 不写键，既有结论按折叠语义保留
    await (await gateway.callTool(
      REPORT_LONG_TASK_UNIT_TOOL_ID,
      { key: 'item-1', status: 'done', conclusion: '   ' },
      token(),
    )).wait()
    expect('conclusion' in (unitPayloads().at(-1) ?? {})).toBe(false)
    expect(db.projectSession(USER, SESSION).longTask.units.find((unit) => unit.key === 'item-1')?.conclusion)
      .toBe('正文已起稿，留三处待核')

    // 上限只在工具层算一道（≤200）：越界在调用边界拒，事件面零增长
    const beforeOver = events.length
    await expect(
      gateway.callTool(
        REPORT_LONG_TASK_UNIT_TOOL_ID,
        { key: 'item-2', status: 'done', conclusion: '长'.repeat(MAX_UNIT_CONCLUSION_CHARS + 1) },
        token(),
      ),
    ).rejects.toThrow(/report_unit 需要/)
    expect(events).toHaveLength(beforeOver)
  })

  it('未启用 unitTracking 的运行：计划提交不播种单元，report_unit 被拒（旧计划事件谱逐字不变）', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db)
    await (await gateway.callTool('enter_plan', {}, token({ unitTracking: undefined }))).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, token({ unitTracking: undefined }))).wait()
    expect(db.projectSession(USER, SESSION).longTask.known).toBe(false)
    expect(events.some((event) => event.kind === 'unit')).toBe(false)

    const before = events.length
    await expect(
      gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'running' }, token({ unitTracking: undefined })),
    ).rejects.toThrow(/未声明 longTask/)
    expect(events).toHaveLength(before)
  })

  it('非法入参、缺会话、未登录都在调用边界拒绝且事件零增长', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db)
    await (await gateway.callTool('enter_plan', {}, token())).wait()
    const before = events.length

    for (const bad of [
      {},
      { key: '   ', status: 'done' },
      { key: 'item-1', status: 'finished' },
      { key: 'item-1', status: 'done', title: 42 },
      { key: 'k'.repeat(121), status: 'done' },
    ]) {
      await expect(gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, bad, token())).rejects.toThrow(/report_unit 需要/)
    }
    await expect(
      gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'done' }, token({ sessionId: undefined })),
    ).rejects.toThrow(/会话上下文/)
    const anonymous = gatewayOf(db, () => '')
    await expect(
      anonymous.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'done' }, token()),
    ).rejects.toThrow(/未登录/)
    expect(events).toHaveLength(before)
  })
})

describe('Agent Long Task 能力面与规则细化', () => {
  it('report_unit 仅在声明 longTask 时进入能力面；规则文本注入回报纪律', () => {
    const descriptor = {
      presetId: 'agent-x',
      name: '夹具',
      version: '1.0.0',
      capabilities: ['llm.complete'] as const,
      available: true,
      toolWhitelist: [],
    }
    const surfaceOf = (patch: Record<string, unknown> = {}) =>
      capabilitySurfaceOf({ descriptor: { ...descriptor, ...patch } as never, steps: [] }).map((tool) => tool.id)
    expect(surfaceOf()).not.toContain(REPORT_LONG_TASK_UNIT_TOOL_ID)
    expect(surfaceOf({ longTask: {} })).toContain(REPORT_LONG_TASK_UNIT_TOOL_ID)
    expect(surfaceOf({ longTask: {} })).not.toContain('read_workspace')

    const plainRules = longTaskRulesOf(resolveLongTaskPolicy(undefined))
    expect(plainRules).not.toMatch(/report_unit/)
    expect(longTaskRulesOf(resolveLongTaskPolicy(undefined), { unitReporting: true })).toMatch(/report_unit/)
  })
})
