/**
 * 1138（W2.4）：领域策略规则 DSL 的最小可用集与纯函数求值。
 *
 * 规则只做「声明式硬约束」：按 toolId / toolPrefix / riskTier / client 匹配工具调用，
 * 产出 `deny` 或 `ask`，并携带稳定 `policyRef`（审计行与工具错误归因用）。
 * 求值只发生在 `ctx.policy` 的治理评估器链内，不提供第二套策略入口。
 *
 * 缺字段/越界值整条规则拒绝加载（调用方必须把 `rejected` 暴露为告警，fail closed）；
 * 同一 id 重复时只收第一条。冲突时 `deny` 优先于 `ask`，同级取配置顺序靠前者。
 */

export const POLICY_RULE_SEVERITIES = ['hard'] as const
export type PolicyRuleSeverity = (typeof POLICY_RULE_SEVERITIES)[number]

export const POLICY_RULE_EFFECTS = ['deny', 'ask'] as const
export type PolicyRuleEffect = (typeof POLICY_RULE_EFFECTS)[number]

/** 与 `harness-tool` 的 `TOOL_RISK_TIERS` 同闭集；domain 零依赖故本地声明。 */
export const POLICY_RULE_RISK_TIERS = ['read', 'draft', 'write', 'send'] as const

export interface PolicyRuleMatch {
  toolId?: string
  toolPrefix?: string
  riskTier?: string
  client?: string
}

export interface PolicyRule {
  id: string
  version: string
  owner: string
  severity: PolicyRuleSeverity
  effect: PolicyRuleEffect
  match: PolicyRuleMatch
  message: string
  citation: string
  /** 稳定归因标识；缺省 `rule.<id>`。 */
  policyRef: string
}

export interface PolicyRuleRejection {
  index: number
  id?: string
  reason: string
}

export interface NormalizedPolicyRules {
  rules: PolicyRule[]
  rejected: PolicyRuleRejection[]
}

export interface PolicyRuleRequest {
  toolId: string
  riskTier?: string
  client?: string
}

export interface PolicyRuleVerdict {
  decision: PolicyRuleEffect
  effect: PolicyRuleEffect
  policyRef: string
  ruleId: string
  message: string
  citation: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/** 归一化并校验规则集：非法单条拒绝（带原因），不拖垮其它规则，也不静默放行。 */
export function normalizePolicyRules(raw: unknown): NormalizedPolicyRules {
  if (raw === undefined || raw === null) return { rules: [], rejected: [] }
  if (!Array.isArray(raw)) {
    return { rules: [], rejected: [{ index: -1, reason: 'policy.rules 必须是数组' }] }
  }
  const rules: PolicyRule[] = []
  const rejected: PolicyRuleRejection[] = []
  const seenIds = new Set<string>()
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index]
    if (!isRecord(item)) {
      rejected.push({ index, reason: '规则必须是对象' })
      continue
    }
    const id = nonEmpty(item.id)
    const partialId = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : undefined
    const reject = (reason: string): void => {
      rejected.push({ index, ...(partialId ? { id: partialId } : {}), reason })
    }
    if (!id) { reject('缺少 id'); continue }
    if (seenIds.has(id)) { reject(`规则 id 重复：${id}`); continue }
    const version = nonEmpty(item.version)
    if (!version) { reject('缺少 version'); continue }
    const owner = nonEmpty(item.owner)
    if (!owner) { reject('缺少 owner'); continue }
    if (typeof item.severity !== 'string' || !(POLICY_RULE_SEVERITIES as readonly string[]).includes(item.severity)) {
      reject(`severity 必须是 ${POLICY_RULE_SEVERITIES.join('/')}`)
      continue
    }
    if (typeof item.effect !== 'string' || !(POLICY_RULE_EFFECTS as readonly string[]).includes(item.effect)) {
      reject(`effect 必须是 ${POLICY_RULE_EFFECTS.join('/')}`)
      continue
    }
    const message = nonEmpty(item.message)
    if (!message) { reject('缺少 message'); continue }
    const citation = nonEmpty(item.citation)
    if (!citation) { reject('缺少 citation'); continue }
    if (!isRecord(item.match)) { reject('match 必须是对象'); continue }
    const match: PolicyRuleMatch = {}
    const toolId = nonEmpty(item.match.toolId)
    if (toolId) match.toolId = toolId
    const toolPrefix = nonEmpty(item.match.toolPrefix)
    if (toolPrefix) match.toolPrefix = toolPrefix
    const client = nonEmpty(item.match.client)
    if (client) match.client = client
    if (item.match.riskTier !== undefined) {
      if (typeof item.match.riskTier !== 'string'
        || !(POLICY_RULE_RISK_TIERS as readonly string[]).includes(item.match.riskTier)) {
        reject(`match.riskTier 必须是 ${POLICY_RULE_RISK_TIERS.join('/')}`)
        continue
      }
      match.riskTier = item.match.riskTier
    }
    if (Object.keys(match).length === 0) {
      reject('match 至少包含 toolId/toolPrefix/riskTier/client 之一')
      continue
    }
    const policyRef = nonEmpty(item.policyRef) ?? `rule.${id}`
    seenIds.add(id)
    rules.push({
      id,
      version,
      owner,
      severity: item.severity as PolicyRuleSeverity,
      effect: item.effect as PolicyRuleEffect,
      match,
      message,
      citation,
      policyRef,
    })
  }
  return { rules, rejected }
}

/** 规则匹配：所有给出的条件都需命中（AND）；未给出的维度不限制。 */
export function matchPolicyRule(rule: PolicyRule, request: PolicyRuleRequest): boolean {
  if (rule.match.toolId && rule.match.toolId !== request.toolId) return false
  if (rule.match.toolPrefix && !request.toolId.startsWith(rule.match.toolPrefix)) return false
  if (rule.match.riskTier && rule.match.riskTier !== (request.riskTier ?? 'write')) return false
  if (rule.match.client && rule.match.client !== request.client) return false
  return true
}

/** 按配置顺序求值：`deny` 优先于 `ask`，同级取首条命中；无命中返回 null。 */
export function evaluatePolicyRules(
  rules: readonly PolicyRule[],
  request: PolicyRuleRequest,
): PolicyRuleVerdict | null {
  let ask: PolicyRuleVerdict | null = null
  for (const rule of rules) {
    if (!matchPolicyRule(rule, request)) continue
    const verdict: PolicyRuleVerdict = {
      decision: rule.effect,
      effect: rule.effect,
      policyRef: rule.policyRef,
      ruleId: rule.id,
      message: rule.message,
      citation: rule.citation,
    }
    if (rule.effect === 'deny') return verdict
    if (!ask) ask = verdict
  }
  return ask
}
