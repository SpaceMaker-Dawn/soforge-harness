package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * 卡片变体。**没有 `.card` 这个类**（原型实测类名见每条注），因此按类名建档，不自造通用卡。
 *
 * | 变体 | 原型类 | padding | radius | min-height | `:active` |
 * | --- | --- | --- | --- | --- | --- |
 * | [Preset] | `.agent-card`（styles-create.css:18-24） | 11/10/10/11 | 17 | 112px | scale .975 |
 * | [Row] | `.task-card`（styles-home.css:209-215） | 12 四边 | 17 | — | scale .988 + 描边转 strong |
 * | [Quick] | `.quick-card`（styles-home.css:159-164） | 11/12/12/12 | 17 | — | scale .97 + 描边转 strong |
 * | [File] | `.file-card`（styles-home.css:288-293） | 9/9/10/9 | 18 | — | scale .975 + 描边转 strong |
 * | [Plain] | `.settings-card`（styles-create.css:100） | 0（行自己带） | 17 | — | 无（容器不可点） |
 *
 * 五档的底色与描边**完全一致**（`--surface` + `1px --border`），差异只在上面三列，
 * 所以本文件只做「底 + 边 + 圆角 + 内间距 + 按压缩放」这一件事，
 * 内部排布（Row / Column / 网格）一律交回调用方——否则就会变成什么都塞的通用卡。
 */
enum class CardVariant { Preset, Row, Quick, File, Plain }

/** 各档的 padding / radius / 按压缩放，逐档取自上表。 */
object CardMetrics {
    fun padding(variant: CardVariant): PaddingValues = when (variant) {
        CardVariant.Preset -> PaddingValues(start = 11.dp, top = 10.dp, end = 10.dp, bottom = 10.dp)
        CardVariant.Row -> PaddingValues(12.dp)
        CardVariant.Quick -> PaddingValues(start = 11.dp, top = 12.dp, end = 12.dp, bottom = 12.dp)
        CardVariant.File -> PaddingValues(start = 9.dp, top = 9.dp, end = 9.dp, bottom = 10.dp)
        CardVariant.Plain -> PaddingValues(0.dp)
    }

    /** 原型每档 `:active` 的缩放值不同（见类注释表格），不是统一 0.97。 */
    fun pressedScale(variant: CardVariant): Float = when (variant) {
        CardVariant.Preset, CardVariant.File -> 0.975f
        CardVariant.Row -> 0.988f
        CardVariant.Quick -> 0.97f
        CardVariant.Plain -> 1f
    }

    /** `.agent-card { min-height: 112px }`，其余档无最小高。 */
    val presetMinHeight = 112.dp
}

/**
 * 卡片外壳。[onClick] = null 时不套 `clickable`（`.settings-card` 就是纯容器）。
 *
 * · `.agent-card.is-selected`（styles-create.css:25-28）的选中态**不在这里做**：
 *   它要改的是 border/background 两值且和 `agent-check` 联动，属发起页私有语义，
 *   由 `feature/create` 传 [modifier] 或在内部自绘（§2.7：designsystem 不出现业务态）。
 * · 阴影 `--shadow-card` 有负 spread，`Modifier.shadow` 无 spread 参数 → 不做（RISK-07 / §3.3 末注）。
 */
@Composable
fun Card(
    modifier: Modifier = Modifier,
    variant: CardVariant = CardVariant.Row,
    onClick: (() -> Unit)? = null,
    contentAlignment: Alignment = Alignment.TopStart,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val shape = if (variant == CardVariant.File) shapes.fileCard else shapes.card
    val press = rememberPress(CardMetrics.pressedScale(variant))

    val base = modifier
        .then(if (onClick != null) press.modifier else Modifier)
        .then(
            if (variant == CardVariant.Preset) Modifier.defaultMinSize(minHeight = CardMetrics.presetMinHeight)
            else Modifier
        )
        .clip(shape)
        .background(colors.surface, shape)
        .border(1.dp, colors.border, shape)
        .padding(CardMetrics.padding(variant))

    Box(
        modifier = if (onClick != null) {
            base.clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
        } else {
            base
        },
        contentAlignment = contentAlignment,
        content = content
    )
}
