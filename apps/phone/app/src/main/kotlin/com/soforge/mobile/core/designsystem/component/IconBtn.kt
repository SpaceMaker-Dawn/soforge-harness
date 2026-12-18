package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeInk
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * 方形图标按钮的四档。取值逐档来自 CSS，不是自造的三级尺度：
 * · [Standard] `.icon-btn` 40×40 / r13 / `--surface` + `--border` / 前景 `--text-2` / 图标 19（styles.css:386-392）。
 * · [Back] `.back-btn` 同尺寸同底色，前景换成 `--text`（styles.css:393-399）——两档只差一个颜色，
 *   但原型确实是两条规则，合并会丢掉「返回按钮比其它图标按钮更亮」这一事实。
 * · [SheetClose] `.sheet-close` 34×34 / r11 / `--surface-2` + `--border` / 图标 16（styles-pages.css:60-66）。
 * · [Avatar] `.avatar-btn` 40×40 / r14 / `linear-gradient(145deg, --surface-3, --surface-2)` +
 *   `--border-strong` / 内容是首字母文本 13px/700（styles-home.css:25-31）。
 *   渐变按 RISK-07 近似为纯色 `surface3`，登记为观感差。
 */
enum class IconBtnVariant { Standard, Back, SheetClose, Avatar }

/**
 * 图标按钮。`:active` 两档共用 scale(0.94)：`.icon-btn:active` / `.back-btn:active` 还会把背景换 `--surface-2`，
 * `.avatar-btn:active` 只缩放（styles.css:392/399、styles-home.css:31）——骨架阶段不追背景态，
 * 因为「按下时背景变亮」在 Compose 里要 interaction 驱动的重绘，属可延后的观感项（README 已登记）。
 *
 * 已知缺口（RISK-13 一并真机复核）：CSS 的 40 / 34 是**视觉**尺寸，Android 建议触摸目标 ≥48dp；
 * 本组件按视觉尺寸落 Box，未擅自扩命中区（扩了会和 `.topbar` 的 52px 高度打架）。
 *
 * @param letter 仅 [Avatar] 用（原型内容是字面 `L`）。图标与文本二选一，图标优先。
 * @param badge  > 0 时在右上角叠 `.badge-count`（通知按钮的用例：`ic('bell')` + 未读数）。
 * @param contentDescription 有语义的按钮必须给（返回 / 关闭 / 清空搜索）；纯装饰传 null，
 *        与原型 `aria-hidden="true"` 的图标一致。
 */
@Composable
fun IconBtn(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: String? = null,
    letter: String = "",
    contentDescription: String? = null,
    variant: IconBtnVariant = IconBtnVariant.Standard,
    badge: Int = 0
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val press = rememberPress(0.94f)

    val box: Dp
    val iconSize: Dp
    val shape: Shape
    val container: Color
    val borderColor: Color?
    val foreground: Color
    when (variant) {
        IconBtnVariant.Standard -> {
            box = 40.dp; iconSize = 19.dp; shape = shapes.iconButton
            container = colors.surface; borderColor = colors.border; foreground = colors.text2
        }
        IconBtnVariant.Back -> {
            box = 40.dp; iconSize = 19.dp; shape = shapes.iconButton
            container = colors.surface; borderColor = colors.border; foreground = colors.text
        }
        IconBtnVariant.SheetClose -> {
            box = 34.dp; iconSize = 16.dp; shape = shapes.sheetClose
            container = colors.surface2; borderColor = colors.border; foreground = colors.text2
        }
        IconBtnVariant.Avatar -> {
            box = 40.dp; iconSize = 19.dp; shape = shapes.avatar
            container = colors.surface3; borderColor = colors.borderStrong; foreground = colors.text
        }
    }

    Box(
        modifier = modifier
            .then(press.modifier)
            .size(box)
            .clip(shape)
            .background(container, shape)
            .then(borderColor?.let { Modifier.border(1.dp, it, shape) } ?: Modifier)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        if (icon != null) {
            SoforgeIcon(
                name = icon,
                size = iconSize,
                tint = foreground,
                contentDescription = contentDescription
            )
        } else if (variant == IconBtnVariant.Avatar && letter.isNotEmpty()) {
            Text(text = letter, color = foreground, style = type.avatar, maxLines = 1)
        }
        if (badge > 0) {
            BadgeCount(count = badge, modifier = Modifier.align(Alignment.TopEnd))
        }
    }
}

/**
 * `.badge-count`（styles.css:400-405）：`top:-5px; right:-5px`、`min-width:17px; height:17px; padding:0 4px`、
 * 胶囊、`--amber` 底、前景字面 `#1b1104`（无 token，见 [SoforgeInk.badgeCount]）、9px mono/700。
 * 外圈 `box-shadow: 0 0 0 2px var(--bg)` 的作用其实是"抠出描边"，故用 2dp `--bg` 边框近似；
 * 真实阴影不做（RISK-07）。数字不夹紧：原型直接输出 `${unread}`，未定义 99+ 一档。
 */
@Composable
fun BadgeCount(
    count: Int,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    Box(
        modifier = modifier
            .offset(x = 5.dp, y = (-5).dp)
            .defaultMinSize(minWidth = 17.dp)
            .height(17.dp)
            .clip(shapes.pill)
            .background(colors.amber, shapes.pill)
            .border(2.dp, colors.bg, shapes.pill)
            .padding(horizontal = 4.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = count.toString(),
            color = SoforgeInk.badgeCount,
            style = type.badgeCount,
            maxLines = 1
        )
    }
}
