package com.soforge.mobile.feature.sheet

import com.soforge.mobile.core.model.EnvId
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.MutableStateFlow

/**
 * Sheet 的单实例描述（§2.5 / §9 Q-02：Sheet **不进 NavHost**，用宿主层覆盖层）。
 *
 * 12 型逐枚对 `js/sheets.js:280-294` 的 `buildSheet` 分支（**实测 12 枚**，与 README 自陈一致）：
 * `approval` `modify` `artifact` `preset` `account` `pause` `policy` `env` `about` `runinfo`
 * `workspace` `reset`。分流点在 js 的 `openSheet({ type, id, focus })`（`js/core.js:337-345`）。
 *
 * 形制取自盘面，不是自造：
 * · [type] 闭集枚举（[SheetType.wire] 与 js 字面逐字相同，动作面对账 §10 判据 5 按它比）。
 * · [id] 是**该型的主体对象 id**：approval / modify → 审批 id；artifact → 产物 id；
 *   preset → 预设 id；pause / runinfo → 运行 id；其余 6 枚为 null（js 同样不带 id）。
 * · [focus] 对应 js 的 `openSheet({ type: 'env', focus: act.id })`（`js/core.js:386`）：
 *   只 `env` 型用它定位要高亮的环境（点通知里的 env 动作时带上）。
 *
 * **不进 SheetSpec 的三样**（各有归属）：
 * · `state.sheetDraft`（modify 的输入草稿）——它随每次键入变化，属屏内输入态，
 *   由 `ModifySheet` 自己持有；初值按 js 的规则从 `Approval.modifyDefault` 预填
 *   （`js/core.js:339-341`），不在描述对象里快照一份。
 * · `state.ui.envTest`（环境测试三态）——`openSheet`/`closeSheet` 都会清它
 *   （`js/core.js:343` / `:347`），所以它挂在 `EnvSheet` 的生命周期上，而不是宿主态。
 * · `keep`（就地重渲时给 backdrop/sheet 加 `animation:none`，`js/sheets.js:10`）——
 *   Compose 侧 spec 内容变化**不重建** `ModalBottomSheet`，动画天然不重播、滚动位置天然保留，
 *   因此这个开关没有对应物；已登记在 README 的「未移植面」。
 */
enum class SheetType(val wire: String) {
    Approval("approval"),
    Modify("modify"),
    Artifact("artifact"),
    Preset("preset"),
    Account("account"),
    Pause("pause"),
    Policy("policy"),
    Env("env"),
    About("about"),
    RunInfo("runinfo"),
    Workspace("workspace"),
    Reset("reset");

    companion object {
        fun fromWire(value: String?): SheetType? = entries.firstOrNull { it.wire == value }
    }
}

/**
 * 一次 Sheet 打开的描述（单实例：新 spec 直接替换旧的，与 js 的 `state.sheet = sheet` 同形）。
 * 相等性用于宿主短路——同值 spec 不触发重开（[SoforgeSheetHolder.open]）。
 */
data class SheetSpec(
    val type: SheetType,
    val id: String? = null,
    val focus: String? = null
) {
    companion object {
        /* ---- 6 枚带主体的型 ---- */
        fun approval(approvalId: String) = SheetSpec(SheetType.Approval, approvalId)
        fun modify(approvalId: String) = SheetSpec(SheetType.Modify, approvalId)
        fun artifact(artifactId: String) = SheetSpec(SheetType.Artifact, artifactId)
        fun preset(presetId: String) = SheetSpec(SheetType.Preset, presetId)
        fun pause(runId: String) = SheetSpec(SheetType.Pause, runId)
        fun runInfo(runId: String) = SheetSpec(SheetType.RunInfo, runId)

        /* ---- 6 枚无主体的型 ---- */
        fun account() = SheetSpec(SheetType.Account)
        fun policy() = SheetSpec(SheetType.Policy)
        fun workspace() = SheetSpec(SheetType.Workspace)
        fun reset() = SheetSpec(SheetType.Reset)
        fun about() = SheetSpec(SheetType.About)

        /** 环境面板：[focusEnvId] 非空时定位并高亮那一枚（js 的 `{ type:'env', focus }`）。 */
        fun env(focusEnvId: EnvId? = null) = SheetSpec(SheetType.Env, focus = focusEnvId?.wire)
    }
}

/**
 * Sheet 的持有者（宿主级单实例）。可见性与内容**同源**：`current != null` 即「有 Sheet」——
 * 因此 `SoforgeUiState` 里不再留 `sheetVisible` 镜像位（两处真相会串台）。
 *
 * Toast 让位（`styles-pages.css:8` 的 `has-sheet`）由宿主用**同一个 StateFlow 的当前值**现算：
 * `ToastHost(raised = sheetSpec != null)`（见 `MainActivity.SoforgeRoot`）。
 * 注意不要写成 `sheets.isOpen`：那是非组合入口的读数，状态翻转不会触发重组，
 * Toast 只会上移不会回位。[isOpen] 只留给 `SoforgeNav.goBack` 这类命令式调用点用。
 */
class SoforgeSheetHolder(initial: SheetSpec? = null) {

    private val backing = MutableStateFlow(initial)

    val state: StateFlow<SheetSpec?> = backing.asStateFlow()

    val current: SheetSpec? get() = backing.value

    val isOpen: Boolean get() = backing.value != null

    /** `openSheet`（js/core.js:337-345）：替换单实例。 */
    fun open(spec: SheetSpec) {
        if (backing.value != spec) backing.value = spec
    }

    /** `closeSheet`（js/core.js:346-349）：清空；屏内输入态随各屏自己销毁。 */
    fun close() {
        if (backing.value != null) backing.value = null
    }
}
