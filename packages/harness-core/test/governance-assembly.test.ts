import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GOVERNANCE_PLUGIN_IDS,
  GOVERNANCE_SERVICE_KEYS,
  HARNESS_PLUGIN_DESCRIPTORS,
  HARNESS_PLUGIN_IDS,
  PROFILE_BUNDLES,
  enabledPlugins,
  resolveAssembly,
  type HarnessBundle,
} from '../src/index.ts'

/** 1134 I-05（AC-07）：治理装配的计数、patch 护栏与受保护服务键。 */

const bundles: HarnessBundle[] = [
  { id: 'governance-core', plugins: GOVERNANCE_PLUGIN_IDS.filter((id) => id !== 'audit-jsonl').map((id) => ({ id })) },
  { id: 'desktop-core', plugins: [{ id: 'audit-jsonl' }, { id: 'runtime-core' }] },
  { id: 'comfy', plugins: [] },
  { id: 'llm', plugins: [] },
  { id: 'agents', plugins: [] },
  { id: 'transport-desktop', plugins: [] },
]

test('计数：HARNESS_PLUGIN_IDS 31、治理插件 6、治理服务键 4、profile 顺序与成员', () => {
  assert.equal(HARNESS_PLUGIN_IDS.length, 31)
  assert.equal(new Set(HARNESS_PLUGIN_IDS).size, 31)
  assert.deepEqual([...GOVERNANCE_PLUGIN_IDS].sort(), [
    'audit-jsonl',
    'context-compaction',
    'policy-approval',
    'policy-egress',
    'policy-quota',
    'termination-verifier',
  ])
  assert.deepEqual([...GOVERNANCE_SERVICE_KEYS], ['audit', 'policy', 'compaction', 'termination'])
  assert.deepEqual([...PROFILE_BUNDLES.desktop], [
    'governance-core',
    'desktop-core',
    'comfy',
    'llm',
    'agents',
    'transport-desktop',
  ])
  assert.deepEqual([...PROFILE_BUNDLES.dev], [...PROFILE_BUNDLES.desktop, 'dev-tools'])
  assert.deepEqual([...PROFILE_BUNDLES['mcp-only']], ['mcp-core', 'comfy', 'transport-mcp'])
})

test('patch 尝试禁用任一治理插件 → governance_override，插件保持启用', () => {
  for (const id of ['audit-jsonl', 'policy-approval'] as const) {
    const result = resolveAssembly('desktop', bundles, { entries: [{ id, enabled: false }] })
    assert.equal(result.ok, false)
    assert.ok(result.issues.some((issue) => issue.code === 'governance_override' && issue.pluginId === id))
    const entry = result.plugins.find((plugin) => plugin.id === id)
    assert.ok(entry, `${id} 必须仍在装配表内`)
    assert.notEqual(entry.enabled, false, `${id} 不得被 patch 关闭`)
    assert.ok(enabledPlugins(result).some((plugin) => plugin.id === id))
  }
})

test('非治理插件提供治理服务键 → governance_protected 并被排除装配', () => {
  const descriptors = {
    ...HARNESS_PLUGIN_DESCRIPTORS,
    'runtime-core': {
      ...HARNESS_PLUGIN_DESCRIPTORS['runtime-core'],
      capabilities: { provides: ['policy'], inject: [] },
    },
  }
  const result = resolveAssembly('desktop', bundles, { entries: [] }, descriptors)
  assert.equal(result.ok, false)
  assert.ok(result.issues.some((issue) => issue.code === 'governance_protected' && issue.pluginId === 'runtime-core'))
  assert.equal(result.plugins.some((plugin) => plugin.id === 'runtime-core'), false)
  assert.equal(result.descriptors.some((descriptor) => descriptor.id === 'runtime-core'), false)
})

test('描述符配置面：治理插件声明可配键与来源', () => {
  assert.deepEqual(HARNESS_PLUGIN_DESCRIPTORS['policy-approval'].configSchema.fields, [])
  assert.deepEqual(
    HARNESS_PLUGIN_DESCRIPTORS['policy-quota'].configSchema.fields.map((field) => field.key),
    ['maxToolCallsPerRun'],
  )
  assert.deepEqual(
    HARNESS_PLUGIN_DESCRIPTORS['policy-egress'].configSchema.fields.map((field) => field.key),
    ['denySend'],
  )
  assert.deepEqual(
    HARNESS_PLUGIN_DESCRIPTORS['termination-verifier'].configSchema.fields.map((field) => field.key),
    ['defaultVerifierId'],
  )
  assert.deepEqual(
    HARNESS_PLUGIN_DESCRIPTORS['context-compaction'].configSchema.fields.map((field) => field.key),
    ['enabled', 'budgetTokens', 'activeWindow'],
  )
  for (const id of ['policy-approval', 'policy-quota', 'policy-egress', 'termination-verifier', 'context-compaction'] as const) {
    assert.equal(HARNESS_PLUGIN_DESCRIPTORS[id].source, 'bundle:governance-core')
  }
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['audit-jsonl'].source, 'bundle:desktop-core')
})
