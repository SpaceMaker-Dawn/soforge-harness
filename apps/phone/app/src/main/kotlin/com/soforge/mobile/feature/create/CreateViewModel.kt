package com.soforge.mobile.feature.create

import com.soforge.mobile.R
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.TierId
import com.soforge.mobile.core.model.ToolFlags

/**
 * 发起页的文案、别名表与草稿纯逻辑（蓝本 `design/mobile/js/screens.js:456-549` 的 `buildCreate()`
 * + `design/mobile/js/flows2.js:495-616` 的 `draftTools()` / `makeDraft()` / 六条 `setCreate*` /
 * `launchCreate()`）。
 *
 * 文件名沿用 `ARCHITECTURE.md` §6.2 的 `CreateViewModel.kt`，但**内容不是 androidx `ViewModel`**
 * （与 presets / tasks / artifacts / home 四包同一口径，落差登记在回报偏差 8）。
 * 本文件只放无 Android 依赖的纯函数与常量；草稿态的持有与动作在 [CreateScreen]。
 */

/**
 * 屏内中文文案（逐字取自 `buildCreate()`）。
 *
 * ⚠ 本该进 `res/values/strings.xml`（§7 RISK-03），但那一文件是 A 组产物、本棒被禁止改动，
 *   故先落包内常量，D 组收口时整体上移到资源面（回报偏差 1）。
 *   **例外**：四枚工具名已有资源（`tool_image` … `tool_publish`），故走 [R.string]，不再复刻串
 *   ——见 [CREATE_TOOLS]。
 */
internal object CreateCopy {
    /** `.topbar.create-top`（`:491-494`）。 */
    const val TITLE = "发起任务"
    const val SUB = "选一位预设专家，写清目标与权限"
    const val BACK_ICON = "chevron-left"
    const val BACK_DESC = "返回"

    /** `.create-intro`（`:496-500`）。 */
    const val INTRO_EYEBROW = "NEW RUN · 4 STEPS"
    const val INTRO_TITLE = "把创作现场交给预设专家"
    const val INTRO_BODY =
        "它会读取工作区上下文、调用模型与本机 ComfyUI，并在写盘、批量出图、外部发布前把决定权交回给你。"

    /** 四段 `form-label`（`:502/507/516/520`）与各自的 `form-hint`。 */
    const val NUM_01 = "01"
    const val NUM_02 = "02"
    const val NUM_03 = "03"
    const val NUM_04 = "04"
    const val LABEL_AGENT = "选择预设专家"
    const val LABEL_GOAL = "任务目标"
    const val HINT_GOAL = "写清范围与禁区"
    const val LABEL_ENV = "运行环境"
    const val HINT_ENV_SUFFIX = " 个可用"
    const val LABEL_TOOLS = "工具与权限"
    const val HINT_MIN_SCOPE = "最小权限"

    /** `.goal-card`（`:508-511`）：计数分隔符、键位提示与三枚 kbd 字面。 */
    const val GOAL_COUNT_SEP = "/"
    const val GOAL_KBD_CMD = "⌘"
    const val GOAL_KBD_ENTER = "Enter"
    const val GOAL_KBD_TAIL = " 启动"
    const val GOAL_KBD_INFIX = " + "

    /** `.goal-error`（`:512`）与 `launchCreate` 的提示串（`flows2.js:585`）。 */
    const val GOAL_ERROR_ICON = "alert"
    const val GOAL_ERROR = "先写下任务目标，专家才知道要交付什么。"

    /**
     * 1130 C3-③：端锁定池把路由带来的预设换成池首枚时的提示串。
     * 只报「改用了哪位」，不报被排除预设的 id——界面不投内部标识符。
     */
    fun endFallbackNote(agentName: String): String =
        "当前端不提供原选专家，已改用「$agentName」发起 · 专家面按端锁定"

    /** `.suggestion-chip` / `.agent-check` / `.radio-dot` 的图标与「推荐」标（`:480/487/473/479`）。 */
    const val SUGGESTION_ICON = "sparkles"
    const val CHECK_ICON = "check"
    const val DETAIL_ICON = "info"
    const val RECOMMEND_LABEL = "推荐"

    /** `.agent-detail`（`:504`）里 `name · tagline` 的分隔。 */
    const val ROW_SEP = " · "

    /** 04 段三条 `setting-line`（`:523-540`）。 */
    const val APPROVAL_TITLE = "审批策略"
    const val APPROVAL_AUTO_SUB = "低风险写盘自动执行并记审计"
    const val APPROVAL_WRITE_SUB = "写盘、出图、发布前逐次确认"
    const val APPROVAL_OPT_WRITE = "逐次确认"
    const val APPROVAL_OPT_AUTO = "自动执行谨慎"
    const val TIER_TITLE = "授权档位"
    const val NOTIFY_TITLE = "完成后通知"
    const val NOTIFY_SUB = "交付后推送到通知中心"

    /** `.create-dock`（`:544-547`）：摘要段的「N/M 个工具」与 CTA 前后缀。 */
    const val TOOL_COUNT_INFIX = "/"
    const val TOOL_COUNT_SUFFIX = " 个工具"
    const val CTA_PREFIX = "启动 "
    const val CTA_SUFFIX = " · 开始运行"
    const val CTA_ICON = "sparkles"
}

/**
 * 快速开始的别名 → 预设 id + 预填目标（`design/mobile/js/data.js:336-342` 的 `DRAFT_PRESETS`）。
 *
 * 键是 js `data-preset` 的**别名**（`character` / `novel` / …），与 `Routes.create(presetId)`
 * 传进来的那段路径参数同形制（首页「快速开始」轨道已按用户反馈删除，别名仍由
 * tasks / artifacts / inbox 三屏的 `CREATE_PRESET_ID` 进来：`"character"` ×2 与 `"novel"`）。
 * 未命中的键按 js `DRAFT_PRESETS[key] || { preset: key, goal: '' }` 处理：把键**当作预设 id**、
 * 目标留空——所以从预设卡「用这位专家发起」也走同一入口，不需要第 6 个别名。
 */
internal data class DraftAlias(val presetId: String, val goal: String)

internal val DRAFT_ALIASES: Map<String, DraftAlias> = mapOf(
    "character" to DraftAlias("agent-character", "从第 2 章提取主角设定，出角色主图与三视图，先不要写回设定库。"),
    "novel" to DraftAlias("agent-novelist", "续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。"),
    "storyboard" to DraftAlias("agent-storyboard", "把第 3 章结尾段拆成 8 个镜头，给出景别、提示词与拍摄理由。"),
    "ecommerce" to DraftAlias("agent-ecommerce", "给这款保温杯出 800×800 白底主图与三张场景图，先不推店铺。"),
    CreateDraft.BLANK_PRESET_ID to DraftAlias("agent-novelist", "")
)

/**
 * `makeDraft(key)`（`flows2.js:500-508`）：别名 → 预设 → 草稿初值。
 *
 * · 未命中预设时 js 回落 `PRESETS[0]`；这里同样取列表首枚，**但列表为空则返回 null**
 *   （`presets()` 首帧为空 Flow 值，此时屏侧渲染骨架、不构造草稿——见 [CreateScreen] 的 `LaunchedEffect`）。
 * · `tools` 取预设自身（js `draftTools()` 是把四个键铺成 map，Kotlin 侧 [ToolFlags] 已是同形制）。
 * · `approval` 取全局默认档（`flows2.js:505`）——js 只认 `'auto'`，其余一律 `write`，
 *   与 [ApprovalMode] 二值闭集等价。
 * · `env` 取该专家的第一个候选，空候选时落 `workspace`（js `|| 'workspace'`）。
 */
internal fun makeDraft(
    aliasKey: String?,
    presets: List<Preset>,
    defaultApproval: ApprovalMode
): CreateDraft? {
    if (presets.isEmpty()) return null
    val alias = DRAFT_ALIASES[aliasKey] ?: DraftAlias(aliasKey.orEmpty(), "")
    val preset = presets.firstOrNull { it.id == alias.presetId } ?: presets.first()
    return CreateDraft(
        presetId = preset.id,
        goal = alias.goal,
        envId = preset.envs.firstOrNull()?.id ?: EnvId.Workspace,
        tools = preset.tools,
        approvalMode = if (defaultApproval == ApprovalMode.Auto) ApprovalMode.Auto else ApprovalMode.Write,
        tier = preset.tier,
        notify = true
    )
}

/**
 * `setCreateAgent()`（`flows2.js:521-529`）：换专家会**重置工具集与档位**，环境仅在
 * 新专家不提供当前环境时才换首枚（同值短路留给调用方，js 的 `d.agent === agentId` 分支）。
 */
internal fun switchAgent(draft: CreateDraft, agent: Preset): CreateDraft {
    val keepsEnv = agent.envs.any { it.id == draft.envId } || agent.envs.isEmpty()
    return draft.copy(
        presetId = agent.id,
        tools = agent.tools,
        tier = agent.tier,
        envId = if (keepsEnv) draft.envId else agent.envs.first().id
    )
}

/**
 * `setCreateTier()`（`flows2.js:536-542`）：选 `full-access` 连带把审批策略推到 `auto`
 * （原型唯一一处跨字段联动，别在别处复现）。
 */
internal fun selectTier(draft: CreateDraft, tier: TierId): CreateDraft =
    if (tier == TierId.FullAccess) draft.copy(tier = tier, approvalMode = ApprovalMode.Auto)
    else draft.copy(tier = tier)

/**
 * 渲染期的环境回正（`screens.js:461`）：草稿里的环境不在该专家候选内时，**按首枚候选显示**。
 * js 直接在 render 里改 `d.env`；这里出成纯函数，由屏侧在展示与提交两处同用，避免「显示 A、提交 B」。
 */
internal fun resolveEnvId(draft: CreateDraft, agent: Preset): EnvId =
    if (agent.envs.any { it.id == draft.envId }) draft.envId
    else agent.envs.firstOrNull()?.id ?: draft.envId

/** 按 id 取当前选中的专家（js `presetOf(d.agent)`，未命中回落首枚，同 [makeDraft]）。 */
internal fun agentOf(draft: CreateDraft, presets: List<Preset>): Preset? =
    presets.firstOrNull { it.id == draft.presetId } ?: presets.firstOrNull()

/** 02 段占位串（`screens.js:465-469` 按 flow 三分支）。 */
internal fun goalHintOf(flow: FlowKind): String = when (flow) {
    FlowKind.Image -> "例如：从第 2 章提取主角设定，出主图与三视图，先不要写回设定库。"
    FlowKind.Ops -> "例如：给这款保温杯出 800×800 白底主图与三张场景图，先不推店铺。"
    FlowKind.Write -> "例如：续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。"
}

/**
 * 流程标签（`data.js:345-358` 的 `FLOWS[*].label`）。
 * ⚠ 与 `feature/presets` 的同名表**逐字重复**：契约没有 flows 订阅面、§2.7 禁止读 seed，
 *   而 §6.2 要求各屏包互不 import（并行安全），故两包各留一份（回报偏差 2 / 9）。
 */
internal fun flowLabelOf(flow: FlowKind): String = when (flow) {
    FlowKind.Image -> "出图链"
    FlowKind.Write -> "写作链"
    FlowKind.Ops -> "运营链"
}

/** 档位说明（`data.js:300-303` 的 `TIERS[*].desc`），复刻理由同上。 */
internal fun tierDescOf(tier: TierId): String = when (tier) {
    TierId.FullAccess -> "宿主免应答 · 每次调用仍写审计"
    TierId.Ask -> "写盘与出图前逐次确认"
}

/** 04 段审批策略的副行（`screens.js:524` 两态）。 */
internal fun approvalSubOf(mode: ApprovalMode): String =
    if (mode == ApprovalMode.Auto) CreateCopy.APPROVAL_AUTO_SUB else CreateCopy.APPROVAL_WRITE_SUB

/** 摘要行与 mini-seg 用的审批标签（`:545` 与 `:526-527`）。 */
internal fun approvalLabelOf(mode: ApprovalMode): String =
    if (mode == ApprovalMode.Auto) CreateCopy.APPROVAL_OPT_AUTO else CreateCopy.APPROVAL_OPT_WRITE

/**
 * 四枚工具（`data.js:305-310` 的 `TOOLS`，次序即 `Object.keys` 次序：image / model / files / publish）。
 * 名称走已有的 `R.string.tool_*`，图标是 `TOOLS[*].icon` 的字面（`SoforgeIcons.TOOL_ICONS` 是
 * **步骤**工具名的表，键是 comfy/read/export，与此不同轴，不能拿来用）。
 */
internal data class CreateTool(
    val key: String,
    val icon: String,
    val nameRes: Int,
    val enabledOf: (ToolFlags) -> Boolean,
    val withEnabled: (ToolFlags, Boolean) -> ToolFlags
)

internal val CREATE_TOOLS: List<CreateTool> = listOf(
    CreateTool("image", "image", R.string.tool_image, { it.image }, { f, v -> f.copy(image = v) }),
    CreateTool("model", "sparkles", R.string.tool_model, { it.model }, { f, v -> f.copy(model = v) }),
    CreateTool("files", "file", R.string.tool_files, { it.files }, { f, v -> f.copy(files = v) }),
    CreateTool("publish", "external", R.string.tool_publish, { it.publish }, { f, v -> f.copy(publish = v) })
)

/** 该专家**暴露**的工具（预设自身的开集，`screens.js:462` 的 `enabled`）——决定第 04 段渲染哪几枚 chip。 */
internal fun exposedTools(preset: Preset): List<CreateTool> =
    CREATE_TOOLS.filter { it.enabledOf(preset.tools) }

/** 草稿侧的开关覆盖（`CreateDraft.tools` 可空 → 回落预设自身，`:463` 的 `d.tools &&` 同口径）。 */
internal fun draftToolsOf(draft: CreateDraft, preset: Preset): ToolFlags = draft.tools ?: preset.tools

/** `toggleTool()`（`flows2.js:543-548`）：只在该专家暴露的工具上翻转，其余键不动。 */
internal fun toggleTool(draft: CreateDraft, preset: Preset, tool: CreateTool): CreateDraft {
    val current = draftToolsOf(draft, preset)
    return draft.copy(tools = tool.withEnabled(current, !tool.enabledOf(current)))
}

/** 摘要行的五段（`screens.js:545`）：专家名 · 环境 id · N/M 个工具 · 审批标签 · 档位 id。 */
internal fun createSummary(draft: CreateDraft, agent: Preset, envId: EnvId): List<String> {
    val total = agent.tools.enabledCount
    val on = draftToolsOf(draft, agent).enabledCount
    return listOf(
        agent.name,
        envId.wire,
        on.toString() + CreateCopy.TOOL_COUNT_INFIX + total + CreateCopy.TOOL_COUNT_SUFFIX,
        approvalLabelOf(draft.approvalMode),
        draft.tier.wire
    )
}

/** CTA 文案（`:546` 的「启动 ${agent.name} · 开始运行」）。 */
internal fun ctaLabelOf(agentName: String): String =
    CreateCopy.CTA_PREFIX + agentName + CreateCopy.CTA_SUFFIX

/**
 * `launchCreate()` 的目标校验（`flows2.js:579-587`）：**去空白后为空**即错误态。
 * js 还有一层 `maxlength="240"`（输入侧硬截断），Kotlin 侧由 [clampGoal] 复刻，
 * 故 `CreateDraft.isGoalOverLimit` 在本屏不可达（登记回报偏差 10）。
 */
internal fun isGoalBlank(goal: String): Boolean = goal.trim().isEmpty()

/** 输入侧的 240 字硬截断（等价 CSS `maxlength`，不是「超限提示」）。 */
internal fun clampGoal(goal: String): String =
    if (goal.length > CreateDraft.GOAL_MAX_CHARS) goal.take(CreateDraft.GOAL_MAX_CHARS) else goal
