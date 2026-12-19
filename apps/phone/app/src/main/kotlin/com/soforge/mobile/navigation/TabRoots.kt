package com.soforge.mobile.navigation

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.soforge.mobile.R
import com.soforge.mobile.core.designsystem.component.KairoTabBar
import com.soforge.mobile.core.designsystem.component.TabItemSpec

/**
 * 4 枚 tab 根（§2.6 的 `TabRoots.kt`；蓝本 `js/screens.js:20-30` 的 `tabbar(active)`）。
 *
 * 实测口径三条：
 * · **只有这 4 屏带底部导航**（`tabbar(...)` 的调用点是 `js/screens.js:161/210/341/451`），
 *   其余 5 屏（presets / create / run / notifications / inbox）不渲染 tab 栏。
 * · 栏内顺序是 `home, tasks, [新建 FAB], artifacts, settings` —— 中央那颗**不是** tab，
 *   是 `open-create` + `data-preset="blank"` 的发起按钮（`js/screens.js:25`），
 *   故 [SoforgeTabBar] 的 `onCreate` 与 `onSelect` 是两个出口；FAB 的位置由
 *   [KairoTabBar] 内部固定在第 3 格（§3.6 实测 `.tab-fab-wrap` 在两个 `.tab-item` 之间）。
 * · `id` 与 [Routes] 的 tab 根字符串**同值**：`data-tab` 直接喂 `K.setTab(id)`，
 *   所以这里不另造标识。
 *
 * 标签是 chrome → `@StringRes`（§7 RISK-03）；图标名走 `SoforgeIcons` 的字符串注册表。
 * 前三枚（`home` / `tasks` / `box`）逐字对齐 `js/screens.js:23-27` 的 `ic(...)`。第 4 枚自 2026-12-18
 * UI 重构批起改用**已在册**的人形件 `user`（`res/drawable/ic_user.xml`，与 `ic_sliders.xml` 同容器形制：
 * 24dp / viewport 24 / 描边 1.8 / round cap），标签同步换 [R.string.tab_mine]——不新增 drawable、
 * 不另立图标体系，页面内容仍是设置页（[Routes.SETTINGS] 与枚举名 [Settings] 都不动，README §5 行 19）。
 * `SoforgeIcons.TAB_ICONS` 那条 `"settings" to "sliders"` 是原型镜像表（本批现扫无读点），
 * 按「镜像逐字」口径保留原值，**不**代表运行时取用。
 */
enum class TabRoot(
    /** 路由名，同时是 `data-tab` / `activeId` 的取值。 */
    val route: String,
    /** 图标名（`SoforgeIcons` 注册表键）。 */
    val icon: String,
    @StringRes val labelRes: Int
) {
    Home(Routes.HOME, "home", R.string.tab_home),
    Tasks(Routes.TASKS, "tasks", R.string.tab_tasks),
    Artifacts(Routes.ARTIFACTS, "box", R.string.tab_artifacts),
    // 标签 / 图标已换成「我的」+ 人形件；屏内容与路由仍是设置页（见文件头第四枚的口径）
    Settings(Routes.SETTINGS, "user", R.string.tab_mine);

    companion object {
        /** 栏内顺序（`js/screens.js:23-27`）。 */
        val ORDER: List<TabRoot> = listOf(Home, Tasks, Artifacts, Settings)

        /** 按路由名取 tab 根；非 tab 屏返回 null（运行页 / 发起页等）。 */
        fun of(route: String?): TabRoot? = ORDER.firstOrNull { it.route == route }
    }
}

/**
 * 外壳的 tab 栏装配：把 [TabRoot] 翻成 [TabItemSpec]（标签在此解析成字符串）。
 *
 * 各屏经 `AppScaffold(tabBar = { ... })` 复用本函数，**不**自己重排 4 枚或改图标；
 * [onSelect] 交给 `SoforgeNav.setTab`（切 tab 清返回栈，§5.4 / js `setTab`），
 * [onCreate] 交给 `SoforgeNav.openCreate(blank)`。
 */
@Composable
fun SoforgeTabBar(
    active: TabRoot?,
    onSelect: (TabRoot) -> Unit,
    onCreate: () -> Unit,
    modifier: Modifier = Modifier
) {
    val navLabel = stringResource(R.string.nav_aria)
    KairoTabBar(
        tabs = TabRoot.ORDER.map { TabItemSpec(it.route, stringResource(it.labelRes), it.icon) },
        activeId = active?.route,
        onSelect = { id -> TabRoot.of(id)?.let(onSelect) },
        createLabel = stringResource(R.string.tab_create),
        onCreate = onCreate,
        createDescription = stringResource(R.string.tab_create_aria),
        // js 的 <nav aria-label="主导航">：容器加描述、**不** clearAndSetSemantics（否则会吞掉子项）
        modifier = modifier.semantics { contentDescription = navLabel }
    )
}
