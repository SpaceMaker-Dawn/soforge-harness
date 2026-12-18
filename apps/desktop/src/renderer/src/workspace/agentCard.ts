import type { AgentRunSnapshot, AgentStepSnapshot, PromptIntent } from '@desktop/shared/ipc'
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
  return steps.map((step) => {
    // 1114 I-08：正文与推理原文取自**结算步 output**（D-04：推送腿不是事实源），三枚都缺席即不写键——
    // 空串会让界面长出一个空气泡或一个空的思考区（AC-09 的「无空壳」判据）。
    const output = (step.output ?? {}) as { text?: unknown; reasoning?: unknown; incomplete?: unknown }
    return {
      key: step.key,
      kind: step.kind,
      title: step.title ?? step.key,
      status: step.status,
      ...(typeof step.durationMs === 'number' && step.durationMs > 0 ? { durationMs: step.durationMs } : {}),
      ...(step.error ? { error: step.error.message } : {}),
      ...(typeof step.turnIndex === 'number' ? { turnIndex: step.turnIndex } : {}),
      ...(typeof step.callIndex === 'number' ? { callIndex: step.callIndex } : {}),
      ...(step.stepId ? { stepId: step.stepId } : {}),
      ...(typeof output.text === 'string' && output.text ? { text: output.text } : {}),
      ...(typeof output.reasoning === 'string' && output.reasoning ? { reasoning: output.reasoning } : {}),
      ...(output.incomplete === true ? { incomplete: true } : {}),
    }
  })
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
        // 1114 I-08：正文与推理是气泡的内容源，只变它们也必须重渲染，否则字停在上一帧
        && step.text === previous.text
        && step.reasoning === previous.reasoning
        && step.incomplete === previous.incomplete
    }) &&
    next.images.every((image, index) => image.filename === message.images[index]?.filename)
  return unchanged ? message : next
}

/** 1114 I-08／FE-04：气泡呈现形状。 */
export interface AgentAnswerView {
  text: string
  /** 结算记录标注为半截正文（取消／失败）；`pending` 为真的在途增量不算「未完整」——它本来就还在长 */
  incomplete: boolean
  /** 正文只来自增量推送、尚未被结算记录校平 */
  pending: boolean
}

/** 增量按 (`agentRunId`, `stepId`) 合并后的在途读数（生产方是 `services/agent-stream.ts`，此处只声明消费面）。 */
export interface AgentStreamView {
  stepId: string
  text: string
  reasoning: string
}

/** 倒序取最后一步携带的非空字符串字段——多轮里只有完成轮与中断轮写 `text`。 */
function lastStepTextOf(
  steps: readonly WorkspaceAgentStepDoc[],
  field: 'text' | 'reasoning',
): WorkspaceAgentStepDoc | null {
  for (let index = steps.length - 1; index >= 0; index -= 1) {
    const step = steps[index]
    const value = step?.[field]
    if (step && typeof value === 'string' && value) return step
  }
  return null
}

/**
 * 协议信封不是交付正文，三种形制都得挡在气泡之外：
 * 1. 空收口 `{"calls":[]}`——模型按调用协议收口时常用它收尾，常和正文落在同一轮回复里；
 * 2. **带内容的完整调用块** `{"calls":[{"tool":"write_article","args":{…}}]}`——旧口径只剥空信封，
 *    于是整坨协议字符（含章节正文）会当成回答铺进气泡；
 * 3. **未闭合的调用块**——模型把十章塞进一次回复、输出被截断时，`parseAgentReply` 认不出调用，
 *    半截 JSON 会被当成纯文本终稿入库（1116 的源头修复见 `packages/harness-agent/src/loop.ts`）。
 *
 * 记录是事实源、不在源头改写，剥除只发生在取用为气泡时。流式在途还要先藏住**只打了半截的信封头**，
 * 否则用户会看到协议字符逐字长出来又消失。
 */
const ENVELOPE_HEAD = '{"calls":'
/** 信封起点：`{"calls":`，允许键前后有空白（模型会写 `{ "calls" : [...] }`） */
const CALL_ENVELOPE_START_RE = /\{\s*"calls"\s*:/g
/** 紧贴信封之前的围栏起头（``` 或 ```json + 换行），一并吃掉，别留一对孤儿反引号 */
const FENCE_HEAD_RE = /```(?:json)?[ \t]*\r?\n?$/i
/** 闭合信封之后的围栏收尾行 */
const FENCE_TAIL_RE = /^[ \t]*```[ \t]*(?:\r?\n|$)/

/**
 * 从 `{` 起按花括号配平找闭合下标（含末字符）：字符串字面量里的花括号与转义要跳过，
 * 否则章节正文里一个 `}` 就能把信封提前判闭。配不上返回 -1——即这封信封被截断，没有闭合点。
 */
function envelopeEndOf(text: string, start: number): number {
  let depth = 0
  let inString = false
  let escaped = false
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{') depth += 1
    else if (char === '}') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

/** 剥除所有调用信封；遇到未闭合的那一封，从它的起点截断到结尾（后面全是没收口的协议字符）。 */
function stripCallEnvelopes(text: string): string {
  let out = ''
  let cursor = 0
  const scanner = new RegExp(CALL_ENVELOPE_START_RE.source, 'g')
  let match = scanner.exec(text)
  while (match) {
    const start = match.index
    const fence = FENCE_HEAD_RE.exec(text.slice(Math.max(0, start - 12), start))
    const from = Math.max(cursor, fence ? start - fence[0].length : start)
    out += text.slice(cursor, from)
    const end = envelopeEndOf(text, start)
    if (end < 0) return out
    let after = end + 1
    const tail = FENCE_TAIL_RE.exec(text.slice(after))
    if (tail) after += tail[0].length
    cursor = after
    scanner.lastIndex = after
    match = scanner.exec(text)
  }
  return cursor === 0 ? text : out + text.slice(cursor)
}

/** 流式在途：还没打全的信封头（`{`、`{"cal`）整段先不显示；正文里的普通 `{` 不受影响。 */
function hidePartialHead(text: string): string {
  const at = text.lastIndexOf('{')
  if (at < 0) return text
  const compact = text.slice(at).replace(/\s+/g, '')
  return ENVELOPE_HEAD.startsWith(compact) ? text.slice(0, at) : text
}

function answerTextOf(raw: string): string {
  const stripped = hidePartialHead(stripCallEnvelopes(raw))
  if (stripped === raw) return raw
  return stripped.replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * 正文气泡（AC-08）：结算记录优先，记录缺席且该运行在途时才退回增量合并结果——
 * 顺序反过来会让界面出现「比记录多一段」的乐观尾巴（FE-03）。两条腿都先剥协议信封。
 */
export function agentAnswerOf(
  message: WorkspaceAgentMessage,
  live?: AgentStreamView | null,
): AgentAnswerView | null {
  const settled = lastStepTextOf(message.steps, 'text')
  if (settled?.text) {
    const text = answerTextOf(settled.text)
    if (text) return { text, incomplete: settled.incomplete === true, pending: false }
  }
  const liveText = live?.text ? answerTextOf(live.text) : ''
  return liveText ? { text: liveText, incomplete: false, pending: true } : null
}

/** 思考区（AC-09）：与气泡同口径；两道都空返回 null，由调用方整块不渲染（不留空壳、不放占位文案）。 */
export function agentThinkingOf(
  message: WorkspaceAgentMessage,
  live?: AgentStreamView | null,
): string | null {
  const settled = lastStepTextOf(message.steps, 'reasoning')
  if (settled?.reasoning) return settled.reasoning
  return live?.reasoning ? live.reasoning : null
}
