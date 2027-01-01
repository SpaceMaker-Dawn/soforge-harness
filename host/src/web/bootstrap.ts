import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ConfirmReply, ConfirmationRequest, HarnessPluginTable } from '@soforge/harness-core'
import type { PublicAppConfig } from '@soforge/harness-protocol'
import { AuthStore } from '../main/auth-store'
import { WorkbenchLicenseManager, desktopApiBase } from '../main/workbench-license'
import { ModelConnectionService } from '../main/model-connection-service'
import { ModelConnectionStore } from '../main/model-connection-store'
import { HarnessAuditStore } from '../main/audit-store'
import { McpTransportFileStore } from '../main/mcp-transport-store'
import { ComfyBridge } from '../main/comfy'
import { EngineManager } from '../main/engine-manager'
import { createHarnessPlugins } from '../main/harness-plugins'
import { createHarnessKernelHost, type HarnessKernelHost } from '../main/harness-kernel-host'
import { loadAppConfig, describeLoadedConfig, type LoadedAppConfig } from '../main/config-loader'
import { setAppLocale, systemLocale } from '../main/locale'
import { CONFIRM_PREFS_FILE, configureConfirmPrefsFile } from '../main/confirm-prefs'
import { WorkspaceDb } from '../main/workspace-db'
import { handleMediaRequest } from '../main/media-handler'
import type { IpcHostBindings, IpcModule } from '../main/bindings/ipc/contract'
import { registerAppIpc } from '../main/bindings/ipc/app-ipc'
import { registerWindowIpc } from '../main/bindings/ipc/window-ipc'
import { registerAuthIpc } from '../main/bindings/ipc/auth-ipc'
import { registerHarnessIpc } from '../main/bindings/ipc/harness-ipc'
import { registerPromptIpc } from '../main/bindings/ipc/prompt-ipc'
import { registerModelsIpc } from '../main/bindings/ipc/models-ipc'
import { registerComfyIpc } from '../main/bindings/ipc/comfy-ipc'
import { registerEngineIpc } from '../main/bindings/ipc/engine-ipc'
import { registerWorkspaceIpc } from '../main/bindings/ipc/workspace-ipc'
import { registerSessionIpc } from '../main/bindings/ipc/session-ipc'
import { registerDataIpc } from '../main/bindings/ipc/data-ipc'
import { registerSkillIpc } from '../main/bindings/ipc/skill-ipc'
import { registerPresetIpc } from '../main/bindings/ipc/preset-ipc'
import { registerAgentIpc } from '../main/bindings/ipc/agent-ipc'
import { registerPluginsIpc } from '../main/bindings/ipc/plugins-ipc'
import { IPC } from '@soforge/harness-protocol'
import { createFileKeyProtector, createFileSecretCodec } from './secret-codec'
import { createWebIpcPorts } from './ports'
import { createWebApprovalController, registerWebToolIpc } from './tool-approval'
import { createWebTransport, type WebTransport } from './transport'
import { SseHub } from './sse'

export interface WebHostOverrides {
  authStore?: AuthStore
  license?: WorkbenchLicenseManager
  models?: ModelConnectionService
}

export interface WebHostOptions {
  /** 数据目录；默认 `SOFORGE_WEB_DATA_DIR` 或 `~/.soforge-web` */
  dataDir?: string
  /** 仓库/装配根（用于定位 `config/`）；默认按本模块位置推导 */
  projectRoot?: string
  appName?: string
  appVersion?: string
  /** 测试注入：替换认证/许可/模型装配（不改生产默认行为） */
  overrides?: WebHostOverrides
  /** 内核插件 profile，默认 `desktop`（Web 不装配 dev-hmr） */
  profile?: 'desktop' | 'dev'
}

export interface WebHost {
  dataDir: string
  projectRoot: string
  config: LoadedAppConfig
  publicConfig: PublicAppConfig
  kernelHost: HarnessKernelHost
  transport: WebTransport
  sse: SseHub
  approval: ReturnType<typeof createWebApprovalController>
  db: WorkspaceDb
  auth: AuthStore
  license: WorkbenchLicenseManager
  models: ModelConnectionService
  comfy: ComfyBridge
  engine: EngineManager
  auditStore: HarnessAuditStore
  /** `GET /media/<host>/<path>` 的处理器（与桌面 sf-media 同语义） */
  handleMedia(url: URL): Promise<Response>
  close(): Promise<void>
}

function defaultProjectRoot(): string {
  // 本文件位于 <repo>/host/src/web/bootstrap.ts；向上四级回到仓库根（构建产物下由调用方显式传 projectRoot）
  return resolve(fileURLToPath(new URL('../../../..', import.meta.url)))
}

/**
 * Web 宿主装配（1141 I-05）：与桌面 `host/src/main/index.ts` 同序装配同一批服务与内核插件，
 * 只把 Electron 专属实现替换为 Web 端口（无窗口/托盘/原生对话框，凭据走数据目录密钥编解码）。
 */
export async function startWebHost(options: WebHostOptions = {}): Promise<WebHost> {
  const projectRoot = options.projectRoot ? resolve(options.projectRoot) : defaultProjectRoot()
  const dataDir = options.dataDir
    ? resolve(options.dataDir)
    : process.env.SOFORGE_WEB_DATA_DIR?.trim()
      ? resolve(process.env.SOFORGE_WEB_DATA_DIR.trim())
      : join(homedir(), '.soforge-web')
  mkdirSync(dataDir, { recursive: true })

  const config = loadAppConfig({
    isPackaged: false,
    resourcesPath: join(projectRoot, 'apps', 'desktop', 'resources'),
    appPath: projectRoot,
    env: process.env,
  })
  const appConfig = config.config
  console.info(`[web-config] ${describeLoadedConfig(config)}`)
  setAppLocale(systemLocale(Intl.DateTimeFormat().resolvedOptions().locale || 'zh-CN'))
  configureConfirmPrefsFile(join(dataDir, CONFIRM_PREFS_FILE))

  const sse = new SseHub()
  const secretCodec = createFileSecretCodec(dataDir)
  const keyProtector = createFileKeyProtector(secretCodec)
  const auth = options.overrides?.authStore ?? new AuthStore(dataDir, secretCodec)
  const license = options.overrides?.license ?? new WorkbenchLicenseManager(
    dataDir,
    desktopApiBase(false, appConfig.backend.apiBase),
    () => auth.currentAccessToken(),
    (input, init) => fetch(input, init),
    secretCodec,
  )
  const models = options.overrides?.models ?? new ModelConnectionService({
    store: new ModelConnectionStore(dataDir, keyProtector),
    fallback: {
      baseUrl: process.env.SOFORGE_LLM_BASE_URL?.trim() || appConfig.llm.baseUrl,
      apiKey: process.env.SOFORGE_LLM_API_KEY?.trim() || appConfig.llm.apiKey,
      model: process.env.SOFORGE_LLM_MODEL?.trim() || appConfig.llm.model,
    },
  })
  // Web 侧没有启动期系统弹框：重建闸门记录告知并放行（隔离副本仍由 WorkspaceDb 落盘）
  const db = new WorkspaceDb(dataDir, keyProtector, (info) => {
    console.warn(`[web] workspace archive gate: ${info.reason}${info.backup ? ` backup=${info.backup}` : ''}`)
  })
  const mcpStore = new McpTransportFileStore(dataDir)
  const auditStore = new HarnessAuditStore(dataDir, () => [...models.secretApiKeys(), mcpStore.token])
  const comfy = new ComfyBridge()
  const engine = new EngineManager({
    userDataDir: dataDir,
    defaults: {
      attachEndpoint: appConfig.comfy.endpoint,
      managedPort: appConfig.comfy.managedPort,
    },
    configureEndpoint: (endpoint) => {
      try {
        comfy.configure(endpoint)
      } catch {
        // 端点不合法时保留旧配置，生成链路会给出可读错误
      }
    },
    sendStatus: (status) => sse.broadcast(IPC.engineEvent, status),
  })
  const approval = createWebApprovalController({
    emit: (channel, payload) => sse.broadcast(channel, payload),
    timeoutMs: appConfig.approval.timeoutMs,
  })
  const confirm = (request: ConfirmationRequest): Promise<ConfirmReply> => approval.request(request)

  let kernelHostRef: HarnessKernelHost | null = null
  const broadcastSkillChanged = () => sse.broadcast(IPC.skillChangedEvent, null)
  const projectSkillRoot = join(dataDir, 'skills', 'project')
  const customSkillRoot = join(dataDir, 'skills', 'custom')
  const userSkillRoot = join(dataDir, 'skills', 'user')
  const projectPresetRoot = join(dataDir, 'presets', 'project')
  const customPresetRoot = join(dataDir, 'presets', 'custom')
  const userPresetRoot = join(dataDir, 'presets', 'user')

  const pluginTable: HarnessPluginTable = {
    ...createHarnessPlugins({
      db,
      models,
      authStore: auth,
      license,
      auditStore,
      confirm,
      comfy,
      engine,
      transportStore: mcpStore,
      serverVersion: options.appVersion ?? '0.1.0',
      skillRoots: {
        project: projectSkillRoot,
        custom: customSkillRoot,
        user: userSkillRoot,
      },
      skillStatePath: join(dataDir, 'skill-packages.json'),
      broadcastSkillChanged,
      presetRoots: {
        project: projectPresetRoot,
        custom: customPresetRoot,
        user: userPresetRoot,
      },
      presetStatePath: join(dataDir, 'preset-packages.json'),
      agent: appConfig.agent,
      run: appConfig.run,
      tools: appConfig.tools,
      policy: appConfig.policy,
      broadcastStep: (payload) => sse.broadcast(IPC.agentStepEvent, payload),
      broadcastToken: (payload) => sse.broadcast(IPC.agentTokenEvent, payload),
    }),
  }

  // 内核 desktop profile 的 transport-desktop bundle 含 `transport-ipc` 槽位；
  // Web 端请求面由 `server.ts` 的 /api/rpc 驱动（transport 已在上方装配），此处只占位满足装配。
  pluginTable['transport-ipc'] = {
    component: {
      name: 'transport-ipc',
      apply() {
        // Web 传输不注册 Electron ipcMain handler
      },
    },
  }

  const ports = createWebIpcPorts({
    dataDir,
    appName: options.appName,
    appVersion: options.appVersion,
  })
  const bindings: IpcHostBindings = {
    authStore: auth,
    license,
    db,
    tray: () => null,
    notifications: () => null,
    startupNotice: () => db.startupNoticeState(),
    kernelService: <T,>(name: string) => kernelHostRef?.getService<T>(name),
    ports,
  }
  const ipcModules: IpcModule[] = [
    registerAppIpc,
    registerWindowIpc,
    registerAuthIpc,
    registerHarnessIpc,
    registerPromptIpc,
    registerModelsIpc,
    registerComfyIpc,
    registerEngineIpc,
    registerWorkspaceIpc,
    registerSessionIpc,
    registerDataIpc,
    registerSkillIpc,
    registerPresetIpc,
    registerAgentIpc,
    registerPluginsIpc,
    (handle) => registerWebToolIpc(handle, approval),
  ]
  const transport = createWebTransport(bindings, ipcModules)
  const kernelHost = createHarnessKernelHost(pluginTable, { profile: options.profile ?? 'desktop' })
  kernelHostRef = kernelHost
  const status = await kernelHost.start()
  if (status.state === 'running') {
    console.info(`[web-harness] kernel running plugins=${status.plugins} active=${status.active}`)
  } else {
    console.error(`[web-harness] kernel failed ${JSON.stringify(status.issues)}`)
  }
  engine.autoStart()

  let closed = false
  const close = async (): Promise<void> => {
    if (closed) return
    closed = true
    approval.settleAll('cancelled')
    await kernelHost.stop().catch(() => null)
    if (engine.isRunning()) await engine.dispose().catch(() => null)
    sse.closeAll()
    comfy.dispose()
    license.flush()
    try {
      db.close()
    } catch {
      // 退出时数据库已关闭或不可用，忽略
    }
  }

  return {
    dataDir,
    projectRoot,
    config,
    publicConfig: config.publicConfig,
    kernelHost,
    transport,
    sse,
    approval,
    db,
    auth,
    license,
    models,
    comfy,
    engine,
    auditStore,
    handleMedia: (url) => handleMediaRequest(comfy, db, auth, url, (input) => fetch(input)),
    close,
  }
}
