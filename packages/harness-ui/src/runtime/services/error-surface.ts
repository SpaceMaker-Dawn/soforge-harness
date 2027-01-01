import { translate } from './i18n'
import { showToast } from './notify'

/**
 * 1115 `R-07`／`R-08`／`R-10`：渲染层故障的可见化面。
 *
 * 三件事在这里做：① 把未知错误收敛成**受控类别 + 短原因**（绝不把 `message`／`stack`
 * 原样上屏——端点 query、本机路径、凭据形制都可能随原始异常串外溢）；② 去重节流，
 * 挡住 React 19 把渲染期错误再抛到 `window` 造成的叠加提示（方案评估 K-6）；
 * ③ 累计同类次数，让「被兜住」不等于「被藏住」（K-9）。
 */

export type ErrorCategory = 'render' | 'async' | 'rejection' | 'bridge'

/** 上屏原因的字符上限：超长一律截断，不给整段 stack 留通道 */
export const MAX_ERROR_REASON_CHARS = 160

/** 同一去重键在该时间窗内只提示一次 */
export const ERROR_SURFACE_DEDUP_WINDOW_MS = 4000

/** 命中即整段替换：`api_key=…`／`Authorization: …` 一类赋值形制 */
const SECRET_ASSIGNMENT =
  /\b(?:api[-_]?key|apikey|authorization|access[-_]?token|refresh[-_]?token|client[-_]?secret|secret|password|passwd|pwd|jwt)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi
const BEARER_TOKEN = /\bbearer\s+[A-Za-z0-9._~+/-]{4,}=*/gi
/** `scheme://user:pass@host` 的凭据段 */
const URL_CREDENTIALS = /\b[a-z][a-z0-9+.-]*\/\/[^\s/@:?]*:[^\s/@?]*@/gi
/** URL 查询串（端点令牌最常出现在这里） */
const URL_QUERY = /\?[^\s"'`,)）】]+/gi
/** 本机绝对路径形制：Windows 盘符、UNC 与常见 POSIX 根 */
const ABSOLUTE_PATH =
  /(?:[A-Za-z]:[\\/]|\\\\)[^\s"'`,)】]+|(?:\/home|\/Users|\/root|\/var|\/usr)\/[^\s"'`,)】]+/g

export interface ErrorSurfaceEntry {
  category: ErrorCategory
  error: unknown
  /** 去重键；缺省按「类别 + 收敛后的原因」计，同一 error 实例另有一层实例级去重 */
  dedupKey?: string
  /** 提示停留时长，缺省给错误态比常规 toast 更长的读数窗 */
  duration?: number
}

const reasonSeenAt = new Map<string, number>()
const instanceSeen = new WeakMap<object, number>()
const counts = new Map<string, number>()

function dropControlChars(text: string): string {
  let out = ''
  for (const ch of text) {
    const code = ch.charCodeAt(0)
    out += code < 0x20 || code === 0x7f ? ' ' : ch
  }
  return out
}

function scrub(text: string): string {
  return dropControlChars(text)
    .replace(SECRET_ASSIGNMENT, '[redacted]')
    .replace(BEARER_TOKEN, '[redacted]')
    .replace(URL_CREDENTIALS, (match) => `${match.slice(0, match.indexOf('//') + 2)}[redacted]@`)
    .replace(URL_QUERY, '?[redacted]')
    .replace(ABSOLUTE_PATH, '[path]')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** 未知对象只取构造名，不枚举字段值——字段值正是凭据可能藏身的地方 */
function safeObjectShape(value: object): string {
  const name = (value as { constructor?: { name?: string } }).constructor?.name
  return name && name !== 'Object' ? `[${name}]` : '[object]'
}

/**
 * 白名单化描述：只输出错误名 + 收敛后的短句。
 * 输出不含 `error.stack`，也不含未被本函数收敛过的原串。
 */
export function describeUnknownError(error: unknown): string {
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === 'string'
        ? error
        : error !== null && typeof error === 'object'
          ? safeObjectShape(error)
          : String(error)
  const collapsed = scrub(raw).replace(/\s+/g, ' ')
  if (collapsed.length <= MAX_ERROR_REASON_CHARS) return collapsed
  return `${collapsed.slice(0, MAX_ERROR_REASON_CHARS - 1)}…`
}

function keyOf(entry: Pick<ErrorSurfaceEntry, 'category' | 'error' | 'dedupKey'>): string {
  return entry.dedupKey ?? `${entry.category}:${describeUnknownError(entry.error)}`
}

/**
 * 呈现一条故障：返回 `true` 表示这一条已上屏，`false` 表示落在去重窗内被吞掉。
 * 计数无论如何都累加，错误卡据此给出「同类错误已发生 N 次」。
 */
export function reportFailure(entry: ErrorSurfaceEntry): boolean {
  const reason = describeUnknownError(entry.error)
  const key = keyOf(entry)
  counts.set(key, (counts.get(key) ?? 0) + 1)
  const stamp = Date.now()
  const withinWindow = (at: number | undefined): boolean => at !== undefined && stamp - at < ERROR_SURFACE_DEDUP_WINDOW_MS
  // 先取**上一次**的实例印记再写本次的：写完再读等于把自己刚盖的章当成「4 秒内见过」，
  // 于是每个 Error 对象的头一条也被吞掉（去重反咬首条，可见化整面失效）。
  const instance = entry.error !== null && typeof entry.error === 'object' ? (entry.error as object) : null
  const priorInstance = instance === null ? undefined : instanceSeen.get(instance)
  if (instance !== null) instanceSeen.set(instance, stamp)
  if (withinWindow(reasonSeenAt.get(key)) || withinWindow(priorInstance)) return false
  reasonSeenAt.set(key, stamp)
  showToast(translate('errorSurface.toast', { reason }), entry.duration ?? 6000)
  return true
}

/** 同类错误的累计次数（首次即 1，未出现过为 0） */
export function failureCount(entry: Pick<ErrorSurfaceEntry, 'category' | 'error' | 'dedupKey'>): number {
  return counts.get(keyOf(entry)) ?? 0
}

let installed = false

/** 接线渲染层非渲染期的未捕获异常与 Promise 拒绝（`R-08`）；重复调用无副作用 */
export function installGlobalErrorSurface(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('error', (event) => {
    // 资源加载失败的 ErrorEvent 只有 target，没有 message/error，不该当成界面故障播报
    if (!(event.error instanceof Error) && !event.message) return
    reportFailure({
      category: event.error instanceof Error ? 'async' : 'bridge',
      error: event.error ?? event.message,
    })
  })
  window.addEventListener('unhandledrejection', (event) => {
    reportFailure({ category: 'rejection', error: event.reason })
  })
}

/** 仅测试用：清空去重与计数状态，避免用例之间互相吞提示 */
export function resetErrorSurfaceForTests(): void {
  reasonSeenAt.clear()
  counts.clear()
  installed = false
}
