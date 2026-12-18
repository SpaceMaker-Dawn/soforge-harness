import { DesktopError } from '@core'

/**
 * 1128 FE-02／FE-04：产出保存的失败分派（渲染层唯一判定点）。
 *
 * 分派只按 `DesktopError.code` 等值判定——不按 message 前缀（宿主文案是三语且会改），也不按
 * HTTP 状态（边界拒绝不是网络错误）。码字面与宿主 `WORKSPACE_ESCAPE_CODE` 逐字一致，改动只需
 * 改这里一枚；`bridge.ts` 的 `KNOWN_CODES` 是同一码的第二处登记（缺它则码在解包时被压掉）。
 *
 * 本模块不拼路径、不读目录名（FE-04）：落点前缀一律取宿主返回的 `relPath`。
 */

export const WORKSPACE_ESCAPE_CODE = 'workspace_escape'

export function isWorkspaceBoundaryRejection(error: unknown): boolean {
  return error instanceof DesktopError && error.code === WORKSPACE_ESCAPE_CODE
}

/** 逐张保存的结果：区分「已落盘」「边界拒绝」「引擎／网络失败」三态（F-4 的合流点在此拆开） */
export type OutputSaveOutcome<T> =
  | { status: 'saved'; file: T }
  | { status: 'rejected' }
  | { status: 'failed' }

/** 把一张产出的保存请求收敛成三态结果（调用点不再写 `.catch(() => null)`） */
export function outputSaveOutcome<T>(request: Promise<T>): Promise<OutputSaveOutcome<T>> {
  return request.then(
    (file) => ({ status: 'saved' as const, file }),
    (error: unknown) =>
      isWorkspaceBoundaryRejection(error) ? { status: 'rejected' as const } : { status: 'failed' as const },
  )
}

/**
 * 该提示哪几条 toast：拒绝与失败各一条，同轮两类都有就两条都提示（拒绝优先出现）。
 * 返回 locale 键，界面侧不做字符串拼接。
 */
export function outputSaveToastKeys(outcomes: readonly { status: string }[]): string[] {
  const keys: string[] = []
  if (outcomes.some((item) => item.status === 'rejected')) keys.push('workspace.toasts.outputBoundaryRejected')
  if (outcomes.some((item) => item.status === 'failed')) keys.push('workspace.toasts.outputSaveFailed')
  return keys
}
