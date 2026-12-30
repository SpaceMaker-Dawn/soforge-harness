import type {
  AgentLongTaskPolicy,
  AgentPresetCarrier,
  AgentPresetRoutingKeywords,
} from '@soforge/harness-protocol'
// 1114 I-10：小说末步声明的章节写盘工具 id（能力工具词表由 harness-tool 持有，本包不另立常量）。
import { WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import { createArtistPreset, type ArtistPresetSpec } from './artist-preset-kit.ts'
import { createCommercePreset, type CommercePresetSpec } from './commerce-preset-kit.ts'
import { createFurniturePreset, type FurniturePresetSpec } from './furniture-preset-kit.ts'
import { createMenuPreset, type MenuPresetSpec } from './menu-preset-kit.ts'
import type { AgentPreset } from './preset.ts'
import { createOrchestrationPreset, type OrchestrationPresetSpec } from './orchestration-preset-kit.ts'
import { createVisualPreset, type FieldSpec, type VisualPresetSpec } from './preset-kit.ts'

/**
 * 1102（1099 D-19）：内置智能体身份的**唯一声明点**。
 *
 * 一条记录同时承载过去分散在六面的语义：清单条目（`id`／顺序）、骨架选型与 spec 入参、
 * 分派词表、描述符投影（`routingKeywords`／`carrier`）与
 * `AGENT.md` 镜像锚。1117 I-02 起本文件不再声明可调集与族别禁集；`AGENT_PRESET_MANIFEST`
 * 与 `AGENT_IDENTITY_PRESETS` 等派生集全部由本数组派生；`presets/*.ts` 只保留语料出处注释与指向本文件的薄转发。
 *
 * 顺序即清单顺序即界面顺序（7 枚专项能力预设：1098 的 4 枚 + 1107 的 3 枚；原 8 枚资产智能体已塌为角色技能，不再在册）。
 * D-19 词形轴（1117 第六腿）：本文件的描述正文与发给模型的指令不再写「子智能体」；原 8 枚资产智能体已塌为角色技能，
 * 原 8 枚资产智能体已塌成 `packages/harness-skill/skills/<short>/SKILL.md` 角色技能，在「技能管理」槽列示。
 * 1131 R-06：`sessionShape` 轴随 `free-create` 链整面退场（退轴前现读 7 枚全为 `plan`，执行体唯一分派点已删）；
 * 7 枚全部声明 `longTask`（6 枚 `{}`，`agent-novelist` 四键值）；1114 D-01：`forms` 随形态轴退场，记录不再声明形态。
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

export const FURNITURE_INFO_FIELDS: readonly FieldSpec[] = [
  ['productName', '产品名（系列 + 形态 + 关键材质，不含促销词与型号后缀）'],
  ['category', '形态类目 / 空间 / 风格'],
  ['structureList', '结构清单：座位数、门数、抽屉数、格数、腿数、扶手、五金（四段提示词的唯一结构来源，不得增删）'],
  ['dimensions', '尺寸与比例：总长×总宽×总高、座高、座深、台面厚、柜体进深、床垫厚度'],
  ['materialFinish', '材质与饰面：主材、辅材、木色/皮色/布色、哑光或高光、封边与拼板方式'],
  ['styleNote', '风格一致性要点：腿型、拉手、分缝、线条、金属色（四图共用）'],
  ['channel', '发布渠道与图片用途（电商主图/画册/样板间/灯箱/工程/社媒）'],
  ['setRelation', '成套关系：同系列包含哪些品类、各件尺度关系、可选配色'],
  ['complianceNotes', '合规项：无字无标、尺度真实、儿童安全结构、材质不得替换、样板间不得出现真实商标'],
]

export const ARTIST_REFINE_FIELDS: readonly FieldSpec[] = [
  ['keepPoints', '画面主体与必须保留的用户原话要点'],
  ['changes', '改写说明：动了哪几处，每处一句话'],
  ['styleAnchor', '风格锚点与参考流派'],
  ['framing', '景别与视角的选择'],
]

// ---------------------------------------------------------------- 记录类型

/** 六份骨架工厂的选型名（不得新开第七份）。 */
export type AgentIdentitySkeleton =
  | 'createVisualPreset'
  | 'createCommercePreset'
  | 'createMenuPreset'
  | 'createFurniturePreset'
  | 'createOrchestrationPreset'
  | 'createArtistPreset'

type SpecBody<T> = Omit<T, 'presetId' | 'name' | 'description'>

interface AgentIdentityRecordBase {
  readonly id: string
  readonly name: string
  readonly description: string
  /**
   * 1117 第三批：承载形态归属（两值闭集，见协议的 `AgentPresetCarrier`）——
   * `dedicated` 专项能力预设，`asset` 资产预设（后续 I-06…I-16 改由目录技能承载）。
   * 记录逐枚必填：本表是设置中心分区的唯一真值源，渲染层不得另立清单。
   */
  readonly carrier: AgentPresetCarrier
  /**
   * Agent Long Task 规范（`DESIGN-LONG-TASK-SPEC`）预设级覆写位；缺省即内置默认，
   * 声明时由 `longTaskPolicyProblems` 校验、装载器投影到描述符同键。
   */
  readonly longTask?: AgentLongTaskPolicy
  readonly skeleton: AgentIdentitySkeleton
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

// ---------------------------------------------------------------- 7 条身份记录（8 枚资产智能体已塌为角色技能）

export const AGENT_IDENTITY_RECORDS = [
  {
    id: 'agent-script',
    name: '剧本统筹智能体',
    description:
      '拆解小说章节或既有剧本，给出爆款拆解结论、设定基线与候选清单，供当前在场的 Agent 装载角色技能后逐条取用；不产出图片。',
    carrier: 'dedicated',
    longTask: {
      maxTurns: 120,
      unitChars: 4000,
      readScope: [],
      progressMode: 'unit',
    },
    skeleton: 'createOrchestrationPreset',
    spec: {
      first: {
        key: 'analyze',
        title: '章节拆解',
        system: '你是资深的短剧剧本统筹与网文改编策划。面对多章节文本时按长任务分步拆解：先拆单元并提交计划，再逐单元读取分析、回报进度，最后汇总判定报告与交付清单。',
        instruction: `请按长任务分步拆解流程处理本次输入：

1. 先看运行输入里的 documents 清单（只给名称与字数，正文未直接给出）。有文档时，用 read_document 按名称从 offset=0 开始分页读取（每页最多 3000 字）；没有文档但指令或历史对话里有正文时，直接按正文处理；既无文档也无正文时，不要调用工具，直接请用户粘贴小说文本或导入章节文件。
2. 按章节或情节点把全文拆成若干稳定交付单元：每个单元约 4000 字、以完整章节或情节转折为界，单元总数不超过 120；标题带原章节名或情节名。用户只要求快速单次判定时，可不拆计划直接给出判定。
3. 用 enter_plan 进入规划，再用 exit_plan_mode 提交计划：Markdown 一级标题「# 多章节拆解计划」，下面每行一个「- [ ] 单元标题」；单元数超出轮次预算时先合并相邻章节再提交。
4. 逐单元推进：先 report_unit（status 为 running，key 用 item-1 这种稳定 key，title 为单元标题）；再用 read_document 分页读完该单元区间，记录钩子与转折点、登场人物与首次出现位置、可拍摄性风险、下一集悬念位、世界观与美术基调；候选清单只写名称加一句话识别点（character、scene、monster、weapon、vehicle，识别不出给空数组，不写画面描述），设定基线用 name、type、appearance、clothing、weapons、abilities、background、worldview 八字面；读完并记录后调用 report_unit（status 为 done，key 与标题保持一致，conclusion 写一句话结论）。
5. 所有单元收口后不再调用任何工具，直接输出终稿：判定分档（可用／需改／不可用，各附一句改动代价；只有通读全文后确认缺乏改编价值才可判不可用，不得因篇幅长、章节多或编码问题判不可用）；逐单元结论（钩子、转折、登场序列、风险、悬念位、美术基调）；候选清单与建议点名顺序（顺序只是建议，不构成执行步骤，调起须逐次点名）；设定基线与待下游补齐项；逐单元交付清单（每单元一行：标题 + 一句话结论）。`,
      },
      firstOnPayload: true,
      confirmTitle: '拆解确认',
      confirmText: '确认按拆解计划逐单元推进并产出判定报告；不确认可终止运行。',
      last: {
        key: 'report',
        title: '判定报告',
        system: '你是资深的爆款短剧策划评审。汇总逐单元拆解结论，给出判定分档、改动代价与下游可直接取用的候选清单和设定基线，不要前言、客套与出图承诺。',
        instruction: `请按判定报告口径汇总：
1. 判定分档（可用／需改／不可用）与这一档的改动代价；只有通读全文后确认缺乏改编价值才可判不可用，不得因篇幅长、章节多或编码问题判不可用；
2. 钩子、转折点与悬念位的处理建议；
3. 候选清单与建议点名顺序——顺序只是建议，不构成执行步骤，调起须逐次点名；
4. 设定基线里需要下游补齐的空缺项；
5. 逐单元交付清单，每单元一行：标题 + 一句话结论。`,
      },
      // 1114 D-01：形态轴退场后输入位只剩一枚；1133 起章节文件走文档附件，占位符改为引导导入与关键指令
      inputHints: {
        instructionPlaceholder: '输入你的关键要求（如「拆解这份小说并给出候选清单」），或用「+ → 导入章节」挂上小说文件。',
      },
    },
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
      '按创作指令给出设定要点与分镜表，逐镜产出镜头提示词与拍摄理由，供当前在场的 Agent 装载角色技能后按镜取用；不产出图片。',
    payloadRequired: true,
    carrier: 'dedicated',
    longTask: {},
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
- 该镜建议装载哪一枚角色技能供当前 Agent 出图参考——只是建议顺序，不构成执行步骤。

分镜脚本骨架：
{{steps.brief.text}}`,
      },
      inputHints: {
        createLabel: '描述这一集要拍什么',
        instructionPlaceholder:
          '指令：边城第 3 集；主角视觉锚 红色斗篷；画幅 9:16；先立边境集市的空间，再让人物入场。',
      },
    },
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
      '先把用户的糙词整理成出图方案（正向／反向提示词与成图说明），再按需调用文生图生成一张能直接用的单张成图；有改图要求时以成图为参考按说明改图。',
    payloadRequired: true,
    carrier: 'dedicated',
    longTask: {},
    skeleton: 'createArtistPreset',
    spec: {
      refineSystem: '你是资深原画提示词工程师与画面评审，先简要给出出图方案（正向／反向提示词与成图说明），再按需调用图像工具产出单张成图，不产出成套图组。',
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
    carrier: 'dedicated',
    longTask: {},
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
      // 1114 D-01：形态轴退场后输入位只剩一枚，原「分析位」的粘贴口径迁到指令位继续生效
      inputHints: {
        instructionPlaceholder: '粘贴商品标题、卖点、规格与目标渠道：资料越全，类目换位判定越稳。',
      },
    },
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
      '读账号现状与热点素材，给出起号路线、选题排期、开场抓手与更新节奏，并把封面与画面口径交给角色技能供当前 Agent 参考；不产出图片。',
    carrier: 'dedicated',
    longTask: {},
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
      // 1114 D-01：形态轴退场后输入位只剩一枚，原「分析位」的粘贴口径迁到指令位继续生效
      inputHints: {
        instructionPlaceholder: '粘贴账号数据、对标片段与在跟的热点素材：素材越具体，起号路线与选题排期越稳。',
      },
    },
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
      '按广告创作指令先定创意概念与主视觉方向，给出广告脚本骨架与逐条画面口径建议，供当前在场的 Agent 装载角色技能后逐条取用；不产出图片。',
    payloadRequired: true,
    carrier: 'dedicated',
    longTask: {},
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
- 该条建议装载哪一枚角色技能供当前 Agent 出图参考——只是建议顺序，不构成执行步骤。

创意概念：
{{steps.concept.text}}`,
      },
      inputHints: {
        createLabel: '描述这一支广告要说什么',
        instructionPlaceholder:
          '指令：新款便携榨汁杯；主打一人食；尺寸 9:16 与 1:1；先立产品本体，再给使用瞬间。',
      },
    },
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
      '按创作指令先搭长短篇通用的世界观基调与人物弧线、故事线，给出开篇样章与设定要点清单，供当前在场的 Agent 装载角色技能后逐条取用；不产出图片。',
    payloadRequired: true,
    carrier: 'dedicated',
    // Agent Long Task 规范：小说创作的长跑样板——按章为交付单元、只读章节落点目录、逐单元回喂进度。
    longTask: {
      maxTurns: 18,
      unitChars: 1200,
      readScope: ['outputs/articles'],
      progressMode: 'unit',
    },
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
二、设定要点清单：世界观要点、人物弧线落点、地点与器物条目，逐条建议装载哪一枚角色技能供当前 Agent 出图参考——只是建议顺序，不构成执行步骤。

需要交付整章正文时（用户点名要某一章，或确认骨架后要求成稿），按章节结构逐章调用 write_article：path 取章节标题、content 为该章正文，一次一章；写完在回答里只报文件名与一句话摘要，不把整章正文回贴在对话里。

故事骨架：
{{steps.outline.text}}`,
        // 1114 I-10：小说角色的交付物是**成稿章节**，故末步声明章节写盘工具（每枚文件一次确认）。
        tools: [WORKSPACE_WRITE_TOOL_ID],
      },
      inputHints: {
        createLabel: '写下你要开的那本书',
        instructionPlaceholder: '指令：都市异能长篇连载；主角是失忆的调解员；前三章要立住金手指与对手。',
      },
    },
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
      return { ...common, ...record.spec }
    case 'createArtistPreset':
      return { ...common, ...record.spec }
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
 * 描述符投影：`routingKeywords`／`carrier` 直取记录字段（1131 R-06 起 `sessionShape` 轴已退场）。
 * 装配后描述符与记录零漂移，渲染层只经 `agents:list` 读取这份投影。
 */
function withDescriptorProjection(preset: AgentPreset, record: AgentIdentityRecord): AgentPreset {
  return {
    ...preset,
    descriptor: {
      ...preset.descriptor,
      routingKeywords: record.routingKeywords,
      carrier: record.carrier,
      ...(record.payloadRequired === true ? { payloadRequired: true } : {}),
      ...(record.longTask ? { longTask: record.longTask } : {}),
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

// 7 份具名预设（薄转发文件的唯一去向；顺序与记录一致，实例与清单条目同一份）。
export const scriptPreset = agentPresetById('agent-script')
export const storyboardPreset = agentPresetById('agent-storyboard')
export const artistPreset = agentPresetById('agent-artist')
export const retailOpsPreset = agentPresetById('agent-retail-ops')
// 1107：三枚新增用户面模式角色走同一份记录装配，具名形制与既有 12 份一致（清单尾序 13–15）。
export const videoBloggerPreset = agentPresetById('agent-video-blogger')
export const adCreativePreset = agentPresetById('agent-ad-creative')
export const novelistPreset = agentPresetById('agent-novelist')
