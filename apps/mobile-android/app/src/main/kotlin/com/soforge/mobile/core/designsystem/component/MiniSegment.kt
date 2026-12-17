package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/** 一个分段项。[key] 用原型线值（`pc` / `mobile` / `write` / `auto` / `full-access` / `ask`），不在此翻译。 */
data class SegOption(val key: String, val label: String)

/**
 * `.mini-seg`（styles-create.css:121-127）——三处复用的二/多选分段器：
 * 顶栏「PC / 手机」端切换、发起页「审批策略」、发起页「授权档位」。
 *
 * · 容器 `padding: 3px` / `background: --bg-deep` / `1px --border` / `r11`；项 `height: 28px` /
 *   `padding: 0 9px` / `r8` / 10.5sp 500 / 前景 `--text-3` / `white-space: nowrap`。
 * · `.is-active` 四项变化：`background: --surface-3`、`color: --text`、**`font-weight: 600`**、
 *   `box-shadow: inset 0 0 0 1px var(--border)` → 用 1dp 内描边近似（CSS 是 inset，Compose border 居中，
 *   差 0.5px 量级，登记为观感近似）。
 * · CSS 没有 `.mini-seg button:active`，所以**不加**按压缩放（不是漏做）。
 *
 * @param selectedKey 不在 [options] 内时所有项都不高亮——与原型一致（class 由 `===` 比较决定，无兜底档）。
 * @param label 供无障碍的组名（原型是 `aria-label="切换端工作区"` 等）；骨架暂只作文档，
 *        `semantics` 接线留给 D 组（§10 有手测项）。
 */
@Composable
fun MiniSegment(
    options: List<SegOption>,
    selectedKey: String,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
    label: String? = null
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    Row(
        modifier = modifier
            .clip(shapes.segmented)
            .background(colors.bgDeep, shapes.segmented)
            .border(1.dp, colors.border, shapes.segmented)
            .padding(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        options.forEach { option ->
            val active = option.key == selectedKey
            val fg = if (active) colors.text else colors.text3
            Box(
                modifier = Modifier
                    .height(28.dp)
                    .clip(shapes.segmentedItem)
                    .background(if (active) colors.surface3 else colors.bgDeep, shapes.segmentedItem)
                    .then(
                        if (active) Modifier.border(1.dp, colors.border, shapes.segmentedItem) else Modifier
                    )
                    .clickable { onSelect(option.key) }
                    .padding(horizontal = 9.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = option.label,
                    color = fg,
                    style = type.segmented.copy(
                        fontWeight = if (active) FontWeight.W600 else FontWeight.W500
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

/**
 * `.setting-line`（styles-create.css:102）：左标题（12.5/500）+ 可选副行（10.5 / 1.45 / `--text-3`），
 * 右侧放控件（开关、分段器、值 + chevron）。相邻行之间 `border-top: 1px var(--border)`
 * （CSS 用 `.setting-line + .setting-line`，容器是 `.settings-card` 的 `overflow: hidden`）。
 *
 * @param divider 由调用方传「是不是第一行」——Compose 没有相邻兄弟选择器，
 *        所以这里把规则显式化，而不是在组件里猜索引。
 */
@Composable
fun SettingLine(
    title: String,
    modifier: Modifier = Modifier,
    sub: String? = null,
    divider: Boolean = false,
    trailing: (@Composable () -> Unit)? = null
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val dividerColor = colors.border
    Row(
        modifier = modifier
            .then(
                if (divider) Modifier.drawBehind {
                    drawRect(color = dividerColor, size = Size(size.width, 1.dp.toPx()))
                } else Modifier
            )
            .padding(horizontal = 12.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(text = title, color = colors.text, style = type.settingTitle, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub != null) {
                Text(text = sub, color = colors.text3, style = type.settingSub, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (trailing != null) trailing()
    }
}
