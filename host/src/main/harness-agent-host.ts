import { BrowserWindow } from 'electron'
import type { HarnessContext, HarnessPluginTable } from '@soforge/harness-core'
import type { ModelSlot } from '@soforge/harness-agent'
import {
  AgentError,
  AgentExecutor,
  AgentHookRegistry,
  AgentRegistry,
  PLAN_ENTER_TOOL_ID,
  PLAN_EXIT_TOOL_ID,
  READ_DOCUMENT_TOOL_ID,
  REPORT_LONG_TASK_UNIT_TOOL_ID,
  PresetPackageProvider,
  RunScheduler,
  isReadDocumentInput,
  isReportLongTaskUnitInput,
  longTaskBudgetProblem,
  readDocumentSlice,
  parsePlanMarkdown,
  resolveLongTaskPolicy,
  type AgentGateway,
  type AgentPreset,
  type AgentStepImage,
  type PresetPackageRoots,
} from '@soforge/harness-agent'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { builtinSkillSpecOf, skillIdOfTool } from '@soforge/harness-skill'
import { SKILL_LOAD_TOOL_ID, WORKSPACE_READ_TOOL_ID, WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import {
  IPC,
  type AgentTokenDelta,
  type AppRunConfig,
  type HarnessInvokeArguments,
} from '@soforge/harness-protocol'
import type { HarnessAuditEntry, HarnessRuntime } from '@soforge/harness-runtime'
import type { LlmError, LlmService } from '@soforge/harness-llm'
import type { AuthService } from '@soforge/harness-core'
import type { AgentHistoryLimits, SessionEventInput } from '@soforge/harness-domain'
import { applySessionPlanAction, sessionPlanPhaseOf } from './session-plan'
import {
  LONG_TASK_LEDGER_VERSION,
  createWorkspaceLongTaskPort,
  type LongTaskLedgerUnit,
  type WorkspaceLongTaskPort,
} from './workspace-long-task'
import { appendTurnEvent, readAgentHistory, settledAnswerTextOf, turnSessionIdOf } from './session-turns'
import { createCompactionPort, createVerifierLookup } from './harness-governance-plugins'
import type { ModelConnectionService } from './model-connection-service'
import type { WorkspaceDb } from './workspace-db'

/**
 * 1070 智能体宿主装配：网关适配器（技能运行/模型/持久化/审计收敛）与两个插件。
 *
 * 隔离红线：执行器只经 AgentGateway 访问宿主能力，ctx 的 llm/comfy/store/secrets
 * 不进入执行面；技能步骤沿用 HarnessRuntime 既有确认与审计链。
 * 1090 I-06：执行面交回来的只是档位解析出的**模型槽位引用名**（D-06 的 `user.active` 之类），
 * 具体模型名仍由宿主在这里取数后传给 `llm.complete` 的覆盖位——槽位不承载端点与密钥。
 */

export interface AgentHostDeps {
  db: WorkspaceDb
  license: { requireAccess(userId: string): { userId: string } }
  broadcastStep(payload: { agentRunId: string; step: unknown }): void
  /** 1114 D-04：token 级增量广播（呈现腿，不落库、不进 MCP 面） */
  broadcastToken(payload: AgentTokenDelta): void
  /** 运行进入终态时由宿主决定是否发系统通知。 */
  notifyRunSettled?(snapshot: import('@soforge/harness-protocol').AgentRunSnapshot): void
  /**
   * 1114 I-05：会话历史的轮数与字符上限（真值来自 `config` 的 `agent` 段，装配处以 `AppAgentConfig` 传入）。
   * 缺省＝本装配不挂历史腿（现网测试调用点不传即保持改动前行为，历史前缀为空、消息形状逐字不变），
   * **不静默换一套默认值**。
   */
  historyLimits?: AgentHistoryLimits
  /** 1135：`config` 的 `run` 段（预算两轴）；缺省＝不设预算，行为与旧版逐字一致。 */
  run?: Partial<AppRunConfig>
  /** 1136：`config` 的 `agent.preStepTimeoutMs`（pre-step 钩子单处理器超时，毫秒）；缺省回落默认 50 */
  preStepTimeoutMs?: number
  /**
   * Agent Long Task：进度台账端口（缺省时按真库自动构造；测试假库没有会话/工作区方法时自动跳过，
   * 保持既有用例的事件谱逐字不变）。
   */
  longTaskLedger?: WorkspaceLongTaskPort
  /** 目录化预设三根（project/custom/user，绝对路径且不得取 process.cwd()）；缺省不挂目录包装载 */
  presetRoots?: PresetPackageRoots
  /** 目录化预设启停/信任状态 JSON（宿主 userData/preset-packages.json）；缺省仅内存态 */
  presetStatePath?: string
}

type ExecutorGateway = AgentGateway

/** 智能体技能步骤会携带的最小调用参数（与 AgentSkillStep 的执行面一致）。 */
export interface AgentSkillInvocationArguments {
  skillId: string
  prompt: string
  negativePrompt?: string
  count?: number
  ratio?: string
  reference?: { name: string; mimeType: string; dataBase64: string }
}

/** 接受生成参数（count/ratio）的内置技能；archive 固定三阶段、custom 走 params。 */
const GENERATION_ARG_SKILL_IDS: ReadonlySet<string> = new Set(['t2i', 'edit'])

/**
 * 1078 / D-03：按技能类型归一调用参数。
 *
 * 智能体技能步骤只声明最小参数；archive 拒绝 count/ratio 与参考图、custom 拒绝生成参数，
 * 由宿主适配层在提交运行时前剥离，避免预设需要感知每个技能的参数契约。
 */
export function normalizeAgentSkillArguments(
  args: AgentSkillInvocationArguments,
): AgentSkillInvocationArguments {
  if (GENERATION_ARG_SKILL_IDS.has(args.skillId)) return args
  if (args.skillId === 'archive') {
    // archive 固定三阶段、不接受参考图与生成参数（harness-runtime/skills.ts 的 prepare 契约）。
    return {
      skillId: args.skillId,
      prompt: args.prompt,
      ...(args.negativePrompt ? { negativePrompt: args.negativePrompt } : {}),
    }
  }
  // custom 技能：生成参数走 params，但可接受参考图（imageInputId）。
  return {
    skillId: args.skillId,
    prompt: args.prompt,
    ...(args.negativePrompt ? { negativePrompt: args.negativePrompt } : {}),
    ...(args.reference ? { reference: args.reference } : {}),
  }
}

/**
 * 1093 I-06：模型槽位（引用名）→ `llm.complete` 的 model 覆盖位。
 *
 * 档位轴退场后槽位不再按「档位 + 预设」解析，调用方只交引用名、永不内联端点与密钥（D-06）。
 * 宿主 `ctx.llm` 本身就是「全局默认那条启用连接优先、config 兜底」的委托路由（`model-connection-service.ts`；
 * 1076b 已让停用行退出全局默认，且「激活」动作已退场，`activeId` 只作遗留存档位），
 * `user.active` 即该链的第一优先级，因此这里把生效模型名**显式**传下去——同值覆盖，不改既有行为。
 * 1076b：调用方交给它的是**本次运行解析出的取数面**（`llmForRun`），所以带会话选择时
 * `user.active` 就是「本会话选的那条」，不是全局默认那条。
 * 其它槽位名本批没有按槽位取数的能力面，**不静默换个模型继续跑**：就地失败（方案评估 §5.5）。
 * 不传槽位（非智能体调用面）时保持原样，走 llm 既有生效链。
 */
function resolveSlotModel(llm: LlmService, slot?: ModelSlot): string {
  if (!slot) return ''
  if (slot !== 'user.active') {
    throw new AgentError('service_unavailable', `智能体暂不支持该模型槽位：${slot}`)
  }
  return llm.model ?? ''
}

/**
 * DEF-13 ⑦b：导出生产构造（凭据面测试对 8 成员闭集做断言）。
 * 只导出函数本身，不改变装配路径；调用点仍是 `createAgentHostPlugins`。
 */
/** 1093 I-05：规划态只读的拒绝原因（错误与 `tool/approval` 事件共用同一句）。 */
const PLAN_READ_ONLY_REASON = '规划态只读：只允许读取技能与改写/评审计划'

/**
 * 1117 I-04：1098 I-10 的调起子运行支已整件退场——网关参数表回到六枚（无晚绑定句柄位），
 * 本文件不再有「第三层拒止」，也不再有执行器未就绪的调度串。父子运行关系的**存储腿**随后也随
 * 1127 I-10 退场（快照字段与落库列／索引同批删除，`persistRun` 不再映射任何归因键）：
 * 在册形制是「一次长任务＝一个 Agent 预设的一次运行」，无子运行维度。
 */
/**
 * 1127（1119 B2-T2）：工作区台账端口解析。
 *
 * - 显式注入（`deps.longTaskLedger`）优先；
 * - 真库（同时具备 `sessionWorkspaceId` + `workspacePath`）按会话绑定工作区落盘；
 * - 假库缺任一枚时不挂、不 provide（既有事件谱逐字不变）。
 *
 * `agent-runtime` 在装配时算一次并把结果同时交给 `createAgentGateway`（同一实例）与 `ctx.checkpoints`。
 */
function resolveLongTaskCheckpointStore(deps: AgentHostDeps): WorkspaceLongTaskPort | undefined {
  return deps.longTaskLedger
    ?? (deps.db
      && typeof (deps.db as { sessionWorkspaceId?: unknown }).sessionWorkspaceId === 'function'
      && typeof (deps.db as { workspacePath?: unknown }).workspacePath === 'function'
      ? createWorkspaceLongTaskPort(deps.db)
      : undefined)
}

export function createAgentGateway(
  runtime: HarnessRuntime,
  llm: LlmService,
  auth: AuthService,
  audit: { write(entry: HarnessAuditEntry): void },
  deps: AgentHostDeps,
  /** 1076b：会话模型的解析面；未提供时本运行没有会话腿，一律走 `llm` 的全局默认链 */
  models?: ModelConnectionService,
): ExecutorGateway {
  const createdAtByRun = new Map<string, number>()
  const stepsByRun = new Map<string, unknown[]>()

  // Agent Long Task：进度台账端口（仅真库/显式注入时启用；假库测试按缺口跳过，事件谱不变）。
  // 1127（1119 B2-T2）：`agent-runtime` 与网关共用同一个解析结果（`ctx.checkpoints` 即该实例）。
  const ledger: WorkspaceLongTaskPort | undefined = resolveLongTaskCheckpointStore(deps)

  const warnLedger = (message: string): void => {
    console.warn(`[long-task] ${message}`)
  }

  /** 以当前会话投影为准写/覆盖本运行台账（可选带产物路径映射）；失败只告警不打断工具调用。 */
  const writeLedgerOfProjection = (
    userId: string,
    sessionId: string,
    runId: string,
    artifactPaths?: ReadonlyMap<string, string>,
  ): void => {
    if (!ledger) return
    try {
      const state = deps.db.projectSession(userId, sessionId).longTask
      if (!state.known) return
      const units: LongTaskLedgerUnit[] = state.units.map((unit) => {
        const artifactPath = artifactPaths?.get(unit.key)
        return { key: unit.key, title: unit.title, status: unit.status, ...(artifactPath ? { artifactPath } : {}) }
      })
      const written = ledger.write(userId, {
        version: LONG_TASK_LEDGER_VERSION,
        runId,
        sessionId,
        units,
        updatedAt: new Date().toISOString(),
      })
      if (!written.ok) warnLedger(`台账写入跳过：${written.problem}`)
    } catch (error) {
      warnLedger(`台账写入异常：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const ledgerArtifactsOf = (userId: string, sessionId: string, runId: string): Map<string, string> => {
    const map = new Map<string, string>()
    if (!ledger) return map
    try {
      const read = ledger.read(userId, { sessionId, runId })
      if (!read.ok) {
        warnLedger(`台账读取跳过：${read.problem}`)
        return map
      }
      for (const unit of read.ledger?.units ?? []) if (unit.artifactPath) map.set(unit.key, unit.artifactPath)
    } catch (error) {
      warnLedger(`台账读取异常：${error instanceof Error ? error.message : String(error)}`)
    }
    return map
  }

  /**
   * Agent Long Task：新运行首次持久化时的续跑对账。
   * 读本会话最近一次其它运行的台账并按工作区产物对账（产物为准）：
   * - 事件面缺失（新进程/事件被裁剪）→ 按对账后的台账整表恢复 `unit`／`progress` 投影；
   * - 事件面仍在 → 仅补记「产物已在、台账未记完成」的 `unit done`（终态不回退，下调只落台账与告警）。
   */
  const resumeLedgerForRun = (userId: string, sessionId: string, currentRunId: string): void => {
    if (!ledger) return
    try {
      const resumed = ledger.resume(userId, { sessionId, runId: currentRunId })
      if (!resumed.ok) {
        warnLedger(`续跑对账跳过：${resumed.problem}`)
        return
      }
      for (const problem of resumed.problems) warnLedger(`续跑对账忽略：${problem}`)
      const record = resumed.ledger
      if (!record || record.units.length === 0) return
      const state = deps.db.projectSession(userId, sessionId).longTask
      const events: SessionEventInput[] = []
      if (!state.known) {
        for (const unit of record.units) {
          events.push({ kind: 'unit', payload: { key: unit.key, title: unit.title, status: unit.status } })
        }
        const currentKey = record.units.find((unit) => unit.status === 'running')?.key
          ?? record.units.find((unit) => unit.status === 'pending')?.key
        events.push({ kind: 'progress', payload: currentKey ? { currentKey } : {} })
      } else {
        for (const repair of resumed.repairs) {
          if (repair.reason !== 'artifact-present') continue
          const unit = record.units.find((item) => item.key === repair.key)
          events.push({
            kind: 'unit',
            payload: { key: repair.key, status: 'done', ...(unit?.title ? { title: unit.title } : {}) },
          })
        }
      }
      if (events.length) deps.db.appendSessionEvents(userId, sessionId, events)
    } catch (error) {
      warnLedger(`续跑对账异常：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * 规划中/待评审：副作用工具一律经管道进入 `plan.read-only` 拒绝层（失败在事件谱上可见）。
   *
   * 1131 R-03：一次长任务＝一个预设的一次运行，声明 `longTask` 的运行在提交计划后还要继续执行交付
   * 单元，故「待评审（review）」对这类运行不构成只读相位——它的人工把关点是单元边界的确认门（`ask`），
   * 不是计划评审。规划中（planning）与未声明 `longTask` 的运行一律照旧：红线 R-07 既不扩大也不缩小。
   */
  const planReadOnly = (options: InvokeRuntimeOptions, longTaskRun = false): InvokeRuntimeOptions => {
    const userId = auth.currentUserId()
    if (!userId || !options.sessionId) return options
    const phase = sessionPlanPhaseOf(deps.db.projectSession(userId, options.sessionId).plan)
    if (phase !== 'planning' && phase !== 'review') return options
    if (phase === 'review' && longTaskRun) return options
    return { ...options, planReadOnly: true, policyReason: PLAN_READ_ONLY_REASON }
  }

  /**
   * 1076b：本次运行的取数面。判据是 (会话, 连接) 这一对成立——该会话显式选过、那一行还在档案里
   * 且处于启用；不成立时按全局默认解析（`adapterFor` 内部回落，不把一次运行红掉）。
   * 没有会话归属的调用面（整理、技能生成）拿到的是既有 `llm` 委托路由，行为逐字不变。
   */
  const llmForRun = (sessionId?: string): LlmService =>
    models && sessionId ? models.adapterFor(sessionId) : llm

  return {
    currentUser: () => auth.currentUserId() ?? '',

    async completeText(messages, signal, options) {
      try {
        const target = llmForRun(options?.sessionId)
        const model = resolveSlotModel(target, options?.slot)
        // 1114 D-06：会话面统一走流式腿。整段 `complete` 在界面上永远看不到增量，
        // 而忽略 `stream: true` 的端点由适配层按整段兜底（harness-llm/openai.ts），所以这条腿
        // 对能力不齐的上游不劣化。推理原文与残缺标记只在这一处进执行面，不经推送腿。
        const result = await target.completeStreaming(
          { messages, signal, ...(model ? { model } : {}) },
          (delta) => options?.onDelta?.({ channel: delta.channel, text: delta.text }),
        )
        const promptTokens =
          typeof result.usage?.promptTokens === 'number' && Number.isFinite(result.usage.promptTokens)
            ? result.usage.promptTokens
            : undefined
        const completionTokens =
          typeof result.usage?.completionTokens === 'number' && Number.isFinite(result.usage.completionTokens)
            ? result.usage.completionTokens
            : undefined
        return {
          text: result.text,
          ...(result.reasoning ? { reasoning: result.reasoning } : {}),
          ...(result.incomplete ? { incomplete: true } : {}),
          ...(promptTokens !== undefined || completionTokens !== undefined
            ? {
                usage: {
                  ...(promptTokens !== undefined ? { promptTokens } : {}),
                  ...(completionTokens !== undefined ? { completionTokens } : {}),
                },
              }
            : {}),
        }
      } catch (error) {
        // 槽位解析失败等已归一为 AgentError 的错不再被改写成 provider_offline
        if (error instanceof AgentError) throw error
        const llmError = error as LlmError
        if (llmError?.code === 'not_configured') {
          throw new AgentError('service_unavailable', '模型服务未配置，请先在设置中配置模型服务')
        }
        if (llmError?.code === 'aborted') throw new AgentError('execution_failed', '运行已取消')
        if (llmError?.code === 'timeout' || llmError?.code === 'upstream_error') {
          throw new AgentError('provider_offline', `模型服务调用失败：${llmError.message}`)
        }
        throw new AgentError('provider_offline', error instanceof Error ? error.message : '模型服务调用失败')
      }
    },

    async invokeSkill(args, signal, options) {
      return invokeRuntime(runtime, normalizeAgentSkillArguments(args), signal, planReadOnly(options ?? {}))
    },

    async callTool(name, args, token) {
      // Agent Long Task：交付单元回报工具（`report_unit`）——不生成产物，只把状态写进
      // `session_events` 的 `unit`／`progress` 两枚事件，再由折叠层投影到 `SessionProjection.longTask`。
      // 只有预设声明了 `longTask` 的运行（token.unitTracking）才允许写；未启用即拒（fail closed）。
      if (name === REPORT_LONG_TASK_UNIT_TOOL_ID) {
        const userId = auth.currentUserId()
        if (!userId) throw new AgentError('service_unavailable', '未登录，无法回报交付单元')
        if (!token.sessionId) throw new AgentError('invalid_arguments', '交付单元回报需要会话上下文')
        if (token.unitTracking !== true) {
          throw new AgentError('invalid_arguments', '当前运行未声明 longTask，不能回报交付单元')
        }
        if (!isReportLongTaskUnitInput(args)) {
          throw new AgentError(
            'invalid_arguments',
            'report_unit 需要非空 key（≤120 字符）、合法 status（pending / running / done / skipped / failed）与可选相对 artifactPath（≤240 字符）',
          )
        }
        const key = args.key.trim()
        const title = (args.title ?? '').trim()
        // 1127 I-06：一句话结论只按 `title` 同形制做 trim 归一（空串归一为未提供、不写键）；
        // ≤200 字／非串拒绝由 `isReportLongTaskUnitInput` 一处把关，宿主不再算第二道长度真值。
        const conclusion = args.conclusion?.trim() || undefined
        const artifactPath = args.artifactPath?.trim() || undefined
        // Agent Long Task：以产物为准——带 artifactPath 报 done 前先核验文件确实存在于会话工作区；
        // 不存在即拒绝且零写入（先记完成再写文件是红线）。
        if (args.status === 'done' && artifactPath) {
          if (!ledger) {
            throw new AgentError('invalid_arguments', '当前装配无法核验产物文件，不能凭 artifactPath 记完成')
          }
          const check = ledger.checkArtifact(userId, { sessionId: token.sessionId, relPath: artifactPath })
          if (!check.ok) {
            throw new AgentError('invalid_arguments', `产物文件无法核验：${check.problem}`)
          }
          if (!check.exists) {
            throw new AgentError(
              'invalid_arguments',
              `产物文件不存在：${artifactPath}，请先写入产物再回报完成（不记假完成）`,
            )
          }
        }
        const ledgerRunId = token.agentRunId ?? token.sessionId
        const artifacts = ledgerArtifactsOf(userId, token.sessionId, ledgerRunId)
        if (artifactPath) artifacts.set(key, artifactPath)
        // 1131 R-05：`progressMode === 'off'` 在调用边界收口事件写入——不写 `unit`／`progress` 会话事件
        // （投影因此不新增进度面），台账镜像照写（续跑与产物核验不受影响）。产物存在性预检在上游，与档位
        // 无关：off 不是「不核验」，回执也不再报投影里的 done/total（off 档那份计数是恒 0 的假数）。
        const eventsSuppressed = token.longTaskProgressMode === 'off'
        try {
          if (!eventsSuppressed) {
            deps.db.appendSessionEvents(userId, token.sessionId, [
              { kind: 'unit', payload: { key, status: args.status, ...(title ? { title } : {}), ...(conclusion ? { conclusion } : {}) } },
              { kind: 'progress', payload: args.status === 'running' ? { currentKey: key } : {} },
            ])
          }
          // 事件写入后镜像到本运行台账（同 key 去重、保留既有 artifactPath，原子替换）。
          writeLedgerOfProjection(userId, token.sessionId, ledgerRunId, artifacts)
          const state = deps.db.projectSession(userId, token.sessionId).longTask
          return {
            runId: `unit:${key}`,
            wait: async () => ({
              status: 'succeeded',
              images: [],
              content: eventsSuppressed
                ? `已回报交付单元 ${key}（${args.status}）：progressMode=off，未写 unit/progress 会话事件（台账仍记，续跑不受影响）`
                : `已回报交付单元 ${key}（${args.status}）：${state.done}/${state.total}`,
            }),
          }
        } catch (error) {
          throw new AgentError(
            'execution_failed',
            `交付单元进度写入失败：${error instanceof Error ? error.message : '未知错误'}`,
          )
        }
      }
      // 1093 I-05：规划工具不执行生成，直接把动作落到会话事件，返回最新投影的摘要。
      // 它们不进 `runtime.invoke`（那里只有图像能力工具），也不占用第 10 个网关成员。
      if (name === PLAN_ENTER_TOOL_ID || name === PLAN_EXIT_TOOL_ID) {
        const userId = auth.currentUserId()
        if (!userId) throw new AgentError('service_unavailable', '未登录，无法操作计划')
        if (!token.sessionId) throw new AgentError('invalid_arguments', '规划工具需要会话上下文')
        // 1093 I-05 返修（Leader 复核#1）：`exit_plan_mode` 只在规划态可提交（对照 DSH `PLAN_NOT_ACTIVE`）。
        // 未先 `enter_plan`（unknown）、待评审（review）与已批准（locked）一律拒绝，且不追加任何
        // `plan/set` / `todo/write` / `plan/mode` 事件；IPC `session:plan-set` 的 submit 语义不变。
        if (name === PLAN_EXIT_TOOL_ID) {
          const phase = sessionPlanPhaseOf(deps.db.projectSession(userId, token.sessionId).plan)
          if (phase !== 'planning') {
            throw new AgentError(
              'invalid_arguments',
              `exit_plan_mode 只在规划态可提交计划（当前相位：${phase ?? '未进入规划'}）`,
            )
          }
        }
        try {
          if (name === PLAN_ENTER_TOOL_ID) {
            const projection = applySessionPlanAction(
              deps.db,
              userId,
              { sessionId: token.sessionId, action: 'enter' },
              { runId: token.agentRunId },
            )
            return {
              runId: `plan:${token.sessionId}`,
              wait: async () => ({
                status: 'succeeded',
                images: [],
                content: `已进入规划态（${sessionPlanPhaseOf(projection.plan) ?? 'planning'}）。`,
              }),
            }
          }
          const plan = (args as { plan?: unknown }).plan
          if (typeof plan !== 'string' || !plan.trim()) throw new Error('缺少计划正文')
          // Agent Long Task：预算不足启动前提示——提交评审即预检「清单交付单元数 ≤ 回合预算」，
          // 超限在写任何计划/单元事件之前拒绝（不中途截断已开始单元）。
          const parsedPlan = parsePlanMarkdown(plan)
          if (token.unitTracking === true && typeof token.longTaskMaxTurns === 'number' && token.longTaskMaxTurns >= 1) {
            const policy = resolveLongTaskPolicy({
              maxTurns: token.longTaskMaxTurns,
              ...(typeof token.longTaskUnitChars === 'number' ? { unitChars: token.longTaskUnitChars } : {}),
            })
            if (parsedPlan.todos.length > policy.maxTurns) {
              const problem = longTaskBudgetProblem(parsedPlan.todos.length * policy.unitChars, policy)
              throw new Error(
                problem ?? `计划含 ${parsedPlan.todos.length} 个交付单元，超过本预设回合预算 ${policy.maxTurns} 轮`,
              )
            }
          }
          const projection = applySessionPlanAction(
            deps.db,
            userId,
            { sessionId: token.sessionId, action: 'submit', body: plan },
            { runId: token.agentRunId },
          )
          // Agent Long Task：规划提交即把计划清单播种为交付单元账本（仅启用长任务跟踪的运行）。
          // `[x]` 已完成→done，`[ ]` 待做→pending；进度事件把当前单元指向第一个未完成项（无则省略 currentKey）。
          if (token.unitTracking === true) {
            const todos = projection.todo.items
            // 1131 R-05：`progressMode=off` 不播种 `unit`／`progress` 事件（下方台账镜像照写，续跑不受影响）。
            if (todos.length > 0 && token.longTaskProgressMode !== 'off') {
              const unitEvents: SessionEventInput[] = todos.map((todo) => ({
                kind: 'unit',
                payload: { key: todo.key, title: todo.title, status: todo.done ? 'done' : 'pending' },
              }))
              const firstPending = todos.find((todo) => !todo.done)?.key
              unitEvents.push({
                kind: 'progress',
                payload: firstPending ? { currentKey: firstPending } : {},
              })
              deps.db.appendSessionEvents(userId, token.sessionId, unitEvents)
            }
            // 计划清单即本运行台账的初始镜像（后续 report_unit 在同 key 上推进）。
            writeLedgerOfProjection(userId, token.sessionId, token.agentRunId ?? token.sessionId)
          }
          return {
            runId: `plan:${projection.plan.runId ?? token.sessionId}`,
            wait: async () => ({
              status: 'succeeded',
              images: [],
              content: `计划已提交评审：${projection.plan.title}`,
            }),
          }
        } catch (error) {
          throw new AgentError(
            'invalid_arguments',
            error instanceof Error ? error.message : '计划操作失败',
          )
        }
      }
      // 1093 I-03：skill_load 是模型可见的装载工具；与图像能力工具一样只从
      // `HarnessRuntime` 的管道入口进入（policy → guard → execute）。
      if (name === SKILL_LOAD_TOOL_ID) {
        const loaded = await runtime.loadSkill(args, {
          client: 'agent',
          signal: token.signal,
          ...(token.sessionId ? { sessionId: token.sessionId } : {}),
          ...(token.agentRunId ? { agentRunId: token.agentRunId } : {}), ...(token.policyOverride ? { policyOverride: token.policyOverride, policyReason: token.policyReason } : {}), // 1097 第 20 轮 R2：装载支同形透传档位两枚，已签口径「最严档也要问技能装载」自此在应用链生效（`runtime.ts` 的 `loadSkill` 早就收这两枚，缺的是挂载点）。刻意不把本支包进 `planReadOnly()`：规划态今天允许装载（`SKILL_LOAD_TOOL` 声明值 `allow`），装载只读 SKILL.md 正文、不执行不写盘，叠 `deny` 等于静默扩大 R-07 的语义面并把「带技能的计划」做坏。
        })
        return {
          runId: `skill:${loaded.id}`,
          wait: async () => ({ status: 'succeeded', images: [], content: loaded.content }),
        }
      }
      // Agent Long Task 规范：read_workspace 是只读工具（`policy: allow`，不弹确认），
      // 边界强制落在 runtime 的路径白名单判定 + 宿主端口的工作区根/符号链接断言；
      // 规划态允许读取（只读不违背 R-07 的只读纪律），故不套 `planReadOnly`。
      if (name === WORKSPACE_READ_TOOL_ID) {
        const read = await runtime.readWorkspaceFile(
          args,
          {
            client: 'agent',
            signal: token.signal,
            ...(token.sessionId ? { sessionId: token.sessionId } : {}),
            ...(token.agentRunId ? { agentRunId: token.agentRunId } : {}),
            ...(token.policyOverride ? { policyOverride: token.policyOverride, policyReason: token.policyReason } : {}),
          },
          { readScope: Array.isArray(token.readScope) ? token.readScope : [] },
        )
        return {
          runId: `read:${read.relPath}`,
          wait: async () => ({
            status: 'succeeded',
            images: [],
            content: read.content,
          }),
        }
      }
      // 1133：附件文档分页读取（纯内存切片，不触盘不写盘；token.documents 由 loop 从本次运行输入带入）。
      if (name === READ_DOCUMENT_TOOL_ID) {
        if (!isReadDocumentInput(args)) {
          throw new AgentError('invalid_arguments', 'read_document 需要非空 name 与可选非负整数 offset、正整数 limit（最大 3000）')
        }
        const content = readDocumentSlice(token.documents ?? [], args)
        return {
          runId: `document:${args.name.trim()}`,
          wait: async () => ({ status: 'succeeded', images: [], content }),
        }
      }
      // 1114 I-09：章节写盘是模型可见的**副作用**工具，同样只从 `HarnessRuntime` 的管道入口进
      // （`write_article` 声明 `ask` ⇒ 每枚文件一次显式确认；拒绝/取消不产生文件）。
      // 与图像工具一样过 `planReadOnly`：规划态禁止落盘，待评审相位对未声明 `longTask` 的运行同样禁止
      //（1131 R-03 起长任务运行提交计划后继续执行单元，见 `planReadOnly` 注释）。
      // 于是「先把骨架想清楚再落稿」在调用边界成立，而不是靠提示词自觉。
      if (name === WORKSPACE_WRITE_TOOL_ID) {
        const options = planReadOnly({
          ...(token.sessionId ? { sessionId: token.sessionId } : {}),
          ...(token.agentRunId ? { agentRunId: token.agentRunId } : {}),
          ...(token.policyOverride ? { policyOverride: token.policyOverride, policyReason: token.policyReason } : {}),
        }, token.unitTracking === true)
        const written = await runtime.writeWorkspaceArticle(args, {
          client: 'agent',
          signal: token.signal,
          ...(options.sessionId ? { sessionId: options.sessionId } : {}),
          ...(options.agentRunId ? { agentRunId: options.agentRunId } : {}),
          ...(options.policyOverride ? { policyOverride: options.policyOverride } : {}),
          ...(options.policyReason ? { policyReason: options.policyReason } : {}),
          ...(options.planReadOnly ? { planReadOnly: true } : {}),
        })
        return {
          runId: `article:${written.relPath}`,
          wait: async () => ({
            status: 'succeeded',
            images: [],
            content: `已写入 ${written.relPath}（${written.bytes} 字节）`,
          }),
        }
      }
      const skillId = skillIdOfTool(name)
      if (!skillId) {
        throw new AgentError('TOOL_UNKNOWN', `未注册的能力工具：${name}`)
      }
      // 非 skill_load 的工具只接受技能调用参数（上支已把 { name } 形态消化掉）；
      // 缺 prompt 的调用不落成半成品运行，直接按未知工具拒绝。
      if (!('prompt' in args)) {
        throw new AgentError('TOOL_UNKNOWN', `能力工具缺少调用参数：${name}`)
      }
      const spec = builtinSkillSpecOf(skillId)
      if (spec && !spec.agentCallable) {
        throw new AgentError('invalid_arguments', `技能不可被智能体调用：${skillId}`)
      }
      return invokeRuntime(
        runtime,
        { ...args, skillId },
        token.signal,
        planReadOnly({
          ...(token.sessionId ? { sessionId: token.sessionId } : {}),
          ...(token.agentRunId ? { agentRunId: token.agentRunId } : {}), ...(token.policyOverride ? { policyOverride: token.policyOverride, policyReason: token.policyReason } : {}), // 1097 L2-②：档位解析出的策略；规划态紧随其后被 planReadOnly 改写成 deny（R-07 压过任何档位；1131 R-03 长任务运行的待评审相位除外）
        }, token.unitTracking === true),
      )
    },

    async readArtifact(runId, index) {
      return runtime.getArtifact(runId, index)
    },

    async persistRun(record) {
      const { snapshot, userId, input } = record
      const firstPersist = !createdAtByRun.has(snapshot.agentRunId)
      if (!createdAtByRun.has(snapshot.agentRunId)) createdAtByRun.set(snapshot.agentRunId, Date.now())
      // Agent Long Task：新运行首次落库时按会话台账 + 工作区产物做续跑对账（缺失事件面时整表恢复）。
      const resumeSessionId = turnSessionIdOf(input)
      if (firstPersist && resumeSessionId && userId) resumeLedgerForRun(userId, resumeSessionId, snapshot.agentRunId)
      deps.db.putAgentRun(userId, {
        agentRunId: snapshot.agentRunId,
        agentId: snapshot.presetId,
        status: snapshot.status,
        inputJson: JSON.stringify(input),
        ...(snapshot.outputs ? { outputsJson: JSON.stringify(snapshot.outputs) } : {}),
        ...(snapshot.error ? { errorJson: JSON.stringify(snapshot.error) } : {}),
        ...(snapshot.terminationReason ? { terminationReason: snapshot.terminationReason } : {}),
        ...(snapshot.verifierId ? { verifierId: snapshot.verifierId } : {}),
        ...(snapshot.evidence ? { evidenceJson: JSON.stringify(snapshot.evidence) } : {}),
        createdAt: createdAtByRun.get(snapshot.agentRunId)!,
        updatedAt: Date.now(),
      })
      const steps = stepsByRun.get(snapshot.agentRunId)
      if (steps) deps.db.putAgentSteps(userId, snapshot.agentRunId, steps)
      // 1114 I-04：轮次事实随运行落 `session_events`——历史只能从这张表重建（「模型可见 ⟺ 已记录」）。
      // 用户轮记在首次持久化（那时才有 `agentRunId` 作归因/排除键），且不看状态：
      // 指令已经喂给模型，就该有记录；取消的运行留下一问无答，与界面上仍在的气泡一致，
      // 而「首笔即为 succeeded」的快运行若按在途判定过滤，会折出一轮只有答没有问。
      // 助手轮只记 `succeeded` 的终稿：取消与失败的半截正文留在运行记录与气泡里，但不进下一轮的上下文。
      // 写失败不改变运行语义（`#persistSnapshot` 本就不回抛），但必须留痕：历史缺一轮＝下一轮少一截上下文。
      const sessionId = turnSessionIdOf(input)
      if (sessionId && userId) {
        const complaints: string[] = []
        const attempt = (role: 'user' | 'assistant', text: string): void => {
          try {
            appendTurnEvent(deps.db, userId, sessionId, role, {
              text,
              runId: snapshot.agentRunId,
              presetId: snapshot.presetId,
            })
          } catch (error) {
            complaints.push(`${role}: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
        if (firstPersist) attempt('user', input.instruction ?? '')
        if (snapshot.status === 'succeeded') attempt('assistant', settledAnswerTextOf(snapshot))
        if (complaints.length) console.warn(`[turns] 轮次事件写入失败 run=${snapshot.agentRunId}：${complaints.join('；')}`)
      }
      if (!isActiveStatus(snapshot.status)) {
        createdAtByRun.delete(snapshot.agentRunId)
        stepsByRun.delete(snapshot.agentRunId)
        deps.notifyRunSettled?.(snapshot)
      }
    },

    async persistStep(_userId, agentRunId, step) {
      const steps = stepsByRun.get(agentRunId) ?? []
      const index = steps.findIndex((item) => (item as { stepId?: string }).stepId === step.stepId)
      if (index >= 0) steps[index] = step
      else steps.push(step)
      stepsByRun.set(agentRunId, steps)
    },

    onStep(agentRunId, step) {
      deps.broadcastStep({ agentRunId, step: JSON.parse(JSON.stringify(step)) })
    },

    // 1114 D-04：增量推送腿。载荷本身已是扁平小对象（无嵌套引用可泄漏），逐帧直发，
    // 合并与节流在渲染侧做——宿主侧按时间窗合帧会让「收到 N 个增量只产生一次结算写」这条判据变糊。
    onToken(agentRunId, chunk) {
      deps.broadcastToken({ agentRunId, ...chunk })
    },

    // 1114 I-05：只读历史腿——从 `session_events` 的轮次面重建，不读运行表、不读渲染层状态，
    // 也不写任何一面（写只在 `persistRun` 的轮次支）。上限取装配处给的配置，本文件不自带默认值：
    // 没挂历史腿的装配返回空数组，两条链的消息形状与改动前逐字一致。
    sessionHistory(sessionId, excludeRunId) {
      const userId = auth.currentUserId()
      if (!userId || !sessionId || !deps.historyLimits) return []
      return readAgentHistory(deps.db, userId, sessionId, excludeRunId ?? '', deps.historyLimits).messages
    },

    // 1134：循环状态/验证/压缩事件与轮次事件同表落盘（单一事件源，不另建存储）。
    recordSessionEvents(sessionId, events) {
      const userId = auth.currentUserId()
      if (!userId || !sessionId || events.length === 0) return
      deps.db.appendSessionEvents(
        userId,
        sessionId,
        events.map((event) => ({ kind: event.kind, payload: event.payload })),
      )
    },

    // 1134：事件容量 = 单会话上限 - 当前行数（宿主 DB 口径）；假库缺方法时失败关闭为 0（跳过压缩）。
    sessionEventCapacity(sessionId) {
      const userId = auth.currentUserId()
      if (!userId || !sessionId) return 0
      const db = deps.db as Partial<WorkspaceDb>
      if (typeof db.sessionEventCapacity !== 'function') return 0
      return db.sessionEventCapacity(userId, sessionId)
    },

    audit(entry) {
      const harnessStatuses = new Set(['queued', 'running', 'succeeded', 'failed', 'cancelled', 'interrupted', 'skipped'])
      audit.write({
        time: new Date().toISOString(),
        client: entry.client,
        tool: entry.action,
        ...(entry.agentId ? { agentId: entry.agentId } : {}),
        ...(entry.agentRunId ? { runId: entry.agentRunId } : {}),
        ...(entry.status && harnessStatuses.has(entry.status) ? { status: entry.status as never } : {}),
        ...(entry.errorCode ? { errorCode: entry.errorCode } : {}),
        ...(entry.kind ? { kind: entry.kind } : {}),
        ...(entry.sessionId ? { sessionId: entry.sessionId } : {}),
        ...(entry.policyRef ? { policyRef: entry.policyRef } : {}),
        ...(entry.decision ? { decision: entry.decision } : {}),
        ...(entry.terminationReason ? { terminationReason: entry.terminationReason } : {}),
      })
    },
  }
}

/**
 * 1093 I-02b：`invokeSkill` 与 `callTool` 共用的运行入口。
 * 两者都只经 `runtime.invoke` 进入 `ToolExecutionPipeline`（policy → approval → guard →
 * execute → post-execute → 结算），本文件不提供绕过管道的第二调用路径。
 */
interface InvokeRuntimeOptions {
  sessionId?: string
  agentRunId?: string
  /** 档位策略覆盖（参与分层求值，不再整段替换） */
  policyOverride?: 'allow' | 'ask' | 'deny'
  policyReason?: string
  /** 1134：规划态只读标记（进入 `plan.read-only` deny 层，不可被 `override=allow` 覆盖） */
  planReadOnly?: boolean
}

async function invokeRuntime(
  runtime: HarnessRuntime,
  args: HarnessInvokeArguments,
  signal: AbortSignal,
  options?: InvokeRuntimeOptions,
): Promise<{ runId: string; wait(): Promise<{ status: string; images: AgentStepImage[]; error?: string }> }> {
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  signal.addEventListener('abort', onAbort, { once: true })
  if (signal.aborted) controller.abort()
  const context = {
    client: 'agent',
    signal: controller.signal,
    ...(options?.sessionId ? { sessionId: options.sessionId } : {}),
    ...(options?.agentRunId ? { agentRunId: options.agentRunId } : {}),
    ...(options?.policyOverride ? { policyOverride: options.policyOverride } : {}),
    ...(options?.policyReason ? { policyReason: options.policyReason } : {}),
    ...(options?.planReadOnly ? { planReadOnly: true } : {}),
  }
  try {
    const snapshot = await runtime.invoke(args, context)
    const wait = async () => {
      try {
        const deadline = Date.now() + 30 * 60 * 1000
        while (Date.now() < deadline) {
          if (signal.aborted) {
            await runtime.cancelRun(snapshot.runId, context).catch(() => undefined)
            return { status: 'cancelled', images: [], error: '运行已取消' }
          }
          const current = await runtime.getRun(snapshot.runId, context).catch(() => null)
          if (current && current.status !== 'queued' && current.status !== 'running') {
            return {
              status: current.status,
              images: current.images.map((image) => ({
                runId: snapshot.runId,
                index: image.index,
                filename: image.filename,
                subfolder: image.subfolder,
                type: image.type,
                url: image.url,
                mimeType: image.mimeType,
              })),
              ...(current.error ? { error: current.error.message } : {}),
            }
          }
          await new Promise((resolve) => setTimeout(resolve, 600))
        }
        return { status: 'failed', images: [], error: '技能执行超时' }
      } finally {
        signal.removeEventListener('abort', onAbort)
      }
    }
    return { runId: snapshot.runId, wait }
  } catch (error) {
    signal.removeEventListener('abort', onAbort)
    throw error
  }
}

function isActiveStatus(status: string): boolean {
  // 1131 R-02／R-06：`awaiting-confirmation` 随 free-create 链退场，在途口径回到 queued／running 两值
  return status === 'queued' || status === 'running'
}

/** 预设来源包装：把常量预设暴露给注册表 */
function presetSource(presets: readonly AgentPreset[]): { list(): AgentPreset[] } {
  return { list: () => [...presets] }
}

/**
 * 1090 I-03：内置智能体表不再逐条手写「表键 → 预设」的八行映射，改由编译期清单
 * `AGENT_PRESET_MANIFEST`（`@soforge/harness-agent/presets`）展开——一个智能体一个预设贡献插件，
 * 表键即 `pluginId`（与 `descriptor.presetId` 同值，等式由 `npm run check:ai` 断言）。
 * 新增智能体只改清单；`agent-runtime` 表键是运行时插件、不在该清单展开的预设贡献插件之列，保持手写。
 */

export function createAgentHostPlugins(deps: AgentHostDeps): HarnessPluginTable {
  const registry = new AgentRegistry()
  const table: HarnessPluginTable = {
    'agent-runtime': {
      component: {
        name: 'agent-runtime',
        inject: ['harness', 'llm', 'auth', 'audit', 'models', 'packages'],
        apply(ctx: HarnessContext) {
          // 1093 I-04：启动对账——本库内在途运行统一落 interrupted（保留 outputs）。
          deps.db.interruptActiveAgentRuns?.()
          // 1127（1119 B2-T2）：台账端口只解析一次；网关与 `ctx.checkpoints` 共用同一实例。
          const longTaskLedger = resolveLongTaskCheckpointStore(deps)
          const gateway = createAgentGateway(
            ctx.harness!,
            ctx.llm!,
            ctx.auth!,
            { write: (entry) => ctx.audit!.write(entry) },
            longTaskLedger ? { ...deps, longTaskLedger } : deps,
            // 1076b：会话模型解析面（与 `ctx.llm` 同源，`llm-gateway` 同一次 apply 里 provide）。
            // 上面的 `inject` 必须声明 `'models'`：cordis 未声明即不注入，漏声明不是「取到 undefined 走全局」，
            // 而是整枚插件 `plugin_failed: agent-runtime` 并连带清单同集的全部 `agent-*` 预设插件 PENDING（POOL-1；`HARNESS_BUNDLES.agents` 组 = `agent-runtime` ＋ `AGENT_PRESET_MANIFEST` 展开的预设贡献插件，枚数以清单现读为准）。
            // 装配锁：host/tests/main/harness-plugin-cascade.test.ts（真内核 state==ACTIVE）+ 仓根 npm run smoke:desktop。
            ctx.models,
          )
          // Agent Long Task §13／NX-04：目录化预设包装载（三根 + 信任/启停状态）。
          // 只把已启用且可信的目录包注册为预设来源；保留 id 不与内置清单冲突；启动对账日志逐行点名不可用原因。
          if (deps.presetRoots) {
            const provider = new PresetPackageProvider({
              roots: deps.presetRoots,
              ...(deps.presetStatePath ? { statePath: deps.presetStatePath } : {}),
              audit: (entry) => {
                ctx.audit!.write({
                  time: entry.time,
                  client: entry.client,
                  tool: entry.tool,
                  presetId: entry.presetId,
                  confirmation: entry.confirmation,
                })
              },
            })
            for (const line of provider.reconcileLog()) console.log(line)
            const reserved = new Set(AGENT_PRESET_MANIFEST.map(({ preset }) => preset.descriptor.presetId))
            ctx.effect(() => {
              // 1127（1119 B1）：预设 provider 作为 `agent-preset` 类别 attach 到统一 `ctx.packages`；
              // 卸载 agent-runtime 时 detach，技能面不受影响。
              const detach = ctx.packages!.attach(provider)
              const unregisterPackages = registry.registerSource({
                list: () => provider.catalogPresets().filter((preset) => !reserved.has(preset.descriptor.presetId)),
              })
              return () => {
                unregisterPackages()
                detach()
              }
            })
          }
          // 1127：统一对账面逐包一行（技能＋已 attach 的预设）；根级诊断仍由各 provider 打印。
          for (const line of ctx.packages!.reconcileAll()) {
            console.log(
              `[packages] ${line.kind}:${line.id} ${line.status}${line.reason ? `: ${line.reason}` : ''}`,
            )
          }
          // 1127（1119 B2-T1）：执行体（runner）与调度器（RunScheduler）分体装配。
          // 执行体只剩目录 `list()` 与单 run 执行；队列/占用槽/确认门/取消/预算都在 `ctx.runs`。
          // 1134：治理服务按需懒读取（未装配治理插件时回落内置默认验证器/不压缩；不把治理变成硬依赖）。
          const runBudget =
            deps.run && (typeof deps.run.maxTokens === 'number' || typeof deps.run.maxDurationMs === 'number')
              ? {
                  ...(typeof deps.run.maxTokens === 'number' ? { maxTokens: deps.run.maxTokens } : {}),
                  ...(typeof deps.run.maxDurationMs === 'number' ? { maxDurationMs: deps.run.maxDurationMs } : {}),
                }
              : undefined
          const executor = new AgentExecutor({
            gateway,
            registry,
            verifiers: createVerifierLookup(() => ctx.get('termination')),
            hooks: new AgentHookRegistry({
              ...(typeof deps.preStepTimeoutMs === 'number' ? { preStepTimeoutMs: deps.preStepTimeoutMs } : {}),
            }),
            compaction: createCompactionPort(() => ctx.get('compaction')),
            ...(runBudget ? { budget: runBudget } : {}),
          })
          // 1093 I-06：审批统一在工具管道的 approval 事件内完成，调度器不再有确认门开关。
          const policy = {
            assertCanRun(userId: string, preset: AgentPreset) {
              try {
                deps.license.requireAccess(userId)
              } catch (error) {
                throw new AgentError('access_denied', error instanceof Error ? error.message : '工作台许可校验失败')
              }
              const setting = deps.db.listAgentSettings(userId).find((entry) => entry.agentId === preset.descriptor.presetId)
              if (setting?.enabled === false) throw new AgentError('forbidden', '智能体已停用')
            },
          }
          const scheduler = new RunScheduler({
            runner: executor,
            currentUser: () => gateway.currentUser(),
            presetOf: (presetId) => registry.get(presetId),
            assertCanRun: (userId, preset) => policy.assertCanRun(userId, preset),
            persistRun: (record) => gateway.persistRun(record),
            audit: (entry) => gateway.audit(entry),
          })
          ctx.on('auth/account-changed', (previousUserId: string) => {
            scheduler.cancelOwner(previousUserId)
          })
          // 提供顺序：先新缝（runs/checkpoints），再 `agents`——旧测试的「单值捕获 provide」替身
          // 仍能拿到 runner（目录 `list()`）；新用例按 name 记录并分别断言两缝。
          ctx.provide('runs', scheduler)
          if (longTaskLedger) ctx.provide('checkpoints', longTaskLedger)
          ctx.provide('agents', executor)
          ctx.effect(() => () => void scheduler.dispose())
        },
      },
    },
  }
  for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
    table[pluginId] = {
      component: {
        name: pluginId,
        inject: ['agents'],
        apply(ctx: HarnessContext) {
          // 卸载本插件即撤销预设来源；注册表在本文件插件表闭包内共享
          const unregister = registry.registerSource(presetSource([preset]))
          ctx.effect(() => unregister)
        },
      },
    }
  }
  return table
}

export function broadcastAgentStep(payload: { agentRunId: string; step: unknown }): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.agentStepEvent, payload)
  }
}

/** 1114 D-04：增量广播与步骤广播同骨架，只是载荷扁平且**从不进持久化**。 */
export function broadcastAgentToken(payload: AgentTokenDelta): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.agentTokenEvent, payload)
  }
}
