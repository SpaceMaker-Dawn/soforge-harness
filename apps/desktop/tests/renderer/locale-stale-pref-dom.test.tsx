import { afterEach, describe, expect, test } from 'vitest'
import { LOCALE_KEY } from '@/runtime/services/prefs'
import {
  applyDesktopLocale,
  desktopLocales,
  isDesktopLocale,
  localeStore,
  readDesktopLocale,
} from '@/runtime/services/i18n'

/**
 * 1118 · 老存档越界档的归一与当轮写回（`R-03`／`AC-04`／`AC-05` 的机检臂）。
 *
 * 本批把渲染层档位集由六语窄化为三语，于是**曾经合法的历史串**（`zh-TW`／`ja-JP`／`de-DE`）
 * 变成越界值：既有用例只在 `prefs-persistence.test.ts` 里往返合法串，没有任何锁钉住
 * 「越界 → `zh-CN`」与「第一轮即写回」这两条，故本件补一枚最小机检。
 *
 * 走的是真实链路而非替身：`desktopStorage` 在 jsdom 下就是 `localStorage`，
 * `platformService.setLocale` 在无桥时按既有短路静默跳过（`platform.ts` 的 `if (!this.available) return`），
 * 所以这里只注入存储面，断言仍落在 `readDesktopLocale`／`applyDesktopLocale` 本体。
 *
 * 覆盖面边界：本件只证代码层的归一与写回时序，**不换算成真机首帧无空词条帧**（`AC-04` 的
 * 「无空词条帧、无抛错」与两轮启动的串值仍属真机臂）。
 */

const RETIRED = ['zh-TW', 'ja-JP', 'de-DE']
const LANG_BY_LOCALE: Record<string, string> = {
  'zh-CN': 'zh-CN',
  'en-US': 'en',
  'ko-KR': 'ko',
}

afterEach(() => {
  localStorage.removeItem(LOCALE_KEY)
  localeStore.set('zh-CN')
  document.documentElement.lang = 'zh-CN'
})

describe('1118 历史档位串的处理（越界归一 + 当轮写回）', () => {
  test('① 退场三档与未知串都不被判定为合法档位', () => {
    for (const value of [...RETIRED, 'fr-FR', '', 'zh-Hant-TW']) {
      expect(isDesktopLocale(value), `${value} 仍被判定为合法档位`).toBe(false)
    }
    expect(isDesktopLocale(null)).toBe(false)
    expect(isDesktopLocale(undefined)).toBe(false)
    // 正对照：保留集逐字合法，否则「全部 false」这种实现也能骗过上面的断言
    for (const value of desktopLocales) expect(isDesktopLocale(value), `${value} 被判非法`).toBe(true)
  })

  test('② 越界串读回即归一到 zh-CN（不返回没有词条的档位）', () => {
    for (const value of [...RETIRED, 'fr-FR']) {
      localStorage.setItem(LOCALE_KEY, value)
      expect(readDesktopLocale(), `存储为 ${value} 时未归一`).toBe('zh-CN')
    }
    localStorage.removeItem(LOCALE_KEY)
    expect(readDesktopLocale(), '无存储值时应落 zh-CN').toBe('zh-CN')
  })

  test('③ 启动链第一轮就把越界串写回为归一后的档位', () => {
    localStorage.setItem(LOCALE_KEY, 'ja-JP')
    applyDesktopLocale(readDesktopLocale())
    expect(localStorage.getItem(LOCALE_KEY), '当轮未写回，脏串会在下一轮再现').toBe('zh-CN')
    expect(localeStore.get()).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    // 第二轮复算：重启后取到的仍是归一值，不再依赖越界分支
    expect(readDesktopLocale()).toBe('zh-CN')
  })

  test('④ 保留三档逐字往返，且 html lang 按映射下发', () => {
    for (const value of desktopLocales) {
      localStorage.setItem(LOCALE_KEY, value)
      expect(readDesktopLocale(), `${value} 被误归一`).toBe(value)
      applyDesktopLocale(value)
      expect(localStorage.getItem(LOCALE_KEY), `${value} 写回被改写`).toBe(value)
      expect(document.documentElement.lang, `${value} 的 lang 映射不符`).toBe(LANG_BY_LOCALE[value])
    }
  })
})
