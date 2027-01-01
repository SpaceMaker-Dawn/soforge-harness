/**
 * 1141：`sf-media://` 的形态适配点。
 * 桌面形态走自定义协议（`mediaProxyBase === null`）；Web 形态由入口调用 `setMediaProxyBase('')`
 * 映射到同源 `/media/<host>/view`（Web 宿主 `host/src/web/server.ts` 的媒体路由）。
 */
let mediaProxyBase: string | null = null

export function setMediaProxyBase(base: string | null): void {
  mediaProxyBase = base
}

export function mediaSchemeUrl(host: string, params: URLSearchParams): string {
  const query = params.toString()
  if (mediaProxyBase !== null) return `${mediaProxyBase}/media/${host}/view?${query}`
  return `sf-media://${host}/view?${query}`
}

export function workspaceFileUrl(source: { workspaceId: string; relPath: string }) {
  const params = new URLSearchParams({ id: source.workspaceId, path: source.relPath })
  return mediaSchemeUrl('workspace', params)
}

export function thumbnailUrl(name: string) {
  const params = new URLSearchParams({ name })
  return mediaSchemeUrl('thumbnails', params)
}
