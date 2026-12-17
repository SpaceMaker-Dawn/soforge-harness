package com.soforge.mobile.feature.run

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.StatusPill
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus

/**
 * 运行页顶部的两条「非滚动」条（`design/mobile/js/screens.js:773` 的 `.run-title-wrap` 与
 * `:776-779` 的 `.run-status-strip`）。两枚都放在本文件：它们同属「标题/状态」带，
 * 且 §6.2 给本包的这条命名就是 `SegRail.kt`。
 *
 * 未移植项（都登记在回报）：
 * · `.seg-rail i.current` 的 `animation: softPulse 1.8s`（styles-run.css:30）——脉动是纯装饰，
 *   且与 `motion=Reduced` 联动（§3.3），骨架只落静态色（回报偏差 21）。
 * · `.run-status-strip` 的 `border-radius: 16px` 与 `A 组 shapes` 无同档 → 就地 [RoundedCornerShape]
 *   （与 create 页的 r15/r17 同一取舍，回报偏差 14）。
 */

/** `.run-title-wrap`（styles-run.css:5-14）：h1 = 任务标题，p = sky 圆点 + 「专家名 · 环境名」。 */
@Composable
internal fun RunTitleBlock(
    title: String,
    agentName: String,
    envLabel: String,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Column(modifier = modifier.padding(start = 3.dp)) {
        Text(
            text = title,
            color = colors.text,
            style = type.topbarTitle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(5.dp)
                    .background(colors.sky, CircleShape)
            )
            // CSS 的 nowrap + ellipsis 落在 span 上（:325 的结构补则）→ 只让文本段省略、圆点不缩
            Text(
                text = agentName + RunCopy.RUN_TITLE_SEP + envLabel,
                modifier = Modifier.weight(1f),
                color = colors.text3,
                style = type.metaRow,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/**
 * `.run-status-strip`（`:16-30`）：第一行是状态胶囊 + 「关键步骤 N/M」+ 已用时，第二行是分段进度条。
 * [elapsed] 由屏侧取 `com.soforge.mobile.core.state.RunTicker` 的
 * `Run.rememberElapsedLabel(repository)`（§7 RISK-04：只有 `elapsedSec` 与 `timerStartedAt`
 * 是真值轴，本包不再复制一条读数口径）。
 */
@Composable
internal fun RunStatusStrip(
    run: Run,
    elapsed: String,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = RoundedCornerShape(16.dp)
    val meta = doneClamped(run.doneSteps, run.totalSteps)
    // js 的 pill(run) 读 runStatusMeta（status==stopped 或 outcome==stopped 都算已停止，§8 D-07）
    val shown = RunStatus.metaOf(run.status, run.outcome)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            StatusPill(shown)
            Text(
                text = RunCopy.RAIL_LABEL + meta + RunCopy.RAIL_SEP + run.totalSteps,
                color = colors.text2,
                style = type.metaRow.copy(fontSize = 9.5.sp),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            // `.rss-elapsed { margin-left: auto }`（:24）→ 前置 Spacer 吃剩余宽
            Spacer(modifier = Modifier.weight(1f))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                // `.rss-elapsed .ic { width: 12px }`（:26）
                SoforgeIcon(name = RunCopy.ELAPSED_ICON, size = 12.dp, tint = colors.text3)
                Text(
                    text = elapsed,
                    color = colors.text3,
                    style = type.metaRow.copy(fontSize = 9.5.sp),
                    maxLines = 1
                )
            }
        }
        SegRail(states = segRailStates(meta, run.totalSteps, run.status))
    }
}

/** `.seg-rail`（`:27-30`）：`totalSteps` 段等分、3dp 高、3dp 间距。 */
@Composable
internal fun SegRail(states: List<SegState>, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val shape = RoundedCornerShape(999.dp)

    if (states.isEmpty()) return

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(3.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        states.forEach { state ->
            val fill = when (state) {
                SegState.Done -> colors.accentText
                SegState.Current -> colors.amber
                SegState.Idle -> colors.surface3
            }
            Box(modifier = Modifier.weight(1f).fillMaxHeight().clip(shape).background(fill, shape))
        }
    }
}
