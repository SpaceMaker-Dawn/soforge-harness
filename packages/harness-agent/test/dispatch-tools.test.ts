import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL } from '@soforge/harness-tool'
import { capabilitySurfaceOf } from '../src/loop.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'
import {
  AGENT_DISPATCH_TOOL_ID,
  DISPATCH_AGENT_TOOL,
  DISPATCH_TOOL_IDS,
  dispatchRunInputOf,
  isDispatchToolId,
} from '../src/tools/dispatch-tools.ts'
import { agentRunModeSpecOf } from '../src/run-modes.ts'
import { createOrchestrationPreset, type OrchestrationPresetSpec } from '../src/orchestration-preset-kit.ts'
import { AGENT_PRESET_MANIFEST } from '../src/presets/index.ts'

/**
 * 1098 I-06／I-07 的包内用例：调度工具的声明形状、闭集守卫、能力面并入判据（AC-09），
 * 与 §4.1「宿主把 `text` 按目标预设的默认形态落到载荷位」的现算规则。
 *
 * 运行期的三条拒止腿（集合／深度／未就绪）在宿主侧 `host/tests/main/harness-agent-dispatch.test.ts`：
 * 本文件不 import 宿主，只锁包内可判定的部分。
 */

const presetOf = (pluginId: string) => AGENT_PRESET_MANIFEST.find((entry) => entry.pluginId === pluginId)!.preset
const surfaceIdsOf = (pluginId: string) => capabilitySurfaceOf(presetOf(pluginId)).map((tool) => tool.id)
/** 声明了非空可调集的七员（清单尾序）：1098 的四员 + 1107 的三员。 */
const DECLARING_IDS = [
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]

test('调度工具声明形状照 §4.1：id／名称／两枚必填参数／闭集 additionalProperties／allow／available', () => {
  assert.deepEqual([...DISPATCH_TOOL_IDS], [AGENT_DISPATCH_TOOL_ID])
  assert.equal(isDispatchToolId(AGENT_DISPATCH_TOOL_ID), true)
  // 与既有工具 id 互斥：规划两支与装载支都不被误判成调度工具
  for (const id of [...PLAN_TOOL_IDS, SKILL_LOAD_TOOL.id, 'image.t2i']) {
    assert.equal(isDispatchToolId(id), false, id)
  }
  assert.equal(DISPATCH_AGENT_TOOL.id, AGENT_DISPATCH_TOOL_ID)
  assert.equal(DISPATCH_AGENT_TOOL.name, '调起子智能体')
  assert.equal(DISPATCH_AGENT_TOOL.policy, 'allow')
  assert.equal(DISPATCH_AGENT_TOOL.available, true)
  assert.deepEqual(DISPATCH_AGENT_TOOL.inputSchema.required, ['presetId', 'text'])
  assert.equal(DISPATCH_AGENT_TOOL.inputSchema.additionalProperties, false)
  assert.deepEqual(Object.keys(DISPATCH_AGENT_TOOL.inputSchema.properties ?? {}).sort(), ['presetId', 'text'])
  // D-01/D-02 口径：工具文案必须自己说清「不等终态」与「深度上限 1」，否则模型无从收敛
  assert.match(DISPATCH_AGENT_TOOL.description, /不等待子运行/)
  assert.match(DISPATCH_AGENT_TOOL.description, /调度深度上限 1/)
})

test('AC-09 能力面判据：清单 15 员里恰是那 7 员并入 dispatch_agent，位置在常驻工具之后、白名单之前', () => {
  for (const pluginId of DECLARING_IDS) {
    assert.equal(surfaceIdsOf(pluginId).includes(AGENT_DISPATCH_TOOL_ID), true, pluginId)
  }
  for (const { pluginId } of AGENT_PRESET_MANIFEST) {
    const declared = Boolean(presetOf(pluginId).descriptor.callablePresets?.length)
    assert.equal(
      surfaceIdsOf(pluginId).includes(AGENT_DISPATCH_TOOL_ID),
      declared,
      `${pluginId} 的面集并入判据与声明不一致`,
    )
  }
  assert.equal(DECLARING_IDS.length, 7)
  assert.equal(AGENT_PRESET_MANIFEST.length, 15)
  // 编排三员（无技能步）的新面：常驻三枚 + 调度一枚，仍不含任何 image.*
  assert.deepEqual(surfaceIdsOf('agent-script'), [
    SKILL_LOAD_TOOL.id,
    ...PLAN_TOOL_IDS,
    AGENT_DISPATCH_TOOL_ID,
  ])
  assert.equal(surfaceIdsOf('agent-script').some((id) => id.startsWith('image.')), false)
})

const ORCH_SPEC: OrchestrationPresetSpec = {
  presetId: 'agent-dispatch-fixture',
  name: '调度夹具',
  description: '夹具描述',
  first: { key: 'first', title: '首步', system: '首步系统提示词', instruction: '首步指令' },
  confirmTitle: '确认',
  confirmText: '确认门文案',
  last: { key: 'last', title: '末步', system: '末步系统提示词', instruction: '末步指令' },
  inputHints: { createLabel: '夹具输入位' },
}

test('集合缺省与空数组都不并入（fail closed 的面层形态）', () => {
  const bare = capabilitySurfaceOf(createOrchestrationPreset(ORCH_SPEC)).map((tool) => tool.id)
  assert.equal(bare.includes(AGENT_DISPATCH_TOOL_ID), false, '未声明集合的夹具不得看到调度工具')
  const empty = capabilitySurfaceOf(createOrchestrationPreset({ ...ORCH_SPEC, callablePresets: [] })).map((tool) => tool.id)
  assert.deepEqual(empty, bare)
  const declared = capabilitySurfaceOf(createOrchestrationPreset({ ...ORCH_SPEC, callablePresets: ['agent-character'] })).map((tool) => tool.id)
  assert.equal(declared.includes(AGENT_DISPATCH_TOOL_ID), true)
  assert.deepEqual(declared.filter((id) => id !== AGENT_DISPATCH_TOOL_ID), bare, '并入不得动其余成员')
})

/**
 * §4.1 的载荷位规则现算：目标预设首步引用 `input.chapterText` ⇒ `analyze`（写 `chapterText`），
 * 否则 ⇒ `create`（写 `instruction`）。现读分布是 11／4（1107 增 1 analyze + 2 create），
 * 创作形态是 `agent-storyboard`／`agent-artist`／`agent-ad-creative`／`agent-novelist`。
 */
test('dispatchRunInputOf：按目标首步消费的载荷位落位，字段名取 run-modes 声明表', () => {
  const EXPECTED_MODE: Readonly<Record<string, 'analyze' | 'create'>> = {
    'agent-character': 'analyze',
    'agent-scene': 'analyze',
    'agent-monster': 'analyze',
    'agent-weapon': 'analyze',
    'agent-vehicle': 'analyze',
    'agent-ecommerce': 'analyze',
    'agent-food': 'analyze',
    'agent-furniture': 'analyze',
    'agent-script': 'analyze',
    'agent-storyboard': 'create',
    'agent-artist': 'create',
    'agent-retail-ops': 'analyze',
    // 1107：视频博主的分析腿带 `when: input.chapterText`，广告创意与小说创作走创作腿。
    'agent-video-blogger': 'analyze',
    'agent-ad-creative': 'create',
    'agent-novelist': 'create',
  }
  for (const { pluginId } of AGENT_PRESET_MANIFEST) {
    const input = dispatchRunInputOf(presetOf(pluginId), '任务文本')
    const mode = EXPECTED_MODE[pluginId]!
    assert.equal(input.mode, mode, pluginId)
    const field = agentRunModeSpecOf(mode)!.payloadField
    assert.deepEqual(Object.keys(input), ['mode', field], `${pluginId} 载荷键不来自声明表`)
    assert.equal(input[field], '任务文本', pluginId)
  }
  assert.deepEqual(
    Object.values(EXPECTED_MODE).filter((mode) => mode === 'analyze').length,
    11,
    '分布改动要连同意图重算，不接受顺手加员',
  )
})
