import { useCallback, useSyncExternalStore } from 'react'
import type { AgentTokenDelta } from '@desktop/shared/ipc'
import type { AgentStreamView } from '@/workspace/agentCard'

/**
 * 1114 I-08／FE-02：token 级增量在渲染侧的归并与节流。
 *
 * 宿主是逐帧直发的（一次模型请求能推上百帧），每帧一次重渲染会把会话流打成抖动；
 * 本模块把同一 (`agentRunId`, `stepId`) 的片段攒成草稿，按 `FLUSH_MS` 窗口发布一次读数。
 *
 * **草稿不是事实源**：D-04 规定终稿只取结算步 `output`，因此这里的读数只在运行在途时被
 * `WorkspaceAgentCard` 用作兜底（见 `agentAnswerOf` 的结算优先顺序），运行进入终态即整枚清空——
 * 自由创作链结算不写 `text`，留着会让气泡停在一段模型已经不该展示的中间文本上。
 */

/** 合并窗口：肉眼连续、又不至于把 80 字的短应答压成一帧到位 */
export const AGENT_STREAM_FLUSH_MS = 80

interface Draft {
  stepId: string
  text: string
  reasoning: string
}

const drafts = new Map<string, Draft>()
/** 已发布的读数；`null` 表示该运行当前无在途增量（保留键位以便快照身份稳定） */
const published = new Map<string, AgentStreamView | null>()
const listeners = new Map<string, Set<() => void>>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function notify(agentRunId: string): void {
  for (const listener of [...(listeners.get(agentRunId) ?? [])]) listener()
}

function publish(agentRunId: string): void {
  const timer = timers.get(agentRunId)
  if (timer) {
    clearTimeout(timer)
    timers.delete(agentRunId)
  }
  const draft = drafts.get(agentRunId)
  const next: AgentStreamView | null = draft
    ? { stepId: draft.stepId, text: draft.text, reasoning: draft.reasoning }
    : null
  const previous = published.get(agentRunId) ?? null
  published.set(agentRunId, next)
  if (next?.text !== previous?.text || next?.reasoning !== previous?.reasoning) notify(agentRunId)
}

/** 收到一帧增量：正文道与推理道分开累积（D-06），换步即重开一份草稿。 */
export function applyAgentToken(delta: AgentTokenDelta): void {
  const runId = delta.agentRunId
  if (!runId || !delta.stepId || typeof delta.text !== 'string' || !delta.text) return
  const draft = drafts.get(runId)
  if (!draft || draft.stepId !== delta.stepId) {
    // 新一轮的开始：上一轮的中间文本不再属于当前气泡（结算步不写 text 的轮次要自然退场）
    drafts.set(runId, { stepId: delta.stepId, text: '', reasoning: '' })
  }
  const current = drafts.get(runId)!
  if (delta.channel === 'reasoning') current.reasoning += delta.text
  else current.text += delta.text
  if (timers.has(runId)) return
  timers.set(runId, setTimeout(() => publish(runId), AGENT_STREAM_FLUSH_MS))
}

/** 运行进入终态：增量读数整枚作废，气泡只由结算记录呈现。 */
export function clearAgentStream(agentRunId: string): void {
  drafts.delete(agentRunId)
  const timer = timers.get(agentRunId)
  if (timer) {
    clearTimeout(timer)
    timers.delete(agentRunId)
  }
  if (published.has(agentRunId)) publish(agentRunId)
}

/** 账号切换/桥重启：丢弃全部在途读数，绝不用上一账号的片段拼下一账号的气泡。 */
export function resetAgentStreams(): void {
  for (const runId of [...drafts.keys(), ...published.keys()]) clearAgentStream(runId)
  drafts.clear()
  published.clear()
  // 订阅表整枚清掉会让**仍挂载**的卡片永久收不到后续发布（useSyncExternalStore 只在被通知时重读快照），
  // 而退订由各卡片自己的 cleanup 负责（集合空即删键），故这里只作废读数、不动 listeners。
}

/** 非 hook 即时读法（用例与诊断用）：两次调用之间身份稳定，发布新草稿才换对象。 */
export function agentStreamOf(agentRunId: string): AgentStreamView | null {
  return published.get(agentRunId) ?? null
}

/** 仅供测试与诊断：是否仍有未落定的合并窗口（泄漏判据） */
export function agentStreamPendingRuns(): number {
  return timers.size
}

/** 卡片订阅自己那一枚运行：其它运行的发布不触发本组件重渲染。 */
export function useAgentStream(agentRunId: string | undefined): AgentStreamView | null {
  // subscribe 必须按运行稳定：每次渲染换新函数会让 React 在渲染后重新订阅，
  // 于是「读数被作废但订阅也被清掉」这类失效会被重新订阅悄悄自愈，判据也就测不到它。
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!agentRunId) return () => {}
      const set = listeners.get(agentRunId) ?? new Set<() => void>()
      set.add(listener)
      listeners.set(agentRunId, set)
      return () => {
        set.delete(listener)
        if (!set.size) listeners.delete(agentRunId)
      }
    },
    [agentRunId],
  )
  return useSyncExternalStore(
    subscribe,
    () => (agentRunId ? agentStreamOf(agentRunId) : null),
    () => null,
  )
}
