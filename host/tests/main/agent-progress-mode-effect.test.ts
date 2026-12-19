import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

import { createAgentGateway } from '@host/main/harness-agent-host'
import { projectSession, type SessionEventInput, type SessionEventRecord } from '@soforge/harness-domain'

/**
 * 1131 R-05／R-03（宿主侧，本棒自有件）：`progressMode` 必须在调用边界真生效，且长任务运行提交
 * 计划后不再被「待评审只读」挡住写盘。
 *
 * 两腿各配对照臂（无对照即恒绿）：
 * - 事件腿：`longTaskProgressMode === 'off'` ⇒ `report_unit` 与 `exit_plan_mode` 播种**零** `unit`／
 *   `progress` 事件、回执点名已降级（不报 `done/total` 假数）；档位为 `unit` 与「存量 token 缺档位键」
 *   两臂都照写事件，证明扫描面不是空转。
 * - 相位腿：`enter_plan`→`exit_plan_mode` 后相位为待评审；带 `unitTracking` 的运行写盘不再被改写成
 *   `deny`（一次长任务运行要能跑完单元的必要条件），未声明 longTask 的运行与仍在规划中的运行一律仍
 *   `deny`（红线 R-07 不扩大也不缩小）。
 */

const USER = 'user-1'
const SESSION = 'session-progress-mode'
const PLAN = '# 长跑计划\n\n- [ ] 第一章 初见\n- [x] 第二章 夜行'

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

/** 记录网关交进管道 runtime 的选项（`planReadOnly` 的改写只能在这里现形）。 */
function fakeRuntime() {
  const writeOptions: Array<Record<string, unknown>> = []
  return {
    writeOptions,
    async writeWorkspaceArticle(_args: unknown, options: Record<string, unknown>) {
      writeOptions.push(options)
      return { relPath: 'outputs/articles/ch1.md', bytes: 12 }
    },
  }
}

function gatewayOf(db: unknown, runtime: unknown) {
  return createAgentGateway(
    runtime as never,
    {} as never,
    { currentUserId: () => USER } as never,
    { write: vi.fn() },
    { db, broadcastStep: vi.fn(), broadcastToken: vi.fn() } as never,
  )
}

const token = (extra: Record<string, unknown> = {}) => ({
  signal: new AbortController().signal,
  sessionId: SESSION,
  agentRunId: 'run-progress-mode',
  unitTracking: true,
  ...extra,
})

const progressEvents = (events: readonly SessionEventRecord[]) =>
  events.filter((event) => event.kind === 'unit' || event.kind === 'progress')

describe('progressMode=off 在调用边界生效（事件腿）', () => {
  it('off：exit_plan_mode 不播种 unit/progress 事件，report_unit 零事件且回执点名降级', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db, fakeRuntime())
    const off = token({ longTaskProgressMode: 'off' })

    await (await gateway.callTool('enter_plan', {}, off)).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, off)).wait()
    expect(progressEvents(events)).toEqual([])
    expect(db.projectSession(USER, SESSION).longTask.known).toBe(false)

    const reported = await (await gateway.callTool(
      'report_unit',
      { key: 'item-1', status: 'done' },
      off,
    )).wait()
    expect(reported.status).toBe('succeeded')
    expect(reported.content).toMatch(/progressMode=off|未写.*进度事件/)
    expect(reported.content).not.toMatch(/0\/0|1\/2/)
    expect(progressEvents(events)).toEqual([])
  })

  it('unit：同一条链照写 unit/progress 事件，回执给 done/total（对照臂，防空锁）', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db, fakeRuntime())
    const unit = token({ longTaskProgressMode: 'unit' })

    await (await gateway.callTool('enter_plan', {}, unit)).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, unit)).wait()
    expect(progressEvents(events).length).toBeGreaterThan(0)

    const reported = await (await gateway.callTool(
      'report_unit',
      { key: 'item-1', status: 'done' },
      unit,
    )).wait()
    expect(reported.content).toMatch(/2\/2/)
    expect(db.projectSession(USER, SESSION).longTask).toMatchObject({ known: true, total: 2, done: 2 })
  })

  it('存量 token 缺档位键＝按现行语义写事件（off 只在显式声明时生效，不静默降级）', async () => {
    const { db, events } = fakeDb()
    const gateway = gatewayOf(db, fakeRuntime())
    await (await gateway.callTool('enter_plan', {}, token())).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, token())).wait()
    expect(progressEvents(events).length).toBeGreaterThan(0)
  })
})

describe('长任务运行提交计划后仍能落盘（相位腿，R-07 不扩大）', () => {
  // 假 runtime 不复刻策略管道：判据取「网关交进管道的选项」——`planReadOnly` 的改写只在那里现形。
  it('待评审 + unitTracking：write_article 的选项不再带 deny 覆盖（一次运行能跑完单元的必要条件）', async () => {
    const { db } = fakeDb()
    const runtime = fakeRuntime()
    const gateway = gatewayOf(db, runtime)
    const longTask = token({ longTaskProgressMode: 'unit' })
    await (await gateway.callTool('enter_plan', {}, longTask)).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, longTask)).wait()

    await expect((await gateway.callTool(
      'write_article',
      { title: '第一章', content: '正文' },
      longTask,
    )).wait()).resolves.toMatchObject({ status: 'succeeded' })
    expect(runtime.writeOptions).toHaveLength(1)
    expect(runtime.writeOptions[0]!.policyOverride).not.toBe('deny')
    expect(runtime.writeOptions[0]!.policyReason).toBeUndefined()
  })

  it('待评审 + 未声明 longTask：选项仍被改写成 deny + 只读成因（放宽只作用在长任务运行上）', async () => {
    const { db } = fakeDb()
    const runtime = fakeRuntime()
    const gateway = gatewayOf(db, runtime)
    const plain = token({ unitTracking: undefined, longTaskProgressMode: undefined })
    await (await gateway.callTool('enter_plan', {}, plain)).wait()
    await (await gateway.callTool('exit_plan_mode', { plan: PLAN }, plain)).wait()

    await (await gateway.callTool('write_article', { title: '第一章', content: '正文' }, plain)).wait()
    expect(runtime.writeOptions.at(-1)).toMatchObject({
      policyOverride: 'deny',
      policyReason: expect.stringMatching(/规划态只读/),
    })
  })

  it('规划中 + unitTracking：选项仍被改写成 deny（提交计划前不得落盘，红线原样保留）', async () => {
    const { db } = fakeDb()
    const runtime = fakeRuntime()
    const gateway = gatewayOf(db, runtime)
    const longTask = token({ longTaskProgressMode: 'unit' })
    await (await gateway.callTool('enter_plan', {}, longTask)).wait()

    await (await gateway.callTool('write_article', { title: '第一章', content: '正文' }, longTask)).wait()
    expect(runtime.writeOptions.at(-1)).toMatchObject({
      policyOverride: 'deny',
      policyReason: expect.stringMatching(/规划态只读/),
    })
  })
})
