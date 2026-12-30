import type { ToolDefinition, ToolPolicy, ToolRiskTier } from '@soforge/harness-tool'
import { AgentError } from './preset.ts'

/**
 * 1134 I-11（D-10）→ 1136（W2.2）：Agent 生命周期钩子闭集与 `agent/pre-step` 契约。
 *
 * 闭集四名：`agent/pre-step`、`tools/result`、`compaction_starting`、`compaction_complete`。
 * - 注册返回撤销句柄（`ctx.effect` 同口径可自动撤销）；
 * - `agent/pre-step`（1136 D-02）：输入含阶段、当前能力面与策略摘要；处理器返回
 *   `{ visibleTools?: readonly string[]; promptPatch?: string }`，可见集只能从能力面里收窄；
 *   注册表按处理器取交集并保留 `promptPatch`；越界 id / 非法返回值告警后忽略；
 *   任一处理器抛错或超时（默认 50ms，可配）整轮回落完整能力面并标记 `degraded`；
 * - 其余钩子抛错仅记录（告警）不打断主链。
 */

export const AGENT_HOOK_NAMES = [
  'agent/pre-step',
  'tools/result',
  'compaction_starting',
  'compaction_complete',
] as const

export type AgentHookName = (typeof AGENT_HOOK_NAMES)[number]

export type AgentHookHandler = (payload: never) => unknown

export interface AgentHookRegistryView {
  names(): readonly AgentHookName[]
  handlersOf(name: AgentHookName): readonly AgentHookHandler[]
}

export function isAgentHookName(value: unknown): value is AgentHookName {
  return typeof value === 'string' && (AGENT_HOOK_NAMES as readonly string[]).includes(value)
}

/** 1136：`agent/pre-step` 的阶段闭集（与 domain `SESSION_TOOL_VISIBLE_PHASES` 同值双定义）。 */
export const AGENT_PRE_STEP_PHASES = ['planning', 'executing', 'verifying'] as const
export type AgentPreStepPhase = (typeof AGENT_PRE_STEP_PHASES)[number]

export function isAgentPreStepPhase(value: unknown): value is AgentPreStepPhase {
  return typeof value === 'string' && (AGENT_PRE_STEP_PHASES as readonly string[]).includes(value)
}

/** 1136：`agent/pre-step` 单处理器默认同步超时（毫秒；04 §1.2 延迟预算 P95 ≤ 50ms 的落地默认）。 */
export const DEFAULT_PRE_STEP_TIMEOUT_MS = 50

export interface AgentHookRegistryOptions {
  /** 单个 `agent/pre-step` 处理器的等待上限（毫秒）；非正/非有限/小于 1 回落默认 50 */
  preStepTimeoutMs?: number
}

/** 1136：策略摘要条目（告诉裁剪器当前工具的策略与风险等级，不构成授权）。 */
export interface AgentPolicySummaryEntry {
  toolId: string
  policy: ToolPolicy
  riskTier?: ToolRiskTier
}

export interface AgentPolicySummary {
  policyOverride?: 'allow' | 'ask' | 'deny'
  tools: readonly AgentPolicySummaryEntry[]
}

export interface AgentPreStepPayload {
  runId: string
  presetId: string
  turn: number
  sessionId?: string
  phase: AgentPreStepPhase
  capabilitySurface: readonly ToolDefinition[]
  policySummary: AgentPolicySummary
}

export interface AgentPreStepResult {
  visibleTools?: readonly string[]
  promptPatch?: string
}

export interface AgentPreStepResolution {
  /** 已按能力面顺序过滤后的当轮可见工具 */
  visibleTools: readonly ToolDefinition[]
  visibleToolIds: readonly string[]
  promptPatch?: string
  /** 钩子异常或超时的降级标记（存在时调用方应记治理审计） */
  degraded?: 'error' | 'timeout'
}

const PRE_STEP_TIMEOUT = Symbol('agent-pre-step-timeout')

export class AgentHookRegistry implements AgentHookRegistryView {
  readonly #handlers = new Map<AgentHookName, Set<AgentHookHandler>>()
  readonly #preStepTimeoutMs: number

  constructor(options: AgentHookRegistryOptions = {}) {
    const raw = options.preStepTimeoutMs
    this.#preStepTimeoutMs = typeof raw === 'number' && Number.isFinite(raw) && raw >= 1
      ? Math.floor(raw)
      : DEFAULT_PRE_STEP_TIMEOUT_MS
  }

  /** 当前生效的 `agent/pre-step` 单处理器超时（毫秒）。 */
  get preStepTimeoutMs(): number {
    return this.#preStepTimeoutMs
  }

  register(name: AgentHookName, handler: AgentHookHandler): () => void {
    if (!isAgentHookName(name)) {
      throw new AgentError('invalid_arguments', `钩子名不在闭集：${String(name)}`)
    }
    if (typeof handler !== 'function') {
      throw new AgentError('invalid_arguments', `钩子 ${name} 的处理器必须是函数`)
    }
    const set = this.#handlers.get(name) ?? new Set<AgentHookHandler>()
    set.add(handler)
    this.#handlers.set(name, set)
    let disposed = false
    return () => {
      if (disposed) return
      disposed = true
      const current = this.#handlers.get(name)
      current?.delete(handler)
      if (current && current.size === 0) this.#handlers.delete(name)
    }
  }

  names(): readonly AgentHookName[] {
    return AGENT_HOOK_NAMES.filter((name) => (this.#handlers.get(name)?.size ?? 0) > 0)
  }

  handlersOf(name: AgentHookName): readonly AgentHookHandler[] {
    return [...(this.#handlers.get(name) ?? [])]
  }

  has(name: AgentHookName): boolean {
    return (this.#handlers.get(name)?.size ?? 0) > 0
  }

  /**
   * 1136（D-02／D-03／D-05）：运行 `agent/pre-step` 并解出当轮可见集。
   *
   * - 无处理器：原样返回完整 `capabilitySurface`；
   * - 多处理器：可见集逐次取交集（只收窄），`promptPatch` 按注册顺序拼接；
   * - 越界工具 id / 非数组 `visibleTools` / 非对象返回值：`console.warn` 后忽略对应部分；
   * - 任一处理器抛错或超时：整轮回落完整能力面并丢弃已收集的收窄与 `promptPatch`。
   */
  async runPreStep(payload: AgentPreStepPayload): Promise<AgentPreStepResolution> {
    const base = payload.capabilitySurface
    const baseIds = base.map((tool) => tool.id)
    const baseIdSet = new Set(baseIds)
    const handlers = this.handlersOf('agent/pre-step')
    if (handlers.length === 0) return { visibleTools: base, visibleToolIds: baseIds }
    let allowed = new Set(baseIds)
    const patches: string[] = []
    for (const handler of handlers) {
      let raw: unknown
      try {
        raw = await this.#invokeWithTimeout(handler, payload)
      } catch (error) {
        const timedOut = error === PRE_STEP_TIMEOUT
        console.warn(
          `[hooks] agent/pre-step 钩子${timedOut ? `超时（>${this.#preStepTimeoutMs}ms）` : '失败'}，降级为默认能力面：`
          + `${timedOut ? 'timeout' : errorMessage(error)}`,
        )
        return { visibleTools: base, visibleToolIds: baseIds, degraded: timedOut ? 'timeout' : 'error' }
      }
      if (raw == null) continue
      if (typeof raw !== 'object' || Array.isArray(raw)) {
        console.warn('[hooks] agent/pre-step 钩子返回值不是对象（已忽略）')
        continue
      }
      const result = raw as { visibleTools?: unknown; promptPatch?: unknown }
      if (result.visibleTools !== undefined) {
        if (!Array.isArray(result.visibleTools)) {
          console.warn('[hooks] agent/pre-step 钩子的 visibleTools 不是数组（已忽略）')
        } else {
          const requested = new Set<string>()
          for (const item of result.visibleTools) {
            if (typeof item !== 'string') continue
            const id = item.trim()
            if (!id) continue
            if (!baseIdSet.has(id)) {
              console.warn(`[hooks] agent/pre-step 钩子返回越界工具（已忽略）：${id}`)
              continue
            }
            requested.add(id)
          }
          allowed = new Set([...allowed].filter((id) => requested.has(id)))
        }
      }
      if (typeof result.promptPatch === 'string' && result.promptPatch.trim()) {
        patches.push(result.promptPatch.trim())
      }
    }
    const visibleTools = base.filter((tool) => allowed.has(tool.id))
    const promptPatch = patches.length > 0 ? patches.join('\n\n') : undefined
    return {
      visibleTools,
      visibleToolIds: visibleTools.map((tool) => tool.id),
      ...(promptPatch ? { promptPatch } : {}),
    }
  }

  /** 发射非控制面钩子：逐个调用并捕获异常（仅告警，不打断主链）。 */
  async emit(name: Exclude<AgentHookName, 'agent/pre-step'>, payload: Record<string, unknown>): Promise<void> {
    for (const handler of this.handlersOf(name)) {
      try {
        await (handler as unknown as (input: Record<string, unknown>) => unknown)(payload)
      } catch (error) {
        console.warn(`[hooks] ${name} 钩子失败（已忽略）：${errorMessage(error)}`)
      }
    }
  }

  /** 单个处理器调用 + 超时；超时表现为内部哨兵异常，由 `runPreStep` 转成 `degraded:'timeout'`。 */
  async #invokeWithTimeout(handler: AgentHookHandler, payload: AgentPreStepPayload): Promise<unknown> {
    const tracked = Promise.resolve().then(() => (handler as unknown as (input: AgentPreStepPayload) => unknown)(payload))
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<typeof PRE_STEP_TIMEOUT>((resolve) => {
      timer = setTimeout(() => resolve(PRE_STEP_TIMEOUT), this.#preStepTimeoutMs)
    })
    try {
      const winner = await Promise.race([tracked, timeout])
      if (winner === PRE_STEP_TIMEOUT) throw PRE_STEP_TIMEOUT
      return winner
    } finally {
      if (timer !== undefined) clearTimeout(timer)
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
