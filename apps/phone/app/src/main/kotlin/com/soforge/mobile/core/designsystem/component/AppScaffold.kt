package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * 外壳版式（§6.1 的 `AppScaffold`：顶栏 + TabBar + `.scroll-root` 容器）。
 *
 * 三条与本任务裁定相关的口径：
 *
 * 1. **不移植假设备壳**：`index.html` 里的 `.statusbar`（假 iOS 状态栏，styles.css:319）、
 *    `.home-indicator`（styles.css:477-480，126×5 胶囊、`--text` 85% 不透明度）与 `.app` 机身框
 *    属于原型「在浏览器里画一台手机」的产物 → **不移植**（§2.5 / RISK-13：Android 用真 `WindowInsets`）。
 *    因此这里不用 `Material3 Scaffold`，而是照 CSS 的 `.screen`  flex 列自己拼（见 [AppScaffold]）。
 * 2. **inset 归属组件自己**：[TopBar] / [HomeTopBar] 各带 `statusBarsPadding()`，
 *    [KairoTabBar] 带 `navigationBarsPadding()`（背景延伸到底、内容上移）。
 *    壳侧不再叠一层，否则双份内边距——这也是把顶栏做成组件而非 `AppScaffold` 参数的原因。
 * 3. **滚动留给屏**：CSS 的 `.scroll-root` 自带 `overflow-y: auto`，但 Compose 侧若由壳统一
 *    `verticalScroll`，列表屏（LazyColumn 自带滚动）会变成嵌套滚动直接崩掉。
 *    因此壳只落 padding 与 `weight(1f)`，需要整屏滚动的屏用 [ScrollRoot] 包一层。
 */

/** `.topbar` 的度量（styles.css:483-496）——自定义顶栏的屏（运行页用 `.run-title-wrap`）按同值取。 */
object TopBarMetrics {
    /** CSS `min-height: 52px`。 */
    val minHeight: Dp = 52.dp

    /** CSS `padding: 2px 14px 8px`。 */
    val startEnd: Dp = 14.dp
    val top: Dp = 2.dp
    val bottom: Dp = 8.dp

    /** CSS `gap: 8px`。 */
    val gap: Dp = 8.dp

    /** `.topbar-spacer { width: 40px }`——与 `.back-btn` / `.icon-btn` 的 40 同值，用于居中态配平。 */
    val spacer: Dp = 40.dp
}

/**
 * `.topbar` + `.topbar-title`（styles.css:483-496）。
 *
 * · 标题 `h1` 14.5px / 19 / 600 / -0.01em，`p` 9.5px mono / `--text-3`，两者都
 *   `white-space: nowrap; text-overflow: ellipsis` → `maxLines = 1` + [TextOverflow.Ellipsis]。
 * · 默认左对齐（原型四处用法全是 `.topbar-title.left`，`padding-left: 2px`）；
 *   [titleStart] = false 即 CSS 的居中态。
 * · [trailing] 缺省且 [leading] 存在时补 `.topbar-spacer`（40dp），照 screens.js:251-253 的写法。
 * · 顶栏自身吃状态栏 inset（见文件头口径 2）。
 */
@Composable
fun TopBar(
    title: String,
    modifier: Modifier = Modifier,
    sub: String? = null,
    titleStart: Boolean = true,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Row(
        modifier = modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(
                start = TopBarMetrics.startEnd,
                end = TopBarMetrics.startEnd,
                top = TopBarMetrics.top,
                bottom = TopBarMetrics.bottom
            ),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(TopBarMetrics.gap)
    ) {
        if (leading != null) leading()
        Column(
            modifier = Modifier
                .weight(1f)
                .then(if (titleStart) Modifier.padding(start = 2.dp) else Modifier)
        ) {
            Text(
                text = title,
                color = colors.text,
                style = type.topbarTitle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                textAlign = if (titleStart) TextAlign.Start else TextAlign.Center
            )
            if (sub != null) {
                Text(
                    text = sub,
                    color = colors.text3,
                    style = type.topbarSub,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = if (titleStart) TextAlign.Start else TextAlign.Center,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
        }
        if (trailing != null) trailing() else if (leading != null) {
            Box(Modifier.width(TopBarMetrics.spacer))
        }
    }
}

/** `.home-top` 的度量（styles-home.css:4-24）。 */
private object HomeTopMetrics {
    val padding = PaddingValues(
        start = 18.dp, end = 18.dp, top = 4.dp, bottom = 10.dp
    )
    val lockupGap = 7.dp
    val actionsGap = 7.dp
    val rowGap = 8.dp
    val mark = 30.dp
    val markIcon = 19.dp
}

/**
 * `.home-top`：品牌锁定区（`.brand-mark` + `.brand-name`）+ 右侧动作组（styles-home.css:4-30）。
 *
 * · `justify-content: space-between` → 左右两组，中间不留 weight 槽；[middle] 是**品牌组内**的槽，
 *   原型往里塞端切换 `mini-seg`（screens.js:126-129），故 gap 7dp 与 mark/name 同排。
 * · `.brand-mark` 30×30 / r10 / `--lime` 底 + `--lime-ink` 图标 19，CSS 另有
 *   `box-shadow: inset 0 1px 0 rgba(255,255,255,.32)` 的内高光——按 RISK-07 不移植（观感差已登记）。
 * · `.brand-name` 21px / 700 / -0.04em / `line-height: 1` + `padding-bottom: 2px`。
 * · 右侧动作组由调用方给（原型是 `.icon-btn` 通知 + `.avatar-btn` 头像，都已在 [IconBtn] 落档）。
 */
@Composable
fun HomeTopBar(
    brandName: String,
    actions: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    brandIcon: String = "mark",
    middle: (@Composable () -> Unit)? = null
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography

    Row(
        modifier = modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(HomeTopMetrics.padding),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(HomeTopMetrics.rowGap)
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HomeTopMetrics.lockupGap)
        ) {
            Box(
                modifier = Modifier
                    .size(HomeTopMetrics.mark)
                    .clip(shapes.brandMark)
                    .background(colors.lime, shapes.brandMark),
                contentAlignment = Alignment.Center
            ) {
                SoforgeIcon(name = brandIcon, size = HomeTopMetrics.markIcon, tint = colors.limeInk)
            }
            Text(
                text = brandName,
                color = colors.text,
                style = type.brandName,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(bottom = 2.dp)
            )
            if (middle != null) middle()
        }
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(HomeTopMetrics.actionsGap)
        ) { actions() }
    }
}

/** 底部导航的一条（原型 `.tab-item`，`id` 与 `Routes` 的 tab 根一致）。 */
data class TabItemSpec(
    val id: String,
    val label: String,
    val icon: String
)

/** `.tabbar` 的度量（styles.css:450-476）。 */
private object TabBarMetrics {
    val height = 76.dp
    val padding = PaddingValues(
        start = 8.dp, end = 8.dp, top = 8.dp, bottom = 0.dp
    )
    val itemHeight = 48.dp
    val icon = 21.dp
    val fab = 48.dp
    val fabIcon = 24.dp

    /**
     * FAB 的上探量，取「方块底边 = tab 标签底边」反解，**不再沿用**原型 `.tab-fab { margin-top: -14px }`：
     * 那 -14px 是给「方块 + 下方标签」整列让位的，标签已退场（见 [CreateFab] 头注），照抄会把方块抬得过高。
     * [TabItem] 的内容列在 `itemHeight` 盒内居中，列高 = icon 21 + itemGap 4 + `tabLabel` 行盒 12 = 37dp，
     * 故列底留白 slack = (48 − 37) / 2 = 5.5dp；方块底 = fabRise + fab、标签底 = itemHeight − slack，
     * 令二者相等 ⇒ fabRise = −slack。真机 1280×2800@560dpi 复测见 README。
     */
    val fabRise = (-5.5).dp
    val itemGap = 4.dp
}

/**
 * `.tabbar`：5 等分列，第 3 列是新建 FAB（styles.css:450-476，用法 js/screens.js:20-29）。
 *
 * · 容器 `height: 76px` / `grid-template-columns: repeat(5, 1fr)` / `padding: 8px 8px 0` /
 *   `--nav-bg` 底 + `border-top: 1px --border`。CSS 的 `backdrop-filter: blur(18px) saturate(1.3)`
 *   不移植（RISK-07），`--nav-bg` 本身带透明度，所以底是「半透明实色」而非模糊。
 * · 用 [Row] + `weight(1f)` 复刻 5 等分（原型固定 5 列，列数即参数长度，故传 4 条 + FAB 恰 5 列）。
 * · `.tab-item` 48dp / r12 / 列向 gap 4 / 图标 21 / 文本 10px 500 0.01em；
 *   未选 `--text-3`、选中 `SoforgeColors.tabActiveText`——**激活态只靠这一档着色表达**。
 *   该档是本包自造档（暗色恰等于 `--accent-text` 的 `#D4F65B`，亮色取 lime 色相压暗到 `#627C0E`），
 *   **不**等同 `--accent-text`：亮色若直接用 `--lime` 只有 1.33:1，过不了 AA 小字的 4.5:1。
 *   原型 CSS 还在选中项底部画一枚 `::after` 4×4 圆点（`bottom: 1px`、`background: currentColor`），
 *   该圆点已按 2026-12-18 用户反馈（「去掉底部 tab bar 激活态的那枚高亮小圆点」）**整块删除**，
 *   连同样只服务它的 `TabBarMetrics.dot` 常量一起退场（现扫全模块该常量除被删的那处外 0 引用）；
 *   这是对本原型的**刻意偏离**，非激活项的图标 / 文字 / 按压缩暗不变。
 * · **`:active` 是 opacity 0.65**（styles.css:466），不是缩放——所以这里用 [rememberPress] 的
 *   布尔态配 `alpha`，与 `.link-btn` 同一处理。
 * · `.tab-fab` 48dp / **r17** / `--lime` 底 + `--lime-ink` 图标 24，
 *   `:active` scale 0.93；`box-shadow` 的外发光与内高光不移植（RISK-07）。
 *   上探量**偏离**原型 `margin-top: -14px`，改按 [TabBarMetrics.fabRise] 的「方块底 = 标签底」取值。
 *   `.tab-fab-label` 9.5px / 600 / `--text-2` **不渲染**，理由见 [CreateFab] 头注。
 * · FAB 恒定在第 3 列（原型次序），故取 `tabs.take(2)` 与 `tabs.drop(2)` 两侧插入。
 *
 * @param createDescription FAB 的无障碍名（原型「发起新任务」）。FAB 没有可见文字，
 *   这是它唯一的名称出口，故必填。
 */
@Composable
fun KairoTabBar(
    tabs: List<TabItemSpec>,
    activeId: String?,
    onSelect: (String) -> Unit,
    createDescription: String,
    onCreate: () -> Unit,
    modifier: Modifier = Modifier,
    createIcon: String = "plus"
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border
    val navBg = colors.navBg

    Column(
        modifier = modifier
            .fillMaxWidth()
            .height(TabBarMetrics.height)
            .drawBehind {
                drawRect(color = navBg)
                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
            }
            .navigationBarsPadding()
            .padding(TabBarMetrics.padding)
    ) {
        Row(verticalAlignment = Alignment.Top) {
            tabs.take(2).forEach { tab ->
                TabItem(
                    tab = tab,
                    active = tab.id == activeId,
                    onSelect = onSelect,
                    modifier = Modifier.weight(1f)
                )
            }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .offset(y = TabBarMetrics.fabRise),
                contentAlignment = Alignment.TopCenter
            ) {
                CreateFab(
                    onClick = onCreate,
                    icon = createIcon,
                    contentDescription = createDescription
                )
            }
            tabs.drop(2).forEach { tab ->
                TabItem(
                    tab = tab,
                    active = tab.id == activeId,
                    onSelect = onSelect,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Composable
private fun TabItem(
    tab: TabItemSpec,
    active: Boolean,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val press = rememberPress(pressedScale = 1f)
    val tint = if (active) colors.tabActiveText else colors.text3
    val shape = shapes.tabItem

    Box(
        modifier = modifier
            .height(TabBarMetrics.itemHeight)
            .alpha(if (press.pressed) 0.65f else 1f)
            .clip(shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = { onSelect(tab.id) }
            ),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(TabBarMetrics.itemGap)
        ) {
            SoforgeIcon(name = tab.icon, size = TabBarMetrics.icon, tint = tint)
            Text(
                text = tab.label,
                color = tint,
                style = type.tabLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * `.tab-fab`：48dp 的 lime 方块 + 24dp 图标。
 *
 * 原型 `.tab-fab-wrap` 下方那行 9.5px 标签**不渲染**：栏体是 `height(76.dp)` 定高、
 * `navigationBarsPadding()` 在其**内**扣，而 FAB 列（48 + 2 + 12sp 行盒）比 tab 项
 * （21 + 4 + 10sp）高，当时的 `fabRise` -14dp 又只挪绘制不挪测量 ⇒ 真机 1280×2800@560dpi
 * 实测标签只剩 3 行着墨（2692..2694）。2026-12-23 用户裁定去掉该文本，连带退场
 * `TabBarMetrics.wrapGap`、`Type.fabLabel` 与 `R.string.tab_create`；外层 wrap 列随之拆除。
 * 外发光阴影（`0 12px 24px -10px rgba(146,186,24,.6)`）与内高光不移植（RISK-07）。
 */
@Composable
private fun CreateFab(
    onClick: () -> Unit,
    icon: String,
    contentDescription: String
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val press = rememberPress(pressedScale = 0.93f)
    val shape = shapes.fab

    Box(
        modifier = press.modifier
            .size(TabBarMetrics.fab)
            .clip(shape)
            .background(colors.lime, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(
            name = icon,
            size = TabBarMetrics.fabIcon,
            tint = colors.limeInk,
            contentDescription = contentDescription
        )
    }
}

/**
 * 顶部渐光（`.screen-home` / `.screen-run` 的 `background: radial-gradient(...)`，
 * styles.css:333-338）。CSS 给的是 **430×290 / 390×240 的椭圆**，Compose 只有圆形
 * `radialGradient`，因此按 rx/ry 均值取半径近似（Home 360dp、Run 315dp）。
 * 终点色用「同色零透明」而不是 `Color.Transparent`：CSS 的 `transparent` 是 `rgba(0,0,0,0)`，
 * 浏览器按预乘插值不会发暗，Compose 的 `Brush` 按非预乘插值会——写 `Transparent` 会糊出一圈黑。
 * 观感差与模糊/噪点一起登记在 RISK-07。
 */
enum class ShellGlow(val centerX: Float, val centerY: Dp, val radius: Dp) {
    /** `radial-gradient(430px 290px at 88% -54px, …)`。 */
    Home(0.88f, (-54).dp, 360.dp),

    /** `radial-gradient(390px 240px at 100% -30px, …)`。 */
    Run(1.0f, (-30).dp, 315.dp)
}

/**
 * `.screen`（styles.css:330-345）：`--bg` 底 + 纵向 flex（顶栏 → 滚动区 → 底部条 → TabBar）。
 *
 * · 不用 `Material3 Scaffold`：原型是**自上而下的普通列**（TabBar 参与布局、不是 overlay），
 *   用 `Scaffold` 会把 TabBar 变成浮动层、`.scroll-root` 的 `has-tab` 底部留白也就无从对应。
 * · [content] 拿到 `ColumnScope`，底部留白按 CSS 两态：有 TabBar 时 38dp、否则 28dp
 *   （`.scroll-root.has-tab { padding-bottom: 38px }`，实测仅四张 tab 屏带 `has-tab`）；
 *   左右 18dp、上 2dp 恒定。滚动见文件头口径 3。
 * · [footer] 对应运行页的 `.composer-dock`（在 `.scroll-root` **之后**、TabBar 之前）。
 * · [glow] 只在 home / run 两屏出现。
 */
@Composable
fun AppScaffold(
    modifier: Modifier = Modifier,
    glow: ShellGlow? = null,
    header: (@Composable () -> Unit)? = null,
    footer: (@Composable () -> Unit)? = null,
    tabBar: (@Composable () -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val colors = SoforgeTheme.colors
    val baseColor = colors.bg
    val glowColor = colors.heroGlow
    val hasTab = tabBar != null

    Column(
        modifier = modifier
            .fillMaxSize()
            .drawBehind {
                drawRect(color = baseColor)
                if (glow != null) {
                    val center = Offset(size.width * glow.centerX, glow.centerY.toPx())
                    val radius = glow.radius.toPx()
                    drawCircle(
                        brush = Brush.radialGradient(
                            colors = listOf(glowColor, glowColor.copy(alpha = 0f)),
                            center = center,
                            radius = radius
                        ),
                        center = center,
                        radius = radius
                    )
                }
            }
    ) {
        if (header != null) header()
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .padding(
                    start = 18.dp,
                    end = 18.dp,
                    top = 2.dp,
                    bottom = if (hasTab) 38.dp else 28.dp
                ),
            content = content
        )
        if (footer != null) footer()
        if (tabBar != null) tabBar()
    }
}

/**
 * [AppScaffold] 内容区的整屏滚动容器（对应 CSS `.scroll-root` 的 `overflow-y: auto`）。
 * 列表屏请直接在自己的 `Column` 上做，不要套这个（嵌套滚动会崩）。
 */
@Composable
fun ScrollRoot(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = modifier.verticalScroll(rememberScrollState()),
        content = content
    )
}

/**
 * 横向「出血」：把可用宽度再加左右各 [bleed]、并把内容左移 [bleed]，用于抵消 [AppScaffold]
 * 内容列的左右内边距（对应 CSS `margin: 0 -18px`），于是横向轨道能贴到屏幕边、首尾卡片再靠
 * 轨道自身的 `padding(start = bleed, end = bleed)` 回正。
 *
 * 这里不能用 `padding(horizontal = -18.dp)`：Compose 的 padding 拒绝负值，运行期在
 * `Padding.kt` 的 `PaddingElement` 构造处抛
 * `IllegalArgumentException: Padding must be non-negative`；而本模块随 Compose BOM 2024.12.01
 * 固定在 foundation-layout 1.7.6，其 `Padding.kt` 未提供 `requiredPadding`（只有三枚 `padding`
 * 重载与 `absolutePadding`）→ 用 [layout] 直接改写约束等价落地。
 *
 * 宽度只按**传入约束**加/减，不读窗口尺寸：于是既不依赖 `screenWidthDp` 的整型截断，也和
 * [AppScaffold] 那两处 `padding(start/end = 18.dp)` 用同一套 `Dp → px` 取整，逐像素对齐屏幕左右界。
 * 要求调用侧的传入约束有界（`Column` 的直接子项成立），故只能用在 `horizontalScroll` **之外**。
 *
 * 真机补正（V-2）：**上报尺寸取父级给宽、不取加宽后的子项宽**。报加宽后的宽会让节点越出父级约束，
 * Compose 把整盒左移溢出量以消除右溢出，结果是「只有左出血、右侧停在内容右界」；收回报宽后
 * 内容盒正好是 `[0, 屏宽]`。判据见 README §8 的 gutter 像素读数。
 */
fun Modifier.screenBleed(bleed: Dp): Modifier = layout { measurable, constraints ->
    val extra = bleed.roundToPx()
    val widened = constraints.copy(
        minWidth = constraints.maxWidth + extra * 2,
        maxWidth = constraints.maxWidth + extra * 2
    )
    val placeable = measurable.measure(widened)
    // 报回**父级给的宽度**，不报加宽后的 [placeable.width]：报宽会让节点越出父级约束（探针实测
    // 传入 `cmx=890` 而上报 `pw=984`），Compose 随即把整盒左移「溢出量」以消除右侧溢出——真机像素上
    // 表现为右侧硬切在内容右界 `x=937`（938 起就是页面底色），卡面却越过左界画到 `x=3`
    // ⇒ 只有左出血、右 gutter 永远空。
    // 子项仍按 [widened] 测量（横向滚动视口 = 内容栏宽 + 2*bleed），这里只把**上报尺寸**收回到
    // 父级给宽，于是 place(-extra) 恰好把内容盒摆到 [0, 屏宽]——左右各出 [bleed]，对称。
    layout(constraints.maxWidth, placeable.height) { placeable.place(-extra, 0) }
}
