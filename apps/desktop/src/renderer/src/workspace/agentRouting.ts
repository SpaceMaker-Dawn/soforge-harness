/**
 * 1094 会话输入区交互重构：智能体关键词分派与座位视图模型（渲染层，纯函数）。
 *
 * 行为修正批（用户 2026-12-16 拍板）：座位只显示明确预设，**下面这套关键词算法不再被座位消费**——
 * 算法、词表与 `agentRouting.test.ts` 的 18 句夹具原样在场，`scripts/check-agent-keywords.mjs`
 * 仍复算 C-09a–e；是否随 1094／1105 归档退役留给所有者批，本批不静默删除。
 *
 * 1102（1099 D-19）起词面不再由渲染层持有：`identity.ts` 的记录是唯一声明点，
 * 每个描述符经 `agents:list` 带 `routingKeywords` 投影到客户端。本文件只保留
 * **权重与匹配规则**：
 * - 不走 LLM 分类、不开新的宿主 IPC 通道（分派只是同步字符串包含匹配）；
 * - 投影未到（目录首帧为空或加载中）时没有词表，判定不成立，不得退化成直调；
 * - 词面与 preset 的一致性靠 `scripts/check-agent-keywords.mjs`（挂在 `npm run check:docs`
 *   第四段）复算 C-09a–e 防漂移，`agentRouting.test.ts` 只钉规则与 18 句夹具。
 *
 * 四条匹配规则（帧 10 口径 c+，全部可单测）：
 * - **R-a** 每个 preset 两类词：`object`（对象 / 产出物，权重 2）与
 *   `context`（世界观 / 风格 / 平台修饰，权重 1）；
 * - **R-b** **最长词优先**，命中后从待匹配文本里扣掉该词的全部出现，
 *   避免「女性角色」既计「女性角色」又计「角色」；
 * - **R-c** 取总分最高者：唯一胜者落位；**零分 → 未命中**；**最高分并列 → 待定**（帧 7）；
 * - **分层判据（c+ 替换 base 的 R-c 单遍扫描）**：**一级只用独占词打分**（
 *   描述符投影内、且不在 `AGENT_ROUTING_SHARED_WEAK_WORDS` 里的词）；
 *   **一级零命中时二级才让共享弱词参与**（仍走 R-a/R-b）；两级皆零才算未命中（帧 6）。
 *   结果以 `tier: 1 | 2` 暴露，**二级命中必须在文案上区别于一级**（帧 5 / C-16）——
 *   c+ 下一级与二级的分值同为 1–2 分，分值不再表示置信度。
 *
 * 词表按 2026-12-08 签字口径 c+ 定稿：删 7 条属性类共享词（人物 / 环境 / 氛围 / 世界观 /
 * 体型 / 空间 / 材质），14 条跨职责词降二级，60 条品类补齐独占词入库（逐词经
 * `node scripts/check-agent-keywords.mjs` 的合并语料复核，出处见各 preset 块注释）。
 */

/** 命中态：唯一胜者 / 零分回落 / 同分待定 */
export type AgentRoutingState = 'hit' | 'miss' | 'ambiguous'

/** 座位来源（Q-08 存储字段）：默认链/名单兜底落位 / 用户手选 */
export type AgentSeatSource = 'auto' | 'manual'

/** R-a 的两类词与权重 */
export const AGENT_ROUTING_WEIGHTS = { object: 2, context: 1 } as const

export interface AgentRoutingKeywords {
  /** 对象 / 产出物词（权重 2） */
  object: readonly string[]
  /** 世界观 / 风格 / 平台修饰词（权重 1） */
  context: readonly string[]
}

/**
 * 1102：描述符投影的键集形状——`presetId → { object, context }`。
 * 记录是唯一词面声明点（出处注释同记录）；本类型只规定渲染层消费形状。
 */
export interface AgentRoutingProjection {
  readonly [presetId: string]: AgentRoutingKeywords
}

/** 从 `agents:list` 描述符取投影；未带词面的条目不入表（旧宿主/降级目录视为无词表）。 */
export function agentRoutingProjectionOf(
  catalog: readonly { presetId: string; routingKeywords?: AgentRoutingKeywords }[],
): AgentRoutingProjection {
  const projection: Record<string, AgentRoutingKeywords> = {}
  for (const descriptor of catalog) {
    if (descriptor.routingKeywords) projection[descriptor.presetId] = descriptor.routingKeywords
  }
  return projection
}

/** 键集的派生入口（座位与判据 C-09 复用）；顺序＝描述符投影的插入序。 */
export function agentRoutingPresetIds(projection: AgentRoutingProjection): readonly string[] {
  return Object.keys(projection)
}

/**
 * **二级（弱线索）共享词集**——帧 10 c+ 签字口径里的 14 条：语义上仍指向某种产出物，
 * 但在 ≥2 份职责面语料里同现，**不得在一级参与定胜**（base 的 M1/M2 两例静默误派就是它们投票造成的）。
 * 只在一级零命中时按各自的 object/context 权重（R-a）再扫一遍；两处都没登记的跨职责词由
 * `scripts/check-agent-keywords.mjs` 判红（C-09b）。
 *
 * 括号内为实测命中的 preset 语料数（1098 R-01 增员后按 12 份语料复算；1107 增 3 份语料后现读「角色」15 份、「主角」4 份，其余 12 词命中数不变——新三员的语料只在这两词上与既有角色同现）。
 */
export const AGENT_ROUTING_SHARED_WEAK_WORDS: readonly string[] = [
  '角色', // 15 份（全员）：每个智能体的数据模型都有「角色」字段，结构上不可能做 character 的判别词
  '主角', // 4 份
  '场景', // 6 份
  '怪物', // 2 份
  '武器', // 3 份
  '剑', // 2 份
  '载具', // 2 份
  '主图', // 9 份：除六员编排型外每份 AGENT.md 都提及，base 里却独占给了 ecommerce
  '京东', // 2 份：与 food 渠道词相撞
  '亚马逊', // 2 份：同上
  '菜品', // 2 份：与 furniture 语料相撞
  '家具', // 3 份：ecommerce 的尺度参照散文 + retail-ops 的类目换位词表
  '沙发', // 2 份：ecommerce 类目表并列品类
  '床', // 2 份：ecommerce 以类目词「床品」出现
]

/** 属性类共享词黑名单（帧 10 c+ 删 7 条）：描述「图的属性」而不是「谁负责」，不得回表 */
export const AGENT_ROUTING_FORBIDDEN_WORDS: readonly string[] = [
  '人物',
  '环境',
  '氛围',
  '世界观',
  '体型',
  '空间',
  '材质',
]

interface RoutingWordGroup {
  word: string
  weight: number
  /** 同一个词可被多个 preset 声明（如「材质」），命中时同分记给双方 */
  presetIds: readonly string[]
}

interface CompiledRouting {
  presetIds: readonly string[]
  groups: Readonly<Record<AgentRoutingTier, readonly RoutingWordGroup[]>>
}

/**
 * R-b 需要的「最长词优先」序：按投影插入序展开后以词长降序稳定排序，并按 c+ 拆成两遍——
 * 登记在 `AGENT_ROUTING_SHARED_WEAK_WORDS` 里的词只进二级集，其余进一级集。
 * 目录在会话内不变，按投影对象缓存这份展开（描述符换新 → 新对象 → 重编一次）。
 */
const COMPILED_ROUTING = new WeakMap<AgentRoutingProjection, CompiledRouting>()

function compileRouting(projection: AgentRoutingProjection): CompiledRouting {
  const cached = COMPILED_ROUTING.get(projection)
  if (cached) return cached
  const presetIds = agentRoutingPresetIds(projection)
  const weak = new Set(AGENT_ROUTING_SHARED_WEAK_WORDS.map((word) => word.toLowerCase()))
  const tiers: Record<AgentRoutingTier, RoutingWordGroup[]> = { 1: [], 2: [] }
  for (const presetId of presetIds) {
    const entry = projection[presetId]!
    for (const kind of ['object', 'context'] as const) {
      const weight = AGENT_ROUTING_WEIGHTS[kind]
      for (const raw of entry[kind]) {
        const word = raw.toLowerCase()
        if (!word) continue
        const tier: AgentRoutingTier = weak.has(word) ? 2 : 1
        const groups = tiers[tier]
        const existing = groups.find((item) => item.word === word && item.weight === weight)
        if (existing) {
          if (!existing.presetIds.includes(presetId)) existing.presetIds = [...existing.presetIds, presetId]
          continue
        }
        groups.push({ word, weight, presetIds: [presetId] })
      }
    }
  }
  for (const tier of [1, 2] as const) tiers[tier].sort((a, b) => b.word.length - a.word.length)
  const compiled = { presetIds, groups: tiers }
  COMPILED_ROUTING.set(projection, compiled)
  return compiled
}

export interface AgentRoutingHit {
  presetId: string
  word: string
  weight: number
}

/** c+ 的线索强度：1 = 独占词支持，2 = 只有共享弱词支持（界面措辞必须区分，C-16） */
export type AgentRoutingTier = 1 | 2

export interface AgentRoutingResult {
  state: AgentRoutingState
  /** 唯一胜者；未命中与待定为 null（不猜、不硬塞默认，口径③） */
  presetId: string | null
  /** 胜者总分（未命中为 0）；c+ 下**不可**当置信度用，置信度看 `tier` */
  score: number
  /** 并列最高分的候选（按词表声明序）；唯一胜者时长度为 1，未命中为空 */
  candidates: readonly string[]
  /** 全部命中记录，含被更高总分压住的候选（只含本轮真正参与定胜的那一级） */
  hits: readonly AgentRoutingHit[]
  /** 胜者的命中词（提示条可解释性用，帧 5） */
  words: readonly string[]
  /** 线索强度；未命中为 0（帧 12 C-16①） */
  tier: AgentRoutingTier | 0
}

const EMPTY_ROUTING: AgentRoutingResult = {
  state: 'miss',
  presetId: null,
  score: 0,
  candidates: [],
  hits: [],
  words: [],
  tier: 0,
}

interface PassScores {
  scores: Map<string, number>
  hits: AgentRoutingHit[]
}

/** 单遍 R-b 扫描：最长词优先 + 命中即从分母里扣除，只在该级的词集内打分 */
function scanTier(base: string, groups: readonly RoutingWordGroup[]): PassScores {
  let remaining = base
  const scores = new Map<string, number>()
  const hits: AgentRoutingHit[] = []
  for (const group of groups) {
    if (!remaining.includes(group.word)) continue
    for (const presetId of group.presetIds) {
      scores.set(presetId, (scores.get(presetId) ?? 0) + group.weight)
      hits.push({ presetId, word: group.word, weight: group.weight })
    }
    // R-b：扣掉该词的所有出现，短词不再被同一处文本重复计分
    remaining = remaining.split(group.word).join('')
  }
  return { scores, hits }
}

/** R-c：同分不猜，唯一胜者才给 `presetId` */
function decide(
  tier: AgentRoutingTier,
  { scores, hits }: PassScores,
  presetIds: readonly string[],
): AgentRoutingResult {
  const max = Math.max(...scores.values())
  const candidates = presetIds.filter((presetId) => scores.get(presetId) === max)
  const base = { score: max, candidates, hits, tier }
  if (candidates.length > 1) return { ...base, state: 'ambiguous', presetId: null, words: [] }
  const winner = candidates[0]!
  return {
    ...base,
    state: 'hit',
    presetId: winner,
    words: [...new Set(hits.filter((item) => item.presetId === winner).map((item) => item.word))],
  }
}

/**
 * 关键词分派：输入文本 + 描述符投影 → 该用哪个智能体（或判不出）。
 * 纯同步、无副作用；空文本或空投影按未命中处理（目录未就绪不得猜）。
 *
 * c+ 的两遍口径：**一级有命中就不看二级**（「定妆图和主图一起出」→ 定妆图独占词直接落角色，
 * 主图不再把它拖成并列）；一级零命中才让弱词参与（「给这个商品出一张主图」→ 二级命中电商），
 * 两级皆零才算未命中（帧 6）。
 */
export function resolveAgentRouting(
  text: string,
  projection: AgentRoutingProjection,
): AgentRoutingResult {
  const base = String(text ?? '').trim().toLowerCase()
  if (!base) return EMPTY_ROUTING
  const compiled = compileRouting(projection)
  if (!compiled.presetIds.length) return EMPTY_ROUTING
  const tier1 = scanTier(base, compiled.groups[1])
  if (tier1.scores.size) return decide(1, tier1, compiled.presetIds)
  const tier2 = scanTier(base, compiled.groups[2])
  if (tier2.scores.size) return decide(2, tier2, compiled.presetIds)
  return EMPTY_ROUTING
}

/**
 * 座位显示态（行为修正批，用户 2026-12-16 拍板）：座位恒为一枚明确预设。
 * - `preset` 已落一枚预设（手选、默认链或名单兜底给出）；
 * - `loading` 目录未到货，本轮不作判定（1102 水合硬要求保留）；
 * - `unavailable` 本轮没有归属：可落座名单为空（全停用／目录空），或锁定会话的历史无归属轮次。
 *
 * 原 `auto`／`hit`／`miss`／`ambiguous`／`manualGenerate` 五态随关键词腿退场；
 * `resolveAgentRouting` 的算法与词表仍在位（见 1094／1102 的归档面），但座位不再消费它。
 */
export type AgentSeatState = 'preset' | 'loading' | 'unavailable'

export interface AgentSeatView {
  state: AgentSeatState
  /** 座位下拉的受控值；`null` = 本框没有座位，由 `SoSelect` 的 placeholder 分支显示（哨兵已删） */
  value: string | null
  /** 本轮落位的 presetId；`null` = 本轮没有智能体归属 */
  presetId: string | null
  /** 提交时随 `onRunAgent` 记账的来源值（徽章面已退场，本值只进会话记忆行） */
  source: AgentSeatSource
  /** 会话已锁（首条用户消息落库）→ 只读标签，DOM 内不得再有可写回控件 */
  locked: boolean
  /** 本轮是否走 `agents:run`；false = 走 `onSubmit(GenerationRequest)` */
  runsAgent: boolean
  /** 目录是否就绪；false 时发送必须被门禁拦住（1102 水合硬要求） */
  catalogReady: boolean
}

export interface AgentSeatInput {
  source: AgentSeatSource
  /** 会话复原／手选／默认链给出的 presetId；无座位传 null */
  presetId: string | null
  locked: boolean
  /** catalog 是否已到货；false 时不落任何座位 */
  catalogReady: boolean
  /** 可落座名单（启用且 `available`）；名单为空才允许把座位读成 `unavailable` */
  selectableIds: readonly string[]
}

/**
 * 座位视图模型：把「手选值 × 是否锁定 × 目录是否到货」折成一枚可渲染状态。
 * 提交链路的分叉（`onRunAgent` vs `onSubmit`）以 `runsAgent` 为唯一依据。
 *
 * 两处口径写在这里，调用点不再各写一份：
 * - 未落座的新轮次兜到名单首枚（用户 2026-12-16 拍板，取代原「内置层 = 自动分派」）；
 *   锁定轮次的空归属是历史事实（1107 裁定「现有记录不改」），不回填。
 * - 名单外的预设（切号／停用／退役）仍按 `preset` 出值：界面要读得出这轮的归属，
 *   下拉侧由调用点补一枚只读项，不把历史归属静默改写成别的预设。
 */
export function resolveAgentSeat(input: AgentSeatInput): AgentSeatView {
  const stored = typeof input.presetId === 'string' && input.presetId ? input.presetId : null
  if (!input.catalogReady) {
    // 1102 水合：目录未到不落座位、不发运行；composer 同时禁用发送。
    return {
      state: 'loading',
      value: null,
      presetId: null,
      source: input.source,
      locked: input.locked,
      runsAgent: false,
      catalogReady: false,
    }
  }
  const presetId = stored ?? (input.locked ? null : (input.selectableIds[0] ?? null))
  if (!presetId) {
    // 无预设可落（全停用／目录空）或锁定态的历史无归属轮次：本框只走直调链
    return {
      state: 'unavailable',
      value: null,
      presetId: null,
      source: input.source,
      locked: input.locked,
      runsAgent: false,
      catalogReady: true,
    }
  }
  return {
    state: 'preset',
    value: presetId,
    presetId,
    source: input.source,
    locked: input.locked,
    runsAgent: true,
    catalogReady: true,
  }
}

