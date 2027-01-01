import type { ConfirmOutcome, ConfirmationRequest } from '@soforge/harness-core'
import type { ToolApprovalDecision, ToolApprovalRequest } from '@soforge/harness-protocol'
import { imageTool } from '@soforge/harness-tool'

/**
 * 工具审批面的纯逻辑（1141 I-04 从 `bindings/ipc/tool-ipc.ts` 拆出）：
 * 桌面审批桥（Electron 窗口推送）与 Web 审批桥（SSE 推送）共用同一载荷形状与决策闭集。
 */
export const APPROVAL_DECISIONS: readonly ToolApprovalDecision[] = ['allow-once', 'allow-session', 'reject']

export function approvalPayload(request: ConfirmationRequest): ToolApprovalRequest {
  const tool = imageTool(request.toolId)
  return {
    requestId: request.requestId,
    toolId: request.toolId,
    toolName: tool?.name ?? request.skillName,
    reason: request.reason,
    ...(request.sessionId ? { sessionId: request.sessionId } : {}),
    ...(request.agentRunId ? { agentRunId: request.agentRunId } : {}),
    ...(request.riskTier ? { riskTier: request.riskTier } : {}),
    ...(request.sessionGrantAllowed !== undefined ? { sessionGrantAllowed: request.sessionGrantAllowed } : {}),
  }
}

export function approvalOutcomeOf(decision: ToolApprovalDecision): ConfirmOutcome {
  if (decision === 'allow-once') return 'allowed-once'
  if (decision === 'allow-session') return 'allowed-session'
  return 'rejected'
}
