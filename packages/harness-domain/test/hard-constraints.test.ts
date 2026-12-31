import test from 'node:test'
import assert from 'node:assert/strict'
import {
  HARD_CONSTRAINTS,
  HARD_CONSTRAINT_OWNER_LAYERS,
  evaluatePolicyRules,
  matchPolicyRule,
  normalizePolicyRules,
  type PolicyRule,
} from '../src/index.ts'

/**
 * 1138（W2.4）：领域规则纯函数与硬约束登记表回归。
 */

const baseRule = {
  id: 'no-email',
  version: '1.0.0',
  owner: 'governance',
  severity: 'hard',
  effect: 'deny',
  match: { toolId: 'mail.send' },
  message: '禁止发送外部邮件',
  citation: 'SEC-03',
}

test('HC-03 规则匹配 deny 优先且 policyRef 稳定', () => {
  const askRule = {
    ...baseRule,
    id: 'ask-mail',
    effect: 'ask',
    match: { toolPrefix: 'mail.' },
    policyRef: 'rule.ask-mail',
  }
  const normalized = normalizePolicyRules([askRule, baseRule])
  assert.equal(normalized.rejected.length, 0)
  const rules = normalized.rules
  assert.equal(rules.length, 2)
  assert.equal(rules[1]!.policyRef, 'rule.no-email', '缺省 policyRef 应为 rule.<id>')

  // 同一调用同时命中 ask 与 deny：deny 优先；顺序颠倒仍 deny 优先
  const denyFirst = evaluatePolicyRules(rules, { toolId: 'mail.send', riskTier: 'send', client: 'desktop' })
  assert.equal(denyFirst?.decision, 'deny')
  assert.equal(denyFirst?.policyRef, 'rule.no-email')
  const reversed = evaluatePolicyRules([...rules].reverse(), { toolId: 'mail.send', riskTier: 'send', client: 'desktop' })
  assert.equal(reversed?.decision, 'deny')
  assert.equal(reversed?.policyRef, 'rule.no-email')

  // 只命中 ask
  const askOnly = evaluatePolicyRules(rules, { toolId: 'mail.draft', riskTier: 'draft', client: 'desktop' })
  assert.equal(askOnly?.decision, 'ask')
  assert.equal(askOnly?.policyRef, 'rule.ask-mail')
  assert.equal(askOnly?.message, baseRule.message)
  assert.equal(askOnly?.citation, baseRule.citation)

  // 未命中返回 null
  assert.equal(evaluatePolicyRules(rules, { toolId: 'image.t2i', riskTier: 'write', client: 'desktop' }), null)

  // 匹配维度：riskTier / client 精确，缺省 riskTier 按 write
  const clientRule: PolicyRule = {
    ...baseRule,
    id: 'desktop-only',
    match: { client: 'desktop', riskTier: 'write' },
  }
  assert.equal(matchPolicyRule(clientRule, { toolId: 'any', client: 'desktop' }), true)
  assert.equal(matchPolicyRule(clientRule, { toolId: 'any', client: 'mcp' }), false)
  assert.equal(matchPolicyRule(clientRule, { toolId: 'any', client: 'desktop', riskTier: 'read' }), false)
})

test('规则 DSL：缺字段/越界值/重复 id 整条拒绝加载，非法配置整表拒绝', () => {
  const ok = normalizePolicyRules([baseRule])
  assert.equal(ok.rules.length, 1)
  assert.equal(ok.rejected.length, 0)

  const rejectedCases: Array<[string, unknown, string]> = [
    ['缺 id', { ...baseRule, id: '' }, '缺少 id'],
    ['缺 version', { ...baseRule, version: undefined }, '缺少 version'],
    ['缺 owner', { ...baseRule, owner: ' ' }, '缺少 owner'],
    ['severity 越界', { ...baseRule, severity: 'soft' }, 'severity'],
    ['effect 越界', { ...baseRule, effect: 'allow' }, 'effect'],
    ['缺 message', { ...baseRule, message: '' }, '缺少 message'],
    ['缺 citation', { ...baseRule, citation: undefined }, '缺少 citation'],
    ['match 无约束', { ...baseRule, match: {} }, 'match 至少包含'],
    ['riskTier 越界', { ...baseRule, match: { riskTier: 'root' } }, 'match.riskTier'],
    ['match 非对象', { ...baseRule, match: [] }, 'match 必须是对象'],
  ]
  for (const [label, raw, reason] of rejectedCases) {
    const result = normalizePolicyRules([raw])
    assert.equal(result.rules.length, 0, `${label} 应被拒绝`)
    assert.equal(result.rejected.length, 1, `${label} 应有拒绝记录`)
    assert.ok(result.rejected[0]!.reason.includes(reason), `${label} 原因应含 ${reason}，实际 ${result.rejected[0]!.reason}`)
  }

  // 重复 id：只收第一条，后续同 id 拒绝
  const dup = normalizePolicyRules([baseRule, { ...baseRule, message: '第二条' }])
  assert.equal(dup.rules.length, 1)
  assert.equal(dup.rejected.length, 1)
  assert.ok(dup.rejected[0]!.reason.includes('重复'))

  // 非法配置（非数组）整体拒绝并给原因
  const nonArray = normalizePolicyRules({ rules: [baseRule] })
  assert.equal(nonArray.rules.length, 0)
  assert.equal(nonArray.rejected[0]!.index, -1)
  assert.ok(nonArray.rejected[0]!.reason.includes('数组'))

  // 合法与非法混排：坏条不拖垮好条
  const mixed = normalizePolicyRules([{ ...baseRule, id: '' }, { ...baseRule, id: 'good' }])
  assert.equal(mixed.rules.length, 1)
  assert.equal(mixed.rules[0]!.id, 'good')
  assert.equal(mixed.rejected.length, 1)
})

test('硬约束登记表：每条有归属层/强制点/判据，removableBySkill 恒为 false，id 唯一', () => {
  assert.ok(HARD_CONSTRAINTS.length >= 10, '硬约束登记不应退化')
  const ids = new Set<string>()
  for (const entry of HARD_CONSTRAINTS) {
    assert.match(entry.id, /^HC-\d{2}$/)
    assert.equal(ids.has(entry.id), false, `id 重复：${entry.id}`)
    ids.add(entry.id)
    assert.ok(entry.statement.trim().length > 0)
    assert.ok((HARD_CONSTRAINT_OWNER_LAYERS as readonly string[]).includes(entry.ownerLayer))
    assert.ok(entry.enforcement.file.trim().length > 0 && entry.enforcement.symbol.trim().length > 0)
    assert.ok(entry.criterion.file.trim().length > 0 && entry.criterion.testName.trim().length > 0)
    assert.equal(entry.removableBySkill, false)
  }
})
