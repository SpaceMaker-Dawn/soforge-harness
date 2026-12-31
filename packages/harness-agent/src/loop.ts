import { randomUUID } from 'node:crypto'
import {
  IMAGE_TOOLS,
  SKILL_LOAD_TOOL,
  WORKSPACE_READ_TOOL,
  WORKSPACE_WRITE_TOOL,
  ToolRegistry,
  type ToolDefinition,
} from '@soforge/harness-tool'
import type { AgentRunDocument, AgentRunInput, AgentRunPolicy, AgentRunUsage, AgentStepSnapshot, AgentTokenChannel, HarnessErrorCode, HarnessInvokeArguments } from '@soforge/harness-protocol'
import { describeError } from '@soforge/harness-protocol'
import {
  DEFAULT_LONG_TASK_MAX_TURNS,
  longTaskRulesOf,
  resolveLongTaskPolicy,
  type ResolvedAgentLongTask,
} from './long-task.ts'
import { PLAN_ENTER_TOOL_ID, PLAN_EXIT_TOOL_ID, PLAN_TOOLS } from './tools/plan-tools.ts'
import { REPORT_LONG_TASK_UNIT_TOOL, REPORT_LONG_TASK_UNIT_TOOL_ID } from './tools/long-task-tools.ts'
import { classifyLongTaskGate } from './long-task-gates.ts'
import { documentsManifestOf, normalizeRunDocuments } from './documents.ts'
import { READ_DOCUMENT_TOOL } from './tools/document-tools.ts'
import { AgentCircuitBreaker, errorCodeOf } from './circuit-breaker.ts'
import { loopStateEvent, loopVerifyEvent, type AgentLoopState } from './loop-state.ts'
import type {
  AgentHookRegistry,
  AgentPolicySummary,
  AgentPreStepPhase,
  AgentPreStepResolution,
} from './hooks.ts'
import type { AgentCompactionPort } from './compaction.ts'
import { DEFAULT_NO_TOOL_CALL_VERIFIER, type AgentVerifier, type AgentVerifyOutcome } from './verification.ts'
import {
  AgentError,
  PLACEHOLDER_PATTERN,
  splitPlaceholder,
  stepGuardState,
  suggestedCallsFromSteps,
  type AgentGateway,
  type AgentHistoryTurn,
  type AgentPlanStep,
  type AgentPreset,
  type AgentRunBudget,
  type AgentSessionEventInput,
  type AgentSuggestedCall,
  type AgentTextUsage,
} from './preset.ts'

/**
 * 1093 I-04：运行期自主循环。
 *
 * 模型经 `AgentGateway.completeText` 决策（文本接口没有原生 tool-call block），每个回复用
 * 一个显式 JSON 调用块表达本轮调用；0 个调用即完成，N 个调用依次经 `AgentGateway.callTool`
 * 进入 I-02 的工具管道。执行面不持有宿主句柄，也不绕过管道直调技能。
 */
export interface AgentLoopOptions {
  gateway: AgentGateway
  preset: AgentPreset
  input: AgentRunInput
  /** 1097 L2-②：随运行带来的策略覆盖；本文件不解析档位、不改写它，只在调用点原样转发 */
  policy?: AgentRunPolicy
  agentRunId: string
  signal: AbortSignal
  /** 每个轮次/调用记录都经此出口投影（宿主映射为 agentStepEvent） */
  emitStep(step: AgentStepSnapshot): void
  /**
   * 1114 D-04：token 级增量出口（宿主映射为 agentTokenEvent）。**只推送、不落盘**：
   * 每帧都写库会把一次回复变成 N 次整表写（方案评估 D-04 甲／乙之辨），终稿仍以结算步为事实源。
   */
  emitToken?(chunk: { stepId: string; channel: AgentTokenChannel; text: string }): void
  /**
   * 1114 I-05：宿主按会话重建的**历史前缀**（最近 N 轮问答；轮数与字符上限都在宿主侧，本文件不解析）。
   * 缺省或空数组＝无历史（会话首条、运行没有会话归属、或该装配没挂历史腿），
   * 此时消息形状与改动前逐字一致。
   */
  history?: readonly AgentHistoryTurn[]
  persistStep(step: AgentStepSnapshot): Promise<void>
  /** 1134：已解析的完成验证器（缺省内置 default-no-tool-call；执行器启动前完成解析与预检） */
  verifier?: AgentVerifier
  /** 1134：生命周期钩子注册表（缺省不挂） */
  hooks?: AgentHookRegistry
  /** 1134：上下文压缩端口（缺省不压缩，既有测试消息形状逐字不变） */
  compaction?: AgentCompactionPort
  /** 1135：预算三轴（Token/时长，均可选；缺省不检查对应轴） */
  budget?: AgentRunBudget
}

/** 内环终态：`completed` 是 loop 的完成语义；运行快照仍映射到既有 `succeeded`（枚举不增）。 */
export interface AgentLoopResult {
  status: 'completed'
  turns: number
  calls: number
  /** 1134：作出完成判定的验证器 id 与其证据 */
  verifierId?: string
  evidence?: Readonly<Record<string, unknown>>
  /** 1135：本次运行的累计用量 */
  usage?: AgentRunUsage
}

type LoopMessage = { role: 'system' | 'user' | 'assistant'; content: string }

export interface AgentCallRequest {
  tool: string
  args: Record<string, unknown>
}

export interface ParsedAgentReply {
  calls: AgentCallRequest[]
  /** 是否真的读到调用块；false = 纯文本回复，同样按 0 调用完成处理 */
  sawBlock: boolean
  /**
   * 1116：读到了调用信封的起头（`{"calls":`）但 JSON 收不拢——绝大多数情形是模型把整个长篇
   * 塞进一次回复、输出被上限截断。此前这种半截块会走「解析失败 ⇒ 0 调用 ⇒ 纯文本终稿」那条腿，
   * 于是原始协议 JSON 当成正式回答入库、运行还标成功。带这个标记即按「本轮未交付」处理。
   */
  sawBrokenBlock: boolean
}

/** 防止模型持续输出调用、永不收口；超限按执行失败（不是 `interrupted`）。唯一事实源在 long-task.ts。 */
export const MAX_LOOP_TURNS = DEFAULT_LONG_TASK_MAX_TURNS

/** 1116：截断调用块的补救轮次上限——超过即按执行失败收口，不再烧完整个轮次预算。 */
export const BROKEN_BLOCK_RECOVERIES = 3

const RESULT_CONTENT_LIMIT = 4_000
const ARG_PREVIEW_LIMIT = 2_000

/** 补救提示：把「一次写不完」转成「一次写一个单元」，而不是让模型复述一遍长文。 */
const BROKEN_BLOCK_RETRY_NOTE =
  '上一轮的调用块没有闭合（正文过长被输出上限截断），系统无法执行。' +
  '请缩小本轮交付体量：一次只写一个单元（例如一章），把该单元完整放进一次调用，写完再继续下一轮。'

const BROKEN_BLOCK_EXHAUSTED =
  '模型连续多次输出未闭合的调用块（正文过长被截断），本轮已停止。' +
  '已写入的文件仍然有效；请发送「继续」，或改为一次只要求若干章。'

/** 调用信封的形制痕迹：写了 `"calls"` 键却收不拢 JSON，即本轮是被截断的调用而非终稿正文 */
const CALL_ENVELOPE_HINT_RE = /\{\s*"calls"\s*:/

/**
 * 解析模型回复里的调用块。容忍 ```json 围栏与前后说明文字；没有可解析的 `calls` 数组时
 * 返回 0 调用（而不是把普通文本当失败）——「无调用即完成」是 I-04 的完成判据。
 * 但带 `{"calls":` 起头的解析失败例外：那是被截断的调用块，交回调用方按补救处理。
 */
export function parseAgentReply(text: string): ParsedAgentReply {
  const candidates: string[] = [text.trim()]
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  if (fenced?.[1]) candidates.push(fenced[1].trim())
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1).trim())

  for (const candidate of candidates) {
    if (!candidate) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(candidate)
    } catch {
      continue
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    const rawCalls = (parsed as { calls?: unknown }).calls
    if (!Array.isArray(rawCalls)) continue
    return { calls: rawCalls.map((raw, index) => normalizeCall(raw, index)), sawBlock: true, sawBrokenBlock: false }
  }
  return { calls: [], sawBlock: false, sawBrokenBlock: CALL_ENVELOPE_HINT_RE.test(text) }
}

/**
 * 能力面：预设白名单 ∩ 工具注册表元数据，另加 I-03 的 `skill_load` 与 I-05 的两个规划工具。
 * 规划工具是会话面能力而非生成本领，始终可见；未在白名单里的图像工具即便在注册表中也不暴露；
 * 未知白名单 id 静默跳过（fail closed）。1114 I-09 的章节写盘工具同理入表但**不**默认暴露，
 * 只有预设在自己的步骤里点名（目前只有小说末步）才进能力面。
 *
 * 1117 I-03／I-02：原 1098 I-07 在此按「可调集非空」并入的点名调起工具已整件退场，描述符侧的声明位
 * 也已随 I-02 删除——调用边界收成单层，「调起他人」在能力面里既无入口也无字段可表达。
 */
export function capabilitySurfaceOf(preset: AgentPreset, documents?: readonly AgentRunDocument[]): ToolDefinition[] {
  const registry = new ToolRegistry([...IMAGE_TOOLS, SKILL_LOAD_TOOL, WORKSPACE_READ_TOOL, WORKSPACE_WRITE_TOOL])
  const whitelist = preset.descriptor.toolWhitelist ?? []
  const tools = [SKILL_LOAD_TOOL, ...PLAN_TOOLS]
  // 1133：只有本轮确实带文档附件时才暴露分页读取工具（无文档保持旧能力面不变）。
  if (documents !== undefined && documents.length > 0) tools.push(READ_DOCUMENT_TOOL)
  // Agent Long Task：声明了 longTask 的预设才暴露交付单元回报工具（未声明不暴露，保持旧面闭集）。
  if (preset.descriptor.longTask !== undefined) tools.push(REPORT_LONG_TASK_UNIT_TOOL)
  // 读工具只在预设声明了非空 readScope 时暴露（缺省不可读＝fail closed）；
  // 暴露只是入口，路径白名单强制仍在调用边界（runtime + 宿主端口）。
  if (resolveLongTaskPolicy(preset.descriptor.longTask).readScope.length > 0) tools.push(WORKSPACE_READ_TOOL)
  for (const id of whitelist) {
    const tool = registry.get(id)
    if (tool?.available && !tools.some((item) => item.id === tool.id)) tools.push(tool)
  }
  return tools
}

/** 建议调用序列：优先用预设装配时派生的那份，手工构造的预设按技能步骤现算；只供提示词参考，不构成控制流。 */
export function suggestedCallsOf(preset: AgentPreset): AgentSuggestedCall[] {
  return [...(preset.suggestedCalls ?? suggestedCallsFromSteps(preset.steps))]
}

export async function runAgentLoop(options: AgentLoopOptions): Promise<AgentLoopResult> {
  const { gateway, preset, input, agentRunId, signal } = options
  const longTask = resolveLongTaskPolicy(preset.descriptor.longTask)
  // 1135：预算三轴——上限只接受正有限数（否则视为未配置，不检查该轴）；时钟可注入供测试。
  const budget = options.budget
  const now = budget?.now ?? Date.now
  const startedAt = now()
  const maxTokens = typeof budget?.maxTokens === 'number' && Number.isFinite(budget.maxTokens) && budget.maxTokens > 0
    ? budget.maxTokens
    : undefined
  const maxDurationMs = typeof budget?.maxDurationMs === 'number' && Number.isFinite(budget.maxDurationMs) && budget.maxDurationMs > 0
    ? budget.maxDurationMs
    : undefined
  let promptTotal: number | undefined
  let completionTotal: number | undefined
  const usageOf = (turns: number): AgentRunUsage => ({
    turns,
    ...(promptTotal !== undefined ? { promptTokens: promptTotal } : {}),
    ...(completionTotal !== undefined ? { completionTokens: completionTotal } : {}),
    durationMs: Math.max(0, Math.round(now() - startedAt)),
  })
  const documents = normalizeRunDocuments(input.documents)
  const surface = capabilitySurfaceOf(preset, documents)
  const suggested = suggestedCallsOf(preset)
  const verifier = options.verifier ?? DEFAULT_NO_TOOL_CALL_VERIFIER
  const hooks = options.hooks
  const compaction = options.compaction
  const breaker = new AgentCircuitBreaker()
  const sessionId = typeof input.sessionId === 'string' ? input.sessionId.trim() : ''
  const messages: LoopMessage[] = [
    { role: 'system', content: systemPromptOf(preset, input, surface, suggested, longTask, documents) },
    // 1114 I-05：历史前缀排在本次运行输入之前——上一轮的问与答先可见，模型才接得住「追问链」
    //（实施方案 §3.3：这条链不新增控制流，成立完全依赖历史注入）。
    ...(options.history ?? []),
    { role: 'user', content: `运行输入：\n${JSON.stringify(inputSummaryOf(input, documents), null, 2)}` },
  ]
  let totalCalls = 0
  let brokenRecoveries = 0
  // 1136：按阶段工具暴露——阶段派生（D-01）与可见集变化记账（D-04）。
  let planningMode = false
  let pendingVerifying = false
  let previousVisible = surface.map((tool) => tool.id)
  let previousVisiblePhase: AgentPreStepPhase | null = null
  let emittedToolVisible = false

  const applySystemPrompt = (visible: readonly ToolDefinition[], promptPatch?: string): void => {
    const content = systemPromptOf(preset, input, visible, suggested, longTask, documents, promptPatch)
    const index = messages.findIndex((message) => message.role === 'system')
    if (index >= 0) messages[index] = { role: 'system', content }
    else messages.unshift({ role: 'system', content })
  }
  const policySummaryOf = (tools: readonly ToolDefinition[]): AgentPolicySummary => ({
    ...(options.policy?.policyOverride ? { policyOverride: options.policy.policyOverride } : {}),
    tools: tools.map((tool) => ({
      toolId: tool.id,
      policy: tool.policy,
      ...(tool.riskTier ? { riskTier: tool.riskTier } : {}),
    })),
  })
  const auditPreStepDegraded = (degraded: 'error' | 'timeout'): void => {
    try {
      gateway.audit({
        client: 'agent',
        action: 'agent.pre-step.degraded',
        agentId: preset.descriptor.presetId,
        agentRunId,
        kind: 'governance',
        policyRef: degraded === 'timeout' ? 'pre-step.timeout' : 'pre-step.error',
        ...(sessionId ? { sessionId } : {}),
      })
    } catch {
      // 审计写失败不打断运行
    }
  }
  const emitToolVisibleIfChanged = (phase: AgentPreStepPhase, ids: readonly string[]): void => {
    const toolsChanged = !sameIds(ids, previousVisible)
    const phaseChanged = emittedToolVisible && previousVisiblePhase !== null && phase !== previousVisiblePhase
    if (!toolsChanged && !phaseChanged) return
    if (!emittedToolVisible && !toolsChanged) return
    let skip = false
    if (sessionId && typeof gateway.sessionEventCapacity === 'function') {
      try {
        skip = gateway.sessionEventCapacity(sessionId) < 1
      } catch {
        skip = false
      }
    }
    if (skip) {
      previousVisible = [...ids]
      previousVisiblePhase = phase
      return
    }
    const added = ids.filter((id) => !previousVisible.includes(id))
    const removed = previousVisible.filter((id) => !ids.includes(id))
    const payload: Record<string, unknown> = {
      runId: agentRunId,
      phase,
      tools: [...ids],
      ...(added.length > 0 ? { added } : {}),
      ...(removed.length > 0 ? { removed } : {}),
    }
    emitSessionEvents([{ kind: 'tool/visible', payload }])
    previousVisible = [...ids]
    previousVisiblePhase = phase
    emittedToolVisible = true
  }

  const emitSessionEvents = (events: readonly AgentSessionEventInput[]): void => {
    if (!sessionId || !gateway.recordSessionEvents) return
    try {
      gateway.recordSessionEvents(sessionId, events)
    } catch {
      // 会话事件写失败不打断运行（步骤/运行快照仍会落库）
    }
  }
  const emitLoopState = (state: AgentLoopState, turn: number): void => {
    emitSessionEvents([loopStateEvent(agentRunId, state, turn, longTask.maxTurns)])
  }
  // 1135：预算超限先落 settled 事件再抛错；判定与消息读同一个解析后的上限值。
  const failBudget = (turn: number, message: string): never => {
    emitLoopState('settled', turn)
    throw new AgentError('execution_failed', message, 'budget_exhausted', { usage: usageOf(turn) })
  }
  const checkDuration = (turn: number): void => {
    if (maxDurationMs === undefined) return
    if (now() - startedAt > maxDurationMs) failBudget(turn, `自主循环超过时长预算上限（${maxDurationMs}）`)
  }
  const checkToken = (turn: number): void => {
    if (maxTokens === undefined) return
    if (promptTotal === undefined && completionTotal === undefined) return
    if ((promptTotal ?? 0) + (completionTotal ?? 0) > maxTokens) failBudget(turn, `自主循环超过 Token 预算上限（${maxTokens}）`)
  }
  const auditCompactionSkip = (policyRef: string): void => {
    try {
      gateway.audit({
        client: 'agent',
        action: 'context.compaction.skipped',
        agentId: preset.descriptor.presetId,
        agentRunId,
        kind: 'governance',
        policyRef,
        ...(sessionId ? { sessionId } : {}),
      })
    } catch {
      // 审计写失败不打断运行
    }
  }

  /** 每轮模型调用前尝试四区压缩：容量不足/缺保护项跳过并写治理审计，成功时写配对事件并替换消息序列。 */
  const maybeCompactContext = async (turn: number): Promise<void> => {
    if (!compaction?.enabled || !sessionId || messages.length <= 2) return
    const capacity = gateway.sessionEventCapacity?.(sessionId)
    if (typeof capacity !== 'number' || capacity < 2) {
      auditCompactionSkip('compaction.event-capacity')
      return
    }
    let result: ReturnType<AgentCompactionPort['compact']>
    try {
      result = compaction.compact(messages, {
        budgetTokens: compaction.budgetTokens,
        activeWindow: compaction.activeWindow,
      })
    } catch {
      auditCompactionSkip('compaction.failed')
      return
    }
    if (!result.compacted) {
      if (result.reason === 'missing-protected-items') auditCompactionSkip('compaction.missing-protected')
      return
    }
    const startingPayload = {
      runId: agentRunId,
      turn,
      tokensBefore: result.tokensBefore,
      budgetTokens: compaction.budgetTokens,
      activeWindow: compaction.activeWindow,
    }
    await hooks?.emit('compaction_starting', { ...startingPayload, agentRunId, presetId: preset.descriptor.presetId })
    emitSessionEvents([{ kind: 'compaction_starting', payload: startingPayload }])
    const next: LoopMessage[] = result.messages.map((message) => ({
      role: message.role === 'system' || message.role === 'assistant' ? message.role : 'user',
      content: message.content,
    }))
    messages.length = 0
    messages.push(...next)
    const completePayload = {
      runId: agentRunId,
      turn,
      dropped: result.dropped,
      tokensBefore: result.tokensBefore,
      tokensAfter: result.tokensAfter,
      ok: true,
    }
    await hooks?.emit('compaction_complete', { ...completePayload, agentRunId, presetId: preset.descriptor.presetId })
    emitSessionEvents([{ kind: 'compaction_complete', payload: completePayload }])
  }

  /** 调用验证器并写 `loop/verify` 事件；验证器自身异常按不可重试失败收口（fail closed）。 */
  const invokeVerifier = async (
    turn: number,
    candidate: { candidateText: string; calls: readonly unknown[]; output?: unknown },
  ): Promise<AgentVerifyOutcome> => {
    emitLoopState('verifying', turn)
    let outcome: AgentVerifyOutcome
    try {
      outcome = await verifier.verify({
        presetId: preset.descriptor.presetId,
        agentRunId,
        turn,
        candidateText: candidate.candidateText,
        calls: candidate.calls,
        ...(candidate.output !== undefined ? { output: candidate.output } : {}),
      })
    } catch (error) {
      outcome = { passed: false, retryable: false, reason: `验证器执行失败：${errorMessageOf(error)}` }
    }
    const terminationReason = outcome.passed
      ? 'verified'
      : outcome.retryable === true
        ? undefined
        : 'human_required'
    emitSessionEvents([loopVerifyEvent({
      runId: agentRunId,
      turn,
      verifierId: verifier.id,
      passed: outcome.passed === true,
      ...(typeof outcome.retryable === 'boolean' ? { retryable: outcome.retryable } : {}),
      ...(outcome.reason ? { reason: outcome.reason } : {}),
      ...(terminationReason ? { terminationReason } : {}),
    })])
    return outcome
  }

  const completedResult = (turn: number, outcome: AgentVerifyOutcome): AgentLoopResult => {
    emitLoopState('settled', turn)
    return {
      status: 'completed',
      turns: turn,
      calls: totalCalls,
      verifierId: verifier.id,
      ...(outcome.evidence ? { evidence: outcome.evidence } : {}),
      usage: usageOf(turn),
    }
  }

  const humanRequiredError = (outcome: AgentVerifyOutcome, turn: number): AgentError =>
    new AgentError(
      'execution_failed',
      `验证器 ${verifier.id} 判定需人工介入：${outcome.reason ?? '完成候选未通过且不可重试'}`,
      'human_required',
      {
        verifierId: verifier.id,
        ...(outcome.evidence ? { evidence: outcome.evidence } : {}),
        usage: usageOf(turn),
      },
    )
  // Agent Long Task：确认门落单元边界判据的运行水位——由本循环成功调用 `report_unit` 推进。
  let activeUnitKey: string | null = null
  const afterUnitGateUsed = new Set<string>()

  // Agent Long Task：循环上界与超限文案读同一个解析结果（单源＝预设 longTask.maxTurns）。
  for (let turn = 1; turn <= longTask.maxTurns; turn += 1) {
    throwIfAborted(signal)
    checkDuration(turn)
    emitLoopState('thinking', turn)
    const turnStep = recordOf(`turn-${turn}`, 'llm', `第 ${turn} 轮`, turn)
    await emitAndPersist(options, turnStep)
    // 1136：按阶段工具暴露——阶段由循环事实派生（D-01），pre-step 钩子收窄当轮可见集（D-02/D-03）。
    const phase: AgentPreStepPhase = pendingVerifying ? 'verifying' : planningMode ? 'planning' : 'executing'
    pendingVerifying = false
    const resolution: AgentPreStepResolution = hooks
      ? await hooks.runPreStep({
        runId: agentRunId,
        presetId: preset.descriptor.presetId,
        turn,
        ...(sessionId ? { sessionId } : {}),
        phase,
        capabilitySurface: surface,
        policySummary: policySummaryOf(surface),
      })
      : { visibleTools: surface, visibleToolIds: surface.map((tool) => tool.id) }
    if (resolution.degraded) auditPreStepDegraded(resolution.degraded)
    const turnSurface = resolution.visibleTools
    const allowed = new Set(resolution.visibleToolIds)
    applySystemPrompt(turnSurface, resolution.promptPatch)
    emitToolVisibleIfChanged(phase, resolution.visibleToolIds)
    await maybeCompactContext(turn)

    let text: string
    // 1114 R-12：增量边到边攒。取消／失败时补全没有返回体，已看到的半截正文只能从这里取，
    // 否则界面收到的是「运行已取消」而字却凭空消失（推送腿不能当事实源）。
    let streamed = ''
    let streamedReasoning = ''
    let turnIncomplete = false
    // 1135：在 try 块外接本轮用量（不改变流式/解析逻辑），回合步骤落盘后再累计与判预算。
    let turnUsage: AgentTextUsage | undefined
    const onDelta = (delta: { channel: AgentTokenChannel; text: string }): void => {
      if (delta.channel === 'content') streamed += delta.text
      else streamedReasoning += delta.text
      options.emitToken?.({ stepId: turnStep.stepId, channel: delta.channel, text: delta.text })
    }
    try {
      // 1076b：只转交运行载荷里已有的会话标识（本文件不解析它），宿主据此按会话取数
      const completion = await gateway.completeText(messages, signal, { sessionId: input.sessionId, onDelta })
      text = completion.text
      if (completion.reasoning) streamedReasoning = completion.reasoning
      turnIncomplete = completion.incomplete === true
      turnUsage = completion.usage
      throwIfAborted(signal)
    } catch (error) {
      settleStep(turnStep, signal.aborted ? 'cancelled' : 'failed', error, signal.aborted)
      if (streamed.length > 0 || streamedReasoning.length > 0) {
        turnStep.output = {
          calls: 0,
          sawBlock: false,
          text: streamed,
          incomplete: true,
          ...(streamedReasoning ? { reasoning: streamedReasoning } : {}),
        }
      }
      await emitAndPersist(options, turnStep)
      throw error
    }

    let parsed: ParsedAgentReply
    try {
      parsed = parseAgentReply(text)
    } catch (error) {
      settleStep(turnStep, 'failed', error, false)
      await emitAndPersist(options, turnStep)
      throw error
    }
    turnStep.status = 'succeeded'
    turnStep.output = parsed.calls.length === 0
      ? completionOutputOf(text, parsed, { reasoning: streamedReasoning, incomplete: turnIncomplete })
      : { calls: parsed.calls.length, sawBlock: parsed.sawBlock }
    stampStep(turnStep)
    await emitAndPersist(options, turnStep)

    // 1135：模型回复且回合步骤已持久化后，先累计本轮用量（字段仅有限数时累计，缺失不伪造），再判 Token/时长预算。
    if (turnUsage) {
      if (typeof turnUsage.promptTokens === 'number' && Number.isFinite(turnUsage.promptTokens)) {
        promptTotal = (promptTotal ?? 0) + turnUsage.promptTokens
      }
      if (typeof turnUsage.completionTokens === 'number' && Number.isFinite(turnUsage.completionTokens)) {
        completionTotal = (completionTotal ?? 0) + turnUsage.completionTokens
      }
    }
    checkToken(turn)
    checkDuration(turn)

    if (parsed.calls.length === 0) {
      // 1116：被截断的调用块不是「纯文本完成」——先要求缩小本轮交付体量重发，超过补救上限才按失败收口。
      if (parsed.sawBrokenBlock) {
        if (brokenRecoveries >= BROKEN_BLOCK_RECOVERIES) {
          throw new AgentError('execution_failed', BROKEN_BLOCK_EXHAUSTED, undefined, { usage: usageOf(turn) })
        }
        brokenRecoveries += 1
        messages.push({ role: 'assistant', content: text.slice(0, ARG_PREVIEW_LIMIT) })
        messages.push({ role: 'user', content: BROKEN_BLOCK_RETRY_NOTE })
        continue
      }
      // 1134（D-05）：0 调用完成候选必须过验证器；可重试失败注入纠正消息继续，不可重试按 human_required 收口。
      const verdict = await invokeVerifier(turn, { candidateText: text, calls: [], output: turnStep.output })
      if (verdict.passed) return completedResult(turn, verdict)
      if (verdict.retryable === true) {
        messages.push({ role: 'assistant', content: text.slice(0, ARG_PREVIEW_LIMIT) })
        messages.push({ role: 'user', content: verificationRetryNote(verifier.id, verdict.reason) })
        pendingVerifying = true
        continue
      }
      emitLoopState('settled', turn)
      throw humanRequiredError(verdict, turn)
    }
    messages.push({ role: 'assistant', content: text.slice(0, ARG_PREVIEW_LIMIT) })
    emitLoopState('acting', turn)

    const results: string[] = []
    let exitPlanCandidate: { candidateText: string; output?: Record<string, unknown> } | undefined
    for (let index = 0; index < parsed.calls.length; index += 1) {
      throwIfAborted(signal)
      const call = parsed.calls[index]!
      if (!allowed.has(call.tool)) {
        throw new AgentError('invalid_arguments', `工具不在能力面内：${call.tool}`)
      }
      const callStep = recordOf(
        `turn-${turn}-call-${index + 1}`,
        'skill',
        turnSurface.find((tool) => tool.id === call.tool)?.name ?? call.tool,
        turn,
        index + 1,
      )
      await emitAndPersist(options, callStep)
      totalCalls += 1
      // 1137：工具声明提前取出——失败回喂与步骤错误都要把工具级 `errorHints` 交给 `describeError`。
      const toolDef = turnSurface.find((tool) => tool.id === call.tool)
      try {
        // Agent Long Task：确认门落单元边界——仅声明 longTask 的运行生效。
        // 档位覆盖为 allow（免应答）/ deny（管道直拒）时不产生交互确认，跳过边界判据。
        if (
          preset.descriptor.longTask !== undefined
          && toolDef?.policy === 'ask'
          && options.policy?.policyOverride !== 'allow'
          && options.policy?.policyOverride !== 'deny'
        ) {
          const verdict = classifyLongTaskGate({
            toolId: call.tool,
            asksConfirmation: true,
            activeUnitKey,
          })
          if (!verdict.ok) throw new AgentError('invalid_arguments', verdict.problem)
          if (verdict.gate && verdict.boundary === 'after-unit' && verdict.unitKey) {
            if (afterUnitGateUsed.has(verdict.unitKey)) {
              throw new AgentError(
                'invalid_arguments',
                `一个单元最多在完成后确认一次：单元 ${verdict.unitKey} 已有关联确认门，请先 report_unit(done) 收口再进入下一单元`,
              )
            }
            afterUnitGateUsed.add(verdict.unitKey)
          }
        }
        const invocation = await gateway.callTool(
          call.tool,
          // 工具参数由模型按能力面 schema 生成，管道侧负责校验；这里只做形状收窄。
          await materializeReferences(call.args, gateway) as Omit<HarnessInvokeArguments, 'skillId'>,
          {
            signal,
            ...(input.sessionId ? { sessionId: input.sessionId } : {}),
            agentRunId,
            // 1098 I-08：调用方的预设身份随每次调用带出。1117 I-03 起宿主已无调度支按它复算集合，
            // 1117 I-02 又删掉了集合的声明位，本字段因此只剩「身份出口」（`host/src` 无读者）；
            // 同批只增的父运行归因键已随 1127 I-10 整面退场（协议字段与透传腿一并删除）。
            callerPresetId: preset.descriptor.presetId,
            // 1097 L2-②：本轮策略逐调用生效（无 `begin()` 快照），Q-01 已签「只影响后续调用」
            ...(options.policy?.policyOverride ? { policyOverride: options.policy.policyOverride } : {}),
            ...(options.policy?.policyReason ? { policyReason: options.policy.policyReason } : {}),
            // Agent Long Task：read_workspace 的路径白名单随调用传到边界（runtime + 宿主端口），
            // 不依赖模型自觉；缺省不写键即空集（不可读）。
            ...(longTask.readScope.length > 0 ? { readScope: longTask.readScope } : {}),
            // Agent Long Task：本运行按预设声明启用了长任务单元跟踪（宿主据此落 unit/progress 事件）。
            ...(preset.descriptor.longTask !== undefined ? { unitTracking: true } : {}),
            ...(documents.length > 0 ? { documents } : {}),
            // Agent Long Task：解析后的预算/单元体量随 token 交宿主做计划提交前的预算预检（不落盘不审计）；
            // 1131 R-05 同批带上解析后的进度档位——宿主在 `unit`／`progress` 写入边界按它收口。
            ...(preset.descriptor.longTask !== undefined
              ? {
                longTaskMaxTurns: longTask.maxTurns,
                longTaskUnitChars: longTask.unitChars,
                longTaskProgressMode: longTask.progressMode,
              }
              : {}),
          },
        )
        const outcome = await invocation.wait()
        if (outcome.status !== 'succeeded') {
          throw new AgentError('execution_failed', outcome.error || `工具 ${call.tool} 执行失败`)
        }
        breaker.recordSuccess(call.tool)
        // 1136：阶段切换——进入规划态后为 planning，退出规划态成功后回 executing。
        if (call.tool === PLAN_ENTER_TOOL_ID) planningMode = true
        else if (call.tool === PLAN_EXIT_TOOL_ID) planningMode = false
        // Agent Long Task：交付单元水位随成功的 report_unit 推进（running 开头、终态收口）。
        if (preset.descriptor.longTask !== undefined && call.tool === REPORT_LONG_TASK_UNIT_TOOL_ID) {
          const unitKey = typeof call.args.key === 'string' ? call.args.key.trim() : ''
          const unitStatus = typeof call.args.status === 'string' ? call.args.status : ''
          if (unitKey && unitStatus === 'running') activeUnitKey = unitKey
          else if (unitKey && activeUnitKey === unitKey && (unitStatus === 'done' || unitStatus === 'skipped' || unitStatus === 'failed')) {
            activeUnitKey = null
          }
        }
        callStep.status = 'succeeded'
        callStep.output = {
          tool: call.tool,
          args: previewOf(call.args),
          runId: invocation.runId,
          status: outcome.status,
          images: outcome.images,
          ...(outcome.content ? { content: outcome.content.slice(0, RESULT_CONTENT_LIMIT) } : {}),
        }
        stampStep(callStep)
        await emitAndPersist(options, callStep)
        checkDuration(turn)
        await hooks?.emit('tools/result', {
          agentRunId,
          presetId: preset.descriptor.presetId,
          turn,
          tool: call.tool,
          toolCallId: invocation.runId,
          status: outcome.status,
          ...(options.policy?.policyOverride ? { policyOverride: options.policy.policyOverride } : {}),
        })
        // 1131 R-03（改 1093 I-05 的适用范围）：收口腿按预设是否声明 `longTask` 分叉——
        // 未声明的运行仍是「提交计划即收口」（1093 计划态语义，不属长任务目标面）；声明了的运行把
        // 提交回来的计划当作本次运行的施工图，继续执行交付单元，直到零调用的那一轮才 completed。
        // 1134（D-05）：收口前同样必须过验证器；通过与否统一在调用循环外结算，避免把验证失败误记成工具失败。
        if (call.tool === PLAN_EXIT_TOOL_ID && preset.descriptor.longTask === undefined) {
          exitPlanCandidate = {
            candidateText: outcome.content ?? '',
            output: callStep.output,
          }
          break
        }
        results.push(JSON.stringify({
          tool: call.tool,
          status: outcome.status,
          runId: invocation.runId,
          images: outcome.images,
          ...(outcome.content ? { content: outcome.content.slice(0, RESULT_CONTENT_LIMIT) } : {}),
        }))
      } catch (error) {
        // 1135：成功步骤落盘后的时长预算超限只抛错，不再回写已落步骤状态（钩子等其它异常仍走工具失败结算）。
        if (error instanceof AgentError && error.terminationReason === 'budget_exhausted') throw error
        settleStep(callStep, signal.aborted ? 'cancelled' : 'failed', error, signal.aborted, toolDef?.errorHints)
        await emitAndPersist(options, callStep)
        if (signal.aborted) throw error
        checkDuration(turn)
        // 1134（D-06）：同一工具连续失败计数/即时拒绝熔断；未熔断的失败作为可恢复结果回喂模型。
        const verdict = breaker.recordFailure(call.tool, error)
        const code = errorCodeOf(error)
        const message = errorMessageOf(error)
        // 1137：可操作错误——失败结果回喂模型时带 retryable/hint（工具级 errorHints 覆盖默认表）。
        const described = describedErrorOf(error, 'execution_failed', toolDef?.errorHints)
        await hooks?.emit('tools/result', {
          agentRunId,
          presetId: preset.descriptor.presetId,
          turn,
          tool: call.tool,
          status: 'failed',
          ...(code ? { errorCode: code } : {}),
          error: message,
        })
        if (verdict.tripped) {
          emitLoopState('settled', turn)
          throw new AgentError(
            'execution_failed',
            `工具 ${call.tool} 连续失败触发熔断（${verdict.count}/${verdict.threshold}${verdict.immediate ? '，即时熔断' : ''}）：${message}`,
            'circuit_broken',
            { usage: usageOf(turn) },
          )
        }
        results.push(JSON.stringify({
          tool: call.tool,
          status: 'failed',
          ...(code ? { errorCode: code } : {}),
          error: message,
          retryable: described.retryable,
          hint: described.hint,
          breakerFailures: verdict.count,
        }))
      }
    }
    if (exitPlanCandidate) {
      const verdict = await invokeVerifier(turn, {
        candidateText: exitPlanCandidate.candidateText,
        calls: [],
        ...(exitPlanCandidate.output !== undefined ? { output: exitPlanCandidate.output } : {}),
      })
      if (verdict.passed) return completedResult(turn, verdict)
      if (verdict.retryable === true) {
        messages.push({ role: 'user', content: verificationRetryNote(verifier.id, verdict.reason) })
        pendingVerifying = true
        continue
      }
      emitLoopState('settled', turn)
      throw humanRequiredError(verdict, turn)
    }
    messages.push({ role: 'user', content: `第 ${turn} 轮工具结果：\n${results.join('\n')}` })
  }
  emitLoopState('settled', longTask.maxTurns)
  throw new AgentError('execution_failed', `自主循环超过最大轮次（${longTask.maxTurns}）`, 'budget_exhausted', {
    usage: usageOf(longTask.maxTurns),
  })
}

function verificationRetryNote(verifierId: string, reason?: string): string {
  const detail = reason && reason.trim() ? `：${reason.trim()}` : ''
  return `验证器 ${verifierId} 判定本轮完成候选未通过${detail}。请在回合预算内修正问题后重新给出最终回复（无工具调用的最终交付）。`
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function normalizeCall(raw: unknown, index: number): AgentCallRequest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AgentError('invalid_arguments', `第 ${index + 1} 个调用不是对象`)
  }
  const tool = (raw as { tool?: unknown }).tool
  if (typeof tool !== 'string' || !tool.trim()) {
    throw new AgentError('invalid_arguments', `第 ${index + 1} 个调用缺少工具 id`)
  }
  const args = (raw as { args?: unknown }).args
  if (args != null && (typeof args !== 'object' || Array.isArray(args))) {
    throw new AgentError('invalid_arguments', `第 ${index + 1} 个调用的 args 必须是对象`)
  }
  return { tool: tool.trim(), args: (args as Record<string, unknown> | undefined) ?? {} }
}

/**
 * 1116：所有预设共享的**交付正文格式**。此前只规定调用协议、没规定回答长什么样，
 * 于是模型把整篇内容堆成一行、或把协议字符混进正文，渲染层无从排版。
 * 落点是提示词而不是 CSS：排版词表（`MarkdownLite`）只认 Markdown 形制。
 */
function answerFormatRules(writeCapable: boolean): string {
  const lines = [
    '交付正文格式（面向用户的回答一律遵守）：',
    '- 用 Markdown 排版：分节用 `##` 小标题，段落之间空一行，并列要点用 `- `，有先后顺序用 `1.` 编号。',
    '- 一行只写一件事，不要把整段内容堆成一行；一段超过约 120 字就分段。',
    '- 表格只在确实是行列数据时使用；文件名、参数、字段名用反引号包裹；不要用星号装饰普通句子。',
    '- 除调用块本身，回答里不得出现 JSON、`{"calls"` 这类协议字符，也不要复述工具名与调用过程。',
    '- 不写「我将」「接下来我会」这类自述过程的话，直接给内容本身。',
  ]
  if (writeCapable) {
    lines.push(
      '- 写进落盘工具的正文用真实换行分段（段落之间空一行），章名或篇名用 `# ` 起头，正文里不得再夹调用协议。',
    )
  }
  return lines.join('\n')
}

/**
 * 1116 → Agent Long Task 规范：所有预设共享的**长任务分步推进**规则，现由预设级
 * `longTask` 策略参数化（预算、单元体量、读取白名单、进度回喂档位）。实测缺陷：用户要求
 * 续写十章，模型在推理里判「一次写十章超出回答上限」后把整篇塞进一枚调用块 ⇒ JSON 被截断
 * ⇒ 运行静默「完成」。期望行为是先拆单元、再逐轮交付，而不是宣告写不完。
 */
function systemPromptOf(
  preset: AgentPreset,
  input: AgentRunInput,
  surface: readonly ToolDefinition[],
  suggested: readonly AgentSuggestedCall[],
  longTask: ResolvedAgentLongTask,
  documents: readonly AgentRunDocument[] = [],
  promptPatch?: string,
): string {
  const catalog = surface.map((tool) => ({
    id: tool.id,
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  }))
  const sequence = suggested.length
    ? suggested.map((call, index) => `${index + 1}. ${call.title} → ${call.tool}${call.optional ? '（可选）' : ''}`).join('\n')
    : '（无建议序列，按输入自行决定）'
  const identity = `你是「${preset.descriptor.name}」${preset.descriptor.description ? `：${preset.descriptor.description}` : '。'}`
  const history = historicalTaskNotesOf(preset, input)
  return `${identity}

你是工作台里的智能体。你可以自主决定调用哪些工具以及调用几轮。

调用协议（每轮只回复一个 JSON 对象，不要输出其他格式）：
{"calls":[{"tool":"<工具 id>","args":{...}}]}

规则：
- 一轮返回 {"calls":[]} 或纯文本（没有任何调用块）即表示任务完成。
- 需要产出时，一轮可以包含多个调用；它们会按顺序执行。
- 只能调用下方能力面内的工具；args 必须符合该工具的 inputSchema。
- 参考图编辑可传 reference/references，元素形如 {"runId":"<之前结果>","index":0}；系统会把它们取成图片。
- 工具结果会下一轮回传给你；不要编造工具结果。
- skill_load 可按名称装载技能正文，用来了解工作方式。
${documents.length > 0 ? `- 本轮附带 ${documents.length} 份文档附件（清单见运行输入里的 documents；正文未直接给出）：只能用 read_document 按名称与 offset 分页读取，读完相关单元再下结论，不得臆造未读内容。\n` : ''}${history}
${answerFormatRules(surface.some((tool) => tool.id === WORKSPACE_WRITE_TOOL.id))}

${longTaskRulesOf(longTask, { unitReporting: surface.some((tool) => tool.id === REPORT_LONG_TASK_UNIT_TOOL_ID) })}

能力面（工具注册表元数据）：
${JSON.stringify(catalog, null, 2)}

建议调用序列（只是建议，不强制；可按实际情况调整）：
${sequence}${promptPatch ? `\n\n阶段提示：\n${promptPatch}` : ''}`
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index])
}

/**
 * 旧计划里的 LLM 说明只作为人格/领域上下文进入系统提示词：
 * - `{{input.*}}` 用本次运行入参渲染；
 * - `{{steps.*}}` 没有本轮之前的静态步骤可解析，替换成明确占位；模板若自带 `?? 兜底文案`
 *   且被引步的 `when` 守卫本轮确证不成立（默认创作态没有章节文本，提取步必被跳过），
 *   则落兜底文案——不再把「没跑过」说成「前序轮次已提供」（1094 Q-19 / P-1）；
 * - 不按步骤索引执行、不补跑任何 llm 步骤——控制流仍由 loop 的轮次决定。
 */
function historicalTaskNotesOf(preset: AgentPreset, input: AgentRunInput): string {
  const notes: string[] = []
  for (const step of preset.steps) {
    if (step.kind !== 'llm') continue
    const parts: string[] = []
    if (step.system?.trim()) parts.push(`系统说明：\n${renderHistoricalText(step.system, input, preset.steps)}`)
    if (step.instruction.trim()) {
      parts.push(`任务指令：\n${renderHistoricalText(step.instruction, input, preset.steps)}`)
    }
    if (parts.length) notes.push(`- ${step.title}（${step.key}）\n${parts.join('\n')}`)
  }
  if (notes.length === 0) return ''
  return `
历史任务说明（仅参考，不构成控制流）：
以下文字来自旧静态计划，只用于补足人格、领域知识与任务意图；不要按步骤顺序自动执行，也不要为了补齐这些步骤而虚构调用。是否调用工具、调用几轮仍由你根据当前输入决定。

${notes.join('\n\n')}
`
}

function renderHistoricalText(
  template: string,
  input: AgentRunInput,
  steps: readonly AgentPlanStep[],
): string {
  const record = input as unknown as Record<string, unknown>
  return template.replace(PLACEHOLDER_PATTERN, (_all, token: string) => {
    const { path, fallback } = splitPlaceholder(token)
    if (path.startsWith('steps.')) {
      if (fallback && stepGuardState(steps, path.split('.')[1] ?? '', record) === false) return fallback
      return '（由你前序轮次的分析结果提供）'
    }
    if (!path.startsWith('input.')) return fallback ?? ''
    const value = valueAtPath(record, path.slice('input.'.length))
    // 空串同样按「无值」处理：兜底文案的意义就是别让指令里出现一个读不出来的空块
    if (value == null || value === '') return fallback ?? ''
    return typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  })
}

function valueAtPath(root: unknown, path: string): unknown {
  let current = root
  for (const raw of path.split('.')) {
    const match = /^(.+?)\[(\d+)\]$/.exec(raw)
    const key = match ? match[1]! : raw
    if (current == null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[key]
    if (match && Array.isArray(current)) current = current[Number(match[2])]
  }
  return current
}

/**
 * 完成轮的最终回复：纯文本保留 text；JSON 对象额外写 parsed 并平铺，供 buildOutputs 继续找 info。
 *
 * 1114 D-05／R-05：`reasoning`（模型推理原文）与 `incomplete`（流未收满）**缺席即不写键**——
 * 结算步的 `output` 是呈现事实源，凭空多出的空串会让界面长出一个空的思考区。
 */
function completionOutputOf(
  text: string,
  parsed: ParsedAgentReply,
  meta: { reasoning: string; incomplete: boolean },
): Record<string, unknown> {
  // 1116：被截断的调用块**不写 `text`**——半截协议 JSON 既不是交付正文，也会顺着历史腿喂回模型；
  // 打 `broken` 与 `incomplete` 让界面与排查都看得见这一轮没收口。
  if (parsed.sawBrokenBlock) {
    return {
      calls: 0,
      sawBlock: true,
      broken: true,
      incomplete: true,
      ...(meta.reasoning ? { reasoning: meta.reasoning } : {}),
    }
  }
  const output: Record<string, unknown> = {
    calls: 0,
    sawBlock: parsed.sawBlock,
    text,
    ...(meta.reasoning ? { reasoning: meta.reasoning } : {}),
    ...(meta.incomplete ? { incomplete: true } : {}),
  }
  const object = parseObjectReply(text)
  if (!object) return output
  // 空的调用信封（{"calls":[]}）只是协议收口，不是结构化产物；不写 parsed，避免 buildOutputs 把它当 structured。
  if (Object.keys(object).every((key) => key === 'calls' || key === 'sawBlock')) return output
  return { ...output, ...object, parsed: object }
}

/** 从最终回复里取 JSON 对象；容忍围栏与前后说明文字，失败不算运行失败。 */
function parseObjectReply(text: string): Record<string, unknown> | null {
  const candidates: string[] = [text.trim()]
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)
  if (fenced?.[1]) candidates.push(fenced[1].trim())
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1).trim())
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      const parsed: unknown = JSON.parse(candidate)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      // 继续尝试下一个候选；纯文本完成是合法路径。
    }
  }
  return null
}

function inputSummaryOf(input: AgentRunInput, documents: readonly AgentRunDocument[] = []): Record<string, unknown> {
  return {
    chapterText: input.chapterText,
    instruction: input.instruction,
    toolId: input.toolId,
    promptPresetText: input.promptPresetText,
    promptPresetNegative: input.promptPresetNegative,
    promptPresetIds: input.promptPresetIds,
    ...(documents.length > 0 ? { documents: documentsManifestOf(documents) } : {}),
  }
}

function recordOf(
  key: string,
  kind: AgentStepSnapshot['kind'],
  title: string,
  turnIndex: number,
  callIndex?: number,
): AgentStepSnapshot {
  return {
    stepId: randomUUID(),
    key,
    kind,
    title,
    status: 'running',
    attempt: 1,
    turnIndex,
    ...(callIndex ? { callIndex } : {}),
    startedAt: new Date().toISOString(),
  }
}

function settleStep(
  step: AgentStepSnapshot,
  status: 'failed' | 'cancelled',
  error: unknown,
  aborted: boolean,
  hints?: Readonly<Record<string, string>>,
): void {
  step.status = status
  if (!aborted) {
    const code = (errorCodeOf(error) ?? (error instanceof AgentError ? error.code : 'execution_failed')) as HarnessErrorCode
    const described = describedErrorOf(error, 'execution_failed', hints)
    step.error = {
      code,
      message: (error instanceof Error ? error.message : '轮次执行失败').slice(0, 500),
      retryable: described.retryable,
      hint: described.hint,
    }
  }
  stampStep(step)
}

/**
 * 1137：从任意抛出物归一出可操作错误描述——显式错误字段（HarnessToolError/AgentError 覆盖位）
 * 优先于工具级 `errorHints`，二者都优先于 `describeError` 默认表。
 */
function describedErrorOf(
  error: unknown,
  fallbackCode: string,
  hints?: Readonly<Record<string, string>>,
): { retryable: boolean; hint: string } {
  const rawCode = errorCodeOf(error)
  const code = typeof rawCode === 'string' && rawCode.trim() ? rawCode.trim() : fallbackCode
  const record = error && typeof error === 'object'
    ? error as { retryable?: unknown; hint?: unknown }
    : {}
  return describeError(code, {
    ...(typeof record.retryable === 'boolean' ? { retryable: record.retryable } : {}),
    ...(typeof record.hint === 'string' && record.hint.trim() ? { hint: record.hint } : {}),
    ...(hints ? { hints } : {}),
  })
}

function stampStep(step: AgentStepSnapshot): void {
  const endedAt = new Date()
  step.endedAt = endedAt.toISOString()
  const started = step.startedAt ? Date.parse(step.startedAt) : NaN
  step.durationMs = Number.isFinite(started) ? Math.max(0, endedAt.getTime() - started) : 0
}

async function emitAndPersist(options: AgentLoopOptions, step: AgentStepSnapshot): Promise<void> {
  options.emitStep(step)
  await options.persistStep(step).catch(() => undefined)
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new AgentError('execution_failed', '运行已取消')
}

function previewOf(value: unknown): unknown {
  try {
    const text = JSON.stringify(value)
    if (text.length <= ARG_PREVIEW_LIMIT) return JSON.parse(text)
    return { truncated: true, preview: text.slice(0, ARG_PREVIEW_LIMIT) }
  } catch {
    return undefined
  }
}

async function materializeReferences(
  args: Record<string, unknown>,
  gateway: AgentGateway,
): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...args }
  if (isReferenceRef(next.reference)) next.reference = await materializeReference(next.reference, gateway)
  if (Array.isArray(next.references)) {
    const list: unknown[] = []
    for (const item of next.references) {
      list.push(isReferenceRef(item) ? await materializeReference(item, gateway) : item)
    }
    next.references = list
  }
  return next
}

function isReferenceRef(value: unknown): value is { runId: string; index: number } {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as { runId?: unknown }).runId === 'string'
    && typeof (value as { index?: unknown }).index === 'number',
  )
}

/** 1101a：自由创作链的参考图步与本文件共用同一份取图/命名口径。 */
export async function materializeReference(
  ref: { runId: string; index: number },
  gateway: AgentGateway,
): Promise<{ name: string; mimeType: string; dataBase64: string }> {
  const artifact = await gateway.readArtifact(ref.runId, ref.index)
  const extension = artifact.mimeType === 'image/jpeg' ? '.jpg' : artifact.mimeType === 'image/webp' ? '.webp' : '.png'
  return {
    name: `agent-ref-${ref.index}${extension}`,
    mimeType: artifact.mimeType,
    dataBase64: Buffer.from(artifact.bytes).toString('base64'),
  }
}
