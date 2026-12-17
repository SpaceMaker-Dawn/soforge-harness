package com.soforge.mobile.core.model

/**
 * 应用设置（§4.8）。源 js/core.js:22-30。
 *
 * ⚠ **只有三键持久化**：`theme` / `motion` / `end`（js/core.js:390-392 字面 + §5.3 表格）。
 *   [defaultApproval] / [notify] / [quotaAlert] / [workspaceId] 每次冷启动回默认值——
 *   这是原型既有行为，§9 Q-08 拍板「照抄这一不完整性」，移植不改。
 *   [workspaceId] 由「该端候选池首项」推导，用户手选的重启即丢（§5.3 第 3 行）。
 */
data class AppSettings(
    val theme: ThemeMode = ThemeMode.Dark,
    val motion: MotionMode = MotionMode.Full,
    val end: EndKind = EndKind.Mobile,
    val defaultApproval: ApprovalMode = ApprovalMode.Write,
    val notify: Boolean = true,
    val quotaAlert: Boolean = true,
    val workspaceId: String = DEFAULT_WORKSPACE_ID
) {
    companion object {
        /** js/core.js:29 的种子默认工作区。 */
        const val DEFAULT_WORKSPACE_ID: String = "dawn-forge"
    }
}

/** 主题（§5.3：原型是显式二态，**无「跟随系统」**；首次进入按 `Configuration.uiMode` 定初值，之后是显式值）。 */
enum class ThemeMode(val wire: String) {
    Dark("dark"),
    Light("light");

    companion object {
        /** 非法值归一到 Dark——原型 `data-theme` 只有这两个取值（§3.1）。 */
        fun fromWire(value: String?): ThemeMode = if (value == Light.wire) Light else Dark
    }
}

/**
 * 动效（§3.3 减弱动效的应用内开关，且属于三枚持久化偏好之一）。
 *
 * ⚠ [Full] 的 wire 值是 **`"normal"`**，不是 `"full"`：原型写盘与 `html[data-motion]` 都用
 * `normal` / `reduced` 两枚字面（`js/core.js:24` 的 `prefs.motion === 'reduced' ? 'reduced' : 'normal'`、
 * `:401` 的 `dataset.motion`、`js/flows2.js:620` 的翻转）。Kotlin 侧把枚举名取成更达意的 `Full`
 * （设置项文案是「已恢复完整动效」，`js/flows2.js:623`），但**持久化值与原型逐字一致**（§9 Q-08 的「照抄」口径）。
 */
enum class MotionMode(val wire: String) {
    Full("normal"),
    Reduced("reduced");

    companion object {
        fun fromWire(value: String?): MotionMode = if (value == Reduced.wire) Reduced else Full
    }
}
