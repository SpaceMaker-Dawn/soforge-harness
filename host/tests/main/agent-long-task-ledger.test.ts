import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

import { createAgentGateway } from '@host/main/harness-agent-host'
import {
  createWorkspaceLongTaskPort,
  longTaskLedgerRelPath,
  type LongTaskLedgerRecord,
} from '@host/main/workspace-long-task'
import { REPORT_LONG_TASK_UNIT_TOOL_ID } from '@soforge/harness-agent'
import type { AgentRunSnapshot } from '@soforge/harness-protocol'
import { projectSession, type SessionEventInput, type SessionEventRecord } from '@soforge/harness-domain'

/**
 * Agent Long Task：进度台账落盘、产物核验、预算预检与续跑自愈的宿主整链取证。
 *
 * 假 DB 带「会话→工作区」绑定与真实事件数组（真 `projectSession` 折叠），台账端口走真临时目录：
 * - 提交计划把清单写进本运行台账（同 key 去重）；
 * - `report_unit(done)` 带 `artifactPath` 时先核验产物存在（缺失拒绝且零写入）；
 * - 提交计划时清单单元数超过 `maxTurns` 在落任何计划/单元事件前拒绝；
 * - 新运行首次持久化按旧台账 + 工作区产物对账：事件面缺失整表恢复、事件面仍在补记产物已完成单元。
 */

const USER = 'user-1'
const SESSION = 'session-ledger'
const WORKSPACE = 'ws-1'

const roots: string[] = []
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function tempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-lt-ledger-'))
  roots.push(dir)
  return dir
}

function fakeHarness(root: string | null) {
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
    sessionWorkspaceId: (userId: string, sessionId: string) =>
      root && userId === USER && sessionId === SESSION ? WORKSPACE : null,
    workspacePath: (userId: string, id: string) => (root && userId === USER && id === WORKSPACE ? root : null),
    projectSession: (_userId: string, _sessionId: string) => projectSession(events),
    appendSessionEvents: (_userId: string, _sessionId: string, inputs: readonly SessionEventInput[]) =>
      inputs.map((input) => push(input)),
    appendSessionEvent: (_userId: string, _sessionId: string, input: SessionEventInput) => push(input),
    listSessionEvents: () => events,
    putAgentRun: () => {},
    putAgentSteps: () => {},
  }
  return { db, events }
}

function gatewayOf(root: string | null) {
  const harness = fakeHarness(root)
  const gateway = createAgentGateway(
    {} as never,
    {} as never,
    { currentUserId: () => USER } as never,
    { write: vi.fn() },
    { db: harness.db, broadcastStep: vi.fn(), broadcastToken: vi.fn() } as never,
  )
  const port = root ? createWorkspaceLongTaskPort(harness.db as never) : null
  const ledgerPath = root ? join(root, ...longTaskLedgerRelPath(SESSION, 'run-long').split('/')) : null
  return { gateway, port, ledgerPath, ...harness }
}

const token = (extra: Record<string, unknown> = {}) => ({
  signal: new AbortController().signal,
  sessionId: SESSION,
  agentRunId: 'run-long',
  unitTracking: true,
  longTaskMaxTurns: 10,
  longTaskUnitChars: 1200,
  ...extra,
})

const PLAN_TWO = '# 两章计划\n\n- [ ] 第一章 初见\n- [ ] 第二章 夜行'
const PLAN_THREE = '# 三章计划\n\n- [ ] 第一章 初见\n- [ ] 第二章 夜行\n- [ ] 第三章 归途'

async function submitPlan(gateway: ReturnType<typeof gatewayOf>['gateway'], plan = PLAN_TWO, extra = {}) {
  await (await gateway.callTool('enter_plan', {}, token(extra))).wait()
  return gateway.callTool('exit_plan_mode', { plan }, token(extra))
}

describe('Agent Long Task 台账与预算预检（宿主）', () => {
  it('提交计划即写本运行台账（清单播种），同 key 去重；report_unit 推进台账并带 artifactPath', async () => {
    const root = tempWorkspace()
    const { gateway, port, ledgerPath, events } = gatewayOf(root)
    await (await submitPlan(gateway)).wait()

    const seeded = port!.read(USER, { sessionId: SESSION, runId: 'run-long' })
    expect(seeded.ok).toBe(true)
    if (!seeded.ok) return
    expect(seeded.ledger).toMatchObject({ version: 1, runId: 'run-long', sessionId: SESSION })
    expect(seeded.ledger?.units).toEqual([
      { key: 'item-1', title: '第一章 初见', status: 'pending' },
      { key: 'item-2', title: '第二章 夜行', status: 'pending' },
    ])
    expect(ledgerPath && JSON.parse(readFileSync(ledgerPath, 'utf8')).units).toHaveLength(2)

    const running = await gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'running' }, token())
    await running.wait()
    expect(port!.read(USER, { sessionId: SESSION, runId: 'run-long' })).toMatchObject({
      ok: true,
      ledger: { units: [{ key: 'item-1', status: 'running', title: '第一章 初见' }, { key: 'item-2', status: 'pending', title: '第二章 夜行' }] },
    })

    // 产物缺失时 done 被拒且事件/台账零变化
    const beforeEvents = events.length
    await expect(
      gateway.callTool(
        REPORT_LONG_TASK_UNIT_TOOL_ID,
        { key: 'item-1', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
        token(),
      ),
    ).rejects.toThrow(/产物文件不存在/)
    expect(events).toHaveLength(beforeEvents)
    expect(port!.read(USER, { sessionId: SESSION, runId: 'run-long' })).toMatchObject({
      ok: true,
      ledger: { units: [{ key: 'item-1', status: 'running' }, { key: 'item-2', status: 'pending' }] },
    })

    mkdirSync(join(root, 'outputs', 'articles'), { recursive: true })
    writeFileSync(join(root, 'outputs', 'articles', 'ch1.md'), '第一章正文', 'utf8')
    const done = await gateway.callTool(
      REPORT_LONG_TASK_UNIT_TOOL_ID,
      { key: 'item-1', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
      token(),
    )
    await expect(done.wait()).resolves.toMatchObject({ status: 'succeeded', content: '已回报交付单元 item-1（done）：1/2' })
    // 重复报同 key（终态不回退）不产生重复条目
    await (await gateway.callTool(REPORT_LONG_TASK_UNIT_TOOL_ID, { key: 'item-1', status: 'running' }, token())).wait()
    const after = port!.read(USER, { sessionId: SESSION, runId: 'run-long' })
    expect(after).toMatchObject({
      ok: true,
      ledger: {
        units: [
          { key: 'item-1', title: '第一章 初见', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
          { key: 'item-2', title: '第二章 夜行', status: 'pending' },
        ],
      },
    })
  })

  it('1127 I-06：conclusion 进 unit 事件与折叠投影，但不进台账 v1 字段闭集（§4 红线）', async () => {
    const root = tempWorkspace()
    const { gateway, port, ledgerPath, db, events } = gatewayOf(root)
    await (await submitPlan(gateway)).wait()

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const reported = await gateway.callTool(
      REPORT_LONG_TASK_UNIT_TOOL_ID,
      { key: 'item-1', status: 'done', conclusion: '第一章正文与配图已交付' },
      token(),
    )
    await expect(reported.wait()).resolves.toMatchObject({ status: 'succeeded' })
    const warned = warn.mock.calls.map((call) => call.join(' ')).join('\n')
    warn.mockRestore()

    // 写入腿：事件 payload 与折叠投影都带结论
    const unitPayloads = events.filter((event) => event.kind === 'unit').map((event) => event.payload)
    expect(unitPayloads.at(-1)).toMatchObject({ key: 'item-1', status: 'done', conclusion: '第一章正文与配图已交付' })
    expect(db.projectSession(USER, SESSION).longTask.units.find((unit) => unit.key === 'item-1')?.conclusion)
      .toBe('第一章正文与配图已交付')

    // 台账只是镜像且 v1 字段闭集：结论既不扩容（逐字段 toEqual 锁），也不把这次镜像写入挤成「未知键」拒绝
    expect(warned, '结论外溢进台账会让 v1 写入被拒').not.toContain('台账写入跳过')
    const read = port!.read(USER, { sessionId: SESSION, runId: 'run-long' })
    expect(read.ok).toBe(true)
    if (!read.ok) return
    expect(read.ledger?.units).toEqual([
      { key: 'item-1', title: '第一章 初见', status: 'done' },
      { key: 'item-2', title: '第二章 夜行', status: 'pending' },
    ])
    expect(readFileSync(ledgerPath!, 'utf8')).not.toContain('conclusion')
  })

  it('提交计划预算预检：清单单元数 > maxTurns 在写任何计划/单元事件前拒绝并给出可读提示；等值通过', async () => {
    const root = tempWorkspace()
    const { gateway, port, events } = gatewayOf(root)
    await (await gateway.callTool('enter_plan', {}, token())).wait()
    const before = events.length
    await expect(
      gateway.callTool('exit_plan_mode', { plan: PLAN_THREE }, token({ longTaskMaxTurns: 2, longTaskUnitChars: 500 })),
    ).rejects.toThrow(/3 个交付单元/)
    expect(events, '预算不足拒绝不得落计划/单元事件').toHaveLength(before)
    expect(port!.read(USER, { sessionId: SESSION, runId: 'run-long' })).toEqual({ ok: true, ledger: null })

    // 边界等值：2 单元 / 2 轮预算通过
    const ok = await gateway.callTool('exit_plan_mode', { plan: PLAN_TWO }, token({ longTaskMaxTurns: 2, longTaskUnitChars: 500 }))
    await expect(ok.wait()).resolves.toMatchObject({ status: 'succeeded' })
    expect(port!.read(USER, { sessionId: SESSION, runId: 'run-long' })).toMatchObject({ ok: true, ledger: { units: [{ key: 'item-1' }, { key: 'item-2' }] } })
  })

  it('续跑自愈（事件面缺失）：按旧台账 + 产物对账恢复 unit/progress 投影并回写台账；再次持久化幂等', async () => {
    const root = tempWorkspace()
    const { gateway, port, db, events } = gatewayOf(root)
    mkdirSync(join(root, 'outputs', 'articles'), { recursive: true })
    writeFileSync(join(root, 'outputs', 'articles', 'ch1.md'), '第一章正文', 'utf8')
    const prior: LongTaskLedgerRecord = {
      version: 1,
      runId: 'run-prev',
      sessionId: SESSION,
      units: [
        { key: 'item-1', title: '第一章 初见', status: 'pending', artifactPath: 'outputs/articles/ch1.md' },
        { key: 'item-2', title: '第二章 夜行', status: 'done', artifactPath: 'outputs/articles/ch2.md' },
      ],
      updatedAt: '2026-12-18T00:00:00.000Z',
    }
    expect(port!.write(USER, prior)).toEqual({ ok: true })
    expect(events).toHaveLength(0)

    const snapshot = {
      agentRunId: 'run-new',
      presetId: 'agent-novelist',
      status: 'running',
      steps: [],
    } as AgentRunSnapshot
    const record = { snapshot, userId: USER, input: { sessionId: SESSION, instruction: '继续写完' } }
    await gateway.persistRun(record)
    const state = db.projectSession(USER, SESSION).longTask
    expect(state).toMatchObject({ known: true, total: 2, done: 1, currentKey: 'item-2' })
    expect(state.units).toEqual([
      { key: 'item-1', title: '第一章 初见', status: 'done' },
      { key: 'item-2', title: '第二章 夜行', status: 'pending' },
    ])
    // 台账已按产物对账回写：产物在→done，产物缺失→pending
    expect(port!.read(USER, { sessionId: SESSION, runId: 'run-prev' })).toMatchObject({
      ok: true,
      ledger: {
        units: [
          { key: 'item-1', status: 'done' },
          { key: 'item-2', status: 'pending' },
        ],
      },
    })

    // 同一运行再次持久化：不再重复追加单元事件（幂等）
    const unitEvents = events.filter((event) => event.kind === 'unit').length
    await gateway.persistRun(record)
    expect(events.filter((event) => event.kind === 'unit').length).toBe(unitEvents)
  })

  it('续跑自愈（事件面仍在）：只补记「产物已在、台账未记完成」的 done 事件，不重复已有单元', async () => {
    const root = tempWorkspace()
    const { gateway, port, events } = gatewayOf(root)
    await (await submitPlan(gateway)).wait()
    // 计划清单播种：item-1/item-2 pending
    mkdirSync(join(root, 'outputs', 'articles'), { recursive: true })
    writeFileSync(join(root, 'outputs', 'articles', 'ch1.md'), '第一章正文', 'utf8')
    const prior = port!.read(USER, { sessionId: SESSION, runId: 'run-long' })
    expect(prior.ok).toBe(true)
    if (!prior.ok || !prior.ledger) return
    // 模拟中断前产物已写、台账未记完成（pending + artifactPath）
    port!.write(USER, {
      ...prior.ledger,
      units: prior.ledger.units.map((unit) =>
        unit.key === 'item-1' ? { ...unit, artifactPath: 'outputs/articles/ch1.md' } : unit,
      ),
    })

    const snapshot = { agentRunId: 'run-next', presetId: 'agent-novelist', status: 'running', steps: [] } as AgentRunSnapshot
    const before = events.length
    await gateway.persistRun({ snapshot, userId: USER, input: { sessionId: SESSION, instruction: '继续' } })
    const addedUnits = events.slice(before).filter((event) => event.kind === 'unit')
    expect(addedUnits).toHaveLength(1)
    expect(addedUnits[0]?.payload).toMatchObject({ key: 'item-1', status: 'done' })
    expect(port!.read(USER, { sessionId: SESSION, runId: 'run-long' }).ok).toBe(true)
  })
})
