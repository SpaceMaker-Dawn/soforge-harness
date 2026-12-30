import type { HarnessBundle, HarnessPluginId } from '@soforge/harness-core'

const entries = (ids: readonly HarnessPluginId[]) => ids.map((id) => ({ id }))

/**
 * 编译期 Bundle 事实源。Profile 只选择 bundle；具体成员在这里维护，
 * 宿主启动时不再另传一份插件 id 列表。
 */
export const HARNESS_BUNDLES: readonly HarnessBundle[] = [
  {
    id: 'governance-core',
    plugins: entries([
      'policy-approval',
      'policy-quota',
      'policy-egress',
      'termination-verifier',
      'context-compaction',
    ]),
  },
  {
    id: 'desktop-core',
    plugins: entries([
      'store-workspace-db',
      'auth-bridge',
      'audit-jsonl',
      'confirm-native',
      'skill-registry',
      'skill-provider-builtin',
      'skill-provider-custom',
      'runtime-core',
      'tool-registry',
    ]),
  },
  { id: 'comfy', plugins: entries(['comfy-gateway', 'engine-comfyui', 'tool-comfy-image']) },
  { id: 'llm', plugins: entries(['llm-gateway']) },
  {
    id: 'agents',
    plugins: entries([
      'agent-runtime',
      // 1098 R-01：四枚新角色预设插件（与 `AGENT_PRESET_MANIFEST` 尾序同集）
      'agent-script',
      'agent-storyboard',
      'agent-artist',
      'agent-retail-ops',
      // 1107：三枚新增用户面模式角色预设插件（与 `AGENT_PRESET_MANIFEST` 尾序同集）
      'agent-video-blogger',
      'agent-ad-creative',
      'agent-novelist',
    ]),
  },
  // 桌面宿主同时提供 IPC 与 MCP 传输；保留既有 MCP 启动行为。
  { id: 'transport-desktop', plugins: entries(['transport-ipc', 'transport-mcp']) },
  { id: 'transport-mcp', plugins: entries(['transport-mcp']) },
  {
    id: 'mcp-core',
    plugins: entries([
      'store-workspace-db',
      'auth-bridge',
      'audit-jsonl',
      'confirm-native',
      'skill-registry',
      'skill-provider-builtin',
      'skill-provider-custom',
      'runtime-core',
      'tool-registry',
    ]),
  },
  { id: 'dev-tools', plugins: entries(['dev-hmr']) },
]
