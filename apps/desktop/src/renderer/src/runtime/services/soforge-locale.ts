import { enUS, zhCN, type SoLocale } from 'soforge-design'
import { useLocale as useDesktopLocale, type DesktopLocale } from './i18n'

/**
 * 1104 · soforge-design 文案档位桥（`I-28` / `E-04` 的第二轮落点）。
 *
 * 包内置只有两档 strings 表（`dist/locale.js` 现读：`const zhCN` 与 `const enUS` 各 63 键、
 * 键集逐字相同），且 `useLocale()` 在 `LocaleProvider` 之外**回落 `zhCN`**（`locale.d.ts` 原文
 * 「Falls back to the built-in Simplified Chinese set outside a `LocaleProvider`」）。app 未挂
 * provider 时六档界面里包自绘文字（关闭件无障碍名、空态、清空钮）整片中文。
 *
 * 本模块只做「app 语言档位 → 包 locale 对象」的**闭集映射**，不新增状态机制：
 * - 键集就是 `desktopLocaleOptions` 的六枚实名（`Record<DesktopLocale, SoLocale>` 让漏档在
 *   `npm run typecheck` 就红）；**没有 default 分支**，未知档位取不到值而不是静默兜中文。
 * - `zh-TW` / `ja-JP` / `ko-KR` / `de-DE` 本批**不补表**，按裁定显式落中文档，回收条件是
 *   包侧补语言档位或提供 `onMissingLocale` 探针 —— 见 1104 `E-04`（`defineLocale` 以
 *   `{...zhCN, …}` 合并，自定义档漏键仍露中文，补表不能只补一半）。
 * - `LocaleProvider` 吃的是**整枚 `SoLocale`（`{ locale, strings }`）**，不是键名查表：导出的
 *   `zhCN` / `enUS` 是 `SoLocaleStrings`，故这里自己裹一层。走字面量而非 `defineLocale`，
 *   后者会把传入表并入 `zhCN` 基座，掩盖「这档到底有没有表」这件事。
 */

/** 中文档：`zh-CN` 原样，其余四档显式回落到这里（`E-04` 未补表）。 */
const SF_LOCALE_ZH: SoLocale = { locale: 'zh-CN', strings: zhCN }
/** 英文档：包内置 `enUS` 63 键齐备，无需 `defineLocale` 补基座。 */
const SF_LOCALE_EN: SoLocale = { locale: 'en-US', strings: enUS }

export const SF_LOCALE_BY_DESKTOP: Readonly<Record<DesktopLocale, SoLocale>> = {
  'zh-CN': SF_LOCALE_ZH,
  // 未补表：显式落中文档，不是 default 兜的（1104 `E-04`）
  'zh-TW': SF_LOCALE_ZH,
  'en-US': SF_LOCALE_EN,
  // 未补表：显式落中文档，不是 default 兜的（1104 `E-04`）
  'ja-JP': SF_LOCALE_ZH,
  // 未补表：显式落中文档，不是 default 兜的（1104 `E-04`）
  'ko-KR': SF_LOCALE_ZH,
  // 未补表：显式落中文档，不是 default 兜的（1104 `E-04`）
  'de-DE': SF_LOCALE_ZH,
}

/** 档位取包 locale 对象：闭集查表，无兜底分支。 */
export function soforgeLocaleOf(locale: DesktopLocale): SoLocale {
  return SF_LOCALE_BY_DESKTOP[locale]
}

/**
 * 订阅 app 当前语言档位（复用 `runtime/services/i18n.ts` 的 `localeStore`，切语言即重渲染，
 * 不是 mount 时取一次）。`main.tsx` 把它交给 `LocaleProvider`。
 */
export function useSoforgeLocale(): SoLocale {
  return soforgeLocaleOf(useDesktopLocale())
}
