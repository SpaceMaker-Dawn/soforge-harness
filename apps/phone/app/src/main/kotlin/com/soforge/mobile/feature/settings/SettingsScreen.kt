package com.soforge.mobile.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.component.StatusPill
import com.soforge.mobile.core.designsystem.component.Switch
import com.soforge.mobile.core.designsystem.component.SwitchRow
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.Routes
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.SoforgeTabBar
import com.soforge.mobile.navigation.TabRoot

/**
 * 设置页（§6.2 的 `feature/settings` 主屏；蓝本 `design/mobile/js/screens.js:346-453` 的
 * `buildSettings` + `design/mobile/js/app.js:20-27 / 32 / 38 / 64-67` 的动作分流）。
 *
 * 槽位对位：本页在 `.screen-settings` 里是 `.scroll-root.has-tab > .page-pad`（`:364`）——
 * **没有** `.topbar`，也没有 hero 光斑（`ShellGlow` 只有 Home / Run 两档），所以 [AppScaffold]
 * 只给 `tabBar`（`navigation/TabRoots.kt` 顶注：settings 是四枚渲染 tab 条的根之一），
 * 正文整段进 A 组 [ScrollRoot]，与 tasks / artifacts 两屏同一形制。
 *
 * 三键持久化（brief 明列）+ 本批新增的第 4 枚：
 * · `theme` → 两枚主题选项直接写 [SoforgeRepository.setTheme]（js `K.setTheme` 的同值短路
 *   `core.js:409` 落在 Kotlin 侧的 `DemoRepository:600`，本屏不多判一次）；
 * · `motion` → 「减少动效」那行用 A 组 [SwitchRow]（= `.setting-line` + `.switch`），
 *   回调是**翻转**语义，见 [motionFlipped]；
 * · `modelApiKey` → 本批新开的「模型接入」组（蓝本无此组，README §5 行 22）：一行 [ApiKeyRow]
 *   掩码输入 + 一颗保存 + 一颗清除（只在该键非空时出现）。屏侧不持明文副本——输入态由
 *   [ApiKeyRow] 自己记住、提交即清空，本屏只在回调里把已去空白的串交给仓库；
 * · `end` → 本屏**不调** [SoforgeRepository.setEnd]：原型没有那枚控件（端切换在首页顶栏
 *   `screens.js:127-128` 的 `select-end`），写它的责任属 `feature/home`（回报偏差 27）。
 * 三枚的落盘与生效链都在宿主侧：`MainActivity.kt:78-80` 订 `repository.settings()` 驱动
 * `SoforgeTheme(themeMode, motionMode)`，故本屏不需要自己贴主题。
 *
 * Sheet 只触发、不写本体（C 组）：本页发 [SheetSpec] 的 5 类 + 账号——`policy` / `env` /
 * `workspace` / `reset` / `about` / `account`。`select-policy`、`select-workspace`、`confirm-reset`
 * 这些**落在 Sheet 内**的写入动作不在本屏（js 里它们是 sheet 的按钮）。
 *
 * 导航出口三条：通知中心 / 待办收件箱 / 预设专家库走 `K.navigate(...)`（`app.js:20 / 21 / 32`）
 * → [SoforgeNav.push] + [Routes] 的平名，与首页两枚入口同一口径。
 *
 * 三条与蓝本的实测落差（都进回报）：
 * · `open-env-sheet` 在 js 里是 `K.openSheet({ type: 'env' })`（`app.js:25`），行上的
 *   `data-env-id` **没被读**（同属性只在 sheet 内的 `test-env` 上被消费，`app.js:69`）→
 *   这里同样发 [SheetSpec.env] 的缺省档，不把 `env.id` 传成 `focusEnvId`（回报偏差 29）；
 * · js 的三条开关与 `select-theme` 各发一条 Toast（`flows2.js:623 / :629`、`core.js` 的 toast 链）；
 *   Toast 文案属 `res/values/strings.xml`（A 组），本包不得改 → 不发，反馈由开关自身承载
 *   （回报偏差 1 同族）。
 * · 本屏不消费 [uiState]（无 Toast、无步骤展开），参数保留是为了 D 组按同一形参表接线
 *   （同 `feature/inbox` / `feature/notifications` 的口径）。
 */
@Composable
fun SettingsScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val settings by repository.settings().collectAsStateWithLifecycle()

    /**
     * `workspaces(end)` 每调一次新建一枚 `MutableStateFlow`（`DemoRepository:182`），
     * 故按 `end` 记忆——与 `feature/home/HomeScreen.kt:72` 同一写法。空池回落整表首枚
     * 已在仓库侧做过（§5.4），本屏只兜「首帧未到值」。
     */
    val workspaces by remember(settings.end) { repository.workspaces(settings.end) }
        .collectAsStateWithLifecycle(emptyList())
    val envs by repository.envs().collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())
    val unread by repository.unreadCount().collectAsStateWithLifecycle(0)
    val pendingList by repository.pendingApprovals().collectAsStateWithLifecycle(emptyList())
    // js 的 `K.currentWorkspace()`：`|| pool[0]` 兜的是「当前 id 不在池里」，pool 恒非空
    val workspace = currentWorkspaceOf(settings, workspaces)
    val wsName = workspace?.name.orEmpty()

    AppScaffold(
        modifier = modifier,
        tabBar = {
            SoforgeTabBar(
                active = TabRoot.Settings,
                onSelect = { SoforgeNav.setTab(navController, sheets, it) },
                onCreate = { SoforgeNav.openCreate(navController, sheets) }
            )
        }
    ) {
        // imePadding：宿主是 edge-to-edge（`MainActivity.kt:63`），IME 叠画不缩窗口——运行页真机腿已实测
        // 过这一条（README §8.6）。本页新增的掩码输入行是全页唯一会叫出键盘的控件，故滚动容器自己
        // 吃掉这段 inset：收起时 inset=0＝逐字不变，弹起时整段内容上浮、聚焦行由 verticalScroll 滚进可见区。
        ScrollRoot(modifier = Modifier.weight(1f).imePadding()) {
            SettingsPageHeading()
            ProfileCard(
                sub = profileSubOf(wsName),
                onClick = { sheets.open(SheetSpec.account()) }
            )

            SettingsGroup(title = SettingsCopy.GROUP_APPEARANCE, kicker = SettingsCopy.KICKER_APPEARANCE) {
                // `.theme-seg`（:349）：`repeat(2, minmax(0,1fr))` + gap 8 + 内距 11 / 12 / 12
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 12.dp, top = 11.dp, end = 12.dp, bottom = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    THEME_OPTIONS.forEach { option ->
                        ThemeOption(
                            spec = option,
                            active = settings.theme == option.mode,
                            onClick = { scope.launch { repository.setTheme(option.mode) } },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
                SwitchRow(
                    title = SettingsCopy.MOTION_TITLE,
                    // 显示态是 `motion === 'reduced'`（:377），写入是翻转（flows2.js:620）——两条口径不同
                    checked = isMotionReduced(settings.motion),
                    onCheckedChange = {
                        scope.launch { repository.setMotion(motionFlipped(settings.motion)) }
                    },
                    sub = SettingsCopy.MOTION_SUB,
                    divider = false
                )
            }

            SettingsGroup(title = SettingsCopy.GROUP_POLICY, kicker = SettingsCopy.KICKER_POLICY) {
                SettingsRow(
                    icon = SettingsCopy.POLICY_ICON,
                    title = SettingsCopy.POLICY_TITLE,
                    sub = SettingsCopy.POLICY_SUB,
                    value = policyValueOf(settings.defaultApproval),
                    onClick = { sheets.open(SheetSpec.policy()) }
                )
                SettingsRow(
                    icon = SettingsCopy.QUOTA_ICON,
                    title = SettingsCopy.QUOTA_TITLE,
                    sub = SettingsCopy.QUOTA_SUB,
                    divider = true,
                    // js 是 `div.srow` + `button.switch`：整行不响应点击，只有开关可点
                    trailing = {
                        Switch(
                            checked = settings.quotaAlert,
                            onCheckedChange = { scope.launch { repository.setQuotaAlert(!settings.quotaAlert) } }
                        )
                    }
                )
                SettingsRow(
                    icon = SettingsCopy.NOTIFY_ICON,
                    title = SettingsCopy.NOTIFY_TITLE,
                    sub = SettingsCopy.NOTIFY_SUB,
                    divider = true,
                    trailing = {
                        Switch(
                            checked = settings.notify,
                            onCheckedChange = { scope.launch { repository.setNotify(!settings.notify) } }
                        )
                    }
                )
                SettingsRow(
                    icon = SettingsCopy.NOTIFICATIONS_ICON,
                    title = SettingsCopy.NOTIFICATIONS_TITLE,
                    sub = SettingsCopy.NOTIFICATIONS_SUB,
                    value = notificationsValueOf(unread),
                    divider = true,
                    onClick = { SoforgeNav.push(navController, sheets, Routes.NOTIFICATIONS) }
                )
                SettingsRow(
                    icon = SettingsCopy.INBOX_ICON,
                    title = SettingsCopy.INBOX_TITLE,
                    sub = SettingsCopy.INBOX_SUB,
                    value = inboxValueOf(pendingList.size),
                    divider = true,
                    onClick = { SoforgeNav.push(navController, sheets, Routes.INBOX) }
                )
            }

            SettingsGroup(title = SettingsCopy.GROUP_ENVS, kicker = envsKickerOf(envs.size)) {
                envs.forEachIndexed { index, env ->
                    SettingsRow(
                        icon = env.icon,
                        title = env.name,
                        sub = env.desc,
                        // `.row-title.mono-title`（:402）只加在环境名上，副行仍是正文字体
                        monoTitle = true,
                        divider = index > 0,
                        onClick = { sheets.open(SheetSpec.env()) },
                        trailing = {
                            StatusPill(
                                label = env.statusLabel,
                                tone = envToneOf(env.status),
                                icon = envIconOf(env.status)
                            )
                        }
                    )
                }
            }

            SettingsGroup(title = SettingsCopy.GROUP_MODEL, kicker = SettingsCopy.KICKER_MODEL) {
                // 密钥只走这一条腿：写本机 → SettingsStore 的第 4 枚键；行值恒是掩码串（apiKeyStatusOf）
                ApiKeyRow(
                    saved = settings.modelApiKey,
                    onSave = { value -> scope.launch { repository.setModelApiKey(value) } },
                    onClear = { scope.launch { repository.setModelApiKey("") } }
                )
            }

            SettingsGroup(title = SettingsCopy.GROUP_SCOPE, kicker = SettingsCopy.KICKER_SCOPE) {
                SettingsRow(
                    icon = SettingsCopy.WORKSPACE_ICON,
                    title = SettingsCopy.WORKSPACE_TITLE,
                    sub = SettingsCopy.WORKSPACE_SUB,
                    value = wsName,
                    onClick = { sheets.open(SheetSpec.workspace()) }
                )
                SettingsRow(
                    icon = SettingsCopy.PRESETS_ICON,
                    title = SettingsCopy.PRESETS_TITLE,
                    sub = SettingsCopy.PRESETS_SUB,
                    value = presetsValueOf(presets.size),
                    divider = true,
                    onClick = { SoforgeNav.push(navController, sheets, Routes.PRESETS) }
                )
                SettingsRow(
                    icon = SettingsCopy.ACCOUNT_ICON,
                    title = SettingsCopy.ACCOUNT_TITLE,
                    sub = SettingsCopy.ACCOUNT_SUB,
                    value = SettingsCopy.ACCOUNT_VALUE,
                    divider = true,
                    onClick = { sheets.open(SheetSpec.account()) }
                )
            }

            SettingsGroup(title = SettingsCopy.GROUP_GENERAL, kicker = SettingsCopy.KICKER_GENERAL) {
                SettingsRow(
                    icon = SettingsCopy.RESET_ICON,
                    title = SettingsCopy.RESET_TITLE,
                    sub = SettingsCopy.RESET_SUB,
                    // `.srow.is-danger` + `.row-icon.danger`（:438-439）；`resetDemo()` 落在 Sheet 的确认键
                    iconTone = RowIconTone.Danger,
                    onClick = { sheets.open(SheetSpec.reset()) }
                )
                SettingsRow(
                    icon = SettingsCopy.ABOUT_ICON,
                    title = SettingsCopy.ABOUT_TITLE,
                    sub = SettingsCopy.ABOUT_SUB,
                    value = SettingsCopy.ABOUT_VALUE,
                    iconTone = RowIconTone.Info,
                    divider = true,
                    onClick = { sheets.open(SheetSpec.about()) }
                )
            }

            SettingsVersion()
        }
    }
}
