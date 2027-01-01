import type {
  LlmProbeResult,
  ModelConnectionInput,
  ModelConnectionPublic,
  ModelProbeRequest,
  ModelRemoteListRequest,
  ModelRemoteListResult,
  ModelState,
} from '@desktop/shared/ipc'
import { createStore, useStore } from '@/runtime/store'
import { sfConfig } from '@/runtime/services/app-config'
import {
  activateModelConnection,
  deleteModelConnection,
  hasDesktopBridge,
  listModelConnections,
  listRemoteModelConnections,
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
 * 草稿层（1111 收口批）：会话还没 mint（「新会话」草稿态）时，模型菜单选的那一行落在这里。
 * 只活在本进程内存——不落盘、不进 `sessionModels`；会话在 `WorkspaceView.tsx` 的
 * `ensureActiveSession()` 里诞生时由 `promoteDraftModelTo()` 转成那枚会话的会话选择，
 * 与 1113 的草稿档同形。立项理由同 `auth-tier-prefs.ts` 的草稿层：把草稿写进全局默认链
 * 会让输入框变成第二个「设置 › 模型」写点（一次选择改到后续所有会话）。
 */
let draftPromotion: Promise<void> | null = null

/** 用 store 而不是裸模块变量：菜单选完要立刻在芯片上看见，裸变量不触发重渲染 */
export const modelDraftStore = createStore<{ id: string | null }>({ id: null })

export function useDraftModel(): { id: string | null } {
  return useStore(modelDraftStore)
}

export function readDraftModel(): string | null {
  return modelDraftStore.get().id
}

export function writeDraftModel(id: string | null): void {
  modelDraftStore.set({ id })
}

/** 会话诞生时转交：没有草稿选行就是纯 no-op（不写会话层），转交后清空以免下一枚会话继承上一枚的选择。
 *  写入被拒（那行在别处被停用/删除）不阻断发送：回落生效链，运行卡片报的是实际生效的那一枚，不会谎称用了选过的行。 */
export function promoteDraftModelTo(sessionId: string): Promise<void> {
  const id = readDraftModel()
  if (!id) return Promise.resolve()
  writeDraftModel(null)
  draftPromotion = selectSessionModel(sessionId, id).then(
    () => undefined,
    () => undefined,
  )
  return draftPromotion
}

/**
 * 发送链在把请求交给宿主之前等一下：宿主是按会话 id 现读会话选择的，转交没落账就先起运行
 * 会让首轮按默认链取数——选了却没用上，是最坏的一种「看起来生效」。
 */
export function settleDraftModelPromotion(): Promise<void> {
  return draftPromotion ?? Promise.resolve()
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

/**
 * 远端型号列表（1111 R-04）：不写任何本地缓存——型号池以远端为准，缓存会把「新上线的型号」
 * 吞成不可见，而抽屉里重新拉取本就是一次免费 GET。
 */
export function listRemoteModels(
  request: ModelRemoteListRequest,
): Promise<ModelRemoteListResult> {
  return listRemoteModelConnections(request)
}
