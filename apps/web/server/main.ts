// 生产服务端入口（vite --ssr 打包产物 `dist-server/main.js`）：启动 Web 宿主并同源托管 `dist/`。
export { startWebServer, type WebServer, type WebServerOptions } from '../../../host/src/web/main'
