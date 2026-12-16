import type { AgentPresetDescriptor } from './ipc'

/**
 * 1105 落地、更名批（原「会话模式」）：设置中心「Agent 预设」页的分层纯函数。
 *
 * 分层判据（方案评估 D-01）：描述符声明了非空可调集（`callablePresets`）的预设归
 * 「专项能力智能体」，其余归「资产子智能体」。判据只读预设目录的既有协议字段——
 * 不读 harness-agent 包的 `identity.ts`、不在渲染层维护 preset id 白名单、不写死 4／8／12；
 * 目录增员时分组随数据变化。已知限制：若未来出现无可调集的专项能力预设，需另行扩展描述符字段（另批）。
 */
export type AgentPresetGroupId = 'rolePreset' | 'assetAgent'

export interface AgentPresetGroup {
  id: AgentPresetGroupId
  items: AgentPresetDescriptor[]
}

export function isRolePresetDescriptor(descriptor: AgentPresetDescriptor): boolean {
  return (descriptor.callablePresets?.length ?? 0) > 0
}

export function agentPresetGroupsOf(descriptors: readonly AgentPresetDescriptor[]): AgentPresetGroup[] {
  const roles: AgentPresetDescriptor[] = []
  const assets: AgentPresetDescriptor[] = []
  for (const descriptor of descriptors) {
    if (isRolePresetDescriptor(descriptor)) roles.push(descriptor)
    else assets.push(descriptor)
  }
  return [
    { id: 'rolePreset', items: roles },
    { id: 'assetAgent', items: assets },
  ]
}
