import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { AuthStore } from './auth-store'
import type { ComfyBridge } from './comfy'
import type { WorkspaceDb } from './workspace-db'
import { isThumbnailName } from './workspace-assets'
import { WORKSPACE_OUTPUTS_DIRNAME, isWorkspaceContained, isWorkspaceRealContained } from './workspace-containment'
import { mimeForPath } from './workspace-output'

/**
 * 媒体请求处理器（1141 I-04 从 `media-protocol.ts` 抽出，无 electron 值依赖）：
 * 桌面 `media-protocol.ts` 经 `protocol.handle` 调用；Web 宿主经 `GET /media/<host>/<path>` 调用。
 *
 * `url` 形制与 `sf-media://<host>/<path>?...` 同形（Web 侧由服务器按 `/media/` 前缀还原）。
 */
export async function handleMediaRequest(
  comfy: Pick<ComfyBridge, 'endpointFor'>,
  db: Pick<WorkspaceDb, 'workspacePath' | 'readThumbnail'>,
  auth: Pick<AuthStore, 'currentUserId'>,
  url: URL,
  fetcher: (input: string) => Promise<Response>,
): Promise<Response> {
  try {
    if (url.host === 'workspace' && url.pathname === '/view') {
      const workspaceId = url.searchParams.get('id') ?? ''
      const relPath = url.searchParams.get('path') ?? ''
      const userId = auth.currentUserId()
      if (!userId) return new Response('Not found', { status: 404 })
      const root = workspaceId ? db.workspacePath(userId, workspaceId) : null
      if (!root || !relPath) return new Response('Not found', { status: 404 })
      // 可服务范围前缀与写侧同源（AC-13）：目录字面只在 `workspace-containment.ts` 出现一次。
      const outputsRoot = resolve(root, WORKSPACE_OUTPUTS_DIRNAME)
      const target = resolve(root, relPath)
      // 历史 `outputs/<会话段>/x.png` 仍在新前缀内，读侧不必迁移（Q-01＝不迁移）；
      // 包含性以**工作区根**为锚复判真实落点——只比 `outputs` 这一层时，`outputs` 自身被换成
      // 指向根外的链接就会自证通过（字符归一挡不住，F-2）。
      const servable = isWorkspaceContained(outputsRoot, target) && isWorkspaceRealContained(root, target)
      if (!servable || !existsSync(target)) {
        return new Response('Not found', { status: 404 })
      }
      const data = readFileSync(target)
      return new Response(new Uint8Array(data), {
        headers: { 'content-type': mimeForPath(target), 'cache-control': 'no-store' },
      })
    }
    if (url.host === 'thumbnails' && url.pathname === '/view') {
      const name = url.searchParams.get('name') ?? ''
      if (!isThumbnailName(name)) return new Response('Bad request', { status: 400 })
      const data = db.readThumbnail(name)
      if (!data) return new Response('Not found', { status: 404 })
      return new Response(new Uint8Array(data), {
        headers: { 'content-type': 'image/jpeg', 'cache-control': 'no-store' },
      })
    }
    if (url.host !== 'comfy' || url.pathname !== '/view') {
      return new Response('Not found', { status: 404 })
    }
    const filename = url.searchParams.get('filename') ?? ''
    const subfolder = url.searchParams.get('subfolder') ?? ''
    const type = url.searchParams.get('type') ?? 'output'
    if (!filename || filename.includes('..') || subfolder.includes('..') || !/^[\w-]+$/.test(type)) {
      return new Response('Bad request', { status: 400 })
    }
    const endpoint = comfy.endpointFor(url.searchParams.get('endpoint') ?? '')
    const params = new URLSearchParams({ filename, subfolder, type })
    const response = await fetcher(`${endpoint}/view?${params.toString()}`)
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'no-store')
    return new Response(response.body, { status: response.status, headers })
  } catch {
    return new Response('Media unavailable', { status: 404 })
  }
}
