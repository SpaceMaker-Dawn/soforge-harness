/**
 * 1138（W2.4）：Skill 目录包的版本与兼容性检查（纯函数，零依赖）。
 *
 * - `version`：可选语义版本（`MAJOR.MINOR.PATCH`，允许预发布/构建后缀）；
 * - `compat`：可选主版本范围声明，支持 `*`、`^1`/`^1.2.3`、`>=1`/`>=1.2.3`、`1.x`、精确 `1.2.3`；
 * - 兼容性对照的是当前技能包接口主版本 `SKILL_PACKAGE_API_VERSION`；
 * - 不兼容或格式非法一律 fail closed（禁用并给可读 `unavailableReason`），不静默放行。
 */

export const SKILL_PACKAGE_API_VERSION = '1.0.0'

export interface SkillVersion {
  major: number
  minor: number
  patch: number
}

export function parseSkillVersion(raw: string): SkillVersion | undefined {
  if (typeof raw !== 'string') return undefined
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim())
  if (!match) return undefined
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }
}

function parsePartialVersion(raw: string): SkillVersion | undefined {
  const text = raw.trim()
  if (!parseSkillVersion(text)) {
    const partial = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(text)
    if (!partial) return undefined
    return {
      major: Number(partial[1]),
      minor: partial[2] === undefined ? 0 : Number(partial[2]),
      patch: partial[3] === undefined ? 0 : Number(partial[3]),
    }
  }
  return parseSkillVersion(text)
}

function compareVersions(left: SkillVersion, right: SkillVersion): number {
  if (left.major !== right.major) return left.major - right.major
  if (left.minor !== right.minor) return left.minor - right.minor
  return left.patch - right.patch
}

/** `compat` 声明是否语法合法（非法声明整包不可用，而不是当作未声明）。 */
export function isValidSkillCompat(raw: string): boolean {
  if (typeof raw !== 'string') return false
  const text = raw.trim()
  if (!text) return false
  if (text === '*') return true
  if (text.startsWith('^')) return parsePartialVersion(text.slice(1)) !== undefined
  if (text.startsWith('>=')) return parsePartialVersion(text.slice(2)) !== undefined
  if (/^\d+\.x$/.test(text)) return true
  return parseSkillVersion(text) !== undefined
}

/** 当前接口版本是否满足技能包声明的 `compat` 范围。空串/缺省视为兼容（由调用方决定是否调用）。 */
export function compatAccepts(compat: string, apiVersion: string = SKILL_PACKAGE_API_VERSION): boolean {
  const api = parseSkillVersion(apiVersion)
  if (!api) return false
  const text = typeof compat === 'string' ? compat.trim() : ''
  if (!text) return true
  if (!isValidSkillCompat(text)) return false
  if (text === '*') return true
  if (text.startsWith('^')) {
    const target = parsePartialVersion(text.slice(1))
    if (!target) return false
    // 主版本范围：同 major 且不低于声明下界（major=0 时按 semver 约定要求同 minor）。
    if (api.major !== target.major) return false
    if (api.major === 0 && api.minor !== target.minor) return false
    return compareVersions(api, target) >= 0
  }
  if (text.startsWith('>=')) {
    const target = parsePartialVersion(text.slice(2))
    return target !== undefined && compareVersions(api, target) >= 0
  }
  if (/^\d+\.x$/.test(text)) return api.major === Number(text.slice(0, -2))
  const exact = parseSkillVersion(text)
  return exact !== undefined && compareVersions(api, exact) === 0
}

/** 技能包不兼容时的可读原因（供 `unavailableReason` 与装载错误共用）。 */
export function incompatibilityReason(compat: string, apiVersion: string = SKILL_PACKAGE_API_VERSION): string {
  return `技能包声明兼容范围 ${compat}，与当前技能包接口 ${apiVersion} 不兼容`
}
