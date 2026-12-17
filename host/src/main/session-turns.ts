// 1114 I-04／I-05：轮次事件的宿主写侧与历史读侧。
//
// 分工：纯逻辑（载荷形制、截断与均摊）在 `@soforge/harness-domain` 的 `session-history.ts`，
// 本文件只做「读哪张表、写哪张表、终稿从哪个字段取」——会话事件的唯一权威仍是 `session_events`，
// 不给轮次另建表、也不从 `agent_runs.input_json` 反推（「模型可见 ⟺ 已记录」）。
//
// 写侧口径（与实施方案 I-04 的「派发运行前追加用户轮、结算后追加助手轮」同义，落点差一处见 §7 偏差表）：
// - 用户轮随**首次持久化**落（此时才存在 `agentRunId`，事件要带它作归因与排除键）；
// - 助手轮随**终态持久化**落，且只在 `succeeded` 时落：取消／失败的半截正文留在运行记录与
//   界面气泡里，但不进历史——把没收口的话喂给下一轮，等于让模型把自己的失败当既成事实。
// - 两枚写入都按 `(runId, role)` 幂等：`persistRun` 在同一终态上可能被调用多次（取消与结算竞态），
//   重复事件会让折叠出双份轮次。

import {
  agentHistoryLimitsReject,
  agentHistoryOf,
  projectSession,
  sessionTurnEventInput,
  type AgentHistoryLimits,
} from '@soforge/harness-domain'
import { DEFAULT_APP_CONFIG, type AppAgentConfig } from '@soforge/harness-protocol'
import type { AgentRunSnapshot, AgentRunInput } from '@soforge/harness-protocol'
import type { WorkspaceDb } from './workspace-db'

/** 本文件需要的最小存储面（便于用例只挂两枚方法）。 */
export type TurnStore = Pick<WorkspaceDb, 'listSessionEvents' | 'projectSession' | 'appendSessionEvents'>

/** 终稿取文：与渲染层 `agentAnswerOf` 同口径——从后往前取第一条带非空 `output.text` 的步骤（D-04：结算步是事实源）。 */
export function settledAnswerTextOf(snapshot: Pick<AgentRunSnapshot, 'steps'>): string {
  for (let index = snapshot.steps.length - 1; index >= 0; index -= 1) {
    const text = (snapshot.steps[index]?.output as { text?: unknown } | undefined)?.text
    if (typeof text === 'string' && text.trim()) return text
  }
  return ''
}

/** 运行载荷里的会话归属；无归属（MCP 面、无会话调用）即整条轮次面不参与。 */
export function turnSessionIdOf(input: Pick<AgentRunInput, 'sessionId'>): string {
  return typeof input.sessionId === 'string' ? input.sessionId.trim() : ''
}

/**
 * 追加一枚轮次事件（幂等）。
 *
 * 正文为空即不写：没有内容可重放的轮次只会让历史里凭空多一条空气泡。
 * 写入失败（会话被删、事件总量封顶）由调用方决定可见性，本函数按原样抛出。
 */
export function appendTurnEvent(
  db: TurnStore,
  userId: string,
  sessionId: string,
  role: 'user' | 'assistant',
  turn: { text: string; runId: string; presetId?: string },
): boolean {
  if (!sessionId || !turn.text.trim()) return false
  const turns = db.projectSession(userId, sessionId).turns
  if (turns.items.some((item) => item.role === role && item.runId === turn.runId)) return false
  db.appendSessionEvents(userId, sessionId, [
    sessionTurnEventInput(role, { text: turn.text, runId: turn.runId, ...(turn.presetId ? { presetId: turn.presetId } : {}) }),
  ])
  return true
}

/**
 * 按会话重建模型历史前缀（1114 I-05）。
 *
 * `events` 面是权威：先折叠再装配，本函数不读运行表、不读渲染层状态。
 * 没有轮次事件（首条会话、历史会话）即空数组——不带前缀的消息形状与改动前逐字一致。
 */
export function readAgentHistory(
  db: TurnStore,
  userId: string,
  sessionId: string,
  excludeRunId: string,
  limits: AgentHistoryLimits,
): ReturnType<typeof agentHistoryOf> {
  const events = db.listSessionEvents(userId, sessionId)
  return agentHistoryOf(projectSession(events).turns.items, { ...limits, excludeRunId })
}

/**
 * 装载处校验历史上限（1114 实施方案 §4「冻结数值」行：数值进配置、装载处校）。
 *
 * 单键越界在 `normalizeAppConfigPatch` 已整键丢弃，这里校的是**跨字段**下界：
 * `rounds × 每轮最少留字数 ≤ maxChars`。不成立时整段回落内置默认并留痕——
 * 不接受「`historyRounds: 0` 把上下文关掉」这类形制静默生效，也不自己造一套没人声明过的默认值。
 */
export function resolveAgentHistoryLimits(agent: Partial<AppAgentConfig> | undefined): AgentHistoryLimits {
  const limits: AgentHistoryLimits = {
    rounds: agent?.historyRounds ?? DEFAULT_APP_CONFIG.agent.historyRounds,
    maxChars: agent?.historyMaxChars ?? DEFAULT_APP_CONFIG.agent.historyMaxChars,
  }
  const rejected = agentHistoryLimitsReject(limits)
  if (!rejected) return limits
  console.warn(
    `[turns] 历史上限不合法（${rejected}：rounds=${limits.rounds} maxChars=${limits.maxChars}），` +
      `回落内置默认 rounds=${DEFAULT_APP_CONFIG.agent.historyRounds} maxChars=${DEFAULT_APP_CONFIG.agent.historyMaxChars}`,
  )
  return {
    rounds: DEFAULT_APP_CONFIG.agent.historyRounds,
    maxChars: DEFAULT_APP_CONFIG.agent.historyMaxChars,
  }
}
