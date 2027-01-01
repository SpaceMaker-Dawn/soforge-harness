import { net, protocol } from 'electron'
import type { AuthStore } from '../auth-store'
import type { ComfyBridge } from '../comfy'
import type { WorkspaceDb } from '../workspace-db'
import { handleMediaRequest } from '../media-handler'

export const MEDIA_SCHEME = 'sf-media'

/**
 * sf-media 协议绑定（宿主投影）：工作区产物、缩略图与 ComfyUI 预览图。
 * 纯宿主能力：每请求现查当前账号，不经内核服务。
 *
 * 1141：请求体解析与可服务范围判定在无 electron 依赖的 `../media-handler.ts`，Web 宿主共用。
 */
export function registerMediaProtocol(comfy: ComfyBridge, db: WorkspaceDb, auth: AuthStore): void {
  protocol.handle(MEDIA_SCHEME, (request) =>
    handleMediaRequest(comfy, db, auth, new URL(request.url), (input) => net.fetch(input)),
  )
}
