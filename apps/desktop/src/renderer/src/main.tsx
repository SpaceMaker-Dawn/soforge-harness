import { createRoot } from 'react-dom/client'
import { ThemeProvider } from 'soforge-design'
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
  return (
    <ThemeProvider
      theme={soThemeNameOf(style)}
      themes={SF_THEME_DEFINITIONS}
      mode={themeModeOf(style)}
      storageKey="sf-desktop-theme"
    >
      <App />
    </ThemeProvider>
  )
}

const container = document.getElementById('app')
if (!container) throw new Error('缺少 #app 挂载节点')
createRoot(container).render(<DesktopRoot />)