import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { toastStore } from '@/services/toast'
import { selectableComposerModes } from '@/workspace/composerMode'

vi.mock('@/services/agents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/agents')>()
  return { ...actual, loadAgentCatalog: async () => actual.agentCatalogStore.get() }
})

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const VIEW = join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx')

const contextUsage = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }
const environment: ComposerEnvironment = { name: null, path: null, branch: null }

function composerProps(overrides: Record<string, unknown> = {}) {
  return {
    value: '',
    mode: 't2i' as never,
    running: false,
    runProgress: 0,
    runStep: 0,
    runSteps: 0,
    runCount: 0,
    runStage: 0,
    runArchive: false,
    invocation: 'local' as never,
    environment,
    contextUsage,
    onChange: vi.fn(),
    onModeChange: vi.fn(),
    onSubmit: vi.fn(),
    activeAgentId: null,
    seatSource: 'manual' as const,
    seatLocked: false,
    onSeatPick: vi.fn(),
    agentMode: 'create' as const,
    onModeSwitch: vi.fn(),
    onModeUndo: vi.fn(),
    modeUndo: null,
    onChapterImport: vi.fn(),
    chapterLoaded: false,
    onChapterClear: vi.fn(),
    organizePrompt: false,
    onOrganizePromptChange: vi.fn(),
    onRunAgent: vi.fn(),
    isDraftCommand: () => false,
    onCancel: vi.fn(),
    onOpenFolder: vi.fn(),
    onRefreshBranch: vi.fn(),
    onOpenModelSettings: vi.fn(),
    planPhase: null,
    planBusy: false,
    onTogglePlan: vi.fn(),
    ...overrides,
  }
}

function agent(presetId: string, name: string, forms?: string[]) {
  return {
    presetId,
    name,
    version: '1',
    capabilities: ['image'],
    available: true,
    ...(forms ? { forms } : {}),
  }
}

const TWELVE = Array.from({ length: 12 }, (_, index) =>
  agent(`agent-${index + 1}`, `智能体${index + 1}`, ['create']),
)

beforeEach(() => {
  agentCatalogStatusStore.set('ready')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  toastStore.set({ visible: false, message: '' })
})

describe('1101a I-01：智能体描述符 forms 驱动形态控件', () => {
  test('座位下拉选项 = 自动 + 12 枚描述符 + 纯生成，末项文案「直接生成（不归属智能体）」', async () => {
    agentCatalogStore.set(TWELVE as never)
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    const trigger = container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement
    fireEvent.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const options = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    expect(options).toHaveLength(14)
    expect(options[0]!.textContent).toContain('自动（按需求）')
    expect(options.at(-1)!.textContent).toContain('直接生成（不归属智能体）')
    await userEvent.keyboard('{Escape}')
  })

  test('四身份单形态：无形态芯片、无旧形态徽章、无只读形态名', () => {
    const four = [
      agent('agent-artist', '原画师', ['create']),
      agent('agent-writer', '文案', ['analyze']),
      agent('agent-director', '导演', ['create']),
      agent('agent-editor', '剪辑', ['analyze']),
    ]
    agentCatalogStore.set(four as never)
    for (const item of four) {
      const { container, unmount } = render(
        <WorkspaceComposer
          {...composerProps({
            activeAgentId: item.presetId,
            agentMode: item.forms![0],
          })}
        />,
      )
      expect(container.querySelectorAll('[data-testid="composer-form-chip"]')).toHaveLength(0)
      expect(container.querySelectorAll('[data-testid="composer-form-readonly"]')).toHaveLength(0)
      expect(container.querySelector('[data-testid="composer-mode-badge"]')).toBeNull()
      // 座位来源徽章仍保留
      expect(container.querySelector('.composer-seat-badge')?.textContent).toBe('手动改选')
      unmount()
    }
  })

  test('多形态座位未锁定：渲染芯片，选中态跟当前形态，点击上抛注册表形态 id', async () => {
    agentCatalogStore.set([agent('agent-multi', '多面手', ['analyze', 'create'])] as never)
    const onModeSwitch = vi.fn()
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({ activeAgentId: 'agent-multi', agentMode: 'create', onModeSwitch })}
      />,
    )
    const chips = () => Array.from(container.querySelectorAll<HTMLElement>('[data-testid="composer-form-chip"]'))
    expect(chips().map((chip) => chip.textContent)).toEqual(['分析模式', '创作模式'])
    expect(chips().map((chip) => chip.dataset.form)).toEqual(['analyze', 'create'])
    expect(chips()[1]!.getAttribute('aria-pressed')).toBe('true')
    expect(chips()[0]!.getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(chips()[0]!)
    expect(onModeSwitch).toHaveBeenCalledTimes(1)
    expect(onModeSwitch).toHaveBeenCalledWith('analyze')
    expect(container.querySelector('[data-testid="composer-mode-badge"]')).toBeNull()
  })

  test('多形态座位已锁定：不出可点芯片，出只读形态名', () => {
    agentCatalogStore.set([agent('agent-multi', '多面手', ['analyze', 'create'])] as never)
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({ activeAgentId: 'agent-multi', agentMode: 'analyze', seatLocked: true })}
      />,
    )
    expect(container.querySelectorAll('[data-testid="composer-form-chip"]')).toHaveLength(0)
    const readonly = container.querySelector('[data-testid="composer-form-readonly"]')
    expect(readonly?.textContent).toBe('分析模式')
  })

  test('「+」菜单形态组只列描述符 forms 内的行；纯生成座位保留全量注册表行', async () => {
    agentCatalogStore.set([agent('agent-single', '单面手', ['create'])] as never)
    const { container } = render(
      <WorkspaceComposer {...composerProps({ activeAgentId: 'agent-single', agentMode: 'create' })} />,
    )
    await userEvent.click(container.querySelector('.composer-add') as HTMLElement)
    const menu = await screen.findByRole('menu')
    const rows = Array.from(menu.querySelectorAll<HTMLElement>('[data-composer-mode]'))
    expect(rows.map((row) => row.getAttribute('data-composer-mode'))).toEqual(['create'])
    await userEvent.keyboard('{Escape}')

    agentCatalogStore.set([])
    const second = render(<WorkspaceComposer {...composerProps({ activeAgentId: null })} />)
    await userEvent.click(second.container.querySelector('.composer-add') as HTMLElement)
    const fullMenu = await screen.findByRole('menu')
    expect(fullMenu.querySelectorAll('[data-composer-mode]')).toHaveLength(selectableComposerModes().length)
  })

  test('selectAgent(presetId) 切换智能体时把形态重置为该描述符 forms[0]（源码接线锁）', () => {
    const source = readFileSync(VIEW, 'utf8')
    const start = source.indexOf('function selectAgent(')
    expect(start, 'WorkspaceView 缺 selectAgent').toBeGreaterThan(0)
    const end = source.indexOf('\n    function ', start + 10)
    const body = source.slice(start, end > start ? end : start + 4000)
    expect(body).toContain('.forms?.[0]')
    expect(body).toContain('switchComposerMode(targetForm, { chapterLoaded: chapterLoadedRef.current })')
    // 1099 D-18 登记例外：此处是「切智能体顺带落形态」的显式例外
    expect(body).toMatch(/1099|D-18/)
    // null 分支（回到纯生成）与 pickSeat 不受影响
    expect(body).toContain('presetId: \'\'')
  })
})
