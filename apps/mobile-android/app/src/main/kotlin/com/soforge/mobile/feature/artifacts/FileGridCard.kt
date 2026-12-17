package com.soforge.mobile.feature.artifacts

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.icon.SoforgeIcons
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.ArtifactType
import com.soforge.mobile.core.model.PreviewKind
import com.soforge.mobile.core.model.Tone

/** 产物卡的度量（styles-home.css:255-322 逐条取字面值）。 */
private object FileCardMetrics {
    val card = RoundedCornerShape(18.dp)
    val thumb = RoundedCornerShape(12.dp)
    val featured = RoundedCornerShape(20.dp)
    val badge = RoundedCornerShape(6.dp)
    val thumbBadge = RoundedCornerShape(8.dp)

    /** `.file-thumb { height: 80px; padding: 11px 10px 0 }`。 */
    val thumbHeight = 80.dp
    val badgeSize = 24.dp
    val badgeIcon = 13.dp

    /** `.featured-thumb { width: 108px; height: 98px }`。 */
    val featThumbWidth = 108.dp
    val featThumbHeight = 98.dp

    /** `.mini-frames { padding: 9px 0 0 10px; gap: 5px }`，每格 `width: 26px; aspect-ratio: 3/4`。 */
    val frameWidth = 26.dp
    val framesGap = 5.dp
}

/**
 * `.file-thumb` 内的**装饰性**占位缩略（`screens.js:270-285` 的 `thumbHtml(a)`）。
 *
 * 原型这些格子是纯 CSS 骨架条（不含真实像素），故 Compose 侧照形制画矩形即可，
 * **不**引图片加载库（§2.1「不做 Coil」）。四条分支按 js 的短路次序落：
 * `gallery || type==image` → 三格相册；`table || type==data` → 18 格表格；
 * `diff` → 六行代码条；其余 → 六行文本条。
 * js 里写死的行宽（58% / 92% / …）在此取同值分数。
 */
@Composable
private fun ArtifactThumbBody(artifact: Artifact) {
    val colors = SoforgeTheme.colors
    val gallery = artifact.previewKind == PreviewKind.Gallery || artifact.type == ArtifactType.Image
    val table = artifact.previewKind == PreviewKind.Table || artifact.type == ArtifactType.Data

    when {
        gallery -> Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            repeat(3) { i ->
                val accent = i == 2
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .aspectRatio(3f / 4f)
                        .clip(RoundedCornerShape(5.dp))
                        .background(
                            if (accent) colors.violetSoft else colors.limeSoft,
                            RoundedCornerShape(5.dp)
                        )
                        .border(
                            1.dp,
                            if (accent) colors.violetLine else colors.limeLine,
                            RoundedCornerShape(5.dp)
                        )
                )
            }
        }

        table -> Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            // 18 格 = 6 行 × 3 列（列宽 0.8fr / 1.3fr / 0.6fr），每 3 列一行；
            // CSS 的 nth-child(3n+1) 即每行首格取琥珀 0.5 透明。
            repeat(6) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Box(
                        modifier = Modifier
                            .weight(0.8f)
                            .height(7.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(colors.amber.copy(alpha = 0.5f), RoundedCornerShape(3.dp))
                    )
                    Box(
                        modifier = Modifier
                            .weight(1.3f)
                            .height(7.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(colors.borderStrong.copy(alpha = 0.7f), RoundedCornerShape(3.dp))
                    )
                    Box(
                        modifier = Modifier
                            .weight(0.6f)
                            .height(7.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(colors.borderStrong.copy(alpha = 0.7f), RoundedCornerShape(3.dp))
                    )
                }
            }
        }

        artifact.previewKind == PreviewKind.Diff -> Column(
            modifier = Modifier.padding(top = 1.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            ThumbCodeLine(colors.violet.copy(alpha = 0.45f), 0.38f, 4.dp)
            ThumbCodeLine(colors.borderStrong, 0.78f, 4.dp)
            ThumbCodeLine(colors.diffDelBg, 0.62f, 5.dp)
            ThumbCodeLine(colors.diffAddBg, 0.86f, 5.dp)
            ThumbCodeLine(colors.borderStrong, 0.54f, 4.dp)
            ThumbCodeLine(colors.violet.copy(alpha = 0.45f), 0.42f, 4.dp)
        }

        else -> Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
            ThumbLine(colors.text3.copy(alpha = 0.55f), 0.58f, 5.dp)
            ThumbLine(colors.borderStrong, 0.92f, 3.dp)
            ThumbLine(colors.borderStrong, 0.80f, 3.dp)
            ThumbLine(colors.sky.copy(alpha = 0.65f), 0.46f, 3.dp)
            ThumbLine(colors.borderStrong, 0.86f, 3.dp)
            ThumbLine(colors.borderStrong, 0.64f, 3.dp)
        }
    }
}

@Composable
private fun ThumbLine(color: Color, widthFraction: Float, height: Dp) {
    Box(
        modifier = Modifier
            .fillMaxWidth(widthFraction)
            .height(height)
            .clip(RoundedCornerShape(999.dp))
            .background(color, RoundedCornerShape(999.dp))
    )
}

/** `.thumb-code span`：r2（非 999），且 add/del 两档另有 5dp 高。 */
@Composable
private fun ThumbCodeLine(color: Color, widthFraction: Float, height: Dp) {
    Box(
        modifier = Modifier
            .fillMaxWidth(widthFraction)
            .height(height)
            .clip(RoundedCornerShape(2.dp))
            .background(color, RoundedCornerShape(2.dp))
    )
}

/**
 * 一张文件卡（`screens.js:319-324` + `.file-card` styles-home.css:288-322）。
 *
 * · `:active` `scale(0.975)`（`:293`）；同 `.task-card` 只落缩放，描边态不做。
 * · 标题 `-webkit-line-clamp: 2` + `min-height: 35px` → `maxLines = 2` + `heightIn(min = 35.dp)`；
 *   12.5px / 1.4 / 600 在 `type` 表里没有同值项（`cardStrong` 无行高、`cardMeta` 是 10px），
 *   故按 CSS 字面建 `TextStyle`，不改 A 组 token。
 * · 底部 `.file-meta` 是 `space-between`，首格 ellipsis、末格不缩。
 */
@Composable
internal fun FileGridCard(
    artifact: Artifact,
    agentName: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = FileCardMetrics.card
    val press = rememberPress(pressedScale = 0.975f)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(start = 9.dp, top = 9.dp, end = 9.dp, bottom = 10.dp)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(FileCardMetrics.thumbHeight)
                .clip(FileCardMetrics.thumb)
                .background(colors.bgDeep, FileCardMetrics.thumb)
                .border(1.dp, colors.border, FileCardMetrics.thumb)
                .padding(start = 10.dp, end = 10.dp, top = 11.dp)
        ) {
            ArtifactThumbBody(artifact)
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 7.dp, bottom = 7.dp)
                    .size(FileCardMetrics.badgeSize)
                    .clip(FileCardMetrics.thumbBadge)
                    .background(colors.surface2, FileCardMetrics.thumbBadge)
                    .border(1.dp, colors.border, FileCardMetrics.thumbBadge),
                contentAlignment = Alignment.Center
            ) {
                SoforgeIcon(
                    name = SoforgeIcons.typeIcon(artifact.type.wire),
                    size = FileCardMetrics.badgeIcon,
                    tint = colors.text2
                )
            }
        }
        Text(
            text = artifact.filename,
            color = colors.text3,
            style = type.tierPill,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = artifact.title,
            modifier = Modifier
                .padding(top = 4.dp)
                .heightIn(min = 35.dp),
            color = colors.text,
            style = FileTitleStyle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = agentName,
                modifier = Modifier.weight(1f, fill = false),
                color = colors.text3,
                style = type.cardMeta.copy(fontSize = 9.5.sp),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = artifact.time,
                color = colors.text3,
                style = type.cardMeta.copy(fontSize = 9.5.sp),
                maxLines = 1
            )
        }
    }
}

/** `.file-title` 的 12.5px / 1.4（=17.5sp）/ 600（styles-home.css:316-319；`type` 表无同值项，按 CSS 字面建）。 */
private val FileTitleStyle = TextStyle(
    fontSize = 12.5.sp,
    lineHeight = 17.5.sp,
    fontWeight = FontWeight.W600
)

/**
 * 精选产物卡（`screens.js:304-314` + `.featured-artifact` styles-home.css:255-280）。
 *
 * · CSS `background: linear-gradient(150deg, --surface-2, --surface)` → `Brush.linearGradient` 的
 *   **默认对角**（左上→右下）近似：CSS 的 150deg 接近自上而下偏右，Compose 的两色重载不接受角度，
 *   角度差登记为观感近似（RISK-07 同类）。`::after` 的径向光晕不移植。
 * · 类型徽标三档色位（`:271-273`）：image=lime / doc=sky / data=amber，
 *   一律走 [com.soforge.mobile.core.designsystem.theme.toneOf] 取三件套，不写死 token。
 * · 右侧 `.featured-thumb` 是定宽 108×98 的 `--bg-deep` 框，内部 `.mini-frames` 三格；
 *   js 里这三格是**装饰**（`<i style="--r:3/4">`），真实预览属 C 组的 artifact Sheet。
 * · 点击 = `open-artifact` → 调用方发 [com.soforge.mobile.feature.sheet.SheetSpec] 的 artifact 型。
 */
@Composable
internal fun FeaturedArtifactCard(
    artifact: Artifact,
    agentName: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = FileCardMetrics.featured
    val press = rememberPress(pressedScale = 0.988f)
    val spec = when (artifact.type) {
        ArtifactType.Image -> colors.toneOf(Tone.Lime)
        ArtifactType.Doc -> colors.toneOf(Tone.Sky)
        ArtifactType.Data -> colors.toneOf(Tone.Amber)
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .background(
                Brush.linearGradient(listOf(colors.surface2, colors.surface)),
                shape
            )
            .border(1.dp, colors.borderStrong, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(11.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = artifact.typeLabel,
                modifier = Modifier
                    .height(21.dp)
                    .clip(FileCardMetrics.badge)
                    .background(spec.container, FileCardMetrics.badge)
                    .border(1.dp, spec.line, FileCardMetrics.badge)
                    .padding(horizontal = 7.dp),
                color = spec.text,
                style = type.tierPill.copy(fontWeight = FontWeight.W500, letterSpacing = 0.04.em),
                maxLines = 1
            )
            Text(
                text = artifact.title,
                modifier = Modifier.padding(top = 8.dp, bottom = 3.dp),
                color = colors.text,
                style = type.sectionTitle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = artifact.meta + ArtifactsCopy.SEPARATOR + ArtifactsCopy.FEATURED_TAIL,
                color = colors.text2,
                style = type.body2,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Row(
                modifier = Modifier.padding(top = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(text = agentName, color = colors.text3, style = type.metaRow, maxLines = 1)
                Text(text = "·", color = colors.text3, style = type.metaRow)
                Text(text = artifact.time, color = colors.text3, style = type.metaRow, maxLines = 1)
                Text(text = "·", color = colors.text3, style = type.metaRow)
                Text(text = artifact.size, color = colors.text3, style = type.metaRow, maxLines = 1)
            }
        }
        Box(
            modifier = Modifier
                .width(FileCardMetrics.featThumbWidth)
                .height(FileCardMetrics.featThumbHeight)
                .clip(FileCardMetrics.thumb)
                .background(colors.bgDeep, FileCardMetrics.thumb)
                .border(1.dp, colors.border, FileCardMetrics.thumb)
        ) {
            // `.featured-thumb { padding: 10px 0 0 }` + `.mini-frames { padding: 9px 0 0 10px }`
            // → 嵌套两层在 Compose 里等价于一次相加：顶 19dp、始 10dp（CSS 的 gap 5px 单列在 framesGap）
            Row(
                modifier = Modifier.padding(top = 19.dp, start = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(FileCardMetrics.framesGap)
            ) {
                repeat(3) { i ->
                    val accent = i == 2
                    Box(
                        modifier = Modifier
                            .width(FileCardMetrics.frameWidth)
                            .aspectRatio(3f / 4f)
                            .clip(RoundedCornerShape(6.dp))
                            .background(
                                if (accent) colors.violetSoft else colors.limeSoft,
                                RoundedCornerShape(6.dp)
                            )
                            .border(
                                1.dp,
                                if (accent) colors.violetLine else colors.limeLine,
                                RoundedCornerShape(6.dp)
                            )
                    )
                }
            }
        }
    }
}
