// 开发态宿主装载入口：Vite 插件的 `ssrLoadModule('/server/bootstrap.ts')` 指向这里，
// 实际实现在仓库宿主层 `host/src/web`（1141 I-05／I-06）。
export { startWebHost, type WebHost, type WebHostOptions } from '../../../host/src/web/bootstrap'
export { createWebRequestHandler } from '../../../host/src/web/server'
