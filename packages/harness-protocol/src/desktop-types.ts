/**
 * 客户端-宿主信封与工作台数据词表（B12 自包含化）。
 *
 * 这些类型是形态无关的客户端词表：桌面 IPC 投影（apps/desktop/src/shared/ipc.ts）
 * 从这里 re-export，未来 Web/CLI/移动客户端直接复用本文件。
 * 协议级类型（HarnessInvokeArguments/ComfyImageRef 等）在 @soforge/harness-protocol。
 */

// 协议级类型（HarnessInvokeArguments/ComfyImageRef 等）在 @soforge/harness-protocol。

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } }

export interface AuthUser {
  id: string
  email: string
  nickname: string
  avatarUrl: string
  role: string
  levelCode: string
  vipLevel: string
  /** VIP 到期时间（毫秒）；0 表示永久有效。 */
  vipExpireAt: number
}

export interface AuthSession {
  token: string
  refreshToken: string
  expiresAt: number
  user: AuthUser
}

export interface AuthLoadResult {
  session: AuthSession | null
  persisted: boolean
}

export interface PickedFile {
  name: string
  mimeType: string
  bytes: ArrayBuffer
}

export interface SaveImageEntry {
  name: string
  bytes: ArrayBuffer
}

export interface SaveImagesResult {
  saved: boolean
  canceled: boolean
  directory?: string
}

export interface WorkspaceOutputSaved {
  workspaceId: string
  relPath: string
  /** 扩展名不在闭集内、已按 `.png` 回落时为 true（D-04 ②）；未回落时该字段缺席＝历史形状不变。 */
  extensionFallback?: boolean
}

/**
 * 越界例外的返回值（1128）：三态 + 目标文件名，**不含任何绝对路径**（R-04）。
 * 与 `SaveImagesResult` 同形制：只回 basename，界面据此提示，宿主侧审计另记整路径指纹。
 */
export interface WorkspaceExternalSaveResult {
  saved: boolean
  canceled: boolean
  name?: string
  bytes?: number
}

export interface ThumbnailPutResult {
  ref: string
  bytes: number
  reused: boolean
}
