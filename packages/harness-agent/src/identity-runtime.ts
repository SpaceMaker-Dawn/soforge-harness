import { AGENT_RUN_MODES, type AgentPresetSessionShape } from '@soforge/harness-protocol'
import {
  AGENT_IDENTITY_RECORDS,
  CALLABLE_PRESET_BANS,
  type AgentIdentityFamily,
  type AgentIdentityRecord,
  type AgentIdentitySkeleton,
} from './identity.ts'
import { callablePresetProblem } from './preset.ts'

/**
 * 1105 会话模式落地（WP-RUNTIME）：运行期身份记录的校验与装配纯函数。
 *
 * 本文件只做纯校验与数组装配——不写任何状态、不落盘、不开 IPC；编译期单源
 * `AGENT_IDENTITY_RECORDS` 与 `AGENT_PRESET_MANIFEST` 一字不改。合法记录可经
 * `extendIdentityRecords` 追加到调用方自持的数组；非法记录一律拒绝并给出点名理由
 * （fail-closed）。持久化落点与目录化加载属未拍板项（OPEN-03 与运行期身份落点），不在本批。
 *
 * 校验复用既有闭集与判据：骨架六份工厂闭集（`AgentIdentitySkeleton` 不得新开第七份）、
 * 族别闭集、协议形态两值（`AGENT_RUN_MODES`）与会话链两值（`plan`／`free-create`）、
 * 可调集校验 `callablePresetProblem`（在册／自含／禁集；禁集来自 `banFamilies` 派生并上
 * `CALLABLE_PRESET_BANS`）。`spec` 只校验为非数组对象——深层字段由对应骨架工厂承担，本批不展开。
 */

/** 骨架工厂闭集（六份之一；与 `identity.ts` 的 `AgentIdentitySkeleton` 同集）。 */
export const RUNTIME_IDENTITY_SKELETONS: readonly AgentIdentitySkeleton[] = [
  'createVisualPreset',
  'createCommercePreset',
  'createMenuPreset',
  'createFurniturePreset',
  'createOrchestrationPreset',
  'createArtistPreset',
]

/** 族别闭集（与 `identity.ts` 的 `AgentIdentityFamily` 同集）。 */
export const RUNTIME_IDENTITY_FAMILIES: readonly AgentIdentityFamily[] = [
  'visual',
  'ecommerce',
  'food',
  'furniture',
  'orchestration',
  'artist',
]

const SESSION_SHAPES: readonly AgentPresetSessionShape[] = ['plan', 'free-create']
const ID_PREFIX = 'agent-'

export interface RuntimeIdentityValidation {
  ok: boolean
  record?: AgentIdentityRecord
  reason?: string
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isNonEmptyStringArray(value: unknown): value is readonly string[] {
  return isStringArray(value) && value.length > 0
}

/**
 * 校验一条候选身份记录。
 *
 * `knownPresetIds` 是本次校验所面对的在册／已收预设 id 集（调用方给 base 与已收运行期记录）；
 * 重名、可调集成员资格都以它为准。返回首错理由，全部通过时返回 `{ ok: true, record }`（原对象）。
 */
export function validateRuntimeIdentity(
  candidate: unknown,
  knownPresetIds: readonly string[],
): RuntimeIdentityValidation {
  if (!isPlainObject(candidate)) return { ok: false, reason: '身份记录必须是对象' }
  const record = candidate as Record<string, unknown>

  const id = record.id
  if (typeof id !== 'string' || !id.trim()) return { ok: false, reason: '身份记录缺少 id' }
  if (!id.startsWith(ID_PREFIX)) return { ok: false, reason: `身份 id 必须以 ${ID_PREFIX} 开头: ${id}` }
  if (knownPresetIds.includes(id)) return { ok: false, reason: `身份 id 与在册预设重名: ${id}` }

  if (typeof record.name !== 'string' || !record.name.trim()) {
    return { ok: false, reason: `身份 ${id} 缺少名称` }
  }
  if (typeof record.description !== 'string' || !record.description.trim()) {
    return { ok: false, reason: `身份 ${id} 缺少描述` }
  }
  if (
    typeof record.family !== 'string' ||
    !RUNTIME_IDENTITY_FAMILIES.includes(record.family as AgentIdentityFamily)
  ) {
    return { ok: false, reason: `身份 ${id} 的族别不在闭集内: ${String(record.family)}` }
  }
  if (
    typeof record.skeleton !== 'string' ||
    !RUNTIME_IDENTITY_SKELETONS.includes(record.skeleton as AgentIdentitySkeleton)
  ) {
    return { ok: false, reason: `身份 ${id} 的骨架不在六份工厂闭集内: ${String(record.skeleton)}` }
  }

  const forms = record.forms
  if (!Array.isArray(forms) || forms.length === 0) {
    return { ok: false, reason: `身份 ${id} 的 forms 必须是非空数组` }
  }
  if (!forms.every((mode) => typeof mode === 'string' && (AGENT_RUN_MODES as readonly string[]).includes(mode))) {
    return { ok: false, reason: `身份 ${id} 的 forms 含未知形态: ${forms.map(String).join('/')}` }
  }
  if (new Set(forms).size !== forms.length) {
    return { ok: false, reason: `身份 ${id} 的 forms 含重复项` }
  }
  if (
    typeof record.sessionShape !== 'string' ||
    !SESSION_SHAPES.includes(record.sessionShape as AgentPresetSessionShape)
  ) {
    return { ok: false, reason: `身份 ${id} 的会话链形态不在闭集内: ${String(record.sessionShape)}` }
  }
  if (!isPlainObject(record.spec)) {
    return { ok: false, reason: `身份 ${id} 的 spec 必须是对象` }
  }
  if (typeof record.docAnchor !== 'string' || !record.docAnchor.trim()) {
    return { ok: false, reason: `身份 ${id} 缺少 docAnchor` }
  }

  const banFamilies = record.banFamilies
  if (
    !Array.isArray(banFamilies) ||
    !banFamilies.every(
      (family) => typeof family === 'string' && RUNTIME_IDENTITY_FAMILIES.includes(family as AgentIdentityFamily),
    )
  ) {
    return { ok: false, reason: `身份 ${id} 的 banFamilies 含闭集外族别` }
  }
  const callableOverride = record.callableOverride
  if (callableOverride !== null && !isStringArray(callableOverride)) {
    return { ok: false, reason: `身份 ${id} 的 callableOverride 必须是 null 或字符串数组` }
  }
  const keywords = record.routingKeywords
  if (
    !isPlainObject(keywords) ||
    !isNonEmptyStringArray(keywords.object) ||
    !isNonEmptyStringArray(keywords.context)
  ) {
    return { ok: false, reason: `身份 ${id} 的 routingKeywords 需含非空 object 与 context 字符串数组` }
  }

  const callablePresets = Array.isArray(callableOverride) ? (callableOverride as string[]) : undefined
  if (callablePresets && callablePresets.length > 0) {
    if (new Set(callablePresets).size !== callablePresets.length) {
      return { ok: false, reason: `身份 ${id} 的可调集含重复项` }
    }
    // 禁集 = 既有按 id 的族别禁集（CALLABLE_PRESET_BANS）∪ 候选自身 banFamilies 对编译期记录的派生。
    const bannedByFamily = AGENT_IDENTITY_RECORDS.filter((other) =>
      (banFamilies as string[]).includes(other.family),
    ).map((other) => other.id)
    const bannedPresetIds = [...new Set([...(CALLABLE_PRESET_BANS[id] ?? []), ...bannedByFamily])]
    // 把候选自身并入在册集：目标恰为候选自身时落 `callablePresetProblem` 的 self 分支（`id === presetId`），
    // 其余不在册目标仍按「不在册」拒。
    const knownForProblem = [...new Set([...knownPresetIds, id])]
    const problem = callablePresetProblem({ presetId: id, callablePresets, knownPresetIds: knownForProblem, bannedPresetIds })
    if (problem) return { ok: false, reason: `身份 ${id} 的${problem}` }
  }

  return { ok: true, record: candidate as unknown as AgentIdentityRecord }
}

/**
 * 装配：按序校验并追加 `additions` 到 `base` 的拷贝上；非法或重名项被跳过（fail-closed），
 * 入参数组不被修改。需要拒绝理由时调用方另行调用 `validateRuntimeIdentity`。
 */
export function extendIdentityRecords(
  base: readonly AgentIdentityRecord[],
  additions: readonly AgentIdentityRecord[],
): AgentIdentityRecord[] {
  const accepted = [...base]
  for (const addition of additions) {
    const knownPresetIds = accepted.map((record) => record.id)
    const verdict = validateRuntimeIdentity(addition, knownPresetIds)
    if (verdict.ok && verdict.record) accepted.push(verdict.record)
  }
  return accepted
}
