import './styles/crash.css'
import {
  crashTextsOf,
  skeletonLabelsOf,
  type CrashTexts,
  type SkeletonLabels,
} from './runtime/services/skeleton-labels'
import {
  hasWindowBridge,
  readWindowMaximized,
  runWindowAction,
  type WindowActionName,
} from './runtime/services/window-actions'

/**
 * 1115 `R-05`／`D-04`／`D-10`：静态后备页（`crash.html`）的唯一脚本。
 *
 * 形制约束：本页是渲染进程整体崩溃后的最后一层，所以**不 import** React、`@/i18n` 词条 barrel、
 * `@/ui` 与 `soforge-design`（前端对接 T-07、方案评估 V-2）——只吃 `window.soforgeDesktop`
 * 既有四枚窗口方法（经 `window-actions`，永不抛出）与 `skeleton-labels` 的内置三语文案。
 * 样式面唯一入口是首行的 `./styles/crash.css`（该件按 `main.tsx` 的同序 `@import` 本仓五张自有表），
 * 因此栏高、控件尺寸与色值与正常态同源，本件不复写任何布局数值（K-4）。
 *
 * 「重新载入」为什么不是 `location.reload()`：那样只会把后备页自己再装一遍。
 * 协议面不新开 channel（`C-06`），所以重载由本页发起一条**指向主界面入口**的导航，
 * 由主进程 `will-navigate` 的 `isRecoveryNavigationAllowed` 逐条放行（只认同源 + 入口地址），
 * 落定后 `did-finish-load` 清计数与 degraded 位。
 */

/** 技术原因位：只收 slug 形制，挡掉任何被拼进 hash 的自由文本（`R-10` 的最坏情况） */
const REASON_PATTERN = /^[A-Za-z0-9._:-]{1,32}$/

/**
 * 后备页可认的皮肤档位。
 * 本仓的皮肤事实源是 `runtime/services/theme.ts` 的 `themeStyles`，但那条模块运行时引
 * `../store`——后备页是「依赖最少的一层」，不该为三枚字符串把状态运行时拉进模块图。
 * 于是这里是第二份拷贝，一致性由 `tests/renderer/crash-page-dom.test.tsx` 的档位锁复算。
 */
export const CRASH_THEME_STYLES = ['ironcore', 'nexus', 'daylight'] as const

/** 与 `runtime/services/theme.ts` 的写入键同字面（同上：不 import 那模块，由用例锁复算） */
const PERSISTED_THEME_STYLE_KEY = 'theme-style'

export function crashThemeStyle(raw: string | null): string {
  return (CRASH_THEME_STYLES as readonly string[]).includes(raw ?? '') ? (raw as string) : 'ironcore'
}

function node<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

/** 从 `#reason=crashed` 取技术原因；形制不符即当作没有（宁可不显示，也不上屏未知内容） */
export function crashReason(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  for (const part of raw.split('&')) {
    const sep = part.indexOf('=')
    if (sep < 0 || part.slice(0, sep) !== 'reason') continue
    // 只按第一个 `=` 切：整段余部都算值，`reason=a=b` 因此落进 slug 校验被拒，
    // 而不是被静默截成 `a` 后上屏（截短会让技术与用户看到的对不上）
    const value = part.slice(sep + 1)
    return REASON_PATTERN.test(value) ? value : null
  }
  return null
}

/** 主界面入口地址：与 `host/src/main/renderer-recovery.ts` 的 `crashPageUrl` 同处一个目录 */
export function startPageUrl(currentHref: string): string {
  return new URL('index.html', currentHref).href
}

function write(id: string, value: string): void {
  const target = node<HTMLElement>(id)
  if (target) target.textContent = value
}

function reveal(id: string): void {
  node<HTMLElement>(id)?.removeAttribute('hidden')
}

/** 页内说明位（`render-failure-fallback`）：桥缺失与控件调用失败都落在这里，不得静默 */
function note(texts: CrashTexts, detail: string): void {
  write('crash-note', fill(texts.failed, { detail }))
  reveal('crash-note')
}

export function initCrashPage(): void {
  // 皮肤档位：`crash.html` 里写死的是缺省档，非默认皮肤的用户进后备页不该被换皮（K-4）。
  // 读不到就留在缺省档——本件在后备页里，它自己抛错就没有下一层了。
  try {
    document.documentElement.dataset.themeStyle = crashThemeStyle(
      localStorage.getItem(PERSISTED_THEME_STYLE_KEY),
    )
  } catch {
    // 存储不可用（例如产物被裁）时保持 HTML 的档位
  }

  const texts = crashTextsOf()
  const labels: SkeletonLabels = skeletonLabelsOf()

  write('crash-crumb', texts.crumb)
  write('crash-title', texts.title)
  write('crash-detail', texts.detail)
  write('crash-hint', texts.hint)
  write('crash-retry', texts.retry)
  write('crash-quit', texts.quit)

  const minimize = node<HTMLButtonElement>('crash-minimize')
  const maximize = node<HTMLButtonElement>('crash-maximize')
  const close = node<HTMLButtonElement>('crash-close')
  if (minimize) minimize.setAttribute('aria-label', labels.minimize)
  if (close) close.setAttribute('aria-label', labels.close)
  const paintMaximize = (restored: boolean): void => {
    if (maximize) maximize.setAttribute('aria-label', restored ? labels.restore : labels.maximize)
  }

  // 首帧先按「最大化」措辞，读到真实状态再翻（只读状态，绝不在挂载时动窗口）
  paintMaximize(false)

  const reason = crashReason(window.location.hash)
  if (reason) {
    write('crash-reason', fill(texts.reason, { reason }))
    reveal('crash-reason')
  }

  // K-1 的反证臂：preload 未注入时桥方法一律归一为 `bridge-unavailable`。
  // 先把「拿不到桥」这句说明写在页内，而不是让用户对着三枚「点了没反应」的按钮摸不着头脑；
  // 控件照常绑定——桥可能在下一拍才到位（例如窗口刚重建）。
  if (!hasWindowBridge()) {
    write('crash-note', texts.noBridge)
    reveal('crash-note')
  }

  async function run(name: WindowActionName): Promise<void> {
    const outcome = await runWindowAction(name)
    if (!outcome.ok) {
      note(texts, outcome.detail ?? 'unknown')
      return
    }
    if (name === 'maximize') paintMaximize(Boolean(outcome.maximized))
  }

  void readWindowMaximized().then((restored) => paintMaximize(restored))

  minimize?.addEventListener('click', () => void run('minimize'))
  maximize?.addEventListener('click', () => void run('maximize'))
  // FE-06：后备页点关闭即 `windowClose`，degraded 态由宿主直判退出（无二次询问）
  close?.addEventListener('click', () => void run('close'))
  node<HTMLButtonElement>('crash-quit')?.addEventListener('click', () => void run('close'))

  node<HTMLButtonElement>('crash-retry')?.addEventListener('click', () => {
    try {
      window.location.href = startPageUrl(window.location.href)
    } catch (error) {
      note(texts, error instanceof Error ? error.name : String(error))
    }
  })
}

initCrashPage()
