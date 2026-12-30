import type { ToolDefinition } from '@soforge/harness-tool'
import { AgentError } from './preset.ts'

/**
 * 1134 I-11（D-10）：Agent 生命周期钩子闭集。
 *
 * 闭集四名：`agent/pre-step`、`tools/result`、`compaction_starting`、`compaction_complete`。
 * - 注册返回撤销句柄（`ctx.effect` 同口径可自动撤销）；
 * - `agent/pre-step` 可返回替换后的能力面；任一 handler 抛错时整轮降级为原能力面并继续运行；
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

export interface AgentPreStepPayload {
  agentRunId: string
  presetId: string
  turn: number
  surface: readonly ToolDefinition[]
}

export class AgentHookRegistry implements AgentHookRegistryView {
  readonly #handlers = new Map<AgentHookName, Set<AgentHookHandler>>()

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
   * 运行 `agent/pre-step`：按注册顺序依次调用，handler 返回工具数组时作为下一轮生效能力面。
   * 任一 handler 抛错即返回**原能力面**（降级而非中断）；返回值恒为调用方传入的基线或有效替换。
   */
  async runPreStep(payload: AgentPreStepPayload): Promise<readonly ToolDefinition[]> {
    const handlers = this.handlersOf('agent/pre-step')
    if (handlers.length === 0) return payload.surface
    let surface: readonly ToolDefinition[] = payload.surface
    for (const handler of handlers) {
      try {
        const result = await (handler as unknown as (input: AgentPreStepPayload) => unknown)({ ...payload, surface })
        if (Array.isArray(result)) surface = result as readonly ToolDefinition[]
      } catch (error) {
        console.warn(`[hooks] agent/pre-step 钩子失败，降级为原能力面：${errorMessage(error)}`)
        return payload.surface
      }
    }
    return surface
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
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
