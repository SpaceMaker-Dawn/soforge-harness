import { createRef } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer, type WorkspaceComposerHandle } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { toastStore } from '@/services/toast'

vi.mock('@/services/agents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/agents')>()
  return { ...actual, loadAgentCatalog: async () => actual.agentCatalogStore.get() }
})

const environment: ComposerEnvironment = { name: null, path: null, branch: null }
const contextUsage = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }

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

const AGENT = {
  presetId: 'agent-character',
  name: '角色设计',
  version: '1',
  capabilities: ['image'],
  available: true,
  forms: ['create'],
}

beforeEach(() => {
  agentCatalogStatusStore.set('ready')
  agentCatalogStore.set([AGENT] as never)
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  toastStore.set({ visible: false, message: '' })
})

describe('1101a I-05：提交路由（锁座指令 / 直通态 / 智能体原始请求）', () => {
  test('锁座 + 走智能体 + 草稿在场时的「确认」：不进智能体分支，落 onSubmit', () => {
    const onSubmit = vi.fn()
    const onRunAgent = vi.fn()
    render(
      <WorkspaceComposer
        {...composerProps({
          value: '确认',
          activeAgentId: 'agent-character',
          seatSource: 'manual',
          seatLocked: true,
          isDraftCommand: (text: string) => text === '确认',
          onSubmit,
          onRunAgent,
        })}
      />,
    )
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onRunAgent).not.toHaveBeenCalled()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0]![0].prompt).toBe('确认')
    expect(onSubmit.mock.calls[0]![0].mode).toBe('t2i')
  })

  test('passThroughArmed：不套 composeFreePrompt（命中「汉服」预设也按原文交 onSubmit），出直通标识与说明', () => {
    const onSubmit = vi.fn()
    const raw = '中性描述：一位穿汉服的女性站在庭院'
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({
          value: raw,
          activeAgentId: null,
          seatSource: 'auto',
          seatLocked: true,
          passThroughArmed: true,
          onSubmit,
        })}
      />,
    )
    expect(container.querySelector('[data-testid="pass-through-chip"]')?.textContent).toBe('本轮直通')
    expect(container.querySelector('[data-testid="pass-through-hint"]')?.textContent).toContain(
      '直通只认「引用」按钮',
    )
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit).toHaveBeenCalledTimes(1)
    const request = onSubmit.mock.calls[0]![0]
    expect(request.prompt).toBe(raw)
    expect(request.prompt).not.toContain('【核心服装')
    expect(request.negative).toBe('')
  })

  test('走智能体分支：onRunAgent 带上 request 快照（原文 trim 保留换行，反向恒空）', () => {
    const onRunAgent = vi.fn()
    const onSubmit = vi.fn()
    const ref = createRef<WorkspaceComposerHandle>()
    render(
      <WorkspaceComposer
        ref={ref}
        {...composerProps({
          value: '  第一行\n第二行  ',
          activeAgentId: 'agent-character',
          seatSource: 'manual',
          seatLocked: true,
          onSubmit,
          onRunAgent,
        })}
      />,
    )
    // 1108 I-06：反向的手填入口退场 ⇒ 输入区只剩创作框一枚多行输入，智能体腿的 `negative` 恒为空串
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onRunAgent).toHaveBeenCalledTimes(1)
    expect(onRunAgent.mock.calls[0]![0]).toMatchObject({
      presetId: 'agent-character',
      mode: 'create',
      text: '第一行\n第二行',
      source: 'manual',
    })
    expect(onRunAgent.mock.calls[0]![0].request).toMatchObject({
      mode: 't2i',
      prompt: '第一行\n第二行',
      negative: '',
    })
  })
})
