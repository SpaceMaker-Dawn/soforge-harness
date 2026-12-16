import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { SettingsAgentsPanel } from '@/components/settings/SettingsAgentsPanel'
import { selectableAgentEntries } from '@desktop/shared/agents'
import {
  resolveEffectiveMode,
  writeWorkspaceDefaultMode,
  writeWorkspaceDefaultSeat,
} from '@/services/agent-context-prefs'

/**
 * 1106 AUTH-3 · I-09：设置页只读「可调用的子智能体」摘要段（DOM 结构判据）。
 *
 * 夹具目录含已知＋未知可调集的预设、空集与缺省 `callablePresets` 的预设：已知项显示对应名称与 id，
 * 空集与缺省行显示 `callableEmpty` 文案，未知 id 原样出现且不抛错；每行 `.settings-agents-callable`
 * 容器内控件计数为 0；既有启停 `SoSwitch`、字段与默认会话态区仍在；六语 `settings.agents.callable*`
 * 四键非空且不含内部标识／路径。
 *
 * 1109（用户裁定 3）：这一段**不搬**——它仍留在「智能体管理」页，本文件即其正靶，1106 的判据
 * 与夹具逐字沿用。同批只补样式：`.settings-agents-callable*` 在 `desktop.css` 此前零规则
 * （验收报为「零间距连排」），新落本节末尾的样式锁，类名集合由面板源码现读。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
/** 会话记忆与工作区默认值共用的插件命名空间（`agent-context-prefs.ts` 的 `NAMESPACE`） */
const NAMESPACE = 'soforge.agentRunContext'
const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const
const CALLABLE_KEYS = ['callableTitle', 'callableEmpty', 'callableUnknown', 'callableHint'] as const

function desktopJson(locale: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/desktop.json`), 'utf8'),
  ) as Record<string, unknown>
}

function agentCopy(locale: string): Record<string, string> {
  const settings = desktopJson(locale).settings as { agents?: Record<string, string> } | undefined
  return settings?.agents ?? {}
}

const ZH = agentCopy('zh-CN')

/** 座位轴的显示名取 workspace.json（面板复用 composer 的同一条词条，不另立新词） */
function seatCopy(locale: string): Record<string, string> {
  const json = JSON.parse(
    readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/workspace.json`), 'utf8'),
  ) as { composer?: { agentSeat?: Record<string, string> } }
  return json.composer?.agentSeat ?? {}
}

const ZH_SEAT = seatCopy('zh-CN')

const fakes = vi.hoisted(() => {
  const values = new Map<string, Record<string, unknown>>()
  const catalog: unknown[] = []
  return {
    values,
    catalog,
    prefsService: {
      pluginValues(pluginId: string): Record<string, unknown> {
        return { ...(values.get(pluginId) ?? {}) }
      },
      readPluginValue(pluginId: string, key: string): unknown {
        return values.get(pluginId)?.[key]
      },
      writePluginValue(pluginId: string, key: string, value: unknown): void {
        const next = { ...(values.get(pluginId) ?? {}) }
        if (value === undefined) delete next[key]
        else next[key] = value
        values.set(pluginId, next)
      },
    },
  }
})

vi.mock('@/services/prefs', () => ({
  prefsService: fakes.prefsService,
  readLastWorkspace: () => 'ws-dom-callable',
  writeLastWorkspace: () => {},
}))

const bridgeCache = new Map<string, unknown>()
const bridge = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => ({ ok: true, data: { agents: fakes.catalog } }),
    agentSettingsList: async () => ({ ok: true, data: [] }),
    workspaceList: async () => ({ ok: true, data: [] }),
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

interface FixtureDescriptor {
  presetId: string
  name: string
  description?: string
  version: string
  capabilities: string[]
  available: boolean
  forms?: string[]
  plan?: Array<{ key: string; kind: string; title: string }>
  callablePresets?: string[]
}

const CATALOG: FixtureDescriptor[] = [
  {
    presetId: 'agent-alpha',
    name: '甲智能体',
    description: '甲描述',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    forms: ['create'],
    plan: [{ key: 'build', kind: 'llm', title: '生成' }],
    callablePresets: ['agent-beta', 'agent-ghost'],
  },
  {
    presetId: 'agent-beta',
    name: '乙智能体',
    description: '乙描述',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    forms: ['analyze'],
    callablePresets: ['agent-alpha'],
  },
  {
    presetId: 'agent-gamma',
    name: '丙智能体',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    callablePresets: [],
  },
  {
    presetId: 'agent-delta',
    name: '丁智能体',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
  },
  {
    // 行为修正批（2026-12-16）：目录里再补一枚「可调集非空但没给描述语」的预设，
    // 让座位下拉的「说明行只取描述符现文」与「无描述不留假说明」两条判据同时有牙。
    presetId: 'agent-epsilon',
    name: '戊智能体',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    forms: ['create'],
    callablePresets: ['agent-alpha'],
  },
]

beforeEach(() => {
  fakes.values.clear()
  fakes.catalog.length = 0
  fakes.catalog.push(...CATALOG)
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  Object.defineProperty(window, 'soforgeDesktop', { value: bridge, configurable: true })
})

function callableContainers(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll('.settings-agents-callable')) as HTMLElement[]
}

describe('1106 AUTH-3 I-09：只读可调子智能体摘要段', () => {
  test('已知项显名称与 id，未知 id 原样显并带未知标记，空集与缺省显 callableEmpty', async () => {
    const { container } = render(<SettingsAgentsPanel />)
    await waitFor(() => expect(callableContainers(container)).toHaveLength(5))

    const containers = callableContainers(container)
    for (const node of containers) {
      expect(node.textContent, '只读段缺段名').toContain(ZH.callableTitle)
      expect(node.textContent, '只读段缺只读说明').toContain(ZH.callableHint)
    }

    // 行 0（agent-alpha）：已知项显示名称与 id；未知 id 原样出现并带未知标记
    const alpha = containers[0]
    expect(alpha.textContent).toContain('乙智能体')
    expect(alpha.textContent).toContain('agent-beta')
    expect(alpha.textContent).toContain('agent-ghost')
    expect(alpha.textContent).toContain(ZH.callableUnknown)
    expect(alpha.textContent).not.toContain(ZH.callableEmpty)

    // 行 1（agent-beta）：已知项 agent-alpha 显示对应名称与 id
    expect(containers[1].textContent).toContain('甲智能体')
    expect(containers[1].textContent).toContain('agent-alpha')

    // 行 2（空数组）与行 3（缺省字段）：显式空态文案
    for (const node of [containers[2], containers[3]]) {
      expect(node.textContent).toContain(ZH.callableEmpty)
      expect(node.textContent).not.toContain(ZH.callableUnknown)
    }
  })

  test('每个只读容器内零控件；既有 SoSwitch、字段、plan 与默认会话态区仍在', async () => {
    const { container } = render(<SettingsAgentsPanel />)
    await waitFor(() => expect(callableContainers(container)).toHaveLength(5))

    for (const node of callableContainers(container)) {
      expect(node.querySelectorAll('button')).toHaveLength(0)
      expect(node.querySelectorAll('input')).toHaveLength(0)
      expect(node.querySelectorAll('select')).toHaveLength(0)
      expect(node.querySelectorAll('textarea')).toHaveLength(0)
      expect(node.querySelectorAll('[role="switch"]')).toHaveLength(0)
    }

    // 既有启停开关逐行在场（控件只在既有开关区，不在只读段）
    expect(container.querySelectorAll('.settings-agents-toggle [role="switch"]')).toHaveLength(5)
    expect(container.querySelectorAll('.settings-agents-id')).toHaveLength(5)
    expect(container.textContent).toContain('甲描述')
    expect(container.querySelectorAll('.settings-agents-plan')).toHaveLength(1)
    expect(container.querySelector('.settings-agents-plan')?.textContent).toContain('创作')

    // 默认会话态区仍在场（既有工作区作用域解析保留）
    await waitFor(() => expect(screen.getByTestId('settings-default-mode-effective')).toBeTruthy())
    expect(container.textContent).toContain(agentCopy('zh-CN').defaultModeTitle)
  })

  test('源码锁：面板 helper 与只读段在场，不引入 useAgentCatalog、不改目录加载方式', () => {
    const panel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx'),
      'utf8',
    )
    expect(panel).toContain('function callableSummaryOf(')
    expect(panel).toContain('settings-agents-callable')
    expect(panel).toContain("t('settings.agents.callableTitle')")
    expect(panel).toContain("t('settings.agents.callableEmpty')")
    expect(panel).toContain("t('settings.agents.callableUnknown')")
    expect(panel).toContain("t('settings.agents.callableHint')")
    expect(panel).toContain('loadAgentCatalog()')
    expect(panel).toContain('loadAgentSettings(currentUserId())')
    expect(panel).not.toContain('useAgentCatalog')
  })

  test('六语 settings.agents.callable* 四键非空且键集合一致', () => {
    const reference = [...CALLABLE_KEYS].sort()
    for (const locale of LOCALES) {
      const agents = agentCopy(locale)
      expect(
        CALLABLE_KEYS.filter((key) => key in agents).sort(),
        `${locale} 缺 callable* 键`,
      ).toEqual(reference)
      for (const key of CALLABLE_KEYS) {
        expect(typeof agents[key], `${locale}.${key} 非字符串`).toBe('string')
        const value = agents[key].trim()
        expect(value.length, `${locale}.${key} 空白`).toBeGreaterThan(1)
        expect(value, `${locale}.${key} 含内部标识/路径`).not.toMatch(/[\\/]|settings\.agents\.|agent-[a-z]/)
      }
    }
  })
})

/**
 * 1107 第二批 WP-DEFAULT：设置页「本工作区默认 Agent 预设（座位）」那半张卡（概念原称「会话模式」）。
 * 复用上面的桥夹具（目录五员、启停全默认）——判据按注册表复算行数，期望值不在本文件手抄条数；
 * 另一半判据是**落库形状**：默认座位与默认形态共用 `ws.<id>` 一行，两轴各写各的字段。
 */
const SEAT_KEYS = [
  'defaultSeatTitle',
  'defaultSeatLabel',
  'defaultSeatNote',
  'defaultSeatReset',
  'defaultSeatEffective',
  'defaultSeatSourceWorkspace',
  'defaultSeatSourceBuiltin',
  'defaultSeatStale',
  'defaultSeatBuiltin',
  // 行为修正批新增：内置层落不到任何预设时（全停用／目录空）的兜底措辞
  'defaultSeatNone',
] as const

describe('1107 第二批 WP-DEFAULT：默认 Agent 预设下拉由目录驱动，且与工作区层的默认形态共行', () => {
  test('行数＝目录里可落座的 preset（无「自动」哨兵行）；preset 行说明取描述符现文', async () => {
    const user = userEvent.setup()
    render(<SettingsAgentsPanel />)
    await waitFor(() => expect(screen.getByTestId('settings-default-seat-effective')).toBeTruthy())
    const trigger = screen.getByRole('combobox', { name: ZH.defaultSeatLabel })
    await user.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const expected = selectableAgentEntries(CATALOG as unknown as Parameters<typeof selectableAgentEntries>[0], {})
    const options = Array.from(listbox.querySelectorAll('[role="option"]'))
    // 加一枚可落座预设 = 这里自动多一行；此处不点名条数（点名数组在目录增员时会假绿）
    expect(options).toHaveLength(expected.length)
    const labels = options.map((node) => node.textContent ?? '')
    // 行为修正批（用户 2026-12-16 拍板）：默认座位下拉只剩预设，「自动（按需求）」与停用行都不出现
    expect(labels.join('')).not.toContain('自动（按需求）')
    expect(ZH_SEAT.auto, 'composer.agentSeat.auto 词条已随自动腿退场').toBeUndefined()
    for (const [index, agent] of expected.entries()) {
      expect(labels[index], `${agent.presetId} 没显出目录给的名称`).toContain(agent.name)
      if (agent.description) {
        expect(labels[index], `${agent.presetId} 的说明行没取描述符现文`).toContain(agent.description)
      }
    }
    // 停用／不可用的那员连行都不给（与 composer 座位同源，防「设置选得出、座位绑不上」）
    const blocked = (CATALOG as unknown as Array<{ presetId: string; available: boolean; name: string }>).find(
      (agent) => !agent.available,
    )
    if (blocked) expect(labels.join('')).not.toContain(blocked.name)
    // 目录里没给描述语的那员（戊智能体）不留一行假说明：选项文本只到名称为止
    const nameless = expected.find((agent) => !agent.description)
    expect(nameless, '夹具得有一枚「可调集非空但无描述语」的预设，否则本判据空转').toBeDefined()
    expect(labels[expected.indexOf(nameless!)].trim()).toBe(nameless!.name)
    // 行为修正批（用户 2026-12-16：「之前的子智能体，现在的 skill 技能，只作为预设 Agent 调用」）：
    // 可调集为空／缺省的那两枚资产子智能体（丙／丁）不再出现在任何座位面上
    const assetRows = (
      CATALOG as unknown as Array<{ presetId: string; name: string; callablePresets?: string[] }>
    ).filter((agent) => (agent.callablePresets?.length ?? 0) === 0)
    expect(assetRows.map((agent) => agent.presetId).sort()).toEqual(['agent-delta', 'agent-gamma'])
    for (const row of assetRows) {
      expect(labels.join(''), `${row.name} 仍能作默认座位`).not.toContain(row.name)
    }
    // 界面文案全走词条：不得把 preset id 当标签、也不得出现裸键名
    expect(labels.join('')).not.toMatch(/settings\.agents\.defaultSeat/)
    expect(labels.join('')).not.toMatch(/agent-(alpha|beta|epsilon)/)
  })

  test('点选默认座位只写自己的字段（同行的默认形态原样保留），生效徽章随目录取名', async () => {
    const user = userEvent.setup()
    writeWorkspaceDefaultMode('ws-dom-callable', 'analyze')
    render(<SettingsAgentsPanel />)
    const trigger = await screen.findByRole('combobox', { name: ZH.defaultSeatLabel })
    await user.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const beta = Array.from(listbox.querySelectorAll('[role="option"]')).find((node) =>
      (node.textContent ?? '').includes('乙智能体'),
    ) as HTMLElement
    await user.click(beta)
    expect(fakes.values.get(NAMESPACE)?.['ws.ws-dom-callable']).toEqual({
      defaultMode: 'analyze',
      defaultSeat: 'agent-beta',
    })
    const effective = await screen.findByTestId('settings-default-seat-effective')
    expect(effective.textContent).toContain('乙智能体')
    expect(effective.textContent).toContain(ZH.defaultSeatSourceWorkspace)
    // 形态轴不受牵连（同一行的另一字段）
    expect(resolveEffectiveMode(null, 'ws-dom-callable').mode).toBe('analyze')
  })

  test('「恢复内置默认」撤的是 defaultSeat：defaultMode 留在行里，两轴都空才删键', async () => {
    const user = userEvent.setup()
    writeWorkspaceDefaultMode('ws-dom-callable', 'analyze')
    writeWorkspaceDefaultSeat('ws-dom-callable', 'agent-alpha')
    render(<SettingsAgentsPanel />)
    const reset = await screen.findByTestId('settings-default-seat-reset')
    expect(reset).not.toBeDisabled()
    await user.click(reset)
    expect(fakes.values.get(NAMESPACE)?.['ws.ws-dom-callable']).toEqual({ defaultMode: 'analyze' })
    expect((await screen.findByTestId('settings-default-seat-effective')).textContent).toContain(
      ZH.defaultSeatSourceBuiltin,
    )
    // 撤空后按钮置灰（没有可撤的存值就不给动作）
    expect(screen.getByTestId('settings-default-seat-reset')).toBeDisabled()
  })

  test('六语 defaultSeat* 键集合一致且非空（每语现文都得说得通本轴）', () => {
    const reference = [...SEAT_KEYS].sort()
    for (const locale of LOCALES) {
      const agents = agentCopy(locale)
      expect(reference.every((key) => key in agents), `${locale} 缺 defaultSeat* 键`).toBe(true)
      expect(
        Object.keys(agents).filter((key) => key.startsWith('defaultSeat')).sort(),
        `${locale} 的 defaultSeat* 键集与基准不齐`,
      ).toEqual(reference)
      for (const key of SEAT_KEYS) {
        const value = String(agents[key] ?? '').trim()
        expect(value.length, `${locale}.${key} 空白`).toBeGreaterThan(1)
        expect(value, `${locale}.${key} 含内部标识/路径`).not.toMatch(/[\/]|settings\.agents\./)
      }
    }
    // zh-CN 的新词条不得与形态轴那行同名（两轴同页并存，同名即歧义）
    expect(ZH.defaultSeatLabel).toBeTruthy()
    expect(ZH.defaultSeatLabel).not.toBe(ZH.defaultModeLabel)
    expect(ZH.defaultSeatTitle).not.toBe(ZH.defaultModeTitle)
  })

  /**
   * 1107 第二批收口 X5：座位轴失效行的两条判据。**改前六语全红**（现文写的是「座位／seat／シート／좌석／
   * Sitzplatz」那一套，与本节标题的「Agent 预设（原「会话模式」）／session role／セッション役割」断裂；插值位是 `{value}` =
   * 面板直接把裸 presetId 投给用户）。词面判据只能逐语取本语现词：en 的 "session mode" 指形态轴、zh 的
   * 「Agent 预设」（原「会话模式」）指座位轴，轴名跨语倒置 ⇒ 六语同词反而是错的。插值位判据与 `SettingsAgentsPanel.tsx` 的
   * `t('settings.agents.defaultSeatStale', { name: knownNames.get(...) ?? 原值 })` 同名，改一侧必红另一侧。
   *
   * **2026-12-16 B-4.2 加注**：上面「与本节标题的 …／session role／セッション役割 断裂」和「轴名跨语倒置 ⇒ 六语同词反而是错的」
   * 是**该轮改前／改后**的历史读数，不再描述现盘——用户已裁定「四语全翻 Agent 预设族」，en／ja／ko／de 的
   * `defaultSeat*` 已随批翻成 `Agent preset`／`Agent プリセット`／`Agent 프리셋`／`Agent-Preset`，座位轴六语词形同族；
   * **仍成立的只有形态轴那半句**（`defaultModeLabel` 依 `docs/REQUIREMENTS.md` §10 第 7 条末段保持本语旧词形，不随翻）。
   * 词形同族这条判据由本节末尾新增用例「六语座位轴词形与本语「Agent 预设」页名同族，形态轴不串入」钉住，本注释的历史句不作现态断言。
   */
  test('六语 defaultSeatStale：与本语座位轴词面同轴，插值位是 `{name}` 而非裸 id 的 `{value}`', () => {
    for (const locale of LOCALES) {
      const agents = agentCopy(locale)
      const stale = String(agents.defaultSeatStale ?? '')
      const lower = stale.toLowerCase()
      expect(lower, `${locale} 失效行找不到本语座位轴词面「${agents.defaultSeatLabel}」`).toContain(
        String(agents.defaultSeatLabel).toLowerCase(),
      )
      expect(stale, `${locale} 失效行没带 {name} 位`).toContain('{name}')
      expect(stale, `${locale} 失效行仍投 {value} = 界面打裸 presetId`).not.toContain('{value}')
      expect(lower, `${locale} 失效行串到了形态轴词面`).not.toContain(String(agents.defaultModeLabel).toLowerCase())
    }
  })

  /**
   * B-4.2 词形闭合（2026-12-16 用户裁定「四语全翻 Agent 预设族」）：座位轴的词形必须与本语
   * 「Agent 预设」页名同族，否则更名批翻正过的页面与这张卡片又分叉。词形**从本语现词派生**、
   * 不硬编码六语词表——取 `settings.agentPresets.title` 小写后去掉结尾一个 `s`（en／de 的复数形），
   * 要求它逐字落在 `settings.agents.defaultSeatLabel` 里；把四语翻回 session role 族即红。
   * 同一条派生词形**不得**出现在形态轴 `defaultModeLabel` 里——那是用户同时裁的「形态轴保持本语旧词形」。
   */
  test('六语座位轴词形与本语「Agent 预设」页名同族，形态轴不串入', () => {
    for (const locale of LOCALES) {
      const settings = desktopJson(locale).settings as {
        agents?: Record<string, string>
        agentPresets?: Record<string, string>
      }
      const page = String(settings.agentPresets?.title ?? '').toLowerCase().replace(/s$/, '')
      const seat = String(settings.agents?.defaultSeatLabel ?? '').toLowerCase()
      const mode = String(settings.agents?.defaultModeLabel ?? '').toLowerCase()
      expect(page.length, `${locale} 缺 settings.agentPresets.title，判据失去派生源`).toBeGreaterThan(2)
      expect(seat, `${locale} 座位轴词形没取本语页名「${page}」`).toContain(page)
      expect(mode, `${locale} 形态轴词形串进了座位轴页名「${page}」`).not.toContain(page)
    }
  })
})

/**
 * 1106 遗留缺陷（1109 补样式）：可调段只有类名、样式表零规则 ⇒ 零间距连排。
 * 判据不写死类名清单：从面板源码现读集合，改一侧（类名换掉／规则删掉）都红。
 */
describe('1106 遗留缺陷已修：可调段每枚类名在 desktop.css 都有规则', () => {
  test('面板实际用到的 settings-agents-callable* 类名逐枚有样式规则', () => {
    const panel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx'),
      'utf8',
    )
    const css = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/styles/desktop.css'), 'utf8')
    const used = [...new Set([...panel.matchAll(/settings-agents-callable[-a-z]*/g)].map((m) => m[0]))].sort()
    // 下限锁集合规模：面板被改写只剩一两枚时，本判据不得静默失去意义
    expect(used.length).toBeGreaterThanOrEqual(8)
    expect(used).toContain('settings-agents-callable-title') // 集合读的是类名本体（不含选择器点号）
    for (const cls of used) {
      expect(css, `desktop.css 缺 .${cls} 规则`).toContain(`.${cls}`)
    }
  })

  test('可调段四枚容器类的间距属性有非零下限', () => {
    // 上一判据只断「类名有规则」——「保留规则但把间距清零」不响，而 1106 的原缺陷恰是零间距连排。
    // 故按「选择器 → 声明 → px 值」三层各钉一枚：规则整条删掉、属性删掉、值改成 0 都要红。
    const css = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/styles/desktop.css'), 'utf8')
    const SPACING = [
      ['.settings-agents-callable', 'gap'],
      ['.settings-agents-callable', 'margin-top'],
      ['.settings-agents-callable-title', 'margin-bottom'],
      ['.settings-agents-callable-list', 'gap'],
    ]
    const ruleBody = (selector) => {
      const at = css.indexOf(`\n${selector} {`)
      if (at < 0) throw new Error(`desktop.css 没有以 ${selector} 开头的规则行`)
      const close = css.indexOf('}', at)
      if (close < at) throw new Error(`${selector} 规则未闭合`)
      return css.slice(at + 1, close)
    }
    const pxValues = (selector, prop) => {
      const body = ruleBody(selector)
      const decl = new RegExp(`(?:^|[;\\s])${prop}:([^;}]*)`).exec(body)
      if (!decl) throw new Error(`${selector} 缺 ${prop} 声明`)
      return [...decl[1].matchAll(/(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
    }
    for (const [selector, prop] of SPACING) {
      const values = pxValues(selector, prop)
      // 下限：声明存在但无 px 值（gap: 0 / gap: normal）同样判红
      expect(values.length, `${selector} 的 ${prop} 没有 px 值＝零间距连排回退`).toBeGreaterThan(0)
      for (const v of values) {
        expect(v, `${selector} { ${prop}: ${v}px } 未大于 0`).toBeGreaterThan(0)
      }
    }
  })
})
