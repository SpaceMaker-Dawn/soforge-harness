package com.soforge.mobile.feature.tasks

import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.state.isRunDone

/**
 * 任务筛选的键、文案与分流（蓝本 `design/mobile/js/screens.js:166-212` 的 `buildTasks()`）。
 *
 * 文件名沿用 `ARCHITECTURE.md` §6.2 的 `TasksViewModel.kt`，但**内容不是 androidx `ViewModel`**：
 * A 组没有落 ViewModel 的装配基座（`MainActivity` 只做手写 DI，屏拿不到 `ViewModelProvider.Factory`），
 * 而 `core/state/SoforgeUiState.kt` 的类注释明确把 `taskFilter` 归给「各屏自己的持有者」。
 * 因此本文件只承载**无 Android 依赖的纯逻辑**（计数 / 分流 / 文案），
 * 筛选态由 [TasksScreen] 用 `rememberSaveable` 持有。这一命名与实现的落差已登记在回报偏差里。
 */

/** 四枚筛选键，字面与次序逐字对齐 `screens.js:179-182`（`data-action="open-task-filter"`）。 */
internal object TaskFilter {
    const val ALL = "all"
    const val RUNNING = "running"
    const val APPROVAL = "approval"
    const val DONE = "done"

    /** 栏内次序（js 里 `seg` 数组的字面次序，不按计数排）。 */
    val ORDER = listOf(ALL, RUNNING, APPROVAL, DONE)
}

/**
 * 屏内中文文案（逐字取自 `buildTasks()`）。
 *
 * ⚠ 本该进 `res/values/strings.xml`（§7 RISK-03），但那一文件是 A 组产物、本棒被禁止改动，
 *   故先落包内常量；D 组收口时应整体上移到资源面（已登记回报偏差 1）。
 */
internal object TasksCopy {
    const val TITLE = "任务"
    const val LEAD = "所有会话按最近活动排序，点开即可回到创作现场。"
    const val COUNT_SUFFIX = "个会话"
    const val SEG_LABEL = "任务筛选"
    const val LABEL_ALL = "全部"
    const val LABEL_RUNNING = "运行中"
    const val LABEL_APPROVAL = "待审批"
    const val LABEL_DONE = "已完成"

    /** 空态（`screens.js:199`）。 */
    const val EMPTY_ICON = "tasks"
    const val EMPTY_TITLE = "这里还没有任务"
    const val EMPTY_BODY = "换个筛选条件看看，或从预设专家库挑一位开始一件新任务。"
    const val CREATE_TASK = "发起任务"

    /** 元信息行第三段在非 running / 非 waiting 时回落到状态标签（`screens.js:187`），这两枚是覆盖档。 */
    const val STEP_WAITING = "等待审批"
    const val STEP_RUNNING = "运行中"

    /** `screens.js:199` 空态按钮的 `data-preset="character"`。 */
    const val CREATE_PRESET_ID = "character"

    fun labelOf(filter: String): String = when (filter) {
        TaskFilter.RUNNING -> LABEL_RUNNING
        TaskFilter.APPROVAL -> LABEL_APPROVAL
        TaskFilter.DONE -> LABEL_DONE
        else -> LABEL_ALL
    }
}

/**
 * 「在跑」的判据（`screens.js:168` 的 `isActive`）：`running` **或** `paused`。
 * 注意与 [isRunDone] 不同轴——`stopped` 既不算在跑也不算完成（outcome 参与判定）。
 */
internal fun Run.isActiveRun(): Boolean =
    status == RunStatus.Running || status == RunStatus.Paused

/** 按筛选键待审批（`status == waiting_approval`，不看 outcome）。 */
internal fun Run.isAwaitingApproval(): Boolean = status == RunStatus.WaitingApproval

/**
 * 四桶计数与分流（`screens.js:169-178`）。
 *
 * · 入参必须是 `repository.runs()` 的**原序**（契约已按 `runOrder` 保序），本类不重排。
 * · `counts.all` 用总表长度，其余三桶各自过滤——js 同一形制（`:170-173`）。
 */
internal class TasksBuckets(
    val all: List<Run>,
    val active: List<Run>,
    val approval: List<Run>,
    val done: List<Run>
) {

    fun listFor(filter: String): List<Run> = when (filter) {
        TaskFilter.RUNNING -> active
        TaskFilter.APPROVAL -> approval
        TaskFilter.DONE -> done
        else -> all
    }

    fun countOf(filter: String): Int = listFor(filter).size

    companion object {
        fun of(runs: List<Run>): TasksBuckets = TasksBuckets(
            all = runs,
            active = runs.filter { it.isActiveRun() },
            approval = runs.filter { it.isAwaitingApproval() },
            done = runs.filter { it.isRunDone() }
        )
    }
}

/**
 * 复刻 `K.agentOf(run)` + `presetOf()`（`js/core.js` 与 `screens.js:10`）：
 * 按 `run.agent` 找预设，找不到回落到列表首项。
 * feature 侧只能读契约与 [Preset]（§2.7），故在包内自己解析。
 */
internal fun agentOf(run: Run, presets: List<Preset>): Preset? =
    presets.firstOrNull { it.id == run.agent } ?: presets.firstOrNull()
