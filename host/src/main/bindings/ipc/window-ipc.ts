import { IPC } from '@soforge/harness-protocol'
import type { WindowState } from '@soforge/harness-protocol'
import type { IpcHandle, IpcServices, IpcWindowControl } from './contract'

/**
 * 1115 `R-07`／`D-07`（路径甲）：三枚窗口控件的失败必须回执，不能静默成功。
 *
 * 改前三条 action 走 `activeWindow()?.minimize()` 并 `return null`——取不到窗口时
 * 渲染层仍收到 `{ok:true}`，于是 `void runControl()` 的失败分支永远不会被触发，
 * 用户侧表现为「点了没反应」。本批不开新 channel、不改返回类型，只把「无窗口」
 * 从静默成功改成正面抛错：经 `transport.ts` 的信封包装落到 `{ok:false}`，
 * 渲染层按既有回落得到 `bridge-failed` 回执（不新增错误码枚举）。
 *
 * 1141：窗口控制经 `services.ports.window` 注入（桌面为 BrowserWindow，Web 为无窗口降级）。
 */
function requireWindow(services: IpcServices, action: string): IpcWindowControl {
  const win = services.ports.window.active()
  if (!win || win.isDestroyed?.()) {
    throw new Error(`没有可操作的窗口，${action}未执行`)
  }
  return win
}

export function registerWindowIpc(handle: IpcHandle, services: IpcServices): void {
  handle(IPC.windowMinimize, () => {
    requireWindow(services, '最小化').minimize()
    return null
  })
  handle<WindowState>(IPC.windowToggleMaximize, () => {
    const win = requireWindow(services, '最大化/还原')
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
    return { maximized: win.isMaximized(), focused: win.isFocused() }
  })
  handle(IPC.windowClose, () => {
    requireWindow(services, '关闭').close()
    return null
  })
  // 只读面保持宽松：状态读取失败不该在每次挂载时都变成一条 toast
  handle<WindowState>(IPC.windowState, () => {
    const win = services.ports.window.active()
    if (!win || win.isDestroyed?.()) return { maximized: false, focused: false }
    return { maximized: win.isMaximized(), focused: win.isFocused() }
  })
}
