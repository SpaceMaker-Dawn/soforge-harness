import { WEAPON_FIELDS as IDENTITY_WEAPON_FIELDS } from '../identity.ts'

/**
 * 1078 内置智能体：武器智能体（agent-weapon 插件）。
 *
 * 1102（1099 D-19）：骨架选型、字段词表与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 五步骨架由 `@soforge/harness-agent` 的 `createVisualPreset` 提供（章节提取 → 设定补全 →
 * 主体生成 t2i → 细节设定图 edit → 设定归档）；记录里只声明武器的字段词表、提示词与 4:3 比例。
 * 隔离红线：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export { weaponPreset } from '../identity.ts'

/** 字段词表（文档与测试的符号锚；实例由 `identity.ts` 的 `WEAPON_FIELDS` 提供）。 */
export const WEAPON_FIELDS = IDENTITY_WEAPON_FIELDS
