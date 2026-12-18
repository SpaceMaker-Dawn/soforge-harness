import { readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RootErrorBoundary, SkeletonBoundary } from '@/components/SkeletonBoundary'
import { RenderFailureCard } from '@/components/RenderFailureCard'
import { WindowBarFallback } from '@/components/WindowBarFallback'
import { CRASH_TEXTS, SKELETON_LABELS, skeletonLocale } from '@/runtime/services/skeleton-labels'
import { desktopLocaleStorageKey, translate } from '@/runtime/services/i18n'
import { MAX_ERROR_REASON_CHARS, describeUnknownError, resetErrorSurfaceForTests } from '@/runtime/services/error-surface'
import type { AppLocale } from '@desktop/shared/ipc'

/**
 * 1115 `I-14`／`R-01`／`R-03`／`R-09`／`R-12`：骨架在场的存续判据。
 *
 * 覆盖三件事：① 分区边界只带走自己那一段（header 坏了 body 还在、body 坏了 header 还在）；
 * ② 回退件在**没有 provider、没有桥**的裸 jsdom 里仍能渲染出三枚控件与两条出口；
 * ③ 回退面的 import 面与文案面不越界（不碰 `soforge-design`／`@/ui`／词条 barrel，
 * 内置第二份拷贝的键集与三语目录名同源）。
 *
 * 这里只证 React 层的兜底形状；主进程阶梯与真机后备页落点分别由
 * `host/tests/main/renderer-recovery.test.ts` 与方案验收的实点臂负责。
 */

const here = dirname(fileURLToPath(import.meta.url))
const rendererRoot = resolve(here, '../../src/renderer')
const LOCALES = ['zh-CN', 'en-US', 'ko-KR'] as const

function Boom({ label }: { label?: string }) {
  throw new Error(`${label ?? 'kaboom'} in body\n    at FakeFrame (file:///D:/secret/path/app.js:1:1)`)
}

/** 与真机一致的最小桥形制：只给 `window.soforgeDesktop` 四枚方法 */
function installBridge(stubs: Partial<Record<'windowMinimize' | 'windowToggleMaximize' | 'windowClose' | 'windowState', () => Promise<unknown>>> = {}) {
  const ok = <T,>(data: T) => Promise.resolve({ ok: true as const, data })
  const calls = { minimize: 0, maximize: 0, close: 0, state: 0 }
  const bridge = {
    windowMinimize: () => {
      calls.minimize += 1
      return (stubs.windowMinimize?.() ?? ok(null)) as Promise<unknown>
    },
    windowToggleMaximize: () => {
      calls.maximize += 1
      return (stubs.windowToggleMaximize?.() ?? ok({ maximized: true, focused: true })) as Promise<unknown>
    },
    windowClose: () => {
      calls.close += 1
      return (stubs.windowClose?.() ?? ok(null)) as Promise<unknown>
    },
    windowState: () => {
      calls.state += 1
      return (stubs.windowState?.() ?? ok({ maximized: false, focused: true })) as Promise<unknown>
    },
  }
  Object.defineProperty(window, 'soforgeDesktop', { configurable: true, writable: true, value: bridge })
  return { bridge, calls }
}

function clearBridge(): void {
  Reflect.deleteProperty(window, 'soforgeDesktop')
}

function stubReload(): { reload: ReturnType<typeof vi.fn> } {
  const reload = vi.fn()
  const original = window.location
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: { ...original, href: original.href, reload },
  })
  return { reload }
}

function restoreLocation(): void {
  // jsdom 的 Location 不可直接赋值，恢复整页由 afterEach 的 cleanup 承担；
  // 这里只把被替换过的实例交还给 jsdom，避免后续用例拿到裸对象
  const original = Object.getOwnPropertyDescriptor(window, 'location')
  if (original && !original.get) delete (window as unknown as { location?: unknown }).location
}

// 边界接住的错误照常进 console.error，本文件让它闭嘴：噪音会淹没真正的断言失败
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  clearBridge()
  restoreLocation()
  resetErrorSurfaceForTests()
  vi.restoreAllMocks()
})

describe('分区边界只带走自己那一段（R-01／R-03）', () => {
  it('body 段抛错：header 仍是正常态那一枚，内容区换成错误卡', () => {
    render(
      <div className="app-window sf-site">
        <SkeletonBoundary scope="header">
          <header data-testid="real-bar">REAL-BAR</header>
        </SkeletonBoundary>
        <div className="window-body">
          <SkeletonBoundary scope="body">
            <Boom />
          </SkeletonBoundary>
        </div>
      </div>,
    )
    expect(screen.getByTestId('real-bar').textContent).toBe('REAL-BAR')
    expect(screen.queryByTestId('window-bar-fallback')).toBeNull()
    expect(screen.getByTestId('render-failure-body')).toBeTruthy()
  })

  it('header 段抛错：裸壳控件行接管，body 内容一字不动', () => {
    render(
      <div className="app-window sf-site">
        <SkeletonBoundary scope="header">
          <Boom label="bar" />
        </SkeletonBoundary>
        <div className="window-body">
          <SkeletonBoundary scope="body">
            <p data-testid="real-body">REAL-BODY</p>
          </SkeletonBoundary>
        </div>
      </div>,
    )
    const bar = screen.getByTestId('window-bar-fallback')
    expect(screen.getByTestId('real-body').textContent).toBe('REAL-BODY')
    expect(within(bar).getAllByRole('button')).toHaveLength(3)
    // 与正常态同名：栏高/尺寸/拖拽区都来自同一批规则（K-4）
    expect(bar.className).toBe('window-bar')
    expect(bar.querySelector('.window-controls .window-control--close')).toBeTruthy()
  })

  it('正常态不插任何 DOM 包裹层（R-02／K-5 的逐像素前提）', () => {
    const { container } = render(
      <div data-testid="host">
        <SkeletonBoundary scope="body">
          <p data-testid="kid">ok</p>
        </SkeletonBoundary>
      </div>,
    )
    expect(container.innerHTML).toBe('<div data-testid="host"><p data-testid="kid">ok</p></div>')
  })
})

describe('根边界的自包含外壳（R-09）', () => {
  it('provider 之下整体抛错时仍画出三段外壳', () => {
    render(
      <RootErrorBoundary>
        <Boom label="root" />
      </RootErrorBoundary>,
    )
    const shell = screen.getByTestId('root-failure-shell')
    expect(shell.className).toBe('app-window sf-site')
    const bar = within(shell).getByTestId('window-bar-fallback')
    expect(within(bar).getAllByRole('button')).toHaveLength(3)
    // 壳里的控件行三枚 + 卡上两条出口，五条都摸得到才叫「关得掉」
    expect(within(shell).getAllByRole('button')).toHaveLength(5)
    const card = within(shell).getByTestId('render-failure-root')
    // `.render-failure` 靠 `.window-body` 的弹性布局居中，多包一层就丢掉同一批规则
    expect(card.parentElement?.className).toBe('window-body')
  })

  it('健康态原样返回 children，不产生外壳', () => {
    render(
      <RootErrorBoundary>
        <p data-testid="kid">fine</p>
      </RootErrorBoundary>,
    )
    expect(screen.getByTestId('kid')).toBeTruthy()
    expect(screen.queryByTestId('root-failure-shell')).toBeNull()
  })
})

describe('错误卡的可见行为与失败回执（R-07／R-10）', () => {
  it('stack 永不上屏，本机路径与凭据形制先收敛（R-10）', () => {
    const err = new Error('读取工作流失败')
    err.stack = 'Error: 读取工作流失败\n    at SecretFrame (/Users/jsong/private/app.ts:3:1)'
    const card = render(<RenderFailureCard origin="body" error={err} />).getByTestId('render-failure-body')
    expect(card.getAttribute('role')).toBe('alert')
    expect(card.textContent).toContain('读取工作流失败')
    expect(card.textContent).not.toMatch(/SecretFrame|\/Users\/jsong|\(app\.ts:3:1\)/)
    expect(card.textContent).toContain(translate('errorSurface.title'))
  })

  it('原因位收敛到受控形制：路径归一、凭据打码、超长截断', () => {
    expect(describeUnknownError(new Error('打开 D:/code/secret/app.ts 失败'))).toContain('[path]')
    expect(describeUnknownError(new Error('request failed api_key="sk-live-abcdef"'))).not.toContain('sk-live-abcdef')
    expect(describeUnknownError(new Error('GET http://127.0.0.1:8188/history?token=abcdef'))).not.toContain('abcdef')
    const long = describeUnknownError(new Error('x'.repeat(400)))
    expect(long.length).toBeLessThanOrEqual(MAX_ERROR_REASON_CHARS)
    expect(long.endsWith('…')).toBe(true)
  })

  it('两条出口齐备，重新载入真的打到 location.reload', async () => {
    const { reload } = stubReload()
    render(<RenderFailureCard origin="body" error={new Error('boom')} />)
    const buttons = within(screen.getByTestId('render-failure-body')).getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual([
      translate('errorSurface.reload'),
      translate('errorSurface.close'),
    ])
    await userEvent.click(buttons[0]!)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('关窗失败给可见回执，不静默', async () => {
    installBridge({
      windowClose: () =>
        Promise.resolve({ ok: false, error: { code: 'no-window', message: '没有可操作的窗口' } }),
    })
    render(<RenderFailureCard origin="body" error={new Error('boom')} />)
    await userEvent.click(within(screen.getByTestId('render-failure-body')).getAllByRole('button')[1]!)
    const note = await screen.findByTestId('render-failure-close-detail')
    expect(note.textContent).toContain(translate('errorSurface.bridgeFailed'))
    expect(note.textContent).toContain('no-window')
  })

  it('同类问题第二次起补计数（被兜住不等于被藏住，K-9）', async () => {
    render(
      <SkeletonBoundary scope="body">
        <Boom label="first" />
      </SkeletonBoundary>,
    )
    expect(screen.getByTestId('render-failure-body').textContent).not.toContain('已出现')
    render(
      <SkeletonBoundary scope="body">
        <Boom label="second" />
      </SkeletonBoundary>,
    )
    const cards = screen.getAllByTestId('render-failure-body')
    expect(cards).toHaveLength(2)
    // 边界按 dedupKey=render:body 写入、卡片按同键读取；提交后再读一次才拿到本拍的数
    await waitFor(() =>
      expect(cards[1]!.textContent).toContain(translate('errorSurface.count', { times: 2 })),
    )
  })
})

describe('裸壳控件行的控件面（R-03／R-07）', () => {
  it('无桥时三枚控件仍在场，并给出「拿不到桥」的说明', () => {
    clearBridge()
    render(<WindowBarFallback />)
    const bar = screen.getByTestId('window-bar-fallback')
    expect(within(bar).getAllByRole('button')).toHaveLength(3)
    expect(screen.getByTestId('window-bar-fallback-note').textContent).toBe(translate('errorSurface.noBridge'))
  })

  it('挂载只读状态、绝不动窗口；标签随最大化档位翻转', async () => {
    const { calls } = installBridge({ windowState: () => Promise.resolve({ ok: true, data: { maximized: true, focused: true } }) })
    render(<WindowBarFallback />)
    expect(calls).toEqual({ minimize: 0, maximize: 0, close: 0, state: 1 })
    await waitFor(() =>
      expect(screen.getByTestId('window-bar-fallback').querySelectorAll('.window-control')[1]?.getAttribute('aria-label')).toBe(
        SKELETON_LABELS['zh-CN'].restore,
      ),
    )
  })

  it('三语档位下 aria-label 取内置表，且与词条面互不依赖', () => {
    localStorage.setItem(desktopLocaleStorageKey, 'en-US')
    expect(skeletonLocale()).toBe('en-US')
    render(<WindowBarFallback />)
    const labels = [...screen.getByTestId('window-bar-fallback').querySelectorAll('.window-control')].map((b) =>
      b.getAttribute('aria-label'),
    )
    expect(labels).toEqual(['Minimize', 'Maximize', 'Close'])
  })

  it('桥抛错时把失败面写在壳里', async () => {
    installBridge({ windowMinimize: () => Promise.reject(new TypeError('bridge down')) })
    render(<WindowBarFallback />)
    const bar = screen.getByTestId('window-bar-fallback')
    await userEvent.click(within(bar).getAllByRole('button')[0]!)
    const note = await screen.findByTestId('window-bar-fallback-note')
    expect(note.textContent).toContain(translate('errorSurface.bridgeFailed'))
    expect(note.textContent).toContain('TypeError')
  })
})

describe('回退面文案的键集与解析（R-12／I-13）', () => {
  const localeDirs = readdirSync(resolve(rendererRoot, 'src/locales')).filter((name) =>
    readFileSync(resolve(rendererRoot, `src/locales/${name}/desktop.json`), 'utf8').length > 0,
  )

  it('内置第二份拷贝的三语键集 == locales 目录名', () => {
    expect(localeDirs.sort()).toEqual([...LOCALES].sort())
    expect(Object.keys(SKELETON_LABELS).sort()).toEqual([...LOCALES].sort())
    expect(Object.keys(CRASH_TEXTS).sort()).toEqual([...LOCALES].sort())
  })

  it('每行键集齐备、无空串，占位符不丢', () => {
    for (const locale of LOCALES) {
      expect(Object.keys(SKELETON_LABELS[locale]).sort()).toEqual(['close', 'maximize', 'minimize', 'restore'])
      expect(Object.keys(CRASH_TEXTS[locale]).sort()).toEqual(
        ['crumb', 'detail', 'failed', 'hint', 'noBridge', 'quit', 'reason', 'retry', 'title'].sort(),
      )
      for (const value of Object.values(CRASH_TEXTS[locale])) expect(value.trim().length).toBeGreaterThan(3)
      expect(CRASH_TEXTS[locale].reason).toContain('{reason}')
      expect(CRASH_TEXTS[locale].failed).toContain('{detail}')
    }
  })

  it('非中日韩语档不夹带汉字（防止整行照抄 zh-CN）', () => {
    for (const locale of ['en-US'] as const) {
      for (const [key, value] of Object.entries(CRASH_TEXTS[locale])) {
        expect(value, `${locale}.${key}`).not.toMatch(/[㐀-鿿぀-ヿ가-힯]/)
      }
    }
  })

  it('回退件里每个 translate 键在三语都解析得到（不返回键面）', () => {
    const pieces = [
      'src/components/RenderFailureCard.tsx',
      'src/components/WindowBarFallback.tsx',
      'src/runtime/services/error-surface.ts',
      'src/main.tsx',
    ]
    const keys = new Set<string>()
    for (const piece of pieces) {
      const source = readFileSync(resolve(rendererRoot, piece), 'utf8')
      for (const match of source.matchAll(/translate\('([^']+)'/g)) keys.add(match[1]!)
    }
    expect(keys.size).toBeGreaterThan(0)
    for (const locale of LOCALES) {
      const table = JSON.parse(readFileSync(resolve(rendererRoot, `src/locales/${locale}/desktop.json`), 'utf8')) as {
        errorSurface: Record<string, string>
      }
      for (const key of keys) {
        const walked = key.split('.').reduce<unknown>((acc, seg) => (acc as Record<string, unknown>)?.[seg], table)
        expect(typeof walked, `${locale} → ${key}`).toBe('string')
        expect((walked as string).trim().length).toBeGreaterThan(1)
      }
    }
  })

  it('词条键形制不带命名空间前缀（translate 只走点号路径）', () => {
    for (const piece of ['src/components/RenderFailureCard.tsx', 'src/components/WindowBarFallback.tsx', 'src/main.tsx', 'src/runtime/services/error-surface.ts']) {
      expect(readFileSync(resolve(rendererRoot, piece), 'utf8'), piece).not.toMatch(/translate\('[a-z]+:/)
    }
    expect(translate('errorSurface.title')).toBe('这一块界面出了点问题')
    expect(translate('desktop:errorSurface.title')).toBe('desktop:errorSurface.title')
  })
})

/**
 * 1115 `I-04`／`I-05`：入口接线的装配锁。
 *
 * `installGlobalErrorSurface` 与 `RootErrorBoundary` 都只有 `main.tsx` 这一处生产调用点，
 * 而内核侧（`error-surface.ts` 的去重臂、`SkeletonBoundary` 的回退臂）全绿**不证明它们被挂上**——
 * 与 `AGENTS.md`「包装器／透传类改动必须回查唯一生产调用点并配装配锁」是同一条纪律的渲染层版本。
 * 因此本节的靶是入口件本身：写错顺序（先 render 后装异常面）、漏掉包裹、把根边界摘掉，都要在这里转红。
 */
describe('入口接线锁（R-09／I-05：挂载前的失败也要有人接）', () => {
  const entrySource = readFileSync(resolve(rendererRoot, 'src/main.tsx'), 'utf8')
  const renderAt = entrySource.indexOf('createRoot(container).render(')

  it('全局异常面在 render 之前装，且走 boot step 包裹而非裸调', () => {
    expect(renderAt, '入口的挂载语句找不到了 = 本节的顺序断已失去参照').toBeGreaterThan(0)
    expect(
      entrySource.includes(`runBootStep('error-surface', () => installGlobalErrorSurface())`),
      '接线脱离 runBootStep = 这一步自身抛错会把后续全部带走',
    ).toBe(true)
    expect(entrySource.indexOf('installGlobalErrorSurface()')).toBeLessThan(renderAt)
  })

  it('根边界包住整棵应用树，且入口件内只有一处 createRoot（覆盖面是本文件，仓内其它挂载点不在此条射程）', () => {
    const open = entrySource.indexOf('<RootErrorBoundary>')
    const child = entrySource.indexOf('<DesktopRoot />')
    const close = entrySource.indexOf('</RootErrorBoundary>')
    expect(open).toBeGreaterThan(renderAt)
    expect(child).toBeGreaterThan(open)
    expect(close).toBeGreaterThan(child)
    expect(
      (entrySource.match(/createRoot\(/g) ?? []).length,
      '出现第二处挂载 = 有一条不走根边界的旁路',
    ).toBe(1)
  })

  it('缺挂载节点时先记账再画静态说明，不留白页', () => {
    const branch = entrySource.slice(entrySource.indexOf('if (!container) {'), entrySource.indexOf('} else {'))
    expect(branch.length, '找不到缺节点的兜底分支').toBeGreaterThan(0)
    const reportAt = branch.indexOf('reportFailure(')
    expect(reportAt).toBeGreaterThanOrEqual(0)
    expect(reportAt, '先画后记 = 记账一旦抛错，用户面对的是纯白页').toBeLessThan(branch.indexOf('document.createElement'))
    expect(branch).toContain("translate('errorSurface.bootFailure')")
    expect(branch, '用 innerHTML 给字符串开解析口子（文案来自词条面）').toContain('appendChild')
  })

  it('挂载前每步的 catch 都把故障交给收敛面，不是只写控制台', () => {
    const body = entrySource.slice(entrySource.indexOf('function runBootStep('))
    const block = body.slice(0, body.indexOf('\n}\n'))
    expect(block).toContain('catch (error)')
    expect(block, '只 console.error 不上屏 = 挂载前失败仍然静默').toContain('reportFailure(')
    expect(block).toContain("category: 'async'")
    expect(block, '印记不带步名 = 多步同因会被去重成一笔糊涂账').toContain('dedupKey: `boot:${name}`')
  })
})
