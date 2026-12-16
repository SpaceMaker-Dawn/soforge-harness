import { render, screen, waitFor, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { SettingsScreen } from '@/components/SettingsScreen'
import { SettingsAgentPresetsPanel } from '@/components/settings/SettingsAgentPresetsPanel'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { fallbackModelState } from '@/services/models'

/**
 * 1105 落地、更名批：设置中心只读「Agent 预设」页（WP-PANEL，DOM 结构判据；概念原称「会话模式」）。
 *
 * 这里不 mock `@/services/agents`：`window.soforgeDesktop` 只补 `agentsList` 宿主面，
 * `loadAgentCatalog` 的 `idle → loading → ready／error` 状态机走真代码。
 * 面板命名避让退役锁（`SettingsModesPanel`／`id: 'modes'`／`settings.modes` 属 1093 退场面，
 * 其旧锁在 `settings-modes-retired.test.tsx` 保留）；本条只锁新面在场与只读。
 *
 * 1109（用户裁定 1「搬家深度＝只搬 `assetAgent` 分组」）：分组仍由 `agentPresetGroupsOf` 一次返回，
 * 面板在消费处过滤 ⇒ 本文件只把「资产组在场」的两条断言翻成残留锁；行尾「可调用的子智能体」
 * 元信息按裁定 3 留在本页，`metaCallable`／`callableNone` 的六语锁与行内读数不动。
 * 资产子智能体的新归属由 `settings-subagents-dom.test.tsx` 判定。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const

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
  forms?: string[]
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
  forms: ['analyze', 'create'],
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
    forms: ['analyze'],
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
    forms: ['create'],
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
    forms: ['create'],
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
    forms: ['analyze'],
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
    forms: ['analyze'],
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
    forms: ['create'],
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
    forms: ['create'],
    sessionShape: 'plan',
    callablePresets: ['agent-character', 'agent-scene', 'agent-monster'],
  },
]

const FIXTURE: FixtureDescriptor[] = [...ASSETS, ...PRESETS]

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

describe('1105 Agent 预设设置页（WP-PANEL）', () => {
  test('设置导航出现「Agent 预设」，面板只列专项能力一层并只读展示条目', async () => {
    renderSettings('agent-presets')
    expect(screen.getByRole('button', { name: /Agent 预设/ })).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('agent-presets-groups')).toBeTruthy())

    const modes = screen.getByTestId('agent-presets-group-rolePreset')
    expect(within(modes).getAllByTestId(/^agent-preset-row-/)).toHaveLength(PRESETS.length)
    // 1109 裁定 1：资产子智能体组整组搬到「技能管理」页——本页不再出现第二组，也不出现其任何一行
    expect(screen.queryByTestId('agent-presets-group-assetAgent')).toBeNull()
    expect(screen.queryAllByTestId(/^agent-preset-row-/)).toHaveLength(PRESETS.length)

    const scriptRow = screen.getByTestId('agent-preset-row-agent-script')
    expect(scriptRow.textContent).toContain('剧本统筹智能体')
    expect(scriptRow.textContent).toContain('agent-script')
    expect(scriptRow.textContent).toContain('分析模式')
    expect(scriptRow.textContent).toContain('计划链')
    expect(scriptRow.textContent).toContain('agent-character')
    // 1109 裁定 3：行内元信息「可调用的子智能体」标签留在本页——只锁读数会放过标签退场，标签与读数两头各钉一枚
    expect(scriptRow.textContent).toContain('可调用的子智能体: agent-character')

    const artistRow = screen.getByTestId('agent-preset-row-agent-artist')
    expect(artistRow.textContent).toContain('创作模式')
    expect(artistRow.textContent).toContain('自由创作链')

    const retailRow = screen.getByTestId('agent-preset-row-agent-retail-ops')
    expect(retailRow.textContent).toContain('专项能力智能体')

    // 1107 三枚新角色按目录顺序排在 retail-ops 之后，forms 首项决定模式文案。
    const bloggerRow = screen.getByTestId('agent-preset-row-agent-video-blogger')
    expect(bloggerRow.textContent).toContain('视频博主智能体')
    expect(bloggerRow.textContent).toContain('起号路线与选题排期')
    expect(bloggerRow.textContent).toContain('分析模式')
    expect(bloggerRow.textContent).toContain('计划链')
    const adRow = screen.getByTestId('agent-preset-row-agent-ad-creative')
    expect(adRow.textContent).toContain('广告创意智能体')
    expect(adRow.textContent).toContain('创作模式')
    expect(adRow.textContent).toContain('agent-ecommerce')
    const novelistRow = screen.getByTestId('agent-preset-row-agent-novelist')
    expect(novelistRow.textContent).toContain('小说创作智能体')
    expect(novelistRow.textContent).toContain('创作模式')

    // 1109 原断言：资产行 `agent-character` 在本页、行内可调元信息显「无」（空集臂）
    // → 该行不再属于本页（资产组已搬走）；行内空集臂由 `settings-agents-callable-dom.test.tsx`
    //   在「智能体管理」页覆盖，本页角色行的可调读数（上面两条 toContain）不变
    expect(screen.queryByTestId('agent-preset-row-agent-character')).toBeNull()

    // 只读：面板内无按钮／输入／开关
    const panel = screen.getByTestId('agent-presets-groups').closest('section')
    expect(panel).not.toBeNull()
    expect(panel!.querySelectorAll('button, input, select, textarea, [role="switch"]')).toHaveLength(0)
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
      'metaForms',
      'metaSessionShape',
      'metaCallable',
      'callableNone',
      'valueUnknown',
      'shapePlan',
      'shapeFreeCreate',
    ]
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
        expect(
          (json.settings.agentPresets[key] as string).trim(),
          `${locale} 的 settings.agentPresets.${key} 为空`,
        ).not.toBe('')
      }
      for (const key of ['rolePreset', 'assetAgent']) {
        const value = json.settings.agentPresets.groups?.[key]
        expect(typeof value, `${locale} 缺 groups.${key}`).toBe('string')
        expect((value as string).trim(), `${locale} 的 groups.${key} 为空`).not.toBe('')
      }
    }
  })
})
