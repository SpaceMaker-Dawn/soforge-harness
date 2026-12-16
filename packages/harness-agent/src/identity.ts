import type {
  AgentPresetRoutingKeywords,
  AgentPresetSessionShape,
  AgentRunInputMode,
} from '@soforge/harness-protocol'
import { createArtistPreset, type ArtistPresetSpec } from './artist-preset-kit.ts'
import { createCommercePreset, type CommercePresetSpec } from './commerce-preset-kit.ts'
import { createFurniturePreset, type FurniturePresetSpec } from './furniture-preset-kit.ts'
import { createMenuPreset, type MenuPresetSpec } from './menu-preset-kit.ts'
import type { AgentPreset } from './preset.ts'
import { createOrchestrationPreset, type OrchestrationPresetSpec } from './orchestration-preset-kit.ts'
import { createVisualPreset, type FieldSpec, type VisualPresetSpec } from './preset-kit.ts'
import { ECOMMERCE_CATEGORIES } from './presets/data/ecommerce/taxonomy.ts'
import { ECOMMERCE_PLATFORMS } from './presets/data/ecommerce/platforms.ts'
import {
  FOOD_INGREDIENTS,
  FOOD_METHODS,
  FOOD_PORTIONS,
  FOOD_SERVING_TEMPS,
  FOOD_TASTES,
  FOOD_VESSELS,
} from './presets/data/food/attributes.ts'
import { FOOD_CHANNELS } from './presets/data/food/channels.ts'
import { FOOD_FLAVORS } from './presets/data/food/flavors.ts'
import { FOOD_FORMS } from './presets/data/food/forms.ts'
import {
  FURNITURE_AUDIENCES,
  FURNITURE_COMPOSITIONS,
  FURNITURE_HARDWARES,
  FURNITURE_INFO_FIELDS,
  FURNITURE_INSTALLS,
  FURNITURE_PALETTES,
  FURNITURE_SIZES,
} from './presets/data/furniture/attributes.ts'
import { FURNITURE_CHANNELS } from './presets/data/furniture/channels.ts'
import { FURNITURE_FORMS } from './presets/data/furniture/forms.ts'
import { FURNITURE_MATERIALS } from './presets/data/furniture/materials.ts'
import { FURNITURE_ROOMS } from './presets/data/furniture/rooms.ts'
import { FURNITURE_STYLES } from './presets/data/furniture/styles.ts'

/**
 * 1102（1099 D-19）：内置智能体身份的**唯一声明点**。
 *
 * 一条记录同时承载过去分散在六面的语义：清单条目（`id`／顺序）、骨架选型与 spec 入参、
 * 可调集与族别禁集、分派词表、描述符投影（`forms`／`sessionShape`／`routingKeywords`）与
 * `AGENT.md` 镜像锚。`AGENT_PRESET_MANIFEST`、`CALLABLE_PRESET_BANS`、`VISUAL_FAMILY_PRESET_IDS`
 * 与各预设常量全部由本数组派生；`presets/*.ts` 只保留语料出处注释与指向本文件的薄转发。
 *
 * 顺序即清单顺序即界面顺序（前 8 枚既有子智能体、尾 7 枚用户面模式角色：1098 的 4 枚 + 1107 的 3 枚）。
 * `forms` 非空有序、**首项为默认形态**；`sessionShape` 只给 `agent-artist` 自由创作链。
 * `routingKeywords` 的 `object`／`context` 两档权重由渲染层规则常量持有（2／1），这里只承载词面。
 */

// ---------------------------------------------------------------- 字段词表
// 原 `presets/<short>.ts` 的字段常量迁到这里；薄转发文件继续以同名导出供文档与测试取符号。

export const CHARACTER_FIELDS: readonly FieldSpec[] = [
  ['name', '角色名称，未知则输出空字符串'],
  ['type', '角色身份或类型，如剑修、祭司、机械师、妖族公主'],
  ['appearance', '外貌与形象：体型、五官、发型与气质'],
  ['clothing', '服饰描述：款式、材质、配色与纹饰'],
  ['weapons', '武器或法宝描述；没有则输出空字符串'],
  ['abilities', '能力/特长：战斗方式、技艺或特殊能力'],
  ['background', '背景故事：来历及与剧情的关系，120字以内'],
  ['worldview', '所属世界观要点，100字以内'],
]

export const SCENE_FIELDS: readonly FieldSpec[] = [
  ['name', '场景名称，未知则输出空字符串'],
  ['type', '场景类型，如宫殿、街市、荒野、室内'],
  ['environment', '环境描述：地理、气候、建筑与陈设'],
  ['features', '关键特征：氛围、构图要点与标志性元素'],
  ['background', '背景故事：与剧情的关系及历史成因，120字以内'],
  ['worldview', '所属世界观要点，100字以内'],
  ['designNotes', '设计备注：配色、材质、光线与镜头建议'],
]

export const MONSTER_FIELDS: readonly FieldSpec[] = [
  ['name', '怪物名称，未知则输出空字符串'],
  ['type', '物种与类别，如妖兽、亡灵、机械构造体'],
  ['appearance', '外观形态：体型、体表、器官与辨识特征'],
  ['features', '关键特征：习性、弱点与行动方式'],
  ['abilities', '能力/技能：攻击手段、特殊能力与战斗定位'],
  ['background', '背景故事：由来及与剧情的关系，120字以内'],
  ['worldview', '所属世界观要点，100字以内'],
]

export const WEAPON_FIELDS: readonly FieldSpec[] = [
  ['name', '武器名称，未知则输出空字符串'],
  ['type', '武器类型，如长剑、弓弩、法器、枪械'],
  ['appearance', '外观形态：尺寸、材质、结构与装饰'],
  ['features', '结构特征：刃部、机括、纹饰与辨识点'],
  ['abilities', '能力/用途：战斗效果、特殊效果与使用方式'],
  ['background', '背景故事：铸造来历及与剧情的关系，120字以内'],
  ['designNotes', '设计备注：材质、配色、特效与展示角度'],
]

export const VEHICLE_FIELDS: readonly FieldSpec[] = [
  ['name', '载具名称，未知则输出空字符串'],
  ['type', '载具类型，如飞空艇、机甲、战车、飞船'],
  ['appearance', '外观形态：体量、轮廓、结构与涂装'],
  ['features', '结构特征：动力舱、驾驶舱、武器挂载与辨识点'],
  ['abilities', '能力/性能：动力、速度、机动性、承载力或武装'],
  ['background', '背景故事：制造来历及与剧情的关系，120字以内'],
  ['designNotes', '设计备注：材质、配色、特效与展示角度'],
]

export const ECOMMERCE_INFO_FIELDS: readonly FieldSpec[] = [
  ['productName', '商品名称（不含促销词与平台标识）'],
  ['category', '类目：一级类目 / 二级类目'],
  ['sellingPoints', '核心卖点，3 条以内，每条一句话'],
  ['specs', '关键规格参数：材质、尺寸、容量、功率等'],
  ['audience', '目标人群与使用场景'],
  ['platform', '投放平台与理由'],
  ['visualStyle', '视觉方案：背景、光线、构图与道具'],
  ['complianceNotes', '该平台的合规注意项（禁用元素与文案避让区）'],
]

export const FOOD_INFO_FIELDS: readonly FieldSpec[] = [
  ['dishName', '菜名（不含促销词与价格）'],
  ['category', '形态类目 / 风味区'],
  ['ingredients', '主料与配料声明清单（提示词的唯一食材来源，不得越界）'],
  ['portion', '份量与份型，含器皿尺度（如深盘直径 22cm）'],
  ['method', '烹饪方式与火候'],
  ['flavor', '口味与辣度'],
  ['vessel', '器皿与摆盘'],
  ['channel', '点餐渠道与图片用途'],
  ['styleNote', '菜单一致性要点：底色、餐具、光位、色调与留白'],
  ['complianceNotes', '合规项：过敏原、生食标注、份量真实性、文字避让区'],
]

export const ARTIST_REFINE_FIELDS: readonly FieldSpec[] = [
  ['keepPoints', '画面主体与必须保留的用户原话要点'],
  ['changes', '改写说明：动了哪几处，每处一句话'],
  ['styleAnchor', '风格锚点与参考流派'],
  ['framing', '景别与视角的选择'],
]

// ---------------------------------------------------------------- 记录类型

export type AgentIdentityFamily =
  | 'visual'
  | 'ecommerce'
  | 'food'
  | 'furniture'
  | 'orchestration'
  | 'artist'

/** 六份骨架工厂的选型名（不得新开第七份）。 */
export type AgentIdentitySkeleton =
  | 'createVisualPreset'
  | 'createCommercePreset'
  | 'createMenuPreset'
  | 'createFurniturePreset'
  | 'createOrchestrationPreset'
  | 'createArtistPreset'

type SpecBody<T> = Omit<T, 'presetId' | 'name' | 'description' | 'callablePresets'>

interface AgentIdentityRecordBase {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly family: AgentIdentityFamily
  /** 可用运行形态，有序且首项为默认形态。 */
  readonly forms: readonly AgentRunInputMode[]
  readonly sessionShape: AgentPresetSessionShape
  readonly skeleton: AgentIdentitySkeleton
  /** 所属族别禁集：声明可调集时按族成员整体排除（新 id 归族即自动受禁）。 */
  readonly banFamilies: readonly AgentIdentityFamily[]
  /** 族别默认集之外的显式可调集；`null` = 本记录不声明可调集。 */
  readonly callableOverride: readonly string[] | null
  /** 1106 AUTH-2：该预设运行前必须有非空用户输入载荷；仅声明该规则的记录写 `true`，其余缺省。 */
  readonly payloadRequired?: boolean
  readonly routingKeywords: AgentPresetRoutingKeywords
  /** 该身份的静态镜像文档（`AGENT.md`）路径。 */
  readonly docAnchor: string
}

export type AgentIdentityRecord =
  | (AgentIdentityRecordBase & {
      readonly skeleton: 'createVisualPreset'
      readonly spec: SpecBody<VisualPresetSpec>
    })
  | (AgentIdentityRecordBase & {
      readonly skeleton: 'createCommercePreset'
      readonly spec: SpecBody<CommercePresetSpec>
    })
  | (AgentIdentityRecordBase & {
      readonly skeleton: 'createMenuPreset'
      readonly spec: SpecBody<MenuPresetSpec>
    })
  | (AgentIdentityRecordBase & {
      readonly skeleton: 'createFurniturePreset'
      readonly spec: SpecBody<FurniturePresetSpec>
    })
  | (AgentIdentityRecordBase & {
      readonly skeleton: 'createOrchestrationPreset'
      readonly spec: SpecBody<OrchestrationPresetSpec>
    })
  | (AgentIdentityRecordBase & {
      readonly skeleton: 'createArtistPreset'
      readonly spec: SpecBody<ArtistPresetSpec>
    })

// ---------------------------------------------------------------- 15 条身份记录

export const AGENT_IDENTITY_RECORDS = [
  {
    id: 'agent-character',
    name: '角色智能体',
    description: '从小说章节提取或从零创作角色设定，调用文生图生成角色主图，并按需生成细节设定图。',
    family: 'visual',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createVisualPreset',
    spec: {
      topic: '角色',
      ratio: '3:4',
      extractSystem: '你是资深的角色概念设计师与人物设定师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      createSystem: '你是资深的角色概念设计师与 AI 绘画提示词工程师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      fields: CHARACTER_FIELDS,
      mainPromptHint: '角色完整形象、五官与发型、服饰与气质、持握武器、构图视角、风格与光线',
      detailPromptHint: '在角色主图上强化的局部细节：面部特写、服饰纹样、配饰或武器结构',
      promptFallback: '高质量角色概念立绘，完整人物形象，清晰五官与服饰细节，纯色背景，概念设计光影',
    },
    // 角色立绘即主体主图，细节设定图按 detailPrompt 局部细化（服饰纹样、配饰、武器结构）。
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（character 独占）：立绘 / 肖像 / 身份 / 发型 / 纹样 / 角色设定 / 人物设定 / 五官 / 服饰纹样
     *   出处：packages/harness-agent/src/presets/character.ts、agents/character/AGENT.md
     *   （纹样原挂 weapon，帧 10 实测只在 character 语料出现 → 迁到这里）
     * 口语别名：定妆图 / 头像 / 反派 / 女性角色 / 男性角色 / NPC / 人设 / 性格 / 服装 / 年龄
     * 二级（弱线索）：角色 / 主角
     */
    routingKeywords: {
      object: ['角色', '主角', '定妆图', '立绘', '肖像', '头像', '反派', '女性角色', '男性角色', 'NPC', '角色设定', '人物设定'],
      context: ['人设', '性格', '服装', '身份', '年龄', '发型', '五官', '服饰纹样', '纹样'],
    },
    docAnchor: 'packages/harness-agent/agents/character/AGENT.md',
  },
  {
    id: 'agent-scene',
    name: '场景智能体',
    description: '从小说章节提取或从零创作场景设定，调用文生图生成场景主图，并按需生成细节设定图。',
    family: 'visual',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createVisualPreset',
    spec: {
      topic: '场景',
      ratio: '16:9',
      extractSystem: '你是资深的场景概念设计师与世界观设定师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      createSystem: '你是资深的场景概念设计师与 AI 绘画提示词工程师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      fields: SCENE_FIELDS,
      mainPromptHint: '主体景物、环境氛围、建筑陈设、构图视角、风格与光线',
      detailPromptHint: '在场景主图上强化的局部材质、建筑结构或氛围细节',
      promptFallback: '高质量场景概念设定图，恢弘环境与标志性建筑，电影感构图，体积光与丰富材质细节',
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（scene 独占，全靠 c+ 补齐的 4 条）：陈设 / 标志性元素 / 世界观设定 / 组图
     *   出处：packages/harness-agent/agents/scene/AGENT.md、src/presets/scene.ts
     *   （世界观设定是复合词，替掉被删的属性类共享词 世界观）
     * 口语别名：废墟 / 内景 / 外景 / 背景图 / 概念图 / 地图 / 末世 / 末日 / 赛博 / 古风 / 光照 / 天气
     * 二级（弱线索）：场景
     */
    routingKeywords: {
      object: ['场景', '废墟', '内景', '外景', '背景图', '概念图', '地图', '世界观设定', '组图'],
      context: ['末世', '末日', '赛博', '古风', '光照', '天气', '陈设', '标志性元素'],
    },
    docAnchor: 'packages/harness-agent/agents/scene/AGENT.md',
  },
  {
    id: 'agent-monster',
    name: '怪物智能体',
    description: '从小说章节提取或从零创作怪物设定，调用文生图生成怪物主图，并按需生成细节设定图。',
    family: 'visual',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createVisualPreset',
    spec: {
      topic: '怪物',
      ratio: '3:4',
      extractSystem: '你是资深的怪物概念设计师与生物设定师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      createSystem: '你是资深的怪物概念设计师与 AI 绘画提示词工程师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      fields: MONSTER_FIELDS,
      mainPromptHint: '怪物完整形态、体型比例、能力表现、姿态与背景、风格与光线',
      detailPromptHint: '怪物局部细节：头部、爪牙、体表纹理或能力特效',
      promptFallback: '高质量怪物概念设定图，完整生物形态，体型与辨识特征清晰，中立纯色背景，概念设计光影',
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（monster 独占）：亡灵 / 妖兽 / 辨识特征 / 习性 / 物种 / 体表 / 体型比例
     *   出处：packages/harness-agent/agents/monster/AGENT.md、src/presets/monster.ts
     *   （体型实测 character+monster 共享 → 按帧 10 改记独占复合词 体型比例）
     * 口语别名：异兽 / 巨兽 / 虫族 / Boss / 敌兵 / 狂暴 / 毒性 / 獠牙
     * 二级（弱线索）：怪物
     */
    routingKeywords: {
      object: ['怪物', '异兽', '妖兽', '巨兽', '虫族', '亡灵', 'Boss', '敌兵'],
      context: ['狂暴', '毒性', '獠牙', '辨识特征', '习性', '物种', '体表', '体型比例'],
    },
    docAnchor: 'packages/harness-agent/agents/monster/AGENT.md',
  },
  {
    id: 'agent-weapon',
    name: '武器智能体',
    description: '从小说章节提取或从零创作武器设定，调用文生图生成武器主图，并按需生成细节设定图。',
    family: 'visual',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createVisualPreset',
    spec: {
      topic: '武器',
      ratio: '4:3',
      extractSystem: '你是资深的武器概念设计师与道具设定师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      createSystem: '你是资深的武器概念设计师与 AI 绘画提示词工程师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      fields: WEAPON_FIELDS,
      mainPromptHint: '武器完整结构、材质表现、纹饰特效、展示角度、风格与光线',
      detailPromptHint: '武器局部细节：刃面纹理、握柄、机括、铭文或发光特效',
      promptFallback: '高质量武器概念设定图，完整武器结构与材质表现，三分之四视角，纯净背景，棚拍光线，细节丰富',
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（weapon 独占）：弓 / 枪械 / 道具设定 / 机括 / 刃面 / 握柄 / 铭文
     *   出处：packages/harness-agent/agents/weapon/AGENT.md、src/presets/weapon.ts
     * 口语别名：刀 / 长枪 / 法杖 / 冷兵器 / 品阶 / 附魔（刀在 food 语料里以「刀削面」类词出现，不算 weapon 出处）
     * 二级（弱线索）：武器 / 剑
     */
    routingKeywords: {
      object: ['武器', '剑', '刀', '长枪', '法杖', '弓', '枪械', '冷兵器', '道具设定'],
      context: ['品阶', '附魔', '机括', '刃面', '握柄', '铭文'],
    },
    docAnchor: 'packages/harness-agent/agents/weapon/AGENT.md',
  },
  {
    id: 'agent-vehicle',
    name: '载具智能体',
    description: '从小说章节提取或从零创作载具设定，调用文生图生成载具主图，并按需生成细节设定图。',
    family: 'visual',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createVisualPreset',
    spec: {
      topic: '载具',
      ratio: '16:9',
      extractSystem: '你是资深的载具概念设计师与工业设定师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      createSystem: '你是资深的载具概念设计师与 AI 绘画提示词工程师。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      fields: VEHICLE_FIELDS,
      mainPromptHint: '载具完整结构、工业设计细节、动力与武装表现、动态构图、风格与光线',
      detailPromptHint: '载具局部细节：驾驶舱、引擎、装甲、武器挂载或涂装标识',
      promptFallback: '高质量载具概念设定图，完整载具结构与工业设计细节，三分之四视角，纯净背景，棚拍光线，细节丰富',
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（vehicle 独占）：飞船 / 涂装 / 引擎 / 驾驶舱 / 挂载 / 武装 / 机甲 / 装甲 / 工业设计
     *   出处：packages/harness-agent/agents/vehicle/AGENT.md、src/presets/vehicle.ts
     *   （涂装 / 引擎此前登记为「查不到」是只扫 AGENT.md 所致，帧 10 复核为 vehicle 独占）
     * 口语别名：跑车 / 越野车 / 飞行器 / 坦克 / 摩托 / 舰船 / 轮毂 / 驱动
     * 二级（弱线索）：载具
     */
    routingKeywords: {
      object: ['载具', '跑车', '越野车', '飞行器', '飞船', '坦克', '摩托', '舰船', '机甲', '装甲', '驾驶舱'],
      context: ['涂装', '引擎', '轮毂', '驱动', '挂载', '武装', '工业设计'],
    },
    docAnchor: 'packages/harness-agent/agents/vehicle/AGENT.md',
  },
  {
    id: 'agent-ecommerce',
    name: '电商智能体',
    description:
      '按平台规范与商品类目生成商品详情页配图：识别投放平台与类目，输出白底主图、场景图与卖点图（无字底图，文案后期添加）。',
    family: 'ecommerce',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createCommercePreset',
    spec: {
      categories: ECOMMERCE_CATEGORIES,
      platforms: ECOMMERCE_PLATFORMS,
      heroRatio: '1:1',
      sceneRatio: '3:4',
      featureRatio: '1:1',
      infoFields: ECOMMERCE_INFO_FIELDS,
      heroPromptFallback: '高质量商品主图，商品居中占幅，材质与结构清晰，纯白背景，均匀柔和棚拍光，商业摄影质感',
      inputHints: {
        createLabel: '描述商品需求',
        instructionPlaceholder: '需求：平台 京东；类目 蓝牙耳机；人群 通勤白领；卖点 降噪与续航',
        analyzeLabel: '粘贴商品资料',
        analyzePlaceholder:
          '粘贴商品资料：标题、参数、卖点、评价都可以。例如：ANC 主动降噪蓝牙耳机，40dB 深度降噪，单次续航 10 小时…',
        analyzeEmptyError: '粘贴商品资料后才能开始分析',
      },
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（ecommerce 独占）：详情页 / SKU / 天猫 / 淘宝 / 拼多多 / 卖点图 / 投放 / 平台档案 / 竖屏 / 连衣裙 / 智能手表 / 空气炸锅
     *   出处：packages/harness-agent/agents/ecommerce/AGENT.md、src/presets/ecommerce.ts、
     *   src/presets/data/ecommerce/taxonomy.ts、src/presets/data/ecommerce/platforms.ts
     *   （详情页独占是 M3 由并列转命中的依据；类目 因三库同现按帧 10 不入库）
     * 口语别名：白底图 / 上新图 / 活动图 / 直通车 / 转化
     * 二级（弱线索）：主图（object）/ 京东 / 亚马逊（context）
     */
    routingKeywords: {
      object: ['主图', '详情页', '白底图', 'SKU', '上新图', '活动图', '直通车', '卖点图', '平台档案', '连衣裙', '智能手表', '空气炸锅'],
      context: ['天猫', '淘宝', '京东', '拼多多', '亚马逊', '转化', '投放', '竖屏'],
    },
    docAnchor: 'packages/harness-agent/agents/ecommerce/AGENT.md',
  },
  {
    id: 'agent-food',
    name: '食品智能体',
    description:
      '为点餐系统生成餐品配图：识别菜品形态、风味区与点餐渠道，输出菜品主图、质感特写与套餐场景图（无字底图，菜名价格后期添加）。',
    family: 'food',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createMenuPreset',
    spec: {
      forms: FOOD_FORMS,
      flavors: FOOD_FLAVORS,
      channels: FOOD_CHANNELS,
      vessels: FOOD_VESSELS,
      ingredients: FOOD_INGREDIENTS,
      methods: FOOD_METHODS,
      tastes: FOOD_TASTES,
      servingTemps: FOOD_SERVING_TEMPS,
      portions: FOOD_PORTIONS,
      heroRatio: '1:1',
      textureRatio: '1:1',
      comboRatio: '16:9',
      infoFields: FOOD_INFO_FIELDS,
      heroPromptFallback:
        '高质量餐饮菜品摄影，白瓷盘盛装，主体居中占幅，食材质感清晰，柔和侧光，浅景深，商业美食摄影质感',
      inputHints: {
        createLabel: '描述菜品需求',
        instructionPlaceholder: '需求：菜名 水煮鱼；渠道 外卖平台；口味 中辣；份量 分享装（大盆）；器皿 深盘',
        analyzeLabel: '粘贴菜单文本',
        analyzePlaceholder:
          '粘贴菜单文本：菜名 + 简介 + 价格行都可以。例如：宫保鸡丁 38 元 鸡丁与花生米爆炒，干辣椒段与花椒提香，微辣…',
        analyzeEmptyError: '粘贴菜单文本后才能开始分析',
      },
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（food 独占，词库最厚）：菜单 / 餐品 / 点餐 / 饮品 / 甜点 / 风味 / 食材 / 火候 / 摆盘 / 菜系
     *   + 套餐 / 器皿 / 菜名 / 断面 / 份量 / 质感特写 / 小碟 / 汤碗 / 竹笼蒸屉 / 小程序点餐 / 团购海报
     *   出处：packages/harness-agent/agents/food/AGENT.md、src/presets/food.ts、
     *   src/presets/data/food/{attributes,channels,flavors,forms}.ts
     * 口语别名：外卖图
     * 二级（弱线索）：菜品
     */
    routingKeywords: {
      object: ['菜品', '餐品', '菜单', '点餐', '饮品', '甜点', '外卖图', '套餐', '菜名', '断面', '质感特写', '小程序点餐', '团购海报'],
      context: ['风味', '食材', '火候', '摆盘', '菜系', '器皿', '份量', '小碟', '汤碗', '竹笼蒸屉'],
    },
    docAnchor: 'packages/harness-agent/agents/food/AGENT.md',
  },
  {
    id: 'agent-furniture',
    name: '家具智能体',
    description:
      '为家具商品系统生成配图：识别家具形态、空间、风格与材质，输出白底主图、空间场景图、材质细节与成套系列图（无字底图，尺寸与文案后期添加）。',
    family: 'furniture',
    forms: ['analyze', 'create'],
    sessionShape: 'plan',
    skeleton: 'createFurniturePreset',
    spec: {
      forms: FURNITURE_FORMS,
      rooms: FURNITURE_ROOMS,
      styles: FURNITURE_STYLES,
      materials: FURNITURE_MATERIALS,
      channels: FURNITURE_CHANNELS,
      sizes: FURNITURE_SIZES,
      compositions: FURNITURE_COMPOSITIONS,
      installs: FURNITURE_INSTALLS,
      audiences: FURNITURE_AUDIENCES,
      palettes: FURNITURE_PALETTES,
      hardwares: FURNITURE_HARDWARES,
      heroRatio: '1:1',
      sceneRatio: '4:3',
      detailRatio: '1:1',
      setRatio: '1:1',
      infoFields: FURNITURE_INFO_FIELDS,
      heroPromptFallback:
        '高端家具产品摄影，纯白背景，正 3/4 视角，结构清晰完整，材质纹理真实，柔和主光与极淡接触投影，商业产品图质感',
      inputHints: {
        createLabel: '描述配图需求',
        instructionPlaceholder: '需求：L 型转角真皮沙发；空间 客厅；风格 意式极简；材质 头层牛皮+黑钛；渠道 电商主图',
        analyzeLabel: '粘贴商品资料',
        analyzePlaceholder:
          '粘贴家具商品资料：型号 + 名称 + 尺寸 + 材质 + 卖点。例如：SF-2203 三人位布艺沙发 2200×950×820mm 白蜡木框架 + 棉麻面料，可拆洗…',
        analyzeEmptyError: '粘贴家具商品资料后才能开始分析',
      },
    },
    banFamilies: [],
    callableOverride: null,
    /**
     * 可溯源（furniture 独占）：桌椅 / 柜 / 软装 / 户型 / 北欧 / 原木
     *   + 床垫 / 衣柜 / 抽屉 / 拉手 / 布艺 / 胡桃 / 藤编 / 封边 / 岩板 / 软包 / 硬装 / 纱帘 / 高低床 / 吧凳 / 适老 / 社媒种草图 / 主卧 / 奶油风
     *   出处：packages/harness-agent/agents/furniture/AGENT.md、src/presets/furniture.ts、
     *   src/presets/data/furniture/{attributes,channels,forms,materials,rooms,styles}.ts
     *   （床垫独占 7 处、ecommerce 0，是 M2 由误派场景转二级命中家具的一级备选路）
     * 口语别名：单品图
     * 二级（弱线索）：家具 / 沙发 / 床
     */
    routingKeywords: {
      object: ['家具', '沙发', '床', '桌椅', '柜', '软装', '单品图', '床垫', '衣柜', '抽屉', '高低床', '吧凳', '岩板', '社媒种草图'],
      context: ['户型', '北欧', '原木', '拉手', '布艺', '胡桃', '藤编', '封边', '软包', '硬装', '纱帘', '适老', '主卧', '奶油风'],
    },
    docAnchor: 'packages/harness-agent/agents/furniture/AGENT.md',
  },
  {
    id: 'agent-script',
    name: '剧本统筹智能体',
    description:
      '拆解小说章节或既有剧本，给出爆款拆解结论、设定基线与候选清单，供可点名的子智能体接手画面；不产出图片。',
    family: 'orchestration',
    forms: ['analyze'],
    sessionShape: 'plan',
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'analyze',
        title: '章节拆解',
        system: '你是资深的短剧剧本统筹与网文改编策划。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
        instruction: `请对下面的文本做爆款拆解，严格输出 JSON 对象，字段约定：
{
  "verdict": "判定分档：可用 / 需改 / 不可用，各附一句改动代价",
  "hookPoints": ["钩子与转折点，逐条标出在文本里的位置"],
  "appearanceOrder": ["登场序列：谁在第几场出现"],
  "risks": ["可拍摄性风险点，逐条"],
  "artTone": "世界观与美术基调结论，80字以内",
  "cliffhanger": "下一集悬念位",
  "candidates": { "character": [], "scene": [], "monster": [], "weapon": [], "vehicle": [] },
  "baseline": { "name": "", "type": "", "appearance": "", "clothing": "", "weapons": "", "abilities": "", "background": "", "worldview": "" }
}
candidates 只填候选名与一句话识别点，不写画面描述；识别不出来的类别给空数组，不要编造。
除该 JSON 外不要输出任何其他文本。

待拆解文本：
{{input.chapterText}}`,
      },
      firstOnPayload: true,
      firstExpectJson: true,
      confirmTitle: '拆解确认',
      confirmText: '确认拆解结论与候选清单后再出判定报告；不确认可终止运行。',
      last: {
        key: 'report',
        title: '判定报告',
        system: '你是资深的爆款短剧策划评审，只给判定分档与改动代价，不要前言、客套与出图承诺。',
        instruction: `请把拆解结论整理成判定报告，逐条给出：
1. 判定分档（可用／需改／不可用）与这一档的改动代价；
2. 钩子、转折点与悬念位的处理建议；
3. 候选清单的建议点名顺序——顺序只是建议，不是执行步骤，调起须逐次点名；
4. 设定基线里需要下游补齐的空缺项。

拆解结论：
{{steps.analyze.parsed}}`,
      },
      inputHints: {
        analyzeLabel: '粘贴章节或剧本文本',
        analyzePlaceholder: '粘贴小说章节、已有剧本或竞品片段：可以只给关键几场，长文本更利于定位钩子。',
        analyzeEmptyError: '粘贴章节或剧本文本后才能开始拆解',
      },
    },
    banFamilies: ['ecommerce'],
    // 1098 R-04：集合按 docs/news/02 §2 的调度矩阵转写（默认 5 员 + 2 员显式点名，ecommerce 不进）。
    callableOverride: [
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-food',
      'agent-furniture',
    ],
    /**
     * 可溯源（script 独占）：爆款拆解 / 候选清单 / 拆解结论 / 钩子 / 转折点 / 悬念
     *   出处：packages/harness-agent/src/presets/script.ts、agents/script/AGENT.md
     *   （「拆解」单独不成词——ecommerce 语料无、「判定分档」按帧 10 口径不入库）
     * 二级（弱线索）：不设——本角色的措辞全是编排名词，与九枚出图角色（既有八员 + artist）的对象词无交集
     */
    routingKeywords: {
      object: ['爆款拆解', '候选清单', '拆解结论'],
      context: ['钩子', '转折点', '悬念'],
    },
    docAnchor: 'packages/harness-agent/agents/script/AGENT.md',
  },
  {
    id: 'agent-storyboard',
    name: '分镜统筹智能体',
    description:
      '按创作指令给出设定要点与分镜表，逐镜产出镜头提示词与拍摄理由，供可点名的子智能体接手成图；不产出图片。',
    family: 'orchestration',
    forms: ['create'],
    payloadRequired: true,
    sessionShape: 'plan',
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'brief',
        title: '分镜构思',
        system: '你是资深的短剧分镜统筹。先补齐缺失的三要素，再给分镜脚本骨架；不要写画面成品描述。',
        instruction: `请把下面的创作指令整理成分镜脚本骨架：
1. 指令信息不足时先补三要素——时代与世界观、主角的视觉锚点、目标平台与画幅，缺什么就明确写「待用户确认」；
2. 按镜列出镜号、时长、首镜与承接关系，首镜先立空间、第二镜再立人；
3. 每镜一句拍摄理由，说明为什么这么排。

创作指令：
{{input.instruction}}`,
      },
      confirmTitle: '分镜确认',
      confirmText: '确认分镜表与镜号顺序后再产出逐镜提示词；不确认可终止运行。',
      last: {
        key: 'board',
        title: '逐镜提示词',
        system: '你是资深的分镜脚本与提示词作者。按镜给提示词，逐镜附一句拍摄理由。',
        instruction: `请按分镜脚本骨架逐镜产出交付内容，每镜一段：
- 镜号与画幅；
- 镜头提示词（中文，60词以内，写清主体、景别、视角与基调）；
- 一句拍摄理由；
- 该镜建议点名哪一位子智能体——只是建议顺序，不构成执行步骤。

分镜脚本骨架：
{{steps.brief.text}}`,
      },
      inputHints: {
        createLabel: '描述这一集要拍什么',
        instructionPlaceholder:
          '指令：边城第 3 集；主角视觉锚 红色斗篷；画幅 9:16；先立边境集市的空间，再让人物入场。',
      },
    },
    banFamilies: ['ecommerce'],
    // 1098 R-04：同角色 1 的成员集，但 scene 优先（DESIGN §5.13 首镜规则）；ecommerce 不进。
    callableOverride: [
      'agent-scene',
      'agent-character',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-food',
      'agent-furniture',
    ],
    /**
     * 可溯源（storyboard 独占）：分镜表 / 分镜脚本 / 镜头提示词 / 首镜 / 镜号 / 画幅
     *   出处：packages/harness-agent/src/presets/storyboard.ts、agents/storyboard/AGENT.md
     *   （画幅入库前要复算：它此前只在设计文档出现，落码后由本预设语料承接）
     */
    routingKeywords: {
      object: ['分镜表', '分镜脚本', '镜头提示词'],
      context: ['首镜', '镜号', '画幅'],
    },
    docAnchor: 'packages/harness-agent/agents/storyboard/AGENT.md',
  },
  {
    id: 'agent-artist',
    name: '原画智能体',
    description:
      '先分析用户的一句糙词，给出含正向、反向提示词与成图说明的建议卡，确认后出一张能直接用的单张成图；有改图要求时再按说明改图。',
    family: 'artist',
    forms: ['create'],
    payloadRequired: true,
    sessionShape: 'free-create',
    skeleton: 'createArtistPreset',
    spec: {
      refineSystem: '你是资深的原画提示词工程师与画面评审。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
      fields: ARTIST_REFINE_FIELDS,
      mainPromptHint: '写清主体、构图、风格与光线，保留用户原话里的意图',
      revisePromptHint: '只写要改的那一处局部，以已产出的成图为参考',
      promptFallback: '高质量原画成图，主体清晰，层次分明，干净的纯色底，专业概念设计质感',
      confirmText: '确认建议卡的正向、反向与总结后再出图；不确认可终止运行。',
      ratio: '3:4',
      inputHints: {
        createLabel: '描述你要的那张图',
        instructionPlaceholder: '需求：一张雪夜城门的高落差俯视图，人物只有剪影，主体占画面三分之二。',
      },
    },
    banFamilies: ['ecommerce'],
    // 1098 R-04：7 员全部显式点名、无默认顺序；ecommerce 不进（docs/news/01 §6.1 的 D-01 定案）。
    callableOverride: [
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-food',
      'agent-furniture',
    ],
    /**
     * 可溯源（artist 独占）：单张成图 / 成图说明 / 改图要求 / 糙词 / 改写说明 / 按说明改图
     *   出处：packages/harness-agent/src/presets/artist.ts、agents/artist/AGENT.md、
     *   src/artist-preset-kit.ts 的步骤标题（kit 文件不入语料，出处以预设与 AGENT.md 为准）
     *   （「成图」实测在 artist 与 storyboard 两份语料同现——storyboard 的散文写「接手成图」，
     *   入一级会撞 C-09b，故只取复合形制 单张成图／成图说明）
     */
    routingKeywords: {
      object: ['单张成图', '成图说明', '改图要求'],
      context: ['糙词', '改写说明', '按说明改图'],
    },
    docAnchor: 'packages/harness-agent/agents/artist/AGENT.md',
  },
  {
    id: 'agent-retail-ops',
    name: '网店运营智能体',
    description:
      '读商品资料先定平台与类目，按类目换位判定由哪一员主力交付，产出成套图规范、留白位清单与运营结论；不产出图片。',
    family: 'orchestration',
    forms: ['analyze'],
    sessionShape: 'plan',
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'triage',
        title: '类目换位判定',
        system: '你是资深的网店运营策划，先判平台与类目再谈画面；不确定就问，不要替用户默认回落。',
        instruction: `请读下面的商品资料，给出换位判定，逐条写清依据：
1. 平台与类目：平台取用户点名或资料里可判的渠道；一级类目归属不确定时提「归属三选一」让用户选，不得默认回落；
2. 换位结论：按类目决定由哪一员主力交付——食品走食品一侧、家具走家具一侧、其余走商业配图的另一员，三员同级，换位不是优先级；
3. 交付清单：这一单要几张图、每张的用途与比例口径；
4. 风险与缺口：需要用户补的信息（尺寸、材质口述、赠品与配件）。

商品资料：
{{input.chapterText}}`,
      },
      firstOnPayload: true,
      confirmTitle: '换位确认',
      confirmText: '确认平台与类目换位判定后再出图规范与运营结论；不确认可终止运行。',
      last: {
        key: 'spec',
        title: '图规范与结论',
        system: '你是资深的电商视觉规范作者。只给图规范与留白位清单，不写文案、不做合规与定价判断。',
        instruction: `请把换位判定落成两份内容：
一、图规范：逐张给画面口径——主体占比、视角、纯色底或场景底、留白位位置与尺寸、不可出现的元素；
二、运营结论：这套图服务于哪个上架环节、上线前要先验证什么，三到五条，每条一句。

换位判定：
{{steps.triage.text}}`,
      },
      inputHints: {
        analyzeLabel: '粘贴商品资料',
        analyzePlaceholder: '粘贴商品标题、卖点、规格与目标渠道：资料越全，类目换位判定越稳。',
        analyzeEmptyError: '粘贴商品资料后才能开始类目换位判定',
      },
    },
    banFamilies: ['visual'],
    // 1098 R-04：商业配图族三员同级（docs/news/02 §2 角色 4 列）；视觉族五员按 `banFamilies` 派生硬禁。
    callableOverride: ['agent-food', 'agent-furniture', 'agent-ecommerce'],
    /**
     * 可溯源（retail-ops 独占）：图规范 / 运营结论 / 类目换位 / 归属三选一 / 留白位 / 换位判定
     *   出处：packages/harness-agent/src/presets/retail-ops.ts、agents/retail-ops/AGENT.md
     *   （「商品资料」实测在 ecommerce 与 furniture 语料同现 → 不入库；「平台与类目」同理）
     */
    routingKeywords: {
      object: ['图规范', '运营结论', '类目换位'],
      context: ['归属三选一', '留白位', '换位判定'],
    },
    docAnchor: 'packages/harness-agent/agents/retail-ops/AGENT.md',
  },
  {
    id: 'agent-video-blogger',
    name: '视频博主智能体',
    description:
      '读账号现状与热点素材，给出起号路线、选题排期、开场抓手与更新节奏，并把封面与画面口径交给可点名的子智能体接手；不产出图片。',
    family: 'orchestration',
    forms: ['analyze'],
    sessionShape: 'plan',
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'audit',
        title: '起号诊断',
        system: '你是资深的视频平台起号操盘手与长线选题策划。严格输出一个 JSON 对象，不要输出解释、前言或 Markdown 代码块。',
        instruction: `请读下面的账号现状与热点素材，做一次起号诊断，严格输出 JSON 对象，字段约定：
{
  "accountStage": "账号阶段：冷启动 / 涨粉期 / 瓶颈期，各附一句依据；素材不足以判账号阶段时标「待用户确认」",
  "routePlan": "起号路线：主打赛道、差异化位置与前三个月里程碑",
  "topicBoard": ["选题排期条目：选题、可跟的热点窗口与可复用角度"],
  "openingGuards": ["开场抓手：前几秒凭什么留人，逐条"],
  "cadence": "更新节奏：频次、时段与单条时长口径",
  "coverNotes": ["封面与画面口径，逐条写给接手的那一员"],
  "assets": { "character": [], "scene": [], "monster": [], "weapon": [], "vehicle": [], "ecommerce": [], "food": [], "furniture": [] }
}
assets 只填候选名与一句话识别点，不写画面成品描述；识别不出来的类别给空数组，不要编造。
除该 JSON 外不要输出任何其他文本。

账号现状与热点素材：
{{input.chapterText}}`,
      },
      firstOnPayload: true,
      firstExpectJson: true,
      confirmTitle: '起号路线确认',
      confirmText: '确认起号路线与选题排期后再出长线方案；不确认可终止运行。',
      last: {
        key: 'roadmap',
        title: '长线选题方案',
        system: '你是资深的长线账号运营策划，只给路线、排期与画面口径，不要前言、客套与出图承诺。',
        instruction: `请把起号诊断整理成长线运营方案，逐条给出：
1. 起号路线与前三个月里程碑，每项附一句依据；
2. 选题排期：热点窗口、条数与可复用角度，按周排列；
3. 开场抓手与更新节奏的落地口径；
4. 封面与画面口径的建议点名顺序——顺序只是建议，不是执行步骤，调起须逐次点名。

起号诊断：
{{steps.audit.parsed}}`,
      },
      inputHints: {
        analyzeLabel: '粘贴账号现状与热点素材',
        analyzePlaceholder: '粘贴账号数据、对标片段与在跟的热点素材：素材越具体，起号路线与选题排期越稳。',
        analyzeEmptyError: '粘贴账号现状与热点素材后才能开始起号诊断',
      },
    },
    banFamilies: [],
    // 1107：本角色只作调用方，可调集取八员资产子智能体（按本文件的记录声明序，不挂回既有角色）。
    callableOverride: [
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-ecommerce',
      'agent-food',
      'agent-furniture',
    ],
    /**
     * 可溯源（video-blogger 独占）：起号路线 / 选题排期 / 更新节奏 / 账号现状 / 开场抓手 / 长线选题
     *   出处：packages/harness-agent/src/presets/video-blogger.ts、agents/video-blogger/AGENT.md
     *   （复算结论：「运营」单字形制跨 retail-ops 与本角色、不可作独占词；「热点」只命中本角色自家语料，
     *   本记录仍不把单字形制放进一级词、语料里一律写复合形制（「热点窗口」「热点素材」）；「钩子」按帧 10 归属 script，
     *   本角色语料一律说「开场抓手」，不写「钩子」，否则撞 C-09b 的跨职责词判据）
     */
    routingKeywords: {
      object: ['起号路线', '选题排期', '更新节奏'],
      context: ['账号现状', '开场抓手', '长线选题'],
    },
    docAnchor: 'packages/harness-agent/agents/video-blogger/AGENT.md',
  },
  {
    id: 'agent-ad-creative',
    name: '广告创意智能体',
    description:
      '按广告创作指令先定创意概念与主视觉方向，给出广告脚本骨架与逐条画面口径建议，供可点名的子智能体接手成图；不产出图片。',
    family: 'orchestration',
    forms: ['create'],
    payloadRequired: true,
    sessionShape: 'plan',
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'concept',
        title: '创意概念',
        system: '你是资深的广告创意总监与产品视觉广告策划。先补齐缺失的三要素，再谈主视觉；不要写成品文案。',
        instruction: `请把下面的广告创作指令整理成创意概念与主视觉方向：
1. 指令信息不足时先补三要素——产品与卖点提炼边界、目标人群与广告位、品牌调性与尺寸比例，缺什么就明确写「待用户确认」；
2. 给创意概念一句话与三个可选切入角度，每个角度附一句创意理由；
3. 定主视觉方向：主体、色调、构图与文字避让区，供下一员接手。

广告创作指令：
{{input.instruction}}`,
      },
      confirmTitle: '创意确认',
      confirmText: '确认创意概念与主视觉方向后再出广告脚本；不确认可终止运行。',
      last: {
        key: 'board',
        title: '广告脚本与画面口径',
        system: '你是资深的广告脚本作者。逐条给画面口径与承接建议，不做买量、资质与合规判定。',
        instruction: `请按创意概念逐条产出交付内容，每条一段：
- 广告脚本条目与时长或尺寸口径；
- 该条的画面口径建议（主体、视角、底色与文字避让区）；
- 一句创意理由；
- 该条建议点名哪一位子智能体——只是建议顺序，不构成执行步骤。

创意概念：
{{steps.concept.text}}`,
      },
      inputHints: {
        createLabel: '描述这一支广告要说什么',
        instructionPlaceholder:
          '指令：新款便携榨汁杯；主打一人食；尺寸 9:16 与 1:1；先立产品本体，再给使用瞬间。',
      },
    },
    banFamilies: ['visual'],
    // 1107：照 `agent-retail-ops` 的商业族同级写法——三员同级、无优先级；视觉族五员按族别禁集硬禁。
    callableOverride: ['agent-ecommerce', 'agent-food', 'agent-furniture'],
    /**
     * 可溯源（ad-creative 独占）：创意概念 / 主视觉方向 / 广告脚本 / 广告创意 / 产品视觉广告 / 卖点提炼
     *   出处：packages/harness-agent/src/presets/ad-creative.ts、agents/ad-creative/AGENT.md
     *   （复算结论：「卖点」与「商品资料」已在 agent-retail-ops 的占位文案同现、单字形制进不了一级 →
     *   只取「卖点提炼」；「投放」是 ecommerce 的可溯源独占词，而「转化」只在 ecommerce 的口语别名与二级线索
     *   里出现（本文件 `context` 槽）、合并语料面 0 命中——两边语料都不写它，本角色一律写「广告位」「买量」；
     *   「分镜脚本」「画幅」归 storyboard，本角色改说「广告脚本」「尺寸比例」）
     */
    routingKeywords: {
      object: ['创意概念', '主视觉方向', '广告脚本'],
      context: ['广告创意', '产品视觉广告', '卖点提炼'],
    },
    docAnchor: 'packages/harness-agent/agents/ad-creative/AGENT.md',
  },
  {
    id: 'agent-novelist',
    name: '小说创作智能体',
    description:
      '按创作指令先搭长短篇通用的世界观基调与人物弧线、故事线，给出开篇样章与设定要点清单，供可点名的子智能体接手设定图；不产出图片。',
    family: 'orchestration',
    forms: ['create'],
    payloadRequired: true,
    sessionShape: 'plan',
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'outline',
        title: '故事骨架',
        system: '你是资深的爆火小说创作师与故事结构策划。先补齐缺失的三要素，再给篇幅骨架；不要写成品章节正文。',
        instruction: `请把下面的小说创作指令整理成故事骨架：
1. 指令信息不足时先补三要素——题材与世界观基调、主角的初始处境与欲望、篇幅规模（短篇一次讲完还是长篇连载），缺什么就明确写「待用户确认」；
2. 按卷或按阶段给出故事线与人物弧线，结构拐点标到「第几章」，只作结构位、不做评估结论；
3. 给章节结构：每章一句功能定位与追更位，并标注可拆的爽点密度。

小说创作指令：
{{input.instruction}}`,
      },
      confirmTitle: '骨架确认',
      confirmText: '确认故事线、人物弧线与章节结构后再出开篇样章；不确认可终止运行。',
      last: {
        key: 'sample',
        title: '开篇样章与设定要点',
        system: '你是资深的网文开篇作者与设定要点整理者。给样章与要点清单，逐条建议点名接手方。',
        instruction: `请按故事骨架产出两份内容：
一、开篇样章：第一章正文片段（800 字以内），结尾留追更位；
二、设定要点清单：世界观要点、人物弧线落点、地点与器物条目，逐条建议点名哪一位子智能体出设定图——只是建议顺序，不构成执行步骤。

故事骨架：
{{steps.outline.text}}`,
      },
      inputHints: {
        createLabel: '写下你要开的那本书',
        instructionPlaceholder: '指令：都市异能长篇连载；主角是失忆的调解员；前三章要立住金手指与对手。',
      },
    },
    banFamilies: ['ecommerce'],
    // 1107：本角色的交付面是文本与设定，可调集取视觉族五员（与 agent-script 的默认五员同序）；ecommerce 按族别禁集硬禁。
    callableOverride: [
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
    ],
    /**
     * 可溯源（novelist 独占）：开篇样章 / 故事线 / 章节结构 / 人物弧线 / 爆火小说 / 长短篇
     *   出处：packages/harness-agent/src/presets/novelist.ts、agents/novelist/AGENT.md
     *   （复算结论：「小说」「章节」「角色」「场景」跨多份同现，单字形制进不了一级 → 全部取复合形制；
     *   「世界观设定」归 scene，本角色只写「世界观基调」；「转折点」「悬念」归 script，
     *   本角色改说「结构拐点」「追更位」；「人物设定」归 character，本角色改说「人物弧线落点」）
     */
    routingKeywords: {
      object: ['开篇样章', '故事线', '章节结构'],
      context: ['人物弧线', '爆火小说', '长短篇'],
    },
    docAnchor: 'packages/harness-agent/agents/novelist/AGENT.md',
  },
] as const satisfies readonly AgentIdentityRecord[]

export type AgentIdentityId = (typeof AGENT_IDENTITY_RECORDS)[number]['id']

/** 视觉族名册（记录声明序；`agent-retail-ops` 的族别禁集按此派生）。 */
export const VISUAL_FAMILY_PRESET_IDS: readonly AgentIdentityId[] = AGENT_IDENTITY_RECORDS.filter(
  (record) => record.family === 'visual',
).map((record) => record.id)

/**
 * 逐角色的族别禁集：由 `banFamilies` 与记录族属派生，不再按 id 点名——
 * 新身份归入被禁族即自动受禁，删族或改族只动记录一处。
 * 键集＝声明了可调集的角色；表外角色不判禁集（缺省即无禁集）。
 */
export const CALLABLE_PRESET_BANS: Readonly<Record<string, readonly AgentIdentityId[]>> = Object.fromEntries(
  AGENT_IDENTITY_RECORDS.filter((record) => record.banFamilies.length > 0).map((record) => {
    const bannedFamilies = new Set<AgentIdentityFamily>(record.banFamilies)
    return [record.id, AGENT_IDENTITY_RECORDS.filter((other) => bannedFamilies.has(other.family)).map((other) => other.id)]
  }),
)

function presetSpecBody(record: AgentIdentityRecord): Record<string, unknown> {
  const common = { presetId: record.id, name: record.name, description: record.description }
  switch (record.skeleton) {
    case 'createVisualPreset':
      return { ...common, ...record.spec }
    case 'createCommercePreset':
      return { ...common, ...record.spec }
    case 'createMenuPreset':
      return { ...common, ...record.spec }
    case 'createFurniturePreset':
      return { ...common, ...record.spec }
    case 'createOrchestrationPreset':
      return { ...common, ...record.spec, ...(record.callableOverride ? { callablePresets: record.callableOverride } : {}) }
    case 'createArtistPreset':
      return { ...common, ...record.spec, ...(record.callableOverride ? { callablePresets: record.callableOverride } : {}) }
  }
}

function createPresetOf(record: AgentIdentityRecord): AgentPreset {
  const spec = presetSpecBody(record)
  switch (record.skeleton) {
    case 'createVisualPreset':
      return createVisualPreset(spec as unknown as VisualPresetSpec)
    case 'createCommercePreset':
      return createCommercePreset(spec as unknown as CommercePresetSpec)
    case 'createMenuPreset':
      return createMenuPreset(spec as unknown as MenuPresetSpec)
    case 'createFurniturePreset':
      return createFurniturePreset(spec as unknown as FurniturePresetSpec)
    case 'createOrchestrationPreset':
      return createOrchestrationPreset(spec as unknown as OrchestrationPresetSpec)
    case 'createArtistPreset':
      return createArtistPreset(spec as unknown as ArtistPresetSpec)
  }
}

/**
 * 描述符投影：`forms`／`sessionShape`／`routingKeywords` 直取记录字段。
 * 装配后描述符与记录零漂移，渲染层只经 `agents:list` 读取这份投影。
 */
function withDescriptorProjection(preset: AgentPreset, record: AgentIdentityRecord): AgentPreset {
  return {
    ...preset,
    descriptor: {
      ...preset.descriptor,
      forms: record.forms,
      sessionShape: record.sessionShape,
      routingKeywords: record.routingKeywords,
      ...(record.payloadRequired === true ? { payloadRequired: true } : {}),
    },
  }
}

/** 记录顺序 → 预设实例（每条记录只装配一次）。 */
export const AGENT_IDENTITY_PRESETS = Object.fromEntries(
  AGENT_IDENTITY_RECORDS.map((record) => [record.id, withDescriptorProjection(createPresetOf(record), record)]),
) as Readonly<Record<AgentIdentityId, AgentPreset>>

export function agentPresetById(id: AgentIdentityId): AgentPreset {
  return AGENT_IDENTITY_PRESETS[id]
}

// 15 份具名预设（薄转发文件的唯一去向；顺序与记录一致，实例与清单条目同一份）。
export const characterPreset = agentPresetById('agent-character')
export const scenePreset = agentPresetById('agent-scene')
export const monsterPreset = agentPresetById('agent-monster')
export const weaponPreset = agentPresetById('agent-weapon')
export const vehiclePreset = agentPresetById('agent-vehicle')
export const ecommercePreset = agentPresetById('agent-ecommerce')
export const foodPreset = agentPresetById('agent-food')
export const furniturePreset = agentPresetById('agent-furniture')
export const scriptPreset = agentPresetById('agent-script')
export const storyboardPreset = agentPresetById('agent-storyboard')
export const artistPreset = agentPresetById('agent-artist')
export const retailOpsPreset = agentPresetById('agent-retail-ops')
// 1107：三枚新增用户面模式角色走同一份记录装配，具名形制与既有 12 份一致（清单尾序 13–15）。
export const videoBloggerPreset = agentPresetById('agent-video-blogger')
export const adCreativePreset = agentPresetById('agent-ad-creative')
export const novelistPreset = agentPresetById('agent-novelist')
