import {
  IPC,
  type PresetPackageDescriptor,
  type PresetRootDescriptor,
  type PresetRootPatch,
  type PresetRootSource,
} from '@soforge/harness-protocol'
import type { PackageDescriptor, PackageRootInfo } from '@soforge/harness-skill'
import { createAuthGuards, type IpcHandle, type IpcServices } from './transport'

/**
 * 1127（1119 B2-T7）：目录预设管理 IPC。
 *
 * 统一 `ctx.packages` 读 `agent-preset` 类别；内置 7 枚预设 + 目录包共同列表。
 * 通道只增，不改 `skill:*`；错误沿用 provider 抛出的 `PresetFsError`（IPC 层统一转 desktop_error）。
 */
function presetPackageDto(view: PackageDescriptor): PresetPackageDescriptor {
  return {
    id: view.id,
    name: view.name,
    description: view.description,
    version: view.version ?? '',
    source: view.source,
    path: view.path,
    enabled: view.enabled,
    executable: view.executable,
    trusted: view.trusted,
    hash: view.hash,
    resourceCount: view.resourceCount,
    editable: view.editable,
    ...(view.longTask ? { longTask: view.longTask } : {}),
    ...(view.unavailableReason ? { unavailableReason: view.unavailableReason } : {}),
    ...(view.error ? { error: view.error } : {}),
  }
}

function presetRootDto(root: PackageRootInfo): PresetRootDescriptor {
  return {
    source: root.source,
    path: root.path,
    enabled: root.enabled,
    editable: root.editable,
    exists: root.exists,
    packageCount: root.packageCount,
  }
}

function assertRootSource(source: unknown): PresetRootSource {
  if (source !== 'project' && source !== 'custom' && source !== 'user') {
    throw new Error('预设来源根不合法')
  }
  return source
}

function assertPresetId(id: unknown): string {
  if (typeof id !== 'string' || !/^agent-[a-z0-9][a-z0-9-]{0,47}$/.test(id)) {
    throw new Error('预设标识不合法')
  }
  return id
}

export function registerPresetIpc(handle: IpcHandle, services: IpcServices): void {
  const { workspaceUser } = createAuthGuards(services)
  const packages = () => services.packages()
  const list = () => packages().list('agent-preset').map(presetPackageDto)
  const roots = () => packages().roots('agent-preset').map(presetRootDto)

  handle(IPC.presetListPackages, (_event, userId) => {
    workspaceUser(userId)
    return list()
  })
  handle(IPC.presetRoots, (_event, userId) => {
    workspaceUser(userId)
    return roots()
  })
  handle(IPC.presetSetRoot, (_event, userId, source, patch) => {
    workspaceUser(userId)
    const root = assertRootSource(source)
    const candidate = patch as PresetRootPatch | null
    if (!candidate || typeof candidate !== 'object') throw new Error('预设根参数不合法')
    if (candidate.enabled !== undefined) {
      if (typeof candidate.enabled !== 'boolean') throw new Error('enabled 必须是布尔值')
      packages().setRootEnabled('agent-preset', root, candidate.enabled)
    }
    if (candidate.path !== undefined) {
      if (typeof candidate.path !== 'string' || !candidate.path.trim()) throw new Error('path 必须是非空字符串')
      packages().setRootPath('agent-preset', root, candidate.path.trim())
    }
    return roots()
  })
  handle(IPC.presetSetPackageEnabled, (_event, userId, id, enabled) => {
    workspaceUser(userId)
    if (typeof enabled !== 'boolean') throw new Error('enabled 必须是布尔值')
    return packages().setPackageEnabled('agent-preset', assertPresetId(id), enabled).map(presetPackageDto)
  })
  handle(IPC.presetConfirmTrust, (_event, userId, id, hash) => {
    workspaceUser(userId)
    if (typeof hash !== 'string' || !hash) throw new Error('信任确认缺少内容哈希')
    return packages().confirmTrust('agent-preset', assertPresetId(id), hash).map(presetPackageDto)
  })
  handle(IPC.presetRevokeTrust, (_event, userId, id) => {
    workspaceUser(userId)
    return packages().revokeTrust('agent-preset', assertPresetId(id)).map(presetPackageDto)
  })
}
