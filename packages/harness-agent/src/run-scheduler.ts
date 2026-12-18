import { randomUUID } from 'node:crypto'
import type {
  AgentRunInput,
  AgentRunPolicy,
  AgentRunSnapshot,
  AgentStepSnapshot,
  HarnessErrorCode,
  LongTaskBudgetEstimate,
  RunLimits,
} from '@soforge/harness-protocol'
import {
  AgentError,
  type AgentPreset,
  type AgentRunRecord,
} from './preset.ts'
import {
  isActive,
  isLive,
  payloadTextOf,
  snapshotOf,
  validateInput,
  type GateDecision,
} from './executor.ts'
import { estimateLongTaskBudget } from './long-task.ts'

/**
 * 1127（1119 D-03）：`ctx.runs` 调度模型。
 *
 * 本文件是**队列/占用槽/确认门/取消/账号切换**的唯一状态所有者；`AgentExecutor` 退为
 * 「执行单 run」的执行体（`execute(record, preset, hooks)`），不再持有任何排队状态。
 * 队列粒度＝账号（每账号独立等待队列，队内 FIFO）；占用槽闭集＝`RUN_OCCUPIED_STATUSES`
 * 加出队到首帧 running 前的瞬态 `#starting`。
 */

/** 占用并发槽的状态闭集（`#starting` 是未落状态的瞬态占位，另计）。 */
export const RUN_OCCUPIED_STATUSES = ['running', 'awaiting-confirmation'] as const
export type RunOccupiedStatus = (typeof RUN_OCCUPIED_STATUSES)[number]

/** limits 的闭集可配整数域（越界／非整数／未知键 → invalid_arguments）。 */
export const RUN_LIMIT_RANGES = {
  maxOccupiedPerAccount: [1, 4],
  maxQueuedPerAccount: [0, 16],
} as const

/** 默认与现读常量等价：每账号 1 个占用槽（`#hasOccupied`）、3 个等待位（`AGENT_QUEUE_LIMIT`）。 */
export const DEFAULT_RUN_LIMITS: RunLimits = { maxOccupiedPerAccount: 1, maxQueuedPerAccount: 3 }

/**
 * 兼容旧口径的常量：`AGENT_QUEUE_LIMIT` 即 `DEFAULT_RUN_LIMITS.maxQueuedPerAccount`。
 * 保留导出供既有引用与迁移对照用例读取，不另立第二份默认值。
 */
export const AGENT_QUEUE_LIMIT = DEFAULT_RUN_LIMITS.maxQueuedPerAccount

/** 调度器交给执行体的唯一回调面：确认门挂起/解挂由调度器持有，执行体只 await。 */
export interface RunExecutionHooks {
  awaitGate(step: AgentStepSnapshot): Promise<GateDecision>
}

/** 执行体（`AgentExecutor`）的结构面：调度器只调 `execute`，不碰链选择与网关细节。 */
export interface RunExecutionRunner {
  execute(record: AgentRunRecord, preset: AgentPreset, hooks: RunExecutionHooks): Promise<void>
}

/**
 * 调度器构造依赖（宿主 `agent-runtime` 注入；执行腿仍属 runner 侧网关）。
 * 与 1119 §4.3 的 `RunSchedulerDeps` 同形，另以 `runner` 回调挂执行体。
 */
export interface RunSchedulerDeps {
  runner: RunExecutionRunner
  currentUser(): string
  presetOf(presetId: string): AgentPreset
  assertCanRun(userId: string, preset: AgentPreset): void
  persistRun(record: Pick<AgentRunRecord, 'snapshot' | 'userId' | 'input'>): Promise<void>
  audit(entry: {
    client: string
    action: string
    agentId: string
    agentRunId?: string
    status?: string
    errorCode?: HarnessErrorCode
  }): void
}

/** `ctx.runs` 的对外服务面（1127 I-04；`estimateBudget` 属 I-07 预算估算）。 */
export interface RunSchedulerService {
  limits(): RunLimits
  configureLimits(next: Partial<RunLimits>): RunLimits
  /** 仅本进程内存 live/排队快照投影（含 queued，带实时 queuePosition）；非历史、非目录。 */
  liveRuns(userId: string): AgentRunSnapshot[]
  get(userId: string, agentRunId: string): AgentRunSnapshot
  submit(
    params: { presetId: string; input: AgentRunInput },
    client: string,
    policy?: AgentRunPolicy,
  ): AgentRunSnapshot
  cancel(userId: string, agentRunId: string): Promise<AgentRunSnapshot>
  confirm(userId: string, agentRunId: string, decision: GateDecision): Promise<AgentRunSnapshot>
  resume(userId: string, agentRunId: string): Promise<AgentRunSnapshot>
  estimateBudget(presetId: string, input: AgentRunInput): LongTaskBudgetEstimate
  cancelOwner(userId: string): void
  dispose(): Promise<void>
}

function isRunLimitKey(value: string): value is keyof RunLimits {
  return value === 'maxOccupiedPerAccount' || value === 'maxQueuedPerAccount'
}

function isCancelledRun(record: AgentRunRecord): boolean {
  return record.controller.signal.aborted || record.snapshot.status === 'cancelled'
}

export class RunScheduler implements RunSchedulerService {
  readonly #deps: RunSchedulerDeps
  readonly #runs = new Map<string, AgentRunRecord>()
  /** 等待执行的运行 id（跨账号混排，按账号 FIFO 取；与现 `#queue` 同形）。 */
  readonly #queue: string[] = []
  /** 已获得并发槽但执行体尚未接管的运行 id（出队→`#launch` 之间；不计入 status）。 */
  readonly #starting = new Set<string>()
  /** 挂起在确认门的运行（agentRunId → 决议回调）；仅 free-create 链使用。 */
  readonly #pendingGates = new Map<string, { resolve: (decision: GateDecision) => void }>()
  #limits: RunLimits = { ...DEFAULT_RUN_LIMITS }
  #disposing = false

  constructor(deps: RunSchedulerDeps) {
    this.#deps = deps
  }

  // ------------------------------------------------------------------
  // limits

  limits(): RunLimits {
    return { ...this.#limits }
  }

  configureLimits(next: Partial<RunLimits>): RunLimits {
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      throw new AgentError('invalid_arguments', '运行上限配置必须是对象')
    }
    const candidate: RunLimits = { ...this.#limits }
    for (const key of Object.keys(next)) {
      if (!isRunLimitKey(key)) throw new AgentError('invalid_arguments', `未知的运行上限字段：${key}`)
      const value = (next as Record<string, unknown>)[key]
      if (value === undefined) continue
      const [min, max] = RUN_LIMIT_RANGES[key]
      if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
        throw new AgentError('invalid_arguments', `运行上限 ${key} 必须是 ${min}–${max} 的整数`)
      }
      candidate[key] = value
    }
    const raised = candidate.maxOccupiedPerAccount > this.#limits.maxOccupiedPerAccount
    this.#limits = candidate
    // 调高占用槽后让已有等待者立刻补位；调低不驱逐已在途运行（只影响后续提交）。
    if (raised) {
      const owners = new Set<string>()
      for (const id of this.#queue) {
        const record = this.#runs.get(id)
        if (record) owners.add(record.userId)
      }
      for (const owner of owners) this.#pump(owner)
    }
    return { ...this.#limits }
  }

  // ------------------------------------------------------------------
  // 提交与查询

  submit(
    params: { presetId: string; input: AgentRunInput },
    client: string,
    policy?: AgentRunPolicy,
  ): AgentRunSnapshot {
    if (this.#disposing) throw new AgentError('execution_failed', '桌面正在退出')
    const preset = this.#deps.presetOf(params.presetId)
    if (preset.descriptor.available === false) {
      throw new AgentError(
        'plugin_unavailable',
        preset.descriptor.unavailableReason
          ? `智能体不可用：${preset.descriptor.unavailableReason}`
          : '智能体不可用',
      )
    }
    const userId = this.#deps.currentUser()
    if (!userId) throw new AgentError('forbidden', '未登录，无法运行智能体')
    validateInput(params.input, preset.descriptor)
    this.#deps.assertCanRun(userId, preset)
    // 1127 R3/R4：队列上限只在「确实需要入队」时判；maxQueuedPerAccount=0 仍允许占槽起 1 个。
    const waiting = this.#queuedCount(userId)
    const needsQueue = this.#occupiedCount(userId) >= this.#limits.maxOccupiedPerAccount || waiting > 0
    if (needsQueue && waiting >= this.#limits.maxQueuedPerAccount) {
      throw new AgentError('run_limit', `队列已满（最多 ${this.#limits.maxQueuedPerAccount} 个等待运行）`)
    }

    const record: AgentRunRecord = {
      snapshot: {
        agentRunId: randomUUID(),
        presetId: preset.descriptor.presetId,
        status: 'queued',
        steps: [],
      },
      userId,
      client,
      input: params.input,
      ...(policy?.policyOverride ? { policy } : {}),
      controller: new AbortController(),
    }
    this.#runs.set(record.snapshot.agentRunId, record)
    void this.#deps.persistRun({ snapshot: record.snapshot, userId, input: record.input }).catch(() => undefined)
    this.#deps.audit({
      client,
      action: 'agents.run',
      agentId: preset.descriptor.presetId,
      agentRunId: record.snapshot.agentRunId,
    })
    if (needsQueue) {
      this.#queue.push(record.snapshot.agentRunId)
      record.snapshot.queuePosition = this.#queuedCount(userId)
      void this.#deps.persistRun({ snapshot: record.snapshot, userId, input: record.input }).catch(() => undefined)
      return snapshotOf(record)
    }
    this.#starting.add(record.snapshot.agentRunId)
    setImmediate(() => this.#launch(record, preset))
    return snapshotOf(record)
  }

  get(userId: string, agentRunId: string): AgentRunSnapshot {
    const record = this.#owned(userId, agentRunId)
    return this.#snapshotWithQueue(record)
  }

  liveRuns(userId: string): AgentRunSnapshot[] {
    const live: AgentRunSnapshot[] = []
    for (const record of this.#runs.values()) {
      if (record.userId !== userId || !isLive(record.snapshot.status)) continue
      live.push(this.#snapshotWithQueue(record))
    }
    return live
  }

  // ------------------------------------------------------------------
  // 取消 / 确认 / 续跑 / 账号切换 / 退出

  async cancel(userId: string, agentRunId: string): Promise<AgentRunSnapshot> {
    const record = this.#owned(userId, agentRunId)
    if (!isLive(record.snapshot.status)) return this.#snapshotWithQueue(record)
    this.#cancelRecord(record, 'agents.run.cancel')
    return this.#snapshotWithQueue(record)
  }

  async confirm(userId: string, agentRunId: string, decision: GateDecision): Promise<AgentRunSnapshot> {
    const record = this.#owned(userId, agentRunId)
    const pending = this.#pendingGates.get(agentRunId)
    if (!pending) throw new AgentError('invalid_arguments', '自主循环运行没有等待中的确认步骤')
    if (decision !== 'approve' && decision !== 'reject') {
      throw new AgentError('invalid_arguments', `未知的确认决议: ${String(decision)}`)
    }
    this.#pendingGates.delete(agentRunId)
    if (decision === 'reject') {
      pending.resolve('reject')
      this.#cancelRecord(record, 'agents.run.cancel')
      return this.#snapshotWithQueue(record)
    }
    pending.resolve('approve')
    return this.#snapshotWithQueue(record)
  }

  async resume(userId: string, agentRunId: string): Promise<AgentRunSnapshot> {
    if (this.#disposing) throw new AgentError('execution_failed', '桌面正在退出')
    this.#owned(userId, agentRunId)
    throw new AgentError('invalid_arguments', '自主循环运行不支持按静态步骤续跑')
  }

  /** 账号切换 / 登出：取消该用户全部在途运行（action `account.change`）。 */
  cancelOwner(userId: string): void {
    for (const record of [...this.#runs.values()]) {
      if (record.userId !== userId || !isLive(record.snapshot.status)) continue
      this.#cancelRecord(record, 'account.change')
    }
  }

  async dispose(): Promise<void> {
    this.#disposing = true
    for (const record of [...this.#runs.values()]) {
      if (isLive(record.snapshot.status)) this.#cancelRecord(record, 'app.quit')
    }
  }

  // ------------------------------------------------------------------
  // 预算估算（只读；I-07 接入，错误/退化优先级见 1119 §4.3）

  estimateBudget(presetId: string, input: AgentRunInput): LongTaskBudgetEstimate {
    let policy: AgentPreset['descriptor']['longTask'] | null
    try {
      const preset = this.#deps.presetOf(presetId)
      policy = preset.descriptor.longTask ?? null
    } catch (error) {
      if (error instanceof AgentError && error.code === 'invalid_arguments') throw error
      return estimateLongTaskBudget({ policy: null, inputText: null, policyReadFailure: true })
    }
    return estimateLongTaskBudget({ policy, inputText: payloadTextOf(input) })
  }

  // ------------------------------------------------------------------
  // 内部：归属 / 队列 / 占用 / 取消 / 确认门 / 启动

  #owned(userId: string, agentRunId: string): AgentRunRecord {
    const record = this.#runs.get(agentRunId)
    if (!record) throw new AgentError('run_not_found', '智能体任务不存在')
    if (record.userId !== userId) throw new AgentError('forbidden', '任务不属于当前账号')
    return record
  }

  /** 该账号已占用的并发槽数（`#starting` 瞬态 + running/awaiting-confirmation）。 */
  #occupiedCount(userId: string): number {
    let count = 0
    for (const record of this.#runs.values()) {
      if (record.userId !== userId) continue
      if (this.#starting.has(record.snapshot.agentRunId)) count += 1
      else if (record.snapshot.status === 'running' || record.snapshot.status === 'awaiting-confirmation') count += 1
    }
    return count
  }

  /** 该账号排队中的运行数（按队列顺序数）。 */
  #queuedCount(userId: string): number {
    let count = 0
    for (const id of this.#queue) {
      const record = this.#runs.get(id)
      if (record && record.userId === userId && record.snapshot.status === 'queued') count += 1
    }
    return count
  }

  #dequeue(agentRunId: string): void {
    const index = this.#queue.indexOf(agentRunId)
    if (index >= 0) this.#queue.splice(index, 1)
  }

  /** 快照带上排队位次（仅 queued 运行有意义）。 */
  #snapshotWithQueue(record: AgentRunRecord): AgentRunSnapshot {
    const snapshot = snapshotOf(record)
    if (snapshot.status !== 'queued') {
      delete snapshot.queuePosition
      return snapshot
    }
    let position = 0
    for (const id of this.#queue) {
      const queued = this.#runs.get(id)
      if (!queued || queued.userId !== record.userId) continue
      if (queued.snapshot.status !== 'queued') continue
      position += 1
      if (id === record.snapshot.agentRunId) break
    }
    if (position > 0) snapshot.queuePosition = position
    return snapshot
  }

  /** 占用槽空出后拉起该账号的下一个排队运行（可连续补满多个可用槽）。 */
  #pump(userId: string): void {
    if (this.#disposing) return
    while (this.#occupiedCount(userId) < this.#limits.maxOccupiedPerAccount) {
      const index = this.#queue.findIndex((id) => {
        const record = this.#runs.get(id)
        return Boolean(record && record.userId === userId && record.snapshot.status === 'queued')
      })
      if (index < 0) return
      const [agentRunId] = this.#queue.splice(index, 1)
      const record = this.#runs.get(agentRunId!)
      if (!record) continue
      delete record.snapshot.queuePosition
      this.#starting.add(agentRunId!)
      let preset: AgentPreset
      try {
        preset = this.#deps.presetOf(record.snapshot.presetId)
      } catch {
        // 预设插件在排队期间被卸载：直接失败，不阻塞队列
        record.snapshot.status = 'failed'
        record.snapshot.error = { code: 'plugin_unavailable', message: '智能体已卸载，排队运行无法执行' }
        this.#starting.delete(agentRunId!)
        void this.#persistSnapshot(record)
        continue
      }
      if (preset.descriptor.available === false) {
        // 目录化预设包在排队期间被停用/撤信/坏包：该运行失败并带原因，不阻塞队列
        record.snapshot.status = 'failed'
        record.snapshot.error = {
          code: 'plugin_unavailable',
          message: preset.descriptor.unavailableReason
            ? `智能体不可用：${preset.descriptor.unavailableReason}`
            : '智能体不可用',
        }
        this.#starting.delete(agentRunId!)
        void this.#persistSnapshot(record)
        continue
      }
      this.#launch(record, preset)
    }
  }

  /** 出队占位 → 执行体接管。同步段内把占用状态从 `#starting` 切到 `running`（不留空档）。 */
  #launch(record: AgentRunRecord, preset: AgentPreset): void {
    this.#starting.delete(record.snapshot.agentRunId)
    record.snapshot.status = 'running'
    void this.#run(record, preset)
  }

  async #run(record: AgentRunRecord, preset: AgentPreset): Promise<void> {
    try {
      await this.#deps.runner.execute(record, preset, {
        awaitGate: (step) => this.#awaitGate(record, step),
      })
    } catch (error) {
      // 执行体自身已兜底；此处防执行体异常导致槽位永不释放。
      if (isLive(record.snapshot.status)) {
        record.snapshot.status = 'failed'
        record.snapshot.error = {
          code: error instanceof AgentError ? error.code : 'execution_failed',
          message: (error instanceof Error ? error.message : '智能体运行失败').slice(0, 500),
        }
        for (const step of record.snapshot.steps) {
          if (isActive(step.status)) step.status = 'cancelled'
        }
        await this.#persistSnapshot(record)
      }
    } finally {
      // 本运行让出并发槽：同账号的排队运行在这里接管（等价原 `#execute` 末尾的 `#pump`）。
      this.#pump(record.userId)
    }
  }

  #cancelRecord(record: AgentRunRecord, action: string): void {
    // 1101a：先摘掉等待中的确认门，abort 监听因表已删而 no-op；决议在 abort 后显式补发，
    // 否则确认门的 promise 永不 settle，执行体收不了尾也拉不起排队的运行。
    const pending = this.#pendingGates.get(record.snapshot.agentRunId)
    this.#pendingGates.delete(record.snapshot.agentRunId)
    record.snapshot.status = 'cancelled'
    this.#starting.delete(record.snapshot.agentRunId)
    this.#dequeue(record.snapshot.agentRunId)
    record.controller.abort()
    pending?.resolve('reject')
    for (const step of record.snapshot.steps) {
      if (isActive(step.status)) step.status = 'cancelled'
    }
    void this.#persistSnapshot(record)
    this.#deps.audit({
      client: record.client,
      action,
      agentId: record.snapshot.presetId,
      agentRunId: record.snapshot.agentRunId,
      status: 'cancelled',
    })
  }

  /**
   * 1101a：确认门挂起——运行状态转 `awaiting-confirmation`（仍占并发槽），
   * 解挂决议只由 `confirm` 或取消路径（`#cancelRecord` 补发 reject）给出。
   * 放行后把状态写回 `running` 并持久化。
   */
  async #awaitGate(record: AgentRunRecord, _step: AgentStepSnapshot): Promise<GateDecision> {
    // 1101a 返工：取消若与进入确认门竞态（analyze/dispatch 的 await 之后），已 cancelled/aborted 的
    // 运行不得被改写成 awaiting-confirmation，也不再 persist；直接按拒绝收口，由执行体 catch 收尾。
    if (isCancelledRun(record)) {
      this.#pendingGates.delete(record.snapshot.agentRunId)
      return 'reject'
    }

    record.snapshot.status = 'awaiting-confirmation'
    delete record.snapshot.queuePosition
    const gate = new Promise<GateDecision>((resolve) => {
      const entry = { resolve }
      this.#pendingGates.set(record.snapshot.agentRunId, entry)
      const onAbort = () => {
        if (this.#pendingGates.get(record.snapshot.agentRunId) !== entry) return
        this.#pendingGates.delete(record.snapshot.agentRunId)
        resolve('reject')
      }
      if (record.controller.signal.aborted) {
        onAbort()
        return
      }
      record.controller.signal.addEventListener('abort', onAbort, { once: true })
    })
    await this.#persistSnapshot(record)
    const decision = await gate
    if (decision === 'approve') {
      // 放行与取消竞态：等门醒来前运行已被取消时，不得把 cancelled 覆写回 running
      if (isCancelledRun(record)) return 'reject'
      record.snapshot.status = 'running'
      await this.#persistSnapshot(record)
    }
    return decision
  }

  async #persistSnapshot(record: AgentRunRecord): Promise<void> {
    try {
      await this.#deps.persistRun({ snapshot: record.snapshot, userId: record.userId, input: record.input })
    } catch {
      // 持久化失败不改变运行语义（内存快照仍可用）
    }
  }
}
