import { ARTIST_REFINE_FIELDS as IDENTITY_ARTIST_REFINE_FIELDS } from '../identity.ts'

/**
 * 1098 R-01：原画智能体（agent-artist 插件，预案见 DESIGN-AGENTS-SKILLS.md §5.14）。
 *
 * 1102（1099 D-19）：骨架选型、spec 与可调集已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 四枚新预设里唯一带技能步的一枚：先分析糙词给出建议卡（含正向/反向提示词与成图说明），
 * 经确认门放行后出单张成图、按需再改一版，交付「一张能直接用的成图 + 一段成图说明」，不产出设定档案。
 * 派生面 `skillScope` = `['t2i','edit']`、`toolWhitelist` = `['image.t2i','image.edit']`，与五枚视觉预设同形。
 * `callablePresets` 是 7 员全部显式点名（无默认顺序）；调起路径已随 1098 I-06…I-10 落码。
 */

export { artistPreset } from '../identity.ts'

/** 改写说明字段（文档与测试的符号锚；实例由 `identity.ts` 的 `ARTIST_REFINE_FIELDS` 提供）。 */
export const REFINE_FIELDS = IDENTITY_ARTIST_REFINE_FIELDS
