package com.soforge.mobile.core.model

/**
 * 应用设置（§4.8）。源 js/core.js:22-30。
 *
 * ⚠ **原型只持久化三键**：`theme` / `motion` / `end`（js/core.js:390-392 字面 + §5.3 表格）。
 *   [defaultApproval] / [notify] / [quotaAlert] 每次冷启动回默认值——
 *   这是原型既有行为，§9 Q-08 拍板「照抄这一不完整性」，移植不改。
 *   [workspaceId] 原型由「该端候选池首项」推导，用户手选的重启即丢（§5.3 第 3 行）。
 *
 * 2026-12-18 模型接入批在原型键集之外**加了第 4 枚持久化键** [modelApiKey]（登记在 README §5 行 22）：
 * 它是用户输入的本机配置，冷启动回空串等于「每次都要重填」，故与三键同处落盘。
 * 这是**有意破例**，不是把 §9 Q-08 的不完整性一并补全——其余键仍照旧不落盘。
 *
 * 2026-12-19 跨端工作区批（1130 B1）又加了**第 5 枚持久化键** [workspaceId]，同样是有意破例，
 * 且理由不是「补全不完整性」而是**手机档的工作区＝本机目录**：重启后若回到池首枚，
 * 就会把上一次的现场读成另一个目录（对账与接档都会指错地方）。缺省空串＝没存过，
 * 由 `DemoRepository.ensureWorkspaceInPool` 落该端池首枚；越池的存值同样被归位。
 */
data class AppSettings(
    val theme: ThemeMode = ThemeMode.Dark,
    val motion: MotionMode = MotionMode.Full,
    val end: EndKind = EndKind.Mobile,
    val defaultApproval: ApprovalMode = ApprovalMode.Write,
    val notify: Boolean = true,
    val quotaAlert: Boolean = true,
    val workspaceId: String = DEFAULT_WORKSPACE_ID,
    /**
     * 模型 API Key。**只存本机** [com.soforge.mobile.core.data.SettingsStore]，
     * 默认空串＝未设置（骨架不预置任何真实密钥，也不放占位串——空即未设置）。
     *
     * ⚠ 三条红线（工单原话，落码点见 `SettingsStore` 与 `feature/settings/SettingsRows.kt`）：
     * 输入侧掩码、展示侧只给末几位掩码、任何日志 / 审计 / 截图里都不得出现明文。
     * 本骨架没有推理后端，这个值**不会被任何网络请求消费**——它是一份写进本机存储的凭据形态演示。
     */
    val modelApiKey: String = ""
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
 * 动效（§3.3 减弱动效的应用内开关，且属于四枚持久化偏好之一，见本文件头注）。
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
