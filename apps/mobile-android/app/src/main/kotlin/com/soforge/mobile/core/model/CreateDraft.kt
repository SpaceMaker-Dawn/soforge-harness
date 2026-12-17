package com.soforge.mobile.core.model

/**
 * 发起任务的表单草稿（§4.9 `createRun(draft: CreateDraft)` 的入参）。
 * 对应原型发起页四段：01 选专家 → 02 目标 → 03 环境 → 04 工具与权限（§1.2 第 6 行）。
 *
 * 落点说明：原型把草稿散在 `state.create` 里（`js/flows2.js:576-604` 的 `launchCreate` 现读），
 * Kotlin 侧收成**一个显式入参**，便于 `DemoRepository` 与未来真 Repository 共用同一契约。
 */
data class CreateDraft(
    /** 选定的预设 id → [Preset.id]；`blank` 表示未选专家（FAB 默认值）。 */
    val presetId: String,
    /** 任务目标，**≤240 字**（超限是可见错误态，§10 判据 9）。 */
    val goal: String,
    val envId: EnvId,
    /** 工具开关覆盖（第 4 段里被用户关掉的部分）；缺省取预设自身的 [Preset.tools]。 */
    val tools: ToolFlags?,
    val approvalMode: ApprovalMode,
    val tier: TierId,
    /** 「完成后通知」开关（js/screens.js:539）。 */
    val notify: Boolean = true
) {
    companion object {
        /** 目标字数上限，逐字取自原型输入约束（`id="goal-input"`，maxlength 语义）。 */
        const val GOAL_MAX_CHARS: Int = 240

        /** FAB 进入发起页时的默认 presetId（原型 `data-preset="blank"`）。 */
        const val BLANK_PRESET_ID: String = "blank"

        fun isGoalOverLimit(goal: String): Boolean = goal.length > GOAL_MAX_CHARS
    }
}
