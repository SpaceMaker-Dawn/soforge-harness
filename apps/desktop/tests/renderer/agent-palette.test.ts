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
 * 行为修正批（用户 2026-12-16 拍板）：座位名单＝「Agent 预设」那一组，判据与设置页分组同源
 * （`isRolePresetDescriptor`＝可调集非空）。原话是「之前的子智能体，现在的 skill 技能，只作为预设 Agent 调用」，
 * 所以资产子智能体即便排在目录**首位**也不得成为默认座位——`resolveAgentSeat` 的兜底就是名单首枚。
 * 启停与 `available` 两层同批收紧：停用的预设不列，防「设置里选得出、座位绑不上」的假开关。
 */
describe('行为修正批：座位名单只收启用中的预设智能体', () => {
  const preset = (presetId: string, overrides: Partial<AgentPresetDescriptor> = {}) =>
    agent(presetId, { callablePresets: ['agent-asset'], ...overrides })

  test('可调集为空／缺省的资产行即使排在首位也不入名单', () => {
    const catalog = [
      agent('agent-asset-empty', { callablePresets: [] }),
      agent('agent-asset-none'),
      preset('agent-role-1'),
      preset('agent-role-2'),
    ]
    expect(selectableAgentEntries(catalog, {}).map((item) => item.presetId)).toEqual([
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

  test('停用与 available:false 的预设都不列', () => {
    const catalog = [
      preset('agent-role-off'),
      preset('agent-role-down', { available: false }),
      preset('agent-role-on'),
    ]
    expect(
      selectableAgentEntries(catalog, { 'agent-role-off': false }).map((item) => item.presetId),
    ).toEqual(['agent-role-on'])
  })
})
