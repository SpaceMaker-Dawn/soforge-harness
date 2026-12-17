package com.soforge.mobile.navigation

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.artifacts.ArtifactsScreen
import com.soforge.mobile.feature.create.CreateScreen
import com.soforge.mobile.feature.home.HomeScreen
import com.soforge.mobile.feature.inbox.InboxScreen
import com.soforge.mobile.feature.notifications.NotificationsScreen
import com.soforge.mobile.feature.presets.PresetsScreen
import com.soforge.mobile.feature.run.RunScreen
import com.soforge.mobile.feature.settings.SettingsScreen
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.tasks.TasksScreen

/**
 * 9 屏注册表（§6.1 行 652 / §10 判据 5）。
 *
 * **D 组接线事实**：9 枚路由已全部换成 B 组真屏，依赖逐屏传 [repository] / [uiState] / [sheets]
 * 与外层传入的 `navController`（§2.7「屏不造数据、宿主只接线」）。注册数与 [Routes.ALL] 相等
 * ＝ 7 枚无参路由（[Routes.PLAIN]）+ `CREATE_PATTERN` + `RUN_PATTERN`。
 * A 组的 `ShellPlaceholder` **已随接线删除**：9 枚路由都落真屏后它没有残留调用点
 * （Sheet 侧的占位体在 `SoforgeSheetHost` 的 `body` 缺省值里，本棒改为传 `SoforgeSheetBodies`）。
 * 路由名、参数表、返回栈语义与 A 组逐字不变；`SoforgeNav` 六个动作的语义也未动。
 *
 * 落码口径三条（现读 9 屏签名，非按规格行数）：
 * · 7 枚无参屏签名同为 `(repository, uiState, sheets, navController, modifier)`——
 *   **没有** `glow` / `showTabBar` 类形参：外壳与 tab 栏是屏自己经
 *   `AppScaffold(tabBar = { SoforgeTabBar(active = TabRoot.X, …) })` 装的，故 NavHost 不参与；
 * · `CREATE_PATTERN` 的 `presetId`、`RUN_PATTERN` 的 `runId` / `focus` 用 `entry.stringArg(…)`
 *   解析后传给屏（屏侧形参都是 `String?`，缺省 `null`，故参数缺失不崩、由屏自己的空态分支处理）；
 * · `uiState` 传给屏的是 **holder**（`SoforgeUiStateHolder`），而 12 型 Sheet 收的是
 *   `SoforgeUiState` 快照——两条口的类型不同，分派层的落差登记在 `SoforgeSheetBodies`。
 *
 * 与原型对账的三条语义（都在 [SoforgeNav] 里，屏侧不各写一份）：
 * · `navigate` / `setTab` **都先关 Sheet**（`js/core.js:317` / `:325`）→ [SoforgeNav.push] /
 *   [SoforgeNav.setTab] 第一步都是 `closeSheet`。
 * · `setTab` 清空历史（`js/core.js:326`）→ `popUpTo(startDest) { inclusive = true }` +
 *   `launchSingleTop`（用 [findStartDestination] 而不是 `graph.id`：后者在 pop 自身时会把
 *   NavHost 掏空，切 tab 后返回栈为空＝系统直接退出，与 js 的 `history = []` 不等价）。
 * · 路由变化滚动到顶（`render({ routeChanged: true, scroll: 'top' })`）→ 新目的地的
 *   `LazyListState` 天然从 0 起；屏内是 `ScrollState` 的场合由屏侧自己接
 *   （§3.1 的「屏不卸载」只作用在 Sheet 上，路由切换本来就要重建）。
 *
 * @param repository 屏的数据入口（`SoforgeRepository` 接口，§4.9）；宿主只注入，不在此取数。
 * @param uiState `SoforgeUiStateHolder`——屏要的是**持有者**（屏内自己 `collect` 且要回写
 *   `toggleStep` / `showToast`），不是快照。
 * @param sheets `SoforgeSheetHolder`，屏内 12 型的开层口与 [SoforgeNav] 的「进路由先关 Sheet」共用。
 * @param navController 由 `rememberNavController()` 缺省给出；`MainActivity` 在外面持有它并传入
 *   （根层返回键的 [SoforgeNav.goBack] 要用同一个 controller）。
 */
@Composable
fun SoforgeNavHost(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController = rememberNavController(),
    modifier: Modifier = Modifier
) {
    NavHost(
        navController = navController,
        startDestination = Routes.HOME,
        modifier = modifier
    ) {
        composable(route = Routes.HOME) {
            HomeScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.TASKS) {
            TasksScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.PRESETS) {
            PresetsScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.ARTIFACTS) {
            ArtifactsScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.SETTINGS) {
            SettingsScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.NOTIFICATIONS) {
            NotificationsScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.INBOX) {
            InboxScreen(repository, uiState, sheets, navController)
        }
        composable(route = Routes.CREATE_PATTERN, arguments = Routes.createArguments) { entry ->
            // 参数已解析：发起页据此构造 CreateDraft（§4.4 的 makeDraft 规则在 feature/create 内）
            CreateScreen(
                repository = repository,
                uiState = uiState,
                sheets = sheets,
                navController = navController,
                presetId = entry.stringArg(Routes.ARG_PRESET_ID)
            )
        }
        composable(route = Routes.RUN_PATTERN, arguments = Routes.runArguments) { entry ->
            // focus 是可选查询参数（js 的一次性 route.focus），缺省 null → 屏侧不做深链定位
            RunScreen(
                repository = repository,
                uiState = uiState,
                sheets = sheets,
                navController = navController,
                runId = entry.stringArg(Routes.ARG_RUN_ID),
                focusStepId = entry.stringArg(Routes.ARG_FOCUS)
            )
        }
    }
}

private fun NavBackStackEntry.stringArg(key: String): String? = arguments?.getString(key)

/**
 * 导航动作（对应 js 的 `navigate` / `setTab` / `goBack`，`js/core.js:316-335`）。
 * 全部收在 `navigation` 包：feature 只调方法，不自己拼 `navigate { }` 的栈语义。
 * 每个动作的第一步都是 `sheets.close()`——这就是 §6.1 行 652 要求的「进路由先关 Sheet」，
 * 也是 RISK-10 返回语义的前半段（后半段在
 * [com.soforge.mobile.feature.sheet.SoforgeSheetHost] 的 `BackHandler`）。
 */
object SoforgeNav {

    /** js 的 `navigate(name, params)`：关 Sheet → 推栈（history 保留）。 */
    fun push(controller: NavController, sheets: SoforgeSheetHolder, route: String) {
        sheets.close()
        controller.navigate(route)
    }

    /**
     * js 的 `setTab(name)`：关 Sheet → **清历史** → 落该 tab 根。
     * `saveState` / `restoreState` 不开：js 的 tab 切换是重建屏（`render({scroll:'top'})`），
     * 保留滚动位置反而与蓝本不一致。
     */
    fun setTab(controller: NavController, sheets: SoforgeSheetHolder, tab: TabRoot) {
        sheets.close()
        val start = controller.graph.findStartDestination().id
        controller.navigate(tab.route) {
            popUpTo(start) { inclusive = true }
            launchSingleTop = true
        }
    }

    /** `openRun`（js/core.js:373-378）：已在该运行页时 js 只关 Sheet，不重复推栈。 */
    fun openRun(
        controller: NavController,
        sheets: SoforgeSheetHolder,
        runId: String,
        focusStepId: String? = null
    ) {
        val onSameRun = controller.currentDestination?.route == Routes.RUN_PATTERN &&
            controller.currentBackStackEntry?.arguments?.getString(Routes.ARG_RUN_ID) == runId
        if (onSameRun) {
            sheets.close()
            return
        }
        push(controller, sheets, Routes.run(runId, focusStepId))
    }

    /** `openCreate(key)` + 路由带参（见 [Routes] 顶注的第一处差异）。 */
    fun openCreate(
        controller: NavController,
        sheets: SoforgeSheetHolder,
        presetId: String = CreateDraft.BLANK_PRESET_ID
    ) = push(controller, sheets, Routes.create(presetId))

    /**
     * `goBack`（js/core.js:330-335）三档：Sheet 可见 → **只关 Sheet**；栈里有 → 弹；
     * 栈空且在非 home 的 tab 根 → js 落 home。
     *
     * ⚠ 与 js 的一处分歧（**刻意的**）：js 在 home 且历史为空时 `goBack()` 等于原地重渲，
     * Android 上那会让返回键在首页失效。故此处返回 false 交系统处理（首页按返回＝退出应用），
     * 已登记在 README 的已知偏差。
     *
     * @return true 表示这次返回已被消费（调用方的 `BackHandler` 据此短路）
     */
    fun goBack(controller: NavController, sheets: SoforgeSheetHolder): Boolean {
        if (sheets.isOpen) {
            sheets.close()
            return true
        }
        if (controller.popBackStack()) return true
        val root = TabRoot.of(controller.currentDestination?.route)
        if (root != null && root != TabRoot.Home) {
            setTab(controller, sheets, TabRoot.Home)
            return true
        }
        return false
    }
}
