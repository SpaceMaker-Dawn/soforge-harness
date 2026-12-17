package com.soforge.mobile

import android.app.Activity
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.rememberNavController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.ToastHost
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.core.designsystem.theme.LocalSoforgeIsDark
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.feature.sheet.SoforgeSheetBodies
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
 *   三键导航与手势导航两形态下的实际留白**待 AS 真机复核**（本棒只到 APK，见 README §6）。
 * · 系统栏**图标**的明暗不在这条链上：`enableEdgeToEdge()` 只给一次系统态初值，本 App 的显式主题
 *   切换由 [FollowThemeSystemBars] 在主题变化时重设窗口 flag（真机缺陷 V-3）。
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
                sheets = container.sheets,
                onExit = ::finish
            )
        }
    }
}

/**
 * 根组合。单独成函数是为了让 `MainActivity.onCreate` 只做「取依赖 + 起组合」，
 * 也方便后续给骨架加 `@Preview`（Preview 里传假仓库即可，不必起 Activity）。
 *
 * D 组接线补的两处（§6.1 行 643「宿主只接线」）：
 * · [SoforgeNavHost] 补传三个依赖 → 9 枚路由渲染 B 组真屏；
 * · [SoforgeSheetHost] 补传 `body` → 12 型 Sheet 走 `SoforgeSheetBodies` 的 `when(spec.type)`
 *   分派（该文件是本棒新增，宿主文件本身不动）。
 * 叠放次序与 `ToastHost(raised = …)` 的现算口径未动（sheetSpec 派生值，不是 `sheets.isOpen`）。
 *
 * @param onExit 返回键在「Sheet 不可见 + 栈空 + 已在 home 根」那一档的出口＝ `Activity::finish`。
 *   这里**不取 CompositionLocal**：`LocalActivity` 在本工程 pin 的
 *   `androidx.activity:activity-compose:1.9.3` 里不存在（实测该 AAR 的 `classes.jar` 只有
 *   `LocalActivityResultRegistryOwner` / `LocalFullyDrawnReporterOwner` /
 *   `LocalOnBackPressedDispatcherOwner`，`LocalActivityKt` 是更高版本才加的），
 *   接线前本函数里的 `val activity = LocalActivity.current` 在 HEAD 上是**未解析引用**
 *   （该符号既无 import、也不在 pin 的依赖里）。
 *   改为由 `onCreate` 直接把 `::finish` 传进来，既补上这个编译断点，也让 Preview 里可以传空实现。
 */
@Composable
private fun SoforgeRoot(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    onExit: () -> Unit
) {
    val settings by repository.settings().collectAsStateWithLifecycle()

    SoforgeTheme(themeMode = settings.theme, motionMode = settings.motion) {
            FollowThemeSystemBars()
            val navController = rememberNavController()
        val state by uiState.state.collectAsStateWithLifecycle()
        val sheetSpec by sheets.state.collectAsStateWithLifecycle()

        BackHandler {
            if (!SoforgeNav.goBack(navController, sheets)) onExit()
        }

        Box(modifier = Modifier.fillMaxSize()) {
            SoforgeNavHost(
                repository = repository,
                uiState = uiState,
                sheets = sheets,
                navController = navController,
                modifier = Modifier.fillMaxSize()
            )
            SoforgeSheetHost(
                visible = sheetSpec != null,
                spec = sheetSpec,
                onDismiss = sheets::close,
                body = { spec ->
                    SoforgeSheetBodies(
                        spec = spec,
                        repository = repository,
                        uiState = uiState,
                        sheets = sheets,
                        navController = navController
                    )
                }
            )
            ToastHost(
                spec = state.toast,
                onDismiss = uiState::dismissToast,
                raised = sheetSpec != null
            )
        }
    }
}

/**
 * 状态栏 / 导航栏**图标**的明暗跟随应用内当前主题（真机缺陷 V-3）。
 *
 * · 为什么 [enableEdgeToEdge] 不够：它只在 `onCreate` 按**当时系统**夜间态设一次窗口
 *   `isAppearanceLight*` 初值；而本 App 的 Dark / Light 是**显式二态偏好**（§5.3，`settings.theme`），
 *   用户在设置页翻主题不会回头改窗口 flag，XML 侧的 `windowLightStatusBar`（`res/values/themes.xml`
 *   与 `res/values-night/themes.xml`）同样只跟系统、且只影响冷启动那一帧 ⇒ 暗色下状态栏图标仍是深色而不可见。
 * · 因此在主题变化时重设：亮色主题 → 图标取深色（`isAppearanceLight* = true`），暗色 → `false`。
 *   读 [LocalSoforgeIsDark] 而不是 `isSystemInDarkTheme()`——判据必须与画面实际用的那套 token 同源。
 * · 对比度 scrim 只补导航栏一枚（API 29+）：本项目 `statusBarColor` / `navigationBarColor` 都是透明，
 *   若不关 `isNavigationBarContrastEnforced`，系统会在透明栏后糊一条灰带；状态栏那枚由
 *   `enableEdgeToEdge()` 无条件关掉，重复写只会带 API 35 的弃用告警（逐条依据见函数内注释）。
 *   API 26~28 无该属性，跳过（无 scrim 行为）。
 * · 用 [LaunchedEffect] 而非 `SideEffect`：这里是窗口写、不在绘制帧内跑，主题翻一次执行一次。
 */
@Composable
private fun FollowThemeSystemBars() {
    val context = LocalContext.current
    val view = LocalView.current
    val dark = LocalSoforgeIsDark.current
    LaunchedEffect(dark) {
        val window = (context as? Activity)?.window ?: return@LaunchedEffect
        val controller = WindowCompat.getInsetsController(window, view)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
        // 只补导航栏这一枚：`enableEdgeToEdge()` 内部的 `EdgeToEdgeApi29.setUp` 对
        // `setStatusBarContrastEnforced(false)` 是**无条件**调用（实测 bytecode `iconst_0`），
        // 再写一遍既无效又会吃 API 35 的弃用告警；而 `setNavigationBarContrastEnforced` 传的是
        // `SystemBarStyle.nightMode == 0`——默认 `auto()` 档下它是 **true**，于是透明导航栏后面会蒙
        // 一层系统 scrim，这里必须自己关掉（API 29+ 才有该属性，26~28 无此行为，跳过）。
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
    }
}
