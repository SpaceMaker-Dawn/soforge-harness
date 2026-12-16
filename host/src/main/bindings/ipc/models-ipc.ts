import { IPC } from '@soforge/harness-protocol'
import type {
  ModelConnectionInput,
  ModelProbeRequest,
  ModelRemoteListRequest,
} from '@soforge/harness-protocol'
import type { IpcHandle, IpcServices } from './transport'

export function registerModelsIpc(handle: IpcHandle, services: IpcServices): void {
  const models = () => services.models()

  handle(IPC.modelsList, () => models().state())
  handle(IPC.modelsSave, (_event, input) =>
    models().save(input as ModelConnectionInput),
  )
  handle(IPC.modelsDelete, (_event, id) => models().remove(String(id)))
  // 1076b：第二参是可选会话 id——带它写该会话的选择，不带（或空串）写全局默认（同通道两义，见 CONTRACTS §1076）。
  // 非字符串即拒：`String({})` 得 `'[object Object]'`、`String(123)` 得 `'123'`，都是真值，
  // 会被当成合法会话标识落进会话表，换出一条永不生效、界面却显示成已选的死记录。
  handle(IPC.modelsActivate, (_event, id, sessionId) => {
    if (sessionId !== undefined && sessionId !== null && typeof sessionId !== 'string') {
      throw new Error('会话标识不合法')
    }
    return models().activate(
      id === null || id === undefined ? null : String(id),
      typeof sessionId === 'string' ? sessionId : null,
    )
  })
  handle(IPC.modelsProbe, (event, request) =>
    models().probe(request as ModelProbeRequest, event.signal),
  )
  // 1111 R-04：远端型号列表读侧。密钥只随请求体进来、只进请求头，出参只有型号 id 字符串。
  handle(IPC.modelsListRemote, (event, request) =>
    models().listRemote(request as ModelRemoteListRequest, event.signal),
  )
}
