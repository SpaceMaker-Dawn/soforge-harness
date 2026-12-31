import { runAgentLoop } from './executor-deps.ts'
import { describeError } from '@soforge/harness-protocol'
import type {
  AgentPresetDescriptor,
  AgentRunInput,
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
  type AgentPreset,
  type AgentRunBudget,
  type AgentRunRecord,
} from './preset.ts'
import {
  DEFAULT_VERIFIER_ID,
  createDefaultVerifierRegistry,
  type AgentVerifier,
  type AgentVerifierLookup,
} from './verification.ts'
import { AgentHookRegistry, type AgentHookHandler, type AgentHookName } from './hooks.ts'
import type { AgentCompactionPort } from './compaction.ts'

export interface AgentExecutorDeps {
  gateway: AgentGateway
  registry: AgentRegistry
  /** 1134：验证器查询面（宿主 `ctx.termination` 适配；缺省仅内置 default-no-tool-call） */
  verifiers?: AgentVerifierLookup
  /** 1134：生命周期钩子注册表（缺省新建空注册表；1136 起恒存在以便 `ctx.agents.registerHook` 注册） */
  hooks?: AgentHookRegistry
  /** 1134：上下文压缩端口（缺省不压缩） */
  compaction?: AgentCompactionPort
  /** 1134：未声明验证器的预设回落到的默认验证器 id（缺省 default-no-tool-call） */
  defaultVerifierId?: string
  /** 1135：预算三轴（Token/时长；至少一轴配置时由宿主传入） */
  budget?: AgentRunBudget
}

/**
 * 1070 智能体执行器；1127（1119 D-03）起退为**单 run 执行体**（runner）：
 * 队列/占用槽/确认门/取消/账号切换已迁入 `run-scheduler.ts :: RunScheduler`（`ctx.runs`），
 * 本类只保留目录 `list()` 与 `execute(record, preset)`：组装 `chainOptions`、推进步骤/增量/
 * 终态与输出、结算审计与终态持久化。
 *
 * 执行面只经 AgentGateway 访问宿主能力；本类不向预设/步骤暴露任何宿主服务句柄。
 * 1093 I-06：档位轴与旧静态计划路径（`legacyPlan`/`legacyGate`）已整体退场——每个预设只有一份计划。
 * 1131 R-02／R-06：`free-create` 链整件退场（1126 起无在册预设命中，其宿主确认门挂起态在生产路径不可达）——
 * 本执行体自此只有一条链 `runAgentLoop`（自主循环），会话链形态轴没有第二个取值，随链一并退场。
 */
export class AgentExecutor {
  readonly #gateway: AgentGateway
  readonly #registry: AgentRegistry
  readonly #verifiers: AgentVerifierLookup
  readonly #hooks: AgentHookRegistry
  readonly #compaction: AgentCompactionPort | undefined
  readonly #defaultVerifierId: string | undefined
  readonly #budget: AgentRunBudget | undefined

  constructor(deps: AgentExecutorDeps) {
    this.#gateway = deps.gateway
    this.#registry = deps.registry
    this.#verifiers = deps.verifiers ?? createDefaultVerifierRegistry()
    this.#hooks = deps.hooks ?? new AgentHookRegistry()
    this.#compaction = deps.compaction
    this.#budget = deps.budget
    const fallback = typeof deps.defaultVerifierId === 'string' ? deps.defaultVerifierId.trim() : ''
    this.#defaultVerifierId = fallback || undefined
  }

  #resolvedDefaultVerifierId(): string {
    return this.#defaultVerifierId || this.#verifiers.defaultVerifierId?.().trim() || DEFAULT_VERIFIER_ID
  }

  /** 1134：启动前解析验证器——运行覆盖项 > 预设声明 > 默认；未知即 service_unavailable（不调用模型）。 */
  #resolveVerifier(record: AgentRunRecord, preset: AgentPreset): AgentVerifier {
    let id: string
    if (record.verifierId !== undefined) {
      if (typeof record.verifierId !== 'string' || !record.verifierId.trim()) {
        throw new AgentError('invalid_arguments', '验证器标识不合法：运行覆盖项不能为空')
      }
      id = record.verifierId.trim()
    } else {
      const declared = typeof preset.descriptor.verifierId === 'string' ? preset.descriptor.verifierId.trim() : ''
      id = declared || this.#resolvedDefaultVerifierId()
    }
    const verifier = this.#verifiers.get(id)
    if (!verifier) throw new AgentError('service_unavailable', `验证器未注册：${id}`)
    return verifier
  }

  list() {
    return { agents: this.#registry.descriptors() }
  }

  /**
   * 1136（D-07）：`ctx.agents.registerHook(name, handler)` 入口，委托给生命周期钩子注册表。
   * 返回撤销函数——调用方经 `ctx.effect` 托管，卸载后不再触发。
   */
  registerHook(name: AgentHookName, handler: AgentHookHandler): () => void {
    return this.#hooks.register(name, handler)
  }

  /**
   * 执行单 run：调度器已完成校验/入队/占位并把 `record` 交来（状态 `queued` 或已由调度器切 `running`）。
   * 本方法负责 `running` 首帧持久化、链执行、终态归并、`buildOutputs`、`agents.run.settled` 审计与终态持久化；
   * 让出并发槽后的出队由调度器在 `execute` 返回后自行触发，不在本方法内做。
   */
  async execute(record: AgentRunRecord, preset: AgentPreset): Promise<void> {
    record.snapshot.status = 'running'
    await this.#persistSnapshot(record)
    const sessionId = typeof record.input.sessionId === 'string' ? record.input.sessionId.trim() : ''

    try {
      // 1134（D-05）：启动前解析验证器并预检——未注册即按 service_unavailable 失败（不调用模型、不写 loop/state）。
      const verifier = this.#resolveVerifier(record, preset)
      record.snapshot.verifierId = verifier.id
      // 1114 I-05：历史前缀在**执行时**取数，不在提交派发时取——同账号串行排队时，
      // 派发后又完成一轮上一轮问答的运行必须被看见（派发时快照会把它丢掉）。
      // 取数面只有宿主网关这一处（只读），没有会话归属、或该装配没挂历史腿时即为空数组，
      // 消息形状与改动前逐字一致。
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
        verifier,
        hooks: this.#hooks,
        ...(this.#compaction ? { compaction: this.#compaction } : {}),
        ...(this.#budget ? { budget: this.#budget } : {}),
        agentRunId: record.snapshot.agentRunId,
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
      }
      const result = await runAgentLoop(chainOptions)

      if (record.controller.signal.aborted) {
        record.snapshot.status = 'cancelled'
      } else {
        record.snapshot.status = 'succeeded'
        // 1134（D-05）：通过验证器收口 → terminationReason=verified + 验证器证据。
        record.snapshot.terminationReason = 'verified'
        if (result.verifierId) record.snapshot.verifierId = result.verifierId
        if (result.evidence) record.snapshot.evidence = result.evidence
        // 1135：用量只进内存快照（不落库），结算事件与持久化之前写入。
        if (result.usage) record.snapshot.usage = result.usage
        record.snapshot.outputs = buildOutputs(record)
      }
    } catch (error) {
      // 1135：预算超限等失败终态携带的用量写入内存快照（结算/审计/持久化之前）。
      if (error instanceof AgentError && error.usage) record.snapshot.usage = error.usage
      if (record.snapshot.status === 'cancelled') {
        // 已由调度器 `#cancelRecord`（reject／cancel／账号切换／退出）落态：跳过 status/error 覆写，
        // 仍走审计＋持久化；随后由调度器在 execute 返回后拉起排队运行
      } else if (record.controller.signal.aborted) {
        record.snapshot.status = 'cancelled'
      } else {
        record.snapshot.status = 'failed'
        // 1137：失败终态的错误对象带可重试性与可操作建议（显式覆盖优先，缺省走协议映射表）。
        const code = error instanceof AgentError ? error.code : 'execution_failed'
        record.snapshot.error = {
          code,
          message: (error instanceof Error ? error.message : '智能体运行失败').slice(0, 500),
          ...describeError(code, {
            ...(error instanceof AgentError && typeof error.retryable === 'boolean' ? { retryable: error.retryable } : {}),
            ...(error instanceof AgentError && error.hint ? { hint: error.hint } : {}),
          }),
        }
        if (error instanceof AgentError) {
          if (error.terminationReason) record.snapshot.terminationReason = error.terminationReason
          if (error.verifierId) record.snapshot.verifierId = error.verifierId
          if (error.evidence) record.snapshot.evidence = error.evidence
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
      kind: 'agents.run',
      ...(sessionId ? { sessionId } : {}),
      ...(record.snapshot.error ? { errorCode: record.snapshot.error.code } : {}),
      ...(record.snapshot.terminationReason ? { terminationReason: record.snapshot.terminationReason } : {}),
    })
    await this.#persistSnapshot(record)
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

/** 运行快照的浅拷贝（steps 逐项复制）；调度器与执行体共用同一口径。 */
export function snapshotOf(record: AgentRunRecord): AgentRunSnapshot {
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
  const base = String(input.instruction ?? '').trim() || String(input.chapterText ?? '').trim()
  const documents = Array.isArray(input.documents)
    ? input.documents.map((doc) => (typeof doc?.text === 'string' ? doc.text : '')).join('\n').trim()
    : ''
  if (!documents) return base
  if (!base) return documents
  return `${base}\n${documents}`
}

export function validateInput(input: AgentRunInput, descriptor?: AgentPresetDescriptor): void {
  if (descriptor?.payloadRequired === true && !payloadTextOf(input)) {
    throw new AgentError('invalid_arguments', PAYLOAD_REQUIRED_ERROR)
  }
}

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

export function buildOutputs(record: AgentRunRecord): Record<string, unknown> {
  const images: unknown[] = []
  for (const step of record.snapshot.steps) {
    const stepImages = (step.output as { images?: unknown[] } | undefined)?.images
    if (Array.isArray(stepImages)) images.push(...stepImages)
  }
  let structured: unknown = null
  for (const step of record.snapshot.steps) {
    const parsed = (step.output as { parsed?: unknown } | undefined)?.parsed
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    // 1078：创作步骤约定 `info` 子对象为结构化主体；extract 步骤的平铺 JSON 不是最终结构化结果，
    // 因此扫描全部步骤取首个 info（不因先出现的 extract 而中断）。
    // 1131 R-06：原「找不到 info 再回退首个 parsed」的兼容腿随新规范退场——不声明 info 的计划
    // 没有结构化产物，`structured` 保持 null（回落只会把抽取中间态冒充成图／成稿交付物）。
    const info = (parsed as { info?: unknown }).info
    if (info && typeof info === 'object' && !Array.isArray(info)) {
      structured = info
      break
    }
  }
  return { images, structured, input: record.input }
}
