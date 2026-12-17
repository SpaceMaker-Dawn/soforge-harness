package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.Tone

/**
 * `.tier-pill`（styles-home.css:329-335）：高 20 / padding 0 7 / gap 3 / 胶囊 /
 * `font-family: var(--font-mono); font-size: 8.5px`（**没有** font-weight → 常规 400）/ 图标 11。
 *
 * · CSS 只声明 `lime` / `amber` 两档 tone（对应 `TIERS.full-access.tone='lime'`、
 *   `TIERS.ask.tone='amber'`），但形制与 `.status-pill` 完全同构，所以仍走 [toneOf] 统一映射：
 *   日后加档不会再犯「lime 直接用族色当前景色」那个错（§8 D-12）。
 * · 默认 `border: 1px solid transparent`，与 [AgentBadge] 同理始终占 1dp 边。
 * · 图标固定 `shield`（js/screens.js:41 `tierPill()` 里写死）。
 */
@Composable
fun TierPill(
    label: String,
    tone: Tone,
    modifier: Modifier = Modifier,
    icon: String? = "shield"
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val spec = colors.toneOf(tone)
    Row(
        modifier = modifier
            .height(20.dp)
            .clip(shapes.pill)
            .background(spec.container, shapes.pill)
            .border(1.dp, spec.line, shapes.pill)
            .padding(horizontal = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        if (icon != null) SoforgeIcon(name = icon, size = 11.dp, tint = spec.text)
        Text(
            text = label,
            color = spec.text,
            style = type.tierPill,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
