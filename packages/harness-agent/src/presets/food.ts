/**
 * 1085 内置智能体：食品智能体（agent-food 插件）。
 *
 * 1102（1099 D-19）：骨架选型、词表入参与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 骨架由 `@soforge/harness-agent` 的 `createMenuPreset` 提供
 * （菜品识别 → 方案确认 → 菜品主图 → 质感特写 → 套餐场景 → 归档）；记录里只提供
 * 形态词表（14）、风味区（11）、渠道档案（5）与六个属性轴枚举、字段词表与提示词。
 *
 * 输出口径（写进界面与文档，不许含糊）：
 * 1. 三张图都是「无字底图」——菜名、价格、辣度角标、二维码由设计后期添加；
 * 2. 提示词只能出现菜品卡声明的食材，未声明配料一律不画（过敏原与图文不符风险）；
 * 3. 份量按器皿尺度写实，不堆叠放大；白底只是构图要求，占比与底色需后期校验。
 *
 * 与 1084 电商智能体的边界：1084 拍包装商品与生鲜（有包装、有品牌、按电商平台合规），
 * 本包拍餐品（无包装、有器皿、有上桌形态、看食欲与热度），两包互不引用。
 *
 * 隔离红线：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export { foodPreset, FOOD_INFO_FIELDS } from '../identity.ts'
export { FOOD_FORMS } from './data/food/forms.ts'
export { FOOD_FLAVORS } from './data/food/flavors.ts'
export { FOOD_CHANNELS } from './data/food/channels.ts'
export {
  FOOD_INGREDIENTS,
  FOOD_METHODS,
  FOOD_PORTIONS,
  FOOD_SERVING_TEMPS,
  FOOD_TASTES,
  FOOD_VESSELS,
} from './data/food/attributes.ts'
