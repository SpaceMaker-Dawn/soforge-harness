import { existsSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startWebHost, type WebHost, type WebHostOptions } from './bootstrap'
import { createWebRequestHandler } from './server'

export interface WebServerOptions extends WebHostOptions {
  host?: string
  port?: number
  staticDir?: string
}

export interface WebServer {
  host: WebHost
  server: Server
  url: string
  port: number
  close(): Promise<void>
}

/**
 * 生产/独立进程入口（1141 I-06／D-08）：启动 Web 宿主并同源托管 `apps/web/dist` 静态资源。
 * 监听地址默认 127.0.0.1:5180（`SOFORGE_WEB_HOST` / `SOFORGE_WEB_PORT` 可覆盖）。
 */
export async function startWebServer(options: WebServerOptions = {}): Promise<WebServer> {
  const hostname = options.host ?? (process.env.SOFORGE_WEB_HOST?.trim() || '127.0.0.1')
  const port = options.port ?? Number(process.env.SOFORGE_WEB_PORT ?? 5180)
  const webRoot = resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  const projectRoot = options.projectRoot ?? webRoot
  const candidateStatic = options.staticDir ?? resolve(fileURLToPath(new URL('../dist', import.meta.url)))
  const staticDir = existsSync(candidateStatic) ? candidateStatic : undefined
  const host = await startWebHost({ ...options, projectRoot })
  const handler = createWebRequestHandler(host, { staticDir })
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void handler(req, res).catch((error) => {
      if (res.writableEnded) return
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: { code: 'desktop_error', message: error instanceof Error ? error.message : '服务端错误' } }))
    })
  })
  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen)
    server.listen(port, hostname, () => {
      server.removeListener('error', rejectListen)
      resolveListen()
    })
  })
  const address = server.address()
  const actualPort = typeof address === 'object' && address ? address.port : port
  const url = `http://${hostname === '0.0.0.0' ? '127.0.0.1' : hostname}:${actualPort}`
  let closing: Promise<void> | null = null
  return {
    host,
    server,
    url,
    port: actualPort,
    close: () => {
      if (!closing) {
        closing = (async () => {
          await new Promise<void>((resolveClose) => server.close(() => resolveClose()))
          await host.close()
        })()
      }
      return closing
    },
  }
}

async function main(): Promise<void> {
  const instance = await startWebServer()
  console.info(`[web] listening ${instance.url} dataDir=${instance.host.dataDir}`)
  const shutdown = () => {
    void instance.close().then(() => process.exit(0))
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    console.error('[web] start failed', error)
    process.exit(1)
  })
}
