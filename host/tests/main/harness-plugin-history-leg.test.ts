import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * 1114 I-05：历史上限从统一配置到网关的**装配链**锁。
 *
 * 这条链有四段，漏任何一段的表现都一样——「会话看起来正常，下一轮却忘了上一轮」，
 * 而除本文件外没有任何断言会变红：
 * `index.ts` 传 `agent: appConfig.agent` → `createHarnessPlugins` 解析成 `historyLimits`
 * → `createAgentHostPlugins` 挂进 `AgentHostDeps` → 网关的 `sessionHistory` 与 `persistRun` 用它。
 * 1097 第 18b/20 轮的教训是「只测被包装体自身」，所以第 1 段用 spy 真调工厂，
 * 其余三段按源码现文锁住落点（工厂之外的段落各由功能用例覆盖：
 * `agent-turn-leg.test.ts` 证网关两腿，`packages/harness-agent/test/loop.test.ts` 证循环消费）。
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
import { DEFAULT_APP_CONFIG } from '@soforge/harness-protocol'
import { createAgentHostPlugins } from '@host/main/harness-agent-host'
import { createHarnessPlugins, type HarnessPluginDeps } from '@host/main/harness-plugins'

const agentPlugins = vi.mocked(createAgentHostPlugins)
const historyLimitsOf = (): Record<string, unknown> | undefined => {
  const last = agentPlugins.mock.calls.at(-1)?.[0] as { historyLimits?: Record<string, unknown> } | undefined
  return last?.historyLimits
}

afterEach(() => {
  agentPlugins.mockClear()
  vi.restoreAllMocks()
})

describe('1114 I-05：配置段 → 网关 historyLimits 的透传', () => {
  it('带 agent 段 ⇒ 解析后的上限随 deps 进智能体宿主插件', () => {
    createHarnessPlugins({ agent: { historyRounds: 4, historyMaxChars: 2_000 } } as unknown as HarnessPluginDeps)
    expect(agentPlugins).toHaveBeenCalledTimes(1)
    expect(historyLimitsOf()).toEqual({ rounds: 4, maxChars: 2_000 })
  })

  it('不带 agent 段 ⇒ 连键都不出现（缺省装配不挂历史腿，行为逐字不变）', () => {
    createHarnessPlugins({} as unknown as HarnessPluginDeps)
    const deps = agentPlugins.mock.calls.at(-1)![0] as unknown as Record<string, unknown>
    expect('historyLimits' in deps).toBe(false)
  })

  it('跨字段下界不成立 ⇒ 整段回落内置默认并留痕，不把非法配置透传给网关', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    createHarnessPlugins({ agent: { historyRounds: 6, historyMaxChars: 100 } } as unknown as HarnessPluginDeps)
    expect(historyLimitsOf()).toEqual({
      rounds: DEFAULT_APP_CONFIG.agent.historyRounds,
      maxChars: DEFAULT_APP_CONFIG.agent.historyMaxChars,
    })
    expect(warn.mock.calls.map((call) => call.join(' ')).join('\n')).toContain('[turns] 历史上限不合法')
  })
})

describe('1114 I-05：装配链三段落点的现文锁', () => {
  const source = (relative: string) =>
    readFileSync(new URL(`../../../${relative}`, import.meta.url), 'utf8').split(/\r?\n/)

  it('index.ts 把统一配置的 agent 段交给 createHarnessPlugins', () => {
    const lines = source('host/src/main/index.ts')
    const at = lines.findIndex((entry) => entry.includes('agent: appConfig.agent,'))
    expect(at, '生产装配没传 agent 段：宿主拿到的永远是内置默认').toBeGreaterThan(-1)
    const call = lines.findIndex((entry) => entry.includes('createHarnessPlugins('))
    expect(call, '生产装配不再调用 createHarnessPlugins：agent 段无处可传').toBeGreaterThan(-1)
    // 1127 改签：原判据取 `at - 40` 的固定行窗口，装配入参一增（如 presetRoots 三根）就把调用行挤出窗口
    // ⇒ 换成从调用开括号按括号深度回扫，agent 段必须落在这次调用的实参区间内（不再随行数漂移）。
    let depth = 0
    let end = -1
    for (let i = call; i < lines.length; i += 1) {
      for (const ch of lines[i]) {
        if (ch === '(') depth += 1
        else if (ch === ')') depth -= 1
      }
      if (depth <= 0) {
        end = i
        break
      }
    }
    expect(end, 'createHarnessPlugins 调用的括号未闭合：现文锁需换锚').toBeGreaterThan(-1)
    expect(at > call && at <= end, 'agent 段不在 createHarnessPlugins 的实参区间里').toBe(true)
  })

  it('harness-plugins.ts 只在配置在场时解析并转发', () => {
    const lines = source('host/src/main/harness-plugins.ts')
    expect(
      lines.some((entry) => entry.includes('historyLimits: resolveAgentHistoryLimits(deps.agent)')),
      '解析结果没进 createAgentHostPlugins 的入参',
    ).toBe(true)
  })

  it('网关两腿仍在宿主源码里（写侧落轮次、读侧走 readAgentHistory）', () => {
    const lines = source('host/src/main/harness-agent-host.ts')
    const at = lines.findIndex((entry) => entry.trim() === 'async persistRun(record) {')
    expect(at, 'persistRun 结构变了，装配锁需随之复核').toBeGreaterThan(-1)
    const body = lines.slice(at, at + 45).join('\n')
    expect(body).toContain('appendTurnEvent(')
    const read = lines.findIndex((entry) => entry.trim().startsWith('sessionHistory(sessionId'))
    expect(read).toBeGreaterThan(-1)
    expect(lines.slice(read, read + 5).join('\n')).toContain('readAgentHistory(')
  })

  it('循环把 history 拼在本次输入之前（消费侧现文）', () => {
    const lines = source('packages/harness-agent/src/loop.ts')
    const at = lines.findIndex((entry) => entry.includes('...(options.history ?? [])'))
    expect(at, '循环没消费 options.history').toBeGreaterThan(-1)
    const tail = lines.slice(at, at + 3).join('\n')
    expect(tail).toContain('运行输入：')
  })
})
