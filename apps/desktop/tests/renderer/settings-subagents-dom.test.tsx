import { render, screen, waitFor, within } from '@testing-library/react'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { SettingsScreen } from '@/components/SettingsScreen'
import { SettingsSubagentsPanel } from '@/components/settings/SettingsSubagentsPanel'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { fallbackModelState } from '@/services/models'

/**
 * 1109：设置中心「技能管理」槽承载预设目录的只读一览（DOM 结构判据）。
 *
 * 判据分四层：
 * 1. **槽位**——`SettingsScreen` 渲染后，`skills` 段可见的那一节是本页面（含 `subagents-list`），
 *    技能管理器（`.settings-page-skills`）只在 `tools` 段可见；这一层用 inline style 的 `display` 判定，
 *    因为设置中心把所有面板同时挂载（DOM 在场 ≠ 可见，1107 验收已记过这个陷阱）。
 * 2. **内容**——在册清单平铺逐员列行，条数由夹具长度复算不写死；行内含 id、描述与会话链标签，
 *    缺 `description` 的那员走回退文案臂。
 * 3. **只读**——整页零控件（启停仍在「智能体管理」）。
 * 4. **词条**——三语新增三键齐备、`paramsMoved*` 三键不回场、页面头三枚词条按新承载面对调。
 *
 * 1117 I-02：可调集轴整面退场 ⇒ 分组判据（`shared/agentPresets.ts` 的两枚导出符号）不存在，
 * 「技能管理」槽从「只列资产子智能体」一度变成「平铺在册清单」，与「Agent 预设」页同集。
 * 原 1109 裁定 1「只搬 `assetAgent` 分组」的两条残留锁（`subagents-asset-group`／`subagents-asset-row-`）
 * 因此**改判**为平铺列行＋分区标签不在场；当时登记的分区真空（8 枚资产预设同列两页）已在
 * 1117 第三批填补：本页改列描述符 `carrier: 'asset'` 那一批，跨页互斥锁见
 * `settings-agent-presets-dom.test.tsx`，本页只钉自己这一侧的承载面。
 * 1106 AUTH-3 的「可调用的子智能体」只读段同批退场（正靶文件 `settings-agents-callable-dom.test.tsx`
 * 已随轴删除），故本文件的源码锁从「该段归『智能体管理』页」翻成「五枚退场标识符在渲染层 0 命中」。
 *
 * 1117 第五腿（键名也退场）：本页三枚词条改叫 `settings.skills.asset{Loading,Empty,Note}`，旧
 * `subagent*` 三枚移入「死键不回场」清单——改名连带面板消费点与下面的内容锁，旧键名一旦出现即红。
 * 同腿补齐逐臂可指认的 `data-testid`（页／计数／脚注／行内四形），本文件的 DOM 锁因此从
 * 「靠 class 名与 textContent 认节点」升级为「按 testid 认节点」，`agent-presets` 侧同形制。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'en-US', 'ko-KR'] as const
const NEW_SKILL_KEYS = ['assetLoading', 'assetEmpty', 'assetNote'] as const

const stub = vi.hoisted(() => ({ calls: 0, fail: false, descriptors: [] as unknown[] }))

const bridgeCache = new Map<string, unknown>()
const bridge = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => {
      stub.calls += 1
      if (stub.fail) return { ok: false, error: { code: 'unknown', message: '目录服务不可用' } }
      return { ok: true, data: { agents: stub.descriptors } }
    },
    // 渲染 `SettingsScreen` 会同时挂载模型面板：它按 `modelState.source` 取分支，缺这枚桥面即整树抛错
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

const FIXTURE: FixtureDescriptor[] = [
  {
    presetId: 'agent-script',
    carrier: 'dedicated',
    name: '剧本统筹智能体',
    description: '短剧分析',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
  },
  {
    presetId: 'agent-artist',
    carrier: 'dedicated',
    name: '原画智能体',
    description: '自由模式',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'free-create',
  },
  {
    presetId: 'agent-character',
    carrier: 'asset',
    name: '角色智能体',
    description: '角色设定',
    version: '1',
    capabilities: ['skills.invoke'],
    available: true,
    sessionShape: 'plan',
  },
  {
    presetId: 'agent-scene',
    carrier: 'asset',
    name: '场景智能体',
    description: '场景设定',
    version: '1',
    capabilities: ['skills.invoke'],
    available: true,
    sessionShape: 'plan',
  },
  {
    // 缺 description：覆盖回退文案臂（1117 I-02 前这里还同时缺 `callablePresets`，该声明位已删除）
    presetId: 'agent-furniture',
    carrier: 'asset',
    name: '家具智能体',
    version: '1',
    capabilities: ['skills.invoke'],
    available: true,
  },
]

/** 1117 第三批：本页承载集＝夹具的资产桶，条数现算不写死（专项那一批的去向见预设页用例） */
const ASSET_IDS = FIXTURE.filter((item) => item.carrier === 'asset').map((item) => item.presetId)
const DEDICATED_IDS = FIXTURE.filter((item) => item.carrier === 'dedicated').map((item) => item.presetId)

function desktopJson(locale: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/desktop.json`), 'utf8'),
  ) as Record<string, unknown>
}

function settingsCopy(locale: string): Record<string, Record<string, string>> {
  return (desktopJson(locale).settings ?? {}) as Record<string, Record<string, string>>
}

const ZH = settingsCopy('zh-CN')

beforeEach(() => {
  stub.calls = 0
  stub.fail = false
  stub.descriptors = FIXTURE
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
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

function skillsManager(container: HTMLElement): HTMLElement {
  // 「预设提示词」页复用了 `.settings-page-skills` 这一布局类，按页头 aria-label 取技能管理器本身
  const nodes = Array.from(container.querySelectorAll('.settings-page-skills')) as HTMLElement[]
  const hit = nodes.find((node) => node.getAttribute('aria-label') === ZH.tools.title)
  expect(hit, `技能管理器不在 ${nodes.length} 枚 .settings-page-skills 里`).toBeTruthy()
  return hit as HTMLElement
}

/** 递归取渲染层源码面（与 vitest `dom` project 的编译射程同源，不含 locales 之外的资产） */
function walkSources(dir: string, into: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const f = join(dir, entry.name)
    if (entry.isDirectory()) {
      walkSources(f, into)
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      into.push(f)
    }
  }
  return into
}

describe('1109「技能管理」页承载（1117 第三批＝carrier: asset 那一批）', () => {
  test('挂载槽对调：skills 段可见的是子智能体页，技能管理器只在 tools 段可见', async () => {
    // 两相各自在自己的 container 内取节点：设置中心把所有面板同时挂载，跨相查 document 会读到上一相的残树
    const first = renderSettings('skills')
    await waitFor(() => expect(first.getByTestId('subagents-list')).toBeTruthy())
    const subagents = first.getByTestId('subagents-list').closest('section')
    expect(subagents, '子智能体页没有挂在某个 section 上').not.toBeNull()
    expect(subagents!.style.display, 'skills 段里子智能体页被隐藏').not.toBe('none')
    expect(subagents!.getAttribute('aria-label')).toBe(ZH.skills.aria)
    // 技能管理器仍在树上，但此刻不是它的面
    expect(skillsManager(first.container).style.display, 'tools 内容串到了 skills 段').toBe('none')
    first.unmount()

    const second = renderSettings('tools')
    await waitFor(() => expect(second.getByTestId('subagents-list')).toBeTruthy())
    expect(skillsManager(second.container).style.display, 'tools 段没有渲染技能管理器').not.toBe('none')
    const hidden = second.getByTestId('subagents-list').closest('section') as HTMLElement
    expect(hidden.style.display, '子智能体页又挤回 tools 段').toBe('none')
  })

  test('资产桶列行：条数复算、专项行不入本页、缺描述走回退文案、会话链标签留在行内', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-list')).toBeTruthy())

    const list = screen.getByTestId('subagents-list')
    const rows = within(list).getAllByTestId(/^subagents-row-/)
    // 1117 第三批：行集＝夹具资产桶（1117 I-02 那轮的「在册清单全量」断言随分区改判）
    expect(rows.map((node) => node.getAttribute('data-testid')).sort()).toEqual(
      [...ASSET_IDS].map((presetId) => `subagents-row-${presetId}`).sort(),
    )
    // 枚数由资产桶长度现算：目录增员或改分区判据都自动跟随，本行不写死数字
    expect(rows.length).toBe(ASSET_IDS.length)
    for (const presetId of DEDICATED_IDS) {
      expect(screen.queryByTestId(`subagents-row-${presetId}`), `${presetId} 又挤回技能管理页`).toBeNull()
    }
    // 分区标题整枚退场：分组标签词条既无宿主、键位也在第三批从 locales 删除（见下面的死键缺席锁）
    expect(list.textContent).not.toContain('资产子智能体')
    expect(list.textContent).not.toContain('专项能力智能体')

    const character = screen.getByTestId('subagents-row-agent-character')
    expect(character.textContent).toContain('角色智能体')
    expect(character.textContent).toContain('agent-character')
    expect(character.textContent).toContain('角色设定')
    expect(character.textContent).toContain(ZH.agentPresets.metaSessionShape)
    // 1114 D-01：这一行原先还锁 `toContain(ZH.agentPresets.metaForms)`——该词条三语已删（读回来是
    // `undefined`，`toContain(undefined)` 直接抛），行内「可用形态: 分析模式」整枚退场。
    // 反锁点名而不是泛匹配「模式」：本页目录数据里 `agent-artist` 的描述本身就是「自由模式」。
    for (const copy of ['可用形态', '分析模式', '创作模式', '极简模式']) {
      expect(character.textContent, `子智能体行又出现形态文案：${copy}`).not.toContain(copy)
    }

    // 缺 description 的那员走描述符回退文案，不留一行假说明
    const furniture = screen.getByTestId('subagents-row-agent-furniture')
    expect(furniture.textContent).toContain(ZH.agents.descFallback)

    // 1109 裁定 3 的原断言是「可调段留在『智能体管理』页，本页不得出现它」；
    // 1117 I-02 后该段整体退场——反向锁改为两页都不出现，且类名一枚不留（下面那条源码锁扫全渲染层）
    expect(screen.queryAllByTestId(/^subagents-callable-/)).toHaveLength(0)
    expect(list.querySelectorAll('.settings-agents-callable')).toHaveLength(0)
    expect(list.textContent).not.toContain('可调用的子智能体')
  })

  /**
   * 1117 第五腿（工单项 4）：本页逐臂都可按 `data-testid` 指认——原页／计数／脚注三枚与行内四形
   * （名称／id／描述／会话链）此前只渲 5 枚 testid，锁只能靠 class 与 textContent 认节点，
   * 「哪一臂丢了」在失败信息里不可分。本例把六枚指认点逐一钉住，并锁「testid 节点＝class 节点」
   * （改名只动其一即红）。
   */
  test('逐臂 testid 齐备：页／计数／脚注与行内四形都能按 id 指认到同一节点', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-list')).toBeTruthy())

    const section = screen.getByTestId('subagents-panel')
    expect(section.getAttribute('aria-label'), '页级 testid 没指到本页 section').toBe(ZH.skills.aria)
    expect(section.contains(screen.getByTestId('subagents-list')), '列示段不在页级 testid 内').toBe(true)

    const count = screen.getByTestId('subagents-count')
    expect(count.textContent, '计数行文案不等于资产桶条数插值').toBe(
      ZH.agentPresets.count.replace('{count}', String(ASSET_IDS.length)),
    )
    expect(screen.getByTestId('subagents-note').closest('section')).toBe(section)

    for (const presetId of ASSET_IDS) {
      const row = screen.getByTestId(`subagents-row-${presetId}`)
      for (const [arm, node] of [
        ['name', screen.getByTestId(`subagents-name-${presetId}`)],
        ['id', screen.getByTestId(`subagents-id-${presetId}`)],
        ['desc', screen.getByTestId(`subagents-desc-${presetId}`)],
        ['shape', screen.getByTestId(`subagents-shape-${presetId}`)],
      ] as const) {
        expect(row.contains(node), `${presetId} 行的 ${arm} 臂不在行级 testid 内`).toBe(true)
      }
      expect(screen.getByTestId(`subagents-id-${presetId}`).textContent).toBe(presetId)
    }
  })

  test('整页只读：无按钮／输入／开关，启停区一枚都不在本页', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-list')).toBeTruthy())
    const panel = screen.getByTestId('subagents-list').closest('section')
    expect(panel).not.toBeNull()
    expect(panel!.querySelectorAll('button, input, select, textarea, [role="switch"]')).toHaveLength(0)
    expect(panel!.querySelectorAll('.settings-agents-toggle')).toHaveLength(0)
    expect(screen.getByTestId('subagents-note').textContent).toBe(ZH.skills.assetNote)
    expect(panel!.querySelector('.settings-agents-note')).toBe(screen.getByTestId('subagents-note'))
  })

  test('失败态只告警、空目录只空态：都不画清单（不把加载失败画成 0 个子智能体）', async () => {
    stub.fail = true
    const first = render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-error')).toBeTruthy())
    expect(screen.getByTestId('subagents-error').getAttribute('role')).toBe('alert')
    expect(screen.queryByTestId('subagents-list')).toBeNull()
    expect(screen.queryByTestId('subagents-empty')).toBeNull()
    first.unmount()

    stub.fail = false
    stub.descriptors = []
    agentCatalogStore.set([])
    agentCatalogStatusStore.set('idle')
    const second = render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(second.getByTestId('subagents-empty')).toBeTruthy())
    expect(second.getByTestId('subagents-empty').textContent).toBe(ZH.skills.assetEmpty)
    expect(second.queryByTestId('subagents-list')).toBeNull()
    expect(second.queryByTestId('subagents-error')).toBeNull()
    second.unmount()

    // 1117 第三批：目录非空但资产桶为空（只剩专项那一批）时，本页仍走空态而不是把别人的行铺过来
    // ——把分区谓词写成恒真，这一臂先红
    stub.descriptors = FIXTURE.filter((item) => item.carrier === 'dedicated')
    agentCatalogStore.set([])
    agentCatalogStatusStore.set('idle')
    const third = render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(third.getByTestId('subagents-empty')).toBeTruthy())
    expect(third.queryByTestId('subagents-list')).toBeNull()
    expect(third.queryAllByTestId(/^subagents-row-/)).toHaveLength(0)
  })

  test('loading 显式给加载文案，不画清单', () => {
    agentCatalogStatusStore.set('loading')
    render(<SettingsSubagentsPanel />)
    expect(screen.getByTestId('subagents-loading').textContent).toBe(ZH.skills.assetLoading)
    expect(screen.queryByTestId('subagents-list')).toBeNull()
  })

  test('idle 挂载触发一次目录加载并进入就绪', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-list')).toBeTruthy())
    expect(stub.calls).toBe(1)
  })

  /**
   * 1117 I-02 源码锁（替换原「本页只承接资产组、可调段仍归『智能体管理』页」的正向锁）：
   * 可调集轴的五枚标识符在整个渲染层源码面 0 命中——含 `shared/agentPresets.ts` 的两枚导出符号、
   * `SettingsAgentsPanel` 的 `callableSummaryOf`、以及那组曾在 1109 踩过「类名有、CSS 0 规则」的
   * `.settings-agents-callable*`。扫全目录而不是点三枚文件：新增消费位躲得过逐文件点名。
   */
  test('源码锁：可调集轴标识符在渲染层 0 命中，分组纯函数文件已删', () => {
    const RETIRED = [
      'callablePresets',
      'agentPresetGroupsOf',
      'isRolePresetDescriptor',
      'callableSummaryOf',
      'settings-agents-callable',
    ]
    const sources = walkSources(join(ROOT, 'apps/desktop/src'))
    // 覆盖面下限：目录扫空会让本例退化成恒真（全仓渲染层源码远在百枚以上）
    expect(sources.length, '渲染层源码面扫到 0 件，本例无从判定').toBeGreaterThan(120)
    const offenders: string[] = []
    for (const f of sources) {
      const text = readFileSync(f, 'utf8')
      for (const key of RETIRED) {
        if (text.includes(key)) offenders.push(`${f.replace(/\\/g, '/')}  ${key}`)
      }
    }
    expect(offenders, `退场标识符仍在渲染层被引用\n${offenders.join('\n')}`).toEqual([])
    expect(
      existsSync(join(ROOT, 'apps/desktop/src/shared/agentPresets.ts')),
      '分组纯函数文件应已随可调集轴删除',
    ).toBe(false)
  })

  test('槽位与面板接线：skills 段挂子智能体页、tools 段挂工具管理', () => {
    const host = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/components/SettingsScreen.tsx'), 'utf8')
    expect(host).toContain("<SettingsSubagentsPanel style={visibility('skills')} />")
    expect(host).toContain("<SettingsToolsPanel style={visibility('tools')} />")
    expect(host).not.toContain("<SettingsSkillsPanel style={visibility('skills')}")

    // 1109 差额（验收 O-2）→ 1117 I-02 改判：搜索关键词面随内容面走。可调段与资产分组都已不在
    // 「智能体管理」／「技能管理」页渲染 ⇒ 三枚词面一律不得回流（原断言方向相反）。
    const kw = (prefix: string) => {
      const m = new RegExp(`'(${prefix}[^']*)'`).exec(host)
      if (!m) throw new Error(`SettingsScreen 缺 ${prefix} 的 keywords 串`)
      return m[1]
    }
    const modesKw = kw('agent presets ')
    const skillsKw = kw('skills subagents ')
    const agentsKw = kw('agents ')
    // 1117 第五腿（工单项 2）的裁定＝**保留历史词形**：`keywords` 是搜索入口的别名集，不是页面称谓，
    // D-19 的一级名词退场管的是显示面（标题／正文／导航名／键名）。同串早已并存更名前的「会话模式／
    // session modes」，形制一致。本例因此把取舍钉成锁：旧词形丢失即红，同时**新称谓也必须可检**
    // ——技能页现在列资产预设，检索面缺「资产预设／asset presets」是真缺口（不是取舍）。
    expect(modesKw, 'Agent 预设页搜索词丢了「子智能体」').toMatch(/子智能体/)
    expect(modesKw, 'Agent 预设页搜索词丢了 subagent').toMatch(/subagent/)
    expect(skillsKw, '技能管理槽搜索词丢了子智能体').toMatch(/子智能体/)
    expect(skillsKw, '技能管理槽搜索词丢了当前称谓「资产预设」').toMatch(/资产预设/)
    expect(skillsKw, '技能管理槽搜索词丢了 asset presets').toMatch(/asset presets/)
    for (const [name, value] of [
      ['agent presets', modesKw],
      ['skills', skillsKw],
      ['agents', agentsKw],
    ] as const) {
      expect(value, `${name} 段搜索词又回流「可调用的子智能体」`).not.toMatch(/可调用的子智能体/)
      expect(value, `${name} 段搜索词又回流「资产子智能体」`).not.toMatch(/资产子智能体/)
    }
  })
})

describe('1109 子智能体页词条三语齐备', () => {
  test('新增三键三语非空，paramsMoved 三键不回场', () => {
    for (const locale of LOCALES) {
      const copy = settingsCopy(locale)
      for (const key of NEW_SKILL_KEYS) {
        const value = String(copy.skills?.[key] ?? '')
        expect(value.trim(), `${locale} 的 settings.skills.${key} 为空`).not.toBe('')
        expect(value, `${locale} 的 ${key} 含内部标识/路径`).not.toMatch(/[\\/]|settings\.skills\./)
      }
      for (const key of ['paramsMovedTitle', 'paramsMovedBody', 'paramsMovedCta']) {
        expect(copy.skills?.[key], `${locale} 仍有无消费者的 settings.skills.${key}`).toBeUndefined()
      }
    }
  })

  /**
   * 1117 I-02：原例还锁 `agentPresets.metaCallable`／`callableNone`「仍在消费」且与
   * `agents.callableTitle` 同词——三枚键位的消费者（卡内可调元信息、「智能体管理」页可调段）
   * 已随轴删除，故移出本例。第三批 locales 转可写面 ⇒ 这九枚死键已逐枚删除，改由下面的
   * 「死键不回场」锁钉住；本例只管页面头正文是否仍为真。
   *
   * 1117 第三批改锁登记：原第 388 行那句「`skills.desc` 须提到子智能体」是 1109 承载面的判据，
   * 现文改说资产预设＋D-19 把「子智能体」逐出一级名词，因此**翻向**为「须提到资产承载、且不得再提
   * 形态位」——不是放宽（词形映射缺语即红，不给新增语言静默放行位）。
   */
  test('页面头三枚词条按承载面对调：tools 段说技能、skills 段说资产预设', () => {
    // 判据是「每语现文是否仍为真」而非三语机械同步：两处都必须提到本页现在的内容
    const OLD_TOOLS_LEAD = /不可再分|indivisible|分割できない|더 나눌 수 없는|unteilbare/
    const OLD_SKILLS_DESC = /内置技能与导入|內建技能與匯入|built-in skills and imported|内蔵スキルと読み込んだ|내장 스킬과 가져온|Integrierte Skills und importierte/
    // 验收 D-2 → 1117 I-02：「可调用的子智能体」段整体退场（不再属于任何一页），
    // desc 里那句承诺已不为真 ⇒ 逐语锁本语词形的退场；映射缺语即红，不给静默放行位。
    const CALLABLE_CLAIM = {
      'zh-CN': /可调用的子/,
      'en-US': /can call|callable/i,
      'ko-KR': /호출할 수 있는|호출 가능한/,
    }
    // 1117 第三批：本页承载面词形（逐语映射，新增语言缺映射即红）
    const ASSET_WORDING = {
      'zh-CN': /资产/,
      'en-US': /asset/i,
      'ko-KR': /에셋/,
    }
    // 1114 D-01 起形态位退场，正文里那句「可用形态」是残留假话（第三批随重写一并清）
    const FORM_CLAIM = {
      'zh-CN': /可用形态/,
      'en-US': /\bforms\b/,
      'ko-KR': /사용 가능한 형태/,
    }
    for (const locale of LOCALES) {
      const copy = settingsCopy(locale)
      expect(copy.tools.lead, `${locale} tools.lead 没提技能`).toMatch(/技能|Skill|skill|スキル|스킬/)
      expect(copy.tools.lead, `${locale} tools.lead 仍说「不可再分的原语」`).not.toMatch(OLD_TOOLS_LEAD)
      const asset = ASSET_WORDING[locale]
      expect(asset, `${locale} 缺「资产承载」词形映射＝本判据对新增语言静默放行`).toBeTruthy()
      expect(copy.skills.desc, `${locale} skills.desc 没说本页承载资产预设`).toMatch(asset)
      const form = FORM_CLAIM[locale]
      expect(copy.skills.desc, `${locale} skills.desc 仍写形态位`).not.toMatch(form)
      expect(copy.skills.desc, `${locale} skills.desc 仍说技能统一管理`).not.toMatch(OLD_SKILLS_DESC)
      const claim = CALLABLE_CLAIM[locale]
      expect(claim, `${locale} 缺「可调用」词形映射＝本判据对新增语言静默放行`).toBeTruthy()
      expect(copy.skills.desc, `${locale} skills.desc 仍承诺逐员标注可调用的子智能体`).not.toMatch(claim)
      expect((copy.skills?.desc ?? '').trim(), `${locale} skills.desc 为空`).not.toBe('')
      expect(copy.skills.desc.trim().length, `${locale} skills.desc 短到不再是说明`).toBeGreaterThan(20)
      expect(copy.agentPresets.desc, `${locale} agentPresets.desc 少了去向指引`).toMatch(
        /技能管理|Skills|スキル|스킬/,
      )
    }
  })

  /**
   * 1117 第三批死键锁 + 第五腿追加：可调集轴与旧分组轴留下的键位（× 三语）已从 locales 删除，
   * 第五腿又把 `settings.skills.subagent{Loading,Empty,Note}` 三枚改名成 `asset*`——旧键名一律按
   * 「回流即红」钉住。枚数＝清单长度，不写进断言或标题（清单增删时标题会先于判定失真）。
   */
  test('死键不回场：退场词条清单在三语均已删除', () => {
    const RETIRED = [
      'settings.agentPresets.metaCallable',
      'settings.agentPresets.callableNone',
      'settings.agentPresets.callableCount',
      'settings.agentPresets.groups.rolePreset',
      'settings.agentPresets.groups.assetAgent',
      'settings.agents.callableTitle',
      'settings.agents.callableEmpty',
      'settings.agents.callableUnknown',
      'settings.agents.callableHint',
      'settings.skills.subagentLoading',
      'settings.skills.subagentEmpty',
      'settings.skills.subagentNote',
    ]
    for (const locale of LOCALES) {
      const json = desktopJson(locale)
      for (const path of RETIRED) {
        const parts = path.split('.')
        let cur = json
        let missing = false
        for (const part of parts) {
          if (!cur || typeof cur !== 'object' || !(part in cur)) {
            missing = true
            break
          }
          cur = cur[part]
        }
        expect(missing, `${locale} 仍有死键 ${path}`).toBe(true)
      }
    }
  })
})
