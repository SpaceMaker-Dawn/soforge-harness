import { existsSync, readFileSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import type { WebHost } from './bootstrap'

const MAX_BODY_BYTES = 8 * 1024 * 1024
const MEDIA_PREFIX = '/media/'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
}

export interface WebRequestHandlerOptions {
  /** 生产静态资源目录（`apps/web/dist`）；缺省只提供 API/媒体 */
  staticDir?: string
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(text)
}

function failure(message: string): { ok: false; error: { code: string; message: string } } {
  return { ok: false, error: { code: 'desktop_error', message } }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.byteLength
      if (size > MAX_BODY_BYTES) {
        rejectBody(new Error('请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')))
    req.on('error', () => rejectBody(new Error('请求读取失败')))
  })
}

function serveStatic(res: ServerResponse, staticDir: string, pathname: string): boolean {
  const root = resolve(staticDir)
  let rel = pathname
  try {
    rel = decodeURIComponent(pathname)
  } catch {
    return false
  }
  const target = resolve(root, `.${rel}`)
  const inside = target === root || target.startsWith(root + sep)
  let file = inside && existsSync(target) && statSync(target).isFile() ? target : ''
  if (!file) {
    // SPA 兜底：无扩展名的前端路由回落到 index.html
    if (extname(rel)) return false
    file = resolve(root, 'index.html')
    if (!existsSync(file)) return false
  }
  const data = readFileSync(file)
  res.writeHead(200, {
    'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': file.endsWith('index.html') ? 'no-store' : 'public, max-age=31536000, immutable',
  })
  res.end(data)
  return true
}

/**
 * Web 宿主 HTTP 处理器（1141 I-06）：
 * - `POST /api/rpc`：`{channel, args}` → `IpcResult` 信封（仅接受 `application/json`）；
 * - `GET /api/events`：SSE 事件流（宿主事件 channel）；
 * - `GET /api/config`：`PublicAppConfig`；
 * - `GET /media/<host>/<path>`：媒体处理器（与桌面 sf-media 同语义）；
 * - 其余（配置了 staticDir 时）：静态资源与 SPA 兜底。
 *
 * 仅面向本机单用户形态：默认只监听 127.0.0.1，无身份鉴权；JSON 约束用于挡掉跨站简单请求。
 */
export function createWebRequestHandler(host: WebHost, options: WebRequestHandlerOptions = {}) {
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const rawUrl = req.url ?? '/'
    const url = new URL(rawUrl, 'http://127.0.0.1')
    const method = (req.method ?? 'GET').toUpperCase()

    if (url.pathname === '/api/events') {
      if (method !== 'GET') {
        sendJson(res, 405, failure('仅支持 GET'))
        return
      }
      const unsubscribe = host.sse.subscribe(res)
      req.on('close', unsubscribe)
      return
    }

    if (url.pathname === '/api/config') {
      if (method !== 'GET') {
        sendJson(res, 405, failure('仅支持 GET'))
        return
      }
      sendJson(res, 200, host.publicConfig)
      return
    }

    if (url.pathname === '/api/rpc') {
      if (method !== 'POST') {
        sendJson(res, 405, failure('仅支持 POST'))
        return
      }
      const contentType = String(req.headers['content-type'] ?? '').toLowerCase()
      if (!contentType.startsWith('application/json')) {
        sendJson(res, 415, failure('请求 Content-Type 必须为 application/json'))
        return
      }
      let payload: unknown
      try {
        payload = JSON.parse(await readBody(req))
      } catch (error) {
        sendJson(res, 400, failure(error instanceof Error ? error.message : '请求体不合法'))
        return
      }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        sendJson(res, 400, failure('请求体必须是对象'))
        return
      }
      const record = payload as { channel?: unknown; args?: unknown }
      if (typeof record.channel !== 'string' || !record.channel) {
        sendJson(res, 400, failure('缺少 channel'))
        return
      }
      const args = Array.isArray(record.args) ? record.args : []
      const controller = new AbortController()
      const onClose = () => {
        if (!res.writableEnded) controller.abort()
      }
      req.on('close', onClose)
      try {
        const result = await host.transport.invoke(record.channel, args, controller.signal)
        sendJson(res, 200, result)
      } finally {
        req.removeListener('close', onClose)
      }
      return
    }

    if (url.pathname.startsWith(MEDIA_PREFIX)) {
      if (method !== 'GET') {
        sendJson(res, 405, failure('仅支持 GET'))
        return
      }
      const rest = url.pathname.slice(MEDIA_PREFIX.length)
      let mediaUrl: URL
      try {
        mediaUrl = new URL(`sf-media://${rest}${url.search}`)
      } catch {
        sendJson(res, 400, failure('媒体地址不合法'))
        return
      }
      try {
        const response = await host.handleMedia(mediaUrl)
        const body = Buffer.from(await response.arrayBuffer())
        res.writeHead(response.status, {
          'Content-Type': response.headers.get('content-type') ?? 'application/octet-stream',
          'Cache-Control': response.headers.get('cache-control') ?? 'no-store',
        })
        res.end(body)
      } catch {
        sendJson(res, 404, failure('Media unavailable'))
      }
      return
    }

    if ((method === 'GET' || method === 'HEAD') && options.staticDir) {
      if (serveStatic(res, options.staticDir, url.pathname)) return
    }

    sendJson(res, 404, failure('Not found'))
  }
}
