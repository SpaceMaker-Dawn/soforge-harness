import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { PresetPackageProvider } from '@soforge/harness-agent'
import {
  MemoryPackageTrustStore,
  SkillFsError,
  SkillPackageProvider,
  UnifiedPackagesService,
  createHarnessPackagesService,
  type LoadedSkillPackage,
  type PackageDescriptor,
  type PackageKind,
  type PackageKindProvider,
  type PackageRootInfo,
} from '@soforge/harness-skill'
import { IPC, type SkillPackageDescriptor, type SkillRootDescriptor } from '@soforge/harness-protocol'
import { registerSkillIpc } from '@host/main/bindings/ipc/skill-ipc'

/**
 * 1127（1119 D-02／B1）：统一目录包服务 `ctx.packages` 与 `skill:*` 投影边界。
 *
 * 分层：
 * - 轻量 fake provider 钉住 `UnifiedPackagesService` 的聚合/分派/loadSkill/attach-detach 语义；
 * - 真实 `SkillPackageProvider` + `PresetPackageProvider` 钉住两套既有盘格式、状态与对账输出
 *   能原样接入统一服务（不要求 provider 改写自己）；
 * - handler map 钉住 `registerSkillIpc` 返回前裁回既有 12 键 `SkillPackageDescriptor`／
 *   5 键 `SkillRootDescriptor`——统一视图新增的 kind/version/unavailableReason 不得透进 B1 的 `skill:*` 载荷；
 * - `MemoryPackageTrustStore` 钉住 kind+id+hash 的信任语义（换 hash 失效、按 kind 隔离、撤销）。
 */

const created: string[] = []

function tempDir(label = 'sf-packages'): string {
  const dir = mkdtempSync(join(tmpdir(), `${label}-`))
  created.push(dir)
  return dir
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// fakes
// ---------------------------------------------------------------------------

function fakeView(kind: PackageKind, id: string, overrides: Partial<PackageDescriptor> = {}): PackageDescriptor {
  return {
    kind,
    id,
    name: id,
    description: `${id} 描述`,
    version: '1.0.0',
    hash: `hash:${id}`,
    enabled: true,
    trusted: true,
    executable: false,
    source: 'project',
    path: `/tmp/${kind}/${id}`,
    resourceCount: 0,
    editable: true,
    ...overrides,
  }
}

function fakeRoot(kind: PackageKind, source: PackageRootInfo['source'] = 'project'): PackageRootInfo {
  return {
    kind,
    source,
    path: `/tmp/${kind}/${source}`,
    enabled: source === 'project',
    editable: source !== 'project',
    exists: true,
    packageCount: 0,
  }
}

interface FakeProviderOptions {
  views?: PackageDescriptor[]
  roots?: PackageRootInfo[]
  onList?: () => PackageDescriptor[]
  loadSkill?: (id: string) => LoadedSkillPackage
}

function makeFakeProvider(kind: PackageKind, options: FakeProviderOptions = {}) {
  const views = options.views ?? []
  const roots = options.roots ?? [fakeRoot(kind)]
  const spies = {
    list: vi.fn(() => (options.onList ? options.onList() : views)),
    roots: vi.fn(() => roots),
    reconcileLog: vi.fn(() => [] as string[]),
    setRootEnabled: vi.fn((_root: PackageRootInfo['source'], _enabled: boolean) => roots),
    setRootPath: vi.fn((_root: PackageRootInfo['source'], _path: string) => roots),
    setPackageEnabled: vi.fn((_id: string, _enabled: boolean) => views),
    confirmTrust: vi.fn((_id: string, _hash: string) => views),
    revokeTrust: vi.fn((_id: string) => views),
  }
  const provider: PackageKindProvider = {
    kind,
    ...spies,
    ...(options.loadSkill ? { loadSkill: options.loadSkill } : {}),
  }
  return { provider, spies, views, roots }
}

// ---------------------------------------------------------------------------
// UnifiedPackagesService（fake providers）
// ---------------------------------------------------------------------------

describe('1119 B1：UnifiedPackagesService 聚合与分派', () => {
  it('list/get/roots 按 kind 聚合；attach 后可见、detach 后回基线且幂等', () => {
    const skillView = fakeView('skill', 'skill-a')
    const presetView = fakeView('agent-preset', 'preset-a')
    const skillRoots = [fakeRoot('skill', 'project')]
    const presetRoots = [fakeRoot('agent-preset', 'project')]
    const { provider: skill } = makeFakeProvider('skill', { views: [skillView], roots: skillRoots })
    const { provider: preset } = makeFakeProvider('agent-preset', { views: [presetView], roots: presetRoots })

    const service = new UnifiedPackagesService(skill)
    expect(service.list()).toEqual([skillView])
    expect(service.list('skill')).toEqual([skillView])
    expect(service.get('skill', 'skill-a')).toEqual(skillView)
    expect(service.get('skill', 'missing')).toBeUndefined()
    expect(service.get('agent-preset', 'preset-a')).toBeUndefined()
    expect(service.roots('skill')).toEqual(skillRoots)
    expect(() => service.list('agent-preset')).toThrow(/未注册/)
    expect(() => service.roots('agent-preset')).toThrow(/未注册/)

    const detach = service.attach(preset)
    expect(service.list()).toEqual([skillView, presetView])
    expect(service.list('agent-preset')).toEqual([presetView])
    expect(service.get('agent-preset', 'preset-a')).toEqual(presetView)
    expect(service.roots('agent-preset')).toEqual(presetRoots)

    detach()
    expect(service.list()).toEqual([skillView])
    expect(() => service.list('agent-preset')).toThrow(/未注册/)
    expect(() => service.get('agent-preset', 'preset-a')).not.toThrow()
    expect(service.get('agent-preset', 'preset-a')).toBeUndefined()
    expect(() => detach(), 'detach 必须幂等').not.toThrow()

    // 聚合序跟闭集声明序（skill → agent-preset），与 attach 先后无关。
    const reversed = new UnifiedPackagesService()
    reversed.attach(preset)
    reversed.attach(skill)
    expect(reversed.list().map((view) => view.id)).toEqual(['skill-a', 'preset-a'])
  })

  it('启停／信任／roots 按 kind 分派到对应 provider，参数原样透传', () => {
    const skillView = fakeView('skill', 'skill-a')
    const presetView = fakeView('agent-preset', 'agent-a')
    const { provider: skill, spies: skillSpies } = makeFakeProvider('skill', {
      views: [skillView],
      roots: [fakeRoot('skill', 'user')],
    })
    const { provider: preset, spies: presetSpies } = makeFakeProvider('agent-preset', {
      views: [presetView],
      roots: [fakeRoot('agent-preset', 'custom')],
    })
    const service = new UnifiedPackagesService(skill)
    service.attach(preset)

    expect(service.setRootEnabled('agent-preset', 'custom', true)).toEqual([fakeRoot('agent-preset', 'custom')])
    expect(presetSpies.setRootEnabled).toHaveBeenCalledWith('custom', true)
    expect(skillSpies.setRootEnabled).not.toHaveBeenCalled()

    service.setRootPath('skill', 'user', '/tmp/skill/next')
    expect(skillSpies.setRootPath).toHaveBeenCalledWith('user', '/tmp/skill/next')
    expect(presetSpies.setRootPath).not.toHaveBeenCalled()

    expect(service.setPackageEnabled('skill', 'skill-a', false)).toEqual([skillView])
    expect(skillSpies.setPackageEnabled).toHaveBeenCalledWith('skill-a', false)
    expect(presetSpies.setPackageEnabled).not.toHaveBeenCalled()

    expect(service.confirmTrust('agent-preset', 'agent-a', 'hash:agent-a')).toEqual([presetView])
    expect(presetSpies.confirmTrust).toHaveBeenCalledWith('agent-a', 'hash:agent-a')
    expect(skillSpies.confirmTrust).not.toHaveBeenCalled()

    expect(service.revokeTrust('skill', 'skill-a')).toEqual([skillView])
    expect(skillSpies.revokeTrust).toHaveBeenCalledWith('skill-a')
    expect(presetSpies.revokeTrust).not.toHaveBeenCalled()

    expect(service.roots('agent-preset')[0]).toMatchObject({ kind: 'agent-preset', source: 'custom' })
    expect(presetSpies.roots).toHaveBeenCalledTimes(1)
  })

  it('loadSkill 只走技能面 provider；未提供载入端口时以 SkillFsError 拒绝', () => {
    const loaded: LoadedSkillPackage = {
      id: 'skill-a',
      name: 'a',
      source: 'builtin',
      path: 'builtin:skill-a',
      hash: 'h1',
      content: '技能正文',
    }
    const loadSkill = vi.fn((id: string) => {
      if (id !== 'skill-a') throw new SkillFsError('SKILL_NOT_FOUND', `技能不存在：${id}`)
      return loaded
    })
    const { provider: skill } = makeFakeProvider('skill', { loadSkill })
    const { provider: preset } = makeFakeProvider('agent-preset')
    const service = new UnifiedPackagesService(skill)
    service.attach(preset)

    expect(service.loadSkill('skill-a')).toEqual(loaded)
    expect(loadSkill).toHaveBeenCalledWith('skill-a')
    expect(() => service.loadSkill('missing')).toThrow(SkillFsError)

    const { provider: noLoadSkill } = makeFakeProvider('skill')
    const bare = new UnifiedPackagesService(noLoadSkill)
    expect(() => bare.loadSkill('anything')).toThrow(SkillFsError)
    try {
      bare.loadSkill('anything')
      expect.unreachable('应当抛出 SkillFsError')
    } catch (error) {
      expect(error).toBeInstanceOf(SkillFsError)
      expect((error as SkillFsError).code).toBe('SKILL_NOT_FOUND')
      expect((error as Error).message).toMatch(/技能包服务不可用/)
    }
  })
})

// ---------------------------------------------------------------------------
// reconcileAll 失败隔离
// ---------------------------------------------------------------------------

describe('1119 B1：reconcileAll 逐包状态与单 provider 失败隔离', () => {
  it('状态分类读 enabled/unavailableReason/error；坏 provider 抛错只落一行不可用，不打断其余 provider', () => {
    const { provider: badSkill } = makeFakeProvider('skill', {
      onList: () => {
        throw new Error('技能目录炸了')
      },
    })
    const { provider: preset } = makeFakeProvider('agent-preset', {
      views: [
        fakeView('agent-preset', 'p-ok'),
        fakeView('agent-preset', 'p-off', { enabled: false, unavailableReason: '预设包未启用' }),
        fakeView('agent-preset', 'p-bad', { enabled: false, error: '坏包：frontmatter 非法' }),
      ],
    })
    const service = new UnifiedPackagesService(badSkill)
    service.attach(preset)
    expect(() => service.reconcileAll()).not.toThrow()
    const lines = service.reconcileAll()
    expect(lines[0]).toEqual({ kind: 'skill', id: '*', status: 'unavailable', reason: '技能目录炸了' })
    expect(lines).toContainEqual({ kind: 'agent-preset', id: 'p-ok', status: 'available' })
    expect(lines).toContainEqual({ kind: 'agent-preset', id: 'p-off', status: 'unavailable', reason: '预设包未启用' })
    expect(lines).toContainEqual({ kind: 'agent-preset', id: 'p-bad', status: 'unavailable', reason: '坏包：frontmatter 非法' })

    // 反向：后 attach 的预设面抛错，技能面已正常产出的行不受影响。
    const { provider: goodSkill } = makeFakeProvider('skill', { views: [fakeView('skill', 's-ok')] })
    const { provider: badPreset } = makeFakeProvider('agent-preset', {
      onList: () => {
        throw new Error('预设目录炸了')
      },
    })
    const second = new UnifiedPackagesService(goodSkill)
    second.attach(badPreset)
    const secondLines = second.reconcileAll()
    expect(secondLines).toHaveLength(2)
    expect(secondLines[0]).toEqual({ kind: 'skill', id: 's-ok', status: 'available' })
    expect(secondLines[1]).toEqual({ kind: 'agent-preset', id: '*', status: 'unavailable', reason: '预设目录炸了' })
  })
})

// ---------------------------------------------------------------------------
// MemoryPackageTrustStore
// ---------------------------------------------------------------------------

describe('1119 B1：PackageTrustStore 内存实现语义', () => {
  it('键 = kind+id+hash：换 hash 失效、按 kind 隔离、确认覆盖、撤销删除、snapshot 只读快照', () => {
    const store = new MemoryPackageTrustStore()
    expect(store.snapshot()).toEqual([])
    expect(store.isTrusted('skill', 'a', 'h1')).toBe(false)

    const at = new Date('2026-12-18T00:00:00.000Z')
    expect(store.confirm('skill', 'a', 'h1', at)).toEqual({
      kind: 'skill',
      id: 'a',
      hash: 'h1',
      trustedAt: '2026-12-18T00:00:00.000Z',
    })
    expect(store.isTrusted('skill', 'a', 'h1')).toBe(true)
    expect(store.isTrusted('skill', 'a', 'h2')).toBe(false)
    expect(store.isTrusted('agent-preset', 'a', 'h1'), '同 id 不同 kind 不共享信任').toBe(false)

    store.confirm('agent-preset', 'a', 'h1', at)
    expect(store.snapshot()).toHaveLength(2)

    // 同包同 id 换 hash：旧哈希立即失效（fail closed），新哈希生效。
    const replacedAt = new Date('2026-12-19T00:00:00.000Z')
    const replaced = store.confirm('skill', 'a', 'h2', replacedAt)
    expect(replaced).toEqual({ kind: 'skill', id: 'a', hash: 'h2', trustedAt: '2026-12-19T00:00:00.000Z' })
    expect(store.isTrusted('skill', 'a', 'h1')).toBe(false)
    expect(store.isTrusted('skill', 'a', 'h2')).toBe(true)
    expect(store.snapshot().find((record) => record.kind === 'skill')).toEqual(replaced)

    store.revoke('skill', 'a')
    expect(store.isTrusted('skill', 'a', 'h2')).toBe(false)
    expect(store.snapshot().map((record) => `${record.kind}:${record.id}:${record.hash}`)).toEqual(['agent-preset:a:h1'])

    // 撤销不存在的记录是空操作。
    store.revoke('skill', 'missing')
    expect(store.snapshot()).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// 真实 provider 接入
// ---------------------------------------------------------------------------

function writeSkillPackage(root: string, dirName: string, frontmatter: Record<string, string>, extraFiles: Record<string, string> = {}): void {
  const dir = join(root, dirName)
  mkdirSync(dir, { recursive: true })
  const block = Object.entries(frontmatter).map(([key, value]) => `${key}: ${value}`).join('\n')
  writeFileSync(join(dir, 'SKILL.md'), `---\n${block}\n---\n\n正文 ${dirName}\n`, 'utf8')
  for (const [name, content] of Object.entries(extraFiles)) writeFileSync(join(dir, name), content, 'utf8')
}

function writePresetPackage(root: string, dirName: string, frontmatter: string[]): void {
  const dir = join(root, dirName)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'AGENT.md'), `---\n${frontmatter.join('\n')}\n---\n\n# ${dirName}\n`, 'utf8')
}

describe('1119 B1：真实 SkillPackageProvider + PresetPackageProvider 经统一服务聚合', () => {
  it('两套盘格式／状态原样接入：list、get、roots、reconcileAll、loadSkill 与 detach', () => {
    const base = tempDir('sf-packages-real')
    const skillProject = join(base, 'skill', 'project')
    mkdirSync(skillProject, { recursive: true })
    writeSkillPackage(skillProject, 'probe-skill', {
      kind: 'skill',
      id: 'probe-skill',
      name: '探针技能',
      description: '统一服务探针',
      version: '2.3.4',
    })
    const presetProject = join(base, 'preset', 'project')
    mkdirSync(presetProject, { recursive: true })
    writePresetPackage(presetProject, 'agent-probe', [
      'kind: agent',
      'id: agent-probe',
      'name: 探针预设',
      'description: 统一服务探针',
      'version: 1.0.0',
      'sessionShape: plan',
      'longTask:',
      '  maxTurns: 9',
    ])

    const skillProvider = new SkillPackageProvider({
      roots: {
        project: skillProject,
        custom: join(base, 'skill', 'custom'),
        user: join(base, 'skill', 'user'),
      },
      watch: false,
    })
    const presetProvider = new PresetPackageProvider({
      roots: {
        project: presetProject,
        custom: join(base, 'preset', 'custom'),
        user: join(base, 'preset', 'user'),
      },
    })
    try {
      presetProvider.setRootEnabled('project', true)
      presetProvider.setPackageEnabled('agent-probe', true)

      const service = createHarnessPackagesService(skillProvider)
      const detach = service.attach(presetProvider)

      const all = service.list()
      const firstPreset = all.findIndex((view) => view.kind === 'agent-preset')
      expect(firstPreset, '预设面已并入统一列表').toBeGreaterThanOrEqual(0)
      expect(all.slice(0, firstPreset).every((view) => view.kind === 'skill'), '聚合序为先 skill 后 agent-preset').toBe(true)
      expect(all.slice(firstPreset).every((view) => view.kind === 'agent-preset')).toBe(true)

      expect(service.list('skill').find((view) => view.id === 'probe-skill')).toMatchObject({
        kind: 'skill',
        id: 'probe-skill',
        version: '2.3.4',
        enabled: true,
        trusted: true,
        source: 'project',
      })
      expect(service.get('agent-preset', 'agent-probe')).toMatchObject({
        kind: 'agent-preset',
        id: 'agent-probe',
        enabled: true,
        trusted: true,
        source: 'project',
        longTask: { maxTurns: 9 },
      })
      expect(service.get('skill', 'agent-probe')).toBeUndefined()
      expect(service.get('agent-preset', 'probe-skill')).toBeUndefined()

      const skillRoots = service.roots('skill')
      expect(skillRoots).toHaveLength(3)
      expect(skillRoots.map((root) => root.kind)).toEqual(['skill', 'skill', 'skill'])
      expect(skillRoots.find((root) => root.source === 'project')).toMatchObject({ exists: true, packageCount: 1 })
      const presetRoots = service.roots('agent-preset')
      expect(presetRoots.find((root) => root.source === 'project')).toMatchObject({
        kind: 'agent-preset',
        exists: true,
        packageCount: 1,
      })

      const loaded = service.loadSkill('probe-skill')
      expect(loaded.id).toBe('probe-skill')
      expect(loaded.content).toContain('正文 probe-skill')

      const lines = service.reconcileAll()
      expect(lines).toContainEqual({ kind: 'skill', id: 'probe-skill', status: 'available' })
      expect(lines).toContainEqual({ kind: 'agent-preset', id: 'agent-probe', status: 'available' })
      for (const line of lines) {
        if (line.status === 'available') expect(line.reason, `${line.kind}:${line.id}`).toBeUndefined()
        else expect(typeof line.reason, `${line.kind}:${line.id}`).toBe('string')
      }

      detach()
      expect(service.list().some((view) => view.kind === 'agent-preset')).toBe(false)
      expect(service.list('skill').some((view) => view.id === 'probe-skill')).toBe(true)
      expect(() => service.list('agent-preset')).toThrow(/未注册/)
    } finally {
      skillProvider.dispose()
    }
  })
})

// ---------------------------------------------------------------------------
// skill:* IPC 投影边界（12 键 / 5 键）
// ---------------------------------------------------------------------------

const SKILL_PACKAGE_REQUIRED_KEYS = [
  'id', 'name', 'description', 'source', 'path', 'enabled', 'executable', 'trusted', 'hash', 'resourceCount', 'editable',
] as const
const SKILL_PACKAGE_ALLOWED_KEYS = new Set<string>([...SKILL_PACKAGE_REQUIRED_KEYS, 'error'])
const SKILL_ROOT_KEYS = ['source', 'path', 'enabled', 'editable', 'exists'] as const

function expectSkillPackageDto(row: SkillPackageDescriptor, label: string): void {
  const keys = Object.keys(row)
  for (const key of SKILL_PACKAGE_REQUIRED_KEYS) expect(keys, `${label} 缺键 ${key}`).toContain(key)
  expect(keys.filter((key) => !SKILL_PACKAGE_ALLOWED_KEYS.has(key)), `${label} 透出了 B1 不新增的键`).toEqual([])
  expect(keys.length, `${label} 键数应 ≤ 12`).toBeLessThanOrEqual(12)
}

function expectSkillRootDto(row: SkillRootDescriptor, label: string): void {
  expect(Object.keys(row).sort(), `${label} 必须恰为 5 键`).toEqual([...SKILL_ROOT_KEYS].sort())
}

describe('1119 B1：skill:* IPC 只回既有 DTO（12／5 键），不透出统一服务新增字段', () => {
  it('list/roots/set-root/set-package-enabled/trust-confirm/revoke 全部裁回 12 键／5 键投影', () => {
    const base = tempDir('sf-skill-ipc-dto')
    const project = join(base, 'skill', 'project')
    mkdirSync(project, { recursive: true })
    writeSkillPackage(project, 'probe-ok', {
      kind: 'skill',
      id: 'probe-ok',
      name: '探针技能',
      description: '正常包',
      version: '2.3.4',
    })
    writeSkillPackage(project, 'danger', {
      kind: 'skill',
      id: 'danger',
      name: '可执行包',
      description: '含脚本',
    }, { 'run.py': 'print("hi")\n' })
    writeSkillPackage(project, 'probe-bad', {
      kind: 'agent',
      id: 'probe-bad',
      name: '断件包',
      description: 'kind 错',
    })

    const provider = new SkillPackageProvider({
      roots: {
        project,
        custom: join(base, 'skill', 'custom'),
        user: join(base, 'skill', 'user'),
      },
      watch: false,
    })
    try {
      const service = createHarnessPackagesService(provider)
      const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
      registerSkillIpc(
        ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
          handlers.set(channel, fn)
        }) as never,
        {
          authStore: { currentUserId: () => 'user-1' },
          license: { requireAccess: (userId: string) => ({ userId }) },
          db: { listSkills: () => [], listCustomSkills: () => [] },
          packages: () => service,
        } as never,
      )
      const invoke = (channel: string, ...args: unknown[]): unknown =>
        handlers.get(channel)!({}, 'user-1', ...args)

      // 1) skill:list-packages —— 统一视图有 kind/version/unavailableReason，DTO 不得带出。
      const listed = invoke(IPC.skillListPackages) as SkillPackageDescriptor[]
      expect(listed.map((row) => row.id)).toEqual(expect.arrayContaining(['probe-ok', 'danger', 'probe-bad']))
      for (const row of listed) expectSkillPackageDto(row, `list:${row.id}`)
      const okRow = listed.find((row) => row.id === 'probe-ok')!
      expect(okRow).toMatchObject({ enabled: true, executable: false, trusted: true })
      expect(Object.keys(okRow)).toHaveLength(11)
      expect(Object.keys(okRow)).not.toContain('version')
      expect(Object.keys(okRow)).not.toContain('kind')
      const badRow = listed.find((row) => row.id === 'probe-bad')!
      expect(badRow.error).toMatch(/kind 必须是 skill/)
      expect(Object.keys(badRow), '坏包带 error 键时恰为 12 键').toHaveLength(12)
      const dangerBefore = listed.find((row) => row.id === 'danger')!
      expect(dangerBefore).toMatchObject({ enabled: false, trusted: false, executable: true })

      // 2) skill:roots
      const rootsBefore = invoke(IPC.skillRoots) as SkillRootDescriptor[]
      expect(rootsBefore).toHaveLength(3)
      for (const root of rootsBefore) expectSkillRootDto(root, `roots:${root.source}`)
      expect(rootsBefore.find((root) => root.source === 'project')).toMatchObject({ enabled: true, exists: true })

      // 3) skill:set-root（enabled 与 path 两条分支都经统一服务 'skill' kind）
      const enabledRoots = invoke(IPC.skillSetRoot, 'custom', { enabled: true }) as SkillRootDescriptor[]
      for (const root of enabledRoots) expectSkillRootDto(root, `set-root-enabled:${root.source}`)
      expect(enabledRoots.find((root) => root.source === 'custom')?.enabled).toBe(true)
      const nextCustom = join(base, 'skill', 'custom-next')
      const movedRoots = invoke(IPC.skillSetRoot, 'custom', { path: nextCustom }) as SkillRootDescriptor[]
      for (const root of movedRoots) expectSkillRootDto(root, `set-root-path:${root.source}`)
      expect(movedRoots.find((root) => root.source === 'custom')?.path).toBe(nextCustom)

      // 4) skill:trust-confirm → 可执行包变可信、启用；返回列表仍裁回 12 键。
      const confirmed = invoke(IPC.skillConfirmTrust, 'danger', dangerBefore.hash) as SkillPackageDescriptor[]
      for (const row of confirmed) expectSkillPackageDto(row, `confirm:${row.id}`)
      expect(confirmed.find((row) => row.id === 'danger')).toMatchObject({ enabled: true, trusted: true })
      expect(Object.keys(confirmed.find((row) => row.id === 'danger')!)).not.toContain('unavailableReason')

      // 5) skill:set-package-enabled → 停用普通包；返回列表仍裁回 12 键。
      const disabled = invoke(IPC.skillSetPackageEnabled, 'probe-ok', false) as SkillPackageDescriptor[]
      for (const row of disabled) expectSkillPackageDto(row, `set-enabled:${row.id}`)
      expect(disabled.find((row) => row.id === 'probe-ok')?.enabled).toBe(false)

      // 6) skill:trust-revoke → 撤销可执行包信任并停用；返回列表仍裁回 12 键。
      const revoked = invoke(IPC.skillRevokeTrust, 'danger') as SkillPackageDescriptor[]
      for (const row of revoked) expectSkillPackageDto(row, `revoke:${row.id}`)
      expect(revoked.find((row) => row.id === 'danger')).toMatchObject({ enabled: false, trusted: false })
      expect(Object.keys(revoked.find((row) => row.id === 'danger')!)).not.toContain('unavailableReason')
    } finally {
      provider.dispose()
    }
  })
})
