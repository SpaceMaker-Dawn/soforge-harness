import type { AgentPresetCarrier, AgentPresetDescriptor } from './ipc'

/** 1082：面板只列启用中的智能体；设置未记录时默认启用（与设置页口径一致）。 */
export function enabledAgentEntries(
  agents: readonly AgentPresetDescriptor[],
  settings: Readonly<Record<string, boolean>>,
): AgentPresetDescriptor[] {
  return agents.filter((agent) => settings[agent.presetId] ?? true)
}

/**
 * 可落座的名单基准——座位三处写点同源（composer 下拉、视图侧默认链夹取、设置页默认座位）。
 * 1114 Q-01（用户 2026-12-17 拍板）：座位取值域＝目录内全部在册预设，不再按任何分组轴筛选；
 * 1117 I-02 起可调集轴整面退场，设置页也不再有「资产型／调度型」分组条。
 * 枚数由目录现读决定（在册清单长度即显示长度，本文件不写死数字）。
 * 启停与 `available` 两层不变：停用的行不列，免得出现「设置里选得出、座位绑不上」的假开关。
 */
export function selectableAgentEntries(
  agents: readonly AgentPresetDescriptor[],
  settings: Readonly<Record<string, boolean>>,
): AgentPresetDescriptor[] {
  return enabledAgentEntries(agents, settings).filter((agent) => agent.available)
}

/**
 * 1117 第三批：设置中心的分区判据读描述符投影位 `carrier`（唯一真值源是 `identity.ts` 的记录，
 * 本文件不写 id 清单）。目录未带该位时按 `dedicated` 读——与协议缺省口径一致，
 * 表现为「资产那一批暂时不出现」，而不是把资产条目错列进「Agent 预设」页。
 */
export function agentPresetCarrier(descriptor: AgentPresetDescriptor): AgentPresetCarrier {
  return descriptor.carrier ?? 'dedicated'
}

/** 「Agent 预设」页承载集：专项能力预设。与 `assetCarrierEntries` 互斥、并集＝入参全量。 */
export function dedicatedCarrierEntries(
  agents: readonly AgentPresetDescriptor[],
): AgentPresetDescriptor[] {
  return agents.filter((agent) => agentPresetCarrier(agent) === 'dedicated')
}

/** 「技能管理」页承载集：资产预设（后续 I-06…I-16 改由目录技能承载）。 */
export function assetCarrierEntries(agents: readonly AgentPresetDescriptor[]): AgentPresetDescriptor[] {
  return agents.filter((agent) => agentPresetCarrier(agent) === 'asset')
}
