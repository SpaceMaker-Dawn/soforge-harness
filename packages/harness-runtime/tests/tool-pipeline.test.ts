import { describe, expect, test, vi } from 'vitest'
import { TOOL_ERROR_CODES, evaluateToolPolicy, type ToolDefinition, type ToolPolicy } from '@soforge/harness-tool'
import {
  ToolExecutionPipeline,
  type ToolPipelineEvent,
  type ToolPolicyPort,
  type ToolPolicyRequest,
} from '../src/tool-pipeline.ts'
import { HarnessToolError } from '../src/contracts.ts'

/**
 * 1093 I-02：管道五段判定的最小回归面（AC-27 的桌面 shim 直接导入本文件）。
 *
 * 覆盖：策略三值各一例、allow-once 第二次仍弹、三类审批错误码、
 * 拒绝 → 未执行对账（无 tool/result、prepare/execute 均未发生）。
 */

function fakeTool(patch: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    id: 'tool.test',
    name: '测试工具',
    description: '管道测试用工具',
    inputSchema: {},
    policy: 'ask',
    available: true,
    ...patch,
  }
}

function collector(): { events: ToolPipelineEvent[]; sink: (event: ToolPipelineEvent) => void } {
  const events: ToolPipelineEvent[] = []
  return { events, sink: (event) => events.push(event) }
}

describe('ToolExecutionPipeline 策略段', () => {
  test('policy allow：不进入审批，直接执行并结算 succeeded', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn()
    const { events, sink } = collector()
    const execution = await pipeline.begin({
      tool: fakeTool({ policy: 'allow' }),
      input: {},
      client: 'desktop',
      events: sink,
      consent,
      prepare: () => 'prepared',
    })
    expect(execution.policy).toBe('allow')
    expect(consent).not.toHaveBeenCalled()
    const output = await execution.execute(async () => 'done')
    expect(output).toBe('done')
    expect(events.map((event) => event.kind)).toEqual(['tool/call', 'tool/result'])
    expect(events[1]?.payload.status).toBe('succeeded')
  })

  test('policy ask：应答 allowed-once 只放行本次，第二次调用仍弹审批', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-once' as const)
    const run = () => pipeline.begin({
      tool: fakeTool(),
      input: {},
      client: 'desktop',
      consent,
      prepare: () => 'prepared',
    })
    await (await run()).execute(async () => 'first')
    await (await run()).execute(async () => 'second')
    expect(consent).toHaveBeenCalledTimes(2)
  })

  test('policy ask：allowed-session 在同一会话作用域内第二次直接放行', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-session' as const)
    const run = () => pipeline.begin({
      tool: fakeTool(),
      input: {},
      client: 'desktop',
      sessionId: 'session-a',
      consent,
      prepare: () => 'prepared',
    })
    await (await run()).execute(async () => 'first')
    const second = await run()
    expect(second.policy).toBe('allow')
    await second.execute(async () => 'second')
    expect(consent).toHaveBeenCalledTimes(1)
  })

  test('policy deny：不询问、不准备、直接 TOOL_APPROVAL_REJECTED', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn()
    const prepare = vi.fn()
    const { events, sink } = collector()
    const error = await pipeline.begin({
      tool: fakeTool({ policy: 'deny' }),
      input: {},
      client: 'desktop',
      events: sink,
      consent,
      prepare,
    }).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(HarnessToolError)
    expect((error as HarnessToolError).code).toBe('TOOL_APPROVAL_REJECTED')
    expect(consent).not.toHaveBeenCalled()
    expect(prepare).not.toHaveBeenCalled()
    expect(events.map((event) => event.kind)).toEqual(['tool/call', 'tool/approval'])
    expect(events.some((event) => event.kind === 'tool/result')).toBe(false)
  })
})

describe('ToolExecutionPipeline 审批段', () => {
  const beginWith = (decision: 'rejected' | 'cancelled' | 'unavailable') => {
    const pipeline = new ToolExecutionPipeline()
    const prepare = vi.fn()
    const { events, sink } = collector()
    return {
      prepare,
      events,
      promise: pipeline.begin({
        tool: fakeTool(),
        input: {},
        client: 'desktop',
        events: sink,
        consent: async () => decision,
        prepare,
      }),
    }
  }

  test('rejected → TOOL_APPROVAL_REJECTED 且拒绝 → 未执行对账', async () => {
    const { prepare, events, promise } = beginWith('rejected')
    const error = await promise.catch((reason: unknown) => reason)
    expect((error as HarnessToolError).code).toBe(TOOL_ERROR_CODES.approvalRejected)
    expect(prepare).not.toHaveBeenCalled()
    const kinds = events.map((event) => event.kind)
    expect(kinds).toEqual(['tool/call', 'tool/approval'])
    expect(kinds).not.toContain('tool/result')
  })

  test('cancelled → TOOL_APPROVAL_CANCELLED 且不执行', async () => {
    const { prepare, promise } = beginWith('cancelled')
    const error = await promise.catch((reason: unknown) => reason)
    expect((error as HarnessToolError).code).toBe(TOOL_ERROR_CODES.approvalCancelled)
    expect(prepare).not.toHaveBeenCalled()
  })

  test('unavailable → TOOL_APPROVAL_UNAVAILABLE 且不执行', async () => {
    const { prepare, promise } = beginWith('unavailable')
    const error = await promise.catch((reason: unknown) => reason)
    expect((error as HarnessToolError).code).toBe(TOOL_ERROR_CODES.approvalUnavailable)
    expect(prepare).not.toHaveBeenCalled()
  })
})

describe('ToolExecutionPipeline 执行段结算', () => {
  test('执行异常按 failed 结算并写 tool/result', async () => {
    const pipeline = new ToolExecutionPipeline()
    const { events, sink } = collector()
    const execution = await pipeline.begin({
      tool: fakeTool({ policy: 'allow' }),
      input: {},
      client: 'desktop',
      events: sink,
      prepare: () => 'prepared',
    })
    await execution.execute(async () => {
      throw new Error('boom')
    }).catch(() => undefined)
    const result = events.find((event) => event.kind === 'tool/result')
    expect(result?.payload.status).toBe('failed')
  })

  test('中止信号按 cancelled 结算并携带 TOOL_ABORTED', async () => {
    const pipeline = new ToolExecutionPipeline()
    const controller = new AbortController()
    const { events, sink } = collector()
    const execution = await pipeline.begin({
      tool: fakeTool({ policy: 'allow' }),
      input: {},
      client: 'desktop',
      events: sink,
      prepare: () => 'prepared',
    })
    await execution.execute(
      async () => {
        controller.abort()
        throw new Error('aborted')
      },
      undefined,
      undefined,
      { signal: controller.signal },
    ).catch(() => undefined)
    const result = events.find((event) => event.kind === 'tool/result')
    expect(result?.payload.status).toBe('cancelled')
    expect(result?.payload.errorCode).toBe(TOOL_ERROR_CODES.aborted)
  })

  test('不可用工具在入口即 TOOL_ENVIRONMENT_UNAVAILABLE，不写事件', async () => {
    const pipeline = new ToolExecutionPipeline()
    const { events, sink } = collector()
    const error = await pipeline.begin({
      tool: fakeTool({ policy: 'allow', available: false }),
      input: {},
      client: 'desktop',
      events: sink,
      prepare: () => 'prepared',
    }).catch((reason: unknown) => reason)
    expect((error as HarnessToolError).code).toBe(TOOL_ERROR_CODES.environmentUnavailable)
    expect(events).toHaveLength(0)
  })
})

/**
 * 1097 L2-②（已授权）：档位只经**既有** `policyOverride` 面进管道（1093 I-05 已开的覆盖面），
 * 本批零新增判定分支——这两例钉的是「覆盖值确实压过工具自身声明」，
 * 即渲染层注册表那两列（`policy` / `policyReason`）落地后判定核认账。
 */
describe('1097 L2-② 策略覆盖段', () => {
  test('覆盖 `allow` 压过声明 `ask`：不进审批，直接执行（高危档放开面）', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-once' as const)
    const { events, sink } = collector()
    const execution = await pipeline.begin({
      tool: fakeTool({ policy: 'ask' }),
      input: {},
      client: 'desktop',
      events: sink,
      consent,
      policyOverride: 'allow',
      policyReason: 'auth.tier.full-access',
      prepare: () => 'prepared',
    })
    expect(execution.policy).toBe('allow')
    expect(consent).not.toHaveBeenCalled()
    expect(events.map((event) => event.kind)).toEqual(['tool/call'])
  })

  test('覆盖 `ask` 抬升声明 `allow`：仍弹审批（每次都问档不给会话级放行兜底）', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-once' as const)
    const { events, sink } = collector()
    const execution = await pipeline.begin({
      tool: fakeTool({ policy: 'allow' }),
      input: {},
      client: 'desktop',
      events: sink,
      consent,
      policyOverride: 'ask',
      policyReason: 'auth.tier.ask-every-time',
      prepare: () => 'prepared',
    })
    expect(execution.policy).toBe('ask')
    expect(consent).toHaveBeenCalledTimes(1)
    expect(consent.mock.calls[0]?.[0]).toMatchObject({ toolId: 'tool.test', reason: 'policy.ask' })
    expect(events.map((event) => event.kind)).toEqual(['tool/call', 'tool/approval'])
    // 事件里的 `policy` 记的是工具**声明值**，求值结论由 `policyRef`/`riskTier` 与
    // `execution.policy` 表达；覆盖值只改变判定，不改写声明字段。
    expect(events[1]?.payload).toMatchObject({ decision: 'allowed-once', policy: 'allow' })
  })
})

/**
 * 1134 I-11（D-04）：分层策略求值与工具管道接线。
 *
 * 层级：`deny > ask > default(allow) > declaration`；`send` 恒逐次审批且 `allowed-session`
 * 降级为 `allowed-once`；所有拒绝/审批事件与错误细节携带 `policyRef`/`riskTier`。
 */
describe('1134 分层策略纯函数', () => {
  test('层级顺序：planReadOnly > declared deny > override deny > governance deny > governance ask > send > override ask > override allow > session.grant > declared', () => {
    const base = { toolId: 't', declared: 'allow' as ToolPolicy }
    // planReadOnly 最高，override allow 不能绕过
    expect(evaluateToolPolicy({ ...base, declared: 'deny', planReadOnly: true, override: 'allow' })).toEqual({
      decision: 'deny',
      policyRef: 'plan.read-only',
      riskTier: 'write',
    })
    // declared deny 高于 override allow 与治理 ask
    expect(evaluateToolPolicy({
      ...base,
      declared: 'deny',
      override: 'allow',
      governance: [{ decision: 'ask', policyRef: 'policy.egress.send-denied' }],
    })).toMatchObject({ decision: 'deny', policyRef: 'policy.declared.deny' })
    // override deny 带原因，且优先于 governance deny
    expect(evaluateToolPolicy({
      ...base,
      override: 'deny',
      overrideReason: 'auth.tier.read-only',
      governance: [{ decision: 'deny', policyRef: 'policy.quota.run-calls' }],
    })).toEqual({
      decision: 'deny',
      policyRef: 'override.deny',
      reason: 'auth.tier.read-only',
      riskTier: 'write',
    })
    // governance deny 优先于 governance ask / send / override allow
    expect(evaluateToolPolicy({
      ...base,
      override: 'allow',
      riskTier: 'send',
      governance: [
        { decision: 'ask', policyRef: 'policy.egress.send-denied' },
        { decision: 'deny', policyRef: 'policy.quota.run-calls' },
      ],
    })).toMatchObject({ decision: 'deny', policyRef: 'policy.quota.run-calls' })
    // governance ask 优先于 send 与 override allow
    expect(evaluateToolPolicy({
      ...base,
      riskTier: 'send',
      override: 'allow',
      governance: [{ decision: 'ask', policyRef: 'policy.egress.send-denied' }],
    })).toMatchObject({ decision: 'ask', policyRef: 'policy.egress.send-denied', riskTier: 'send' })
    // send 恒 ask，覆盖 allow 与会话放行都不能压过
    expect(evaluateToolPolicy({ ...base, riskTier: 'send', override: 'allow' })).toEqual({
      decision: 'ask',
      policyRef: 'risk.send',
      riskTier: 'send',
    })
    expect(evaluateToolPolicy({ ...base, declared: 'ask', riskTier: 'send', sessionGrant: true })).toEqual({
      decision: 'ask',
      policyRef: 'risk.send',
      riskTier: 'send',
    })
    // override ask 高于 override allow？同值不可同时；高于 session.grant/declared
    expect(evaluateToolPolicy({ ...base, declared: 'allow', override: 'ask', overrideReason: 'auth.tier.ask-every-time' })).toEqual({
      decision: 'ask',
      policyRef: 'override.ask',
      reason: 'auth.tier.ask-every-time',
      riskTier: 'write',
    })
    // override allow 压过声明 ask，带原因
    expect(evaluateToolPolicy({ ...base, declared: 'ask', override: 'allow', overrideReason: 'auth.tier.full-access' })).toEqual({
      decision: 'allow',
      policyRef: 'override.allow',
      reason: 'auth.tier.full-access',
      riskTier: 'write',
    })
    // 会话放行只在 default 层生效
    expect(evaluateToolPolicy({ ...base, declared: 'ask', sessionGrant: true })).toEqual({
      decision: 'allow',
      policyRef: 'session.grant',
      riskTier: 'write',
    })
    expect(evaluateToolPolicy({ ...base, declared: 'ask' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'write',
    })
    expect(evaluateToolPolicy({ ...base })).toEqual({
      decision: 'allow',
      policyRef: 'policy.declared.allow',
      riskTier: 'write',
    })
    // 缺声明按默认 allow 处理
    expect(evaluateToolPolicy({ toolId: 't', declared: undefined as unknown as ToolPolicy })).toEqual({
      decision: 'allow',
      policyRef: 'policy.default',
      riskTier: 'write',
    })
  })
})

describe('1134 工具管道：分层求值、send 降级与细节透出', () => {
  test('planReadOnly 拒绝且 override allow 不可绕过；错误 details 携带 policyRef/toolCallId/approvalDecision', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn()
    const prepare = vi.fn()
    const { events, sink } = collector()
    const error = await pipeline.begin({
      tool: fakeTool({ policy: 'allow', riskTier: 'write' }),
      input: {},
      client: 'desktop',
      events: sink,
      consent,
      planReadOnly: true,
      policyOverride: 'allow',
      policyReason: 'plan.read-only',
      prepare,
    }).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(HarnessToolError)
    const toolError = error as HarnessToolError
    expect(toolError.code).toBe('TOOL_APPROVAL_REJECTED')
    expect(toolError.policyRef).toBe('plan.read-only')
    expect(toolError.toolCallId).toBe(events[0]?.payload.callId)
    expect(toolError.approvalDecision).toBe('deny')
    expect(consent).not.toHaveBeenCalled()
    expect(prepare).not.toHaveBeenCalled()
    expect(events.map((event) => event.kind)).toEqual(['tool/call', 'tool/approval'])
    expect(events[0]?.payload).toMatchObject({ policy: 'allow', policyRef: 'plan.read-only', riskTier: 'write' })
    expect(events[1]?.payload).toMatchObject({
      decision: 'deny',
      policy: 'allow',
      policyRef: 'plan.read-only',
      riskTier: 'write',
      reason: 'plan.read-only',
    })
    expect(events.some((event) => event.kind === 'tool/result')).toBe(false)
  })

  test('声明 deny 与覆盖 deny：override allow 不能绕过声明 deny；override deny 带原因拒绝', async () => {
    const pipeline = new ToolExecutionPipeline()
    const declaredDeny = await pipeline.begin({
      tool: fakeTool({ policy: 'deny' }),
      input: {},
      client: 'desktop',
      policyOverride: 'allow',
      prepare: () => 'prepared',
    }).catch((reason: unknown) => reason)
    expect((declaredDeny as HarnessToolError).code).toBe('TOOL_APPROVAL_REJECTED')
    expect((declaredDeny as HarnessToolError).policyRef).toBe('policy.declared.deny')
    expect((declaredDeny as HarnessToolError).approvalDecision).toBe('deny')

    const { events, sink } = collector()
    const overrideDeny = await pipeline.begin({
      tool: fakeTool({ policy: 'allow' }),
      input: {},
      client: 'desktop',
      events: sink,
      policyOverride: 'deny',
      policyReason: 'auth.tier.read-only',
      prepare: () => 'prepared',
    }).catch((reason: unknown) => reason)
    expect((overrideDeny as HarnessToolError).code).toBe('TOOL_APPROVAL_REJECTED')
    expect((overrideDeny as HarnessToolError).message).toContain('auth.tier.read-only')
    expect((overrideDeny as HarnessToolError).policyRef).toBe('override.deny')
    expect((overrideDeny as HarnessToolError).approvalDecision).toBe('deny')
    expect(events[1]?.payload).toMatchObject({ decision: 'deny', policyRef: 'override.deny', reason: 'auth.tier.read-only' })
  })

  test('send 风险级：声明 allow/覆盖 allow 都逐次 ask，事件与错误携带 riskTier/policyRef', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-once' as const)
    const { events, sink } = collector()
    const execution = await pipeline.begin({
      tool: fakeTool({ policy: 'allow', riskTier: 'send' }),
      input: {},
      client: 'desktop',
      sessionId: 'sess-send',
      agentRunId: 'run-send',
      events: sink,
      consent,
      policyOverride: 'allow',
      policyReason: 'auth.tier.full-access',
      prepare: () => 'prepared',
    })
    expect(execution.policy).toBe('ask')
    expect(execution.call.policy).toBe('allow')
    expect(execution.call.policyRef).toBe('risk.send')
    expect(execution.call.riskTier).toBe('send')
    expect(consent).toHaveBeenCalledTimes(1)
    expect(consent.mock.calls[0]?.[0]).toMatchObject({
      toolId: 'tool.test',
      reason: 'policy.ask',
      client: 'desktop',
      sessionId: 'sess-send',
      agentRunId: 'run-send',
    })
    await execution.execute(async () => 'sent')
    expect(events.map((event) => event.kind)).toEqual(['tool/call', 'tool/approval', 'tool/result'])
    expect(events[0]?.payload).toMatchObject({ policy: 'allow', policyRef: 'risk.send', riskTier: 'send' })
    expect(events[1]?.payload).toMatchObject({
      decision: 'allowed-once',
      policy: 'allow',
      policyRef: 'risk.send',
      riskTier: 'send',
    })

    const rejectedConsent = vi.fn(async () => 'rejected' as const)
    const rejectedEvents = collector()
    const rejected = await pipeline.begin({
      tool: fakeTool({ policy: 'ask', riskTier: 'send' }),
      input: {},
      client: 'desktop',
      events: rejectedEvents.sink,
      consent: rejectedConsent,
      prepare: () => 'prepared',
    }).catch((reason: unknown) => reason)
    expect((rejected as HarnessToolError).code).toBe('TOOL_APPROVAL_REJECTED')
    expect((rejected as HarnessToolError).policyRef).toBe('risk.send')
    expect((rejected as HarnessToolError).toolCallId).toBe(rejectedEvents.events[0]?.payload.callId)
    expect((rejected as HarnessToolError).approvalDecision).toBe('rejected')
  })

  test('send 工具收到 allowed-session 时降级为 allowed-once，不写会话放行表，第二次仍弹审批', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-session' as const)
    const { events, sink } = collector()
    const run = () => pipeline.begin({
      tool: fakeTool({ policy: 'ask', riskTier: 'send' }),
      input: {},
      client: 'desktop',
      sessionId: 'sess-send',
      events: sink,
      consent,
      prepare: () => 'prepared',
    })
    const first = await run()
    expect(first.policy).toBe('ask')
    expect(first.decision).toBe('allowed-once')
    await first.execute(async () => 'first')
    const second = await run()
    expect(second.policy).toBe('ask')
    expect(second.decision).toBe('allowed-once')
    await second.execute(async () => 'second')
    expect(consent).toHaveBeenCalledTimes(2)
    const approvals = events.filter((event) => event.kind === 'tool/approval')
    expect(approvals).toHaveLength(2)
    expect(approvals.every((event) => event.payload.decision === 'allowed-once')).toBe(true)
    expect(approvals.every((event) => event.payload.policyRef === 'risk.send')).toBe(true)
  })

  test('非 send 工具 allowed-session 写入会话放行表：第二次命中 session.grant 且不弹审批', async () => {
    const pipeline = new ToolExecutionPipeline()
    const consent = vi.fn(async () => 'allowed-session' as const)
    const run = () => pipeline.begin({
      tool: fakeTool({ policy: 'ask', riskTier: 'write' }),
      input: {},
      client: 'desktop',
      sessionId: 'sess-grant',
      events: collector().sink,
      consent,
      prepare: () => 'prepared',
    })
    const first = await run()
    expect(first.policy).toBe('ask')
    expect(first.call.policyRef).toBe('policy.declared.ask')
    await first.execute(async () => 'first')
    const secondEvents = collector()
    const second = await pipeline.begin({
      tool: fakeTool({ policy: 'ask', riskTier: 'write' }),
      input: {},
      client: 'desktop',
      sessionId: 'sess-grant',
      events: secondEvents.sink,
      consent,
      prepare: () => 'prepared',
    })
    expect(second.policy).toBe('allow')
    expect(second.call.policyRef).toBe('session.grant')
    expect(secondEvents.events.map((event) => event.kind)).toEqual(['tool/call'])
    expect(consent).toHaveBeenCalledTimes(1)
  })

  test('策略端口接管求值：请求字段完整透传，治理 deny 不可被 override allow 绕过', async () => {
    const seen: ToolPolicyRequest[] = []
    const policy: ToolPolicyPort = {
      evaluate(request) {
        seen.push(request)
        if (request.toolId === 'quota-tool') return { decision: 'deny', policyRef: 'policy.quota.run-calls' }
        return { decision: 'ask', policyRef: 'policy.egress.send-denied' }
      },
    }
    const pipeline = new ToolExecutionPipeline({ policy })
    const consent = vi.fn(async () => 'allowed-once' as const)
    const allowed = await pipeline.begin({
      tool: fakeTool({ policy: 'allow', riskTier: 'send' }),
      input: {},
      client: 'desktop',
      sessionId: 'sess-p',
      agentRunId: 'run-p',
      events: collector().sink,
      consent,
      policyOverride: 'allow',
      policyReason: 'auth.tier.full-access',
      planReadOnly: true,
      prepare: () => 'prepared',
    })
    expect(seen[0]).toEqual({
      toolId: 'tool.test',
      declared: 'allow',
      riskTier: 'send',
      planReadOnly: true,
      override: 'allow',
      overrideReason: 'auth.tier.full-access',
      sessionGrant: false,
      client: 'desktop',
      sessionId: 'sess-p',
      agentRunId: 'run-p',
    })
    expect(allowed.policy).toBe('ask')
    expect(allowed.call.policyRef).toBe('policy.egress.send-denied')
    expect(consent).toHaveBeenCalledTimes(1)

    const quotaError = await pipeline.begin({
      tool: fakeTool({ id: 'quota-tool', policy: 'allow' }),
      input: {},
      client: 'desktop',
      policyOverride: 'allow',
      prepare: () => 'prepared',
    }).catch((reason: unknown) => reason)
    expect((quotaError as HarnessToolError).code).toBe('TOOL_APPROVAL_REJECTED')
    expect((quotaError as HarnessToolError).policyRef).toBe('policy.quota.run-calls')
    expect((quotaError as HarnessToolError).approvalDecision).toBe('deny')
    expect(seen[1]?.override).toBe('allow')
  })
})
