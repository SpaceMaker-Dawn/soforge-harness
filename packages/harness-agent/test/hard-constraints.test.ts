import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateToolPolicy, resolveWorkspaceReadPath } from '@soforge/harness-tool'
import { AgentError } from '../src/preset.ts'
import { AgentCircuitBreaker } from '../src/circuit-breaker.ts'
import { resolveLongTaskPolicy } from '../src/long-task.ts'

/**
 * 1138（W2.4）：硬约束用例集（HC-01/02/05/07/08）——不依赖任何 Skill 目录即应全绿。
 */

test('HC-01 计划只读不可被覆盖放行', () => {
  const decision = evaluateToolPolicy({
    toolId: 'image.t2i',
    declared: 'allow',
    riskTier: 'read',
    planReadOnly: true,
    override: 'allow',
    overrideReason: '试图在规划态放行',
  })
  assert.equal(decision.decision, 'deny')
  assert.equal(decision.policyRef, 'plan.read-only')
})

test('HC-02 send 风险工具恒逐次审批不可会话放行', () => {
  const withoutOverride = evaluateToolPolicy({
    toolId: 'mail.send',
    declared: 'allow',
    riskTier: 'send',
    sessionGrant: true,
  })
  assert.equal(withoutOverride.decision, 'ask')
  assert.equal(withoutOverride.policyRef, 'risk.send')

  const withOverrideAllow = evaluateToolPolicy({
    toolId: 'mail.send',
    declared: 'allow',
    riskTier: 'send',
    override: 'allow',
    overrideReason: '试图绕过逐次审批',
    sessionGrant: true,
  })
  assert.equal(withOverrideAllow.decision, 'ask')
  assert.equal(withOverrideAllow.policyRef, 'risk.send')
})

test('HC-05 只读工作区路径越界拒绝', () => {
  assert.equal(resolveWorkspaceReadPath('docs/a.md', ['docs']).ok, true)
  assert.equal(resolveWorkspaceReadPath('docs/a.md', ['other']).ok, false)
  assert.equal(resolveWorkspaceReadPath('../secret.txt', ['docs']).ok, false)
  assert.equal(resolveWorkspaceReadPath('/etc/passwd', ['docs']).ok, false)
  assert.equal(resolveWorkspaceReadPath('C:\\Windows\\win.ini', ['docs']).ok, false)
  assert.equal(resolveWorkspaceReadPath('docs/a.md', []).ok, false)
  assert.equal(resolveWorkspaceReadPath('docs/a.md', ['../docs']).ok, false)
})

test('HC-07 长任务策略缺省与越界 fail-closed', () => {
  const defaults = resolveLongTaskPolicy(undefined)
  assert.equal(defaults.maxTurns, 24)
  assert.equal(defaults.unitChars, 1200)
  assert.deepEqual(defaults.readScope, [])
  assert.equal(defaults.progressMode, 'unit')

  const outOfRange = resolveLongTaskPolicy({
    maxTurns: 9999,
    unitChars: -1,
    readScope: ['../etc', 'C:\\secret'],
    progressMode: 'step' as never,
  })
  assert.equal(outOfRange.maxTurns, 24)
  assert.equal(outOfRange.unitChars, 1200)
  assert.deepEqual(outOfRange.readScope, [])
  assert.equal(outOfRange.progressMode, 'unit')

  const custom = resolveLongTaskPolicy({ maxTurns: 5, unitChars: 100, readScope: ['docs'], progressMode: 'off' })
  assert.deepEqual(custom, { maxTurns: 5, unitChars: 100, readScope: ['docs'], progressMode: 'off' })
})

test('HC-08 权限拒绝与约束违例即时熔断', () => {
  const rejected = new AgentCircuitBreaker().recordFailure('image.t2i', new AgentError('TOOL_APPROVAL_REJECTED', '用户拒绝'))
  assert.equal(rejected.tripped, true)
  assert.equal(rejected.immediate, true)
  assert.equal(rejected.count, 1)

  const violating = new AgentCircuitBreaker().recordFailure(
    'mail.send',
    Object.assign(new Error('违反约束'), { code: 'CONSTRAINT_VIOLATION' }),
  )
  assert.equal(violating.tripped, true)
  assert.equal(violating.immediate, true)

  // 瞬时失败不即时熔断，连续失败达到阈值（默认 3）才熔断
  const breaker = new AgentCircuitBreaker()
  const first = breaker.recordFailure('image.t2i', new AgentError('service_unavailable', '服务暂不可用'))
  assert.equal(first.tripped, false)
  assert.equal(first.immediate, false)
  const second = breaker.recordFailure('image.t2i', new AgentError('service_unavailable', '服务暂不可用'))
  assert.equal(second.tripped, false)
  const third = breaker.recordFailure('image.t2i', new AgentError('service_unavailable', '服务暂不可用'))
  assert.equal(third.tripped, true)
  assert.equal(third.immediate, false)
})
