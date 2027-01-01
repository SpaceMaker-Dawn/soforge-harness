import { fileURLToPath, URL } from 'node:url'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { devProxy } from '../../scripts/dev-proxy.mjs'

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ['@soforge/harness-core', '@soforge/harness-domain', '@soforge/harness-runtime', '@soforge/harness-llm', '@soforge/harness-protocol', '@soforge/harness-skill', '@soforge/harness-tool', '@soforge/harness-workflow'] })],
    build: {
      rollupOptions: {
        // 宿主层源码位于仓库根目录 host/（B9）；desktop 仍是产品装配包。
        input: { index: resolve('../../host/src/main/index.ts') },
      },
    },
  },
  preload: {
    // 沙箱 preload 只能 require electron 等白名单模块；协议包是 ESM/TS 源码，必须打包进来
    plugins: [externalizeDepsPlugin({ exclude: ['@soforge/harness-protocol'] })],
    build: {
      rollupOptions: {
        input: { index: resolve('./src/preload/index.ts') },
      },
    },
  },
  renderer: {
    root: resolve('./src/renderer'),
    resolve: {
      alias: [
        { find: /^@\/runtime$/, replacement: resolve('../../packages/harness-ui/src/runtime/index.ts') },
        { find: /^@soforge\/harness-ui$/, replacement: resolve('../../packages/harness-ui/src/main.tsx') },
        { find: /^@soforge\/harness-ui\/crash$/, replacement: resolve('../../packages/harness-ui/src/crash.ts') },
        { find: '@core', replacement: resolve('../../core') },
        { find: '@desktop/shared', replacement: resolve('../../packages/harness-ui/shared') },
        { find: '@', replacement: resolve('../../packages/harness-ui/src') },
      ],
      dedupe: ['react', 'react-dom'],
    },
    plugins: [react()],
    server: {
      port: 5174,
      strictPort: true,
      host: '127.0.0.1',
      open: false,
      proxy: devProxy(),
    },
    build: {
      assetsInlineLimit: 0,
      rollupOptions: {
        // 1115 `R-05`／`D-04`：崩溃后备页是第二个 renderer 入口。它与 index.html 同批落到
        // `out/renderer/`，因此 `app://soforge/crash.html` 天然可达——零新增协议面、
        // 零 `extraResources` 条目（方案评估 V-6／V-12）。dev 下由 Vite 按 root 直接服务同名路径。
        input: {
          index: resolve('./src/renderer/index.html'),
          crash: resolve('./src/renderer/crash.html'),
        },
      },
    },
  },
})
