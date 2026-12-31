import type { HarnessErrorCode } from './index.ts'

/**
 * 1137（W2.3 可操作错误）：错误码 → 默认可重试性与可操作建议。
 *
 * - `retryable` 给循环/调用方决策「是否值得再试」；`hint` 给模型或调用方下一步动作；
 * - 默认表覆盖 `HarnessErrorCode` 全部 27 值（只增不改义，不新增错误码）；
 * - 文案纪律：可操作、具体、中性、长度 ≤ `ERROR_HINT_MAX_CHARS`，不含堆栈/绝对路径/凭据/内部 id；
 * - 上下文覆盖优先级：显式 `hint` ＞ `hints[code]`（工具级 `errorHints`）＞ 默认表；
 *   显式 `retryable` ＞ 默认表；
 * - 未识别的码走通用兜底，但保证 `hint` 非空（禁止「无信息通用错误」）。
 */

export interface DescribedError {
  retryable: boolean
  hint: string
}

export interface DescribeErrorContext {
  /** 显式覆盖可重试性（来自错误自身的覆盖位或调用方上下文） */
  retryable?: boolean
  /** 显式覆盖建议短句（优先级最高） */
  hint?: string
  /** 工具级覆盖表（`ToolDefinition.errorHints`）：按错误码覆盖默认 hint */
  hints?: Readonly<Record<string, string>>
}

export const ERROR_HINT_MAX_CHARS = 200

/** 未知错误码的通用兜底（仍有可操作建议，不是空提示）。 */
export const UNKNOWN_ERROR_DESCRIBED: DescribedError = {
  retryable: false,
  hint: '操作失败；请查看错误说明后调整再试。',
}

/** 全码默认表：`run_limit`/`quota_exceeded` 默认不可重试，可由上下文置为可重试。 */
export const HARNESS_ERROR_HINTS: Readonly<Record<HarnessErrorCode, DescribedError>> = {
  invalid_arguments: { retryable: true, hint: '检查入参后重试：确认字段名、类型与取值范围符合工具声明。' },
  not_authenticated: { retryable: false, hint: '尚未登录或登录已失效；请重新登录后再试。' },
  access_denied: { retryable: false, hint: '当前账号无权访问该资源；请确认账号权限或转人工。' },
  skill_disabled: { retryable: false, hint: '该技能已停用；请在设置中启用后再调用。' },
  permission_denied: { retryable: false, hint: '当前身份没有该操作权限；请申请权限或转人工。' },
  capability_denied: { retryable: false, hint: '当前运行未开放该能力；请改用可用工具或转人工。' },
  extension_disabled: { retryable: false, hint: '该扩展已停用；请启用后再试。' },
  confirmation_denied: { retryable: false, hint: '用户已拒绝本次操作，不要重试同一调用；如需继续请先说明理由。' },
  run_limit: { retryable: false, hint: '当前并发或排队已达上限；请稍后重试或减少并行运行。' },
  quota_exceeded: { retryable: false, hint: '配额已用尽；请缩小范围或等待配额重置。' },
  engine_offline: { retryable: true, hint: 'ComfyUI 引擎当前离线；请确认引擎已启动后重试。' },
  provider_offline: { retryable: true, hint: '模型服务暂不可用；请稍后重试或检查模型配置。' },
  run_not_found: { retryable: false, hint: '未找到对应运行；请确认运行标识或重新发起。' },
  parent_cancelled: { retryable: false, hint: '上游运行已取消，本次调用不再继续。' },
  execution_failed: { retryable: true, hint: '执行失败；可缩小范围或修正后重试一次。' },
  service_unavailable: { retryable: true, hint: '所需服务暂不可用；请稍后重试或改走其他路径。' },
  plugin_unavailable: { retryable: true, hint: '所需插件未就绪；请稍后重试或检查插件配置。' },
  forbidden: { retryable: false, hint: '当前账号或策略不允许该操作；请改用允许范围内的能力或转人工。' },
  TOOL_APPROVAL_REJECTED: { retryable: false, hint: '审批已拒绝；不要重试同一调用，如需继续请先说明理由。' },
  TOOL_APPROVAL_CANCELLED: { retryable: true, hint: '审批已取消；可稍后重试或改用其他工具。' },
  TOOL_APPROVAL_UNAVAILABLE: { retryable: false, hint: '确认通道不可用，稍后重试或改用其他工具。' },
  TOOL_ABORTED: { retryable: false, hint: '调用已被中止，不会继续执行。' },
  TOOL_UNKNOWN: { retryable: false, hint: '工具未注册或不在当前能力面；请从当前可用工具中选择。' },
  TOOL_ARGS_INVALID: { retryable: true, hint: '入参与工具声明不符；修正字段名、类型与取值范围后重试。' },
  TOOL_ENVIRONMENT_UNAVAILABLE: { retryable: true, hint: '运行环境暂不可用；请稍后重试或改用其他工具。' },
  SKILL_NOT_FOUND: { retryable: false, hint: '未找到对应技能；请确认技能名称或从技能目录中选择。' },
  SKILL_BODY_TOO_LARGE: { retryable: false, hint: '技能正文超过体积上限，无法装载；请精简技能内容或换用其他技能。' },
  // 1138（W2.4）：领域规则/硬约束违规——不可重试，换路或转人工。
  CONSTRAINT_VIOLATION: { retryable: false, hint: '违反硬约束：该操作被策略规则拒绝，不要重试；请改用允许范围内的工具或转人工。' },
}

export function describeError(code: string | undefined | null, context: DescribeErrorContext = {}): DescribedError {
  const key = typeof code === 'string' && code.trim() ? code.trim() : 'execution_failed'
  const base = (HARNESS_ERROR_HINTS as Readonly<Record<string, DescribedError>>)[key] ?? UNKNOWN_ERROR_DESCRIBED
  const explicit = typeof context.hint === 'string' ? context.hint.trim() : ''
  const toolHint = typeof context.hints?.[key] === 'string' ? context.hints[key]!.trim() : ''
  const hint = (explicit || toolHint || base.hint).slice(0, ERROR_HINT_MAX_CHARS)
  const retryable = typeof context.retryable === 'boolean' ? context.retryable : base.retryable
  return { retryable, hint }
}
