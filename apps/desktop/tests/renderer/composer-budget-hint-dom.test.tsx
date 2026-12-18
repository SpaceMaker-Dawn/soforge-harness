import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { fallbackModelState } from '@/services/models'

/**
 * 1127（1119 D-05）：Composer 运行前预算提示（只提示、不阻断）。
 *
 * 这里不 mock `@/services/agents`：`window.soforgeDesktop` 只补宿主桥面，
 * `estimateAgentBudget` 的真实形状校验/失败降级与 Composer 的防抖/竞态处理全部走真代码。
 */

const AGENT_ID = 'agent-novelist'
const AGENT = {
  presetId: AGENT_ID,
  name: '小说创作智能体',
  version: '1',
  capabilities: ['llm.complete'],
  available: true,
  longTask: { maxTurns: 2, unitChars: 100 },
}
const VALUE = '续写三章'
const ENV: ComposerEnvironment = { name: null, path: null, branch: null }
const CONTEXT_USAGE = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }

const stub = vi.hoisted(() => ({
  calls: [] as Array<{ presetId: string; input: { instruction?: string } }>,
  responder: null as null | ((params: { presetId: string; input: { instruction?: string } }) => unknown),
}))

const bridgeCache = new Map<string, unknown>()
const bridge = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => ({ ok: true, data: { agents: [AGENT] } }),
    agentsBudgetEstimate: async (params: { presetId: string; input: { instruction?: string } }) => {
      stub.calls.push(params)
      return stub.responder ? stub.responder(params) : { ok: true, data: null }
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

function composerProps(overrides: Record<string, unknown> = {}) {
  return {
    value: VALUE,
    mode: 't2i' as never,
    running: false,
    runProgress: 0,
    runStep: 0,
    runSteps: 0,
    runCount: 0,
    runStage: 0,
    runArchive: false,
    invocation: 'local' as never,
    environment: ENV,
    contextUsage: CONTEXT_USAGE,
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    activeAgentId: AGENT_ID,
    seatSource: 'auto' as const,
    seatLocked: false,
    onSeatPick: vi.fn(),
    onChapterImport: vi.fn(),
    organizePrompt: false,
    onOrganizePromptChange: vi.fn(),
    onRunAgent: vi.fn(),
    onCancel: vi.fn(),
    onOpenFolder: vi.fn(),
    onRefreshBranch: vi.fn(),
    onOpenModelSettings: vi.fn(),
    planPhase: null as 'planning' | 'review' | 'locked' | null,
    planBusy: false,
    onTogglePlan: vi.fn(),
    ...overrides,
  }
}

const BASE_ESTIMATE = {
  estimatedTotalChars: 150,
  maxTurns: 2,
  unitChars: 100,
  budgetLimitChars: 200,
  estimatedUnits: 2,
  problem: null,
  degraded: null,
} as const

const OVER_ESTIMATE = {
  ...BASE_ESTIMATE,
  estimatedTotalChars: 250,
  estimatedUnits: 3,
  problem: '预计总量 250 字符按每单元约 100 字需 3 个交付单元，超过本预设的回合预算 2 轮；请拆成更小的任务或调高 longTask.maxTurns',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

beforeEach(() => {
  stub.calls = []
  stub.responder = null
  agentCatalogStore.set([AGENT] as never)
  agentCatalogStatusStore.set('ready')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
})

describe('1127（1119 D-05）Composer 启动前预算提示', () => {
  test('可估算：显示字符/单元/预算上限，调用参数是当前预设与输入', async () => {
    stub.responder = () => ({ ok: true, data: BASE_ESTIMATE })
    render(<WorkspaceComposer {...composerProps()} />)

    const hint = await screen.findByTestId('composer-budget-hint')
    expect(hint).toHaveAttribute('data-state', 'estimate')
    expect(hint).toHaveTextContent('预计 150 字符 ≈ 2 个交付单元（本预设预算 2 轮 × 100 字/单元 = 200 字符）')
    expect(screen.queryByTestId('composer-budget-problem')).toBeNull()
    expect(stub.calls).toHaveLength(1)
    expect(stub.calls[0]?.presetId).toBe(AGENT_ID)
    expect(stub.calls[0]?.input).toEqual({ instruction: VALUE })
  })

  test('越界提示：追加 problem，但发送按钮不禁用、Enter 仍发起运行', async () => {
    const onRunAgent = vi.fn()
    stub.responder = () => ({ ok: true, data: OVER_ESTIMATE })
    const { container } = render(<WorkspaceComposer {...composerProps({ onRunAgent })} />)

    const hint = await screen.findByTestId('composer-budget-hint')
    expect(hint).toHaveAttribute('data-state', 'over')
    expect(hint).toHaveTextContent('预计 250 字符 ≈ 3 个交付单元（本预设预算 2 轮 × 100 字/单元 = 200 字符）')
    expect(screen.getByTestId('composer-budget-problem')).toHaveTextContent('超过本预设的回合预算 2 轮')

    const send = container.querySelector('.send-btn') as HTMLButtonElement
    expect(send).not.toBeDisabled()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onRunAgent).toHaveBeenCalledTimes(1)
    expect(onRunAgent.mock.calls[0]?.[0]).toMatchObject({ presetId: AGENT_ID, text: VALUE })
  })

  test.each([
    ['no-long-task', '未声明 longTask'],
    ['empty-input', '空输入'],
    ['estimate-unavailable', '策略读取失败'],
  ] as const)('退化 %s：只展示策略上限，不给估算/越界行', async (degraded, label) => {
    const onRunAgent = vi.fn()
    stub.responder = () => ({
      ok: true,
      data: {
        estimatedTotalChars: null,
        maxTurns: 24,
        unitChars: 1200,
        budgetLimitChars: 28800,
        estimatedUnits: null,
        problem: null,
        degraded,
      },
    })
    const { container } = render(<WorkspaceComposer {...composerProps({ onRunAgent })} />)

    const hint = await screen.findByTestId('composer-budget-hint')
    expect(hint, label).toHaveAttribute('data-state', 'limit')
    expect(hint, label).toHaveAttribute('data-degraded', degraded)
    expect(hint).toHaveTextContent('本预设预算 24 轮 × 1200 字/单元 = 28800 字符')
    expect(hint).not.toHaveTextContent('预计 ')
    expect(screen.queryByTestId('composer-budget-problem')).toBeNull()
    expect(container.querySelector('.send-btn')).not.toBeDisabled()
  })

  test.each([
    ['malformed data:[]', { ok: true, data: [] }],
    ['ipc failure', { ok: false, error: { code: 'execution_failed', message: '估算失败' } }],
  ] as const)('估算失败（%s）：静默无提示、不崩、不阻断提交', async (_label, response) => {
    const onRunAgent = vi.fn()
    stub.responder = () => response
    const { container } = render(<WorkspaceComposer {...composerProps({ onRunAgent })} />)

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 280))
    })
    expect(screen.queryByTestId('composer-budget-hint')).toBeNull()
    const send = container.querySelector('.send-btn') as HTMLButtonElement
    expect(send).not.toBeDisabled()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onRunAgent).toHaveBeenCalledTimes(1)
  })

  test('无活动智能体时不请求、不渲染预算提示', async () => {
    stub.responder = () => ({ ok: true, data: BASE_ESTIMATE })
    render(<WorkspaceComposer {...composerProps({ activeAgentId: null, seatLocked: true })} />)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 280))
    })
    expect(stub.calls).toHaveLength(0)
    expect(screen.queryByTestId('composer-budget-hint')).toBeNull()
  })

  test('防抖与竞态：切输入后旧请求晚到不得覆盖新结果', async () => {
    const first = deferred<unknown>()
    const second = deferred<unknown>()
    let call = 0
    stub.responder = () => {
      call += 1
      return call === 1 ? first.promise : second.promise
    }
    const { rerender } = render(<WorkspaceComposer {...composerProps({ value: '第一版' })} />)
    await waitFor(() => expect(stub.calls).toHaveLength(1))
    expect(stub.calls[0]?.input).toEqual({ instruction: '第一版' })

    rerender(<WorkspaceComposer {...composerProps({ value: '第二版' })} />)
    await waitFor(() => expect(stub.calls).toHaveLength(2))
    expect(stub.calls[1]?.input).toEqual({ instruction: '第二版' })

    await act(async () => {
      second.resolve({ ok: true, data: { ...BASE_ESTIMATE, estimatedTotalChars: 222, estimatedUnits: 3 } })
    })
    await waitFor(() => {
      expect(screen.getByTestId('composer-budget-hint')).toHaveTextContent('222 字符')
    })
    await act(async () => {
      first.resolve({ ok: true, data: { ...BASE_ESTIMATE, estimatedTotalChars: 111, estimatedUnits: 2 } })
    })
    expect(screen.getByTestId('composer-budget-hint')).toHaveTextContent('222 字符')
    expect(screen.getByTestId('composer-budget-hint')).not.toHaveTextContent('111 字符')
  })
})
