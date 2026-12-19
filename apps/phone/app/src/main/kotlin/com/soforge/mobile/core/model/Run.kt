package com.soforge.mobile.core.model

import androidx.annotation.StringRes
import com.soforge.mobile.R

/**
 * 一次运行会话（§4.5）。源 js/runs.js:50-205（7 枚种子）+ js/flows2.js:596-603（新发起的运行）。
 *
 * 落码口径（三条来自规格的设计裁定）：
 * 1. **单一权威终态是 [status]**（§8 D-07）。[outcome] 保留为可空附注：种子里 completed 的两枚是
 *    `done`、其余 null；`runStatusMeta` 只额外读 `outcome == stopped`。不扩语义、不拿它做筛选。
 * 2. **同一实体一套字段集**（§8 D-16）。新发起运行才带的 `flow / tier / notify` 在此显式化：
 *    seed 里由所属预设补齐（见 `core/data/seed/SeedRuns.kt`），队列与计时器属**运行期态**，
 *    不进数据类（原型把它们挂在同一个对象上，是 JS 的便利而非契约）。
 * 3. **id 用 String，不用值类**（§8 D-17 的两种建议之一）：`art-frame-ep02` 既是运行 id 又是产物 id，
 *    因此运行表与产物表**必须分开持有**（`Map<String, Run>` 与 `List<Artifact>`），
 *    任何「按 id 全局查」的写法都是串台风险。
 *
 * ⚠ 时间语义（§7 RISK-04）：[elapsedSec] 是真值（秒），[createdAtLabel] / [timeDivider] 是**展示串**，
 *   不可反推时间戳；已用时的一致的展示由 `core/util/Formatters.kt` 现算。
 */
data class Run(
    val id: String,
    val title: String,
    /** 外键 → [Preset.id]。 */
    val agent: String,
    val env: EnvId,
    /**
     * 当时那次运行的环境 / 工作区**显示名**（§8 D-06：与 Workspace.name / EnvProfile.name 语义重叠，
     * 派生逻辑单列一处，不在两处各存一份）。
     */
    val envLabel: String,
    val approvalMode: ApprovalMode,
    val status: RunStatus,
    /** 可空终态附注，见类注释第 1 条。 */
    val outcome: RunOutcome? = null,
    /** 已用秒数（js/runs.js 的 `elapsed`）。 */
    val elapsedSec: Int,
    val doneSteps: Int,
    /** 分母。新发起的运行恒 6（§9 Q-11 取字面 6；§8 D-05 的原式 `flow==='ops' ? 6 : 6` 无操作）。 */
    val totalSteps: Int,
    /** 任务目标，≤240 字（输入约束在 js/app.js）。 */
    val goal: String,
    val createdAtLabel: String,
    val timeDivider: String,
    val ticker: List<TickerSegment>,
    val quickReplies: List<String>,
    /** 产物 id 列表（外键 → [Artifact.id]）。 */
    val artifacts: List<String>,
    val steps: List<RunStep>,
    /** 派生自所属预设（seed 显式填），用于选择产物构建器 `run.flow ?: preset.flow`。 */
    val flow: FlowKind = FlowKind.Write,
    /** 派生自所属预设。 */
    val tier: TierId = TierId.Ask,
    /** 完成后是否发通知（发起页开关，js/flows2.js:596-603）。 */
    val notifyOnFinish: Boolean = true,
    /**
     * 手机本地工作区 id（`phone:<目录名>`）。空串＝**不是**手机本地运行（种子 / PC 档），
     * 既不参与 `.soforge/runs/` 归档，也不被「端 × 工作区」过滤隐藏（1130 B1）。
     */
    val workspaceId: String = "",
    /** 发起时的预设 id：归档重建要靠它拿预设名与长任务策略声明（1130 B1）。 */
    val presetId: String = "",
    /** 发起时刻（毫秒）——对账时的时间基准；0＝未知（种子只有展示串，不反推，见类注释 ⚠ 时间语义）。 */
    val startedAt: Long = 0L,
    /** 「下一步做什么」（1130 B1）：进程重启打断在途运行后给用户的行动指引；null＝无。 */
    val nextAction: String? = null
) {
    /** 进度分子 / 分母，分母为 0 时返回 0（防御：真接接口后 totalSteps 可能来自外部）。 */
    val progressRatio: Float
        get() = if (totalSteps <= 0) 0f else (doneSteps.toFloat() / totalSteps.toFloat()).coerceIn(0f, 1f)
}

/**
 * 运行状态（§4.5）。**5 值闭集**，每值携带 label / tone / icon——原型的 default 兜底在此显式化（§8 D-03）。
 *
 * ⚠ 与内核 `AgentRunStatus`（8 值）**不同源**，骨架不臆造 8 值（§4.10 第一行）。
 */
enum class RunStatus(
    val wire: String,
    val tone: Tone,
    val icon: String,
    /** 中文串在 res/values/strings.xml（§7 RISK-03）；字面对应 runStatusMeta：运行中/待审批/已暂停/已停止/已完成。 */
    @StringRes val labelRes: Int
) {
    Running("running", Tone.Lime, "pulse", R.string.status_running),
    WaitingApproval("waiting_approval", Tone.Amber, "shield", R.string.status_waiting_approval),
    Paused("paused", Tone.Neutral, "pause", R.string.status_paused),
    Stopped("stopped", Tone.Neutral, "stop", R.string.status_stopped),
    Completed("completed", Tone.Done, "check", R.string.status_completed);

    /**
     * `.status-pill` 的 leading 分流（js/screens.js:17 `(m.tone==='lime'||m.tone==='amber') ? status-dot : ic(m.icon)`）：
     * 只有运行中 / 待审批两档用**脉冲点**，其余用图标。
     */
    val useDot: Boolean get() = tone == Tone.Lime || tone == Tone.Amber

    companion object {
        fun fromWire(value: String?): RunStatus = entries.firstOrNull { it.wire == value } ?: Completed

        /**
         * 复刻 `runStatusMeta`（js/core.js:79-85）的两轴判据：`status == stopped` **或**
         * `outcome == stopped` 都读作「已停止」，其余非 running/waiting/paused 一律 Completed。
         */
        fun metaOf(status: RunStatus, outcome: RunOutcome?): RunStatus =
            if (status == Stopped || outcome == RunOutcome.Stopped) Stopped else status
    }
}

/** 运行页状态条的一段。原型 `ticker` 是 HTML（`<span class="prompt|mid|cmd">`），按 §9 Q-01 结构化降级。 */
data class TickerSegment(
    val role: TickerRole,
    val text: String
)

/**
 * ticker 的角色（实测类名 **4 档**：prompt / mid / cmd / ok）。
 * 前 5 枚种子运行用 `prompt+mid+cmd`，两枚 completed 的用 `prompt+cmd+ok`
 * （js/runs.js 的 `ticker` 字面串，实测读数为 4 个类名，非规格 §4.5 文中提到的三档）。
 */
enum class TickerRole(val wire: String) {
    Prompt("prompt"),
    Mid("mid"),
    Cmd("cmd"),

    /** 终态绿勾段（如「✓ 3 帧已交付」）。 */
    Ok("ok");

    companion object {
        /** 未知类名保守取 [Cmd]（状态条不因脏值丢段）。 */
        fun fromWire(value: String?): TickerRole = entries.firstOrNull { it.wire == value } ?: Cmd
    }
}
