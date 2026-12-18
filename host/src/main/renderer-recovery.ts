import type { MessageBoxOptions } from 'electron'
import { join } from 'node:path'
import type { NativeKey } from './locale'

/**
 * 取词函数：键走 `locale.ts` 的闭集而不是 `string`——`tNative` 只接受那把联合类型，
 * 形参写成 `(key: string) => string` 会因参数逆变而根本传不进来（测试里的假件不受影响）。
 */
type NativeTranslate = (key: NativeKey, vars?: Record<string, string | number>) => string

/**
 * 1115 `R-04`／`D-05`：渲染进程故障的恢复决策。
 *
 * 判定收成本件这种**纯函数 + 少量进程级状态**的形状（与 `host/src/main/tray-policy.ts` 同构），
 * 这样 `node:test` 能不开窗口就覆盖 reload／fallback／ignore 三分支；真机臂只证接线到位。
 *
 * 阶梯：同一窗口首轮崩溃先自动重载一次（开发期 HMR 抖动、偶发 GPU 掉进程都能自愈），
 * 第二轮起不再自动重载（K-2 重载风暴比白屏更不可用），改由主进程装载静态后备页。
 */

export type RendererFailureEvent = 'render-process-gone' | 'did-fail-load'
export type RecoveryAction = 'reload' | 'fallback' | 'ignore'

/** `did-fail-load` 的 ABORTED：多为主动打断，不是故障 */
export const ABORTED_ERROR_CODE = -3

/** 后备页产物文件名：源件与主界面入口页同目录，多入口构建后一起落进渲染层产物目录（宿主侧不写渲染层路径，包边界判据校这条） */
export const FALLBACK_PAGE_FILE = 'crash.html'

export interface RecoveryInput {
  event: RendererFailureEvent
  /** `render-process-gone` 的 reason；`did-fail-load` 不传 */
  reason?: string
  /** 该窗口的第几次故障（1 起） */
  attempt: number
  /** `did-fail-load` 专用：子资源失败不参与骨架兜底 */
  isMainFrame?: boolean
  /** `did-fail-load` 专用 */
  errorCode?: number
  /** 应用正在退出：此时渲染进程消失是预期收尾，不能再翻后备页 */
  isQuitting?: boolean
}

/**
 * 退出与正常销毁期间会出现的 reason，一律不触发恢复动作。
 *
 * `killed` 曾在本集内，真机臂（2026-12-17，`taskkill /F` 杀渲染进程）读数否掉了它：
 * Electron 对任务管理器级别的强杀给的就是 `killed`，判 `ignore` 会把窗口留在
 * 「无渲染进程」的死壳态——`getOSProcessId()` 归 0、DOM 取不到、截屏 0 字节，
 * 而窗口是 `frame:false` 自绘三钮，于是既看不见也点不着关窗入口，直接破 `R-06`。
 * 退出期的同名事件由 `isQuitting` 位先挡（`before-quit` 里置位），不必靠本集兜。
 */
const NON_FAILURE_REASONS = new Set(['clean', 'terminating'])

export function decideRecoveryAction(input: RecoveryInput): RecoveryAction {
  if (input.isQuitting) return 'ignore'
  if (input.event === 'did-fail-load') {
    if (input.isMainFrame === false) return 'ignore'
    if (input.errorCode === ABORTED_ERROR_CODE) return 'ignore'
    return 'fallback'
  }
  if (input.reason !== undefined && NON_FAILURE_REASONS.has(input.reason)) return 'ignore'
  return input.attempt <= 1 ? 'reload' : 'fallback'
}

/**
 * 后备页地址（V-6／V-14）：dev 走 Vite 的多入口路径，打包走既有 `app://soforge` 协议。
 * 两条都指向同一个 `app://` 可达目录，因此零新增协议面、零 `extraResources`。
 * `APP_SCHEME` 与 `host/src/main/index.ts` 的注册名同值，本处只作字符串拼接，不反向依赖该文件。
 *
 * 技术原因走 URL **hash** 而非 query：hash 不进 `app` 协议处理器的路径解析、不进任何
 * 服务端日志，也不会让 `isFallbackHref` 的 pathname 比较失效。只上屏 Electron 自己的
 * `reason` 枚举与 `did-fail-load` 的错误码（`R-10`：不搬 stack、不搬 message）。
 */
const APP_SCHEME = 'app'

/**
 * 技术原因位的形制闸：只收 slug 形制（Electron 的 `reason` 枚举与 `load-failed:<code>`）。
 * 不匹配就不拼进地址——后备页那侧还有一道同样的形制闸，两道都不依赖对方自觉。
 */
const REASON_SLUG = /^[A-Za-z0-9._:-]{1,32}$/

export function crashPageUrl(
  rendererUrl: string | undefined = process.env.ELECTRON_RENDERER_URL,
  reason?: string,
): string {
  const base = rendererUrl
    ? (rendererUrl.endsWith('/') ? `${rendererUrl}${FALLBACK_PAGE_FILE}` : `${rendererUrl}/${FALLBACK_PAGE_FILE}`)
    : `${APP_SCHEME}://soforge/${FALLBACK_PAGE_FILE}`
  return reason !== undefined && REASON_SLUG.test(reason) ? `${base}#reason=${reason}` : base
}

/** 后备页判定按 pathname：装载时带的 `#reason=` 位不能让它认不出自己（自我递归防护） */
export function isFallbackHref(url: string): boolean {
  try {
    return new URL(url).pathname === `/${FALLBACK_PAGE_FILE}`
  } catch {
    return false
  }
}

/** 去掉入口地址的 `index.html` 与尾斜杠，使 dev 的 `http://h:5174/` 与打包的 `.../index.html` 可同形比较 */
function normalizeEntry(url: string): string {
  return url.replace(/index\.html$/, '').replace(/\/$/, '')
}

/**
 * 后备页上「重新载入界面」这条导航的逐条放行判定（`C-06` 禁新开 channel，
 * 所以重载只能由页面发起；`K-8` 的 `will-navigate` 又拦下一切异地址导航）。
 * 三条同时成立才放行：当前在后备页、目标是同源的主界面入口、且不是自身。
 * 刻意**不**用「degraded 期间整段放开守卫」——那会把渲染层可导航面开到全站。
 */
export function isRecoveryNavigationAllowed(target: string, current: string, startUrl: string): boolean {
  if (!isFallbackHref(current)) return false
  if (!target.endsWith('index.html')) return false
  try {
    const from = new URL(current)
    const to = new URL(target)
    if (from.origin !== to.origin) return false
    return normalizeEntry(to.href) === normalizeEntry(startUrl)
  } catch {
    return false
  }
}

/** 后备页的磁盘路径：供 dev 下 Vite 未起时由 `loadFile` 兜底，以及产物在场性判据复算 */
export function crashPagePath(outputDir: string = join(__dirname, '../renderer')): string {
  return join(outputDir, FALLBACK_PAGE_FILE)
}

/**
 * 后备页态（degraded）：进程级单值，作用域整进程，与
 * `host/src/main/external-confirm-policy.ts` 的单值形制同类——不按会话读、不按会话清。
 * 关闭策略据此收紧（`R-06`），重载成功后必须清掉，否则崩溃态会粘滞到后续会话。
 */
let degraded = false

export function isDegraded(): boolean {
  return degraded
}

export function markDegraded(): void {
  degraded = true
}

export function clearDegraded(): void {
  degraded = false
}

/**
 * `will-navigate` 的放行开关（方案评估 K-8）：本仓 `host/src/main/index.ts` 的
 * `will-navigate` 监听会把「URL 与当前不同」的导航一律 `preventDefault`。主进程装载
 * 后备页时也走这条腿的话，后备页根本装不上——于是 suspend 位在装载前打开、
 * 装载落定（成功或失败）后关闭，`isNavigationGuardSuspended` 供该监听读取。
 * 开关本身是进程级单值，与 degraded 同作用域。
 */
let guardSuspended = false

export function suspendNavigationGuard(): void {
  guardSuspended = true
}

export function resumeNavigationGuard(): void {
  guardSuspended = false
}

export function isNavigationGuardSuspended(): boolean {
  return guardSuspended
}

const attemptsByWindow = new Map<number, number>()
const lastFailureAtByWindow = new Map<number, number>()

/**
 * 重载落定后需要连续在场多久才算真自愈（留口常量，未冻结）。
 *
 * 真机读数（2026-12-17，`forcefullyCrashRenderer` 连崩 8 轮）否掉了「`did-finish-load` 即清零」：
 * 本机 `app://` 首页约 98ms 就落定，于是每次外部强杀都先重置额度再判成首轮 `reload`，
 * 16 次崩溃全部 `attempt=1 action=reload`、`renderer-fallback` 恒 0——重载无界，
 * 后备页永不落地，`AC-06` 的「第二轮起不再自动重载」在真机上不成立。
 */
export const STABLE_RELOAD_MS = 5_000

/** 记一次故障并返回该窗口的累计轮次（首轮为 1） */
export function noteFailureAttempt(windowId: number, now: number = Date.now()): number {
  const next = (attemptsByWindow.get(windowId) ?? 0) + 1
  attemptsByWindow.set(windowId, next)
  lastFailureAtByWindow.set(windowId, now)
  return next
}

/**
 * 判定 + 计数的组合位：先按「下一轮」判定，**只有真故障才占用重载额度**。
 *
 * 单靠调用方先 `noteFailureAttempt` 再判定会让子资源失败、`ABORTED` 打断与退出收尾这些
 * 被判定忽略的事件白白吃掉首轮重载机会（下次真故障直接落后备页）。谓词留在本模块内，
 * 接线处（`host/src/main/index.ts` 的 `attachRendererRecovery`）不再复刻任何判定条件。
 */
export function noteAndDecide(
  windowId: number,
  input: Omit<RecoveryInput, 'attempt'>,
): { action: RecoveryAction; attempt: number } {
  const current = failureAttempts(windowId)
  const action = decideRecoveryAction({ ...input, attempt: current + 1 })
  if (action === 'ignore') return { action, attempt: current }
  return { action, attempt: noteFailureAttempt(windowId) }
}

/** 重载成功即清零，使下一次真故障又能自愈一次（`D-05` 的计数复位条件） */
export function resetFailureAttempts(windowId: number): void {
  attemptsByWindow.delete(windowId)
  lastFailureAtByWindow.delete(windowId)
  clearDegraded()
}

/**
 * 重载落定后的自愈结算：距最近一次故障不足 `STABLE_RELOAD_MS` 时**不**清零并回
 * 剩余观察时长，由接线侧起一次性定时器在满窗后再结算。清零即同时撤 `degraded`。
 */
export function settleRecoveryAttempts(
  windowId: number,
  now: number = Date.now(),
): { settled: boolean; pendingMs: number } {
  const at = lastFailureAtByWindow.get(windowId)
  if (at === undefined) return { settled: true, pendingMs: 0 }
  const pendingMs = STABLE_RELOAD_MS - (now - at)
  if (pendingMs > 0) return { settled: false, pendingMs }
  resetFailureAttempts(windowId)
  return { settled: true, pendingMs: 0 }
}

export function failureAttempts(windowId: number): number {
  return attemptsByWindow.get(windowId) ?? 0
}

/** 窗口销毁时回收计数，避免长会话里按窗口 id 堆积 */
export function forgetWindow(windowId: number): void {
  attemptsByWindow.delete(windowId)
  lastFailureAtByWindow.delete(windowId)
}

/** 仅测试用：清干净进程级状态 */
export function resetRendererRecoveryForTests(): void {
  attemptsByWindow.clear()
  lastFailureAtByWindow.clear()
  clearDegraded()
  quitting = false
}

export interface UnresponsiveGate {
  /** 事件后等待该毫秒数仍无响应才升级（Q-03 取 B：延时判定） */
  delayMs: number
}

/**
 * `unresponsive` 的延时阈值。**取值仍未冻结**（待签样），但真机读数已就位：2026-12-17 的 35s
 * 页内忙循环里，Chromium 自身在渲染主线程被占死约 16.8s 后才发 `unresponsive`，本阈值再叠 12s
 * ⇒ 打断实际出现在阻塞后约 28.8s（读数见 1115 方案验收 §2 AC-08 与 §2.3 A4）。
 * 之所以不取 0：生图回图与大 archive 导入这类正常长卡顿会被误打断（Q-03 的 A 档代价）。
 */
export const UNRESPONSIVE_GRACE_MS = 12_000

export function buildUnresponsiveDialog(t: NativeTranslate): MessageBoxOptions {
  return {
    type: 'warning',
    buttons: [t('dialog.unresponsive.wait'), t('dialog.unresponsive.reload')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    title: t('dialog.unresponsive.title'),
    message: t('dialog.unresponsive.message'),
    detail: t('dialog.unresponsive.detail'),
  }
}

export function buildFatalErrorDialog(t: NativeTranslate): MessageBoxOptions {
  return {
    type: 'error',
    buttons: [t('dialog.fatal.quit')],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    title: t('dialog.fatal.title'),
    message: t('dialog.fatal.message'),
    detail: t('dialog.fatal.detail'),
  }
}

/**
 * 进入后备页时的原生弹框（方案评估 K-1 的双保险、需求清单 C-02）。
 *
 * 触发点刻意放在**主进程**而不是后备页脚本：协议面不新开 channel（`REQ-U-10` 的 C-06），
 * 页面自检只能给页内说明，弹框必须由仍然可靠的一侧发起。两条出口都不依赖渲染层：
 * 钮 0 由主进程重载主界面地址，钮 1 直接 `app.quit()`（复用 `dialog.fatal.quit` 一枚词条，
 * 同一句「退出应用」不在三处重复拷贝）。
 */
export function buildFallbackDialog(t: NativeTranslate): MessageBoxOptions {
  return {
    type: 'warning',
    buttons: [t('dialog.fallback.retry'), t('dialog.fatal.quit')],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
    title: t('dialog.fallback.title'),
    message: t('dialog.fallback.message'),
    detail: t('dialog.fallback.detail'),
  }
}

/** 主进程未捕获异常的去重窗：同因异常在窗内只弹一次，避免弹框风暴 */
export const FATAL_DIALOG_WINDOW_MS = 10_000

let lastFatal = { key: '', at: 0 }

export function fatalDialogFingerprint(error: unknown): string {
  if (error instanceof Error) return `${error.name}:${error.message.split('\n')[0] ?? ''}`
  return String(error).split('\n')[0] ?? ''
}

export function shouldShowFatalDialog(error: unknown, now: number = Date.now()): boolean {
  const key = fatalDialogFingerprint(error)
  if (key === lastFatal.key && now - lastFatal.at < FATAL_DIALOG_WINDOW_MS) return false
  lastFatal = { key, at: now }
  return true
}

/** 仅测试用 */
export function resetFatalDialogForTests(): void {
  lastFatal = { key: '', at: 0 }
}

/**
 * 宿主是否已进入退出流程——由 `host/src/main/index.ts` 的 `before-quit` 置位，
 * 供 `decideRecoveryAction` 的忽略臂取值。Electron 的 `app` 没有公开的 `isQuitting`，
 * 因此退出态由本模块自己持有，与 `tray.ts` 的 `isQuitting` getter 各自独立
 * （后者管关闭放行，本值管「崩溃是预期收尾、不要再翻后备页」）。
 */
let quitting = false

export function markAppQuitting(): void {
  quitting = true
}

export function appIsQuitting(): boolean {
  return quitting
}
