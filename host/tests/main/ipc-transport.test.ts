import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AgentError } from '@soforge/harness-agent'
import { HARNESS_ERROR_HINTS, UNKNOWN_ERROR_DESCRIBED, describeError } from '@soforge/harness-protocol'
import { HarnessToolError } from '@soforge/harness-runtime'
import { WORKSPACE_ESCAPE_CODE, WorkspaceBoundaryError } from '@host/main/workspace-containment'

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>(),
  removeHandler: vi.fn((channel: string) => mocks.handlers.delete(channel)),
  handle: vi.fn((channel: string, handler: (event: unknown, ...args: unknown[]) => Promise<unknown>) => {
    if (mocks.handlers.has(channel)) throw new Error(`duplicate ${channel}`)
    mocks.handlers.set(channel, handler)
  }),
}))

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: mocks.handle, removeHandler: mocks.removeHandler },
}))

import { createIpcTransportPlugin } from '@host/main/bindings/ipc/transport'

function mount(modules: Parameters<typeof createIpcTransportPlugin>[1]) {
  let cleanup: (() => void) | undefined
  const plugin = createIpcTransportPlugin({} as never, modules)
  plugin.component.apply({
    effect: (fn: () => () => void) => { cleanup = fn() },
  } as never)
  return () => cleanup?.()
}

function sender() {
  const emitter = new EventEmitter() as EventEmitter & { isDestroyed: () => boolean; destroyed: boolean }
  emitter.destroyed = false
  emitter.isDestroyed = () => emitter.destroyed
  return emitter
}

afterEach(() => {
  mocks.handlers.clear()
  vi.clearAllMocks()
})

describe('IPC 传输不变量', () => {
  test('保留智能体结构化错误码，并按 1137 投影可操作字段', async () => {
    const cleanup = mount([(handle) => {
      handle('test:error', () => { throw new AgentError('forbidden', '智能体已停用') })
    }])
    const result = await mocks.handlers.get('test:error')!({ sender: sender() })
    expect(result).toEqual({
      ok: false,
      error: { code: 'forbidden', message: '智能体已停用', ...HARNESS_ERROR_HINTS.forbidden },
    })
    cleanup()
  })

  test('1137：结构化错误显式覆盖优先；HarnessToolError 走默认表；未知 structured 码走兜底', async () => {
    const cleanup = mount([(handle) => {
      handle('test:override', () => {
        throw new AgentError('permission_denied', '无权限', undefined, { retryable: true, hint: '显式提示' })
      })
      handle('test:tool-error', () => {
        throw new HarnessToolError('TOOL_APPROVAL_REJECTED', '审批被拒')
      })
      handle('test:boundary', () => { throw new WorkspaceBoundaryError('escape-before-write', '已拒绝越界写出') })
    }])
    expect(await mocks.handlers.get('test:override')!({ sender: sender() })).toEqual({
      ok: false,
      error: { code: 'permission_denied', message: '无权限', retryable: true, hint: '显式提示' },
    })
    expect(await mocks.handlers.get('test:tool-error')!({ sender: sender() })).toEqual({
      ok: false,
      error: { code: 'TOOL_APPROVAL_REJECTED', message: '审批被拒', ...HARNESS_ERROR_HINTS.TOOL_APPROVAL_REJECTED },
    })
    expect(await mocks.handlers.get('test:boundary')!({ sender: sender() })).toEqual({
      ok: false,
      error: { code: WORKSPACE_ESCAPE_CODE, message: '已拒绝越界写出', ...UNKNOWN_ERROR_DESCRIBED },
    })
    cleanup()
  })

  test('1137：HarnessToolError 显式 hint 覆盖优先于默认表', async () => {
    const cleanup = mount([(handle) => {
      handle('test:tool-hint', () => {
        throw new HarnessToolError('TOOL_ENVIRONMENT_UNAVAILABLE', '引擎没开', { retryable: false, hint: '先启动引擎再试' })
      })
    }])
    expect(await mocks.handlers.get('test:tool-hint')!({ sender: sender() })).toEqual({
      ok: false,
      error: { code: 'TOOL_ENVIRONMENT_UNAVAILABLE', message: '引擎没开', retryable: false, hint: '先启动引擎再试' },
    })
    expect(describeError('TOOL_ENVIRONMENT_UNAVAILABLE').retryable).toBe(true)
    cleanup()
  })

  /**
   * 1128 AC-14：边界拒绝的 `code` 必须逐字穿过信封——这是渲染层分派（FE-02）的唯一依据。
   * 对照臂＝普通 `Error` 仍压成 `desktop_error`：只加错误类不加判定支时，首条断言必红。
   */
  test('工作区边界拒绝保留 code，普通错误仍归 desktop_error', async () => {
    const cleanup = mount([(handle) => {
      handle('test:boundary', () => { throw new WorkspaceBoundaryError('escape-before-write', '已拒绝越界写出') })
      handle('test:plain', () => { throw new Error('boom') })
    }])
    expect(await mocks.handlers.get('test:boundary')!({ sender: sender() })).toEqual({
      ok: false,
      error: { code: WORKSPACE_ESCAPE_CODE, message: '已拒绝越界写出', ...UNKNOWN_ERROR_DESCRIBED },
    })
    expect(await mocks.handlers.get('test:plain')!({ sender: sender() })).toEqual({
      ok: false,
      error: { code: 'desktop_error', message: 'boom' },
    })
    cleanup()
  })

  test('模块注册失败时回滚本轮已注册 handler', () => {
    expect(() => mount([
      (handle) => handle('test:first', () => null),
      () => { throw new Error('registration failed') },
    ])).toThrow('registration failed')
    expect(mocks.handlers.size).toBe(0)
    expect(mocks.removeHandler).toHaveBeenCalledWith('test:first')
  })

  test('重复 channel 不覆盖旧 handler，并回滚新注册项', () => {
    const cleanup = mount([(handle) => handle('test:same', () => 'original')])
    expect(() => mount([(handle) => {
      handle('test:new', () => null)
      handle('test:same', () => 'replacement')
    }])).toThrow('已注册')
    expect(mocks.handlers.has('test:same')).toBe(true)
    expect(mocks.handlers.has('test:new')).toBe(false)
    cleanup()
  })

  test('请求结束后移除 sender 销毁监听，避免随 IPC 调用累积', async () => {
    const source = sender()
    const cleanup = mount([(handle) => handle('test:done', () => 'ok')])
    await mocks.handlers.get('test:done')!({ sender: source })
    expect(source.listenerCount('destroyed')).toBe(0)
    cleanup()
  })

  test('sender 销毁后中止在途请求信号', async () => {
    const source = sender()
    let signal: AbortSignal | undefined
    const cleanup = mount([(handle) => {
      handle('test:wait', (event) => {
        signal = event.signal
        return new Promise(() => {})
      })
    }])
    void mocks.handlers.get('test:wait')!({ sender: source })
    expect(signal?.aborted).toBe(false)
    source.destroyed = true
    source.emit('destroyed')
    expect(signal?.aborted).toBe(true)
    cleanup()
  })
})
