package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * `.tool-chip`（styles-create.css:110-119）——发起页的工具开关胶囊。
 *
 * · 高 32 / padding 0 9 / gap 5 / r10 / 11sp 500。
 * · 常态：`--surface-2` 底 + `--border` 边 + `--text-3` 字。
 * · `.is-on`：**只有三处变化**（`color: --text`、`border-color: --border-strong`、`background: --surface-3`），
 *   圆角与尺寸不变；勾图标由 `opacity: 0` 变 1（`.tool-check`，前景 `--accent-text`，12×12）。
 * · 内容次序逐字照抄 js/screens.js:484：`tool-check` → 工具图标 → 名称；
 *   勾选位在**未选中时仍占位**（CSS 是 opacity 而非 display:none），所以这里用 alpha 而不是移除。
 * · `:active { transform: scale(0.96) }` → [rememberPress]。
 * · `aria-pressed` 在 Compose 侧对应 `Modifier.semantics`，骨架不铺（无障碍面留 D 组，§10 有手测项）。
 */
@Composable
fun ToolChip(
    label: String,
    icon: String?,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    checkIcon: String = "check"
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val press = rememberPress(0.96f)
    val shape = shapes.chip
    val background = if (selected) colors.surface3 else colors.surface2
    val borderColor = if (selected) colors.borderStrong else colors.border
    val foreground = if (selected) colors.text else colors.text3

    Row(
        modifier = modifier
            .then(press.modifier)
            .height(32.dp)
            .clip(shape)
            .background(background, shape)
            .border(1.dp, borderColor, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        SoforgeIcon(
            name = checkIcon,
            size = 12.dp,
            tint = colors.accentText,
            modifier = Modifier.alpha(if (selected) 1f else 0f)
        )
        SoforgeIcon(name = icon, size = 13.dp, tint = foreground)
        Text(
            text = label,
            color = foreground,
            style = type.chip,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * `.tool-chips` 容器（styles-create.css:109）：`display: flex; flex-wrap: wrap; gap: 6px; padding: 11px 12px`。
 * 放在本文件而不是各屏里，因为发起页与预设详情两处都要同一份 padding。
 */
@Composable
@OptIn(ExperimentalLayoutApi::class)
fun ToolChipRow(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    androidx.compose.foundation.layout.FlowRow(
        modifier = modifier.padding(horizontal = 12.dp, vertical = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) { content() }
}
