import type { AgentPresetDescriptor } from './ipc'

/**
 * 1105 会话模式落地：设置中心「会话模式」页的分层纯函数。
 *
 * 分层判据（方案评估 D-01）：描述符声明了非空可调集（`callablePresets`）的预设归
 * 「用户面会话模式（角色）」，其余归「资产子智能体」。判据只读预设目录的既有协议字段——
 * 不读 harness-agent 包的 `identity.ts`、不在渲染层维护 preset id 白名单、不写死 4／8／12；
 * 目录增员时分组随数据变化。已知限制：若未来出现无可调集的用户面模式，需另行扩展描述符字段（另批）。
 */
export type SessionModeGroupId = 'sessionMode' | 'assetAgent'

export interface SessionModeGroup {
  id: SessionModeGroupId
  items: AgentPresetDescriptor[]
}

export function isSessionModeDescriptor(descriptor: AgentPresetDescriptor): boolean {
  return (descriptor.callablePresets?.length ?? 0) > 0
}

export function sessionModeGroupsOf(descriptors: readonly AgentPresetDescriptor[]): SessionModeGroup[] {
  const modes: AgentPresetDescriptor[] = []
  const assets: AgentPresetDescriptor[] = []
  for (const descriptor of descriptors) {
    if (isSessionModeDescriptor(descriptor)) modes.push(descriptor)
    else assets.push(descriptor)
  }
  return [
    { id: 'sessionMode', items: modes },
    { id: 'assetAgent', items: assets },
  ]
}
