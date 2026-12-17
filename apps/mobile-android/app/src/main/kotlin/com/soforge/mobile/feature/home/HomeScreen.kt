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
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.Tone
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
import kotlinx.coroutines.launch

/**
 * 工作台（§6.2 的 `feature/home`，蓝本 `design/mobile/js/screens.js:53-163` 的 `buildHome()`）。
 *
 * · 顶栏用共享件 [HomeTopBar]：`middle` 槽落在 `.brand-lockup` 内（与 CSS 的
 *   `brand-mark` + `brand-name` + `.mini-seg` 同序），因此**没有**改 `AppScaffold.kt`；
 *   端切换只调 [SoforgeRepository.setEnd]——它按 §5.2 的调用序做完「设 end → 取该端池首项设
 *   workspace → 持久化」，本屏只负责订阅回流。候选池随端变（手机 3 / PC 2），
 *   任务与产物**不联动**（§5.4 的「明确不做」）。
 * · 所有 Sheet 只发 [SheetSpec]（本体属 C 组）；导航一律经 [SoforgeNav]。
 * · `scroll-root.has-tab` 的底部留白由 [AppScaffold] 的 `tabBar != null` 分支给出，本屏只挂
 *   [ScrollRoot] 并 `weight(1f)`（同其余三屏）。
 *
 * TODO(C 组 / chrome)：`flows2.js:647-657` 在 `select-end` 末尾还有一枚
 * `K.toast(`${endLabel} · ${first.name}`, 'briefcase')`。[SoforgeUiStateHolder.showToast] 要的是
 * `ToastSpec(messageRes = @StringRes …)`（`ToastHost.kt:68-72`），而端切换提示是**带参数的动态串**，
 * 需要新增 `res/values/strings.xml` 条目——那是 A 组文件、本棒被禁止改动（§7 RISK-03 的归属），
 * 故该 Toast **未落**，[uiState] 参数当前未被消费。登记在回报偏差 1。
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
    val libPreview = remember(presets) { LIB_PREVIEW_IDS.mapNotNull { presetOfId(presets, it) } }
    val runById = remember(runs) { runs.associateBy { it.id } }
    // js 的 `K.agentOf(r) || PRESETS[0]`：未命中回落首枚（与预览轨道的「跳过」不同口径，见回报偏差 6）
    val firstPreset = presets.firstOrNull()

    AppScaffold(
        modifier = modifier,
        glow = ShellGlow.Home,
        header = {
            HomeTopBar(
                brandName = HomeCopy.BRAND,
                middle = {
                    // screens.js:126-129 —— 两项的 key 用 wire 值（pc / mobile），与 EndKind.fromWire 同形
                    MiniSegment(
                        options = listOf(
                            SegOption(EndKind.Pc.wire, HomeCopy.END_PC),
                            SegOption(EndKind.Mobile.wire, HomeCopy.END_MOBILE)
                        ),
                        selectedKey = settings.end.wire,
                        label = HomeCopy.END_SWITCH_LABEL,
                        onSelect = { key ->
                            val next = EndKind.fromWire(key)
                            // flows2.js:649 的同值短路（点当前端直接 return，不重跑调用序）
                            if (next != settings.end) {
                                scope.launch { repository.setEnd(next) }
                                // :654 的 closeSheet()：顶栏这条路本身不带 Sheet，照抄一次是无害的
                                // （SoforgeSheetHolder.close 同值即 return）
                                sheets.close()
                            }
                        }
                    )
                },
                actions = {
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

            SectionHead(title = HomeCopy.SECTION_QUICK, eyebrow = HomeCopy.EYEBROW_TEMPLATES)
            HomeRail {
                QUICK_STARTS.forEach { quick ->
                    QuickCard(
                        title = quick.title,
                        text = quick.text,
                        badgeIcon = presetOfId(presets, quick.presetId)?.icon,
                        badgeTone = presetOfId(presets, quick.presetId)?.tone ?: Tone.Neutral,
                        plusIcon = "plus",
                        // data-preset 走的是 js 的**别名**（character / novel / …），与 Routes.create(presetId)
                        // 同形制（CreateDraft.BLANK_PRESET_ID == "blank" 亦是别名），故传 key 不传 id
                        onClick = { SoforgeNav.openCreate(navController, sheets, quick.key) }
                    )
                }
            }

            SectionHead(
                title = HomeCopy.SECTION_LIBRARY,
                // screens.js:156 的「全部 ${PRESETS.length} 位」——条数现读，不写字面 15
                linkText = HomeCopy.LINK_ALL_PREFIX + presets.size + HomeCopy.LINK_LIBRARY_SUFFIX,
                onLinkClick = { SoforgeNav.push(navController, sheets, Routes.PRESETS) }
            )
            HomeRail {
                libPreview.forEach { preset ->
                    QuickCard(
                        title = preset.name,
                        text = preset.topic + HomeCopy.ROW_SEP + summaryOf(preset),
                        badgeIcon = preset.icon,
                        badgeTone = preset.tone,
                        onClick = { sheets.open(SheetSpec.preset(preset.id)) }
                    )
                }
                QuickCard(
                    title = HomeCopy.LIB_TAIL_TITLE,
                    text = presets.size.toString() + HomeCopy.LIB_TAIL_TEXT_SUFFIX,
                    plusIcon = HomeCopy.LIB_TAIL_ICON,
                    onClick = { SoforgeNav.push(navController, sheets, Routes.PRESETS) }
                )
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
