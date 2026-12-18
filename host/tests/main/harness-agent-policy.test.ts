import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createAgentHostPlugins } from '@host/main/harness-agent-host'

describe('智能体宿主策略', () => {
  it('工作台许可校验失败时在创建运行前拒绝，不调用 LLM 或技能', async () => {
    const invokeSkill = vi.fn()
    /**
     * 1114 D-06：`LlmService` 的补全成员是 `complete` 与 `completeStreaming`，**没有** `completeText`
     * （那是网关那一侧的名字）。旧夹具把 spy 挂在 `llm.completeText` 上＝死探针：
     * 无论宿主改不改调用腿，这枚断言都不会红。两枚真成员各挂一个 spy 才覆盖到本批评的这条轴。
     */
    const complete = vi.fn()
    const completeStreaming = vi.fn()
    let executor: { list(): { agents: Array<{ presetId: string }> } } | undefined
    let runs: { submit(params: unknown, client: string, policy?: unknown): unknown } | undefined
    const context = {
      harness: { invokeSkill },
      llm: { complete, completeStreaming },
      auth: { currentUserId: () => 'user-1' },
      audit: { write: vi.fn() },
      // 1127（1119 B1）：agent-runtime inject 声明了 packages；本文件不证目录包面，给空实现。
      packages: { attach: () => () => {}, reconcileAll: () => [] },
      // 1127（1119 B2-T1）：两缝按 name 分别记录——`agents` 是 runner（目录），`runs` 是调度器（提交）。
      provide(name: string, value: never) {
        if (name === 'runs') runs = value as typeof runs
        else if (name === 'agents') executor = value as typeof executor
      },
      on() {},
      effect: (fn: () => () => void) => { fn() },
    }
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: vi.fn(() => []) } as never,
      license: { requireAccess: () => { throw new Error('工作台许可无效') } },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
    })
    plugins['agent-runtime']!.component.apply(context as never)
    plugins['agent-script']!.component.apply(context as never)
    const preset = executor!.list().agents[0]!

    expect(runs, 'ctx.runs 必须随 agent-runtime 提供').toBeDefined()
    expect(() => runs!.submit({
      presetId: preset.presetId,
      input: { instruction: 'test' },
    }, 'desktop')).toThrow(expect.objectContaining({ code: 'access_denied', message: '工作台许可无效' }))
    expect(invokeSkill).not.toHaveBeenCalled()
    expect(complete).not.toHaveBeenCalled()
    expect(completeStreaming).not.toHaveBeenCalled()
  })
})
