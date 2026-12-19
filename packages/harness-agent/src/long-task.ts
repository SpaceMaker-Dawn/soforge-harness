import type {
  AgentLongTaskPolicy,
  AgentLongTaskProgressMode,
  LongTaskBudgetEstimate,
} from '@soforge/harness-protocol'
import { normalizeReadScope } from '@soforge/harness-tool'

/**
 * Agent Long Task 规范（`docs/DESIGN-LONG-TASK-SPEC.md`）的唯一纯函数落地。
 *
 * 口径：
 * - 预设级 `longTask` 是结构化覆写位，四键 `{maxTurns, unitChars, readScope, progressMode}`；
 * - 缺省值与非法值回落内置默认（fail closed：非法字段不放大任何能力，`readScope` 整表作废即不可读）；
 * - `maxTurns` 的**两个读点**（循环上界与超限错误文案）都取同一个解析结果；
 * - 本文件不读写宿主状态、不 import electron，也不持有第二份声明面。
 */

/** 全局默认回合上限（也是 `MAX_LOOP_TURNS` 的唯一事实源）。 */
export const DEFAULT_LONG_TASK_MAX_TURNS = 24
/** 单个交付单元的默认目标字符体量。 */
export const DEFAULT_LONG_TASK_UNIT_CHARS = 1200
/** 默认进度回喂档位。 */
export const DEFAULT_LONG_TASK_PROGRESS_MODE: AgentLongTaskProgressMode = 'unit'
/** 回合上限的防御性上界：再高属于脚本/调试诉求，不是预设声明该承担的预算。 */
export const MAX_LONG_TASK_TURNS = 500
/** 单元体量的防御性上界。 */
export const MAX_LONG_TASK_UNIT_CHARS = 200_000

/**
 * 1131 R-05：闭集由三值收窄为 `off | unit`（`step` 与 `unit` 行为逐字相同＝死档，整面退场，
 * 不留别名、不做双读）。`off` 自此在调用边界生效，不再只是一句提示词。
 */
export const AGENT_LONG_TASK_PROGRESS_MODES: readonly AgentLongTaskProgressMode[] = ['off', 'unit']
/** 启动前预算估算的退化原因闭集（与协议 `LongTaskEstimateDegradedReason` 同集，单测锁等值）。 */
export const LONG_TASK_ESTIMATE_DEGRADED_REASONS = [
  'no-long-task',
  'empty-input',
  'estimate-unavailable',
] as const

/** 解析后的完整策略（四键皆有值）；运行时只消费这一形状。 */
export interface ResolvedAgentLongTask {
  readonly maxTurns: number
  readonly unitChars: number
  readonly readScope: readonly string[]
  readonly progressMode: AgentLongTaskProgressMode
}

export function isAgentLongTaskProgressMode(value: unknown): value is AgentLongTaskProgressMode {
  return typeof value === 'string' && (AGENT_LONG_TASK_PROGRESS_MODES as readonly string[]).includes(value)
}

function isPositiveTurnCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= MAX_LONG_TASK_TURNS
}

function isPositiveUnitChars(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= MAX_LONG_TASK_UNIT_CHARS
}

/**
 * 声明面校验：返回问题串数组（空数组＝合法）。供预设装载器与文档门禁共用；
 * 运行期 `resolveLongTaskPolicy` 不抛错，只按字段回落默认（读路径不因一条坏声明炸整库）。
 */
export function longTaskPolicyProblems(policy: unknown): string[] {
  if (policy === undefined || policy === null) return []
  if (typeof policy !== 'object' || Array.isArray(policy)) return ['longTask 必须是对象']
  const record = policy as Record<string, unknown>
  const problems: string[] = []
  const allowed = new Set(['maxTurns', 'unitChars', 'readScope', 'progressMode'])
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) problems.push(`longTask 含未知键 ${key}（允许：maxTurns, unitChars, readScope, progressMode）`)
  }
  if (record.maxTurns !== undefined && !isPositiveTurnCount(record.maxTurns)) {
    problems.push(`longTask.maxTurns 必须是 1–${MAX_LONG_TASK_TURNS} 的整数`)
  }
  if (record.unitChars !== undefined && !isPositiveUnitChars(record.unitChars)) {
    problems.push(`longTask.unitChars 必须是 1–${MAX_LONG_TASK_UNIT_CHARS} 的整数`)
  }
  if (record.progressMode !== undefined && !isAgentLongTaskProgressMode(record.progressMode)) {
    problems.push(`longTask.progressMode 必须是 ${AGENT_LONG_TASK_PROGRESS_MODES.join(' / ')} 之一`)
  }
  if (record.readScope !== undefined) {
    const scope = normalizeReadScope(record.readScope)
    if (!scope.ok) problems.push(`longTask.${scope.problem}`)
  }
  return problems
}

/** 把预设声明解析成完整策略；非法字段按字段回落默认值（`readScope` 非法整表清空⇒不可读）。 */
export function resolveLongTaskPolicy(policy?: AgentLongTaskPolicy | null): ResolvedAgentLongTask {
  const scope = normalizeReadScope(policy?.readScope)
  return {
    maxTurns: isPositiveTurnCount(policy?.maxTurns) ? policy!.maxTurns! : DEFAULT_LONG_TASK_MAX_TURNS,
    unitChars: isPositiveUnitChars(policy?.unitChars) ? policy!.unitChars! : DEFAULT_LONG_TASK_UNIT_CHARS,
    readScope: scope.ok ? scope.entries : [],
    progressMode: isAgentLongTaskProgressMode(policy?.progressMode)
      ? policy!.progressMode!
      : DEFAULT_LONG_TASK_PROGRESS_MODE,
  }
}

/**
 * 预算联算（`DESIGN-LONG-TASK-SPEC` §预算）：单元数 `ceil(总量 / unitChars)` 必须不超过 `maxTurns`。
 * 返回 `null` 表示预算成立；返回字符串表示启动前就应提示「预算不足」而不是中途截断。
 */
export function longTaskBudgetProblem(estimatedTotalChars: number, policy: ResolvedAgentLongTask): string | null {
  if (!Number.isFinite(estimatedTotalChars) || estimatedTotalChars <= 0) return null
  const units = Math.ceil(estimatedTotalChars / policy.unitChars)
  if (units <= policy.maxTurns) return null
  return `预计总量 ${Math.ceil(estimatedTotalChars)} 字符按每单元约 ${policy.unitChars} 字需 ${units} 个交付单元，`
    + `超过本预设的回合预算 ${policy.maxTurns} 轮；请拆成更小的任务或调高 longTask.maxTurns`
}

/**
 * 1127（1119 D-05）：启动前预算估算（纯函数，仅提示、不阻断启动）。
 *
 * 退化判别顺序固定（先命中先返回）：
 * 1. `policyReadFailure === true` 或 `inputText === null` → `estimate-unavailable`（优先于未声明 longTask）；
 * 2. `policy === null` → `no-long-task`；
 * 3. `inputText.trim()` 为空 → `empty-input`；
 * 4. 其余正常估算。
 *
 * 退化时 `estimatedTotalChars`／`estimatedUnits`／`problem` 一律 `null`；策略上限三字段始终由
 * `resolveLongTaskPolicy(policy)` 给出（`policy: null` 走默认 24／1200，上限 28800）。
 * 唯一 fail-closed 仍由 `exit_plan_mode` 的提交前预检承担，本函数的结果只供提示。
 */
export function estimateLongTaskBudget(input: {
  policy: AgentLongTaskPolicy | null
  inputText: string | null
  policyReadFailure?: boolean
}): LongTaskBudgetEstimate {
  const resolved = resolveLongTaskPolicy(input.policy)
  const cap = {
    maxTurns: resolved.maxTurns,
    unitChars: resolved.unitChars,
    budgetLimitChars: resolved.maxTurns * resolved.unitChars,
  }
  const degradedOf = (
    degraded: LongTaskBudgetEstimate['degraded'],
  ): LongTaskBudgetEstimate => ({
    estimatedTotalChars: null,
    ...cap,
    estimatedUnits: null,
    problem: null,
    degraded,
  })
  if (input.policyReadFailure === true || input.inputText === null) return degradedOf('estimate-unavailable')
  if (input.policy === null) return degradedOf('no-long-task')
  const text = input.inputText.trim()
  if (!text) return degradedOf('empty-input')
  const estimatedTotalChars = text.length
  return {
    estimatedTotalChars,
    ...cap,
    estimatedUnits: Math.ceil(estimatedTotalChars / resolved.unitChars),
    problem: longTaskBudgetProblem(estimatedTotalChars, resolved),
    degraded: null,
  }
}

/**
 * 发给模型的长期任务规划与执行纪律（替代旧 1116 的固定 `LONG_TASK_RULES`）。
 * 保留旧规则里的关键措辞（`长任务分步推进`／`一轮只写一章、只出一张图`／
 * `不要以「超出上限」「一次写不完」为由收口`），再注入本预设的实际预算与读取边界。
 */
export function longTaskRulesOf(
  policy: ResolvedAgentLongTask,
  options: { unitReporting?: boolean } = {},
): string {
  const lines = [
    '长任务分步推进（交付体量超过一次回复容量时，例如「续写十章」「写一整卷」）：',
    '- 先估体量再动手：把交付物拆成可逐个交付的最小单元（一章／一节／一张图／一个角色），第一轮用两三句说明拆分结果与顺序。',
    `- 本轮预算：最多 ${policy.maxTurns} 轮；单个交付单元目标约 ${policy.unitChars} 字。拆分时先算「单元数 ≤ 轮次预算」，超出就先合并单元或在动手前如实说明。`,
    '- 一次回复只装一个单元的产出：一轮只写一章、只出一张图，写完就发一次调用；不要把多个单元塞进同一次回复，那会让 JSON 被截断而整轮作废。',
    '- 每交付完一个单元，下一轮立刻继续下一个，直到全部完成；不要以「超出上限」「一次写不完」为由收口，也不要只写前几个就宣布完成。',
    '- 单元之间不要在对话里复述正文：每完成一个只报文件名或标题加一句话摘要。',
    '- 全部完成后，最后一轮给出交付清单（每单元一行：标题或文件名 + 一句话摘要），并说明还剩什么（没有就写「无」）。',
    '- 中途确实写不完时，如实说明已完成到哪一单元、还剩哪些，等用户发「继续」；不要把未完成说成完成。',
  ]
  if (policy.readScope.length > 0) {
    lines.push(
      `- 工作区读取：需要参考既有产物时调用 read_workspace，path 必须落在本预设的读取白名单内（${policy.readScope.join('、')}）；越界路径在调用边界直接被拒，不要尝试绕过。`,
    )
  } else {
    lines.push('- 本预设未声明工作区读取白名单（readScope 为空），不要尝试调用 read_workspace。')
  }
  if (options.unitReporting) {
    const progressLine = policy.progressMode === 'off'
      ? '- 进度回喂：本预设 progressMode=off，已关闭进度事件推送（系统不落 unit／progress 会话事件，进度投影不新增），'
      + '但仍须按上一条在每次交付后给出文件名与一句话摘要，并照旧调用 report_unit 收口单元边界——确认门按单元边界判定，与进度档位无关。'
      : '- 进度回喂：每完成一个交付单元回报一次「已完成／总数 + 当前单元 key」。'
    lines.push(progressLine)
    lines.push(
      '- 确认门纪律：确认只能落在交付单元开始前或完成后，不得在单元执行中插入确认；write_article／图像工具的逐次确认按单元完成边界处理，同一单元完成后最多确认一次，先 report_unit(done) 收口再做下一单元。',
    )
    lines.push(
      '- 交付单元回报：每开始一个单元调用 report_unit（status=running）、完成调 done、跳过调 skipped、失败调 failed；' +
      'key 必须与计划清单里的稳定 key 一致（如 item-1），续跑不得换 key；系统据此折叠进度，不在正文里另算计数。' +
      '完成（或失败）时在 report_unit 中带 conclusion（≤200 字的一句话结论，例如交付要点或失败原因），摘要卡会逐单元展示；' +
      '单元产出落成工作区文件时，报 done 必须同时带 artifactPath（如 outputs/articles/ch1.md），产物不存在则完成会被拒并落盘台账。',
    )
  }
  return lines.join('\n')
}
