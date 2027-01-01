import { readFileSync, writeFileSync } from 'node:fs'
import { Notification as ElectronNotification, shell } from 'electron'
import type { BrowserWindow } from 'electron'
import type {
  NotificationCapabilities,
  NotificationPrefs,
  SystemNotificationCategory,
} from '@soforge/harness-protocol'
import { tNative } from './locale'
import {
  defaultNotificationPrefs,
  normalizeNotificationPrefs,
  shouldDeliverNotification,
} from './notification-prefs'

export const NOTIFICATION_PREFS_FILE = 'notification-prefs.json'

export {
  defaultNotificationPrefs,
  isNotificationDelivery,
  isSystemNotificationCategory,
  normalizeNotificationPrefs,
  shouldDeliverNotification,
} from './notification-prefs'

export function defaultNotificationText(category: SystemNotificationCategory): { title: string; body: string } {
  if (category === 'permission-request') {
    return {
      title: tNative('notifications.permissionTitle'),
      // 兜底位没有技能名可填（`{skill}` 传空串会漏出「请求执行技能 ，」这样的破句），
      // 故正文复用无占位符的等待回答句；带技能名的正文由调用方显式给出。
      body: tNative('notifications.waitingBody'),
    }
  }
  if (category === 'waiting-answer') {
    return {
      title: tNative('notifications.waitingTitle'),
      body: tNative('notifications.waitingBody'),
    }
  }
  return {
    title: tNative('notifications.runCompleteTitle'),
    body: tNative('notifications.runCompleteBody'),
  }
}

export interface NotificationControllerDeps {
  prefsFile: string
  getWindow: () => BrowserWindow | null
  showWindow: () => void
}

export class NotificationController {
  private prefs: NotificationPrefs
  private readonly active = new Set<ElectronNotification>()

  constructor(private readonly deps: NotificationControllerDeps) {
    this.prefs = readPrefs(deps.prefsFile)
  }

  snapshot(): NotificationPrefs {
    return { ...this.prefs }
  }

  setPrefs(patch: Partial<NotificationPrefs>): NotificationPrefs {
    if (!patch || typeof patch !== 'object') return this.snapshot()
    this.prefs = normalizeNotificationPrefs({ ...this.prefs, ...patch })
    try {
      writeFileSync(this.deps.prefsFile, JSON.stringify(this.prefs))
    } catch {
      // 偏好写入失败只影响下次启动，当前会话仍然生效。
    }
    return this.snapshot()
  }

  capabilities(): NotificationCapabilities {
    return {
      supported: ElectronNotification.isSupported(),
      systemSettings: process.platform === 'win32' || process.platform === 'darwin',
    }
  }

  notify(
    category: SystemNotificationCategory,
    title?: string,
    body?: string,
  ): boolean {
    if (!ElectronNotification.isSupported()) return false
    const focused = Boolean(this.deps.getWindow()?.isFocused())
    if (!shouldDeliverNotification(this.prefs, category, focused)) return false
    const fallback = defaultNotificationText(category)
    try {
      const notification = new ElectronNotification({
        title: cleanText(title) || fallback.title,
        body: cleanText(body) || fallback.body,
      })
      const release = () => this.active.delete(notification)
      notification.once('close', release)
      notification.once('failed', release)
      notification.on('click', () => {
        this.deps.showWindow()
        release()
      })
      this.active.add(notification)
      notification.show()
      return true
    } catch {
      return false
    }
  }

  async openSystemSettings(): Promise<boolean> {
    const target = process.platform === 'win32'
      ? 'ms-settings:notifications'
      : process.platform === 'darwin'
        ? 'x-apple.systempreferences:com.apple.Notifications-Settings.extension'
        : null
    if (!target) return false
    try {
      await shell.openExternal(target)
      return true
    } catch {
      return false
    }
  }
}

function cleanText(value: string | undefined): string {
  return typeof value === 'string' ? value.trim().slice(0, 500) : ''
}

function readPrefs(file: string): NotificationPrefs {
  try {
    return normalizeNotificationPrefs(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    return defaultNotificationPrefs()
  }
}