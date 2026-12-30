import { describe, expect, it, vi } from 'vitest'
import {
  GOVERNANCE_PLUGIN_IDS,
  HARNESS_PLUGIN_IDS,
  PROFILE_BUNDLES,
  resolveAssembly,
  type HarnessPluginId,
  type HarnessPluginTable,
} from '@soforge/harness-core'
import { createInfrastructurePlugins } from '@host/main/harness-bindings'
import { createGovernancePlugins } from '@host/main/harness-governance-plugins'
import { createHarnessKernelHost } from '@host/main/harness-kernel-host'
import { HARNESS_BUNDLES } from '@host/main/harness-bundles'

const INFRA_IDS: readonly HarnessPluginId[] = ['store-workspace-db', 'auth-bridge', 'audit-jsonl', 'confirm-native']
const GOVERNANCE_IDS: readonly HarnessPluginId[] = [
  'policy-approval',
  'policy-quota',
  'policy-egress',
  'termination-verifier',
  'context-compaction',
]

function infraHost(table: HarnessPluginTable) {
  return createHarnessKernelHost(table, {
    bundles: PROFILE_BUNDLES.desktop.map((id) => ({
      id,
      plugins: id === 'desktop-core'
        ? INFRA_IDS.map((pluginId) => ({ id: pluginId }))
        : id === 'governance-core'
          ? GOVERNANCE_IDS.map((pluginId) => ({ id: pluginId }))
          : [],
    })),
  })
}

function bindings() {
  const db = {
    listSkills: () => [],
    listCustomSkills: () => [],
  }
  return {
    ...createGovernancePlugins(),
    ...createInfrastructurePlugins({
      db: db as never,
      authStore: { currentUserId: () => 'user-1' },
      license: { requireAccess: (userId) => ({ userId }) },
      auditStore: { audit: vi.fn(), auditRequired: vi.fn() } as never,
      confirm: async () => true,
    }),
  }
}

describe('内核宿主生命周期', () => {
  it('桌面 Profile 引用的每个 bundle 都有真实插件成员', () => {
    for (const id of PROFILE_BUNDLES.desktop) {
      const bundle = HARNESS_BUNDLES.find((candidate) => candidate.id === id)
      expect(bundle, id).toBeDefined()
      expect(bundle!.plugins.length, id).toBeGreaterThan(0)
    }
    const desktopIds = PROFILE_BUNDLES.desktop.flatMap((id) =>
      HARNESS_BUNDLES.find((bundle) => bundle.id === id)!.plugins.map((entry) => entry.id),
    )
    expect(desktopIds).toContain('transport-ipc')
    expect(desktopIds).toContain('transport-mcp')
    // 1127 I-08：`agent-character` 等 8 枚资产角色插件已摘出装配（改挂 `kind: skill` 角色 Skill 包），
    // 桌面 profile 在 agents bundle 里的在册成员改由 `agent-runtime` 钉住。
    expect(desktopIds).toContain('agent-runtime')
    expect(desktopIds).not.toContain('dev-hmr')
  })
  it('dev 与 mcp-only profile 只选择各自真实 bundle 成员', () => {
    const dev = resolveAssembly('dev', HARNESS_BUNDLES)
    const mcp = resolveAssembly('mcp-only', HARNESS_BUNDLES)
    expect(dev.issues).toEqual([])
    expect(dev.plugins.map((entry) => entry.id)).toContain('dev-hmr')
    expect(mcp.issues).toEqual([])
    expect(mcp.plugins.map((entry) => entry.id)).toEqual(expect.arrayContaining([
      'runtime-core', 'comfy-gateway', 'tool-comfy-image', 'transport-mcp',
    ]))
    expect(mcp.plugins.map((entry) => entry.id)).not.toContain('transport-ipc')
    expect(mcp.plugins.map((entry) => entry.id)).not.toContain('agent-runtime')
  })

  it('启动后四个基础设施插件与五枚治理插件 ACTIVE，停止后收敛且可重复停止', async () => {
    const host = infraHost(bindings())
    expect(host.status().state).toBe('idle')

    const running = await host.start()
    expect(running.state).toBe('running')
    expect(running.plugins).toBe(9)
    expect(running.active).toBe(9)
    expect(running.services).toEqual({
      store: true,
      auth: true,
      audit: true,
      confirm: true,
      skills: false,
      harness: false,
      tools: false,
      llm: false,
      comfy: false,
      engine: false,
      mcp: false,
      agents: false,
      plugins: true,
      packages: false,
      // 1127 I-01/I-10：`ctx.runs`（RunScheduler）是第 15 枚服务位；只装 infra 四件时不提供。
      runs: false,
      models: false,
      checkpoints: false,
      policy: true,
      termination: true,
      compaction: true,
    })
    expect(running.issues).toEqual([])

    await host.stop()
    expect(host.status().state).toBe('stopped')
    expect(host.status().active).toBe(0)
    await expect(host.stop()).resolves.toBeUndefined()
  })

  it('停止后可重新启动', async () => {
    const host = infraHost(bindings())
    await host.start()
    await host.stop()
    const again = await host.start()
    expect(again.state).toBe('running')
    expect(again.services.store).toBe(true)
    await host.stop()
  })

  it('缺少关键插件时整体失败，不留下半装配内核', async () => {
    const host = createHarnessKernelHost({})
    const status = await host.start()
    expect(status.state).toBe('failed')
    expect(status.active).toBe(0)
    expect(status.issues.some((issue) => issue.code === 'plugin_missing')).toBe(true)
    expect(status.services).toEqual({
      store: false,
      auth: false,
      audit: false,
      confirm: false,
      skills: false,
      harness: false,
      tools: false,
      llm: false,
      comfy: false,
      engine: false,
      mcp: false,
      agents: false,
      plugins: true,
      packages: false,
      runs: false, // 同上：半装配内核不提供 `ctx.runs`
      models: false,
      checkpoints: false,
      policy: false,
      termination: false,
      compaction: false,
    })
    await host.stop()
  })

  it('启动过程中停止不会留下运行中的内核', async () => {
    const host = infraHost(bindings())
    const starting = host.start()
    const stopping = host.stop()
    await starting
    await stopping
    expect(host.status().state).toBe('stopped')
    expect(host.status().active).toBe(0)
  })

  it('卸载插件后状态动态重算，不保留启动快照', async () => {
    const host = infraHost(bindings())
    await host.start()

    await host.disposePlugin('store-workspace-db')

    expect(host.pluginStates()).not.toHaveProperty('store-workspace-db')
    expect(host.status().active).toBe(8)
    expect(host.status().services.store).toBe(false)
    await host.stop()
  })

  it('关键依赖 PENDING 时启动失败，不报告 running', async () => {
    const table = bindings()
    table['store-workspace-db'] = {
      component: {
        name: 'store-pending',
        inject: ['missing-service'],
        apply() {},
      },
    }
    const host = infraHost(table)

    const status = await host.start()

    expect(status.state).toBe('failed')
    expect(status.active).toBe(0)
    expect(status.issues.some((issue) => issue.code === 'plugin_pending')).toBe(true)
    await host.stop()
  })

  it('reloadPlugin 仅在运行中可用，重载后服务恢复且状态可见', async () => {
    const host = infraHost(bindings())
    await expect(host.reloadPlugin('store-workspace-db')).rejects.toThrow(/未运行/)

    await host.start()
    const state = await host.reloadPlugin('store-workspace-db')
    expect(state).toBe('ACTIVE')
    expect(host.pluginStates()).toMatchObject({ 'store-workspace-db': 'ACTIVE' })
    expect(host.status().services.store).toBe(true)

    await host.stop()
    expect(host.pluginStates()).toBeNull()
    await expect(host.reloadPlugin('store-workspace-db')).rejects.toThrow(/未运行/)
  })

  it('1134 D-09：编译期计数与 profile 装配规模（31 插件 id／6 治理 id／9 bundle／28-29-13）', () => {
    expect(HARNESS_PLUGIN_IDS).toHaveLength(31)
    expect(GOVERNANCE_PLUGIN_IDS).toHaveLength(6)
    expect(GOVERNANCE_PLUGIN_IDS).toEqual([
      'audit-jsonl',
      'policy-approval',
      'policy-quota',
      'policy-egress',
      'termination-verifier',
      'context-compaction',
    ])
    expect(HARNESS_BUNDLES).toHaveLength(9)
    const counts = Object.fromEntries(
      (['desktop', 'dev', 'mcp-only'] as const).map((profile) => {
        const assembly = resolveAssembly(profile, HARNESS_BUNDLES)
        expect(assembly.issues, profile).toEqual([])
        return [profile, assembly.plugins.length]
      }),
    )
    expect(counts).toEqual({ desktop: 28, dev: 29, 'mcp-only': 13 })
    // 5 枚治理插件都在 governance-core，audit-jsonl 留在 desktop-core／mcp-core
    const governanceBundle = HARNESS_BUNDLES.find((bundle) => bundle.id === 'governance-core')!
    expect(governanceBundle.plugins.map((entry) => entry.id)).toEqual([
      'policy-approval',
      'policy-quota',
      'policy-egress',
      'termination-verifier',
      'context-compaction',
    ])
    for (const core of ['desktop-core', 'mcp-core']) {
      const ids = HARNESS_BUNDLES.find((bundle) => bundle.id === core)!.plugins.map((entry) => entry.id)
      expect(ids, core).toContain('audit-jsonl')
      expect(ids, core).not.toContain('policy-quota')
    }
  })

  it('1134 启动自检：desktop 缺一枚治理插件时整体 failed、active 归零并点名 governance_protected', async () => {
    const bundles = PROFILE_BUNDLES.desktop.map((id) => ({
      id,
      plugins: id === 'desktop-core'
        ? INFRA_IDS.map((pluginId) => ({ id: pluginId }))
        : id === 'governance-core'
          ? GOVERNANCE_IDS.filter((pluginId) => pluginId !== 'policy-quota').map((pluginId) => ({ id: pluginId }))
          : [],
    }))
    const host = createHarnessKernelHost(bindings(), { bundles })

    const status = await host.start()
    expect(status.state).toBe('failed')
    expect(status.active).toBe(0)
    expect(status.issues).toContainEqual(expect.objectContaining({
      code: 'governance_protected',
      pluginId: 'policy-quota',
    }))
    expect(host.pluginStates()).toBeNull()
    await host.stop()
  })

  it('1134 治理保护：patch 关闭治理插件被拒（governance_override）且该插件仍留在装配中', () => {
    const patched = resolveAssembly(
      'desktop',
      PROFILE_BUNDLES.desktop.map((id) => ({
        id,
        plugins: id === 'governance-core'
          ? GOVERNANCE_IDS.map((pluginId) => ({ id: pluginId }))
          : [],
      })),
      { entries: [{ id: 'termination-verifier', enabled: false }] },
    )
    expect(patched.issues).toContainEqual(expect.objectContaining({
      code: 'governance_override',
      pluginId: 'termination-verifier',
    }))
    expect(patched.plugins.some((entry) => entry.id === 'termination-verifier' && entry.enabled === false)).toBe(false)
  })

  it('1134 启动自检：mcp-only 只要求 audit-jsonl 活跃，缺治理插件不影响 running', async () => {
    const bundles = [
      { id: 'mcp-core', plugins: [{ id: 'audit-jsonl' as HarnessPluginId }] },
      { id: 'comfy', plugins: [] },
      { id: 'transport-mcp', plugins: [] },
    ]
    const host = createHarnessKernelHost(bindings(), { profile: 'mcp-only', bundles })

    const status = await host.start()
    expect(status.issues).toEqual([])
    expect(status.state).toBe('running')
    expect(status.plugins).toBe(1)
    expect(status.active).toBe(1)
    expect(status.services.audit).toBe(true)
    expect(status.services.policy).toBe(false)
    await host.stop()

    // 活跃审计缺失时 mcp-only 也失败关闭
    const missing = createHarnessKernelHost(bindings(), {
      profile: 'mcp-only',
      bundles: [{ id: 'mcp-core', plugins: [] }, { id: 'comfy', plugins: [] }, { id: 'transport-mcp', plugins: [] }],
    })
    const failed = await missing.start()
    expect(failed.state).toBe('failed')
    expect(failed.active).toBe(0)
    expect(failed.issues).toContainEqual(expect.objectContaining({
      code: 'governance_protected',
      pluginId: 'audit-jsonl',
    }))
    await missing.stop()
  })
})
