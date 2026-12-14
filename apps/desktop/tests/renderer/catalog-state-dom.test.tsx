import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { toastStore } from '@/services/toast'

/**
 * 1101a I-06：目录水合可见态（骨架 / 失败 + 重试 / 就绪不渲染），
 * 以及 1102 提交硬门禁（非 ready 时按钮禁用、Enter 不提交）。
 */
const probe = vi.hoisted(() => ({
  calls: 0,
  resolvers: [] as Array<{ resolve: () => void; reject: (error: Error) => void }>,
}))

vi.mock('@/services/agents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/agents')>()
  return {
    ...actual,
    loadAgentCatalog: () => {
      probe.calls += 1
      return new Promise<void>((resolve, reject) => {
        probe.resolvers.push({ resolve, reject })
      })
    },
  }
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
    seatSource: 'auto' as const,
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

beforeEach(() => {
  probe.calls = 0
  probe.resolvers = []
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  toastStore.set({ visible: false, message: '' })
})

describe('1101a I-06：目录状态可见态与 1102 门禁', () => {
  test('idle 自动水合（挂起）与 loading：骨架 + 文案；发送禁用且 Enter 不提交', async () => {
    const onSubmit = vi.fn()
    const onRunAgent = vi.fn()
    const { container } = render(
      <WorkspaceComposer {...composerProps({ value: '画一张图', onSubmit, onRunAgent })} />,
    )
    const state = container.querySelector('[data-testid="composer-catalog-state"]') as HTMLElement
    expect(state).toBeTruthy()
    expect(state.dataset.mode).toBe('loading')
    expect(state.className).toContain('composer-catalog-skeleton')
    expect(state.textContent).toContain('正在加载智能体目录…')
    expect(probe.calls).toBe(1)
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onRunAgent).not.toHaveBeenCalled()

    act(() => agentCatalogStatusStore.set('loading'))
    expect(container.querySelector('[data-testid="composer-catalog-state"]')?.textContent).toContain(
      '正在加载智能体目录…',
    )
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(true)
  })

  test('error：失败文案 + 重试按钮调用 loadAgentCatalog；失败期间仍禁用；ready 后整行消失', async () => {
    const onSubmit = vi.fn()
    const { container } = render(<WorkspaceComposer {...composerProps({ value: '画一张图', onSubmit })} />)
    expect(probe.calls).toBe(1)
    act(() => agentCatalogStatusStore.set('error'))
    await waitFor(() =>
      expect(container.querySelector('[data-testid="composer-catalog-state"]')?.getAttribute('data-mode')).toBe(
        'error',
      ),
    )
    const row = container.querySelector('[data-testid="composer-catalog-state"]') as HTMLElement
    expect(row.className).toContain('composer-catalog-error')
    expect(row.textContent).toContain('智能体目录加载失败')
    const retry = screen.getByTestId('composer-catalog-retry')
    expect(retry.textContent).toContain('重新加载')
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.click(retry)
    expect(probe.calls).toBe(2)
    // 重试仍挂起时保持错误行与禁用
    expect(container.querySelector('[data-testid="composer-catalog-state"]')?.getAttribute('data-mode')).toBe(
      'error',
    )

    act(() => agentCatalogStatusStore.set('ready'))
    expect(container.querySelector('[data-testid="composer-catalog-state"]')).toBeNull()
    expect(container.querySelector('[data-testid="composer-catalog-retry"]')).toBeNull()
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(false)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
