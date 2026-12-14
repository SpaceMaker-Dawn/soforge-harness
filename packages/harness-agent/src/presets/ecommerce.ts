/**
 * 1084 内置智能体：电商智能体（agent-ecommerce 插件）。
 *
 * 1102（1099 D-19）：骨架选型、类目/平台入参与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 骨架由 `@soforge/harness-agent` 的 `createCommercePreset` 提供
 * （商品识别 → 方案确认 → 主图 → 场景图 → 卖点图 → 归档）；记录里只提供
 * 类目范式（12 类）与平台档案（10 个）两组词表、结构化字段与提示词。
 *
 * 输出口径（写进界面与文档，不许含糊）：
 * 1. 三张图都是「无字底图」——价格、促销语、角标、logo 由设计后期添加；
 * 2. 白底只是构图要求，RGB 纯度与主体占比需后期校验；
 * 3. 平台与类目由 LLM 识别，确认门会把识别结果给用户过一眼。
 *
 * 隔离红线：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export { ecommercePreset, ECOMMERCE_INFO_FIELDS } from '../identity.ts'
export { ECOMMERCE_CATEGORIES } from './data/ecommerce/taxonomy.ts'
export { ECOMMERCE_PLATFORMS } from './data/ecommerce/platforms.ts'
