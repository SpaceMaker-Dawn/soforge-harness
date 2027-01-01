import { createRoot } from 'react-dom/client'
import { LocaleProvider, ThemeProvider } from 'soforge-design'
import { setMediaBase } from '@core/api/media'
import { App } from './App'
import { applyDesktopLocale, readDesktopLocale, translate } from './i18n'
import { initFontSize } from './services/font-size'
import { initUiFontSize } from './services/ui-scale'
import { initApi } from './services/auth'
import { initTheme, themeModeOf, useThemeStyle } from './services/theme'
import {
  SF_THEME_DEFINITIONS,
  assertThemeSurface,
  soThemeNameOf,
} from './runtime/services/theme-definitions'
import { useSoforgeLocale } from './runtime/services/soforge-locale'
import { pluginService } from './runtime'
import { installGlobalErrorSurface, reportFailure } from './runtime/services/error-surface'
import { RootErrorBoundary } from './components/SkeletonBoundary'
import './styles/theme.css'
import './styles/website.css'
import './styles/ui-kit.css'
import './styles/workspace.css'
import './styles/desktop.css'
import 'soforge-design/styles.css'
// `I-18` 包缺陷补丁表：必须排在包样式之后（`E-01` 上游补齐后整文件删除）
import './styles/soforge-patch.css'

// 1115 `R-09`：挂载前的模块级副作用逐个包裹——任一步抛错只记一条，仍然往下走到 render，
// 让根边界能画出可关窗的外壳；此前任一步抛错就整页空白（`main.tsx` 从没被任何边界包过）。
function runBootStep(name: string, step: () => void): void {
  try {
    step()
  } catch (error) {
    console.error(`[1115] boot-step-failed ${name}`, error)
    reportFailure({ category: 'async', error, dedupKey: `boot:${name}` })
  }
}

runBootStep('theme', () => initTheme())
// `Q-03` 未注册皮肤名在包侧是静默回落，只在开发期把它变成可见失败
if (import.meta.env.DEV) runBootStep('theme-surface', () => assertThemeSurface())
runBootStep('locale', () => applyDesktopLocale(readDesktopLocale()))
runBootStep('ui-font-size', () => initUiFontSize())
runBootStep('font-size', () => initFontSize())
runBootStep('api', () => initApi())
// 统一配置媒体基址（preload 注入；空串=同源，dev 走 Vite 代理分流）
runBootStep('media-base', () => setMediaBase(window.sfConfig?.backend.mediaBase ?? ''))
runBootStep('plugins', () => void pluginService.init())
runBootStep('error-surface', () => installGlobalErrorSurface())

function DesktopRoot() {
  const style = useThemeStyle()
  // `I-28`/`E-04`：包自绘文案跟随 app 档位（订阅 localeStore，切语言即换，非 mount 取一次）
  const soLocale = useSoforgeLocale()
  return (
    <ThemeProvider
      theme={soThemeNameOf(style)}
      themes={SF_THEME_DEFINITIONS}
      mode={themeModeOf(style)}
      // 键名由 app 侧钉着，不是「包会写它」：`theme.js` 在受控挂载（`theme` + `mode` 都给值）下
      // 首行早退，这把键与它的 `-mode` 变体永不写入；app 自有存储是 `theme-style` / `theme-mode`
      // （见 `runtime/services/theme.ts`）。删掉本参数只会让包改用自己的缺省旧品牌键，
      // 而 `tests/renderer/soforge-theme-dom.test.tsx` 的 D-04 腿正以这把键名断言「不产生写入」。
      storageKey="sf-desktop-theme"
    >
      <LocaleProvider locale={soLocale}>
        <App />
      </LocaleProvider>
    </ThemeProvider>
  )
}

const container = document.getElementById('app')
if (!container) {
  // 缺挂载节点时不留白页：直接写一段带关窗说明的静态兜底，并照常记录失败。
  // 走 DOM API 而非 innerHTML：文案来自词条面，不给任何字符串开 HTML 解析的口子。
  reportFailure({ category: 'async', error: new Error('missing-mount-node'), dedupKey: 'boot:mount-node' })
  const notice = document.createElement('p')
  notice.className = 'boot-failure'
  notice.setAttribute('role', 'alert')
  notice.textContent = translate('errorSurface.bootFailure')
  document.body?.appendChild(notice)
} else {
  // 1115 `R-09`：根边界在最外层，provider 或 `AppLayout` 自身抛错仍有自包含外壳与三枚控件
  createRoot(container).render(
    <RootErrorBoundary>
      <DesktopRoot />
    </RootErrorBoundary>,
  )
}