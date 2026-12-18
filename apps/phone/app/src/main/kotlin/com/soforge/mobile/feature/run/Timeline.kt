package com.soforge.mobile.feature.run

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.RunStep

/**
 * 运行页时间线（蓝本 `design/mobile/js/screens.js:649-743` 的 `renderStep` 外层 + `:780-783`
 * 的 `.scroll-root.run-scroll`，样式 `design/mobile/styles-run.css:32-71`）。
 *
 * 三条落法（都要在回报里点名）：
 * · **滚动容器取 [LazyColumn]**，不用 A 组 [com.soforge.mobile.core.designsystem.component.ScrollRoot]：
 *   §9 Q-12 取「深链定位步骤＝做」，`focusStepId` 需要按索引滚动（`LazyListState.animateScrollToItem`），
 *   `ScrollRoot` 的 `ScrollState` 只能按像素滚、拿不到行偏移。左右 18dp / 上 2dp 的内缩
 *   仍由 [com.soforge.mobile.core.designsystem.component.AppScaffold] 的内容列给出（与原型 `.scroll-root`
 *   同轴）；`.run-scroll` 把 CSS 的 `padding-top: 2px` 覆成 5px，故 [contentPadding] 只补差值 3dp。
 *   回报偏差 23：`.run-scroll` 的 `padding-bottom: 22px` 与外壳给的 28dp 不同档，负 padding 不可取
 *   → 底距沿用外壳的 28dp（多 6dp）。
 *   回报偏差 20：js 是**整段 innerHTML 重绘**，Compose 侧改成按 step id 稳定 key 的定向重组。
 * · `.tl-item::before` 的连接线（:52-55）画在**条目自身的 drawBehind** 上（CSS 的绝对定位伪元素同轴），
 *   末条不画（`:55` 的 `:last-child`）。线段会压过 `bottom: -3px` 越界到下一条——Compose 不裁剪
 *   drawBehind，行为一致；`.tl-node` 的 `z-index: 1`（:58）在这里等价于「子项晚于父项绘制」。
 * · `.tl-item.is-new` 的 `stepIn` 入场 + `--enter-delay` 阶梯（:69 / `screens.js:650-655`）**不移植**
 *   （回报偏差 19），`.tl-item.flash` 的 `flashRing` 同理（:70-71）。
 */

/** `.tl-node`（:57-67）。 */
private val NodeShape = RoundedCornerShape(9.dp)

/** `.jump-banner` r14（:33-40）。 */
private val JumpShape = RoundedCornerShape(14.dp)

/** `.jump-banner`：11.5 / W600 / amber（:36）。 */
private val JumpStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W600)

/** `.time-divider`：mono 9 / 0.04em / text-3（:42-45）。 */
private val TimeDividerStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono, letterSpacing = 0.04.em)

/**
 * 时间线的动作集（js 侧散在 `data-action` 上的六个分支，见 `js/app.js:29-62`）。
 * 打包成一枚是为了让 [RunTimeline] 与 [ApprovalCard] 不必各挂七个回调参数。
 */
internal class TimelineActions(
    /** `toggle-step`（js/flows2.js:411-418）。 */
    val onToggleStep: (String) -> Unit,
    /** `open-artifact`：只发 [SheetSpec] 的 `artifact`（Sheet 本体属 C 组）。 */
    val onOpenArtifact: (String) -> Unit,
    /** `jump-approval`（js/flows2.js:376-390）：滚到该审批所在条目。 */
    val onJumpApproval: (String) -> Unit,
    /** `approval-approve` / `approval-reject`：直接落库，无 Sheet（js/app.js:53-56）。 */
    val onApprove: (String) -> Unit,
    val onReject: (String) -> Unit,
    /** `approval-modify` / `open-approval-detail`：开 Sheet（js/app.js:57 / :52）。 */
    val onModify: (String) -> Unit,
    val onApprovalDetail: (String) -> Unit,
    /** 审批卡在暂停态下的「恢复运行」按钮复用 `composer-main`（js/screens.js:702）。 */
    val onResumeRun: () -> Unit
)

/**
 * 要渲染的步骤序列（js `screens.js:690` 的 `if (!apr) return ''`：外键指不到审批时**整条**不出现，
 * 连 `.tl-node` 圆点一起丢）。屏侧定位 [focusStepId] 也走这一枚，保证索引一致。
 */
internal fun visibleSteps(run: Run, approvals: Map<String, Approval>): List<RunStep> =
    run.steps.filter { step -> step !is RunStep.Approval || approvals.containsKey(step.approvalId) }

/** 审批步骤的外键解析（js `state.approvals[step.approvalId]`）。 */
internal fun approvalOf(step: RunStep, approvals: Map<String, Approval>): Approval? =
    (step as? RunStep.Approval)?.let { approvals[it.approvalId] }

/**
 * 运行页正文滚动区（`.scroll-root.run-scroll`：jump-banner → time-divider → timeline）。
 * [listState] 由屏侧持有（`focusStepId` 与「新步骤到达时贴底」两处都要滚）。
 */
@Composable
internal fun RunTimeline(
    run: Run,
    approvals: Map<String, Approval>,
    artifacts: List<Artifact>,
    expandedStepIds: Set<String>,
    pending: Approval?,
    actions: TimelineActions,
    listState: LazyListState,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val paused = run.status == RunStatus.Paused
    val steps = visibleSteps(run, approvals)
    // `.jump-banner` 的出现条件（:781）：待审批态 **且** 本运行有 pending 审批
    val jump = if (run.status == RunStatus.WaitingApproval) pending else null

    LazyColumn(
        modifier = modifier.fillMaxWidth(),
        state = listState,
        contentPadding = PaddingValues(top = 3.dp)
    ) {
        if (jump != null) {
            item(key = "${run.id}-jump") {
                JumpBanner(title = jump.title, onClick = { actions.onJumpApproval(jump.id) })
            }
        }
        item(key = "${run.id}-divider") {
            TimeDivider(text = run.timeDivider.ifEmpty { RunCopy.TIME_DIVIDER_FALLBACK })
        }
        itemsIndexed(steps, key = { _, step -> step.id }) { index, step ->
            val approval = approvalOf(step, approvals)
            TimelineItem(
                step = step,
                last = index == steps.lastIndex,
                hairline = colors.border
            ) {
                StepMain(
                    step = step,
                    approval = approval,
                    runPaused = paused,
                    artifacts = artifacts,
                    expandedStepIds = expandedStepIds,
                    actions = actions
                )
            }
        }
    }
}

/** `.tl-item`（:49-55）：28dp 圆点列 + `minmax(0,1fr)` 正文列，列间距 9dp，条目下内距 10dp。 */
@Composable
private fun TimelineItem(
    step: RunStep,
    last: Boolean,
    hairline: Color,
    modifier: Modifier = Modifier,
    main: @Composable () -> Unit
) {
    val spec = nodeSpecOf(step)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(if (last) Modifier else Modifier.timelineConnector(hairline))
            .padding(bottom = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        // `.tl-rail { justify-content: center }`（:56）
        Box(modifier = Modifier.width(28.dp), contentAlignment = Alignment.TopCenter) {
            TimelineNode(spec = spec)
        }
        Column(modifier = Modifier.weight(1f).padding(top = 1.dp)) {
            main()
        }
    }
}

/** `.tl-item::before`（:52-54）：x=13.5、top=29、bottom=-3 的 1px 竖线。 */
private fun Modifier.timelineConnector(color: Color): Modifier = drawBehind {
    val x = 13.5.dp.toPx()
    drawLine(
        color = color,
        start = Offset(x, 29.dp.toPx()),
        end = Offset(x, size.height + 3.dp.toPx()),
        strokeWidth = 1.dp.toPx()
    )
}

/**
 * `.tl-node`（:57-67）：27dp 圆点 + 14dp 图标，五档类名各自的底色/字色/描边。
 * `.summary` 的 `box-shadow: 0 0 0 4px` 是**外扩环**（不参与布局）→ 用 [Modifier.drawBehind]
 * 画一圈外置于自身 4dp 的圆角矩形近似（RISK-07 同一口径：不引入 elevation）。
 */
@Composable
private fun TimelineNode(spec: NodeSpec, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val style = nodeStyleOf(spec)
    val ring = style.ring

    Box(
        modifier = modifier
            .size(27.dp)
            .drawBehind {
                if (ring != null) {
                    val pad = 4.dp.toPx()
                    drawRoundRect(
                        color = ring,
                        topLeft = Offset(-pad, -pad),
                        size = Size(size.width + pad * 2f, size.height + pad * 2f),
                        cornerRadius = CornerRadius(13.dp.toPx())
                    )
                }
            }
            .clip(NodeShape)
            .background(style.fill, NodeShape)
            .border(1.dp, style.line, NodeShape),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(name = spec.icon, size = 14.dp, tint = style.tint)
    }
}

/** `.tl-node.*` 的配色（:62-67）。[NodeSpec.cssClass] 是本包内部约定（见 [nodeSpecOf]）。 */
private data class NodeStyle(val fill: Color, val tint: Color, val line: Color, val ring: Color?)

@Composable
private fun nodeStyleOf(spec: NodeSpec): NodeStyle {
    val colors = SoforgeTheme.colors

    return when (spec.cssClass) {
        "think" -> NodeStyle(fill = colors.violetSoft, tint = colors.violet, line = Color.Transparent, ring = null)
        "tool" -> NodeStyle(fill = colors.surface2, tint = colors.text2, line = colors.border, ring = null)
        "prompt" -> NodeStyle(fill = colors.surface3, tint = colors.text2, line = colors.border, ring = null)
        "approval" -> NodeStyle(fill = colors.amberSoft, tint = colors.amber, line = colors.amberLine, ring = null)
        // `.tl-node.summary`（:66）lime + lime-ink + lime-soft 环；`.neutral`（:67）走 surface-3 + border 环
        else -> if (spec.neutral) {
            NodeStyle(fill = colors.surface3, tint = colors.text2, line = colors.border, ring = colors.border)
        } else {
            NodeStyle(fill = colors.lime, tint = colors.limeInk, line = Color.Transparent, ring = colors.limeSoft)
        }
    }
}

/** 五个正文变体的分流（`renderStep` 的 `:660-736`）。审批缺项已在 [visibleSteps] 挡掉。 */
@Composable
private fun StepMain(
    step: RunStep,
    approval: Approval?,
    runPaused: Boolean,
    artifacts: List<Artifact>,
    expandedStepIds: Set<String>,
    actions: TimelineActions
) {
    when (step) {
        is RunStep.Prompt -> PromptBubble(step = step)
        is RunStep.Thinking -> ThinkingStep(
            step = step,
            expanded = isStepExpanded(step.id, expandedStepIds),
            onToggle = { actions.onToggleStep(step.id) }
        )
        is RunStep.Tool -> ToolStep(
            step = step,
            expanded = isStepExpanded(step.id, expandedStepIds),
            onToggle = { actions.onToggleStep(step.id) }
        )
        is RunStep.Approval -> if (approval != null) {
            ApprovalCard(approval = approval, runPaused = runPaused, actions = actions)
        }
        is RunStep.Summary -> SummaryStep(
            step = step,
            artifacts = artifacts,
            onOpenArtifact = actions.onOpenArtifact
        )
    }
}

/**
 * `.jump-banner`（:33-40）：amber-soft 底 + amber-line 边、15dp 盾徽、正文吃剩余宽、尾部 chevron。
 * `:active { filter: brightness(1.12) }` 不移植（Compose 无等价的整块亮度滤镜，回报偏差 21）。
 */
@Composable
internal fun JumpBanner(title: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 2.dp, bottom = 12.dp)
            .then(press.modifier)
            .clip(JumpShape)
            .background(colors.amberSoft, JumpShape)
            .border(1.dp, colors.amberLine, JumpShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SoforgeIcon(name = RunCopy.JUMP_ICON, size = 15.dp, tint = colors.amber)
        Text(
            text = RunCopy.JUMP_PREFIX + title,
            modifier = Modifier.weight(1f),
            color = colors.amber,
            style = JumpStyle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        SoforgeIcon(name = RunCopy.JUMP_CHEVRON, size = 15.dp, tint = colors.amber)
    }
}

/**
 * `.time-divider`（:42-46）：mono 9 文本 + 尾部 1px 横线（`::after { flex: 1 }`）。
 * `margin: 1px 2px 12px` 的左右 2dp 与下 12dp 都落进 padding；1dp 顶距不单独补（与整段取整同族，回报偏差 13）。
 */
@Composable
internal fun TimeDivider(text: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = 2.dp, end = 2.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        Text(text = text, color = colors.text3, style = TimeDividerStyle, maxLines = 1)
        Box(
            modifier = Modifier
                .weight(1f)
                .height(1.dp)
                .background(colors.border)
        )
    }
}
