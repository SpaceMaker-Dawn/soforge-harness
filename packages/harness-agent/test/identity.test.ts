import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AGENT_IDENTITY_PRESETS,
  AGENT_IDENTITY_RECORDS,
  CALLABLE_PRESET_BANS,
  VISUAL_FAMILY_PRESET_IDS,
  type AgentIdentityRecord,
} from '../src/identity.ts'
import { AGENT_PRESET_MANIFEST } from '../src/presets/index.ts'

/**
 * 1102（1099 D-19）：身份单源记录的结构判据。
 *
 * 记录同时承载清单条目、骨架/spec、族别禁集、可调集、分派词与描述符投影；
 * 这里钉住「15 条、顺序、七个用户面模式的形态/链形态、投影三字段直取」四条，
 * 词面溯源与投影快照的权威对账仍在 `scripts/check-agent-keywords.mjs`（C-09a–e）。
 */

const ORDER = [
  'agent-character',
  'agent-scene',
  'agent-monster',
  'agent-weapon',
  'agent-vehicle',
  'agent-ecommerce',
  'agent-food',
  'agent-furniture',
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  // 1107：三枚新增用户面模式角色追加在尾序，前 12 条逐字不动。
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]

test('身份记录恰 15 条，顺序＝清单顺序＝界面顺序（尾七枚为用户面模式角色）', () => {
  assert.equal(AGENT_IDENTITY_RECORDS.length, 15)
  assert.deepEqual(AGENT_IDENTITY_RECORDS.map((record) => record.id), ORDER)
  assert.deepEqual(AGENT_PRESET_MANIFEST.map((entry) => entry.pluginId), ORDER)
})

test('每条记录字段齐备：骨架只能是六份工厂之一，spec/docAnchor/词表非空', () => {
  const skeletons = new Set([
    'createVisualPreset',
    'createCommercePreset',
    'createMenuPreset',
    'createFurniturePreset',
    'createOrchestrationPreset',
    'createArtistPreset',
  ])
  for (const record of AGENT_IDENTITY_RECORDS) {
    assert.equal(typeof record.name, 'string', record.id)
    assert.ok(record.name.length > 1, record.id)
    assert.ok(record.description.length > 20, record.id)
    // 1114 D-01：原「`record.forms.length > 0`」断言随形态轴退场删除——记录上不再有该字段。
    assert.ok(record.spec && typeof record.spec === 'object', `${record.id} 缺 spec`)
    assert.ok(record.docAnchor.endsWith(`${record.id.replace(/^agent-/, '')}/AGENT.md`), record.id)
    assert.equal(skeletons.has(record.skeleton), true, `${record.id} 的骨架不在六份工厂内`)
    assert.ok(record.routingKeywords.object.length > 0, `${record.id} 缺 object 词`)
    assert.ok(record.routingKeywords.context.length > 0, `${record.id} 缺 context 词`)
    assert.equal(Array.isArray(record.callableOverride) || record.callableOverride === null, true, record.id)
  }
})

/**
 * 1114 D-01：原句「七个用户面模式 forms 首项即默认；sessionShape 仅 agent-artist 为 free-create」
 * 里的那半枚形态轴断言（逐枚 `forms` 首项）已无处可取——记录与描述符都不再声明形态。
 * 保留的是会话链与载荷必填两枚轴；「哪枚预设吃资料位」改由 `dispatch-tools.test.ts` 按首步引用现算。
 */
test('会话链仅 agent-artist 为 free-create；1107 两员载荷必填、视频博主缺省', () => {
  const shapeOf = (id: string) => AGENT_IDENTITY_RECORDS.find((record) => record.id === id)!.sessionShape
  // `payloadRequired` 只在声明它的记录上出现（缺省即不写键），先按记录基型收窄再读可选位。
  const recordOf = (id: string): AgentIdentityRecord => AGENT_IDENTITY_RECORDS.find((record) => record.id === id)!
  const payloadFlagOf = (id: string) => recordOf(id).payloadRequired
  assert.equal(payloadFlagOf('agent-ad-creative'), true)
  assert.equal(payloadFlagOf('agent-novelist'), true)
  assert.equal(payloadFlagOf('agent-video-blogger'), undefined)
  for (const record of AGENT_IDENTITY_RECORDS) {
    assert.equal(record.sessionShape, record.id === 'agent-artist' ? 'free-create' : 'plan', record.id)
  }
  assert.equal(shapeOf('agent-artist'), 'free-create')
})

test('描述符投影直取记录（sessionShape / routingKeywords 逐项相等，形态位已退场）', () => {
  for (const record of AGENT_IDENTITY_RECORDS) {
    const descriptor = AGENT_IDENTITY_PRESETS[record.id].descriptor
    assert.equal('forms' in descriptor, false, `${record.id} 描述符不应再带 forms 键`)
    assert.equal(descriptor.sessionShape, record.sessionShape, record.id)
    assert.deepEqual(descriptor.routingKeywords, record.routingKeywords, record.id)
    assert.equal(descriptor.presetId, record.id)
  }
})

test('族别禁集由 banFamilies 派生：新 id 归族即自动受禁，不再按 id 点名', () => {
  assert.deepEqual(VISUAL_FAMILY_PRESET_IDS, [
    'agent-character',
    'agent-scene',
    'agent-monster',
    'agent-weapon',
    'agent-vehicle',
  ])
  const visual = [...VISUAL_FAMILY_PRESET_IDS]
  // 前三枚只禁电商；视觉族正是它们的可调目标，禁掉就等于自己作废可调集
  for (const id of ['agent-script', 'agent-storyboard', 'agent-artist']) {
    assert.deepEqual(CALLABLE_PRESET_BANS[id], ['agent-ecommerce'], id)
  }
  assert.deepEqual(CALLABLE_PRESET_BANS['agent-retail-ops'], visual)
  // 1107：三枚新角色里只有广告创意与小说创作声明族别禁集；视频博主 `banFamilies: []` ⇒ 不入表。
  assert.deepEqual(CALLABLE_PRESET_BANS['agent-ad-creative'], visual)
  assert.deepEqual(CALLABLE_PRESET_BANS['agent-novelist'], ['agent-ecommerce'])
  assert.equal(CALLABLE_PRESET_BANS['agent-video-blogger'], undefined)
  // 键集＝声明了非空族别禁集的角色：1098 的三员编排 + retail-ops + 1107 的广告创意／小说创作。
  assert.deepEqual(Object.keys(CALLABLE_PRESET_BANS), [
    'agent-script',
    'agent-storyboard',
    'agent-artist',
    'agent-retail-ops',
    'agent-ad-creative',
    'agent-novelist',
  ])
  assert.equal(Object.keys(CALLABLE_PRESET_BANS).length, 6)
  for (const record of AGENT_IDENTITY_RECORDS) {
    const banned = CALLABLE_PRESET_BANS[record.id]
    if (!banned) continue
    assert.deepEqual(
      [...new Set(banned)],
      banned,
      `${record.id} 的派生禁集有重复`,
    )
    const banFamilies: readonly string[] = record.banFamilies
    for (const bannedId of banned) {
      const target = AGENT_IDENTITY_RECORDS.find((item) => item.id === bannedId)!
      assert.equal(banFamilies.includes(target.family), true, `${record.id} 禁 ${bannedId} 无族属依据`)
    }
  }
})
