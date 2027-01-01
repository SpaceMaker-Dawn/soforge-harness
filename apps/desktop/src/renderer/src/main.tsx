// 桌面渲染层薄入口：界面源码统一在公共 UI 包 `@soforge/harness-ui`（1141 I-01）。
// 桌面宿主由 preload 注入 `window.soforgeDesktop` / `window.sfConfig`，本文件只负责装载界面。
import '@soforge/harness-ui'
