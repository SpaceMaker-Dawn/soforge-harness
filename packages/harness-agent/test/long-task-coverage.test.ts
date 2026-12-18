import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL, WORKSPACE_READ_TOOL_ID } from '@soforge/harness-tool'
import { artistPreset } from '../src/identity.ts'
import { capabilitySurfaceOf } from '../src/loop.ts'
import { longTaskPolicyProblems, resolveLongTaskPolicy } from '../src/long-task.ts'
import { AGENT_PRESET_MANIFEST } from '../src/presets/index.ts'
import { REPORT_LONG_TASK_UNIT_TOOL_ID } from '../src/tools/long-task-tools.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'

/**
 * 1126：15/15 预设长任务覆盖与原画并链（A-01…A-06）；1127 资产 8 枚塌为角色技能后在册 7 枚。
 *
 * ① 在册 7 枚全部声明合法 `longTask`；② 无任何在册条目为 `free-create`；
 * ③ `agent-artist` 并链为 `plan` 且 `longTask: {}`；④ 其能力面含 `report_unit` 与两枚图像工具；
 * ⑤ 仅 `agent-novelist` 暴露 `read_workspace`；⑥ 空声明解析为默认四键。
 */

test('① 在册 7 枚预设全部声明 longTask 且 longTaskPolicyProblems 为空', () => {
  assert.equal(AGENT_PRESET_MANIFEST.length, 7)
  for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
    assert.notEqual(preset.descriptor.longTask, undefined, `${pluginId} 未声明 longTask`)
    assert.deepEqual(longTaskPolicyProblems(preset.descriptor.longTask), [], `${pluginId} 的 longTask 不合法`)
  }
})

test('② 在册预设无任何条目声明 sessionShape=free-create', () => {
  const freeCreate = AGENT_PRESET_MANIFEST
    .filter(({ preset }) => preset.descriptor.sessionShape === 'free-create')
    .map(({ pluginId }) => pluginId)
  assert.deepEqual(freeCreate, [])
  for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
    assert.equal(preset.descriptor.sessionShape, 'plan', pluginId)
  }
})

test('③ agent-artist 并链：sessionShape=plan、longTask={}', () => {
  assert.equal(artistPreset.descriptor.sessionShape, 'plan')
  assert.deepEqual(artistPreset.descriptor.longTask, {})
})

test('④ capabilitySurfaceOf(artist) 含 report_unit 与两枚图像工具', () => {
  assert.deepEqual(
    capabilitySurfaceOf(artistPreset).map((tool) => tool.id),
    [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS, REPORT_LONG_TASK_UNIT_TOOL_ID, 'image.t2i', 'image.edit'],
  )
})

test('⑤ 仅 agent-novelist 的 capabilitySurfaceOf 含 read_workspace', () => {
  const readers = AGENT_PRESET_MANIFEST
    .filter(({ preset }) => capabilitySurfaceOf(preset).some((tool) => tool.id === WORKSPACE_READ_TOOL_ID))
    .map(({ pluginId }) => pluginId)
  assert.deepEqual(readers, ['agent-novelist'])
  assert.equal(
    capabilitySurfaceOf(artistPreset).some((tool) => tool.id === WORKSPACE_READ_TOOL_ID),
    false,
  )
})

test('⑥ resolveLongTaskPolicy({}) 解析为默认四键', () => {
  assert.deepEqual(resolveLongTaskPolicy({}), {
    maxTurns: 24,
    unitChars: 1200,
    readScope: [],
    progressMode: 'unit',
  })
})
