package com.soforge.mobile.feature.presets

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.AgentBadge
import com.soforge.mobile.core.designsystem.component.BadgeSize
import com.soforge.mobile.core.designsystem.component.TierPill
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Preset

/**
 * 预设卡的度量（`design/mobile/styles-home.css:384-408` 逐条取字面值）。
 *
 * ⚠ **不复用 `core.designsystem.component.Card`**：`CardVariant.Preset` 对应的是发起页的
 *   `.agent-card`（r17 / padding 11-10-10-11 / min-height 112 / `:active` .975），
 *   而本页的类是 `.preset-card`（r18 / padding 11-11-0 / `:active` .978 / 底部 `.preset-foot`
 *   用 `margin: 10px -11px 0` 出血到卡边）。A 组那张表里没有这一档，硬套会同时错四处，
 *   故按 §6.2「屏专用小组件放自己包」在本包落外壳（回报偏差 3）。
 */
private object PresetCardMetrics {
    /** `.preset-card { border-radius: 18px }`。 */
    val card = RoundedCornerShape(18.dp)

    /**
     * `.preset-card { padding: 11px 11px 0 }` —— 底部 0 是给 `.preset-foot` 让位。
     * CSS 的 `margin: 10px -11px 0`（foot 出血到卡边）在 Compose 侧没有负 margin 对应物，
     * 改写成「正文 Column 带左右 11dp + foot 自己带左右 11dp」，观感同值。
     */
    val bodyPadding = PaddingValues(start = 11.dp, top = 11.dp, end = 11.dp, bottom = 0.dp)

    /** `.preset-card h3 { margin: 9px 0 2px }`。 */
    val titleTop = 9.dp
    val titleBottom = 2.dp

    /** `.preset-sum { margin-top: 6px; min-height: 47px }`（三行占位是网格对齐语义，不是装饰）。 */
    val sumTop = 6.dp
    val sumMinHeight = 47.dp

    /** `.preset-caps { gap: 4px; margin-top: 8px }` + `i { padding: 4px 6px; r999 }`。 */
    val capsGap = 4.dp
    val capsTop = 8.dp
    val capShape = RoundedCornerShape(999.dp)
    val capPadding = PaddingValues(start = 6.dp, top = 4.dp, end = 6.dp, bottom = 4.dp)

    /** `.preset-foot { margin-top: 10px; padding: 8px 11px; gap: 6px; border-top: 1px }`。 */
    val footTop = 10.dp
    val footPadding = PaddingValues(start = 11.dp, top = 8.dp, end = 11.dp, bottom = 8.dp)

    /** `.preset-foot .ic { 13px }`。 */
    val footIcon = 13.dp
}

/**
 * `.preset-card h3` 12.5px / **1.35** / 700。
 * `type.cardStrong` 同为 12.5 但字重 600 且无行高，故按 CSS 字面另建（同 `NotifRow.kt` 的
 * `NotifTitleStyle` 口径），不改 A 组 token。
 */
private val PresetTitleStyle = TextStyle(
    fontSize = 12.5.sp,
    lineHeight = 17.sp,
    fontWeight = FontWeight.W700
)

/** `.preset-caps i` 9px / line-height 1 / 500 由 [FontWeight] 给（原型是 `<i>` 非斜体，CSS 里显式 `font-style: normal`）。 */
private val CapStyle = TextStyle(fontSize = 9.sp, lineHeight = 9.sp)

/** `.preset-foot` 9.5px / text-3（非等宽：CSS 该条没有 `font-family` 声明）。 */
private val FootStyle = TextStyle(fontSize = 9.5.sp)

/**
 * 一位预设专家的卡片（`screens.js:225-232` 的 `.preset-card` 按钮）。
 *
 * · 结构逐段对 js：`preset-card-top`（[AgentBadge] md 档 + [TierPill]）→ h3 名称 →
 *   `.preset-domain`（等宽 8.5px 的 `topic · flowLabel · ratio`）→ `.preset-sum`（[summaryOf]，
 *   三行截断）→ `.preset-caps`（每枚能力一个 `<i>` 胶囊）→ `.preset-foot`（`output` + chevron）。
 * · `:active` 同时改缩放与描边（`scale(0.978)` + `--border-strong`）→ 用 [rememberPress] 的
 *   布尔态现算底色边框，这是它比 `Card` 多一档的原因。
 * · 点击**不开 Sheet 本体**：只由调用方发 `SheetSpec.preset(id)`（C 组的 `PresetSheet`）。
 * · `aria-hidden` 的徽标与 chevron 不给 contentDescription（原型图标全是装饰）。
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PresetCard(
    preset: Preset,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val press = rememberPress(pressedScale = 0.978f)
    val shape = PresetCardMetrics.card
    val dividerColor = colors.border

    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, if (press.pressed) colors.borderStrong else colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
    ) {
        Column(modifier = Modifier.padding(PresetCardMetrics.bodyPadding)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                AgentBadge(
                    icon = preset.icon,
                    tone = preset.tone,
                    size = BadgeSize.Md
                )
                TierPill(
                    label = preset.tier.wire,
                    tone = tierToneOf(preset.tier),
                    icon = PresetsCopy.TIER_ICON
                )
            }
            Text(
                text = preset.name,
                modifier = Modifier
                    .padding(top = PresetCardMetrics.titleTop, bottom = PresetCardMetrics.titleBottom)
                    .fillMaxWidth(),
                color = colors.text,
                style = PresetTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = domainLineOf(preset),
                color = colors.text3,
                style = type.tierPill,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = summaryOf(preset),
                modifier = Modifier
                    .padding(top = PresetCardMetrics.sumTop)
                    .defaultMinSize(minHeight = PresetCardMetrics.sumMinHeight),
                color = colors.text2,
                style = type.settingSub,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
            if (preset.caps.isNotEmpty()) {
                FlowRow(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = PresetCardMetrics.capsTop),
                    horizontalArrangement = Arrangement.spacedBy(PresetCardMetrics.capsGap),
                    verticalArrangement = Arrangement.spacedBy(PresetCardMetrics.capsGap)
                ) {
                    preset.caps.forEach { cap ->
                        Text(
                            text = cap,
                            modifier = Modifier
                                .clip(PresetCardMetrics.capShape)
                                .background(colors.bgDeep, PresetCardMetrics.capShape)
                                .border(1.dp, colors.border, PresetCardMetrics.capShape)
                                .padding(PresetCardMetrics.capPadding),
                            color = colors.text3,
                            style = CapStyle,
                            maxLines = 1
                        )
                    }
                }
            }
        }
        // CSS 的 margin: 10px -11px 0（出血 + 上边框）→ 顶边用 drawBehind 画一条，左右不再依赖父 padding
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = PresetCardMetrics.footTop)
                .drawBehind {
                    drawRect(color = dividerColor, size = Size(size.width, 1.dp.toPx()))
                }
                .padding(PresetCardMetrics.footPadding),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = preset.output,
                modifier = Modifier.weight(1f),
                color = colors.text3,
                style = FootStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            SoforgeIcon(
                name = PresetsCopy.FOOT_ICON,
                size = PresetCardMetrics.footIcon,
                tint = colors.text3
            )
        }
    }
}
