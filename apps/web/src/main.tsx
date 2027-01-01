import { installWebBridge } from './web-bridge'

/**
 * Web 客户端入口（1141 I-08）。
 *
 * 先注入浏览器桥接（`window.sfConfig` + `window.soforgeDesktop`），再加载共享界面入口；
 * 共享界面源码在 `packages/harness-ui`，与桌面端同一份。
 */
async function bootstrap(): Promise<void> {
  await installWebBridge()
  const { setMediaProxyBase } = await import('@soforge/harness-ui/media')
  setMediaProxyBase('')
  await import('@soforge/harness-ui')
}

void bootstrap().catch((error) => {
  console.error('[soforge-web] 启动失败', error)
  const container = document.getElementById('app')
  if (container) {
    const notice = document.createElement('p')
    notice.setAttribute('role', 'alert')
    notice.textContent = 'SoForge Web 启动失败：无法连接本机宿主服务，请确认服务已启动后刷新页面。'
    container.appendChild(notice)
  }
})
