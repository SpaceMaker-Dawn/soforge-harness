// @vitest-environment jsdom
import * as React from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { projectSession } from '@soforge/harness-domain'
import { WorkspaceView } from '@/components/WorkspaceView'
import { agentCatalogStatusStore, agentCatalogStore, agentRunStore } from '@/services/agents'
import { writeAgentContext } from '@/services/agent-context-prefs'
import { authStore } from '@/services/auth'
import { fallbackModelState } from '@/services/models'
import { prefsService, readLastSession, writeLastSession } from '@/services/prefs'
import { engineStateStore } from '@/services/engine'
import { toastStore } from '@/services/toast'
import { writePromptOrganizeEnabled } from '@/services/agent-context-prefs'
import { armPassThrough, clearAllPassThrough, passThroughArmed } from '@/workspace/passThrough'
import { clearAllUsage, sessionContextUsage } from '@/workspace/contextUsage'
import type { WorkspaceSessionStore } from '@/workspace/data/sessionStore'
import type { WorkspaceSessionDoc } from '@desktop/shared/workspace'

/**
 * 2026-12-14 AC-07 返工：直通路径不得写 AI 用量；`recordAiUsage` 按透传包裹真实现，
 * 判据落在调用点、不改变用量存储行为。
 */
const usageProbe = vi.hoisted(() => ({ calls: [] as string[] }))
vi.mock('@/workspace/contextUsage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/workspace/contextUsage')>()
  return {
    ...actual,
    recordAiUsage: (...args: Parameters<typeof actual.recordAiUsage>) => {
      usageProbe.calls.push(args[0])
      return actual.recordAiUsage(...args)
    },
  }
})

/**
 * 2026-12-14 AC-07 返工的原判据「直通布防时不得落进智能体空值分支」原本 spy
 * `composerModeEmptyError` 取数。1114 D-01 该函数随形态轴整体退场——`vi.mock('@/workspace/composerMode')`
 * 对不存在的模块只是静默登记，探针从此恒 0 命中（典型死探针），故撤掉替身，改按**可见文案**分流两条腿：
 * 智能体分支的空值文案是 `agents.error.needInstruction`，直调链的空值文案是 `workspace.draft.emptyBlocked`
 * 一族；「命中直调文案」＋「不得命中智能体文案」两枚断言合起来复现同一条判定，且换原语后仍可证伪。
 */
const AGENT_EMPTY_COPY = '请填写创作指令或章节文本'
const DIRECT_EMPTY_COPY = '提示词为空，无法开始生成'

/**
 * 1101a I-05：直通发送的挂载态判据（真 WorkspaceView + 桥替身）。
 * 本文件在 node project 下用 jsdom docblock + React.createElement 挂载，
 * 桥只补宿主能力，判定路径全部走渲染层真代码。
 */

const WS_ID = 'ws-user-1'
const USER_ID = 'user-1'
const AGENT_ID = 'agent-character'

const stub = {
  docs: [] as unknown[],
  agents: [] as unknown[],
  enginePhase: 'online',
  probeCalls: 0,
  holdProbe: false,
  probeReleases: [] as Array<() => void>,
  agentsRunCalls: [] as Array<Record<string, unknown>>,
  harnessCalls: [] as Array<Record<string, unknown>>,
  organizeInputs: [] as Array<Record<string, unknown>>,
}

function onlineStatus() {
  return {
    mode: 'attach',
    phase: stub.enginePhase,
    endpoint: 'http://127.0.0.1:8188',
    owner: 'none',
    port: 8188,
    pid: null,
    startedAt: null,
    latencyMs: 1,
    message: '',
    logTail: '',
    updatedAt: Date.now(),
  }
}

const bridgeCache = new Map<string, unknown>()
const bridgeNamed = new Proxy<Record<string, unknown>>(
  {
    agentsList: async () => ({ ok: true, data: { agents: stub.agents } }),
    agentsRun: async (args: Record<string, unknown>) => {
      stub.agentsRunCalls.push(args)
      return {
        ok: true,
        data: { agentRunId: 'ar-1', presetId: AGENT_ID, status: 'running', steps: [] },
      }
    },
    workspaceList: async () => ({ ok: true, data: [makeRecord()] }),
    workspaceEnsureDefault: async () => ({ ok: true, data: makeRecord() }),
    workspaceEnv: async () => ({ ok: true, data: { id: 'local', name: '本机', path: '/tmp/ws' } }),
    info: async () => ({ ok: true, data: { version: '0', platform: 'win32', isPackaged: false } }),
    modelsList: async () => ({ ok: true, data: fallbackModelState() }),
    sessionProjection: async () => ({ ok: true, data: projectSession([]) }),
    sessionPlanSet: async () => ({ ok: true, data: projectSession([]) }),
    llmPromptOrganize: async (input: Record<string, unknown>) => {
      stub.organizeInputs.push(input)
      return {
        ok: true,
        data: { prompt: '整理后正向', negative: '整理后反向', summary: '整理总结', model: 'fake-model' },
      }
    },
    engineProbe: async () => {
      stub.probeCalls += 1
      if (stub.holdProbe) {
        await new Promise<void>((resolve) => {
          stub.probeReleases.push(resolve)
        })
      }
      return { ok: true, data: onlineStatus() }
    },
    harnessInvoke: async (args: Record<string, unknown>) => {
      stub.harnessCalls.push(args)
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
    harnessSkills: async () => ({ ok: true, data: [] }),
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

function makeArchivedSessionDoc() {
  const now = Date.now()
  return {
    schemaVersion: 1,
    id: 'sess-quote',
    userId: USER_ID,
    workspaceId: WS_ID,
    skill: 'archive',
    title: '直通会话',
    cover: null,
    imageCount: 0,
    messages: [{ kind: 'user', id: 'msg-user-old', text: '旧会话', time: '20:00' }],
    createdAt: now,
    updatedAt: now,
    revision: 1,
    deletedAt: null,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
  }
}

function makeEmptySessionDoc() {
  const now = Date.now()
  return {
    schemaVersion: 1,
    id: 'sess-seat',
    userId: USER_ID,
    workspaceId: WS_ID,
    skill: 't2i',
    title: '空会话',
    cover: null,
    imageCount: 0,
    messages: [],
    createdAt: now,
    updatedAt: now,
    revision: 1,
    deletedAt: null,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
  }
}

const STORE: WorkspaceSessionStore = {
  persistent: false,
  userId: USER_ID,
  list: async () => stub.docs as WorkspaceSessionDoc[],
  listAll: async () => [] as WorkspaceSessionDoc[],
  put: async () => {},
  remove: async () => {},
  listWorkspaces: async () => [],
  putWorkspace: async () => {},
  close: () => {},
}

function viewProps(overrides: Record<string, unknown> = {}) {
  return {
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
    ...overrides,
  }
}

function mountView() {
  return render(
    React.createElement(WorkspaceView as React.ComponentType<Record<string, unknown>>, viewProps()),
  )
}

function signIn() {
  authStore.set({ session: { user: { id: USER_ID, role: 'user' }, token: 't-1' } as never })
}

function pressEnter(box: Element) {
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
}

const userBubbles = () => Array.from(document.querySelectorAll('.msg-user .msg-bubble p'))
const lastUserText = () => userBubbles().at(-1)?.textContent ?? ''

async function mountWithComposer(): Promise<{ box: HTMLTextAreaElement; view: ReturnType<typeof mountView> }> {
  signIn()
  const view = mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
  return { box, view }
}

async function submitAndQuote(source: string) {
  writePromptOrganizeEnabled(false)
  const { box, view } = await mountWithComposer()
  fireEvent.change(box, { target: { value: source } })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  const positive = card.querySelector('[data-draft-prompt]')?.textContent ?? ''
  const negative = card.querySelector('[data-draft-negative]')?.textContent ?? ''
  const quote = Array.from(card.querySelectorAll('button')).find((item) =>
    (item.textContent ?? '').includes('引用'),
  ) as HTMLButtonElement
  expect(quote, '确认卡缺「引用」按钮').toBeTruthy()
  fireEvent.click(quote)
  await waitFor(() => expect(box.value).toContain('正向：'))
  await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy())
  return { box, positive, negative, quoteText: box.value, view }
}

function resetStores() {
  cleanup()
  window.localStorage.clear()
  clearAllPassThrough()
  clearAllUsage()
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
  stub.docs = []
  stub.agents = []
  stub.enginePhase = 'online'
  stub.probeCalls = 0
  stub.holdProbe = false
  stub.probeReleases = []
  stub.agentsRunCalls = []
  stub.harnessCalls = []
  stub.organizeInputs = []
  usageProbe.calls = []
  bridgeCache.clear()
}

beforeEach(() => {
  resetStores()
})

afterEach(() => {
  resetStores()
})

describe('1101a I-05：直通发送（挂载态）', () => {
  test('引用 → 发送：只有正向进 startGeneration，反向拆出；用户气泡保留两行原文；槽被消费', async () => {
    const { box, positive, negative } = await submitAndQuote('庭院逆光下的银发少女')
    expect(positive.length).toBeGreaterThan(0)
    // 引擎仍为 idle：直通发送前探活一次并置在线，再以 probed=true 跳过重复探活/提示
    const toastHistory: string[] = []
    const unsubscribe = toastStore.subscribe(() => {
      const message = toastStore.get().message
      if (message) toastHistory.push(message)
    })
    const rawQuoted = box.value
    pressEnter(box)
    await waitFor(() => expect(stub.harnessCalls).toHaveLength(1))
    const args = stub.harnessCalls[0]!
    expect(args.prompt).toBe(positive)
    expect(String(args.prompt)).not.toContain('正向：')
    expect(String(args.prompt)).not.toContain('反向：')
    if (negative.trim()) expect(args.negativePrompt).toBe(negative)
    // 用户气泡用请求原文（两行带标签），不是拆后的正向
    await waitFor(() => expect(userBubbles().length).toBe(2))
    expect(lastUserText()).toBe(rawQuoted)
    expect(lastUserText()).toContain('正向：')
    expect(lastUserText()).toContain('\n\n反向：')
    // 槽已消费：直通标识消失，发送后输入框清空
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    expect(box.value).toBe('')
    expect(stub.organizeInputs).toHaveLength(0)
    // AC-07：直通发送不写 AI 用量、不落规则卡、不起智能体运行
    const sessionId = readLastSession(USER_ID)!
    expect(usageProbe.calls, '直通发送不得调 recordAiUsage').toHaveLength(0)
    expect(sessionContextUsage(sessionId, null).usedTokens).toBe(0)
    expect(stub.agentsRunCalls, '直通发送不得起智能体运行').toHaveLength(0)
    expect(document.querySelector('.agent-card')).toBeNull()
    expect(document.querySelector('.msg-draft')).toBeNull()
    expect(document.querySelector('[data-draft-rule]')).toBeNull()
    unsubscribe()
    void toastHistory
  })

  test('离线（探活失败）：不消费槽、不清输入框、不调 harnessInvoke，保留直通标识', async () => {
    const { box } = await submitAndQuote('雨夜街角的少年')
    const rawQuoted = box.value
    stub.enginePhase = 'offline'
    pressEnter(box)
    await waitFor(() => expect(stub.probeCalls).toBeGreaterThan(0))
    await waitFor(() => expect(engineStateStore.get().state).toBe('offline'))
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(stub.harnessCalls).toHaveLength(0)
    expect(box.value).toBe(rawQuoted)
    expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy()
    expect(userBubbles().length).toBe(1)
  })

  test('空正向：toast 空值拦截，不调 harnessInvoke，槽保留、输入框保留', async () => {
    const { box } = await submitAndQuote('雪地里的红围巾少年')
    fireEvent.change(box, { target: { value: '反向：模糊，多余肢体' } })
    pressEnter(box)
    await waitFor(() => expect(toastStore.get().message).toContain(DIRECT_EMPTY_COPY))
    expect(stub.harnessCalls).toHaveLength(0)
    expect(box.value).toBe('反向：模糊，多余肢体')
    expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy()
    // 1114 D-01：原「不调 composerModeEmptyError」改判为可见文案分流——不得落到智能体分支的空值提示
    expect(toastStore.get().message).not.toContain(AGENT_EMPTY_COPY)
    expect(usageProbe.calls).toHaveLength(0)
    expect(stub.agentsRunCalls).toHaveLength(0)
    expect(document.querySelector('.msg-draft')).toBeNull()
  })

  test('同类标签重复：提示且只取第一次出现的段作为正向', async () => {
    const { box } = await submitAndQuote('灯火通明的夜市')
    const toastHistory: string[] = []
    const unsubscribe = toastStore.subscribe(() => {
      const message = toastStore.get().message
      if (message) toastHistory.push(message)
    })
    fireEvent.change(box, { target: { value: '正向：甲猫\n正向：乙狗\n反向：模糊' } })
    pressEnter(box)
    await waitFor(() => expect(stub.harnessCalls).toHaveLength(1))
    expect(stub.harnessCalls[0]!.prompt).toBe('甲猫')
    expect(stub.harnessCalls[0]!.negativePrompt).toBe('模糊')
    await waitFor(() =>
      expect(toastHistory.some((message) => message.includes('同段标签出现多次，只取第一次出现的段'))).toBe(true),
    )
    unsubscribe()
  })

  test('链闸失败：消费槽 → toast chainBlocked → 回 beginPromptDraft（仅正向，带反向合并）并只把正向送进整理', async () => {
    stub.docs = [makeArchivedSessionDoc()]
    stub.agents = [
      {
        presetId: AGENT_ID,
        name: '角色设计',
        version: '1',
        capabilities: ['image'],
        available: true,
        sessionShape: 'free-create',
      },
    ]
    // 1114 D-01：`mode` 位随形态轴退场——写侧只落 `{presetId, source}`（多传键会被丢弃，见 agent-context-prefs 用例）
    writeAgentContext('sess-quote', { presetId: AGENT_ID, source: 'manual' })
    writeLastSession(USER_ID, 'sess-quote')
    engineStateStore.set({ ...engineStateStore.get(), state: 'online', phase: 'online' })
    signIn()
    mountView()
    const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
    await waitFor(() => expect(userBubbles().length).toBe(1))
    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
    const toastHistory: string[] = []
    const unsubscribe = toastStore.subscribe(() => {
      const message = toastStore.get().message
      if (message) toastHistory.push(message)
    })
    const { armPassThrough } = await import('@/workspace/passThrough')
    React.act(() => armPassThrough('sess-quote', '兜底反向'))
    // 填框内容非空且与当前值不同：handlePromptChange 只在清空时失效直通槽
    fireEvent.change(box, { target: { value: '正向：正面内容\n\n反向：细节反向' } })
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy())
    pressEnter(box)
    await waitFor(() => expect(stub.organizeInputs).toHaveLength(1))
    const input = stub.organizeInputs[0]!
    expect(input.text).toBe('正面内容')
    expect(String(input.text)).not.toContain('正向：')
    expect(String(input.text)).not.toContain('反向：')
    expect(input.negative).toBe('细节反向')
    expect(stub.harnessCalls).toHaveLength(0)
    await waitFor(() =>
      expect(toastHistory.some((message) => message.includes('生成链路已变化，请重新提交'))).toBe(true),
    )
    // 槽已在过链前消费
    expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull()
    // 用户气泡是新追加的那条：只含正向
    await waitFor(() => expect(userBubbles().length).toBe(2))
    expect(lastUserText()).toBe('正面内容')
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    unsubscribe()
  })
})

async function releaseHeldProbes() {
  await act(async () => {
    for (const release of stub.probeReleases.splice(0)) release()
    await Promise.resolve()
  })
  await new Promise((resolve) => setTimeout(resolve, 40))
}

describe('1101a 返工：直通发送探活挂起期间槽/会话失效', () => {
  test('探活期间清空输入令直通槽失效 → 探活返回后不调 harnessInvoke、不起生成', async () => {
    const { box } = await submitAndQuote('雪地里的红围巾少年')
    const sessionId = readLastSession(USER_ID)!
    expect(passThroughArmed(sessionId)).toBe(true)
    stub.holdProbe = true
    pressEnter(box)
    await waitFor(() => expect(stub.probeReleases).toHaveLength(1))
    fireEvent.change(box, { target: { value: '' } })
    await waitFor(() => expect(passThroughArmed(sessionId)).toBe(false))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    await releaseHeldProbes()
    expect(stub.harnessCalls).toHaveLength(0)
    expect(stub.agentsRunCalls).toHaveLength(0)
    expect(document.querySelector('.agent-card')).toBeNull()
    expect(document.querySelector('.msg-draft')).toBeNull()
    expect(userBubbles().length).toBe(1)
    expect(box.value).toBe('')
  })

  test('探活期间切会话 → 探活返回后不调 harnessInvoke、不起生成', async () => {
    stub.docs = [makeArchivedSessionDoc()]
    const { box } = await submitAndQuote('雨夜街角的少年')
    const sessionId = readLastSession(USER_ID)!
    expect(sessionId).not.toBe('sess-quote')
    expect(passThroughArmed(sessionId)).toBe(true)
    stub.holdProbe = true
    pressEnter(box)
    await waitFor(() => expect(stub.probeReleases).toHaveLength(1))
    const otherRow = Array.from(document.querySelectorAll<HTMLButtonElement>('.ws-session')).find((item) =>
      (item.textContent ?? '').includes('直通会话'),
    )
    expect(otherRow, '侧栏缺另一会话行').toBeTruthy()
    fireEvent.click(otherRow!)
    await waitFor(() => expect(readLastSession(USER_ID)).toBe('sess-quote'))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    expect(passThroughArmed(sessionId)).toBe(false)
    await releaseHeldProbes()
    expect(stub.harnessCalls).toHaveLength(0)
    expect(stub.agentsRunCalls).toHaveLength(0)
    expect(document.querySelector('.agent-card')).toBeNull()
  })
})

describe('1101a AC-07：直通槽五类失效', () => {
  test('输入清空：直通槽失效且 chip 消失；再发非空文本走普通草稿、不调 harnessInvoke', async () => {
    const { box } = await submitAndQuote('雪地里的红围巾少年')
    const sessionId = readLastSession(USER_ID)!
    expect(passThroughArmed(sessionId)).toBe(true)
    fireEvent.change(box, { target: { value: '' } })
    await waitFor(() => expect(passThroughArmed(sessionId)).toBe(false))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    fireEvent.change(box, { target: { value: '重新写的正向' } })
    pressEnter(box)
    await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(stub.harnessCalls).toHaveLength(0)
    expect(stub.agentsRunCalls).toHaveLength(0)
  })

  test('切会话：离开原会话即失效直通槽与 chip', async () => {
    stub.docs = [makeArchivedSessionDoc()]
    const { box } = await submitAndQuote('雨夜街角的少年')
    const sessionId = readLastSession(USER_ID)!
    expect(passThroughArmed(sessionId)).toBe(true)
    const otherRow = Array.from(document.querySelectorAll<HTMLButtonElement>('.ws-session')).find((item) =>
      (item.textContent ?? '').includes('直通会话'),
    )
    expect(otherRow).toBeTruthy()
    fireEvent.click(otherRow!)
    await waitFor(() => expect(readLastSession(USER_ID)).toBe('sess-quote'))
    await waitFor(() => expect(passThroughArmed(sessionId)).toBe(false))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    expect(box).toBeTruthy()
  })

  test('切座位：座位下拉改选另一枚预设即失效直通槽与 chip', async () => {
    // 行为修正批（用户 2026-12-16 拍板）：座位下拉只剩启用中的预设，「直接生成」项随直调座位退场，
    // 本判据改由「换成另一枚预设」触发同一条 `pickSeat → invalidatePassThrough` 链路。
    stub.agents = [
      {
        presetId: AGENT_ID,
        name: '角色设计',
        version: '1',
        capabilities: ['image'],
        available: true,
        sessionShape: 'free-create',
      },
      {
        presetId: 'agent-ecommerce',
        name: '电商主图',
        version: '1',
        capabilities: ['image'],
        available: true,
        sessionShape: 'free-create',
      },
    ]
    stub.docs = [makeEmptySessionDoc()]
    writeLastSession(USER_ID, 'sess-seat')
    signIn()
    mountView()
    const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))
    await waitFor(() => expect(document.querySelector('.ws-session-row.is-active')).toBeTruthy())
    await waitFor(() => expect(screen.queryByTestId('agent-seat')).toBeTruthy())
    expect(screen.queryByTestId('agent-seat-locked')).toBeNull()
    act(() => armPassThrough('sess-seat', '兜底反向'))
    fireEvent.change(box, { target: { value: '正向：座位切换测试' } })
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy())
    const trigger = document.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement
    expect(trigger).toBeTruthy()
    fireEvent.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const options = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    const other = options.find((item) => !(item.textContent ?? '').includes('角色设计'))
    expect(other, '座位下拉缺另一枚预设').toBeTruthy()
    fireEvent.click(other!)
    await waitFor(() => expect(passThroughArmed('sess-seat')).toBe(false))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
  })

  /**
   * 1114 D-01：原「切形态：「+」菜单切换会话态即失效直通槽与 chip」（取数是
   * `menu.querySelectorAll('[data-composer-mode]')` 行集 + 挑一枚 `aria-current !== 'true'` 点下去）随形态轴
   * 退场——注册表与那些行都不再渲染，没有可点的第二档。同一条「本轮正文被换掉即作废直通槽」的判定
   * 改由仍在场的「导入章节文本」触发：`WorkspaceView.tsx` 的 `importChapter` 与 `selectAgent` 共用
   * `invalidatePassThrough` 这枚失效点，菜单项与隐藏 file input 都是真渲染层代码，不经替身。
   */
  test('导入章节文本：正文被替换即失效直通槽与 chip', async () => {
    const { box } = await submitAndQuote('灯火通明的夜市')
    const sessionId = readLastSession(USER_ID)!
    expect(passThroughArmed(sessionId)).toBe(true)
    expect(box.value.length).toBeGreaterThan(0)
    fireEvent.click(document.querySelector('.composer-add') as HTMLElement)
    await screen.findByRole('menu')
    const row = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) =>
      (el.textContent ?? '').includes('导入章节'),
    )
    expect(row, '「+」菜单里没有导入章节项').toBeTruthy()
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input, '导入章节项后面没有隐藏的文件位').toBeTruthy()
    const chapter = '第一章 暮色下的废弃工厂'
    const file = new File([chapter], 'chapter.txt', { type: 'text/plain' })
    // jsdom 25 没有 `File.prototype.text`（Chromium 宿主有），只补这一枚宿主能力，读取仍是组件自己发起的
    Object.defineProperty(file, 'text', { value: async () => chapter, configurable: true })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    await act(async () => {
      fireEvent.change(input)
    })
    await waitFor(() => expect(box.value).toBe(chapter))
    await waitFor(() => expect(passThroughArmed(sessionId)).toBe(false))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
  })

  test('登出/换账号：storeSignature 变化复位工作区，直通槽与 chip 失效', async () => {
    const { view } = await submitAndQuote('庭院逆光下的银发少女')
    const sessionId = readLastSession(USER_ID)!
    expect(passThroughArmed(sessionId)).toBe(true)
    const OTHER_STORE: WorkspaceSessionStore = {
      persistent: false,
      userId: 'user-2',
      list: async () => [] as WorkspaceSessionDoc[],
      listAll: async () => [] as WorkspaceSessionDoc[],
      put: async () => {},
      remove: async () => {},
      listWorkspaces: async () => [],
      putWorkspace: async () => {},
      close: () => {},
    }
    view.rerender(
      React.createElement(
        WorkspaceView as React.ComponentType<Record<string, unknown>>,
        viewProps({ store: OTHER_STORE, userId: 'user-2' }),
      ),
    )
    await waitFor(() => expect(passThroughArmed(sessionId)).toBe(false))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    act(() => armPassThrough(sessionId, '兜底反向'))
    expect(passThroughArmed(sessionId)).toBe(true)
    view.rerender(
      React.createElement(
        WorkspaceView as React.ComponentType<Record<string, unknown>>,
        viewProps({ store: null, userId: '' }),
      ),
    )
    await waitFor(() => expect(passThroughArmed(sessionId)).toBe(false))
  })
})

describe('1101a AC-07：空正向直通（智能体在座）不入智能体空值分支', () => {
  test('负向-only 与空白输入均不入智能体分支、不落智能体空值提示、不起生成', async () => {
    stub.docs = [makeArchivedSessionDoc()]
    stub.agents = [
      {
        presetId: AGENT_ID,
        name: '角色设计',
        version: '1',
        capabilities: ['image'],
        available: true,
        sessionShape: 'free-create',
      },
    ]
    // 1114 D-01：`mode` 位随形态轴退场——写侧只落 `{presetId, source}`（多传键会被丢弃，见 agent-context-prefs 用例）
    writeAgentContext('sess-quote', { presetId: AGENT_ID, source: 'manual' })
    writeLastSession(USER_ID, 'sess-quote')
    signIn()
    mountView()
    const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
    await waitFor(() => expect(userBubbles().length).toBe(1))
    await waitFor(() => expect(agentCatalogStatusStore.get()).toBe('ready'))

    act(() => armPassThrough('sess-quote', '兜底反向'))
    fireEvent.change(box, { target: { value: '反向：模糊，多余肢体' } })
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy())
    pressEnter(box)
    await waitFor(() => expect(toastStore.get().message).toContain(DIRECT_EMPTY_COPY))
    // 1114 D-01：分流断言（智能体分支的空值提示不得出现）
    expect(toastStore.get().message).not.toContain(AGENT_EMPTY_COPY)
    expect(usageProbe.calls).toHaveLength(0)
    expect(stub.harnessCalls).toHaveLength(0)
    expect(stub.agentsRunCalls).toHaveLength(0)
    expect(document.querySelector('.msg-draft')).toBeNull()
    expect(document.querySelector('.agent-card')).toBeNull()
    expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy()

    // 空白输入后手工布防：守卫必须绕过智能体空值分支（1114 D-01 起以文案分流，智能体分支的空值提示不得出现）
    fireEvent.change(box, { target: { value: '   ' } })
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeNull())
    act(() => armPassThrough('sess-quote', '兜底反向'))
    await waitFor(() => expect(document.querySelector('[data-testid="pass-through-chip"]')).toBeTruthy())
    pressEnter(box)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(toastStore.get().message).not.toContain(AGENT_EMPTY_COPY)
    expect(stub.agentsRunCalls).toHaveLength(0)
    expect(stub.harnessCalls).toHaveLength(0)
    expect(toastStore.get().visible).toBe(true)
  })
})

/**
 * 1116 装配锁：`sessionContextUsage` 的第三枚入参（会话正文）必须在 `WorkspaceView` 的调用点真的挂上。
 * 只测 `contextUsage.ts` 自身会令「写了但没挂上」全绿通过（AGENTS.md 的透传红线：包装器/透传类改动
 * 须回查唯一生产调用点并配装配锁）。本组判据一律走真挂载后的**可见读数** `.composer-context__usage b`，
 * 并以「空会话 + 空输入」那条作对照臂——读数抬起来必须是因为线程里真有正文，而不是凭空给一个百分比。
 */
function makeThreadDoc(id: string, answerText: string) {
  const now = Date.now()
  return {
    schemaVersion: 1,
    id,
    userId: USER_ID,
    workspaceId: WS_ID,
    skill: 'archive',
    title: '用量会话',
    cover: null,
    imageCount: 0,
    messages: [
      { kind: 'user', id: `${id}-u1`, text: '按前面的设定续写第一章', time: '20:00' },
      {
        kind: 'agent',
        id: `${id}-a1`,
        time: '20:01',
        agentRunId: `run-${id}`,
        presetId: 'agent-novelist',
        agentName: '小说创作',
        input: '按前面的设定续写第一章',
        status: 'completed',
        steps: [
          { key: 'llm-1', kind: 'llm', title: '思考', status: 'succeeded', turnIndex: 1, text: answerText },
        ],
        images: [],
      },
    ],
    createdAt: now,
    updatedAt: now,
    revision: 1,
    deletedAt: null,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
  }
}

function batteryPercent(): number {
  const raw = document.querySelector('.composer-context__usage b')?.textContent ?? ''
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) ? value : -1
}

describe('1116：会话正文占用进电池条（真挂载的装配锁）', () => {
  // CJK 逐字折 token：9000 字 ⇒ 约 9000 tokens，÷ 缺省 65536 窗口 ≈ 14%
  const chapterBody = '月色把城墙的砖缝填成一条亮线，风从垛口灌进来。'.repeat(225)

  test('结算正文与用户消息共同计入：读数离开 0% 且提示语标注估算', async () => {
    stub.docs = [makeThreadDoc('sess-usage', chapterBody)]
    writeLastSession(USER_ID, 'sess-usage')
    signIn()
    mountView()
    await screen.findByRole('textbox')
    await waitFor(() => expect(userBubbles().length).toBe(1))

    const percent = batteryPercent()
    expect(percent, '线程里有近 9000 字正文，电池条仍停在 0% = 第三枚入参没挂上').toBeGreaterThan(0)
    expect(percent).toBeLessThanOrEqual(30)
    const title = document.querySelector('.composer-context__usage')?.getAttribute('title') ?? ''
    expect(title).toContain('本会话已用约')
    expect(title).toContain(`${percent}%`)
  })

  test('待发消息同样计入：同一会话输入长文本让读数上升', async () => {
    stub.docs = [makeThreadDoc('sess-usage-draft', '夜色里的古城墙。'.repeat(60))]
    writeLastSession(USER_ID, 'sess-usage-draft')
    const { box } = await mountWithComposer()
    await waitFor(() => expect(userBubbles().length).toBe(1))
    const before = batteryPercent()

    fireEvent.change(box, { target: { value: chapterBody } })
    await waitFor(() => expect(batteryPercent()).toBeGreaterThan(before))
  })

  test('对照臂：空会话且输入框为空时读数恒 0%（不凭空抬占用）', async () => {
    stub.docs = [makeEmptySessionDoc()]
    writeLastSession(USER_ID, 'sess-seat')
    signIn()
    mountView()
    await screen.findByRole('textbox')
    expect(batteryPercent()).toBe(0)
    expect(document.querySelector('.context-battery i')?.getAttribute('style') ?? '').toContain('width: 0%')
  })
})
