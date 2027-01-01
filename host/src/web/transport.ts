import { toIpcFailure, type IpcHandle, type IpcHostBindings, type IpcHostPorts, type IpcModule, type IpcResult, type IpcServices } from '../main/bindings/ipc/contract'
import type { AuthService } from '@soforge/harness-core'
import type { AgentExecutor, RunSchedulerService } from '@soforge/harness-agent'
import type { HarnessComfyGateway, HarnessRuntime } from '@soforge/harness-runtime'
import type { HarnessPackagesService } from '@soforge/harness-skill'
import type { LlmService } from '@soforge/harness-llm'
import type { HarnessEngineService } from '../main/harness-plugins'
import type { ModelConnectionService } from '../main/model-connection-service'

/**
 * Web 传输投影（1141 I-03／I-06）：与桌面 `createIpcTransportPlugin` 共用同一批 `IpcModule`
 * handler 与同一个 `toIpcFailure` 信封投影；差别只在请求入口是 `invoke(channel, args, signal)`
 * （由 `server.ts` 的 `POST /api/rpc` 调用）而非 `ipcMain.handle`。
 */
export interface WebTransport {
  invoke(channel: string, args: unknown[], signal: AbortSignal): Promise<IpcResult<unknown>>
  channels(): string[]
  has(channel: string): boolean
  services: IpcServices
}

export function createWebTransport(bindings: IpcHostBindings, modules: readonly IpcModule[]): WebTransport {
  const kernelService = bindings.kernelService
  const requireService = <T,>(name: string, label: string): T => {
    const service = kernelService<T>(name)
    if (!service) throw new Error(`${label}尚未就绪`)
    return service
  }
  const services: IpcServices = {
    ...bindings,
    ports: bindings.ports as IpcHostPorts,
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
  const handlers = new Map<string, (event: { signal: AbortSignal }, ...args: unknown[]) => unknown>()
  const handle: IpcHandle = (channel, fn) => {
    if (handlers.has(channel)) throw new Error(`IPC channel 已注册：${channel}`)
    handlers.set(channel, fn as (event: { signal: AbortSignal }, ...args: unknown[]) => unknown)
  }
  for (const register of modules) register(handle, services)
  return {
    services,
    channels: () => [...handlers.keys()],
    has: (channel) => handlers.has(channel),
    invoke: async (channel, args, signal) => {
      const handler = handlers.get(channel)
      if (!handler) {
        return { ok: false, error: { code: 'desktop_error', message: `未知通道：${channel}` } }
      }
      try {
        const data = await handler({ signal }, ...args)
        return { ok: true, data }
      } catch (error) {
        return toIpcFailure(error)
      }
    },
  }
}
