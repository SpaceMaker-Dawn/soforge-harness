import { randomUUID } from 'node:crypto'
import type { AgentRunInput, AgentRunPolicy, AgentStepSnapshot, AgentTokenChannel, HarnessInvokeArguments } from '@soforge/harness-protocol'
import {
  AgentError,
  skillToolId,
  type AgentGateway,
  type AgentGateStep,
  type AgentLlmStep,
  type AgentPersistStep,
  type AgentPlanStep,
  type AgentPreset,
  type AgentSkillStep,
  type AgentToolCallToken,
} from './preset.ts'
import { renderTemplate } from './executor.ts'
import { materializeReference } from './loop.ts'
import { AGENT_DISPATCH_TOOL_ID } from './tools/dispatch-tools.ts'
import { AGENT_PRESET_MANIFEST } from './presets/index.ts'

/**
 * 1101a I-02：自由创作链（`agent-artist` 的 `free-create` 会话形态）。
 *
 * 固定五步：需求分析（LLM 产建议卡）→ 确认门（宿主挂起等待用户放行或取消）→ 文生图 →
 * 参考图编辑（可选，无改图要求时记 skipped）→ 角色档案（归档）。
 * 与自主循环不同，本链不进入 `runAgentLoop`：控制流由预设步骤表固定，模型只产出建议 JSON。
 * 执行面只经 `AgentGateway` 访问宿主能力，不持有任何宿主句柄。
 */

const INTENT_KEYS = ['subject', 'appearance', 'scene', 'composition', 'lighting', 'style', 'quality'] as const
const DETAILS_KEYS = ['keepPoints', 'changes', 'styleAnchor', 'framing'] as const
const DETAILS_LIMIT = 4_096
const RESULT_CONTENT_LIMIT = 2_000

/** 规范化后的建议卡（`parseFreeCreateSuggestion` 的返回值，也是 gate 步 `output.suggestion`）。 */
export interface FreeCreateSuggestion {
  positive: string
  negative: string
  summary: string
  intent?: Record<string, string>
  details?: Record<string, string>
  revisePrompt: string
  dispatches?: { presetId: string; text: string }[]
}

export interface FreeCreateChainOptions {
  gateway: AgentGateway
  preset: AgentPreset
  input: AgentRunInput
  policy?: AgentRunPolicy
  agentRunId: string
  signal: AbortSignal
  dispatchedByRunId?: string
  emitStep(step: AgentStepSnapshot): void
  /** 1114 D-13：与循环链同一枚增量出口（只推送、不落盘）；本链的文本腿只有分析步一处 */
  emitToken?(chunk: { stepId: string; channel: AgentTokenChannel; text: string }): void
  persistStep(step: AgentStepSnapshot): Promise<void>
  /** 执行器注入的确认门：挂起运行至用户放行（approve）或取消（reject） */
  awaitGate(step: AgentStepSnapshot): Promise<'approve' | 'reject'>
}

/**
 * 解析并规范化分析步输出的建议 JSON。
 *
 * 容忍 Markdown 围栏与前后说明文字：依次尝试原文、围栏内容、首个 `{` 至末个 `}`。
 * `positive`／`summary` 必须为非空串；负向缺省空串；`intent` 只收七键串值子集；
 * `details` 只收四键串值（序列化超 4KB 时截断最长值）；`dispatches` 只保留成对的非空串。
 */
export function parseFreeCreateSuggestion(text: string): FreeCreateSuggestion {
  const candidates: string[] = [text.trim()]
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  if (fenced?.[1]) candidates.push(fenced[1].trim())
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1).trim())

  let raw: Record<string, unknown> | null = null
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        raw = parsed as Record<string, unknown>
        break
      }
    } catch {
      // 继续尝试下一个候选
    }
  }
  if (!raw) throw new AgentError('execution_failed', '分析结果不是合法 JSON')

  const positive = typeof raw.positive === 'string' ? raw.positive.trim() : ''
  const summary = typeof raw.summary === 'string' ? raw.summary.trim() : ''
  if (!positive || !summary) {
    throw new AgentError('execution_failed', '分析结果缺少正向提示词或总结')
  }

  const suggestion: FreeCreateSuggestion = {
    positive,
    negative: typeof raw.negative === 'string' ? raw.negative.trim() : '',
    summary,
    revisePrompt: typeof raw.revisePrompt === 'string' ? raw.revisePrompt.trim() : '',
  }

  if (raw.intent && typeof raw.intent === 'object' && !Array.isArray(raw.intent)) {
    const source = raw.intent as Record<string, unknown>
    const intent: Record<string, string> = {}
    for (const key of INTENT_KEYS) {
      const value = source[key]
      if (typeof value === 'string' && value.trim()) intent[key] = value.trim()
    }
    if (Object.keys(intent).length) suggestion.intent = intent
  }

  if (raw.details && typeof raw.details === 'object' && !Array.isArray(raw.details)) {
    const source = raw.details as Record<string, unknown>
    const details: Record<string, string> = {}
    for (const key of DETAILS_KEYS) {
      const value = source[key]
      if (typeof value === 'string' && value.trim()) details[key] = value.trim()
    }
    if (Object.keys(details).length) {
      truncateDetails(details)
      suggestion.details = details
    }
  }

  if (Array.isArray(raw.dispatches)) {
    const dispatches: { presetId: string; text: string }[] = []
    for (const item of raw.dispatches) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const entry = item as { presetId?: unknown; text?: unknown }
      const presetId = typeof entry.presetId === 'string' ? entry.presetId.trim() : ''
      const body = typeof entry.text === 'string' ? entry.text.trim() : ''
      if (!presetId || !body) continue
      dispatches.push({ presetId, text: body })
    }
    if (dispatches.length) suggestion.dispatches = dispatches
  }

  return suggestion
}

function truncateDetails(details: Record<string, string>): void {
  while (JSON.stringify(details).length > DETAILS_LIMIT) {
    let longest = ''
    for (const key of Object.keys(details)) {
      if (!longest || details[key]!.length > details[longest]!.length) longest = key
    }
    const value = details[longest]
    if (!value) break
    details[longest] = value.slice(0, Math.max(0, Math.floor(value.length / 2)))
  }
}

const PRESET_NAME_BY_ID = new Map<string, string>(
  AGENT_PRESET_MANIFEST.map((entry) => [entry.pluginId, entry.preset.descriptor.name]),
)

function stepSpecOf(preset: AgentPreset, key: string, kind: AgentPlanStep['kind']): AgentPlanStep {
  const step = preset.steps.find((item) => item.key === key && item.kind === kind)
  if (!step) throw new AgentError('execution_failed', `预设缺少步骤：${key}`)
  return step
}

function openStep(key: string, kind: AgentStepSnapshot['kind'], title: string): AgentStepSnapshot {
  return {
    stepId: randomUUID(),
    key,
    kind,
    title,
    status: 'running',
    attempt: 1,
    startedAt: new Date().toISOString(),
  }
}

function stampStep(step: AgentStepSnapshot): void {
  const endedAt = new Date()
  step.endedAt = endedAt.toISOString()
  const started = step.startedAt ? Date.parse(step.startedAt) : Number.NaN
  step.durationMs = Number.isFinite(started) ? Math.max(0, endedAt.getTime() - started) : 0
}

function settleFailed(step: AgentStepSnapshot, error: unknown, aborted: boolean): void {
  step.status = aborted ? 'cancelled' : 'failed'
  if (!aborted) {
    step.error = {
      code: error instanceof AgentError ? error.code : 'execution_failed',
      message: (error instanceof Error ? error.message : '步骤执行失败').slice(0, 500),
    }
  }
  stampStep(step)
}

async function emitAndPersist(options: FreeCreateChainOptions, step: AgentStepSnapshot): Promise<void> {
  options.emitStep(step)
  await options.persistStep(step).catch(() => undefined)
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new AgentError('execution_failed', '运行已取消')
}

function toolTokenOf(options: FreeCreateChainOptions): AgentToolCallToken {
  const { preset, input, policy, agentRunId, signal, dispatchedByRunId } = options
  return {
    signal,
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    agentRunId,
    callerPresetId: preset.descriptor.presetId,
    ...(dispatchedByRunId ? { dispatchedByRunId } : {}),
    ...(policy?.policyOverride ? { policyOverride: policy.policyOverride } : {}),
    ...(policy?.policyReason ? { policyReason: policy.policyReason } : {}),
  }
}

/**
 * 1114 D-14：建议卡的正文取文。本链此前只写 `suggestion`，结算步没有 `text`，界面因此长不出
 * 正文气泡（AC-19 停在 14/15）。正文与卡片**同源**——逐字段读同一枚已解析的 `suggestion`，
 * 不二次解析模型原文、不再发请求，两者不可能读数不一致；空字段整行省略。
 */
export function suggestionAnswerText(suggestion: FreeCreateSuggestion): string {
  const lines = [`正向：${suggestion.positive}`]
  if (suggestion.negative) lines.push(`反向：${suggestion.negative}`)
  lines.push(`总结：${suggestion.summary}`)
  return lines.join('\n')
}

export async function runFreeCreateChain(options: FreeCreateChainOptions): Promise<void> {
  const { gateway, preset, input, signal } = options
  const analyzeSpec = stepSpecOf(preset, 'analyze', 'llm') as AgentLlmStep
  const confirmSpec = stepSpecOf(preset, 'confirm', 'gate') as AgentGateStep
  const generateSpec = stepSpecOf(preset, 'generate', 'skill') as AgentSkillStep
  const reviseSpec = stepSpecOf(preset, 'revise', 'skill') as AgentSkillStep
  const archiveSpec = stepSpecOf(preset, 'archive', 'persist') as AgentPersistStep
  const inputRecord = input as unknown as Readonly<Record<string, unknown>>

  // 1. 需求分析：单次 LLM 补全 → 严格 JSON 建议卡
  const analyzeStep = openStep('analyze', 'llm', analyzeSpec.title)
  await emitAndPersist(options, analyzeStep)
  let suggestion: FreeCreateSuggestion
  // 1114 D-13：本链唯一一枚真正发请求的文本腿，增量回调就挂在这一处（不是编排函数入口）；
  // 半截正文的落定口径与循环链一致——推送腿不能当事实源，取消时界面要留得住已看到的字。
  let streamed = ''
  let streamedReasoning = ''
  let analyzeIncomplete = false
  try {
    throwIfAborted(signal)
    const messages = [
      { role: 'system' as const, content: analyzeSpec.system ?? '' },
      {
        role: 'user' as const,
        content: renderTemplate(analyzeSpec.instruction, { input: inputRecord, stepOutputs: {} }),
      },
    ]
    const completion = await gateway.completeText(
      messages,
      signal,
      {
        ...(input.sessionId ? { sessionId: input.sessionId } : {}),
        onDelta: (delta) => {
          if (delta.channel === 'content') streamed += delta.text
          else streamedReasoning += delta.text
          options.emitToken?.({ stepId: analyzeStep.stepId, channel: delta.channel, text: delta.text })
        },
      },
    )
    if (completion.reasoning) streamedReasoning = completion.reasoning
    analyzeIncomplete = completion.incomplete === true
    throwIfAborted(signal)
    suggestion = parseFreeCreateSuggestion(completion.text)
  } catch (error) {
    settleFailed(analyzeStep, error, signal.aborted)
    if (streamed.length > 0 || streamedReasoning.length > 0) {
      analyzeStep.output = {
        text: streamed,
        incomplete: true,
        ...(streamedReasoning ? { reasoning: streamedReasoning } : {}),
      }
    }
    await emitAndPersist(options, analyzeStep)
    throw error
  }
  analyzeStep.status = 'succeeded'
  analyzeStep.output = {
    text: suggestionAnswerText(suggestion),
    suggestion,
    ...(streamedReasoning ? { reasoning: streamedReasoning } : {}),
    ...(analyzeIncomplete ? { incomplete: true } : {}),
  }
  stampStep(analyzeStep)
  await emitAndPersist(options, analyzeStep)

  // 2. 点名调起子智能体（分析之后、确认门之前；越集/自身/空文本过滤，失败不阻断建议卡）
  const callable: readonly string[] = preset.descriptor.callablePresets ?? []
  const dispatches = (suggestion.dispatches ?? []).filter(
    (entry) =>
      entry.presetId !== preset.descriptor.presetId &&
      callable.includes(entry.presetId) &&
      entry.text.trim().length > 0,
  )
  for (let index = 0; index < dispatches.length; index += 1) {
    const entry = dispatches[index]!
    const targetName = PRESET_NAME_BY_ID.get(entry.presetId) ?? entry.presetId
    const dispatchStep = openStep(`dispatch-${index + 1}`, 'skill', `调起子智能体：${targetName}`)
    await emitAndPersist(options, dispatchStep)
    try {
      throwIfAborted(signal)
      const invocation = await gateway.callTool(
        AGENT_DISPATCH_TOOL_ID,
        { presetId: entry.presetId, text: entry.text } as unknown as Omit<HarnessInvokeArguments, 'skillId'>,
        toolTokenOf(options),
      )
      const outcome = await invocation.wait()
      throwIfAborted(signal)
      if (outcome.status !== 'succeeded') {
        throw new AgentError('execution_failed', outcome.error || '调起子智能体失败')
      }
      dispatchStep.status = 'succeeded'
      dispatchStep.output = {
        tool: AGENT_DISPATCH_TOOL_ID,
        presetId: entry.presetId,
        runId: invocation.runId,
        status: outcome.status,
      }
      stampStep(dispatchStep)
      await emitAndPersist(options, dispatchStep)
    } catch (error) {
      settleFailed(dispatchStep, error, signal.aborted)
      await emitAndPersist(options, dispatchStep)
      if (signal.aborted) throw error
      // 建议卡继续：单条调起失败只记该步 failed，不抛出
    }
  }

  // 3. 确认门：先把带建议卡的 gate 步落给宿主，再挂起等待放行/取消
  // 1101a 返工：分析/派发的最后一个 await 之后取消时，不得再开确认门或覆写已落定的终态。
  throwIfAborted(signal)
  const confirmStep = openStep('confirm', 'gate', confirmSpec.title)
  await emitAndPersist(options, confirmStep)
  throwIfAborted(signal)
  confirmStep.output = {
    confirmText: confirmSpec.confirmText ?? '',
    suggestion,
  }
  await emitAndPersist(options, confirmStep)
  throwIfAborted(signal)
  const decision = await options.awaitGate(confirmStep)
  if (decision === 'approve') {
    confirmStep.status = 'succeeded'
    stampStep(confirmStep)
    await emitAndPersist(options, confirmStep)
  } else {
    // 拒绝不是失败：不写 failed；abort 路径已落取消态，这里补齐步快照再抛出取消
    confirmStep.status = 'cancelled'
    stampStep(confirmStep)
    await emitAndPersist(options, confirmStep)
    throw new AgentError('execution_failed', '运行已取消')
  }
  throwIfAborted(signal)

  // 4. 文生图
  const t2iToolId = skillToolId('t2i')!
  const generateStep = openStep('generate', 'skill', generateSpec.title)
  await emitAndPersist(options, generateStep)
  try {
    throwIfAborted(signal)
    const invocation = await gateway.callTool(
      t2iToolId,
      {
        prompt: suggestion.positive,
        negativePrompt: suggestion.negative,
        count: 1,
        ratio: generateSpec.ratio,
      },
      toolTokenOf(options),
    )
    const outcome = await invocation.wait()
    throwIfAborted(signal)
    if (outcome.status !== 'succeeded') {
      throw new AgentError('execution_failed', outcome.error || '文生图失败')
    }
    generateStep.status = 'succeeded'
    generateStep.output = {
      tool: t2iToolId,
      runId: invocation.runId,
      status: outcome.status,
      images: outcome.images,
      ...(outcome.content ? { content: outcome.content.slice(0, RESULT_CONTENT_LIMIT) } : {}),
    }
    stampStep(generateStep)
    await emitAndPersist(options, generateStep)
  } catch (error) {
    settleFailed(generateStep, error, signal.aborted)
    await emitAndPersist(options, generateStep)
    throw error
  }

  // 5. 参考图编辑（可选）：无改图要求时产一枚 skipped 步，不调用技能
  const reviseStep = openStep('revise', 'skill', reviseSpec.title)
  if (!suggestion.revisePrompt.trim()) {
    reviseStep.status = 'skipped'
    stampStep(reviseStep)
    await emitAndPersist(options, reviseStep)
  } else {
    await emitAndPersist(options, reviseStep)
    try {
      throwIfAborted(signal)
      const generatedImages = (generateStep.output as { images?: unknown } | undefined)?.images
      const image = Array.isArray(generatedImages) ? generatedImages[0] : undefined
      if (!image || typeof image !== 'object' || typeof (image as { runId?: unknown }).runId !== 'string') {
        throw new AgentError('execution_failed', '缺少可编辑的参考图')
      }
      const ref = image as { runId: string; index: number }
      const reference = await materializeReference({ runId: ref.runId, index: ref.index }, gateway)
      const editToolId = skillToolId('edit')!
      const invocation = await gateway.callTool(
        editToolId,
        {
          prompt: suggestion.revisePrompt,
          negativePrompt: suggestion.negative,
          count: 1,
          ratio: reviseSpec.ratio,
          reference,
        },
        toolTokenOf(options),
      )
      const outcome = await invocation.wait()
      throwIfAborted(signal)
      if (outcome.status !== 'succeeded') {
        throw new AgentError('execution_failed', outcome.error || '参考图编辑失败')
      }
      reviseStep.status = 'succeeded'
      reviseStep.output = {
        tool: editToolId,
        runId: invocation.runId,
        status: outcome.status,
        images: outcome.images,
        ...(outcome.content ? { content: outcome.content.slice(0, RESULT_CONTENT_LIMIT) } : {}),
      }
      stampStep(reviseStep)
      await emitAndPersist(options, reviseStep)
    } catch (error) {
      settleFailed(reviseStep, error, signal.aborted)
      await emitAndPersist(options, reviseStep)
      throw error
    }
  }

  // 6. 角色档案（归档）
  const archiveStep = openStep('archive', 'persist', archiveSpec.title)
  await emitAndPersist(options, archiveStep)
  archiveStep.status = 'succeeded'
  archiveStep.output = { summary: suggestion.summary }
  stampStep(archiveStep)
  await emitAndPersist(options, archiveStep)
}
