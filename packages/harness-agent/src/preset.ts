import { skillToolId } from '@soforge/harness-skill'
import type {
  AgentLongTaskProgressMode,
  AgentPlanStepSummary,
  AgentPresetDescriptor,
  AgentRunDocument, AgentRunInput, AgentRunPolicy,
  AgentRunStatus,
  AgentRunUsage,
  AgentTerminationReason,
  AgentSkillBinding,
  AgentSkillResponsibility,
  AgentStepKind,
  AgentStepSnapshot,
  AgentTokenChannel,
  HarnessErrorCode, HarnessInvokeArguments,
  ModelSlot,
} from '@soforge/harness-protocol'

/**
 * 1070 智能体域：预设声明与执行器契约。
 *
 * 预设是纯数据（编译期常量，遵循插件装载模式）；执行器只解释数据，
 * 控制流由计划固定，LLM 只产出内容（AGENTS.md §2）。
 * 1093 I-06：档位轴取消后每个预设只有**一份计划**（`steps`）——不再按档分套、
 * 不再有档位取计划函数；能力面（技能作用域 / 工具白名单 / 技能绑定）由这份计划派生。
 */

/** LLM 文本步骤：模板渲染 → 网关补全 →（可选 JSON）解析为步骤输出 */
export interface AgentLlmStep {
  kind: 'llm'
  key: string
  title: string
  /** 系统提示（可选） */
  system?: string
  /** 用户指令模板，支持 {{input.x}} 与 {{steps.key.path}} 占位 */
  instruction: string
  /** 输出形态：text（默认）或 json（解析失败按步骤失败处理） */
  expect?: 'text' | 'json'
  /** 路径真值才执行，否则步骤 skipped（如 input.chapterText） */
  when?: string
  /** 失败不中止运行（运行终态按 partial 计） */
  optional?: boolean
  /** 失败重试次数（不含首次）；仅对可重试错误生效（超时/模型不可用/执行失败） */
  retries?: number
  /** 重试退避基数（毫秒，按已重试次数线性递增；默认 800） */
  backoffMs?: number
  /** 单步超时（毫秒）；超时按可重试失败处理 */
  timeoutMs?: number
  /**
   * 1114 I-10：该步需要、但**不由技能步派生**的能力工具 id（如小说预设的章节写盘）。
   * 只增暴露面、不构成授权（强制点仍在调用边界的策略管道）；未登记的 id 由
   * `capabilitySurfaceOf` 静默跳过（fail closed）。声明落在步骤而非描述符，
   * 是为了守住「白名单唯一派生自计划」这条判据（`check.mjs` 判据 4 逐字不变）。
   */
  tools?: readonly string[]
}

/** 技能步骤：经既有技能运行链（逐次确认 + 审计 + 账号归属）生成产物 */
export interface AgentSkillStep {
  kind: 'skill'
  key: string
  title: string
  skillId: string
  /** 提示词来源路径（input/steps 下取字符串），缺失时回退 promptFallback */
  promptFrom?: string
  promptFallback?: string
  negativeFrom?: string
  count?: number
  ratio?: string
  /**
   * 1084：运行期解析比例（如 `steps.analyze.heroRatio`）。
   * 解析值必须在 `ratioOptions` 内才采用，否则回退 `ratio`——平台不同比例不同，
   * 但步骤仍是编译期常量，不允许预设按分支改控制流。
   */
  ratioFrom?: string
  /** 1084：`ratioFrom` 允许值白名单（由预设声明，避免执行器内置第二份比例表） */
  ratioOptions?: readonly string[]
  /** 参考图来源：先前技能步骤产物图（如 steps.portrait.images[0]） */
  referenceFrom?: string
  /**
   * 2026-12-02：该技能在本智能体里承担的职责。
   * 与 `descriptor.skillBindings` 同源（由 `skillBindingsOf` 汇总）。
   */
  responsibility?: AgentSkillResponsibility
  when?: string
  optional?: boolean
  /** 失败重试次数（不含首次）；仅对可重试错误生效（超时/引擎离线/执行失败） */
  retries?: number
  /** 重试退避基数（毫秒，按已重试次数线性递增；默认 800） */
  backoffMs?: number
  /** 单步超时（毫秒）；超时按可重试失败处理 */
  timeoutMs?: number
}

/**
 * 静态计划里的人工确认门步（仅作计划语料与提示词素材）。
 * 1131 R-02／R-06：调度器侧挂起态 `awaiting-confirmation` 随 `free-create` 链退场——自主循环不消费本步，
 * 长任务的人工把关点在单元边界的工具管道 `ask`（见 `long-task-gates.ts`），不在这张步骤表里。
 */
export interface AgentGateStep {
  kind: 'gate'
  key: string
  title: string
  /** 确认提示文案（运行弹窗展示，说明这一步在确认什么） */
  confirmText?: string
  /**
   * 1084：运行期解析确认文案（如 `steps.analyze.summary`），用于把识别出的
   * 平台/类目/图组方案带给用户；解析为空时回退 `confirmText`。
   */
  confirmTextFrom?: string
  /** 路径真值才需要确认，否则步骤 skipped */
  when?: string
}

/** 归档步骤：由执行器内置落地（运行与步骤快照落库），预设只声明时机 */
export interface AgentPersistStep {
  kind: 'persist'
  key: string
  title: string
}

export type AgentPlanStep = AgentLlmStep | AgentSkillStep | AgentGateStep | AgentPersistStep

/**
 * 1093 I-04：建议调用序列（能力面 + 建议调用的新形状）。
 *
 * `tool` 是能力工具 id。它只进模型提示词，**不构成控制流**——控制权在 loop.ts 的轮次循环。
 */
export interface AgentSuggestedCall {
  tool: string
  title: string
  optional?: boolean
}

/** 智能体预设：智能体插件向注册表提供的编译期常量 */
export interface AgentPreset {
  descriptor: AgentPresetDescriptor
  /** 本智能体的唯一计划（控制流固定，LLM 只产出内容）。 */
  steps: readonly AgentPlanStep[]
  /** 1093 I-04：由技能步派生的建议调用序列；只进提示词，不按它索引推进。 */
  suggestedCalls?: readonly AgentSuggestedCall[]
}

/**
 * 1094 Q-19 / P-1（已拍「P-1 本批做」）：模板占位符的**唯一**解析口径。
 *
 * `{{path}}` 之外多一种显式兜底写法 `{{path ?? 兜底文案}}`——「有则用、无则跳」的载体。
 * 取值缺失/为空，或所引步骤本轮被自己的 `when` 守卫跳过时，落兜底文案，而不是留一处空白
 * （执行器面）或一句「由你前序轮次的分析结果提供」（自主循环面）：章节提取步带 `when: 'input.chapterText'`，
 * 本轮没有资料文本时常态不执行（1114 D-01 前这句写的是「默认会话态已是创作模式」），
 * 章节提取步常态不执行，两种旧写法都会把「没跑过」写成「好像跑过」，模型据此虚构提取结果。
 * `renderTemplate` 与 `loop.ts` 的 `renderHistoricalText` 都读这里，不再各写一份正则。
 */
export const PLACEHOLDER_PATTERN = /\{\{\s*([^{}]+?)\s*\}\}/g

export function splitPlaceholder(token: string): { path: string; fallback: string | null } {
  const at = token.indexOf('??')
  if (at < 0) return { path: token.trim(), fallback: null }
  return { path: token.slice(0, at).trim(), fallback: token.slice(at + 2).trim() || null }
}

/** `input.a.b` 形式的浅路径取值（不支持下标：守卫语义只看有没有值，与执行器的取值面同源） */
function inputPathValue(root: Record<string, unknown>, path: string): unknown {
  let current: unknown = root
  for (const segment of path.split('.')) {
    if (current == null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[segment]
  }
  return current
}

/**
 * 被引用步的 `when` 守卫在本轮的落点：`true` = 成立、`false` = 确证不成立（该步会被跳过）、
 * `null` = 无从判定（步骤没声明 `when`，或守卫指向 `steps.*`——前序产物在写提示词时还看不到）。
 * 只认 `input.` 前缀，不把 `when` 扩成表达式语言（Q-19 已拍 P-3 不做）。
 */
export function stepGuardState(
  steps: readonly AgentPlanStep[],
  key: string,
  input: Record<string, unknown>,
): boolean | null {
  const step = steps.find((item) => item.key === key)
  const when = step && 'when' in step ? step.when : undefined
  if (!when || !when.startsWith('input.')) return null
  const value = inputPathValue(input, when.slice('input.'.length))
  return value != null && value !== ''
}

/** 计划里的技能步 → 建议调用序列（I-04）；未知技能没有能力工具，不进建议面。 */
export function suggestedCallsFromSteps(steps: readonly AgentPlanStep[]): AgentSuggestedCall[] {
  const calls: AgentSuggestedCall[] = []
  for (const step of steps) {
    if (step.kind !== 'skill') continue
    const tool = skillToolId(step.skillId)
    if (!tool) continue
    calls.push({ tool, title: step.title, ...(step.optional ? { optional: true } : {}) })
  }
  return calls
}

/**
 * 能力面派生（I-06 收口）：工具白名单 = 计划里技能步映射出的能力工具，去重保序。
 * 各内容包不再各自维护 `*_TOOL_WHITELIST` 常量，避免与计划漂移。
 *
 * 1114 I-10 加宽同一处：非技能步也能在 `tools` 上声明所需能力工具（章节写盘那类），
 * 派生源仍只有这一份计划——白名单不是第二份事实源，未知 id 由暴露面函数丢弃。
 */
export function toolWhitelistOf(steps: readonly AgentPlanStep[]): string[] {
  const ids: string[] = []
  for (const step of steps) {
    if (step.kind === 'skill') {
      const tool = skillToolId(step.skillId)
      if (tool && !ids.includes(tool)) ids.push(tool)
      continue
    }
    for (const tool of step.kind === 'llm' ? step.tools ?? [] : []) {
      if (!ids.includes(tool)) ids.push(tool)
    }
  }
  return ids
}

/**
 * 预设装配（各骨架的唯一出口）：从单一计划派生描述符的展示面与能力面。
 *
 * `skillScope` / `skillBindings` / `toolWhitelist` / `plan` 全部由 `steps` 派生，
 * 内容包只声明字段词表、提示词与比例——「计划是控制流唯一真值」只有一处实现。
 */
export function composePreset(input: {
  descriptor: AgentPresetDescriptor
  plan: readonly AgentPlanStep[]
}): AgentPreset {
  return {
    descriptor: {
      ...input.descriptor,
      skillScope: skillScopeOf(input.plan),
      skillBindings: skillBindingsOf(input.plan),
      toolWhitelist: toolWhitelistOf(input.plan),
      plan: planSummaries(input.plan),
    },
    steps: input.plan,
    suggestedCalls: suggestedCallsFromSteps(input.plan),
  }
}

export function planSummaries(steps: readonly AgentPlanStep[]): AgentPlanStepSummary[] {
  return steps.map((step) => {
    // 「可跳过」= 显式 optional，或带 when 条件（条件不成立即 skipped）；
    // 两者都意味着该步不会让整跑失败，界面与续跑口径一致。
    const skippable = ('optional' in step && step.optional === true) || ('when' in step && Boolean(step.when))
    return {
      key: step.key,
      kind: step.kind as AgentStepKind,
      title: step.title,
      ...(skippable ? { optional: true } : {}),
      ...(step.kind === 'skill' && step.responsibility ? { responsibility: step.responsibility } : {}),
    }
  })
}

/**
 * 2026-12-03（1087 I-04）：技能 → 能力工具的**唯一映射**在 `harness-skill` 的 `skillToolId`，
 * 本包只转出，不再维护第二份 `if` 链。未知技能返回 undefined——描述符里不写绑定。
 */
export { skillToolId }

/** 计划里出现的技能作用域（由步骤派生，不再由各骨架各自维护一份常量）。 */
export function skillScopeOf(steps: readonly AgentPlanStep[]): string[] {
  const scope: string[] = []
  for (const step of steps) {
    if (step.kind !== 'skill' || scope.includes(step.skillId)) continue
    scope.push(step.skillId)
  }
  return scope
}

/** 技能—工具绑定：按技能汇总它在本智能体里承担的职责。 */
export function skillBindingsOf(steps: readonly AgentPlanStep[]): AgentSkillBinding[] {
  const bySkill = new Map<string, { toolId: string; roles: AgentSkillResponsibility[] }>()
  for (const step of steps) {
    if (step.kind !== 'skill') continue
    const toolId = skillToolId(step.skillId)
    if (!toolId) continue
    const entry = bySkill.get(step.skillId) ?? { toolId, roles: [] }
    if (step.responsibility && !entry.roles.includes(step.responsibility)) {
      entry.roles.push(step.responsibility)
    }
    bySkill.set(step.skillId, entry)
  }
  return [...bySkill].map(([skillId, entry]) => ({
    skillId,
    toolId: entry.toolId,
    responsibilities: entry.roles,
  }))
}

/** 步骤执行可见的最小上下文：不含任何宿主服务句柄（红线 AGENTS.md §2/§3）。 */
export interface AgentStepContext {
  readonly input: AgentRunInput & Readonly<Record<string, unknown>>
  /** 已完成步骤的输出，按步骤 key 索引 */
  readonly stepOutputs: Readonly<Record<string, Readonly<Record<string, unknown>>>>
}

export class AgentError extends Error {
  readonly code: HarnessErrorCode
  /** 1134：终态原因（四值闭集）；取消/普通失败不带。 */
  readonly terminationReason?: AgentTerminationReason
  /** 1134：验证器判定需人工介入时携带作出判定的验证器 id 与证据。 */
  readonly verifierId?: string
  readonly evidence?: Readonly<Record<string, unknown>>
  /** 1135：预算超限等失败终态携带的运行累计用量 */
  readonly usage?: AgentRunUsage
  /** 1137：显式覆盖的可重试性（缺省由序列化边界按 `describeError` 填充） */
  readonly retryable?: boolean
  /** 1137：显式覆盖的可操作建议（缺省由序列化边界按 `describeError` 填充） */
  readonly hint?: string
  constructor(
    code: HarnessErrorCode,
    message: string,
    terminationReason?: AgentTerminationReason,
    meta?: {
      verifierId?: string
      evidence?: Readonly<Record<string, unknown>>
      usage?: AgentRunUsage
      retryable?: boolean
      hint?: string
    },
  ) {
    super(message)
    this.name = 'AgentError'
    this.code = code
    if (terminationReason) this.terminationReason = terminationReason
    if (meta?.verifierId) this.verifierId = meta.verifierId
    if (meta?.evidence) this.evidence = meta.evidence
    if (meta?.usage) this.usage = meta.usage
    if (typeof meta?.retryable === 'boolean') this.retryable = meta.retryable
    if (meta?.hint) this.hint = meta.hint
  }
}

/** 运行记录（内存态）：快照 + 归属 + 取消控制 */
export interface AgentRunRecord {
  snapshot: {
    agentRunId: string
    presetId: string
    status: AgentRunStatus
    steps: AgentStepSnapshot[]
    outputs?: Readonly<Record<string, unknown>>
    error?: { code: HarnessErrorCode; message: string; retryable?: boolean; hint?: string }
    /** 排队位次（1 起，仅 queued 时赋值） */
    queuePosition?: number
    /** 1134：运行终态原因（verified / budget_exhausted / circuit_broken / human_required） */
    terminationReason?: AgentTerminationReason
    /** 1134：实际作出完成/失败判定的验证器 id */
    verifierId?: string
    /** 1134：验证器证据（不得含凭据） */
    evidence?: Readonly<Record<string, unknown>>
    /** 1135：运行累计用量（只进内存快照与返回，不落库） */
    usage?: AgentRunUsage
  }
  userId: string
  client: string
  input: AgentRunInput
  /** 1097 L2-②：本次运行的策略覆盖（宿主 IPC 白名单收口后的值；缺省＝不注入） */
  policy?: AgentRunPolicy
  /** 1134：本次运行的验证器 id 覆盖（启动前解析；缺省用预设声明或默认验证器） */
  verifierId?: string
  controller: AbortController
}

/** 1134：经网关写入会话事件的形制（宿主落到 `session_events`，不另建存储）。 */
export interface AgentSessionEventInput {
  kind: string
  payload: Record<string, unknown>
}

/** 1134：Agent 网关审计行（宿主映射到 16 闭键 `HarnessAuditEntry`）。 */
export interface AgentAuditEntry {
  client: string
  action: string
  agentId: string
  agentRunId?: string
  status?: string
  errorCode?: HarnessErrorCode
  kind?: 'tool' | 'approval' | 'policy' | 'agents.run' | 'skill' | 'preset' | 'memory' | 'governance'
  sessionId?: string
  policyRef?: string
  decision?: 'allow' | 'ask' | 'deny' | 'allowed-once' | 'allowed-session' | 'rejected' | 'cancelled' | 'unavailable'
  terminationReason?: AgentTerminationReason
}

export interface AgentPolicy {
  /** 在创建运行前强制校验账号许可与智能体启停状态；失败必须抛 AgentError。 */
  assertCanRun(userId: string, preset: AgentPreset): void
}

/** 1114 D-06：一次补全的增量回调——正文道与推理道分开送达，调用方不 await 其返回值。 */
export type AgentTextDeltaHandler = (delta: { channel: AgentTokenChannel; text: string }) => void

/** 1135：单次文本补全的用量读数（字段缺失不伪造）。 */
export interface AgentTextUsage {
  promptTokens?: number
  completionTokens?: number
}

/**
 * 1114 D-05／R-05：文本补全的结算读数。
 *
 * `text` 仍是整段终稿（与改前的字符串返回逐字同义）；`reasoning` 与 `incomplete` **缺席即不写键**——
 * 上游没给推理字段时不该在界面凭空长出空的思考区，流完整收满时也不该给正常回复打上残缺标记。
 * 1135：`usage`（可选）为上游返回的用量读数，缺失不写键。
 */
export interface AgentTextCompletion {
  text: string
  reasoning?: string
  incomplete?: boolean
  usage?: AgentTextUsage
}

/** 1135：自主循环预算（Token/时长轴各可选；未配置轴不检查；`now` 供测试注入时钟）。 */
export interface AgentRunBudget {
  maxTokens?: number
  maxDurationMs?: number
  now?: () => number
}

/**
 * 1114 I-05：拼进模型请求的历史轮次。
 *
 * 与 `AgentGateway.completeText` 的消息位同形（少 `system`：系统提示词只由预设给一枚），
 * 由宿主从会话事件重建后交出；本包不解析它的来源、也不自己带上限（上限是宿主配置）。
 */
export interface AgentHistoryTurn {
  role: 'user' | 'assistant'
  content: string
}

/** 宿主网关：执行器对宿主能力的唯一访问面（llm/技能运行/持久化都被收敛在此）。 */
export interface AgentGateway {
  currentUser(): string
  /**
   * LLM 文本补全（模型网关内部持有 LlmService，智能体执行面不可直达）。
   *
   * 1093 I-06：档位槽位声明退场后，执行面默认不传 `options`——模型按宿主既有生效链解析
   * （全局默认那条启用连接优先 → config 兜底 → 未配置即失败；1076b 后「激活」动作已退场，
   * 停用行也不再充当全局默认），不静默换模型。`ModelSlot` 引用位保留在
   * 协议层，供其它调用面按需显式指定；具体连接与密钥属宿主账号数据，执行面拿不到（红线 AGENTS.md §2/§3）。
   *
   * 1076b：主循环新增送 `sessionId`（来自运行载荷 `AgentRunInput.sessionId`，本文件不解析它）。
   * 宿主据此把「本会话选的模型连接」解析成适配器；缺省或空串＝该调用面无会话归属，继续走全局默认链。
   * 只传会话标识，不传端点与密钥（红线同上）。
   *
   * 1114 D-06：`onDelta` 是**逐段增量**回调（正文道／推理道分开），返回体仍是整段结果——刻意不做异步
   * 迭代器，那会把两条链与全部假件重排一遍（方案评估 D-06）。增量的去向只有推送腿，落盘仍只发生在
   * 结算：宿主实现必须自己保证「收到 N 次回调只产生一次 `persistStep`」，回调里抛错不得让一次补全变红。
   * 返回类型由 `Promise<string>` 收成 `AgentTextCompletion`：推理原文与残缺标记只能随结算出来（R-05／R-12）。
   */
  completeText(
    messages: readonly { role: 'system' | 'user' | 'assistant'; content: string }[],
    signal: AbortSignal,
    options?: { slot?: ModelSlot; sessionId?: string; onDelta?: AgentTextDeltaHandler },
  ): Promise<AgentTextCompletion>
  /** 技能调用：走 HarnessRuntime 既有链；wait() 轮询至终态 */
  invokeSkill(
    args: {
      skillId: string
      prompt: string
      negativePrompt?: string
      count?: number
      ratio?: string
      reference?: { name: string; mimeType: string; dataBase64: string }
    },
    signal: AbortSignal,
    /** 1093 I-02：会话事件写入键与运行归因（宿主原样透给 runtime 上下文） */
    options?: { sessionId?: string; agentRunId?: string },
  ): Promise<{ runId: string; wait(): Promise<{ status: string; images: AgentStepImage[]; error?: string }> }>
  /** 读取技能产物原图（参考图用） */
  readArtifact(runId: string, index: number): Promise<{ bytes: Uint8Array; mimeType: string }>
  /** 只写持久化：运行与步骤快照 */
  persistRun(record: Pick<AgentRunRecord, 'snapshot' | 'userId' | 'input'>): Promise<void>
  persistStep(userId: string, agentRunId: string, step: AgentStepSnapshot): Promise<void>
  /** 步骤事件出口（transport 投影 agent/step） */
  onStep?(agentRunId: string, step: AgentStepSnapshot): void
  /**
   * 1114 D-04：token 级增量出口（transport 投影 agent/token）——**只推送、不落盘**，
   * 与 `onStep` 同为呈现腿。`chunk` 不带 `agentRunId`（由本出口补齐），`stepId` 指向当前 llm 步骤。
   */
  onToken?(agentRunId: string, chunk: { stepId: string; channel: AgentTokenChannel; text: string }): void
  /**
   * 1114 I-05：会话历史取数面（**只读**，不进凭据面）。
   *
   * 宿主从 `session_events` 的轮次面（`turn/user`／`turn/assistant`）重建最近 N 轮问答，
   * 轮数与字符上限都归宿主配置，执行面不解析、也不放宽它；本接口只交出**已成形**的消息前缀。
   * `excludeRunId` 摘掉本次运行自己写入的那轮（宿主在首次持久化时就记用户轮，不排除会把当前
   * 输入重复喂给模型）。缺省＝本装配没有会话历史面，两条链按「无历史」运行，行为逐字不变。
   */
  sessionHistory?(sessionId: string, excludeRunId?: string): AgentHistoryTurn[]
  audit(entry: AgentAuditEntry): void
  /** 1134：循环/压缩事件写入（落到 `session_events`）；缺省＝无会话事件腿（既有测试与无会话装配不变） */
  recordSessionEvents?(sessionId: string, events: readonly AgentSessionEventInput[]): void
  /** 1134：会话事件剩余容量（宿主以 `SESSION_EVENT_MAX_PER_SESSION` 扣减当前计数）；缺省按容量 0 失败关闭（跳过压缩并审计） */
  sessionEventCapacity?(sessionId: string): number
  /**
   * 1093 I-02b：受控工具出口——执行面可持工具句柄，但每次调用都必须从
   * `ToolExecutionPipeline` 进入（policy → approval → guard → execute → post-execute → 结算），
   * 不提供绕过管道的注册表直调面；`secrets`/`store`/`comfy`/`llm` 也不因本出口成为网关成员。
   */
  callTool(
    name: string,
    args: Omit<HarnessInvokeArguments, 'skillId'> | { name: string },
    token: AgentToolCallToken,
  ): Promise<{
    runId: string
    wait(): Promise<{ status: string; images: AgentStepImage[]; error?: string; content?: string }>
  }>
}

export interface AgentStepImage {
  /** 来源技能运行 id；后续参考图步骤按 runId + index 读取产物。 */
  runId: string
  index: number
  filename: string
  subfolder?: string
  type?: string
  url: string
  mimeType: string
}

/** 1093 I-02b：`callTool` 的管道上下文；会话/运行归因沿用现有运行上下文，不新增 IPC 形状。
 * 1097 L2-② 只增两枚可选项：授权档位解析出的策略覆盖与其机器码来源，宿主原样并入 `invokeRuntime` 既有 options。
 * 1098 I-08 曾只增两枚可选项：调用方的预设身份与父运行 id（子运行归因）；1117 I-02 起可调集轴退场，
 * `callerPresetId` 只剩身份出口（`host/src` 0 读者），父运行 id 那枚已随 1127 I-10 整面删除。 */
export interface AgentToolCallToken {
  signal: AbortSignal
  sessionId?: string
  agentRunId?: string
  policyOverride?: AgentRunPolicy['policyOverride']
  policyReason?: string
  /** 1098 I-08：发起本次调用的预设 id——`loop.ts` 由 `preset.descriptor.presetId` 无条件写入 */
  callerPresetId?: string
  /**
   * Agent Long Task：本预设声明的工作区只读白名单（相对路径）。
   * `loop.ts` 从 `longTask.readScope` 解析后随每次 `callTool` 带出；宿主转交 runtime 做
   * 调用边界的路径归一与前缀断言。缺省不写键＝不可读（fail closed）。
   */
  readScope?: readonly string[]
  /** Agent Long Task：本运行声明了 `longTask` 并启用交付单元跟踪（宿主据此写 `unit`/`progress` 事件）。 */
  unitTracking?: boolean
  /** Agent Long Task：本运行解析后的回合预算与单元体量（宿主在提交计划时做预算预检，不写入任何持久面）。 */
  longTaskMaxTurns?: number
  longTaskUnitChars?: number
  /**
   * Agent Long Task 1131 R-05：解析后的进度回喂档位（`off`／`unit`）。宿主在 `report_unit` 与
   * `exit_plan_mode` 播种两处按它收口 `unit`／`progress` 会话事件写入；未声明 `longTask` 的运行不写键。
   */
  longTaskProgressMode?: AgentLongTaskProgressMode
  /**
   * 1133：本次运行随消息附带的文档附件（已归一化）。宿主据此响应 `read_document`
   * 分页读取；不随每轮模型输入发送全文。未带文档的运行不写键。
   */
  documents?: readonly AgentRunDocument[]
}
