import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENT_IDENTITY_RECORDS, type AgentIdentityRecord } from '../src/identity.ts'
import { extendIdentityRecords, validateRuntimeIdentity } from '../src/identity-runtime.ts'

/**
 * 1105 会话模式落地（WP-RUNTIME）：运行期身份记录校验与装配纯函数。
 *
 * 判据：合法记录通过；结构类非法记录逐类被拒并带点名理由；可调集校验复用
 * `callablePresetProblem`（不在册／自身／禁集）且禁集同时覆盖 `banFamilies` 派生与
 * `CALLABLE_PRESET_BANS` 既有表；`extendIdentityRecords` 只追加合法且不重名记录，
 * 不修改入参与编译期 `AGENT_IDENTITY_RECORDS`。
 */

const baseIds = AGENT_IDENTITY_RECORDS.map((record) => record.id)
const scriptRecord = AGENT_IDENTITY_RECORDS.find((record) => record.id === 'agent-script')!
const retailRecord = AGENT_IDENTITY_RECORDS.find((record) => record.id === 'agent-retail-ops')!

function candidate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...scriptRecord, id: 'agent-probe', callableOverride: ['agent-character'], ...overrides }
}

test('合法候选记录通过校验，原样返回记录', () => {
  const verdict = validateRuntimeIdentity(candidate(), baseIds)
  assert.equal(verdict.ok, true)
  assert.equal(verdict.reason, undefined)
  assert.equal(verdict.record?.id, 'agent-probe')
})

test('结构类非法记录逐类被拒并给出点名理由', () => {
  const cases: [unknown, RegExp][] = [
    [null, /对象/],
    [[], /对象/],
    ['agent-probe', /对象/],
    [candidate({ id: '' }), /缺少 id/],
    [candidate({ id: 'probe' }), /agent- 开头/],
    [candidate({ id: 'agent-script' }), /重名/],
    [candidate({ name: '' }), /缺少名称/],
    [candidate({ description: '' }), /缺少描述/],
    [candidate({ family: 'unknown' }), /族别/],
    [candidate({ skeleton: 'createUnknownPreset' }), /骨架/],
    [candidate({ forms: [] }), /forms 必须是非空数组/],
    [candidate({ forms: ['extract'] }), /未知形态/],
    [candidate({ forms: ['analyze', 'analyze'] }), /重复项/],
    [candidate({ sessionShape: 'other' }), /会话链形态/],
    [candidate({ spec: null }), /spec/],
    [candidate({ docAnchor: '' }), /docAnchor/],
    [candidate({ banFamilies: ['unknown'] }), /banFamilies/],
    [candidate({ callableOverride: 'agent-character' }), /callableOverride/],
    [candidate({ routingKeywords: { object: [], context: ['x'] } }), /routingKeywords/],
    [candidate({ routingKeywords: { object: ['x'], context: 'x' } }), /routingKeywords/],
  ]
  for (const [input, pattern] of cases) {
    const verdict = validateRuntimeIdentity(input, baseIds)
    assert.equal(verdict.ok, false)
    assert.match(String(verdict.reason), pattern)
  }
})

test('可调集校验：不在册、自身、banFamilies 派生禁集、CALLABLE_PRESET_BANS 禁集都被拒', () => {
  const unknown = validateRuntimeIdentity(candidate({ callableOverride: ['agent-unknown'] }), baseIds)
  assert.equal(unknown.ok, false)
  assert.match(String(unknown.reason), /不在册/)

  const self = validateRuntimeIdentity(candidate({ callableOverride: ['agent-probe'] }), baseIds)
  assert.equal(self.ok, false)
  assert.match(String(self.reason), /自身/)

  const bannedByFamily = validateRuntimeIdentity(
    candidate({ banFamilies: ['visual'], callableOverride: ['agent-character'] }),
    baseIds,
  )
  assert.equal(bannedByFamily.ok, false)
  assert.match(String(bannedByFamily.reason), /禁调/)

  // CALLABLE_PRESET_BANS 分支：零售运营既有禁集为视觉族五员（从在册集去掉其自身以避开重名先判）
  const knownWithoutRetail = baseIds.filter((id) => id !== 'agent-retail-ops')
  const bannedByTable = validateRuntimeIdentity(
    { ...retailRecord, callableOverride: ['agent-character'] },
    knownWithoutRetail,
  )
  assert.equal(bannedByTable.ok, false)
  assert.match(String(bannedByTable.reason), /禁调/)

  const dup = validateRuntimeIdentity(candidate({ callableOverride: ['agent-character', 'agent-character'] }), baseIds)
  assert.equal(dup.ok, false)
  assert.match(String(dup.reason), /重复项/)
})

test('extendIdentityRecords：只追加合法且不重名记录，不改入参、不改编译期记录数组', () => {
  const base = [...AGENT_IDENTITY_RECORDS]
  const validA = candidate({ id: 'agent-probe-a' }) as unknown as AgentIdentityRecord
  const validB = candidate({
    id: 'agent-probe-b',
    forms: ['create'],
    callableOverride: ['agent-scene'],
  }) as unknown as AgentIdentityRecord
  const duplicate = candidate({ id: 'agent-probe-a' }) as unknown as AgentIdentityRecord
  const invalid = candidate({ id: 'agent-probe-bad', skeleton: 'createUnknownPreset' }) as unknown as AgentIdentityRecord
  const inherited = candidate({ id: 'agent-script' }) as unknown as AgentIdentityRecord

  const extended = extendIdentityRecords(base, [invalid, validA, duplicate, inherited, validB])
  assert.equal(base.length, 12)
  assert.equal(AGENT_IDENTITY_RECORDS.length, 12)
  assert.equal(extended.length, 14)
  assert.deepEqual(extended.map((record) => record.id).slice(12), ['agent-probe-a', 'agent-probe-b'])
  assert.equal(extendIdentityRecords(base, []).length, 12)
  assert.notEqual(extendIdentityRecords(base, []), base)
})
