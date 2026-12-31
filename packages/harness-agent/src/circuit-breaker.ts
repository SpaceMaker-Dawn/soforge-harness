/**
 * 1134 I-11（D-06）：连续失败熔断。
 *
 * - 同一工具连续失败计数，任一成功调用清零；
 * - 达到阈值 `K=3` 触发熔断；
 * - 权限拒绝（`TOOL_APPROVAL_REJECTED`）与约束违例（`invalid_arguments`）即时触发（不等计数）；
 * - 熔断不清理已落盘事件、台账或产物：由循环侧抛 `AgentError('execution_failed', ...)` 并携带
 *   `terminationReason:'circuit_broken'`。
 */

export const CIRCUIT_BREAKER_THRESHOLD = 3

/** 即时熔断的错误码闭集：权限拒绝与约束违例（AgentError／HarnessToolError 的 code 同形取字面）。 */
export const CIRCUIT_BREAKER_IMMEDIATE_CODES = ['TOOL_APPROVAL_REJECTED', 'invalid_arguments', 'CONSTRAINT_VIOLATION'] as const

export interface CircuitBreakerFailureVerdict {
  tripped: boolean
  toolId: string
  count: number
  threshold: number
  immediate: boolean
}

export class AgentCircuitBreaker {
  readonly #threshold: number
  readonly #failures = new Map<string, number>()

  constructor(threshold: number = CIRCUIT_BREAKER_THRESHOLD) {
    const normalized = Number.isInteger(threshold) && threshold >= 1 ? threshold : CIRCUIT_BREAKER_THRESHOLD
    this.#threshold = normalized
  }

  get threshold(): number {
    return this.#threshold
  }

  consecutiveFailures(toolId: string): number {
    return this.#failures.get(toolId) ?? 0
  }

  /** 成功调用清零该工具的连续失败计数。 */
  recordSuccess(toolId: string): void {
    this.#failures.delete(toolId)
  }

  /** 记录一次工具失败；返回是否触发熔断（即时码或连续计数达到阈值）。 */
  recordFailure(toolId: string, error: unknown): CircuitBreakerFailureVerdict {
    const code = errorCodeOf(error)
    const immediate = typeof code === 'string'
      && (CIRCUIT_BREAKER_IMMEDIATE_CODES as readonly string[]).includes(code)
    const count = (this.#failures.get(toolId) ?? 0) + 1
    this.#failures.set(toolId, count)
    return {
      tripped: immediate || count >= this.#threshold,
      toolId,
      count,
      threshold: this.#threshold,
      immediate,
    }
  }

  reset(): void {
    this.#failures.clear()
  }
}

export function errorCodeOf(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === 'string' ? code : undefined
}
