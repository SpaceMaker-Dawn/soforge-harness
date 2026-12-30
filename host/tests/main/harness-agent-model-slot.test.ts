import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { AgentError } from '@soforge/harness-agent'
import { createAgentGateway, createAgentHostPlugins } from '@host/main/harness-agent-host'

/**
 * 1093 I-06：模型槽位与宿主生效链的宿主面证据。
 *
 * 档位轴退场后执行面不再按「档位 + 预设」解析槽位（`resolveLlmSlot` 已删除）：
 * 自主循环默认不传 `options`，模型走宿主既有生效链（`user.active → config.fallback → none`）；
 * 宿主保留 `resolveSlotModel` 作为显式槽位调用的解析位——只把引用名翻成生效模型名，
 * 不内联端点与密钥（D-06），未知槽位就地失败、绝不静默换模型。
 */

interface HostHarness {
  runs: {
    submit(params: { presetId: string; input: Record<string, unknown> }, client: string): { agentRunId: string }
  }
  complete: ReturnType<typeof vi.fn>
}

function mountHost(llmModel: string | undefined): HostHarness {
  let runs: HostHarness['runs'] | undefined
  const complete = vi.fn(async () => ({ text: '{"calls":[]}' }))
  const context = {
    harness: { invokeSkill: vi.fn() },
    // LlmService 的生效模型名（宿主侧唯一读法），fake 只给这两枚补全成员
    llm: {
      complete,
      /**
       * 1114 D-06：宿主的会话补全统一走流式腿，替身缺这枚成员会把用例变成 TypeError 而非可见断言。
       * 转调 `complete` 并整段回一次增量＝「上游忽略 stream」的形制（`harness-llm/openai.ts` 的兜底路径），
       * 也让既有的 `complete.mock.calls` 入参断言继续成立。
       */
      completeStreaming: async (
        request: unknown,
        onDelta: (delta: { channel: string; text: string }) => void,
      ) => {
        const result = await complete(request as never)
        onDelta({ channel: 'content', text: result.text })
        return result
      },
      ...(llmModel === undefined ? {} : { model: llmModel }),
    },
    auth: { currentUserId: () => 'user-1' },
    audit: { write: vi.fn() },
    // 本文件不证会话腿：`llmForRun` 只在 options.sessionId 非空时取它，而这里的运行入参没有会话标识。
    // 显式给位（undefined）是为了让下面的声明名守卫真的覆盖到 `models` 这一项。
    models: undefined,
    // 1127（1119 B1）：agent-runtime inject 声明了 packages，attach/reconcileAll 在 apply 内调用。
    packages: { attach: () => () => {}, reconcileAll: () => [] },
    // 1127（1119 B2-T1）：提交面迁 `ctx.runs`（调度器）；`agents` 只剩目录。
    provide(name: string, value: HostHarness['runs']) {
      if (name === 'runs') runs = value
    },
    on() {},
    effect: (fn: () => () => void) => {
      fn()
    },
    get() {
      return undefined
    },
  }
  const plugins = createAgentHostPlugins({
    db: { listAgentSettings: vi.fn(() => []) } as never,
    license: { requireAccess: () => {} },
    broadcastStep: vi.fn(),
  })
  /**
   * 不等价声明（POOL-1 的成因就在这里）：替身 ctx 是一个普通对象，cordis 的「未声明 inject 即不注入」
   * 守卫不参与，所以本文件全绿 **不证** 装配可用。两条补强：
   * 1) 插件声明的每个注入名必须在替身上下文里有对应键（漏给位即红，防「加了注入却没人发现」）；
   * 2) 显式锁 `agent-runtime` 声明了 `models`（会话腿的装配前提）。
   * 真内核证据在 `host/tests/main/harness-plugin-cascade.test.ts`（`agent-runtime` 纳入 CASCADE_IDS，
   * 断言 state==ACTIVE 且 `context.models` 就是网关 provide 的那一枚）与仓根 `npm run smoke:desktop`。
   */
  const declared = (plugins['agent-runtime']!.component.inject ?? []) as string[]
  expect(declared, 'agent-runtime 必须声明注入 models（会话腿装配前提）').toContain('models')
  for (const name of declared) {
    expect(Object.keys(context), `替身上下文缺注入名 ${name}，请显式给位（值可为 undefined）`).toContain(name)
  }
  plugins['agent-runtime']!.component.apply(context as never)
  plugins['agent-artist']!.component.apply(context as never)
  return { runs: runs!, complete }
}

const settle = async (harness: HostHarness): Promise<void> => {
  for (let i = 0; i < 40; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10))
    if (harness.complete.mock.calls.length > 0) return
  }
}

function gatewayOf(llmModel: string | undefined) {
  const complete = vi.fn(async () => ({ text: 'ok' }))
  const gateway = createAgentGateway(
    { invokeSkill: vi.fn() } as never,
    {
      complete,
      // 1114 D-06：与 `mountHost` 同一形制——流式腿转调整段补全并回一次增量
      completeStreaming: async (
        request: unknown,
        onDelta: (delta: { channel: string; text: string }) => void,
      ) => {
        const result = await complete(request as never)
        onDelta({ channel: 'content', text: result.text })
        return result
      },
      ...(llmModel === undefined ? {} : { model: llmModel }),
    } as never,
    { currentUserId: () => 'user-1' } as never,
    { write: vi.fn() },
    {
      db: {} as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
    },
  )
  return { gateway, complete }
}

const MESSAGES = [{ role: 'user' as const, content: '你好' }]

describe('1093 I-06：自主循环默认不注入槽位，模型走宿主生效链', () => {
  it('内置智能体的 LLM 调用不写 model 覆盖位（即使宿主有生效模型名）', async () => {
    const harness = mountHost('active-connection-model')
    harness.runs.submit({ presetId: 'agent-artist', input: { mode: 'create', instruction: '赛博少女' } }, 'desktop')
    await settle(harness)
    expect(harness.complete).toHaveBeenCalled()
    const args = harness.complete.mock.calls[0]![0] as Record<string, unknown>
    expect('model' in args).toBe(false)
    expect(Array.isArray(args.messages)).toBe(true)
  })

  it('宿主没有生效模型名时同样不写 model 覆盖位', async () => {
    const harness = mountHost(undefined)
    harness.runs.submit({ presetId: 'agent-artist', input: { mode: 'create', instruction: '赛博少女' } }, 'desktop')
    await settle(harness)
    expect(harness.complete).toHaveBeenCalled()
    expect('model' in (harness.complete.mock.calls[0]![0] as Record<string, unknown>)).toBe(false)
  })
})

describe('1093 I-06：显式槽位调用仍按引用名解析（不出现第二份档位词表）', () => {
  it('user.active 翻成宿主当前生效模型名', async () => {
    const { gateway, complete } = gatewayOf('active-connection-model')
    await gateway.completeText(MESSAGES, new AbortController().signal, { slot: 'user.active' })
    expect(complete.mock.calls[0]![0]).toMatchObject({ model: 'active-connection-model' })
  })

  it('不传槽位不写 model；未知槽位就地失败，不静默换模型', async () => {
    const first = gatewayOf('active-connection-model')
    await first.gateway.completeText(MESSAGES, new AbortController().signal)
    expect('model' in (first.complete.mock.calls[0]![0] as Record<string, unknown>)).toBe(false)

    const second = gatewayOf('active-connection-model')
    await expect(
      second.gateway.completeText(MESSAGES, new AbortController().signal, { slot: 'config.fallback' }),
    ).rejects.toSatisfy(
      (error: unknown) => error instanceof AgentError && error.code === 'service_unavailable',
    )
    expect(second.complete).not.toHaveBeenCalled()
  })
})
