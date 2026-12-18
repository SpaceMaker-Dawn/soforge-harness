import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AppLocale } from '@soforge/harness-protocol'
import { setAppLocale, tNative } from '@host/main/locale'
import {
  ABORTED_ERROR_CODE,
  FATAL_DIALOG_WINDOW_MS,
  FALLBACK_PAGE_FILE,
  appIsQuitting,
  buildFallbackDialog,
  buildFatalErrorDialog,
  buildUnresponsiveDialog,
  clearDegraded,
  crashPagePath,
  crashPageUrl,
  decideRecoveryAction,
  failureAttempts,
  fatalDialogFingerprint,
  forgetWindow,
  isDegraded,
  isFallbackHref,
  isNavigationGuardSuspended,
  isRecoveryNavigationAllowed,
  markAppQuitting,
  markDegraded,
  noteAndDecide,
  noteFailureAttempt,
  resetFailureAttempts,
  resetFatalDialogForTests,
  resetRendererRecoveryForTests,
  resumeNavigationGuard,
  STABLE_RELOAD_MS,
  settleRecoveryAttempts,
  shouldShowFatalDialog,
  suspendNavigationGuard,
} from '@host/main/renderer-recovery'

/**
 * 1115 `I-14`／`R-04`／`R-05`／`R-11`：恢复决策纯函数面的判据。
 *
 * 这里覆盖的是**决策本身**（阶梯、忽略臂、放行谓词、原生弹框形制、去重窗），
 * 不开窗口也不 import electron；事件→动作的接线由 `smoke:desktop` 与真机臂取证，
 * 二者不可互替（实施方案 §5 的完成判据按此分层）。
 */

// 1118 语言收敛：宿主原生面只留三语（协议 `AppLocale` 仍六值，越界档位在 `setAppLocale` 归一到 `zh-CN`）
const NATIVE_LOCALES: readonly AppLocale[] = ['zh-CN', 'en-US', 'ko-KR']

afterEach(() => {
  resetRendererRecoveryForTests()
  resetFatalDialogForTests()
  setAppLocale('zh-CN')
})

describe('decideRecoveryAction 的忽略臂（非故障事件不占恢复额度）', () => {
  // 对照组：同一条断言链里放一枚「真故障」，否则把判定改成恒 return 'ignore' 也能全绿
  it('崩溃首轮自动重载、第二轮起落后备页', () => {
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'crashed', attempt: 1 })).toBe('reload')
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'crashed', attempt: 2 })).toBe('fallback')
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'oom', attempt: 9 })).toBe('fallback')
  })

  it('退出与正常销毁期间的 reason 忽略，外部强杀算故障且退出位仍优先', () => {
    for (const reason of ['clean', 'terminating']) {
      expect(decideRecoveryAction({ event: 'render-process-gone', reason, attempt: 1 })).toBe('ignore')
    }
    // 真机读数（2026-12-17）：`taskkill /F` 杀渲染进程给的是 `killed`，原判 `ignore` 留下点不动的死壳
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'killed', attempt: 1 })).toBe('reload')
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'killed', attempt: 2 })).toBe('fallback')
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'killed', attempt: 1, isQuitting: true })).toBe(
      'ignore',
    )
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'crashed', attempt: 1, isQuitting: true })).toBe(
      'ignore',
    )
  })

  it('did-fail-load：子资源与 ABORTED 忽略，主框架失败直接后备页（不再重载）', () => {
    expect(
      decideRecoveryAction({ event: 'did-fail-load', isMainFrame: false, errorCode: -6, attempt: 1 }),
    ).toBe('ignore')
    expect(
      decideRecoveryAction({ event: 'did-fail-load', isMainFrame: true, errorCode: ABORTED_ERROR_CODE, attempt: 1 }),
    ).toBe('ignore')
    expect(
      decideRecoveryAction({ event: 'did-fail-load', isMainFrame: true, errorCode: -6, attempt: 1 }),
    ).toBe('fallback')
    expect(decideRecoveryAction({ event: 'did-fail-load', errorCode: -6, attempt: 1 })).toBe('fallback')
  })

  it('退出流程开始后两类事件都忽略', () => {
    expect(decideRecoveryAction({ event: 'did-fail-load', isMainFrame: true, errorCode: -6, attempt: 1, isQuitting: true })).toBe('ignore')
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'crashed', attempt: 3, isQuitting: true })).toBe('ignore')
  })
})

describe('noteAndDecide 的额度守恒（D-05）', () => {
  it('被忽略的事件不消耗重载额度', () => {
    const id = 4101
    noteAndDecide(id, { event: 'did-fail-load', isMainFrame: false, errorCode: -6 })
    noteAndDecide(id, { event: 'did-fail-load', isMainFrame: true, errorCode: ABORTED_ERROR_CODE })
    noteAndDecide(id, { event: 'render-process-gone', reason: 'clean' })
    expect(failureAttempts(id)).toBe(0)
    // 若忽略臂也计数，这里就是 fallback —— 真故障的首轮自愈机会被静默事件吃光
    expect(noteAndDecide(id, { event: 'render-process-gone', reason: 'crashed' }).action).toBe('reload')
    expect(failureAttempts(id)).toBe(1)
    expect(noteAndDecide(id, { event: 'render-process-gone', reason: 'crashed' }).action).toBe('fallback')
    expect(failureAttempts(id)).toBe(2)
  })

  it('复位后又能自愈一次，并清掉 degraded', () => {
    const id = 4102
    markDegraded()
    noteAndDecide(id, { event: 'render-process-gone', reason: 'crashed' })
    noteAndDecide(id, { event: 'render-process-gone', reason: 'crashed' })
    expect(isDegraded()).toBe(true)
    resetFailureAttempts(id)
    expect(failureAttempts(id)).toBe(0)
    expect(isDegraded()).toBe(false)
    expect(noteAndDecide(id, { event: 'render-process-gone', reason: 'crashed' }).action).toBe('reload')
  })

  it('按窗口独立计数，销毁即回收', () => {
    noteFailureAttempt(4103)
    expect(noteFailureAttempt(4104)).toBe(1)
    expect(failureAttempts(4103)).toBe(1)
    forgetWindow(4103)
    expect(failureAttempts(4103)).toBe(0)
    expect(failureAttempts(4104)).toBe(1)
  })

  // 真机读数（2026-12-17）：`did-finish-load` 落定即清零时，外部连崩 16 次每轮都判 attempt=1，
  // `renderer-fallback` 恒 0 ⇒ 重载无界。稳定窗把「落定」改判成「连续在场满窗」。
  it('落定未满稳定窗不归还重载额度', () => {
    const id = 4105
    const t0 = 1_000_000
    expect(noteFailureAttempt(id, t0)).toBe(1)
    expect(settleRecoveryAttempts(id, t0 + 120)).toEqual({ settled: false, pendingMs: STABLE_RELOAD_MS - 120 })
    expect(failureAttempts(id)).toBe(1)
    // 额度未还 ⇒ 同窗内的下一次故障直接落后备页，而不是再来一轮重载
    expect(decideRecoveryAction({ event: 'render-process-gone', reason: 'crashed', attempt: failureAttempts(id) + 1 })).toBe(
      'fallback',
    )
    expect(isDegraded()).toBe(false)
  })

  it('满稳定窗后才清零并撤 degraded，销毁的窗口视为已结算', () => {
    const id = 4106
    const t0 = 2_000_000
    noteFailureAttempt(id, t0)
    markDegraded()
    expect(settleRecoveryAttempts(id, t0 + STABLE_RELOAD_MS - 1)).toEqual({ settled: false, pendingMs: 1 })
    expect(settleRecoveryAttempts(id, t0 + STABLE_RELOAD_MS)).toEqual({ settled: true, pendingMs: 0 })
    expect(failureAttempts(id)).toBe(0)
    expect(isDegraded()).toBe(false)
    expect(noteAndDecide(id, { event: 'render-process-gone', reason: 'crashed' }).action).toBe('reload')
    forgetWindow(id)
    expect(settleRecoveryAttempts(id, t0)).toEqual({ settled: true, pendingMs: 0 })
  })
})

describe('degraded 与导航守卫是进程级单值（作用域整进程）', () => {
  it('置位与复位都不分窗口', () => {
    expect(isDegraded()).toBe(false)
    markDegraded()
    expect(isDegraded()).toBe(true)
    clearDegraded()
    expect(isDegraded()).toBe(false)
    expect(isNavigationGuardSuspended()).toBe(false)
    suspendNavigationGuard()
    expect(isNavigationGuardSuspended()).toBe(true)
    resumeNavigationGuard()
    expect(isNavigationGuardSuspended()).toBe(false)
  })

  it('退出位由宿主自有（Electron 无公开 isQuitting）', () => {
    expect(appIsQuitting()).toBe(false)
    markAppQuitting()
    expect(appIsQuitting()).toBe(true)
    resetRendererRecoveryForTests()
    expect(appIsQuitting()).toBe(false)
  })
})

describe('crashPageUrl：地址形制与技术原因位（V-6／R-10）', () => {
  it('dev 取 Vite 服务地址并容忍尾斜杠，打包取既有 app 协议', () => {
    expect(crashPageUrl('http://127.0.0.1:5173')).toBe('http://127.0.0.1:5173/crash.html')
    expect(crashPageUrl('http://127.0.0.1:5173/')).toBe('http://127.0.0.1:5173/crash.html')
    expect(crashPageUrl(undefined)).toBe(`app://soforge/${FALLBACK_PAGE_FILE}`)
  })

  it('技术原因只走 hash，且只收 slug 形制', () => {
    expect(crashPageUrl(undefined, 'crashed')).toBe('app://soforge/crash.html#reason=crashed')
    expect(crashPageUrl(undefined, 'load-failed:-6')).toBe('app://soforge/crash.html#reason=load-failed:-6')
    for (const hostile of ['有 空格', 'a/b\\c', 'x'.repeat(33), 'stack\nat foo', ''] as const) {
      expect(crashPageUrl(undefined, hostile)).toBe('app://soforge/crash.html')
    }
    expect(crashPageUrl(undefined, 'crashed').includes('?')).toBe(false)
  })
})

describe('后备页识别与「重新载入」的逐条放行（C-06／K-8）', () => {
  it('isFallbackHref 按 pathname 判定，hash 位不影响', () => {
    expect(isFallbackHref('app://soforge/crash.html#reason=crashed')).toBe(true)
    expect(isFallbackHref('http://127.0.0.1:5173/crash.html')).toBe(true)
    expect(isFallbackHref('app://soforge/index.html')).toBe(false)
    expect(isFallbackHref('app://soforge/crash.html.bak')).toBe(false)
    expect(isFallbackHref('not a url')).toBe(false)
  })

  const current = 'app://soforge/crash.html#reason=crashed'
  it('三条同时成立才放行', () => {
    expect(isRecoveryNavigationAllowed('app://soforge/index.html', current, 'app://soforge/index.html')).toBe(true)
    // 不在后备页（正常态的任何导航仍被守卫拦下）
    expect(
      isRecoveryNavigationAllowed('app://soforge/index.html', 'app://soforge/index.html', 'app://soforge/index.html'),
    ).toBe(false)
    // 目标不是入口页
    expect(isRecoveryNavigationAllowed('app://soforge/settings.html', current, 'app://soforge/index.html')).toBe(false)
    // 同源比较不能只看后缀：app 方案的 URL 是 opaque origin，host 位必须自己比
    expect(isRecoveryNavigationAllowed('app://evil/index.html', current, 'app://soforge/index.html')).toBe(false)
    // 入口地址本身写成目录形制也要能对上
    expect(isRecoveryNavigationAllowed('http://127.0.0.1:5173/index.html', 'http://127.0.0.1:5173/crash.html', 'http://127.0.0.1:5173/')).toBe(
      true,
    )
    expect(isRecoveryNavigationAllowed('http://127.0.0.1:5173/index.html', current, 'app://soforge/index.html')).toBe(false)
    expect(isRecoveryNavigationAllowed('坏地址', current, 'app://soforge/index.html')).toBe(false)
  })
})

describe('原生弹框形制（K-1 双保险／C-02／FE-06）', () => {
  function recorder(): { keys: string[]; t: (key: never) => string } {
    const keys: string[] = []
    return {
      keys,
      t: ((key: string) => {
        keys.push(key)
        return `<${key}>`
      }) as (key: never) => string,
    }
  }

  it('后备页弹框：钮 0 重新载入、钮 1 退出，且退出是取消项', () => {
    const { keys, t } = recorder()
    const dialog = buildFallbackDialog(t)
    expect(dialog.buttons).toEqual(['<dialog.fallback.retry>', '<dialog.fatal.quit>'])
    expect(dialog.defaultId).toBe(0)
    expect(dialog.cancelId).toBe(1)
    expect(dialog.type).toBe('warning')
    expect(dialog.noLink).toBe(true)
    expect(keys).toEqual([
      'dialog.fallback.retry',
      'dialog.fatal.quit',
      'dialog.fallback.title',
      'dialog.fallback.message',
      'dialog.fallback.detail',
    ])
  })

  it('无响应弹框：继续等待是默认项与取消项（不打断正常长卡顿）', () => {
    const { t } = recorder()
    const dialog = buildUnresponsiveDialog(t)
    expect(dialog.buttons).toEqual(['<dialog.unresponsive.wait>', '<dialog.unresponsive.reload>'])
    expect(dialog.defaultId).toBe(0)
    expect(dialog.cancelId).toBe(0)
  })

  it('致命弹框只给一条出口，不带异常正文（R-10）', () => {
    const { t } = recorder()
    const dialog = buildFatalErrorDialog(t)
    expect(dialog.buttons).toEqual(['<dialog.fatal.quit>'])
    expect(dialog.type).toBe('error')
    expect(JSON.stringify(dialog)).not.toMatch(/stack|at\s+\w+\s*\(/)
  })

  it('三语取词齐备且两枚出口文案互不相同', () => {
    for (const locale of NATIVE_LOCALES) {
      setAppLocale(locale)
      const fallback = buildFallbackDialog(tNative)
      const unresponsive = buildUnresponsiveDialog(tNative)
      const fatal = buildFatalErrorDialog(tNative)
      for (const value of [
        fallback.title,
        fallback.message,
        fallback.detail,
        ...fallback.buttons,
        unresponsive.title,
        ...unresponsive.buttons,
        fatal.title,
        ...fatal.buttons,
      ]) {
        expect(typeof value).toBe('string')
        expect(value.trim().length).toBeGreaterThan(1)
      }
      expect(fallback.buttons[0]).not.toBe(fallback.buttons[1])
      expect(unresponsive.buttons[0]).not.toBe(unresponsive.buttons[1])
    }
  })
})

describe('主进程未捕获异常的去重窗（R-11 防弹框风暴）', () => {
  const first = new Error('boom\n  at somewhere')
  it('同因窗内只弹一次，异因与超窗后放行', () => {
    expect(shouldShowFatalDialog(first, 1_000)).toBe(true)
    expect(shouldShowFatalDialog(first, 1_000 + FATAL_DIALOG_WINDOW_MS - 1)).toBe(false)
    expect(shouldShowFatalDialog(first, 1_000 + FATAL_DIALOG_WINDOW_MS)).toBe(true)
    expect(shouldShowFatalDialog(new Error('另一条'), 2_000)).toBe(true)
  })

  it('指纹只取首行，非 Error 也收敛', () => {
    expect(fatalDialogFingerprint(first)).toBe('Error:boom')
    expect(fatalDialogFingerprint('plain\n第二行')).toBe('plain')
    expect(fatalDialogFingerprint(undefined)).toBe('undefined')
  })
})

describe('后备页源件在场与形制（I-08 的静态面）', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const crashHtml = readFileSync(resolve(here, '../../../apps/desktop/src/renderer/crash.html'), 'utf8')

  it('产物文件名与源件路径同源', () => {
    expect(FALLBACK_PAGE_FILE).toBe('crash.html')
    expect(crashPagePath(join('out', 'renderer')).replace(/\\/g, '/')).toBe('out/renderer/crash.html')
  })

  it('零内联样式、逻辑走外链件（V-7／D-10 的 CSP 前提）', () => {
    expect(crashHtml).not.toMatch(/<style[\s>]/)
    expect(crashHtml).not.toMatch(/\sstyle="[^"]/)
    const scripts = crashHtml.match(/<script\b[^>]*>/g) ?? []
    expect(scripts).toEqual(['<script type="module" src="/src/crash.ts">'])
  })
})

describe('宿主 did-finish-load 的结算位装配锁（防「纯函数改了但没挂上」）', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const mainSrc = readFileSync(resolve(here, '../../src/main/index.ts'), 'utf8')
  const start = mainSrc.indexOf("on('did-finish-load'")
  const body = mainSrc.slice(start, mainSrc.indexOf("win.on('unresponsive'", start))

  it('自愈判定走 settleRecoveryAttempts，不再在落定处无条件清零额度', () => {
    expect(start).toBeGreaterThan(-1)
    expect(body.length).toBeGreaterThan(40)
    expect(body).toContain('settleRecoveryAttempts(win.id)')
    expect(body).not.toContain('resetFailureAttempts(win.id)')
  })

  it('未满窗时挂一次性复查定时器，且定时器随窗口销毁撤掉', () => {
    expect(body).toContain('renderer-unsettled')
    expect(body).toContain('settleTimer = setTimeout(')
    const closed = mainSrc.slice(mainSrc.indexOf("win.on('closed'", start))
    expect(closed).toContain('clearTimeout(settleTimer)')
  })
})

/**
 * 1115 `R-06`／`D-06`／`C-03` 的接线锁：`resolveCloseAction` 的第 5 枚入参、`markAppQuitting`
 * 与 `askFallback` 都是「纯函数侧全绿、调用侧漏挂就整面失效」的形状（`AGENTS.md` 的
 * 「包装器／透传类改动必须回查唯一生产调用点并配装配锁」在宿主侧的同条纪律）。
 * 三条都是**下限**断言：加出口不会红，撤接线一定红。
 */
describe('宿主关闭与后备页弹框的接线装配锁（防「判据改了但没挂上」）', () => {
  const here = dirname(fileURLToPath(import.meta.url))
  const mainSrc = readFileSync(resolve(here, '../../src/main/index.ts'), 'utf8')
  const traySrc = readFileSync(resolve(here, '../../src/main/tray.ts'), 'utf8')

  it('关闭策略真的收到 degraded 位：tray.ts 以 isDegraded() 作第 5 枚实参调用 resolveCloseAction', () => {
    const at = traySrc.indexOf('resolveCloseAction(')
    expect(at).toBeGreaterThan(-1)
    expect(traySrc.slice(at, at + 320)).toContain('isDegraded(),')
    expect(traySrc).toContain("import { isDegraded } from './renderer-recovery'")
  })

  it('退出位在 before-quit 里置位，退出收尾期的渲染进程消失不再翻后备页', () => {
    const at = mainSrc.indexOf("app.on('before-quit'")
    expect(at).toBeGreaterThan(-1)
    expect(mainSrc.slice(at, at + 1200)).toContain('markAppQuitting()')
  })

  it('后备页的每一条装载出口都调用 askFallback，原生弹框不靠调用方自觉', () => {
    expect(mainSrc).toContain('const askFallback = async ()')
    expect((mainSrc.match(/void askFallback\(\)/g) ?? []).length).toBeGreaterThanOrEqual(4)
  })
})
