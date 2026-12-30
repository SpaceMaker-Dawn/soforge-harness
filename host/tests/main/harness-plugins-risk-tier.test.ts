import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createHarnessPlugins } from '@host/main/harness-plugins'
import { createPolicyService } from '@host/main/harness-governance-plugins'

/**
 * 1135（AC-02 宿主接线）：`createHarnessPlugins` 把 `deps.tools.riskTier` 与
 * `onRiskTierRejected` 回调接进 `ctx.policy`：降级拒绝落审计行并 console.warn，
 * 同一 toolId+requested 只留一次；升级与非法覆盖不触发回调。
 */
function setup(options: { tools?: { riskTier?: Record<string, string> } } = {}) {
  const audit = vi.fn()
  const auditRequired = vi.fn()
  const provided = new Map<string, unknown>()
  const effects: Array<() => void> = []
  const context = {
    provide(name: string, value: unknown) {
      provided.set(name, value)
    },
    get(name: string) {
      return provided.get(name)
    },
    effect(fn: () => (() => void) | void) {
      const dispose = fn()
      if (typeof dispose === 'function') effects.push(dispose)
    },
    on() {
      return () => undefined
    },
  }
  const table = createHarnessPlugins({
    auditStore: { audit, auditRequired },
    ...(options.tools ? { tools: options.tools } : {}),
  } as never)
  table['policy-approval']!.component.apply(context as never)
  const policy = provided.get('policy') as ReturnType<typeof createPolicyService> | undefined
  if (!policy) throw new Error('policy-approval 未提供 ctx.policy')
  return { table, policy, audit, auditRequired, provided, context, dispose: () => effects.splice(0).forEach((fn) => fn()) }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('1135 宿主 createHarnessPlugins：风险等级降级审计（AC-02）', () => {
  it('覆盖表降级被拒：落一条 policy 审计行并 console.warn；同 toolId+requested 不重复', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { policy, audit, auditRequired } = setup({
      tools: { riskTier: { 'tool-down': 'read', 'tool-up': 'send', 'tool-bad': 'bogus' } },
    })

    expect(
      policy.evaluate({
        toolId: 'tool-down',
        declared: 'ask',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })

    expect(audit).toHaveBeenCalledTimes(1)
    expect(auditRequired).not.toHaveBeenCalled()
    const row = audit.mock.calls[0]?.[0] as Record<string, unknown>
    expect(row).toEqual({
      time: expect.any(String),
      client: 'desktop',
      tool: 'tool-down',
      kind: 'policy',
      policyRef: 'policy.risk-tier.downgrade-rejected',
      decision: 'deny',
      reason: 'risk-tier-downgrade',
    })
    expect(Object.keys(row).sort()).toEqual([
      'client',
      'decision',
      'kind',
      'policyRef',
      'reason',
      'time',
      'tool',
    ])
    expect(new Date(String(row.time)).toISOString()).toBe(row.time)

    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith(
      '[harness] risk tier downgrade rejected: tool=tool-down declared=write requested=read',
    )

    // 同一 toolId + requested 即使换 client 也不再重复审计/告警
    expect(
      policy.evaluate({
        toolId: 'tool-down',
        declared: 'ask',
        riskTier: 'write',
        client: 'mobile',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
    expect(audit).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledTimes(1)

    // 另一枚工具/另一组合照常留一次（此处为同表另一工具非法覆盖 → 不触发）
    expect(
      policy.evaluate({
        toolId: 'tool-bad',
        declared: 'ask',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
    expect(audit).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('升级生效与非法/缺省覆盖都不写降级审计也不告警', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { policy, audit } = setup({
      tools: { riskTier: { 'tool-up': 'send', 'tool-bad': 'bogus' } },
    })

    expect(
      policy.evaluate({
        toolId: 'tool-up',
        declared: 'allow',
        riskTier: 'read',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'risk.send', riskTier: 'send' })
    expect(
      policy.evaluate({
        toolId: 'tool-bad',
        declared: 'ask',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
    expect(
      policy.evaluate({
        toolId: 'not-configured',
        declared: 'allow',
        riskTier: 'read',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'allow', policyRef: 'policy.declared.allow', riskTier: 'read' })

    expect(audit).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })

  it('未配置 tools 段：策略服务仍可装配，零降级审计零告警', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { table, policy, audit } = setup()
    expect(table['policy-approval']).toBeDefined()
    expect(
      policy.evaluate({
        toolId: 'tool-down',
        declared: 'ask',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
    expect(audit).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
  })
})
