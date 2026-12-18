package com.soforge.mobile.feature.notifications

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.IconBtn
import com.soforge.mobile.core.designsystem.component.IconBtnVariant
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.component.TopBar
import com.soforge.mobile.core.model.AppNotification
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.TabRoot
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * 通知中心（§6.2 的 `feature/notifications`，蓝本 `design/mobile/js/screens.js:552-582`）。
 *
 * 这是**推入式全屏页**，不在四枚 tab 根里（`navigation/TabRoots.kt` 实测口径：只有
 * home / tasks / artifacts / settings 渲染 tab 栏）→ [AppScaffold] 只给 [header]，
 * 不给 `tabBar`，底部留白随之落到 CSS 的无 tab 一档（28dp）。
 *
 * 行为逐条对 `core.js:379-388` 的 `openNotification()`：先置已读，再按 `action.type` 分派，
 * 分派表在 [NotifRoute] 里，本屏只负责把它翻成导航/Sheet 动作。
 *
 * TODO(C 组 / chrome)：`flows2.js:691-696` 在 markAllRead 后还有 `K.toast('已全部标为已读','check')`。
 *   发 Toast 需要 `ToastSpec(@StringRes …)`（见 `core/state/SoforgeUiState.kt:61`），
 *   而新增 `res/values/strings.xml` 条目属 A 组文件、本棒被禁止改动 → 该 Toast **未落**，
 *   已登记在回报的偏差 1。同理本屏的 [uiState] 参数当前未被消费（保留是为了 D 组同形参接线）。
 */
@Composable
fun NotificationsScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val notifications by repository.notifications().collectAsStateWithLifecycle(initialValue = emptyList())
    val scope = rememberCoroutineScope()
    // 未读数由同一份订阅现算：仓库另有 unreadCount()，但两处订阅会让计数与列表短暂不同步
    val unread = notifications.count { !it.read }

    AppScaffold(
        modifier = modifier,
        header = {
            TopBar(
                title = NotificationsCopy.TITLE,
                sub = NotificationsCopy.SUB,
                leading = {
                    // screens.js:570 的 .back-btn（aria-label 返回）；TopBar 会在无 trailing 时补 .topbar-spacer
                    IconBtn(
                        onClick = { SoforgeNav.goBack(navController, sheets) },
                        icon = "chevron-left",
                        contentDescription = NotificationsCopy.BACK,
                        variant = IconBtnVariant.Back
                    )
                }
            )
        }
    ) {
        ScrollRoot(modifier = Modifier.weight(1f)) {
            NotifToolbar(unread = unread, onMarkAll = {
                // flows2.js:691 的短路：unread === 0 直接返回（按钮同档禁用，这里是双保险）
                if (unread > 0) scope.launch { repository.markAllRead() }
            })

            if (notifications.isEmpty()) {
                EmptyState(
                    icon = NotificationsCopy.EMPTY_ICON,
                    title = NotificationsCopy.EMPTY_TITLE,
                    text = NotificationsCopy.EMPTY_BODY
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    // `.notif-list { gap: 8px }`
                    notifications.forEach { notification ->
                        NotifRow(
                            notification = notification,
                            onClick = { openNotification(notification, repository, sheets, navController, scope) }
                        )
                    }
                }
            }
        }
    }
}

/**
 * `openNotification()`（`core.js:379-388`）的四条出口。
 *
 * · 置已读是**不等返回**的：js 同步改 `n.read`，Compose 侧改的是仓库快照，回流由
 *   [repository.notifications] 的 Flow 触发重算；跳转本身不依赖已读态，故 `launch` 后即分派。
 * · 三条跳转都经 [SoforgeNav] / [SoforgeSheetHolder]，本屏**不**自己拼路由串、也**不**渲染 Sheet 本体。
 * · `approval` 在 js 里先 `refresh()` 再 `openApproval(act.id)`（`:384`）——`refresh()` 的作用是
 *   让已读态上屏（见上条），Kotlin 侧由 Flow 自动完成，故只剩开 Sheet 一件事。
 * · `env` 的 `focus` 传的是环境 id（js 的 `act.id`）；[EnvId.fromWire] 认不到时退化为
 *   无高亮的环境面板（js 同样会把未知 focus 原样塞进 Sheet，`sheets.js` 里查不到就不高亮）。
 */
private fun openNotification(
    notification: AppNotification,
    repository: SoforgeRepository,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    scope: CoroutineScope
) {
    val action = notification.action
    // js:382 无条件 `n.read = true`（重复写同值由仓库的 distinctUntilChanged 自然吞掉），故不加已读判断
    scope.launch { repository.markRead(notification.id) }
    when (NotifRoute.of(action)) {
        NotifRoute.ApprovalSheet -> action?.let { sheets.open(SheetSpec.approval(it.targetId)) }
        NotifRoute.RunPage -> action?.let { SoforgeNav.openRun(navController, sheets, it.targetId) }
        NotifRoute.EnvSheet -> {
            SoforgeNav.setTab(navController, sheets, TabRoot.Settings)
            sheets.open(SheetSpec.env(EnvId.fromWire(action?.targetId)))
        }

        // 无 action：js 只 refresh()，即仅置已读、不跳转
        NotifRoute.MarkOnly -> Unit
    }
}
