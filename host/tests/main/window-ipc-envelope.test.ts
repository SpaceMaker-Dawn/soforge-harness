import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { IPC } from '@soforge/harness-protocol'

/**
 * 1115 `I-10`／`R-07`／`D-07`（路径甲）：无窗口时三枚窗口控件必须正面失败。
 *
 * 改前 `activeWindow()?.minimize()` 再 `return null`——取不到窗口仍回 `{ok:true}`，
 * 渲染层的失败分支永不触发，用户侧就是「点了没反应」。这条不变量若只靠读码为证，
 * 下一次有人「顺手加个可选链」就能静默退回原形，故在此固定信封三态：
 * ① 无窗口的三条 action 通道 → `ok:false`；② 只读的 `windowState` 仍宽松；
 * ③ 有窗口时调用真的落到窗口方法（否则①只是「永远抛错」，也绿）。
 *
 * 用 `createIpcTransportPlugin` 装配而非直接调 handler：本条要证的是**信封投影**
 * （抛错经包装落成 `{ok:false,error:{code,message}}`），绕开包装层就只证了 `requireWindow` 自身。
 */

const mocks = vi.hoisted(() => ({
  wins: [] as unknown[],
  handlers: new Map<string, (event: unknown) => Promise<unknown>>(),
  removeHandler: vi.fn((channel: string) => {
    mocks.handlers.delete(channel)
  }),
  handle: vi.fn((channel: string, handler: (event: never) => Promise<unknown>) => {
    mocks.handlers.set(channel, handler)
  }),
}))

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => mocks.wins },
  dialog: {},
  ipcMain: { handle: mocks.handle, removeHandler: mocks.removeHandler },
}))

import { createIpcTransportPlugin } from '@host/main/bindings/ipc/transport'
import { registerWindowIpc } from '@host/main/bindings/ipc/window-ipc'

const here = dirname(fileURLToPath(import.meta.url))

function mount(): () => void {
  let cleanup: (() => void) | undefined
  const plugin = createIpcTransportPlugin({} as never, [registerWindowIpc])
  plugin.component.apply({ effect: (fn: () => () => void) => { cleanup = fn() } } as never)
  return () => cleanup?.()
}

function sender() {
  const emitter = new EventEmitter() as EventEmitter & { isDestroyed: () => boolean }
  emitter.isDestroyed = () => false
  return emitter
}

function fakeWindow(maximized = false) {
  const calls: string[] = []
  return {
    calls,
    window: {
      calls,
      isDestroyed: () => false,
      isMaximized: () => maximized,
      isFocused: () => true,
      minimize: () => calls.push('minimize'),
      maximize: () => calls.push('maximize'),
      unmaximize: () => calls.push('unmaximize'),
      close: () => calls.push('close'),
    },
  }
}

async function invoke(channel: string): Promise<unknown> {
  const handler = mocks.handlers.get(channel)
  expect(handler, `${channel} 未被装配`).toBeTruthy()
  return handler!({ sender: sender() })
}

afterEach(() => {
  mocks.handlers.clear()
  mocks.wins.length = 0
  vi.clearAllMocks()
})

describe('无可用窗口时三枚控件正面失败（R-07／D-07）', () => {
  test('三条 action 通道都落到 ok:false，message 是面向用户的短句', async () => {
    const cleanup = mount()
    for (const [channel, action] of [
      [IPC.windowMinimize, '最小化'],
      [IPC.windowToggleMaximize, '最大化/还原'],
      [IPC.windowClose, '关闭'],
    ] as const) {
      const envelope = (await invoke(channel)) as { ok: boolean; error?: { code?: string; message?: string } }
      expect(envelope.ok, `${channel} 在取不到窗口时仍报成功 = 静默失败回归`).toBe(false)
      expect(envelope.error?.code).toBe('desktop_error')
      expect(envelope.error?.message).toContain(`没有可操作的窗口，${action}未执行`)
    }
    cleanup()
  })

  test('窗口已销毁按无窗口处理，不对已销毁实例调方法', async () => {
    const { window, calls } = fakeWindow()
    mocks.wins.push({ ...window, isDestroyed: () => true })
    const cleanup = mount()
    const envelope = (await invoke(IPC.windowClose)) as { ok: boolean }
    expect(envelope.ok).toBe(false)
    expect(calls, '对已销毁窗口调 close() = Electron 侧抛原生错，信封形制不可控').toEqual([])
    cleanup()
  })

  test('未新增错误码枚举：该码不在渲染层 KNOWN_CODES 内，按既有回落得到 bridge-failed', () => {
    const bridge = readFileSync(
      resolve(here, '../../../apps/desktop/src/renderer/src/runtime/adapters/electron/bridge.ts'),
      'utf8',
    )
    const block = bridge.slice(bridge.indexOf('const KNOWN_CODES'))
    const codes = [...block.slice(0, block.indexOf('])')).matchAll(/'([^']+)'/g)].map((m) => m[1]!)
    expect(codes.length, 'KNOWN_CODES 读空 = 提取形制变了，本条已失去判别力').toBeGreaterThan(8)
    expect(codes).not.toContain('desktop_error')
    expect(codes).toContain('bridge-failed')
  })
})

describe('只读面保持宽松（防止顺手把状态读取也变成故障提示）', () => {
  test('windowState 取不到窗口仍 ok:true 并给出缺省状态', async () => {
    const cleanup = mount()
    expect(await invoke(IPC.windowState)).toEqual({
      ok: true,
      data: { maximized: false, focused: false },
    })
    cleanup()
  })
})

describe('有窗口时调用真的落到窗口方法（①的反向对照）', () => {
  test('最小化与关闭各调一次并回 `{ok:true,data:null}`', async () => {
    const { window, calls } = fakeWindow()
    mocks.wins.push(window)
    const cleanup = mount()
    expect(await invoke(IPC.windowMinimize)).toEqual({ ok: true, data: null })
    expect(await invoke(IPC.windowClose)).toEqual({ ok: true, data: null })
    expect(calls).toEqual(['minimize', 'close'])
    cleanup()
  })

  test('切换最大化按窗口当前态分流，返回值取窗口自身读数', async () => {
    const first = fakeWindow(false)
    mocks.wins.push(first.window)
    const cleanup = mount()
    expect(await invoke(IPC.windowToggleMaximize)).toEqual({ ok: true, data: { maximized: false, focused: true } })
    expect(first.calls).toEqual(['maximize'])
    // 撤销后才能再装配：`registeredHandlers` 是模块级去重面，重复注册即抛（transport 的防重臂）
    cleanup()
    const second = fakeWindow(true)
    mocks.wins.length = 0
    mocks.wins.push(second.window)
    const cleanupSecond = mount()
    expect(await invoke(IPC.windowToggleMaximize)).toEqual({ ok: true, data: { maximized: true, focused: true } })
    expect(second.calls).toEqual(['unmaximize'])
    cleanupSecond()
  })
})
