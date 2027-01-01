import { afterEach, describe, expect, test, vi } from 'vitest'
import { IPC, normalizePublicAppConfig } from '@soforge/harness-protocol'
import { installWebBridge } from '../../../../apps/web/src/web-bridge'

/**
 * 1141 AC-07／FE-02：浏览器桥接（`apps/web/src/web-bridge.ts`）的形状与转发。
 * 只锁浏览器侧自身语义：RPC 转发 channel/args、本地方法、事件分发与退订；
 * 通道是否被 Web 宿主注册由 `host/tests/web/web-host.test.ts` 的装配锁复算。
 */
class FakeEventSource {
  static last: FakeEventSource | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  closed = false
  constructor(readonly url: string) {
    FakeEventSource.last = this
  }
  close(): void {
    this.closed = true
  }
  emit(data: unknown): void {
    this.onmessage?.({ data: JSON.stringify(data) })
  }
}

const originalFetch = globalThis.fetch
const originalEventSource = (globalThis as { EventSource?: unknown }).EventSource

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalEventSource === undefined) {
    delete (globalThis as { EventSource?: unknown }).EventSource
  } else {
    ;(globalThis as { EventSource?: unknown }).EventSource = originalEventSource
  }
  delete (window as unknown as { sfConfig?: unknown }).sfConfig
  delete (window as unknown as { soforgeDesktop?: unknown }).soforgeDesktop
})

describe('1141 浏览器桥接', () => {
  test('注入 sfConfig 与 soforgeDesktop；RPC 按 channel 信封转发', async () => {
    ;(globalThis as { EventSource?: unknown }).EventSource = FakeEventSource
    const calls: Array<{ url: string; body: unknown }> = []
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null })
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, data: { name: 'SoForge Harness', platform: 'web' } }),
      } as unknown as Response
    }) as typeof fetch

    await installWebBridge({ config: normalizePublicAppConfig(null) })
    expect((window as unknown as { sfConfig?: unknown }).sfConfig).toBeTruthy()
    const bridge = window.soforgeDesktop
    expect(typeof bridge.info).toBe('function')
    expect(typeof bridge.workspaceList).toBe('function')

    const result = await bridge.info()
    expect(result).toMatchObject({ ok: true, data: { platform: 'web' } })
    expect(calls[0]!.url).toBe('/api/rpc')
    expect(calls[0]!.body).toEqual({ channel: IPC.appInfo, args: [] })
  })

  test('本地方法：窗口状态/托盘偏好内存态/外链仅 https', async () => {
    ;(globalThis as { EventSource?: unknown }).EventSource = FakeEventSource
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: null }) }) as unknown as Response) as typeof fetch
    await installWebBridge({ config: normalizePublicAppConfig(null) })
    const bridge = window.soforgeDesktop

    const state = await bridge.windowState()
    expect(state.ok).toBe(true)
    if (state.ok) expect(state.data).toMatchObject({ maximized: false })

    const prefs = await bridge.setTrayPrefs({ closeBehavior: 'quit' })
    expect(prefs.ok).toBe(true)
    if (prefs.ok) expect(prefs.data.closeBehavior).toBe('quit')

    const rejected = await bridge.externalOpen('http://example.com')
    expect(rejected.ok).toBe(false)

    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const accepted = await bridge.externalOpen('https://example.com/docs')
    expect(accepted.ok).toBe(true)
    expect(open).toHaveBeenCalled()
    open.mockRestore()
  })

  test('事件订阅经 SSE 分发，退订后不再收到', async () => {
    ;(globalThis as { EventSource?: unknown }).EventSource = FakeEventSource
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: null }) }) as unknown as Response) as typeof fetch
    await installWebBridge({ config: normalizePublicAppConfig(null) })

    const seen: number[] = []
    const off = window.soforgeDesktop.onSkillChanged(() => seen.push(1))
    const stream = FakeEventSource.last
    expect(stream, '未建立事件流').toBeTruthy()
    expect(stream!.url).toBe('/api/events')
    stream!.emit({ channel: IPC.skillChangedEvent, payload: null })
    expect(seen).toHaveLength(1)
    off()
    stream!.emit({ channel: IPC.skillChangedEvent, payload: null })
    expect(seen).toHaveLength(1)
  })
})
