import { render } from '@testing-library/react'
import { ThemeProvider } from 'soforge-design'
import type { SoTheme, SoThemeDefinition } from 'soforge-design'
import { beforeEach, describe, expect, test } from 'vitest'
import { setTheme, themeModeOf, themeStyles, useThemeStyle } from '@/services/theme'
import {
  SF_REGISTERED_THEME_NAMES,
  SF_THEME_BY_STYLE,
  SF_THEME_DEFINITIONS,
  SF_THEME_PREFIX,
  assertThemeSurface,
  resetThemeSurfaceGuard,
  soThemeNameOf,
} from '@/runtime/services/theme-definitions'
import type { ThemeStyle } from '@/services/theme'

/**
 * 1104 · soforge-design 主题注册面（`D-02` / `D-03` / `Q-03`）的运行时契约。
 *
 * 判定对象（静态判定不算过——包侧「未注册名静默回落」正是只有运行时才暴露的形制）：
 * ① 注册名带 `sf-` 前缀、`extends` 落回短名，故包写进 `data-theme-style` 的仍是 app 五张样式表
 *    现有的 `[data-theme-style='ironcore'|'nexus'|'daylight']` 挂点值（`I-03`）；
 * ② 钉回令牌确实以**行内样式**落在 `:root`（`resolveThemeVars` 只写 `tokens`），
 *    值等于迁出前的签样值，皮肤不回退到包内置值（`D-03` 判据）；
 * ③ app 仍是存储的唯一所有者：`localStorage['theme-style']` 继续存短名（`D-04` 不抬版本），
 *    受控挂载下 provider 不写自己的 `storageKey`；
 * ④ `Q-03` 的开发期守卫对现表通过，且是一次性的（重复调用不再判定）。
 */

describe('soforge-design 主题注册面（1104 D-02/D-03/Q-03）', () => {
  beforeEach(() => {
    resetThemeSurfaceGuard()
  })

  test('注册表三枚齐备：名带前缀、extends 是短名、mode 与 themeModeOf 同值', () => {
    const ids = themeStyles.map((style) => style.id)
    expect(SF_THEME_DEFINITIONS.map((definition) => definition.name)).toEqual(
      ids.map((id) => `${SF_THEME_PREFIX}${id}`),
    )
    expect(SF_REGISTERED_THEME_NAMES).toEqual(ids.map((id) => soThemeNameOf(id)))
    expect([...SF_THEME_BY_STYLE.keys()].sort()).toEqual([...ids].sort())
    for (const definition of SF_THEME_DEFINITIONS) {
      expect(definition.name.startsWith(SF_THEME_PREFIX)).toBe(true)
      // `extends` 必须是短名：包把它写进 `data-theme-style`，app 的挂点全靠这一致
      expect(ids).toContain(definition.extends)
      expect(definition.mode).toBe(themeModeOf(definition.extends as ThemeStyle))
    }
  })

  test('D-03 令牌钉回：每枚签样令牌以行内样式落在 :root，值等于迁出前签样', () => {
    for (const style of themeStyles.map((item) => item.id)) {
      const definition = SF_THEME_DEFINITIONS.find((item) => item.extends === style)
      const pins = Object.entries(definition?.tokens ?? {})
      expect(pins.length, `${style} 无签样令牌表`).toBeGreaterThan(0)
      const view = render(
        <ThemeProvider theme={soThemeNameOf(style)} themes={SF_THEME_DEFINITIONS} mode={themeModeOf(style)}>
          <span />
        </ThemeProvider>,
      )
      const root = document.documentElement
      for (const [name, value] of pins) {
        expect(root.style.getPropertyValue(name), `${style} 的 ${name} 未落行内`).toBe(value)
      }
      view.unmount()
    }
  })

  test('I-03 属性握手：data-so-theme 是注册名、data-theme-style 是短名、mode 随皮肤', () => {
    const view = render(
      <ThemeProvider theme={soThemeNameOf('nexus')} themes={SF_THEME_DEFINITIONS} mode={themeModeOf('nexus')}>
        <span />
      </ThemeProvider>,
    )
    const root = document.documentElement
    expect(root.getAttribute('data-so-theme')).toBe('sf-nexus')
    expect(root.getAttribute('data-theme-style')).toBe('nexus')
    expect(root.getAttribute('data-theme-mode')).toBe('dark')
    view.unmount()

    // daylight 在包侧被强制 light（`theme.js` 的 resolvedMode），app 的 defaultMode 与之一致
    const light = render(
      <ThemeProvider
        theme={soThemeNameOf('daylight')}
        themes={SF_THEME_DEFINITIONS}
        mode={themeModeOf('daylight')}
      >
        <span />
      </ThemeProvider>,
    )
    expect(document.documentElement.getAttribute('data-theme-style')).toBe('daylight')
    expect(document.documentElement.getAttribute('data-theme-mode')).toBe('light')
    light.unmount()
  })

  test('D-04 旧值映射在读取处完成：存储仍写短名，受控 provider 不写自己的键', () => {
    setTheme('nexus')
    expect(localStorage.getItem('theme-style')).toBe('nexus')
    expect(soThemeNameOf('nexus')).toBe('sf-nexus')

    render(
      <ThemeProvider theme={soThemeNameOf('nexus')} themes={SF_THEME_DEFINITIONS} mode={themeModeOf('nexus')}>
        <span />
      </ThemeProvider>,
    )
    // 受控（theme + mode 都给了）⇒ 包的持久化 effect 早退，`sf-desktop-theme` 不产生
    expect(localStorage.getItem('sf-desktop-theme')).toBeNull()
    expect(localStorage.getItem('sf-desktop-theme-mode')).toBeNull()
  })

  test('Q-03 开发期守卫：三条判据各自能变红，且整体只跑一次', () => {
    // 反向注入必须真变红，否则守卫等于空转（`assertThemeSurface` 的形参只为可测性存在）
    const fake = (overrides: Partial<SoThemeDefinition> & { name: string }): SoThemeDefinition => ({
      extends: 'ironcore',
      mode: 'dark',
      colors: {},
      tokens: {},
      ...overrides,
    })
    // ① 少注册一枚皮肤 → 静默回落的正是这一支
    resetThemeSurfaceGuard()
    expect(() => assertThemeSurface(SF_THEME_DEFINITIONS.slice(1))).toThrow(/未.*注册|静默回落/)
    // ② 注册名与包保留名撞车（`extends` 同名）
    resetThemeSurfaceGuard()
    expect(() => assertThemeSurface([...SF_THEME_DEFINITIONS, fake({ name: 'nexus', extends: 'nexus' })])).toThrow(
      /保留名/,
    )
    // ③ `extends` 没有签样令牌表 → 钉值面漏配
    resetThemeSurfaceGuard()
    expect(() => assertThemeSurface([...SF_THEME_DEFINITIONS, fake({ name: 'sf-ghost', extends: 'ironcore' })])).not.toThrow()
    resetThemeSurfaceGuard()
    expect(() =>
      assertThemeSurface([...SF_THEME_DEFINITIONS, fake({ name: 'sf-ghost', extends: 'ghost' as SoTheme })]),
    ).toThrow(/签样令牌表/)
    // ④ 一次性：现表首跑通过后，即便后续传进脏表也不再判定（生产只挂在 DEV 首帧）
    resetThemeSurfaceGuard()
    expect(() => assertThemeSurface()).not.toThrow()
    expect(() => assertThemeSurface([])).not.toThrow()
  })

  test('app 皮肤 store 直连 provider：短名经 soThemeNameOf 才是注册名', () => {
    setTheme('daylight')
    const view = render(<Probe />)
    expect(view.getByTestId('probe-style').textContent).toBe('daylight')
    expect(document.documentElement.getAttribute('data-so-theme')).toBe('sf-daylight')
    expect(document.documentElement.getAttribute('data-theme-style')).toBe('daylight')
    view.unmount()
  })
})

function Probe() {
  const style = useThemeStyle()
  return (
    <ThemeProvider theme={soThemeNameOf(style)} themes={SF_THEME_DEFINITIONS} mode={themeModeOf(style)}>
      <span data-testid="probe-style">{style}</span>
    </ThemeProvider>
  )
}
