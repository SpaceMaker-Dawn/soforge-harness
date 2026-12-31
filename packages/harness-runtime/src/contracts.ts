import type { HarnessErrorCode, HarnessRunStatus } from '@soforge/harness-protocol'

/**
 * 当前代线上契约的类型唯一定义源在 harness-protocol（B7 单源接线）；
 * 本文件 re-export 供运行时与 MCP 传输使用，并保留运行时自有形状：
 * 协议版本串、审计条目与 HarnessToolError。
 * 冻结的发射面（10 类错误码）是 protocol 错误分类的子集。
 */
export type {
  ComfyEvent,
  ComfyImageRef,
  ComfyProbeResult,
  ComfyQueueResult,
  ComfyStopResult,
  HarnessErrorCode,
  HarnessImageResult,
  HarnessInvokeArguments,
  HarnessReferenceInput,
  HarnessRunError,
  HarnessRunSnapshot,
  HarnessRunStatus,
  HarnessSkillDescriptor,
  HarnessSkillKind,
  HarnessSkillParameter,
} from '@soforge/harness-protocol'

export const HARNESS_PROTOCOL_VERSIONS = [
  '2025-03-26',
  '2025-06-18',
  '2025-11-25',
  '2026-07-28',
] as const

export type HarnessProtocolVersion = (typeof HARNESS_PROTOCOL_VERSIONS)[number]

export type HarnessAuditKind =
  | 'tool'
  | 'approval'
  | 'policy'
  | 'agents.run'
  | 'skill'
  | 'preset'
  | 'memory'
  | 'governance'

export type HarnessAuditDecision =
  | 'allow'
  | 'ask'
  | 'deny'
  | 'allowed-once'
  | 'allowed-session'
  | 'rejected'
  | 'cancelled'
  | 'unavailable'

export interface HarnessAuditEntry {
  time: string
  client: string
  tool: string
  skillId?: string
  /** 1127 C 档：目录化预设包的归因位（`presets.trust` 行）；可选——历史审计行没有该键。 */
  presetId?: string
  runId?: string
  confirmation?: 'allowed' | 'denied'
  status?: HarnessRunStatus
  errorCode?: HarnessErrorCode | string
  /** 1134：闭键扩展（归因/策略/终态）；1135：16→17。 */
  kind?: HarnessAuditKind
  sessionId?: string
  toolCallId?: string
  agentId?: string
  policyRef?: string
  decision?: HarnessAuditDecision
  terminationReason?: string
  /** 1135：审批/风险归因原因码（如 `timeout`、`session-grant-downgraded`）；可选——历史审计行没有该键。 */
  reason?: string
}

export class HarnessToolError extends Error {
  readonly code: HarnessErrorCode
  /** 1134：审批/策略拒绝时携带的归因（进入审计行；不参与错误消息） */
  readonly policyRef?: string
  readonly toolCallId?: string
  readonly approvalDecision?: HarnessAuditDecision
  /** 1135：审批原因码（如超时 `timeout`）；进入审计行 `reason` */
  readonly approvalReason?: string
  /** 1137：显式覆盖的可重试性（缺省由序列化边界按 `describeError` 填充） */
  readonly retryable?: boolean
  /** 1137：显式覆盖的可操作建议（缺省由序列化边界按 `describeError` 填充） */
  readonly hint?: string

  constructor(
    code: HarnessErrorCode,
    message: string,
    details?: {
      policyRef?: string
      toolCallId?: string
      approvalDecision?: HarnessAuditDecision
      approvalReason?: string
      retryable?: boolean
      hint?: string
    },
  ) {
    super(message)
    this.name = 'HarnessToolError'
    this.code = code
    if (details?.policyRef) this.policyRef = details.policyRef
    if (details?.toolCallId) this.toolCallId = details.toolCallId
    if (details?.approvalDecision) this.approvalDecision = details.approvalDecision
    if (details?.approvalReason) this.approvalReason = details.approvalReason
    if (typeof details?.retryable === 'boolean') this.retryable = details.retryable
    if (details?.hint) this.hint = details.hint
  }
}
