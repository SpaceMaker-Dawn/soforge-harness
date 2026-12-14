/**
 * 1086 内置智能体：家具智能体（agent-furniture 插件）。
 *
 * 1102（1099 D-19）：骨架选型、词表入参与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 骨架由 `@soforge/harness-agent` 的 `createFurniturePreset` 提供
 * （家具识别 → 方案确认 → 白底主图 → 空间场景 → 材质细节 → 成套系列 → 归档）；
 * 记录里只提供形态（14）、空间（11）、风格（12）、材质（14）、渠道（6）四张词表、
 * 六个属性轴枚举、产品卡字段与提示词。
 *
 * 输出口径（写进界面与文档，不许含糊）：
 * 1. 四张图都是「无字底图」——型号、尺寸标注、价签、卖点文案由设计后期添加；
 * 2. 结构清单是白名单：腿数、门数、抽屉数、格数、扶手与五金不得增删；
 * 3. 尺度必须真实：场景图出现尺度参照物，白底主图与场景图的宽高比一致；
 * 4. 材质不得替换：布艺不画皮革、白橡不画胡桃、哑光不画高光——这是退货与客诉的主因。
 *
 * 与 1084 电商智能体的边界：1084 的「家居」类目拍的是**家居用品**（收纳、清洁、餐厨小件，
 * 按电商平台合规出详情图）；本包拍的是**家具本体**（结构、尺度、材质、成套关系），
 * 两者提示词口径不同，不合并、不互引。
 *
 * 隔离红线：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export { furniturePreset } from '../identity.ts'
export { FURNITURE_FORMS } from './data/furniture/forms.ts'
export { FURNITURE_ROOMS } from './data/furniture/rooms.ts'
export { FURNITURE_STYLES } from './data/furniture/styles.ts'
export { FURNITURE_MATERIALS } from './data/furniture/materials.ts'
export { FURNITURE_CHANNELS } from './data/furniture/channels.ts'
export {
  FURNITURE_AUDIENCES,
  FURNITURE_COMPOSITIONS,
  FURNITURE_HARDWARES,
  FURNITURE_INFO_FIELDS,
  FURNITURE_INSTALLS,
  FURNITURE_PALETTES,
  FURNITURE_SIZES,
} from './data/furniture/attributes.ts'
