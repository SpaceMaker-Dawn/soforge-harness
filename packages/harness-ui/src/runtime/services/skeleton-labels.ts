/**
 * 1118 语言收敛：回退面与主界面同集，只留三语。刻意**不** import `./i18n` 的类型
 * （本文件的存在理由就是零运行时模块图），一致性由 `tests/renderer/skeleton-survivability.test.tsx`
 * 里「键集 == `locales/` 目录名」的锁复算。
 */
type SkeletonLocale = 'zh-CN' | 'en-US' | 'ko-KR'

/**
 * 1115 `R-03`／`R-09`：骨架回退面（裸壳控件行、根边界外壳）的一级文案。
 *
 * 这些句子刻意**不**走 `desktop.json`：边界回退件最怕的是自己再抛一次（方案评估 V-2／D-02），
 * 而词条面有两处会把它带回故障半径里——`LocaleProvider`／`ThemeProvider` 可能是炸点本身，
 * `runtime/services/i18n.ts` 又在模块图里静态 import 三语共六份词条 JSON 的 barrel（任一份解析失败
 * 就让回退件在 import 阶段崩）。所以本文件只保留 `import type`（构建期擦除，零运行时依赖），
 * 并且只放「关得掉窗口」必需的四个短标签与后备页那九条句子。
 *
 * 受控例外登记（实施方案 §4.3／U-3）：本表是词条的第二份拷贝。它的覆盖面由两枚锁钉住——
 * `tests/renderer/skeleton-survivability.test.tsx` 断言「键集 == `locales/` 三个目录名」
 * （`SKELETON_LABELS` 与 `CRASH_TEXTS` 各一枚），以及「回退件 import 面不含
 * `@/i18n`／`@/ui`／`soforge-design`」。其余文案一律走三语词条。
 */
export interface SkeletonLabels {
  minimize: string
  maximize: string
  restore: string
  close: string
}

export const SKELETON_LABELS: Record<SkeletonLocale, SkeletonLabels> = {
  'zh-CN': { minimize: '最小化', maximize: '最大化', restore: '还原', close: '关闭' },
  'en-US': { minimize: 'Minimize', maximize: 'Maximize', restore: 'Restore', close: 'Close' },
  'ko-KR': { minimize: '최소화', maximize: '최대화', restore: '복원', close: '닫기' },
}

/**
 * 1115 `R-05`／Q-01（A 档：后备页文案三语齐备）：静态后备页的内置文案。
 *
 * 与上面四枚短标签同属「第二份拷贝」的受控例外：`crash.html` 是渲染进程整体崩溃后的
 * 最后一层，它不能 `import` 词条 barrel（`runtime/services/i18n.ts` 静态引三语共六份词条 JSON，
 * 任一份解析失败就让后备页在 import 阶段一起崩——方案评估 V-2／前端对接 T-07）。
 * 措辞、术语与三语 `desktop.json` 的 `errorSurface.*` 对齐（同一批人读同一套词）。
 */
export interface CrashTexts {
  crumb: string
  title: string
  detail: string
  hint: string
  reason: string
  retry: string
  quit: string
  noBridge: string
  failed: string
}

export const CRASH_TEXTS: Record<SkeletonLocale, CrashTexts> = {
  'zh-CN': {
    crumb: '界面保护',
    title: '界面已停止工作',
    detail: '渲染界面已经崩溃，应用已切到静态后备页。顶部标题栏与三枚窗口控件仍然可用。',
    hint: '重新载入只恢复界面，不会重启后台内核，在途任务也不会因此恢复。',
    reason: '技术原因：{reason}',
    retry: '重新载入界面',
    quit: '退出应用',
    noBridge: '后备页没能拿到窗口桥，请用系统方式结束应用进程。',
    failed: '窗口控件调用失败：{detail}',
  },
  'en-US': {
    crumb: 'Interface fallback',
    title: 'The interface stopped working',
    detail: 'The renderer crashed and the app switched to a static fallback page. The title bar and the three window controls still work.',
    hint: 'Reloading only restores the interface; it does not restart the background core, and in-flight tasks are not resumed.',
    reason: 'Technical reason: {reason}',
    retry: 'Reload interface',
    quit: 'Quit app',
    noBridge: 'The fallback page could not reach the window bridge. End the app process from your system.',
    failed: 'Window control call failed: {detail}',
  },
  'ko-KR': {
    crumb: '인터페이스 보호',
    title: '인터페이스가 작동을 멈췄습니다',
    detail: '렌더러가 충돌하여 앱이 정적 대체 페이지로 전환했습니다. 제목 표시줄과 세 개의 창 제어 버튼은 계속 사용할 수 있습니다.',
    hint: '다시 불러오기는 인터페이스만 복원하며 백엔드 커널을 다시 시작하지 않습니다. 진행 중이던 작업도 재개되지 않습니다.',
    reason: '기술적 원인: {reason}',
    retry: '화면 다시 불러오기',
    quit: '앱 종료',
    noBridge: '대체 페이지가 창 브리지를 가져오지 못했습니다. 시스템 방법으로 앱 프로세스를 종료하세요.',
    failed: '창 제어 호출에 실패했습니다: {detail}',
  },
}

export const SKELETON_LOCALE_FALLBACK: SkeletonLocale = 'zh-CN'

/**
 * 与 `runtime/services/prefs.ts` 的 `LOCALE_KEY` 同字面（该常量由它 export，但取它会经
 * `@core` 的 barrel 把回退件的模块图扩大）；一致性由骨架存续用例的锁断言复算，不靠注释自觉。
 */
const PERSISTED_LOCALE_KEY = 'locale'

/**
 * 回退面的语言取值。
 * 直接读持久化档位而不是 `readDesktopLocale()`，回落 `zh-CN` 而非抛出——本函数在根边界的
 * 渲染路径上被调用，它自己抛错就没有外壳了。
 */
export function skeletonLocale(): SkeletonLocale {
  try {
    if (typeof localStorage === 'undefined') return SKELETON_LOCALE_FALLBACK
    const raw = localStorage.getItem(PERSISTED_LOCALE_KEY)
    if (raw === null) return SKELETON_LOCALE_FALLBACK
    // 与 local-storage adapter 同口径：字符串按原样落盘，能 parse 出来的按 JSON 取
    let value: unknown = raw
    try {
      value = JSON.parse(raw)
    } catch {
      value = raw
    }
    const candidate = typeof value === 'string' ? value : raw
    return Object.prototype.hasOwnProperty.call(SKELETON_LABELS, candidate)
      ? (candidate as SkeletonLocale)
      : SKELETON_LOCALE_FALLBACK
  } catch {
    return SKELETON_LOCALE_FALLBACK
  }
}

export function skeletonLabelsOf(locale: SkeletonLocale = skeletonLocale()): SkeletonLabels {
  return SKELETON_LABELS[locale] ?? SKELETON_LABELS[SKELETON_LOCALE_FALLBACK]
}

export function crashTextsOf(locale: SkeletonLocale = skeletonLocale()): CrashTexts {
  return CRASH_TEXTS[locale] ?? CRASH_TEXTS[SKELETON_LOCALE_FALLBACK]
}
