package com.soforge.mobile.feature.notifications

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.AppNotification

/** 通知行的度量（styles-pages.css:210-242 逐条取字面值）。 */
private object NotifMetrics {
    /** `.notif-item { padding: 12px; border-radius: 17px; gap: 10px }`。 */
    val card = RoundedCornerShape(17.dp)
    val cardPadding = 12.dp
    val cardGap = 10.dp

    /** `.notif-icon { 36×36; r12 }` + `.notif-icon .ic { 17px }`。 */
    val icon = 36.dp
    val iconShape = RoundedCornerShape(12.dp)
    val iconGlyph = 17.dp

    /** `.notif-top { gap: 6px }` + `.unread-dot { 6px; border-radius: 50% }`。 */
    val topGap = 6.dp
    val dot = 6.dp
    val dotShape = RoundedCornerShape(50)

    /** `.notif-body { margin-top: 4px }`。 */
    val bodyTop = 4.dp

    /** `.notif-time { gap: 5px; margin-top: 6px }`。 */
    val timeGap = 5.dp
    val timeTop = 6.dp

    /** `.notif-chevron { 15px; align-self: center }`。 */
    val chevron = 15.dp

    /** `.link-btn { padding: 6px 2px 6px 8px; r8; gap: 1px }` + `.link-btn .ic { 13px }`。 */
    val link = RoundedCornerShape(8.dp)
    val linkGap = 1.dp
    val linkIcon = 13.dp

    /** `.notif-toolbar { gap: 8px; margin: 2px 2px 10px; min-height: 28px }`。 */
    val toolbarGap = 8.dp
    val toolbarMinHeight = 28.dp
}

/**
 * `.notif-title` 12.5px / **1.45** / 600（styles-pages.css:238）。
 * `type.cardStrong` 是同字号同字重但**无行高**，两行折行时会挤到一起，故按 CSS 字面建样式，
 * 不改 A 组 token（同 `FileGridCard.kt` 的 `FileTitleStyle` 口径）。
 */
private val NotifTitleStyle = TextStyle(
    fontSize = 12.5.sp,
    lineHeight = 18.sp,
    fontWeight = FontWeight.W600
)

/** `.notif-body` 11px / **1.58** / `--text-2`（`:240`；`type.body2` 的行高是 16，故另建）。 */
private val NotifBodyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.5.sp)

/**
 * 一行通知（`screens.js:555-562` 的 `.notif-item` 按钮）。
 *
 * · `:active` 同时改**缩放与底色**（`scale(0.988)` + `--surface-2`，`:223`）：底色用
 *   [rememberPress] 的布尔态现算，这是它比 [com.soforge.mobile.core.designsystem.component.Btn]
 *   多一档的原因（同一 Modifier 装不下「缩放 + 换色」两态）。
 * · 未读档：`--border-strong` 描边 + `linear-gradient(160deg, --surface-2, --surface 72%)`（`:224`）。
 *   Compose 的 `Brush.linearGradient` 不接受角度，按**默认左上→右下**近似（同 RISK-07 一类观感差）；
 *   72% 这个色停用 `colorStops` 原样保住。
 * · 已读档两处降级（`:225-226`）：标题降到 500 / `--text-2`，图标框整体 `opacity .72`。
 * · `align-items: flex-start` → [Alignment.Top]（图标框贴顶，不居中）；chevron 例外，CSS
 *   `.notif-chevron { align-self: center }` → `align(CenterVertically)`。
 * · 图标名与色位都取自本包 `NotificationsViewModel.kt` 的查表函数（`NOTIF_ICON` + kind→tone），
 *   系统档的描边回落 `--border` 见 [usesPlainIconBorder]。
 */
@Composable
internal fun NotifRow(
    notification: AppNotification,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val press = rememberPress(pressedScale = 0.988f)
    val unread = !notification.read

    val spec = colors.toneOf(notifToneOf(notification.kind))
    val iconBorder = if (notification.kind.usesPlainIconBorder) colors.border else spec.line
    val shape = NotifMetrics.card

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .background(
                // 三分支必须同型：`Color` 与 `Brush` 混排的 `when` 取到 `Any`，`.background` 的两个重载都不适用。
                // 平色用 `SolidColor` 包一层即走 brush 档，绘制结果等价。
                when {
                    press.pressed -> SolidColor(colors.surface2)
                    unread -> Brush.linearGradient(
                        colorStops = arrayOf(0f to colors.surface2, 0.72f to colors.surface)
                    )
                    else -> SolidColor(colors.surface)
                },
                shape
            )
            .border(1.dp, if (unread) colors.borderStrong else colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(NotifMetrics.cardPadding),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(NotifMetrics.cardGap)
    ) {
        Box(
            modifier = Modifier
                .size(NotifMetrics.icon)
                .alpha(if (unread) 1f else 0.72f)
                .clip(NotifMetrics.iconShape)
                .background(spec.container, NotifMetrics.iconShape)
                .border(1.dp, iconBorder, NotifMetrics.iconShape),
            contentAlignment = Alignment.Center
        ) {
            SoforgeIcon(
                name = notifIconOf(notification.kind),
                size = NotifMetrics.iconGlyph,
                tint = spec.text
            )
        }
        Column(modifier = Modifier.weight(1f)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(NotifMetrics.topGap)
            ) {
                Text(
                    text = notification.title,
                    // CSS `.notif-title { flex: 1 }` → 撑满剩余宽度，未读点被推到右端
                    modifier = Modifier.weight(1f),
                    color = if (unread) colors.text else colors.text2,
                    style = if (unread) {
                        NotifTitleStyle
                    } else {
                        NotifTitleStyle.copy(fontWeight = FontWeight.W500)
                    },
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (unread) {
                    // js:558 的 aria-label="未读"：纯装饰圆点仍要给出无障碍名
                    Box(
                        modifier = Modifier
                            .size(NotifMetrics.dot)
                            .clip(NotifMetrics.dotShape)
                            .background(colors.amber, NotifMetrics.dotShape)
                            .semantics { contentDescription = NotificationsCopy.UNREAD_DESC }
                    )
                }
            }
            Text(
                text = notification.body,
                modifier = Modifier.padding(top = NotifMetrics.bodyTop),
                color = colors.text2,
                style = NotifBodyStyle
            )
            Row(
                modifier = Modifier.padding(top = NotifMetrics.timeTop),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(NotifMetrics.timeGap)
            ) {
                // CSS 对 `.notif-time .ic` **没有**尺寸覆盖 → 继承全局 `.ic` 20px（styles.css:210-212），
                // 故这里不传 size（SoforgeIcon 的默认值正是 20dp），照抄而非按 8.5px 文字缩放。
                SoforgeIcon(name = "clock", tint = colors.text3)
                Text(text = notification.time, color = colors.text3, style = type.tierPill)
            }
        }
        SoforgeIcon(
            name = "chevron-right",
            modifier = Modifier.align(Alignment.CenterVertically),
            size = NotifMetrics.chevron,
            tint = colors.text3
        )
    }
}

/**
 * `.link-btn`（styles.css:365-370 + styles-pages.css:216）——弱文字按钮。
 *
 * A 组只有 [com.soforge.mobile.core.designsystem.component.Btn]（`.btn` 档，44dp 高 + 实底），
 * 形制不同，故按约定**在本包内**补齐，不改 core。
 * · `:active` 是 **opacity .62**（不是缩放）→ [rememberPress] 取 `pressedScale = 1f` 只拿布尔态。
 * · `[disabled]` 是 opacity .4 + `pointer-events: none` → `clickable(enabled = false)` 天然不吃点击，
 *   配色只需压透明度（CSS 里唯一一条禁用态规则，见 Btn.kt 的「已知缺口」注）。
 */
@Composable
internal fun NotifLinkBtn(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: String? = null,
    enabled: Boolean = true
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val press = rememberPress(pressedScale = 1f)
    val opacity = when {
        !enabled -> 0.4f
        press.pressed -> 0.62f
        else -> 1f
    }

    Row(
        modifier = modifier
            .alpha(opacity)
            .clip(NotifMetrics.link)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick
            )
            .padding(start = 8.dp, top = 6.dp, end = 2.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(NotifMetrics.linkGap)
    ) {
        if (icon != null) {
            SoforgeIcon(name = icon, size = NotifMetrics.linkIcon, tint = colors.text2)
        }
        Text(
            text = text,
            color = colors.text2,
            style = type.linkBtn,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * `.notif-toolbar`（styles-pages.css:211-216）：左侧两态计数、右侧「全部标为已读」。
 *
 * · 两态逐字取自 `screens.js:576-577`：`unread > 0` → `<b>N</b> 条未读`（`b` 是 amber / 600），
 *   否则 `全部已读`（**不带**粗体段，故这里是两个分支而非隐藏数字）。
 * · js 的 `<b>` 与文案之间是一个空格字符，Compose 两枚 [Text] 之间用 4dp 间距近似（约 11px 字号下一个空格的宽度）。
 * · 禁用条件是 `unread === 0`（`:577`），与 js `flows2.js:691` 的短路同源；屏侧还有一层短路，
 *   见 [NotificationsScreen] 的 `onMarkAll`。
 */
@Composable
internal fun NotifToolbar(
    unread: Int,
    onMarkAll: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Row(
        modifier = modifier
            .fillMaxWidth()
            // CSS `margin: 2px 2px 10px` 在 min-height **之外**，故 padding 排在 defaultMinSize 前
            .padding(top = 2.dp, start = 2.dp, end = 2.dp, bottom = 10.dp)
            .defaultMinSize(minHeight = NotifMetrics.toolbarMinHeight),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(NotifMetrics.toolbarGap)
    ) {
        if (unread > 0) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = unread.toString(),
                    color = colors.amber,
                    style = type.body2.copy(fontWeight = FontWeight.W600)
                )
                Text(text = NotificationsCopy.UNREAD_SUFFIX, color = colors.text3, style = type.body2)
            }
        } else {
            Text(
                text = NotificationsCopy.ALL_READ,
                modifier = Modifier.weight(1f),
                color = colors.text3,
                style = type.body2
            )
        }
        NotifLinkBtn(
            text = NotificationsCopy.MARK_ALL,
            onClick = onMarkAll,
            icon = "check",
            enabled = unread > 0
        )
    }
}
