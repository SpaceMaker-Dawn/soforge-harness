import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { failureCount, reportFailure, resetErrorSurfaceForTests } from '@/runtime/services/error-surface'
import { WindowBar } from '@/components/WindowBar'

/**
 * 1115 `I-02`／`I-03`／`R-07`：正常态标题栏的失败回执与分区边界的装配锁。
 *
 * `WindowBarFallback` 只在边界接住错误后出场，正常态那三枚控件的失败路径此前只有读码为证。
 * 本件补两件事：① 桥抛错时控件**留在场**且给出可见回执（不是静默无反应）；
 * ② 去重键的写侧字面 `window:<动作>` 与 `error-surface` 的计数面同源——
 * 只校「调了 reportFailure」证不出键形制，键写错时 dedup 与计数会双双失灵。
 *
 * 边界装配（header 段包 `WindowBar`、body 段包 `children`、`.proto-toast` 在边界之外）
 * 走源码锁：jsdom 里渲染整棵 `AppLayout` 需要 provider、桥与插件面，
 * 而这一条要校的是「谁包谁」的结构事实，不是运行结果。
 */

const h = vi.hoisted(() => ({
  minimize: vi.fn(),
  toggle: vi.fn(),
  close: vi.fn(),
  toast: vi.fn(),
}))

vi.mock('@/services/desktop', () => ({
  minimizeWindow: () => h.minimize(),
  toggleMaximizeWindow: () => h.toggle(),
  closeWindow: () => h.close(),
  onWindowState: () => () => {},
}))

vi.mock('@/runtime/services/notify', () => ({
  showToast: (message: string, duration?: number) => h.toast(message, duration),
}))

vi.mock('@/i18n', () => ({
  useI18n: () => ({ t: (key: string) => key, locale: 'zh-CN', setLocale: () => {} }),
}))

const here = dirname(fileURLToPath(import.meta.url))
const appLayoutSource = readFileSync(
  resolve(here, '../../../../packages/harness-ui/src/layouts/AppLayout.tsx'),
  'utf8',
)

function bar() {
  return render(
    <WindowBar crumb="crumb" session="session" engine="online" maximized={false} onMaximize={() => {}} />,
  )
}

beforeEach(() => {
  h.minimize.mockResolvedValue(undefined)
  h.toggle.mockResolvedValue({ maximized: false, focused: true })
  h.close.mockResolvedValue(undefined)
})

afterEach(() => {
  resetErrorSurfaceForTests()
  vi.clearAllMocks()
})

describe('正常态三枚控件的失败回执（R-07／D-07）', () => {
  it('桥抛错时三枚控件仍在场，且给出可见回执', async () => {
    h.minimize.mockRejectedValue(new Error('最小化被拒绝'))
    const { container } = bar()
    await userEvent.click(container.querySelectorAll('.window-control')[0]!)
    await vi.waitFor(() => expect(h.toast).toHaveBeenCalledTimes(1))
    expect(h.toast.mock.calls[0]![0]).toContain('最小化被拒绝')
    expect(container.querySelectorAll('.window-control')).toHaveLength(3)
    expect(container.querySelector('.window-bar')).toBeTruthy()
  })

  it('去重键写侧字面是 `window:<动作>`，同类第二次只提示一次但计数照加', async () => {
    const first = new Error('桥不通')
    const second = new Error('桥不通')
    h.minimize.mockRejectedValueOnce(first).mockRejectedValueOnce(second)
    const { container } = bar()
    const button = container.querySelectorAll('.window-control')[0]!
    await userEvent.click(button)
    await userEvent.click(button)
    await vi.waitFor(() => expect(h.minimize).toHaveBeenCalledTimes(2))
    expect(h.toast, '同一原因在时间窗内重复提示 = 去重失效').toHaveBeenCalledTimes(1)
    expect(failureCount({ category: 'bridge', error: first, dedupKey: 'window:minimize' })).toBe(2)
    expect(failureCount({ category: 'bridge', error: first, dedupKey: 'window:close' })).toBe(0)
  })

  it('调用成功不误报回执', async () => {
    const { container } = bar()
    await userEvent.click(container.querySelectorAll('.window-control')[2]!)
    await vi.waitFor(() => expect(h.close).toHaveBeenCalledTimes(1))
    expect(h.toast).not.toHaveBeenCalled()
  })

  it('回执只走收敛面：本机路径与凭据原串不上屏（R-10）', async () => {
    h.close.mockRejectedValue(new Error('打开 D:/code/secret/app.ts 失败 api_key="sk-live-abcdef"'))
    const { container } = bar()
    await userEvent.click(container.querySelectorAll('.window-control')[2]!)
    await vi.waitFor(() => expect(h.toast).toHaveBeenCalledTimes(1))
    const shown = h.toast.mock.calls[0]![0]
    expect(shown).toContain('[path]')
    expect(shown).not.toMatch(/D:\/code\/secret|sk-live-abcdef/)
  })
})

describe('去重窗不反咬首条（R-08／K-6 的反证臂）', () => {
  it('每条新故障的头一次都上屏，同实例或同因在窗内才吞', () => {
    const first = new Error('甲因')
    expect(reportFailure({ category: 'bridge', error: first, dedupKey: 'probe:甲' })).toBe(true)
    expect(reportFailure({ category: 'bridge', error: first, dedupKey: 'probe:甲' })).toBe(false)
    expect(reportFailure({ category: 'bridge', error: new Error('乙因'), dedupKey: 'probe:乙' })).toBe(true)
    // 同因不同实例：React 19 会把同一渲染错误再抛一次到 window，这条不该二次上屏
    expect(reportFailure({ category: 'async', error: new Error('丙因'), dedupKey: 'probe:丙' })).toBe(true)
    expect(reportFailure({ category: 'async', error: new Error('丙因'), dedupKey: 'probe:丙' })).toBe(false)
    expect(h.toast).toHaveBeenCalledTimes(3)
    expect(failureCount({ category: 'async', error: new Error('丙因'), dedupKey: 'probe:丙' })).toBe(2)
  })

  it('非对象故障（字符串抛错）同样上屏', () => {
    expect(reportFailure({ category: 'async', error: 'boom-string', dedupKey: 'probe:string' })).toBe(true)
    expect(h.toast).toHaveBeenCalledTimes(1)
  })
})

describe('分区边界的装配锁（R-01／R-02／I-02）', () => {
  const at = (needle: string): number => {
    const index = appLayoutSource.indexOf(needle)
    expect(index, `AppLayout.tsx 里找不到 ${needle}`).toBeGreaterThanOrEqual(0)
    return index
  }

  it('header 段只包标题栏，body 段只包 children，吐司位在两段之外', () => {
    const headerOpen = at('<SkeletonBoundary scope="header">')
    const headerClose = appLayoutSource.indexOf('</SkeletonBoundary>', headerOpen)
    const barAt = at('<WindowBar')
    expect(barAt).toBeGreaterThan(headerOpen)
    expect(barAt).toBeLessThan(headerClose)

    const bodyOpen = at('<SkeletonBoundary scope="body">')
    expect(at('{children}')).toBeGreaterThan(bodyOpen)
    expect(appLayoutSource.indexOf('{children}', bodyOpen)).toBeLessThan(
      appLayoutSource.indexOf('</SkeletonBoundary>', bodyOpen),
    )

    const toastAt = at('className={`proto-toast')
    expect(toastAt, '吐司位落进 body 边界内 = 边界一旦回退，提示跟着消失').toBeGreaterThan(
      appLayoutSource.indexOf('</SkeletonBoundary>', bodyOpen),
    )
    expect(at('<SlotHost slot="app.overlay"')).toBeGreaterThan(toastAt)
  })

  it('边界只从 SkeletonBoundary 件引，不复用无外壳的既有 ErrorBoundary', () => {
    expect(appLayoutSource).toMatch(/import \{ SkeletonBoundary \} from '@\/components\/SkeletonBoundary'/)
    expect(appLayoutSource).not.toMatch(/from '@\/ui\/ErrorBoundary|components\/ErrorBoundary/)
  })
})
