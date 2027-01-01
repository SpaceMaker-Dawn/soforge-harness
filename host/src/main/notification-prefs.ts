import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_DELIVERIES,
  type NotificationDelivery,
  type NotificationPrefs,
  type SystemNotificationCategory,
} from '@soforge/harness-protocol'

/**
 * 通知偏好的纯逻辑（1141 I-04 从 `notifications.ts` 拆出，无 electron 值依赖）：
 * app-ipc 与 Web 宿主共用默认值、归一与类别判定，桌面 `notifications.ts` 仍自行投递系统通知。
 */

const SYSTEM_NOTIFICATION_CATEGORIES: readonly SystemNotificationCategory[] = [
  'turn-complete',
  'permission-request',
  'waiting-answer',
]

export function defaultNotificationPrefs(): NotificationPrefs {
  return { ...DEFAULT_NOTIFICATION_PREFS }
}

export function isNotificationDelivery(value: unknown): value is NotificationDelivery {
  return typeof value === 'string' && (NOTIFICATION_DELIVERIES as readonly string[]).includes(value)
}

export function isSystemNotificationCategory(value: unknown): value is SystemNotificationCategory {
  return typeof value === 'string'
    && (SYSTEM_NOTIFICATION_CATEGORIES as readonly string[]).includes(value)
}

/** 缺字段、旧文件与非法值一律回到稳定默认值。 */
export function normalizeNotificationPrefs(value: unknown): NotificationPrefs {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return defaultNotificationPrefs()
  }
  const raw = value as Partial<Record<keyof NotificationPrefs, unknown>>
  return {
    turnComplete: isNotificationDelivery(raw.turnComplete)
      ? raw.turnComplete
      : DEFAULT_NOTIFICATION_PREFS.turnComplete,
    permissionRequest:
      typeof raw.permissionRequest === 'boolean'
        ? raw.permissionRequest
        : DEFAULT_NOTIFICATION_PREFS.permissionRequest,
    waitingAnswer:
      typeof raw.waitingAnswer === 'boolean'
        ? raw.waitingAnswer
        : DEFAULT_NOTIFICATION_PREFS.waitingAnswer,
  }
}

/**
 * 轮次完成可配置投递时机；权限请求与等待回答是独立开关。
 * 用户在前台时，仅 always 模式仍会弹出系统通知。
 */
export function shouldDeliverNotification(
  prefs: NotificationPrefs,
  category: SystemNotificationCategory,
  focused: boolean,
): boolean {
  if (category === 'turn-complete') {
    if (prefs.turnComplete === 'always') return true
    if (prefs.turnComplete === 'unfocused') return !focused
    return false
  }
  if (category === 'permission-request') return prefs.permissionRequest
  return prefs.waitingAnswer
}
