package com.soforge.mobile.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.Card
import com.soforge.mobile.core.designsystem.component.CardVariant
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.ThemeMode

/**
 * 设置页的屏专用部件（蓝本 `design/mobile/js/screens.js:346-453`，样式
 * `design/mobile/styles-pages.css:295-384` + `.settings-card` 在 `styles-create.css:100`）。
 * 按 §6.2 落在本包，**不抽 core**。
 *
 * 复用与不复用的分界（都要在回报里点名）：
 * · `.settings-card` = A 组 [Card] 的 [CardVariant.Plain]（该档的注释原文就写着「对应
 *   `.settings-card`：padding 0 / r17 / 容器不可点」）→ 本文件不再手写一遍卡壳。
 * · `.setting-line` + `.switch`（减少动效那行）= A 组 `SwitchRow`，见 [SettingsScreen]，本文件不重复。
 * · `.srow .status-pill` = A 组 [com.soforge.mobile.core.designsystem.component.StatusPill]，
 *   但它内部把 `height(24.dp)` / `type.pill` / `padding(horizontal = 9.dp)` 接在调用方 modifier **之后**，
 *   本包 modifier 槽给不进 CSS 的 22px / 9.5px / 7px 覆写 → 用共享档，差值登记为回报偏差 25。
 * · `.profile-card` / `.theme-option` / `.theme-swatch` / `.settings-group-title` / `.srow` 在 A 组
 *   没有同语义部件（`Card` 各档的 padding/radius 都对不上 r20/r13），就地自绘。
 *
 * 未移植项：
 * · `.profile-card` 的 `box-shadow: var(--shadow-card)` 与 `.theme-option.is-active` 的
 *   `inset 0 0 0 1px` 环（RISK-07 口径，同 A 组 `Card.kt` 的取舍）；
 * · `155deg` / `150deg` 渐变按 [Brush.verticalGradient] 近似（回报偏差 16 同族）；
 * · `transition: transform var(--dur-fast)` 的缓动不做（按压态由 [rememberPress] 即时给出，
 *   动效开关本身由 A 组 `SoforgeTheme.motion` 在别的部件里消费）。
 *
 * 一条容易看错的 CSS 细节：`.settings-card .srow + .srow` 的 1px 顶边**只给同行相邻的 `.srow`**，
 * 而外观卡里 `.theme-seg` 与后面的 `.setting-line` 之间不在该选择器上（`styles-create.css:102-104`
 * 三条相邻规则里也没有 `.theme-seg + .setting-line`）→ 「主题两枚与减少动效那行之间没有横线」是原样保留的现状。
 */

/** `.settings-card` 里 `.srow` 的行壳圆角由卡壳给（r17 + `overflow: hidden`），行本身无圆角。 */
private val RowIconShape = RoundedCornerShape(10.dp)
private val CardShape = RoundedCornerShape(20.dp)
private val AvatarShape = RoundedCornerShape(15.dp)
private val TagShape = RoundedCornerShape(5.dp)
private val ThemeOptionShape = RoundedCornerShape(13.dp)
private val SwatchShape = RoundedCornerShape(9.dp)
private val SwatchTopShape = RoundedCornerShape(2.dp)
private val SwatchBottomShape = RoundedCornerShape(3.dp)

/** `.row-title` 12.5 / W500 / 1.4（:338）。 */
private val RowTitleStyle = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.W500, lineHeight = 17.5.sp)

/** `.mono-title`（`styles-pages.css:402`）叠在 `.row-title` 上：mono 11.5 / -0.01em，字重与行高随 `.row-title`。 */
private val MonoTitleStyle = TextStyle(
    fontSize = 11.5.sp,
    fontWeight = FontWeight.W500,
    lineHeight = 16.sp,
    fontFamily = KairoMono,
    letterSpacing = (-0.01).em
)

/** `.row-value` mono 9.5 text-3 / nowrap（:340-342）。 */
private val RowValueStyle = TextStyle(fontSize = 9.5.sp, fontFamily = KairoMono)

/** `.profile-name` 15.5 / lh20 / W700（:313）。 */
private val ProfileNameStyle = TextStyle(fontSize = 15.5.sp, lineHeight = 20.sp, fontWeight = FontWeight.W700)

/** `.profile-tag` mono 8 / W500 / 0.08em（:314-316）。 */
private val ProfileTagStyle = TextStyle(fontSize = 8.sp, fontWeight = FontWeight.W500, fontFamily = KairoMono, letterSpacing = 0.08.em)

/** `.profile-sub` 11px（:318）；`.theme-option-title` 12 / W600 / 1.35（:377）。 */
private val ProfileSubStyle = TextStyle(fontSize = 11.sp)
private val ThemeTitleStyle = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.W600, lineHeight = 16.sp)

/** `.theme-option-sub` 9px nowrap（:378）。 */
private val ThemeSubStyle = TextStyle(fontSize = 9.sp)

/** `.settings-version` mono 8.5 / lh1.8 / 0.04em（:381-383）。 */
private val VersionStyle = TextStyle(fontSize = 8.5.sp, lineHeight = 15.sp, fontFamily = KairoMono, letterSpacing = 0.04.em)

/**
 * 掩码输入行的两枚度量（本批新增，蓝本无此件）：壳高 36dp / r10（= `.tool-chip` 档，见
 * [com.soforge.mobile.core.designsystem.theme.SoforgeShapes.chip]），字 11.5sp mono——
 * Key 是 ASCII 串，等宽能让掩码点的排布稳定；`lineHeight` 收到 15 以免把行壳顶高。
 */
private val KeyFieldShape = RoundedCornerShape(10.dp)
private val KeyFieldStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 15.sp, fontFamily = KairoMono)

/**
 * `.page-heading`（`styles-home.css:185-189`）：本页只有 `<h1><p>`，**没有** `.heading-count` 盒
 * （`screens.js:365` 的 div 里只两层），故不复用 presets / tasks 包那枚带计数块的形制
 * （§6.2 的并行安全条款也不允许跨 feature 互引；回报偏差 4 同族）。
 */
@Composable
internal fun SettingsPageHeading(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    // `.page-pad { padding-top: 6px }` + `.page-heading { padding: 4px 2px 0 }` = 顶 10、左右 2
    Column(modifier = modifier.fillMaxWidth().padding(top = 10.dp, start = 2.dp, end = 2.dp)) {
        Text(
            text = SettingsCopy.TITLE,
            color = colors.text,
            style = type.pageHeading,
            maxLines = 1
        )
        Text(
            text = SettingsCopy.LEAD,
            modifier = Modifier.padding(top = 6.dp),
            color = colors.text2,
            style = type.pageHeadingSub
        )
    }
}

/** `.settings-group` + `.settings-group-title`（:321-326）：上距 18、注脚行两端对齐、下距 7。 */
@Composable
internal fun SettingsGroup(
    title: String,
    kicker: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    // CSS 的 9px 比 [com.soforge.mobile.core.designsystem.theme.SoforgeTypography.eyebrow] 小半档，
    // 其余三值（mono / W500 / 0.1em）同形，故从 eyebrow 复制再改字号
    val groupStyle = type.eyebrow.copy(fontSize = 9.sp)

    Column(modifier = modifier.fillMaxWidth().padding(top = 18.dp)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 2.dp, end = 2.dp, bottom = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(text = title, color = colors.text3, style = groupStyle, maxLines = 1)
            Text(text = kicker, color = colors.text3, style = groupStyle, maxLines = 1)
        }
        SettingsCard(content = content)
    }
}

/** `.settings-card`（`styles-create.css:100`）= A 组 [Card] 的 [CardVariant.Plain] 档。 */
@Composable
internal fun SettingsCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Card(
        modifier = modifier.fillMaxWidth(),
        variant = CardVariant.Plain
    ) {
        Column(modifier = Modifier.fillMaxWidth(), content = content)
    }
}

/** `.row-icon` 的三档配色（:332-336）。 */
private data class RowIconStyle(val fill: Color, val line: Color, val tint: Color)

/**
 * 一行 `.srow`（:328-347）。三种形态共用一枚：
 * · **可点行**（`button.srow`）：给 [onClick]，尾部自动带 `.chev`，`:active` 换 surface-2 底；
 * · **开关行**（`div.srow` + `.switch`）：不给 [onClick]（整行不可点，只有开关响应），[trailing] 传开关；
 * · **环境行**：[trailing] 传状态胶囊，同时给 [onClick]（胶囊本身在 js 里不响应点击）。
 * [divider] 只在同卡第 2 行起为真（`.srow + .srow` 的顶边）。
 */
@Composable
internal fun SettingsRow(
    icon: String,
    title: String,
    sub: String,
    modifier: Modifier = Modifier,
    iconTone: RowIconTone = RowIconTone.Default,
    value: String? = null,
    monoTitle: Boolean = false,
    divider: Boolean = false,
    onClick: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    // `button.srow:active { background: var(--surface-2) }`（:329）——无 scale，故 pressedScale = 1f
    val press = rememberPress(pressedScale = 1f)
    val clickable = onClick != null
    val style = when (iconTone) {
        RowIconTone.Danger -> RowIconStyle(colors.coralSoft, colors.coralLine, colors.coral)
        RowIconTone.Info -> RowIconStyle(colors.skySoft, colors.skyLine, colors.sky)
        RowIconTone.Default -> RowIconStyle(colors.surface2, colors.border, colors.text2)
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            // 底色在分隔线**之下**（CSS 的 border-top 压在 background 上），故 background 先、drawBehind 后
            .then(if (clickable && press.pressed) Modifier.background(colors.surface2) else Modifier)
            .then(if (divider) Modifier.drawBehind {
                drawRect(color = colors.border, size = Size(size.width, 1.dp.toPx()))
            } else Modifier)
            .then(if (onClick != null) Modifier.clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            ) else Modifier)
            .padding(horizontal = 12.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(modifier = Modifier.size(32.dp).clip(RowIconShape).background(style.fill, RowIconShape)
            .border(1.dp, style.line, RowIconShape), contentAlignment = Alignment.Center) {
            SoforgeIcon(name = icon, size = 16.dp, tint = style.tint)
        }
        Column(modifier = Modifier.weight(1f)) {
            // `.srow.is-danger .row-title { color: var(--coral) }`（:345）与 danger 档同判据
            Text(
                text = title,
                color = if (iconTone == RowIconTone.Danger) colors.coral else colors.text,
                style = if (monoTitle) MonoTitleStyle else RowTitleStyle
            )
            // `.row-sub` 是 overflow-wrap: anywhere（:339）→ 不限行数
            Text(
                text = sub,
                color = colors.text3,
                style = type.settingSub
            )
        }
        if (value != null) {
            Text(
                text = value,
                color = colors.text3,
                style = RowValueStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        trailing?.invoke()
        if (clickable) {
            // `.srow > .ic.chev`（:344）：15dp、text-3
            SoforgeIcon(name = SettingsCopy.CHEVRON, size = 15.dp, tint = colors.text3)
        }
    }
}

/** `.theme-swatch`（:360-375）：30×34 r9 + 两条伪元素条。色值取 [themeSwatchOf] 的硬编码字面。 */
@Composable
private fun ThemeSwatch(mode: ThemeMode, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val spec = themeSwatchOf(mode)

    Box(
        modifier = modifier
            .size(width = 30.dp, height = 34.dp)
            .clip(SwatchShape)
            .background(spec.background, SwatchShape)
            .border(1.dp, colors.borderStrong, SwatchShape)
    ) {
        // `::before`：left 6 / top 7 / 11×3 / r2 / opacity .55
        Box(
            modifier = Modifier
                .align(Alignment.TopStart)
                .offset(x = 6.dp, y = 7.dp)
                .size(width = 11.dp, height = 3.dp)
                .clip(SwatchTopShape)
                .background(spec.topBar.copy(alpha = 0.55f))
        )
        // `::after`：left 6 / right 6 / bottom 7 / 高 7 / r3。宽 30 − 6 − 6 −（左右各 1px 边）= 16
        Box(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .offset(x = 6.dp, y = (-7).dp)
                .size(width = 16.dp, height = 7.dp)
                .clip(SwatchBottomShape)
                .background(spec.bottomBar)
        )
    }
}

/**
 * `.theme-option`（:351-380）：min-height 52 / r13 / 按压缩放 .97；选中档换
 * lime-line 描边 + lime-soft 渐变底 + 尾部勾（未选中是 `opacity: 0`，这里用**占位不绘制**等效落地）。
 */
@Composable
internal fun ThemeOption(
    spec: ThemeOptionSpec,
    active: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 0.97f)
    // 显式钉成 Brush：原两分支一支 Brush 一支 Color，最小公共类型是 Any，
    // `.background(background, shape)` 的两个重载都套不上 → 平色档用 SolidColor 包一层，绘制等价。
    val background: Brush = if (active) {
        // 150deg + 78% 色停 → 纵向近似，色停位置保住（回报偏差 16）
        Brush.verticalGradient(colorStops = arrayOf(0f to colors.limeSoft, 0.78f to colors.surface))
    } else {
        SolidColor(colors.surface2)
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .defaultMinSize(minHeight = 52.dp)
            .clip(ThemeOptionShape)
            .background(background, ThemeOptionShape)
            .border(1.dp, if (active) colors.limeLine else colors.border, ThemeOptionShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 9.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        ThemeSwatch(mode = spec.mode)
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = spec.title,
                color = colors.text,
                style = ThemeTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = spec.sub,
                modifier = Modifier.padding(top = 1.dp),
                color = colors.text3,
                style = ThemeSubStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        // `.theme-option > .ic { width: 14px; opacity: 0 }` → 恒占 14dp，未选中不绘制
        Box(modifier = Modifier.size(14.dp), contentAlignment = Alignment.Center) {
            if (active) {
                SoforgeIcon(name = SettingsCopy.THEME_CHECK_ICON, size = 14.dp, tint = colors.accentText)
            }
        }
    }
}

/**
 * `.profile-card`（:296-319）：r20、155° 渐变、`::after` 的 hero 光斑圆（CSS `overflow: hidden`
 * → 先 [clip] 再 [drawBehind]，与 run 页 `.summary-card::after` 同一落法）。
 * [sub] 由屏侧给 [profileSubOf] 的结果；姓名与徽标是原型常量（[SettingsCopy.PROFILE_NAME] /
 * [SettingsCopy.PROFILE_TAG]），js 里没有任何数据源会改它们（`screens.js:368` 的字面串）。
 */
@Composable
internal fun ProfileCard(sub: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 0.988f)
    val glow = colors.heroGlow

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 10.dp)
            .then(press.modifier)
            .clip(CardShape)
            .background(
                Brush.verticalGradient(listOf(colors.surface2, colors.surface)),
                CardShape
            )
            .drawBehind {
                // `::after` 在底色**之上**（CSS 伪元素的绘制序）→ drawBehind 排在 background 之后。
                // right: -46 / top: -64 / 140×140 → 圆心 (w − 24, 6)、半径 70；transparent 68% 色停
                val center = Offset(size.width - 24.dp.toPx(), 6.dp.toPx())
                drawCircle(
                    brush = Brush.radialGradient(
                        colorStops = arrayOf(0f to glow, 0.68f to Color.Transparent),
                        center = center,
                        radius = 70.dp.toPx()
                    ),
                    radius = 70.dp.toPx(),
                    center = center
                )
            }
            .border(1.dp, colors.borderStrong, CardShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(11.dp)
    ) {
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(AvatarShape)
                .background(colors.lime, AvatarShape),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = SettingsCopy.PROFILE_AVATAR,
                color = colors.limeInk,
                style = TextStyle(fontSize = 18.sp, fontWeight = FontWeight.W700)
            )
        }
        Column(modifier = Modifier.weight(1f)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = SettingsCopy.PROFILE_NAME,
                    color = colors.text,
                    style = ProfileNameStyle,
                    maxLines = 1
                )
                Box(
                    modifier = Modifier
                        .clip(TagShape)
                        .background(colors.limeSoft, TagShape)
                        .border(1.dp, colors.limeLine, TagShape)
                        .padding(horizontal = 5.dp, vertical = 2.dp)
                ) {
                    Text(text = SettingsCopy.PROFILE_TAG, color = colors.accentText, style = ProfileTagStyle)
                }
            }
            // `.profile-sub { white-space: nowrap; text-overflow: ellipsis }`（:318）
            Text(
                text = sub,
                modifier = Modifier.padding(top = 3.dp),
                color = colors.text2,
                style = ProfileSubStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        SoforgeIcon(name = SettingsCopy.CHEVRON, size = 16.dp, tint = colors.text3)
    }
}

/** `.settings-version`（:381-384）：居中 mono 注脚，上距 18 / 下距 4。 */
@Composable
internal fun SettingsVersion(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Text(
        text = SettingsCopy.VERSION,
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 18.dp, bottom = 4.dp),
        color = colors.text3,
        style = VersionStyle,
        textAlign = TextAlign.Center
    )
}

/**
 * 「模型接入」那一行（2026-12-18 模型接入批；蓝本 `buildSettings` **无此件**，登记在 README §5 行 22）。
 *
 * 形制沿用 `.srow`：同一个 32dp 图标盒 + 标题 / 副行两列 + 右侧 mono 行值，**只是尾部多了第二排**——
 * 一排掩码输入 + 两颗动作。整行不可点（同开关行的口径：`div.srow`，响应只给控件）。
 *
 * 三条密钥红线在这一处落地（另两条在 `SettingsStore.setModelApiKey` 与 `apiKeyStatusOf`）：
 * · **输入必须掩码**：[PasswordVisualTransformation] + `KeyboardType.Password`，屏幕与 TalkBack
 *   都拿不到明文；**不做「显示明文」的复眼钮**——工单要求「不回显明文」，revealer 与它直接冲突。
 * · **永不预填**：输入框初值恒空串，已存的 Key 从不写回它（要换 Key 就整把重填），
 *   所以任何时候截屏都截不到明文；保存后本组件立刻把输入清空。
 * · 已存态只以 [apiKeyStatusOf] 的掩码串出现在行值位（「已设置 · ••••xxxx」）。
 *
 * 键盘：整页在 [com.soforge.mobile.core.designsystem.component.ScrollRoot] 里，而宿主开了
 * `enableEdgeToEdge()`（`MainActivity.kt:63`）——运行页真机腿实测过 IME 是**叠**在窗口上的，
 * 故 [SettingsScreen] 给滚动容器加了 `imePadding()`，本行才会被顶到键盘之上（真机读数欠验收棒）。
 *
 * @param saved 已存的 Key（本组件只把它交给 [apiKeyStatusOf] 算掩码行值，不渲染原文）
 * @param onSave 保存去空白后的输入（空串＝清除，由调用侧走 `setModelApiKey`）
 */
@Composable
internal fun ApiKeyRow(
    saved: String,
    onSave: (String) -> Unit,
    onClear: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    var input by remember { mutableStateOf("") }
    var focused by remember { mutableStateOf(false) }
    val canSave = canSaveApiKey(input)
    val submit = {
        if (canSave) {
            onSave(input.trim())
            // 明文不在屏上多留一帧：提交即清空本地输入
            input = ""
        }
    }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 11.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(RowIconShape)
                    .background(colors.surface2, RowIconShape)
                    .border(1.dp, colors.border, RowIconShape),
                contentAlignment = Alignment.Center
            ) {
                SoforgeIcon(name = SettingsCopy.API_KEY_ICON, size = 16.dp, tint = colors.text2)
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(text = SettingsCopy.API_KEY_TITLE, color = colors.text, style = RowTitleStyle)
                Text(text = SettingsCopy.API_KEY_SUB, color = colors.text3, style = type.settingSub)
            }
            Text(
                text = apiKeyStatusOf(saved),
                color = colors.text3,
                style = RowValueStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        // 第二排缩进 42dp = 图标 32 + gap 10，与上面的文字列左对齐
        Row(
            modifier = Modifier.padding(start = 42.dp, top = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(36.dp)
                    .clip(KeyFieldShape)
                    .background(colors.surface2, KeyFieldShape)
                    .border(1.dp, if (focused) colors.limeLine else colors.border, KeyFieldShape)
                    .padding(horizontal = 9.dp),
                contentAlignment = Alignment.CenterStart
            ) {
                BasicTextField(
                    value = input,
                    onValueChange = { input = it },
                    modifier = Modifier
                        .fillMaxWidth()
                        .onFocusEvent { focused = it.isFocused },
                    // 密钥红线：掩码显示 + 密码键盘；明文既不进日志也不进语义串
                    visualTransformation = PasswordVisualTransformation(),
                    textStyle = KeyFieldStyle.copy(color = colors.text),
                    cursorBrush = SolidColor(colors.lime),
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(onDone = { submit() }),
                    decorationBox = { inner ->
                        if (input.isEmpty()) {
                            Text(
                                text = if (saved.isBlank()) SettingsCopy.API_KEY_PLACEHOLDER
                                else SettingsCopy.API_KEY_PLACEHOLDER_REPLACE,
                                color = colors.text3,
                                style = KeyFieldStyle,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        inner()
                    }
                )
            }
            Btn(
                text = SettingsCopy.API_KEY_SAVE,
                onClick = { submit() },
                enabled = canSave,
                variant = BtnVariant.Primary,
                minHeight = 36.dp,
                textStyle = type.buttonSmall
            )
            if (saved.isNotBlank()) {
                Btn(
                    text = SettingsCopy.API_KEY_CLEAR,
                    onClick = onClear,
                    variant = BtnVariant.Ghost,
                    minHeight = 36.dp,
                    textStyle = type.buttonSmall
                )
            }
        }
    }
}
