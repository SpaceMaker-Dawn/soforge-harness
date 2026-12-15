import { createRoot } from 'react-dom/client'
import { LocaleProvider, ThemeProvider } from 'soforge-design'
import { setMediaBase } from '@core/api/media'
import { App } from './App'
import { applyDesktopLocale, readDesktopLocale } from './i18n'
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
import './styles/theme.css'
import './styles/website.css'
import './styles/ui-kit.css'
import './styles/workspace.css'
import './styles/desktop.css'
import 'soforge-design/styles.css'
// `I-18` 包缺陷补丁表：必须排在包样式之后（`E-01` 上游补齐后整文件删除）
import './styles/soforge-patch.css'

initTheme()
// `Q-03` 未注册皮肤名在包侧是静默回落，只在开发期把它变成可见失败
if (import.meta.env.DEV) assertThemeSurface()
applyDesktopLocale(readDesktopLocale())
initUiFontSize()
initFontSize()
initApi()
// 统一配置媒体基址（preload 注入；空串=同源，dev 走 Vite 代理分流）
setMediaBase(window.sfConfig?.backend.mediaBase ?? '')
void pluginService.init()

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
if (!container) throw new Error('缺少 #app 挂载节点')
createRoot(container).render(<DesktopRoot />)