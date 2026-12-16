// @vitest-environment jsdom
import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { projectSession } from '@soforge/harness-domain'
import type { AgentRunSnapshot } from '@desktop/shared/ipc'
import type { WorkspaceSessionDoc } from '@desktop/shared/workspace'
import { WorkspaceView } from '@/components/WorkspaceView'
import { agentCatalogStatusStore, agentCatalogStore, agentRunStore } from '@/services/agents'
import { writePromptOrganizeEnabled } from '@/services/agent-context-prefs'
import { authStore } from '@/services/auth'
import { engineStateStore } from '@/services/engine'
import { fallbackModelState } from '@/services/models'
import { prefsService, writeLastSession } from '@/services/prefs'
import { toastStore } from '@/services/toast'
import { agentGateSuggestionOf } from '@/workspace/agentCard'
import { resolveComposerDispatch, type ComposerDispatchPlan } from '@/workspace/composerOwnership'
import { PromptDraftStore } from '@/workspace/promptDraft'
import type { WorkspaceSessionStore } from '@/workspace/data/sessionStore'

/**
 * 1101a I-04：自由创作链建议卡回填与终态收敛（纯函数 + 真 WorkspaceView 挂载态）。
 * 本文件在 node project 下用 jsdom docblock + React.createElement 挂载；
 * 桥替身只补宿主能力，分发 / 收敛判定全部走渲染层真代码。
 */

const WS_ID = 'ws-user-1'
const USER_ID = 'user-1'
const AGENT_ID = 'agent-artist'
const RUN_ID = 'ar-1'
const PROMPT = '帮我画一张女剑士立绘'

const ARTIST = {
  presetId: AGENT_ID,
  name: '原画师',
  version: '1',
  capabilities: ['image'],
  available: true,
  // 行为修正批：可调集非空才是「预设智能体」，缺这一位进不了座位名单
  callablePresets: ['agent-character'],
  forms: ['create'],
  sessionShape: 'free-create',
  routingKeywords: { object: ['立绘'], context: [] },
}

const stub = {
  agentsRunCalls: [] as Array<Record<string, unknown>>,
  agentsRunConfirmCalls: [] as Array<{ agentRunId: string; decision: string }>,
  agentsRunCancelCalls: [] as string[],
  harnessInvokeCalls: [] as Array<Record<string, unknown>>,
  agentSnapshot: {
    agentRunId: RUN_ID,
    presetId: AGENT_ID,
    status: 'running',
    steps: [],
  } as unknown as AgentRunSnapshot,
}

function makeRecord() {
  const now = Date.now()
  return {
    id: WS_ID,
    remoteId: WS_ID,
    name: '工作区一',
    path: '/tmp/ws-1',
    icon: 'i-folder',
    color: '#38bdf8',
    pinned: false,
    archived: false,
    isDefault: true,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
    lastOpenedAt: now,
  }
}

const bridgeCache = new Map<string, unknown>()
const bridgeNamed = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => ({ ok: true, data: { agents: [ARTIST] } }),
    agentsRun: async (args: Record<string, unknown>) => {
      stub.agentsRunCalls.push(args)
      return { ok: true, data: stub.agentSnapshot }
    },
    agentsRunGet: async () => ({ ok: true, data: stub.agentSnapshot }),
    agentsRunConfirm: async (agentRunId: string, decision: string) => {
      stub.agentsRunConfirmCalls.push({ agentRunId, decision })
      return { ok: true, data: stub.agentSnapshot }
    },
    agentsRunCancel: async (agentRunId: string) => {
      stub.agentsRunCancelCalls.push(agentRunId)
      return {
        ok: true,
        data: { agentRunId, presetId: AGENT_ID, status: 'cancelled', steps: [] },
      }
    },
    harnessInvoke: async (args: Record<string, unknown>) => {
      stub.harnessInvokeCalls.push(args)
      return {
        ok: true,
        data: {
          runId: 'run-1',
          skillId: String(args.skillId ?? 't2i'),
          status: 'succeeded',
          progress: 100,
          step: 1,
          steps: 1,
          stage: 'generate',
          stageIndex: 0,
          promptId: 'prompt-1',
          images: [],
        },
      }
    },
    workspaceList: async () => ({ ok: true, data: [makeRecord()] }),
    workspaceEnsureDefault: async () => ({ ok: true, data: makeRecord() }),
    workspaceEnv: async () => ({ ok: true, data: { id: 'local', name: '本机', path: '/tmp/ws' } }),
    info: async () => ({ ok: true, data: { version: '0', platform: 'win32', isPackaged: false } }),
    modelsList: async () => ({ ok: true, data: fallbackModelState() }),
    sessionProjection: async () => ({ ok: true, data: projectSession([]) }),
    sessionPlanSet: async () => ({ ok: true, data: projectSession([]) }),
    engineProbe: async () => ({
      ok: true,
      data: {
        mode: 'attach',
        phase: 'online',
        endpoint: 'http://127.0.0.1:8188',
        owner: 'none',
        port: 8188,
        pid: null,
        startedAt: null,
        latencyMs: 1,
        message: '',
        logTail: '',
        updatedAt: Date.now(),
      },
    }),
    harnessSkills: async () => ({ ok: true, data: [] }),
    llmPromptOrganize: async () => ({
      ok: false,
      error: { code: 'not_configured', message: '未配置模型' },
    }),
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

Object.defineProperty(window, 'soforgeDesktop', { value: bridgeNamed, configurable: true })
;(Element.prototype as unknown as { scrollTo: () => void }).scrollTo = () => {}
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const STORE: WorkspaceSessionStore = {
  persistent: false,
  userId: USER_ID,
  list: async () => [] as WorkspaceSessionDoc[],
  listAll: async () => [] as WorkspaceSessionDoc[],
  put: async () => {},
  remove: async () => {},
  listWorkspaces: async () => [],
  putWorkspace: async () => {},
  close: () => {},
}

function mountView() {
  return render(
    React.createElement(WorkspaceView as React.ComponentType<Record<string, unknown>>, {
      store: STORE,
      userId: USER_ID,
      memberActive: true,
      onOpenSettings: vi.fn(),
      onLogout: vi.fn(),
      onTitle: vi.fn(),
      onStats: vi.fn(),
      onMembershipRequired: vi.fn(),
      onLoginRequired: vi.fn(),
      onSignIn: vi.fn(),
    }),
  )
}

function signIn() {
  authStore.set({ session: { user: { id: USER_ID, role: 'user' }, token: 't-1' } as never })
}

function pressEnter(box: Element) {
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
}

function resetStores() {
  cleanup()
  window.localStorage.clear()
  authStore.set({ session: null })
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  agentRunStore.set({ active: null, history: [], queue: [] })
  toastStore.set({ visible: false, message: '' })
  engineStateStore.set({
    state: 'idle',
    phase: 'idle',
    mode: 'attach',
    endpoint: 'http://127.0.0.1:8188',
    owner: 'none',
    pid: null,
    latencyMs: 0,
    checkedAt: 0,
    message: '',
    logTail: '',
  })
  prefsService.updatePlugins({ values: {} })
  writePromptOrganizeEnabled(true)
  writeLastSession(USER_ID, null)
  stub.agentsRunCalls = []
  stub.agentsRunConfirmCalls = []
  stub.agentsRunCancelCalls = []
  stub.harnessInvokeCalls = []
  stub.agentSnapshot = {
    agentRunId: RUN_ID,
    presetId: AGENT_ID,
    status: 'running',
    steps: [],
  } as unknown as AgentRunSnapshot
  bridgeCache.clear()
}

beforeEach(() => {
  resetStores()
})

afterEach(() => {
  resetStores()
})

/** 挂载 → 自动路由命中 free-create 智能体 → 提交 → 等待关联草稿进入 organizing */
async function submitFreeCreatePrompt(): Promise<HTMLTextAreaElement> {
  signIn()
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
  fireEvent.change(box, { target: { value: PROMPT } })
  pressEnter(box)
  await waitFor(() => expect(stub.agentsRunCalls).toHaveLength(1))
  await waitFor(() => expect(document.querySelector('.msg-draft.is-organizing')).toBeTruthy())
  return box
}

function snapshotOf(partial: Partial<AgentRunSnapshot>): AgentRunSnapshot {
  return {
    agentRunId: RUN_ID,
    presetId: AGENT_ID,
    status: 'running',
    steps: [],
    ...partial,
  } as AgentRunSnapshot
}

function cardButton(card: Element, label: string): HTMLButtonElement {
  const button = Array.from(card.querySelectorAll('button')).find((item) =>
    (item.textContent ?? '').includes(label),
  )
  expect(button, `草稿卡缺「${label}」按钮`).toBeTruthy()
  return button as HTMLButtonElement
}

describe('1101a I-04 agentGateSuggestionOf：gate 步建议卡规范化', () => {
  test('合法建议：trim 文本、七键意图过滤、details 透传、revisePrompt 保留', () => {
    const snapshot = snapshotOf({
      status: 'awaiting-confirmation',
      steps: [
        {
          key: 'analyze',
          kind: 'llm',
          title: '分析',
          status: 'succeeded',
        },
        {
          key: 'gate',
          kind: 'gate',
          title: '确认',
          status: 'awaiting-confirmation',
          output: {
            suggestion: {
              positive: '  银发女剑士，雪地，逆光  ',
              negative: '  模糊，水印  ',
              summary: '  已整理为画面描述  ',
              intent: {
                subject: ' 女剑士 ',
                scene: '雪地',
                appearance: '',
                bogus: '不应保留',
                style: 42,
              },
              details: { palette: '冷色' },
              revisePrompt: '可继续修改',
            },
          },
        },
      ],
    })
    const suggestion = agentGateSuggestionOf(snapshot)
    expect(suggestion).toEqual({
      positive: '银发女剑士，雪地，逆光',
      negative: '模糊，水印',
      summary: '已整理为画面描述',
      intent: { subject: '女剑士', scene: '雪地' },
      details: { palette: '冷色' },
      revisePrompt: '可继续修改',
    })
    expect(suggestion?.intent).not.toHaveProperty('bogus')
    expect(suggestion?.intent).not.toHaveProperty('style')
  })

  test('缺省字段：负向缺省空串、revisePrompt 空串、非对象 intent/details 丢弃；无 gate 或 gate 无 suggestion 得 null', () => {
    const minimal = snapshotOf({
      status: 'awaiting-confirmation',
      steps: [
        { key: 'gate', kind: 'gate', title: '确认', status: 'awaiting-confirmation', output: { suggestion: { positive: '甲', summary: '总结' } } },
      ],
    })
    expect(agentGateSuggestionOf(minimal)).toEqual({
      positive: '甲',
      negative: '',
      summary: '总结',
      revisePrompt: '',
    })

    const skipped = snapshotOf({
      status: 'awaiting-confirmation',
      steps: [
        { key: 'gate-0', kind: 'gate', title: '空门', status: 'awaiting-confirmation', output: {} },
        {
          key: 'gate-1',
          kind: 'gate',
          title: '确认',
          status: 'awaiting-confirmation',
          output: {
            suggestion: {
              positive: '乙',
              summary: '第二门',
              intent: ['subject'],
              details: '不是对象',
              revisePrompt: 99,
            },
          },
        },
      ],
    })
    expect(agentGateSuggestionOf(skipped)).toEqual({
      positive: '乙',
      negative: '',
      summary: '第二门',
      revisePrompt: '',
    })

    expect(agentGateSuggestionOf(snapshotOf({ steps: [] }))).toBeNull()
    expect(
      agentGateSuggestionOf(snapshotOf({ steps: [{ key: 's', kind: 'llm', title: 't', status: 'succeeded' }] })),
    ).toBeNull()
  })

  test('非法建议：非对象 / 数组 / 空正向 / 空总结一律 null', () => {
    const cases: unknown[] = ['bad', [], null, { positive: '甲', summary: '   ' }, { positive: '', summary: '总结' }]
    for (const suggestion of cases) {
      const snapshot = snapshotOf({
        status: 'awaiting-confirmation',
        steps: [
          {
            key: 'gate',
            kind: 'gate',
            title: '确认',
            status: 'awaiting-confirmation',
            output: { suggestion },
          },
        ],
      })
      expect(agentGateSuggestionOf(snapshot)).toBeNull()
    }
  })
})

describe('1101a I-04 PromptDraftStore：agentRunId 关联与反查', () => {
  const request = {
    mode: 't2i',
    prompt: PROMPT,
    count: 1,
    ratio: { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' },
    negative: '',
    seed: '',
    steps: '',
    cfg: '',
    invocation: 'local',
    endpoint: '',
  } as const
  const chain: ComposerDispatchPlan = resolveComposerDispatch({
    ownership: 'free',
    agentId: null,
    skillId: request.mode,
    confirmed: false,
  })

  test('begin 带运行号可反查；空 / 空白运行号不写入，未知运行号查不到', () => {
    const store = new PromptDraftStore()
    const linked = store.begin('s1', { ...request }, chain, RUN_ID)
    expect(linked.agentRunId).toBe(RUN_ID)
    expect(linked.status).toBe('organizing')
    expect(store.findByAgentRunId(RUN_ID)?.seq).toBe(linked.seq)
    expect(store.findByAgentRunId('ar-unknown')).toBeUndefined()

    const second = store.begin('s2', { ...request }, chain, '   ')
    expect(second.agentRunId).toBeUndefined()
    expect(store.findByAgentRunId('   ')).toBeUndefined()
    expect(store.findByAgentRunId(RUN_ID)?.sessionId).toBe('s1')

    const third = store.begin('s3', { ...request }, chain)
    expect(third.agentRunId).toBeUndefined()
  })

  test('1101a 返工：规则成型即清运行号，模型成型保留；detachAgentRun 只清运行号且校序号', () => {
    const store = new PromptDraftStore()
    const rule = store.begin('s-rule', { ...request }, chain, RUN_ID)
    expect(
      store.succeed('s-rule', rule.seq, {
        prompt: '规则正向',
        negative: '规则反向',
        summary: '规则总结',
        model: '',
        origin: 'rule',
      }),
    ).toBe(true)
    expect(store.get('s-rule')?.agentRunId).toBeUndefined()
    expect(store.findByAgentRunId(RUN_ID)).toBeUndefined()
    expect(store.get('s-rule')?.status).toBe('ready')
    expect(store.get('s-rule')?.prompt).toBe('规则正向')

    const llm = store.begin('s-llm', { ...request }, chain, 'ar-llm')
    expect(
      store.succeed('s-llm', llm.seq, {
        prompt: '模型正向',
        summary: '模型总结',
        model: 'fake-model',
        origin: 'llm',
      }),
    ).toBe(true)
    expect(store.get('s-llm')?.agentRunId).toBe('ar-llm')
    expect(store.findByAgentRunId('ar-llm')?.sessionId).toBe('s-llm')

    const detach = store.begin('s-detach', { ...request }, chain, 'ar-detach')
    expect(store.detachAgentRun('s-detach', detach.seq + 1)).toBe(false)
    expect(store.get('s-detach')?.agentRunId).toBe('ar-detach')
    expect(store.detachAgentRun('s-detach', detach.seq)).toBe(true)
    expect(store.get('s-detach')?.agentRunId).toBeUndefined()
    expect(store.get('s-detach')?.status).toBe('organizing')
    expect(store.detachAgentRun('s-detach', detach.seq)).toBe(false)
    expect(store.findByAgentRunId('ar-detach')).toBeUndefined()
  })
})

describe('1101a I-04 挂载态：运行快照四态收敛到关联草稿', () => {
  test('确认门建议卡（awaiting-confirmation + gate 步）：草稿转 ready，正向/合并反向/总结/意图回填，不出规则徽标', async () => {
    await submitFreeCreatePrompt()
    const gateStep = {
      key: 'gate',
      kind: 'gate',
      title: '确认',
      status: 'awaiting-confirmation',
      output: {
        suggestion: {
          positive: '建议正向：雪地女剑士',
          negative: '建议反向：模糊',
          summary: '建议总结句',
          intent: { subject: '女剑士', bogus: '不应出现' },
        },
      },
    }
    act(() => {
      agentRunStore.set({
        active: snapshotOf({ status: 'awaiting-confirmation', steps: [gateStep] }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    const card = document.querySelector('.msg-draft') as Element
    expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe('建议正向：雪地女剑士')
    expect(card.querySelector('[data-draft-negative]')?.textContent).toBe('建议反向：模糊')
    expect(card.querySelector('[data-draft-summary]')?.textContent).toBe('建议总结句')
    expect(card.querySelector('[data-draft-rule]')).toBeNull()
    expect(card.querySelector('.draft-model')).toBeNull()
    const intentRows = Array.from(card.querySelectorAll('.draft-intent-row'))
    expect(intentRows).toHaveLength(1)
    expect(intentRows[0]!.textContent).toContain('女剑士')
    expect(intentRows[0]!.textContent).not.toContain('不应出现')
    const buttons = Array.from(card.querySelectorAll('button')).map((item) => item.textContent ?? '')
    expect(buttons.some((text) => text.includes('引用'))).toBe(true)
    expect(buttons.some((text) => text.includes('重试整理'))).toBe(false)
  })

  test('failed 快照：规则整理降级（徽标 + 成因总结 + 重试整理），正向沿用原请求', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({
          status: 'failed',
          steps: [],
          error: { code: 'execution_failed', message: '模型超时' },
        }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    const card = document.querySelector('.msg-draft') as Element
    expect(card.className).toContain('is-degraded')
    expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
    expect(card.querySelector('[data-draft-summary]')?.textContent).toContain('模型整理未成功（模型超时）')
    expect(card.querySelector('[data-draft-prompt]')?.textContent).toContain(PROMPT)
    expect((card.querySelector('[data-draft-negative]')?.textContent ?? '').length).toBeGreaterThan(0)
    const buttons = Array.from(card.querySelectorAll('button')).map((item) => item.textContent ?? '')
    expect(buttons.some((text) => text.includes('重试整理'))).toBe(true)
  })

  test('cancelled 快照：关联草稿直接移除，不落规则卡', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({ status: 'cancelled', steps: [] }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft')).toBeNull())
    expect(document.querySelector('[data-draft-rule]')).toBeNull()
  })

  test('succeeded 快照无建议卡：按规则整理降级（徽标 + 重试整理）', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({ status: 'succeeded', steps: [] }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    const card = document.querySelector('.msg-draft') as Element
    expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
    expect(card.querySelector('[data-draft-summary]')?.textContent).toContain('模型整理未成功')
    expect(card.querySelector('[data-draft-summary]')?.textContent).toContain('已按规则整理')
    const buttons = Array.from(card.querySelectorAll('button')).map((item) => item.textContent ?? '')
    expect(buttons.some((text) => text.includes('重试整理'))).toBe(true)
  })
})

describe('1101a 返工：草稿确认按钮不再因失效 agentRunId 死路', () => {
  const gateStep = {
    key: 'gate',
    kind: 'gate',
    title: '确认',
    status: 'awaiting-confirmation',
    output: {
      suggestion: {
        positive: '建议正向：雪地女剑士',
        negative: '建议反向：模糊',
        summary: '建议总结句',
      },
    },
  }

  test('failed → 规则降级卡：点「开始生成」走直调生成，harnessInvoke 被调且 agentsRunConfirm 未被调', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({
          status: 'failed',
          steps: [],
          error: { code: 'execution_failed', message: '模型超时' },
        }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    const card = document.querySelector('.msg-draft') as Element
    expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
    fireEvent.click(cardButton(card, '开始生成'))
    await waitFor(() => expect(stub.harnessInvokeCalls).toHaveLength(1))
    expect(stub.agentsRunConfirmCalls).toHaveLength(0)
    expect(String(stub.harnessInvokeCalls[0]!.prompt)).toContain(PROMPT)
    await waitFor(() => expect(document.querySelector('.msg-draft')).toBeNull())
  })

  test('建议卡 ready 后关联运行外部取消：卡面保留但脱钩，点「开始生成」直调不调 agentsRunConfirm', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({ status: 'awaiting-confirmation', steps: [gateStep] }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    act(() => {
      agentRunStore.set({
        active: snapshotOf({ status: 'cancelled', steps: [] }),
        history: [],
        queue: [],
      })
    })
    await act(async () => {
      await Promise.resolve()
    })
    const card = document.querySelector('.msg-draft.is-ready') as Element
    expect(card).toBeTruthy()
    expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe('建议正向：雪地女剑士')
    expect(card.querySelector('[data-draft-negative]')?.textContent).toBe('建议反向：模糊')
    expect(card.querySelector('[data-draft-rule]')).toBeNull()
    fireEvent.click(cardButton(card, '开始生成'))
    await waitFor(() => expect(stub.harnessInvokeCalls).toHaveLength(1))
    expect(stub.agentsRunConfirmCalls).toHaveLength(0)
    expect(stub.harnessInvokeCalls[0]!.prompt).toBe('建议正向：雪地女剑士')
    expect(stub.harnessInvokeCalls[0]!.negativePrompt).toBe('建议反向：模糊')
    await waitFor(() => expect(document.querySelector('.msg-draft')).toBeNull())
  })

  test('规则降级卡点「重试整理」的新草稿不带 agentRunId：点「开始生成」仍走直调', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({
          status: 'failed',
          steps: [],
          error: { code: 'execution_failed', message: '模型超时' },
        }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    fireEvent.click(cardButton(document.querySelector('.msg-draft') as Element, '重试整理'))
    await waitFor(() => {
      const next = document.querySelector('.msg-draft.is-ready') as Element | null
      expect(next?.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
    })
    const next = document.querySelector('.msg-draft.is-ready') as Element
    fireEvent.click(cardButton(next, '开始生成'))
    await waitFor(() => expect(stub.harnessInvokeCalls).toHaveLength(1))
    expect(stub.agentsRunConfirmCalls).toHaveLength(0)
    await waitFor(() => expect(document.querySelector('.msg-draft')).toBeNull())
  })
})

describe('1101a AC-11：确认门运行卡的待确认/取消可见面（真实挂载）', () => {
  test('awaiting-confirmation 显示「待确认」与「取消运行」，取消后转「已取消」且建议卡保留可直调', async () => {
    await submitFreeCreatePrompt()
    act(() => {
      agentRunStore.set({
        active: snapshotOf({
          status: 'awaiting-confirmation',
          steps: [
            {
              key: 'gate',
              kind: 'gate',
              title: '确认',
              status: 'awaiting-confirmation',
              output: {
                suggestion: {
                  positive: '建议正向：雪地女剑士',
                  negative: '建议反向：模糊',
                  summary: '建议总结句',
                },
              },
            },
          ],
        }),
        history: [],
        queue: [],
      })
    })
    await waitFor(() =>
      expect(document.querySelector('.agent-card-status.is-awaiting-confirmation')).toBeTruthy(),
    )
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    expect(document.querySelector('.agent-card-status.is-awaiting-confirmation')?.textContent).toBe('待确认')
    const cancel = screen.getByRole('button', { name: '取消运行' })
    expect(cancel).toBeTruthy()
    fireEvent.click(cancel)
    await waitFor(() => expect(stub.agentsRunCancelCalls).toEqual([RUN_ID]))
    await waitFor(() =>
      expect(document.querySelector('.agent-card-status.is-cancelled')?.textContent).toBe('已取消'),
    )
    expect(screen.queryByRole('button', { name: '取消运行' })).toBeNull()
    const card = document.querySelector('.msg-draft.is-ready') as Element
    expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe('建议正向：雪地女剑士')
    expect(card.querySelector('[data-draft-rule]')).toBeNull()
    fireEvent.click(cardButton(card, '开始生成'))
    await waitFor(() => expect(stub.harnessInvokeCalls).toHaveLength(1))
    expect(stub.agentsRunConfirmCalls).toHaveLength(0)
  })
})
