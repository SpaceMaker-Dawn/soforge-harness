package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/** 元信息行的一段。[amber] 对应原型 `<span class="amber">`（等待审批那一段要变橙）。 */
data class MetaItem(val text: String, val amber: Boolean = false)

/**
 * `.task-card-meta`（styles-home.css:220-225）——卡内 9px 等宽元信息行，段间是 **3px 圆点**分隔符。
 *
 * · `gap: 6px` 同时作用于内容与圆点（CSS flex 单一 gap），所以这里用 `spacedBy(6.dp)` 一项不增不减。
 * · 圆点：`width/height: 3px; border-radius: 50%; background: var(--text-3); opacity: .7`。
 * · `white-space: nowrap; overflow: hidden` → 整行单行；每段 `maxLines = 1`，末段不省略号而是整行裁切，
 *   这是 CSS 的实际行为（`overflow: hidden` 在容器上），照抄不改。
 * · 段数由调用方决定（原型固定 3 段：专家名 · 环境 · 步骤），组件不假设长度。
 */
@Composable
fun MetaRow(
    items: List<MetaItem>,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    Row(
        modifier = modifier.clipToBounds(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        items.forEachIndexed { index, item ->
            if (index > 0) {
                Box(
                    Modifier
                        .size(3.dp)
                        .clip(SoforgeTheme.shapes.pill)
                        .background(colors.text3.copy(alpha = 0.7f))
                )
            }
            Text(
                text = item.text,
                color = if (item.amber) colors.amber else colors.text3,
                style = type.metaRow,
                maxLines = 1,
                overflow = TextOverflow.Clip
            )
        }
    }
}
