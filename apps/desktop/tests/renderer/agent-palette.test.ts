import { describe, expect, test } from 'vitest'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { enabledAgentEntries, selectableAgentEntries } from '@desktop/shared/agents'

function agent(presetId: string, overrides: Partial<AgentPresetDescriptor> = {}): AgentPresetDescriptor {
  return {
    presetId,
    name: presetId,
    version: '1.0.0',
    capabilities: [],
    available: true,
    ...overrides,
  }
}

describe('斜杠面板智能体筛选', () => {
  const catalog = [agent('agent-a'), agent('agent-b'), agent('agent-c')]

  test('未记录启停时默认启用，保持目录顺序', () => {
    expect(enabledAgentEntries(catalog, {}).map((item) => item.presetId)).toEqual([
      'agent-a',
      'agent-b',
      'agent-c',
    ])
  })

  test('停用的智能体从面板移除，启用保持', () => {
    expect(
      enabledAgentEntries(catalog, { 'agent-b': false }).map((item) => item.presetId),
    ).toEqual(['agent-a', 'agent-c'])
  })

  test('不可用智能体保留在结果中（由 UI 置为禁用态）', () => {
    const list = enabledAgentEntries([agent('agent-x', { available: false })], {})
    expect(list).toHaveLength(1)
    expect(list[0]!.available).toBe(false)
  })
})

/**
 * 1114 Q-01（用户 2026-12-17 拍板「放开到全部 15 枚」）：座位取值域＝目录内**全部**启用且 `available`
 * 的预设，不再按可调集筛除——15 枚都具备基础对话能力，`isRolePresetDescriptor` 只服务设置页分组。
 * 原断言（行为修正批 2026-12-16）：`agent-asset-empty`／`agent-asset-none` 两枚被挡，名单只给
 * `['agent-role-1', 'agent-role-2']`；现断言：同一夹具给目录全序，资产行按原位置在场。
 * 启停与 `available` 两层同批保留：「设置里选得出、座位绑不上」的假开关仍要挡。
 */
describe('1114 Q-01：座位名单放开到目录内全部启用且可用的预设', () => {
  const preset = (presetId: string, overrides: Partial<AgentPresetDescriptor> = {}) =>
    agent(presetId, { callablePresets: ['agent-asset'], ...overrides })

  test('可调集为空／缺省的资产行按目录序入名单', () => {
    const catalog = [
      agent('agent-asset-empty', { callablePresets: [] }),
      agent('agent-asset-none'),
      preset('agent-role-1'),
      preset('agent-role-2'),
    ]
    expect(selectableAgentEntries(catalog, {}).map((item) => item.presetId)).toEqual([
      'agent-asset-empty',
      'agent-asset-none',
      'agent-role-1',
      'agent-role-2',
    ])
  })

  test('名单保持目录序（默认座位取首枚的前提）', () => {
    const catalog = [preset('agent-role-b'), preset('agent-role-a')]
    expect(selectableAgentEntries(catalog, {}).map((item) => item.presetId)).toEqual([
      'agent-role-b',
      'agent-role-a',
    ])
  })

  test('停用与 available:false 的行都不列（与可调集无关）', () => {
    const catalog = [
      preset('agent-role-off'),
      preset('agent-role-down', { available: false }),
      agent('agent-asset-off'),
      agent('agent-asset-down', { available: false }),
      preset('agent-role-on'),
    ]
    expect(
      selectableAgentEntries(catalog, { 'agent-role-off': false, 'agent-asset-off': false }).map(
        (item) => item.presetId,
      ),
    ).toEqual(['agent-role-on'])
  })
})
