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
 * 1109（裁定 1「搬家深度＝只搬 `assetAgent` 分组」）：分组仍由 `agentPresetGroupsOf` 一次返回，
 * 面板在消费处过滤 ⇒ 「资产组在场」的两条断言保持残留锁形式。
 * 1110（裁定 Q-08=b）：卡面可调用轴改显枚数，可调用的 id 全串退到 Phase 2 的展开区；
 * 资产行与 id 全串的阅读面由 `settings-agents-callable-dom.test.tsx` 在「智能体管理」页覆盖。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const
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
  callablePresets?: string[]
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
  callablePresets: [],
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
    callablePresets: ['agent-character', 'agent-scene'],
  },
  {
    presetId: 'agent-storyboard',
    name: '分镜统筹智能体',
    description: '短剧创作',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    callablePresets: ['agent-scene'],
  },
  {
    presetId: 'agent-artist',
    name: '原画智能体',
    description: '自由模式',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'free-create',
    callablePresets: ['agent-character'],
  },
  {
    presetId: 'agent-retail-ops',
    name: '网店运营智能体',
    // 故意缺 description：验证缺省回退文案不崩溃
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    callablePresets: ['agent-food', 'agent-furniture'],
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
    callablePresets: ['agent-character', 'agent-scene', 'agent-ecommerce'],
  },
  {
    presetId: 'agent-ad-creative',
    name: '广告创意智能体',
    description: '创意概念与主视觉方向',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    callablePresets: ['agent-ecommerce', 'agent-food', 'agent-furniture'],
  },
  {
    presetId: 'agent-novelist',
    name: '小说创作智能体',
    description: '故事骨架与开篇样章',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    callablePresets: ['agent-character', 'agent-scene', 'agent-monster'],
  },
]

const FIXTURE: FixtureDescriptor[] = [...ASSETS, ...PRESETS]

/** 枚数期望值按夹具复算，不写死数字：加一枚可调项时这里自动跟随 */
function callableCountOf(presetId: string): number {
  return PRESETS.find((item) => item.presetId === presetId)?.callablePresets?.length ?? 0
}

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
  test('设置导航出现「Agent 预设」，面板按卡网格列专项能力一层', async () => {
    renderSettings('agent-presets')
    expect(screen.getByRole('button', { name: /Agent 预设/ })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('agent-presets-groups')).toBeTruthy())

    const modes = screen.getByTestId('agent-presets-group-rolePreset')
    // 1110 WP-GRID：卡数按分组条目复算，判据里不出现写死条数
    expect(within(modes).getAllByTestId(/^agent-preset-row-/)).toHaveLength(PRESETS.length)
    expect(modes.querySelectorAll('.agent-preset-card')).toHaveLength(PRESETS.length)
    // 1109 裁定 1：资产子智能体组整组搬到「技能管理」页——本页不再出现第二组，也不出现其任何一行
    expect(screen.queryByTestId('agent-presets-group-assetAgent')).toBeNull()
    expect(screen.queryAllByTestId(/^agent-preset-row-/)).toHaveLength(PRESETS.length)

    const scriptRow = screen.getByTestId('agent-preset-row-agent-script')
    expect(scriptRow.textContent).toContain('剧本统筹智能体')
    expect(scriptRow.textContent).toContain('agent-script')
    // 1114 D-01：原先这一行还锁 `toContain('分析模式')`——那枚文案是行内「可用形态」标签
    // （`settings.agentPresets.metaForms`）后面按 `agent.forms` 首项映射出的 `agents.form.analyze`，
    // 形态轴整枚退场后行内只剩会话链一枚标签。「模式文案不在场」收在下面那条面板级反锁里
    // 一次守住，不逐行重复。
    expect(scriptRow.textContent).toContain('计划链')
    // 1110 Q-08=b：可调用轴只显枚数，id 全串退场（标签仍在，防整轴静默消失）
    expect(scriptRow.textContent).toContain(`可调用的子智能体: ${callableCountOf('agent-script')} 枚`)
    expect(scriptRow.textContent).not.toContain('agent-character')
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
    expect(adRow.textContent).toContain(`可调用的子智能体: ${callableCountOf('agent-ad-creative')} 枚`)
    const novelistRow = screen.getByTestId('agent-preset-row-agent-novelist')
    expect(novelistRow.textContent).toContain('小说创作智能体')

    // 1114 D-01 面板级反锁：行内元信息只剩「会话链」与「可调用的子智能体」两枚，
    // 原先那枚「可用形态: 分析模式 / 创作模式」的三档文案一律不得回流（含未在本页出现的极简档）。
    // 逐枚点名而不是泛匹配「模式」：`agent-artist` 的目录描述本身就是「自由模式」，那是数据不是词条。
    const panelText = screen.getByTestId('agent-presets-groups').textContent ?? ''
    for (const copy of ['分析模式', '创作模式', '极简模式', '可用形态']) {
      expect(panelText, `Agent 预设页又出现形态文案：${copy}`).not.toContain(copy)
    }

    // 1109 原断言：资产行 `agent-character` 在本页、行内可调元信息显「无」（空集臂）
    // → 该行不再属于本页（资产组已搬走）；行内空集臂由 `settings-agents-callable-dom.test.tsx`
    //   在「智能体管理」页覆盖，本页角色行的可调读数不变
    expect(screen.queryByTestId('agent-preset-row-agent-character')).toBeNull()

    // 1110 Q-03=c 翻正旧只读锁：写侧收在卡上——每卡一枚「设为默认」，页头一枚「恢复内置默认」，
    // 除此之外面板内没有输入控件（启停仍属「智能体管理」页，整卡不可点）
    const panel = screen.getByTestId('agent-presets-groups').closest('section')
    expect(panel).not.toBeNull()
    expect(panel!.querySelectorAll('input, select, textarea, [role="switch"]')).toHaveLength(0)
    const setButtons = panel!.querySelectorAll<HTMLButtonElement>('button[data-testid^="agent-preset-set-default-"]')
    expect(setButtons).toHaveLength(PRESETS.length)
    expect(screen.getByTestId('agent-presets-reset-default')).toBeTruthy()
    // 未配过默认 ⇒ 任何卡都不亮 badge（§5.1 的负断言）；行为修正批起内置层＝名单首枚，
    // 页头 hint 显「当前默认：…（内置首枚）」而非「自动分派」，且默认卡仍不亮（badge 只标工作区层配过的值）
    expect(screen.queryAllByTestId(/^agent-preset-default-badge-/)).toHaveLength(0)
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('内置首枚')
    // 无生效默认时每枚「设为默认」都可点（scope 已由替身给出）
    expect(Array.from(setButtons).every((node) => !node.disabled)).toBe(true)
  })

  test('点卡上「设为默认」→ 落库 ws.<id>.defaultSeat，badge／页头 hint／钮禁用态同帧更新', async () => {
    const user = userEvent.setup()
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-groups')).toBeTruthy())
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
    await waitFor(() => expect(screen.getByTestId('agent-presets-groups')).toBeTruthy())

    const offCard = screen.getByTestId('agent-preset-row-agent-artist')
    expect(offCard.textContent).toContain('已停用')
    expect(offCard.className).toContain('is-off')
    expect(screen.getByTestId('agent-preset-set-default-agent-artist').disabled).toBe(true)
    // 停用行被 `knownSeatIds` 夹掉 ⇒ 链落内置层＝名单首枚 ⇒ 任何卡都不亮 badge，页头回显首枚那员
    expect(screen.queryAllByTestId(/^agent-preset-default-badge-/)).toHaveLength(0)
    expect(screen.getByTestId('agent-presets-head-hint').textContent).toContain('内置首枚')
  })

  test('目录加载失败：只显示 role=alert 告警，不显示空态或分组（不出现 0 个预设假读数）', async () => {
    stub.fail = true
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-error')).toBeTruthy())
    expect(screen.getByTestId('agent-presets-error').getAttribute('role')).toBe('alert')
    expect(screen.queryByTestId('agent-presets-empty')).toBeNull()
    expect(screen.queryByTestId('agent-presets-groups')).toBeNull()
  })

  test('ready 且空目录：显示空态，不显示分组与告警', async () => {
    stub.descriptors = []
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-empty')).toBeTruthy())
    expect(screen.queryByTestId('agent-presets-groups')).toBeNull()
    expect(screen.queryByTestId('agent-presets-error')).toBeNull()
  })

  test('loading：显示加载中文案，不显示空态、分组与告警', () => {
    agentCatalogStatusStore.set('loading')
    render(<SettingsAgentPresetsPanel />)
    expect(screen.getByTestId('agent-presets-loading')).toBeTruthy()
    expect(screen.queryByTestId('agent-presets-empty')).toBeNull()
    expect(screen.queryByTestId('agent-presets-groups')).toBeNull()
    expect(screen.queryByTestId('agent-presets-error')).toBeNull()
  })

  test('idle 挂载触发一次目录加载并进入就绪', async () => {
    render(<SettingsAgentPresetsPanel />)
    await waitFor(() => expect(screen.getByTestId('agent-presets-groups')).toBeTruthy())
    expect(stub.calls).toBe(1)
  })

  test('六语新增词条齐备且非空，settings.modes 仍缺省', () => {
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
      'metaCallable',
      'callableNone',
      'valueUnknown',
      'shapePlan',
      'shapeFreeCreate',
      // 1110 Phase 1 新增
      'callableCount',
      'defaultBadge',
      'setAsDefault',
      'setAsDefaultFor',
      'setDefaultNoScope',
      // 行为修正批：内置层＝名单首枚，`headHintAuto` 随之改名，并补一枚「名单为空」兜底
      'headHintBuiltin',
      'headHintDefault',
      'headHintNone',
    ]
    const PARAMS: Record<string, string[]> = {
      callableCount: ['{count}'],
      setAsDefaultFor: ['{name}'],
      headHintDefault: ['{name}'],
      headHintBuiltin: ['{name}'],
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
      for (const key of ['rolePreset', 'assetAgent']) {
        const value = json.settings.agentPresets.groups?.[key]
        expect(typeof value, `${locale} 缺 groups.${key}`).toBe('string')
        expect((value as string).trim(), `${locale} 的 groups.${key} 为空`).not.toBe('')
      }
      // 1114 D-01：keys 清单只校「该在的在」，这里补一枚「不该在的不在」——`metaForms` 是本页
      // 唯一随形态轴退场的键（六语键集合一致面见 `locale-mode-terms.test.ts`，不重复铺）。
      expect(json.settings.agentPresets, `${locale} 仍有 settings.agentPresets.metaForms`).not.toHaveProperty('metaForms')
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
})
