import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_LONG_TASK_MAX_TURNS,
  DEFAULT_LONG_TASK_PROGRESS_MODE,
  DEFAULT_LONG_TASK_UNIT_CHARS,
  longTaskBudgetProblem,
  longTaskPolicyProblems,
  longTaskRulesOf,
  resolveLongTaskPolicy,
} from '../src/long-task.ts'

/**
 * Agent Long Task 规范：策略解析、声明校验、预算联算与规则文本的纯函数判据。
 */
test('默认策略：maxTurns 24 / unitChars 1200 / readScope 空 / progressMode unit', () => {
  const policy = resolveLongTaskPolicy(undefined)
  assert.equal(policy.maxTurns, DEFAULT_LONG_TASK_MAX_TURNS)
  assert.equal(policy.unitChars, DEFAULT_LONG_TASK_UNIT_CHARS)
  assert.equal(policy.progressMode, DEFAULT_LONG_TASK_PROGRESS_MODE)
  assert.deepEqual(policy.readScope, [])
})

test('合法覆写生效；非法字段按字段回落默认，readScope 非法整表清空（fail closed）', () => {
  const full = resolveLongTaskPolicy({
    maxTurns: 18,
    unitChars: 1200,
    readScope: ['outputs/articles', 'outputs/articles'],
    progressMode: 'unit',
  })
  assert.deepEqual(full, {
    maxTurns: 18,
    unitChars: 1200,
    readScope: ['outputs/articles'],
    progressMode: 'unit',
  })
  const fallback = resolveLongTaskPolicy({
    maxTurns: 0,
    unitChars: -3,
    readScope: ['../secret'],
    progressMode: 'often' as never,
  })
  assert.equal(fallback.maxTurns, DEFAULT_LONG_TASK_MAX_TURNS)
  assert.equal(fallback.unitChars, DEFAULT_LONG_TASK_UNIT_CHARS)
  assert.equal(fallback.progressMode, DEFAULT_LONG_TASK_PROGRESS_MODE)
  assert.deepEqual(fallback.readScope, [])
})

test('声明校验：四键闭集、整数范围、进度档位、readScope 相对路径', () => {
  assert.deepEqual(longTaskPolicyProblems(undefined), [])
  assert.deepEqual(longTaskPolicyProblems({ maxTurns: 18, unitChars: 1200, readScope: ['outputs/articles'], progressMode: 'unit' }), [])
  assert.ok(longTaskPolicyProblems({ maxTurns: 1.5 }).some((item) => /maxTurns/.test(item)))
  assert.ok(longTaskPolicyProblems({ maxTurns: 501 }).some((item) => /maxTurns/.test(item)))
  assert.ok(longTaskPolicyProblems({ unitChars: 0 }).some((item) => /unitChars/.test(item)))
  assert.ok(longTaskPolicyProblems({ progressMode: 'auto' }).some((item) => /progressMode/.test(item)))
  assert.ok(longTaskPolicyProblems({ readScope: ['/abs'] }).some((item) => /readScope/.test(item)))
  assert.ok(longTaskPolicyProblems({ readScope: ['a\\b'] }).some((item) => /readScope/.test(item)))
  assert.ok(longTaskPolicyProblems({ unknownKey: 1 }).some((item) => /未知键/.test(item)))
})

test('预算联算：单元数 ceil(total/unitChars) ≤ maxTurns，超出给可读提示', () => {
  const policy = resolveLongTaskPolicy({ maxTurns: 10, unitChars: 1200 })
  assert.equal(longTaskBudgetProblem(12_000, policy), null)
  assert.match(longTaskBudgetProblem(12_001, policy) ?? '', /11 个交付单元/)
  assert.match(longTaskBudgetProblem(12_001, policy) ?? '', /预算 10 轮/)
  assert.equal(longTaskBudgetProblem(0, policy), null)
})

test('规则文本注入预算/单元体量/读取白名单/进度档位，并保留核心纪律措辞', () => {
  const withScope = longTaskRulesOf(resolveLongTaskPolicy({
    maxTurns: 7,
    unitChars: 900,
    readScope: ['outputs/articles'],
    progressMode: 'step',
  }))
  assert.match(withScope, /长任务分步推进/)
  assert.match(withScope, /最多 7 轮/)
  assert.match(withScope, /约 900 字/)
  assert.match(withScope, /outputs\/articles/)
  assert.match(withScope, /read_workspace/)
  assert.match(withScope, /每个步骤与交付单元边界都回报/)
  assert.match(withScope, /一轮只写一章、只出一张图/)
  const noScope = longTaskRulesOf(resolveLongTaskPolicy({ progressMode: 'off' }))
  assert.match(noScope, /不要尝试调用 read_workspace/)
  assert.match(noScope, /关闭进度事件推送/)
  const reporting = longTaskRulesOf(resolveLongTaskPolicy({ unitChars: 800 }), { unitReporting: true })
  assert.match(reporting, /artifactPath/)
  assert.match(reporting, /产物不存在则完成会被拒/)
  assert.doesNotMatch(noScope, /artifactPath/)
})
