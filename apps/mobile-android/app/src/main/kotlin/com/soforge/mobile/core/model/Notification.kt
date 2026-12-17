package com.soforge.mobile.core.model

/**
 * 通知（§4.7）。源 js/content.js:300-309，实测 **8 枚**（`n1`–`n8`）。
 *
 * 类名取 `AppNotification` 而不是 `Notification`：避免与 `android.app.Notification` 在
 * Activity / Manifest 侧撞名（§4.9 的契约签名 `notifications(): Flow<List<AppNotification>>` 已用此名）。
 *
 * 图标不在数据里：由 [kind] 经 `SoforgeIcons.forNotifKind(kind)` 映射（对应原型 `NOTIF_ICON` 表），
 * 保持「数据不含展示映射的副本」。
 */
data class AppNotification(
    val id: String,
    val kind: NotifKind,
    val title: String,
    /** 正文一句（原型 body 已是纯文本，无 HTML）。 */
    val body: String,
    /** 时间**展示串**（如 `14:06`），不可反推时间戳（§7 RISK-04 同源问题）。 */
    val time: String,
    val read: Boolean,
    val action: NotifAction?
) {
    /** 深链目标类型；null 表示纯展示通知。 */
    val isDeepLink: Boolean get() = action != null
}

/**
 * 通知深链（`action.type ∈ {approval, run, env}`，消费点 js/core.js:379-388）。
 *
 * ⚠ §8 D-08：原型对 `env` 类型传了 `focus`（环境 id）但**无人消费**。§9 Q-12 拍板取
 *   「打开环境 Sheet 并高亮该项」，因此 [targetId] 对 env 类型即环境 id，ui 侧必须真用它做高亮。
 */
data class NotifAction(
    val type: NotifActionType,
    val targetId: String
)
