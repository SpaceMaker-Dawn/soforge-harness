import { describeError } from '@soforge/harness-protocol'
import type { AppInfo, PluginRelaunchOptions } from '@soforge/harness-protocol'
import type { AuthService } from '@soforge/harness-core'
import type { AgentExecutor, RunSchedulerService } from '@soforge/harness-agent'
import { AgentError } from '@soforge/harness-agent'
import { HarnessToolError, type HarnessComfyGateway, type HarnessRuntime } from '@soforge/harness-runtime'
import type { HarnessPackagesService } from '@soforge/harness-skill'
import { LlmError, type LlmService } from '@soforge/harness-llm'
import type { AuthStore } from '../../auth-store'
import type { HarnessEngineService } from '../../harness-plugins'
import type { ModelConnectionService } from '../../model-connection-service'
import type { TrayController } from '../../tray'
import type { NotificationController } from '../../notifications'
import type { WorkbenchLicenseManager } from '../../workbench-license'
import type { WorkspaceDb, WorkspaceStartupNotice } from '../../workspace-db'
import { localWorkspaceUser, requireLocalWorkspaceSession } from '../../workspace-access'
import { WorkspaceBoundaryError } from '../../workspace-containment'

/**
 * IPC 投影的无 Electron 基座（1141 I-03）。
 *
 * 同一批 handler 模块既被桌面 `transport.ts`（electron `ipcMain`）装配，也被 Web 宿主
 * `host/src/web/transport.ts`（HTTP RPC + SSE）装配；本文件只放两边共用的类型、守卫、
 * 端口面与错误信封投影，不引用任何 electron 值。
 */

export interface IpcInvokeEvent {
  signal: AbortSignal
  sender?: unknown
}

export interface IpcFailure {
  ok: false
  error: { code: string; message: string; retryable?: boolean; hint?: string }
}

export interface IpcSuccess<T> {
  ok: true
  data: T
}

export type IpcResult<T> = IpcSuccess<T> | IpcFailure

export type IpcHandle = <T>(
  channel: string,
  fn: (event: IpcInvokeEvent, ...args: unknown[]) => T | Promise<T>,
) => void

export type IpcModule = (handle: IpcHandle, services: IpcServices) => void

/** 宿主系统能力端口（Electron 与 Web 各注入一套，见 D-05）。 */
export interface IpcDialogOpenOptions {
  title?: string
  buttonLabel?: string
  defaultPath?: string
  properties?: string[]
  filters?: Array<{ name: string; extensions: string[] }>
}

export interface IpcDialogSaveOptions {
  title?: string
  defaultPath?: string
  filters?: Array<{ name: string; extensions: string[] }>
}

export interface IpcMessageBoxOptions {
  type?: string
  title?: string
  message?: string
  detail?: string
  buttons?: string[]
  defaultId?: number
  cancelId?: number
  noLink?: boolean
}

export interface IpcWindowControl {
  isDestroyed?(): boolean
  isMaximized(): boolean
  isFocused(): boolean
  minimize(): void
  maximize(): void
  unmaximize(): void
  close(): void
}

export interface IpcHostPorts {
  dialogs: {
    openDirectory(options: IpcDialogOpenOptions): Promise<{ canceled: boolean; filePaths: string[] }>
    openFile(options: IpcDialogOpenOptions): Promise<{ canceled: boolean; filePaths: string[] }>
    saveFile(options: IpcDialogSaveOptions): Promise<{ canceled: boolean; filePath?: string }>
    messageBox(options: IpcMessageBoxOptions): Promise<{ response: number }>
  }
  shell: {
    openPath(path: string): Promise<string>
    openExternal(url: string): Promise<void>
  }
  clipboard: {
    writeText(text: string): void
  }
  app: {
    info(): AppInfo
    quit(): void | Promise<void>
    relaunch(options: PluginRelaunchOptions): void
    reload(): void
    paths(): { userData: string; downloads: string; documents: string }
  }
  window: {
    active(): IpcWindowControl | null
  }
}

export interface IpcHostBindings {
  authStore: AuthStore
  license: WorkbenchLicenseManager
  db: WorkspaceDb
  tray(): TrayController | null
  notifications(): NotificationController | null
  /**
   * 1093 IX-09：本轮启动的存档告知暂存（`app:startup-notice` 的取数口）。
   * 可选：装配点未注入即视为「本轮无告知」，通道返回 `null`，不影响其余 app 面。
   */
  startupNotice?(): WorkspaceStartupNotice | null
  /**
   * 1070：请求期解析内核服务（内核根上下文）。
   *
   * B0–B9 起的惰性访问器走插件作用域 ctx，请求期访问其他插件的服务会被 cordis
   * 以 without inject 拒绝（llmTest/engine/agents 全部同病）；统一改经内核宿主
   * getService 解析，保留「调用期解析 + 未就绪可读错误」语义。
   */
  kernelService<T>(name: string): T | undefined
  /** 1141：系统能力端口；桌面/Web 传输在装配时补齐（缺省由桌面传输注入 Electron 实现）。 */
  ports?: IpcHostPorts
}

/**
 * IPC 投影层的服务面。
 *
 * 宿主绑定（authStore/license/db/tray）是宿主自有能力：内核失败时仍然可用，
 * 对应「关键插件失败、应用继续走既有路径」的宿主语义。内核服务在调用期解析，
 * 未就绪时给出可读错误（与原 getService 用法一致）。
 */
export interface IpcServices extends IpcHostBindings {
  ports: IpcHostPorts
  auth(): AuthService
  harness(): HarnessRuntime
  llm(): LlmService
  comfy(): HarnessComfyGateway
  engine(): HarnessEngineService
  /** 1070：智能体执行器（内核服务，调用期解析） */
  agents(): AgentExecutor
  /** 1127（1119 B2-T1）：运行调度服务（内核服务，调用期解析） */
  runs(): RunSchedulerService
  /** 1076：模型连接（内核服务，调用期解析） */
  models(): ModelConnectionService
  /** 1127（1119 B1）：统一目录包服务（内核服务，调用期解析） */
  packages(): HarnessPackagesService
}

/** workspace/session/skill/data 的归属与许可门禁（与原 index.ts 语义逐字一致）。 */
export function createAuthGuards(services: IpcServices) {
  const workspaceUser = (userId: unknown): string =>
    localWorkspaceUser(() => services.authStore.currentUserId(), userId)
  const localSessionUser = (): string =>
    requireLocalWorkspaceSession(() => services.authStore.currentUserId())
  const currentWorkspaceUser = (): string => services.license.requireAccess().userId
  return { workspaceUser, localSessionUser, currentWorkspaceUser }
}

/**
 * 结构化错误信封投影（1137）：桌面 `transport.ts` 与 Web 传输共用同一实现，避免两端错误码漂移。
 */
export function toIpcFailure(error: unknown): IpcFailure {
  const rawCode = error != null && typeof error === 'object' && 'code' in error
    ? (error as { code?: unknown }).code
    : undefined
  // 1128：边界拒绝必须与三类内核错误同列，否则 code 会被压成 desktop_error、渲染层分派恒不生效。
  const structured =
    error instanceof HarnessToolError ||
    error instanceof AgentError ||
    error instanceof LlmError ||
    error instanceof WorkspaceBoundaryError
  if (!structured) {
    return {
      ok: false,
      error: { code: 'desktop_error', message: error instanceof Error ? error.message : '桌面操作失败' },
    }
  }
  // 1137：结构化错误信封只增可操作字段（错误自身覆盖优先，缺省走协议全码映射表）。
  const code = rawCode as string
  const record = error as { retryable?: unknown; hint?: unknown }
  const described = describeError(code, {
    ...(typeof record.retryable === 'boolean' ? { retryable: record.retryable } : {}),
    ...(typeof record.hint === 'string' && record.hint.trim() ? { hint: record.hint } : {}),
  })
  return {
    ok: false,
    error: {
      code,
      message: error instanceof Error ? error.message : '桌面操作失败',
      retryable: described.retryable,
      hint: described.hint,
    },
  }
}
