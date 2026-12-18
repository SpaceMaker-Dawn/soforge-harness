package com.soforge.mobile.feature.create

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * `.create-dock`（`design/mobile/js/screens.js:544-547`，styles-create.css:140-149）——
 * 发起页底部的摘要行 + 启动按钮，落进 [com.soforge.mobile.core.designsystem.component.AppScaffold]
 * 的 `footer` 槽（A 组该槽的注释就是「在 `.scroll-root` 之后、TabBar 之前」，与本屏同序）。
 *
 * · `backdrop-filter: blur(18px)` 不移植（RISK-07）：`--nav-bg` 本身带透明度，观感近似已够，
 *   差值与顶栏/TabBar 的模糊一起登记。
 * · 摘要行的 `<i></i>` 是 3×3 圆点分隔（CSS `border-radius: 50%`），不是文字「·」——
 *   这里用 [Modifier.size] 的实心圆补齐，段数与 js 完全一致（5 段 4 点）。
 * · 行是 `justify-content: center` + `white-space: nowrap` + `text-overflow: ellipsis`（段内裁切）：
 *   这里用 `spacedBy(6.dp, CenterHorizontally)` 同时复刻「居中」与「6dp 段距」；窄屏下 Compose 会
 *   把剩余宽度压给后段、只省略末段，与 CSS 的整行裁切不同轴（差别仅在极窄视口），登记回报偏差 13。
 */
@Composable
internal fun CreateDock(
    summary: List<String>,
    ctaLabel: String,
    onLaunch: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val hairline = colors.border

    Column(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(color = colors.navBg)
                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
            }
            .navigationBarsPadding()
            .padding(start = 18.dp, top = 9.dp, end = 18.dp, bottom = 15.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)
        ) {
            summary.forEachIndexed { index, segment ->
                // js 的 `<i></i>` 只在段**之间**出现（5 段 4 点），首段前不放点
                if (index > 0) SummaryDot()
                Text(
                    text = segment,
                    color = colors.text3,
                    style = type.metaRow.copy(fontSize = 9.sp),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        // `.create-cta`：width 100% / min-height 48 / r15 / 13.5px（:149）。圆角沿用共享 Btn 的 r14，
        // 差 1dp 不值得为它 fork 一枚按钮（回报偏差 14）。
        Btn(
            text = ctaLabel,
            onClick = onLaunch,
            modifier = Modifier.fillMaxWidth(),
            variant = BtnVariant.Primary,
            icon = CreateCopy.CTA_ICON,
            block = true,
            minHeight = 48.dp,
            textStyle = type.button.copy(fontSize = 13.5.sp)
        )
    }
}

/** `.create-summary-line i`：3×3 的 `--text-3` 圆点。 */
@Composable
private fun SummaryDot(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Box(
        modifier = modifier
            .size(3.dp)
            .background(colors.text3, CircleShape)
    )
}
