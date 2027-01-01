import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

/**
 * 1114 I-07：宿主这一侧的增量腿装配锁。
 *
 * 包内用例（`packages/harness-agent/test/loop.test.ts`，1131 R-06：free-create 链的替身件已删）只证「链会把
 * 增量交给执行器注入的 `emitToken`」；从 `AgentGateway.completeText` 到 `LlmService.completeStreaming`
 * 再到 `agentTokenEvent` 这一段全在宿主里，漏挂时渲染层只是看不到打字机效果、不会有任何断言变红
 * （1097 第 18b/20 轮那类「写了但没挂上」）。本文件按**真成员**挂替身：`LlmService` 的补全是
 * `complete`／`completeStreaming`，没有 `completeText` 这一枚，挂错名字就是死探针。
 */

const probe = vi.hoisted(() => ({
  sent: [] as Array<{ channel: string; payload: unknown }>,
  windows: [] as Array<{ id: string; destroyed: boolean }>,
}))

vi.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: () =>
      probe.windows.map((win) => ({
        isDestroyed: () => win.destroyed,
        webContents: {
          send: (channel: string, payload: unknown) => void probe.sent.push({ channel, payload }),
        },
      })),
  },
}))

import { createAgentGateway } from '@host/main/harness-agent-host'
import { broadcastAgentToken } from '@host/main/bindings/agent-broadcast'
import { AgentError } from '@soforge/harness-agent'
import { IPC } from '@desktop/shared/ipc'

const USER = 'user-1'
const MESSAGES = [{ role: 'user' as const, content: '你好' }]

function makeGateway(llm: Record<string, unknown>) {
  const broadcastStep = vi.fn()
  const broadcastToken = vi.fn()
  const audit = vi.fn()
  const gateway = createAgentGateway(
    { invokeSkill: vi.fn() } as never,
    llm as never,
    { currentUserId: () => USER } as never,
    { write: audit },
    {
      db: { projectSession: () => ({ plan: { known: false } }) } as never,
      license: { requireAccess: () => ({ userId: USER }) },
      broadcastStep,
      broadcastToken,
    },
  )
  return { audit, broadcastStep, broadcastToken, gateway }
}

describe('1114 I-07：网关补全走流式腿', () => {
  it('completeText 把 LlmService 的两道增量原样转交回调，且整段 complete 一次都不调用', async () => {
    const complete = vi.fn()
    const completeStreaming = vi.fn(async (
      _request: unknown,
      onDelta: (delta: { channel: string; text: string }) => void,
    ) => {
      onDelta({ channel: 'reasoning', text: '先想' })
      onDelta({ channel: 'content', text: '再答' })
      return { text: '再答', model: 'test-model', reasoning: '先想' }
    })
    const { gateway } = makeGateway({ configured: true, model: 'test-model', complete, completeStreaming })
    const deltas: Array<{ channel: string; text: string }> = []

    const result = await gateway.completeText(MESSAGES, new AbortController().signal, {
      onDelta: (delta) => void deltas.push(delta),
    })

    expect(deltas, '宿主没把补全增量接到回调上（推送腿在宿主这一处断）').toEqual([
      { channel: 'reasoning', text: '先想' },
      { channel: 'content', text: '再答' },
    ])
    expect(completeStreaming).toHaveBeenCalledTimes(1)
    expect(complete, '1114 D-06：会话面统一走流式腿，不得回落整段 complete').not.toHaveBeenCalled()
    // 结算读数只透出这三枚字段；推理原文经结算步入执行面（D-05），不经推送腿
    expect(result).toEqual({ text: '再答', reasoning: '先想' })
  })

  it('不带 onDelta 时同样起流式腿且不报错；上游缺推理／残缺字段时结算读数不出键', async () => {
    const completeStreaming = vi.fn(async () => ({ text: 'ok', model: 'test-model' }))
    const { gateway } = makeGateway({ configured: true, model: 'test-model', completeStreaming })

    await expect(gateway.completeText(MESSAGES, new AbortController().signal)).resolves.toEqual({ text: 'ok' })
    const withEmptyReasoning = makeGateway({
      configured: true,
      model: 'test-model',
      completeStreaming: async () => ({ text: 'ok', model: 'test-model', reasoning: '' }),
    })
    const settled = await withEmptyReasoning.gateway.completeText(MESSAGES, new AbortController().signal)
    expect('reasoning' in settled, '空串推理不得写成键，否则界面长出空白思考区').toBe(false)
  })

  it('流未收满时 incomplete 按布尔真值透出，且不带其他多余键', async () => {
    const { gateway } = makeGateway({
      configured: true,
      model: 'test-model',
      completeStreaming: async () => ({ text: '半截', model: 'test-model', reasoning: '想到一半', incomplete: true }),
    })
    await expect(gateway.completeText(MESSAGES, new AbortController().signal)).resolves.toEqual({
      text: '半截',
      reasoning: '想到一半',
      incomplete: true,
    })
  })

  it('上游抛 not_configured 仍按既有闭集归一，流式腿不改变错误分类', async () => {
    const { gateway } = makeGateway({
      configured: true,
      model: 'test-model',
      completeStreaming: async () => {
        throw Object.assign(new Error('未配置'), { code: 'not_configured' })
      },
    })
    await expect(gateway.completeText(MESSAGES, new AbortController().signal)).rejects.toSatisfy(
      (error: unknown) => error instanceof AgentError && error.code === 'service_unavailable',
    )
  })
})

describe('1114 I-07：增量广播是纯呈现腿', () => {
  it('gateway.onToken 把载荷扁平交给 deps.broadcastToken，不触达步骤广播与审计', () => {
    const { audit, broadcastStep, broadcastToken, gateway } = makeGateway({ completeStreaming: vi.fn() })

    gateway.onToken('run-1', { stepId: 'turn-1', channel: 'content', text: '银发' })

    expect(broadcastToken).toHaveBeenCalledTimes(1)
    expect(broadcastToken.mock.calls[0]![0]).toEqual({
      agentRunId: 'run-1',
      stepId: 'turn-1',
      channel: 'content',
      text: '银发',
    })
    expect(broadcastStep, '增量不得伪装成步骤事件').not.toHaveBeenCalled()
    expect(audit, '逐帧审计会把一次回复摊成 N 条审计行').not.toHaveBeenCalled()
  })

  it('宿主 onToken 实现体不落库（D-04：只推送、绝不进 persistStep）', () => {
    const source = readFileSync(new URL('../../src/main/harness-agent-host.ts', import.meta.url), 'utf8')
    // 本文件是 CRLF：按 '\n' 切会留下行尾 '\r'，逐行等值比较会静默失配，故一并吃掉回车
    const lines = source.split(/\r?\n/)
    const at = lines.findIndex((entry) => entry.trim().startsWith('onToken(agentRunId'))
    expect(at, '网关成员 onToken 的实现体不在宿主源码里').toBeGreaterThan(-1)
    const impl = `${lines[at]}\n${lines[at + 1]}`
    expect(impl).not.toContain('persist')
    expect(impl).toContain('deps.broadcastToken')
  })

  it('broadcastAgentToken 经 agentTokenEvent 推给存活窗口，已销毁窗口跳过', () => {
    probe.sent.length = 0
    probe.windows = [{ id: 'live', destroyed: false }, { id: 'dead', destroyed: true }]

    broadcastAgentToken({ agentRunId: 'run-1', stepId: 'turn-1', channel: 'reasoning', text: '先想' })

    expect(probe.sent).toHaveLength(1)
    expect(probe.sent[0]!.channel).toBe('agents:token-event')
    expect(probe.sent[0]!.channel).toBe(IPC.agentTokenEvent)
    expect(probe.sent[0]!.payload).toEqual({
      agentRunId: 'run-1',
      stepId: 'turn-1',
      channel: 'reasoning',
      text: '先想',
    })
    probe.windows = []
  })

  it('通道名三点一致：协议声明 → 宿主发送 → 预加载订阅（漏一处渲染层就永远收不到增量）', () => {
    // IPC 表的唯一定义源在 harness-protocol，`packages/harness-ui/shared/ipc.ts` 只是整表 re-export，
    // 去桌面兼容文件里找键字面会得到一枚恒假断言。
    const protocolSource = readFileSync(
      new URL('../../../packages/harness-protocol/src/desktop-ipc.ts', import.meta.url),
      'utf8',
    )
    const preloadSource = readFileSync(
      new URL('../../../apps/desktop/src/preload/index.ts', import.meta.url),
      'utf8',
    )
    expect(protocolSource).toContain("agentTokenEvent: 'agents:token-event'")
    expect(preloadSource).toContain('ipcRenderer.on(IPC.agentTokenEvent, handler)')
    expect(preloadSource).toContain('onAgentTokenEvent: (listener)')
  })
})
