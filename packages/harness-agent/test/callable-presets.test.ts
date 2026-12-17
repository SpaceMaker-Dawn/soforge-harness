import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SKILL_LOAD_TOOL, WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import { capabilitySurfaceOf } from '../src/loop.ts'
import { PLAN_TOOL_IDS } from '../src/tools/plan-tools.ts'
import { AGENT_DISPATCH_TOOL_ID } from '../src/tools/dispatch-tools.ts'
import { callablePresetProblem, toolWhitelistOf } from '../src/preset.ts'
import { CALLABLE_PRESET_BANS, VISUAL_FAMILY_PRESET_IDS } from '../src/identity.ts'
import { createArtistPreset, type ArtistPresetSpec } from '../src/artist-preset-kit.ts'
import {
  createOrchestrationPreset,
  type OrchestrationPresetSpec,
} from '../src/orchestration-preset-kit.ts'
import { AGENT_PRESET_MANIFEST } from '../src/presets/index.ts'

/**
 * 1098 I-02／I-03／I-04：可调子智能体集的编译期判据、骨架工厂投影，与 §14.3 V-14 的无技能步正向。
 *
 * 这里是**代码闸**：`packages/harness-agent/scripts/check.mjs` 的同款判据只在 `check:ai` 文档门禁里跑，
 * 注入臂（V-11…I-13）是人工反证；本节把「判据真读集合内容」这条性质固化成可重跑的断言。
 * 调度执行面（实施方案 I-06…I-10、`dispatch_agent` 工具）已由同批的包内 `tools/dispatch-tools.ts` +
 * `loop.ts` 能力面并入 + 宿主调度支落码；本文件仍**只断言声明面与派生面**（能力面里没有 `image.*` 即证据），
 * 运行期调起的三条拒止腿与 `wait()` 形制在 `host/tests/main/harness-agent-dispatch.test.ts`。
 */

const presetOf = (pluginId: string) => AGENT_PRESET_MANIFEST.find((e) => e.pluginId === pluginId)!.preset
const stepOf = (pluginId: string, key: string) => presetOf(pluginId).steps.find((s) => s.key === key)!
const knownIds = AGENT_PRESET_MANIFEST.map((entry) => entry.pluginId)
/** 声明可调集的后七员（清单尾序）：1098 的四员 + 1107 的三员；其中六枚编排型无技能步，`agent-artist` 走原画五步骨架。 */
const NEW_IDS = [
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

test('可调集判据：四类问题各返回一条串，无问题返回 undefined（I-02）', () => {
  const base = { knownPresetIds: ['agent-character', 'agent-scene', 'agent-ecommerce'] }
  // ① 不在册（含拼错的在册前缀，证判据按整串比对）
  assert.match(
    callablePresetProblem({ ...base, presetId: 'agent-script', callablePresets: ['agent-nope'] })!,
    /不在册.*agent-nope/,
  )
  // ② 含自身
  assert.match(
    callablePresetProblem({ ...base, presetId: 'agent-character', callablePresets: ['agent-character'] })!,
    /含自身.*agent-character/,
  )
  // ③ 角色 1／2 禁 ecommerce（DESIGN §5.16 转写表的「不得出现在集合内」列）
  for (const presetId of ['agent-script', 'agent-storyboard']) {
    assert.match(
      callablePresetProblem({
        ...base,
        presetId,
        callablePresets: ['agent-ecommerce'],
        bannedPresetIds: CALLABLE_PRESET_BANS[presetId] ?? [],
      })!,
      /禁调.*agent-ecommerce/,
    )
  }
  // ④ 角色 4 禁视觉族五员——逐枚点名，不接受「任一」式合并
  for (const banned of VISUAL_FAMILY_PRESET_IDS) {
    assert.match(
      callablePresetProblem({
        knownPresetIds: [...knownIds],
        presetId: 'agent-retail-ops',
        callablePresets: [banned],
        bannedPresetIds: CALLABLE_PRESET_BANS['agent-retail-ops'] ?? [],
      })!,
      new RegExp(`禁调.*${banned}`),
    )
  }
  // 合法集合：在册、非自身、不撞禁集
  assert.equal(
    callablePresetProblem({
      ...base,
      presetId: 'agent-script',
      callablePresets: ['agent-character', 'agent-scene'],
      bannedPresetIds: ['agent-ecommerce'],
    }),
    undefined,
  )
})

test('缺省与空数组都短路：不写集合的既有八员行为不变（fail closed 的语义是「无调起能力」）', () => {
  assert.equal(callablePresetProblem({ presetId: 'agent-character', knownPresetIds: knownIds }), undefined)
  assert.equal(
    callablePresetProblem({ presetId: 'agent-character', knownPresetIds: knownIds, callablePresets: [] }),
    undefined,
  )
  // 空集不判禁集，也不判自身：判据只在集合非空时生效
  assert.equal(
    callablePresetProblem({
      presetId: 'agent-character',
      knownPresetIds: knownIds,
      callablePresets: [],
      bannedPresetIds: VISUAL_FAMILY_PRESET_IDS,
    }),
    undefined,
  )
})

test('清单 15 条复算零问题；声明 7 条 / 成员 40 枚（7+7+7+3+8+3+5）', () => {
  assert.equal(knownIds.length, 15)
  const declared: Array<[string, readonly string[]]> = []
  for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
    const problem = callablePresetProblem({
      presetId: pluginId,
      callablePresets: preset.descriptor.callablePresets,
      knownPresetIds: knownIds,
      bannedPresetIds: CALLABLE_PRESET_BANS[pluginId] ?? [],
    })
    assert.equal(problem, undefined, `${pluginId}: ${problem}`)
    if (preset.descriptor.callablePresets?.length) declared.push([pluginId, preset.descriptor.callablePresets])
  }
  assert.deepEqual(declared.map(([pluginId]) => pluginId), NEW_IDS)
  assert.equal(declared.reduce((sum, [, ids]) => sum + ids.length, 0), 40)
})

test('集合成员按 DESIGN §5.16 转写表逐格锁定（含顺序：默认 5 员在前、点名 2 员在后）', () => {
  assert.deepEqual(presetOf('agent-script').descriptor.callablePresets, [
    'agent-character',
    'agent-scene',
    'agent-monster',
    'agent-weapon',
    'agent-vehicle',
    'agent-food',
    'agent-furniture',
  ])
  assert.deepEqual(presetOf('agent-storyboard').descriptor.callablePresets, [
    'agent-scene',
    'agent-character',
    'agent-monster',
    'agent-weapon',
    'agent-vehicle',
    'agent-food',
    'agent-furniture',
  ])
  assert.deepEqual(presetOf('agent-artist').descriptor.callablePresets, [
    'agent-character',
    'agent-scene',
    'agent-monster',
    'agent-weapon',
    'agent-vehicle',
    'agent-food',
    'agent-furniture',
  ])
  assert.deepEqual(presetOf('agent-retail-ops').descriptor.callablePresets, [
    'agent-food',
    'agent-furniture',
    'agent-ecommerce',
  ])
  // 1107：视频博主取八员资产子智能体（记录声明序）；广告创意照 retail-ops 的商业族同级写法；
  // 小说创作取视觉族五员（与 agent-script 的默认五员同序）。
  assert.deepEqual(presetOf('agent-video-blogger').descriptor.callablePresets, [
    'agent-character',
    'agent-scene',
    'agent-monster',
    'agent-weapon',
    'agent-vehicle',
    'agent-ecommerce',
    'agent-food',
    'agent-furniture',
  ])
  assert.deepEqual(presetOf('agent-ad-creative').descriptor.callablePresets, [
    'agent-ecommerce',
    'agent-food',
    'agent-furniture',
  ])
  assert.deepEqual(presetOf('agent-novelist').descriptor.callablePresets, [
    'agent-character',
    'agent-scene',
    'agent-monster',
    'agent-weapon',
    'agent-vehicle',
  ])
  // 禁集与集合互斥：ecommerce 不入角色 1／2／3，视觉族五员不入角色 4
  for (const id of ['agent-script', 'agent-storyboard', 'agent-artist']) {
    assert.equal(presetOf(id).descriptor.callablePresets!.includes('agent-ecommerce'), false, id)
  }
  for (const banned of VISUAL_FAMILY_PRESET_IDS) {
    assert.equal(presetOf('agent-retail-ops').descriptor.callablePresets!.includes(banned), false, banned)
    assert.equal(presetOf('agent-ad-creative').descriptor.callablePresets!.includes(banned), false, banned)
  }
  // 1107：小说创作禁电商族；视频博主族别禁集为空（八员全可调）。
  assert.equal(presetOf('agent-novelist').descriptor.callablePresets!.includes('agent-ecommerce'), false)
  assert.equal(CALLABLE_PRESET_BANS['agent-video-blogger'], undefined)
})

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

const ARTIST_SPEC: ArtistPresetSpec = {
  presetId: 'agent-artist-fixture',
  name: '原画夹具',
  description: '夹具描述',
  refineSystem: '夹具系统提示词',
  fields: [['keepPoints', '要点']],
  mainPromptHint: '主体',
  revisePromptHint: '局部',
  promptFallback: '兜底',
  confirmText: '夹具确认文案',
  ratio: '3:4',
  inputHints: { createLabel: '夹具输入位' },
}

test('集合只在骨架工厂的 spec 入参声明一次：声明即投影，不声明即不写键（I-03）', () => {
  const bareOrchestration = createOrchestrationPreset(ORCH_SPEC)
  assert.equal('callablePresets' in bareOrchestration.descriptor, false)
  const declaredOrchestration = createOrchestrationPreset({
    ...ORCH_SPEC,
    callablePresets: ['agent-character'],
  })
  assert.deepEqual(declaredOrchestration.descriptor.callablePresets, ['agent-character'])
  // 投影不改派生面：callablePresets 不是 steps 的函数（否则它该由 composePreset 生成）
  assert.deepEqual(declaredOrchestration.descriptor.skillScope, bareOrchestration.descriptor.skillScope)

  const bareArtist = createArtistPreset(ARTIST_SPEC)
  assert.equal('callablePresets' in bareArtist.descriptor, false)
  const declaredArtist = createArtistPreset({ ...ARTIST_SPEC, callablePresets: ['agent-character'] })
  assert.deepEqual(declaredArtist.descriptor.callablePresets, ['agent-character'])
  assert.deepEqual(declaredArtist.descriptor.skillScope, bareArtist.descriptor.skillScope)

  // 夹具不污染清单：清单里只有 1098 的四员带该键
  for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
    assert.equal('callablePresets' in preset.descriptor, NEW_IDS.includes(pluginId), pluginId)
  }
})

test('V-14 无技能步正向：编排六员能力面只有常驻工具，写盘工具只随小说员出现（1114 I-10 改判）', () => {
  /**
   * 原断言（1098 §14.3 V-14，逐字）：对 `ORCHESTRATION_IDS` 六员一致断
   * `assert.deepEqual(preset.descriptor.toolWhitelist, [], pluginId)` 与
   * `capabilitySurfaceOf(preset).map(tool => tool.id) === [SKILL_LOAD_TOOL.id, ...PLAN_TOOL_IDS, AGENT_DISPATCH_TOOL_ID]`。
   * 改判理由：1114 I-10 让小说员的 `sample` 步声明 `tools: ['write_article']`——无技能步骨架里
   * 白名单的唯一来源（`toolWhitelistOf` 的 llm 步并集分支），于是「六员白名单恒空」不再成立。
   * 收口方式是**按员分叉**而不是放宽整条断言：余下五员仍逐字取空集与空面集。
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
    // 1098 I-07 改了这条的面集（编排三员声明了非空可调集 ⇒ 调度工具并入），新序 = 常驻工具后、白名单前
    assert.deepEqual(
      capabilitySurfaceOf(preset).map((tool) => tool.id),
      [
        SKILL_LOAD_TOOL.id,
        ...PLAN_TOOL_IDS,
        AGENT_DISPATCH_TOOL_ID,
        ...(declaresArticle ? [WORKSPACE_WRITE_TOOL_ID] : []),
      ],
      pluginId,
    )
  }
  // 正向锁：全 15 员里只有小说员把写盘工具带进能力面（其余编排员声明了可调集也不该带上它）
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
  // 对照臂（防"恒真断言"）：其余 9 员（八员出图 + 原画）的能力面确实含 image.* 工具——同一表达式在它们身上为假
  const control = AGENT_PRESET_MANIFEST.filter((entry) => !ORCHESTRATION_IDS.includes(entry.pluginId))
  assert.equal(control.length, 9)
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
  for (const pluginId of NEW_IDS) {
    const descriptor = presetOf(pluginId).descriptor
    assert.equal(descriptor.presetId, pluginId)
    assert.equal(descriptor.name, expectNames[pluginId])
    assert.ok((descriptor.description ?? '').length > 20, pluginId)
    assert.equal(descriptor.available, true, pluginId)
    assert.ok(Object.keys(descriptor.inputHints ?? {}).length > 0, `${pluginId} 缺 inputHints`)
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
  // 编排六员：4 步、1 门、无技能步、能力面不含出图工具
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
  // 原画：5 步、两枚技能步、作用域与白名单同既有八员
  const artist = presetOf('agent-artist')
  assert.deepEqual(
    artist.steps.map((step) => step.kind),
    ['llm', 'gate', 'skill', 'skill', 'persist'],
  )
  assert.deepEqual(artist.descriptor.skillScope, ['t2i', 'edit'])
  assert.deepEqual(artist.descriptor.toolWhitelist, ['image.t2i', 'image.edit'])
  assert.deepEqual(artist.descriptor.skillBindings, [
    { skillId: 't2i', toolId: 'image.t2i', responsibilities: ['main-visual'] },
    { skillId: 'edit', toolId: 'image.edit', responsibilities: ['detail'] },
  ])
})

test('条件步一致性：`revise` 的 when 与 optional 同指 revisePrompt，展示面标可跳过（§13.1 第 4／6 条）', () => {
  const revise = stepOf('agent-artist', 'revise') as { when?: string; optional?: boolean }
  assert.equal(revise.when, 'steps.analyze.revisePrompt')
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
