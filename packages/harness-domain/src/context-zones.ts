// 1134 M0 治理底座：四区上下文压缩（确定性纯函数，不调用模型）。
//
// 区间口径：
// - `fixed`：第 0 条（system 提示），永不压缩；
// - `fixed-head`：第 1 条（首条用户输入），永不压缩；
// - `active`：末尾 `activeWindow` 条消息，永不压缩；
// - `compressed`：其余较早消息，可被替换为一条确定性摘要。
//
// 保护项（`CONTEXT_PROTECTED_KEYS`）缺失时拒绝压缩且不改消息，由调用方决定是否写起始事件。

export const CONTEXT_ZONES = ['fixed', 'fixed-head', 'compressed', 'active'] as const
export type ContextZone = (typeof CONTEXT_ZONES)[number]

export const CONTEXT_PROTECTED_KEYS = ['system', 'initial-user'] as const
export type ContextProtectedKey = (typeof CONTEXT_PROTECTED_KEYS)[number]

export const DEFAULT_CONTEXT_BUDGET_TOKENS = 24000
export const DEFAULT_CONTEXT_ACTIVE_WINDOW = 4

export interface ContextMessage {
  role: string
  content: string
}

export interface ContextCompactionOptions {
  budgetTokens?: number
  activeWindow?: number
}

export type ContextCompactionSkipReason = 'under-budget' | 'nothing-to-compact' | 'missing-protected-items'

export interface ContextCompactionResult {
  compacted: boolean
  reason?: ContextCompactionSkipReason
  missingProtected?: ContextProtectedKey[]
  messages: readonly ContextMessage[]
  dropped: number
  tokensBefore: number
  tokensAfter: number
  protectedKeys: readonly ContextProtectedKey[]
}

/** 确定性 token 估算：`ceil(字符数 / 4)`。 */
export function tokensEstimate(text: string): number {
  return Math.ceil(text.length / 4)
}

export function contextZoneOf(index: number, total: number, activeWindow: number): ContextZone {
  if (index === 0) return 'fixed'
  if (index === 1) return 'fixed-head'
  const window = Math.max(0, Math.floor(activeWindow))
  if (index >= total - window) return 'active'
  return 'compressed'
}

export interface ProtectedItemsCheck {
  ok: boolean
  missing: ContextProtectedKey[]
}

export function checkProtectedItems(messages: readonly ContextMessage[]): ProtectedItemsCheck {
  const missing: ContextProtectedKey[] = []
  const system = messages[0]
  if (!system || system.role !== 'system' || system.content.trim().length === 0) missing.push('system')
  const initialUser = messages[1]
  if (!initialUser || initialUser.role !== 'user' || initialUser.content.trim().length === 0) missing.push('initial-user')
  return { ok: missing.length === 0, missing }
}

function tokensOf(messages: readonly ContextMessage[]): number {
  let total = 0
  for (const message of messages) total += tokensEstimate(message.content)
  return total
}

function summaryLineOf(message: ContextMessage): string {
  const compact = message.content.replace(/\s+/g, ' ').trim().slice(0, 80)
  return `- ${message.role}: ${compact}`
}

export function compactContextMessages(
  messages: readonly ContextMessage[],
  options: ContextCompactionOptions = {},
): ContextCompactionResult {
  const budgetTokens = options.budgetTokens ?? DEFAULT_CONTEXT_BUDGET_TOKENS
  const activeWindow = options.activeWindow ?? DEFAULT_CONTEXT_ACTIVE_WINDOW
  const tokensBefore = tokensOf(messages)
  const protectedKeys = [...CONTEXT_PROTECTED_KEYS]
  const base = { messages, dropped: 0, tokensBefore, tokensAfter: tokensBefore, protectedKeys }

  if (tokensBefore < budgetTokens) {
    return { ...base, compacted: false, reason: 'under-budget' }
  }
  const protectedCheck = checkProtectedItems(messages)
  if (!protectedCheck.ok) {
    return { ...base, compacted: false, reason: 'missing-protected-items', missingProtected: protectedCheck.missing }
  }

  const total = messages.length
  const compressedIndexes: number[] = []
  for (let index = 2; index < total; index += 1) {
    if (contextZoneOf(index, total, activeWindow) === 'compressed') compressedIndexes.push(index)
  }
  if (compressedIndexes.length === 0) {
    return { ...base, compacted: false, reason: 'nothing-to-compact' }
  }

  const compressedSet = new Set(compressedIndexes)
  const droppedMessages = compressedIndexes.map((index) => messages[index]!)
  const summary: ContextMessage = {
    role: 'user',
    content: [
      `[上下文压缩摘要] 已压缩 ${droppedMessages.length} 条较早消息（确定性本地摘要，未调用模型）：`,
      ...droppedMessages.map(summaryLineOf),
    ].join('\n'),
  }
  const next: ContextMessage[] = []
  for (let index = 0; index < total; index += 1) {
    if (index === 2) next.push(summary)
    if (compressedSet.has(index)) continue
    next.push(messages[index]!)
  }
  const tokensAfter = tokensOf(next)
  return {
    compacted: true,
    messages: next,
    dropped: droppedMessages.length,
    tokensBefore,
    tokensAfter,
    protectedKeys,
  }
}
