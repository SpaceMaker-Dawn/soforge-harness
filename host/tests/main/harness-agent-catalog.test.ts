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
 * 该面按员分叉的断言在 `packages/harness-agent/test/orchestration-surface.test.ts` 的 V-14，本文件只锁作用域。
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
      /** 1117 第三批只增：承载形态位（分区唯一真值源在身份记录，本文件锁它穿过目录）。 */
      carrier?: string
      /** 1126：会话链形态与长任务声明（全部在册预设计划为 plan 且声明 longTask）。 */
      sessionShape?: string
      longTask?: unknown
      /**
       * 1098 I-01 曾用 `callablePresets` 作「协议字段原样穿过 `registry.descriptors()` 到达目录」的靶；
       * 1117 I-02 该协议字段整面删除，本类型不再声明它，目录侧只留一条反向锁（见下方退场断言）。
       */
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
    // 工程名进 descriptor.name（用户裁定），三语词条零新键（§14.3 V-16）。
    expect(byId('agent-script').name).toBe('剧本统筹智能体')
    expect(byId('agent-storyboard').name).toBe('分镜统筹智能体')
    expect(byId('agent-artist').name).toBe('原画智能体')
    expect(byId('agent-retail-ops').name).toBe('网店运营智能体')
    // 1107：三枚新角色的工程名同样只进 descriptor.name，三语词条零新键。
    expect(byId('agent-video-blogger').name).toBe('视频博主智能体')
    expect(byId('agent-ad-creative').name).toBe('广告创意智能体')
    expect(byId('agent-novelist').name).toBe('小说创作智能体')
    for (const presetId of ORCHESTRATION_PLUGIN_IDS) {
      expect(byId(presetId).description?.endsWith('；不产出图片。'), presetId).toBe(true)
      expect(byId(presetId).skillScope).toEqual([])
    }
    // 角色 3 是唯一带技能步的新角色：作用域与既有八员同形。
    expect(byId('agent-artist').skillScope).toEqual(['t2i', 'edit'])
    // 1117 I-02：可调集从协议描述符整面退场——目录侧全员取不到该键（原两臂「声明员有条目／未声明者缺席」
    // 的正向臂随字段消失，条数口径也不再存在）。
    for (const presetId of PRESET_PLUGIN_IDS) {
      expect('callablePresets' in byId(presetId), presetId).toBe(false)
    }
  })

  it('1126 全预设长任务声明穿过目录：15 枚 sessionShape=plan 且 longTask 均在场', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const agents = executor().list().agents
    expect(agents).toHaveLength(15)
    for (const agent of agents) {
      expect(agent.sessionShape, agent.presetId).toBe('plan')
      expect(agent.longTask, agent.presetId).toBeDefined()
    }
    expect(agents.find((agent) => agent.presetId === 'agent-artist')?.longTask).toEqual({})
  })

  /**
   * 1117 第三批：设置中心分区依赖的承载形态位必须穿过 `registry.descriptors()` 到达目录面。
   * 条数与桶成员一律由目录读数现算（本批不写死 7／8／15）；编排型六员用本文件既有清单复算，
   * 分区改了装配顺序或漏投字段都会在这里露出来。
   */
  it('1117 承载形态位穿过目录到达 IPC 面：两桶非空、互斥、并集＝全量', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const agents = executor().list().agents
    const CARRIERS = new Set(['dedicated', 'asset'])
    for (const agent of agents) {
      expect(CARRIERS.has(agent.carrier), `${agent.presetId} 目录面 carrier=${String(agent.carrier)}`).toBe(true)
    }
    const asset = agents.filter((agent) => agent.carrier === 'asset').map((agent) => agent.presetId)
    const dedicated = agents.filter((agent) => agent.carrier === 'dedicated').map((agent) => agent.presetId)
    expect(asset.length, '资产桶为空——两页分区前提不成立').toBeGreaterThan(0)
    expect(dedicated.length, '专项桶为空——两页分区前提不成立').toBeGreaterThan(0)
    expect(asset.length + dedicated.length).toBe(agents.length)
    expect([...asset, ...dedicated].sort()).toEqual(agents.map((agent) => agent.presetId).sort())
    for (const presetId of ORCHESTRATION_PLUGIN_IDS) {
      expect(dedicated.includes(presetId), presetId).toBe(true)
    }
  })
})
