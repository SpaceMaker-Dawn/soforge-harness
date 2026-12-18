export type DesktopErrorCode =
  | 'bridge-unavailable'
  | 'bridge-failed'
  | 'storage-unavailable'
  | 'session-expired'
  | 'session-owner-mismatch'
  | 'generation-running'
  | 'generation-limit'
  | 'generation-cancelled'
  | 'comfy-offline'
  | 'skill-missing'
  | 'plugin-invalid'
  | 'plugin-failed'
  /**
   * 1128 R-06：工作区边界拒绝。宿主 `WorkspaceBoundaryError.code` 逐字穿过 IPC 信封，
   * 故这里必须与宿主字面完全一致（snake 族随宿主，不套本表其余成员的 kebab 形制）。
   */
  | 'workspace_escape'
  | 'unknown'

export class DesktopError extends Error {
  readonly code: DesktopErrorCode

  constructor(code: DesktopErrorCode, message: string, options?: { cause?: unknown }) {
    super(message)
    this.name = 'DesktopError'
    this.code = code
    if (options?.cause !== undefined) this.cause = options.cause
  }
}

export function isDesktopError(error: unknown): error is DesktopError {
  return error instanceof DesktopError
}

export function toDesktopError(error: unknown, fallbackCode: DesktopErrorCode = 'unknown'): DesktopError {
  if (error instanceof DesktopError) return error
  const message = error instanceof Error && error.message ? error.message : String(error ?? '')
  return new DesktopError(fallbackCode, message || '桌面端操作失败', { cause: error })
}
