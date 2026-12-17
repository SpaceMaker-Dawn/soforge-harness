package com.soforge.mobile.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavController
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.soforge.mobile.R
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder

/**
 * 9 屏注册表（§6.1 行 652 / §10 判据 5）。
 *
 * **A 组只落「壳」：每枚路由渲染占位屏**，B 组的屏落地时替换 `composable { … }` 里的那一行调用
 * （路由名、参数表、返回栈语义都不动）。按 §6.1 的规则，这个文件是共享文件——
 * 替换由 Leader 指定的那一棒单点改，各屏棒只新增自己包内文件。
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
 * @param navController 由 `rememberNavController()` 缺省给出；`MainActivity` 需要在外面持有它时
 *   自己传入（返回键的 `SoforgeNav.goBack` 要用）。
 *   屏的依赖（`repository` / `SoforgeUiStateHolder` / `SoforgeSheetHolder`）由换入真屏那一棒
 *   在各自的 `composable { … }` 里逐个传（§6.2 各单元自定屏的构造参数）；
 *   导航动作用 [SoforgeNav]，它需要 `controller` + [SoforgeSheetHolder]。
 */
@Composable
fun SoforgeNavHost(
    modifier: Modifier = Modifier,
    navController: NavHostController = rememberNavController()
) {
    NavHost(
        navController = navController,
        startDestination = Routes.HOME,
        modifier = modifier
    ) {
        Routes.PLAIN.forEach { route ->
            composable(route) { ShellPlaceholder(route) }
        }
        composable(route = Routes.CREATE_PATTERN, arguments = Routes.createArguments) { entry ->
            // 参数已解析：发起页据此构造 CreateDraft（§4.4 的 makeDraft 规则归 feature/create）
            ShellPlaceholder(Routes.CREATE, entry.stringArg(Routes.ARG_PRESET_ID))
        }
        composable(route = Routes.RUN_PATTERN, arguments = Routes.runArguments) { entry ->
            ShellPlaceholder(Routes.RUN, entry.stringArg(Routes.ARG_RUN_ID), entry.stringArg(Routes.ARG_FOCUS))
        }
    }
}

private fun NavBackStackEntry.stringArg(key: String): String? = arguments?.getString(key)

/**
 * 占位屏：只证明「路由已注册 + 参数可达」，不做任何版式（§6.1「有壳无肉」）。
 * 沿用 `EmptyState` 而不裸写 Text——它本身是 A 组交付件，顺带证明组件在 NavHost 内可用。
 */
@Composable
private fun ShellPlaceholder(route: String, arg: String? = null, arg2: String? = null) {
    Box(
        modifier = Modifier.fillMaxSize().padding(18.dp),
        contentAlignment = Alignment.Center
    ) {
        val detail = listOfNotNull(arg, arg2).joinToString(" · ")
        EmptyState(
            icon = "info",
            title = route,
            text = stringResource(R.string.shell_placeholder_body, route) + if (detail.isEmpty()) "" else "\n" + detail
        )
    }
}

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
