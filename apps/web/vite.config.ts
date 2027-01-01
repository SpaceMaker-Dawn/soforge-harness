import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const resolvePath = (path: string) => fileURLToPath(new URL(path, import.meta.url))
const repoRoot = resolvePath('../..')

/**
 * 开发态同进程宿主插件（1141 D-08）：
 * 用 Vite 的 SSR 模块加载器装载 `server/bootstrap.ts`（即 `host/src/web` 的同一份代码），
 * 启动 Web 宿主并把 `/api/*`、`/media/*` 挂到 Vite 中间件上；浏览器只访问一个端口。
 */
function webHostPlugin(): Plugin {
  return {
    name: 'soforge-web-host',
    apply: 'serve',
    async configureServer(server) {
      const mod = (await server.ssrLoadModule('/server/bootstrap.ts')) as {
        startWebHost: (options?: Record<string, unknown>) => Promise<{ close(): Promise<void> }>
        createWebRequestHandler: (host: unknown) => (req: unknown, res: unknown) => Promise<void>
      }
      const host = await mod.startWebHost({ projectRoot: repoRoot })
      const handler = mod.createWebRequestHandler(host)
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '/'
        if (url.startsWith('/api/') || url.startsWith('/media/')) {
          void handler(req, res).catch(next)
          return
        }
        next()
      })
      server.httpServer?.once('close', () => {
        void host.close()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [webHostPlugin()],
  resolve: {
    alias: [
      { find: /^@\/runtime$/, replacement: resolvePath('../../packages/harness-ui/src/runtime/index.ts') },
      { find: /^@soforge\/harness-ui$/, replacement: resolvePath('../../packages/harness-ui/src/main.tsx') },
      { find: /^@soforge\/harness-ui\/crash$/, replacement: resolvePath('../../packages/harness-ui/src/crash.ts') },
      { find: /^@soforge\/harness-ui\/media$/, replacement: resolvePath('../../packages/harness-ui/src/workspace/data/media.ts') },
      { find: '@core', replacement: resolvePath('../../core') },
      { find: '@desktop/shared', replacement: resolvePath('../../packages/harness-ui/shared') },
      { find: '@', replacement: resolvePath('../../packages/harness-ui/src') },
    ],
    dedupe: ['react', 'react-dom'],
  },
  ssr: {
    // 工作区包入口是 TS 源码（非产物 JS）：SSR 装载/构建必须由 Vite 转译而不是交给 Node 直接 import
    noExternal: [/^@soforge\//],
  },
  server: {
    host: '127.0.0.1',
    port: 5181,
    strictPort: true,
    fs: { allow: [repoRoot] },
  },
})
