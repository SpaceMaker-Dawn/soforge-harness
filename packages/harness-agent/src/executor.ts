import { randomUUID } from 'node:crypto'
import { runAgentLoop } from './executor-deps.ts'
import { runFreeCreateChain } from './free-create-chain.ts'
import type {
  AgentPresetDescriptor,
  AgentRunInput, AgentRunPolicy,
  AgentRunSnapshot,
  AgentStepSnapshot,
  AgentTokenChannel,
} from '@soforge/harness-protocol'
import { AgentRegistry } from './registry.ts'
import {
  AgentError,
  PLACEHOLDER_PATTERN,
  splitPlaceholder,
  type AgentGateway,
  type AgentPolicy,
  type AgentPreset,
  type AgentRunRecord,
} from './preset.ts'

/** 每个账号可排队的运行上限（不含正在执行的那个） */
export const AGENT_QUEUE_LIMIT = 3

export interface AgentExecutorDeps {
  gateway: AgentGateway
  registry: AgentRegistry
  policy: AgentPolicy
}

/**
 * 1070 智能体执行器：运行期自主循环（1093 I-04/I-06）。
 *
 * 执行面只经 AgentGateway 访问宿主能力；本类不向预设/步骤暴露任何宿主服务句柄。
 * 1093 I-06：档位轴与旧静态计划路径（`legacyPlan`/`legacyGate`）已整体退场——每个预设只有一份计划；
 * `plan` 会话形态走 `runAgentLoop`（自主循环），1101a 起 `free-create` 形态走 `runFreeCreateChain`
 * （固定五步 + 宿主确认门，确认/取消经 `confirmGate`/`cancelRun` 解挂）。
 */
export class AgentExecutor {
  readonly #gateway: AgentGateway
  readonly #registry: AgentRegistry
  readonly #policy: AgentPolicy
  readonly #runs = new Map<string, AgentRunRecord>()
  /** 等待执行的运行 id（FIFO，跨账号混排，按账号取） */
  readonly #queue: string[] = []
  /** 已获得并发槽但尚未开始执行（setImmediate 前）的运行 id，防止同账号并发抢占 */
  readonly #starting = new Set<string>()
  /** 1101a：自由创作链挂起在确认门的运行（agentRunId → 决议回调） */
  readonly #pendingGates = new Map<string, { resolve: (decision: GateDecision) => void }>()
  #disposing = false

  constructor(deps: AgentExecutorDeps) {
    this.#gateway = deps.gateway
    this.#registry = deps.registry
    this.#policy = deps.policy
  }

  list() {
    return { agents: this.#registry.descriptors() }
  }

  /**
   * 运行入口（桌面 IPC 用；1098 I-09 的调度支已随 1117 I-04 退场，本入口不再有人按父子关系拒深度）。
   * `params.dispatchedByRunId` 是**子运行**的父运行 id：自 1106 DISPATCH-P 起随快照落 `parentRunId` 进
   * `agent_runs.parent_run_id`（内存记录位仍随 token 透传，宿主侧已无读者；读写腿退场归实施方案 I-05）；
   * 其余入队／持久化／步骤事件／审计／取消口径与顶层运行逐字相同（R-10）。
   * 1117 第五腿现读（读写点枚举，供 I-05 判整轴退场）：**生产供给点为 0**——`host/src` 与 `apps/desktop` 调
   * `run()` 时都不带该入参，全仓只有 `packages/harness-agent/test/executor.test.ts` 与
   * `host/tests/main/harness-agent-dispatch.test.ts` 两条用例喂值；下游读写腿（快照 → `parent_run_id` →
   * IPC `parentRunId` → `listAgentRunsByParent`）除按父查询在 `host/src` 无生产读者外都完整在位。
   * 故本列现在是「写得进、读得出、无人写」的中间态，不是断链——整轴退场要连协议字段与可空列一起摘，需另批授权。
   */
  run(
    params: { presetId: string; input: AgentRunInput; dispatchedByRunId?: string },
    client: string,
    policy?: AgentRunPolicy,
  ): AgentRunSnapshot {
    if (this.#disposing) throw new AgentError('execution_failed', '桌面正在退出')
    const preset = this.#registry.get(params.presetId)
    if (preset.descriptor.available === false) {
      throw new AgentError(
        'plugin_unavailable',
        preset.descriptor.unavailableReason
          ? `智能体不可用：${preset.descriptor.unavailableReason}`
          : '智能体不可用',
      )
    }
    const userId = this.#gateway.currentUser()
    if (!userId) throw new AgentError('forbidden', '未登录，无法运行智能体')
    validateInput(params.input, preset.descriptor)
    this.#policy.assertCanRun(userId, preset)
    // 2026-12-02：同账号改为排队执行——有在途时就排队，队列满才拒绝
    const waiting = this.#queuedCount(userId)
    if (waiting >= AGENT_QUEUE_LIMIT) {
      throw new AgentError('run_limit', `队列已满（最多 ${AGENT_QUEUE_LIMIT} 个等待运行）`)
    }

    const record: AgentRunRecord = {
      snapshot: {
        agentRunId: randomUUID(),
        presetId: preset.descriptor.presetId,
        status: 'queued',
        steps: [],
        ...(params.dispatchedByRunId ? { parentRunId: params.dispatchedByRunId } : {}), // 1106 DISPATCH-P：父子关系落库（缺省不出键）
      },
      userId,
      client,
      input: params.input, ...(policy?.policyOverride ? { policy } : {}), // 1097 L2-②：缺省不落字段，队列里的运行按记录态携带
      ...(params.dispatchedByRunId ? { dispatchedByRunId: params.dispatchedByRunId } : {}), // 1098 I-08：子运行归因（1117 I-04 后不再作深度判据）
      controller: new AbortController(),
    }
    this.#runs.set(record.snapshot.agentRunId, record)
    void this.#gateway.persistRun({ snapshot: record.snapshot, userId, input: record.input }).catch(() => undefined)
    this.#gateway.audit({
      client,
      action: 'agents.run',
      agentId: preset.descriptor.presetId,
      agentRunId: record.snapshot.agentRunId,
    })
    if (this.#hasOccupied(userId)) {
      this.#queue.push(record.snapshot.agentRunId)
      record.snapshot.queuePosition = this.#queuedCount(userId)
      void this.#gateway.persistRun({ snapshot: record.snapshot, userId, input: record.input }).catch(() => undefined)
      return snapshotOf(record)
    }
    this.#starting.add(record.snapshot.agentRunId)
    setImmediate(() => {
      void this.#execute(record, preset)
    })
    return snapshotOf(record)
  }

  getRun(agentRunId: string): AgentRunSnapshot {
    const record = this.#owned(agentRunId)
    return this.#snapshotWithQueue(record)
  }

  async cancelRun(agentRunId: string): Promise<AgentRunSnapshot> {
    const record = this.#owned(agentRunId)
    if (!isLive(record.snapshot.status)) return this.#snapshotWithQueue(record)
    this.#cancelRecord(record, 'agents.run.cancel')
    return this.#snapshotWithQueue(record)
  }

  /**
   * 1101a：自由创作链的确认门；无等待门时按参数非法拒绝
   * （保持对 `plan` 预设与所有非等待态的形状稳定）。`approve` 放行后续跑，
   * `reject` 走取消口径（`agents.run.cancel`）且不进入出图步。
   */
  async confirmGate(agentRunId: string, decision: GateDecision): Promise<AgentRunSnapshot> {
    const record = this.#owned(agentRunId)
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

  /**
   * 1093 I-06：自主循环按轮次推进，没有可按下标复用的静态步骤快照，因此不支持续跑。
   * 保留公开方法只为 IPC 形状稳定，调用一律按参数非法拒绝。
   */
  async resumeRun(agentRunId: string): Promise<AgentRunSnapshot> {
    if (this.#disposing) throw new AgentError('execution_failed', '桌面正在退出')
    this.#owned(agentRunId)
    throw new AgentError('invalid_arguments', '自主循环运行不支持按静态步骤续跑')
  }

  /** 账号切换 / 登出：取消该用户全部在途运行 */
  cancelOwner(userId: string): void {
    for (const record of this.#runs.values()) {
      if (record.userId !== userId || !isLive(record.snapshot.status)) continue
      this.#cancelRecord(record, 'account.change')
    }
  }

  async dispose(): Promise<void> {
    this.#disposing = true
    for (const record of this.#runs.values()) {
      if (isLive(record.snapshot.status)) this.#cancelRecord(record, 'app.quit')
    }
  }

  // ------------------------------------------------------------------

  #owned(agentRunId: string): AgentRunRecord {
    const userId = this.#gateway.currentUser()
    const record = this.#runs.get(agentRunId)
    if (!record) throw new AgentError('run_not_found', '智能体任务不存在')
    if (record.userId !== userId) throw new AgentError('forbidden', '任务不属于当前账号')
    return record
  }

  /** 该账号是否已有占用并发槽的运行（running / awaiting-confirmation） */
  #hasOccupied(userId: string): boolean {
    for (const record of this.#runs.values()) {
      if (record.userId !== userId) continue
      if (this.#starting.has(record.snapshot.agentRunId)) return true
      if (record.snapshot.status === 'running' || record.snapshot.status === 'awaiting-confirmation') return true
    }
    return false
  }

  /** 该账号排队中的运行数（按队列顺序数） */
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

  /** 快照带上排队位次（仅 queued 运行有意义） */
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

  /** 并发槽空出后拉起该账号的下一个排队运行 */
  #pump(userId: string): void {
    if (this.#disposing || this.#hasOccupied(userId)) return
    const index = this.#queue.findIndex((id) => {
      const record = this.#runs.get(id)
      return Boolean(record && record.userId === userId && record.snapshot.status === 'queued')
    })
    if (index < 0) return
    const [agentRunId] = this.#queue.splice(index, 1)
    const record = this.#runs.get(agentRunId!)
    if (!record) return
    delete record.snapshot.queuePosition
    this.#starting.add(agentRunId!)
    let preset: AgentPreset
    try {
      preset = this.#registry.get(record.snapshot.presetId)
    } catch {
      // 预设插件在排队期间被卸载：直接失败，不阻塞队列
      record.snapshot.status = 'failed'
      record.snapshot.error = { code: 'plugin_unavailable', message: '智能体已卸载，排队运行无法执行' }
      void this.#persistSnapshot(record)
      this.#pump(userId)
      return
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
      void this.#persistSnapshot(record)
      this.#pump(userId)
      return
    }
    void this.#execute(record, preset)
  }

  #cancelRecord(record: AgentRunRecord, action: string): void {
    // 1101a：先摘掉等待中的确认门，abort 监听因表已删而 no-op；决议在 abort 后显式补发，
    // 否则确认门的 promise 永不 settle，`#execute` 收不了尾也拉不起排队的运行。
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
    void this.#gateway
      .persistRun({ snapshot: record.snapshot, userId: record.userId, input: record.input })
      .catch(() => undefined)
    this.#gateway.audit({
      client: record.client,
      action,
      agentId: record.snapshot.presetId,
      agentRunId: record.snapshot.agentRunId,
      status: 'cancelled',
    })
  }

  /**
   * 1101a：确认门挂起——运行状态转 `awaiting-confirmation`（仍占并发槽），
   * 解挂决议只由 `confirmGate` 或取消路径（`#cancelRecord` 补发 reject）给出。
   * 放行后把状态写回 `running` 并持久化。
   */
  async #awaitGate(record: AgentRunRecord, _step: AgentStepSnapshot): Promise<GateDecision> {
    // 1101a 返工：取消若与进入确认门竞态（analyze/dispatch 的 await 之后），已 cancelled/aborted 的
    // 运行不得被改写成 awaiting-confirmation，也不再 persist；直接按拒绝收口，由执行器 catch 收尾。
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

  /**
   * 执行入口：`plan` 形态走运行期自主循环，`free-create` 形态走固定五步自由创作链
   * （1101a I-02/I-03）；两路共用同一套步骤出口、确认门、取消与排队口径。
   */
  async #execute(record: AgentRunRecord, preset: AgentPreset): Promise<void> {
    this.#starting.delete(record.snapshot.agentRunId)
    record.snapshot.status = 'running'
    await this.#persistSnapshot(record)

    try {
      // 1114 I-05：历史前缀在**执行时**取数，不在 `run()` 派发时取——同账号串行排队时，
      // 派发后又完成一轮上一轮问答的运行必须被看见（派发时快照会把它丢掉）。
      // 取数面只有宿主网关这一处（只读），没有会话归属、或该装配没挂历史腿时即为空数组，
      // 消息形状与改动前逐字一致。`free-create` 链不消费本字段（见实施方案 §7 偏差表）。
      const sessionId = typeof record.input.sessionId === 'string' ? record.input.sessionId.trim() : ''
      const history =
        sessionId && this.#gateway.sessionHistory
          ? this.#gateway.sessionHistory(sessionId, record.snapshot.agentRunId)
          : []
      const chainOptions = {
        gateway: this.#gateway,
        preset,
        input: record.input,
        policy: record.policy,
        history,
        agentRunId: record.snapshot.agentRunId,
        ...(record.dispatchedByRunId ? { dispatchedByRunId: record.dispatchedByRunId } : {}), // 1098 I-08：父子归因经 token 交给宿主（宿主侧读者随 1117 I-04 退场）
        signal: record.controller.signal,
        emitStep: (step: AgentStepSnapshot) => {
          const index = record.snapshot.steps.findIndex((item) => item.stepId === step.stepId)
          if (index >= 0) record.snapshot.steps[index] = { ...step }
          else record.snapshot.steps.push({ ...step })
          this.#emitStep(record, step)
        },
        // 1114 D-04：增量只走这条推送腿——不进步骤快照、不落库、不进会话事件
        emitToken: (chunk: { stepId: string; channel: AgentTokenChannel; text: string }) => {
          this.#gateway.onToken?.(record.snapshot.agentRunId, chunk)
        },
        persistStep: (step: AgentStepSnapshot) => this.#persistStep(record, step),
        awaitGate: (step: AgentStepSnapshot) => this.#awaitGate(record, step),
      }
      if (preset.descriptor.sessionShape === 'free-create') {
        await runFreeCreateChain(chainOptions)
      } else {
        await runAgentLoop(chainOptions)
      }

      if (record.controller.signal.aborted) {
        record.snapshot.status = 'cancelled'
      } else {
        record.snapshot.status = 'succeeded'
        record.snapshot.outputs = buildOutputs(record)
      }
    } catch (error) {
      if (record.snapshot.status === 'cancelled') {
        // 已由 `#cancelRecord`（reject／cancelRun／账号切换／退出）落态：跳过 status/error 覆写，
        // 仍走审计＋持久化＋`#pump`
      } else if (record.controller.signal.aborted) {
        record.snapshot.status = 'cancelled'
      } else {
        record.snapshot.status = 'failed'
        record.snapshot.error = {
          code: error instanceof AgentError ? error.code : 'execution_failed',
          message: (error instanceof Error ? error.message : '智能体运行失败').slice(0, 500),
        }
        for (const step of record.snapshot.steps) {
          if (isActive(step.status)) step.status = 'cancelled'
        }
        // 失败也保留已完成步骤的结构化产出，运行弹窗仍要用
        record.snapshot.outputs = buildOutputs(record)
      }
    }

    this.#gateway.audit({
      client: record.client,
      action: 'agents.run.settled',
      agentId: record.snapshot.presetId,
      agentRunId: record.snapshot.agentRunId,
      status: record.snapshot.status,
      ...(record.snapshot.error ? { errorCode: record.snapshot.error.code } : {}),
    })
    await this.#persistSnapshot(record)
    // 本运行让出并发槽：同账号的排队运行在这里接管
    this.#pump(record.userId)
  }

  #emitStep(record: AgentRunRecord, step: AgentStepSnapshot): void {
    this.#gateway.onStep?.(record.snapshot.agentRunId, step)
  }

  async #persistStep(record: AgentRunRecord, step: AgentStepSnapshot): Promise<void> {
    try {
      await this.#gateway.persistStep(record.userId, record.snapshot.agentRunId, step)
    } catch {
      // 步骤快照写失败不阻断运行；运行终态快照仍会尝试落库
    }
  }

  async #persistSnapshot(record: AgentRunRecord): Promise<void> {
    try {
      await this.#gateway.persistRun({ snapshot: record.snapshot, userId: record.userId, input: record.input })
    } catch {
      // 持久化失败不改变运行语义（内存快照仍可用）
    }
  }
}

// ------------------------------------------------------------------

export function isActive(status: string): boolean {
  return status === 'queued' || status === 'running'
}

/**
 * 在途状态（含等待人工确认）：取消、账号切换、退出与并发检查都按此口径，
 * 否则暂停在确认门的运行既取消不掉，又能被同一账号再起一个。
 */
export function isLive(status: string): boolean {
  return isActive(status) || status === 'awaiting-confirmation'
}

function snapshotOf(record: AgentRunRecord): AgentRunSnapshot {
  return {
    ...record.snapshot,
    steps: record.snapshot.steps.map((step) => ({ ...step })),
  }
}

/** 1106 AUTH-2：描述符声明 `payloadRequired` 时的空载荷拒因（不点名角色 id、不建第二份名单） */
const PAYLOAD_REQUIRED_ERROR = '该预设需要先提供输入内容'

/**
 * 1114 D-01：形态轴退场——原「`run-modes.ts` 声明表 + 逐形态空值」两段校验合成一枚文本判据。
 *
 * 会话只有一个输入位，载荷文本取 `instruction`；`chapterText` 转为历史位（不经 IPC 的包 API 直调
 * 仍可显式携带，模板按位读取），两枚都为空才算无载荷。原 `analyze` 行的「空资料即拒」自此不再成立：
 * 需要输入的预设由 `payloadRequired` 表达（1106 AUTH-2 的既有载体），不再由形态轴表达。
 */
export function payloadTextOf(input: AgentRunInput): string {
  return String(input.instruction ?? '').trim() || String(input.chapterText ?? '').trim()
}

export function validateInput(input: AgentRunInput, descriptor?: AgentPresetDescriptor): void {
  if (descriptor?.payloadRequired === true && !payloadTextOf(input)) {
    throw new AgentError('invalid_arguments', PAYLOAD_REQUIRED_ERROR)
  }
}

export type GateDecision = 'approve' | 'reject'

/** 路径解析：input.x.y / steps.key.path / steps.key.images[0] */
export function resolvePath(
  context: { input: Readonly<Record<string, unknown>>; stepOutputs: Readonly<Record<string, unknown>> },
  path: string,
): unknown {
  const segments = path.split('.')
  let current: unknown = segments[0] === 'input' ? context.input : segments[0] === 'steps' ? context.stepOutputs : undefined
  for (let i = 1; i < segments.length; i += 1) {
    const raw = segments[i]!
    const match = /^(.+?)\[(\d+)\]$/.exec(raw)
    const key = match ? match[1]! : raw
    if (current == null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[key]
    if (match && Array.isArray(current)) current = current[Number(match[2])]
  }
  return current
}

export function renderTemplate(
  template: string,
  context: { input: Readonly<Record<string, unknown>>; stepOutputs: Readonly<Record<string, unknown>> },
): string {
  return template.replace(PLACEHOLDER_PATTERN, (_all, token: string) => {
    const { path, fallback } = splitPlaceholder(token)
    const value = resolvePath(context, path)
    // 空串与 null 同属「无值」（P-1 的空提取即此形），有兜底文案时落兜底
    if (value == null || value === '') return fallback ?? ''
    if (typeof value === 'string') return value
    return JSON.stringify(value, null, 2)
  })
}

function isCancelledRun(record: AgentRunRecord): boolean {
  return record.controller.signal.aborted || record.snapshot.status === 'cancelled'
}

function buildOutputs(record: AgentRunRecord): Record<string, unknown> {
  const images: unknown[] = []
  for (const step of record.snapshot.steps) {
    const stepImages = (step.output as { images?: unknown[] } | undefined)?.images
    if (Array.isArray(stepImages)) images.push(...stepImages)
  }
  let structured: unknown = null
  let fallback: unknown = null
  for (const step of record.snapshot.steps) {
    const parsed = (step.output as { parsed?: unknown } | undefined)?.parsed
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    // 1078：创作步骤约定 `info` 子对象为结构化主体；extract 步骤的平铺 JSON 不是最终结构化结果，
    // 因此先扫描全部步骤找首个 info（不因先出现的 extract 而中断），找不到再回退首个 parsed。
    // 2026-12-02：五个内置预设统一走 info 约定，回退分支仅用于自定义/历史预设。
    const info = (parsed as { info?: unknown }).info
    if (info && typeof info === 'object' && !Array.isArray(info)) {
      structured = info
      break
    }
    if (fallback === null) fallback = parsed
  }
  if (structured === null) structured = fallback
  return { images, structured, input: record.input }
}
