package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.unit.dp
import androidx.compose.ui.text.style.TextAlign
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * `.empty-state`（styles-home.css:228-239）——空态框。
 *
 * · `padding: 38px 22px` / `r20` / **虚线** `1px dashed var(--border-strong)` / `margin-top: 12px`。
 *   Compose 无 dashed border：用 `drawBehind + dashPathEffect` 画。**段长 [3,3] 是近似值**
 *   （CSS `dashed` 的实线段长由浏览器决定、未规范），与噪点/模糊一起登记在 RISK-07 的观感差里。
 * · `.empty-icon` 48×48 / r16 / `--surface-2` + `1px --border` / 图标 22 / `margin-bottom: 12px`。
 * · 标题 14px 600 `--text`，`margin: 0 0 5px`；正文 11.5px / 1.6 / `--text-3` /
 *   **`max-width: 226px`**（CSS 靠 max-width 控折行宽度，不只是 padding）→ `widthIn(max = 226.dp)`。
 * · `.empty-state .btn { margin-top: 14px }` → [action] 槽自带 14dp 上间距；
 *   原型传入的是整段 `<button class="btn btn-primary">`，所以这里给槽不给文案。
 * · 五处用法的图标各不相同（`tasks` / `box` / `check-circle` / `inbox` / `alert`），故图标是参数。
 */
@Composable
fun EmptyState(
    icon: String?,
    title: String,
    text: String,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val shape = shapes.emptyState
    val strokeColor = colors.borderStrong

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 12.dp)
            .drawBehind {
                drawRoundRect(
                    color = strokeColor,
                    cornerRadius = CornerRadius(20.dp.toPx(), 20.dp.toPx()),
                    style = androidx.compose.ui.graphics.drawscope.Stroke(
                        width = 1.dp.toPx(),
                        cap = StrokeCap.Butt,
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))
                    )
                )
            }
            .clip(shape)
            .padding(horizontal = 22.dp, vertical = 38.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        if (icon != null) {
            Box(
                modifier = Modifier
                    .padding(bottom = 12.dp)
                    .size(48.dp)
                    .clip(shapes.emptyIcon)
                    .background(colors.surface2, shapes.emptyIcon)
                    .border(1.dp, colors.border, shapes.emptyIcon),
                contentAlignment = Alignment.Center
            ) {
                SoforgeIcon(name = icon, size = 22.dp, tint = colors.text2)
            }
        }
        Text(
            text = title,
            color = colors.text,
            style = type.emptyTitle,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(bottom = 5.dp)
        )
        Text(
            text = text,
            color = colors.text3,
            style = type.emptyBody,
            textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(max = 226.dp)
        )
        if (action != null) {
            Box(Modifier.padding(top = 14.dp)) { action() }
        }
    }
}
