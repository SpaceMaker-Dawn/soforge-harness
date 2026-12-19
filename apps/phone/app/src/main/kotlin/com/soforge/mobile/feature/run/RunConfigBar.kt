package com.soforge.mobile.feature.run

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.AgentBadge
import com.soforge.mobile.core.designsystem.component.BadgeSize
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.Card
import com.soforge.mobile.core.designsystem.component.CardVariant
import com.soforge.mobile.core.designsystem.component.MiniSegment
import com.soforge.mobile.core.designsystem.component.SegOption
import com.soforge.mobile.core.designsystem.component.SettingLine
import com.soforge.mobile.core.designsystem.component.StatusPill
import com.soforge.mobile.core.designsystem.component.ToolChip
import com.soforge.mobile.core.designsystem.component.ToolChipRow
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.model.EnvCandidate
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.EnvProfile
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.TierId
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.feature.create.AgentDetail
import com.soforge.mobile.feature.create.AgentSelectCard
import com.soforge.mobile.feature.create.CreateCopy
import com.soforge.mobile.feature.create.CreateTool
import com.soforge.mobile.feature.create.EnvOptionRow
import com.soforge.mobile.feature.create.FormSection
import com.soforge.mobile.feature.create.agentOf
import com.soforge.mobile.feature.create.createSummary
import com.soforge.mobile.feature.create.draftToolsOf
import com.soforge.mobile.feature.create.exposedTools
import com.soforge.mobile.feature.create.flowLabelOf
import com.soforge.mobile.feature.create.isGoalBlank
import com.soforge.mobile.feature.create.resolveEnvId
import com.soforge.mobile.feature.create.selectTier
import com.soforge.mobile.feature.create.switchAgent
import com.soforge.mobile.feature.create.tierDescOf
import com.soforge.mobile.feature.create.toggleTool

/**
 * 输入框上方的**可折叠配置条**（默认收起；蓝本无此件——`design/mobile/js/screens.js:786-795` 的
 * footer 只有 `.paused-banner` + `.composer-dock`，本件是 2026-12-18 UI 重构批的加法，
 * 登记在 README §5 行 20）。
 *
 * 三条口径：
 * · **真值只有一份**：初值由 [draftOfRun] 从这次运行自己的记录播种（`run.agent / env / approvalMode /
 *   tier / notifyOnFinish / goal`），之后每一次编辑都走 `feature/create` 的那批纯函数
 *   （[com.soforge.mobile.feature.create.switchAgent] 换专家会连带重置工具集与档位、
 *   [com.soforge.mobile.feature.create.selectTier] 选 full-access 连带把审批推到 auto、
 *   [com.soforge.mobile.feature.create.resolveEnvId] 做渲染期环境回正）。
 *   收起态那一行是发起页摘要的同一条 [com.soforge.mobile.feature.create.createSummary]（五段），
 *   分组标题与编号复用发起页的 [FormSection] + [CreateCopy] 字面 —— 会话页**不**再造第二个配置真值。
 * · **选择部件是复用不是复刻**：预设卡 [AgentSelectCard]、环境行 [EnvOptionRow]、说明行
 *   [AgentDetail] 三件由 `feature/create/CreateScreen.kt` 提到 `internal` 后直接用；工具与档位
 *   走 A 组件 [ToolChipRow] / [ToolChip] / [MiniSegment] / [SettingLine] / [Card](`CardVariant.Plain`)。
 *   跨 feature import 这一处是工单授权的例外（`ARCHITECTURE.md` §6.2 原本要求各屏包互不 import），
 *   代价与理由逐字写在 `feature/create/CreateScreen.kt` 文件头。
 * · **改动的作用域写明**：契约里没有任何「改一次运行现场配置」的命令
 *   （[com.soforge.mobile.core.data.SoforgeRepository] 现扫 13 枚订阅 + 命令，运行侧只有
 *   `sendFollowup(runId, text)` 这条纯文本腿），所以配置条编辑的是**这套配置的一份副本**，
 *   唯一可执行的出口是 [onRelaunch]（屏侧调 `createRun` + `openRun`，与发起页同一条链）。
 *   有改动时才出现这句作用域说明与那颗按钮——不做「看起来改了就生效」的假象。
 *
 * 外壳与 [ComposerDock] 同底（`--nav-bg` + 1px 顶发丝线），两条叠成一整块 dock；
 * 展开面板限高 [PANEL_MAX_FRACTION] × 可用高并可垂直滚动，避免小屏把会话内容挤没（工单第 3 条同源约束）。
 */
@Composable
internal fun RunConfigBar(
    run: Run,
    presets: List<Preset>,
    envs: List<EnvProfile>,
    onRelaunch: (CreateDraft) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    /** 草稿与展开态都按运行分格（同 [RunScreen] 里 `draft` 的 `remember(run.id)` 口径）。 */
    var draft by remember(run.id) { mutableStateOf(draftOfRun(run)) }
    var expanded by remember(run.id) { mutableStateOf(false) }

    // presets() 首帧未到值时整条不渲染——不给「只有壳、摘要全空」的半截配置条
    val agent = agentOf(draft, presets) ?: return
    val envId = resolveEnvId(draft, agent)
    val candidates = envCandidatesOf(agent, envs)
    // exposedTools() 自身就是「该专家开集」的过滤（screens.js:462 的 enabled），不再叠一层
    val exposed = exposedTools(agent)
    val diverged = configDiverged(draft, run, agent, envId)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(color = colors.navBg)
                drawRect(color = colors.border, size = Size(size.width, 1.dp.toPx()))
            }
            .padding(start = 12.dp, end = 12.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable { expanded = !expanded }
                .padding(top = 7.dp, bottom = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            AgentBadge(icon = agent.icon, tone = agent.tone, size = BadgeSize.Sm)
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(1.dp)
            ) {
                Text(
                    text = RunCopy.CONFIG_LABEL,
                    color = colors.text3,
                    style = type.kicker,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    // 摘要五段＝发起页 dock 那条（专家名 · 环境 · N/M 个工具 · 审批 · 档位）；两行足够
                    text = createSummary(draft, agent, envId).joinToString(CreateCopy.ROW_SEP),
                    color = colors.text2,
                    style = type.body2,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (diverged) {
                StatusPill(
                    label = RunCopy.CONFIG_TUNED,
                    tone = Tone.Amber,
                    icon = RunCopy.CONFIG_TUNED_ICON
                )
            }
            SoforgeIcon(
                name = RunCopy.CONFIG_CHEVRON,
                size = 15.dp,
                tint = colors.text3,
                // 原型 sprite 无 chevron-up 件（现扫 70 枚注册表）→ 同件转 180°，状态走形状通道不靠色
                modifier = Modifier.rotate(if (expanded) 180f else 0f),
                contentDescription = if (expanded) RunCopy.CONFIG_COLLAPSE_DESC else RunCopy.CONFIG_EXPAND_DESC
            )
        }

        if (expanded) {
            BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = maxHeight * PANEL_MAX_FRACTION)
                        .verticalScroll(rememberScrollState())
                ) {
                    ConfigPanel(
                        draft = draft,
                        agent = agent,
                        presets = presets,
                        candidates = candidates,
                        exposed = exposed,
                        envId = envId,
                        diverged = diverged,
                        onDraftChange = { draft = it },
                        onRelaunch = onRelaunch
                    )
                }
            }
        }
    }
}

/** 展开面板的三段 + 出口（段头逐字用发起页的 `FormSection` / `CreateCopy`，编号同源）。 */
@Composable
private fun ConfigPanel(
    draft: CreateDraft,
    agent: Preset,
    presets: List<Preset>,
    candidates: List<Pair<EnvCandidate, EnvProfile>>,
    exposed: List<CreateTool>,
    envId: EnvId,
    diverged: Boolean,
    onDraftChange: (CreateDraft) -> Unit,
    onRelaunch: (CreateDraft) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val tools = draftToolsOf(draft, agent)

    Column(modifier = modifier.fillMaxWidth()) {
        FormSection(
            num = CreateCopy.NUM_01,
            label = CreateCopy.LABEL_AGENT,
            hint = agent.name + CreateCopy.ROW_SEP + flowLabelOf(agent.flow)
        ) {
            // 发起页是 3 列网格（`.agent-grid`），这里横滚动一行、卡宽取网格同列宽（约 108dp），
            // 件本体与选中态仍是同一张 AgentSelectCard
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                presets.forEach { preset ->
                    AgentSelectCard(
                        preset = preset,
                        selected = preset.id == draft.presetId,
                        onClick = {
                            // js setCreateAgent 的同值短路（flows2.js:523），与发起页同一守卫
                            if (preset.id != draft.presetId) onDraftChange(switchAgent(draft, preset))
                        },
                        modifier = Modifier.width(AgentCardWidth)
                    )
                }
            }
            AgentDetail(agent = agent)
        }

        if (candidates.isNotEmpty()) {
            FormSection(
                num = CreateCopy.NUM_03,
                label = CreateCopy.LABEL_ENV,
                hint = candidates.size.toString() + CreateCopy.HINT_ENV_SUFFIX
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    candidates.forEach { (candidate, profile) ->
                        EnvOptionRow(
                            profile = profile,
                            recommended = candidate.recommended,
                            selected = profile.id == envId,
                            onClick = {
                                if (profile.id != draft.envId) onDraftChange(draft.copy(envId = profile.id))
                            }
                        )
                    }
                }
            }
        }

        FormSection(
            num = CreateCopy.NUM_04,
            label = CreateCopy.LABEL_TOOLS,
            hint = CreateCopy.HINT_MIN_SCOPE
        ) {
            Card(modifier = Modifier.fillMaxWidth(), variant = CardVariant.Plain) {
                Column {
                    if (exposed.isNotEmpty()) {
                        ToolChipRow {
                            exposed.forEach { tool ->
                                ToolChip(
                                    label = stringResource(tool.nameRes),
                                    icon = tool.icon,
                                    selected = tool.enabledOf(tools),
                                    onClick = { onDraftChange(toggleTool(draft, agent, tool)) }
                                )
                            }
                        }
                    }
                    SettingLine(
                        title = CreateCopy.TIER_TITLE,
                        sub = tierDescOf(draft.tier),
                        divider = exposed.isNotEmpty(),
                        trailing = {
                            // 档位标签在原型就是线值（screens.js:533-534），不翻译——同发起页口径
                            MiniSegment(
                                options = listOf(
                                    SegOption(TierId.FullAccess.wire, TierId.FullAccess.wire),
                                    SegOption(TierId.Ask.wire, TierId.Ask.wire)
                                ),
                                selectedKey = draft.tier.wire,
                                label = CreateCopy.TIER_TITLE,
                                onSelect = { key ->
                                    val tier = TierId.fromWire(key)
                                    if (tier != draft.tier) onDraftChange(selectTier(draft, tier))
                                }
                            )
                        }
                    )
                }
            }
        }

        if (diverged) {
            Text(
                text = RunCopy.CONFIG_SCOPE_NOTE,
                modifier = Modifier.padding(top = 10.dp),
                color = colors.text3,
                style = TextStyle(fontSize = 10.sp, lineHeight = 15.sp),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Btn(
                text = RunCopy.CONFIG_RELAUNCH,
                onClick = { onRelaunch(draft.copy(goal = draft.goal.trim(), envId = envId)) },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                variant = BtnVariant.Primary,
                icon = RunCopy.CONFIG_RELAUNCH_ICON,
                // 空目标是发起页的错误态：那里靠 Toast + 焦点回填，本屏没有 Toast 出处（README §5 行 1），
                // 故把「发不出去」落到按钮自身（与输入框发送键同一口径）
                enabled = !isGoalBlank(draft.goal)
            )
        }
    }
}

/**
 * 展开面板的限高比例（× BoxWithConstraints 的可用高）。
 * 与 [ComposerDock] 输入卡的 `INPUT_MAX_FRACTION` 同轴不同值：面板让一半给会话内容，
 * 两者同时到顶时约占可用高 74%（0.40 + 0.34），内容区仍有约四分之一。
 */
private const val PANEL_MAX_FRACTION = 0.34f

/** 横滚动一行的卡宽＝发起页 3 列网格的列宽量级（15 枚卡不必再占三行高度）。 */
private val AgentCardWidth = 108.dp
