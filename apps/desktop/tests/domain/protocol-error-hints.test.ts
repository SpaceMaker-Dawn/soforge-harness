import { describe, expect, test } from 'vitest'
import {
  ERROR_HINT_MAX_CHARS,
  HARNESS_ERROR_CODES,
  HARNESS_ERROR_HINTS,
  UNKNOWN_ERROR_DESCRIBED,
  describeError,
  type IpcResult,
  type RunError,
} from '@soforge/harness-protocol'

/**
 * 1137（W2.3 可操作错误）：全码映射、默认值、上下文/工具级覆盖优先级、未知码兜底与文案纪律。
 */
describe('1137 可操作错误 describeError', () => {
  test('HARNESS_ERROR_HINTS 覆盖 HarnessErrorCode 全码（28 值，1138 增 CONSTRAINT_VIOLATION），每码有布尔 retryable 与非空中文 hint', () => {
    expect(HARNESS_ERROR_CODES.length).toBe(28)
    expect(Object.keys(HARNESS_ERROR_HINTS).sort()).toEqual([...HARNESS_ERROR_CODES].sort())
    for (const code of HARNESS_ERROR_CODES) {
      const entry = HARNESS_ERROR_HINTS[code]
      expect(typeof entry.retryable, `${code}.retryable`).toBe('boolean')
      expect(typeof entry.hint, `${code}.hint`).toBe('string')
      expect(entry.hint.trim().length, `${code}.hint 非空`).toBeGreaterThan(0)
      expect(entry.hint.length, `${code}.hint 不超上限`).toBeLessThanOrEqual(ERROR_HINT_MAX_CHARS)
      // 文案纪律：不给内部堆栈/绝对路径/凭据形制
      expect(entry.hint, `${code}.hint 无泄漏形制`).not.toMatch(
        /sk-[A-Za-z0-9]|Bearer\s|PRIVATE KEY|(?:[A-Za-z]:\\|\/home\/|\/Users\/|\/etc\/)|at\s+\S+\s+\(|\n/,
      )
      // 默认表与 describeError 输出一致（未给上下文）
      expect(describeError(code)).toEqual(entry)
    }
  })

  test('默认 retryable 口径：点名码照 04 §1.3，其余按瞬时/环境类真、权限/不存在/中止类假保守补齐', () => {
    const retryableTrue = [
      'invalid_arguments',
      'TOOL_ARGS_INVALID',
      'TOOL_APPROVAL_CANCELLED',
      'service_unavailable',
      'TOOL_ENVIRONMENT_UNAVAILABLE',
      'engine_offline',
      'provider_offline',
      'execution_failed',
      'plugin_unavailable',
    ] as const
    const retryableFalse = [
      'not_authenticated',
      'access_denied',
      'skill_disabled',
      'permission_denied',
      'capability_denied',
      'extension_disabled',
      'confirmation_denied',
      'run_limit',
      'quota_exceeded',
      'run_not_found',
      'parent_cancelled',
      'forbidden',
      'TOOL_APPROVAL_REJECTED',
      'TOOL_APPROVAL_UNAVAILABLE',
      'TOOL_ABORTED',
      'TOOL_UNKNOWN',
      'SKILL_NOT_FOUND',
      'SKILL_BODY_TOO_LARGE',
      'CONSTRAINT_VIOLATION',
    ] as const
    expect([...retryableTrue, ...retryableFalse].sort()).toEqual([...HARNESS_ERROR_CODES].sort())
    for (const code of retryableTrue) expect(describeError(code).retryable, `${code} 应可重试`).toBe(true)
    for (const code of retryableFalse) expect(describeError(code).retryable, `${code} 应不可重试`).toBe(false)
  })

  test('上下文覆盖：显式 hint ＞ 工具级 hints ＞ 默认表；显式 retryable ＞ 默认表', () => {
    // run_limit / quota_exceeded 默认不可重试，可由上下文置为可重试
    expect(describeError('run_limit').retryable).toBe(false)
    expect(describeError('run_limit', { retryable: true }).retryable).toBe(true)
    expect(describeError('quota_exceeded', { retryable: true }).retryable).toBe(true)

    // 工具级 hints 覆盖默认 hint，不改默认 retryable
    const toolOverride = describeError('TOOL_ARGS_INVALID', {
      hints: { TOOL_ARGS_INVALID: 'skill_load 需要非空 name 参数，请检查技能名后重试。' },
    })
    expect(toolOverride.hint).toBe('skill_load 需要非空 name 参数，请检查技能名后重试。')
    expect(toolOverride.retryable).toBe(true)

    // 显式 hint 压过 toolHints；空白/纯空格忽略并回落
    expect(
      describeError('TOOL_ARGS_INVALID', {
        hint: '显式提示',
        hints: { TOOL_ARGS_INVALID: '工具级提示' },
      }).hint,
    ).toBe('显式提示')
    expect(describeError('TOOL_ARGS_INVALID', { hint: '   ', hints: { TOOL_ARGS_INVALID: '工具级提示' } }).hint)
      .toBe('工具级提示')
    expect(describeError('TOOL_ARGS_INVALID', { hint: '   ', hints: { TOOL_ARGS_INVALID: '  ' } }).hint)
      .toBe(HARNESS_ERROR_HINTS.TOOL_ARGS_INVALID.hint)

    // 显式 retryable 双向覆盖
    expect(describeError('service_unavailable', { retryable: false }).retryable).toBe(false)
    expect(describeError('permission_denied', { retryable: true }).retryable).toBe(true)
  })

  test('未知码与空码：走通用兜底且 hint 非空；超长 hint 截断到 200 字', () => {
    for (const unknown of ['whatever_code', 'LlmError.timeout', 'WORKSPACE_ESCAPE']) {
      const described = describeError(unknown)
      expect(described).toEqual(UNKNOWN_ERROR_DESCRIBED)
      expect(described.hint.trim().length).toBeGreaterThan(0)
      expect(described.retryable).toBe(false)
    }
    expect(describeError(undefined)).toEqual(HARNESS_ERROR_HINTS.execution_failed)
    expect(describeError(null)).toEqual(HARNESS_ERROR_HINTS.execution_failed)
    expect(describeError('   ')).toEqual(HARNESS_ERROR_HINTS.execution_failed)

    const long = describeError('invalid_arguments', { hint: '重'.repeat(ERROR_HINT_MAX_CHARS + 50) })
    expect(long.hint.length).toBe(ERROR_HINT_MAX_CHARS)
  })

  test('协议可选字段只增不改：RunError / IpcResult 可携带 retryable 与 hint', () => {
    const legacy: RunError = { code: 'forbidden', message: '旧形制' }
    const actionable: RunError = { code: 'forbidden', message: '新形制', retryable: false, hint: '请转人工' }
    const ok: IpcResult<number> = { ok: true, data: 1 }
    const failure: IpcResult<number> = { ok: false, error: { code: 'forbidden', message: 'x', retryable: false, hint: '请转人工' } }
    const legacyFailure: IpcResult<number> = { ok: false, error: { code: 'desktop_error', message: 'boom' } }
    expect(legacy.hint).toBeUndefined()
    expect(actionable).toMatchObject({ retryable: false, hint: '请转人工' })
    expect(ok.ok).toBe(true)
    expect(failure.ok).toBe(false)
    expect(legacyFailure.ok).toBe(false)
  })
})
