import type {
  LlmProbeResult,
  ModelConnectionInput,
  ModelConnectionPublic,
  ModelProbeRequest,
  ModelState,
} from '@desktop/shared/ipc'
import { createStore, useStore } from '@/runtime/store'
import { sfConfig } from '@/runtime/services/app-config'
import {
  activateModelConnection,
  deleteModelConnection,
  hasDesktopBridge,
  listModelConnections,
  probeModelConnection,
  saveModelConnection,
} from '@/services/desktop'

export type ModelsStatus = 'idle' | 'loading' | 'ready' | 'unavailable' | 'error'

export interface ModelsSnapshot {
  state: ModelState
  status: ModelsStatus
}

/** 无宿主或尚未加载时的回落：沿用统一配置下发的只读模型名。 */
export function fallbackModelState(): ModelState {
  const model = sfConfig()?.llm.model?.trim() ?? ''
  return {
    connections: [],
    activeId: null,
    persisted: false,
    effective: model
      ? { source: 'config', model, connectionId: null, connectionName: null }
      : { source: 'none', model: null, connectionId: null, connectionName: null },
  }
}

export const modelsStore = createStore<ModelsSnapshot>({
  state: fallbackModelState(),
  status: 'idle',
})

export function useModels(): ModelsSnapshot {
  return useStore(modelsStore)
}

let loadPromise: Promise<void> | null = null

export function ensureModelsLoaded(force = false): Promise<void> {
  const current = modelsStore.get()
  if (!hasDesktopBridge()) {
    if (current.status !== 'unavailable') {
      modelsStore.set({ ...current, status: 'unavailable' })
    }
    return Promise.resolve()
  }
  if (!force && (current.status === 'ready' || current.status === 'loading')) {
    return loadPromise ?? Promise.resolve()
  }
  modelsStore.set({ ...current, status: 'loading' })
  loadPromise = listModelConnections()
    .then((state) => {
      modelsStore.set({ state, status: 'ready' })
    })
    .catch(() => {
      const latest = modelsStore.get()
      modelsStore.set({ ...latest, status: 'error' })
    })
    .finally(() => {
      loadPromise = null
    })
  return loadPromise
}

function applyState(state: ModelState): ModelState {
  modelsStore.set({ state, status: 'ready' })
  return state
}

export async function saveModel(input: ModelConnectionInput): Promise<ModelState> {
  return applyState(await saveModelConnection(input))
}

export async function deleteModel(id: string): Promise<ModelState> {
  return applyState(await deleteModelConnection(id))
}

export async function activateModel(id: string | null, sessionId?: string | null): Promise<ModelState> {
  return applyState(await activateModelConnection(id, sessionId))
}

/**
 * 会话区选择模型（1076b）：写「本会话用哪条」，只作用这一个会话。
 * `null` 清除该会话的记录，回到按全局默认解析。走 `models:activate` 的会话腿，不新开频道。
 */
export function selectSessionModel(sessionId: string, id: string | null): Promise<ModelState> {
  return activateModel(id, sessionId)
}

/**
 * 行内开关翻转可选池成员（1076b）：整行回写 `models:save`，不送 `apiKey` 即留原密钥。
 * 缺席 = 启用，所以只有显式 `false` 才需要落盘；重新启用同样显式写 `true`（把已存的 `false` 翻回来）。
 */
export function setModelEnabled(
  connection: ModelConnectionPublic,
  enabled: boolean,
): Promise<ModelState> {
  return saveModel({
    id: connection.id,
    name: connection.name,
    protocol: connection.protocol,
    baseUrl: connection.baseUrl,
    model: connection.model,
    enabled,
    ...(connection.kind ? { kind: connection.kind } : {}),
  })
}

export function probeModel(request: ModelProbeRequest): Promise<LlmProbeResult> {
  return probeModelConnection(request)
}
