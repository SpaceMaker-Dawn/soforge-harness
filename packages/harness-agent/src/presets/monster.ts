import { MONSTER_FIELDS as IDENTITY_MONSTER_FIELDS } from '../identity.ts'

/**
 * 1078 内置智能体：怪物智能体（agent-monster 插件）。
 *
 * 1102（1099 D-19）：骨架选型、字段词表与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 五步骨架由 `@soforge/harness-agent` 的 `createVisualPreset` 提供（章节提取 → 设定补全 →
 * 主体生成 t2i → 细节设定图 edit → 设定归档）；记录里只声明怪物的字段词表、提示词与 3:4 比例。
 * 隔离红线：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export { monsterPreset } from '../identity.ts'

/** 字段词表（文档与测试的符号锚；实例由 `identity.ts` 的 `MONSTER_FIELDS` 提供）。 */
export const MONSTER_FIELDS = IDENTITY_MONSTER_FIELDS
