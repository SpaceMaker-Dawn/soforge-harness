import type { Translator } from '@core'
import { prefsService } from './prefs'
import { platformService } from './platform'
import { createStore, useStore } from '../store'
import zhCNDesktop from '../../locales/zh-CN/desktop.json'
import zhCNWorkspace from '../../locales/zh-CN/workspace.json'
import enUSDesktop from '../../locales/en-US/desktop.json'
import enUSWorkspace from '../../locales/en-US/workspace.json'
import koKRDesktop from '../../locales/ko-KR/desktop.json'
import koKRWorkspace from '../../locales/ko-KR/workspace.json'

/**
 * 1118 · 语言适配面由六语收敛为三语（zh-CN / en-US / ko-KR），其余档位后续需要时再补。
 *
 * 协议侧 `AppLocale` 仍是六值闭集（`packages/harness-protocol/**` 不在本批射程），故这里
 * **不再取别名**，而是显式收窄成本表：`isDesktopLocale` 随之按三语判定，读回历史档位
 * （老存档里的 `ja-JP` / `de-DE` / `zh-TW`）会落回 `zh-CN`，而不是拿到一枚没有词条的档位。
 */
export const desktopLocales = ['zh-CN', 'en-US', 'ko-KR'] as const
export type DesktopLocale = (typeof desktopLocales)[number]

export interface DesktopLocaleOption {
  id: DesktopLocale
  label: string
}

export const desktopLocaleOptions: readonly DesktopLocaleOption[] = [
  { id: 'zh-CN', label: '简体中文' },
  { id: 'en-US', label: 'English' },
  { id: 'ko-KR', label: '한국어' },
]

export const desktopLocaleStorageKey = 'locale'

const htmlLang: Record<DesktopLocale, string> = {
  'zh-CN': 'zh-CN',
  'en-US': 'en',
  'ko-KR': 'ko',
}

type LocaleMessages = Record<string, unknown>

function buildLocaleMessages(
  workspace: Record<string, unknown>,
  desktop: Record<string, unknown>,
): LocaleMessages {
  // 工作台词条同时展开到根级，桌面壳词条覆盖同名根键
  return {
    ...workspace,
    ...desktop,
    workspace,
    desktop,
  }
}

const messages: Record<DesktopLocale, LocaleMessages> = {
  'zh-CN': buildLocaleMessages(zhCNWorkspace, zhCNDesktop),
  'en-US': buildLocaleMessages(enUSWorkspace, enUSDesktop),
  'ko-KR': buildLocaleMessages(koKRWorkspace, koKRDesktop),
}

export const localeStore = createStore<DesktopLocale>('zh-CN')

function lookup(source: unknown, path: string[]): unknown {
  let current: unknown = source
  for (const segment of path) {
    if (!current || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[segment]
  }
  return current
}

// vue-i18n 用 {'@'} / {'|'} / {'{'} 表示字面量，迁移后需还原
function unescapeLiteral(template: string): string {
  return template.replace(/\{'([^']*)'\}/g, '$1')
}

// 词条里的 `|` 是 vue-i18n 单复数分隔符，按当前语言的 PluralRules 取对应形式
function selectPlural(template: string, locale: DesktopLocale, count: number): string {
  if (!template.includes('|')) return template
  const protectedTemplate = template.replace(/\{'\|'\}/g, '\u0000')
  const forms = protectedTemplate.split('|').map((form) => form.trim())
  if (forms.length < 2) return template
  let index = count === 1 ? 0 : 1
  try {
    const rule = new Intl.PluralRules(htmlLang[locale] ?? locale)
    const categories = rule.resolvedOptions().pluralCategories
    const selected = categories.indexOf(rule.select(count))
    if (selected >= 0) index = selected
  } catch {
    // 环境不支持 Intl.PluralRules 时退回单复数二分
  }
  const picked = forms[Math.min(index, forms.length - 1)] ?? forms[0]
  return picked.replace(/\u0000/g, '|')
}

function pluralCount(params?: Record<string, unknown> | number): number | null {
  if (typeof params === 'number') return params
  if (!params) return null
  const raw = typeof params.count === 'number' ? params.count : params.n
  return typeof raw === 'number' ? raw : null
}

function interpolate(template: string, params?: Record<string, unknown> | number): string {
  const count = pluralCount(params)
  const selected =
    count === null ? template : selectPlural(template, localeStore.get(), count)
  const source = unescapeLiteral(selected)
  if (typeof params === 'number') {
    return source
      .replace(/\{count\}/g, String(params))
      .replace(/\{n\}/g, String(params))
  }
  if (!params) return source
  return source.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] === undefined ? match : String(params[name]),
  )
}

/** 与 vue-i18n 的查找口径对齐：先根级，再 workspace 命名空间，最后回退 zh-CN */
export function translate(
  key: string,
  countOrNamed?: number | Record<string, unknown>,
  named?: Record<string, unknown>,
): string {
  const locale = localeStore.get()
  const path = key.split('.')
  const candidates = [messages[locale], messages['zh-CN']]
  for (const source of candidates) {
    let value = lookup(source, path)
    if (value === undefined) value = lookup(source.workspace, path)
    if (value === undefined) value = lookup(source.desktop, path)
    if (typeof value === 'string') {
      return interpolate(value, typeof countOrNamed === 'number' ? (named ?? countOrNamed) : countOrNamed)
    }
  }
  return key
}

/** 刻意不走协议的 `isAppLocale`（那份闭集仍认六值）：否则历史存档档位会被判合法却取不到词条 */
export function isDesktopLocale(value: string | null | undefined): value is DesktopLocale {
  return typeof value === 'string' && (desktopLocales as readonly string[]).includes(value)
}

export function readDesktopLocale(): DesktopLocale {
  const value = prefsService.readLocale()
  return isDesktopLocale(value) ? value : 'zh-CN'
}

export function applyDesktopLocale(locale: DesktopLocale): void {
  localeStore.set(locale)
  document.documentElement.lang = htmlLang[locale]
  platformService.setLocale(locale)
  prefsService.writeLocale(locale)
}

export function useLocale(): DesktopLocale {
  return useStore(localeStore)
}

/** 根服务：当前语言、切换与词条 */
export class I18nService implements Translator {
  readonly options = desktopLocaleOptions

  locale(): string {
    return localeStore.get()
  }

  t(key: string, params?: Record<string, unknown>): string {
    return translate(key, params)
  }

  setLocale(locale: DesktopLocale): void {
    applyDesktopLocale(locale)
  }

  readLocale(): DesktopLocale {
    return readDesktopLocale()
  }
}

export const i18nService = new I18nService()