import { prefsService } from '@/services/prefs'
import { BUILTIN_DEFAULT_MODE, composerCanonicalMode, composerModeOf, firstComposerMode } from '@/workspace/composerModes'
import type { AgentFormMode } from '@/workspace/composerModes'
import type { AgentSeatSource } from '@/workspace/agentRouting'

/**
 * 1088：输入框当前选中的智能体与输入形态按会话记忆。
 *
 * 只写本机偏好（渲染层 prefs 的插件命名空间），不进 WorkspaceSessionDoc：
 * 会话文档会随云同步上行，而「这次想用哪个智能体」是本机 UI 状态，不属于账号数据。
 * 会话标识本身是 ULID，跨账号不会相撞；切账号后由 pruneAgentContext 清掉不属于当前账号的条目。
 *
 * 1089：三态模式里的「极简」等价于「本框无智能体」，因此记忆面仍只存
 * `智能体 + 智能体形态（analyze/create）`——无记录即直调，不需要新增字段值。
 * 1099 D-09／D-18：形态轴只剩两值 analyze/create；历史存值（如 `extract`）不做读侧别名归一，
 * 查表未命中即按下一层默认值/`stale` 处理（不迁移、不改写已存值）。
 *
 * 1094 Q-08（已授权的存储形状变更）：值再加一个 `source: 'auto' | 'manual'`，
 * 用来区分「默认链/名单兜底落位」与「用户在座位下拉手选」。行为修正批起徽章面退场，
 * 本值只留在记忆行里供回读，不再参与界面判定。
 * 只加不减：`readAgentContext` 的返回形状不变（老调用点不受影响），
 * 来源经 `readAgentSeatSource` 单独读；缺 `source` 字段的老记录按 `manual` 读，
 * 完全没有记录 = 从未手选过 = 由默认链落位。
 *
 * 1107 第二批 WP-DEFAULT：座位轴也进「默认会话态」那条链——工作区行加 `defaultSeat` 字段，
 * 取数入口是 `resolveEffectiveSeat`（会话记忆 > 工作区层 > 内置层）。本文件因此成为
 * 形态轴与座位轴默认值的共同宿主，两轴各写各的字段、互不覆盖（见 `patchWorkspaceDefault`）；
 * 冷重载首帧的补算读同一条链（`hydratedAgentSeat`），本文件之外不再另设座位取数入口。
 */

const NAMESPACE = 'soforge.agentRunContext'
const KEY_PREFIX = 'session.'
/**
 * 1094 会话态可扩展轮（Q-15/Q-16 已授权的存储形状变更）：默认会话态**按工作区存**。
 * 键布局 `ws.<workspaceId>`，与 `session.<sessionId>`、全局键 `promptOrganize` 同命名空间三前缀并列；
 * `PluginPrefs.values` 的内层键是自由 `Record<string, unknown>`（core/domain/prefs.ts 原样透传），
 * 故属「命名空间内键布局」变更而非接口变更——老版本读到 `ws.*` 只当普通键透传，可回退。
 */
const WS_PREFIX = 'ws.'
/** 工作区行里的默认形态字段 */
const DEFAULT_MODE_FIELD = 'defaultMode'
/**
 * 1107 第二批 WP-DEFAULT：工作区行里的默认座位字段。
 * 与 `defaultMode` 同一行（帧 17 预告的「同一行再加字段，届时仍属『只增』」就是这个动作），
 * 因此写侧必须**按字段合并**，不能再整行覆盖——否则改默认座位会抹掉已配的默认形态，反之亦然。
 */
const DEFAULT_SEAT_FIELD = 'defaultSeat'
/** 1089 Q-07：无智能体直调时是否用 LLM 整理提示词——全局本机偏好，与按会话记忆的模式分开存 */
const ORGANIZE_KEY = 'promptOrganize'

/** 会话态轴的记账：auto = 生效默认值给的，manual = 用户显式改过（资料导入或「会话态」菜单点选） */
export type AgentModeSource = 'auto' | 'manual'

export interface AgentContextChoice {
  presetId: string
  /** 帧 16 注册表里的可发往 `agents:run` 的形态 */
  mode: AgentFormMode
  /** 1094 Q-08：座位来源；省略按 `manual` 记（既有调用点都是手选路径） */
  source?: AgentSeatSource
  /**
   * 1094 帧 19 ③：会话态来源。**只增**：缺字段 = `auto`（老记录不回填、不改写），
   * 只有用户显式改过形态才写 `manual`——座位动作因此不会连带清掉一条手选形态。
   */
  modeSource?: AgentModeSource
}


function keyOf(sessionId: string): string {
  return `${KEY_PREFIX}${sessionId}`
}

/** 原始存储行（只认对象形状）：来源与「手动纯生成」的空 presetId 都要从原始行读 */
function rawEntry(sessionId: string | null | undefined): Record<string, unknown> | null {
  if (!sessionId) return null
  const value = prefsService.readPluginValue(NAMESPACE, keyOf(sessionId))
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

/** Q-08 读缺省：有记录但没写过 `source` 的老数据按「手动改选」认领 */
function seatSourceOf(entry: Record<string, unknown>): AgentSeatSource {
  return entry.source === 'auto' ? 'auto' : 'manual'
}

/** 帧 19 ③ 读缺省：只认显式 `manual`，其余（含老数据缺字段）都是「默认值给的」 */
function modeSourceOf(entry: Record<string, unknown>): AgentModeSource {
  return entry.modeSource === 'manual' ? 'manual' : 'auto'
}

export function readAgentContext(
  sessionId: string | null | undefined,
  workspaceId?: string | null,
): AgentContextChoice | null {
  if (!sessionId) return null
  const value = prefsService.readPluginValue(NAMESPACE, keyOf(sessionId))
  if (!value || typeof value !== 'object') return null
  const entry = value as { presetId?: unknown; mode?: unknown }
  if (typeof entry.presetId !== 'string' || !entry.presetId) return null
  // 1099 D-09：查表未命中（含已退役的历史形态）不做别名归一，走生效默认值
  // 第三批（B6）：mode 非法只丢 mode（与水合面 hydrateAgentMode 同口径），
  // 不能把用户记的 presetId 一并丢掉——那会让「记得的智能体」因一个坏字段凭空消失。
  // 1094 Q-18：降级目标由「恒为 analyze」改为**生效默认值**（会话层此刻无值 → 工作区层 > 内置层 > 注册表首项），
  // 否则同一坏值在水合面与记忆面会读出两种形态（帧 17 末段点名的现存不一致）。
  const mode = composerCanonicalMode(entry.mode) ?? resolveEffectiveMode(null, workspaceId ?? null).mode
  return { presetId: entry.presetId, mode }
}

export function writeAgentContext(sessionId: string, choice: AgentContextChoice): void {
  if (!sessionId) return
  const source: AgentSeatSource = choice.source === 'auto' ? 'auto' : 'manual'
  // 帧 19 ③：只把 `manual` 写进盘（缺字段 = auto），既有的 `{ presetId, mode, source }` 行字节不变
  const modeSource: AgentModeSource = choice.modeSource === 'manual' ? 'manual' : 'auto'
  const presetId = choice.presetId || ''
  // 没带 preset 又记成 `auto` = 本轮没有归属：清掉记忆回到默认链，不留无意义行。
  // 1095 B4 登记的「本分支生产不可达」在本批继续成立且更彻底——原 `pickSeat` 自动档与
  // `selectAgent(null)` 两枚入口都随关键词腿退场，现仅由单测覆盖，暂不删除。
  // 帧 19 ③ 的例外：会话态若是用户手选过（`modeSource: 'manual'`）就必须留行，否则座位退默认链时形态记忆被连带清掉。
  if (!presetId && source === 'auto' && modeSource !== 'manual') {
    clearAgentContext(sessionId)
    return
  }
  const mode = composerCanonicalMode(choice.mode)
  if (!mode) return
  const stored = rawEntry(sessionId)
  // 手动选「直接生成」要留行（presetId 空 + source manual）：复原后才能与「未判定」区分
  if (
    stored &&
    typeof stored.presetId === 'string' &&
    stored.presetId === presetId &&
    (composerCanonicalMode(stored.mode) ?? null) === mode &&
    seatSourceOf(stored) === source &&
    modeSourceOf(stored) === modeSource
  )
    return
  prefsService.writePluginValue(NAMESPACE, keyOf(sessionId), {
    presetId,
    mode,
    source,
    ...(modeSource === 'manual' ? { modeSource } : {}),
  })
}

/**
 * 1094 Q-08：会话座位来源。
 * 完全没有记录 = 从未手选过 = 自动；有记录但缺 `source`（老数据）= 手动改选。
 */
export function readAgentSeatSource(sessionId: string | null | undefined): AgentSeatSource {
  const entry = rawEntry(sessionId)
  return entry ? seatSourceOf(entry) : 'auto'
}

export function clearAgentContext(sessionId: string): void {
  if (!sessionId) return
  if (prefsService.readPluginValue(NAMESPACE, keyOf(sessionId)) === undefined) return
  prefsService.writePluginValue(NAMESPACE, keyOf(sessionId), undefined)
}

/** 会话删除或换账号后收敛：偏好里只保留仍存在的会话；全局键不受影响 */
export function pruneAgentContext(validSessionIds: Iterable<string>): void {
  const valid = new Set(validSessionIds)
  for (const key of Object.keys(prefsService.pluginValues(NAMESPACE))) {
    if (!key.startsWith(KEY_PREFIX)) continue
    const sessionId = key.slice(KEY_PREFIX.length)
    if (!sessionId || valid.has(sessionId)) continue
    prefsService.writePluginValue(NAMESPACE, key, undefined)
  }
}

/**
 * 1089 Q-07 = A（全局偏好键）。
 * 2026-12-13 用户反馈改判：整理默认必过 LLM——**未落键即 `true`**，只有显式写入 `false` 才关闭。
 * 旧口径（`=== true`，未落键即关闭）会让首次使用的直调链把用户原文逐字当整理结果，
 * 卡片既无反向块也无意图分析。关闭态自 2026-12-13 起也不再逐字直发：显式 `false` 走
 * `seedDraftByRule` 规则兑底（正向先保留清洗后的本轮输入，再追加通用画质/结构词）；
 * 逐字复刻只保留在重放链 `seedDraftFromSource`——它复刻的是上一轮**实际提交**的那份提示词
 * （可能是整理后的结果），不是用户当初的原始输入。
 * 非布尔的脏值按「未显式关闭」读作开启：本仓写侧只有 `writePromptOrganizeEnabled` 一枚、只落布尔，
 * 但**读侧不校验盘上类型**（`!== false`）——同步回来的或旧版本写下的脏值都会被读成开启，这是刻意取向。
 */
export function readPromptOrganizeEnabled(): boolean {
  return prefsService.readPluginValue(NAMESPACE, ORGANIZE_KEY) !== false
}

export function writePromptOrganizeEnabled(enabled: boolean): void {
  if (readPromptOrganizeEnabled() === enabled) return
  prefsService.writePluginValue(NAMESPACE, ORGANIZE_KEY, enabled)
}

/**
 * 1094 会话态可扩展轮 · 第 3 步（帧 17 Q-15/Q-16/Q-18 已签字）：默认会话态的**用户层**。
 *
 * 形状：`ws.<workspaceId>` = `{ defaultMode: string }`（值取注册表 id）。
 * 之所以是对象而不是裸串：帧 17 的 L2（preset 建议形态）以后要在同一行再加字段，届时仍属「只增」。
 * 兜底链**不抛错、不改写已存值**（与 1089 B6 同一条口径）：坏值只是「这一层不生效」，
 * 越界值（已退役或表里没有的串）降级到内置层并带 `stale` 提示，绝不落 `no-default` 异常。
 */

/** 生效默认值的落点层（帧 17 的四层链；`registry` 只在注册表把内置项删光时才走得到） */
export type EffectiveModeSource = 'session' | 'workspace' | 'builtin' | 'registry'

export interface EffectiveModeResolution {
  mode: AgentFormMode
  /** 命中的层——设置页的「当前生效」徽章与撤销条文案都读这一枚 */
  source: EffectiveModeSource
  /** 存着的值认不出来被降级读过（`=true` 时 `staleValue` 有原始串）：只提示，不回填 */
  stale: boolean
  staleValue?: string
}

function wsKeyOf(workspaceId: string): string {
  return `${WS_PREFIX}${workspaceId}`
}

/** 工作区行的原始对象（两轴共用一行；非对象形状按「没配过」读） */
function rawWorkspaceRow(workspaceId: string | null | undefined): Record<string, unknown> | null {
  if (!workspaceId) return null
  const value = prefsService.readPluginValue(NAMESPACE, wsKeyOf(workspaceId))
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function rawWorkspaceField(workspaceId: string | null | undefined, field: string): unknown {
  return rawWorkspaceRow(workspaceId)?.[field]
}

/**
 * 只改工作区行里的一个字段，同行其它字段原样保留；两轴字段都撤掉才删键（传 `null` = 恢复内置）。
 * 删键而非写 `null`：老版本压根不认 `ws.*` 前缀，读到只当普通键透传，因此可回退。
 */
function patchWorkspaceDefault(workspaceId: string, field: string, value: string | null): void {
  const next = { ...(rawWorkspaceRow(workspaceId) ?? {}) }
  if (value === null) delete next[field]
  else next[field] = value
  prefsService.writePluginValue(
    NAMESPACE,
    wsKeyOf(workspaceId),
    Object.keys(next).length === 0 ? undefined : next,
  )
}

function rawWorkspaceDefault(workspaceId: string | null | undefined): unknown {
  return rawWorkspaceField(workspaceId, DEFAULT_MODE_FIELD)
}

/** 工作区层读侧：非可选/非可默认的形态（含表外旧值）按「未配置」读 */
export function readWorkspaceDefaultMode(workspaceId: string | null | undefined): AgentFormMode | null {
  const raw = rawWorkspaceDefault(workspaceId)
  const mode = composerCanonicalMode(raw)
  if (!mode) return null
  return composerModeOf(mode)?.defaultable ? mode : null
}

/** 传 null = 「恢复内置」：撤的是本轴字段，同行的默认座位不受影响；两轴都空才删键 */
export function writeWorkspaceDefaultMode(workspaceId: string, mode: AgentFormMode | null): void {
  if (!workspaceId) return
  if (mode === null) {
    if (rawWorkspaceDefault(workspaceId) === undefined) return
    patchWorkspaceDefault(workspaceId, DEFAULT_MODE_FIELD, null)
    return
  }
  const next = composerCanonicalMode(mode)
  if (!next || !composerModeOf(next)?.defaultable) return
  if (readWorkspaceDefaultMode(workspaceId) === next) return
  patchWorkspaceDefault(workspaceId, DEFAULT_MODE_FIELD, next)
}

/**
 * 换账号 / 工作区删除后收敛（帧 17 的「诚实面」：靠 prune，不靠「ULID 不相撞」搪塞）。
 * 与 `pruneAgentContext` 各扫各的前缀，互不越界。
 */
export function pruneWorkspaceDefaults(validWorkspaceIds: Iterable<string>): void {
  const valid = new Set(validWorkspaceIds)
  for (const key of Object.keys(prefsService.pluginValues(NAMESPACE))) {
    if (!key.startsWith(WS_PREFIX)) continue
    const workspaceId = key.slice(WS_PREFIX.length)
    if (!workspaceId || valid.has(workspaceId)) continue
    prefsService.writePluginValue(NAMESPACE, key, undefined)
  }
}

/**
 * 默认会话态的唯一取数入口（帧 17：会话记忆 > 用户层 > 内置层 > 注册表首项）。
 * 纯读、无副作用；调用点（含 `defaultComposerMode` / 水合面）一律经它，不各自拼链。
 *
 * `stale` 的口径是「**存着值但这一层认不出来**」（未知串、已退役或表外形态、
 * 或不可作默认的形态），命中即降级到下一层并让调用方能提示一次；
 * 1099 D-09：不做别名归一——历史值（`extract`／`minimal`）查表未命中即记 `stale` 并落下一层，
 * 绝不改写已存值。
 */
export function resolveEffectiveMode(
  sessionId: string | null | undefined,
  workspaceId: string | null | undefined,
): EffectiveModeResolution {
  const sessionRaw = rawEntry(sessionId)?.mode
  if (typeof sessionRaw === 'string' && sessionRaw) {
    const mode = composerCanonicalMode(sessionRaw)
    if (mode) return { mode, source: 'session', stale: false }
    return { ...lowerModeLayers(workspaceId), stale: true, staleValue: sessionRaw }
  }
  return lowerModeLayers(workspaceId)
}

/** 会话层以下三层（工作区用户层 > 内置层 > 注册表首项） */
function lowerModeLayers(workspaceId: string | null | undefined): EffectiveModeResolution {
  const wsRaw = rawWorkspaceDefault(workspaceId)
  if (typeof wsRaw === 'string' && wsRaw) {
    const mode = composerCanonicalMode(wsRaw)
    if (mode && composerModeOf(mode)?.defaultable) return { mode, source: 'workspace', stale: false }
    return { ...builtinLayer(), stale: true, staleValue: wsRaw }
  }
  return builtinLayer()
}

function builtinLayer(): EffectiveModeResolution {
  const builtin = composerCanonicalMode(BUILTIN_DEFAULT_MODE)
  if (builtin && composerModeOf(builtin)?.defaultable) return { mode: builtin, source: 'builtin', stale: false }
  const first = firstComposerMode()
  if (first) return { mode: first, source: 'registry', stale: false }
  return { mode: BUILTIN_DEFAULT_MODE, source: 'builtin', stale: true }
}

/**
 * 帧 19 ③ / C-20 ①：会话态来源。无记录 = 从未显式改过 = `auto`（默认值给的）。
 * 座位动作（默认链落位 / 手选 preset）不得连带改写它——由交互面保证，本函数只读。
 */
export function readAgentModeSource(sessionId: string | null | undefined): AgentModeSource {
  const entry = rawEntry(sessionId)
  return entry ? modeSourceOf(entry) : 'auto'
}


/**
 * 1107 第二批 WP-DEFAULT：默认**Agent 预设（座位）**的用户层（概念原称「会话模式」）。
 *
 * 形状：`ws.<workspaceId>.defaultSeat` = preset id 串，与 `defaultMode` 同一行的「只增」字段。
 * 取数链与 `resolveEffectiveMode` 同形，但**只到三层**：会话记忆 > 工作区层 > 内置层。
 * 第四层（注册表首项）在本轴没有落点——形态轴的内置值是枚具体形态，注册表把它删光时要有替代。
 *
 * 内置层的口径在本批翻正（用户 2026-12-16 拍板，行为修正批）：原「内置层 = 关键词自动分派」随自动腿
 * 退场，改为**可落座名单首枚**（`knownSeatIds[0]`，即启用且 `available` 的描述符按目录序）。
 * 立项时那句「若后续要『新会话默认落到目录首枚』……需单独拍板」就是本条的依据，拍板已发生。
 * 名单为空（目录未到货 / 全部停用）时仍返回 `presetId: null` = 本轮没有座位可落，界面走占位文案。
 *
 * 兜底链同一条纪律：**不抛错、不改写已存值**，越界值只降级并带 `stale` 提示。
 */

/** 默认座位的落点层（`registry` 在本轴无落点，故链止于 `builtin`） */
export type EffectiveSeatLayer = 'session' | 'workspace' | 'builtin'

export interface EffectiveSeatResolution {
  /** 生效座位的 presetId；`null` = 本轮没有可落的座位（名单未到货或为空），或历史无归属轮次 */
  presetId: string | null
  /** 命中的层——设置页的「当前生效」徽章读它 */
  layer: EffectiveSeatLayer
  /**
   * 座位轴的记账值（只进会话记忆行，不再参与判定）：行为修正批起 `resolveAgentSeat`
   * 按 `presetId` 直接落座，`auto` + presetId 不再是「被判定核忽略」的组合；
   * 本值保留是为了让历史行读得出「这轮的座位是谁配的」。默认层绑到的座位仍按 `manual` 记。
   */
  seatSource: AgentSeatSource
  stale: boolean
  staleValue?: string
}

/** 工作区层读侧：只认非空串（写侧只落目录里选过的那枚，故这里不再校验注册表） */
export function readWorkspaceDefaultSeat(workspaceId: string | null | undefined): string | null {
  const raw = rawWorkspaceField(workspaceId, DEFAULT_SEAT_FIELD)
  return typeof raw === 'string' && raw ? raw : null
}

/** 工作区层是否显式配过默认座位（设置页的「恢复内置」按钮读它） */
export function hasWorkspaceDefaultSeat(workspaceId: string | null | undefined): boolean {
  return readWorkspaceDefaultSeat(workspaceId) !== null
}

/** 传 null = 「恢复内置」（撤本轴字段，同行的默认形态原样保留）；空串与脏值一律不认领 */
export function writeWorkspaceDefaultSeat(workspaceId: string, presetId: string | null): void {
  if (!workspaceId) return
  if (presetId === null) {
    if (rawWorkspaceField(workspaceId, DEFAULT_SEAT_FIELD) === undefined) return
    patchWorkspaceDefault(workspaceId, DEFAULT_SEAT_FIELD, null)
    return
  }
  if (!presetId) return
  if (readWorkspaceDefaultSeat(workspaceId) === presetId) return
  patchWorkspaceDefault(workspaceId, DEFAULT_SEAT_FIELD, presetId)
}

/**
 * 默认座位的唯一取数入口（会话记忆 > 工作区层 > 内置层＝名单首枚）。纯读、无副作用。
 *
 * 会话层的判定形制与既有水合面逐字对齐：只要 `session.<id>` 行在场就用它的 `presetId`
 * （空串 = 该轮**没有归属**——历史上手选「直接生成」或从未落座，都是会话层的显式决定，不下探工作区默认；
 * 1107 裁定「现有记录不改」为此保留），来源缺省仍按 `seatSourceOf` 认老数据。
 * 因此本函数替换的是「无行」那一段，不是「有行」那一段。
 *
 * `knownSeatIds` 是目录到货后的 presetId 名单（启用且 `available`，与 composer 下拉同源）：
 * 工作区层配过的座位若已停用／退役，按「这一层认不出来」降级到内置层＝名单首枚并带 `stale`
 * （与形态轴同口径）。目录未到货时传 `null`/省略——首屏不按空名单误清，也不猜首枚，
 * 这条时序与 1089 R-08 的坏 preset 夹取一致。
 */
export function resolveEffectiveSeat(
  sessionId: string | null | undefined,
  workspaceId: string | null | undefined,
  knownSeatIds?: readonly string[] | null,
): EffectiveSeatResolution {
  const entry = rawEntry(sessionId)
  if (entry) {
    const raw = entry.presetId
    return {
      presetId: typeof raw === 'string' && raw ? raw : null,
      layer: 'session',
      seatSource: seatSourceOf(entry),
      stale: false,
    }
  }
  // 内置层（2026-12-16 翻正）：没配过、或配过但这一层认不出来时，落名单首枚；名单未到/为空则不落座
  const builtinSeat = (): Pick<EffectiveSeatResolution, 'presetId' | 'layer' | 'seatSource'> => ({
    presetId: knownSeatIds?.[0] ?? null,
    layer: 'builtin',
    // 首枚兜底不是用户选的，按 `auto` 记；本值自行为修正批起只进记忆行，不参与判定
    seatSource: 'auto',
  })
  const stored = rawWorkspaceField(workspaceId, DEFAULT_SEAT_FIELD)
  // 写侧不落空串（传 null = 撤配置），但同步回来/旧版本写下的空串按「未配置」读，不报失效
  if (stored !== undefined && stored !== '') {
    if (typeof stored === 'string' && stored && (!knownSeatIds || knownSeatIds.includes(stored))) {
      return { presetId: stored, layer: 'workspace', seatSource: 'manual', stale: false }
    }
    return {
      ...builtinSeat(),
      stale: true,
      staleValue: typeof stored === 'string' ? stored : String(stored),
    }
  }
  return { ...builtinSeat(), stale: false }
}

/**
 * 1107 第二批 WP-DEFAULT：座位轴的水合补算口径，与形态轴的 `hydratedComposerMode`（1096 第 3 轮 N3-01）同形。
 * **唯一取数入口仍是上面那条链**，本函数只回答一件事——「水合到位后这次重算该不该发生」：
 * - 工作区还没水合（null/undefined）→ 不猜，返回 null，等下一次到货；
 * - 用户在本视图里手选过座位（`touched`）→ 让位，绝不覆写；
 * - 会话行已记账（链落在 `session` 层）→ 会话态优先于工作区默认，让位；
 * - 现值与链值同值也返回 null（视图层因此不需要点名任何 preset id 字面量）。
 * `knownSeatIds` 由调用点按目录复算后传入（未到货传 null = 这一轮不夹）；名单到货后同一处 effect 会再算一次。
 */
export function hydratedAgentSeat(
  workspaceId: string | null | undefined,
  sessionId: string | null | undefined,
  currentPresetId: string | null | undefined,
  touched: boolean,
  knownSeatIds: readonly string[] | null,
): EffectiveSeatResolution | null {
  if (!workspaceId || touched) return null
  const resolved = resolveEffectiveSeat(sessionId ?? null, workspaceId, knownSeatIds)
  if (resolved.layer === 'session') return null
  return resolved.presetId === (currentPresetId ?? null) ? null : resolved
}
