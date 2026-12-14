import { act, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { enUS, LocaleProvider, SoModal, zhCN, type SoLocale } from 'soforge-design'
import { afterEach, describe, expect, test } from 'vitest'
import { desktopLocaleOptions, localeStore, type DesktopLocale } from '@/runtime/services/i18n'
import {
  SF_LOCALE_BY_DESKTOP,
  soforgeLocaleOf,
  useSoforgeLocale,
} from '@/runtime/services/soforge-locale'

/**
 * 1104 第三轮 · 挂 `LocaleProvider`（用户裁定：先拿包内置两档）。
 *
 * 包侧事实（`dist/locale.js` / `dist/locale.d.ts` 直读，与本用例同源）：内置只有 `zhCN` / `enUS`
 * 两档 strings 表（各 63 键、键集逐字相同）；`useLocale()` 在 provider 之外**回落 `zhCN`**；
 * `LocaleProvider` 吃整枚 `SoLocale`（`{ locale, strings }`），不是键名查表。
 *
 * 判定对象：
 * ① 无 provider 的前提锁：包自绘件在 provider 之外就是中文（本批之前的现状，含 `en-US` 界面）；
 * ② `zh-CN` 档：关闭件无障碍名 == `zhCN.closeModal` 的**实字面**；
 * ③ `en-US` 档：== `enUS.closeModal` 的实字面（不硬编码英文串）；
 * ④ 六档映射闭集：键集恰等于 `desktopLocaleOptions` 的六枚实名；`ja-JP` / `ko-KR` / `de-DE` /
 *    `zh-TW` 落中文是**表内显式条目**（用未知档位取不到值来排除 default 兜底）；
 * ⑤ 跟随性：走 app 真实订阅（`localeStore` → `useSoforgeLocale()`），切档位后包自绘文字跟着换，
 *    不是 mount 时取一次；
 * ⑥ 挂载面：`main.tsx` 里 `LocaleProvider` 在 `ThemeProvider` 内层、且吃 `useSoforgeLocale()` 的结果。
 *
 * 覆盖面边界：本文件只证包 locale 面（自绘件无障碍名/文案），app 六语词条由既有
 * `runtime/services/i18n.ts` 的测试负责；真机上六档切换的可见效果归验收棒。
 */

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/renderer/src')
const MAIN_TSX = readFileSync(resolve(SRC, 'main.tsx'), 'utf8')

function ModalProbe({ locale }: { locale?: SoLocale }) {
  return (
    <LocaleProvider locale={locale}>
      <SoModal open title="标题">
        内容
      </SoModal>
    </LocaleProvider>
  )
}

/** ⑤ 用真实订阅面：组件只调 app 的 `useSoforgeLocale()`，档位由 `localeStore` 驱动。 */
function LocaleBridgeProbe() {
  return (
    <LocaleProvider locale={useSoforgeLocale()}>
      <SoModal open title="标题">
        内容
      </SoModal>
    </LocaleProvider>
  )
}

afterEach(() => {
  localeStore.set('zh-CN')
})

describe('soforge-design 文案档位桥（1104 I-28 / E-04）', () => {
  test('① 前提锁：provider 之外包自绘件恒中文（本批之前的现状）', () => {
    render(<SoModal open title="标题">内容</SoModal>)
    expect(screen.getByLabelText(zhCN.closeModal)).toBeInTheDocument()
    expect(screen.queryByLabelText(enUS.closeModal)).toBeNull()
  })

  test('② zh-CN 档：关闭件无障碍名取 zhCN 实字面', () => {
    render(<ModalProbe locale={soforgeLocaleOf('zh-CN')} />)
    expect(screen.getByLabelText(zhCN.closeModal)).toBeInTheDocument()
    expect(screen.queryByLabelText(enUS.closeModal)).toBeNull()
  })

  test('③ en-US 档：同一件转英文', () => {
    render(<ModalProbe locale={soforgeLocaleOf('en-US')} />)
    expect(screen.getByLabelText(enUS.closeModal)).toBeInTheDocument()
    expect(screen.queryByLabelText(zhCN.closeModal)).toBeNull()
  })

  test('④ 六档映射闭集：全部有归属，未补表四档是表内显式落中文', () => {
    const ids = desktopLocaleOptions.map((option) => option.id)
    expect(ids).toEqual(['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'])
    expect(Object.keys(SF_LOCALE_BY_DESKTOP).sort()).toEqual([...ids].sort())
    for (const id of ids) {
      expect(soforgeLocaleOf(id), `${id} 档取不到包 locale 对象`).toBeDefined()
      expect(soforgeLocaleOf(id).strings, `${id} 档缺 strings 表`).toBeTruthy()
    }
    // 显式回落（`E-04` 本批不补表）：这四档的表体必须就是包内置 zhCN 对象本身
    for (const id of ['zh-CN', 'zh-TW', 'ja-JP', 'ko-KR', 'de-DE'] as DesktopLocale[]) {
      expect(soforgeLocaleOf(id).strings, `${id} 档不再是显式中文回落`).toBe(zhCN)
    }
    expect(soforgeLocaleOf('en-US').strings).toBe(enUS)
    // 排除 default 兜底：映射是闭集，未知 app 档位取不到值（若实现写了 default，这里就有值）
    expect(SF_LOCALE_BY_DESKTOP['fr-FR' as DesktopLocale]).toBeUndefined()
  })

  test('⑤ 跟随性：切档位后包自绘文字跟着换（非 mount 取一次）', () => {
    localeStore.set('zh-CN')
    render(<LocaleBridgeProbe />)
    expect(screen.getByLabelText(zhCN.closeModal)).toBeInTheDocument()

    act(() => localeStore.set('en-US'))
    expect(screen.queryByLabelText(zhCN.closeModal), '切到 en-US 后包自绘文字未跟随').toBeNull()
    expect(screen.getByLabelText(enUS.closeModal)).toBeInTheDocument()

    act(() => localeStore.set('ja-JP'))
    expect(screen.getByLabelText(zhCN.closeModal), 'ja-JP 应显式落中文（E-04 未补表）').toBeInTheDocument()
  })

  test('⑥ 挂载面：LocaleProvider 在 ThemeProvider 内层且吃 useSoforgeLocale()', () => {
    expect(MAIN_TSX).toMatch(/const soLocale = useSoforgeLocale\(\)/)
    const theme = MAIN_TSX.indexOf('<ThemeProvider')
    const locale = MAIN_TSX.indexOf('<LocaleProvider locale={soLocale}>')
    const themeClose = MAIN_TSX.indexOf('</ThemeProvider>')
    expect(theme, 'main.tsx 未挂 ThemeProvider').toBeGreaterThanOrEqual(0)
    expect(locale, 'main.tsx 未挂 LocaleProvider（或形制变了）').toBeGreaterThan(theme)
    expect(locale, 'LocaleProvider 必须在 ThemeProvider 内层').toBeLessThan(themeClose)
    expect(MAIN_TSX.indexOf('<App />'), 'App 必须在 LocaleProvider 内层').toBeGreaterThan(locale)
  })
})
