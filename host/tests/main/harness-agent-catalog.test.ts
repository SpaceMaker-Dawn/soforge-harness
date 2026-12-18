import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { IPC } from '@soforge/harness-protocol'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'
import { createAgentHostPlugins } from '@host/main/harness-agent-host'

const PRESET_PLUGIN_IDS = [
  // 1127：原 8 枚资产智能体已塌为角色技能；在册只余 7 枚专项能力预设。
  // 1098 R-01：四枚专项角色按清单顺序参与装配锁。
  'agent-script',
  'agent-storyboard',
  'agent-artist',
  'agent-retail-ops',
  // 1107：三枚新增专项角色按清单顺序参与装配锁。
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
] as const

/** 各预设的计划步数（仅余 7 枚专项能力预设；资产 8 枚已塌为角色技能）。 */
const PLAN_LENGTH: Readonly<Record<string, number>> = {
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
    // 1127（1119 B1）：agent-runtime inject 声明了 packages，attach/reconcileAll 在 apply 内调用。
    packages: {
      attach: () => () => {},
      reconcileAll: () => [],
    },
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
  it('agent-runtime + 7 个预设插件装配后 agents 目录返回 7 个描述符（剧本/分镜/原画/网店运营 + 视频博主/广告创意/小说创作）', () => {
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
      // 1098 R-01／R-11 与 1107：7 枚专项能力预设（原 8 枚资产智能体已塌为角色技能）。
      'agent-script',
      'agent-storyboard',
      'agent-artist',
      'agent-retail-ops',
      'agent-video-blogger',
      'agent-ad-creative',
      'agent-novelist',
    ])
    for (const agent of agents) {
      expect(agent.plan).toHaveLength(PLAN_LENGTH[agent.presetId]!)
      if (ORCHESTRATION_PLUGIN_IDS.includes(agent.presetId)) {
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
    // 7 = 1098 R-01 的 4 员 + 1107 的 3 员（= PRESET_PLUGIN_IDS 的长度；装配数只随清单增长）。
    expect(executor().list().agents).toHaveLength(7)

    for (const dispose of presetDisposers) dispose()
    expect(executor().list().agents).toHaveLength(0)

    plugins['agent-script']!.component.apply(context as never)
    expect(executor().list().agents.map((agent) => agent.presetId)).toEqual(['agent-script'])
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

  it('1126 全预设长任务声明穿过目录：7 枚 sessionShape=plan 且 longTask 均在场', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const agents = executor().list().agents
    expect(agents).toHaveLength(7)
    for (const agent of agents) {
      expect(agent.sessionShape, agent.presetId).toBe('plan')
      expect(agent.longTask, agent.presetId).toBeDefined()
    }
    expect(agents.find((agent) => agent.presetId === 'agent-artist')?.longTask).toEqual({})
  })

  /**
   * 1117 第三批：承载形态位必须穿过 `registry.descriptors()` 到达目录面。
   * 1127：资产 8 枚塌为角色技能后 asset 桶为空，7 枚全为 dedicated；carrier 字段保留。
   */
  it('1127 承载形态位穿过目录到达 IPC 面：7 枚全 dedicated、asset 桶为空', () => {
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
    expect(asset.length, '资产 8 枚已塌为角色技能，asset 桶必须为空').toBe(0)
    expect(dedicated.length, '专项桶为空——在册预设缺失').toBe(agents.length)
    expect(asset.length + dedicated.length).toBe(agents.length)
    expect([...asset, ...dedicated].sort()).toEqual(agents.map((agent) => agent.presetId).sort())
    for (const presetId of ORCHESTRATION_PLUGIN_IDS) {
      expect(dedicated.includes(presetId), presetId).toBe(true)
    }
  })

  /**
   * 1127 I-08 出参锁：`agents:list` 通道回给客户端的那一份必须是 **7 枚且全为 dedicated**。
   * 上方两枚只锁「相对关系」（asset 桶空 ⇒ dedicated.length === agents.length），目录静默少一枚不会红；
   * 本条按 IPC 出口取绝对条数＋id 去重，钉住资产 8 枚摘除后的在册闭集。
   */
  it('agents:list 出参锁：通道返回 7 枚描述符且 carrier 全为 dedicated（绝对条数）', () => {
    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    for (const id of PRESET_PLUGIN_IDS) plugins[id]!.component.apply(context as never)

    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        handlers.set(channel, fn)
      }) as never,
      {
        db: {},
        agents: () => executor(),
        authStore: { currentUserId: () => 'user-1' },
        license: { requireAccess: () => ({ userId: 'user-1' }) },
      } as never,
    )
    const listed = handlers.get(IPC.agentsList)!({}) as {
      agents: Array<{ presetId: string; carrier?: string }>
    }
    expect(listed.agents).toHaveLength(7)
    expect(new Set(listed.agents.map((agent) => agent.presetId)).size, '目录出参 id 重复').toBe(7)
    expect([...new Set(listed.agents.map((agent) => agent.carrier))]).toEqual(['dedicated'])
  })
})
