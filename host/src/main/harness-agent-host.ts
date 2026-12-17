import { BrowserWindow } from 'electron'
import type { HarnessContext, HarnessPluginTable } from '@soforge/harness-core'
import type { ModelSlot } from '@soforge/harness-agent'
import {
  AgentError,
  AgentExecutor,
  AgentRegistry,
  PLAN_ENTER_TOOL_ID,
  PLAN_EXIT_TOOL_ID,
  dispatchRunInputOf,
  isDispatchToolId,
  type AgentGateway,
  type AgentPreset,
  type AgentStepImage,
} from '@soforge/harness-agent'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { builtinSkillSpecOf, skillIdOfTool } from '@soforge/harness-skill'
import { SKILL_LOAD_TOOL_ID, WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import {
  IPC,
  type AgentRunInput,
  type AgentRunPolicy,
  type AgentRunSnapshot,
  type AgentTokenDelta,
  type HarnessInvokeArguments,
} from '@soforge/harness-protocol'
import type { HarnessAuditEntry, HarnessRuntime } from '@soforge/harness-runtime'
import type { LlmError, LlmService } from '@soforge/harness-llm'
import type { AuthService } from '@soforge/harness-core'
import type { AgentHistoryLimits } from '@soforge/harness-domain'
import { applySessionPlanAction, sessionPlanPhaseOf } from './session-plan'
import { appendTurnEvent, readAgentHistory, settledAnswerTextOf, turnSessionIdOf } from './session-turns'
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
   * 缺省＝本装配不挂历史腿（同 `dispatch` 的晚绑定口径：现网测试调用点不传即保持改动前行为，
   * 历史前缀为空、消息形状逐字不变），**不静默换一套默认值**。
   */
  historyLimits?: AgentHistoryLimits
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
 * 1098 I-10：调度支需要的两枚晚绑定句柄。
 *
 * `AgentExecutor` 在网关**之后**构造（网关是它的依赖），因此装配处以闭包回填；
 * `AgentHostDeps` 不新增必填成员，现读 10 处测试调用点不传该参数即保持改动前行为（调度支按
 * §4.2 第 7 行 `service_unavailable` 拒绝）。集合／深度的唯一事实源是 `registry()` 回读的描述符，
 * token 只交出自报的 `callerPresetId` 作键——宿主不采信任何自报的可调集。
 */
export interface AgentDispatchDeps {
  /** 运行入口即 `AgentExecutor.run`：入队／持久化／步骤事件／审计／取消全部沿用（R-10，不开第二路径） */
  run(
    params: { presetId: string; input: AgentRunInput; dispatchedByRunId?: string },
    client: string,
    policy?: AgentRunPolicy,
  ): AgentRunSnapshot
  registry(): AgentRegistry
}

/** §4.2 第 7 行的执行器未就绪串（形制照同文件规划支的未登录串：`service_unavailable` + 中文短句）。 */
const DISPATCH_UNREADY = '调度执行面未就绪'

export function createAgentGateway(
  runtime: HarnessRuntime,
  llm: LlmService,
  auth: AuthService,
  audit: { write(entry: HarnessAuditEntry): void },
  deps: AgentHostDeps,
  /** 1076b：会话模型的解析面；未提供时本运行没有会话腿，一律走 `llm` 的全局默认链 */
  models?: ModelConnectionService,
  /** 1098 I-10：调度支的晚绑定句柄（缺省＝本装配没有调度执行面，调度支只拒不猜） */
  dispatch?: AgentDispatchDeps,
): ExecutorGateway {
  const createdAtByRun = new Map<string, number>()
  const stepsByRun = new Map<string, unknown[]>()

  /** 规划中/待评审：图像生成类工具一律经管道以 `deny` 拒绝（失败在事件谱上可见）。 */
  const planReadOnly = (options: InvokeRuntimeOptions): InvokeRuntimeOptions => {
    const userId = auth.currentUserId()
    if (!userId || !options.sessionId) return options
    const phase = sessionPlanPhaseOf(deps.db.projectSession(userId, options.sessionId).plan)
    if (phase !== 'planning' && phase !== 'review') return options
    return { ...options, policyOverride: 'deny', policyReason: PLAN_READ_ONLY_REASON }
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
        return {
          text: result.text,
          ...(result.reasoning ? { reasoning: result.reasoning } : {}),
          ...(result.incomplete ? { incomplete: true } : {}),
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
          const projection = applySessionPlanAction(
            deps.db,
            userId,
            { sessionId: token.sessionId, action: 'submit', body: plan },
            { runId: token.agentRunId },
          )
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
      // 1098 I-09：点名调起子智能体——三层拒止的第三层（第一层是 `capabilitySurfaceOf` 的并入判据，
      // 第二层是循环预检的既有串）。判定顺序按实施方案 I-09 ①…⑩，错误串闭集见 §4.2：本支不写第 9 条串，
      // 「`presetId` 非空」的拒法复用 `AgentRegistry.get` 的 `智能体不存在: `（空串当然不在册）。
      //
      // 与 I-09 列表的一处必要偏差：目标描述符的在册读取排在集合判定**之前**（⑤′）。
      // 若严格照 ⑥→⑧ 的先后，一枚不在册的靶会先撞「不可调度该智能体」，AC-12 要求的
      // 「智能体不存在: 」永远出不来；§4.2 也把「目标 id 不在清单内」的判定层写在「宿主回读描述符」。
      if (isDispatchToolId(name)) {
        if (!dispatch) throw new AgentError('service_unavailable', DISPATCH_UNREADY)
        const callerPresetId = token.callerPresetId
        if (!callerPresetId) throw new AgentError('invalid_arguments', '调度工具需要调用方预设身份')
        const registry = dispatch.registry()
        const caller = registry.descriptorOf(callerPresetId)
        const rawTarget = (args as { presetId?: unknown }).presetId
        const targetId = typeof rawTarget === 'string' ? rawTarget.trim() : ''
        const target = registry.get(targetId)
        // 集合按宿主回读的那份判；自引用一并落进同一串（§4.2 第 3 行「含自引用」）。
        const callable = caller.callablePresets ?? []
        if (!callable.includes(targetId) || targetId === callerPresetId) {
          throw new AgentError('invalid_arguments', `${caller.name}不可调度该智能体：${targetId}`)
        }
        // 深度上限 1：子运行不再往下派（宿主内存链 = token 带回来的父运行 id）。
        if (token.dispatchedByRunId) {
          throw new AgentError('invalid_arguments', '子运行不可再调起智能体（调度深度上限 1）')
        }
        const targetDescriptor = target.descriptor
        if (!targetDescriptor.available) {
          throw new AgentError(
            'invalid_arguments',
            `${targetDescriptor.name}当前不可用：${targetDescriptor.unavailableReason ?? '未标注原因'}`,
          )
        }
        // §4.1 载荷校验行：宿主不重写空值判据——`analyze` 的空文本由 `executor.ts` 的 `validateInput`
        // 抛既有串；非串形制在这里归零即可，不额外造文案。
        const rawText = (args as { text?: unknown }).text
        const text = typeof rawText === 'string' ? rawText.trim() : ''
        const child = dispatch.run(
          {
            presetId: targetId,
            input: dispatchRunInputOf(target, text),
            ...(token.agentRunId ? { dispatchedByRunId: token.agentRunId } : {}),
          },
          'agent',
          {
            // D-05（用户裁定）：父档位原样透传，不升档也不降档——规划态的 `planReadOnly()` 压档不套到子运行上。
            ...(token.policyOverride ? { policyOverride: token.policyOverride } : {}),
            ...(token.policyReason ? { policyReason: token.policyReason } : {}),
          },
        )
        // 1106 DISPATCH-P：父子关系已落库（`agent_runs.parent_run_id`，随快照 `parentRunId` 写入）；审计行仍不含父位。
        // `HarnessAuditEntry` 是八字段闭集（time/client/tool/skillId/runId/confirmation/status/errorCode），本批禁改协议，故父 id 不进审计行。
        audit.write({
          time: new Date().toISOString(),
          client: 'agent',
          tool: 'agents.dispatch',
          runId: child.agentRunId,
        })
        return {
          runId: child.agentRunId,
          // 不自锁（D-01）：本支立即收口，父运行不等子运行终态；子运行仍在队列里由 `#pump` 接管。
          wait: async () => ({
            status: 'succeeded',
            images: [],
            content: `已调起子智能体 ${targetDescriptor.name}（运行 ${child.agentRunId}，当前 ${child.status}）；本运行不等待其终态。`,
          }),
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
      // 1114 I-09：章节写盘是模型可见的**副作用**工具，同样只从 `HarnessRuntime` 的管道入口进
      // （`write_article` 声明 `ask` ⇒ 每枚文件一次显式确认；拒绝/取消不产生文件）。
      // 与图像工具一样过 `planReadOnly`：规划态与待评审相位禁止落盘（R-07 压过任何档位），
      // 于是「先把骨架想清楚再落稿」在调用边界成立，而不是靠提示词自觉。
      if (name === WORKSPACE_WRITE_TOOL_ID) {
        const options = planReadOnly({
          ...(token.sessionId ? { sessionId: token.sessionId } : {}),
          ...(token.agentRunId ? { agentRunId: token.agentRunId } : {}),
          ...(token.policyOverride ? { policyOverride: token.policyOverride, policyReason: token.policyReason } : {}),
        })
        const written = await runtime.writeWorkspaceArticle(args, {
          client: 'agent',
          signal: token.signal,
          ...(options.sessionId ? { sessionId: options.sessionId } : {}),
          ...(options.agentRunId ? { agentRunId: options.agentRunId } : {}),
          ...(options.policyOverride ? { policyOverride: options.policyOverride } : {}),
          ...(options.policyReason ? { policyReason: options.policyReason } : {}),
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
          ...(token.agentRunId ? { agentRunId: token.agentRunId } : {}), ...(token.policyOverride ? { policyOverride: token.policyOverride, policyReason: token.policyReason } : {}), // 1097 L2-②：档位解析出的策略；规划态紧随其后被 planReadOnly 改写成 deny（R-07 压过任何档位）
        }),
      )
    },

    async readArtifact(runId, index) {
      return runtime.getArtifact(runId, index)
    },

    async persistRun(record) {
      const { snapshot, userId, input } = record
      const firstPersist = !createdAtByRun.has(snapshot.agentRunId)
      if (!createdAtByRun.has(snapshot.agentRunId)) createdAtByRun.set(snapshot.agentRunId, Date.now())
      deps.db.putAgentRun(userId, {
        agentRunId: snapshot.agentRunId,
        agentId: snapshot.presetId,
        status: snapshot.status,
        inputJson: JSON.stringify(input),
        ...(snapshot.outputs ? { outputsJson: JSON.stringify(snapshot.outputs) } : {}),
        ...(snapshot.error ? { errorJson: JSON.stringify(snapshot.error) } : {}),
        createdAt: createdAtByRun.get(snapshot.agentRunId)!,
        updatedAt: Date.now(),
        ...(snapshot.parentRunId ? { parentRunId: snapshot.parentRunId } : {}),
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

    audit(entry) {
      const harnessStatuses = new Set(['queued', 'running', 'succeeded', 'failed', 'cancelled', 'interrupted', 'skipped'])
      audit.write({
        time: new Date().toISOString(),
        client: entry.client,
        tool: entry.action,
        ...(entry.agentRunId ? { runId: entry.agentRunId } : {}),
        ...(entry.status && harnessStatuses.has(entry.status) ? { status: entry.status as never } : {}),
        ...(entry.errorCode ? { errorCode: entry.errorCode } : {}),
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
  /** 规划态只读：管道按 deny 拒绝图像工具（仍写 `tool/call` 与拒绝审批事件） */
  policyOverride?: 'allow' | 'ask' | 'deny'
  policyReason?: string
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
  // 等待人工确认仍属在途：不能提前判为 settled（否则步骤快照缓冲与通知都会提前结束）
  return status === 'queued' || status === 'running' || status === 'awaiting-confirmation'
}

/** 预设来源包装：把常量预设暴露给注册表 */
function presetSource(presets: readonly AgentPreset[]): { list(): AgentPreset[] } {
  return { list: () => [...presets] }
}

/**
 * 1090 I-03：内置智能体表不再逐条手写「表键 → 预设」的八行映射，改由编译期清单
 * `AGENT_PRESET_MANIFEST`（`@soforge/harness-agent/presets`）展开——一个智能体一个预设贡献插件，
 * 表键即 `pluginId`（与 `descriptor.presetId` 同值，等式由 `npm run check:ai` 断言）。
 * 新增智能体只改清单；`agent-runtime` 表键是运行时插件、不属这 15 条，保持手写。
 */

export function createAgentHostPlugins(deps: AgentHostDeps): HarnessPluginTable {
  const registry = new AgentRegistry()
  const table: HarnessPluginTable = {
    'agent-runtime': {
      component: {
        name: 'agent-runtime',
        inject: ['harness', 'llm', 'auth', 'audit', 'models'],
        apply(ctx: HarnessContext) {
          // 1093 I-04：启动对账——本库内在途运行统一落 interrupted（保留 outputs）。
          deps.db.interruptActiveAgentRuns?.()
          // 1098 I-10：网关先于执行器构造，调度支的运行入口以引用回填（回填前的调用按 `DISPATCH_UNREADY` 拒）。
          let executorRef: AgentExecutor | undefined
          const gateway = createAgentGateway(
            ctx.harness!,
            ctx.llm!,
            ctx.auth!,
            { write: (entry) => ctx.audit!.write(entry) },
            deps,
            // 1076b：会话模型解析面（与 `ctx.llm` 同源，`llm-gateway` 同一次 apply 里 provide）。
            // 上面的 `inject` 必须声明 `'models'`：cordis 未声明即不注入，漏声明不是「取到 undefined 走全局」，
            // 而是整枚插件 `plugin_failed: agent-runtime` 并连带 16 枚 agent-* PENDING（POOL-1；1107 增 3 员后复算：`HARNESS_BUNDLES.agents` 组 = agent-runtime + 15 份预设）。
            // 装配锁：host/tests/main/harness-plugin-cascade.test.ts（真内核 state==ACTIVE）+ 仓根 npm run smoke:desktop。
            ctx.models,
            // 1098 I-10：调度支的晚绑定句柄。`registry` 取本文件装配闭包里那份共享注册表（与
            // 预设插件的 `registerSource` 同一实例，卸载后回读即 `智能体不存在: `）；`run` 在
            // `new AgentExecutor` 之后回填，回填前调用按 `service_unavailable` 拒——不开第二条运行路径。
            {
              run: (params, client, policy) => {
                if (!executorRef) throw new AgentError('service_unavailable', DISPATCH_UNREADY)
                return executorRef.run(params, client, policy)
              },
              registry: () => registry,
            },
          )
          const executor = new AgentExecutor({
            gateway,
            registry,
            // 1093 I-06：审批统一在工具管道的 approval 事件内完成，执行器不再有确认门开关。
            policy: {
              assertCanRun(userId, preset) {
                try {
                  deps.license.requireAccess(userId)
                } catch (error) {
                  throw new AgentError('access_denied', error instanceof Error ? error.message : '工作台许可校验失败')
                }
                const setting = deps.db.listAgentSettings(userId).find((entry) => entry.agentId === preset.descriptor.presetId)
                if (setting?.enabled === false) throw new AgentError('forbidden', '智能体已停用')
              },
            },
          })
          executorRef = executor
          ctx.on('auth/account-changed', (previousUserId: string) => {
            executor.cancelOwner(previousUserId)
          })
          ctx.provide('agents', executor)
          ctx.effect(() => () => void executor.dispose())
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
