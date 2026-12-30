import { describe, expect, it } from 'vitest'
import {
  HARNESS_PLUGIN_DESCRIPTORS,
  HARNESS_PLUGIN_IDS,
  PLUGIN_KINDS,
  resolveAssembly,
} from '@soforge/harness-core'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { HARNESS_BUNDLES } from '@host/main/harness-bundles'

/**
 * 1127（1119 D-01／B1）：宿主装配面的事实源锁。
 *
 * 核心包的单测（`packages/harness-core/test/plugin-descriptor.test.ts`）只看 37 枚描述符自身；
 * 本件把**真实** `HARNESS_BUNDLES` 与 **真实** `AGENT_PRESET_MANIFEST` 接进来：
 * ① `agent-preset` 不是手抄清单——必须与预设清单（身份记录派生）逐 id 相等；
 *    资产型预设塌成 Skill 后清单 15→7，本件按清单动态推导，不写死枚数。
 * ② `resolveAssembly('desktop', HARNESS_BUNDLES)` 必须零 issue；物化 `source` 取该 id 在
 *    `HARNESS_BUNDLES` 定义序的**首现** bundle（`transport-mcp` 有两个 bundle 成员，首现是
 *    `transport-desktop`，不是同名 `transport-mcp` bundle）。
 * ③ 未入任何 bundle 的空槽（现 2 枚）仍在编译期目录里，但不得出现在装配结果。
 */

describe('1119 B1：内置插件描述符目录与真实 bundle／预设清单对齐', () => {
  it('描述符键集 ≡ HARNESS_PLUGIN_IDS，kind 全在 10 值闭集', () => {
    expect([...Object.keys(HARNESS_PLUGIN_DESCRIPTORS)].sort()).toEqual([...HARNESS_PLUGIN_IDS].sort())
    for (const id of HARNESS_PLUGIN_IDS) {
      const descriptor = HARNESS_PLUGIN_DESCRIPTORS[id]!
      expect(descriptor.id, id).toBe(id)
      expect(PLUGIN_KINDS, id).toContain(descriptor.kind)
      expect(descriptor.trustTier, id).toBe('builtin')
    }
  })

  it('agent-preset 描述符 id 集 === AGENT_PRESET_MANIFEST 的 preset id 集（枚数按清单动态推导）', () => {
    const manifestPresetIds = AGENT_PRESET_MANIFEST.map(({ preset }) => preset.descriptor.presetId)
    const manifestPluginIds = AGENT_PRESET_MANIFEST.map(({ pluginId }) => pluginId)
    expect(manifestPresetIds.length, '清单不应为空').toBeGreaterThan(0)
    expect(manifestPluginIds, 'pluginId 与 presetId 必须同值').toEqual(manifestPresetIds)

    const descriptorPresetIds = Object.values(HARNESS_PLUGIN_DESCRIPTORS)
      .filter((descriptor) => descriptor.kind === 'agent-preset')
      .map((descriptor) => descriptor.id)
    expect(descriptorPresetIds.length, 'agent-preset 不得混入重复 id').toBe(new Set(descriptorPresetIds).size)
    expect([...descriptorPresetIds].sort(), 'agent-preset 描述符必须与预设清单同集').toEqual([...manifestPresetIds].sort())
    // 清单里的每枚预设都必须是编译期插件 id，且不是运行时那枚 agent-runtime。
    for (const pluginId of manifestPluginIds) {
      expect(HARNESS_PLUGIN_IDS as readonly string[]).toContain(pluginId)
      expect(HARNESS_PLUGIN_DESCRIPTORS[pluginId as keyof typeof HARNESS_PLUGIN_DESCRIPTORS]?.kind).toBe('agent-preset')
    }
    expect(descriptorPresetIds).not.toContain('agent-runtime')
  })

  it('真实 HARNESS_BUNDLES：所有成员都在 id 闭集内，且 2 枚空槽未入任何 bundle', () => {
    const bundledIds = new Set<string>()
    for (const bundle of HARNESS_BUNDLES) {
      for (const entry of bundle.plugins) {
        expect(HARNESS_PLUGIN_IDS as readonly string[], `${bundle.id}:${entry.id}`).toContain(entry.id)
        bundledIds.add(entry.id)
      }
    }
    const unbundled = HARNESS_PLUGIN_IDS.filter((id) => !bundledIds.has(id))
    // 1134：治理五枚已入 governance-core；剩余 2 枚仍是「已声明未实现、未入 bundle」的空槽。
    expect(unbundled).toHaveLength(2)
    expect(unbundled).toEqual(expect.arrayContaining([
      'tool-llm-text',
      'skill-provider-extension',
    ]))
    for (const id of unbundled) {
      expect(HARNESS_PLUGIN_DESCRIPTORS[id], `${id} 必须在编译期目录里`).toBeDefined()
    }
    // 空槽的 source 是显式记录的**预期归属**（实际不入任何 bundle，故不参与物化）。
    expect(HARNESS_PLUGIN_DESCRIPTORS['tool-llm-text'].source).toBe('bundle:llm')
    expect(HARNESS_PLUGIN_DESCRIPTORS['skill-provider-extension'].source).toBe('bundle:desktop-core')
    for (const id of ['policy-approval', 'policy-quota', 'policy-egress', 'termination-verifier', 'context-compaction'] as const) {
      expect(HARNESS_PLUGIN_DESCRIPTORS[id].source).toBe('bundle:governance-core')
    }
  })

  it('resolveAssembly(desktop, HARNESS_BUNDLES)：零 issue，source 恰为定义序首现 bundle，空槽不入装配结果', () => {
    const result = resolveAssembly('desktop', HARNESS_BUNDLES)
    expect(result.issues).toEqual([])
    expect(result.ok).toBe(true)

    // 每枚 id 在 HARNESS_BUNDLES 定义序中的首次出现；与 profile 展开序无关。
    const appearances = new Map<string, string[]>()
    for (const bundle of HARNESS_BUNDLES) {
      for (const entry of bundle.plugins) {
        const list = appearances.get(entry.id) ?? []
        list.push(bundle.id)
        appearances.set(entry.id, list)
      }
    }
    const multiBundle = [...appearances.entries()].filter(([, bundles]) => bundles.length > 1)
    expect(multiBundle.length, '至少存在跨 bundle 成员，才能证首现规则有效').toBeGreaterThan(0)
    expect(multiBundle.some(([, bundles]) => bundles[0] !== bundles[bundles.length - 1])).toBe(true)

    expect(result.descriptors.map((descriptor) => descriptor.id)).toEqual(result.plugins.map((entry) => entry.id))
    for (const descriptor of result.descriptors) {
      const bundleIds = appearances.get(descriptor.id)
      expect(bundleIds, `${descriptor.id} 必须是某个 bundle 的成员`).toBeDefined()
      expect(descriptor.source, `${descriptor.id} 取定义序首现 bundle`).toBe(`bundle:${bundleIds![0]}`)
      expect(descriptor.trustTier).toBe('builtin')
      expect(descriptor.enabled).toBe(true)
    }
    // 首现规则的典型反例：transport-mcp 同时属于 transport-desktop 与 transport-mcp 两个 bundle，
    // 定义序首现是前者；store-workspace-db 同时属于 desktop-core 与 mcp-core，首现是 desktop-core。
    expect(result.descriptors.find((descriptor) => descriptor.id === 'transport-mcp')?.source).toBe('bundle:transport-desktop')
    expect(result.descriptors.find((descriptor) => descriptor.id === 'store-workspace-db')?.source).toBe('bundle:desktop-core')

    const bundledIds = new Set(appearances.keys())
    const unbundled = HARNESS_PLUGIN_IDS.filter((id) => !bundledIds.has(id))
    const materializedIds = new Set(result.descriptors.map((descriptor) => descriptor.id))
    for (const id of unbundled) {
      expect(materializedIds.has(id), `${id} 不得出现在装配结果 descriptors`).toBe(false)
      expect(HARNESS_PLUGIN_DESCRIPTORS[id], `${id} 仍在编译期目录`).toBeDefined()
    }
    expect(result.descriptors).toHaveLength(result.plugins.length)
  })
})
