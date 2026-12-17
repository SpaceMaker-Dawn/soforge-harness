package com.soforge.mobile.feature.tasks

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.background
import com.soforge.mobile.core.designsystem.component.AgentBadge
import com.soforge.mobile.core.designsystem.component.BadgeSize
import com.soforge.mobile.core.designsystem.component.MetaItem
import com.soforge.mobile.core.designsystem.component.MetaRow
import com.soforge.mobile.core.designsystem.component.StatusPill
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.Tone

/** `.task-card` 的度量（styles-home.css:209-226）。 */
private object TaskCardMetrics {
    /** `border-radius: 17px`（与 `shapes.card` 同值，此处按 CSS 字面钉住，不借 token 名）。 */
    val shape = RoundedCornerShape(17.dp)

    /** `padding: 12px` / `gap: 10px`。 */
    val padding = 12.dp
    val gap = 10.dp

    /** 卡内顶行 `gap: 6px`（`.task-card-top`）。 */
    val topGap = 6.dp

    /** 尾部 `> .ic { width: 15px; height: 15px }`。 */
    val chevron = 15.dp
}

/**
 * 一张任务卡（`screens.js:184-197` 的 `cards` 模板 + `.task-card` 一族样式）。
 *
 * · 结构 = 徽标（`badge(r.agent,'md')` → [BadgeSize.Md] 36dp）+ 主列（权重 1）+ 尾部 chevron 15dp，
 *   同行 `gap: 10px` 且垂直居中（CSS `display:flex; align-items:center`）。
 * · 标题 13.5/**600**：`type.cardTitle` 是 13.5/17/**700**，这里按 `.task-card-title` 的字面重量
 *   `copy` 成 600——不改 A 组 token，只在包内取值。
 * · 元信息行用共享件 [MetaRow]（它就是照 `.task-card-meta` 建的：9px 等宽 + 3px 圆点 + `gap: 6px`）；
 *   `waiting` 时第三段转琥珀，对应 `screens.js:193` 的 `class="${waiting ? 'amber' : ''}"`。
 * · 状态胶囊走 [StatusPill]` (RunStatus)` 重载，传入的是**两轴合一**的
 *   [RunStatus.metaOf]` (status, outcome)`（js 的 `runStatusMeta`，`core.js:79-85`）。
 * · `:active` 只做 `scale(0.988)`（styles-home.css:215 的另一半是 `border-color: --border-strong`，
 *   需要 interaction 驱动重绘，A 组的 `Card` 同样没做——观感差登记在回报，不在此擅自扩共享件）。
 * · 点击 = js 的 `data-action="open-run" data-id`，导航出口由调用方给（本文件不碰 NavController）。
 */
@Composable
internal fun TaskRunCard(
    run: Run,
    agent: Preset?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = TaskCardMetrics.shape
    val press = rememberPress(pressedScale = 0.988f)
    val meta = RunStatus.metaOf(run.status, run.outcome)
    val waiting = run.status == RunStatus.WaitingApproval
    val stepText = when {
        waiting -> TasksCopy.STEP_WAITING
        run.status == RunStatus.Running -> TasksCopy.STEP_RUNNING
        else -> stringResource(meta.labelRes)
    }
    // envLabel 空串时回落环境 wire（js 的 `r.envLabel || r.env`，screens.js:193）
    val envText = run.envLabel.ifEmpty { run.env.wire }

    Row(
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
            .padding(TaskCardMetrics.padding),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(TaskCardMetrics.gap)
    ) {
        AgentBadge(
            icon = agent?.icon,
            tone = agent?.tone ?: Tone.Neutral,
            size = BadgeSize.Md
        )
        Column(modifier = Modifier.weight(1f)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(TaskCardMetrics.topGap)
            ) {
                Text(
                    text = run.title,
                    modifier = Modifier.weight(1f),
                    color = colors.text,
                    style = type.cardTitle.copy(fontWeight = FontWeight.W600),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                StatusPill(status = meta)
            }
            Text(
                text = run.goal,
                modifier = Modifier.padding(top = 4.dp),
                color = colors.text3,
                style = type.body2,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            MetaRow(
                items = listOf(
                    MetaItem(text = agent?.name ?: run.agent),
                    MetaItem(text = envText),
                    MetaItem(text = stepText, amber = waiting)
                ),
                modifier = Modifier.padding(top = 8.dp)
            )
        }
        SoforgeIcon(
            name = "chevron-right",
            modifier = Modifier.size(TaskCardMetrics.chevron),
            tint = colors.text3
        )
    }
}
