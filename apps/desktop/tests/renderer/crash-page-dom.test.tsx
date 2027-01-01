import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CRASH_THEME_STYLES,
  crashReason,
  crashThemeStyle,
  initCrashPage,
  startPageUrl,
} from '@/crash'
import { CRASH_TEXTS, SKELETON_LABELS } from '@/runtime/services/skeleton-labels'
import { desktopLocaleStorageKey } from '@/runtime/services/i18n'
import { resetErrorSurfaceForTests } from '@/runtime/services/error-surface'

/**
 * 1115 `I-14`／`R-05`／`D-04`／`D-10`：静态后备页的 DOM 与形制判据。
 *
 * 取件方式刻意是「读源件 + 灌进 jsdom + 调 `initCrashPage()`」而不是复刻一份 DOM：
 * 本批最容易出的错是页面结构与脚本各自的 id 约定漂移（写侧改了 `#crash-*`、读侧没跟），
 * 只有一边动的改动必须让判据转红，所以判据吃的是同一批源文件。
 * 样式落点（dev 与产物的两条腿）由方案验收的产物读数与真机臂负责，本件只做静态同源锁。
 */

const here = dirname(fileURLToPath(import.meta.url))
const rendererRoot = resolve(here, '../../src/renderer')
const uiRoot = resolve(here, '../../../../packages/harness-ui')
const crashHtml = readFileSync(resolve(rendererRoot, 'crash.html'), 'utf8')
const crashTs = readFileSync(resolve(uiRoot, 'src/crash.ts'), 'utf8')
const stylesDir = resolve(uiRoot, 'src/styles')
/** 形制锁吃的是去掉注释与脚本后的裸标记：注释里会解释「为什么不写 `<link>`」，不能当成现场 */
const bareMarkup = crashHtml.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>/g, '')
const bodyMarkup = /<body[^>]*>([\s\S]*)<\/body>/.exec(bareMarkup)?.[1]!
const locationDescriptor = Object.getOwnPropertyDescriptor(window, 'location')

function seedDom(hash = ''): void {
  document.documentElement.removeAttribute('data-theme-style')
  document.body.innerHTML = bodyMarkup
  if (hash) window.location.hash = hash
}

function el(id: string): HTMLElement | null {
  return document.getElementById(id)
}

/** 用可记录赋值的假 location 顶掉真 location（jsdom 的导航是 no-op，读不到目标） */
function fakeLocation(initial: string): { assigned(): string } {
  let current = initial
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: {
      get href(): string {
        return current
      },
      set href(next: string) {
        current = next
      },
      get hash(): string {
        return current.includes('#') ? current.slice(current.indexOf('#')) : ''
      },
      set hash(next: string) {
        current = current.replace(/#.*$/, '') + next
      },
    },
  })
  return { assigned: () => current }
}

/** 后备页里每个 import 说明符（含 `import './x.css'` 这种副作用形制；`import type` 编译期即擦，不计入运行时半径） */
function specifiers(source: string): string[] {
  const runtimeOnly = source.replace(/^\s*import\s+type\s[^\n]*$/gm, '')
  return [
    ...runtimeOnly.matchAll(/\bfrom\s+'([^']+)'/g),
    ...runtimeOnly.matchAll(/^\s*import\s+'([^']+)'/gm),
  ].map((m) => m[1]!)
}

function bridgeStub(handlers: Partial<Record<string, () => Promise<unknown>>> = {}): Record<string, number> {
  const calls: Record<string, number> = { windowMinimize: 0, windowToggleMaximize: 0, windowClose: 0, windowState: 0 }
  const ok = (data: unknown) => Promise.resolve({ ok: true, data })
  const wrap = (name: string, fallback: () => Promise<unknown>) => () => {
    calls[name] = (calls[name] ?? 0) + 1
    return (handlers[name] ?? fallback)()
  }
  Object.defineProperty(window, 'soforgeDesktop', {
    configurable: true,
    writable: true,
    value: {
      windowMinimize: wrap('windowMinimize', () => ok(null)),
      windowToggleMaximize: wrap('windowToggleMaximize', () => ok({ maximized: false, focused: true })),
      windowClose: wrap('windowClose', () => ok(null)),
      windowState: wrap('windowState', () => ok({ maximized: false, focused: true })),
    },
  })
  return calls
}

afterEach(() => {
  if (locationDescriptor) Object.defineProperty(window, 'location', locationDescriptor)
  Reflect.deleteProperty(window, 'soforgeDesktop')
  window.location.hash = ''
  localStorage.clear()
  document.body.innerHTML = ''
  resetErrorSurfaceForTests()
  vi.restoreAllMocks()
})

describe('后备页纯函数面（R-10／V-6）', () => {
  it('技术原因只认 slug 形制，其余一律当作没有', () => {
    expect(crashReason('#reason=crashed')).toBe('crashed')
    expect(crashReason('reason=load-failed:-6')).toBe('load-failed:-6')
    expect(crashReason('#a=1&reason=killed&b=2')).toBe('killed')
    for (const hostile of ['#reason=', '#reason=有 空格', '#reason=x'.concat('y'.repeat(40)), '#reason=a=b', '']) {
      expect(crashReason(hostile)).toBeNull()
    }
    expect(crashReason('#reason=')).toBeNull()
  })

  it('皮肤档位只认三枚，缺省回落 ironcore', () => {
    expect(crashThemeStyle('nexus')).toBe('nexus')
    expect(crashThemeStyle('daylight')).toBe('daylight')
    for (const raw of ['evil', '', null, 'ironcore-x']) expect(crashThemeStyle(raw)).toBe('ironcore')
  })

  it('重载目标是同目录的入口页', () => {
    expect(startPageUrl('app://soforge/crash.html#reason=crashed')).toBe('app://soforge/index.html')
    expect(startPageUrl('http://127.0.0.1:5173/crash.html')).toBe('http://127.0.0.1:5173/index.html')
  })
})

describe('后备页装载后的骨架在场性（R-01／R-05）', () => {
  it('标题栏、三枚控件与两条出口都在，且带中文缺省文案', () => {
    seedDom()
    bridgeStub()
    initCrashPage()
    expect(document.querySelector('[data-testid="crash-shell"]')).toBeTruthy()
    expect(document.querySelector('.window-bar .window-controls')?.children).toHaveLength(3)
    expect(el('crash-title')?.textContent).toBe(CRASH_TEXTS['zh-CN'].title)
    expect(el('crash-retry')?.textContent).toBe(CRASH_TEXTS['zh-CN'].retry)
    expect(el('crash-quit')?.textContent).toBe(CRASH_TEXTS['zh-CN'].quit)
    expect(el('crash-reason')?.hasAttribute('hidden')).toBe(true)
    expect(el('crash-note')?.hasAttribute('hidden')).toBe(true)
  })

  it('三语档位整页换词，控件 aria-label 同批翻转', () => {
    // 三语逐枚扫（zh-CN 的缺省态由上一条用例钉，这里不 exempt）
    for (const locale of ['zh-CN', 'en-US', 'ko-KR'] as const) {
      document.body.innerHTML = ''
      localStorage.setItem(desktopLocaleStorageKey, locale)
      seedDom()
      initCrashPage()
      expect(el('crash-title')?.textContent).toBe(CRASH_TEXTS[locale].title)
      expect(el('crash-retry')?.textContent).toBe(CRASH_TEXTS[locale].retry)
      const labels = [...document.querySelectorAll('.window-control')].map((b) =>
        b.getAttribute('aria-label'),
      )
      expect(labels).toEqual([
        SKELETON_LABELS[locale].minimize,
        SKELETON_LABELS[locale].maximize,
        SKELETON_LABELS[locale].close,
      ])
    }
  })

  it('皮肤档位跟随持久化读数，读不到留在缺省档', () => {
    seedDom()
    localStorage.setItem('theme-style', 'daylight')
    initCrashPage()
    expect(document.documentElement.dataset.themeStyle).toBe('daylight')
    document.body.innerHTML = ''
    localStorage.setItem('theme-style', 'not-a-skin')
    seedDom()
    initCrashPage()
    expect(document.documentElement.dataset.themeStyle).toBe('ironcore')
  })

  it('技术原因位只收 slug，命中才上屏（R-10）', () => {
    seedDom('#reason=crashed')
    initCrashPage()
    const reason = el('crash-reason')
    expect(reason?.hasAttribute('hidden')).toBe(false)
    expect(reason?.textContent).toBe(CRASH_TEXTS['zh-CN'].reason.replace('{reason}', 'crashed'))

    document.body.innerHTML = ''
    seedDom('#reason=D:/code/secret app.js')
    initCrashPage()
    expect(el('crash-reason')?.hasAttribute('hidden')).toBe(true)
  })
})

describe('后备页的窗口控件与失败面（R-03／R-07）', () => {
  it('三枚控件真的挂了监听：点了就打桥（防「有按钮但点了没反应」）', async () => {
    seedDom()
    const calls = bridgeStub()
    initCrashPage()
    el('crash-minimize')!.click()
    el('crash-maximize')!.click()
    el('crash-close')!.click()
    await vi.waitFor(() =>
      expect(calls).toMatchObject({ windowMinimize: 1, windowToggleMaximize: 1, windowClose: 1 }),
    )
  })

  it('脚本按 id 取的节点在页面里全在场，页面里的 id 也全被用到（V-4 双向同源）', () => {
    const used = new Set(
      [...crashTs.matchAll(/\b(?:node|write|reveal)(?:<[^>]*>)?\(\s*'([^']+)'/g)].map((m) => m[1]!),
    )
    expect(used.size).toBeGreaterThan(8)
    const present = new Set([...bareMarkup.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!).filter((id) => !id.startsWith('i-')))
    for (const id of used) expect(present.has(id), `crash.ts 取的 #${id} 不在 crash.html 里`).toBe(true)
    for (const id of present) expect(used.has(id), `crash.html 的 #${id} 无人取用`).toBe(true)
    expect([...present]).toEqual(
      expect.arrayContaining(['crash-minimize', 'crash-maximize', 'crash-close', 'crash-retry', 'crash-quit']),
    )
  })

  it('无桥时页内先给出说明，三枚控件仍绑定（K-1 反证臂）', () => {
    seedDom()
    initCrashPage()
    const note = el('crash-note')
    expect(note?.hasAttribute('hidden')).toBe(false)
    expect(note?.textContent).toBe(CRASH_TEXTS['zh-CN'].noBridge)
    expect(note?.getAttribute('role')).toBe('status')
    expect(document.querySelectorAll('.window-control')).toHaveLength(3)
  })

  it('挂载只读状态不动窗口；标签随档位翻转', async () => {
    seedDom()
    const calls = bridgeStub({
      windowState: () => Promise.resolve({ ok: true, data: { maximized: true, focused: true } }),
    })
    initCrashPage()
    await Promise.resolve()
    expect(calls.windowMinimize).toBe(0)
    expect(calls.windowClose).toBe(0)
    const maximize = el('crash-maximize')
    await vi.waitFor(() =>
      expect(maximize?.getAttribute('aria-label')).toBe(SKELETON_LABELS['zh-CN'].restore),
    )
  })

  it('控件调用失败写进页内说明，不静默', async () => {
    seedDom()
    bridgeStub({ windowClose: () => Promise.reject(new TypeError('no window')) })
    initCrashPage()
    el('crash-quit')!.click()
    await vi.waitFor(() =>
      expect(el('crash-note')?.textContent).toBe(
        CRASH_TEXTS['zh-CN'].failed.replace('{detail}', 'TypeError'),
      ),
    )
  })

  it('重新载入是「指向入口页的导航」，不是 reload 自己（C-06）', () => {
    const target = fakeLocation('app://soforge/crash.html#reason=crashed')
    seedDom()
    initCrashPage()
    el('crash-retry')!.click()
    expect(target.assigned()).toBe('app://soforge/index.html')
  })
})

describe('后备页与正常态同源（K-4：兜底面不得自带一套皮）', () => {
  const sheets = ['theme.css', 'website.css', 'ui-kit.css', 'workspace.css', 'desktop.css']
  const sheetText = sheets.map((name) => readFileSync(resolve(stylesDir, name), 'utf8')).join('\n')

  it('页面用的每个类名在那五张表里都有规则（防空规则类名）', () => {
    const classes = new Set(
      [...bareMarkup.matchAll(/\sclass="([^"]+)"/g)].flatMap((m) => m[1]!.trim().split(/\s+/)),
    )
    expect(classes.size).toBeGreaterThan(8)
    for (const name of classes) {
      expect(sheetText, `crash.html 用到的 .${name} 无规则`).toMatch(
        new RegExp(`\\.${name.replace(/-/g, '\\-')}(?![A-Za-z0-9_-])`),
      )
    }
  })

  it('crash.css 按 main.tsx 的同序引这五张表', () => {
    const order = [...readFileSync(resolve(stylesDir, 'crash.css'), 'utf8').matchAll(/@import '\.\/([a-z-]+\.css)'/g)].map(
      (m) => m[1]!,
    )
    expect(order).toEqual(sheets)
    const fromMain = [...readFileSync(resolve(uiRoot, 'src/main.tsx'), 'utf8').matchAll(/import '\.\/styles\/([a-z-]+\.css)'/g)]
      .map((m) => m[1]!)
      .filter((name) => name !== 'soforge-patch.css')
      .slice(0, 5)
    expect(fromMain).toEqual(sheets)
  })

  it('后备页不复写布局数值，栏高仍是 desktop.css 的唯一声明处', () => {
    expect(bareMarkup).not.toMatch(/<style[\s>]/)
    expect(bareMarkup).not.toMatch(/\sstyle="[^"]/)
    expect(bareMarkup).not.toMatch(/--[a-z-]+\s*:/)
    expect((readFileSync(resolve(stylesDir, 'desktop.css'), 'utf8').match(/--window-bar-h\s*:/g) ?? []).length).toBe(1)
    expect(sheetText).toMatch(/\.window-bar\s*\{[^}]*var\(--window-bar-h\)/)
  })

  it('三枚 symbol 与 index.html 逐字同源（V-11 零新增图标面）', () => {
    const indexHtml = readFileSync(resolve(rendererRoot, 'index.html'), 'utf8')
    for (const id of ['i-window-min', 'i-window-max', 'i-window-close']) {
      const pick = (source: string): string =>
        new RegExp(`<symbol id="${id}"[^>]*>[\\s\\S]*?</symbol>`).exec(source)?.[0] ?? 'MISSING'
      expect(pick(crashHtml), id).toBe(pick(indexHtml))
    }
  })
})

describe('后备页的产物层样式读数（R-05／D-10：样式真的进了那张块）', () => {
  const builtRoot = resolve(here, '../../out/renderer')
  const builtHtmlPath = resolve(builtRoot, 'crash.html')
  const builtHtml = existsSync(builtHtmlPath) ? readFileSync(builtHtmlPath, 'utf8') : null
  const chunkNames = builtHtml === null ? [] : [...builtHtml.matchAll(/assets\/([A-Za-z0-9_-]+\.css)/g)].map((m) => m[1]!)
  const chunks = chunkNames
    .map((name) => resolve(builtRoot, 'assets', name))
    .filter((path) => existsSync(path))
    .map((path) => readFileSync(path, 'utf8'))
  const productCss = chunks.join('\n')
  const missing = builtHtml === null || chunks.length === 0

  it(missing
    ? '未构建读数：out/renderer 里没有后备页产物 ⇒ 本条未执行（跑过 build 才会咬）'
    : '后备页产物只挂自己的样式块，且页内每个类名在产物 CSS 里都有规则', () => {
    if (missing) {
      console.info('[1115 后备页产物锁] out/renderer 里没有 crash.html 或其 CSS 块 ⇒ 产物层读数未执行，需先跑 npm run build -w @soforge/desktop')
      expect(builtHtml, '后备页产物 HTML 不在场').toBeNull()
      return
    }
    // 产物层的 link 由构建器写入（源码 crash.html 里刻意零 <link>，见上面的依赖面锁）
    expect(chunkNames).toHaveLength(1)
    expect(builtHtml).toMatch(/<script[^>]*src="\.?\/assets\/crash-[A-Za-z0-9_-]+\.js"/)
    expect(builtHtml).not.toMatch(/\.?\/assets\/index-[A-Za-z0-9_-]+\.js/)
    const classes = new Set(
      [...bareMarkup.matchAll(/\sclass="([^"]+)"/g)].flatMap((m) => m[1]!.trim().split(/\s+/)),
    )
    for (const name of classes) {
      expect(productCss, `产物 CSS 里没有 .${name} 的规则`).toMatch(
        new RegExp(`\\.${name.replace(/-/g, '\\-')}(?![A-Za-z0-9_-])`),
      )
    }
    expect(productCss).toMatch(/\.window-bar\s*\{[^}]*var\(--window-bar-h\)/)
    expect(productCss).toMatch(/\.render-failure\s*\{/)
  })
})

describe('后备页的依赖面锁（T-07／V-2：回退件不得把兜底带进故障半径）', () => {
  const pieces: Array<[string, string]> = [
    ['src/crash.ts', crashTs],
    ['src/runtime/services/skeleton-labels.ts', readFileSync(resolve(uiRoot, 'src/runtime/services/skeleton-labels.ts'), 'utf8')],
    ['src/runtime/services/window-actions.ts', readFileSync(resolve(uiRoot, 'src/runtime/services/window-actions.ts'), 'utf8')],
  ]

  it('回退件的 import 面只有相对路径，且样式入口唯一（说明文字不算）', () => {
    for (const [name, source] of pieces) {
      for (const spec of specifiers(source)) {
        expect(spec, `${name} → ${spec}`).toMatch(/^\.\.?\//)
        expect(spec, `${name} → ${spec}`).not.toMatch(/i18n|locales|\/ui\/|components|store|App/)
      }
      expect(specifiers(source).filter((s) => s.endsWith('.css')), name).toHaveLength(
        name === 'src/crash.ts' ? 1 : 0,
      )
      // 类型位只允许协议件（编译期擦除）；值 import 走别名即把正常态的模块图拖进兜底面
      const typeSpecs = [...source.matchAll(/^\s*import\s+type\s[^\n]*?from\s+'([^']+)'/gm)].map((m) => m[1]!)
      expect(typeSpecs.filter((s) => s !== '@desktop/shared/ipc'), name).toEqual([])
    }
    expect(crashTs).toMatch(/^import '\.\/styles\/crash\.css'$/m)
    // 后备页的样式入口件本身也不得再引包件表（K-4：同源就是同源）
    expect(specifiers(readFileSync(resolve(stylesDir, 'crash.css'), 'utf8'))).toEqual([])
    expect([...readFileSync(resolve(stylesDir, 'crash.css'), 'utf8').matchAll(/@import\s+'([^']+)'/g)].map((m) => m[1]!)).toEqual([
      './theme.css',
      './website.css',
      './ui-kit.css',
      './workspace.css',
      './desktop.css',
    ])
    expect(bareMarkup).not.toMatch(/<link\b[^>]*rel="stylesheet"/)
  })

  it('档位三枚与 theme.ts 的 themeStyles 同源（第二份拷贝的一致性锁）', () => {
    const themeSource = readFileSync(resolve(uiRoot, 'src/runtime/services/theme.ts'), 'utf8')
    const block = themeSource.slice(themeSource.indexOf('export const themeStyles'))
    const ids = [...block.slice(0, block.indexOf('\n]')).matchAll(/\n    id: '([^']+)'/g)].map((m) => m[1]!)
    expect(ids.length).toBeGreaterThan(1)
    expect([...CRASH_THEME_STYLES]).toEqual(ids)
  })

  it('读写键与既有实现同字面（theme-style / locale）', () => {
    const themeSource = readFileSync(resolve(uiRoot, 'src/runtime/services/theme.ts'), 'utf8')
    expect(themeSource).toMatch(/localStorage\.getItem\('theme-style'\)/)
    expect(themeSource).toMatch(/localStorage\.setItem\('theme-style'/)
    expect(crashTs).toMatch(/const PERSISTED_THEME_STYLE_KEY = 'theme-style'/)
    expect(desktopLocaleStorageKey).toBe('locale')
    expect(readFileSync(resolve(uiRoot, 'src/runtime/services/skeleton-labels.ts'), 'utf8')).toMatch(
      /const PERSISTED_LOCALE_KEY = 'locale'/,
    )
  })
})
