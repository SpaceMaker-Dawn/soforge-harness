import { type AgentPresetCarrier, type AgentPresetSessionShape } from '@soforge/harness-protocol'
import { type AgentIdentityRecord, type AgentIdentitySkeleton } from './identity.ts'
import { longTaskPolicyProblems } from './long-task.ts'

/**
 * 1105 会话模式落地（WP-RUNTIME）：运行期身份记录的校验与装配纯函数。
 *
 * 本文件只做纯校验与数组装配——不写任何状态、不落盘、不开 IPC；编译期单源
 * `AGENT_IDENTITY_RECORDS` 与 `AGENT_PRESET_MANIFEST` 一字不改。合法记录可经
 * `extendIdentityRecords` 追加到调用方自持的数组；非法记录一律拒绝并给出点名理由
 * （fail-closed）。持久化落点与目录化加载属未拍板项（OPEN-03 与运行期身份落点），不在本批。
 *
 * 1117 I-02：可调集与族别两轴整面退场，本文件的族别闭集、族别成员校验、两轴的记录字段校验
 * 与调起集成员资格判据一并删除（`validateRuntimeIdentity` 的入参形状随之收窄）。
 *
 * 校验复用既有闭集与判据：骨架六份工厂闭集（`AgentIdentitySkeleton` 不得新开第七份）、
 * 会话链两值（`plan`／`free-create`）。`spec` 只校验为非数组对象——深层字段由对应骨架工厂承担，本批不展开。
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

const SESSION_SHAPES: readonly AgentPresetSessionShape[] = ['plan', 'free-create']
/** 1117 第三批：承载形态两值闭集（缺省记录按 `dedicated` 读，未知值一律拒）。 */
const CARRIERS: readonly AgentPresetCarrier[] = ['dedicated', 'asset']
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
 * 重名以它为准。返回首错理由，全部通过时返回 `{ ok: true, record }`（原对象）。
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
    typeof record.skeleton !== 'string' ||
    !RUNTIME_IDENTITY_SKELETONS.includes(record.skeleton as AgentIdentitySkeleton)
  ) {
    return { ok: false, reason: `身份 ${id} 的骨架不在六份工厂闭集内: ${String(record.skeleton)}` }
  }

  if (
    typeof record.sessionShape !== 'string' ||
    !SESSION_SHAPES.includes(record.sessionShape as AgentPresetSessionShape)
  ) {
    return { ok: false, reason: `身份 ${id} 的会话链形态不在闭集内: ${String(record.sessionShape)}` }
  }
  // 1117 第三批：编译期记录必填，运行期候选缺该位时按协议缺省读成 `dedicated`，
  // 但写了未知值必须拒——否则设置页会把它静默算进专项那一桶。
  if (record.carrier !== undefined && !CARRIERS.includes(record.carrier as AgentPresetCarrier)) {
    return { ok: false, reason: `身份 ${id} 的承载形态不在闭集内: ${String(record.carrier)}` }
  }
  const longTaskProblems = longTaskPolicyProblems(record.longTask)
  if (longTaskProblems.length > 0) {
    return { ok: false, reason: `身份 ${id} 的 longTask 声明不合法：${longTaskProblems.join('；')}` }
  }
  if (!isPlainObject(record.spec)) {
    return { ok: false, reason: `身份 ${id} 的 spec 必须是对象` }
  }
  if (typeof record.docAnchor !== 'string' || !record.docAnchor.trim()) {
    return { ok: false, reason: `身份 ${id} 缺少 docAnchor` }
  }

  const keywords = record.routingKeywords
  if (
    !isPlainObject(keywords) ||
    !isNonEmptyStringArray(keywords.object) ||
    !isNonEmptyStringArray(keywords.context)
  ) {
    return { ok: false, reason: `身份 ${id} 的 routingKeywords 需含非空 object 与 context 字符串数组` }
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
