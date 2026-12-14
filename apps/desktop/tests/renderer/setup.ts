import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// 1104 后由 app 自有 setup 承担（原仓内 `ui/react-ui` 的 setup 已随整包删除）：
// 清理 DOM 与设备上的主题/偏好残留。
afterEach(() => {
  if (typeof document !== 'undefined') {
    cleanup()
    document.documentElement.removeAttribute('data-theme-style')
    document.documentElement.removeAttribute('data-theme-mode')
    document.documentElement.removeAttribute('data-so-theme')
    document.documentElement.removeAttribute('color-scheme')
  }
  if (typeof localStorage !== 'undefined') localStorage.clear()
})
