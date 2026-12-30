/**
 * 1127（1119 D-01／B1）：编译期插件描述符目录。
 *
 * 描述符只描述「编译期内置插件」的身份、类别、来源、信任档与配置闭集；
 * 运行态的 enabled／fiber 状态／configKeys 由 `ctx.plugins` 只读投影。
 * 唯一信任根仍是 `HARNESS_PLUGIN_IDS`／`HARNESS_BUNDLES`／`PROFILE_BUNDLES`；
 * 本表不得被运行时输入扩展。
 */
import type { HarnessPluginId } from './assembly.ts'

export const PLUGIN_KINDS = [
  'service-provider',
  'tool',
  'skill-package',
  'agent-preset',
  'workflow-template',
  'model-adapter',
  'transport',
  'policy',
  'host-binding',
  'engine',
] as const

export type PluginKind = (typeof PLUGIN_KINDS)[number]

export const PLUGIN_TRUST_TIERS = [
  'builtin',
  'trusted-directory',
  'signed-executable',
  'untrusted',
] as const

export type PluginTrustTier = (typeof PLUGIN_TRUST_TIERS)[number]

export type PluginSource =
  | `bundle:${string}`
  | `dir:${string}:${string}`
  | `package:${string}@${string}`

export interface ConfigFieldSpec {
  key: string
  type: 'string' | 'number' | 'boolean' | 'enum'
  optional?: boolean
  enumValues?: readonly string[]
}

export interface PluginCapabilities {
  provides: readonly string[]
  inject: readonly string[]
}

export interface PluginDescriptor {
  id: string
  kind: PluginKind
  version: string
  capabilities: PluginCapabilities
  configSchema: { fields: readonly ConfigFieldSpec[] }
  trustTier: PluginTrustTier
  source: PluginSource
}

/** 物化后的描述符（装配结果用）：描述符＋运行态只读投影。 */
export interface ResolvedPluginDescriptor extends PluginDescriptor {
  enabled: boolean
  config?: Readonly<Record<string, unknown>>
}

export type PluginFiberStateView =
  | 'pending'
  | 'loading'
  | 'active'
  | 'failed'
  | 'disposed'
  | 'unloading'
  | 'absent'

export interface PluginDescriptorView {
  descriptor: PluginDescriptor
  enabled: boolean
  state: PluginFiberStateView
  /** 只投影配置键名，不投影配置值（配置可能含敏感值）。 */
  configKeys: readonly string[]
}

export interface HarnessPluginCatalog {
  /** 装配序（profile 展开序）。 */
  list(): readonly PluginDescriptorView[]
  get(id: string): PluginDescriptorView | undefined
  byKind(kind: PluginKind): readonly PluginDescriptorView[]
  /** 当前装配目录中出现的 kind（按闭集声明序去重）。 */
  kinds(): readonly PluginKind[]
  issues(): readonly PluginIssueView[]
}

/** 与 `AssemblyIssue` 结构等价，避免与 assembly 形成运行时循环。 */
export interface PluginIssueView {
  code: string
  pluginId?: string
  message: string
}

export const HARNESS_PLUGIN_VERSION = '0.1.0'

export function isPluginKind(value: unknown): value is PluginKind {
  return typeof value === 'string' && (PLUGIN_KINDS as readonly string[]).includes(value)
}

export function isPluginTrustTier(value: unknown): value is PluginTrustTier {
  return typeof value === 'string' && (PLUGIN_TRUST_TIERS as readonly string[]).includes(value)
}

const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

export function isSemver(value: unknown): value is string {
  return typeof value === 'string' && SEMVER.test(value)
}

const BUNDLE_SOURCE = /^bundle:.+$/
const DIR_SOURCE = /^dir:[^:]+:.+$/
const PACKAGE_SOURCE = /^package:.+@.+$/

export function isPluginSource(value: unknown): value is PluginSource {
  return typeof value === 'string'
    && (BUNDLE_SOURCE.test(value) || DIR_SOURCE.test(value) || PACKAGE_SOURCE.test(value))
}

/** `bundle:<bundleId>` 的 bundle id；非 bundle 来源返回 null。 */
export function bundleIdOfSource(source: PluginSource | string): string | null {
  return typeof source === 'string' && source.startsWith('bundle:') ? source.slice('bundle:'.length) : null
}

function descriptor(
  id: HarnessPluginId,
  kind: PluginKind,
  source: PluginSource,
  provides: readonly string[] = [],
  inject: readonly string[] = [],
  configSchema: readonly ConfigFieldSpec[] = [],
): PluginDescriptor {
  return {
    id,
    kind,
    version: HARNESS_PLUGIN_VERSION,
    capabilities: { provides, inject },
    configSchema: { fields: configSchema },
    trustTier: 'builtin',
    source,
  }
}

const PRESET_IDS = [
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
] as const satisfies readonly HarnessPluginId[]

/**
 * 31 枚内置插件（1134 D-09：新增 `termination-verifier`、`context-compaction`）。
 *
 * 2 枚空槽未入任何 bundle，其 `source` 记预期归属：
 * `tool-llm-text` → `bundle:llm`；`skill-provider-extension` → `bundle:desktop-core`。
 * 5 枚治理插件（`policy-approval`／`policy-quota`／`policy-egress`／`termination-verifier`／
 * `context-compaction`）归属 `bundle:governance-core`；`audit-jsonl` 仍在 `desktop-core`／`mcp-core`。
 */
export const HARNESS_PLUGIN_DESCRIPTORS: Readonly<Record<HarnessPluginId, PluginDescriptor>> = {
  'runtime-core': descriptor(
    'runtime-core',
    'service-provider',
    'bundle:desktop-core',
    ['harness'],
    ['skills', 'audit', 'confirm', 'comfy', 'engine', 'packages'],
  ),
  'store-workspace-db': descriptor('store-workspace-db', 'host-binding', 'bundle:desktop-core', ['store']),
  'auth-bridge': descriptor('auth-bridge', 'host-binding', 'bundle:desktop-core', ['auth']),
  'audit-jsonl': descriptor('audit-jsonl', 'host-binding', 'bundle:desktop-core', ['audit']),
  'confirm-native': descriptor('confirm-native', 'host-binding', 'bundle:desktop-core', ['confirm']),
  'llm-gateway': descriptor('llm-gateway', 'service-provider', 'bundle:llm', ['llm', 'models']),
  'comfy-gateway': descriptor('comfy-gateway', 'service-provider', 'bundle:comfy', ['comfy']),
  'engine-comfyui': descriptor('engine-comfyui', 'engine', 'bundle:comfy', ['engine']),
  'skill-registry': descriptor('skill-registry', 'service-provider', 'bundle:desktop-core', ['skills'], ['auth']),
  'skill-provider-builtin': descriptor(
    'skill-provider-builtin',
    'skill-package',
    'bundle:desktop-core',
    [],
    ['store', 'skills'],
  ),
  'skill-provider-custom': descriptor(
    'skill-provider-custom',
    'skill-package',
    'bundle:desktop-core',
    ['packages'],
    ['store', 'skills'],
  ),
  'skill-provider-extension': descriptor('skill-provider-extension', 'skill-package', 'bundle:desktop-core'),
  'tool-registry': descriptor('tool-registry', 'service-provider', 'bundle:desktop-core', ['tools']),
  'tool-comfy-image': descriptor(
    'tool-comfy-image',
    'tool',
    'bundle:comfy',
    [],
    ['tools', 'comfy', 'engine'],
  ),
  'tool-llm-text': descriptor('tool-llm-text', 'tool', 'bundle:llm', [], ['tools', 'llm']),
  'agent-runtime': descriptor(
    'agent-runtime',
    'service-provider',
    'bundle:agents',
    ['agents', 'runs', 'checkpoints'],
    ['harness', 'llm', 'auth', 'audit', 'models', 'packages'],
  ),
  ...Object.fromEntries(
    PRESET_IDS.map((id) => [id, descriptor(id, 'agent-preset', 'bundle:agents', [], ['agents'])]),
  ) as Record<(typeof PRESET_IDS)[number], PluginDescriptor>,
  'transport-mcp': descriptor('transport-mcp', 'transport', 'bundle:transport-desktop', ['mcp'], ['harness', 'audit']),
  'transport-ipc': descriptor('transport-ipc', 'transport', 'bundle:transport-desktop'),
  'policy-approval': descriptor(
    'policy-approval',
    'policy',
    'bundle:governance-core',
    ['policy'],
  ),
  'policy-quota': descriptor(
    'policy-quota',
    'policy',
    'bundle:governance-core',
    [],
    ['policy'],
    [{ key: 'maxToolCallsPerRun', type: 'number', optional: true }],
  ),
  'policy-egress': descriptor(
    'policy-egress',
    'policy',
    'bundle:governance-core',
    [],
    ['policy'],
    [{ key: 'denySend', type: 'boolean', optional: true }],
  ),
  'termination-verifier': descriptor(
    'termination-verifier',
    'policy',
    'bundle:governance-core',
    ['termination'],
    [],
    [{ key: 'defaultVerifierId', type: 'string', optional: true }],
  ),
  'context-compaction': descriptor(
    'context-compaction',
    'service-provider',
    'bundle:governance-core',
    ['compaction'],
    [],
    [
      { key: 'enabled', type: 'boolean', optional: true },
      { key: 'budgetTokens', type: 'number', optional: true },
      { key: 'activeWindow', type: 'number', optional: true },
    ],
  ),
  'dev-hmr': descriptor('dev-hmr', 'service-provider', 'bundle:dev-tools'),
}
