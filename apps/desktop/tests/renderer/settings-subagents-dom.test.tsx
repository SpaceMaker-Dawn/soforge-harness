import { render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { SettingsScreen } from '@/components/SettingsScreen'
import { SettingsSubagentsPanel } from '@/components/settings/SettingsSubagentsPanel'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { fallbackModelState } from '@/services/models'
import { agentPresetGroupsOf } from '@desktop/shared/agentPresets'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'

/**
 * 1109：设置中心「技能管理」槽改承载子智能体只读页（用户裁定 1：搬家深度＝只搬 `assetAgent` 分组）。
 *
 * 判据分四层：
 * 1. **槽位**——`SettingsScreen` 渲染后，`skills` 段可见的那一节是本页面（含 `subagents-groups`），
 *    技能管理器（`.settings-page-skills`）只在 `tools` 段可见；这一层用 inline style 的 `display` 判定，
 *    因为设置中心把所有面板同时挂载（DOM 在场 ≠ 可见，1107 验收已记过这个陷阱）。
 * 2. **内容**——资产子智能体组按整份目录派生，条数由 `agentPresetGroupsOf` 复算不写死；
 *    行内含 id、描述与形态／会话链标签，缺 `description` 的那员走回退文案臂。
 * 3. **只读**——整页零控件（启停仍在「智能体管理」）。
 * 4. **词条**——六语新增三键齐备、`paramsMoved*` 三键不回场、页面头三枚词条按新承载面对调。
 *
 * 1109 裁定 1＋3：本页只承接 `assetAgent` 分组。1106 AUTH-3 的「可调用的子智能体」只读段按裁定
 * 仍留在「智能体管理」页（正靶在 `settings-agents-callable-dom.test.tsx`），本页不得出现它任何节点
 * ——源码锁与 DOM 残留锁两头各钉一枚。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const
const NEW_SKILL_KEYS = ['subagentLoading', 'subagentEmpty', 'subagentNote'] as const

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
  callablePresets?: string[]
}

const FIXTURE: FixtureDescriptor[] = [
  {
    presetId: 'agent-script',
    name: '剧本统筹智能体',
    description: '短剧分析',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'plan',
    callablePresets: ['agent-character', 'agent-ghost'],
  },
  {
    presetId: 'agent-artist',
    name: '原画智能体',
    description: '自由模式',
    version: '1',
    capabilities: ['llm.complete'],
    available: true,
    sessionShape: 'free-create',
    callablePresets: ['agent-scene'],
  },
  {
    presetId: 'agent-character',
    name: '角色智能体',
    description: '角色设定',
    version: '1',
    capabilities: ['skills.invoke'],
    available: true,
    sessionShape: 'plan',
    callablePresets: [],
  },
  {
    presetId: 'agent-scene',
    name: '场景智能体',
    description: '场景设定',
    version: '1',
    capabilities: ['skills.invoke'],
    available: true,
    sessionShape: 'plan',
    callablePresets: [],
  },
  {
    // 缺 description 且缺 callablePresets：同时覆盖回退文案臂与「没声明」臂
    presetId: 'agent-furniture',
    name: '家具智能体',
    version: '1',
    capabilities: ['skills.invoke'],
    available: true,
  },
]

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

function assetIds(): string[] {
  return agentPresetGroupsOf(FIXTURE as unknown as AgentPresetDescriptor[])
    .find((group) => group.id === 'assetAgent')!
    .items.map((item) => item.presetId)
}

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

describe('1109「技能管理」页承载子智能体', () => {
  test('挂载槽对调：skills 段可见的是子智能体页，技能管理器只在 tools 段可见', async () => {
    // 两相各自在自己的 container 内取节点：设置中心把所有面板同时挂载，跨相查 document 会读到上一相的残树
    const first = renderSettings('skills')
    await waitFor(() => expect(first.getByTestId('subagents-groups')).toBeTruthy())
    const subagents = first.getByTestId('subagents-groups').closest('section')
    expect(subagents, '子智能体页没有挂在某个 section 上').not.toBeNull()
    expect(subagents!.style.display, 'skills 段里子智能体页被隐藏').not.toBe('none')
    expect(subagents!.getAttribute('aria-label')).toBe(ZH.skills.aria)
    // 技能管理器仍在树上，但此刻不是它的面
    expect(skillsManager(first.container).style.display, 'tools 内容串到了 skills 段').toBe('none')
    first.unmount()

    const second = renderSettings('tools')
    await waitFor(() => expect(second.getByTestId('subagents-groups')).toBeTruthy())
    expect(skillsManager(second.container).style.display, 'tools 段没有渲染技能管理器').not.toBe('none')
    const hidden = second.getByTestId('subagents-groups').closest('section') as HTMLElement
    expect(hidden.style.display, '子智能体页又挤回 tools 段').toBe('none')
  })

  test('资产子智能体组按目录派生：条数复算、缺描述走回退文案、会话链标签留在行内', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-asset-group')).toBeTruthy())

    const group = screen.getByTestId('subagents-asset-group')
    const rows = within(group).getAllByTestId(/^subagents-asset-row-/)
    expect(rows.map((node) => node.getAttribute('data-testid')).sort()).toEqual(
      assetIds().map((id) => `subagents-asset-row-${id}`).sort(),
    )
    expect(rows.length).toBe(3)
    expect(within(group).getByText(ZH.agentPresets.groups.assetAgent)).toBeTruthy()

    const character = screen.getByTestId('subagents-asset-row-agent-character')
    expect(character.textContent).toContain('角色智能体')
    expect(character.textContent).toContain('agent-character')
    expect(character.textContent).toContain('角色设定')
    expect(character.textContent).toContain(ZH.agentPresets.metaSessionShape)
    // 1114 D-01：这一行原先还锁 `toContain(ZH.agentPresets.metaForms)`——该词条六语已删（读回来是
    // `undefined`，`toContain(undefined)` 直接抛），行内「可用形态: 分析模式」整枚退场。
    // 反锁点名而不是泛匹配「模式」：本页目录数据里 `agent-artist` 的描述本身就是「自由模式」。
    for (const copy of ['可用形态', '分析模式', '创作模式', '极简模式']) {
      expect(character.textContent, `子智能体行又出现形态文案：${copy}`).not.toContain(copy)
    }

    // 缺 description 的那员走描述符回退文案，不留一行假说明
    const furniture = screen.getByTestId('subagents-asset-row-agent-furniture')
    expect(furniture.textContent).toContain(ZH.agents.descFallback)

    // 1109 裁定 3：可调段留在「智能体管理」页——本页连分组带样式类名一枚都不该出现
    expect(screen.queryAllByTestId(/^subagents-callable-/)).toHaveLength(0)
    expect(screen.getByTestId('subagents-groups').querySelectorAll('.settings-agents-callable')).toHaveLength(0)
  })

  test('整页只读：无按钮／输入／开关，启停区一枚都不在本页', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-groups')).toBeTruthy())
    const panel = screen.getByTestId('subagents-groups').closest('section')
    expect(panel).not.toBeNull()
    expect(panel!.querySelectorAll('button, input, select, textarea, [role="switch"]')).toHaveLength(0)
    expect(panel!.querySelectorAll('.settings-agents-toggle')).toHaveLength(0)
    expect(panel!.querySelector('.settings-agents-note')?.textContent).toBe(ZH.skills.subagentNote)
  })

  test('失败态只告警、空目录只空态：都不画分组（不把加载失败画成 0 个子智能体）', async () => {
    stub.fail = true
    const first = render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-error')).toBeTruthy())
    expect(screen.getByTestId('subagents-error').getAttribute('role')).toBe('alert')
    expect(screen.queryByTestId('subagents-groups')).toBeNull()
    expect(screen.queryByTestId('subagents-empty')).toBeNull()
    first.unmount()

    stub.fail = false
    stub.descriptors = []
    agentCatalogStore.set([])
    agentCatalogStatusStore.set('idle')
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-empty')).toBeTruthy())
    expect(screen.getByTestId('subagents-empty').textContent).toBe(ZH.skills.subagentEmpty)
    expect(screen.queryByTestId('subagents-groups')).toBeNull()
    expect(screen.queryByTestId('subagents-error')).toBeNull()
  })

  test('loading 显式给加载文案，不画分组', () => {
    agentCatalogStatusStore.set('loading')
    render(<SettingsSubagentsPanel />)
    expect(screen.getByTestId('subagents-loading').textContent).toBe(ZH.skills.subagentLoading)
    expect(screen.queryByTestId('subagents-groups')).toBeNull()
  })

  test('idle 挂载触发一次目录加载并进入就绪', async () => {
    render(<SettingsSubagentsPanel />)
    await waitFor(() => expect(screen.getByTestId('subagents-groups')).toBeTruthy())
    expect(stub.calls).toBe(1)
  })

  test('源码锁：本页只承接资产组，可调段仍归「智能体管理」页', () => {
    const subPanel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx'),
      'utf8',
    )
    expect(subPanel).toContain("group.id === 'assetAgent'")
    expect(subPanel).not.toMatch(/callable/i)

    const agentsPanel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx'),
      'utf8',
    )
    expect(agentsPanel).toContain('function callableSummaryOf(')
    expect(agentsPanel).toContain('settings-agents-callable')
    expect(agentsPanel).toContain('loadAgentCatalog()')
    expect(agentsPanel).toContain('loadAgentSettings(currentUserId())')

    const modesPanel = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsAgentPresetsPanel.tsx'),
      'utf8',
    )
    expect(modesPanel).toContain("group.id === 'rolePreset'")
    expect(modesPanel).toContain('const callableLabel =')

    const host = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/SettingsScreen.tsx'),
      'utf8',
    )
    expect(host).toContain("<SettingsSubagentsPanel style={visibility('skills')} />")
    expect(host).toContain("<SettingsToolsPanel style={visibility('tools')} />")
    expect(host).not.toContain("<SettingsSkillsPanel style={visibility('skills')}")

    // 1109 差额（验收 O-2）：搜索关键词面随内容面走——本批三次改动都动过这三行，
    // 且全仓没有任何判据覆盖过 settings 导航关键词，故在此钉住：Agent 预设页（原「会话模式」）仍渲染行内「可调用的子智能体」
    // 元信息 ⇒「子智能体／subagent」不得从该页词面消失；「资产」组已改在技能管理页渲染，不回加。
    const kw = (prefix) => {
      const m = new RegExp(`'(${prefix}[^']*)'`).exec(host)
      if (!m) throw new Error(`SettingsScreen 缺 ${prefix} 的 keywords 串`)
      return m[1]
    }
    const modesKw = kw('agent presets ')
    const skillsKw = kw('skills subagents ')
    const agentsKw = kw('agents ')
    expect(modesKw, 'Agent 预设页搜索词丢了「子智能体」').toMatch(/子智能体/)
    expect(modesKw, 'Agent 预设页搜索词丢了 subagent').toMatch(/subagent/)
    expect(modesKw, '资产子智能体已不在本页渲染，搜索词不得留它').not.toMatch(/资产/)
    expect(skillsKw, '技能管理槽搜索词丢了资产子智能体').toMatch(/资产子智能体/)
    expect(skillsKw, '可调段不在本页，技能管理搜索词不得留它').not.toMatch(/可调用的子智能体/)
    expect(agentsKw, '可调段已回「智能体管理」页，搜索词须在场').toMatch(/可调用的子智能体/)

    const pure = readFileSync(join(ROOT, 'apps/desktop/src/shared/agentPresets.ts'), 'utf8')
    expect(pure).toContain("id: 'assetAgent'")
  })

})

describe('1109 子智能体页词条六语齐备', () => {
  test('新增三键六语非空，paramsMoved 三键不回场，可调段术语两面同形', () => {
    for (const locale of LOCALES) {
      const copy = settingsCopy(locale)
      for (const key of NEW_SKILL_KEYS) {
        const value = String(copy.skills?.[key] ?? '')
        expect(value.trim(), `${locale} 的 settings.skills.${key} 为空`).not.toBe('')
        expect(value, `${locale} 的 ${key} 含内部标识/路径`).not.toMatch(/[\\/]|settings\.skills\./)
      }
      for (const key of ['metaCallable', 'callableNone']) {
        const value = String(copy.agentPresets?.[key] ?? '').trim()
        expect(value, `${locale} 缺仍在消费的 settings.agentPresets.${key}`).not.toBe('')
      }
      for (const key of ['paramsMovedTitle', 'paramsMovedBody', 'paramsMovedCta']) {
        expect(copy.skills?.[key], `${locale} 仍有无消费者的 settings.skills.${key}`).toBeUndefined()
      }
      // 同一概念两面一名：agents 页可调段标题与 Agent 预设页行内元信息同语同词（旧译名不再并存）
      expect(String(copy.agents?.callableTitle ?? ''), `${locale} 可调段标题术语未归一`).not.toMatch(
        /하위 에이전트|Unteragenten/,
      )
      expect(copy.agentPresets?.metaCallable, `${locale} metaCallable 与 agents.callableTitle 不同词`).toBe(
        copy.agents?.callableTitle,
      )
    }
  })

  test('页面头三枚词条按新承载面对调：tools 段说技能、skills 段说子智能体', () => {
    // 判据是「每语现文是否仍为真」而非六语机械同步：两处都必须提到本页现在的内容
    const OLD_TOOLS_LEAD = /不可再分|indivisible|分割できない|더 나눌 수 없는|unteilbare/
    const OLD_SKILLS_DESC = /内置技能与导入|內建技能與匯入|built-in skills and imported|内蔵スキルと読み込んだ|내장 스킬과 가져온|Integrierte Skills und importierte/
    // 验收 D-2：本页不渲染「可调用的子智能体」行（该段按裁定 3 留在「智能体管理」），
    // desc 里这句承诺已不为真 ⇒ 逐语锁本语词形的退场；映射缺语即红，不给静默放行位。
    const CALLABLE_CLAIM = {
      'zh-CN': /可调用的子/,
      'zh-TW': /可呼叫的子/,
      'en-US': /can call|callable/i,
      'ja-JP': /呼び出せる|呼び出し可能/,
      'ko-KR': /호출할 수 있는|호출 가능한/,
      'de-DE': /aufrufbar/i,
    }
    for (const locale of LOCALES) {
      const copy = settingsCopy(locale)
      expect(copy.tools.lead, `${locale} tools.lead 没提技能`).toMatch(/技能|Skill|skill|スキル|스킬/)
      expect(copy.tools.lead, `${locale} tools.lead 仍说「不可再分的原语」`).not.toMatch(OLD_TOOLS_LEAD)
      expect(copy.skills.desc, `${locale} skills.desc 没说子智能体`).toMatch(
        /子智能体|子智慧代理|sub-agent|Subagent|サブエージェント|서브 에이전트/,
      )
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
})
