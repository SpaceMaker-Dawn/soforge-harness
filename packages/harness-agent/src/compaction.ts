/**
 * 1134 I-11（D-07）：上下文压缩端口（由宿主从 `ctx.compaction` 与 domain 纯函数组装注入）。
 *
 * Agent 包不 import `harness-domain`（六层依赖矩阵禁止），因此这里只声明结构端口；
 * 纯函数 `compactContextMessages` 在 domain 实现，宿主的 `context-compaction` 适配器负责接线。
 */

export interface AgentCompactionMessage {
  role: string
  content: string
}

export interface AgentCompactionConfig {
  budgetTokens: number
  activeWindow: number
}

export interface AgentCompactionResult {
  compacted: boolean
  reason?: string
  missingProtected?: readonly string[]
  messages: readonly AgentCompactionMessage[]
  dropped: number
  tokensBefore: number
  tokensAfter: number
  protectedKeys?: readonly string[]
}

export interface AgentCompactionPort {
  readonly enabled: boolean
  readonly budgetTokens: number
  readonly activeWindow: number
  compact(messages: readonly AgentCompactionMessage[], config: AgentCompactionConfig): AgentCompactionResult
}
