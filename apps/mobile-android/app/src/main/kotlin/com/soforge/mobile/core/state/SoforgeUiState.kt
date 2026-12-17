package com.soforge.mobile.core.state

import com.soforge.mobile.core.data.seed.RunSeed
import com.soforge.mobile.core.designsystem.component.ToastSpec
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * 跨屏 chrome 态（§2.6 的 `SoforgeUiState.kt`；§2.7 的「feature 只读 UiState」）。
 *
 * 只放**跨屏共享且不属于业务数据**的两项，逐项对到 js 的 `state` 字段：
 * · [expandedStepIds] ↔ 步骤对象上的 `step.open`（js/flows2.js:411-418 的 `toggleStep`）。
 *   §8 D-11 裁定把展开态**移出** [com.soforge.mobile.core.model.RunStep] 数据模型，落在这里；
 *   步骤 id 全局唯一（种子如 `nc-4`，运行期 `${run.id}-s${seq}`），故用扁平集合即可。
 *   初值取 `RunSeed.DEFAULT_EXPANDED_STEP_IDS`（对应 js 种子里那些 `open: true` 的步骤）。
 * · [toast] ↔ `state.toast`（js/core.js:38）。文案是 chrome，故用 [ToastSpec]（`@StringRes`），
 *   不是裸串（§7 RISK-03）。
 *
 * 刻意**不放**在这里的（各有归属，别在这一处再加字段）：
 * · **Sheet**（`state.sheet` / `state.sheetDraft`）：由
 *   [com.soforge.mobile.feature.sheet.SoforgeSheetHolder] 单点持有（Q-02 的「单实例覆盖层」）。
 *   这里不留 `sheetVisible` 镜像位——两处真相会串台；Toast 让位所需的「有没有 Sheet」
 *   由宿主订阅 holder 的 `StateFlow` 现算（订阅的是值本身，不是 `isOpen` 那枚非组合读数）。
 * · `taskFilter` / `artifactFilter` / `inboxFilter` / `presetGroup` / `presetQuery` /
 *   `createDraft` / `drafts` / `ui.envTest` / `ui.createError` / `ui.animatedSteps` / `ui.newCount`
 *   ——都是**单屏内**的输入或筛选态，归各屏自己的持有者；`ui.seq` 已落进
 *   [com.soforge.mobile.core.data.DemoRepository]（它是数据 id 的组成部分，不是 UI 态）；
 *   js 的 `state.route.focus`（深链定位步骤，§9 Q-12 取「做」）走**导航参数**
 *   `run/{runId}?focus={stepId}`（见 `navigation/Routes.kt`），不进本层——它随路由一次性到达，
 *   落在这里会和返回栈各存一份真相。
 */
data class SoforgeUiState(
    val expandedStepIds: Set<String> = emptySet(),
    val toast: ToastSpec? = null
) {
    companion object {
        /** 首屏态：按种子的默认展开集起（js 种子里标了 `open: true` 的 7 枚步骤）。 */
        fun boot(): SoforgeUiState = SoforgeUiState(expandedStepIds = RunSeed.DEFAULT_EXPANDED_STEP_IDS.toSet())
    }
}

/**
 * [SoforgeUiState] 的持有者（宿主级单实例，`MainActivity` 建一次，向下传）。
 *
 * js 侧是「改 `state` 对象 + 全量 `render()`」（js/core.js:261），Compose 侧换成
 * `StateFlow` + 定向重组，因此这里**只写不读**：读点一律订阅 [state]。
 * 单值覆盖语义与 js 一致：新 Toast 直接替换旧 Toast（不做队列），同一条重复触发由
 * [com.soforge.mobile.core.designsystem.component.ToastHost] 的 `key(spec)` 重播入场动画。
 */
class SoforgeUiStateHolder(initial: SoforgeUiState = SoforgeUiState.boot()) {

    private val backing = MutableStateFlow(initial)

    /** 订阅面（feature / MainActivity 只读这一枚）。 */
    val state: StateFlow<SoforgeUiState> = backing.asStateFlow()

    /** 供非组合上下文判重（如重复触发同一条 Toast 时要换实例，[key] 才认得出新的）。 */
    val current: SoforgeUiState get() = backing.value

    fun showToast(spec: ToastSpec) {
        backing.value = backing.value.copy(toast = spec)
    }

    fun dismissToast() {
        if (backing.value.toast != null) backing.value = backing.value.copy(toast = null)
    }

    /** `toggleStep`（js/flows2.js:411-418）：存在性校验由屏侧在渲染时自然完成，这里只管翻转集合。
     *  js 没有「强制展开」的第二条路径（深链定位只滚动、不改 `open`，js/core.js:301-309），故不预设。 */
    fun toggleStep(stepId: String) {
        val set = backing.value.expandedStepIds
        backing.value = backing.value.copy(
            expandedStepIds = if (stepId in set) set - stepId else set + stepId
        )
    }
}
