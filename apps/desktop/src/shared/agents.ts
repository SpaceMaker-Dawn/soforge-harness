import type { AgentPresetDescriptor } from './ipc'
import { isRolePresetDescriptor } from './agentPresets'

/** 1082：面板只列启用中的智能体；设置未记录时默认启用（与设置页口径一致）。 */
export function enabledAgentEntries(
  agents: readonly AgentPresetDescriptor[],
  settings: Readonly<Record<string, boolean>>,
): AgentPresetDescriptor[] {
  return agents.filter((agent) => settings[agent.presetId] ?? true)
}

/**
 * 可落座的名单基准——座位三处写点同源（composer 下拉、视图侧默认链夹取、设置页默认座位）。
 * 行为修正批（用户 2026-12-16 拍板）：座位只能是**预设智能体**，即设置页「Agent 预设」那一组
 * （判据同 `isRolePresetDescriptor`＝声明了非空可调集）；资产子智能体只被预设调起，不再作座位。
 * 同批再收一层：停用与 `available: false` 的行都不列，免得出现「设置里选得出、座位绑不上」的假开关。
 */
export function selectableAgentEntries(
  agents: readonly AgentPresetDescriptor[],
  settings: Readonly<Record<string, boolean>>,
): AgentPresetDescriptor[] {
  return enabledAgentEntries(agents, settings)
    .filter((agent) => agent.available)
    .filter(isRolePresetDescriptor)
}
