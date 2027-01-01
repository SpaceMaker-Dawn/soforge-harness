import type { ServerResponse } from 'node:http'

/**
 * 宿主 → 浏览器事件流（1141 D-03）：`GET /api/events` 的 SSE 订阅集合。
 * 帧形制：`data: {"channel": string, "payload": unknown}\n\n`。
 * 全部宿主事件都是单向推送，不使用 WebSocket（零新增运行时依赖）。
 */
export class SseHub {
  private readonly clients = new Set<ServerResponse>()

  get size(): number {
    return this.clients.size
  }

  subscribe(res: ServerResponse): () => void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.write(': connected\n\n')
    this.clients.add(res)
    return () => {
      this.clients.delete(res)
    }
  }

  broadcast(channel: string, payload: unknown = null): void {
    if (this.clients.size === 0) return
    const frame = `data: ${JSON.stringify({ channel, payload: payload ?? null })}\n\n`
    for (const res of this.clients) {
      try {
        res.write(frame)
      } catch {
        this.clients.delete(res)
      }
    }
  }

  closeAll(): void {
    for (const res of this.clients) {
      try {
        res.end()
      } catch {
        // 客户端已断开，忽略
      }
    }
    this.clients.clear()
  }
}
