// 1114 I-04／I-05：轮次事件的写侧载荷与读侧历史装配——都是纯函数，落库与取数在宿主。
//
// 为什么在领域包而不是宿主：历史装配的正确性只依赖「轮次序列 + 两个上限」，与 SQLite、
// 账号、IPC 都无关。放在这里，宿主那一层只剩「读事件 → 调本文件 → 拼进 messages」三步，
// 越界与超限的判据能直接单测（1114 实施方案 §3.2「历史超限」行的可复算形态）。
//
// 两条不变量：
// 1. **模型可见 ⟺ 已记录**：本文件只吃 `turn/user`／`turn/assistant` 折叠出来的轮次，
//    不吃运行表、不吃渲染层状态——凡进入模型请求的内容都能从会话日志重放。
// 2. **截断不丢整轮**：轮数上限（`rounds`）之外才是「丢整轮」，且以 `droppedRounds` 显式回报；
//    字符预算（`maxChars`）只在**保留轮内部**切正文，不会把某一边切没，
//    所以「按轮数与字符上限截断后请求，不静默丢整轮」成立。
//    成立前提是装载处校验 `rounds * AGENT_HISTORY_MIN_CHARS_PER_ROUND <= maxChars`（见 `agentHistoryLimitsReject`）。

import {
  SESSION_EVENT_MAX_BYTES,
  type SessionEventInput,
  type SessionTurnItem,
  type SessionTurnRole,
} from './session-projection.ts'

const encoder = new TextEncoder()

/** 轮次正文进事件时的字节预算：给 `runId`／`presetId` 与 JSON 包装留出余量（上限是 `SESSION_EVENT_MAX_BYTES`）。 */
export const SESSION_TURN_TEXT_MAX_BYTES = Math.floor(SESSION_EVENT_MAX_BYTES * 0.75)
/** 正文被字节预算切过时留下的标记（写侧） */
export const SESSION_TURN_CLIP_MARKER = '\n……（超出单条事件上限，正文按字节截断）'
/** 历史装配里单条消息被切过时留下的标记（读侧） */
export const AGENT_HISTORY_CLIP_MARKER = '……（历史超长，本条按字符截断）'
/**
 * 一轮至少要不留空的字符数（截断标记 16 字 + 正文余量 8 字）。
 * 装载处用它校验「保留 N 轮时预算装得下」，本文件的均摊下界才成立。
 */
export const AGENT_HISTORY_MIN_CHARS_PER_ROUND = 24

export type AgentHistoryRole = SessionTurnRole

export interface AgentHistoryMessage {
  role: AgentHistoryRole
  content: string
}

/** 轮次 kind 的反向映射（写侧单点，避免宿主各写一遍字面）。 */
function sessionTurnEventKind(role: SessionTurnRole): string {
  return role === 'user' ? 'turn/user' : 'turn/assistant'
}

/** 按 UTF-8 字节预算切正文：逐码位累加，切点永不落在代理对中间（孤立高位会让事件载荷不是合法 JSON）。 */
function clipTurnText(text: string, budget: number): { text: string; clipped: boolean } {
  if (encoder.encode(text).byteLength <= budget) return { text, clipped: false }
  const markerBytes = encoder.encode(SESSION_TURN_CLIP_MARKER).byteLength
  const room = Math.max(0, budget - markerBytes)
  const parts: string[] = []
  let used = 0
  for (const char of text) {
    const cost = encoder.encode(char).byteLength
    if (used + cost > room) break
    parts.push(char)
    used += cost
  }
  return { text: parts.join('') + SESSION_TURN_CLIP_MARKER, clipped: true }
}

/**
 * 轮次事件的载荷（写侧单点）：正文超 `SESSION_TURN_TEXT_MAX_BYTES` 时按字节截断而不是拒写——
 * 粘贴长文的运行不该因为「记不下」而失败，但事件也不能越出存储面的单条上限。
 */
export function sessionTurnEventInput(
  role: SessionTurnRole,
  input: { text: string; runId?: string; presetId?: string },
): SessionEventInput {
  const clipped = clipTurnText(input.text, SESSION_TURN_TEXT_MAX_BYTES)
  return {
    kind: sessionTurnEventKind(role),
    payload: {
      role,
      text: clipped.text,
      ...(input.runId ? { runId: input.runId } : {}),
      ...(input.presetId ? { presetId: input.presetId } : {}),
    },
  }
}

export interface AgentHistoryLimits {
  /** 保留最近多少轮（一问一答为一轮） */
  rounds: number
  /** 整段历史的字符预算（不含角色标签，均摊到每条保留消息） */
  maxChars: number
}

/** 配置非法时的拒绝原因；宿主在装载处据此回落默认值。 */
export type AgentHistoryLimitReject = 'roundsNonPositive' | 'maxCharsNonPositive' | 'budgetBelowRounds'

export function agentHistoryLimitsReject(limits: AgentHistoryLimits): AgentHistoryLimitReject | null {
  if (!Number.isInteger(limits.rounds) || limits.rounds < 1) return 'roundsNonPositive'
  if (!Number.isInteger(limits.maxChars) || limits.maxChars < 1) return 'maxCharsNonPositive'
  if (limits.rounds * AGENT_HISTORY_MIN_CHARS_PER_ROUND > limits.maxChars) return 'budgetBelowRounds'
  return null
}

/** 一轮 = 一枚用户输入 ＋ 它之后最后一条助手终稿（同轮多枚助手事件只取最后一条，运行重放不双计）。 */
interface HistoryRound {
  user: SessionTurnItem | null
  assistant: SessionTurnItem | null
}

function roundsOf(turns: readonly SessionTurnItem[]): HistoryRound[] {
  const rounds: HistoryRound[] = []
  let current: HistoryRound | null = null
  for (const item of turns) {
    if (item.role === 'user') {
      current = { user: item, assistant: null }
      rounds.push(current)
    } else if (!current) {
      // 先有助手轮（历史会话补齐／异常序）：自成一轮，只有回复没有输入
      current = { user: null, assistant: item }
      rounds.push(current)
    } else {
      current.assistant = item
    }
  }
  return rounds
}

/** 单条消息的字符切片：预算不够放标记时按预算硬切，绝不越出均摊位。 */
function clipHistoryChars(text: string, budget: number): { content: string; clipped: boolean } {
  if (text.length <= budget) return { content: text, clipped: false }
  if (budget <= AGENT_HISTORY_CLIP_MARKER.length) {
    return { content: text.slice(0, Math.max(0, budget)), clipped: true }
  }
  return { content: text.slice(0, budget - AGENT_HISTORY_CLIP_MARKER.length) + AGENT_HISTORY_CLIP_MARKER, clipped: true }
}

export interface AgentHistoryAssembly extends AgentHistoryLimits {
  /** 拼进模型消息的前缀（按 `seq` 升序） */
  messages: AgentHistoryMessage[]
  /** 折叠到的轮次总数（含被轮数上限丢掉的那些） */
  totalRounds: number
  /** 因轮数上限被丢掉的整轮数——「丢整轮」只在这一处发生，且必须可见 */
  droppedRounds: number
  /** 因字符预算被切过正文的条数 */
  clippedMessages: number
  /** 组装后的实际字符数（不含角色标签），恒 ≤ `maxChars` */
  chars: number
}

/**
 * 从折叠出的轮次序列重建模型历史前缀（1114 I-05）。
 *
 * 口径：
 * - `excludeRunId` 摘掉本次运行自己写入的轮次（宿主在首次持久化时就记用户轮，
 *   不排除会把当前输入重复喂给模型）；
 * - 轮数上限从**最新**往回数，丢掉的是最旧整轮，并以 `droppedRounds` 回报；
 * - 字符预算按保留条数**均摊**（每条 `floor(maxChars / 条数)`），所以每条都留得住、
 *   整段总和恒 ≤ `maxChars`，不会因为超限而整轮消失；
 * - 空正文由折叠层整条丢弃（`foldSessionEvents` 的轮次支），本函数不再判空——两条腿只在一处判。
 */
export function agentHistoryOf(
  turns: readonly SessionTurnItem[],
  options: AgentHistoryLimits & { excludeRunId?: string },
): AgentHistoryAssembly {
  const excluded = options.excludeRunId
    ? turns.filter((item) => item.runId !== options.excludeRunId)
    : [...turns]
  const rounds = roundsOf(excluded)
  const kept = rounds.slice(Math.max(0, rounds.length - options.rounds))
  const items = kept
    .map((round) => [round.user, round.assistant].filter((item): item is SessionTurnItem => item !== null))
    .flat()
  const perItem = items.length > 0 ? Math.floor(options.maxChars / items.length) : options.maxChars
  const messages: AgentHistoryMessage[] = []
  let clippedMessages = 0
  let chars = 0
  for (const item of items) {
    const clipped = clipHistoryChars(item.text, perItem)
    if (clipped.clipped) clippedMessages += 1
    chars += clipped.content.length
    messages.push({ role: item.role, content: clipped.content })
  }
  return {
    messages,
    rounds: options.rounds,
    maxChars: options.maxChars,
    totalRounds: rounds.length,
    droppedRounds: Math.max(0, rounds.length - kept.length),
    clippedMessages,
    chars,
  }
}
