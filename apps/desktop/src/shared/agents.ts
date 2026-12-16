import type { AgentPresetDescriptor } from './ipc'

/** 1082：面板只列启用中的智能体；设置未记录时默认启用（与设置页口径一致）。 */
export function enabledAgentEntries(
  agents: readonly AgentPresetDescriptor[],
  settings: Readonly<Record<string, boolean>>,
): AgentPresetDescriptor[] {
  return agents.filter((agent) => settings[agent.presetId] ?? true)
}

/**
 * 可落座的名单基准——座位三处写点同源（composer 下拉、视图侧默认链夹取、设置页默认座位）。
 * 1114 Q-01（用户 2026-12-17 拍板）：座位取值域＝目录内全部预设，15 枚都具备基础对话能力；
 * 「可调集非空」只作设置页 `agentPresetGroupsOf` 的展示分组，不再作落座判据。
 * 启停与 `available` 两层不变：停用的行不列，免得出现「设置里选得出、座位绑不上」的假开关。
 */
export function selectableAgentEntries(
  agents: readonly AgentPresetDescriptor[],
  settings: Readonly<Record<string, boolean>>,
): AgentPresetDescriptor[] {
  return enabledAgentEntries(agents, settings).filter((agent) => agent.available)
}
