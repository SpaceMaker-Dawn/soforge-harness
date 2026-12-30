import { describe, expect, test } from 'vitest'
import {
  SESSION_EVENT_KINDS,
  SESSION_EVENT_MAX_BYTES,
  SESSION_EVENT_TRIM_KINDS,
  foldSessionEvents,
  planMessageFromProjection,
  planTitleOfBody,
  projectSession,
  sessionEventReject,
  sessionPlanPhaseOf,
  sessionProjectionMessages,
  sessionTurnRoleOf,
  todoMessageFromProjection,
  type SessionEventRecord,
} from '@desktop/shared/workspace'

/**
 * 1093 I-01（D-07=A / D-14=B）折叠层的纯函数判据（AC-45 / AC-46 / AC-47 的领域半段）。
 *
 * 这里只碰 `packages/harness-domain/src/session-projection.ts`：不落库、不碰 SQLite，
 * 存储面与跨进程续跑在 `host/tests/main/session-events-db.test.ts`，宿主读通道同文件。
 *
 * IX-01（第七轮改判）在本层的三条可断言形状：
 * 1. 无跨卡计数恒等——只断言**单卡** `n <= m` 与 `done` 由 `steps`/`items` 现算；
 * 2. `derivedFromSeq` 是该卡最后一次被事件触达的 `seq`（同一次折叠共享组合层 `watermark`）；
 * 3. 同一 `runId` 追加事件后重放：总数不减、终态不回退、完成数不倒退（刷新不跳位）。
 */

function event(seq: number, kind: string, payload: Record<string, unknown> = {}): SessionEventRecord {
  return { seq, kind, payload, createdAt: `2026-12-07T00:00:${String(seq).padStart(2, '0')}Z` }
}

const planSet = (seq: number, runId: string, steps: { key: string; title?: string }[]) =>
  event(seq, 'plan/set', { runId, title: `计划 ${runId}`, steps })

describe('1093 I-01 事件折叠：确定性与未知态', () => {
  test('无事件 = 三投影皆未知态，而非空计划（AC-47）', () => {
    const projection = projectSession([])
    expect(projection.watermark).toBe(0)
    expect(projection.plan.known).toBe(false)
    expect(projection.goal.known).toBe(false)
    expect(projection.todo.known).toBe(false)
    expect(projection.plan.total).toBe(0)
    expect(projection.todo.items).toEqual([])
    // 未知态不产出卡片：界面据此走「本会话未记录」支，不伪造骨架
    expect(sessionProjectionMessages(projection, { sessionId: 's1', time: '10:00' })).toEqual([])
    expect(planMessageFromProjection(projection, { sessionId: 's1', time: '10:00' })).toBeNull()
    expect(todoMessageFromProjection(projection, { sessionId: 's1', time: '10:00' })).toBeNull()
  })

  test('同一事件序列两次折叠全等；乱序输入排序后与升序输入结果相同（R-10 / P-10）', () => {
    const ordered = [
      planSet(1, 'run-a', [{ key: 's1', title: '步骤一' }, { key: 's2' }]),
      event(2, 'plan/step', { key: 's1', status: 'running' }),
      event(3, 'plan/step', { key: 's1', status: 'succeeded' }),
      event(4, 'goal/set', { objective: '目标', phase: 'active' }),
      event(5, 'todo/write', { todos: [{ key: 't1', title: '清单一', done: true }, { key: 't2', done: false }] }),
      event(6, 'plan/mode', { active: true }),
    ]
    const once = foldSessionEvents(ordered)
    expect(foldSessionEvents(ordered)).toEqual(once)
    const shuffled = [...ordered].reverse()
    expect(foldSessionEvents(shuffled)).toEqual(once)
    expect(once.watermark).toBe(6)
    expect(once.plan).toMatchObject({ known: true, runId: 'run-a', total: 2, done: 1, planning: true })
    expect(once.todo.done).toBe(1)
    expect(once.todo.total).toBe(2)
    // 目标相位随清单卡返回（FE-10 同卡），且与独立目标卡同源同值
    expect(once.todo.goal.phase).toBe('active')
    expect(once.goal.phase).toBe('active')
  })

  test('重放幂等：同 seq 重复投递只算一次', () => {
    const base = [planSet(1, 'run-b', [{ key: 's1' }]), event(2, 'plan/step', { key: 's1', status: 'failed' })]
    const replayed = foldSessionEvents([...base, ...base.map((item) => ({ ...item }))])
    expect(replayed).toEqual(foldSessionEvents(base))
    expect(replayed.plan.steps[0]).toMatchObject({ key: 's1', status: 'failed' })
    expect(replayed.watermark).toBe(2)
  })

  test('脏事件不炸读路径：未知 kind 只前进水位，脏字段按字段丢弃', () => {
    const clean = foldSessionEvents([planSet(1, 'run-c', [{ key: 's1' }])])
    const dirty = foldSessionEvents([
      planSet(1, 'run-c', [{ key: 's1' }]),
      event(2, 'tool/call', { any: 'shape' }),
      event(3, 'plan/step', { status: 'succeeded' }),
      event(4, 'goal/set', { phase: 'not-a-phase' }),
    ])
    expect(dirty.plan).toEqual(clean.plan)
    expect(dirty.watermark).toBe(4)
    // 词表内的 `goal/set` 已把该面触达 → 已知但无相位（区别于「本会话未记录」的未知态）；
    // 脏的只有 `phase` 一个字段，故只丢该字段，不把整条事件抹掉、也不伪造相位。
    expect(dirty.goal).toEqual({ known: true, objective: '', phase: null, derivedFromSeq: 4 })
  })
})

describe('1093 I-01 事件折叠：IX-01 单调性与单卡自洽', () => {
  test('同一 runId 重发骨架只追加：总数不减、终态不回退、完成数不倒退', () => {
    const first = foldSessionEvents([
      planSet(1, 'run-d', [{ key: 's1', title: '步骤一' }, { key: 's2', title: '步骤二' }]),
      event(2, 'plan/step', { key: 's2', status: 'succeeded' }),
    ])
    expect(first.plan).toMatchObject({ total: 2, done: 1 })
    const after = foldSessionEvents([
      planSet(1, 'run-d', [{ key: 's1', title: '步骤一' }, { key: 's2', title: '步骤二' }]),
      event(2, 'plan/step', { key: 's2', status: 'succeeded' }),
      planSet(3, 'run-d', [{ key: 's1', title: '' }, { key: 's3', title: '步骤三' }]),
    ])
    expect(after.plan.total).toBeGreaterThanOrEqual(first.plan.total)
    expect(after.plan.done).toBeGreaterThanOrEqual(first.plan.done)
    expect(after.plan.steps.find((step) => step.key === 's2')?.status).toBe('succeeded')
    expect(after.plan.steps.find((step) => step.key === 's1')?.title).toBe('步骤一')
    expect(after.plan.derivedFromSeq).toBe(3)
    // 单卡 n/m 自洽（done 由 steps 现算）
    expect(after.plan.done).toBe(after.plan.steps.filter((step) => step.status === 'succeeded').length)
    expect(after.plan.done).toBeLessThanOrEqual(after.plan.total)
  })

  test('终态步骤不被后续事件改回非终态；计划外冒出的步骤计入总数', () => {
    const projection = foldSessionEvents([
      planSet(1, 'run-e', [{ key: 's1' }]),
      event(2, 'plan/step', { key: 's1', status: 'skipped' }),
      event(3, 'plan/step', { key: 's1', status: 'running' }),
      event(4, 'plan/step', { key: 'extra', title: '计划外', status: 'succeeded' }),
    ])
    expect(projection.plan.steps.find((step) => step.key === 's1')?.status).toBe('skipped')
    expect(projection.plan.total).toBe(2)
    expect(projection.plan.done).toBe(1)
    expect(projection.plan.steps.some((step) => step.key === 'extra')).toBe(true)
  })

  test('清单按最后一次 todo/write 整表覆盖；条目 key 去重', () => {
    const projection = foldSessionEvents([
      event(1, 'todo/write', { todos: [{ key: 't1', done: true }, { key: 't2', done: false }] }),
      event(2, 'todo/write', { todos: [{ key: 't9', done: false }, { key: 't9', done: true }] }),
    ])
    expect(projection.todo.items).toEqual([{ key: 't9', title: '', done: false }])
    expect(projection.todo.total).toBe(1)
    expect(projection.todo.done).toBe(0)
  })

  test('卡片 id 稳定（同会话恒一枚），刷新不新建卡片', () => {
    const context = { sessionId: 'sess-1', time: '10:30' }
    const first = sessionProjectionMessages(foldSessionEvents([planSet(1, 'run-f', [{ key: 's1' }])]), context)
    const later = sessionProjectionMessages(
      foldSessionEvents([planSet(1, 'run-f', [{ key: 's1' }]), event(2, 'plan/step', { key: 's1', status: 'succeeded' })]),
      context,
    )
    expect(first.map((item) => item.id)).toEqual(['plan-sess-1'])
    expect(later.map((item) => item.id)).toEqual(['plan-sess-1'])
    expect((later[0] as { done: number }).done).toBe(1)
  })

  test('清单卡片携带目标相位（FE-10 同卡展示）', () => {
    const messages = sessionProjectionMessages(
      foldSessionEvents([
        event(1, 'goal/set', { objective: '目标', phase: 'blocked' }),
        event(2, 'todo/write', { todos: [{ key: 't1', title: '清单一', done: true }] }),
      ]),
      { sessionId: 'sess-2', time: '11:00' },
    )
    expect(messages.map((item) => item.kind)).toEqual(['todo'])
    const card = messages[0] as { goalPhase: string | null; done: number; total: number; derivedFromSeq: number }
    expect(card.goalPhase).toBe('blocked')
    expect({ done: card.done, total: card.total }).toEqual({ done: 1, total: 1 })
    expect(card.derivedFromSeq).toBe(2)
  })

  test('goal/set 晚于 todo/write 时也触达清单卡：折叠上界跟着走（IX-01 第 1 条 / 评审应修#5）', () => {
    const todoOnly = foldSessionEvents([event(1, 'todo/write', { todos: [{ key: 't1', done: false }] })])
    const goalLater = foldSessionEvents([
      event(1, 'todo/write', { todos: [{ key: 't1', done: false }] }),
      event(2, 'goal/set', { objective: '目标', phase: 'active' }),
    ])
    // 清单卡展示目标相位（FE-10 同卡）⇒ 后到的相位事件改变了卡面，上界必须前进，
    // 否则消费方按 `derivedFromSeq` 判「这张卡没变」就会漏刷新。
    expect(todoOnly.todo.derivedFromSeq).toBe(1)
    expect(goalLater.todo.derivedFromSeq).toBe(2)
    expect(goalLater.todo.goal.phase).toBe('active')
    expect(goalLater.watermark).toBe(2)
    // 卡片投影同步跟上（不是只修投影、卡片仍带旧上界）
    const card = todoMessageFromProjection(goalLater, { sessionId: 'sess-3', time: '12:00' })
    expect(card?.derivedFromSeq).toBe(2)
    expect(card?.goalPhase).toBe('active')
    // 未知态不给上界：只有目标事件、没有清单事件时这张卡并不存在，不能标成「已触达」
    expect(foldSessionEvents([event(7, 'goal/set', { phase: 'active' })]).todo).toMatchObject({
      known: false,
      derivedFromSeq: 0,
    })
  })
})

describe('1093 I-05 计划正文与三相位', () => {
  test('plan/set 折叠正文并从首行派生标题；空正文清除正文与标题', () => {
    const first = foldSessionEvents([
      event(1, 'plan/set', {
        runId: 'run-g',
        body: '# 海报计划\n\n- [ ] 收集参考\n- [x] 定色调',
        title: '载荷标题优先',
      }),
      event(2, 'plan/set', { runId: 'run-g', body: '# 正文标题\n\n新正文' }),
    ])
    expect(first.plan.title).toBe('正文标题')
    expect(first.plan.body).toBe('# 正文标题\n\n新正文')
    expect(planTitleOfBody(first.plan.body)).toBe('正文标题')

    const cleared = foldSessionEvents([
      event(1, 'plan/set', { runId: 'run-g', body: '# 旧标题\n旧正文' }),
      event(2, 'plan/set', { runId: 'run-g', body: '' }),
    ])
    expect(cleared.plan.body).toBe('')
    expect(cleared.plan.title).toBe('')
  })

  test('plan/mode 三相位：规划中 → 待评审 → 已批准；旧 active 载荷仍可用', () => {
    const enter = foldSessionEvents([event(1, 'plan/mode', { active: true, review: 'none' })])
    expect(sessionPlanPhaseOf(enter.plan)).toBe('planning')
    expect(enter.plan.planning).toBe(true)
    expect(enter.plan.review).toBe('none')

    const pending = foldSessionEvents([
      event(1, 'plan/mode', { active: true, review: 'none' }),
      event(2, 'plan/mode', { review: 'pending' }),
    ])
    expect(sessionPlanPhaseOf(pending.plan)).toBe('review')
    expect(pending.plan.planning).toBe(false)
    expect(pending.plan.review).toBe('pending')

    const approved = foldSessionEvents([
      event(1, 'plan/mode', { review: 'pending' }),
      event(2, 'plan/mode', { active: false, review: 'approved' }),
    ])
    expect(sessionPlanPhaseOf(approved.plan)).toBe('locked')
    expect(approved.plan.planning).toBe(false)
    expect(approved.plan.review).toBe('approved')

    // 旧载荷 `{active:false}`：结束规划并清评审（相位落到 locked，不是 review）。
    const legacyExit = foldSessionEvents([
      event(1, 'plan/mode', { review: 'pending' }),
      event(2, 'plan/mode', { active: false }),
    ])
    expect(legacyExit.plan.review).toBe('none')
    expect(sessionPlanPhaseOf(legacyExit.plan)).toBe('locked')
    expect(sessionPlanPhaseOf(unknownPlanOf())).toBeNull()
  })

  test('重复的评审事件幂等：同一状态重复投递不改变投影', () => {
    const base = [
      event(1, 'plan/set', { runId: 'run-h', body: '# 计划\n正文' }),
      event(2, 'plan/mode', { review: 'pending' }),
      event(3, 'todo/write', { todos: [{ key: 'item-1', title: 'A', done: false }] }),
    ]
    const once = foldSessionEvents(base)
    const replayed = foldSessionEvents([...base, ...base])
    expect(replayed).toEqual(once)
    expect(replayed.plan.review).toBe('pending')
    expect(replayed.plan.body).toBe('# 计划\n正文')
    // 同状态的另一条 plan/mode 也不把评审踢回规划中。
    const repeated = foldSessionEvents([
      ...base,
      event(4, 'plan/mode', { review: 'pending' }),
      event(5, 'plan/mode', { active: true, review: 'none' }),
    ])
    expect(repeated.plan.planning).toBe(true)
    expect(repeated.plan.review).toBe('none')
  })

  test('乱序输入按 seq 排序后与升序折叠全等（含正文/评审）', () => {
    const ordered = [
      event(1, 'plan/set', { runId: 'run-i', body: '# 计划' }),
      event(2, 'plan/mode', { review: 'pending' }),
      event(3, 'todo/write', { todos: [{ key: 'item-1', title: 'A', done: true }] }),
    ]
    expect(foldSessionEvents([...ordered].reverse())).toEqual(foldSessionEvents(ordered))
  })

  test('计划卡与清单卡同源于一次折叠，计划卡携带 body/review/phase', () => {
    const projection = foldSessionEvents([
      event(1, 'plan/set', { runId: 'run-j', body: '# 计划标题\n- [ ] A' }),
      event(2, 'plan/mode', { review: 'pending' }),
      event(3, 'todo/write', { todos: [{ key: 'item-1', title: 'A', done: false }] }),
    ])
    const messages = sessionProjectionMessages(projection, { sessionId: 'sess-4', time: '12:30' })
    expect(messages.map((item) => item.kind)).toEqual(['plan', 'todo'])
    const plan = messages[0]
    expect(plan).toMatchObject({
      kind: 'plan',
      title: '计划标题',
      body: '# 计划标题\n- [ ] A',
      review: 'pending',
      phase: 'review',
      planning: false,
    })
    expect(projection.watermark).toBe(3)
  })

  test('没有事件时不渲染两张卡（未知态不伪造）', () => {
    const projection = projectSession([])
    expect(sessionPlanPhaseOf(projection.plan)).toBeNull()
    expect(sessionProjectionMessages(projection, { sessionId: 'sess-5', time: '13:00' })).toEqual([])
  })
})

function unknownPlanOf() {
  return projectSession([]).plan
}

describe('1093 I-06 会话锁事件：agent/select 折叠与重放', () => {
  const select = (seq: number, agentPresetId: unknown) => event(seq, 'agent/select', { agentPresetId })

  test('SESSION_EVENT_KINDS 收编 agent/select；写入校验仍把未知 kind 交给后续批次', () => {
    expect(SESSION_EVENT_KINDS).toContain('agent/select')
    expect(sessionEventReject({ kind: 'agent/select', payload: { agentPresetId: 'agent-character' } })).toBeNull()
  })

  test('首值权威：异值事件被忽略；同值只推进 derivedFromSeq', () => {
    const first = foldSessionEvents([select(1, 'agent-character'), select(2, 'agent-ecommerce')])
    expect(first.selection).toEqual({ known: true, agentPresetId: 'agent-character', derivedFromSeq: 1 })

    const sameValue = foldSessionEvents([select(1, 'agent-character'), select(5, 'agent-character')])
    expect(sameValue.selection).toEqual({ known: true, agentPresetId: 'agent-character', derivedFromSeq: 5 })
    expect(sameValue.watermark).toBe(5)
  })

  test('重放与乱序：同 seq 重复投递、逆序输入都折叠成同一投影', () => {
    const base = [select(1, 'agent-scene'), select(2, 'agent-character'), select(3, 'agent-scene')]
    const once = foldSessionEvents(base)
    expect(foldSessionEvents([...base].reverse())).toEqual(once)
    expect(foldSessionEvents([...base, ...base.map((item) => ({ ...item }))])).toEqual(once)
    expect(once.selection).toEqual({ known: true, agentPresetId: 'agent-scene', derivedFromSeq: 3 })
  })

  test('脏载荷不锁定、不炸读路径：unknown 形态只前进水位', () => {
    for (const dirty of [undefined, null, '', '  ', 42, {}, [{ agentPresetId: 'agent-character' }]]) {
      const projection = foldSessionEvents([select(1, dirty), event(2, 'tool/call', { any: 'shape' })])
      expect(projection.selection, `${String(dirty)} 被当成锁定值`).toEqual({
        known: false,
        agentPresetId: null,
        derivedFromSeq: 0,
      })
      expect(projection.watermark).toBe(2)
    }
  })
})

describe('1093 I-01 事件写入校验（AC-50 的存储入参半段）', () => {
  test('三种非法入参各自给出原因码，合法入参返回 null', () => {
    expect(sessionEventReject({ kind: '   ' })).toBe('kindEmpty')
    expect(sessionEventReject({ kind: 'x'.repeat(65) })).toBe('kindTooLong')
    expect(sessionEventReject({ kind: 'plan/set', payload: [1, 2] as never })).toBe('payloadNotPlainObject')
    expect(sessionEventReject({ kind: 'plan/set', payload: null as never })).toBe('payloadNotPlainObject')
    // 载荷**内部**是数组仍然合法（`plan/set.steps` / `todo/write.todos` 本就是数组）
    expect(sessionEventReject({ kind: 'plan/set', payload: { steps: [{ key: 's1' }] } })).toBeNull()
    expect(sessionEventReject({ kind: 'plan/set', payload: { blob: 'x'.repeat(SESSION_EVENT_MAX_BYTES) } })).toBe(
      'payloadTooLarge',
    )
    expect(sessionEventReject({ kind: 'unknown/batch' })).toBeNull()
    expect(sessionEventReject({ kind: 'plan/step', payload: { key: 's1', status: 'running' } })).toBeNull()
  })
})

/**
 * 1114 I-04（D-03）轮次面的折叠判据：会话事件的唯一权威仍是 `session_events`，
 * 历史前缀由这里的 `turns` 投影重建——所以「等长序列」「空正文丢弃」「未知态不伪造」
 * 必须在折叠层就成立，写侧（宿主 `appendTurnEvent`）与读侧（`agentHistoryOf`）都只在两端加料。
 */
describe('1114 I-04 轮次事件：turn/user／turn/assistant 折叠', () => {
  const turn = (seq: number, kind: 'turn/user' | 'turn/assistant', text: unknown, runId?: unknown) =>
    event(seq, kind, { text, ...(runId === undefined ? {} : { runId }) })

  test('词表收编两枚轮次 kind；kind → 角色单点映射，非轮次 kind 给 null', () => {
    expect(SESSION_EVENT_KINDS).toContain('turn/user')
    expect(SESSION_EVENT_KINDS).toContain('turn/assistant')
    expect(sessionTurnRoleOf('turn/user')).toBe('user')
    expect(sessionTurnRoleOf('turn/assistant')).toBe('assistant')
    for (const other of ['tool/call', 'agent/select', 'turn/other']) {
      expect(sessionTurnRoleOf(other), `${other} 被当成轮次 kind`).toBeNull()
    }
  })

  test('两轮问答给出等长轮次序列：4 条事件 / rounds=2 / 归因 runId 逐条保留', () => {
    const projection = foldSessionEvents([
      turn(1, 'turn/user', '第一问', 'run-a'),
      turn(2, 'turn/assistant', '第一答', 'run-a'),
      turn(3, 'turn/user', '第二问', 'run-b'),
      turn(4, 'turn/assistant', '第二答', 'run-b'),
    ])
    expect(projection.turns.known).toBe(true)
    expect(projection.turns.items.map((item) => item.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(projection.turns.items.map((item) => item.text)).toEqual(['第一问', '第一答', '第二问', '第二答'])
    expect(projection.turns.items.map((item) => item.runId)).toEqual(['run-a', 'run-a', 'run-b', 'run-b'])
    expect(projection.turns).toMatchObject({ rounds: 2, userCount: 2, assistantCount: 2, derivedFromSeq: 4 })
    // rounds 取用户轮数（轮次定义「领取首条输入前打开」），与序列长度是两枚口径
    expect(projection.turns.rounds).toBe(projection.turns.userCount)
    expect(projection.turns.rounds).toBeLessThan(projection.turns.items.length)
  })

  test('乱序与同 seq 重放都折叠成同一序列（与三投影同一条幂等腿）', () => {
    const base = [
      turn(1, 'turn/user', '问一', 'run-a'),
      turn(2, 'turn/assistant', '答一', 'run-a'),
      turn(3, 'turn/user', '问二', 'run-b'),
    ]
    const once = foldSessionEvents(base)
    expect(foldSessionEvents([...base].reverse())).toEqual(once)
    expect(foldSessionEvents([...base, ...base.map((item) => ({ ...item }))])).toEqual(once)
    expect(once.turns.items.map((item) => item.seq)).toEqual([1, 2, 3])
    expect(once.turns).toMatchObject({ rounds: 2, userCount: 2, assistantCount: 1 })
  })

  test('空正文整条丢弃；脏字段按字段降级（缺 runId 记 null，不炸读路径）', () => {
    const projection = foldSessionEvents([
      turn(1, 'turn/user', '   '),
      event(2, 'turn/assistant', {}),
      event(3, 'turn/user', { text: '正文', runId: '  ' }),
      event(4, 'turn/user', { text: 42 }),
    ])
    expect(projection.turns.items).toEqual([{ seq: 3, role: 'user', runId: null, text: '正文' }])
    expect(projection.turns).toMatchObject({ known: true, rounds: 1, userCount: 1, assistantCount: 0, derivedFromSeq: 3 })
    expect(projection.watermark).toBe(4)
  })

  test('助手轮多于用户轮不抬高 rounds（乱序写入不虚报轮次）', () => {
    const projection = foldSessionEvents([
      turn(1, 'turn/assistant', '答零'),
      turn(2, 'turn/assistant', '答一'),
      turn(3, 'turn/user', '问一'),
    ])
    expect(projection.turns).toMatchObject({ rounds: 1, userCount: 1, assistantCount: 2 })
  })

  test('没有轮次事件 = 未知态：历史会话不伪造上下文', () => {
    const projection = projectSession([
      planSet(1, 'run-c', [{ key: 's1' }]),
      event(2, 'tool/call', { tool: 'image.t2i' }),
    ])
    expect(projection.turns).toEqual({
      known: false,
      items: [],
      rounds: 0,
      userCount: 0,
      assistantCount: 0,
      derivedFromSeq: 0,
    })
  })

  test('轮次 kind 不进裁剪面（裁掉等于静默改模型可见上下文）', () => {
    expect(SESSION_EVENT_TRIM_KINDS).toEqual(['tool/call', 'tool/result'])
    expect(SESSION_EVENT_TRIM_KINDS).not.toContain('turn/user')
    expect(SESSION_EVENT_TRIM_KINDS).not.toContain('turn/assistant')
  })
})

/**
 * Agent Long Task 规范：交付单元/进度事件折叠（`unit`／`progress`）。
 * 判据：按稳定 key 追加与更新、终态不回退、done/total 由 units 现算、乱序与重放幂等。
 */
describe('Agent Long Task 事件：unit／progress 折叠', () => {
  const unit = (seq: number, key: unknown, status: unknown, title?: unknown, conclusion?: unknown) =>
    event(seq, 'unit', {
      key,
      status,
      ...(title === undefined ? {} : { title }),
      ...(conclusion === undefined ? {} : { conclusion }),
    })

  test('词表收编两枚 kind；未知态不伪造 units', () => {
    expect(SESSION_EVENT_KINDS).toContain('unit')
    expect(SESSION_EVENT_KINDS).toContain('progress')
    expect(SESSION_EVENT_KINDS).toHaveLength(19)
    expect(projectSession([]).longTask).toEqual({
      known: false,
      units: [],
      total: 0,
      done: 0,
      currentKey: null,
      derivedFromSeq: 0,
    })
  })

  test('按稳定 key 追加/更新：done 由 units 现算，终态不回退', () => {
    const projection = foldSessionEvents([
      unit(1, 'ch-1', 'running', '第一章'),
      unit(2, 'ch-2', 'running', '第二章'),
      unit(3, 'ch-1', 'done'),
      unit(4, 'ch-1', 'running'),
      event(5, 'progress', { currentKey: 'ch-2' }),
    ])
    expect(projection.longTask).toMatchObject({
      known: true,
      total: 2,
      done: 1,
      currentKey: 'ch-2',
      derivedFromSeq: 5,
    })
    expect(projection.longTask.units).toEqual([
      { key: 'ch-1', title: '第一章', status: 'done' },
      { key: 'ch-2', title: '第二章', status: 'running' },
    ])
  })

  test('乱序与重放幂等；脏载荷不炸读路径', () => {
    const base = [
      unit(1, 'ch-1', 'running', '第一章'),
      unit(2, 'ch-1', 'done'),
      event(3, 'progress', { currentKey: 'ch-1' }),
    ]
    const once = foldSessionEvents(base)
    expect(foldSessionEvents([...base].reverse())).toEqual(once)
    expect(foldSessionEvents([...base, ...base.map((item) => ({ ...item }))])).toEqual(once)
    const dirty = foldSessionEvents([
      unit(1, '', 'done'),
      unit(2, 'ch-1', 'not-a-status'),
      event(3, 'progress', { currentKey: 42 }),
    ])
    expect(dirty.longTask.units).toEqual([{ key: 'ch-1', title: '', status: 'running' }])
    expect(dirty.longTask.currentKey).toBe('ch-1')
  })

  test('conclusion 只增不丢：非空写入/更新，缺键与空白保留旧值，不写 undefined 键', () => {
    const projection = foldSessionEvents([
      unit(1, 'ch-1', 'running', '第一章', '开始写作'),
      unit(2, 'ch-1', 'done', '第一章'), // 缺键保留旧值
      unit(3, 'ch-1', 'done', '第一章', '  第一章完成  '), // 非空更新且 trim
      unit(4, 'ch-2', 'pending', '第二章', ''), // 空串视为未提供
      unit(5, 'ch-2', 'pending', '第二章', '未开始'), // 后写非空覆盖
      unit(6, 'ch-2', 'pending', '第二章', '   '), // 纯空白保留旧值
    ])
    expect(projection.longTask.units).toEqual([
      { key: 'ch-1', title: '第一章', status: 'done', conclusion: '第一章完成' },
      { key: 'ch-2', title: '第二章', status: 'pending', conclusion: '未开始' },
    ])
    expect(Object.hasOwn(projection.longTask.units[0]!, 'conclusion')).toBe(true)

    // 从未提供的单元不得出现 conclusion: undefined 或空键
    const bare = foldSessionEvents([unit(1, 'ch-1', 'running', '第一章', '')])
    expect(bare.longTask.units).toEqual([{ key: 'ch-1', title: '第一章', status: 'running' }])
    expect(Object.hasOwn(bare.longTask.units[0]!, 'conclusion')).toBe(false)
  })

  test('含 conclusion 的乱序与重放幂等；终态不回退且脏 conclusion 不炸读', () => {
    const base = [
      unit(1, 'ch-1', 'running', '第一章', '初稿'),
      unit(2, 'ch-1', 'done', '第一章', '正式完成'),
      unit(3, 'ch-1', 'running', '第一章'), // 终态不回退，缺失结论保留
      unit(4, 'ch-2', 'done', '第二章', '已跳过'),
    ]
    const once = foldSessionEvents(base)
    expect(once.longTask.units).toEqual([
      { key: 'ch-1', title: '第一章', status: 'done', conclusion: '正式完成' },
      { key: 'ch-2', title: '第二章', status: 'done', conclusion: '已跳过' },
    ])
    expect(foldSessionEvents([...base].reverse())).toEqual(once)
    expect(foldSessionEvents([...base, ...base.map((item) => ({ ...item }))])).toEqual(once)

    const dirty = foldSessionEvents([
      unit(1, 'ch-1', 'done', '第一章', 42),
      unit(2, 'ch-1', 'running', '第一章', { text: 'nope' }),
      unit(3, 'ch-2', 'done', '第二章', '有效结论'),
    ])
    expect(dirty.longTask.units).toEqual([
      { key: 'ch-1', title: '第一章', status: 'done' },
      { key: 'ch-2', title: '第二章', status: 'done', conclusion: '有效结论' },
    ])
    expect(Object.hasOwn(dirty.longTask.units[0]!, 'conclusion')).toBe(false)
  })
})

describe('1134 循环与压缩事件：loop／context 折叠', () => {
  test('loop/state 推进状态；loop/verify 记验证器与终止原因；未知态不伪造', () => {
    expect(SESSION_EVENT_KINDS).toHaveLength(19)
    expect(SESSION_EVENT_KINDS).toEqual(expect.arrayContaining([
      'loop/state',
      'loop/verify',
      'compaction_starting',
      'compaction_complete',
      'tool/visible',
    ]))
    const empty = projectSession([])
    expect(empty.loop).toEqual({
      known: false,
      state: null,
      runId: null,
      turn: 0,
      maxTurns: 0,
      verifierId: null,
      terminationReason: null,
      derivedFromSeq: 0,
    })
    expect(empty.context).toEqual({
      known: false,
      compactions: 0,
      pending: false,
      lastCompaction: null,
      derivedFromSeq: 0,
    })

    const projection = foldSessionEvents([
      event(1, 'loop/state', { runId: 'run-1', state: 'thinking', turn: 1, maxTurns: 8 }),
      event(2, 'loop/state', { runId: 'run-1', state: 'verifying', turn: 2, maxTurns: 8 }),
      event(3, 'loop/verify', { runId: 'run-1', turn: 2, verifierId: 'default-no-tool-call', passed: true, terminationReason: 'verified' }),
      event(4, 'loop/state', { runId: 'run-1', state: 'settled', turn: 2, maxTurns: 8 }),
    ])
    expect(projection.loop).toEqual({
      known: true,
      state: 'settled',
      runId: 'run-1',
      turn: 2,
      maxTurns: 8,
      verifierId: 'default-no-tool-call',
      terminationReason: 'verified',
      derivedFromSeq: 4,
    })

    const dirty = foldSessionEvents([
      event(1, 'loop/state', { state: 'bogus' }),
      event(2, 'loop/verify', { verifierId: '', passed: true }),
      event(3, 'loop/verify', { verifierId: 'v', passed: 'yes' }),
    ])
    expect(dirty.loop.known).toBe(false)
  })

  test('compaction_starting／compaction_complete 成对折叠：失败不计数、保留上次成功读数', () => {
    const projection = foldSessionEvents([
      event(1, 'compaction_starting', {}),
      event(2, 'compaction_complete', { ok: true, dropped: 3, tokensBefore: 1200, tokensAfter: 900 }),
      event(3, 'compaction_starting', {}),
      event(4, 'compaction_complete', { ok: false }),
    ])
    expect(projection.context).toEqual({
      known: true,
      compactions: 1,
      pending: false,
      lastCompaction: { dropped: 3, tokensBefore: 1200, tokensAfter: 900 },
      derivedFromSeq: 4,
    })
    const pending = foldSessionEvents([event(1, 'compaction_starting', {})])
    expect(pending.context.pending).toBe(true)
  })

  test('loop／context 折叠乱序与同 seq 重放幂等', () => {
    const ordered = [
      event(1, 'loop/state', { runId: 'run-1', state: 'thinking', turn: 1, maxTurns: 4 }),
      event(2, 'loop/verify', { runId: 'run-1', turn: 2, verifierId: 'v-1', passed: true, terminationReason: 'verified' }),
      event(3, 'compaction_starting', { runId: 'run-1', turn: 1 }),
      event(4, 'compaction_complete', { runId: 'run-1', ok: true, dropped: 1, tokensBefore: 900, tokensAfter: 600 }),
    ]
    const expected = foldSessionEvents(ordered)
    const shuffled = foldSessionEvents([
      ordered[2]!,
      ordered[0]!,
      ordered[3]!,
      ordered[2]!,
      ordered[1]!,
      event(2, 'loop/verify', { runId: 'run-1', turn: 2, verifierId: 'v-1', passed: true, terminationReason: 'verified' }),
    ])
    expect(shuffled).toEqual(expected)
    expect(shuffled.loop.terminationReason).toBe('verified')
    expect(shuffled.context.compactions).toBe(1)
  })
})

describe('1136 按阶段工具暴露事件：tool/visible 折叠', () => {
  test('词表收编 tool/visible；空投影为未知态；不可裁剪', () => {
    expect(SESSION_EVENT_KINDS).toHaveLength(19)
    expect(SESSION_EVENT_KINDS).toContain('tool/visible')
    expect(SESSION_EVENT_TRIM_KINDS).toEqual(['tool/call', 'tool/result'])
    expect(projectSession([]).toolVisible).toEqual({
      known: false,
      runId: null,
      phase: null,
      tools: [],
      derivedFromSeq: 0,
    })
  })

  test('折叠 tools 去空去重保序；阶段与 runId 取最近有效值；乱序与重放幂等', () => {
    const ordered = [
      event(1, 'tool/visible', {
        runId: 'run-1',
        phase: 'executing',
        tools: ['skill_load', 'enter_plan'],
        removed: ['image.t2i'],
      }),
      event(2, 'tool/visible', {
        runId: 'run-1',
        phase: 'planning',
        tools: ['skill_load', ' exit_plan_mode ', 'skill_load', ''],
        added: ['exit_plan_mode'],
        removed: ['enter_plan'],
      }),
    ]
    const expected = foldSessionEvents(ordered)
    expect(expected.toolVisible).toEqual({
      known: true,
      runId: 'run-1',
      phase: 'planning',
      tools: ['skill_load', 'exit_plan_mode'],
      derivedFromSeq: 2,
    })
    expect(foldSessionEvents([ordered[1]!, ordered[0]!, ordered[1]!])).toEqual(expected)
  })

  test('脏载荷忽略但水位照常前进', () => {
    const projection = foldSessionEvents([
      event(1, 'tool/visible', { runId: 'run-1', phase: 'thinking', tools: ['skill_load'] }),
      event(2, 'tool/visible', { runId: 'run-1', phase: 'executing', tools: 'skill_load' }),
      event(3, 'tool/visible', { runId: 'run-1', phase: 'verifying', tools: ['skill_load'] }),
    ])
    expect(projection.watermark).toBe(3)
    expect(projection.toolVisible).toEqual({
      known: true,
      runId: 'run-1',
      phase: 'verifying',
      tools: ['skill_load'],
      derivedFromSeq: 3,
    })
  })
})
