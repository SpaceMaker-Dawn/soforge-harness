import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test, vi } from 'vitest'
import { SettingsScreen } from '@/components/SettingsScreen'

/**
 * 1093 I-06：设置页的「模式管理」整页退场（FE-04）。
 *
 * - 六语导航里不再出现模式管理项，页面不渲染该面板；
 * - 搜索「档位」无命中，给出空态而不是死链；
 * - 源码不再引用已删的 `SettingsModesPanel`。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE']

function readDesktop(locale: string): { settings?: { modes?: unknown } } {
  return JSON.parse(
    readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/desktop.json`), 'utf8'),
  ) as { settings?: { modes?: unknown } }
}

function renderSettings() {
  return render(
    <SettingsScreen
      initialSection="general"
      info={null}
      sessionCount={3}
      archivedCount={1}
      storageLabel="LOCAL"
      onClose={vi.fn()}
      onLogout={vi.fn()}
      onSection={vi.fn()}
    />,
  )
}

describe('1093 I-06 设置页：模式管理导航与面板退场', () => {
  test('六语 `settings.modes` 词条段已删除', () => {
    for (const locale of LOCALES) {
      expect(readDesktop(locale).settings?.modes, `${locale} 仍有 settings.modes`).toBeUndefined()
    }
  })

  test('导航无模式管理项；搜索「档位」无命中', async () => {
    const user = userEvent.setup()
    const { container } = renderSettings()
    const nav = container.querySelector('.settings-nav')
    expect(nav).not.toBeNull()
    expect(screen.queryByRole('button', { name: /模式管理|Mode management/ })).toBeNull()

    const search = screen.getByRole('searchbox')
    await user.type(search, '档位')
    expect(container.querySelector('.settings-search-empty')).not.toBeNull()
    expect(container.querySelectorAll('.settings-nav-item')).toHaveLength(0)
  })

  test('SettingsScreen 不再引用 SettingsModesPanel；文件已删除', () => {
    const screenSource = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/SettingsScreen.tsx'),
      'utf8',
    )
    expect(screenSource).not.toContain('SettingsModesPanel')
    expect(screenSource).not.toMatch(/id:\s*'modes'/)
    expect(existsSync(join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsModesPanel.tsx'))).toBe(false)
  })
})

/**
 * 1105 落地、更名批：原锁→新锁对照。
 *
 * 旧锁（上）原样保留：`SettingsModesPanel` 名、`modes` id、`settings.modes` 词条段仍属 1093 退场面。
 * 新锁只认现名（`SettingsAgentPresetsPanel`／`agent-presets`／`settings.agentPresets`），
 * 两者同时成立才说明「旧面未复活、新面已落地」；更名批另钉一枚「上一代名已退场」锁，
 * 防 `SettingsSessionModesPanel`／`session-modes`／`settings.sessionModes` 以第二套命名复活。
 * 「会话模式」仍是导航搜索词（留在 `SettingsScreen.tsx` 的 `keywords`），故搜索腿不判退场。
 */
describe('1105 Agent 预设页在场（原锁→新锁对照）', () => {
  test('SettingsScreen 挂载 SettingsAgentPresetsPanel 且含 agent-presets 导航项', () => {
    const screenSource = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/SettingsScreen.tsx'),
      'utf8',
    )
    expect(screenSource).toContain('SettingsAgentPresetsPanel')
    expect(screenSource).toMatch(/id:\s*'agent-presets'/)
    expect(existsSync(join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx'))).toBe(
      true,
    )
  })

  test('更名批：上一代名在装配面与盘面上都已退场', () => {
    const screenSource = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/SettingsScreen.tsx'),
      'utf8',
    )
    expect(screenSource).not.toContain('SettingsSessionModesPanel')
    expect(screenSource).not.toMatch(/id:\s*'session-modes'/)
    expect(screenSource).not.toContain('settings.nav.sessionModes')
    expect(existsSync(join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsSessionModesPanel.tsx'))).toBe(
      false,
    )
    expect(existsSync(join(ROOT, 'apps/desktop/src/shared/sessionModes.ts'))).toBe(false)
  })

  test('设置导航出现「Agent 预设」项，且旧「模式管理」项仍不在', () => {
    renderSettings()
    expect(screen.getByRole('button', { name: /Agent 预设/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /模式管理|Mode management/ })).toBeNull()
  })

  test('原称仍是导航搜索词：搜「会话模式」与「Agent 预设」都命中同一项', async () => {
    const user = userEvent.setup()
    const { container } = renderSettings()
    const search = screen.getByRole('searchbox')
    await user.type(search, '会话模式')
    expect(container.querySelectorAll('.settings-nav-item')).toHaveLength(1)
    await user.clear(search)
    await user.type(search, 'Agent 预设')
    expect(container.querySelectorAll('.settings-nav-item')).toHaveLength(1)
  })
})
