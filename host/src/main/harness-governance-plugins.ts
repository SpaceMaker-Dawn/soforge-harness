import type {
  CompactionService,
  HarnessContext,
  HarnessPluginTable,
  PolicyEvaluator,
  PolicyEvaluationRequest,
  PolicyEvaluationResult,
  PolicyService,
  TerminationService,
} from '@soforge/harness-core'
import { evaluateToolPolicy, resolveToolRiskTier, type ToolRiskTier } from '@soforge/harness-tool'
import {
  DEFAULT_CONTEXT_ACTIVE_WINDOW,
  DEFAULT_CONTEXT_BUDGET_TOKENS,
  compactContextMessages,
  evaluatePolicyRules,
  normalizePolicyRules,
} from '@soforge/harness-domain'
import {
  DEFAULT_VERIFIER_ID,
  createDefaultVerifierRegistry,
  type AgentCompactionMessage,
  type AgentCompactionPort,
  type AgentCompactionResult,
  type AgentVerifier,
  type AgentVerifierLookup,
} from '@soforge/harness-agent'

/**
 * 1134 D-09：governance-core bundle 的 5 枚治理插件。
 *
 * - `policy-approval` 提供 `ctx.policy`：内置分层基础求值 + 已注册治理评估器（按注册顺序全部求值）；
 * - `policy-quota` / `policy-egress` 只向 `ctx.policy` 注册评估器，不提供第二个判定入口；
 * - `termination-verifier` 提供 `ctx.termination`（验证器注册表 + 内置 `default-no-tool-call`）；
 * - `context-compaction` 提供 `ctx.compaction`（配置面），纯函数压缩在 domain。
 */

/** 治理评估器异常时的失败关闭决策（不把治理故障当成 allow）。 */
const EVALUATOR_FAILED_REF = 'policy.evaluator.error'

export interface PolicyServiceOptions {
  /** 可注入额外评估器（测试/宿主扩展）；返回撤销句柄。 */
  evaluators?: readonly PolicyEvaluator[]
  /** 1135：`tools.riskTier` 覆盖表（只升不降；降级由 `resolveToolRiskTier` 拒绝并回落声明等级）。 */
  riskTiers?: Readonly<Record<string, string>>
  /** 1135：覆盖尝试降级被拒绝时的回调（同一 `toolId + requested` 只回调一次；回调失败不打断求值）。 */
  onRiskTierRejected?: (info: {
    toolId: string
    declared: ToolRiskTier
    requested: ToolRiskTier
    client: string
  }) => void
  /** 1138：`policy.rules` 原始配置（domain `normalizePolicyRules` 校验；非法条告警并丢弃）。 */
  rules?: readonly unknown[]
  /** 1138：规则命中 deny/ask 时的回调（宿主写审计行，带 `policyRef`；回调失败不打断求值）。 */
  onRuleViolation?: (info: {
    ruleId: string
    policyRef: string
    effect: 'deny' | 'ask'
    message: string
    citation: string
    toolId: string
    client: string
  }) => void
}

/** 1135：治理插件装配选项（与 `PolicyServiceOptions` 同形；零参仍可调用）。 */
export type GovernancePluginOptions = PolicyServiceOptions

/** 构造 `ctx.policy`：基础分层求值 + 治理评估器（allow 视为不参与，取最强决策）。 */
export function createPolicyService(options: PolicyServiceOptions = {}): PolicyService {
  const evaluators: PolicyEvaluator[] = [...(options.evaluators ?? [])]
  // 1138：领域规则集归一化（非法条告警并拒绝加载；不静默放行）。规则在评估器链之后参与聚合，deny 优先。
  const ruleSet = normalizePolicyRules(options.rules)
  for (const rejection of ruleSet.rejected) {
    console.warn(`[harness] policy rule rejected at index ${rejection.index}${rejection.id ? ` (${rejection.id})` : ''}: ${rejection.reason}`)
  }
  // 1135 D-01：降级拒绝回调按 `toolId + requested` 去重（同一组合只回调一次；服务实例内闭包）。
  const rejectedNotified = new Set<string>()
  return {
    evaluate(request: PolicyEvaluationRequest): PolicyEvaluationResult {
      // 1135 D-01：声明等级叠加 `tools.riskTier` 覆盖，得到有效风险等级（升级生效、降级拒绝）。
      const resolution = resolveToolRiskTier({
        toolId: request.toolId,
        declared: request.riskTier,
        overrides: options.riskTiers,
      })
      const effective = resolution.riskTier
      if (resolution.rejected) {
        const key = `${request.toolId}\u0000${resolution.rejected.requested}`
        if (!rejectedNotified.has(key)) {
          rejectedNotified.add(key)
          try {
            options.onRiskTierRejected?.({
              toolId: request.toolId,
              declared: resolution.rejected.declared,
              requested: resolution.rejected.requested,
              client: request.client,
            })
          } catch {
            // 回调失败不打断求值
          }
        }
      }
      // 1135：治理评估器按有效风险等级求值（`policy-egress` 等按有效等级的 `send` 判断）。
      const effectiveRequest: PolicyEvaluationRequest = { ...request, riskTier: effective }
      const governance: { decision: 'allow' | 'ask' | 'deny'; policyRef: string }[] = []
      for (const evaluator of evaluators) {
        let outcome: PolicyEvaluationResult | null | undefined
        try {
          outcome = evaluator(effectiveRequest)
        } catch {
          outcome = { decision: 'deny', policyRef: EVALUATOR_FAILED_REF }
        }
        if (!outcome || outcome.decision === 'allow') continue
        governance.push(outcome)
      }
      // 1138：领域规则经同一 `ctx.policy` 求值；命中即写审计回调（带稳定 policyRef），失败不打断求值。
      const ruleVerdict = evaluatePolicyRules(ruleSet.rules, {
        toolId: request.toolId,
        riskTier: effective,
        ...(request.client ? { client: request.client } : {}),
      })
      if (ruleVerdict) {
        governance.push({ decision: ruleVerdict.decision, policyRef: ruleVerdict.policyRef })
        try {
          options.onRuleViolation?.({
            ruleId: ruleVerdict.ruleId,
            policyRef: ruleVerdict.policyRef,
            effect: ruleVerdict.effect,
            message: ruleVerdict.message,
            citation: ruleVerdict.citation,
            toolId: request.toolId,
            client: request.client,
          })
        } catch {
          // 回调失败不打断求值
        }
      }
      const evaluated = evaluateToolPolicy({
        toolId: request.toolId,
        declared: request.declared,
        riskTier: effective,
        ...(request.planReadOnly ? { planReadOnly: true } : {}),
        ...(request.override ? { override: request.override } : {}),
        ...(request.overrideReason ? { overrideReason: request.overrideReason } : {}),
        ...(request.sessionGrant ? { sessionGrant: true } : {}),
        governance,
      })
      return { decision: evaluated.decision, policyRef: evaluated.policyRef, riskTier: effective }
    },
    register(evaluator: PolicyEvaluator): () => void {
      evaluators.push(evaluator)
      return () => {
        const index = evaluators.indexOf(evaluator)
        if (index >= 0) evaluators.splice(index, 1)
      }
    },
  }
}

/** `policy-quota` 评估器：同一运行工具调用数达到配置上界后 deny（缺省配置＝不启用）。 */
export function createQuotaEvaluator(maxToolCallsPerRun: unknown): PolicyEvaluator | null {
  if (typeof maxToolCallsPerRun !== 'number' || !Number.isFinite(maxToolCallsPerRun)) return null
  const counts = new Map<string, number>()
  return (request: PolicyEvaluationRequest) => {
    const runId = request.agentRunId
    if (!runId) return null
    const used = counts.get(runId) ?? 0
    if (used >= maxToolCallsPerRun) {
      return { decision: 'deny', policyRef: 'policy.quota.run-calls' }
    }
    counts.set(runId, used + 1)
    return null
  }
}

/** `policy-egress` 评估器：`denySend` 开启且工具风险级为 `send` 时逐次审批（ask）。 */
export function createEgressEvaluator(denySend: unknown): PolicyEvaluator | null {
  if (denySend !== true) return null
  return (request: PolicyEvaluationRequest) => {
    if (request.riskTier !== 'send') return null
    return { decision: 'ask', policyRef: 'policy.egress.send-denied' }
  }
}

/** 把 harness-agent 验证器包装成 core 端口形制（只做结构适配，不改判定）。 */
function toCoreVerifier(verifier: AgentVerifier): NonNullable<ReturnType<TerminationService['get']>> {
  return {
    id: verifier.id,
    verify: async (request) => {
      const outcome = await verifier.verify(request)
      return {
        passed: outcome.passed,
        ...(outcome.retryable === undefined ? {} : { retryable: outcome.retryable }),
        ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
        ...(outcome.evidence === undefined ? {} : { evidence: { ...outcome.evidence } }),
      }
    },
  }
}

/** 把 core 验证器还原成 harness-agent 形制（供执行器查询面消费）。 */
export function toAgentVerifier(verifier: NonNullable<ReturnType<TerminationService['get']>>): AgentVerifier {
  return {
    id: verifier.id,
    verify: async (request) => {
      const outcome = await verifier.verify(request)
      return {
        passed: outcome.passed,
        ...(outcome.retryable === undefined ? {} : { retryable: outcome.retryable }),
        ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
        ...(outcome.evidence === undefined ? {} : { evidence: { ...outcome.evidence } }),
      }
    },
  }
}

/** 构造 `ctx.termination`：默认验证器注册表 + 可配默认验证器 id。 */
export function createTerminationService(defaultVerifierId?: unknown): TerminationService {
  const registry = createDefaultVerifierRegistry()
  const configured =
    typeof defaultVerifierId === 'string' && defaultVerifierId.trim()
      ? defaultVerifierId.trim()
      : DEFAULT_VERIFIER_ID
  return {
    register: (verifier) => registry.register(toAgentVerifier(verifier)),
    get: (id) => {
      const found = registry.get(id)
      return found ? toCoreVerifier(found) : undefined
    },
    ids: () => registry.ids(),
    defaultVerifierId: () => configured,
  }
}

/** 从 `ctx.termination` 懒构造执行器验证器查询面（治理插件未就绪时按无验证器回落默认）。 */
export function createVerifierLookup(readTermination: () => TerminationService | undefined): AgentVerifierLookup {
  const fallback = createDefaultVerifierRegistry()
  return {
    get(id: string) {
      const service = readTermination()
      if (!service) return fallback.get(id)
      const found = service.get(id)
      return found ? toAgentVerifier(found) : undefined
    },
    defaultVerifierId() {
      return readTermination()?.defaultVerifierId() ?? fallback.defaultVerifierId()
    },
  }
}

/** 构造 `ctx.compaction` 配置面：非法数值按默认回落（失败关闭：配置不可信也不放宽预算）。 */
export function createCompactionService(config: Record<string, unknown> = {}): CompactionService {
  const budgetTokens =
    typeof config.budgetTokens === 'number' && Number.isFinite(config.budgetTokens) && config.budgetTokens > 0
      ? config.budgetTokens
      : DEFAULT_CONTEXT_BUDGET_TOKENS
  const activeWindow =
    typeof config.activeWindow === 'number'
    && Number.isFinite(config.activeWindow)
    && Number.isInteger(config.activeWindow)
    && config.activeWindow >= 0
      ? config.activeWindow
      : DEFAULT_CONTEXT_ACTIVE_WINDOW
  return {
    enabled: config.enabled !== false,
    budgetTokens,
    activeWindow,
  }
}

/** 从 `ctx.compaction` 与 domain 纯函数组装 Agent 循环压缩端口（懒读取服务）。 */
export function createCompactionPort(readCompaction: () => CompactionService | undefined): AgentCompactionPort {
  const current = () => readCompaction()
  return {
    get enabled() {
      return current()?.enabled ?? false
    },
    get budgetTokens() {
      return current()?.budgetTokens ?? DEFAULT_CONTEXT_BUDGET_TOKENS
    },
    get activeWindow() {
      return current()?.activeWindow ?? DEFAULT_CONTEXT_ACTIVE_WINDOW
    },
    compact(
      messages: readonly AgentCompactionMessage[],
      config: { budgetTokens: number; activeWindow: number },
    ): AgentCompactionResult {
      const result = compactContextMessages(
        messages.map((message) => ({ role: message.role, content: message.content })),
        { budgetTokens: config.budgetTokens, activeWindow: config.activeWindow },
      )
      return {
        compacted: result.compacted,
        ...(result.reason ? { reason: result.reason } : {}),
        ...(result.missingProtected ? { missingProtected: result.missingProtected } : {}),
        messages: result.messages.map((message) => ({ role: message.role, content: message.content })),
        dropped: result.dropped,
        tokensBefore: result.tokensBefore,
        tokensAfter: result.tokensAfter,
        protectedKeys: result.protectedKeys,
      }
    },
  }
}

function configOf(config: unknown): Record<string, unknown> {
  return config && typeof config === 'object' && !Array.isArray(config)
    ? (config as Record<string, unknown>)
    : {}
}

/** 5 枚治理插件的宿主实现（governance-core bundle）；1135：可接 `riskTiers`/`onRiskTierRejected`，零参仍可调用。 */
export function createGovernancePlugins(options: PolicyServiceOptions = {}): HarnessPluginTable {
  return {
    'policy-approval': {
      component: {
        name: 'policy-approval',
        apply(ctx: HarnessContext) {
          ctx.provide('policy', createPolicyService(options))
        },
      },
    },
    'policy-quota': {
      component: {
        name: 'policy-quota',
        inject: ['policy'],
        apply(ctx: HarnessContext, rawConfig?: unknown) {
          const evaluator = createQuotaEvaluator(configOf(rawConfig).maxToolCallsPerRun)
          if (!evaluator) return
          const unregister = ctx.policy!.register(evaluator)
          ctx.effect(() => unregister)
        },
      },
    },
    'policy-egress': {
      component: {
        name: 'policy-egress',
        inject: ['policy'],
        apply(ctx: HarnessContext, rawConfig?: unknown) {
          const evaluator = createEgressEvaluator(configOf(rawConfig).denySend)
          if (!evaluator) return
          const unregister = ctx.policy!.register(evaluator)
          ctx.effect(() => unregister)
        },
      },
    },
    'termination-verifier': {
      component: {
        name: 'termination-verifier',
        apply(ctx: HarnessContext, rawConfig?: unknown) {
          ctx.provide('termination', createTerminationService(configOf(rawConfig).defaultVerifierId))
        },
      },
    },
    'context-compaction': {
      component: {
        name: 'context-compaction',
        apply(ctx: HarnessContext, rawConfig?: unknown) {
          const service = createCompactionService(configOf(rawConfig))
          ctx.provide('compaction', service)
        },
      },
    },
  }
}
