import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HARNESS_PLUGIN_DESCRIPTORS,
  HARNESS_PLUGIN_IDS,
  PLUGIN_KINDS,
  PLUGIN_TRUST_TIERS,
  createHarnessKernel,
  isPluginKind,
  isPluginSource,
  isPluginTrustTier,
  resolveAssembly,
  type HarnessBundle,
  type HarnessPluginId,
  type PluginDescriptor,
} from '../src/index.ts'

/**
 * 1127（1119 D-01／B1）：插件描述符目录、装配校验与 `ctx.plugins` 只读投影。
 */

test('描述符目录键集 ≡ HARNESS_PLUGIN_IDS；每枚 7 字段闭集且内置一律 builtin', () => {
  assert.deepEqual(Object.keys(HARNESS_PLUGIN_DESCRIPTORS).sort(), [...HARNESS_PLUGIN_IDS].sort())
  for (const id of HARNESS_PLUGIN_IDS) {
    const descriptor = HARNESS_PLUGIN_DESCRIPTORS[id]
    assert.equal(descriptor.id, id)
    assert.ok(isPluginKind(descriptor.kind), `${id} kind 不在闭集`)
    assert.ok(PLUGIN_KINDS.includes(descriptor.kind))
    assert.ok(isPluginTrustTier(descriptor.trustTier))
    assert.ok(PLUGIN_TRUST_TIERS.includes(descriptor.trustTier))
    assert.equal(descriptor.trustTier, 'builtin')
    assert.match(descriptor.version, /^\d+\.\d+\.\d+/)
    assert.ok(isPluginSource(descriptor.source), `${id} source 形制非法`)
    assert.ok(Array.isArray(descriptor.capabilities.provides))
    assert.ok(Array.isArray(descriptor.capabilities.inject))
    assert.ok(Array.isArray(descriptor.configSchema.fields))
  }
  assert.deepEqual([...PLUGIN_KINDS], [
    'service-provider', 'tool', 'skill-package', 'agent-preset', 'workflow-template',
    'model-adapter', 'transport', 'policy', 'host-binding', 'engine',
  ])
})

test('内置描述符的来源与类别：2 枚空槽记预期归属、治理归 governance-core、预设归 agents、传输按首现 bundle', () => {
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['runtime-core'].source, 'bundle:desktop-core')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['runtime-core'].kind, 'service-provider')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['store-workspace-db'].kind, 'host-binding')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['engine-comfyui'].kind, 'engine')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['transport-mcp'].source, 'bundle:transport-desktop')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['transport-mcp'].kind, 'transport')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['tool-llm-text'].source, 'bundle:llm')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['tool-llm-text'].kind, 'tool')
  for (const id of ['policy-approval', 'policy-quota', 'policy-egress', 'termination-verifier', 'context-compaction'] as const) {
    assert.equal(HARNESS_PLUGIN_DESCRIPTORS[id].source, 'bundle:governance-core')
  }
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['skill-provider-extension'].source, 'bundle:desktop-core')
  assert.equal(HARNESS_PLUGIN_DESCRIPTORS['skill-provider-custom'].kind, 'skill-package')
  assert.deepEqual(HARNESS_PLUGIN_DESCRIPTORS['skill-provider-custom'].capabilities.provides, ['packages'])
  const presets = HARNESS_PLUGIN_IDS.filter((id) => id.startsWith('agent-') && id !== 'agent-runtime')
  for (const id of presets) {
    assert.equal(HARNESS_PLUGIN_DESCRIPTORS[id].kind, 'agent-preset')
    assert.equal(HARNESS_PLUGIN_DESCRIPTORS[id].source, 'bundle:agents')
    assert.deepEqual(HARNESS_PLUGIN_DESCRIPTORS[id].capabilities.inject, ['agents'])
  }
})

const bundles: HarnessBundle[] = [
  { id: 'governance-core', plugins: [] },
  { id: 'desktop-core', plugins: [{ id: 'runtime-core' }, { id: 'store-workspace-db' }, { id: 'tool-registry' }] },
  { id: 'comfy', plugins: [] },
  { id: 'llm', plugins: [] },
  { id: 'agents', plugins: [] },
  { id: 'transport-desktop', plugins: [] },
]

test('resolveAssembly 消费描述符：source 按实际首现 bundle 派生，descriptors 含 disabled 但排除未入 bundle 空槽', () => {
  const result = resolveAssembly('desktop', bundles, { entries: [{ id: 'tool-registry', enabled: false }] })
  assert.equal(result.ok, true)
  assert.deepEqual(result.plugins.map((entry) => entry.id), ['runtime-core', 'store-workspace-db', 'tool-registry'])
  assert.deepEqual(result.descriptors.map((item) => item.id), ['runtime-core', 'store-workspace-db', 'tool-registry'])
  const registry = result.descriptors.find((item) => item.id === 'tool-registry')!
  assert.equal(registry.enabled, false)
  const runtime = result.descriptors.find((item) => item.id === 'runtime-core')!
  assert.equal(runtime.source, 'bundle:desktop-core')
  // 2 枚空槽未入任何 bundle：不在组装结果，但仍在目录里。
  assert.equal(result.descriptors.some((item) => item.id === 'tool-llm-text'), false)
  assert.ok(HARNESS_PLUGIN_DESCRIPTORS['tool-llm-text'])
})

test('resolveAssembly 校验：描述符缺失→plugin_missing；非法描述符/未知 config 键→plugin_failed 并跳过', () => {
  const base = HARNESS_PLUGIN_DESCRIPTORS['runtime-core']
  const custom: Record<string, PluginDescriptor> = {
    ...HARNESS_PLUGIN_DESCRIPTORS,
    'runtime-core': { ...base, configSchema: { fields: [{ key: 'mode', type: 'enum', enumValues: ['a', 'b'] }] } },
  }
  const ok = resolveAssembly('desktop', bundles, { entries: [{ id: 'runtime-core', config: { mode: 'a' } }] }, custom)
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.descriptors.find((item) => item.id === 'runtime-core')?.config, { mode: 'a' })

  const unknownConfig = resolveAssembly('desktop', bundles, { entries: [{ id: 'runtime-core', config: { nope: 1 } }] }, custom)
  assert.equal(unknownConfig.ok, false)
  assert.ok(unknownConfig.issues.some((issue) => issue.code === 'plugin_failed' && issue.pluginId === 'runtime-core'))
  assert.equal(unknownConfig.plugins.some((entry) => entry.id === 'runtime-core'), false)

  const badKind = resolveAssembly('desktop', bundles, { entries: [] }, {
    ...custom,
    'runtime-core': { ...base, kind: 'bogus' as never },
  })
  assert.ok(badKind.issues.some((issue) => issue.code === 'plugin_failed' && /kind/.test(issue.message)))
  assert.equal(badKind.descriptors.some((item) => item.id === 'runtime-core'), false)

  const missing: Record<string, PluginDescriptor> = { ...custom }
  delete missing['store-workspace-db']
  const missingResult = resolveAssembly('desktop', bundles, { entries: [] }, missing)
  assert.equal(missingResult.ok, false)
  assert.ok(missingResult.issues.some((issue) => issue.code === 'plugin_missing' && /描述符缺失/.test(issue.message)))
  assert.equal(missingResult.plugins.some((entry) => entry.id === 'store-workspace-db'), false)
  assert.equal(missingResult.issues.some((issue) => issue.code === 'plugin_failed'), false)
})

test('ctx.plugins：装配序只读列表、byKind、kinds、configKeys 只含键名不含值、state 来自 fiber', async () => {
  const base = HARNESS_PLUGIN_DESCRIPTORS['runtime-core']
  const descriptors: Readonly<Record<string, PluginDescriptor>> = {
    ...HARNESS_PLUGIN_DESCRIPTORS,
    'runtime-core': {
      ...base,
      configSchema: { fields: [{ key: 'mode', type: 'string' }] },
    },
  }
  const kernel = await createHarnessKernel({
    profile: 'desktop',
    bundles: [
      { id: 'governance-core', plugins: [] },
      { id: 'desktop-core', plugins: [{ id: 'runtime-core', config: { mode: 'top-secret-value' } }, { id: 'store-workspace-db' }] },
      { id: 'comfy', plugins: [] },
      { id: 'llm', plugins: [] },
      { id: 'agents', plugins: [] },
      { id: 'transport-desktop', plugins: [] },
    ],
    descriptors,
    plugins: {
      'runtime-core': { component: { name: 'runtime-core', apply() {} } },
      'store-workspace-db': { component: { name: 'store', apply() {} } },
    },
  })
  try {
    const catalog = kernel.context.get('plugins') as unknown as {
      list(): readonly { descriptor: { id: string }; enabled: boolean; state: string; configKeys: readonly string[] }[]
      get(id: string): { descriptor: { id: string } } | undefined
      byKind(kind: string): Array<{ descriptor: { id: string } }>
      kinds(): string[]
      issues(): unknown[]
    }
    assert.ok(catalog, 'context.plugins 必须由内核根上下文提供')
    assert.deepEqual(catalog.list().map((view) => view.descriptor.id), ['runtime-core', 'store-workspace-db'])
    assert.equal(catalog.get('runtime-core')?.descriptor.id, 'runtime-core')
    assert.equal(catalog.get('nope'), undefined)
    assert.equal(catalog.list()[0]?.state, 'active')
    assert.deepEqual(catalog.list()[0]?.configKeys, ['mode'])
    assert.equal(JSON.stringify(catalog.list()).includes('top-secret-value'), false, '配置值不得进入只读投影')
    assert.deepEqual(catalog.byKind('service-provider').map((view) => view.descriptor.id), ['runtime-core'])
    assert.deepEqual(catalog.kinds(), ['service-provider', 'host-binding'])
    assert.deepEqual(catalog.issues(), [])
  } finally {
    await kernel.dispose()
  }
})

test('内核装配遇到描述符非法时 fail-closed：issues 带 plugin_failed 且不加载该插件', async () => {
  const kernel = await createHarnessKernel({
    profile: 'desktop',
    bundles: [
      { id: 'governance-core', plugins: [] },
      { id: 'desktop-core', plugins: [{ id: 'runtime-core' }] },
      { id: 'comfy', plugins: [] },
      { id: 'llm', plugins: [] },
      { id: 'agents', plugins: [] },
      { id: 'transport-desktop', plugins: [] },
    ],
    descriptors: {
      ...HARNESS_PLUGIN_DESCRIPTORS,
      'runtime-core': { ...HARNESS_PLUGIN_DESCRIPTORS['runtime-core'], version: 'not-semver' },
    },
    plugins: { 'runtime-core': { component: { name: 'runtime-core', apply() {} } } },
  })
  try {
    assert.ok(kernel.issues.some((issue) => issue.code === 'plugin_failed' && issue.pluginId === 'runtime-core'))
    assert.equal(kernel.fibers.has('runtime-core' as HarnessPluginId), false)
  } finally {
    await kernel.dispose()
  }
})
