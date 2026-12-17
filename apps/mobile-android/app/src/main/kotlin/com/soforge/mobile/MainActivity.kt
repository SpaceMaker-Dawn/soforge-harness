package com.soforge.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.rememberNavController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.ToastHost
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHost
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.SoforgeNavHost

/**
 * 唯一 Activity（§2.1 单 Activity + Compose 导航；§6.1 行 643「宿主 + 三套 Host」）。
 *
 * 三套 Host 的叠放次序就是原型的 z 序：NavHost（屏）→ SheetHost（覆盖层）→ ToastHost（最上）。
 * 对应 CSS 的 `.app` / `.backdrop`+`.sheet`（z 160）/ `.toast-root`（z 380）——
 * Compose 里由**声明顺序**决定，不用 `zIndex`。
 *
 * 两条边到边口径（RISK-13）：
 * · `enableEdgeToEdge()` 在 `super.onCreate` **之前**调（官方顺序，之后调会让首帧带一次系统栏底色）。
 * · 这里**不**给根层加状态栏 / 导航条高度：`TopBar` 与 `KairoTabBar` 各自处理自己的
 *   `statusBarsPadding` / `navigationBarsPadding`，根层再补一次就是双份留白。
 *   三键导航与手势导航两形态下的实际留白**待 AS 真机复核**（本环境不可编译）。
 *
 * 状态来源（§2.7：屏不造数据、宿主只接线）：
 * · 主题与动效读 [SoforgeRepository.settings]（`StateFlow`，故首帧就有值、无「先暗后亮」）；
 *   `SoforgeTheme` 因此是**状态驱动**的，切主题只改偏好即可生效（RISK-12）。
 * · Toast 读 [SoforgeUiStateHolder.state]；Sheet 读 [SoforgeSheetHolder.state]。
 *   `ToastHost(raised = …)` 传的是**同一枚 sheetSpec 派生值**而不是 `sheets.isOpen`：
 *   holder 的属性读数为非组合入口，不触发重组，Toast 会让位却不会让回来。
 *
 * 返回键（RISK-10）：根层 [BackHandler] 注册在 Box 的子节点**之前**，
 * 所以 `SoforgeSheetHost` 内部那枚（`enabled = sheet 可见`）优先级更高——
 * 系统返回先关 Sheet，Sheet 不在时才走 [SoforgeNav.goBack] 的「弹栈 → 非 home tab 根回 home」。
 * `goBack` 返回 false 只可能是「已在 home 且栈空」，此时 `finish()`＝系统默认行为
 * （js 在这一档是原地重渲，Android 上会让返回键失效——**刻意的偏差**，已登记在 README）。
 */
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        val container = application as SoforgeApplication

        setContent {
            SoforgeRoot(
                repository = container.repository,
                uiState = container.uiState,
                sheets = container.sheets
            )
        }
    }
}

/**
 * 根组合。单独成函数是为了让 `MainActivity.onCreate` 只做「取依赖 + 起组合」，
 * 也方便后续给骨架加 `@Preview`（Preview 里传假仓库即可，不必起 Activity）。
 */
@Composable
private fun SoforgeRoot(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder
) {
    val settings by repository.settings().collectAsStateWithLifecycle()

    SoforgeTheme(themeMode = settings.theme, motionMode = settings.motion) {
            val navController = rememberNavController()
        val state by uiState.state.collectAsStateWithLifecycle()
        val sheetSpec by sheets.state.collectAsStateWithLifecycle()
        val activity = LocalActivity.current

        BackHandler {
            if (!SoforgeNav.goBack(navController, sheets)) activity?.finish()
        }

        Box(modifier = Modifier.fillMaxSize()) {
            SoforgeNavHost(navController = navController, modifier = Modifier.fillMaxSize())
            SoforgeSheetHost(
                visible = sheetSpec != null,
                spec = sheetSpec,
                onDismiss = sheets::close
            )
            ToastHost(
                spec = state.toast,
                onDismiss = uiState::dismissToast,
                raised = sheetSpec != null
            )
        }
    }
}
