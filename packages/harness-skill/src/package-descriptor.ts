/**
 * 1127（1119 D-02／B1）：技能包与预设包的统一描述符脊柱与聚合服务。
 *
 * 两套目录 provider 保持各自的盘格式与 frontmatter 扩展键（SKILL 10 键 / AGENT 11 键，
 * 不改盘格式）；本文件只统一「对外读法、启停、信任、对账」一条逻辑，供 `ctx.packages` 提供。
 * `harness-skill` 不 import `harness-agent`；`agent-preset` 的 `longTask` 只做类型投影。
 */
import type { AgentLongTaskPolicy } from '@soforge/harness-protocol'
import { SkillFsError } from './skill-fs.ts'
import type { LoadedSkillPackage } from './skill-provider.ts'

export const PACKAGE_KINDS = ['skill', 'agent-preset'] as const
export type PackageKind = (typeof PACKAGE_KINDS)[number]

export const PACKAGE_ROOT_NAMES = ['project', 'custom', 'user'] as const
export type PackageRootName = (typeof PACKAGE_ROOT_NAMES)[number]

export type PackageSource = 'builtin' | PackageRootName

export interface PackageDescriptor {
  kind: PackageKind
  id: string
  name: string
  description: string
  /** 目录包 frontmatter version；内置技能未声明时缺省。 */
  version?: string
  /** 1138：目录包 frontmatter compat（主版本兼容范围）；内置与未声明时缺省。 */
  compat?: string
  hash: string
  enabled: boolean
  trusted: boolean
  executable: boolean
  source: PackageSource
  path: string
  resourceCount: number
  editable: boolean
  /** 坏包：声明／形状错误（与 unavailableReason 同值）。 */
  error?: string
  /** 统一不可用原因：坏包／根未启用／未启用／可执行未信任；可用时缺省。 */
  unavailableReason?: string
  /** 仅 agent-preset 类别扩展键；由 `harness-agent` 投影，`harness-skill` 不 import 它。 */
  longTask?: AgentLongTaskPolicy
}

export interface PackageRootInfo {
  kind: PackageKind
  source: PackageRootName
  path: string
  enabled: boolean
  editable: boolean
  exists: boolean
  packageCount: number
}

export interface PackageReconcileLine {
  kind: PackageKind
  id: string
  status: 'available' | 'unavailable'
  reason?: string
}

export interface PackageTrustRecord {
  kind: PackageKind
  id: string
  hash: string
  trustedAt: string
}

/** 信任判定/记账端口（语义与两套 provider 的 trustedHash 一致；物理状态可各存一份）。 */
export interface PackageTrustStore {
  isTrusted(kind: PackageKind, id: string, hash: string): boolean
  confirm(kind: PackageKind, id: string, hash: string, at?: Date): PackageTrustRecord
  revoke(kind: PackageKind, id: string): void
  snapshot(): readonly PackageTrustRecord[]
}

export interface PackageKindProvider {
  readonly kind: PackageKind
  list(): readonly PackageDescriptor[]
  roots(): readonly PackageRootInfo[]
  reconcileLog(): readonly string[]
  setRootEnabled(root: PackageRootName, enabled: boolean): readonly PackageRootInfo[]
  setRootPath(root: PackageRootName, path: string): readonly PackageRootInfo[]
  setPackageEnabled(id: string, enabled: boolean): readonly PackageDescriptor[]
  confirmTrust(id: string, hash: string): readonly PackageDescriptor[]
  revokeTrust(id: string): readonly PackageDescriptor[]
  /** 仅技能面需要：装载正文（`skill_load` 唯一读者）。 */
  loadSkill?(id: string): LoadedSkillPackage
}

export interface HarnessPackagesService {
  list(kind?: PackageKind): readonly PackageDescriptor[]
  get(kind: PackageKind, id: string): PackageDescriptor | undefined
  roots(kind: PackageKind): readonly PackageRootInfo[]
  reconcileAll(): readonly PackageReconcileLine[]
  setRootEnabled(kind: PackageKind, root: PackageRootName, enabled: boolean): readonly PackageRootInfo[]
  setRootPath(kind: PackageKind, root: PackageRootName, path: string): readonly PackageRootInfo[]
  setPackageEnabled(kind: PackageKind, id: string, enabled: boolean): readonly PackageDescriptor[]
  confirmTrust(kind: PackageKind, id: string, hash: string): readonly PackageDescriptor[]
  revokeTrust(kind: PackageKind, id: string): readonly PackageDescriptor[]
  loadSkill(id: string): LoadedSkillPackage
  attach(kindProvider: PackageKindProvider): () => void
}

/**
 * `ctx.packages` 的聚合实现：技能面为主 provider，`agent-runtime` 把预设面 attach 进来；
 * 一缝一提供者，两套 provider 的盘格式与既有状态文件不动。
 */
export class UnifiedPackagesService implements HarnessPackagesService {
  readonly #providers = new Map<PackageKind, PackageKindProvider>()

  constructor(primary?: PackageKindProvider) {
    if (primary) this.#providers.set(primary.kind, primary)
  }

  attach(kindProvider: PackageKindProvider): () => void {
    const previous = this.#providers.get(kindProvider.kind)
    this.#providers.set(kindProvider.kind, kindProvider)
    let detached = false
    return () => {
      if (detached) return
      detached = true
      if (this.#providers.get(kindProvider.kind) !== kindProvider) return
      if (previous) this.#providers.set(kindProvider.kind, previous)
      else this.#providers.delete(kindProvider.kind)
    }
  }

  list(kind?: PackageKind): readonly PackageDescriptor[] {
    if (kind) return this.#provider(kind).list()
    return this.#ordered().flatMap((provider) => [...provider.list()])
  }

  get(kind: PackageKind, id: string): PackageDescriptor | undefined {
    return this.#providers.get(kind)?.list().find((item) => item.id === id)
  }

  roots(kind: PackageKind): readonly PackageRootInfo[] {
    return this.#provider(kind).roots()
  }

  reconcileAll(): readonly PackageReconcileLine[] {
    const lines: PackageReconcileLine[] = []
    for (const provider of this.#ordered()) {
      let views: readonly PackageDescriptor[]
      try {
        views = provider.list()
      } catch (error) {
        lines.push({
          kind: provider.kind,
          id: '*',
          status: 'unavailable',
          reason: error instanceof Error ? error.message : '目录包枚举失败',
        })
        continue
      }
      for (const view of views) {
        if (view.enabled && !view.unavailableReason) {
          lines.push({ kind: provider.kind, id: view.id, status: 'available' })
        } else {
          lines.push({
            kind: provider.kind,
            id: view.id,
            status: 'unavailable',
            reason: view.unavailableReason ?? view.error ?? '不可用',
          })
        }
      }
    }
    return lines
  }

  setRootEnabled(kind: PackageKind, root: PackageRootName, enabled: boolean): readonly PackageRootInfo[] {
    return this.#provider(kind).setRootEnabled(root, enabled)
  }

  setRootPath(kind: PackageKind, root: PackageRootName, path: string): readonly PackageRootInfo[] {
    return this.#provider(kind).setRootPath(root, path)
  }

  setPackageEnabled(kind: PackageKind, id: string, enabled: boolean): readonly PackageDescriptor[] {
    return this.#provider(kind).setPackageEnabled(id, enabled)
  }

  confirmTrust(kind: PackageKind, id: string, hash: string): readonly PackageDescriptor[] {
    return this.#provider(kind).confirmTrust(id, hash)
  }

  revokeTrust(kind: PackageKind, id: string): readonly PackageDescriptor[] {
    return this.#provider(kind).revokeTrust(id)
  }

  loadSkill(id: string): LoadedSkillPackage {
    const provider = this.#providers.get('skill')
    if (!provider?.loadSkill) throw new SkillFsError('SKILL_NOT_FOUND', '技能包服务不可用')
    return provider.loadSkill(id)
  }

  #ordered(): readonly PackageKindProvider[] {
    return PACKAGE_KINDS
      .map((kind) => this.#providers.get(kind))
      .filter((provider): provider is PackageKindProvider => Boolean(provider))
  }

  #provider(kind: PackageKind): PackageKindProvider {
    const provider = this.#providers.get(kind)
    if (!provider) throw new Error(`目录包类别未注册：${kind}`)
    return provider
  }
}

export function createHarnessPackagesService(primary?: PackageKindProvider): UnifiedPackagesService {
  return new UnifiedPackagesService(primary)
}

/** 内存信任库：供单测与需要独立信任快照的调用方使用；生产信任状态仍由两套 provider 持久化。 */
export class MemoryPackageTrustStore implements PackageTrustStore {
  readonly #records = new Map<string, PackageTrustRecord>()

  isTrusted(kind: PackageKind, id: string, hash: string): boolean {
    const record = this.#records.get(`${kind}:${id}`)
    return record?.hash === hash
  }

  confirm(kind: PackageKind, id: string, hash: string, at: Date = new Date()): PackageTrustRecord {
    const record: PackageTrustRecord = { kind, id, hash, trustedAt: at.toISOString() }
    this.#records.set(`${kind}:${id}`, record)
    return record
  }

  revoke(kind: PackageKind, id: string): void {
    this.#records.delete(`${kind}:${id}`)
  }

  snapshot(): readonly PackageTrustRecord[] {
    return [...this.#records.values()]
  }
}
