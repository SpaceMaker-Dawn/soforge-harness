import { app, BrowserWindow, clipboard, dialog, ipcMain, shell } from 'electron'
import type {
  IpcMainInvokeEvent,
  MessageBoxOptions,
  MessageBoxReturnValue,
  OpenDialogOptions,
  OpenDialogReturnValue,
  SaveDialogOptions,
  SaveDialogReturnValue,
} from 'electron'
import type { AuthService, HarnessContext } from '@soforge/harness-core'
import type { AgentExecutor, RunSchedulerService } from '@soforge/harness-agent'
import type { HarnessComfyGateway, HarnessRuntime } from '@soforge/harness-runtime'
import type { HarnessPackagesService } from '@soforge/harness-skill'
import type { LlmService } from '@soforge/harness-llm'
import type { HarnessEngineService } from '../../harness-plugins'
import type { ModelConnectionService } from '../../model-connection-service'
import {
  toIpcFailure,
  type IpcHandle,
  type IpcHostBindings,
  type IpcHostPorts,
  type IpcInvokeEvent,
  type IpcModule,
  type IpcServices,
} from './contract'

export * from './contract'

/** 当前活跃窗口：窗口重建后 handler 无需重注册。 */
export function activeWindow(): BrowserWindow | undefined {
  return BrowserWindow.getAllWindows()[0]
}

export async function showOpenDialog(options: OpenDialogOptions): Promise<OpenDialogReturnValue> {
  const win = activeWindow()
  return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options)
}

export async function showSaveDialog(options: SaveDialogOptions): Promise<SaveDialogReturnValue> {
  const win = activeWindow()
  return win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options)
}

export async function showMessageBox(options: MessageBoxOptions): Promise<MessageBoxReturnValue> {
  const win = activeWindow()
  return win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options)
}

/** 桌面端口的 Electron 实现（1141 I-03）：Web 传输在 `host/src/web/ports.ts` 提供同形实现。 */
export function createElectronIpcPorts(): IpcHostPorts {
  return {
    dialogs: {
      openDirectory: (options) => showOpenDialog(options as OpenDialogOptions),
      openFile: (options) => showOpenDialog(options as OpenDialogOptions),
      saveFile: (options) => showSaveDialog(options as SaveDialogOptions),
      messageBox: (options) => showMessageBox(options as MessageBoxOptions),
    },
    shell: {
      openPath: (path) => shell.openPath(path),
      openExternal: async (url) => {
        await shell.openExternal(url)
      },
    },
    clipboard: {
      writeText: (text) => clipboard.writeText(text),
    },
    app: {
      info: () => ({
        name: app.getName(),
        version: app.getVersion(),
        platform: process.platform,
        arch: process.arch,
        isPackaged: app.isPackaged,
        electron: process.versions.electron ?? '',
        chrome: process.versions.chrome ?? '',
        node: process.versions.node ?? '',
        safeMode: process.argv.includes('--safe-mode'),
      }),
      quit: () => {
        app.quit()
      },
      relaunch: (options) => {
        const args = process.argv.slice(1).filter((arg) => arg !== '--safe-mode')
        if (options.safeMode) args.push('--safe-mode')
        app.relaunch({ args })
        app.exit(0)
      },
      reload: () => {
        const win = activeWindow()
        if (win && !win.isDestroyed()) win.webContents.reload()
      },
      paths: () => ({
        userData: app.getPath('userData'),
        downloads: app.getPath('downloads'),
        documents: app.getPath('documents'),
      }),
    },
    window: {
      active: () => activeWindow() ?? null,
    },
  }
}

/** 本进程注册的 handler；重复 channel 必须报错，不能静默覆盖其他传输插件。 */
const registeredHandlers = new Map<string, unknown>()

/**
 * transport-ipc 插件（ARC-08 宿主投影；B5 收口）。
 *
 * effect 内注册全部 IPC handler，插件卸载即逐个 removeHandler——传输层可插拔：
 * reloadPlugin('transport-ipc') 会先撤销再重新注册。handler 本体按域拆在
 * bindings/ipc/*-ipc.ts，本文件只做装配、信封与撤销。
 */
export function createIpcTransportPlugin(bindings: IpcHostBindings, modules: readonly IpcModule[]) {
  return {
    component: {
      name: 'transport-ipc',
      apply(ctx: HarnessContext) {
        const kernelService = bindings.kernelService
        const requireService = <T,>(name: string, label: string): T => {
          const service = kernelService<T>(name)
          if (!service) throw new Error(`${label}尚未就绪`)
          return service
        }
        const services: IpcServices = {
          ...bindings,
          ports: bindings.ports ?? createElectronIpcPorts(),
          auth: () => requireService<AuthService>('auth', '认证服务'),
          harness: () => requireService<HarnessRuntime>('harness', 'Harness 运行时'),
          llm: () => requireService<LlmService>('llm', '模型服务'),
          comfy: () => requireService<HarnessComfyGateway>('comfy', 'ComfyUI 网关'),
          engine: () => requireService<HarnessEngineService>('engine', '引擎服务'),
          agents: () => requireService<AgentExecutor>('agents', '智能体服务'),
          runs: () => requireService<RunSchedulerService>('runs', '运行调度服务'),
          models: () => requireService<ModelConnectionService>('models', '模型连接服务'),
          packages: () => requireService<HarnessPackagesService>('packages', '目录包服务'),
        }
        const channels: string[] = []
        const removeRegistered = (channel: string) => {
          ipcMain.removeHandler(channel)
          registeredHandlers.delete(channel)
        }
        const handle: IpcHandle = (channel, fn) => {
          if (registeredHandlers.has(channel)) throw new Error(`IPC channel 已注册：${channel}`)
          const handler = async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
            const controller = new AbortController()
            const onDestroyed = () => controller.abort()
            const invokeEvent = event as unknown as IpcInvokeEvent
            invokeEvent.signal = controller.signal
            if (event.sender.isDestroyed()) controller.abort()
            else event.sender.once('destroyed', onDestroyed)
            try {
              return { ok: true, data: await fn(invokeEvent, ...args) }
            } catch (error) {
              return toIpcFailure(error)
            } finally {
              event.sender.removeListener('destroyed', onDestroyed)
            }
          }
          ipcMain.handle(channel, handler)
          registeredHandlers.set(channel, handler)
          channels.push(channel)
        }
        try {
          for (const register of modules) register(handle, services)
        } catch (error) {
          for (const channel of channels) removeRegistered(channel)
          throw error
        }
        ctx.effect(() => () => {
          for (const channel of channels) removeRegistered(channel)
        })
      },
    },
  }
}
