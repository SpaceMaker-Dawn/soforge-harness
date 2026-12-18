package com.soforge.mobile.navigation

import androidx.navigation.NavType
import androidx.navigation.navArgument
import com.soforge.mobile.core.model.CreateDraft

/**
 * 路由常量与参数构造（§6.1 行 652：9 屏注册表 + 「进路由先关 Sheet」）。
 *
 * 名单与形制逐字来自原型（现读 JS，不是照规格行数）：
 * · `state.route.name` 的 9 个取值 → `js/core.js:250-258` 的分流 + `js/app.js:19-32` 的调用点。
 * · 其中 **4 枚是 tab 根**（home / tasks / artifacts / settings：`js/screens.js:161/210/341/451`
 *   才渲染 `tabbar(...)`），另 5 枚是推入式页面 → 见 [com.soforge.mobile.navigation.TabRoots]。
 *
 * 两处**与 js 不同的形制**（都按规格裁定，不是自由发挥）：
 * · `create/{presetId}`：js 的 `openCreate(key)` 把草稿塞进 `state.createDraft` 再
 *   `navigate('create')`（`js/flows2.js:509-514`），路由本身无参。规格 §6.1 行 688 要求
 *   Kotlin 侧带 `presetId` 参数 → 这里做成路径段；空发起用 [CreateDraft.BLANK_PRESET_ID]
 *   （js 的 `openCreate()` 缺省 key 也是 `'blank'`，语义一致）。
 *   代价：发起页仍需要一份 `CreateDraft`（agent / env / tier 的预填），那是屏侧状态，
 *   由 `feature/create` 自己按参数构造（§4.4 的 `makeDraft` 规则），**不**塞回路由。
 * · `run/{runId}?focus={stepId}`：js 的 `navigate('run', { id, focus })` + 一次性
 *   `delete state.route.focus`（`js/core.js:293-297`）→ 深链定位（§9 Q-12 取「做」）走可选查询参数，
 *   由运行页首帧消费（屏侧 `LaunchedEffect` 滚到该步并闪一下，节奏见 `js/core.js:307`）。
 *
 * ⚠ 参数都是 `StringType`，不做类型化 `navDeepLink`，也不接 `App Link`——骨架没有外部入口。
 */
object Routes {

    const val HOME = "home"
    const val TASKS = "tasks"
    const val PRESETS = "presets"
    const val ARTIFACTS = "artifacts"
    const val SETTINGS = "settings"
    const val CREATE = "create"
    const val RUN = "run"
    const val NOTIFICATIONS = "notifications"
    const val INBOX = "inbox"

    /** 9 枚全量（§10 判据 5 的动作面对账：注册数与此集合相等）。 */
    val ALL: List<String> = listOf(HOME, TASKS, PRESETS, ARTIFACTS, SETTINGS, CREATE, RUN, NOTIFICATIONS, INBOX)

    const val ARG_PRESET_ID = "presetId"
    const val ARG_RUN_ID = "runId"

    /** 深链定位的步骤 id（js 的 `route.focus`）；可省。 */
    const val ARG_FOCUS = "focus"

    /** 无参路由名（tab 根与四枚全屏页）。 */
    val PLAIN: List<String> = listOf(HOME, TASKS, PRESETS, ARTIFACTS, SETTINGS, NOTIFICATIONS, INBOX)

    /* ---- 带参数的两枚：pattern + 构造器 + navArgument 表 ---- */

    /** `create/{presetId}`。 */
    const val CREATE_PATTERN: String = "$CREATE/{$ARG_PRESET_ID}"

    /** `run/{runId}?focus={focus}`。 */
    const val RUN_PATTERN: String = "$RUN/{$ARG_RUN_ID}?$ARG_FOCUS={$ARG_FOCUS}"

    /** 跳发起页。默认空模板（js 的 `openCreate()` 无 key）。 */
    fun create(presetId: String = CreateDraft.BLANK_PRESET_ID): String = "$CREATE/$presetId"

    /** 跳运行页；[focusStepId] 非空时带深链定位。 */
    fun run(runId: String, focusStepId: String? = null): String =
        if (focusStepId == null) "$RUN/$runId" else "$RUN/$runId?$ARG_FOCUS=$focusStepId"

    /** [androidx.navigation.compose.composable] 的 `arguments` 入参。 */
    val createArguments = listOf(
        navArgument(ARG_PRESET_ID) { type = NavType.StringType }
    )

    val runArguments = listOf(
        navArgument(ARG_RUN_ID) { type = NavType.StringType },
        navArgument(ARG_FOCUS) { type = NavType.StringType; nullable = true; defaultValue = null }
    )
}
