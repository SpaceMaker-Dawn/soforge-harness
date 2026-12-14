import { CHARACTER_FIELDS as IDENTITY_CHARACTER_FIELDS } from '../identity.ts'

/**
 * 1070 内置智能体：角色智能体（agent-character 插件）。
 *
 * 1102（1099 D-19）：骨架选型、字段词表与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 五步骨架由 `@soforge/harness-agent` 的 `createVisualPreset` 提供，与场景/怪物/武器/载具完全同构
 * （章节提取 → 设定补全 → 主体生成 t2i → 细节设定图 edit → 设定归档）；记录里只声明角色的字段词表、
 * 提示词与 3:4 比例。角色立绘即主体主图，细节设定图按 detailPrompt 局部细化（服饰纹样、配饰、武器结构）。
 *
 * 收敛说明：原独立计划（创作补全/角色立绘/武器设定图，输出 `character`/`portraitPrompt`/`weaponPrompt`）
 * 已改为共用骨架与 `info`/`mainPrompt`/`detailPrompt`/`negativePrompt` 约定，与另四个智能体同一规范。
 * 隔离红线：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export { characterPreset } from '../identity.ts'

/** 字段词表（文档与测试的符号锚；实例由 `identity.ts` 的 `CHARACTER_FIELDS` 提供）。 */
export const CHARACTER_FIELDS = IDENTITY_CHARACTER_FIELDS
