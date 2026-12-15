import { render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { SettingsAgentsPanel } from '@/components/settings/SettingsAgentsPanel'

/**
 * 1106 AUTH-3 · I-09：设置页只读「可调用的子智能体」摘要段（DOM 结构判据）。
 *
 * 夹具目录含已知＋未知可调集的预设、空集与缺省 `callablePresets` 的预设：已知项显示对应名称与 id，
 * 空集与缺省行显示 `callableEmpty` 文案，未知 id 原样出现且不抛错；每行 `.settings-agents-callable`
 * 容器内控件计数为 0；既有启停 `SoSwitch`、字段与默认会话态区仍在；六语 `settings.agents.callable*`
 * 四键非空且不含内部标识／路径。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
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
    await waitFor(() => expect(callableContainers(container)).toHaveLength(4))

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
    await waitFor(() => expect(callableContainers(container)).toHaveLength(4))

    for (const node of callableContainers(container)) {
      expect(node.querySelectorAll('button')).toHaveLength(0)
      expect(node.querySelectorAll('input')).toHaveLength(0)
      expect(node.querySelectorAll('select')).toHaveLength(0)
      expect(node.querySelectorAll('textarea')).toHaveLength(0)
      expect(node.querySelectorAll('[role="switch"]')).toHaveLength(0)
    }

    // 既有启停开关逐行在场（控件只在既有开关区，不在只读段）
    expect(container.querySelectorAll('.settings-agents-toggle [role="switch"]')).toHaveLength(4)
    expect(container.querySelectorAll('.settings-agents-id')).toHaveLength(4)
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
