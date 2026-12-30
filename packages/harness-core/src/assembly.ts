/**
 * Harness 内核装配契约（I-02 空壳）。
 *
 * 本文件只做纯计算：Profile → Bundle 选择、插件去重、Patch 覆盖与问题收集。
 * 不依赖 Cordis、Electron 或任何系统能力；Cordis 根上下文在 I-03 接入。
 */
import {
  HARNESS_PLUGIN_DESCRIPTORS,
  isPluginKind,
  isPluginSource,
  isPluginTrustTier,
  isSemver,
  type ConfigFieldSpec,
  type PluginDescriptor,
  type PluginSource,
  type ResolvedPluginDescriptor,
} from './plugin-descriptor.ts'

export const HARNESS_PLUGIN_IDS = [
  'runtime-core',
  'store-workspace-db',
  'auth-bridge',
  'audit-jsonl',
  'confirm-native',
  'llm-gateway',
  'comfy-gateway',
  'engine-comfyui',
  'skill-registry',
  'skill-provider-builtin',
  'skill-provider-custom',
  'skill-provider-extension',
  'tool-registry',
  'tool-comfy-image',
  'tool-llm-text',
  'agent-runtime',
  // 1098 R-01：四枚新角色预设插件（剧本／分镜／原画／网店运营），与 `AGENT_PRESET_MANIFEST` 尾序同集
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  // 1107：三枚新增用户面模式角色预设插件（视频博主／广告创意／小说创作），与 `AGENT_PRESET_MANIFEST` 尾序同集
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
  'transport-mcp',
  'transport-ipc',
  'policy-approval',
  'policy-quota',
  'policy-egress',
  'termination-verifier',
  'context-compaction',
  'dev-hmr',
] as const

export type HarnessPluginId = (typeof HARNESS_PLUGIN_IDS)[number]

/** 1134：治理插件（不可被 patch 关闭；desktop/dev profile 启动自检要求全部 ACTIVE）。 */
export const GOVERNANCE_PLUGIN_IDS = [
  'audit-jsonl',
  'policy-approval',
  'policy-quota',
  'policy-egress',
  'termination-verifier',
  'context-compaction',
] as const satisfies readonly HarnessPluginId[]

/** 1134：治理服务键（非治理插件不得 `provides` 这些键）。 */
export const GOVERNANCE_SERVICE_KEYS = ['audit', 'policy', 'compaction', 'termination'] as const

export function isGovernancePluginId(id: string): boolean {
  return (GOVERNANCE_PLUGIN_IDS as readonly string[]).includes(id)
}

export type HarnessProfile = 'desktop' | 'mcp-only' | 'dev'

export const HARNESS_PROFILES: readonly HarnessProfile[] = ['desktop', 'mcp-only', 'dev']

export interface PluginEntry {
  id: HarnessPluginId
  enabled?: boolean
  config?: Readonly<Record<string, unknown>>
}

export interface HarnessBundle {
  id: string
  plugins: readonly PluginEntry[]
}

export interface HarnessPatchEntry {
  id: string
  enabled?: boolean
  config?: Readonly<Record<string, unknown>>
}

export interface HarnessPatch {
  entries: readonly HarnessPatchEntry[]
}

export type AssemblyIssueCode =
  | 'unknown_bundle'
  | 'duplicate_plugin'
  | 'unknown_patch_target'
  | 'patch_id_mismatch'
  | 'plugin_missing'
  | 'plugin_failed'
  | 'plugin_pending'
  | 'governance_override'
  | 'governance_protected'

export interface AssemblyIssue {
  code: AssemblyIssueCode
  pluginId?: string
  message: string
}

export interface AssemblyResult {
  profile: HarnessProfile
  plugins: readonly PluginEntry[]
  /** 1127（1119 D-01）：已装配插件的物化描述符（source＝实际首现 bundle）。 */
  descriptors: readonly ResolvedPluginDescriptor[]
  issues: readonly AssemblyIssue[]
  ok: boolean
}

/** Profile 只决定装哪些 bundle；bundle 顺序即装配顺序。 */
export const PROFILE_BUNDLES: Readonly<Record<HarnessProfile, readonly string[]>> = {
  'desktop': ['governance-core', 'desktop-core', 'comfy', 'llm', 'agents', 'transport-desktop'],
  'mcp-only': ['mcp-core', 'comfy', 'transport-mcp'],
  'dev': ['governance-core', 'desktop-core', 'comfy', 'llm', 'agents', 'transport-desktop', 'dev-tools'],
}

export function isHarnessPluginId(value: unknown): value is HarnessPluginId {
  return typeof value === 'string' && (HARNESS_PLUGIN_IDS as readonly string[]).includes(value)
}

export function isHarnessProfile(value: unknown): value is HarnessProfile {
  return value === 'desktop' || value === 'mcp-only' || value === 'dev'
}

/**
 * 纯函数装配：不加载模块、不执行插件。
 * - bundle 缺失记为 unknown_bundle，继续装配其余；
 * - 同一插件出现两次记为 duplicate_plugin，保留先出现者；
 * - patch 指向未装配的插件记为 unknown_patch_target，不新增插件。
 */
export function resolveAssembly(
  profile: HarnessProfile,
  bundles: readonly HarnessBundle[],
  patch: HarnessPatch = { entries: [] },
  descriptors: Readonly<Record<string, PluginDescriptor>> = HARNESS_PLUGIN_DESCRIPTORS,
): AssemblyResult {
  const issues: AssemblyIssue[] = []
  const byId = new Map(bundles.map((bundle) => [bundle.id, bundle]))
  const ordered: PluginEntry[] = []
  const seen = new Set<HarnessPluginId>()
  const firstBundle = new Map<HarnessPluginId, string>()
  const descriptorOf = new Map<HarnessPluginId, PluginDescriptor>()

  for (const bundleId of PROFILE_BUNDLES[profile]) {
    const bundle = byId.get(bundleId)
    if (!bundle) {
      issues.push({ code: 'unknown_bundle', message: `bundle 未提供：${bundleId}` })
      continue
    }
    for (const entry of bundle.plugins) {
      if (seen.has(entry.id)) {
        issues.push({
          code: 'duplicate_plugin',
          pluginId: entry.id,
          message: `插件重复装配：${entry.id}（来自 ${bundleId}）`,
        })
        continue
      }
      seen.add(entry.id)
      const descriptor = descriptors[entry.id]
      if (!descriptor) {
        issues.push({
          code: 'plugin_missing',
          pluginId: entry.id,
          message: `描述符缺失：${entry.id}`,
        })
        continue
      }
      const descriptorProblem = pluginDescriptorProblem(entry.id, descriptor)
      if (descriptorProblem) {
        issues.push({
          code: 'plugin_failed',
          pluginId: entry.id,
          message: `插件描述符非法：${entry.id}：${descriptorProblem}`,
        })
        continue
      }
      const protectedKey = descriptor.capabilities.provides.find((key) =>
        (GOVERNANCE_SERVICE_KEYS as readonly string[]).includes(key),
      )
      if (protectedKey && !isGovernancePluginId(entry.id)) {
        issues.push({
          code: 'governance_protected',
          pluginId: entry.id,
          message: `插件 ${entry.id} 不得提供治理服务键：${protectedKey}`,
        })
        continue
      }
      const configProblem = pluginConfigProblem(entry.id, entry.config, descriptor)
      if (configProblem) {
        issues.push({ code: 'plugin_failed', pluginId: entry.id, message: configProblem })
        continue
      }
      firstBundle.set(entry.id, bundleId)
      descriptorOf.set(entry.id, descriptor)
      ordered.push({ ...entry, config: entry.config ? { ...entry.config } : undefined })
    }
  }

  const patched = ordered.map((entry) => ({ ...entry }))
  const blocked = new Set<HarnessPluginId>()
  for (const update of patch.entries) {
    const index = patched.findIndex((entry) => entry.id === update.id)
    if (index < 0) {
      issues.push({
        code: 'unknown_patch_target',
        pluginId: update.id,
        message: `patch 指向未装配的插件：${update.id}`,
      })
      continue
    }
    const current = patched[index]!
    const descriptor = descriptorOf.get(current.id)
    if (!descriptor) {
      issues.push({ code: 'plugin_failed', pluginId: current.id, message: `插件描述符缺失：${current.id}` })
      blocked.add(current.id)
      continue
    }
    const nextConfig = update.config ? { ...current.config, ...update.config } : current.config
    const configProblem = pluginConfigProblem(current.id, nextConfig, descriptor)
    if (configProblem) {
      issues.push({ code: 'plugin_failed', pluginId: current.id, message: configProblem })
      blocked.add(current.id)
      continue
    }
    if (update.enabled === false && isGovernancePluginId(current.id)) {
      issues.push({
        code: 'governance_override',
        pluginId: current.id,
        message: `治理插件不可被 patch 关闭：${current.id}`,
      })
      patched[index] = { ...current, config: nextConfig }
      continue
    }
    patched[index] = {
      ...current,
      ...(update.enabled === undefined ? {} : { enabled: update.enabled }),
      config: nextConfig,
    }
  }

  const materialized: ResolvedPluginDescriptor[] = []
  for (const entry of patched) {
    if (blocked.has(entry.id)) continue
    const descriptor = descriptorOf.get(entry.id)
    const bundleId = firstBundle.get(entry.id)
    if (!descriptor || !bundleId) continue
    const source = `bundle:${bundleId}` as PluginSource
    materialized.push({
      ...descriptor,
      source,
      enabled: entry.enabled !== false,
      ...(entry.config ? { config: { ...entry.config } } : {}),
    })
  }

  return {
    profile,
    plugins: patched.filter((entry) => !blocked.has(entry.id)),
    descriptors: materialized,
    issues,
    ok: issues.length === 0,
  }
}

export function formatAssemblyIssues(issues: readonly AssemblyIssue[]): string {
  return issues.map((issue) => `[${issue.code}] ${issue.message}`).join('\n')
}

/** 只启用被显式关闭以外的插件；默认启用。 */
export function enabledPlugins(result: AssemblyResult): readonly PluginEntry[] {
  return result.plugins.filter((entry) => entry.enabled !== false)
}

function pluginDescriptorProblem(id: string, value: PluginDescriptor): string | null {
  if (!value || typeof value !== 'object') return '描述符不是对象'
  if (value.id !== id) return `描述符 id 与键不符（${String(value.id)}）`
  if (!isPluginKind(value.kind)) return `kind 不在闭集：${String(value.kind)}`
  if (!isPluginTrustTier(value.trustTier)) return `trustTier 不在闭集：${String(value.trustTier)}`
  if (value.trustTier !== 'builtin') return `内置描述符 trustTier 必须为 builtin，实际 ${value.trustTier}`
  if (!isSemver(value.version)) return `version 不是 semver：${String(value.version)}`
  if (!isPluginSource(value.source)) return `source 形制非法：${String(value.source)}`
  const capabilities = value.capabilities
  if (
    !capabilities
    || !Array.isArray(capabilities.provides)
    || !Array.isArray(capabilities.inject)
    || capabilities.provides.some((name) => typeof name !== 'string')
    || capabilities.inject.some((name) => typeof name !== 'string')
  ) {
    return 'capabilities 必须是 provides/inject 字符串数组'
  }
  const fields = value.configSchema?.fields
  if (!Array.isArray(fields)) return 'configSchema.fields 必须是数组'
  const keys = new Set<string>()
  for (const field of fields) {
    const problem = configFieldProblem(field)
    if (problem) return problem
    if (keys.has(field.key)) return `configSchema 键重复：${field.key}`
    keys.add(field.key)
  }
  return null
}

function configFieldProblem(field: ConfigFieldSpec): string | null {
  if (!field || typeof field !== 'object' || typeof field.key !== 'string' || !field.key.trim()) {
    return 'configSchema 字段缺少 key'
  }
  if (field.type !== 'string' && field.type !== 'number' && field.type !== 'boolean' && field.type !== 'enum') {
    return `configSchema 字段类型非法：${field.key}`
  }
  if (field.optional !== undefined && typeof field.optional !== 'boolean') {
    return `configSchema optional 必须为布尔：${field.key}`
  }
  if (field.type === 'enum') {
    if (
      !Array.isArray(field.enumValues)
      || field.enumValues.length === 0
      || field.enumValues.some((item) => typeof item !== 'string')
    ) {
      return `enum 字段缺少 enumValues：${field.key}`
    }
  }
  return null
}

function pluginConfigProblem(
  id: string,
  config: Readonly<Record<string, unknown>> | undefined,
  descriptor: PluginDescriptor,
): string | null {
  if (!config) return null
  if (typeof config !== 'object' || Array.isArray(config)) return `插件配置必须是对象：${id}`
  const fields = new Map(descriptor.configSchema.fields.map((field) => [field.key, field]))
  for (const [key, value] of Object.entries(config)) {
    const field = fields.get(key)
    if (!field) return `未知 config 键：${id}.${key}`
    if (field.type === 'string' && typeof value !== 'string') return `config 类型非法：${id}.${key} 应为 string`
    if (field.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
      return `config 类型非法：${id}.${key} 应为 number`
    }
    if (field.type === 'boolean' && typeof value !== 'boolean') return `config 类型非法：${id}.${key} 应为 boolean`
    if (field.type === 'enum' && (typeof value !== 'string' || !field.enumValues?.includes(value))) {
      return `config 取值非法：${id}.${key}`
    }
  }
  return null
}
