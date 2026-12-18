import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * 1105 落地、更名批、1110 Phase 1：设置中心「Agent 预设」页（DOM 结构判据；概念原称「会话模式」）。
 *
 * 1110 把只读行式列表改成卡网格并加上卡上「设为默认」写侧（用户拍板 Q-03=c）——本文件里
 * 「面板内 0 枚按钮」的旧只读锁因此翻成「每张卡一枚、页头一枚」的形状锁，其余锁不放宽。
 *
 * 这里不 mock `@/services/agents`：`window.soforgeDesktop` 只补 `agentsList` 宿主面，
 * `loadAgentCatalog` 的 `idle → loading → ready／error` 状态机走真代码。只替身化
 * `readLastWorkspace`（jsdom 无登录态时取不到工作区，整条默认座位链会因 scope 为空而消失），
 * 写侧 `writeWorkspaceDefaultSeat`、生效链复算与落库形状都仍是生产代码。
 *
 * 面板命名避让退役锁（`SettingsModesPanel`／`id: 'modes'`／`settings.modes` 属 1093 退场面，
 * 其旧锁在 `settings-modes-retired.test.tsx` 保留）。
 *
 * 1117 I-02：可调集轴整面退场——分组纯函数与「可调用的子智能体」元信息一起删除，本页不再有任何
 * `agent-presets-group-*` 节点。原 1109 裁定 1「只搬 `assetAgent` 分组」与 1110 裁定 Q-08=b
 * 「卡面显枚数」两条判据失去对象，这里登记为**改锁**而不是删锁：本页当时钉的是「资产行也在场」
 * ＋「卡片元信息只剩会话链一枚」，那条分区真空（8 枚资产预设同列两页）已在此登记 FE-04／D-22。
 *
 * 1117 第三批：真空已填——描述符新增承载形态位 `carrier`，本页只列 `dedicated` 那一批，
 * 资产那一批改由「技能管理」页列示。原「资产行也在场」的正向锁因此**改判**为「资产行不在场」，
 * 并补一条跨页互斥＋并集全覆盖的锁（两页都由 `SettingsScreen` 同时挂载，可在同一棵树里对账）。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'en-US', 'ko-KR'] as const
const WORKSPACE_ID = 'ws-b1-1'
const PREFS_NAMESPACE = 'soforge.agentRunContext'

vi.mock('@/services/prefs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/prefs')>()
  return { ...actual, readLastWorkspace: () => 'ws-b1-1' }
})

import { SettingsScreen } from '@/components/SettingsScreen'
import { SettingsAgentPresetsPanel } from '@/components/settings/SettingsAgentPresetsPanel'
import { agentCatalogStatusStore, agentCatalogStore, agentSettingsStore } from '@/services/agents'
import { fallbackModelState } from '@/services/models'
import { prefsService } from '@/services/prefs'
import { writeWorkspaceDefaultSeat } from '@/services/agent-context-prefs'

const stub = vi.hoisted(() => ({ calls: 0, fail: false, descriptors: [] as unknown[] }))

const bridgeCache = new Map<string, unknown>()
const bridge = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => {
      stub.calls += 1
      if (stub.fail) return { ok: false, error: { code: 'unknown', message: '目录服务不可用' } }
      return { ok: true, data: { agents: stub.descriptors } }
    },
    modelsList: async () => ({ ok: true, data: fallbackModelState() }),
  },
  {
    get(target, key: string) {
      if (key in target) return target[key]
      if (!bridgeCache.has(key)) {
        bridgeCache.set(key, String(key).startsWith('on') ? () => () => {} : async () => ({ ok: true, data: [] }))
      }
      return bridgeCache.get(key)
    },
  },
)

Object.defineProperty(window, 'soforgeDesktop', { value: bridge, configurable: true })

interface FixtureDescriptor {
  presetId: string
  name: string
  version: string
  capabilities: string[]
  available: boolean
  description?: string
  sessionShape?: string
  carrier?: string
}

const ASSETS: FixtureDescriptor[] = [
  ['agent-character', '角色智能体', '角色设定'],
  ['agent-scene', '场景智能体', '场景设定'],
  ['agent-monster', '怪物智能体', '怪物设定'],
  ['agent-weapon', '武器智能体', '武器设定'],
  ['agent-vehicle', '载具智能体', '载具设定'],
  ['agent-ecommerce', '电商智能体', '电商主图'],
  ['agent-food', '食品智能体', '食品菜单图'],
  ['agent-furniture', '家具智能体', '家具场景图'],
].map(([presetId, name, description]) => ({
  presetId,
  name,
  description,
  version: '1',
  capabilities: ['skills.invoke', 'llm.complete'],
  available: true,
  sessionShape: 'plan',
  // 1117 第三批：夹具按真值源形制声明承载形态（资产侧骨架＝`asset`），不写死枚数
  carrier: 'asset',
}))

const PRESETS: FixtureDescriptor[] = [
  {
    presetId: 'agent-script',
    name: '剧本统筹智能体',
    description: '短剧分析',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    carrier: 'dedicated',
  },
  {
    presetId: 'agent-storyboard',
    name: '分镜统筹智能体',
    description: '短剧创作',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    carrier: 'dedicated',
  },
  {
    presetId: 'agent-artist',
    name: '原画智能体',
    description: '自由模式',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'free-create',
    carrier: 'dedicated',
  },
  {
    presetId: 'agent-retail-ops',
    name: '网店运营智能体',
    // 故意缺 description：验证缺省回退文案不崩溃
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    carrier: 'dedicated',
  },
  // 1107 三枚新增专项能力预设：名称与描述取自描述符数据（非本地化词条），此处只锁渲染管线。
  {
    presetId: 'agent-video-blogger',
    name: '视频博主智能体',
    description: '起号路线与选题排期',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    carrier: 'dedicated',
  },
  {
    presetId: 'agent-ad-creative',
    name: '广告创意智能体',
    description: '创意概念与主视觉方向',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    carrier: 'dedicated',
  },
  {
    presetId: 'agent-novelist',
    name: '小说创作智能体',
    description: '故事骨架与开篇样章',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    carrier: 'dedicated',
  },
]

const FIXTURE: FixtureDescriptor[] = [...ASSETS, ...PRESETS]

/** 1117 第三批：两桶都由夹具现算（判据里不出现 7／8／15 这类写死条数） */
const DEDICATED_IDS = FIXTURE.filter((item) => item.carrier === 'dedicated').map((item) => item.presetId)
const ASSET_IDS = FIXTURE.filter((item) => item.carrier === 'asset').map((item) => item.presetId)

/** 1117 I-02：原 `callableCountOf`（按夹具复算可调枚数）随声明位一起删除——卡片已无该元信息位 */

function storedSeat(): unknown {
  return prefsService.pluginValues(PREFS_NAMESPACE)[`ws.${WORKSPACE_ID}`]
}

beforeEach(() => {
  stub.calls = 0
  stub.fail = false
  stub.descriptors = FIXTURE
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  agentSettingsStore.set({})
  // 真 prefsService 是模块级单例，localStorage 在同文件的用例之间会留着
  writeWorkspaceDefaultSeat(WORKSPACE_ID, null)
})

function renderSettings(initialSection: string) {
  return render(
    <SettingsScreen
      initialSection={initialSection}
      info={null}
      sessionCount={0}
      archivedCount={0}
      storageLabel="LOCAL"
      onClose={vi.fn()}
      onLogout={vi.fn()}
      onSection={vi.fn()}
    />,
  )
}

describe('1105 Agent 预设设置页（WP-PANEL）', () => {
  test('设置导航出现「Agent 预设」，面板按卡网格平铺在册清单（分组轴已退场）', async () => {
    renderSettings('agent-presets')
    expect(screen.getByRole('button', { name: /Agent 预设/ })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())

    const grid = screen.getByTestId('agent-preset-grid')
    // 1117 第三批：卡数＝夹具专项桶长度（原断言是「在册清单全量」，随分区改判；仍不写死条数）
    expect(within(grid).getAllByTestId(/^agent-preset-row-/)).toHaveLength(DEDICATED_IDS.length)
    expect(grid.querySelectorAll('.agent-preset-card')).toHaveLength(DEDICATED_IDS.length)
    // 原 1109 裁定 1 的两条「资产组不在本页」断言失去对象：分组节点整面退场，
    // 无论角色还是资产都不再有 `agent-presets-group-*` 这一层
    expect(screen.queryAllByTestId(/^agent-presets-group-/)).toHaveLength(0)

    const scriptRow = screen.getByTestId('agent-preset-row-agent-script')
    expect(scriptRow.textContent).toContain('剧本统筹智能体')
    expect(scriptRow.textContent).toContain('agent-script')
    // 1114 D-01：原先这一行还锁 `toContain('分析模式')`——那枚文案是行内「可用形态」标签
    // （`settings.agentPresets.metaForms`）后面按 `agent.forms` 首项映射出的 `agents.form.analyze`，
    // 形态轴整枚退场后行内只剩会话链一枚标签。「模式文案不在场」收在下面那条面板级反锁里
    // 一次守住，不逐行重复。
    expect(scriptRow.textContent).toContain('计划链')
    // 1110 Q-08=b 原断言锁「可调用的子智能体: N 枚」，1117 I-02 该元信息位随声明一起删除；
    // 反向锁改钉两件事：可调轴文案不得回流，且卡面不得再铺别人的 id（可调名单曾是唯一的第二枚 id 源）
    expect(scriptRow.textContent).not.toContain('可调用的子智能体')
    expect(scriptRow.textContent).not.toContain('agent-character')
    // 行内元信息只剩会话链一枚：枚数按渲染节点复算，写死会挡住后来新增的合法元信息
    expect(scriptRow.querySelectorAll('.agent-preset-meta')).toHaveLength(1)
    // 1110 D-05：两行截断的全文兜底只能锁 `title`（jsdom 不解算 clamp，高度判据走真机）
    expect(screen.getByTestId('agent-preset-row-agent-script').querySelector('.agent-preset-desc')?.getAttribute('title')).toBe(
      '短剧分析',
    )

    const artistRow = screen.getByTestId('agent-preset-row-agent-artist')
    expect(artistRow.textContent).toContain('自由创作链')

    const retailRow = screen.getByTestId('agent-preset-row-agent-retail-ops')
    expect(retailRow.textContent).toContain('专项能力智能体')

    // 1107 三枚新角色按目录顺序排在 retail-ops 之后（原句尾的「forms 首项决定模式文案」随形态轴作废）。
    const bloggerRow = screen.getByTestId('agent-preset-row-agent-video-blogger')
    expect(bloggerRow.textContent).toContain('视频博主智能体')
    expect(bloggerRow.textContent).toContain('起号路线与选题排期')
    expect(bloggerRow.textContent).toContain('计划链')
    const adRow = screen.getByTestId('agent-preset-row-agent-ad-creative')
    expect(adRow.textContent).toContain('广告创意智能体')
    expect(adRow.querySelectorAll('.agent-preset-meta')).toHaveLength(1)
    const novelistRow = screen.getByTestId('agent-preset-row-agent-novelist')
    expect(novelistRow.textContent).toContain('小说创作智能体')

    // 1114 D-01 面板级反锁：行内元信息只剩「会话链」一枚，
    // 原先那枚「可用形态: 分析模式 / 创作模式」的三档文案一律不得回流（含未在本页出现的极简档）。
    // 逐枚点名而不是泛匹配「模式」：`agent-artist` 的目录描述本身就是「自由模式」，那是数据不是词条。
    const panelText = screen.getByTestId('agent-presets-list').textContent ?? ''
    for (const copy of ['分析模式', '创作模式', '极简模式', '可用形态']) {
      expect(panelText, `Agent 预设页又出现形态文案：${copy}`).not.toContain(copy)
    }
    // 1117 I-02 同轴反锁：可调集的两档读数（「无」／「N 枚」）都无宿主，整轴不得回来
    expect(panelText, 'Agent 预设页又出现可调集文案').not.toContain('可调用的子智能体')

    // 1109 原断言：`agent-character` 不属于本页（资产组已搬走）；1117 I-02 分组轴退场后这里一度
    // 改钉「资产行也在场」，第三批分区落码 ⇒ 改判回「资产行一律不在场」，逐枚按夹具现算。
    // 8 枚资产行的去向由「技能管理」页与下面那条跨页对账锁覆盖，真空已填（FE-04 只剩目录技能装载）。
    expect(screen.queryByTestId('agent-preset-row-agent-character')).toBeNull()
    for (const presetId of ASSET_IDS) {
      expect(screen.queryByTestId(`agent-preset-row-${presetId}`), `${presetId} 又挤回 Agent 预设页`).toBeNull()
    }
    expect(within(grid).getAllByTestId(/^agent-preset-row-/).map((node) => node.getAttribute('data-testid')).sort())
      .toEqual([...DEDICATED_IDS].map((presetId) => `agent-preset-row-${presetId}`).sort())

    // 1110 Q-03=c 翻正旧只读锁：写侧收在卡上——每卡一枚「设为默认」，页头一枚「恢复内置默认」，
    // 除此之外面板内没有输入控件（启停仍属「智能体管理」页，整卡不可点）
    const panel = screen.getByTestId('agent-presets-list').closest('section')
    expect(panel).not.toBeNull()
    expect(panel!.querySelectorAll('input, select, textarea, [role="switch"]')).toHaveLength(0)
    const setButtons = panel!.querySelectorAll<HTMLButtonElement>('button[data-testid^="agent-preset-set-default-"]')
    // 1117 第三批：卡上写侧只覆盖本页在册的专项桶（资产预设的默认座位仍由 composer／智能体管理落）
    expect(setButtons).toHaveLength(DEDICATED_IDS.length)
    expect(screen.getByTestId('agent-presets-reset-default')).toBeTruthy()
    // 未配过默认 ⇒ 任何卡都不亮 badge（§5.1 的负断言）；行为修正批起内置层＝名单首枚，
    // 页头 hint 显「当前默认：…（内置首枚）」而非「自动分派」，且默认卡仍不亮（badge 只标工作区层配过的值）
    expect(screen.queryAllByTestId(/^agent-preset-default-badge-/)).toHaveLength(0)
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('内置首枚')
    // 无生效默认时每枚「设为默认」都可点（scope 已由替身给出）
    expect(Array.from(setButtons).every((node) => !node.disabled)).toBe(true)
  })

  /**
   * 1117 第三批的正靶：两页分区互斥且并集＝目录全量。
   *
   * 设置中心把所有面板同时挂载（DOM 在场 ≠ 可见，1107 验收记过这个陷阱），所以两页的行集能在
   * 同一棵树里直接对账——这条锁比逐页各钉一条更能挡「把同一批塞进两页」的改法。
   * 条数一律由夹具现算，两页计数行的读数一并钉住（分错页时计数会先漂）。
   */
  test('两页分区互斥且并集＝目录全量，计数行读数随桶走', async () => {
    renderSettings('agent-presets')
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())
    await waitFor(() => expect(screen.getByTestId('subagents-list')).toBeTruthy())

    const rowIds = (prefix: string) =>
      [...document.querySelectorAll(`[data-testid^="${prefix}-"]`)]
        .map((node) => (node.getAttribute('data-testid') ?? '').slice(prefix.length + 1))
        .filter((id) => id.startsWith('agent-'))
    const here = rowIds('agent-preset-row')
    const there = rowIds('subagents-row')
    expect([...here].sort()).toEqual([...DEDICATED_IDS].sort())
    expect([...there].sort()).toEqual([...ASSET_IDS].sort())
    expect(here.filter((id) => there.includes(id)), '同一枚预设出现在两页').toEqual([])
    expect([...here, ...there].sort()).toEqual(FIXTURE.map((item) => item.presetId).sort())
    expect(screen.getByTestId('agent-presets-list').textContent).toContain(`${DEDICATED_IDS.length} 项`)
    expect(screen.getByTestId('subagents-list').textContent).toContain(`${ASSET_IDS.length} 项`)
  })

  /**
   * 兼容臂：目录未带 `carrier`（旧形制／装载腿未落）时整批按 `dedicated` 读——
   * 预设页不会画成空目录，「技能管理」页走自己的空态；缺省口径只在共享层一处声明。
   */
  test('目录未带 carrier 时按专项回落：预设页不平铺为空', async () => {
    stub.descriptors = FIXTURE.map(({ carrier, ...rest }) => rest)
    renderSettings('agent-presets')
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())
    expect(document.querySelectorAll('[data-testid^="agent-preset-row-"]')).toHaveLength(FIXTURE.length)
    await waitFor(() => expect(screen.getByTestId('subagents-empty')).toBeTruthy())
    expect(screen.queryByTestId('subagents-list')).toBeNull()
  })

  test('点卡上「设为默认」→ 落库 ws.<id>.defaultSeat，badge／页头 hint／钮禁用态同帧更新', async () => {
    const user = userEvent.setup()
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())
    expect(storedSeat()).toBeUndefined()

    await user.click(screen.getByTestId('agent-preset-set-default-agent-storyboard'))
    expect(storedSeat()).toEqual({ defaultSeat: 'agent-storyboard' })
    // 只有命中那张卡亮实心 badge，其余卡一律不亮（非色相状态位）
    const badge = screen.getByTestId('agent-preset-default-badge-agent-storyboard')
    expect(badge.textContent).toContain('本工作区默认')
    expect(badge.classList.contains('agent-preset-badge')).toBe(true)
    expect(screen.queryAllByTestId(/^agent-preset-default-badge-/)).toHaveLength(1)
    expect(screen.getByTestId('agent-preset-row-agent-storyboard').className).toContain('is-current')
    expect(screen.getByTestId('agent-preset-row-agent-script').className).not.toContain('is-current')
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('分镜统筹智能体')
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('本工作区')
    expect(screen.getByTestId('agent-preset-set-default-agent-storyboard').disabled).toBe(true)
    expect(screen.getByTestId('agent-preset-set-default-agent-script').disabled).toBe(false)
    expect(screen.getByTestId('agent-presets-reset-default').disabled).toBe(false)
    // 只写工作区层，不往会话层塞行（与 1094 帧 17 同口径）
    expect(
      Object.keys(prefsService.pluginValues(PREFS_NAMESPACE)).filter((key) => key.startsWith('session.')),
    ).toEqual([])
  })

  test('已配默认时该卡预亮 badge；点「恢复内置默认」删键而非写 null，badge 全灭', async () => {
    const user = userEvent.setup()
    writeWorkspaceDefaultSeat(WORKSPACE_ID, 'agent-novelist')
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-preset-default-badge-agent-novelist')).toBeTruthy())
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('小说创作智能体')

    await user.click(screen.getByTestId('agent-presets-reset-default'))
    expect(storedSeat()).toBeUndefined()
    expect(screen.queryAllByTestId(/^agent-preset-default-badge-/)).toHaveLength(0)
    // 撤键后回到内置层＝名单首枚（行为修正批），界面上仍读得出这轮会落谁
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('内置首枚')
    expect(screen.getByTestId('agent-presets-reset-default').disabled).toBe(true)
  })

  test('停用（账号级）的预设显「已停用」、不可落座；已存的默认若停用则无卡亮 badge', async () => {
    writeWorkspaceDefaultSeat(WORKSPACE_ID, 'agent-artist')
    // 启停记录走真 `agentSettingsStore`：与「智能体管理」页同一把夹子
    agentSettingsStore.set({ 'agent-artist': false })
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())

    const offCard = screen.getByTestId('agent-preset-row-agent-artist')
    expect(offCard.textContent).toContain('已停用')
    expect(offCard.className).toContain('is-off')
    expect(screen.getByTestId('agent-preset-set-default-agent-artist').disabled).toBe(true)
    // 停用行被 `knownSeatIds` 夹掉 ⇒ 链落内置层＝名单首枚 ⇒ 任何卡都不亮 badge，页头回显首枚那员
    expect(screen.queryAllByTestId(/^agent-preset-default-badge-/)).toHaveLength(0)
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('内置首枚')
  })

  /**
   * 1117 第五腿（工单项 4）：本页逐臂都能按 `data-testid` 指认——页级 section／计数行／脚注三枚此前
   * 未渲 testid（锁只能靠 class），卡内名称·键位·描述·会话链四形也只在部分用例里被顺带覆盖。
   * 本例把「testid 节点 ⊂ 行节点 ＋ 文案＝词条现值」逐一钉住：任一臂改名或漏渲即红，失败信息按臂可分。
   */
  test('逐臂 testid 齐备：页／计数／脚注与卡内四形都能按 id 指认到同一节点', async () => {
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())

    const section = screen.getByTestId('agent-presets-panel')
    expect(section.getAttribute('aria-label'), '页级 testid 没指到本页 section').toBe(ZH.agentPresets.aria)
    expect(section.contains(screen.getByTestId('agent-presets-list')), '列示段不在页级 testid 内').toBe(true)
    expect(screen.getByTestId('agent-presets-reset-default').closest('section')).toBe(section)
    expect(screen.getByTestId('agent-presets-note').closest('section')).toBe(section)
    expect(screen.getByTestId('agent-presets-count').textContent).toBe(
      ZH.agentPresets.count.replace('{count}', String(DEDICATED_IDS.length)),
    )

    for (const presetId of DEDICATED_IDS) {
      const row = screen.getByTestId(`agent-preset-row-${presetId}`)
      for (const [arm, node] of [
        ['name', screen.getByTestId(`agent-preset-name-${presetId}`)],
        ['key', screen.getByTestId(`agent-preset-key-${presetId}`)],
        ['desc', screen.getByTestId(`agent-preset-desc-${presetId}`)],
        ['shape', screen.getByTestId(`agent-preset-shape-${presetId}`)],
        ['set-default', screen.getByTestId(`agent-preset-set-default-${presetId}`)],
      ] as const) {
        expect(row.contains(node), `${presetId} 卡的 ${arm} 臂不在卡级 testid 内`).toBe(true)
      }
      expect(screen.getByTestId(`agent-preset-key-${presetId}`).textContent).toBe(presetId)
    }
    // 资产桶既不在本页列示，就不该留下任何一形 testid（分区谓词写反时本行先红）
    for (const presetId of ASSET_IDS) {
      expect(screen.queryByTestId(`agent-preset-row-${presetId}`), `${presetId} 又挤回预设页`).toBeNull()
    }
  })

  /**
   * 1117 第五腿（工单项 6）：座位取值域＝目录全量，故「内置首枚」可能属**资产**承载而不在本页列示
   * （真值源现读＝`agent-character` 排首且为 asset）。修法取「提示仍报真实生效值 ＋ 点名它在哪一页」，
   * 而不是把提示改指本桶首枚——后者会把生效值说假。
   * 两臂对照才证得出分支活着：默认夹具（首枚在页外）走 `headHintBuiltinOffPage`，
   * 把专项桶挪到名单首位后走 `headHintBuiltin` 且不得再提「技能管理」。
   */
  test('内置首枚属资产承载时：页头仍报该枚真值并点名它在「技能管理」；首枚在本页时用原词条', async () => {
    const zh = JSON.parse(
      readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/locales/zh-CN/desktop.json'), 'utf8'),
    ) as { settings: { agentPresets: Record<string, string> } }
    const fill = (key: string, name: string) => zh.settings.agentPresets[key].replace('{name}', name)
    const first = ASSETS[0]!
    expect(first.carrier, '夹具首枚不再是资产——本例的两臂前提已变，需按现盘重写').toBe('asset')

    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())
    const hint = screen.getByTestId('agent-presets-head-hint')
    expect(hint.textContent, '页外首枚的提示文案与新词条逐字不符').toBe(fill('headHintBuiltinOffPage', first.name))
    expect(hint.textContent).toContain('技能管理')
    // 生效值仍是被指的那枚，而不是本桶首枚（后者不在本页，指它即假话）
    expect(hint.textContent).not.toContain(
      zh.settings.agentPresets.headHintBuiltin.replace('{name}', DEDICATED_IDS[0]!),
    )

    // 对照臂：专项挪到名单首位 ⇒ 内置首枚落在本页 ⇒ 用不带去向句的原词条
    stub.descriptors = [...PRESETS, ...ASSETS]
    agentCatalogStore.set([])
    agentCatalogStatusStore.set('idle')
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getAllByTestId('agent-presets-head-hint').length).toBe(2))
    const second = screen.getAllByTestId('agent-presets-head-hint')[1]!
    const onPageFirst = PRESETS[0]!
    expect(second.textContent, '本页首枚的提示被改写或丢了名').toBe(fill('headHintBuiltin', onPageFirst.name))
    expect(second.textContent, '首枚已在本页，仍挂着「技能管理」去向句').not.toContain('技能管理')
  })

  test('目录加载失败：只显示 role=alert 告警，不显示空态或分组（不出现 0 个预设假读数）', async () => {
    stub.fail = true
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-error')).toBeTruthy())
    expect(screen.getByTestId('agent-presets-error').getAttribute('role')).toBe('alert')
    expect(screen.queryByTestId('agent-presets-empty')).toBeNull()
    expect(screen.queryByTestId('agent-presets-list')).toBeNull()
  })

  test('ready 且空目录：显示空态，不显示分组与告警', async () => {
    stub.descriptors = []
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-empty')).toBeTruthy())
    expect(screen.queryByTestId('agent-presets-list')).toBeNull()
    expect(screen.queryByTestId('agent-presets-error')).toBeNull()
  })

  test('loading：显示加载中文案，不显示空态、分组与告警', () => {
    agentCatalogStatusStore.set('loading')
    render(<SettingsAgentPresetsPanel />)
    expect(screen.getByTestId('agent-presets-loading')).toBeTruthy()
    expect(screen.queryByTestId('agent-presets-empty')).toBeNull()
    expect(screen.queryByTestId('agent-presets-list')).toBeNull()
    expect(screen.queryByTestId('agent-presets-error')).toBeNull()
  })

  test('idle 挂载触发一次目录加载并进入就绪', async () => {
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-list')).toBeTruthy())
    expect(stub.calls).toBe(1)
  })

  test('三语新增词条齐备且非空，settings.modes 仍缺省', () => {
    // 1117 I-02：`metaCallable`／`callableNone`／`callableCount` 与 `groups.*` 五枚键位失去消费者
    // （分组函数与卡内可调元信息同批删除），先从「该在的在」清单移出；第三批 locales 转可写面后
    // 已逐枚删除，故这里补上「不在场」锁——键位不留第二份分区词表，也不给回流位。
    const RETIRED_KEYS = ['metaCallable', 'callableNone', 'callableCount', 'groups']
    const keys = [
      'aria',
      'eyebrow',
      'title',
      'desc',
      'descFallback',
      'loading',
      'loadFailed',
      'empty',
      'note',
      'count',
      'metaSessionShape',
      'valueUnknown',
      'shapePlan',
      'shapeFreeCreate',
      // 1110 Phase 1 新增
      'defaultBadge',
      'setAsDefault',
      'setAsDefaultFor',
      'setDefaultNoScope',
      // 行为修正批：内置层＝名单首枚，`headHintAuto` 随之改名，并补一枚「名单为空」兜底
      'headHintBuiltin',
      'headHintDefault',
      'headHintNone',
      // 1117 第五腿：内置首枚属资产承载（不在本页）时的去向句，与 `headHintBuiltin` 同参数形制
      'headHintBuiltinOffPage',
    ]
    const PARAMS: Record<string, string[]> = {
      setAsDefaultFor: ['{name}'],
      headHintDefault: ['{name}'],
      headHintBuiltin: ['{name}'],
      headHintBuiltinOffPage: ['{name}'],
    }
    for (const locale of LOCALES) {
      const json = JSON.parse(
        readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/desktop.json`), 'utf8'),
      ) as {
        settings: {
          modes?: unknown
          nav: Record<string, unknown>
          agentPresets: Record<string, unknown> & { groups?: Record<string, unknown> }
        }
      }
      expect(json.settings.modes, `${locale} 仍有 settings.modes`).toBeUndefined()
      expect(typeof json.settings.nav.agentPresets, `${locale} 缺 settings.nav.agentPresets`).toBe('string')
      expect((json.settings.nav.agentPresets as string).trim(), `${locale} 导航标签为空`).not.toBe('')
      for (const key of keys) {
        expect(typeof json.settings.agentPresets[key], `${locale} 缺 settings.agentPresets.${key}`).toBe('string')
        const text = json.settings.agentPresets[key] as string
        expect(text.trim(), `${locale} 的 settings.agentPresets.${key} 为空`).not.toBe('')
        for (const param of PARAMS[key] ?? []) {
          expect(text, `${locale} 的 settings.agentPresets.${key} 丢了 ${param}`).toContain(param)
        }
      }
      // 旧「自动分派」措辞的键位不得回流（内置层已改判为名单首枚）
      expect(json.settings.agentPresets.headHintAuto, `${locale} 仍有 headHintAuto`).toBeUndefined()
      // 1110 Q-03=c：写侧已上卡，「本页只读」的现文不得留在任何一语里
      for (const key of ['desc', 'note']) {
        const text = json.settings.agentPresets[key] as string
        expect(
          text,
          `${locale} 的 settings.agentPresets.${key} 仍写着只读`,
        ).not.toMatch(/只读|唯讀|read-only|読み取り専用|읽기 전용|schreibgeschützt/)
      }
      // 1117 I-02：原此处逐枚校 `groups.rolePreset`／`groups.assetAgent` 齐备——分组整面退场后
      // 这两枚键位已无消费者；第三批把它们连同可调词面从 locales 删除，此处钉「不在场」防回流。
      // 1114 D-01：keys 清单只校「该在的在」，这里补一枚「不该在的不在」——`metaForms` 是本页
      // 唯一随形态轴退场的键（三语键集合一致面见 `locale-mode-terms.test.ts`，不重复铺）。
      expect(json.settings.agentPresets, `${locale} 仍有 settings.agentPresets.metaForms`).not.toHaveProperty('metaForms')
      for (const key of RETIRED_KEYS) {
        expect(json.settings.agentPresets, `${locale} 仍有无消费者的 settings.agentPresets.${key}`).not.toHaveProperty(
          key,
        )
      }
      // 1117 第三批：desc 现文必须说得出本页现在的承载面（专项），且不再自称「列出全部预设」
      expect(json.settings.agentPresets.desc, `${locale} agentPresets.desc 未写专项承载`).toMatch(
        /专项|specialist|전문 능력/,
      )
    }
  })

  test('1110 WP-CSS：卡片网格的类名在样式表里有规则（防「类名有、规则无」的死形制）', () => {
    const css = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/styles/desktop.css'), 'utf8')
    const panel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx'),
      'utf8',
    )
    for (const cls of [
      'agent-preset-card-grid',
      'agent-preset-card',
      'agent-preset-head',
      'agent-preset-name',
      'agent-preset-key',
      'agent-preset-desc',
      'agent-preset-meta',
      'agent-preset-badge',
      'agent-preset-set-default',
    ]) {
      expect(panel, `面板未使用 ${cls}`).toContain(cls)
      expect(css.includes('.' + cls), `desktop.css 缺 .${cls} 规则`).toBe(true)
    }
    // 两行截断与实心档是本页的目标形制，缺任一都说明样式表只落了一半
    expect(css).toMatch(/\.agent-preset-desc\s*\{[^}]*-webkit-line-clamp:\s*2/)
    expect(css).toMatch(/\.agent-preset-badge\.is-default\s*\{[^}]*background:\s*var\(--cyan\)/)
  })

  test('1110 标题栏段名：设置段 id 都能解析到 settings.nav 词条（不露原始 key）', () => {
    const screen = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/components/SettingsScreen.tsx'), 'utf8')
    const app = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/App.tsx'), 'utf8')
    const sections = [...new Set([...screen.matchAll(/visibility\('([^']+)'\)/g)].map((m) => m[1]))]
    expect(sections.length, '未从 SettingsScreen 取到段 id').toBeGreaterThan(10)
    const aliasBlock = app.match(/SETTINGS_NAV_KEY_BY_SECTION[^=]*=\s*\{([\s\S]*?)\}/)
    const alias = new Map(
      [...(aliasBlock ? aliasBlock[1] : '').matchAll(/'([^']+)':\s*'([^']+)'/g)].map((m) => [m[1], m[2]]),
    )
    for (const locale of LOCALES) {
      const json = JSON.parse(
        readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/desktop.json`), 'utf8'),
      ) as { settings: { nav: Record<string, unknown> } }
      for (const section of sections) {
        if (section === 'plugins') continue
        const key = alias.get(section) ?? section
        const label = json.settings.nav[key]
        expect(typeof label, `${locale} 缺 settings.nav.${key}（段 id ${section} 会让标题栏露出原始 key）`).toBe('string')
        expect((label as string).trim(), `${locale} 的 settings.nav.${key} 为空`).not.toBe('')
      }
    }
    expect(alias.get('agent-presets'), 'App.tsx 未把 agent-presets 段映射到 agentPresets 词条').toBe('agentPresets')
  })

  /**
   * 1117 第三批：分区只有一处实现（共享谓词），两页各取互补的一桶；面板不得手写第二份成员清单
   * （真值源＝`packages/harness-agent/src/identity.ts` 的记录，按 `REQ-G-04` 派生）。
   * 本文件内出现退场词面只在被读文件里判缺席，故不会自污染。
   */
  test('1117 第三批：分区落在共享谓词、面板零手写清单，旧可调集词面不回场', () => {
    const shared = readFileSync(join(ROOT, 'apps/desktop/src/shared/agents.ts'), 'utf8')
    const presetsPanel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx'),
      'utf8',
    )
    const skillsPanel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx'),
      'utf8',
    )
    expect(shared).toContain('export function dedicatedCarrierEntries')
    expect(shared).toContain('export function assetCarrierEntries')
    expect((presetsPanel.match(/dedicatedCarrierEntries\(agents\)/g) ?? []).length, '专项页取用点数异常').toBe(1)
    expect(presetsPanel, '专项页取了资产桶——两页不再互斥').not.toContain('assetCarrierEntries(agents)')
    expect((skillsPanel.match(/assetCarrierEntries\(agents\)/g) ?? []).length, '技能页取用点数异常').toBe(1)
    expect(skillsPanel, '技能页取了专项桶——两页不再互斥').not.toContain('dedicatedCarrierEntries(agents)')
    for (const [name, src] of [['专项页', presetsPanel], ['技能页', skillsPanel]] as const) {
      expect([...src.matchAll(/'agent-[a-z-]+'/g)].length, `${name} 出现硬编码预设 id（第二份清单）`).toBe(0)
    }
    for (const [name, src] of [['共享谓词', shared], ['专项页', presetsPanel], ['技能页', skillsPanel]] as const) {
      for (const retired of ['callablePresets', 'isRolePresetDescriptor', 'agentPresetGroupsOf', 'callableSummaryOf']) {
        expect(src, `${name} 仍出现已退场的 ${retired}`).not.toContain(retired)
      }
    }
  })
})

/**
 * 1117 第五腿（工单项 4）：逐臂 testid 锁需要词条现值来比文案，故按落盘直读取 zh-CN 的 `settings.*`
 * 放在文件尾，是为了不把 `ROOT`／夹具之间的既有行号整体推走（本仓文档面对该文件有行锚）。
 */
const ZH = (() => {
  const json = JSON.parse(
    readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/locales/zh-CN/desktop.json'), 'utf8'),
  ) as { settings: { agentPresets: Record<string, string> } }
  return json.settings
})()
