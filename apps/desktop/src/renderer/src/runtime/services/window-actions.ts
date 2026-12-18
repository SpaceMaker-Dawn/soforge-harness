import type { DesktopBridge, IpcResult, WindowState } from '@desktop/shared/ipc'

/**
 * 1115 `R-07`：回退面（裸壳控件行、内容区错误卡）的窗口动作。
 *
 * 刻意绕开 `runtime/services/platform.ts`：那条链经 `@core` 与 preload 桥封装，是正常态的服务面；
 * 回退件要在「provider／服务层可能就是炸点」的前提下还能关得掉窗口，所以这里只碰
 * `window.soforgeDesktop` 的既有四枚窗口方法，并且**永不抛出**——把信封的 `ok:false`
 * 与 rejection 一律归一成一个可读结果，交给调用方呈现回执（禁止 `void xxxWindow()` 式吞拒绝）。
 */
export type WindowActionName = 'minimize' | 'maximize' | 'close'

export interface WindowActionOutcome {
  ok: boolean
  /** 仅 `maximize` 成功时有值，供调用方切「最大化／还原」标签 */
  maximized?: boolean
  /** 失败面：协议错误码或异常名，供界面向用户复述 */
  detail?: string
}

function desktopBridge(): DesktopBridge | null {
  try {
    const value = (window as unknown as { soforgeDesktop?: DesktopBridge }).soforgeDesktop
    return typeof value?.windowClose === 'function' ? value : null
  } catch {
    return null
  }
}

/** 桥不存在（Web 预览态、或 preload 未注入）：调用方须给出可见说明，不得静默 */
export function hasWindowBridge(): boolean {
  return desktopBridge() !== null
}

/** 只读当前窗口状态；取不到时按未最大化处理（回退面不得因为读状态而改变窗口） */
export async function readWindowMaximized(): Promise<boolean> {
  const bridge = desktopBridge()
  if (!bridge) return false
  try {
    const result = await bridge.windowState()
    return result.ok ? Boolean(result.data.maximized) : false
  } catch {
    return false
  }
}

export async function runWindowAction(name: WindowActionName): Promise<WindowActionOutcome> {
  const bridge = desktopBridge()
  if (!bridge) return { ok: false, detail: 'bridge-unavailable' }
  const call: Promise<IpcResult<unknown>> =
    name === 'minimize'
      ? bridge.windowMinimize()
      : name === 'maximize'
        ? bridge.windowToggleMaximize()
        : bridge.windowClose()
  try {
    const result = await call
    if (!result.ok) return { ok: false, detail: result.error.code }
    const data = result.data as WindowState | null
    return name === 'maximize' ? { ok: true, maximized: Boolean(data?.maximized) } : { ok: true }
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.name : String(error) }
  }
}
