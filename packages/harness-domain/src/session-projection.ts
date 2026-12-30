// 1093 I-01（D-07=A / D-14=B）：会话事件与投影——「先记日志、再算状态」的落地面。
//
// 口径（对齐实施方案 I-01 ②/④）：
// - **事件是唯一权威**，落在同库新表 `session_events`（键序即日志序，`(session_id, seq)` 主键）；
//   **投影不落库**——每次从事件折叠，避免出现「第二处定档真值」（同 1090 I-07c 删会话级 `mode` 缓存的理由）。
// - 三投影 = 计划 / 目标 / 清单，对应 DSH 的 `ctx.sessionProjections` seam；无事件时一律 `known: false`
//   的**未知态**（区别于「有计划但计划为空」），界面据此走「本会话未记录」支，不伪造内容（AC-47）。
// - 1093 I-06：会话锁载体迁到事件面，新增 `agent/select` 事件与 `selection` 投影
//   （**首值权威**：同会话第二个不同值被忽略，写门禁见 `./session-lock.ts`）。
// - 1114 I-04：轮次问答迁到事件面，新增 `turn/user`／`turn/assistant` 事件与 `turns` 投影——
//   「模型可见 ⟺ 已记录」要求下一轮的历史只能从这张表重建（装配侧见 `./session-history.ts`）。
// - 折叠是纯函数：**同一事件序列两次折叠全等**、**乱序输入按 `seq` 排序后结果不变**、**重放幂等**
//   （同 `seq` 重复投递只算一次）——这是 R-10 / P-10 的可单测形态。
//
// IX-01（第七轮改判）的不变量**不是**跨卡计数恒等，故本文件不提供任何「两张卡数字相等」的断言：
// 1. 每张卡自带折叠上界 `derivedFromSeq`（= 该卡最后一次被事件触达的 `seq`），同一次折叠共享
//    组合层的 `watermark`，跨卡比较只在同一快照内有意义；
// 2. 单卡 `n/m` 自洽且 `m >= n`（`done` 由 `steps`/`items` 现算，不是独立存的计数器）；
// 3. 刷新单调不跳位：同一 `runId` 的计划骨架只增不减、已达终态的步骤不回退，
//    故同一运行在追加事件后重放，完成数与总数都不会倒退。
//
// `kind` 是封闭词表但**存储面按字符串收**：未知 kind 在折叠时忽略（枚举只增不改义），
// 这样后续批次（`agent/select`、`tool/call`、`tool/result`）往同一张表写事件不会把读路径炸掉。

import {
  WORKSPACE_GOAL_PHASES,
  WORKSPACE_PLAN_REVIEWS,
  WORKSPACE_PLAN_STEP_STATUSES,
  type WorkspaceGoalPhase,
  type WorkspacePlanMessageDoc,
  type WorkspacePlanPhase,
  type WorkspacePlanReview,
  type WorkspacePlanStepDoc,
  type WorkspacePlanStepStatus,
  type WorkspaceTodoItemDoc,
  type WorkspaceTodoMessageDoc,
} from './types/workspace.ts'

/** 单事件载荷序列化上限；超限即拒写（事件是细粒度增量，不需要文档级的 2 MiB 额度） */
export const SESSION_EVENT_MAX_BYTES = 64 * 1024
/** `kind` 长度上限，防脏值把索引撑胖 */
export const SESSION_EVENT_KIND_MAX_CHARS = 64
/**
 * 单会话事件总量上限（评审应修#6/#8 的另一半）：投影面是「读全表折叠」，没有总量上界
 * 就等于给读通道开一条无上界的扫描——折叠本身是 O(n)，两张卡同屏时更明显。
 */
export const SESSION_EVENT_MAX_PER_SESSION = 2000
/** 单次批量写入的行数上界：一批 = 一个事务 = 一次刷盘合并，超界即让调用方分片续写。 */
export const SESSION_EVENT_BATCH_MAX = 200
/**
 * 单批 payload 序列化字节总量上限（1093 I-02 前置三）：1 MiB。
 *
 * 理由：单事件上限 64 KiB × 200 行 = 12.8 MiB，一次事务的 `JSON.stringify` + INSERT 绑定
 * 在没有上限时是「单请求可占用的写放大」；工具事件实测 < 2 KiB，1 MiB ≈ 给 200 行留足
 * 512× 余量，同时把最坏单批压到行数上限的 ~1/12。超限整批拒写（错误可读，见宿主写入面），
 * 不做逐条截断——事件是日志，截断会让投影读到半条事实。
 */
export const SESSION_EVENT_BATCH_MAX_BYTES = 1024 * 1024

/**
 * 可裁剪的事件 kind（1093 I-02 前置一）：只有工具观测事件允许被滚动淘汰。
 *
 * `plan/*`、`goal/set`、`todo/write` 是投影的**状态来源**，裁掉就会让折叠结果回退；
 * `turn/user`／`turn/assistant`（1114 I-04）是模型可见历史的来源，裁掉等于静默改上下文，
 * 按 1114 实施方案 §4 的冻结行「本批不扩」——超限走写侧 fail closed，不淘汰轮次事件。
 * `system/trim` 是裁剪自身的台账，同样不可裁（否则「丢过什么」失去可观测性）。
 */
export const SESSION_EVENT_TRIM_KINDS = ['tool/call', 'tool/result'] as const

/** 裁剪发生时的可观测标记事件（不属于工具观测面，不参与裁剪） */
export const SESSION_EVENT_TRIM_MARKER = 'system/trim'

/**
 * 事件词表：首批 5 类规划面 + 1093 I-02 接入的 2 类工具观测面 + 1 类裁剪台账
 * + 1093 I-03 接入的 `skill/load`（模型自加载技能包的观测面）
 * + 1093 I-06 接入的 `agent/select`（会话锁载体：首值权威）
 * + 1114 I-04 接入的 2 类轮次面（`turn/user`／`turn/assistant`：模型可见历史的唯一载体）。
 * 只增不改义；存储面按字符串收，未知 kind 折叠时忽略。
 */
export const SESSION_EVENT_KINDS = [
  'plan/set',
  'plan/step',
  'plan/mode',
  'goal/set',
  'todo/write',
  'tool/call',
  'tool/result',
  'system/trim',
  'skill/load',
  'agent/select',
  'turn/user',
  'turn/assistant',
  // Agent Long Task 规范（DESIGN-LONG-TASK-SPEC）：交付单元状态与进度快照。
  'unit',
  'progress',
  // 1134 M0 治理底座：循环状态/验证与上下文压缩配对事件。
  'loop/state',
  'loop/verify',
  'compaction_starting',
  'compaction_complete',
  // 1136 W2.2：按阶段工具暴露的可见集变化事件（观测类，非裁剪事件）。
  'tool/visible',
] as const

export type SessionEventKind = (typeof SESSION_EVENT_KINDS)[number]

/** 相位与步态词表与消息面同源（`types/workspace.ts`），此处只留事件侧类型别名。 */
export type SessionGoalPhase = WorkspaceGoalPhase
export type SessionPlanStepStatus = WorkspacePlanStepStatus
export type SessionPlanReview = WorkspacePlanReview
/** 规划三相位（1093 I-05）：`review` 的优先级高于 `planning`，`known` 为假时无相位。 */
export type SessionPlanPhase = WorkspacePlanPhase

export function isSessionEventKind(value: unknown): value is SessionEventKind {
  return typeof value === 'string' && (SESSION_EVENT_KINDS as readonly string[]).includes(value)
}

function isGoalPhase(value: unknown): value is WorkspaceGoalPhase {
  return typeof value === 'string' && (WORKSPACE_GOAL_PHASES as readonly string[]).includes(value)
}

function isStepStatus(value: unknown): value is WorkspacePlanStepStatus {
  return typeof value === 'string' && (WORKSPACE_PLAN_STEP_STATUSES as readonly string[]).includes(value)
}

function isPlanReview(value: unknown): value is SessionPlanReview {
  return typeof value === 'string' && (WORKSPACE_PLAN_REVIEWS as readonly string[]).includes(value)
}

/** 计划正文的首行标题：`# ` 之后非空才算（与 `parsePlanMarkdown` 的判据同源）。 */
export function planTitleOfBody(body: string): string {
  const firstLine = body.split(/\r?\n/, 1)[0] ?? ''
  const match = /^#\s+(\S.*)$/.exec(firstLine.trim())
  return match ? match[1]!.trim() : ''
}

/** 终态步骤不再被后续事件改写（单调性的来源）；`queued`/`running` 仍可推进。 */
function isSettled(status: SessionPlanStepStatus): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'skipped'
}

/** 存储行折叠前的最小形状（列名映射在宿主侧，本文件不认识 SQLite）。 */
export interface SessionEventRecord {
  /** 会话内单调递增的日志序号 */
  seq: number
  /** 事件词表取值，或后续批次新增的未知串（未知即忽略） */
  kind: string
  /** 事件载荷；字段按 kind 各自约定，未知字段忽略 */
  payload: Record<string, unknown>
  /** ISO 8601 文本（列即 `created_at TEXT`） */
  createdAt: string
}

/** 追加事件时的入参形状（`seq` 由存储侧分配，调用方不传）。 */
export interface SessionEventInput {
  kind: string
  payload?: Record<string, unknown>
  createdAt?: string
}

export interface SessionPlanStep {
  key: string
  title: string
  status: SessionPlanStepStatus
}

export interface SessionPlanProjection {
  /** `false` = 本会话没有任何计划事件（未知态，不是空计划） */
  known: boolean
  /** 计划归属的运行标识；载荷未带时为 `null` */
  runId: string | null
  title: string
  /** 规划态：`plan/mode` 的 `active`，缺省 false */
  planning: boolean
  /** 计划正文（完整 Markdown，首行 `# 标题`）；1093 I-05 起随 `plan/set` 折叠 */
  body: string
  /** 评审态：`none` 无评审、`pending` 待评审、`approved` 已批准 */
  review: SessionPlanReview
  steps: SessionPlanStep[]
  /** 步数 m */
  total: number
  /** 成功步数 n，由 `steps` 现算，恒 `n <= m` */
  done: number
  /** 折叠上界：该卡最后一次被触达的事件 `seq` */
  derivedFromSeq: number
}

export interface SessionGoalProjection {
  known: boolean
  objective: string
  phase: SessionGoalPhase | null
  derivedFromSeq: number
}

export interface SessionTodoItem {
  key: string
  title: string
  done: boolean
}

export interface SessionTodoProjection {
  known: boolean
  /** 条目顺序即最后一次 `todo/write` 的数组顺序（FE-10 的「按 seq」由事件序保证） */
  items: SessionTodoItem[]
  total: number
  done: number
  /**
   * 目标相位随清单卡返回（FE-10「清单条目 + 目标相位指示」同卡），
   * 这样协议面只需 `session:projection` 一条投影通道即可渲染两张卡（评审应修#8 合并后）。
   */
  goal: SessionGoalProjection
  /**
   * 折叠上界：该卡最后一次被**触达**的事件 `seq`。清单卡也展示目标相位，故 `goal/set`
   * 同样触达这张卡——上界取清单与目标两面的较大值，否则「先 `todo/write` 再 `goal/set`」
   * 会让卡面变了而上界不动（IX-01 第 1 条）。
   */
  derivedFromSeq: number
}

/**
 * 会话锁投影（1093 I-06）：会话绑定的智能体，**首值权威**。
 *
 * `known: false` = 历史会话或尚未绑定（写门禁据此放行补齐）；一旦 `known`，
 * 后续 `agent/select` 只有同值事件才更新 `derivedFromSeq`，异值忽略（写入口已先拒绝）。
 */
export interface SessionSelectionProjection {
  known: boolean
  agentPresetId: string | null
  derivedFromSeq: number
}

/**
 * 轮次事件的角色面（1114 I-04）：与 kind 一一对应，`turn/user` → `user`、`turn/assistant` → `assistant`。
 * 独立导出是为了让写侧（宿主）与读侧（历史装配）用同一枚词表，不各写各的字面。
 */
export const SESSION_TURN_ROLES = ['user', 'assistant'] as const
export type SessionTurnRole = (typeof SESSION_TURN_ROLES)[number]

/** kind → 角色；非轮次 kind 返回 `null`（写侧也用它做单点映射）。 */
export function sessionTurnRoleOf(kind: string): SessionTurnRole | null {
  if (kind === 'turn/user') return 'user'
  if (kind === 'turn/assistant') return 'assistant'
  return null
}

/**
 * 一条轮次（1114 I-04）：`runId` 是把这轮问答归因到某枚运行的键，也是历史装配
 * 排除「本轮自己」的判据——不能靠「最后一条 user」定位，取消/失败会留下没有回复的轮次。
 */
export interface SessionTurnItem {
  seq: number
  role: SessionTurnRole
  runId: string | null
  text: string
}

/**
 * 轮次投影（1114 I-04）：按 `seq` 升序的问答序列，`known` 为假即本会话没有轮次事件
 * （历史会话/别的客户端写的运行，不伪造上下文）。
 *
 * `rounds` 取**用户轮数**——与 `AGENTS.md` 的轮次定义同源（「一个轮次在领取首条输入前打开」），
 * 助手轮多于用户轮（乱序写入）时不抬高它。
 */
export interface SessionTurnProjection {
  known: boolean
  items: SessionTurnItem[]
  /** 用户轮数（= 打开的轮次数） */
  rounds: number
  userCount: number
  assistantCount: number
  derivedFromSeq: number
}

/** Agent Long Task 交付单元状态闭集（`done`／`skipped`／`failed` 为终态）。 */
export const SESSION_LONG_TASK_UNIT_STATUSES = ['pending', 'running', 'done', 'skipped', 'failed'] as const
export type SessionLongTaskUnitStatus = (typeof SESSION_LONG_TASK_UNIT_STATUSES)[number]

function isLongTaskUnitStatus(value: unknown): value is SessionLongTaskUnitStatus {
  return typeof value === 'string' && (SESSION_LONG_TASK_UNIT_STATUSES as readonly string[]).includes(value)
}

function isTerminalLongTaskStatus(status: SessionLongTaskUnitStatus): boolean {
  return status === 'done' || status === 'skipped' || status === 'failed'
}

export interface SessionLongTaskUnit {
  key: string
  title: string
  status: SessionLongTaskUnitStatus
  /**
   * 该单元的一句话结论（只增可选）：`unit` 事件带非空 `conclusion` 时写入，
   * 后续事件缺键／空串／纯空白时保留旧值；从未提供时不写键（不伪造、不占位）。
   */
  conclusion?: string
}

/**
 * Agent Long Task 进度投影（`unit`／`progress` 折叠结果）。
 *
 * `units` 以稳定 `key` 标识（续跑不按序号错位）；终态单元不回退；
 * `done` 由 `units` 现算（只计 `done`），`currentKey` 只指向最近一次 `running` 的单元。
 */
export interface SessionLongTaskProjection {
  known: boolean
  units: SessionLongTaskUnit[]
  total: number
  done: number
  currentKey: string | null
  derivedFromSeq: number
}

export interface SessionLoopProjection {
  known: boolean
  state: SessionLoopState | null
  runId: string | null
  turn: number
  maxTurns: number
  verifierId: string | null
  terminationReason: SessionLoopTerminationReason | null
  derivedFromSeq: number
}

export interface SessionContextProjection {
  known: boolean
  compactions: number
  pending: boolean
  lastCompaction: { dropped: number; tokensBefore: number; tokensAfter: number } | null
  derivedFromSeq: number
}

/**
 * 1136 W2.2：按阶段工具暴露的阶段闭集（与 `packages/harness-agent/src/hooks.ts` 的
 * `AGENT_PRE_STEP_PHASES` 同值双定义——domain 不反向依赖 agent）。
 */
export const SESSION_TOOL_VISIBLE_PHASES = ['planning', 'executing', 'verifying'] as const
export type SessionToolVisiblePhase = (typeof SESSION_TOOL_VISIBLE_PHASES)[number]

function isSessionToolVisiblePhase(value: unknown): value is SessionToolVisiblePhase {
  return typeof value === 'string' && (SESSION_TOOL_VISIBLE_PHASES as readonly string[]).includes(value)
}

/** 1136：当轮可见工具集投影（`tool/visible` 折叠结果；无事件为未知态）。 */
export interface SessionToolVisibleProjection {
  known: boolean
  runId: string | null
  phase: SessionToolVisiblePhase | null
  tools: string[]
  derivedFromSeq: number
}

export interface SessionProjection {
  plan: SessionPlanProjection
  goal: SessionGoalProjection
  todo: SessionTodoProjection
  /** 1093 I-06：会话锁载体（`agent/select` 折叠结果） */
  selection: SessionSelectionProjection
  /** 1114 I-04：轮次问答载体（`turn/user`／`turn/assistant` 折叠结果） */
  turns: SessionTurnProjection
  /** Agent Long Task：交付单元与进度事实（`unit`／`progress` 折叠结果） */
  longTask: SessionLongTaskProjection
  /** 1134：循环状态与验证事实（`loop/state`／`loop/verify` 折叠结果） */
  loop: SessionLoopProjection
  /** 1134：上下文压缩事实（`compaction_starting`／`compaction_complete` 折叠结果） */
  context: SessionContextProjection
  /** 1136：按阶段工具暴露的当轮可见工具集（`tool/visible` 折叠结果） */
  toolVisible: SessionToolVisibleProjection
  /** 整条流的水位（已折叠的最大 `seq`）；续跑与去重用 */
  watermark: number
}

/** 1134：循环状态闭集（与 `packages/harness-agent/src/loop-state.ts` 同形，domain 不反向依赖 agent）。 */
export const SESSION_LOOP_STATES = ['thinking', 'acting', 'verifying', 'settled'] as const
export type SessionLoopState = (typeof SESSION_LOOP_STATES)[number]

/** 1134：循环终态原因闭集（与协议 `AGENT_TERMINATION_REASONS` 四值一致）。 */
export const SESSION_LOOP_TERMINATION_REASONS = ['verified', 'budget_exhausted', 'circuit_broken', 'human_required'] as const
export type SessionLoopTerminationReason = (typeof SESSION_LOOP_TERMINATION_REASONS)[number]

function isLoopState(value: unknown): value is SessionLoopState {
  return typeof value === 'string' && (SESSION_LOOP_STATES as readonly string[]).includes(value)
}

function isLoopTerminationReason(value: unknown): value is SessionLoopTerminationReason {
  return typeof value === 'string' && (SESSION_LOOP_TERMINATION_REASONS as readonly string[]).includes(value)
}

function nonNegativeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

function unknownPlan(): SessionPlanProjection {
  return {
    known: false,
    runId: null,
    title: '',
    planning: false,
    body: '',
    review: 'none',
    steps: [],
    total: 0,
    done: 0,
    derivedFromSeq: 0,
  }
}

/**
 * 计划三相位（1093 I-05）：待评审优先于规划中，已批准为锁定；未知态无相位。
 * 读侧唯一派生点——卡片与宿主动作都从这里取相位，不再各自解释 `planning`/`review`。
 */
export function sessionPlanPhaseOf(plan: SessionPlanProjection): SessionPlanPhase | null {
  if (!plan.known) return null
  if (plan.review === 'pending') return 'review'
  if (plan.review === 'approved') return 'locked'
  return plan.planning ? 'planning' : 'locked'
}

function unknownGoal(): SessionGoalProjection {
  return { known: false, objective: '', phase: null, derivedFromSeq: 0 }
}

function unknownTodo(): SessionTodoProjection {
  return { known: false, items: [], total: 0, done: 0, goal: unknownGoal(), derivedFromSeq: 0 }
}

function unknownSelection(): SessionSelectionProjection {
  return { known: false, agentPresetId: null, derivedFromSeq: 0 }
}

function unknownTurns(): SessionTurnProjection {
  return { known: false, items: [], rounds: 0, userCount: 0, assistantCount: 0, derivedFromSeq: 0 }
}

function unknownLongTask(): SessionLongTaskProjection {
  return { known: false, units: [], total: 0, done: 0, currentKey: null, derivedFromSeq: 0 }
}

function unknownLoop(): SessionLoopProjection {
  return {
    known: false,
    state: null,
    runId: null,
    turn: 0,
    maxTurns: 0,
    verifierId: null,
    terminationReason: null,
    derivedFromSeq: 0,
  }
}

function unknownContext(): SessionContextProjection {
  return { known: false, compactions: 0, pending: false, lastCompaction: null, derivedFromSeq: 0 }
}

function unknownToolVisible(): SessionToolVisibleProjection {
  return { known: false, runId: null, phase: null, tools: [], derivedFromSeq: 0 }
}

function countLongTaskDone(units: readonly SessionLongTaskUnit[]): number {
  let done = 0
  for (const unit of units) if (unit.status === 'done') done += 1
  return done
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function stepsOf(value: unknown): { key: string; title: string }[] {
  if (!Array.isArray(value)) return []
  const out: { key: string; title: string }[] = []
  const seen = new Set<string>()
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue
    const key = textOf((raw as { key?: unknown }).key).trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    out.push({ key, title: textOf((raw as { title?: unknown }).title) })
  }
  return out
}

/** 载荷合法性检查的拒绝原因；宿主据此拒写并给可读错误，不静默截断。 */
export type SessionEventReject = 'kindEmpty' | 'kindTooLong' | 'payloadTooLarge' | 'payloadNotPlainObject'

export function sessionEventReject(input: SessionEventInput): SessionEventReject | null {
  const kind = typeof input.kind === 'string' ? input.kind.trim() : ''
  if (!kind) return 'kindEmpty'
  if (kind.length > SESSION_EVENT_KIND_MAX_CHARS) return 'kindTooLong'
  const payload = input.payload
  if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
    return 'payloadNotPlainObject'
  }
  if (payload !== undefined) {
    let serialized: string
    try {
      serialized = JSON.stringify(payload)
    } catch {
      return 'payloadNotPlainObject'
    }
    if (new TextEncoder().encode(serialized).byteLength > SESSION_EVENT_MAX_BYTES) return 'payloadTooLarge'
  }
  return null
}

/** 规范化后的事件序列：按 `seq` 升序、同 `seq` 只保留首个（重放幂等）。 */
function normalizedEvents(events: readonly SessionEventRecord[]): SessionEventRecord[] {
  const indexed = events
    .map((event, index) => ({ event, index }))
    .filter(
      (entry): entry is { event: SessionEventRecord; index: number } =>
        Number.isFinite(entry.event.seq) && entry.event.seq >= 1,
    )
    .sort((left, right) => left.event.seq - right.event.seq || left.index - right.index)
  const out: SessionEventRecord[] = []
  let last = 0
  for (const entry of indexed) {
    if (entry.event.seq === last) continue
    last = entry.event.seq
    out.push(entry.event)
  }
  return out
}

/**
 * 把事件序列折叠成四投影（纯函数，`projectSession` 的实现体）。
 *
 * 1114 I-04 起含轮次面 `turns`；其余三条口径不变。
 *
 * 脏事件一律忽略而非抛错：日志面是权威，读路径必须对**未知 kind / 缺字段载荷**保持可读，
 * 否则一条脏事件就让整个会话打不开（AC-47 的「不伪造」与兼容性同时成立）。
 */
export function foldSessionEvents(events: readonly SessionEventRecord[]): SessionProjection {
  let plan = unknownPlan()
  let goal = unknownGoal()
  let todo = unknownTodo()
  let selection = unknownSelection()
  let turns = unknownTurns()
  let longTask = unknownLongTask()
  let loop = unknownLoop()
  let context = unknownContext()
  let toolVisible = unknownToolVisible()
  let watermark = 0

  for (const event of normalizedEvents(events)) {
    const payload = event.payload && typeof event.payload === 'object' ? event.payload : {}
    watermark = event.seq
    switch (event.kind) {
      case 'plan/set': {
        const runId = textOf(payload.runId).trim() || null
        const incoming = stepsOf(payload.steps)
        const sameRun = plan.known && plan.runId === runId
        const hasBody = typeof payload.body === 'string'
        const body = hasBody ? (payload.body as string) : sameRun ? plan.body : ''
        // 标题优先取载荷，其次取正文首行 `# 标题`；本次带了正文但无标题时就是「无标题草稿」，
        // 不能用旧标题冒充；只有纯骨架追加（无正文、无标题）才保留已有标题。
        const explicitTitle = textOf(payload.title).trim()
        const title = explicitTitle || planTitleOfBody(body) || (sameRun && !hasBody ? plan.title : '')
        if (sameRun) {
          // 同一运行重发骨架：只追加新步骤、只补空标题，总数与终态都不倒退（IX-01 的「不跳位」）。
          const byKey = new Map(plan.steps.map((step) => [step.key, step]))
          for (const step of incoming) {
            const current = byKey.get(step.key)
            if (!current) byKey.set(step.key, { ...step, status: 'queued' })
            else if (!current.title && step.title) current.title = step.title
          }
          plan = {
            ...plan,
            known: true,
            title,
            body,
            steps: [...byKey.values()],
            total: byKey.size,
            done: countSucceeded(byKey.values()),
            derivedFromSeq: event.seq,
          }
          break
        }
        const steps = incoming.map((step) => ({ ...step, status: 'queued' as SessionPlanStepStatus }))
        // 新运行 = 新计划草案：无论上一轮评审到哪，都回到「规划中 / 未评审」。
        plan = {
          known: true,
          runId,
          title,
          planning: true,
          body,
          review: 'none',
          steps,
          total: steps.length,
          done: 0,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'plan/step': {
        const key = textOf(payload.key).trim()
        if (!key || !isStepStatus(payload.status)) break
        const status = payload.status
        const steps = plan.steps.map((step) => ({ ...step }))
        const at = steps.findIndex((step) => step.key === key)
        if (at >= 0 && isSettled(steps[at]!.status) && !isSettled(status)) break
        if (at >= 0) steps[at] = { ...steps[at]!, status, title: textOf(payload.title) || steps[at]!.title }
        else steps.push({ key, title: textOf(payload.title), status })
        plan = {
          ...plan,
          known: true,
          steps,
          // 计划外冒出来的步骤计入总数，保证 n <= m 恒成立。
          total: steps.length,
          done: countSucceeded(steps),
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'plan/mode': {
        // 兼容旧载荷 `{active:boolean}`；I-05 起可按 `review` 三态驱动：
        // `{active:true, review:'none'}` → 规划中；`{review:'pending'}` → 待评审；
        // `{review:'approved'}` → 锁定；`{active:false}`（无 review）→ 结束规划且清评审。
        // 缺 `review` 视为 `none`，待评审/已批准优先于 `active`（不会出现「评审中还在规划」）。
        const active = payload.active === true
        const review = isPlanReview(payload.review) ? payload.review : 'none'
        plan = {
          ...plan,
          known: true,
          planning: active && review === 'none',
          review,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'goal/set': {
        goal = {
          known: true,
          objective: textOf(payload.objective) || goal.objective,
          phase: isGoalPhase(payload.phase) ? payload.phase : goal.phase,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'todo/write': {
        const raw = Array.isArray(payload.todos) ? payload.todos : []
        const items: SessionTodoItem[] = []
        const seen = new Set<string>()
        for (const entry of raw) {
          if (!entry || typeof entry !== 'object') continue
          const item = entry as { key?: unknown; title?: unknown; done?: unknown }
          const key = textOf(item.key).trim()
          if (!key || seen.has(key)) continue
          seen.add(key)
          items.push({ key, title: textOf(item.title), done: item.done === true })
        }
        todo = {
          known: true,
          items,
          total: items.length,
          done: items.filter((item) => item.done).length,
          goal: todo.goal,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'agent/select': {
        // 首值权威：未定格的会话落值；已定格时同值只推进上界，异值忽略（写入口已先拒绝）。
        const agentPresetId = textOf(payload.agentPresetId).trim()
        if (!agentPresetId) break
        if (!selection.known) {
          selection = { known: true, agentPresetId, derivedFromSeq: event.seq }
        } else if (selection.agentPresetId === agentPresetId) {
          selection = { ...selection, derivedFromSeq: event.seq }
        }
        break
      }
      case 'turn/user':
      case 'turn/assistant': {
        // 轮次面（1114 I-04）：追加即序列，不做同值合并——同一运行重发正文（取消后补记）
        // 由写侧按 `(runId, role)` 幂等拦住，读侧不重复判断，以免两条腿口径分叉。
        // 空正文整条丢弃：历史里凭空一条空气泡，等于让模型以为「说过话」。
        const role = sessionTurnRoleOf(event.kind)
        const text = textOf(payload.text)
        if (!role || !text.trim()) break
        const userDelta = role === 'user' ? 1 : 0
        turns = {
          known: true,
          items: [...turns.items, { seq: event.seq, role, runId: textOf(payload.runId).trim() || null, text }],
          rounds: turns.userCount + userDelta,
          userCount: turns.userCount + userDelta,
          assistantCount: turns.assistantCount + (role === 'assistant' ? 1 : 0),
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'unit': {
        // Agent Long Task：交付单元按稳定 key 追加/更新；终态不回退（与 plan/step 同一条单调纪律）。
        const key = textOf(payload.key).trim()
        if (!key) break
        const rawStatus = textOf(payload.status).trim()
        const incomingStatus: SessionLongTaskUnitStatus = isLongTaskUnitStatus(rawStatus) ? rawStatus : 'running'
        const existing = longTask.units.find((unit) => unit.key === key)
        const status = existing && isTerminalLongTaskStatus(existing.status) && !isTerminalLongTaskStatus(incomingStatus)
          ? existing.status
          : incomingStatus
        const title = textOf(payload.title) || existing?.title || ''
        const incomingConclusion = textOf(payload.conclusion).trim()
        const conclusion = incomingConclusion || existing?.conclusion
        const nextUnit: SessionLongTaskUnit = {
          key,
          title,
          status,
          ...(conclusion ? { conclusion } : {}),
        }
        const units = existing
          ? longTask.units.map((unit) => (unit.key === key ? nextUnit : unit))
          : [...longTask.units, nextUnit]
        longTask = {
          known: true,
          units,
          total: units.length,
          done: countLongTaskDone(units),
          currentKey: status === 'running' ? key : (longTask.currentKey === key ? null : longTask.currentKey),
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'progress': {
        // Agent Long Task：进度快照推进水位与当前单元；已完成/总数由 units 现算，不信任自报计数。
        const rawCurrent = payload.currentKey
        let currentKey = longTask.currentKey
        if (rawCurrent === null) currentKey = null
        else if (typeof rawCurrent === 'string') currentKey = rawCurrent.trim() || null
        longTask = {
          ...longTask,
          known: true,
          currentKey,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'loop/state': {
        const incomingState = payload.state
        if (!isLoopState(incomingState)) break
        const runId = textOf(payload.runId).trim()
        loop = {
          known: true,
          state: incomingState,
          runId: runId || loop.runId,
          turn: typeof payload.turn === 'number' && Number.isFinite(payload.turn) ? payload.turn : loop.turn,
          maxTurns: typeof payload.maxTurns === 'number' && Number.isFinite(payload.maxTurns) ? payload.maxTurns : loop.maxTurns,
          verifierId: loop.verifierId,
          terminationReason: loop.terminationReason,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'loop/verify': {
        const verifierId = textOf(payload.verifierId).trim()
        if (!verifierId || typeof payload.passed !== 'boolean') break
        const terminationReason = isLoopTerminationReason(payload.terminationReason) ? payload.terminationReason : loop.terminationReason
        loop = {
          ...loop,
          known: true,
          verifierId,
          terminationReason,
          turn: typeof payload.turn === 'number' && Number.isFinite(payload.turn) ? payload.turn : loop.turn,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'compaction_starting': {
        context = {
          ...context,
          known: true,
          pending: true,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'compaction_complete': {
        const ok = payload.ok !== false
        const lastCompaction = ok
          ? {
              dropped: nonNegativeNumber(payload.dropped),
              tokensBefore: nonNegativeNumber(payload.tokensBefore),
              tokensAfter: nonNegativeNumber(payload.tokensAfter),
            }
          : context.lastCompaction
        context = {
          known: true,
          compactions: context.compactions + (ok ? 1 : 0),
          pending: false,
          lastCompaction,
          derivedFromSeq: event.seq,
        }
        break
      }
      case 'tool/visible': {
        // 1136：按阶段工具暴露的可见集快照；阶段不在闭集或 tools 非数组时整条忽略（水位已前进）。
        if (!isSessionToolVisiblePhase(payload.phase) || !Array.isArray(payload.tools)) break
        const tools: string[] = []
        for (const raw of payload.tools) {
          if (typeof raw !== 'string') continue
          const id = raw.trim()
          if (!id || tools.includes(id)) continue
          tools.push(id)
        }
        toolVisible = {
          known: true,
          runId: textOf(payload.runId).trim() || toolVisible.runId,
          phase: payload.phase,
          tools,
          derivedFromSeq: event.seq,
        }
        break
      }
      default:
        // 未知 kind：忽略内容但水位照常前进——新批次往同一张表写事件不影响本批读路径。
        break
    }
  }

  // 清单卡展示目标相位（FE-10 同卡）⇒ `goal/set` 也触达这张卡：上界取两面较大值（IX-01 第 1 条）。
  // 未知态（没有 `todo/write`）不给上界——相位事件只触达目标面，不把不存在的卡标成已触达。
  const todoCard: SessionTodoProjection = {
    ...todo,
    goal,
    derivedFromSeq: todo.known ? Math.max(todo.derivedFromSeq, goal.derivedFromSeq) : todo.derivedFromSeq,
  }
  return { plan, goal, todo: todoCard, selection, turns, longTask, loop, context, toolVisible, watermark }
}

function countSucceeded(steps: Iterable<Pick<SessionPlanStep, 'status'>>): number {
  let done = 0
  for (const step of steps) if (step.status === 'succeeded') done += 1
  return done
}

/**
 * 三投影的组合入口（对应 DSH 的 `ctx.sessionProjections`）。
 *
 * 输入可以是宿主读回的任意顺序，折叠前先规范化；返回值永不缺项——无事件即三投影皆 `known: false`。
 */
export function projectSession(events: readonly SessionEventRecord[]): SessionProjection {
  return foldSessionEvents(events)
}

/** 计划卡的稳定标识：同一会话恒为一枚计划卡，刷新不新建卡片（IX-01 的「不跳位」） */
export function sessionPlanMessageId(sessionId: string): string {
  return `plan-${sessionId}`
}

/** 清单卡的稳定标识（同上） */
export function sessionTodoMessageId(sessionId: string): string {
  return `todo-${sessionId}`
}

export interface SessionProjectionContext {
  sessionId: string
  /** 卡片时间显示串，与消息面其它卡片同形制（渲染层的 `HH:MM`） */
  time: string
}

/** 计划投影 → 会话流卡片（D-14=B 的 `plan` kind）；未知态返回 `null`，由界面走「未记录」支。 */
export function planMessageFromProjection(
  projection: SessionProjection,
  context: SessionProjectionContext,
): WorkspacePlanMessageDoc | null {
  const plan = projection.plan
  const phase = sessionPlanPhaseOf(plan)
  if (!plan.known || !phase) return null
  const steps: WorkspacePlanStepDoc[] = plan.steps.map((step) => ({ ...step }))
  return {
    kind: 'plan',
    id: sessionPlanMessageId(context.sessionId),
    time: context.time,
    runId: plan.runId,
    title: plan.title,
    planning: plan.planning,
    body: plan.body,
    review: plan.review,
    phase,
    total: plan.total,
    done: steps.filter((step) => step.status === 'succeeded').length,
    steps,
    derivedFromSeq: plan.derivedFromSeq,
  }
}

/** 清单投影 → 会话流卡片（D-14=B 的 `todo` kind）；目标相位随卡展示（FE-10）。 */
export function todoMessageFromProjection(
  projection: SessionProjection,
  context: SessionProjectionContext,
): WorkspaceTodoMessageDoc | null {
  const todo = projection.todo
  if (!todo.known) return null
  const items: WorkspaceTodoItemDoc[] = todo.items.map((item) => ({ ...item }))
  return {
    kind: 'todo',
    id: sessionTodoMessageId(context.sessionId),
    time: context.time,
    total: todo.total,
    done: items.filter((item) => item.done).length,
    items,
    goalPhase: projection.todo.goal.known ? projection.todo.goal.phase : null,
    derivedFromSeq: todo.derivedFromSeq,
  }
}

/**
 * 投影面 → 会话流可渲染条目（`session:projection` 的读边界物化点）。
 *
 * 顺序固定「计划在前、清单在后」；未知态不产出条目（不伪造空骨架，AC-47）。
 * 注意：这里返回的是**投影卡片**，与 `WorkspaceAgentMessageDoc` 那种运行记录无关。
 */
export function sessionProjectionMessages(
  projection: SessionProjection,
  context: SessionProjectionContext,
): (WorkspacePlanMessageDoc | WorkspaceTodoMessageDoc)[] {
  const plan = planMessageFromProjection(projection, context)
  const todo = todoMessageFromProjection(projection, context)
  return [plan, todo].filter((item): item is WorkspacePlanMessageDoc | WorkspaceTodoMessageDoc => item !== null)
}
