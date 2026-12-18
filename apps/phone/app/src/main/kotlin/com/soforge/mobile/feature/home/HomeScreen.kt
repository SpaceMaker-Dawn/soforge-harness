package com.soforge.mobile.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.HomeTopBar
import com.soforge.mobile.core.designsystem.component.IconBtn
import com.soforge.mobile.core.designsystem.component.IconBtnVariant
import com.soforge.mobile.core.designsystem.component.MiniSegment
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.component.SectionHead
import com.soforge.mobile.core.designsystem.component.SegOption
import com.soforge.mobile.core.designsystem.component.ShellGlow
import com.soforge.mobile.core.designsystem.component.ToastSpec
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.core.state.pendingFor
import com.soforge.mobile.core.state.rememberElapsedLabel
import com.soforge.mobile.core.state.statsOf
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.Routes
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.SoforgeTabBar
import com.soforge.mobile.navigation.TabRoot
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * 工作台（§6.2 的 `feature/home`，蓝本 `design/mobile/js/screens.js:53-163` 的 `buildHome()`）。
 *
 * · 顶栏用共享件 [HomeTopBar]：端切换 MiniSegment 落在 **`actions` 槽**、排在通知按钮之前
 *   （2026-12-18 用户反馈：switch 移到右侧，右侧顺序＝switch → 铃铛 → 头像）。原型 CSS 里
 *   `.mini-seg` 在 `.brand-lockup` 内（`screens.js:126-129`），这一改动是对原型的**刻意偏离**；
 *   `HomeTopBar` 的 `middle` 槽本屏不再使用，共享件未改（§2.7 禁改 `core/designsystem`）。
 *   分段项在 2026-12-18 第二轮反馈里由文本换成 `monitor` / `smartphone` 两枚图标
 *   （`HomeCopy.END_PC` / `END_MOBILE` 退为 `contentDescription`）——这一档需要动共享件
 *   `MiniSegment` / `SoforgeIcons`，由用户显式授权，且只是向后兼容的加法。
 *   端切换调 [SoforgeRepository.setEnd]——它按 §5.2 的调用序做完「设 end → 取该端池首项设
 *   workspace → 持久化」，本屏订阅回流并在成功后补发 :656 那枚 Toast（见下方 F-1 条）。
 *   候选池随端变（手机 3 / PC 2），任务与产物**不联动**（§5.4 的「明确不做」）。
 * · 「快速开始」与「预设专家库」两条横向轨道已按用户反馈整块删除（首页只留问候 / 统计条 /
 *   正在运行 / 待你处理 / 最近任务）；`HomeRail` 与 `QuickCard` 及其数据源随之退场，
 *   发起创建仍走底部 `+`（[SoforgeNav.openCreate]）与预设页。
 * · 所有 Sheet 只发 [SheetSpec]（本体属 C 组）；导航一律经 [SoforgeNav]。
 * · `scroll-root.has-tab` 的底部留白由 [AppScaffold] 的 `tabBar != null` 分支给出，本屏只挂
 *   [ScrollRoot] 并 `weight(1f)`（同其余三屏）。
 *
 * **F-1 已落（2026-12-18）**：`flows2.js:647-657` 的 `select-end` 末尾那枚
 * `K.toast(K.endLabel(next) + ' · ' + first.name, 'briefcase')` 现在会发——`setEnd` 成功后读回该端候选池
 * 首项（`repository.workspaces(next).first()`，与 `setEnd` 内部落 workspaceId 的是同一枚），文案走
 * `R.string.home_end_switch_toast`（`%1$s · %2$s`）配 [ToastSpec] 的 `args`。因此
 * `core/designsystem/component/ToastHost.kt` 与 `core/state/SoforgeUiState.kt` **都未改**：`args` 早已就位，
 * 只是此前全模块 **0 处** `showToast` 调用，这条腿从未被走过。空池时不发 Toast（原型会在 `first.id`
 * 上抛 TypeError，本处 `firstOrNull` 兜住；实际种子手机 3 / PC 2 恒非空）。[uiState] 参数自此被消费。
 */
@Composable
fun HomeScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val settings by repository.settings().collectAsStateWithLifecycle()
    val runs by repository.runs().collectAsStateWithLifecycle(initialValue = emptyList())
    val pendingAprs by repository.pendingApprovals().collectAsStateWithLifecycle(initialValue = emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(initialValue = emptyList())
    val unread by repository.unreadCount().collectAsStateWithLifecycle(initialValue = 0)
    // 候选池按端订阅（契约里端语义的唯一落点，§5.4）：end 变了要换 Flow 实例
    val pool by remember(settings.end) { repository.workspaces(settings.end) }
        .collectAsStateWithLifecycle(initialValue = emptyList())

    val stats = remember(runs, pendingAprs) { statsOf(runs, pendingAprs) }
    val hero = remember(runs) { heroOf(runs) }
    val workspace = remember(pool, settings.workspaceId) { currentWorkspaceOf(pool, settings.workspaceId) }
    val heroAgent = remember(presets, hero) { hero?.let { presetOfId(presets, it.agent) } }
    val heroPending = remember(pendingAprs, hero) { hero?.let { pendingAprs.pendingFor(it.id) } }
    val elapsed = hero?.rememberElapsedLabel(repository) ?: ""
    val runById = remember(runs) { runs.associateBy { it.id } }
    // js 的 `K.agentOf(r) || PRESETS[0]`：未命中回落首枚。首页的两条预设轨道已按用户反馈删除，
    // 该回落现在只喂「待你处理」与「最近任务」两条腿
    val firstPreset = presets.firstOrNull()

    AppScaffold(
        modifier = modifier,
        glow = ShellGlow.Home,
        header = {
            HomeTopBar(
                brandName = HomeCopy.BRAND,
                actions = {
                    // 2026-12-18 用户反馈：端切换从品牌组（`middle` 槽）移到动作组**首位**，排在铃铛左边。
                    // HomeTopBar 的 actions 本身就在 Row 内（`spacedBy(actionsGap)`），三子项直排即可
                    // 两项的 key 用 wire 值（pc / mobile），与 EndKind.fromWire 同形（screens.js:126-129）
                    MiniSegment(
                        // 2026-12-18 用户反馈（第二轮）：分段项由文本换成语义图标，label 退为无障碍名。
                        // monitor / smartphone 是 App 侧自造的两枚 vector（原型 sprite 无此语义），见 SoforgeIcons 头注
                        options = listOf(
                            SegOption(EndKind.Pc.wire, HomeCopy.END_PC, icon = "monitor"),
                            SegOption(EndKind.Mobile.wire, HomeCopy.END_MOBILE, icon = "smartphone")
                        ),
                        selectedKey = settings.end.wire,
                        label = HomeCopy.END_SWITCH_LABEL,
                        onSelect = { key ->
                            val next = EndKind.fromWire(key)
                            // flows2.js:649 的同值短路（点当前端直接 return，不重跑调用序）
                            if (next != settings.end) {
                                scope.launch {
                                    repository.setEnd(next)
                                    // :656 的 toast：endLabel(next) · 新端池首项名，图标 briefcase。
                                    // setEnd 内部已按 §5.2 把 workspaceId 落到同一枚首项，这里只是把它读回来
                                    val first = repository.workspaces(next).first().firstOrNull()
                                    if (first != null) {
                                        uiState.showToast(
                                            ToastSpec(
                                                messageRes = R.string.home_end_switch_toast,
                                                args = listOf(endLabelOf(next), first.name),
                                                icon = "briefcase"
                                            )
                                        )
                                    }
                                }
                                // :654 的 closeSheet()：顶栏这条路本身不带 Sheet，照抄一次是无害的
                                // （SoforgeSheetHolder.close 同值即 return）
                                sheets.close()
                            }
                        }
                    )
                    IconBtn(
                        onClick = { SoforgeNav.push(navController, sheets, Routes.NOTIFICATIONS) },
                        icon = "bell",
                        contentDescription = HomeCopy.NOTIF_DESC_PREFIX + unread + HomeCopy.NOTIF_DESC_SUFFIX,
                        badge = unread
                    )
                    // screens.js:133 的 .avatar-btn（aria-label「设置」，内容是首字母 L）：
                    // IconBtn 的 Avatar 档只在 icon 分支挂 contentDescription，故语义在本屏补
                    IconBtn(
                        onClick = { SoforgeNav.setTab(navController, sheets, TabRoot.Settings) },
                        modifier = Modifier.semantics { contentDescription = HomeCopy.SETTINGS_DESC },
                        letter = HomeCopy.AVATAR_LETTER,
                        variant = IconBtnVariant.Avatar
                    )
                }
            )
        },
        tabBar = {
            SoforgeTabBar(
                active = TabRoot.Home,
                onSelect = { SoforgeNav.setTab(navController, sheets, it) },
                onCreate = { SoforgeNav.openCreate(navController, sheets) }
            )
        }
    ) {
        ScrollRoot(modifier = Modifier.weight(1f)) {
            HomeGreeting(
                eyebrow = greetingEyebrow(),
                workspace = workspace,
                pending = stats.pending,
                running = stats.running,
                done = stats.done,
                endLabel = endLabelOf(settings.end),
                onOpenWorkspace = { sheets.open(SheetSpec.workspace()) }
            )

            HomeStatStrip(running = stats.running, pending = stats.pending, done = stats.done)

            // screens.js:150 —— eyebrow 两态取 hero 状态，无 hero 也落 UP NEXT（js 的 `hero && …` 同值）
            SectionHead(
                title = HomeCopy.SECTION_RUNNING,
                eyebrow = if (hero?.status == RunStatus.Running) HomeCopy.EYEBROW_LIVE else HomeCopy.EYEBROW_NEXT
            )
            if (hero != null) {
                RunHero(
                    run = hero,
                    agent = heroAgent,
                    elapsed = elapsed,
                    pendingApproval = heroPending,
                    onOpenRun = { SoforgeNav.openRun(navController, sheets, hero.id) },
                    onOpenApproval = { id -> sheets.open(SheetSpec.approval(id)) }
                )
            }

            SectionHead(
                title = HomeCopy.SECTION_PENDING,
                count = stats.pending,
                countWarn = true,
                // screens.js:152 —— 只有 pending > 0 才出「收件箱」弱链
                linkText = if (stats.pending > 0) HomeCopy.LINK_INBOX else null,
                onLinkClick = { SoforgeNav.push(navController, sheets, Routes.INBOX) }
            )
            if (pendingAprs.isEmpty()) {
                EmptyInline(text = HomeCopy.EMPTY_INLINE_TEXT, icon = HomeCopy.EMPTY_INLINE_ICON)
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(HomeMetrics.aprRowGap)) {
                    pendingAprs.forEach { approval ->
                        val run = runById[approval.runId]
                        ApprovalRowItem(
                            approval = approval,
                            run = run,
                            agent = presetOfId(presets, run?.agent.orEmpty()) ?: firstPreset,
                            // 首页每枚都来自 pending 集，故恒开审批 Sheet（core.js:365-371 的已决策跳运行页
                            // 那条分支在收件箱/运行页才有可达输入，见 feature/inbox 的分流）
                            onClick = { sheets.open(SheetSpec.approval(approval.id)) }
                        )
                    }
                }
            }

            SectionHead(
                title = HomeCopy.SECTION_RECENT,
                // screens.js:158 的「全部 ${all.length}」：无「位」后缀，动作是 set-tab tasks
                linkText = HomeCopy.LINK_ALL_PREFIX + runs.size,
                onLinkClick = { SoforgeNav.setTab(navController, sheets, TabRoot.Tasks) }
            )
            RecentTaskList(
                runs = runs.take(4),
                presetOf = { presetOfId(presets, it.agent) },
                onOpenRun = { SoforgeNav.openRun(navController, sheets, it.id) }
            )
        }
    }
}
