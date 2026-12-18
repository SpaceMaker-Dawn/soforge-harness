import { runAgentLoop } from './executor-deps.ts'
import { runFreeCreateChain } from './free-create-chain.ts'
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
  type AgentRunRecord,
} from './preset.ts'

export interface AgentExecutorDeps {
  gateway: AgentGateway
  registry: AgentRegistry
}

/**
 * 1070 智能体执行器；1127（1119 D-03）起退为**单 run 执行体**（runner）：
 * 队列/占用槽/确认门/取消/账号切换已迁入 `run-scheduler.ts :: RunScheduler`（`ctx.runs`），
 * 本类只保留目录 `list()` 与 `execute(record, preset, hooks)`：按 `sessionShape` 选链、
 * 组装 `chainOptions`、推进步骤/增量/终态与输出、结算审计与终态持久化。
 *
 * 执行面只经 AgentGateway 访问宿主能力；本类不向预设/步骤暴露任何宿主服务句柄。
 * 1093 I-06：档位轴与旧静态计划路径（`legacyPlan`/`legacyGate`）已整体退场——每个预设只有一份计划；
 * `plan` 会话形态走 `runAgentLoop`（自主循环），1101a 起 `free-create` 形态走 `runFreeCreateChain`
 * （固定五步 + 宿主确认门；1126 后全部在册预设均为 `plan`，该链保留休眠，夹具仍驱动它）。
 */
export class AgentExecutor {
  readonly #gateway: AgentGateway
  readonly #registry: AgentRegistry

  constructor(deps: AgentExecutorDeps) {
    this.#gateway = deps.gateway
    this.#registry = deps.registry
  }

  list() {
    return { agents: this.#registry.descriptors() }
  }

  /**
   * 执行单 run：调度器已完成校验/入队/占位并把 `record` 交来（状态 `queued` 或已由调度器切 `running`）。
   * 本方法负责 `running` 首帧持久化、链执行、终态归并、`buildOutputs`、`agents.run.settled` 审计与终态持久化；
   * 让出并发槽后的出队由调度器在 `execute` 返回后自行触发，不在本方法内做。
   */
  async execute(
    record: AgentRunRecord,
    preset: AgentPreset,
    hooks: { awaitGate(step: AgentStepSnapshot): Promise<GateDecision> },
  ): Promise<void> {
    record.snapshot.status = 'running'
    await this.#persistSnapshot(record)

    try {
      // 1114 I-05：历史前缀在**执行时**取数，不在提交派发时取——同账号串行排队时，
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
        // 1119 D-03：确认门等待/决议由调度器（ctx.runs）持有；执行体只 await 调度器注入的回调
        awaitGate: (step: AgentStepSnapshot) => hooks.awaitGate(step),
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
        // 已由调度器 `#cancelRecord`（reject／cancel／账号切换／退出）落态：跳过 status/error 覆写，
        // 仍走审计＋持久化；随后由调度器在 execute 返回后拉起排队运行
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

export function buildOutputs(record: AgentRunRecord): Record<string, unknown> {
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
