import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { toastStore } from '@/services/toast'

/**
 * 1108 I-05／方案验收 AC-08／AC-09／AC-16（输入区面）：抽屉退场后张数是唯一保留的生成参数控件。
 *
 * AC-08 断「不存在」而不是 `hidden`：「高级」按钮、抽屉容器与其中任何一段控件都不得出现在 DOM 里。
 * AC-09 要「1 与上限处各有一次可见变化」——两枚边界各点一次并读回显数字与禁用态，
 * 顺带把步进值送进提交请求，证明它不是只改文案的装饰。
 */

const environment: ComposerEnvironment = { name: null, path: null, branch: null }
const contextUsage = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }

function composerProps(overrides: Record<string, unknown> = {}) {
  return {
    value: '画一个角色',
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
    seatLocked: true,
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

describe('1108 AC-08／AC-09：高级入口退场与张数步进', () => {
  test('「高级」按钮与抽屉容器都不在 DOM 里（不是隐藏）', () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    expect(screen.queryByText('高级')).toBeNull()
    expect(container.querySelector('.ws-advanced-drawer')).toBeNull()
    expect(container.querySelector('.composer-advanced-label')).toBeNull()
    // 输入区只剩创作框一枚多行输入（反向、seed、步数、CFG 的手填位随抽屉一起退场）
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.getByTestId('composer-count')).toHaveTextContent('4')
  })

  test('步进到两个边界各一次可见变化：上限处加不动、1 处减不动，且步进值进提交请求', () => {
    const onSubmit = vi.fn()
    render(<WorkspaceComposer {...composerProps({ onSubmit })} />)
    const label = () => screen.getByTestId('composer-count').textContent
    const plus = screen.getByRole('button', { name: '增加生成张数' })
    const minus = screen.getByRole('button', { name: '减少生成张数' })
    // 缺省即上限 4：加号开局就禁用，减三步到 1 后减号禁用
    expect(plus).toBeDisabled()
    fireEvent.click(minus)
    expect(label()).toBe('3')
    fireEvent.click(minus)
    fireEvent.click(minus)
    expect(label()).toBe('1')
    expect(minus).toBeDisabled()
    fireEvent.click(plus)
    expect(label()).toBe('2')
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit.mock.calls[0]![0].count).toBe(2)
  })

  test('负控：角色档案会话不出现张数步进（张数由技能固定），创作框仍在场', () => {
    const { container } = render(<WorkspaceComposer {...composerProps({ mode: 'archive' as never })} />)
    expect(container.querySelector('.ctl-count')).toBeNull()
    expect(screen.queryByTestId('composer-count')).toBeNull()
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
  })
})
