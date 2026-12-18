/**
 * 1106 DISPATCH-C：交付物候选冲突裁决（纯函数）。
 *
 * 规则语义来源：`docs/news/02-子智能体身份与调度矩阵.md` §4.3——该对外稿层已随 1127 I-01 整目录归档退场
 * （逐枚登记见 `docs/ARCHIVE-REGISTER.md`），正文只在该文档的 git 历史里，按登记的取回命令读：
 * `git show bd1ab89:docs/news/02-子智能体身份与调度矩阵.md`。表序即下方 {@link CONFLICT_RULE_ORDER} 的五行优先级。
 * 规则优先级只在 {@link CONFLICT_RULE_ORDER} 一处声明，裁决按数组顺序短路。
 * 不 import 宿主模块，不读写全局状态，不读取时间／随机数，不修改入参。
 */

export interface DeliverableCandidate {
  id: string
  sourceRunId: string
  presetId?: string
  /**
   * 冲突面标签：`'setting-field'`（设定字段）、`'scene-tone'`（场景基调）、
   * `'ownership-forward'`／`'ownership-reverse'`（归属越线方向）；其余值或缺失按普通交付物处理。
   */
  kind?: string
  /** 冲突面词元：共享同一词元表示对同一字段／对象提出候选 */
  keywords?: readonly string[]
  /** 调度次序（小者在前；缺省按入参位次） */
  order?: number
}

export interface ConflictResolution {
  accepted: DeliverableCandidate[]
  rejected: { candidate: DeliverableCandidate; reason: string }[]
  pending: { candidate: DeliverableCandidate; reason: string }[]
}

export type ConflictRuleId =
  | 'setting-field'
  | 'scene-tone'
  | 'ownership-forward'
  | 'ownership-reverse'
  | 'redundancy'

/** 规则优先级单处声明（顺序即短路顺序；与 02 §4.3 表序一致） */
export const CONFLICT_RULE_ORDER: readonly ConflictRuleId[] = [
  'setting-field',
  'scene-tone',
  'ownership-forward',
  'ownership-reverse',
  'redundancy',
]

type Decision =
  | { bucket: 'accepted' }
  | { bucket: 'rejected' | 'pending'; reason: string }

interface Member {
  candidate: DeliverableCandidate
  index: number
  keywords: readonly string[]
}

function normalizeKeywords(candidate: DeliverableCandidate): string[] {
  const out: string[] = []
  for (const keyword of candidate.keywords ?? []) {
    if (typeof keyword === 'string' && keyword && !out.includes(keyword)) out.push(keyword)
  }
  return out
}

function scheduleOrderOf(candidate: DeliverableCandidate): number {
  return typeof candidate.order === 'number' && Number.isFinite(candidate.order)
    ? candidate.order
    : Number.POSITIVE_INFINITY
}

function compareSchedule(a: Member, b: Member): number {
  const orderDiff = scheduleOrderOf(a.candidate) - scheduleOrderOf(b.candidate)
  if (orderDiff !== 0 && !Number.isNaN(orderDiff)) return orderDiff
  return a.index - b.index
}

/** 按词元聚合未决候选（Map 保持入参次序，保证确定性） */
function undecidedGroups(
  members: readonly Member[],
  decided: readonly (Decision | undefined)[],
): Map<string, number[]> {
  const groups = new Map<string, number[]>()
  for (const member of members) {
    if (decided[member.index]) continue
    for (const keyword of member.keywords) {
      const list = groups.get(keyword)
      if (list) list.push(member.index)
      else groups.set(keyword, [member.index])
    }
  }
  return groups
}

function applySettingField(members: readonly Member[], decided: Array<Decision | undefined>): void {
  const groups = undecidedGroups(members, decided)
  for (const [keyword, indices] of groups) {
    const open = indices.filter((index) => !decided[index])
    if (open.length < 2) continue
    if (!open.some((index) => members[index]!.candidate.kind === 'setting-field')) continue
    const ordered = [...open].sort((a, b) => compareSchedule(members[a]!, members[b]!))
    const baseline = ordered[0]!
    for (const index of ordered) {
      if (index === baseline) {
        decided[index] = { bucket: 'accepted' }
      } else {
        decided[index] = {
          bucket: 'pending',
          reason: `设定字段冲突（${keyword}）：后调度让位于先调度「${members[baseline]!.candidate.id}」，需确认`,
        }
      }
    }
  }
}

function applySceneTone(members: readonly Member[], decided: Array<Decision | undefined>): void {
  const groups = undecidedGroups(members, decided)
  for (const [keyword, indices] of groups) {
    const open = indices.filter((index) => !decided[index])
    if (open.length < 2) continue
    const tones = open
      .filter((index) => members[index]!.candidate.kind === 'scene-tone')
      .sort((a, b) => compareSchedule(members[a]!, members[b]!))
    if (tones.length === 0) continue
    const baseline = tones[0]!
    decided[baseline] = { bucket: 'accepted' }
    for (const index of tones.slice(1)) {
      decided[index] = {
        bucket: 'pending',
        reason: `场景基调冲突（${keyword}）：后调度让位于先调度「${members[baseline]!.candidate.id}」，需确认`,
      }
    }
    const toneSet = new Set(tones)
    for (const index of open) {
      if (toneSet.has(index)) continue
      decided[index] = {
        bucket: 'pending',
        reason: `口径冲突（${keyword}）：场景基调优先，以「${members[baseline]!.candidate.id}」为准，需确认`,
      }
    }
  }
}

function applyOwnership(
  members: readonly Member[],
  decided: Array<Decision | undefined>,
  kind: 'ownership-forward' | 'ownership-reverse',
): void {
  const reason =
    kind === 'ownership-forward'
      ? '归属冲突：角色 1／2／3 不承接电商详情页交付，已拒绝并转介角色 4（比例与产出目标不同）'
      : '归属冲突：角色 4 不承接概念设定图，已拒绝并转介（成套设定→角色 2，拆解判定→角色 1，单张成图→角色 3）'
  for (const member of members) {
    if (decided[member.index]) continue
    if (member.candidate.kind === kind) decided[member.index] = { bucket: 'rejected', reason }
  }
}

function applyRedundancy(members: readonly Member[], decided: Array<Decision | undefined>): void {
  const groups = undecidedGroups(members, decided)
  for (const [keyword, indices] of groups) {
    const open = indices.filter((index) => !decided[index])
    if (open.length < 2) continue
    const owners = new Set(
      open.map((index) => {
        const candidate = members[index]!.candidate
        return candidate.presetId ?? candidate.sourceRunId
      }),
    )
    if (owners.size < 2) continue
    for (const index of open) {
      decided[index] = {
        bucket: 'pending',
        reason: `冗余并列（${keyword}）：多个来源同时认领，需向用户确认`,
      }
    }
  }
}

export function resolveDeliverableConflicts(
  candidates: readonly DeliverableCandidate[],
  ruleOrder: readonly ConflictRuleId[] = CONFLICT_RULE_ORDER,
): ConflictResolution {
  const members: Member[] = candidates.map((candidate, index) => ({
    candidate,
    index,
    keywords: normalizeKeywords(candidate),
  }))
  const decided: Array<Decision | undefined> = new Array(candidates.length).fill(undefined)

  for (const rule of ruleOrder) {
    if (rule === 'setting-field') applySettingField(members, decided)
    else if (rule === 'scene-tone') applySceneTone(members, decided)
    else if (rule === 'ownership-forward') applyOwnership(members, decided, 'ownership-forward')
    else if (rule === 'ownership-reverse') applyOwnership(members, decided, 'ownership-reverse')
    else if (rule === 'redundancy') applyRedundancy(members, decided)
  }

  const accepted: DeliverableCandidate[] = []
  const rejected: { candidate: DeliverableCandidate; reason: string }[] = []
  const pending: { candidate: DeliverableCandidate; reason: string }[] = []
  for (const member of members) {
    const decision = decided[member.index]
    if (!decision || decision.bucket === 'accepted') {
      accepted.push(member.candidate)
    } else if (decision.bucket === 'rejected') {
      rejected.push({ candidate: member.candidate, reason: decision.reason })
    } else {
      pending.push({ candidate: member.candidate, reason: decision.reason })
    }
  }
  return { accepted, rejected, pending }
}
