import { describe, expect, it, vi } from 'vitest'
import { IPC, type PresetPackageDescriptor, type PresetRootDescriptor } from '@soforge/harness-protocol'
import type { PackageDescriptor, PackageRootInfo } from '@soforge/harness-skill'
import { registerPresetIpc } from '@host/main/bindings/ipc/preset-ipc'
import type { IpcHandle } from '@host/main/bindings/ipc/transport'

/**
 * 1127（1119 B2-T7）：目录预设管理 IPC 投影与委托。
 * 只测 handler 层（不拉 electron）；统一服务以可断言假件代替。
 */

describe('目录预设管理 IPC（B2-T7）', () => {
  function setup() {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const pkg: PackageDescriptor = {
      kind: 'agent-preset',
      id: 'agent-dir',
      name: '目录专项',
      description: '目录化专项预设',
      version: '1.2.3',
      hash: 'h'.repeat(64),
      enabled: false,
      trusted: false,
      executable: true,
      source: 'project',
      path: '/tmp/presets/agent-dir',
      resourceCount: 2,
      editable: true,
      longTask: { maxTurns: 10 },
      unavailableReason: '含可执行内容，启用前需要信任确认（hash hhhhhhhh）',
    }
    const builtin: PackageDescriptor = {
      kind: 'agent-preset',
      id: 'agent-novelist',
      name: '小说创作智能体',
      description: '写小说',
      version: '0.1.0',
      hash: 'builtin:agent-novelist',
      enabled: true,
      trusted: true,
      executable: false,
      source: 'builtin',
      path: 'builtin:agent-novelist',
      resourceCount: 0,
      editable: false,
      longTask: { maxTurns: 18 },
    }
    const root: PackageRootInfo = {
      kind: 'agent-preset',
      source: 'project',
      path: '/tmp/presets',
      enabled: true,
      editable: false,
      exists: true,
      packageCount: 1,
    }
    let views = [builtin, pkg]
    const packages = {
      list: vi.fn((kind?: string) => (kind === 'agent-preset' ? views : [])),
      roots: vi.fn((kind?: string) => (kind === 'agent-preset' ? [root] : [])),
      setRootEnabled: vi.fn((_kind: string, _root: string, enabled: boolean) => {
        root.enabled = enabled
        return [root]
      }),
      setRootPath: vi.fn(() => [root]),
      setPackageEnabled: vi.fn((_kind: string, _id: string, enabled: boolean) => {
        views = views.map((view) => (view.id === 'agent-dir' ? { ...view, enabled } : view))
        return views
      }),
      confirmTrust: vi.fn(() => views.map((view) => (view.id === 'agent-dir' ? { ...view, trusted: true } : view))),
      revokeTrust: vi.fn(() => views),
    }
    registerPresetIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => handlers.set(channel, fn)) as IpcHandle,
      {
        authStore: { currentUserId: () => 'user-1' },
        packages: () => packages,
      } as never,
    )
    return { handlers, packages }
  }

  it('list/roots 投影出 15 键 / 6 键 DTO：不透出 kind，保留 longTask 与不可用原因', () => {
    const { handlers, packages } = setup()
    const listed = handlers.get(IPC.presetListPackages)!({}, 'user-1') as PresetPackageDescriptor[]
    expect(packages.list).toHaveBeenCalledWith('agent-preset')
    expect(listed).toHaveLength(2)
    const dir = listed.find((item) => item.id === 'agent-dir')!
    expect(Object.keys(dir).sort()).toEqual([
      'description', 'editable', 'enabled', 'executable', 'hash', 'id', 'longTask', 'name',
      'path', 'resourceCount', 'source', 'trusted', 'unavailableReason', 'version',
    ].sort())
    expect(dir.kind).toBeUndefined()
    expect(dir.longTask).toEqual({ maxTurns: 10 })
    expect(dir.unavailableReason).toMatch(/信任确认/)

    const roots = handlers.get(IPC.presetRoots)!({}, 'user-1') as PresetRootDescriptor[]
    expect(packages.roots).toHaveBeenCalledWith('agent-preset')
    expect(Object.keys(roots[0]!).sort()).toEqual([
      'editable', 'enabled', 'exists', 'packageCount', 'path', 'source',
    ].sort())
  })

  it('set-root 按根委托，启停/信任经统一服务落到 agent-preset 类别', () => {
    const { handlers, packages } = setup()
    handlers.get(IPC.presetSetRoot)!({}, 'user-1', 'custom', { enabled: true, path: '/tmp/custom-presets' })
    expect(packages.setRootEnabled).toHaveBeenCalledWith('agent-preset', 'custom', true)
    expect(packages.setRootPath).toHaveBeenCalledWith('agent-preset', 'custom', '/tmp/custom-presets')

    handlers.get(IPC.presetSetPackageEnabled)!({}, 'user-1', 'agent-dir', true)
    expect(packages.setPackageEnabled).toHaveBeenCalledWith('agent-preset', 'agent-dir', true)

    handlers.get(IPC.presetConfirmTrust)!({}, 'user-1', 'agent-dir', 'h'.repeat(64))
    expect(packages.confirmTrust).toHaveBeenCalledWith('agent-preset', 'agent-dir', 'h'.repeat(64))

    handlers.get(IPC.presetRevokeTrust)!({}, 'user-1', 'agent-dir')
    expect(packages.revokeTrust).toHaveBeenCalledWith('agent-preset', 'agent-dir')
  })

  it('非法根/非法 id 在 handler 层拒绝，不触达服务', () => {
    const { handlers, packages } = setup()
    expect(() => handlers.get(IPC.presetSetRoot)!({}, 'user-1', 'nope', {})).toThrow(/来源根/)
    expect(() => handlers.get(IPC.presetSetPackageEnabled)!({}, 'user-1', 'bad id', true)).toThrow(/标识/)
    expect(() => handlers.get(IPC.presetConfirmTrust)!({}, 'user-1', 'agent-dir', '')).toThrow(/哈希/)
    expect(packages.setPackageEnabled).not.toHaveBeenCalled()
    expect(packages.confirmTrust).not.toHaveBeenCalled()
  })
})
