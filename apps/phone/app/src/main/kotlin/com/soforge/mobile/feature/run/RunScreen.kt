package com.soforge.mobile.feature.run

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.IconBtn
import com.soforge.mobile.core.designsystem.component.IconBtnVariant
import com.soforge.mobile.core.designsystem.component.ShellGlow
import com.soforge.mobile.core.designsystem.component.TopBar
import com.soforge.mobile.core.designsystem.component.TopBarMetrics
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.longtask.LongTaskProjection
import com.soforge.mobile.core.longtask.LongTaskUnitStatus
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.core.state.rememberElapsedLabel
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.TabRoot

/**
 * 运行会话页（§6.2 的 `feature/run` 主屏；蓝本 `design/mobile/js/screens.js:745-797` 的 `buildRun`
 * + `design/mobile/js/flows2.js:376-455` 的动作链 + `design/mobile/js/app.js:29 / 51-62` 的分流）。
 *
 * 三槽对位（`AppScaffold` 的 header / content / footer 就是 CSS `.screen` 的三段）：
 * · **header** = `.topbar`（自定义标题带 `.run-title-wrap`，故用 [TopBarMetrics] 自拼而非 [TopBar]）
 *   + `.run-status-strip`。后者在 CSS 里是 `.scroll-root` 的**兄弟**、带 `margin: 0 14px 6px`
 *   （`styles-run.css:17`），所以放在 header 槽自绘 14dp 横距——放内容列会用外壳的 18dp，偏 4dp。
 * · **content** = `.scroll-root.run-scroll` → [RunTimeline]（`weight(1f)`，见 `Timeline.kt` 文件头）。
 * · **footer** = `.paused-banner`（仅暂停档，`:785`）+ **配置条** + `.composer-dock`（`:786-795`）。
 *   中间那条 [RunConfigBar] 是 2026-12-18 UI 重构批的加法（原型 footer 只有上面两件），默认收起、
 *   复用发起页的选择件；README §5 行 20。它**不写回本次运行**：契约里没有改运行现场配置的命令，
 *   所以配置条的出口是「按这套配置再发起一次」（[onRelaunch] 走 [SoforgeRepository.createRun]
 *   + [SoforgeNav.openRun]，与发起页同一条链）。
 *   本屏**不传** `tabBar`：原型只有四张 tab 屏渲染 `tabbar(...)`（`navigation/TabRoots.kt` 顶注）。
 * · [ShellGlow.Run] 只在运行态给出：js 的缺失分支返的是 `<div class="screen">`（`:748`），
 *   不带 `.screen-run`，即无 hero 光斑。
 *
 * 动作口径逐条对蓝本：
 * · `go-back` / `open-runinfo`（`app.js:30`）；`toggle-step` → [SoforgeUiStateHolder.toggleStep]
 *   （§8 D-11 把 `step.open` 挪进 chrome 态）。
 * · `approval-approve` / `approval-reject` 是**直连调用**（`app.js:54-55`，无 Sheet）；
 *   `approval-modify`（`:56`）/ `open-approval-detail`（`:53`）/ `open-artifact`（`:51`）/
 *   `composer-main` 的 running 档（`flows2.js:449`）只发 [SheetSpec]——Sheet 本体属 C 组。
 * · `confirm-pause` 在 PauseSheet 内（`app.js:59`），本屏不代跑暂停。
 * · 决策后 js 的 `afterDecision`（`flows2.js:458-462`）＝在本运行页则贴底，见 [actions]。
 *
 * 刻意未落的两面：Toast 一条都不发（`res/values/strings.xml` 属 A 组、本批不得改，回报偏差 1），
 * 故 js 里靠 Toast 兜底的「空串 / 已暂停 / 无产物」都改由控件自身表达（禁用态或不给按钮）。
 */
@Composable
fun RunScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    runId: String? = null,
    focusStepId: String? = null,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val key = runId.orEmpty()
    val chrome by uiState.state.collectAsStateWithLifecycle()
    /**
     * js 的 `state.runs[state.route.id]` 是 Map 取键，缺失即真缺失。Kotlin 侧 `repository.run(id)`
     * 给不出「首帧未到值」与「确认不存在」的区分（`collectAsStateWithLifecycle` 的初值只能是 null），
     * 直接判会让每次进页都闪一屏「会话不存在」→ 订 [SoforgeRepository.runs] 后本地按 id 找，
     * **空表**才是未到达（回报偏差 24）。
     */
    val runs by repository.runs().collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())
    // 配置条的环境候选（与发起页同源：`envs()` 订阅面 × 该专家的 envs 配对，见 envCandidatesOf）
    val envs by repository.envs().collectAsStateWithLifecycle(emptyList())
    // 输入卡模型选择器的候选（2026-12-18 模型接入批；只读订阅面，无命令腿，见 SoforgeRepository.models）
    val models by repository.models().collectAsStateWithLifecycle(emptyList())
    val approvals by repository.approvals().collectAsStateWithLifecycle(emptyList())
    val pendingList by repository.pendingApprovals().collectAsStateWithLifecycle(emptyList())
    val artifacts by remember(key) { repository.artifactsOf(key) }.collectAsStateWithLifecycle(emptyList())
    // 手机侧长任务投影（unit/progress 折叠结果）；PC 端会话 / 种子运行为 null
    val longTask by remember(key) { repository.longTask(key) }.collectAsStateWithLifecycle(null)

    val run = runs.firstOrNull { it.id == key }
    if (run == null) {
        MissingRunScreen(
            arrived = runs.isNotEmpty(),
            navController = navController,
            sheets = sheets,
            modifier = modifier
        )
        return
    }

    val listState = rememberLazyListState()
    val approvalsById = remember(approvals) { approvals.associateBy { it.id } }
    // js 的 `K.pendingApprovalForRun(run.id)` = pendingApprovals().find(runId)（core.js:61）
    val pending = pendingList.firstOrNull { it.runId == run.id }
    val agent = agentOf(run, presets)
    val steps = visibleSteps(run, approvalsById)
    val paused = run.status == RunStatus.Paused
    // 已用时唯一取值口是 core/state/RunTicker（§7 RISK-04），本包不再算一遍
    val elapsed = run.rememberElapsedLabel(repository)
    // 回报偏差 15：js 的 `state.drafts[runId]` 跨屏存活且按运行分格；屏内 remember 只在离开本屏时丢
    var draft by remember(run.id) { mutableStateOf("") }
    /**
     * 输入卡上被选中的模型 id（2026-12-18 模型接入批）。同 [draft] 一条口径：**按运行分格的屏内态**，
     * 不落 `AppSettings`（§9 Q-08 的持久化键集只有 4 枚，模型选择不是偏好）、不写进
     * [com.soforge.mobile.core.model.CreateDraft]、不随追加指令外发（本原型无推理后端）。
     * `null`＝本会话未选过，显示态由 `selectedModelOf` 回落清单首项。
     */
    var modelId by remember(run.id) { mutableStateOf<String?>(null) }

    // 时间线之前的两个非步骤条目（jump + divider）——索引定位必须按同一个偏移
    val jumpShown = run.status == RunStatus.WaitingApproval && pending != null
    val stepTopOffset = if (jumpShown) 2 else 1
    val nearBottomPx = with(LocalDensity.current) { NEAR_BOTTOM_DP.toPx() }

    /** js 的 `scrollToStep`（core.js:301-309）：按条目定位；闪环不移植（回报偏差 19）。 */
    val scrollToStep: suspend (String) -> Boolean = { stepId ->
        val index = steps.indexOfFirst { it.id == stepId }
        if (index < 0) {
            false
        } else {
            listState.animateScrollToItem(stepTopOffset + index)
            true
        }
    }
    /** js 的 `root.scrollTop = root.scrollHeight`（`scroll: 'bottom'`）。 */
    val scrollToEnd: suspend () -> Unit = {
        listState.animateScrollToItem((stepTopOffset + steps.size - 1).coerceAtLeast(0))
    }

    // 深链定位（§9 Q-12）：js 读到 `state.route.focus` 即 `delete`（core.js:293-297）→ 只消费一次；
    // 首帧步骤未到值时不算消费，等 steps.size 变化再咬合。闪环同上不移植。
    var focusConsumed by remember(run.id) { mutableStateOf(false) }
    LaunchedEffect(run.id, focusStepId, steps.size) {
        if (focusConsumed || steps.isEmpty() || focusStepId.isNullOrEmpty()) return@LaunchedEffect
        focusConsumed = true
        scrollToStep(focusStepId)
    }

    // js 的 `refresh({ followNearBottom: true })`（flows2.js:405 / 442，core.js:271 的 wasNear 判据）：
    // 只有本来就在底部附近才跟随，否则保留原位（回报偏差 26：130 CSS px 按密度换算成设备像素）。
    var lastStepCount by remember(run.id) { mutableStateOf(steps.size) }
    LaunchedEffect(run.id, steps.size) {
        val grew = steps.size > lastStepCount
        lastStepCount = steps.size
        if (grew && listState.isNearBottom(nearBottomPx)) scrollToEnd()
    }

    val actions = TimelineActions(
        onToggleStep = { stepId ->
            // js `toggleStep`（flows2.js:411-418）：run 或 step 取不到就直接返回，不动状态
            if (steps.any { it.id == stepId }) uiState.toggleStep(stepId)
        },
        onOpenArtifact = { artifactId -> sheets.open(SheetSpec.artifact(artifactId)) },
        onJumpApproval = { approvalId ->
            val apr = approvalsById[approvalId]
            // js `scrollToApproval`（core.js:310-314）：定位不到该步就退成贴底
            if (apr != null) scope.launch { if (!scrollToStep(apr.stepId)) scrollToEnd() }
        },
        onApprove = { approvalId ->
            scope.launch {
                repository.approve(approvalId)
                scrollToEnd()
            }
        },
        onReject = { approvalId ->
            scope.launch {
                repository.reject(approvalId)
                scrollToEnd()
            }
        },
        onModify = { approvalId -> sheets.open(SheetSpec.modify(approvalId)) },
        onApprovalDetail = { approvalId -> sheets.open(SheetSpec.approval(approvalId)) },
        onResumeRun = { scope.launch { repository.resumeRun(run.id) } }
    )

    /** `sendFollowup`（flows2.js:376-409）：trim → 清草稿 → 落步骤 → 贴底。空串与暂停在控件侧已堵（偏差 1）。 */
    val submitDraft: (String) -> Unit = { raw ->
        val text = raw.trim()
        if (text.isNotEmpty() && !paused) {
            draft = ""
            scope.launch {
                repository.sendFollowup(run.id, text)
                scrollToEnd()
            }
        }
    }

    /** `composerMain`（flows2.js:446-455）三档分流。 */
    val onComposerMain: () -> Unit = {
        when {
            // running / waiting_approval → 只开暂停 Sheet，真正的 `pauseRun` 在 Sheet 的确认键上
            run.status == RunStatus.Running || run.status == RunStatus.WaitingApproval ->
                sheets.open(SheetSpec.pause(run.id))
            paused -> scope.launch { repository.resumeRun(run.id) }
            else -> {
                // js 读 `run.artifacts` 的首个可解析项；§8 D-19 规定 Kotlin 侧唯一读法是
                // artifactsOf(runId)（新→旧），故这里取该列表首项。无产物时 js 另发一条 Toast（不发，偏差 1）
                val first = artifacts.firstOrNull()
                if (first != null) sheets.open(SheetSpec.artifact(first.id))
                else SoforgeNav.setTab(navController, sheets, TabRoot.Artifacts)
            }
        }
    }

    AppScaffold(
        modifier = modifier,
        glow = ShellGlow.Run,
        header = {
            Column {
                RunTopBar(
                    title = run.title,
                    agentName = agent?.name ?: run.agent,
                    envLabel = run.envLabel.ifEmpty { run.env.wire },
                    runId = run.id,
                    navController = navController,
                    sheets = sheets
                )
                RunStatusStrip(
                    run = run,
                    elapsed = elapsed,
                    modifier = Modifier.padding(start = 14.dp, end = 14.dp, bottom = 6.dp)
                )
                val projection = longTask
                if (projection != null && projection.known) {
                    LongTaskProgressCard(
                        projection = projection,
                        modifier = Modifier.padding(start = 14.dp, end = 14.dp, bottom = 6.dp)
                    )
                }
            }
        },
        footer = {
            // 键盘（2026-12-18 真机腿）：`MainActivity.kt:63` 开了 `enableEdgeToEdge()`，manifest 的
            // `adjustResize`（`AndroidManifest.xml:25`）在 edge-to-edge 下不再缩窗口 ⇒ IME 是**叠**在
            // 窗口上的，实测弹键盘后整段 footer（配置条 + 输入卡 + 快捷回复）都在键盘之下。
            // 所以 footer 外壳统一吃 `imePadding()`：收起时 inset=0＝逐字不变；弹起时整段上浮。
            // `ComposerDock` 自带的 `navigationBarsPadding()` 保留（安全区仍归它画），两者在弹键时
            // 叠加出的那段底部空白由 dock 自己的 `drawBehind` 用 navBg 填掉，不会出现裸色带。
            Column(modifier = Modifier.fillMaxWidth().imePadding()) {
                // 1130 B1：恢复态的正文优先读 `run.nextAction`（对账/暂停写入的数据串），
                // 种子运行该字段恒为 null（全仓无 seed 赋值点），回落静态文案＝逐字不变。
                if (paused) PausedBanner(onResume = actions.onResumeRun, note = run.nextAction)
                RunConfigBar(
                    run = run,
                    presets = presets,
                    envs = envs,
                    // 配置条唯一的出口：这套选择再发起一次（createRun 内部会 startSimulation），随后进新会话
                    onRelaunch = { payload ->
                        scope.launch {
                            val again = repository.createRun(payload)
                            SoforgeNav.openRun(navController, sheets, again.id)
                        }
                    }
                )
                ComposerDock(
                    run = run,
                    draft = draft,
                    onDraftChange = { draft = it },
                    onSubmit = { submitDraft(draft) },
                    onMain = onComposerMain,
                    onQuickReply = submitDraft,
                    // 模型选择器：候选只读、选中态在本屏（见 modelId 注），上抛即换显示名
                    models = models,
                    selectedModelId = modelId,
                    onModelSelect = { modelId = it }
                )
            }
        }
    ) {
        RunTimeline(
            run = run,
            approvals = approvalsById,
            artifacts = artifacts,
            expandedStepIds = chrome.expandedStepIds,
            pending = pending,
            actions = actions,
            listState = listState,
            modifier = Modifier.weight(1f)
        )
    }
}

/**
 * `.topbar`（`:771-775`）：back-btn + `.run-title-wrap`（`flex: 1`）+ `.icon-btn`。
 * 度量按 [TopBarMetrics] 取同值（`styles.css:483-496`），因为这一屏的标题带不是 `.topbar-title`。
 * inset 归属组件自己（`AppScaffold.kt` 文件头口径 2）→ 这里带 `statusBarsPadding()`。
 */
@Composable
private fun RunTopBar(
    title: String,
    agentName: String,
    envLabel: String,
    runId: String,
    navController: NavHostController,
    sheets: SoforgeSheetHolder,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(
                start = TopBarMetrics.startEnd,
                end = TopBarMetrics.startEnd,
                top = TopBarMetrics.top,
                bottom = TopBarMetrics.bottom
            ),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(TopBarMetrics.gap)
    ) {
        IconBtn(
            onClick = { SoforgeNav.goBack(navController, sheets) },
            icon = RunCopy.BACK_ICON,
            contentDescription = RunCopy.BACK_DESC,
            variant = IconBtnVariant.Back
        )
        RunTitleBlock(
            title = title,
            agentName = agentName,
            envLabel = envLabel,
            modifier = Modifier.weight(1f)
        )
        IconBtn(
            onClick = { sheets.open(SheetSpec.runInfo(runId)) },
            icon = RunCopy.INFO_ICON,
            contentDescription = RunCopy.INFO_DESC
        )
    }
}

/**
 * `buildRun` 的 `if (!run)` 整屏（`:748`）：topbar 换文案 + `.empty-state` + 「查看任务」跳 tasks tab。
 * [arrived] 为 false 时（Flow 首帧未到值）只给顶栏，不抢跑错误态——见 [RunScreen] 里的说明。
 */
@Composable
private fun MissingRunScreen(
    arrived: Boolean,
    navController: NavHostController,
    sheets: SoforgeSheetHolder,
    modifier: Modifier = Modifier
) {
    AppScaffold(
        modifier = modifier,
        header = {
            TopBar(
                title = if (arrived) RunCopy.MISSING_TITLE else "",
                sub = if (arrived) RunCopy.MISSING_SUB else null,
                leading = {
                    IconBtn(
                        onClick = { SoforgeNav.goBack(navController, sheets) },
                        icon = RunCopy.BACK_ICON,
                        contentDescription = RunCopy.BACK_DESC,
                        variant = IconBtnVariant.Back
                    )
                }
            )
        }
    ) {
        if (arrived) {
            EmptyState(
                icon = RunCopy.MISSING_EMPTY_ICON,
                title = RunCopy.MISSING_EMPTY_TITLE,
                text = RunCopy.MISSING_EMPTY_BODY,
                action = {
                    Btn(
                        text = RunCopy.MISSING_CTA,
                        onClick = { SoforgeNav.setTab(navController, sheets, TabRoot.Tasks) },
                        variant = BtnVariant.Primary
                    )
                }
            )
        }
    }
}

/** `core.js:271` 的 `wasNear` 阈值（`scrollHeight - scrollTop - clientHeight < 130`，单位 CSS px）。 */
private val NEAR_BOTTOM_DP = 130.dp

/**
 * 长任务进度卡（手机本地执行档）：按 `SessionProjection.longTask` 渲染「已完成/总数 + 当前单元」，
 * 空/未知态不伪造（调用侧仅在 `known` 时渲染）；单元终态用 lime 标出。
 */
@Composable
private fun LongTaskProgressCard(projection: LongTaskProjection, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = RoundedCornerShape(14.dp)
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface2, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(text = "长任务进度", color = colors.text, style = type.cardStrong, modifier = Modifier.weight(1f))
            Text(
                text = "${projection.done}/${projection.total}",
                color = colors.text2,
                style = type.cardMeta
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(4.dp)
                .clip(RoundedCornerShape(2.dp))
                .background(colors.border)
        ) {
            val fraction = if (projection.total == 0) 0f else projection.done.toFloat() / projection.total
            Box(
                modifier = Modifier
                    .fillMaxWidth(fraction.coerceIn(0f, 1f))
                    .height(4.dp)
                    .clip(RoundedCornerShape(2.dp))
                    .background(colors.lime)
            )
        }
        val current = projection.currentKey
        if (!current.isNullOrBlank()) {
            Text(text = "当前单元 · $current", color = colors.amber, style = type.cardMeta)
        }
        projection.units.take(6).forEach { unit ->
            val statusLabel = when (unit.status) {
                LongTaskUnitStatus.Pending -> "待开始"
                LongTaskUnitStatus.Running -> "进行中"
                LongTaskUnitStatus.Done -> "已完成"
                LongTaskUnitStatus.Skipped -> "已跳过"
                LongTaskUnitStatus.Failed -> "失败"
            }
            Text(
                text = "${unit.key} · $statusLabel" + if (unit.title.isNotBlank()) " · ${unit.title}" else "",
                color = if (unit.status == LongTaskUnitStatus.Done) colors.lime else colors.text3,
                style = type.cardMeta,
                maxLines = 1
            )
        }
        if (projection.units.size > 6) {
            Text(text = "… 其余 ${projection.units.size - 6} 个单元", color = colors.text3, style = type.cardMeta)
        }
    }
}

/**
 * [LazyListState] 侧的 `wasNear`：末项已在视口内、且它的下沿超出视口底的量小于阈值。
 * 阈值传设备像素（[NEAR_BOTTOM_DP] 已由密度换算）。空表按 js 的「prevRoot 不存在」取 true。
 *
 * 读数以 [LazyListState.layoutInfo] 为唯一来源（`LazyListLayoutInfo` 上没有 `itemCount` /
 * `lastVisibleItemIndex` 两枚属性）：条数取 `totalItemsCount`，末可见项下标取
 * `visibleItemsInfo.last().index`，两者合起来就是 js 那句「末项是否已在视口内」。
 */
private fun LazyListState.isNearBottom(thresholdPx: Float): Boolean {
    val info = layoutInfo
    if (info.totalItemsCount == 0) return true
    val last = info.visibleItemsInfo.lastOrNull() ?: return false
    if (last.index < info.totalItemsCount - 1) return false
    return last.offset + last.size - info.viewportEndOffset < thresholdPx
}
