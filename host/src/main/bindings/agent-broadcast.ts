import { BrowserWindow } from 'electron'
import { IPC } from '@soforge/harness-protocol'

/**
 * 桌面宿主：智能体步骤/增量事件广播（1141 I-04 从 harness-agent-host.ts 拆出）。
 * Web 宿主用 SSE 广播同形事件，不复用本文件。
 */
export function broadcastAgentStep(payload: { agentRunId: string; step: unknown }): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.agentStepEvent, payload)
  }
}

/** 1114 D-04：增量广播与步骤广播同骨架，只是载荷扁平且**从不进持久化**。 */
export function broadcastAgentToken(payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(IPC.agentTokenEvent, payload)
  }
}
