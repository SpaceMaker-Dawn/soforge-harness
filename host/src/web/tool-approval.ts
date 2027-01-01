import type { ConfirmReply, ConfirmationRequest } from '@soforge/harness-core'
import type { ToolApprovalDecision } from '@soforge/harness-protocol'
import { IPC } from '@soforge/harness-protocol'
import type { IpcHandle } from '../main/bindings/ipc/contract'
import { APPROVAL_DECISIONS, approvalOutcomeOf, approvalPayload } from '../main/tool-approval-core'

/**
 * Web 宿主工具审批面（1141 I-07）：与桌面 `createToolApprovalBridge` 同语义——
 * 推出 `ToolApprovalRequest`、等待 `tool:approval-decide` 回传、到点按 `unavailable` + `timeout` 结算；
 * 差别只在推送通道：这里是 SSE 事件流而不是 Electron 窗口 `webContents.send`。
 */
export const WEB_APPROVAL_WAIT_MS = 5 * 60 * 1000

export interface WebApprovalOptions {
  emit(channel: string, payload: unknown): void
  timeoutMs?: number
  onPending?(): void
}

export interface WebApprovalController {
  request(request: ConfirmationRequest): Promise<ConfirmReply>
  decide(requestId: unknown, decision: unknown): boolean
  settleAll(reply: ConfirmReply): void
  pendingCount(): number
}

export function createWebApprovalController(options: WebApprovalOptions): WebApprovalController {
  const waitMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : WEB_APPROVAL_WAIT_MS
  const pending = new Map<string, (reply: ConfirmReply) => void>()

  const request = (input: ConfirmationRequest): Promise<ConfirmReply> =>
    new Promise<ConfirmReply>((resolve) => {
      let settled = false
      const timer = setTimeout(() => finish({ outcome: 'unavailable', reason: 'timeout' }), waitMs)
      const finish = (reply: ConfirmReply) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        pending.delete(input.requestId)
        resolve(reply)
      }
      pending.set(input.requestId, finish)
      try {
        options.emit(IPC.toolApprovalEvent, approvalPayload(input))
        options.onPending?.()
      } catch {
        finish('unavailable')
      }
    })

  return {
    request,
    decide: (requestId, decision) => {
      if (typeof requestId !== 'string' || !requestId) throw new Error('审批请求标识不合法')
      if (!APPROVAL_DECISIONS.includes(decision as ToolApprovalDecision)) throw new Error('审批决策不合法')
      const finish = pending.get(requestId)
      if (!finish) return false
      finish(approvalOutcomeOf(decision as ToolApprovalDecision))
      return true
    },
    settleAll: (reply) => {
      for (const finish of [...pending.values()]) finish(reply)
    },
    pendingCount: () => pending.size,
  }
}

/** `tool:approval-decide`：消费一次等待（`requestId` 只能用一次），未知/过期请求返回 false。 */
export function registerWebToolIpc(handle: IpcHandle, approval: WebApprovalController): void {
  handle(IPC.toolApprovalDecide, (_event, requestId, decision) => approval.decide(requestId, decision))
}
