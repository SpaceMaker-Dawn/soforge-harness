import type { PromptOrganizeUsage } from '@desktop/shared/ipc'

/**
 * 1081：会话级 AI 上下文用量（仅内存，不落库）。
 * 口径：成功整理的 `promptTokens + completionTokens` 累计 ÷ 模型上下文窗口；
 * 供应商未返回 usage 时按字符启发式估算。窗口映射为静态表，未命中默认 64K。
 */

export const DEFAULT_CONTEXT_WINDOW = 65536

interface WindowRule {
  match: RegExp
  window: number
}

// 具体窗口标识（8k/32k/128k）先于厂商前缀匹配；扩充只增条目
const WINDOW_RULES: readonly WindowRule[] = [
  { match: /moonshot-v1-8k/, window: 8192 },
  { match: /moonshot-v1-32k/, window: 32768 },
  { match: /moonshot-v1-128k/, window: 131072 },
  { match: /gpt-4o/, window: 128000 },
  { match: /gpt-4\.1/, window: 128000 },
  { match: /deepseek/, window: 65536 },
  { match: /llama3\.1/, window: 131072 },
  { match: /glm-4/, window: 131072 },
  { match: /qwen/, window: 131072 },
  { match: /minimax/, window: 1000000 },
]

export function modelContextWindow(model: string | null | undefined): number {
  const id = (model ?? '').trim().toLowerCase()
  if (!id) return DEFAULT_CONTEXT_WINDOW
  return WINDOW_RULES.find((rule) => rule.match.test(id))?.window ?? DEFAULT_CONTEXT_WINDOW
}

const CJK_PATTERN = /[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/

/** CJK 按 1 字≈1 token，其余 4 字符≈1 token，向上取整 */
export function estimateTokens(text: string): number {
  if (!text) return 0
  let cjk = 0
  let total = 0
  for (const char of text) {
    total += 1
    if (CJK_PATTERN.test(char)) cjk += 1
  }
  return cjk + Math.ceil((total - cjk) / 4)
}

export interface AiContextUsage {
  percent: number
  usedTokens: number
  windowTokens: number
  model: string | null
  /** 任一次记录为估算（供应商未返回 usage） */
  estimated: boolean
}

interface SessionUsageEntry {
  tokens: number
  model: string | null
  estimated: boolean
}

const sessionUsage = new Map<string, SessionUsageEntry>()

/**
 * 1116：会话正文占用（token 估算）。
 *
 * 为什么需要它：`recordAiUsage` 的唯一生产调用点在「提示词整理」腿上，智能体对话链
 * 从不记账（`AgentTextCompletion` 没有用量位、宿主也不透传 `LlmResult.usage`），
 * 于是电池条在任何真实对话里恒为 0%。这里改用**渲染层看得见的事实**：线程内的用户消息
 * 与智能体回答正文 + 输入框待发消息，按同一套字符启发式折算。
 * 口径是「这段对话本身有多大」，不含系统提示词与工具目录开销——`estimated` 因此恒为真。
 */
export function transcriptTokens(
  texts: readonly (string | null | undefined)[],
): number {
  let tokens = 0
  for (const text of texts) {
    if (typeof text === 'string' && text) tokens += estimateTokens(text)
  }
  return tokens
}

export function recordAiUsage(
  sessionId: string,
  model: string,
  usage: PromptOrganizeUsage | undefined,
  sourceText: string,
  organizedText: string,
): void {
  const id = sessionId.trim()
  if (!id) return
  const promptTokens = usage?.promptTokens
  const completionTokens = usage?.completionTokens
  const estimated = promptTokens === undefined && completionTokens === undefined
  const tokens = estimated
    ? estimateTokens(sourceText) + estimateTokens(organizedText)
    : Math.max(0, promptTokens ?? 0) + Math.max(0, completionTokens ?? 0)
  if (tokens <= 0) return
  const current = sessionUsage.get(id)
  sessionUsage.set(id, {
    tokens: (current?.tokens ?? 0) + tokens,
    model: model.trim() || current?.model || null,
    estimated: Boolean(current?.estimated) || estimated,
  })
}

/**
 * 读数取两腿的较大值：上游报过的累计用量（整理腿记账）与本地可见的会话正文占用。
 * 只给 `conversation` 时后一腿不参与，行为与 1081 逐字同形（既有用例不破）。
 */
export function sessionContextUsage(
  sessionId: string | null | undefined,
  fallbackModel: string | null,
  conversation?: readonly (string | null | undefined)[],
): AiContextUsage {
  const entry = sessionId ? sessionUsage.get(sessionId) : undefined
  const model = entry?.model ?? fallbackModel
  const windowTokens = modelContextWindow(model)
  const recorded = entry?.tokens ?? 0
  const transcript = conversation ? transcriptTokens(conversation) : 0
  const usedTokens = Math.max(recorded, transcript)
  // 非零用量至少显示 1%，避免一次整理后仍停在 0%
  const percent =
    usedTokens > 0
      ? Math.min(100, Math.max(1, Math.round((usedTokens / windowTokens) * 100)))
      : 0
  return {
    percent,
    usedTokens,
    windowTokens,
    model,
    estimated: Boolean(entry?.estimated) || transcript > recorded,
  }
}

export function clearSessionUsage(sessionId: string): void {
  sessionUsage.delete(sessionId)
}

export function clearAllUsage(): void {
  sessionUsage.clear()
}
