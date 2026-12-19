package com.soforge.mobile.feature.create

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AgentBadge
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.BadgeSize
import com.soforge.mobile.core.designsystem.component.Card
import com.soforge.mobile.core.designsystem.component.CardMetrics
import com.soforge.mobile.core.designsystem.component.CardVariant
import com.soforge.mobile.core.designsystem.component.IconBtn
import com.soforge.mobile.core.designsystem.component.IconBtnVariant
import com.soforge.mobile.core.designsystem.component.MiniSegment
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.component.SegOption
import com.soforge.mobile.core.designsystem.component.SettingLine
import com.soforge.mobile.core.designsystem.component.SwitchRow
import com.soforge.mobile.core.designsystem.component.TopBar
import com.soforge.mobile.core.designsystem.component.ToolChip
import com.soforge.mobile.core.designsystem.component.ToolChipRow
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.model.EnvCandidate
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.EnvProfile
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.TierId
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.TabRoot
import kotlinx.coroutines.launch

/**
 * 发起任务（§6.2 的 `feature/create`，蓝本 `design/mobile/js/screens.js:456-549` 的 `buildCreate()`
 * + `design/mobile/js/flows2.js:495-616` 的六条草稿动作与 `launchCreate()`）。
 *
 * 四条与骨架级相关的口径：
 * · 路由参数 [presetId] 是 `Routes.CREATE_PATTERN` 里的那段**别名**（`character` / `novel` /
 *   `storyboard` / `ecommerce` / `blank`，见 [DRAFT_ALIASES]）。D 组接线时把
 *   `entry.stringArg(Routes.ARG_PRESET_ID)` 传进来；本屏用 [makeDraft] 翻成草稿初值——
 *   对应 js 的 `openCreate(key)` → `makeDraft(key || 'blank')`（`flows2.js:509-510`）。
 * · 草稿与错误态是**单屏内输入态**：`core/state/SoforgeUiState` 的类注释把 `createDraft` /
 *   `ui.createError` 明确划给各屏自持，故两枚都用 [remember] 持在本屏（js 的 `state.createDraft`
 *   同为内存态，`launchCreate` 结束即置 null，`flows2.js:608`）。跨进程保草稿需要 `CreateDraft`
 *   可 Parcelable/Saver（属 A 组模型面），**未做**：进程重建后草稿回到该别名的初值（回报偏差 15）。
 * · 本屏**不开任何 Sheet**：原型四处 `data-action`（create-agent / create-env / toggle-tool /
 *   create-approval / create-tier / toggle-create-notify / launch-create）全在本屏内消化。
 *   [sheets] 只被 [SoforgeNav] 的动作签名要求（进/出路由先关 Sheet）。
 * · 启动链 = 屏侧挡空目标（js 的错误态）→ [com.soforge.mobile.core.data.SoforgeRepository.createRun]
 *   （它内部会 `startSimulation`）→ `setTab(Home)` + `openRun(id)`，逐字对应 js 的
 *   `state.history = [{name:'home'}]` + `state.route = {name:'run'}`（`flows2.js:609-610`）。
 *
 * TODO(chrome)：两条 Toast——`flows2.js:585` 的「先写下任务目标」与 `:612` 的
 *   「任务已启动 · ${专家名} 开始执行」——需要 `res/values/strings.xml` 新增条目，而
 *   `ToastSpec(messageRes = @StringRes …)` 只收资源 id；那一文件属 A 组、本棒禁改（§7 RISK-03），
 *   故 [uiState] 参数当前未被消费（回报偏差 1）。
 *
 * 2026-12-18 UI 重构批（README §5 行 20）：[AgentSelectCard] / [EnvOptionRow] / [AgentDetail] 三件
 *   由 `private` 提到 `internal`，供 `feature/run/RunConfigBar.kt` 的会话页配置条复用（工单原话
 *   「复用新建会话的前置配置部件」）。这一处 import 跨了 §6.2「各屏包互不 import」的并行安全条款，
 *   是**按工单授权**的例外：配置真值只有一份（本包 [CreateDraft] 的纯函数 + 这三件选择器部件），
 *   会话页不再复刻第二条。本屏的渲染与动作链**逐字未动**。
 */
@Composable
fun CreateScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    presetId: String? = null,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val presets by repository.presets().collectAsStateWithLifecycle(initialValue = emptyList())
    val envs by repository.envs().collectAsStateWithLifecycle(initialValue = emptyList())
    val settings by repository.settings().collectAsStateWithLifecycle()

    var draft by remember { mutableStateOf<CreateDraft?>(null) }
    var createError by remember { mutableStateOf(false) }
    val goalFocus = remember { FocusRequester() }

    // js 在 openCreate 那一刻 makeDraft；这里等 presets 到位后构造一次，之后归用户
    LaunchedEffect(presets) {
        if (draft == null) draft = makeDraft(presetId, presets, settings.defaultApproval)
    }

    val current = draft
    val agent = current?.let { agentOf(it, presets) }
    val envId = if (current == null || agent == null) null else resolveEnvId(current, agent)
    // 1130 C3-③：路由指定的预设**不在本端锁定池**里（例：从图像类运行「按这套配置再发起一次」时
    // 处在手机档）。`makeDraft` 会静默落池首枚，这里把回落明示，免得用户以为还是原来那位专家。
    val switchedByEnd = presetId != null && agent != null && presets.none { it.id == presetId }

    AppScaffold(
        modifier = modifier,
        header = {
            TopBar(
                title = CreateCopy.TITLE,
                sub = CreateCopy.SUB,
                leading = {
                    IconBtn(
                        onClick = { SoforgeNav.goBack(navController, sheets) },
                        icon = CreateCopy.BACK_ICON,
                        contentDescription = CreateCopy.BACK_DESC,
                        variant = IconBtnVariant.Back
                    )
                }
            )
        },
        footer = if (current != null && agent != null && envId != null) {
            {
                CreateDock(
                    summary = createSummary(current, agent, envId),
                    ctaLabel = ctaLabelOf(agent.name),
                    onLaunch = {
                        val goal = current.goal.trim()
                        if (goal.isEmpty()) {
                            // flows2.js:580-586：置错误态 + 焦点回填（Toast 见文件头 TODO）
                            createError = true
                            goalFocus.requestFocus()
                        } else {
                            createError = false
                            val payload = current.copy(goal = goal, envId = envId)
                            scope.launch {
                                val run = repository.createRun(payload)
                                SoforgeNav.setTab(navController, sheets, TabRoot.Home)
                                SoforgeNav.openRun(navController, sheets, run.id)
                            }
                        }
                    }
                )
            }
        } else {
            null
        }
    ) {
        ScrollRoot(modifier = Modifier.weight(1f)) {
            CreateIntro()
            if (current != null && agent != null && envId != null) {
                AgentSection(
                    presets = presets,
                    selectedId = current.presetId,
                    agent = agent,
                    onSelect = { picked ->
                        // js setCreateAgent 的同值短路（flows2.js:523：d.agent === agentId 直接 return）
                        if (picked.id != current.presetId) draft = switchAgent(current, picked)
                    }
                )
                if (switchedByEnd) {
                    // 只说「改用了哪位」，不投被排除预设的内部 id（界面不显示不可懂的标识符）
                    Text(
                        text = CreateCopy.endFallbackNote(agent.name),
                        modifier = Modifier.padding(top = 6.dp, start = 2.dp, end = 2.dp),
                        color = SoforgeTheme.colors.text3,
                        style = SoforgeTheme.typography.cardMeta
                    )
                }
                GoalSection(
                    goal = current.goal,
                    placeholder = goalHintOf(agent.flow),
                    error = createError,
                    suggestions = agent.suggestions,
                    onGoalChange = { next -> draft = current.copy(goal = next) },
                    onPickSuggestion = { text ->
                        // js pickSuggestion（flows2.js:561-574）：填目标 + 清错误 + 焦点回填
                        draft = current.copy(goal = clampGoal(text))
                        createError = false
                        goalFocus.requestFocus()
                    },
                    focusRequester = goalFocus
                )
                EnvSection(
                    candidates = agent.envs.mapNotNull { candidate ->
                        envs.firstOrNull { it.id == candidate.id }?.let { candidate to it }
                    },
                    selectedId = envId,
                    onSelect = { picked ->
                        if (picked != current.envId) draft = current.copy(envId = picked)
                    }
                )
                PermissionSection(
                    draft = current,
                    agent = agent,
                    exposed = exposedTools(agent),
                    onToggleTool = { tool -> draft = toggleTool(current, agent, tool) },
                    onApproval = { key -> draft = current.copy(approvalMode = ApprovalMode.fromWire(key)) },
                    onTier = { key ->
                        val tier = TierId.fromWire(key)
                        // flows2.js:538 的两道守卫：同值短路（档位表在本屏是 TierId 闭集，fromWire 已消化另一道）
                        if (tier != current.tier) draft = selectTier(current, tier)
                    },
                    onToggleNotify = { draft = current.copy(notify = !current.notify) },
                    // `.create-scroll { padding-bottom: 20px }`（styles-create.css:4）落在末段
                    modifier = Modifier.padding(bottom = 20.dp)
                )
            }
        }
    }
}

/** `.create-intro`（`screens.js:496-500` + styles-create.css:5-9）。 */
@Composable
private fun CreateIntro(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography

    Column(modifier = modifier.fillMaxWidth().padding(start = 2.dp, end = 2.dp, top = 5.dp)) {
        Text(text = CreateCopy.INTRO_EYEBROW, color = colors.text3, style = type.eyebrow, maxLines = 1)
        Text(
            text = CreateCopy.INTRO_TITLE,
            color = colors.text,
            style = IntroTitleStyle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = CreateCopy.INTRO_BODY,
            modifier = Modifier.padding(top = 6.dp),
            color = colors.text2,
            style = type.pageHeadingSub
        )
    }
}

/** `.create-intro h2` 23px / 30 / 700 / -0.03em（:6-8）——A 组字阶无同档（最近的是 brandName 21/-0.04）。 */
private val IntroTitleStyle = TextStyle(
    fontSize = 23.sp,
    lineHeight = 30.sp,
    fontWeight = FontWeight.W700,
    letterSpacing = (-0.03).em
)

/** 01 段：15 枚专家卡的 3 列网格 + `.agent-detail` 说明行（`screens.js:502-504`）。 */
@Composable
private fun AgentSection(
    presets: List<Preset>,
    selectedId: String,
    agent: Preset,
    onSelect: (Preset) -> Unit,
    modifier: Modifier = Modifier
) {
    FormSection(
        num = CreateCopy.NUM_01,
        label = CreateCopy.LABEL_AGENT,
        hint = agent.name + CreateCopy.ROW_SEP + flowLabelOf(agent.flow),
        modifier = modifier
    ) {
        // `.agent-grid { grid-template-columns: repeat(3, minmax(0,1fr)); gap: 8px }`（:17）
        // → 逐行 Row + weight(1f)：三列等分，且 15 枚定高卡不需要 LazyGrid（本段整处在 verticalScroll 内，
        //   嵌 LazyGrid 会撞 A 组 ScrollRoot 注释点名的「嵌套滚动」问题）。
        presets.chunked(AGENT_COLUMNS).forEach { rowItems ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                rowItems.forEach { preset ->
                    AgentSelectCard(
                        preset = preset,
                        selected = preset.id == selectedId,
                        onClick = { onSelect(preset) },
                        modifier = Modifier.weight(1f)
                    )
                }
                // 尾行不足 3 枚时补空位，锁住列宽（15 枚恰为 5 整行，此支当前不触发）
                repeat((AGENT_COLUMNS - rowItems.size).coerceAtLeast(0)) { Box(Modifier.weight(1f)) }
            }
        }
        AgentDetail(agent = agent)
    }
}

/** CSS 的 `repeat(3, …)`。 */
private const val AGENT_COLUMNS = 3

/**
 * `.agent-card`（styles-create.css:18-38）。
 *
 * ⚠ **未复用 [Card]（`CardVariant.Preset`）**：`.is-selected` 要**替换** border 色并把 background
 *   换成 `linear-gradient(…, --lime-soft, --surface)`，而 [Card] 把描边与底色写死在内部；调用方的
 *   `modifier` 挂在外层（画在卡边**之外**），补上去只会得到双描边。A 组注释正是把这一档推给
 *   `feature/create` 自绘（见 Card.kt 的 `is-selected` 说明），故这里落外壳；
 *   min-height 仍取共享的 [CardMetrics.presetMinHeight]、按压缩放取 CSS 的 .975（与
 *   `CardMetrics.pressedScale(Preset)` 同值），不另立口径。
 * · 内距按 CSS 简写 `padding: 11px 10px 10px`＝上 11 / 左右 10 / 下 10（A 组 `CardMetrics.padding(Preset)`
 *   读成 start 11 / top 10，与简写不同轴；本屏按 CSS 字面，差值登记回报偏差 17）。
 * · 子项间距是 flex `gap: 7px` 叠加 h3/p 自身 margin：h3 `margin-top: 1px` → 8dp；
 *   p `margin-top: -3px` → 4dp。负边距不直译，落成累加后的正值（回报偏差 18）。
 * · `box-shadow: inset 0 0 0 1px --lime-line`（选中态的第二层描边）与 165°／150° 渐变方向按
 *   RISK-07 近似为纵向渐变、内描边不移植（回报偏差 16）。
 */
@Composable
internal fun AgentSelectCard(
    preset: Preset,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = RoundedCornerShape(17.dp)
    val press = rememberPress(CardMetrics.pressedScale(CardVariant.Preset))

    // 外壳是 Box 而非 Column：`.agent-check` 是相对**卡**绝对定位（right/top 8px），
    // 内距只挂在内容 Column 上，check 才能贴着卡的边框内侧而不是徽章的右缘。
    Box(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .defaultMinSize(minHeight = CardMetrics.presetMinHeight)
            .clip(shape)
            .selectedSurface(shape, selected)
            .border(1.dp, if (selected) colors.limeLine else colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
    ) {
        Column(modifier = Modifier.padding(start = 10.dp, top = 11.dp, end = 10.dp, bottom = 10.dp)) {
            AgentBadge(
                icon = preset.icon,
                tone = preset.tone,
                size = BadgeSize.Card
            )
            Text(
                text = preset.name,
                modifier = Modifier.padding(top = 8.dp),
                color = colors.text,
                style = type.cardTitle,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = preset.topic,
                modifier = Modifier.padding(top = 4.dp),
                color = colors.text3,
                style = type.cardMeta,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        AgentCheck(
            checked = selected,
            modifier = Modifier.align(Alignment.TopEnd).padding(top = 8.dp, end = 8.dp)
        )
    }
}

/**
 * 两态底：未选纯色 `--surface`，选中 `linear-gradient(--lime-soft → --surface)`
 * （`.agent-card.is-selected` :26 与 `.option-row.is-selected` :76 同一形制，仅角度与色标位置不同）。
 * 165°／150° 按 RISK-07 取纵向近似（回报偏差 16）。
 */
@Composable
private fun Modifier.selectedSurface(shape: Shape, selected: Boolean): Modifier {
    val colors = SoforgeTheme.colors
    return if (selected) {
        background(Brush.verticalGradient(listOf(colors.limeSoft, colors.surface)), shape)
    } else {
        background(colors.surface, shape)
    }
}

/** `.agent-check` 18dp 圆（:32-37）：未选是空圈、勾 `color: transparent`；选中 lime 底 + lime-ink 勾。 */
@Composable
private fun AgentCheck(checked: Boolean, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Box(
        modifier = modifier
            .size(18.dp)
            .clip(CircleShape)
            .background(if (checked) colors.lime else Color.Transparent, CircleShape)
            .border(1.dp, if (checked) colors.lime else colors.borderStrong, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        // 原型的勾在未选中时是 `color: transparent`（占位但看不见）→ 同色渲染而非移除节点
        SoforgeIcon(
            name = CreateCopy.CHECK_ICON,
            size = 11.dp,
            tint = if (checked) colors.limeInk else Color.Transparent
        )
    }
}

/** `.agent-detail`（`screens.js:504` + styles-pages.css:393-398）：`<b>专家名</b> · tagline`。 */
@Composable
internal fun AgentDetail(agent: Preset, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val shape = RoundedCornerShape(12.dp)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 8.dp)
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = 11.dp, vertical = 9.dp),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        SoforgeIcon(
            name = CreateCopy.DETAIL_ICON,
            size = 14.dp,
            tint = colors.text3,
            modifier = Modifier.padding(top = 1.5.dp)
        )
        Text(
            text = buildAnnotatedString {
                pushStyle(SpanStyle(color = colors.text, fontWeight = FontWeight.W600))
                append(agent.name)
                pop()
                append(CreateCopy.ROW_SEP + agent.tagline)
            },
            color = colors.text2,
            style = TextStyle(fontSize = 11.sp, lineHeight = 17.sp),
            maxLines = 3,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/** 03 段：该专家的可选运行环境（`screens.js:477-481` + `:516` 的「N 个可用」）。 */
@Composable
private fun EnvSection(
    candidates: List<Pair<EnvCandidate, EnvProfile>>,
    selectedId: EnvId,
    onSelect: (EnvId) -> Unit,
    modifier: Modifier = Modifier
) {
    FormSection(
        num = CreateCopy.NUM_03,
        label = CreateCopy.LABEL_ENV,
        hint = candidates.size.toString() + CreateCopy.HINT_ENV_SUFFIX,
        modifier = modifier
    ) {
        // `.option-list { display: flex; flex-direction: column; gap: 7px }`（:70）
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            candidates.forEach { (candidate, profile) ->
                EnvOptionRow(
                    profile = profile,
                    recommended = candidate.recommended,
                    selected = profile.id == selectedId,
                    onClick = { onSelect(profile.id) }
                )
            }
        }
    }
}

/** `.option-row`（:71-98）。同 [AgentSelectCard]：选中态换 border + 渐变底，故自绘外壳。 */
@Composable
internal fun EnvOptionRow(
    profile: EnvProfile,
    recommended: Boolean,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = RoundedCornerShape(15.dp)
    val press = rememberPress(0.975f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .selectedSurface(shape, selected)
            .border(1.dp, if (selected) colors.limeLine else colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 11.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        val iconShape = RoundedCornerShape(10.dp)
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(iconShape)
                .background(colors.surface2, iconShape)
                .border(1.dp, if (selected) colors.limeLine else colors.border, iconShape),
            contentAlignment = Alignment.Center
        ) {
            // `.option-icon` 前景：未选 text-2、选中 accent-text（:79/82）
            SoforgeIcon(name = profile.icon, size = 16.dp, tint = if (selected) colors.accentText else colors.text2)
        }
        Column(modifier = Modifier.weight(1f)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = profile.name,
                    modifier = Modifier.weight(1f, fill = false),
                    color = colors.text,
                    // `.option-title` mono 10.5 / 500（:84-86）→ 取等宽档 tierPill 改字号
                    style = type.tierPill.copy(fontSize = 10.5.sp, fontWeight = FontWeight.W500),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (recommended) {
                    // `.recommend`：lime-soft 底 / accent-text 字 / 8.5px 600 / r5（:88-91）
                    val recShape = RoundedCornerShape(5.dp)
                    Text(
                        text = CreateCopy.RECOMMEND_LABEL,
                        modifier = Modifier
                            .clip(recShape)
                            .background(colors.limeSoft, recShape)
                            .padding(horizontal = 5.dp, vertical = 2.dp),
                        color = colors.accentText,
                        style = type.statLabel.copy(fontSize = 8.5.sp, fontWeight = FontWeight.W600),
                        maxLines = 1
                    )
                }
            }
            Text(
                text = profile.desc,
                modifier = Modifier.padding(top = 2.dp),
                color = colors.text3,
                style = type.settingSub,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        RadioDot(checked = selected)
    }
}

/** `.radio-dot` 18dp：未选 1.5dp 空圈 + transparent 勾；选中 lime 底 + lime-ink 勾（:93-98）。 */
@Composable
private fun RadioDot(checked: Boolean, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Box(
        modifier = modifier
            .size(18.dp)
            .clip(CircleShape)
            .background(if (checked) colors.lime else Color.Transparent, CircleShape)
            .border(1.5.dp, if (checked) colors.lime else colors.borderStrong, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(
            name = CreateCopy.CHECK_ICON,
            size = 11.dp,
            tint = if (checked) colors.limeInk else Color.Transparent
        )
    }
}

/**
 * 04 段：工具胶囊 + 三条 setting-line（`screens.js:519-541`）。
 * 本段**全部复用 A 组件**：[Card](`CardVariant.Plain` = `.settings-card`, r17 / `overflow: hidden`)、
 * [ToolChipRow] + [ToolChip]（= `.tool-chips` + `.tool-chip.is-on`）、[SettingLine]、[MiniSegment]
 * （= `.mini-seg`）、[SwitchRow]（= `.setting-line` + `.switch[role=switch]`）。
 * 三条行都带 `divider = true`：CSS 的 `.tool-chips + .setting-line` 与 `.setting-line + .setting-line`
 * 两种相邻都加 border-top（styles-create.css:102-104）。
 */
@Composable
private fun PermissionSection(
    draft: CreateDraft,
    agent: Preset,
    exposed: List<CreateTool>,
    onToggleTool: (CreateTool) -> Unit,
    onApproval: (String) -> Unit,
    onTier: (String) -> Unit,
    onToggleNotify: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tools = draftToolsOf(draft, agent)

    FormSection(
        num = CreateCopy.NUM_04,
        label = CreateCopy.LABEL_TOOLS,
        hint = CreateCopy.HINT_MIN_SCOPE,
        modifier = modifier
    ) {
        Card(modifier = Modifier.fillMaxWidth(), variant = CardVariant.Plain) {
            Column {
                if (exposed.isNotEmpty()) {
                    // `.tool-chips { padding: 11px 12px; gap: 6px }`（:109）= ToolChipRow 自身
                    ToolChipRow {
                        exposed.forEach { tool ->
                            ToolChip(
                                label = stringResource(tool.nameRes),
                                icon = tool.icon,
                                selected = tool.enabledOf(tools),
                                onClick = { onToggleTool(tool) }
                            )
                        }
                    }
                }
                SettingLine(
                    title = CreateCopy.APPROVAL_TITLE,
                    sub = approvalSubOf(draft.approvalMode),
                    divider = true,
                    trailing = {
                        MiniSegment(
                            options = listOf(
                                SegOption(ApprovalMode.Write.wire, CreateCopy.APPROVAL_OPT_WRITE),
                                SegOption(ApprovalMode.Auto.wire, CreateCopy.APPROVAL_OPT_AUTO)
                            ),
                            selectedKey = draft.approvalMode.wire,
                            label = CreateCopy.APPROVAL_TITLE,
                            onSelect = onApproval
                        )
                    }
                )
                SettingLine(
                    title = CreateCopy.TIER_TITLE,
                    sub = tierDescOf(draft.tier),
                    divider = true,
                    trailing = {
                        // 档位标签在原型就是线值（`screens.js:533-534` 的 full-access / ask），不翻译
                        MiniSegment(
                            options = listOf(
                                SegOption(TierId.FullAccess.wire, TierId.FullAccess.wire),
                                SegOption(TierId.Ask.wire, TierId.Ask.wire)
                            ),
                            selectedKey = draft.tier.wire,
                            label = CreateCopy.TIER_TITLE,
                            onSelect = onTier
                        )
                    }
                )
                SwitchRow(
                    title = CreateCopy.NOTIFY_TITLE,
                    sub = CreateCopy.NOTIFY_SUB,
                    checked = draft.notify,
                    onCheckedChange = onToggleNotify,
                    divider = true
                )
            }
        }
    }
}
