import { describe, expect, test } from 'vitest'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { agentPresetGroupsOf, isRolePresetDescriptor } from '@desktop/shared/agentPresets'

/**
 * 1105 落地、更名批：分层纯函数判据（node 工程；概念原称「会话模式」，现称「Agent 预设」）。
 *
 * 分层判据只读描述符既有字段：`callablePresets` 非空＝专项能力智能体（预设），其余＝资产子智能体。
 * 判据不得写死条数：夹具增补一条带 `callablePresets` 的记录后，预设分组必须 +1。
 */

function descriptor(overrides: Partial<AgentPresetDescriptor> & { presetId: string }): AgentPresetDescriptor {
  return {
    name: overrides.presetId,
    version: '1.0.0',
    capabilities: ['llm.complete'],
    available: true,
    ...overrides,
  }
}

// 1107：预设由 4 员增至 7 员，三枚新增角色按身份记录尾序排在 `agent-retail-ops` 之后。
const PRESETS = [
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
].map((presetId) => descriptor({ presetId, callablePresets: ['agent-character'] }))
const ASSETS = [
  'agent-character',
  'agent-scene',
  'agent-monster',
  'agent-weapon',
  'agent-vehicle',
  'agent-ecommerce',
  'agent-food',
  'agent-furniture',
].map((presetId) => descriptor({ presetId, callablePresets: [] }))
const CATALOG = [...ASSETS.slice(0, 8), ...PRESETS]

describe('1105 Agent 预设分层纯函数', () => {
  test('15 条现读形制目录拆为 7 专项能力预设＋8 资产子智能体，且保持各自次序', () => {
    const groups = agentPresetGroupsOf(CATALOG)
    expect(groups.map((group) => group.id)).toEqual(['rolePreset', 'assetAgent'])
    expect(groups[0]!.items.map((item) => item.presetId)).toEqual(PRESETS.map((item) => item.presetId))
    expect(groups[1]!.items.map((item) => item.presetId)).toEqual(ASSETS.map((item) => item.presetId))
  })

  test('不写死条数：增补一条带 callablePresets 的记录后预设 7→8，不修改入参', () => {
    const before = CATALOG.length
    const probe = descriptor({ presetId: 'agent-probe', callablePresets: ['agent-scene'] })
    const groups = agentPresetGroupsOf([...CATALOG, probe])
    expect(groups[0]!.items).toHaveLength(8)
    expect(groups[0]!.items.at(-1)?.presetId).toBe('agent-probe')
    expect(groups[1]!.items).toHaveLength(8)
    expect(CATALOG.length).toBe(before)
  })

  test('空目录返回两组空数组；缺省 callablePresets 归资产层', () => {
    expect(agentPresetGroupsOf([])).toEqual([
      { id: 'rolePreset', items: [] },
      { id: 'assetAgent', items: [] },
    ])
    const groups = agentPresetGroupsOf([descriptor({ presetId: 'agent-no-callable' })])
    expect(groups[0]!.items).toHaveLength(0)
    expect(groups[1]!.items.map((item) => item.presetId)).toEqual(['agent-no-callable'])
  })

  test('isRolePresetDescriptor 只认非空 callablePresets', () => {
    expect(isRolePresetDescriptor(descriptor({ presetId: 'a', callablePresets: ['b'] }))).toBe(true)
    expect(isRolePresetDescriptor(descriptor({ presetId: 'a', callablePresets: [] }))).toBe(false)
    expect(isRolePresetDescriptor(descriptor({ presetId: 'a' }))).toBe(false)
  })
})
