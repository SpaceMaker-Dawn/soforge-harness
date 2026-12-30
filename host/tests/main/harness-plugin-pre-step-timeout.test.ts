import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * 1136 I-05：`agent.preStepTimeoutMs` 从统一配置到 `AgentHookRegistry` 的装配链锁。
 *
 * 链路：`index.ts` 传 `agent: appConfig.agent` → `createHarnessPlugins` 把数值透传进
 * `createAgentHostPlugins` 的 deps → `harness-agent-host.ts` 以它构造 `AgentHookRegistry`。
 * 只测注册表自身会漏掉「配置写了但没挂上」，故第 1 段用 spy 真调工厂，其余段落按现文锁。
 */

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

vi.mock('@host/main/harness-agent-host', () => ({
  createAgentHostPlugins: vi.fn(() => []),
  createAgentGateway: vi.fn(),
  broadcastAgentStep: vi.fn(),
  broadcastAgentToken: vi.fn(),
}))

import { readFileSync } from 'node:fs'
import { createAgentHostPlugins } from '@host/main/harness-agent-host'
import { createHarnessPlugins, type HarnessPluginDeps } from '@host/main/harness-plugins'

const agentPlugins = vi.mocked(createAgentHostPlugins)

afterEach(() => {
  agentPlugins.mockClear()
  vi.restoreAllMocks()
})

describe('1136：配置 agent.preStepTimeoutMs → pre-step 钩子注册表', () => {
  it('配置在场 ⇒ 数值进 createAgentHostPlugins 的 deps', () => {
    createHarnessPlugins({
      agent: { historyRounds: 6, historyMaxChars: 8000, preStepTimeoutMs: 120 },
    } as unknown as HarnessPluginDeps)
    expect(agentPlugins).toHaveBeenCalledTimes(1)
    const deps = agentPlugins.mock.calls.at(-1)![0] as unknown as Record<string, unknown>
    expect(deps.preStepTimeoutMs).toBe(120)
  })

  it('配置缺失 ⇒ 键不出现（由注册表回落默认 50）', () => {
    createHarnessPlugins({} as unknown as HarnessPluginDeps)
    const deps = agentPlugins.mock.calls.at(-1)![0] as unknown as Record<string, unknown>
    expect('preStepTimeoutMs' in deps).toBe(false)
  })

  it('装配链两段落点现文锁：harness-plugins 透传 + host 构造注册表传参', () => {
    const source = (relative: string) =>
      readFileSync(new URL(`../../../${relative}`, import.meta.url), 'utf8').split(/\r?\n/)
    expect(
      source('host/src/main/harness-plugins.ts').some((line) =>
        line.includes('preStepTimeoutMs: deps.agent.preStepTimeoutMs')),
      '配置值未进 createAgentHostPlugins 的入参',
    ).toBe(true)
    expect(
      source('host/src/main/harness-agent-host.ts').some((line) =>
        line.includes('preStepTimeoutMs: deps.preStepTimeoutMs')),
      '宿主构造 AgentHookRegistry 时未接 preStepTimeoutMs',
    ).toBe(true)
  })
})
