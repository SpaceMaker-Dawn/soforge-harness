import type { AgentRunSnapshot, AgentStepSnapshot, PromptIntent } from '@desktop/shared/ipc'
import type { AgentFormMode } from '@/workspace/composerMode'
import type {
  WorkspaceAgentImageRefDoc,
  WorkspaceAgentMessage,
  WorkspaceAgentRunStatus,
  WorkspaceAgentStepDoc,
} from '@/workspace/types'

/**
 * 1088：智能体运行快照 → 会话卡片消息的纯映射。
 *
 * 卡片形状与存档一致（产物图只存引用），因此这里不解析 URL、不读引擎端点，
 * 便于在无 DOM 的环境里单测运行态收敛规则。
 */

/** 等待人工确认仍属在途：桥的轮询与队列推进都以此判定终态。 */
const ACTIVE_STATUSES: ReadonlySet<string> = new Set([
  'queued',
  'running',
  'awaiting-confirmation',
])

const TERMINAL: ReadonlySet<string> = new Set([
  'succeeded',
  'partial',
  'failed',
  'cancelled',
  'interrupted',
])

export function isTerminalAgentRun(status: string): boolean {
  return TERMINAL.has(status)
}

export function isActiveAgentRun(status: string): boolean {
  return ACTIVE_STATUSES.has(status)
}

function imageRefOf(value: unknown): WorkspaceAgentImageRefDoc | null {
  if (!value || typeof value !== 'object') return null
  const item = value as { index?: unknown; filename?: unknown; subfolder?: unknown; type?: unknown }
  if (typeof item.filename !== 'string' || !item.filename) return null
  return {
    index: typeof item.index === 'number' ? item.index : 0,
    filename: item.filename,
    ...(typeof item.subfolder === 'string' && item.subfolder ? { subfolder: item.subfolder } : {}),
    ...(typeof item.type === 'string' && item.type ? { type: item.type } : {}),
  }
}

function stepDocsOf(steps: readonly AgentStepSnapshot[]): WorkspaceAgentStepDoc[] {
  return steps.map((step) => ({
    key: step.key,
    kind: step.kind,
    title: step.title ?? step.key,
    status: step.status,
    ...(typeof step.durationMs === 'number' && step.durationMs > 0 ? { durationMs: step.durationMs } : {}),
    ...(step.error ? { error: step.error.message } : {}),
    ...(typeof step.turnIndex === 'number' ? { turnIndex: step.turnIndex } : {}),
    ...(typeof step.callIndex === 'number' ? { callIndex: step.callIndex } : {}),
  }))
}

function imageRefsOf(snapshot: AgentRunSnapshot): WorkspaceAgentImageRefDoc[] {
  const seen = new Set<string>()
  const refs: WorkspaceAgentImageRefDoc[] = []
  for (const step of snapshot.steps) {
    const list = (step.output as { images?: unknown } | undefined)?.images
    if (!Array.isArray(list)) continue
    for (const entry of list) {
      const ref = imageRefOf(entry)
      if (!ref) continue
      const key = `${ref.filename}#${ref.index}`
      if (seen.has(key)) continue
      seen.add(key)
      refs.push(ref)
    }
  }
  return refs
}

function structuredOf(snapshot: AgentRunSnapshot): Record<string, unknown> | undefined {
  const value = (snapshot.outputs as { structured?: unknown } | undefined)?.structured
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return value as Record<string, unknown>
}

/** 确认门文案：取 gate 步骤自带的 confirmText，缺失时由界面回落词条 */
export function agentGateHintOf(snapshot: AgentRunSnapshot): string | null {
  for (const step of snapshot.steps) {
    if (step.kind !== 'gate') continue
    const text = (step.output as { confirmText?: unknown } | undefined)?.confirmText
    if (typeof text === 'string' && text.trim()) return text
  }
  return null
}

/** 1101a I-04：自由创作链确认门步携带的建议卡（规范化投影，供草稿回填）。 */
export interface AgentGateSuggestion {
  positive: string
  negative: string
  summary: string
  intent?: PromptIntent
  details?: Record<string, unknown>
  revisePrompt: string
}

const GATE_SUGGESTION_INTENT_KEYS = [
  'subject',
  'appearance',
  'scene',
  'composition',
  'lighting',
  'style',
  'quality',
] as const

/**
 * 1101a I-04：从运行快照的 gate 步取建议卡。
 * 校验 `output.suggestion` 是对象且 `positive`／`summary` 为非空串；`negative` 缺省空串；
 * `intent` 只留七键串值；`details` 仅透传对象（非数组）；`revisePrompt` 串。
 * 不合法或缺失返回 null（不改动 `agentGateHintOf`／`stepDocsOf`）。
 */
export function agentGateSuggestionOf(snapshot: AgentRunSnapshot): AgentGateSuggestion | null {
  for (const step of snapshot.steps) {
    if (step.kind !== 'gate') continue
    const raw = (step.output as { suggestion?: unknown } | undefined)?.suggestion
    if (raw === undefined) continue
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
    const source = raw as Record<string, unknown>
    const positive = typeof source.positive === 'string' ? source.positive.trim() : ''
    const summary = typeof source.summary === 'string' ? source.summary.trim() : ''
    if (!positive || !summary) return null
    const suggestion: AgentGateSuggestion = {
      positive,
      negative: typeof source.negative === 'string' ? source.negative.trim() : '',
      summary,
      revisePrompt: typeof source.revisePrompt === 'string' ? source.revisePrompt : '',
    }
    if (source.intent && typeof source.intent === 'object' && !Array.isArray(source.intent)) {
      const intentSource = source.intent as Record<string, unknown>
      const intent: PromptIntent = {}
      for (const key of GATE_SUGGESTION_INTENT_KEYS) {
        const value = intentSource[key]
        if (typeof value === 'string' && value.trim()) intent[key] = value.trim()
      }
      if (Object.keys(intent).length) suggestion.intent = intent
    }
    if (source.details && typeof source.details === 'object' && !Array.isArray(source.details)) {
      suggestion.details = source.details as Record<string, unknown>
    }
    return suggestion
  }
  return null
}

export interface AgentCardSeed {
  id: string
  time: string
  presetId: string
  agentName: string
  /** 1099 D-09：书写面只用 analyze/create（历史值不再归一，水合时按生效默认值展示，不再新写入） */
  mode: AgentFormMode
  input: string
  promptPresetIds?: readonly string[]
}

export function beginAgentMessage(seed: AgentCardSeed, snapshot: AgentRunSnapshot): WorkspaceAgentMessage {
  const structured = structuredOf(snapshot)
  const gateHint = agentGateHintOf(snapshot)
  return {
    kind: 'agent',
    id: seed.id,
    time: seed.time,
    agentRunId: snapshot.agentRunId,
    presetId: seed.presetId,
    agentName: seed.agentName,
    mode: seed.mode,
    input: seed.input,
    status: snapshot.status as WorkspaceAgentRunStatus,
    steps: stepDocsOf(snapshot.steps),
    images: imageRefsOf(snapshot),
    ...(gateHint ? { gateHint } : {}),
    ...(structured ? { structured } : {}),
    ...(seed.promptPresetIds?.length ? { promptPresetIds: [...seed.promptPresetIds] } : {}),
  }
}

/** 快照并入卡片；无变化时返回原对象，避免会话流无谓重渲染 */
export function applyAgentSnapshot(
  message: WorkspaceAgentMessage,
  snapshot: AgentRunSnapshot,
): WorkspaceAgentMessage {
  if (snapshot.agentRunId !== message.agentRunId) return message
  const structured = structuredOf(snapshot)
  const gateHint = agentGateHintOf(snapshot)
  const next: WorkspaceAgentMessage = {
    ...message,
    status: snapshot.status as WorkspaceAgentRunStatus,
    steps: stepDocsOf(snapshot.steps),
    images: imageRefsOf(snapshot),
    ...(gateHint ? { gateHint } : {}),
    ...(structured ? { structured } : {}),
    ...(snapshot.error ? { error: snapshot.error.message } : {}),
  }
  const unchanged =
    next.status === message.status &&
    next.error === message.error &&
    next.steps.length === message.steps.length &&
    next.images.length === message.images.length &&
    next.steps.every((step, index) => {
      const previous = message.steps[index]
      return step.status === previous?.status
        && step.key === previous.key
        && step.turnIndex === previous.turnIndex
        && step.callIndex === previous.callIndex
        && step.error === previous.error
    }) &&
    next.images.every((image, index) => image.filename === message.images[index]?.filename)
  return unchanged ? message : next
}
