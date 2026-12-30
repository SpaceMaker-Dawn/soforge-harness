import { describe, expect, it } from 'vitest'
import {
  createHarnessKernel,
  type HarnessBundle,
  type PolicyEvaluationRequest,
} from '@soforge/harness-core'
import {
  createCompactionPort,
  createCompactionService,
  createEgressEvaluator,
  createGovernancePlugins,
  createPolicyService,
  createQuotaEvaluator,
  createTerminationService,
  createVerifierLookup,
} from '@host/main/harness-governance-plugins'

/**
 * 1134 I-05（AC-05 / AC-07 / AC-09）：宿主治理插件与配置接线。
 */

const governanceEntries = [
  { id: 'policy-approval' },
  { id: 'policy-quota', config: { maxToolCallsPerRun: 1 } },
  { id: 'policy-egress', config: { denySend: true } },
  { id: 'termination-verifier', config: { defaultVerifierId: 'default-no-tool-call' } },
  { id: 'context-compaction', config: { enabled: false, budgetTokens: 500, activeWindow: 2 } },
] as const

const bundles: HarnessBundle[] = [
  { id: 'governance-core', plugins: governanceEntries.map((entry) => ({ ...entry })) },
  { id: 'desktop-core', plugins: [] },
  { id: 'comfy', plugins: [] },
  { id: 'llm', plugins: [] },
  { id: 'agents', plugins: [] },
  { id: 'transport-desktop', plugins: [] },
]

describe('1134 治理插件：策略服务与评估器', () => {
  it('policy-quota：同一 agentRunId 达到上界后 deny，其它运行不受影响，override allow 不可绕过', () => {
    const evaluator = createQuotaEvaluator(2)
    expect(evaluator).not.toBeNull()
    const policy = createPolicyService({ evaluators: [evaluator!] })
    const evaluate = (patch: Record<string, unknown> = {}) =>
      policy.evaluate({
        toolId: 'tool-a',
        declared: 'allow',
        client: 'test',
        agentRunId: 'run-1',
        ...patch,
      })

    expect(evaluate()).toEqual({ decision: 'allow', policyRef: 'policy.declared.allow', riskTier: 'write' })
    expect(evaluate()).toEqual({ decision: 'allow', policyRef: 'policy.declared.allow', riskTier: 'write' })
    expect(evaluate()).toEqual({ decision: 'deny', policyRef: 'policy.quota.run-calls', riskTier: 'write' })
    expect(evaluate({ override: 'allow', overrideReason: 'test' })).toEqual({
      decision: 'deny',
      policyRef: 'policy.quota.run-calls',
      riskTier: 'write',
    })
    expect(evaluate({ agentRunId: 'run-2' })).toEqual({
      decision: 'allow',
      policyRef: 'policy.declared.allow',
      riskTier: 'write',
    })
    // 无 agentRunId 不参与计数
    expect(evaluate({ agentRunId: undefined, override: 'allow' }).decision).toBe('allow')
    // 非法配置＝不启用（返回 null）
    expect(createQuotaEvaluator(undefined)).toBeNull()
    expect(createQuotaEvaluator('1')).toBeNull()
    expect(createQuotaEvaluator(Number.NaN)).toBeNull()
  })

  it('policy-egress：denySend 开启时 send 风险级逐次 ask，override allow 不可绕过', () => {
    const evaluator = createEgressEvaluator(true)
    expect(evaluator).not.toBeNull()
    const policy = createPolicyService({ evaluators: [evaluator!] })
    const evaluate = (patch: Record<string, unknown> = {}) =>
      policy.evaluate({
        toolId: 'tool-send',
        declared: 'ask',
        riskTier: 'send',
        client: 'test',
        ...patch,
      })

    expect(evaluate()).toEqual({ decision: 'ask', policyRef: 'policy.egress.send-denied', riskTier: 'send' })
    expect(evaluate({ override: 'allow' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.egress.send-denied',
      riskTier: 'send',
    })
    expect(evaluate({ override: 'ask' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.egress.send-denied',
      riskTier: 'send',
    })
    expect(evaluate({ riskTier: 'write' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'write',
    })
    expect(createEgressEvaluator(false)).toBeNull()
    expect(createEgressEvaluator('true')).toBeNull()
  })

  it('评估器抛错 → 失败关闭 deny policy.evaluator.error；register 返回可撤销句柄', () => {
    const failing = createPolicyService({
      evaluators: [
        () => {
          throw new Error('evaluator boom')
        },
      ],
    })
    expect(
      failing.evaluate({ toolId: 't', declared: 'allow', client: 'test', override: 'allow' }),
    ).toEqual({ decision: 'deny', policyRef: 'policy.evaluator.error', riskTier: 'write' })

    const policy = createPolicyService()
    const unregister = policy.register(() => ({ decision: 'deny', policyRef: 'policy.custom' }))
    expect(policy.evaluate({ toolId: 't', declared: 'allow', client: 'test' })).toEqual({
      decision: 'deny',
      policyRef: 'policy.custom',
      riskTier: 'write',
    })
    unregister()
    expect(policy.evaluate({ toolId: 't', declared: 'allow', client: 'test' })).toEqual({
      decision: 'allow',
      policyRef: 'policy.declared.allow',
      riskTier: 'write',
    })
  })
})

describe('1134 治理插件：验证器与压缩服务', () => {
  it('termination：内置 default-no-tool-call，缺省注册表回落，可注册/撤销与配置默认 id', async () => {
    const service = createTerminationService()
    expect(service.defaultVerifierId()).toBe('default-no-tool-call')
    expect([...service.ids()]).toEqual(['default-no-tool-call'])
    const defaultVerifier = service.get('default-no-tool-call')
    expect(defaultVerifier).toBeDefined()
    const pass = await defaultVerifier!.verify({
      presetId: 'p',
      agentRunId: 'r',
      turn: 1,
      candidateText: 'done',
      calls: [],
    })
    expect(pass.passed).toBe(true)
    const fail = await defaultVerifier!.verify({
      presetId: 'p',
      agentRunId: 'r',
      turn: 1,
      candidateText: 'done',
      calls: [{ toolId: 'x' }],
    })
    expect(fail.passed).toBe(false)
    expect(fail.retryable).toBe(true)

    const custom = createTerminationService('custom-default')
    expect(custom.defaultVerifierId()).toBe('custom-default')
    let calls = 0
    const unregister = custom.register({
      id: 'verifier-1',
      verify: async () => {
        calls += 1
        return { passed: true, evidence: { checked: 'custom' } }
      },
    })
    const found = custom.get('verifier-1')
    expect(found).toBeDefined()
    expect(await found!.verify({ presetId: 'p', agentRunId: 'r', turn: 2, candidateText: '', calls: [] })).toEqual({
      passed: true,
      evidence: { checked: 'custom' },
    })
    expect(calls).toBe(1)
    expect(custom.ids()).toContain('verifier-1')
    unregister()
    expect(custom.get('verifier-1')).toBeUndefined()

    // blank 配置回落默认 id
    expect(createTerminationService('   ').defaultVerifierId()).toBe('default-no-tool-call')
  })

  it('createVerifierLookup：服务未就绪回落默认注册表。', async () => {
    const fallback = createVerifierLookup(() => undefined)
    expect(fallback.defaultVerifierId()).toBe('default-no-tool-call')
    expect(fallback.get('default-no-tool-call')).toBeDefined()
    expect(fallback.get('missing')).toBeUndefined()

    const custom = createTerminationService('custom-default')
    custom.register({ id: 'v2', verify: () => ({ passed: true }) })
    const dynamic = createVerifierLookup(() => custom)
    expect(dynamic.defaultVerifierId()).toBe('custom-default')
    expect(await dynamic.get('v2')!.verify({ presetId: 'p', agentRunId: 'r', turn: 1, candidateText: '', calls: [] })).toEqual({
      passed: true,
    })
    // 服务就绪后不再回落：内置验证器始终在注册表里，未注册的自定义 id 返回 undefined
    expect(dynamic.get('missing')).toBeUndefined()
    expect(dynamic.get('default-no-tool-call')).toBeDefined()
  })

  it('compaction：配置非法数值回落默认，enabled 仅显式 false 关闭，端口懒读取并委托 domain 纯函数', () => {
    expect(createCompactionService()).toEqual({
      enabled: true,
      budgetTokens: 24000,
      activeWindow: 4,
    })
    expect(createCompactionService({ enabled: false, budgetTokens: -1, activeWindow: 1.5 })).toEqual({
      enabled: false,
      budgetTokens: 24000,
      activeWindow: 4,
    })
    expect(createCompactionService({ budgetTokens: 500, activeWindow: 2 })).toEqual({
      enabled: true,
      budgetTokens: 500,
      activeWindow: 2,
    })

    let current = createCompactionService({ enabled: true, budgetTokens: 100, activeWindow: 1 })
    const port = createCompactionPort(() => current)
    expect(port.enabled).toBe(true)
    expect(port.budgetTokens).toBe(100)
    expect(port.activeWindow).toBe(1)
    const result = port.compact(
      [
        { role: 'system', content: '系统' },
        { role: 'user', content: '初始' },
        { role: 'assistant', content: `旧回复 ${'x'.repeat(400)}` },
        { role: 'assistant', content: '尾部' },
      ],
      { budgetTokens: 100, activeWindow: 1 },
    )
    expect(result.compacted).toBe(true)
    expect(result.dropped).toBe(1)
    expect(result.messages[2]?.content).toContain('[上下文压缩摘要]')

    current = createCompactionService({ enabled: false })
    expect(port.enabled).toBe(false)
    expect(port.budgetTokens).toBe(24000)
    expect(port.activeWindow).toBe(4)

    const missing = createCompactionPort(() => undefined)
    expect(missing.enabled).toBe(false)
  })
})

describe('1134 治理插件：内核装配与配置生效', () => {
  it('5 枚治理插件全部 ACTIVE，bundle 配置经内核透传到服务', async () => {
    const table = createGovernancePlugins()
    expect(Object.keys(table).sort()).toEqual([
      'context-compaction',
      'policy-approval',
      'policy-egress',
      'policy-quota',
      'termination-verifier',
    ])
    const kernel = await createHarnessKernel({ profile: 'desktop', bundles, plugins: table })
    expect(kernel.issues).toEqual([])
    for (const id of Object.keys(table)) {
      expect(kernel.states()[id], id).toBe('ACTIVE')
    }

    const policy = kernel.context.get('policy') as ReturnType<typeof createPolicyService> | undefined
    expect(policy).toBeDefined()
    const base = { toolId: 'send-tool', client: 'desktop', agentRunId: 'run-k' }
    // quota 配置 maxToolCallsPerRun=1：首调放行、次调 deny
    expect(policy!.evaluate({ ...base, declared: 'allow' }).decision).toBe('allow')
    expect(policy!.evaluate({ ...base, declared: 'allow', override: 'allow' })).toEqual({
      decision: 'deny',
      policyRef: 'policy.quota.run-calls',
      riskTier: 'write',
    })
    // egress denySend=true：send 风险级 ask
    expect(
      policy!.evaluate({ ...base, agentRunId: 'run-other', declared: 'allow', riskTier: 'send' }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.egress.send-denied', riskTier: 'send' })

    const termination = kernel.context.get('termination') as ReturnType<typeof createTerminationService> | undefined
    expect(termination?.defaultVerifierId()).toBe('default-no-tool-call')
    expect(termination?.get('default-no-tool-call')).toBeDefined()

    const compaction = kernel.context.get('compaction') as ReturnType<typeof createCompactionService> | undefined
    expect(compaction).toEqual({ enabled: false, budgetTokens: 500, activeWindow: 2 })

    await kernel.dispose()
  })

  it('卸载后服务随之撤销，重装后配置仍生效', async () => {
    const kernel = await createHarnessKernel({ profile: 'desktop', bundles, plugins: createGovernancePlugins() })
    await kernel.disposePlugin('policy-quota' as never)
    expect((kernel.context.get('policy') as ReturnType<typeof createPolicyService>).evaluate({
      toolId: 't',
      declared: 'allow',
      client: 'desktop',
      agentRunId: 'run-x',
      override: 'allow',
    }).decision).toBe('allow')
    await kernel.dispose()
  })
})


describe('1135 治理插件：风险等级覆盖与降级拒绝（AC-02）', () => {
  it('升级生效：声明 read 的工具经 tools.riskTier 升到 send，评估器收到有效等级并命中出口 denySend', () => {
    const seen: PolicyEvaluationRequest[] = []
    const policy = createPolicyService({
      riskTiers: { 'upgrade-tool': 'send' },
      evaluators: [
        (request) => {
          seen.push(request)
          return null
        },
        createEgressEvaluator(true)!,
      ],
    })

    expect(
      policy.evaluate({
        toolId: 'upgrade-tool',
        declared: 'allow',
        riskTier: 'read',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.egress.send-denied', riskTier: 'send' })
    expect(seen).toHaveLength(1)
    expect(seen[0]?.toolId).toBe('upgrade-tool')
    expect(seen[0]?.riskTier).toBe('send')
    expect(seen[0]?.declared).toBe('allow')

    // 无出口策略时，升级后的 send 仍触发 send 风险兜底（逐次 ask）
    const plain = createPolicyService({ riskTiers: { 'upgrade-tool': 'send' } })
    expect(
      plain.evaluate({
        toolId: 'upgrade-tool',
        declared: 'allow',
        riskTier: 'read',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'risk.send', riskTier: 'send' })
  })

  it('降级被拒：声明 write 的工具被配成 read 时回落 write，仅按 toolId+requested 回调一次', () => {
    const calls: Array<{ toolId: string; declared: string; requested: string; client: string }> = []
    const policy = createPolicyService({
      riskTiers: { 'down-tool': 'read', 'down-other': 'read' },
      onRiskTierRejected: (info) => {
        calls.push(info)
      },
    })
    const request = {
      toolId: 'down-tool',
      declared: 'ask' as const,
      riskTier: 'write' as const,
      client: 'desktop',
    }

    expect(policy.evaluate(request)).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'write',
    })
    expect(calls).toEqual([
      { toolId: 'down-tool', declared: 'write', requested: 'read', client: 'desktop' },
    ])

    // 同一 toolId + requested 再来一次（即使 client 不同）仍不重复回调，结果仍回落声明等级
    expect(policy.evaluate(request)).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'write',
    })
    expect(policy.evaluate({ ...request, client: 'mobile' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'write',
    })
    expect(calls).toHaveLength(1)

    // 另一枚工具的同形降级各自回调一次
    expect(policy.evaluate({ ...request, toolId: 'down-other' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'write',
    })
    expect(calls).toHaveLength(2)
    expect(calls[1]).toEqual({
      toolId: 'down-other',
      declared: 'write',
      requested: 'read',
      client: 'desktop',
    })
  })

  it('非法覆盖、缺省工具、同级与升级覆盖都不触发降级回调', () => {
    const calls: unknown[] = []
    const policy = createPolicyService({
      riskTiers: {
        'bogus-tool': 'bogus',
        'same-tool': 'write',
        'up-tool': 'send',
        'missing-entry': '',
      },
      onRiskTierRejected: (info) => {
        calls.push(info)
      },
    })

    expect(
      policy.evaluate({
        toolId: 'bogus-tool',
        declared: 'ask',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
    expect(
      policy.evaluate({
        toolId: 'same-tool',
        declared: 'ask',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
    expect(
      policy.evaluate({
        toolId: 'up-tool',
        declared: 'allow',
        riskTier: 'read',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'risk.send', riskTier: 'send' })
    expect(
      policy.evaluate({
        toolId: 'missing-entry',
        declared: 'allow',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'allow', policyRef: 'policy.declared.allow', riskTier: 'write' })
    expect(
      policy.evaluate({
        toolId: 'not-in-table',
        declared: 'allow',
        riskTier: 'read',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'allow', policyRef: 'policy.declared.allow', riskTier: 'read' })
    expect(calls).toEqual([])
  })

  it('降级回调抛错不打断求值，结果仍回落声明等级', () => {
    const policy = createPolicyService({
      riskTiers: { 'down-tool': 'draft' },
      onRiskTierRejected: () => {
        throw new Error('callback boom')
      },
    })
    expect(
      policy.evaluate({
        toolId: 'down-tool',
        declared: 'allow',
        riskTier: 'send',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'ask', policyRef: 'risk.send', riskTier: 'send' })
    // send 声明被降级到 draft → 回落 send（不是回落 write）
    expect(
      policy.evaluate({
        toolId: 'down-write',
        declared: 'allow',
        riskTier: 'write',
        client: 'desktop',
      }),
    ).toEqual({ decision: 'allow', policyRef: 'policy.declared.allow', riskTier: 'write' })
  })

  it('createGovernancePlugins({ riskTiers }) 把覆盖表带进内核服务且降级回调透传', async () => {
    const rejected: unknown[] = []
    const kernel = await createHarnessKernel({
      profile: 'desktop',
      bundles,
      plugins: createGovernancePlugins({
        riskTiers: { 'upgrade-tool': 'send', 'down-tool': 'read' },
        onRiskTierRejected: (info) => {
          rejected.push(info)
        },
      }),
    })
    try {
      expect(kernel.issues).toEqual([])
      const policy = kernel.context.get('policy') as ReturnType<typeof createPolicyService> | undefined
      expect(policy).toBeDefined()

      expect(
        policy!.evaluate({
          toolId: 'upgrade-tool',
          declared: 'allow',
          riskTier: 'read',
          client: 'desktop',
          agentRunId: 'run-tier',
        }),
      ).toEqual({ decision: 'ask', policyRef: 'policy.egress.send-denied', riskTier: 'send' })

      expect(
        policy!.evaluate({
          toolId: 'down-tool',
          declared: 'ask',
          riskTier: 'write',
          client: 'desktop',
          agentRunId: 'run-tier-2',
        }),
      ).toEqual({ decision: 'ask', policyRef: 'policy.declared.ask', riskTier: 'write' })
      expect(rejected).toEqual([
        { toolId: 'down-tool', declared: 'write', requested: 'read', client: 'desktop' },
      ])
    } finally {
      await kernel.dispose()
    }
  })
})
