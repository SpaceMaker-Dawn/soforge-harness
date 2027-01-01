# soforge-web

SoForge Harness 的 Web 客户端与本地服务端宿主（本机单用户形态，1141）。

- **界面**：复用公共 UI 包 `@soforge/harness-ui`（`packages/harness-ui`，与桌面端同一份源码）；本目录只保留入口与浏览器桥接。
- **桥接**：`src/web-bridge.ts` 在浏览器构造与桌面 preload 同名同形的 `window.soforgeDesktop` 与 `window.sfConfig`——RPC 走 `POST /api/rpc`，事件走 `GET /api/events`（SSE），窗口/文件选择/下载/剪贴板/外链在浏览器本地处理。
- **服务端**：`host/src/web`（与 `host/src/main` 同一套内核装配与 IPC handler）；数据目录默认 `~/.soforge-web`，可用 `SOFORGE_WEB_DATA_DIR` 覆盖；默认只监听 `127.0.0.1`。
- **媒体**：`/media/<host>/<path>` 对应桌面 `sf-media://`（工作区产物、缩略图、ComfyUI 预览）。

## 命令

在仓库根目录执行：

```bash
npm run dev:web     # 开发：Vite（5181）+ 同进程启动 Web 宿主（中间件挂 /api 与 /media）
npm run build:web   # 构建客户端 dist/ 与 SSR 服务端 dist-server/
npm run start:web   # 运行生产服务端（同源托管 dist/，默认 127.0.0.1:5180）
```

环境变量：`SOFORGE_WEB_DATA_DIR`（数据目录）、`SOFORGE_WEB_PORT`（端口，默认 5180）、`SOFORGE_WEB_HOST`（监听地址，默认 127.0.0.1）。

详细口径见 `docs/02-需求/1141-Web客户端与本地服务端/`。
