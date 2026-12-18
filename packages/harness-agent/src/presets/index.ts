import { AGENT_IDENTITY_PRESETS, AGENT_IDENTITY_RECORDS, type AgentIdentityId } from '../identity.ts'
import type { AgentPreset } from '../preset.ts'

/**
 * 1090 I-03 / 1092 I-06：内置智能体清单（编译期常量，1098 R-01 的 4 条 + 1107 的 3 条 = 7 条；原 8 枚资产智能体已塌为角色技能）。
 *
 * 1102（1099 D-19）：清单不再手抄字面量，由 `identity.ts` 的 `AGENT_IDENTITY_RECORDS` 顺序装配——
 * 记录顺序＝清单顺序＝界面顺序，`pluginId` 就是记录 `id`；新增身份只改记录一处。
 * 本清单是宿主内置表的单一数据源，检查脚本按清单断言能力面不变量（`npm run check:ai`）。
 *
 * 清单保留在子路径 `@soforge/harness-agent/presets`、不进 barrel（`src/index.ts`）：
 * 只需要 executor / registry 的消费方（宿主、测试）不应被强制加载 7 份预设数据。1092 I-06 起 preset 与词表都是包内相对导入，文件加载顺序不再构成环。
 *
 * 顺序即界面顺序（等式由 `packages/harness-agent/scripts/check.mjs` 与
 * `apps/desktop/tests/domain/agent-preset-manifest.test.ts` 复算）。
 */

/** 清单条目：宿主内置插件表键 + 该智能体的编译期预设。 */
export interface AgentPresetManifestEntry {
  /** 宿主 `createAgentHostPlugins` 表键。与 `descriptor.presetId` 同值，等式由 `check:ai` 断言。 */
  pluginId: string
  preset: AgentPreset
}

/** 内置智能体的插件表键（自清单记录派生，与 `harness-core` 的 `HarnessPluginId` 同集，等式由 `check:ai` 断言）。 */
export type AgentPluginId = AgentIdentityId

// 7 份 preset 经公开子路径 `@soforge/harness-agent/presets` 具名转出，
// 供宿主测试与装配侧消费；不新增其他 exports 子路径。预设常量本身由记录装配（identity.ts），
// 同目录 `presets/*.ts` 只保留语料出处注释与薄转发。
// 1098 R-01：四枚专项角色走同一子路径（清单顺序 1–4）。
export { scriptPreset } from './script.ts'
export { storyboardPreset } from './storyboard.ts'
export { artistPreset } from './artist.ts'
export { retailOpsPreset } from './retail-ops.ts'
// 1107 R-01：三枚新增专项角色走同一子路径（清单顺序 5–7）。
export { videoBloggerPreset } from './video-blogger.ts'
export { adCreativePreset } from './ad-creative.ts'
export { novelistPreset } from './novelist.ts'
export const AGENT_PRESET_MANIFEST = AGENT_IDENTITY_RECORDS.map((record) => ({
  pluginId: record.id,
  preset: AGENT_IDENTITY_PRESETS[record.id],
})) satisfies readonly AgentPresetManifestEntry[]
