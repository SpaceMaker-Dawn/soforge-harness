import { isAgentTerminationReason, type AgentTerminationReason } from '@soforge/harness-protocol'

/**
 * 1134 I-11：循环状态闭集与事件载荷。
 *
 * 状态只用于事件/投影（`SessionProjection.loop`）：`thinking`（模型决策中）→ `acting`（执行工具调用）
 * → `verifying`（完成候选送验证器）→ `settled`（终态已定）。
 */

export const AGENT_LOOP_STATES = ['thinking', 'acting', 'verifying', 'settled'] as const

export type AgentLoopState = (typeof AGENT_LOOP_STATES)[number]

export interface AgentLoopStateEvent {
  kind: 'loop/state'
  payload: {
    runId: string
    state: AgentLoopState
    turn: number
    maxTurns: number
  }
}

export interface AgentLoopVerifyEventPayload {
  runId: string
  turn: number
  verifierId: string
  passed: boolean
  retryable?: boolean
  reason?: string
  terminationReason?: AgentTerminationReason
}

export interface AgentLoopVerifyEvent {
  kind: 'loop/verify'
  payload: AgentLoopVerifyEventPayload & Record<string, unknown>
}

export function isAgentLoopState(value: unknown): value is AgentLoopState {
  return typeof value === 'string' && (AGENT_LOOP_STATES as readonly string[]).includes(value)
}

export function loopStateEvent(
  runId: string,
  state: AgentLoopState,
  turn: number,
  maxTurns: number,
): AgentLoopStateEvent {
  return { kind: 'loop/state', payload: { runId, state, turn, maxTurns } }
}

export function loopVerifyEvent(payload: {
  runId: string
  turn: number
  verifierId: string
  passed: boolean
  retryable?: boolean
  reason?: string
  terminationReason?: AgentTerminationReason
}): AgentLoopVerifyEvent {
  const reason = typeof payload.reason === 'string' && payload.reason ? payload.reason : undefined
  const terminationReason = isAgentTerminationReason(payload.terminationReason) ? payload.terminationReason : undefined
  return {
    kind: 'loop/verify',
    payload: {
      runId: payload.runId,
      turn: payload.turn,
      verifierId: payload.verifierId,
      passed: payload.passed === true,
      ...(typeof payload.retryable === 'boolean' ? { retryable: payload.retryable } : {}),
      ...(reason ? { reason } : {}),
      ...(terminationReason ? { terminationReason } : {}),
    },
  }
}
