package com.soforge.mobile.feature.notifications

import com.soforge.mobile.core.designsystem.icon.SoforgeIcons
import com.soforge.mobile.core.model.NotifAction
import com.soforge.mobile.core.model.NotifActionType
import com.soforge.mobile.core.model.NotifKind
import com.soforge.mobile.core.model.Tone

/**
 * 通知中心的文案与纯逻辑（蓝本 `design/mobile/js/screens.js:552-582` 的 `buildNotifications()`
 * 与 `design/mobile/js/core.js:379-388` 的 `openNotification()`）。
 *
 * 与 tasks / artifacts 两包同一口径：本文件承载**无 Android 依赖的纯逻辑**。
 * 本屏也没有可持久化的筛选态（js 同样没有），故只有订阅 + 命令，无 `rememberSaveable`。
 */

/** 屏内中文文案（逐字取自 `buildNotifications()`；资源面上移的限制见回报偏差 1）。 */
internal object NotificationsCopy {
    const val TITLE = "通知中心"
    const val SUB = "审批、运行与环境消息"
    const val BACK = "返回"

    /** `.notif-toolbar` 两态（`screens.js:576`）。 */
    const val UNREAD_SUFFIX = "条未读"
    const val ALL_READ = "全部已读"
    const val MARK_ALL = "全部标为已读"

    const val EMPTY_ICON = "bell"
    const val EMPTY_TITLE = "暂时没有通知"
    const val EMPTY_BODY = "任务完成、需要审批或环境变化时，会在这里提醒你。"

    /** `.unread-dot` 的 `aria-label="未读"`（`screens.js:558`）。 */
    const val UNREAD_DESC = "未读"
}

/**
 * kind → 图标名（js 的 `NOTIF_ICON` 表 + `|| 'bell'` 兜底，`screens.js:552/556`）。
 *
 * ⚠ `core/model/Notification.kt` 的类注释指向 `SoforgeIcons.forNotifKind(kind)`，
 *   实测该函数**不存在**（A 组只落了 `SoforgeIcons.NOTIF_ICON` 映射表），
 *   故在本包内做一次查表 + 回落。那条注释是文档面残留，已登记回报，本棒不改 A 组文件。
 */
internal fun notifIconOf(kind: NotifKind): String = SoforgeIcons.NOTIF_ICON[kind.wire] ?: "bell"

/**
 * kind → 图标框色位（`.notif-icon.approval|done|live|system`，styles-pages.css:232-235）：
 * approval=amber / done=green / live=sky / system=violet。三件套仍由屏侧 `colors.toneOf(tone)` 解析。
 */
internal fun notifToneOf(kind: NotifKind): Tone = when (kind) {
    NotifKind.Approval -> Tone.Amber
    NotifKind.Done -> Tone.Green
    NotifKind.Live -> Tone.Sky
    NotifKind.System -> Tone.Violet
}

/**
 * system 档的描边取 `--border` 而非 `--violet-line`（styles-pages.css:235 是四档里唯一的例外）。
 * 单列成属性是为了把这条**照抄而非统一化**的口径写成代码事实，而不是散在 composable 的 if 里。
 */
internal val NotifKind.usesPlainIconBorder: Boolean get() = this == NotifKind.System

/**
 * 深链出口的四个分支（把 js `core.js:384-387` 的三分支 + `else refresh()` 显式化）。
 * 屏侧只按本枚举分派，避免在 composable 里重复比较 `action.type`。
 */
internal enum class NotifRoute {
    /** `act.type === 'approval'` → js 的 `openApproval(act.id)`（Sheet，本体属 C 组）。 */
    ApprovalSheet,

    /** `act.type === 'run'` → 运行页。 */
    RunPage,

    /** `act.type === 'env'` → js 是 `setTab('settings')` + `openSheet({type:'env', focus})`。 */
    EnvSheet,

    /** 无 action：js 只 `refresh()`，即仅置已读、不跳转。 */
    MarkOnly;

    companion object {
        fun of(action: NotifAction?): NotifRoute = when (action?.type) {
            NotifActionType.Approval -> ApprovalSheet
            NotifActionType.Run -> RunPage
            NotifActionType.Env -> EnvSheet
            else -> MarkOnly
        }
    }
}
