import { skillToolId } from '@desktop/shared/workspace'

/**
 * 1114 D-01 形态轴退场后，输入框只剩**归属轴**：本框这段文本是交给座位上的智能体
 * （`agents:run`），还是不归属任何智能体、直接调基础工具（`harness:invoke`，1099 D-18 的直调链）。
 *
 * 原 `composerModes.ts` 注册表承载的形态语义（`wireMode` / `payloadField` / `requiresPayload` /
 * 词条键 / 图标 / 撤销条 / 默认可设项）随轴整体删除，不留兼容投影：桌面提交的文本恒进
 * `AgentRunInput.instruction`，`chapterText` 只剩显式调用方（调度子运行）与历史 `input_json` 读取位。
 *
 * `free` **只存在于渲染层运行上下文**——不进协议、不进领域、不进宿主，也不得发往 `agents:run`；
 * 这条禁制的载体从「表里 `runsAgent: false` 那一行」变成 `isDirectDispatchOwnership` 本身。
 * 不 import electron、不 import 服务端包（AGENTS.md §3 包边界）。
 */
export type ComposerOwnership = 'agent' | 'free'

/** 直调链标记：视图与重放面都读这一枚，不写字面量 */
export const FREE_COMPOSER_OWNERSHIP: ComposerOwnership = 'free'

/** 草稿链值域（`promptDraft.assertDraftChain` 的合法 `ownership` 集） */
export const CHAIN_COMPOSER_OWNERSHIPS: readonly ComposerOwnership[] = ['agent', FREE_COMPOSER_OWNERSHIP]

/** 归属由「座位上有没有智能体」唯一决定——不再有第二枚形态状态参与判定 */
export function composerOwnershipOf(hasAgent: boolean): ComposerOwnership {
  return hasAgent ? 'agent' : FREE_COMPOSER_OWNERSHIP
}

/** 本条链是否走 `harness:invoke` 直调（等价于原 `runsAgent === false` 的查表） */
export function isDirectDispatchOwnership(value: unknown): boolean {
  return value === FREE_COMPOSER_OWNERSHIP
}

/** 提交载荷：形态轴退场后只有一枚落点，故不再是「按表取字段」而是恒定 */
export function composerRunPayload(text: string): { instruction: string } {
  return { instruction: text }
}

/** 只有基础图像能力对自由模式直调链可见（Q-05：不含 `archive` 与自定义技能）。 */
export const FREE_SKILL_IDS = ['t2i', 'edit'] as const

export type FreeSkillId = (typeof FREE_SKILL_IDS)[number]

export function isFreeSkillId(id: string): boolean {
  return (FREE_SKILL_IDS as readonly string[]).includes(id)
}

/**
 * 1089 第二批（O-B）：**「归属 → 智能体 → 技能 → 工具」的唯一决策链**。
 *
 * 无论哪种归属都按同一顺序解析，不允许任何一环被跳过：
 * - 环 1 归属：`agent` 归属智能体，`free` 按定义不归属智能体；
 * - 环 2 智能体：`agent` 必须有 `presetId`，直调链恒为 `null`；
 * - 环 3 技能：直调链只开放 `FREE_SKILL_IDS`（Q-05），其余沿用领域声明的内置技能与 `custom-*`；
 *   未注册技能在此 fail closed；
 * - 环 4 工具：`toolId` **只从 `skillId` 经领域唯一映射 `skillToolId()` 得到**（1087 I-04），
 *   渲染层不再写第二份映射表，也不存在「跳过技能直落工具」的入口。
 *
 * 出口判定 `mayInvoke` 只回答一件事：**本次是否允许触达 `harness:invoke`**。
 * 未确认（`confirmed !== true`）恒为 false；`agent` 走 `agents:run`，同样为 false。
 * 两条入口面由 `face` 标注：**提交面**（`resolveComposerDispatch` + `confirmComposerDispatch`）
 * 与**重放面**（`resolveReplayDispatch`）。第四批（O-P）后，两条面都只能把请求送进确认卡，
 * `harness:invoke` 的实际放行点全仓唯一（`settleDraftGeneration` 用 `confirmComposerDispatch(chain).mayInvoke`
 * 复算），渲染层没有第二条通往生成的路径；`free` 仍只是渲染层状态，本模块不出渲染层。
 */
export interface ComposerDispatchInput {
  ownership: ComposerOwnership
  /** 本框归属的智能体；直调链传 null/缺省 */
  agentId?: string | null
  /** 输入框当前技能位（`GenerationRequest.mode`） */
  skillId?: string | null
  /** 确认卡是否已放行（Q-06：直调链必过卡） */
  confirmed?: boolean
  /** 入口面；缺省为提交面，重放面只放宽环 3 的直调链白名单 */
  face?: ComposerDispatchFace
}

/** 链的入口面：提交（输入框）与重放（卡片「重新生成」），第四批后两者都要过确认卡 */
export type ComposerDispatchFace = 'submit' | 'replay'

export interface ComposerDispatchPlan {
  ownership: ComposerOwnership
  agentId: string | null
  skillId: string | null
  /** 领域唯一映射的产物；链路断在环 3 之前时为 null */
  toolId: string | null
  /** 这条链是从哪一面解析出来的；确认复算必须沿同一条面（重放面环 3 更宽） */
  face: ComposerDispatchFace
  /** 提交/重放两条路径决定是否发起 `harness:invoke` 的唯一依据 */
  mayInvoke: boolean
}

/** 环 2：智能体归属。直调链按定义无智能体；`agent` 缺 presetId 即链路断开。 */
function dispatchAgentId(ownership: ComposerOwnership, agentId?: string | null): string | null {
  if (isDirectDispatchOwnership(ownership)) return null
  const value = typeof agentId === 'string' ? agentId.trim() : ''
  return value || null
}

/** 环 3：技能。可见集由归属决定（直调链走白名单），越界与未注册都返回 null（fail closed）。 */
function dispatchSkillId(ownership: ComposerOwnership, skillId?: string | null, replay = false): string | null {
  const value = typeof skillId === 'string' ? skillId.trim() : ''
  if (!value) return null
  // 重放面放宽的只是「直调链的技能白名单」这一条，未注册技能仍然在同一环断开
  if (!replay && isDirectDispatchOwnership(ownership) && !isFreeSkillId(value)) return null
  return skillToolId(value) ? value : null
}

/**
 * 链是否已经走到工具（环 1–4 全通）。与 `mayInvoke` 的差别只有一项：不含 `confirmed`。
 * 第四批（O-P）后重放也要先落确认卡，落卡时 `confirmed` 恒为 false、`mayInvoke` 还不能作数，
 * 故用本函数自检「确认后是否放得行」，避免落一张永远点不动的死卡。
 * 归属值读不到（表外值）时 fail closed：不能因为「认不出这一枚」就当作直调链放行。
 */
export function isDispatchReleasable(plan: ComposerDispatchPlan): boolean {
  if (!(CHAIN_COMPOSER_OWNERSHIPS as readonly string[]).includes(plan.ownership)) return false
  return (
    isDirectDispatchOwnership(plan.ownership) &&
    plan.agentId === null &&
    plan.skillId !== null &&
    plan.toolId !== null
  )
}

export function resolveComposerDispatch(input: ComposerDispatchInput): ComposerDispatchPlan {
  const ownership = input.ownership
  const face: ComposerDispatchFace = input.face === 'replay' ? 'replay' : 'submit'
  const agentId = dispatchAgentId(ownership, input.agentId)
  const skillId = dispatchSkillId(ownership, input.skillId, face === 'replay')
  const toolId = skillId ? (skillToolId(skillId) ?? null) : null
  const skeleton: ComposerDispatchPlan = { ownership, agentId, skillId, toolId, face, mayInvoke: false }
  return { ...skeleton, mayInvoke: isDispatchReleasable(skeleton) && input.confirmed === true }
}

/**
 * 确认卡放行：沿**入卡时解析出的同一条链、同一个入口面**只把 `confirmed` 翻成 true 复算，
 * 不重新读取输入框状态（草稿属于创建它的那条链）。链断过的这里仍然是 false。
 */
export function confirmComposerDispatch(plan: ComposerDispatchPlan): ComposerDispatchPlan {
  return resolveComposerDispatch({
    ownership: plan.ownership,
    agentId: plan.agentId,
    skillId: plan.skillId,
    face: plan.face,
    confirmed: true,
  })
}

/**
 * 1089 第三批（A1）：**重放（卡片「重新生成」）也走同一条链**，不再另开通往 `harness:invoke` 的门。
 *
 * 与提交面的差异只有两处，且都不是「跳过某一环」：
 * - 环 1/环 2：重放对象是**当时已确认过的工具直调请求**，按定义不归属任何智能体，
 *   故归属环取 `free` 的口径（`agentId` 恒 null）；
 * - 环 3：放宽为「技能已注册即可」——历史卡可能是 `archive` / `custom-*`，它们不该被
 *   直调链白名单挡掉（Q-05 管的是**输入框可见集**，不是历史重放）；未注册技能仍在此断开。
 *
 * 1089 第四批（O-P，用户拍板「重生成也过确认卡」）：`confirmed` 取 **false**——
 * 重放与提交一样只能落确认卡，放行仍由 `confirmComposerDispatch` 在同一条链上复算。
 */
export interface ComposerReplayInput {
  /** 历史请求的技能位（`GenerationRequest.mode`） */
  skillId?: string | null
}

export function resolveReplayDispatch(input: ComposerReplayInput): ComposerDispatchPlan {
  return resolveComposerDispatch({
    ownership: FREE_COMPOSER_OWNERSHIP,
    agentId: null,
    skillId: input.skillId,
    face: 'replay',
    confirmed: false,
  })
}

/**
 * 自由模式直调链把 1079 命中的现成预设并入出图串（与执行器「原样追加」同源）：
 * 正向用空行分隔、负向用中文逗号连接，负向再与用户已填负向合并。
 */
export function composeFreePrompt(text: string, presetPrompt: string): string {
  const body = text.trim()
  const preset = presetPrompt.trim()
  if (!preset) return body
  if (!body) return preset
  return `${body}\n\n${preset}`
}

export function composeFreeNegative(userNegative: string, presetNegative: string): string {
  const user = userNegative.trim()
  const preset = presetNegative.trim()
  if (!preset) return user
  if (!user) return preset
  return `${user}，${preset}`
}
