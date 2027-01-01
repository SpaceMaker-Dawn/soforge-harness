import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_TRAY_PREFS,
  IPC,
  normalizePublicAppConfig,
} from '@soforge/harness-protocol'
import type {
  AgentTokenDelta,
  AppCommand,
  AppLocale,
  ComfyEngineStatus,
  DesktopBridge,
  IpcResult,
  NotificationPrefs,
  PickedFile,
  PublicAppConfig,
  SaveImageEntry,
  SaveImagesResult,
  TrayPrefs,
  WindowState,
} from '@soforge/harness-protocol'

/**
 * Web 客户端桥接（1141 D-03／D-04／I-08）。
 *
 * 在浏览器侧构造与桌面 preload 同名同形的 `window.soforgeDesktop`：
 * - 绝大多数方法按既有 `IPC` channel 名转发到 `POST /api/rpc`，返回同一 `IpcResult` 信封；
 * - 事件订阅走 `GET /api/events`（SSE），按事件 channel 分发给渲染层监听器；
 * - 系统/文件能力在浏览器本地实现（窗口控件无操作、文件选择与下载、剪贴板、外链、偏好内存态）。
 */

const RPC_ENDPOINT = '/api/rpc'
const EVENTS_ENDPOINT = '/api/events'
const MAX_IMAGE_BYTES = 50 * 1024 * 1024
const MAX_WORKFLOW_BYTES = 8 * 1024 * 1024
const MAX_FILES = 8
const MAX_SAVE_IMAGES = 16

function fail(message: string): { ok: false; error: { code: string; message: string } } {
  return { ok: false, error: { code: 'desktop_error', message } }
}

async function rpc<T>(channel: string, ...args: unknown[]): Promise<IpcResult<T>> {
  try {
    const response = await fetch(RPC_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, args }),
    })
    if (!response.ok) {
      return fail(`服务请求失败（HTTP ${response.status}）`)
    }
    return (await response.json()) as IpcResult<T>
  } catch (error) {
    return fail(error instanceof Error ? error.message : '宿主服务不可达')
  }
}

type EventListener = (payload: unknown) => void
const listeners = new Map<string, Set<EventListener>>()
let eventSource: EventSource | null = null

function ensureEventStream(): void {
  if (eventSource || typeof EventSource === 'undefined') return
  try {
    eventSource = new EventSource(EVENTS_ENDPOINT)
    eventSource.onmessage = (event) => {
      try {
        const frame = JSON.parse(String(event.data)) as { channel?: unknown; payload?: unknown }
        if (typeof frame.channel !== 'string') return
        const set = listeners.get(frame.channel)
        if (!set) return
        for (const listener of [...set]) listener(frame.payload)
      } catch {
        // 忽略无法解析的事件帧，等待下一条
      }
    }
    // 连接错误由 EventSource 自动重连，无需手工处理
  } catch {
    eventSource = null
  }
}

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  ensureEventStream()
  const set = listeners.get(channel) ?? new Set<EventListener>()
  set.add(listener as EventListener)
  listeners.set(channel, set)
  return () => {
    set.delete(listener as EventListener)
    if (!set.size) listeners.delete(channel)
  }
}

function sanitizeName(value: string, fallback: string): string {
  const raw = (value || fallback).split(/[\\/]/).pop() ?? fallback
  const cleaned = raw.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-').trim()
  return cleaned || fallback
}

function mimeOf(file: File): string {
  if (file.type) return file.type
  const name = file.name.toLowerCase()
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg'
  if (name.endsWith('.webp')) return 'image/webp'
  return 'image/png'
}

function pickFiles(accept: string, multiple: boolean, maxFiles: number): Promise<File[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve([])
      return
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.multiple = multiple
    input.style.display = 'none'
    document.body.appendChild(input)
    let settled = false
    const finish = (files: File[]) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(files)
    }
    input.addEventListener('change', () => finish([...(input.files ?? [])].slice(0, maxFiles)))
    input.addEventListener('cancel', () => finish([]))
    input.click()
  })
}

function triggerDownload(name: string, bytes: ArrayBuffer, mimeType: string): void {
  const blob = new Blob([bytes], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

async function loadPublicConfig(): Promise<PublicAppConfig> {
  try {
    const response = await fetch('/api/config')
    if (!response.ok) return normalizePublicAppConfig(null)
    return normalizePublicAppConfig(await response.json())
  } catch {
    return normalizePublicAppConfig(null)
  }
}

export interface InstallWebBridgeOptions {
  /** 测试/定制用：覆盖配置拉取结果 */
  config?: PublicAppConfig
}

/**
 * 安装浏览器桥接：注入 `window.sfConfig` 与 `window.soforgeDesktop`。
 * 必须在加载共享 UI 入口（`@soforge/harness-ui`）之前调用。
 */
export async function installWebBridge(options: InstallWebBridgeOptions = {}): Promise<DesktopBridge> {
  const config = options.config ?? (await loadPublicConfig())
  const target = window as unknown as { sfConfig?: PublicAppConfig; soforgeDesktop?: DesktopBridge }
  target.sfConfig = config

  let trayPrefs: TrayPrefs = { ...DEFAULT_TRAY_PREFS }
  let notificationPrefs: NotificationPrefs = { ...DEFAULT_NOTIFICATION_PREFS }

  const windowStateOf = (): WindowState => ({
    maximized: false,
    focused: typeof document === 'undefined' ? true : document.hasFocus(),
  })

  const bridge: DesktopBridge = {
    info: () => rpc(IPC.appInfo),
    windowMinimize: async () => ({ ok: true, data: null }),
    windowToggleMaximize: async () => ({ ok: true, data: windowStateOf() }),
    windowClose: async () => ({ ok: true, data: null }),
    windowState: async () => ({ ok: true, data: windowStateOf() }),
    onWindowState: (listener) => subscribe(IPC.windowStateEvent, listener),
    onCommand: (listener: (command: AppCommand) => void) => subscribe(IPC.appCommand, listener),
    setUiScale: (factor) => {
      if (typeof factor === 'number' && Number.isFinite(factor) && factor > 0) {
        try {
          document.documentElement.style.zoom = String(factor)
        } catch {
          // 浏览器不支持 zoom 时保持默认缩放
        }
      }
    },

    authLoad: () => rpc(IPC.authLoad),
    authSave: (session, persist) => rpc(IPC.authSave, session, persist),
    authClear: () => rpc(IPC.authClear),
    workbenchLicenseRefresh: () => rpc(IPC.workbenchLicenseRefresh),
    workbenchLicenseStatus: () => rpc(IPC.workbenchLicenseStatus),

    setLocale: (locale: AppLocale) => rpc(IPC.appSetLocale, locale),

    appQuit: async () => ({ ok: true, data: null }),
    trayPrefs: async () => ({ ok: true, data: { ...trayPrefs } }),
    setTrayPrefs: async (patch) => {
      const closeBehavior = patch.closeBehavior
        ?? (patch.closeToTray === false ? 'quit' : trayPrefs.closeBehavior)
      trayPrefs = { ...trayPrefs, ...patch, closeBehavior, closeToTray: closeBehavior === 'minimize-to-tray' }
      return { ok: true, data: { ...trayPrefs } }
    },
    notificationPrefs: async () => ({ ok: true, data: { ...notificationPrefs } }),
    setNotificationPrefs: async (patch) => {
      notificationPrefs = { ...notificationPrefs, ...patch }
      return { ok: true, data: { ...notificationPrefs } }
    },
    notificationCapabilities: async () => ({ ok: true, data: { supported: false, systemSettings: false } }),
    showSystemNotification: async () => ({ ok: true, data: { shown: false } }),
    openNotificationSettings: async () => ({ ok: true, data: { opened: false } }),
    reportRunningTasks: async () => ({ ok: true, data: null }),
    quitReady: async () => ({ ok: true, data: null }),
    appStartupNotice: () => rpc(IPC.appStartupNotice),

    comfyConfigure: (endpoint) => rpc(IPC.comfyConfigure, endpoint),
    comfyProbe: (endpoint, timeoutMs) => rpc(IPC.comfyProbe, endpoint, timeoutMs),
    harnessSkills: () => rpc(IPC.harnessSkills),
    harnessInvoke: (args) => rpc(IPC.harnessInvoke, args),
    harnessRunGet: (runId) => rpc(IPC.harnessRunGet, runId),
    harnessRunCancel: (runId) => rpc(IPC.harnessRunCancel, runId),
    llmTest: () => rpc(IPC.llmTest),
    llmPromptOrganize: (input) => rpc(IPC.llmPromptOrganize, input),
    modelsList: () => rpc(IPC.modelsList),
    modelsSave: (input) => rpc(IPC.modelsSave, input),
    modelsDelete: (id) => rpc(IPC.modelsDelete, id),
    modelsActivate: (id, sessionId) => rpc(IPC.modelsActivate, id, sessionId),
    modelsProbe: (request) => rpc(IPC.modelsProbe, request),
    modelsListRemote: (request) => rpc(IPC.modelsListRemote, request),

    agentsList: () => rpc(IPC.agentsList),
    agentsRun: (params) => rpc(IPC.agentsRun, params),
    agentsRunGet: (agentRunId) => rpc(IPC.agentsRunGet, agentRunId),
    agentsRunCancel: (agentRunId) => rpc(IPC.agentsRunCancel, agentRunId),
    agentsRunLimits: () => rpc(IPC.agentsRunLimits),
    agentsBudgetEstimate: (params) => rpc(IPC.agentsBudgetEstimate, params),
    agentSettingsList: (userId) => rpc(IPC.agentSettingsList, userId),
    agentSettingsPut: (userId, agentId, enabled) => rpc(IPC.agentSettingsPut, userId, agentId, enabled),
    agentRunsList: (userId, agentId) => rpc(IPC.agentRunsList, userId, agentId),
    onAgentStepEvent: (listener) => subscribe(IPC.agentStepEvent, listener as (payload: unknown) => void),
    onAgentTokenEvent: (listener: (delta: AgentTokenDelta) => void) => subscribe(IPC.agentTokenEvent, listener),
    toolApprovalDecide: (requestId, decision) => rpc(IPC.toolApprovalDecide, requestId, decision),
    onToolApprovalEvent: (listener) => subscribe(IPC.toolApprovalEvent, listener),

    engineGetConfig: () => rpc(IPC.engineGetConfig),
    engineSaveConfig: (configValue) => rpc(IPC.engineSaveConfig, configValue),
    engineStatus: () => rpc(IPC.engineStatus),
    engineStart: () => rpc(IPC.engineStart),
    engineStop: () => rpc(IPC.engineStop),
    engineProbe: () => rpc(IPC.engineProbe),
    enginePickPath: (kind) => rpc(IPC.enginePickPath, kind),
    onEngineEvent: (listener: (status: ComfyEngineStatus) => void) => subscribe(IPC.engineEvent, listener),

    filesPickImages: async (multiple) => {
      try {
        const files = await pickFiles('image/png,image/jpeg,image/webp', multiple, MAX_FILES)
        const picked: PickedFile[] = []
        for (const file of files) {
          if (!file.size || file.size > MAX_IMAGE_BYTES) {
            return fail(`图片过大：${file.name || 'reference'}`)
          }
          picked.push({
            name: sanitizeName(file.name, 'reference.png'),
            mimeType: mimeOf(file),
            bytes: await file.arrayBuffer(),
          })
        }
        return { ok: true, data: picked }
      } catch (error) {
        return fail(error instanceof Error ? error.message : '读取图片失败')
      }
    },
    filesSaveImages: async (suggestedName, images) => {
      try {
        if (!Array.isArray(images) || !images.length) return fail('没有可保存的图片')
        if (images.length > MAX_SAVE_IMAGES) return fail('一次最多保存 16 张图片')
        const fallback = sanitizeName(suggestedName, 'soforge.png')
        const result: SaveImagesResult = { saved: true, canceled: false }
        for (const entry of images as SaveImageEntry[]) {
          if (!(entry.bytes instanceof ArrayBuffer) || entry.bytes.byteLength > MAX_IMAGE_BYTES) {
            return fail('图片数据不合法')
          }
          triggerDownload(sanitizeName(entry.name || fallback, fallback), entry.bytes, 'image/png')
        }
        return { ok: true, data: result }
      } catch (error) {
        return fail(error instanceof Error ? error.message : '保存图片失败')
      }
    },

    workspaceList: (userId, includeArchived) => rpc(IPC.workspaceList, userId, includeArchived),
    workspaceAdd: (userId) => rpc(IPC.workspaceAdd, userId),
    workspaceUpdate: (userId, id, patch) => rpc(IPC.workspaceUpdate, userId, id, patch),
    workspaceArchive: (userId, id) => rpc(IPC.workspaceArchive, userId, id),
    workspaceRestore: (userId, id) => rpc(IPC.workspaceRestore, userId, id),
    workspaceEnsureDefault: (userId, name) => rpc(IPC.workspaceEnsureDefault, userId, name),
    workspaceEnv: (userId, id) => rpc(IPC.workspaceEnv, userId, id),
    workspaceOpenFolder: (userId, id) => rpc(IPC.workspaceOpenFolder, userId, id),
    workspaceListDocs: (userId) => rpc(IPC.workspaceListDocs, userId),
    workspacePutDoc: (userId, doc) => rpc(IPC.workspacePutDoc, userId, doc),
    sessionList: (userId) => rpc(IPC.sessionList, userId),
    sessionListAll: (userId) => rpc(IPC.sessionListAll, userId),
    sessionPut: (doc) => rpc(IPC.sessionPut, doc),
    sessionRemove: (id, userId) => rpc(IPC.sessionRemove, id, userId),
    sessionProjection: (userId, sessionId) => rpc(IPC.sessionProjection, userId, sessionId),
    sessionPlanSet: (userId, input) => rpc(IPC.sessionPlanSet, userId, input),
    workspaceSaveOutput: (args) => rpc(IPC.workspaceSaveOutput, args),
    workspaceSaveExternal: (args) => rpc(IPC.workspaceSaveExternal, args),

    skillList: (userId) => rpc(IPC.skillList, userId),
    skillPut: (userId, skill) => rpc(IPC.skillPut, userId, skill),
    skillListCustom: (userId) => rpc(IPC.skillListCustom, userId),
    skillPutCustom: (userId, skill) => rpc(IPC.skillPutCustom, userId, skill),
    skillDeleteCustom: (userId, skillId) => rpc(IPC.skillDeleteCustom, userId, skillId),
    skillListPackages: (userId) => rpc(IPC.skillListPackages, userId),
    skillRoots: (userId) => rpc(IPC.skillRoots, userId),
    skillSetRoot: (userId, source, patch) => rpc(IPC.skillSetRoot, userId, source, patch),
    skillPickRoot: (userId) => rpc(IPC.skillPickRoot, userId),
    skillSetPackageEnabled: (userId, id, enabled) => rpc(IPC.skillSetPackageEnabled, userId, id, enabled),
    skillConfirmTrust: (userId, id, hash) => rpc(IPC.skillConfirmTrust, userId, id, hash),
    skillRevokeTrust: (userId, id) => rpc(IPC.skillRevokeTrust, userId, id),
    presetListPackages: (userId) => rpc(IPC.presetListPackages, userId),
    presetRoots: (userId) => rpc(IPC.presetRoots, userId),
    presetSetRoot: (userId, source, patch) => rpc(IPC.presetSetRoot, userId, source, patch),
    presetSetPackageEnabled: (userId, id, enabled) => rpc(IPC.presetSetPackageEnabled, userId, id, enabled),
    presetConfirmTrust: (userId, id, hash) => rpc(IPC.presetConfirmTrust, userId, id, hash),
    presetRevokeTrust: (userId, id) => rpc(IPC.presetRevokeTrust, userId, id),
    onSkillChanged: (listener: () => void) => subscribe(IPC.skillChangedEvent, () => listener()),
    skillPickWorkflow: async () => {
      try {
        const files = await pickFiles('.json,application/json', false, 1)
        const file = files[0]
        if (!file) return { ok: true, data: { canceled: true } }
        if (!file.size) return fail('工作流文件为空')
        if (file.size > MAX_WORKFLOW_BYTES) return fail('工作流文件过大')
        return { ok: true, data: { canceled: false, name: file.name || 'workflow.json', content: await file.text() } }
      } catch (error) {
        return fail(error instanceof Error ? error.message : '读取工作流失败')
      }
    },
    pluginsList: () => rpc(IPC.pluginsList),
    pluginsOpenFolder: () => rpc(IPC.pluginsOpenFolder),
    appRelaunch: async () => {
      if (typeof location !== 'undefined') location.reload()
      return { ok: true, data: null }
    },
    assetPutThumbnail: (dataUrl) => rpc(IPC.assetPutThumbnail, dataUrl),
    dataExport: () => rpc(IPC.dataExport),
    dataImport: () => rpc(IPC.dataImport),
    dataTidy: () => rpc(IPC.dataTidy),

    clipboardWriteText: async (text) => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text)
          return { ok: true, data: { written: true } }
        }
        const area = document.createElement('textarea')
        area.value = text
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const ok = document.execCommand('copy')
        area.remove()
        return { ok: true, data: { written: ok } }
      } catch (error) {
        return fail(error instanceof Error ? error.message : '写入剪贴板失败')
      }
    },
    externalOpen: async (url) => {
      try {
        const parsed = new URL(url)
        if (parsed.protocol !== 'https:') return fail('只允许打开 https 链接')
        window.open(parsed.toString(), '_blank', 'noopener,noreferrer')
        return { ok: true, data: null }
      } catch {
        return fail('链接不合法')
      }
    },
    confirmPrefs: () => rpc(IPC.confirmPrefs),
    setConfirmPrefs: (patch) => rpc(IPC.confirmSetPrefs, patch),
    setExternalConfirmPolicy: (value) => rpc(IPC.externalConfirmPolicySet, value),
    getExternalConfirmPolicy: () => rpc(IPC.externalConfirmPolicyGet),
  }

  target.soforgeDesktop = bridge
  ensureEventStream()
  return bridge
}
