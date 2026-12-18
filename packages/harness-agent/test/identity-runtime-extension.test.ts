import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENT_IDENTITY_RECORDS, type AgentIdentityRecord } from '../src/identity.ts'
import { extendIdentityRecords, validateRuntimeIdentity } from '../src/identity-runtime.ts'

/**
 * 1105 会话模式落地（WP-RUNTIME）：运行期身份记录校验与装配纯函数。
 *
 * 判据：合法记录通过；结构类非法记录逐类被拒并带点名理由；`extendIdentityRecords` 只追加合法
 * 且不重名记录，不修改入参与编译期 `AGENT_IDENTITY_RECORDS`。
 * 1117 I-02：原「可调集校验（复用 `callablePresetProblem`：不在册／自身／`banFamilies` 派生禁集／
 * `CALLABLE_PRESET_BANS` 既有表）」一条判据随校验腿整面删除，本文件只剩它的反向锁。
 */

const baseIds = AGENT_IDENTITY_RECORDS.map((record) => record.id)
const scriptRecord = AGENT_IDENTITY_RECORDS.find((record) => record.id === 'agent-script')!

function candidate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...scriptRecord, id: 'agent-probe', ...overrides }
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
    // 1117 I-02：`family`／`banFamilies`／`callableOverride` 三枚拒枝随校验腿一起删除（下方反向锁钉住）。
    [candidate({ skeleton: 'createUnknownPreset' }), /骨架/],
    // 1114 D-01：形态轴退场，原三枚 `forms` 拒枝（空数组／未知形态／重复项）随校验分支一起删除。
    [candidate({ sessionShape: 'other' }), /会话链形态/],
    // 1117 第三批：承载形态未知值必须拒；缺该位仍通过（协议侧可选，渲染层按 `dedicated` 回落）
    [candidate({ carrier: 'notACarrier' }), /承载形态/],
    [candidate({ spec: null }), /spec/],
    [candidate({ docAnchor: '' }), /docAnchor/],
    [candidate({ routingKeywords: { object: [], context: ['x'] } }), /routingKeywords/],
    [candidate({ routingKeywords: { object: ['x'], context: 'x' } }), /routingKeywords/],
  ]
  for (const [input, pattern] of cases) {
    const verdict = validateRuntimeIdentity(input, baseIds)
    assert.equal(verdict.ok, false)
    assert.match(String(verdict.reason), pattern)
  }
})

/**
 * 1117 I-02 退场锁（替换原「可调集校验：不在册、自身、banFamilies 派生禁集、
 * CALLABLE_PRESET_BANS 禁集都被拒」用例——四条拒枝的判定函数已无声明位可读）。
 *
 * 落地后的行为判据是反向的：按旧形制带三枚键的候选记录必须**通过**校验，
 * 否则「校验腿偷偷回来」会红；在册 id 集也不因旧键引用未知成员而被拒。
 */
test('可调集校验腿退场：带旧键的候选记录不再被判定，也不因残留键被拒', () => {
  const legacy = candidate({
    family: 'visual',
    banFamilies: ['visual'],
    callableOverride: ['agent-unknown', 'agent-probe'],
  })
  const verdict = validateRuntimeIdentity(legacy, baseIds)
  assert.equal(verdict.ok, true, `旧轴键不应再触发拒枝：${String(verdict.reason)}`)
  const clean = validateRuntimeIdentity(candidate(), baseIds)
  assert.equal(clean.ok, true)
})

test('extendIdentityRecords：只追加合法且不重名记录，不改入参、不改编译期记录数组', () => {
  const base = [...AGENT_IDENTITY_RECORDS]
  const baseLen = AGENT_IDENTITY_RECORDS.length
  const validA = candidate({ id: 'agent-probe-a' }) as unknown as AgentIdentityRecord
  const validB = candidate({ id: 'agent-probe-b' }) as unknown as AgentIdentityRecord
  const duplicate = candidate({ id: 'agent-probe-a' }) as unknown as AgentIdentityRecord
  const invalid = candidate({ id: 'agent-probe-bad', skeleton: 'createUnknownPreset' }) as unknown as AgentIdentityRecord
  const inherited = candidate({ id: 'agent-script' }) as unknown as AgentIdentityRecord

  const extended = extendIdentityRecords(base, [invalid, validA, duplicate, inherited, validB])
  assert.equal(base.length, baseLen)
  assert.equal(AGENT_IDENTITY_RECORDS.length, baseLen)
  // 条数按在册记录现读复算：五枚候选里只有两枚合法且不重名。
  assert.equal(extended.length, baseLen + 2)
  assert.deepEqual(extended.map((record) => record.id).slice(baseLen), ['agent-probe-a', 'agent-probe-b'])
  assert.equal(extendIdentityRecords(base, []).length, baseLen)
  assert.notEqual(extendIdentityRecords(base, []), base)
})
