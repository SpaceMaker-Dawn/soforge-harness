import * as jestDomMatchers from '@testing-library/jest-dom/matchers'
import { expect } from 'vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// 1141：显式 extend 到本文件导入的 vitest expect 上，不依赖 `@testing-library/jest-dom/vitest`
// 内部对 vitest 的二次解析——在部分 worker/项目组合下两边会拿到不同的 expect 实例，
// 表现为整批 dom 测试报 `Invalid Chai property: toBeInTheDocument`。
expect.extend(jestDomMatchers)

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
