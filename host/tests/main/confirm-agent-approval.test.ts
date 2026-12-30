import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ConfirmOutcome, ConfirmReply, ConfirmationRequest } from '@soforge/harness-core'
import { IPC } from '@soforge/harness-protocol'

/**
 * 1097 第 8 轮 V5-04：智能体链的工具审批改投应用内 `ToolApprovalDialog`（宿主半段）。
 *
 * 钉住三件事：
 * ① `client === 'agent'` 与 `desktop` 同走 `requestDesktopApproval`，**不再落 OS 原生模态**
 *    （`dialog.showMessageBox` 零调用）——原生框把父窗 disable、无人应答即整条运行挂死；
 * ② 无人应答一律落闭集内的 `unavailable` / `cancelled`，既不静默放行也不永久悬挂：
 *    应用内等待表有界（`APPROVAL_WAIT_MS`）、原生兑底有界（`NATIVE_CONFIRM_DEADLINE_MS`）；
 * ③ 原生框文案不再直出发起方枚值与提示词全文（截图会入证，正文与凭据形状不得进框）。
 *
 * 断言一律写「全路径 + 符号名」：`host/src/main/bindings/confirm-native.ts` 的
 * `createNativeConfirmBinding` / `withinNativeConfirmDeadline`，与
 * `host/src/main/bindings/ipc/tool-ipc.ts` 的 `createToolApprovalBridge`。
 */
const fake = vi.hoisted(() => {
  const state: { windows: unknown[] } = { windows: [] }
  return {
    state,
    send: vi.fn(),
    on: vi.fn(),
    removeListener: vi.fn(),
    showMessageBox: vi.fn(),
  }
})

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => fake.state.windows },
  dialog: { showMessageBox: fake.showMessageBox },
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createNativeConfirmBinding, NATIVE_CONFIRM_DEADLINE_MS } from '@host/main/bindings/confirm-native'
import { setConfirmPrefs } from '@host/main/confirm-prefs'
import { APPROVAL_WAIT_MS, createToolApprovalBridge, registerToolIpc } from '@host/main/bindings/ipc/tool-ipc'
import type { IpcHandle } from '@host/main/bindings/ipc/transport'

const CLOSED_SET: readonly ConfirmOutcome[] = ['allowed-once', 'allowed-session', 'rejected', 'cancelled', 'unavailable']
const LONG_PROMPT = 'a red dragon '.repeat(40)

function request(overrides: Partial<ConfirmationRequest> = {}): ConfirmationRequest {
  return {
    requestId: 'approval-agent',
    toolId: 'image.t2i',
    client: 'agent',
    skillId: 't2i',
    skillName: '文生图',
    reason: 'policy.ask',
    prompt: LONG_PROMPT,
    count: 1,
    ratio: '1:1',
    seed: '1',
    steps: 20,
    cfg: '7',
    ...overrides,
  }
}

function fakeWindow() {
  return {
    isDestroyed: () => false,
    // 主窗可见性三判据（N1 的分支条件）：本文件的窗口一律按「前台」建模，唤回用例在 tool-approval-ipc.test.ts
    isVisible: () => true,
    isMinimized: () => false,
    isFocused: () => true,
    webContents: { isDestroyed: () => false, send: fake.send },
    once: fake.on,
    removeListener: fake.removeListener,
  }
}

/** 原生框的调用参数（`confirmHarnessInvocation` 组好的 `options`） */
function boxOptions(): { title: string; message: string; detail: string } {
  return fake.showMessageBox.mock.calls[0][1] as { title: string; message: string; detail: string }
}

beforeEach(() => {
  fake.state.windows = [fakeWindow()]
  fake.send.mockClear()
  fake.on.mockClear()
  fake.removeListener.mockClear()
  fake.showMessageBox.mockReset()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('1097 V5-04 审批载体改造（confirm-native 路由 + 有界兑底）', () => {
  it('createNativeConfirmBinding：agent 与 desktop 同走应用内应答面，原生框零调用', async () => {
    const bridge = vi.fn(async () => 'allowed-session' as ConfirmOutcome)
    const confirm = createNativeConfirmBinding({ requestDesktopApproval: bridge })
    await expect(confirm(request())).resolves.toBe('allowed-session')
    expect(bridge).toHaveBeenCalledTimes(1)
    expect(fake.showMessageBox).not.toHaveBeenCalled()
    await expect(confirm(request({ client: 'desktop', requestId: 'approval-desktop' }))).resolves.toBe('allowed-session')
    expect(fake.showMessageBox).not.toHaveBeenCalled()
  })

  it('应用内面缺失或无应答：原样落 unavailable，既不补开原生框也不静默放行', async () => {
    const withoutBridge = createNativeConfirmBinding({})
    await expect(withoutBridge(request())).resolves.toBe('unavailable')
    expect(fake.showMessageBox).not.toHaveBeenCalled()

    const silent = vi.fn(async () => 'unavailable' as ConfirmOutcome)
    const confirm = createNativeConfirmBinding({ requestDesktopApproval: silent })
    await expect(confirm(request({ requestId: 'approval-silent' }))).resolves.toBe('unavailable')
    expect(fake.showMessageBox).not.toHaveBeenCalled()
  })

  it('agent 走应用内仍不抬审批结果闭集：五值原样透传', async () => {
    for (const outcome of CLOSED_SET) {
      const confirm = createNativeConfirmBinding({ requestDesktopApproval: vi.fn(async () => outcome) })
      await expect(confirm(request({ requestId: `approval-${outcome}` }))).resolves.toBe(outcome)
    }
    expect(fake.showMessageBox).not.toHaveBeenCalled()
  })

  it('createNativeConfirmBinding：结构化回复对象原样透传（desktop/agent 两分支，不拆回字符串）', async () => {
    const reply = { outcome: 'unavailable' as const, reason: 'timeout' }
    const bridge = vi.fn(async () => reply)
    const confirm = createNativeConfirmBinding({ requestDesktopApproval: bridge })
    await expect(confirm(request({ requestId: 'approval-agent-structured' }))).resolves.toBe(reply)
    await expect(confirm(request({ client: 'desktop', requestId: 'approval-desktop-structured' }))).resolves.toBe(reply)
    expect(bridge).toHaveBeenCalledTimes(2)
    expect(fake.showMessageBox).not.toHaveBeenCalled()
  })

  it('非应用内来源仍落原生框，但 withinNativeConfirmDeadline 到点按 unavailable + timeout 结算（有界，不悬挂）', async () => {
    // 1097 第 14 轮：预算改由 `externalConfirmWait` 偏好决定（默认 `5m`）。本例刻意选 `2m` 档，
    // 与同文件的 `NATIVE_CONFIRM_DEADLINE_MS` 常量对齐，证明「到点结算」这条收口仍按当前档位走。
    setConfirmPrefs({ externalConfirmWait: '2m' })
    fake.showMessageBox.mockReturnValue(new Promise<never>(() => {}))
    const permission = vi.fn()
    const confirm = createNativeConfirmBinding({ onPermissionRequest: permission })
    const pending = confirm(request({ client: 'legacy-mcp-client', requestId: 'approval-mcp' }))
    let settled: ConfirmReply | 'pending' = 'pending'
    void pending.then((reply) => {
      settled = reply
    })
    await vi.advanceTimersByTimeAsync(NATIVE_CONFIRM_DEADLINE_MS - 1000)
    expect(settled).toBe('pending')
    expect(permission).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)
    await expect(pending).resolves.toEqual({ outcome: 'unavailable', reason: 'timeout' })
  })

  it('原生框文案只给技能名与关键入参：发起方枚值与提示词全文不整段进框', async () => {
    fake.showMessageBox.mockResolvedValue({ response: 0 } as never)
    const confirm = createNativeConfirmBinding({})
    await expect(confirm(request({ client: 'legacy-mcp-client', requestId: 'approval-mcp-copy' }))).resolves.toBe('allowed-once')
    const options = boxOptions()
    expect(options.message).not.toContain('legacy-mcp-client')
    expect(options.message).not.toContain('agent')
    expect(options.message).toContain('文生图')
    expect(options.detail).not.toContain(LONG_PROMPT)
    expect(options.detail).toContain('a red dragon')
    expect(options.detail.length).toBeLessThan(LONG_PROMPT.length + 120)
  })

  it('原生框抛错按 cancelled 结算（不产生放行）', async () => {
    fake.showMessageBox.mockRejectedValue(new Error('window destroyed'))
    const confirm = createNativeConfirmBinding({})
    await expect(confirm(request({ client: 'modern-mcp-client', requestId: 'approval-mcp-throw' }))).resolves.toBe('cancelled')
  })

  it('createToolApprovalBridge：渲染层不应答到 APPROVAL_WAIT_MS 按 unavailable + timeout 收口，且 requestId 不再可消费', async () => {
    const map = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerToolIpc(((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
      map.set(channel, fn)
    }) as IpcHandle)
    const decide = map.get(IPC.toolApprovalDecide)!
    const bridge = createToolApprovalBridge()
    const pending = bridge(request({ client: 'agent', requestId: 'approval-timeout' }))
    expect(fake.send).toHaveBeenCalledWith(IPC.toolApprovalEvent, expect.objectContaining({
      requestId: 'approval-timeout',
      toolId: 'image.t2i',
    }))
    let settled: ConfirmReply | 'pending' = 'pending'
    void pending.then((reply) => {
      settled = reply
    })
    await vi.advanceTimersByTimeAsync(APPROVAL_WAIT_MS - 1000)
    expect(settled).toBe('pending')
    await vi.advanceTimersByTimeAsync(1000)
    await expect(pending).resolves.toEqual({ outcome: 'unavailable', reason: 'timeout' })
    expect(decide({} as never, 'approval-timeout', 'allow-once')).toBe(false)
  })

  it('createToolApprovalBridge({ timeoutMs })：按注入等待上限到点结算结构化 timeout（1233ms 挂起、+1ms 收口）', async () => {
    const map = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerToolIpc(((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
      map.set(channel, fn)
    }) as IpcHandle)
    const decide = map.get(IPC.toolApprovalDecide)!
    const bridge = createToolApprovalBridge({ timeoutMs: 1234 })
    const pending = bridge(request({ requestId: 'approval-custom-timeout' }))
    let settled: ConfirmReply | 'pending' = 'pending'
    void pending.then((reply) => {
      settled = reply
    })
    await vi.advanceTimersByTimeAsync(1233)
    expect(settled).toBe('pending')
    await vi.advanceTimersByTimeAsync(1)
    await expect(pending).resolves.toEqual({ outcome: 'unavailable', reason: 'timeout' })
    expect(decide({} as never, 'approval-custom-timeout', 'allow-once')).toBe(false)
  })

  it('createToolApprovalBridge：非法 timeoutMs（0/负数/NaN/Infinity）回落默认 APPROVAL_WAIT_MS', async () => {
    for (const [index, invalid] of [0, -5, Number.NaN, Number.POSITIVE_INFINITY].entries()) {
      const bridge = createToolApprovalBridge({ timeoutMs: invalid })
      const pending = bridge(request({ requestId: `approval-bad-timeout-${index}` }))
      let settled: ConfirmReply | 'pending' = 'pending'
      void pending.then((reply) => {
        settled = reply
      })
      await vi.advanceTimersByTimeAsync(APPROVAL_WAIT_MS - 1000)
      expect(settled, String(invalid)).toBe('pending')
      await vi.advanceTimersByTimeAsync(1000)
      await expect(pending).resolves.toEqual({ outcome: 'unavailable', reason: 'timeout' })
    }
  })

  it('createToolApprovalBridge：审批载荷仅在存在时携带 riskTier / sessionGrantAllowed', async () => {
    const map = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerToolIpc(((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
      map.set(channel, fn)
    }) as IpcHandle)
    const decide = map.get(IPC.toolApprovalDecide)!
    const bridge = createToolApprovalBridge()

    const sendPending = bridge(request({
      requestId: 'approval-payload-send',
      riskTier: 'send',
      sessionGrantAllowed: false,
    }))
    const sendPayload = fake.send.mock.calls[0][1] as Record<string, unknown>
    expect(Object.keys(sendPayload).sort()).toEqual([
      'reason',
      'requestId',
      'riskTier',
      'sessionGrantAllowed',
      'toolId',
      'toolName',
    ])
    expect(sendPayload.riskTier).toBe('send')
    expect(sendPayload.sessionGrantAllowed).toBe(false)
    expect(decide({} as never, 'approval-payload-send', 'allow-once')).toBe(true)
    await expect(sendPending).resolves.toBe('allowed-once')

    fake.send.mockClear()
    const plainPending = bridge(request({ requestId: 'approval-payload-plain' }))
    const plainPayload = fake.send.mock.calls[0][1] as Record<string, unknown>
    expect(Object.keys(plainPayload).sort()).toEqual(['reason', 'requestId', 'toolId', 'toolName'])
    expect('riskTier' in plainPayload).toBe(false)
    expect('sessionGrantAllowed' in plainPayload).toBe(false)
    expect(decide({} as never, 'approval-payload-plain', 'allow-once')).toBe(true)
    await expect(plainPending).resolves.toBe('allowed-once')

    fake.send.mockClear()
    const sessionOnlyPending = bridge(request({
      requestId: 'approval-payload-session',
      sessionGrantAllowed: true,
    }))
    const sessionOnlyPayload = fake.send.mock.calls[0][1] as Record<string, unknown>
    expect(Object.keys(sessionOnlyPayload).sort()).toEqual([
      'reason',
      'requestId',
      'sessionGrantAllowed',
      'toolId',
      'toolName',
    ])
    expect(sessionOnlyPayload.sessionGrantAllowed).toBe(true)
    expect('riskTier' in sessionOnlyPayload).toBe(false)
    expect(decide({} as never, 'approval-payload-session', 'allow-once')).toBe(true)
    await expect(sessionOnlyPending).resolves.toBe('allowed-once')
  })

  it('createToolApprovalBridge：主窗或 webContents 已销毁按 unavailable 收口，不推事件也不悬挂', async () => {
    const bridge = createToolApprovalBridge()
    fake.state.windows = [{ ...fakeWindow(), isDestroyed: () => true }]
    await expect(bridge(request({ requestId: 'approval-window-destroyed' }))).resolves.toBe('unavailable')
    expect(fake.send).not.toHaveBeenCalled()

    fake.send.mockClear()
    fake.state.windows = [{
      ...fakeWindow(),
      webContents: { isDestroyed: () => true, send: fake.send },
    }]
    await expect(bridge(request({ requestId: 'approval-webcontents-destroyed' }))).resolves.toBe('unavailable')
    expect(fake.send).not.toHaveBeenCalled()
  })
})
