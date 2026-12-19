import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AGENT_LONG_TASK_PROGRESS_MODES,
  DEFAULT_LONG_TASK_MAX_TURNS,
  DEFAULT_LONG_TASK_PROGRESS_MODE,
  DEFAULT_LONG_TASK_UNIT_CHARS,
  LONG_TASK_ESTIMATE_DEGRADED_REASONS,
  MAX_LONG_TASK_TURNS,
  MAX_LONG_TASK_UNIT_CHARS,
  estimateLongTaskBudget,
  isAgentLongTaskProgressMode,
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

test('启动前预算估算：可估算臂 / 越界提示臂复用 longTaskBudgetProblem', () => {
  const policy = { maxTurns: 2, unitChars: 100 }
  const ok = estimateLongTaskBudget({ policy, inputText: 'x'.repeat(150) })
  assert.deepEqual(ok, {
    estimatedTotalChars: 150,
    maxTurns: 2,
    unitChars: 100,
    budgetLimitChars: 200,
    estimatedUnits: 2,
    problem: null,
    degraded: null,
  })

  const over = estimateLongTaskBudget({ policy, inputText: 'x'.repeat(250) })
  assert.equal(over.estimatedTotalChars, 250)
  assert.equal(over.estimatedUnits, 3)
  assert.equal(over.budgetLimitChars, 200)
  assert.equal(over.degraded, null)
  assert.ok(over.problem, '250 字 / 2 轮 × 100 字应给出越界提示')
  assert.equal(over.problem, longTaskBudgetProblem(250, resolveLongTaskPolicy(policy)))

  // 与 payloadTextOf 同口径：首尾空白 trim 后计 UTF-16 码元长度；空尾随内容不清零有效长度
  const spaced = estimateLongTaskBudget({ policy, inputText: `  ${'字'.repeat(150)}  ` })
  assert.equal(spaced.estimatedTotalChars, 150)
  assert.equal(spaced.estimatedUnits, 2)
  assert.equal(spaced.problem, null)
})

test('启动前预算估算：三种退化原因、优先级与兜底策略上限', () => {
  assert.deepEqual([...LONG_TASK_ESTIMATE_DEGRADED_REASONS], ['no-long-task', 'empty-input', 'estimate-unavailable'])

  const defaultPolicy = estimateLongTaskBudget({ policy: null, inputText: 'x'.repeat(10) })
  assert.equal(defaultPolicy.degraded, 'no-long-task')
  assert.deepEqual(defaultPolicy, {
    estimatedTotalChars: null,
    maxTurns: DEFAULT_LONG_TASK_MAX_TURNS,
    unitChars: DEFAULT_LONG_TASK_UNIT_CHARS,
    budgetLimitChars: DEFAULT_LONG_TASK_MAX_TURNS * DEFAULT_LONG_TASK_UNIT_CHARS,
    estimatedUnits: null,
    problem: null,
    degraded: 'no-long-task',
  })
  assert.equal(defaultPolicy.budgetLimitChars, 28800)

  const empty = estimateLongTaskBudget({ policy: { maxTurns: 2, unitChars: 100 }, inputText: '   \n\t ' })
  assert.equal(empty.degraded, 'empty-input')
  assert.equal(empty.estimatedTotalChars, null)
  assert.equal(empty.estimatedUnits, null)
  assert.equal(empty.problem, null)
  assert.equal(empty.budgetLimitChars, 200)

  const noInput = estimateLongTaskBudget({ policy: { maxTurns: 2, unitChars: 100 }, inputText: null })
  assert.equal(noInput.degraded, 'estimate-unavailable')
  assert.equal(noInput.budgetLimitChars, 200)

  const readFailed = estimateLongTaskBudget({
    policy: { maxTurns: 2, unitChars: 100 },
    inputText: 'x'.repeat(50),
    policyReadFailure: true,
  })
  assert.equal(readFailed.degraded, 'estimate-unavailable')
  assert.equal(readFailed.estimatedTotalChars, null)
  assert.equal(readFailed.estimatedUnits, null)
  assert.equal(readFailed.problem, null)

  // 组合输入：estimate-unavailable 优先于 no-long-task；即使策略缺失仍回落到默认上限
  for (const combo of [
    estimateLongTaskBudget({ policy: null, inputText: null }),
    estimateLongTaskBudget({ policy: null, inputText: 'x', policyReadFailure: true }),
  ]) {
    assert.equal(combo.degraded, 'estimate-unavailable')
    assert.equal(combo.estimatedTotalChars, null)
    assert.equal(combo.estimatedUnits, null)
    assert.equal(combo.problem, null)
    assert.equal(combo.budgetLimitChars, DEFAULT_LONG_TASK_MAX_TURNS * DEFAULT_LONG_TASK_UNIT_CHARS)
  }

  // policy=null 先于空输入：未声明 longTask 时不得报 empty-input
  assert.equal(estimateLongTaskBudget({ policy: null, inputText: '   ' }).degraded, 'no-long-task')
  assert.equal(MAX_LONG_TASK_TURNS, 500)
  assert.equal(MAX_LONG_TASK_UNIT_CHARS, 200_000)
})

test('启动前预算估算不新增第五键：longTaskPolicyProblems 仍拒估算字段', () => {
  for (const key of ['estimatedTotalChars', 'estimatedUnits', 'budgetLimitChars', 'degraded']) {
    assert.ok(longTaskPolicyProblems({ [key]: 1 }).some((item) => /未知键/.test(item)))
  }
})

test('规则文本注入预算/单元体量/读取白名单/进度档位，并保留核心纪律措辞', () => {
  const withScope = longTaskRulesOf(resolveLongTaskPolicy({
    maxTurns: 7,
    unitChars: 900,
    readScope: ['outputs/articles'],
    progressMode: 'unit',
  }), { unitReporting: true })
  assert.match(withScope, /长任务分步推进/)
  assert.match(withScope, /最多 7 轮/)
  assert.match(withScope, /约 900 字/)
  assert.match(withScope, /outputs\/articles/)
  assert.match(withScope, /read_workspace/)
  assert.match(withScope, /每完成一个交付单元回报一次/)
  assert.match(withScope, /确认门纪律/)
  assert.match(withScope, /conclusion/)
  assert.match(withScope, /一轮只写一章、只出一张图/)
  const noScope = longTaskRulesOf(resolveLongTaskPolicy({ progressMode: 'off' }), { unitReporting: true })
  assert.match(noScope, /不要尝试调用 read_workspace/)
  assert.match(noScope, /关闭进度事件推送/)
  assert.match(noScope, /确认门纪律/)
  const reporting = longTaskRulesOf(resolveLongTaskPolicy({ unitChars: 800 }), { unitReporting: true })
  assert.match(reporting, /artifactPath/)
  assert.match(reporting, /产物不存在则完成会被拒/)
  assert.match(reporting, /conclusion/)

  // 未声明/不可回报单元的运行：不得注入 report_unit、进度回喂或确认门/单元回报文本
  const plain = longTaskRulesOf(resolveLongTaskPolicy(undefined))
  assert.match(plain, /长任务分步推进/)
  assert.doesNotMatch(plain, /report_unit/)
  assert.doesNotMatch(plain, /进度回喂/)
  assert.doesNotMatch(plain, /确认门纪律/)
  assert.doesNotMatch(plain, /artifactPath/)

  // 无 unitReporting 时即使策略给了 progressMode，也不得泄露回报工具名
  const offWithoutReporting = longTaskRulesOf(resolveLongTaskPolicy({ progressMode: 'off' }))
  assert.doesNotMatch(offWithoutReporting, /report_unit/)
  assert.doesNotMatch(offWithoutReporting, /关闭进度事件推送/)
})

/**
 * 1131 R-05：`progressMode` 闭集收窄为 `off | unit`（`step` 整档退场，不留别名、不做双读）。
 * 三处同源各立一断：枚举本身、声明面点名拒绝、运行期按缺省回落；只断「不通过」会漏掉回落语义。
 */
test('progressMode 闭集只剩 off／unit：step 被点名拒绝并按缺省回落，规则文本不再出现步档文案', () => {
  assert.deepEqual([...AGENT_LONG_TASK_PROGRESS_MODES], ['off', 'unit'])
  assert.equal(isAgentLongTaskProgressMode('step'), false)
  assert.ok(longTaskPolicyProblems({ progressMode: 'step' }).some((item) => /progressMode/.test(item)))
  assert.equal(resolveLongTaskPolicy({ progressMode: 'step' as never }).progressMode, DEFAULT_LONG_TASK_PROGRESS_MODE)
  assert.doesNotMatch(
    longTaskRulesOf(resolveLongTaskPolicy({ progressMode: 'step' as never }), { unitReporting: true }),
    /每个步骤与交付单元边界/,
  )
})
