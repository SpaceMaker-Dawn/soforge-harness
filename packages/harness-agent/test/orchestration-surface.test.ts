import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL, WORKSPACE_READ_TOOL_ID, WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import { capabilitySurfaceOf } from '../src/loop.ts'
import { REPORT_LONG_TASK_UNIT_TOOL_ID } from '../src/tools/long-task-tools.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'
import { toolWhitelistOf } from '../src/preset.ts'
import {
  createOrchestrationPreset,
  type OrchestrationPresetSpec,
} from '../src/orchestration-preset-kit.ts'
import { AGENT_PRESET_MANIFEST } from '../src/presets/index.ts'

/**
 * 编排骨架的派生面与描述符面（§13.1 第 4／6 条、§14.3 V-14、1114 I-10）。
 *
 * 本文件是 1117 I-02 从 `test/callable-presets.test.ts` 里救出来的四枚**与可调集轴无关**的锁：
 * 能力面构成（V-14）、`tools` 的派生第二来源（I-10）、后七员描述符面、条件步一致性。
 * 同文件里另有五枚只钉「集合声明／投影／禁集派生」的用例随轴整面删除（判据函数
 * `callablePresetProblem`、派生表 `CALLABLE_PRESET_BANS`／`VISUAL_FAMILY_PRESET_IDS`、
 * 骨架 spec 的 `callablePresets` 入参都已不存在），退场反向锁见 `test/identity.test.ts` 与
 * `test/loop.test.ts`。
 * 这里是**代码闸**：`packages/harness-agent/scripts/check.mjs` 的同款判据只在 `check:ai` 文档门禁里跑。
 */

const presetOf = (pluginId: string) => AGENT_PRESET_MANIFEST.find((e) => e.pluginId === pluginId)!.preset
const stepOf = (pluginId: string, key: string) => presetOf(pluginId).steps.find((s) => s.key === key)!
/** 清单尾序的后七员：1098 的四员 + 1107 的三员；其中六枚编排型无技能步，`agent-artist` 走原画五步骨架。 */
const LATE_IDS = [
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]
const ORCHESTRATION_IDS = [
  'agent-script',
  'agent-storyboard',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]

const ORCH_SPEC: OrchestrationPresetSpec = {
  presetId: 'agent-orch-fixture',
  name: '编排夹具',
  description: '夹具描述',
  first: { key: 'first', title: '首步', system: '首步系统提示词', instruction: '首步指令' },
  confirmTitle: '确认',
  confirmText: '确认门文案',
  last: { key: 'last', title: '末步', system: '末步系统提示词', instruction: '末步指令' },
  inputHints: { createLabel: '夹具输入位' },
}

test('V-14 无技能步正向：编排六员能力面只有常驻工具，写盘工具只随小说员出现（1114 I-10 改判）', () => {
  /**
   * 原断言（1098 §14.3 V-14）：对 `ORCHESTRATION_IDS` 六员一致断
   * `assert.deepEqual(preset.descriptor.toolWhitelist, [], pluginId)`，面集取「装载工具 + 规划工具 +
   * 调起工具」三格。改判理由：1114 I-10 让小说员的 `sample` 步声明 `tools: ['write_article']`——无技能步骨架里
   * 白名单的唯一来源（`toolWhitelistOf` 的 llm 步并集分支），于是「六员白名单恒空」不再成立。
   * 收口方式是**按员分叉**而不是放宽整条断言：余下五员仍逐字取空集与空面集。
   * 1117 I-03 让调起工具那一格随执行链退场、I-02 又删掉可调集声明位，于是本环六员取到的能力面
   * 与 `test/loop.test.ts` 里那份无声明夹具逐字同形——这正是「轴退场不改能力面」的正证据。
   */
  for (const pluginId of ORCHESTRATION_IDS) {
    const preset = presetOf(pluginId)
    const declaresArticle = pluginId === 'agent-novelist'
    assert.equal(preset.steps.some((step) => step.kind === 'skill'), false, `${pluginId} 声明了技能步`)
    assert.deepEqual(
      preset.descriptor.toolWhitelist,
      declaresArticle ? [WORKSPACE_WRITE_TOOL_ID] : [],
      pluginId,
    )
    assert.deepEqual(preset.descriptor.skillBindings, [], pluginId)
    assert.deepEqual(preset.suggestedCalls, [], pluginId)
    // 1098 I-07 曾在此并入调起工具；1117 I-03 后该格恒缺，序＝常驻工具后、白名单前。
    // 1126：在册 15 枚全部声明 longTask，六编排员能力面均含 report_unit；read_workspace 仍只随非空 readScope（小说员）。
    assert.deepEqual(
      capabilitySurfaceOf(preset).map((tool) => tool.id),
      [
        SKILL_LOAD_TOOL.id,
        ...PLAN_TOOL_IDS,
        REPORT_LONG_TASK_UNIT_TOOL_ID,
        ...(declaresArticle ? [WORKSPACE_READ_TOOL_ID] : []),
        ...(declaresArticle ? [WORKSPACE_WRITE_TOOL_ID] : []),
      ],
      pluginId,
    )
  }
  // 正向锁：全员里只有小说员把写盘工具带进能力面
  const articleCarriers = AGENT_PRESET_MANIFEST
    .filter(({ preset }) => capabilitySurfaceOf(preset).some((tool) => tool.id === WORKSPACE_WRITE_TOOL_ID))
    .map(({ pluginId }) => pluginId)
  assert.deepEqual(articleCarriers, ['agent-novelist'])
  // 派生唯一真值：白名单是步骤声明的并集，不是描述符手写位
  const novelSteps = presetOf('agent-novelist').steps
  assert.deepEqual(toolWhitelistOf(novelSteps), [WORKSPACE_WRITE_TOOL_ID])
  assert.equal(
    novelSteps.filter((step) => step.kind === 'llm' && (step.tools?.length ?? 0) > 0).length,
    1,
    '小说员只该有一枚步骤声明工具（多声明说明白名单在扩散）',
  )
  // 对照臂（防"恒真断言"）：其余员（八员出图 + 原画）的能力面确实含 image.* 工具——同一表达式在它们身上为假
  const control = AGENT_PRESET_MANIFEST.filter((entry) => !ORCHESTRATION_IDS.includes(entry.pluginId))
  assert.equal(control.length, AGENT_PRESET_MANIFEST.length - ORCHESTRATION_IDS.length)
  for (const { pluginId, preset } of control) {
    const ids = capabilitySurfaceOf(preset).map((tool) => tool.id)
    assert.equal(ids.some((id) => id.startsWith('image.')), true, `${pluginId} 的能力面缺 image.*`)
  }
})

test('I-10 派生第二来源：步骤声明 tools 才进白名单，不声明即空集（夹具双向取证）', () => {
  const quiet = createOrchestrationPreset(ORCH_SPEC)
  assert.deepEqual(quiet.descriptor.toolWhitelist, [])
  assert.deepEqual(
    capabilitySurfaceOf(quiet).map((tool) => tool.id),
    [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS],
  )
  const armed = createOrchestrationPreset({
    ...ORCH_SPEC,
    last: { ...ORCH_SPEC.last, tools: [WORKSPACE_WRITE_TOOL_ID] },
  })
  assert.deepEqual(armed.descriptor.toolWhitelist, [WORKSPACE_WRITE_TOOL_ID], '声明未并进白名单＝挂载点没生效')
  assert.deepEqual(
    capabilitySurfaceOf(armed).map((tool) => tool.id),
    [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS, WORKSPACE_WRITE_TOOL_ID],
  )
  // 拼错的 id 进白名单但不进能力面（registry 查不到即跳过）：这正是 fail closed 的静默侧，
  // 由 packages/harness-agent/scripts/check.mjs 的判据 11 在文档门禁上兜住，不在本处放开。
  const typo = createOrchestrationPreset({ ...ORCH_SPEC, last: { ...ORCH_SPEC.last, tools: ['write_articl'] } })
  assert.deepEqual(typo.descriptor.toolWhitelist, ['write_articl'])
  assert.deepEqual(
    capabilitySurfaceOf(typo).map((tool) => tool.id),
    [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS],
  )
})

test('后七员描述符面（§13.1 第 6 条）：名称/描述/作用域/绑定/白名单/inputHints/plan 逐项可读', () => {
  const expectNames: Record<string, string> = {
    'agent-script': '剧本统筹智能体',
    'agent-storyboard': '分镜统筹智能体',
    'agent-artist': '原画智能体',
    'agent-retail-ops': '网店运营智能体',
    'agent-video-blogger': '视频博主智能体',
    'agent-ad-creative': '广告创意智能体',
    'agent-novelist': '小说创作智能体',
  }
  for (const pluginId of LATE_IDS) {
    const descriptor = presetOf(pluginId).descriptor
    assert.equal(descriptor.presetId, pluginId)
    assert.equal(descriptor.name, expectNames[pluginId])
    assert.ok((descriptor.description ?? '').length > 20, pluginId)
    assert.equal(descriptor.available, true, pluginId)
    assert.ok(Object.keys(descriptor.inputHints ?? {}).length > 0, `${pluginId} 缺 inputHints`)
    // 1117 I-02：可调集声明位删除后，后七员与前八员的描述符键集同形——不再按员分叉。
    assert.equal('callablePresets' in descriptor, false, `${pluginId} 描述符不应再带 callablePresets`)
    // `?? []` 只解可选类型；条数与 steps 对齐，缺失即红（不做无下限的真值断言）
    const shown = descriptor.plan ?? []
    assert.equal(shown.length, presetOf(pluginId).steps.length, `${pluginId} 展示面计划缺失`)
    assert.deepEqual(
      shown.map((step) => step.key),
      presetOf(pluginId).steps.map((step) => step.key),
      pluginId,
    )
    for (const step of shown) {
      assert.ok(step.title, `${pluginId}/${step.key} 缺标题`)
    }
  }
  // 编排六员：4 步、1 门、无技能步、作用域空集
  for (const pluginId of ORCHESTRATION_IDS) {
    const { descriptor, steps } = presetOf(pluginId)
    assert.equal(steps.length, 4, pluginId)
    assert.deepEqual(
      steps.map((step) => step.kind),
      ['llm', 'gate', 'llm', 'persist'],
      pluginId,
    )
    assert.deepEqual(descriptor.skillScope, [], pluginId)
    // 原断言（1098 口径）：`assert.deepEqual(descriptor.toolWhitelist, [], pluginId)` 对六员一致成立。
    // 1114 I-10 后小说员的白名单是 `['write_article']`（由 `sample` 步声明，非手写），其余五员仍空集。
    assert.deepEqual(
      descriptor.toolWhitelist,
      pluginId === 'agent-novelist' ? [WORKSPACE_WRITE_TOOL_ID] : [],
      pluginId,
    )
  }
  // 原画：5 步、两枚技能步、作用域与白名单同既有八员；1131 R-06 后会话链轴已退场、longTask={}
  const artist = presetOf('agent-artist')
  assert.deepEqual(
    artist.steps.map((step) => step.kind),
    ['llm', 'gate', 'skill', 'skill', 'persist'],
  )
  assert.equal('sessionShape' in artist.descriptor, false, '描述符不应再带 sessionShape 键')
  assert.deepEqual(artist.descriptor.longTask, {})
  assert.deepEqual(artist.descriptor.skillScope, ['t2i', 'edit'])
  assert.deepEqual(artist.descriptor.toolWhitelist, ['image.t2i', 'image.edit'])
  assert.deepEqual(artist.descriptor.skillBindings, [
    { skillId: 't2i', toolId: 'image.t2i', responsibilities: ['main-visual'] },
    { skillId: 'edit', toolId: 'image.edit', responsibilities: ['detail'] },
  ])
})

test('条件步一致性：`revise` 仅以 optional 标可跳过（1126 去 when），展示面标可跳过（§13.1 第 4／6 条）', () => {
  const revise = stepOf('agent-artist', 'revise') as { when?: string; optional?: boolean }
  assert.equal('when' in revise, false)
  assert.equal(revise.optional, true)
  const artistShown = presetOf('agent-artist').descriptor.plan ?? []
  assert.ok(artistShown.length > 0, 'artist 展示面计划缺失')
  const summary = artistShown.find((step) => step.key === 'revise')
  assert.ok(summary, 'revise 步未出现在展示面')
  assert.equal(summary.optional, true)
  // 其余四步不可跳过：when 缺席时 optional 也不得为真
  for (const step of presetOf('agent-artist').steps) {
    if (step.key === 'revise') continue
    assert.equal('when' in step, false, step.key)
    assert.equal('optional' in step, false, step.key)
  }
  // 分析形态的首步只在有载荷时执行：when 存在即展示面可跳过，且不得同时写 optional:false
  for (const pluginId of ['agent-script', 'agent-retail-ops', 'agent-video-blogger']) {
    const first = presetOf(pluginId).steps[0]
    assert.equal(first.kind === 'llm' && first.when, 'input.chapterText', pluginId)
    const firstShown = presetOf(pluginId).descriptor.plan ?? []
    assert.equal(firstShown.length, presetOf(pluginId).steps.length, `${pluginId} 展示面计划缺失`)
    assert.equal(
      firstShown[0]?.optional,
      true,
      `${pluginId} 的首步未在展示面标记可跳过`,
    )
  }
  // storyboard 与 1107 的广告创意／小说创作是创作形态：首步必做（无 when、无 optional）
  for (const [pluginId, key] of [
    ['agent-storyboard', 'brief'],
    ['agent-ad-creative', 'concept'],
    ['agent-novelist', 'outline'],
  ] as const) {
    const first = stepOf(pluginId, key)
    assert.equal('when' in first, false, pluginId)
    assert.equal('optional' in first, false, pluginId)
  }
})
