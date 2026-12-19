package com.soforge.mobile

import android.app.Application
import com.soforge.mobile.core.data.DemoRepository
import com.soforge.mobile.core.data.SettingsStore
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.longtask.PhoneWorkspaceStore
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob

/**
 * 手写 DI 容器（§2.1「不引 Hilt / KSP」/ §6.1 行 643）。
 *
 * 四枚宿主级单例在这里建一次，经 [MainActivity] 向下传（§6.2：屏自己决定要哪几枚依赖）。
 * `by lazy` 而非 ` onCreate()` 里构造：DataStore 的读盘不该压在 Application 关键路径上，
 * 且 `onCreate` 里抛异常会让进程直接死（`SettingsStore.from` 会读 `resources.configuration`）。
 *
 * · [repository] 对外声明成契约类型 [SoforgeRepository]（§2.7：feature 不得引用 [DemoRepository]
 *   具体类型），换真接口时只改这一行（§4.10 末行）。
 * · [uiState] 只放跨屏 chrome（步骤展开集 + Toast）；**Sheet 不在里面**——见 [sheets] 的说明。
 * · [sheets] 是单实例 Sheet 的持有者（§9 Q-02）：可见性与内容同源（`current != null`）。
 *
 * 生命周期口径（RISK-11 的相关面）：[appScope] 活过 Activity 重建（旋屏不掐断演示计时），
 * 但**不跨进程重启**——骨架无后台服务，进程被杀后回到种子态（`applySeedRuntime` 重新起算）。
 * 注意 `Application.onTerminate()` 在真机不会被调用，故这里不写「取消全部任务」的假清理。
 */
class SoforgeApplication : Application() {

    /**
     * 演示态的作用域：`SupervisorJob` 让单条模拟链失败不连坐其它链
     * （js 侧各 `setTimeout` 天然互不影响，Compose 侧一条协程抛错会取消整个 scope）。
     */
    private val appScope = CoroutineScope(SupervisorJob())

    private val settingsStore: SettingsStore by lazy { SettingsStore.from(this) }

    val repository: SoforgeRepository by lazy { DemoRepository(settingsStore, appScope, PhoneWorkspaceStore(this)) }

    val uiState: SoforgeUiStateHolder by lazy { SoforgeUiStateHolder() }

    val sheets: SoforgeSheetHolder by lazy { SoforgeSheetHolder() }
}
