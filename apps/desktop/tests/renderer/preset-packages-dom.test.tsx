import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { PresetPackageDescriptor, PresetRootDescriptor } from '@desktop/shared/ipc'
import { PresetPackagesSection } from '@/components/settings/PresetPackagesSection'
import * as services from '@/services/desktop'

/**
 * 1127（1119 B2-T7/FE-03）：目录预设管理 DOM 契约。
 * 只列非内置目录包；可执行未信任包启用前弹确认；确认／撤销、启停与根路径编辑走统一通道。
 */

const state = vi.hoisted(() => ({
  packages: [] as PresetPackageDescriptor[],
  roots: [] as PresetRootDescriptor[],
}))

vi.mock('@/services/desktop', () => ({
  listPresetPackages: vi.fn(async () => state.packages),
  listPresetRoots: vi.fn(async () => state.roots),
  setPresetRoot: vi.fn(async (_userId: string, source: string, patch: { enabled?: boolean; path?: string }) => {
    state.roots = state.roots.map((root) =>
      root.source === source
        ? {
            ...root,
            ...(patch.enabled === undefined ? {} : { enabled: patch.enabled }),
            ...(patch.path ? { path: patch.path, exists: true } : {}),
          }
        : root,
    )
    return state.roots
  }),
  setPresetPackageEnabled: vi.fn(async (_userId: string, id: string, enabled: boolean) => {
    state.packages = state.packages.map((item) => (item.id === id ? { ...item, enabled } : item))
    return state.packages
  }),
  confirmPresetTrust: vi.fn(async (_userId: string, id: string, hash: string) => {
    state.packages = state.packages.map((item) =>
      item.id === id ? { ...item, trusted: true, enabled: true, hash } : item,
    )
    return state.packages
  }),
  revokePresetTrust: vi.fn(async (_userId: string, id: string) => {
    state.packages = state.packages.map((item) =>
      item.id === id ? { ...item, trusted: false, enabled: false } : item,
    )
    return state.packages
  }),
}))

const HASH = 'ab'.repeat(32)

function basePackages(): PresetPackageDescriptor[] {
  return [
    {
      id: 'agent-novelist',
      name: '小说创作智能体',
      description: '内置',
      version: '0.1.0',
      source: 'builtin',
      path: 'builtin:agent-novelist',
      enabled: true,
      executable: false,
      trusted: true,
      hash: 'builtin:agent-novelist',
      resourceCount: 0,
      editable: false,
      longTask: { maxTurns: 18 },
    },
    {
      id: 'agent-dir',
      name: '目录专项',
      description: '声明式目录预设',
      version: '1.0.0',
      source: 'project',
      path: '/presets/project/agent-dir',
      enabled: false,
      executable: true,
      trusted: false,
      hash: HASH,
      resourceCount: 3,
      editable: true,
    },
    {
      id: 'agent-broken',
      name: '坏包',
      description: '坏包',
      version: '1.0.0',
      source: 'user',
      path: '/presets/user/agent-broken',
      enabled: false,
      executable: false,
      trusted: true,
      hash: 'cd'.repeat(32),
      resourceCount: 0,
      editable: true,
      error: 'longTask 声明不合法：maxTurns 越界',
      unavailableReason: 'longTask 声明不合法：maxTurns 越界',
    },
  ]
}

const ROOTS: PresetRootDescriptor[] = [
  { source: 'project', path: '/presets/project', enabled: true, editable: false, exists: true, packageCount: 1 },
  { source: 'custom', path: '/presets/custom', enabled: false, editable: true, exists: true, packageCount: 0 },
  { source: 'user', path: '/presets/user', enabled: false, editable: true, exists: true, packageCount: 1 },
]

beforeEach(() => {
  state.packages = basePackages()
  state.roots = ROOTS.map((root) => ({ ...root }))
  vi.clearAllMocks()
})

describe('PresetPackagesSection（1127 B2-T7）', () => {
  test('只列非内置目录包；不可用原因原样呈现；内置预设不进入管理列表', async () => {
    render(<PresetPackagesSection userId="user-1" />)
    await waitFor(() => expect(screen.getByTestId('preset-package-list')).toBeTruthy())
    expect(screen.queryByTestId('preset-package-agent-novelist')).toBeNull()
    expect(screen.getByTestId('preset-package-agent-dir')).toBeTruthy()
    expect(screen.getByTestId('preset-package-agent-broken').textContent).toContain('longTask 声明不合法')
    expect(screen.getByTestId('preset-root-toggle-project')).toHaveProperty('disabled', true)
  })

  test('可执行未信任包：启用先弹信任确认，确认后翻为已信任并可撤销', async () => {
    const user = userEvent.setup()
    render(<PresetPackagesSection userId="user-1" />)
    await waitFor(() => expect(screen.getByTestId('preset-package-switch-agent-dir')).toBeTruthy())

    // SoSwitch 是按钮/checkbox 形制；直接点可交互元素（在测试里用 testid 节点）
    const sw = screen.getByTestId('preset-package-switch-agent-dir')
    await user.click(sw)
    expect(services.setPresetPackageEnabled).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByTestId('preset-trust-dialog')).toBeTruthy())
    expect(screen.getByTestId('preset-trust-dialog').textContent).toContain(HASH.slice(0, 8))

    await user.click(screen.getByRole('button', { name: '确认信任' }))
    await waitFor(() => expect(services.confirmPresetTrust).toHaveBeenCalledWith('user-1', 'agent-dir', HASH))
    await waitFor(() => expect(screen.getByTestId('preset-package-revoke-agent-dir')).toBeTruthy())
    expect(screen.queryByTestId('preset-trust-dialog')).toBeNull()

    await user.click(screen.getByTestId('preset-package-revoke-agent-dir'))
    await waitFor(() => expect(services.revokePresetTrust).toHaveBeenCalledWith('user-1', 'agent-dir'))
  })

  test('取消信任确认不落状态；普通包启停直接委托；根路径与启停走 preset:*', async () => {
    const user = userEvent.setup()
    render(<PresetPackagesSection userId="user-1" />)
    await waitFor(() => expect(screen.getByTestId('preset-package-switch-agent-dir')).toBeTruthy())
    await user.click(screen.getByTestId('preset-package-switch-agent-dir'))
    await waitFor(() => expect(screen.getByTestId('preset-trust-dialog')).toBeTruthy())
    await user.click(screen.getByRole('button', { name: '取消' }))
    expect(services.confirmPresetTrust).not.toHaveBeenCalled()

    const input = screen.getByTestId('preset-root-input-custom')
    await user.clear(input)
    await user.type(input, 'D:\\presets\\custom-new')
    await user.click(screen.getByTestId('preset-root-apply-custom'))
    await waitFor(() =>
      expect(services.setPresetRoot).toHaveBeenCalledWith('user-1', 'custom', { path: 'D:\\presets\\custom-new' }),
    )

    await user.click(screen.getByTestId('preset-root-toggle-user'))
    await waitFor(() => expect(services.setPresetRoot).toHaveBeenCalledWith('user-1', 'user', { enabled: true }))
  })
})
