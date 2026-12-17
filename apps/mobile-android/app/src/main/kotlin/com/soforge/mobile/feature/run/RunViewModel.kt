package com.soforge.mobile.feature.run

import com.soforge.mobile.core.designsystem.icon.SoforgeIcons
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalStatus
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.RunStep
import com.soforge.mobile.core.model.SummaryTone

/**
 * 运行会话页的文案、状态分流与纯派生逻辑（蓝本 `design/mobile/js/screens.js:641-797` 的
 * `stepIcon` / `renderStep` / `buildRun` + `design/mobile/js/flows2.js:376-492` 的
 * `sendFollowup` / `toggleStep` / `pauseRun` / `resumeRun` / `composerMain` / 三条审批决策 +
 * `design/mobile/js/app.js:29-62` 的动作分流）。
 *
 * 文件名沿用 `ARCHITECTURE.md` §6.2 的 `RunViewModel.kt`，但**内容不是 androidx `ViewModel`**
 * （与 presets / create / tasks 等包同一口径，落差登记在回报偏差 8）。
 * 本文件只放无 Android 依赖的纯函数与常量；订阅与动作在 [RunScreen]。
 */

/** 屏内中文文案与图标名（逐字取自 `buildRun` / `renderStep`）。 */
internal object RunCopy {
    /** `.topbar`（`:771-775`）。 */
    const val BACK_ICON = "chevron-left"
    const val BACK_DESC = "返回"
    const val RUN_TITLE_SEP = " · "
    const val INFO_ICON = "more"
    const val INFO_DESC = "会话信息"

    /** 缺失运行的整屏（`:748`）。 */
    const val MISSING_TITLE = "会话不存在"
    const val MISSING_SUB = "返回任务列表继续"
    const val MISSING_EMPTY_ICON = "alert"
    const val MISSING_EMPTY_TITLE = "找不到这个会话"
    const val MISSING_EMPTY_BODY = "它可能已被重置。返回任务列表重新选择。"
    const val MISSING_CTA = "查看任务"

    /** `.run-status-strip`（`:776-779`）。 */
    const val RAIL_LABEL = "关键步骤 "
    const val RAIL_SEP = "/"
    const val ELAPSED_ICON = "clock"

    /** `.time-divider` 缺省串（`:782`）。 */
    const val TIME_DIVIDER_FALLBACK = "今天 · 刚刚"

    /** `.jump-banner`（`:781`）。 */
    const val JUMP_ICON = "shield"
    const val JUMP_PREFIX = "有 1 项操作等待你的审批："
    const val JUMP_CHEVRON = "chevron-down"

    /** `.paused-banner`（`:785`）。 */
    const val PAUSED_ICON = "pause"
    const val PAUSED_BODY = "运行已暂停，现场与计时已保留"
    const val PAUSED_ACTION = "恢复运行"

    /** 思考 / 工具步骤的进行态串（`:673` / `:683`）。 */
    const val STATE_THINKING = "推理中"
    const val STATE_RUNNING = "运行中"
    const val CHEVRON = "chevron-down"

    /** `.prompt-*`（`:662-664`）。 */
    const val PROMPT_ICON = "user"
    const val PROMPT_LABEL_FALLBACK = "任务指令 · LIN"
    const val PROMPT_AT_FALLBACK = "刚刚"

    /** `.think-head`（`:671-675`）。 */
    const val THINK_ICON = "sparkles"
    const val THINK_TITLE_FALLBACK = "思考"

    /** `.tool-card`（`:681-686`）。 */
    const val TOOL_NAME_FALLBACK = "tool"

    /** `.approval-card` 待定态（`:695-708`）。 */
    const val APPROVAL_ICON = "shield"
    const val RISK_ICON = "alert"
    const val APPROVAL_REJECT = "拒绝"
    const val APPROVAL_REJECT_ICON = "x"
    const val APPROVAL_MODIFY = "修改指令"
    const val APPROVAL_MODIFY_ICON = "edit"
    const val APPROVAL_CONFIRM_FALLBACK = "允许一次"
    const val APPROVAL_CONFIRM_ICON = "check"
    const val APPROVAL_MORE = "查看完整影响与授权范围"
    const val APPROVAL_MORE_ICON = "chevron-right"
    const val APPROVAL_PAUSED_BODY = "运行已暂停，恢复后才能处理这次审批"
    const val APPROVAL_TIME_FALLBACK = "刚刚"
    const val CMD_SIG_JSON = " "
    const val CMD_SIG_SHELL = "$"

    /** `.approval-card.resolved`（`:710-722`）：三态的图标与标签。 */
    const val RESOLVED_APPROVED_ICON = "check-circle"
    const val RESOLVED_APPROVED_PREFIX = "已允许一次 · "
    const val RESOLVED_APPROVED_LABEL = "已允许一次"
    const val RESOLVED_REJECTED_ICON = "stop"
    const val RESOLVED_REJECTED_LABEL = "已拒绝"
    const val RESOLVED_MODIFIED_ICON = "edit"
    const val RESOLVED_MODIFIED_LABEL = "已按修改执行"
    const val RESOLVED_TIME_FALLBACK = "刚刚"

    /** `.summary-card`（`:724-736`）。 */
    const val SUMMARY_ICON_SUCCESS = "check"
    const val SUMMARY_ICON_NEUTRAL = "stop"
    const val SUMMARY_KICKER_ICON_SUCCESS = "check-circle"
    const val SUMMARY_KICKER_ICON_NEUTRAL = "stop"
    const val SUMMARY_KICKER_FALLBACK = "DELIVERED"
    const val SUMMARY_METRIC_ICON_FALLBACK = "check"
    const val SUMMARY_ARTIFACT_TAIL_ICON = "chevron-right"

    /** `.quick-reply`（`:766`）。 */
    const val QUICK_REPLY_ICON = "sparkles"

    /** `.composer-dock`（`:786-795`）。 */
    const val COMPOSER_SEND_DESC = "发送指令"
    const val COMPOSER_SEND_ICON = "arrow-up"
    const val COMPOSER_MAIN_PAUSE = "暂停运行"
    const val COMPOSER_MAIN_PAUSE_ICON = "pause"
    const val COMPOSER_MAIN_RESUME = "恢复运行"
    const val COMPOSER_MAIN_RESUME_ICON = "play"
    const val COMPOSER_MAIN_ARTIFACTS = "查看产物"
    const val COMPOSER_MAIN_ARTIFACTS_ICON = "folder"
    const val PLACEHOLDER_PAUSED = "恢复运行后可追加指令"
    const val PLACEHOLDER_FINISHED = "追加要求，让专家继续处理…"
    const val PLACEHOLDER_WAITING = "补充约束，批准生效后执行…"
    const val PLACEHOLDER_RUNNING = "追加指令，不会打断当前步骤…"
}

/**
 * `.seg-rail i` 的三态（`screens.js:754-759`）。
 * `current` 只在 running / waiting_approval 两档出现，且**只标第 done 格**（从 0 起）。
 */
internal enum class SegState { Idle, Done, Current }

/**
 * `buildRun` 里的 `rail` 串（`:753-759`）：长度恒 [Run.totalSteps]，前 [done] 格 done，
 * 第 done 格在两个「还在跑」的状态下是 current。分母为 0 时得空表（原式同样不产生 `<i>`）。
 */
internal fun segRailStates(done: Int, total: Int, status: RunStatus): List<SegState> {
    val active = status == RunStatus.Running || status == RunStatus.WaitingApproval
    return (0 until total).map { index ->
        when {
            index < done -> SegState.Done
            active && index == done -> SegState.Current
            else -> SegState.Idle
        }
    }
}

/** js `const done = Math.min(run.doneSteps, run.totalSteps)`（`:752`），进度条与「关键步骤 N/M」共用。 */
internal fun doneClamped(doneSteps: Int, totalSteps: Int): Int = minOf(doneSteps, totalSteps)

/**
 * `.rss-elapsed` 的读数**不在本包重算**：唯一取值口是
 * [com.soforge.mobile.core.state.RunTicker] 的 `Run.rememberElapsedLabel(repository)`
 * （§7 RISK-04 的真值链 `Run.elapsedSec` + `Repository.timerStartedAt` + 每秒墙钟 tick）。
 * 「计时是否在走」同样由那里表达：未计时（暂停 / 终态）时 `timerStartedAt` 返回 null，
 * 读数退化为已结算的 [Run.elapsedSec] 底数——本包不再复制一条 `isTicking` 判据。
 */

/**
 * `.composer-form input` 的占位串（`:763-765` 的三目链）：paused 优先，其次终态，
 * 再次 waiting_approval，最后 running。
 */
internal fun composerPlaceholder(status: RunStatus): String = when (status) {
    RunStatus.Paused -> RunCopy.PLACEHOLDER_PAUSED
    RunStatus.Completed, RunStatus.Stopped -> RunCopy.PLACEHOLDER_FINISHED
    RunStatus.WaitingApproval -> RunCopy.PLACEHOLDER_WAITING
    else -> RunCopy.PLACEHOLDER_RUNNING
}

/** `.composer-btn` 的图标与 aria 标签（`:767-768`）；同值两枚串共用（恢复 / 暂停 / 查看产物）。 */
internal data class ComposerMain(val icon: String, val label: String, val play: Boolean)

internal fun composerMainOf(status: RunStatus): ComposerMain = when (status) {
    RunStatus.Paused -> ComposerMain(RunCopy.COMPOSER_MAIN_RESUME_ICON, RunCopy.COMPOSER_MAIN_RESUME, true)
    RunStatus.Completed, RunStatus.Stopped -> ComposerMain(RunCopy.COMPOSER_MAIN_ARTIFACTS_ICON, RunCopy.COMPOSER_MAIN_ARTIFACTS, false)
    else -> ComposerMain(RunCopy.COMPOSER_MAIN_PAUSE_ICON, RunCopy.COMPOSER_MAIN_PAUSE, false)
}

/** `.tl-node` 的档位类名与图标（`:658-727` 的五个分支；tool 走 `stepIcon(step)`）。 */
internal data class NodeSpec(val cssClass: String, val icon: String, val neutral: Boolean = false)

internal fun nodeSpecOf(step: RunStep): NodeSpec = when (step) {
    is RunStep.Prompt -> NodeSpec("prompt", RunCopy.PROMPT_ICON)
    is RunStep.Thinking -> NodeSpec("think", RunCopy.THINK_ICON)
    is RunStep.Tool -> NodeSpec("tool", SoforgeIcons.stepIcon(null, step.tool))
    is RunStep.Approval -> NodeSpec("approval", RunCopy.APPROVAL_ICON)
    is RunStep.Summary -> NodeSpec(
        "summary",
        if (step.tone == SummaryTone.Neutral) RunCopy.SUMMARY_ICON_NEUTRAL else RunCopy.SUMMARY_ICON_SUCCESS,
        neutral = step.tone == SummaryTone.Neutral
    )
}

/** `.approval-card.resolved` 的头部（`:711-719`）：图标 + 标签（approved 要接 `riskLabel`）。 */
internal data class ResolvedMeta(val icon: String, val label: String)

internal fun resolvedMetaOf(approval: Approval): ResolvedMeta = when (approval.status) {
    ApprovalStatus.Rejected -> ResolvedMeta(RunCopy.RESOLVED_REJECTED_ICON, RunCopy.RESOLVED_REJECTED_LABEL)
    ApprovalStatus.Modified -> ResolvedMeta(RunCopy.RESOLVED_MODIFIED_ICON, RunCopy.RESOLVED_MODIFIED_LABEL)
    // js 的 `map[apr.status] || map.approved`：pending 走到这里也按 approved 显示（不可达分支的兜底）
    else -> ResolvedMeta(
        RunCopy.RESOLVED_APPROVED_ICON,
        if (approval.status == ApprovalStatus.Approved) {
            RunCopy.RESOLVED_APPROVED_PREFIX + approval.riskLabel
        } else {
            RunCopy.RESOLVED_APPROVED_LABEL
        }
    )
}

/** `.cmd-block` 的行来源与行首符号（`:694`）：有 paramJson 就按行切它、sig 是空格，否则列 commands、sig 是 `$`。 */
internal fun cmdLinesOf(approval: Approval): Pair<List<String>, String> {
    val json = approval.paramJson
    return if (json.isNotEmpty()) json.split("\n") to RunCopy.CMD_SIG_JSON
    else approval.commands to RunCopy.CMD_SIG_SHELL
}

/** 该步骤是否已展开（§8 D-11：展开态在 `uiState.expandedStepIds`，不在数据模型）。 */
internal fun isStepExpanded(stepId: String, expandedStepIds: Set<String>): Boolean = stepId in expandedStepIds

/**
 * 复刻 `K.agentOf(run)` = `PRESET_BY_ID[run.agent] || PRESETS[0]`（`js/core.js:74`）：
 * 按外键找预设，未命中回落列表首项。
 * 与 `feature/tasks` 的同名件**刻意重复**（§6.2 的并行安全条款不允许跨 feature 互引；回报偏差 9 同族）。
 */
internal fun agentOf(run: Run, presets: List<Preset>): Preset? =
    presets.firstOrNull { it.id == run.agent } ?: presets.firstOrNull()
