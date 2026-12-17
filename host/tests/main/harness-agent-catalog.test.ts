import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createAgentHostPlugins } from '@host/main/harness-agent-host'

const PRESET_PLUGIN_IDS = [
  'agent-character',
  'agent-scene',
  'agent-monster',
  'agent-weapon',
  'agent-vehicle',
  'agent-ecommerce',
  'agent-food',
  'agent-furniture',
  // 1098 R-01：四枚新角色按清单尾序参与装配锁（既有 8 员位置不动）。
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  // 1107：三枚新增用户面模式角色按清单尾序参与装配锁（前 12 员位置不动）。
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
] as const

/** 各预设的计划步数（1086 起家具智能体为七步：多一张成套系列图）。 */
const PLAN_LENGTH: Readonly<Record<string, number>> = {
  'agent-character': 6,
  'agent-scene': 6,
  'agent-monster': 6,
  'agent-weapon': 6,
  'agent-vehicle': 6,
  'agent-ecommerce': 6,
  'agent-food': 6,
  'agent-furniture': 7,
  // 1098：编排型 = 拆解/确认/结论/归档 4 步；原画走五步骨架（含 t2i 与 edit 两枚技能步）。
  // 与 packages/harness-agent/src/presets/index.ts 的清单尾序同形，逐字段一致性仍在包内门禁复算。
  'agent-script': 4,
  'agent-storyboard': 4,
  'agent-artist': 5,
  'agent-retail-ops': 4,
  // 1107：三枚新角色同走四步编排骨架（判定/确认/产出/归档），无技能步。
  'agent-video-blogger': 4,
  'agent-ad-creative': 4,
  'agent-novelist': 4,
}

/**
 * 1098 裁定：角色 1／2／4 是编排型（无技能步）⇒ 派生面 `skillScope` 为空集，
 * 不能沿用八员的 `t2i`/`edit` 锁。空集合法性的正向证据在 §14.3 V-14。
 * 1107 的三枚新角色也是编排型，同集参与该锁。
 * 1114 I-10 例外：`toolWhitelist` 不再随「无技能步」恒空——小说员的 `sample` 步声明 `write_article`，
 * 该面按员分叉的断言在 `packages/harness-agent/test/callable-presets.test.ts` 的 V-14，本文件只锁作用域。
 */
const ORCHESTRATION_PLUGIN_IDS = [
  'agent-script',
  'agent-storyboard',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]

/**
 * 「描述口径不是小说视觉句式」的 10 员：既有 3 员（1084/1085/1086）+ 1098 的 4 员 + 1107 的 3 员。
 * 用于第三份测试的「同构」校验取集，避免把新角色的交付句式误判成视觉族漂移。
 */
const NON_VISUAL_PLUGIN_IDS = [
  'agent-ecommerce',
  'agent-food',
  'agent-furniture',
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]

type ExecutorLike = {
  list(): {
    agents: Array<{
      presetId: string
      name: string
      description?: string
      skillScope?: readonly string[]
      plan?: readonly unknown[]
      /** 1098 I-01：协议字段应原样穿过 `registry.descriptors()` 到达目录（无投影白名单吞位） */
      callablePresets?: readonly string[]
    }>
  }
}

function makeContext() {
  let executor: ExecutorLike | undefined
  const effects: Array<() => void> = []
  const context = {
    harness: { listSkills: vi.fn(async () => []), invoke: vi.fn() },
    llm: { complete: vi.fn() },
    auth: { currentUserId: () => 'user-1' },
    audit: { write: vi.fn() },
    provide(_name: string, value: ExecutorLike) {
      executor = value
    },
    on() {},
    effect(fn: () => () => void) {
      effects.push(fn())
    },
  }
  return { context, effects, executor: () => executor! }
}

describe('1078 智能体目录装配', () => {
  it('agent-runtime + 15 个预设插件装配后 agents 目录返回 15 个描述符（八员 + 剧本/分镜/原画/网店运营 + 视频博主/广告创意/小说创作）', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const agents = executor().list().agents
    expect(agents.map((agent) => agent.presetId)).toEqual([
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-ecommerce',
      'agent-food',
      'agent-furniture',
      // 1098 R-01／R-11 与 1107：尾序追加（DESIGN §5.17 唯一裁定），前 8 项与改动前逐字相等。
      'agent-script',
      'agent-storyboard',
      'agent-artist',
      'agent-retail-ops',
      'agent-video-blogger',
      'agent-ad-creative',
      'agent-novelist',
    ])
    for (const agent of agents) {
      // 2026-12-02：计划插入人工确认门，视觉创作固定 6 步（提取/补全/确认/主体/细节/归档）
      // 1084：电商智能体同为 6 步（识别/确认/主图/场景/卖点/归档），技能作用域一致
      // 1085：食品智能体同构（识别/确认/主图/特写/套餐/归档）
      // 1086：家具智能体 7 步（识别/确认/白底/场景/细节/成套/归档）
      expect(agent.plan).toHaveLength(PLAN_LENGTH[agent.presetId]!)
      if (ORCHESTRATION_PLUGIN_IDS.includes(agent.presetId)) {
        // 原断言（1095 口径，全员 `['t2i','edit']`）：编排型不声明技能步，派生作用域是空集。
        expect(agent.skillScope, `${agent.presetId} 无技能步却有作用域`).toEqual([])
      } else {
        expect(agent.skillScope).toEqual(['t2i', 'edit'])
      }
    }
  })

  it('卸载预设插件后目录回退、重新装配后恢复（注册数回基线）', () => {
    const { context, effects, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    // effects[0] 是 agent-runtime 的 dispose；预设注册的 disposer 依次追加
    const presetDisposers: Array<() => void> = []
    for (const id of PRESET_PLUGIN_IDS) {
      plugins[id]!.component.apply(context as never)
      presetDisposers.push(effects[effects.length - 1]!)
    }
    // 15 = 既有 8 员 + 1098 R-01 的 4 员 + 1107 的 3 员（= PRESET_PLUGIN_IDS 的长度；装配数只随清单增长）。
    expect(executor().list().agents).toHaveLength(15)

    for (const dispose of presetDisposers) dispose()
    expect(executor().list().agents).toHaveLength(0)

    plugins['agent-scene']!.component.apply(context as never)
    expect(executor().list().agents.map((agent) => agent.presetId)).toEqual(['agent-scene'])
  })

  it('角色智能体的名称与描述与四个视觉智能体同构', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const [character, ...rest] = executor().list().agents
    // 1084/1085/1086：电商、食品与家具智能体不是小说视觉智能体，描述口径单独断言，不参与「同构」校验；
    // 1098 R-01：剧本/分镜/网店运营是编排型、原画是单张交付，四员同理各自断言。
    const visual = rest.filter((agent) => !NON_VISUAL_PLUGIN_IDS.includes(agent.presetId))
    expect(rest.at(-1)!.presetId).toBe('agent-novelist')
    expect(visual.map((agent) => agent.presetId)).toEqual([
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
    ])
    expect(character!.presetId).toBe('agent-character')
    // 旧名「IP 角色创作」不再出现在目录里（斜杠面板、运行弹窗、设置页同源展示该字段）。
    expect(character!.name).toBe('角色智能体')
    expect(character!.description).toBe(
      '从小说章节提取或从零创作角色设定，调用文生图生成角色主图，并按需生成细节设定图。',
    )
    for (const agent of visual) {
      expect(agent.description?.startsWith('从小说章节提取或从零创作')).toBe(true)
      expect(agent.description?.endsWith('，并按需生成细节设定图。')).toBe(true)
    }
    const food = rest.find((agent) => agent.presetId === 'agent-food')!
    expect(food.name).toBe('食品智能体')
    expect(food.description?.startsWith('为点餐系统生成餐品配图')).toBe(true)
    const furniture = rest.find((agent) => agent.presetId === 'agent-furniture')!
    expect(furniture.name).toBe('家具智能体')
    expect(furniture.description?.startsWith('为家具商品系统生成配图')).toBe(true)
  })

  it('1098 四员 + 1107 三员进目录后名称与「不产出图片」口径可见（角色 3 除外）', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const agents = executor().list().agents
    const byId = (presetId: string) => agents.find((agent) => agent.presetId === presetId)!
    // 工程名进 descriptor.name（用户裁定），六语词条零新键（§14.3 V-16）。
    expect(byId('agent-script').name).toBe('剧本统筹智能体')
    expect(byId('agent-storyboard').name).toBe('分镜统筹智能体')
    expect(byId('agent-artist').name).toBe('原画智能体')
    expect(byId('agent-retail-ops').name).toBe('网店运营智能体')
    // 1107：三枚新角色的工程名同样只进 descriptor.name，六语词条零新键。
    expect(byId('agent-video-blogger').name).toBe('视频博主智能体')
    expect(byId('agent-ad-creative').name).toBe('广告创意智能体')
    expect(byId('agent-novelist').name).toBe('小说创作智能体')
    for (const presetId of ORCHESTRATION_PLUGIN_IDS) {
      expect(byId(presetId).description?.endsWith('；不产出图片。'), presetId).toBe(true)
      expect(byId(presetId).skillScope).toEqual([])
    }
    // 角色 3 是唯一带技能步的新角色：作用域与既有八员同形。
    expect(byId('agent-artist').skillScope).toEqual(['t2i', 'edit'])
    // 1098 I-01/I-02：可调集经装配面到达目录——声明 `callableOverride` 的成员有条目、未声明者整位缺席（fail closed 可读前提）。
    // 计数取 packages/harness-agent/src/identity.ts 各记录 `callableOverride` 的现读长度（1107 增 8／3／5 三条）。
    const CALLABLE_COUNT: Readonly<Record<string, number>> = {
      'agent-script': 7,
      'agent-storyboard': 7,
      'agent-artist': 7,
      'agent-retail-ops': 3,
      'agent-video-blogger': 8,
      'agent-ad-creative': 3,
      'agent-novelist': 5,
    }
    for (const [presetId, count] of Object.entries(CALLABLE_COUNT)) {
      expect(byId(presetId).callablePresets?.length, presetId).toBe(count)
    }
    for (const presetId of PRESET_PLUGIN_IDS) {
      if (presetId in CALLABLE_COUNT) continue
      expect(byId(presetId).callablePresets, presetId).toBeUndefined()
    }
  })
})
