import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import {
  agentCatalogStatusStore,
  agentCatalogStore,
  loadAgentCatalog,
} from '@/services/agents'
import { fallbackModelState } from '@/services/models'

/**
 * 1102 修正轮：目录水合必须跟随 `agentCatalogStatus`。
 *
 * 这里不 mock `@/services/agents`：`window.soforgeDesktop` 只补宿主面，`loadAgentCatalog` 的
 * `idle → loading → ready／error` 状态机、账号归属断言与 Composer 的提交／座位门禁全部走真代码。
 * 初挂载与账号切换复位（`agentCatalogStore=[]` + `agentCatalogStatusStore='idle'`）都必须在组件
 * 仍挂载时自动回到 `ready`；`error` 不自动重试，只有显式 `loadAgentCatalog()` 才能恢复。
 */

const stub = vi.hoisted(() => ({
  calls: 0,
  fail: false,
  descriptors: [] as unknown[],
}))

const CATALOG = [
  {
    presetId: 'agent-artist',
    name: '原画智能体',
    version: '1',
    capabilities: ['image.t2i'],
    available: true,
    // 行为修正批：可调集非空才是「预设智能体」，夹具行过这道门槛才落得了座
    callablePresets: ['agent-asset-probe'],
    routingKeywords: { object: ['立绘'], context: [] },
  },
]

const bridgeCache = new Map<string, unknown>()
const bridge = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => {
      stub.calls += 1
      if (stub.fail) {
        return { ok: false, error: { code: 'unknown', message: '目录服务不可用' } }
      }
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
    onSubmit: vi.fn(),
    activeAgentId: null,
    seatSource: 'auto' as const,
    seatLocked: false,
    onSeatPick: vi.fn(),
    agentMode: 'analyze' as const,
    onChapterImport: vi.fn(),
    chapterLoaded: false,
    onChapterClear: vi.fn(),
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

beforeEach(() => {
  stub.calls = 0
  stub.fail = false
  stub.descriptors = CATALOG
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
})

function seedReadyReset() {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
}

describe('1102 修正轮：目录 idle 自动水合与 error 不自动重试', () => {
  test('已就绪后组件仍挂载时复位 idle：自动重新水合回 ready，发送与座位恢复可用', async () => {
    const history: string[] = []
    const unsubscribe = agentCatalogStatusStore.subscribe(() => history.push(agentCatalogStatusStore.get()))
    const onSubmit = vi.fn()
    const onRunAgent = vi.fn()
    const initial = composerProps({ value: '画一张立绘', onSubmit, onRunAgent })
    const { container, rerender } = render(<WorkspaceComposer {...initial} />)

    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
    expect(stub.calls).toBe(1)
    expect(history).toEqual(['loading', 'ready'])
    expect(agentCatalogStore.get().map((item) => item.presetId)).toEqual(['agent-artist'])
    const send = container.querySelector('.send-btn') as HTMLButtonElement
    expect(send.disabled).toBe(false)
    expect(container.querySelector('[data-testid="agent-seat"] button')?.hasAttribute('disabled')).toBe(false)
    // 行为修正批翻正：到货后可选即可用，不再长出路由提示条（关键词腿退场，词条面见 locale-mode-terms.test.ts）
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(onRunAgent).toHaveBeenCalledTimes(1))
    expect(onSubmit).not.toHaveBeenCalled()
    onRunAgent.mockClear()

    // 模拟账号切换：onSessionChange 复位目录与状态，但 WorkspaceView/Composer 保持挂载
    act(() => seedReadyReset())
    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
    expect(stub.calls).toBe(2)
    expect(history).toEqual(['loading', 'ready', 'idle', 'loading', 'ready'])
    expect(agentCatalogStore.get().map((item) => item.presetId)).toEqual(['agent-artist'])
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(false)
    expect(container.querySelector('[data-testid="agent-seat"] button')?.hasAttribute('disabled')).toBe(false)
    // 行为修正批翻正：ready 只恢复「可选可发」，不再长出路由提示条（关键词腿整体退场）
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()

    // 仍可经键盘提交，且 loading/ready 态不会重复发起目录拉取
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(onRunAgent).toHaveBeenCalledTimes(1))
    expect(onSubmit).not.toHaveBeenCalled()
    await act(async () => {
      rerender(<WorkspaceComposer {...composerProps({ value: '画一张立绘', onSubmit, onRunAgent })} />)
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
    expect(stub.calls).toBe(2)
    expect(agentCatalogStatusStore.get()).toBe('ready')
    unsubscribe()
  })

  test('error 态保持禁用且不自动重试；显式 loadAgentCatalog() 重新水合后才恢复', async () => {
    stub.fail = true
    const history: string[] = []
    const unsubscribe = agentCatalogStatusStore.subscribe(() => history.push(agentCatalogStatusStore.get()))
    const onSubmit = vi.fn()
    const onRunAgent = vi.fn()
    const { container, rerender } = render(
      <WorkspaceComposer {...composerProps({ value: '画一张立绘', onSubmit, onRunAgent })} />,
    )

    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('error'))
    expect(stub.calls).toBe(1)
    expect(history).toEqual(['loading', 'error'])
    const send = container.querySelector('.send-btn') as HTMLButtonElement
    expect(send.disabled).toBe(true)
    expect(container.querySelector('[data-testid="agent-seat"] button')?.hasAttribute('disabled')).toBe(true)
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onRunAgent).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()

    // 重渲染与等待都不得触发自动重试（不会死循环）
    await act(async () => {
      rerender(
        <WorkspaceComposer
          {...composerProps({ value: '画一张立绘（重渲染）', onSubmit, onRunAgent })}
        />,
      )
      await new Promise((resolve) => setTimeout(resolve, 40))
    })
    expect(stub.calls).toBe(1)
    expect(agentCatalogStatusStore.get()).toBe('error')
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(true)

    // 显式重新水合：宿主恢复后走真实 loadAgentCatalog 回到 ready
    stub.fail = false
    await act(async () => {
      await loadAgentCatalog()
    })
    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
    expect(stub.calls).toBe(2)
    expect(history).toEqual(['loading', 'error', 'loading', 'ready'])
    expect(agentCatalogStore.get().map((item) => item.presetId)).toEqual(['agent-artist'])
    expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(false)
    expect(container.querySelector('[data-testid="agent-seat"] button')?.hasAttribute('disabled')).toBe(false)
    // 行为修正批翻正：ready 只恢复「可选可发」，不再长出路由提示条（关键词腿整体退场）
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
    expect(stub.calls).toBe(2)
    unsubscribe()
  })
})
