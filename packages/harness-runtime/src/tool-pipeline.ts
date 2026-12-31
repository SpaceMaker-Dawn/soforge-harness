import { randomUUID } from 'node:crypto'
import {
  evaluateToolPolicy,
  isToolRiskTier,
  TOOL_ERROR_CODES,
  ToolSessionGrants,
  type ToolDefinition,
  type ToolPolicy,
  type ToolRiskTier,
} from '@soforge/harness-tool'
import { HarnessToolError } from './contracts.ts'

/**
 * 1093 I-02：工具执行管道（对齐 DSH `packages/core/tools/src/pipeline.ts` 的文件头口径
 * 「Shared tool invocation policy, cancellation, and result settlement」）。
 *
 * 判定顺序（五段 + 结算）：TOOLS/PRE-EXECUTE → APPROVAL → GUARD → TOOLS/EXECUTE →
 * TOOLS/POST-EXECUTE → 结算（含取消与异常）。顺序本身写在 `begin()`/`execute()` 的正文注释里，
 * 本文件不提供第二条放行路径：任何工具调用都从这里进，运行时不得绕过。
 *
 * 事件：`tool/call`（进入时）、审批事件（审批有结果时）、`tool/result`（执行段有结论时）。
 * 被拒/取消/不可用**不写** `tool/result`——「没执行」与「执行失败」在事件谱上必须可区分。
 */

export class ToolExecutionPipeline {
  readonly #grants: ToolSessionGrants
  readonly #policy: ToolPolicyPort | undefined

  constructor(options: ToolExecutionPipelineOptions = {}) {
    this.#grants = options.grants ?? new ToolSessionGrants()
    this.#policy = options.policy
  }

  /** 账号切换等场景清空会话级放行（一次性放行本来就不落表，无需清理） */
  clearSessionGrants(): void {
    this.#grants.clear()
  }

  async begin<Input, Prepared, Detail = unknown>(
    run: ToolPipelineRun<Input, Prepared, Detail>,
  ): Promise<ToolExecution<Prepared>> {
    throwIfFailedTool(run.tool)
    const scope = run.sessionId ?? `client:${run.client}`
    const grants = run.grants ?? this.#grants
    const riskTier: ToolRiskTier = run.tool.riskTier ?? 'write'
    const sessionGrant = grants.has(scope, run.tool.id)
    const evaluation = this.#policy
      ? this.#policy.evaluate({
          toolId: run.tool.id,
          declared: run.tool.policy,
          riskTier,
          ...(run.planReadOnly ? { planReadOnly: true } : {}),
          ...(run.policyOverride ? { override: run.policyOverride } : {}),
          ...(run.policyReason ? { overrideReason: run.policyReason } : {}),
          sessionGrant,
          client: run.client,
          ...(run.sessionId ? { sessionId: run.sessionId } : {}),
          ...(run.agentRunId ? { agentRunId: run.agentRunId } : {}),
        })
      : evaluateToolPolicy({
          toolId: run.tool.id,
          declared: run.tool.policy,
          riskTier,
          ...(run.planReadOnly ? { planReadOnly: true } : {}),
          ...(run.policyOverride ? { override: run.policyOverride } : {}),
          ...(run.policyReason ? { overrideReason: run.policyReason } : {}),
          sessionGrant,
        })
    const policy = evaluation.decision
    const policyRef = evaluation.policyRef
    // 1135：策略服务可回传覆盖后的有效风险等级（升级生效、降级已拒绝）；非法/缺省回落声明等级。
    const effectiveRiskTier: ToolRiskTier = evaluation.riskTier && isToolRiskTier(evaluation.riskTier)
      ? evaluation.riskTier
      : riskTier
    const call: ToolCallRecord = {
      callId: randomUUID(),
      toolId: run.tool.id,
      toolName: run.tool.name,
      // 1134：`call.policy` / 事件的 `policy` 保持「工具声明值」语义，求值结论落在 `execution.policy`；
      // 分层命中的机器码由 `policyRef` 与 `riskTier` 补齐，不改变既有事件形状。
      policy: run.tool.policy,
      policyRef,
      riskTier: effectiveRiskTier,
      client: run.client,
      status: 'pending',
      startedAt: new Date().toISOString(),
      ...(run.sessionId ? { sessionId: run.sessionId } : {}),
      ...(run.agentRunId ? { agentRunId: run.agentRunId } : {}),
    }
    emit(run.events, {
      kind: 'tool/call',
      payload: {
        callId: call.callId,
        toolId: call.toolId,
        toolName: call.toolName,
        policy: call.policy,
        policyRef,
        riskTier: effectiveRiskTier,
        client: run.client,
        startedAt: call.startedAt,
      },
    }, run.sessionId)

    // tools/pre-execute：策略求值（分层：deny > ask > default(allow) > declaration；会话级放行只在 default 层生效）。
    if (policy === 'deny') {
      // 1138：领域规则命中产出 CONSTRAINT_VIOLATION（熔断即时码）；普通策略拒绝仍是 TOOL_APPROVAL_REJECTED。
      const ruleViolation = policyRef.startsWith('rule.')
      call.status = 'rejected'
      call.errorCode = ruleViolation ? TOOL_ERROR_CODES.constraintViolation : TOOL_ERROR_CODES.approvalRejected
      emit(run.events, {
        kind: 'tool/approval',
        payload: {
          callId: call.callId,
          decision: 'deny',
          policy: call.policy,
          policyRef,
          riskTier: effectiveRiskTier,
          ...(run.policyReason ? { reason: run.policyReason } : {}),
        },
      }, run.sessionId)
      throw new HarnessToolError(
        ruleViolation ? 'CONSTRAINT_VIOLATION' : 'TOOL_APPROVAL_REJECTED',
        ruleViolation
          ? `工具 ${run.tool.name} 违反策略规则 ${policyRef}，调用未执行`
          : run.policyReason
            ? `工具 ${run.tool.name} 已被拒绝：${run.policyReason}`
            : `工具 ${run.tool.name} 的策略为拒绝，调用未执行`,
        { policyRef, toolCallId: call.callId, approvalDecision: 'deny' },
      )
    }

    // approval：ask 时请求审批并等待应答；allow 直放（会话级放行也在解析段折成 allow）。
    let decision: ToolApprovalOutcome | undefined
    if (policy === 'ask') {
      const request: ToolConsentRequest<Detail> = {
        requestId: randomUUID(),
        toolId: run.tool.id,
        toolName: run.tool.name,
        reason: 'policy.ask',
        client: run.client,
        riskTier: effectiveRiskTier,
        sessionGrantAllowed: effectiveRiskTier !== 'send',
        ...(run.sessionId ? { sessionId: run.sessionId } : {}),
        ...(run.agentRunId ? { agentRunId: run.agentRunId } : {}),
        ...(run.detail ? { detail: run.detail } : {}),
      }
      if (!run.consent) {
        call.status = 'unavailable'
        call.errorCode = TOOL_ERROR_CODES.approvalUnavailable
        emit(run.events, {
          kind: 'tool/approval',
          payload: { callId: call.callId, decision: 'unavailable', policy: call.policy, policyRef, riskTier: effectiveRiskTier },
        }, run.sessionId)
        throw new HarnessToolError('TOOL_APPROVAL_UNAVAILABLE', `工具 ${run.tool.name} 没有可用的审批应答者`, { policyRef, toolCallId: call.callId, approvalDecision: 'unavailable' })
      }
      let approvalReason: string | undefined
      try {
        const normalized = normalizeToolApprovalReply(await run.consent(request))
        decision = normalized.outcome
        approvalReason = normalized.reason
        if (approvalReason) call.approvalReason = approvalReason
      } catch (error) {
        call.status = 'cancelled'
        throw error
      }
      // 1134：send 风险工具每次调用必须逐次审批；`allowed-session` 降级为 `allowed-once` 且不写放行表。
      let sessionGrantDowngraded = false
      if (decision === 'allowed-session' && effectiveRiskTier === 'send') {
        decision = 'allowed-once'
        sessionGrantDowngraded = true
        call.sessionGrantDowngraded = true
      }
      call.decision = decision
      emit(run.events, {
        kind: 'tool/approval',
        payload: {
          callId: call.callId,
          decision,
          policy: call.policy,
          policyRef,
          riskTier: effectiveRiskTier,
          ...(approvalReason ? { reason: approvalReason } : {}),
          ...(sessionGrantDowngraded ? { sessionGrantDowngraded: true } : {}),
        },
      }, run.sessionId)
      if (decision === 'rejected') {
        call.status = 'rejected'
        call.errorCode = TOOL_ERROR_CODES.approvalRejected
        throw new HarnessToolError('TOOL_APPROVAL_REJECTED', `用户拒绝执行工具 ${run.tool.name}`, {
          policyRef,
          toolCallId: call.callId,
          approvalDecision: 'rejected',
          ...(approvalReason ? { approvalReason } : {}),
        })
      }
      if (decision === 'cancelled') {
        call.status = 'cancelled'
        call.errorCode = TOOL_ERROR_CODES.approvalCancelled
        throw new HarnessToolError('TOOL_APPROVAL_CANCELLED', `工具 ${run.tool.name} 的审批已取消`, {
          policyRef,
          toolCallId: call.callId,
          approvalDecision: 'cancelled',
          ...(approvalReason ? { approvalReason } : {}),
        })
      }
      if (decision === 'unavailable') {
        call.status = 'unavailable'
        call.errorCode = TOOL_ERROR_CODES.approvalUnavailable
        throw new HarnessToolError('TOOL_APPROVAL_UNAVAILABLE', `工具 ${run.tool.name} 的审批暂无应答者`, {
          policyRef,
          toolCallId: call.callId,
          approvalDecision: 'unavailable',
          ...(approvalReason ? { approvalReason } : {}),
        })
      }
      if (decision === 'allowed-session') grants.grant(scope, run.tool.id)
    }

    // guard：工作流准备与前置校验（`prepareWorkflow` 的唯一调用点）。
    let prepared: Prepared
    try {
      prepared = await run.prepare(run.input, run.tool)
    } catch (error) {
      call.status = 'failed'
      if (error instanceof HarnessToolError) call.errorCode = error.code
      emit(run.events, {
        kind: 'tool/result',
        payload: {
          callId: call.callId,
          toolId: call.toolId,
          status: 'failed',
          ...(call.errorCode ? { errorCode: call.errorCode } : {}),
        },
      }, run.sessionId)
      throw error
    }

    call.status = 'running'
    const self = this
    let settled = false
    const execution: ToolExecution<Prepared> = {
      call,
      prepared,
      policy,
      ...(decision ? { decision } : {}),
      async execute<Output>(
        runExecute: (prepared: Prepared) => Promise<Output>,
        post?: (output: Output) => Output | Promise<Output>,
        summarize?: (output: Output) => Record<string, unknown>,
        options?: { signal?: AbortSignal },
      ): Promise<Output> {
        // tools/execute：调用方给出真正的执行体。
        try {
          const output = await runExecute(prepared)
          // tools/post-execute：结果整理（产物计数/终态成形），失败按执行失败结算。
          const settledOutput = post ? await post(output) : output
          self.#settleExecution(call, run, 'succeeded', undefined, summarize ? summarize(settledOutput) : undefined)
          settled = true
          return settledOutput
        } catch (error) {
          const aborted = options?.signal?.aborted
            || run.signal?.aborted
            || (error instanceof HarnessToolError && error.code === 'TOOL_ABORTED')
          const status = aborted ? 'cancelled' : 'failed'
          const errorCode = error instanceof HarnessToolError
            ? error.code
            : aborted ? TOOL_ERROR_CODES.aborted : undefined
          self.#settleExecution(call, run, status, errorCode, undefined)
          settled = true
          throw error
        }
      },
      settle(status, errorCode) {
        if (settled) return
        settled = true
        call.status = status
        if (errorCode) call.errorCode = errorCode
      },
    }
    return execution
  }

  #settleExecution<Input, Prepared, Detail>(
    call: ToolCallRecord,
    run: ToolPipelineRun<Input, Prepared, Detail>,
    status: 'succeeded' | 'failed' | 'cancelled',
    errorCode: string | undefined,
    summary: Record<string, unknown> | undefined,
  ): void {
    // 结算：成功、失败、取消共用一处；每通调用只有一次 tool/result。
    call.status = status
    if (errorCode) call.errorCode = errorCode
    emit(run.events, {
      kind: 'tool/result',
      payload: {
        callId: call.callId,
        toolId: call.toolId,
        status,
        ...(errorCode ? { errorCode } : {}),
        ...(summary ?? {}),
      },
    }, run.sessionId)
  }
}

function throwIfFailedTool(tool: ToolDefinition): void {
  if (!tool.available) {
    throw new HarnessToolError(
      'TOOL_ENVIRONMENT_UNAVAILABLE',
      `工具 ${tool.name} 在当前环境不可用`,
    )
  }
}

/** 事件发射失败不能阻断执行（事件是观测面，不是判定面）。 */
function emit(
  sink: ToolEventSink | undefined,
  event: ToolPipelineEvent,
  sessionId: string | undefined,
): void {
  if (!sink) return
  try {
    sink(event, { sessionId })
  } catch {
    // 忽略：事件写失败不回滚工具执行
  }
}

/** 审批结果闭集（DSH `ApprovalOutcome` 同值；`allowed-session` 是本仓的会话级放行） */
export type ToolApprovalOutcome =
  | 'allowed-once'
  | 'allowed-session'
  | 'rejected'
  | 'cancelled'
  | 'unavailable'

/**
 * 1135：审批回复——兼容既有 5 值闭集字符串与结构化回复（可携带机器原因码，如超时 `timeout`）。
 * 与 `@soforge/harness-core` 的 `ConfirmResult`/`ConfirmReply` 同构——runtime 不依赖 core，故本地定义。
 */
export type ToolApprovalReply = ToolApprovalOutcome | { outcome: ToolApprovalOutcome; reason?: string }

const TOOL_APPROVAL_OUTCOMES: readonly ToolApprovalOutcome[] = [
  'allowed-once',
  'allowed-session',
  'rejected',
  'cancelled',
  'unavailable',
]

function isToolApprovalOutcome(value: unknown): value is ToolApprovalOutcome {
  return typeof value === 'string' && (TOOL_APPROVAL_OUTCOMES as readonly string[]).includes(value)
}

/** 1135：把审批回复归一成结构化结果；非法输入回落 `unavailable`（失败关闭）。 */
export function normalizeToolApprovalReply(reply: ToolApprovalReply | unknown): { outcome: ToolApprovalOutcome; reason?: string } {
  if (typeof reply === 'string') {
    return isToolApprovalOutcome(reply) ? { outcome: reply } : { outcome: 'unavailable' }
  }
  if (typeof reply !== 'object' || reply === null || Array.isArray(reply)) {
    return { outcome: 'unavailable' }
  }
  const candidate = reply as { outcome?: unknown; reason?: unknown }
  if (!isToolApprovalOutcome(candidate.outcome)) return { outcome: 'unavailable' }
  const reason = typeof candidate.reason === 'string' ? candidate.reason.trim() : ''
  return reason ? { outcome: candidate.outcome, reason } : { outcome: candidate.outcome }
}

/** 审批请求：工具名 + 机器原因码 + 展示摘要（摘要只含审批面需要的信息，不含凭据） */
export interface ToolConsentRequest<Detail = unknown> {
  requestId: string
  toolId: string
  toolName: string
  reason: string
  client: string
  /** 1135：本次调用的有效风险等级 */
  riskTier?: ToolRiskTier
  /** 1135：是否允许会话放行（`send` 恒 false） */
  sessionGrantAllowed?: boolean
  sessionId?: string
  agentRunId?: string
  detail?: Detail
}

/** 审批端口：桌面实现走渲染层对话框，其他客户端走原生确认；无应答者返回 `unavailable` */
export type ToolConsentPort<Detail = unknown> = (
  request: ToolConsentRequest<Detail>,
) => Promise<ToolApprovalReply>

export interface ToolPipelineEvent {
  /** `skill/load` 由运行时在装载成功后补发，管道自身只发前三种 */
  kind: 'tool/call' | 'tool/approval' | 'tool/result' | 'skill/load'
  payload: Record<string, unknown>
}

export type ToolEventSink = (
  event: ToolPipelineEvent,
  context: { sessionId?: string },
) => void

export interface ToolCallRecord {
  callId: string
  toolId: string
  toolName: string
  policy: ToolPolicy
  /** 1134：策略求值的命中层机器码（如 `risk.send`、`policy.declared.ask`、`override.allow`） */
  policyRef?: string
  /** 1134：本次调用采用的风险等级 */
  riskTier?: ToolRiskTier
  client: string
  status: 'pending' | 'running' | 'succeeded' | 'failed' | 'rejected' | 'cancelled' | 'unavailable'
  startedAt: string
  sessionId?: string
  agentRunId?: string
  decision?: ToolApprovalOutcome
  /** 1135：`send` 的 `allowed-session` 被降级为 `allowed-once` 时为 true（未写入会话放行表） */
  sessionGrantDowngraded?: boolean
  /** 1135：审批回复携带的原因码（如超时 `timeout`） */
  approvalReason?: string
  errorCode?: string
}

/** 1134：分层策略求值端口（宿主由 `ctx.policy` 提供实现；测试可用纯函数回落）。 */
export interface ToolPolicyEvaluation {
  decision: ToolPolicy
  policyRef: string
  /** 1135：策略服务解析后的有效风险等级（缺省/非法回落声明等级） */
  riskTier?: ToolRiskTier
}

export interface ToolPolicyRequest {
  toolId: string
  declared: ToolPolicy
  riskTier?: ToolRiskTier
  planReadOnly?: boolean
  override?: ToolPolicy
  overrideReason?: string
  sessionGrant?: boolean
  client: string
  sessionId?: string
  agentRunId?: string
}

export interface ToolPolicyPort {
  evaluate(request: ToolPolicyRequest): ToolPolicyEvaluation
}

export interface ToolPipelineRun<Input, Prepared, Detail = unknown> {
  tool: ToolDefinition
  input: Input
  client: string
  sessionId?: string
  agentRunId?: string
  /** 调用方取消信号：审批等待与执行段共用（取消时结算为 cancelled） */
  signal?: AbortSignal
  /** 审批面展示摘要（不含凭据）；进入审批时随请求下发 */
  detail?: Detail
  events?: ToolEventSink
  consent?: ToolConsentPort<Detail>
  grants?: ToolSessionGrants
  /**
   * 调用方策略覆盖（1093 I-05）：规划态只读由宿主显式传 `deny`，仍走同一条管道
   * （`tool/call` → 策略判定 → 拒绝），不提供绕过管道的第二放行路径。
   */
  policyOverride?: ToolPolicy
  /** 覆盖拒绝时的可读原因（进入错误消息与审批事件） */
  policyReason?: string
  /** 1134：规划态只读标记（进入 deny 层，不可被 `override=allow` 覆盖） */
  planReadOnly?: boolean
  /**
   * GUARD 段：工作流准备与前置校验。1093 I-02 起 `prepareWorkflow` 只在这里被调用，
   * 运行时不再直接调用编译器。
   */
  prepare(input: Input, tool: ToolDefinition): Prepared | Promise<Prepared>
}

export interface ToolExecution<Prepared> {
  readonly call: ToolCallRecord
  readonly prepared: Prepared
  readonly policy: ToolPolicy
  readonly decision?: ToolApprovalOutcome
  /** TOOLS/EXECUTE + TOOLS/POST-EXECUTE：执行段拿到的结论进入结算 */
  execute<Output>(
    run: (prepared: Prepared) => Promise<Output>,
    post?: (output: Output) => Output | Promise<Output>,
    summarize?: (output: Output) => Record<string, unknown>,
    options?: { signal?: AbortSignal },
  ): Promise<Output>
  /** 结算（不含成功执行）：取消/异常在 execute 之外发生时由调用方显式落账 */
  settle(status: 'rejected' | 'cancelled' | 'unavailable' | 'failed', errorCode?: string): void
}

export interface ToolExecutionPipelineOptions {
  grants?: ToolSessionGrants
  /** 1134：宿主策略服务端口（缺省走本地分层纯函数） */
  policy?: ToolPolicyPort
}
