import { basename, join } from 'node:path'
import { app, shell } from 'electron'
import { tNative } from '../../locale'
import { IPC } from '@soforge/harness-protocol'
import type { WorkspaceDoc, WorkspacePatch, WorkspaceRecord } from '@soforge/harness-domain'
import { saveComfyOutput, saveComfyOutputOutside } from '../../workspace-output'
import { workspaceSegment } from '../../workspace-containment'
import { workspaceEnvOf } from '../../workspace-env'
import type { SaveWorkspaceOutputArgs, WorkspaceExternalSaveResult } from '@soforge/harness-protocol'
import {
  showMessageBox,
  showOpenDialog,
  showSaveDialog,
  createAuthGuards,
  type IpcHandle,
  type IpcServices,
} from './transport'

export function registerWorkspaceIpc(handle: IpcHandle, services: IpcServices): void {
  const { workspaceUser, currentWorkspaceUser } = createAuthGuards(services)
  const db = services.db
  const ownedWorkspace = (userId: unknown, id: unknown): WorkspaceRecord => {
    const owner = workspaceUser(userId)
    if (typeof id !== 'string' || !id) throw new Error('缺少工作区标识')
    const record = db.getWorkspace(owner, id)
    if (!record) throw new Error('工作区不存在')
    return record
  }

  handle(IPC.workspaceList, (_event, userId, includeArchived) => {
    return db.listWorkspaces(workspaceUser(userId), Boolean(includeArchived))
  })
  handle(IPC.workspaceAdd, async (_event, userId) => {
    const owner = workspaceUser(userId)
    const picked = await showOpenDialog({
      title: tNative('dialog.chooseWorkspace'),
      buttonLabel: tNative('dialog.selectFolder'),
      properties: ['openDirectory', 'createDirectory'],
    })
    const directory = picked.filePaths[0]
    if (picked.canceled || !directory) return null
    return db.addWorkspace(owner, directory)
  })
  handle(IPC.workspaceUpdate, (_event, userId, id, patch) => {
    const owner = workspaceUser(userId)
    if (typeof id !== 'string' || !id) throw new Error('缺少工作区标识')
    const candidate = patch as WorkspacePatch | null
    if (!candidate || typeof candidate !== 'object') throw new Error('工作区参数不合法')
    return db.updateWorkspace(owner, id, candidate)
  })
  handle(IPC.workspaceArchive, (_event, userId, id) => {
    const owner = workspaceUser(userId)
    if (typeof id !== 'string' || !id) throw new Error('缺少工作区标识')
    db.archiveWorkspace(owner, id)
    return null
  })
  handle(IPC.workspaceRestore, (_event, userId, id) => {
    const owner = workspaceUser(userId)
    if (typeof id !== 'string' || !id) throw new Error('缺少工作区标识')
    db.restoreWorkspace(owner, id)
    return null
  })
  handle(IPC.workspaceEnsureDefault, (_event, userId, name) => {
    const owner = workspaceUser(userId)
    const title = typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : '工作区'
    return db.ensureDefaultWorkspace(owner, title)
  })
  handle(IPC.workspaceEnv, (_event, userId, id) => {
    return workspaceEnvOf(ownedWorkspace(userId, id))
  })
  handle(IPC.workspaceOpenFolder, async (_event, userId, id) => {
    const record = ownedWorkspace(userId, id)
    const failure = await shell.openPath(record.path)
    if (failure) throw new Error(failure)
    return null
  })
  handle(IPC.workspaceListDocs, (_event, userId) => {
    return db.listWorkspaceDocs(workspaceUser(userId))
  })
  handle(IPC.workspacePutDoc, (_event, userId, doc) => {
    const owner = workspaceUser(userId)
    if (!doc || typeof doc !== 'object') throw new Error('工作区文档不合法')
    return db.putWorkspaceDoc(owner, doc as WorkspaceDoc)
  })
  handle(IPC.workspaceSaveOutput, (_event, args) =>
    saveComfyOutput(db, currentWorkspaceUser(), args as SaveWorkspaceOutputArgs),
  )
  /**
   * 1128 I-09：越界例外通道（仅写类）。
   *
   * 目标位置只来自原生对话框：渲染层既拿不到也不能回传绝对路径（FE-01／FE-03），请求体沿用
   * `SaveWorkspaceOutputArgs` 的无路径形状。确认框默认项是取消且无可复位档位（Q-10=A），
   * 取消／关窗一律零写盘零审计；覆盖既有文件在 `saveComfyOutputOutside` 里恒拒（Q-07=A）。
   */
  handle<WorkspaceExternalSaveResult>(IPC.workspaceSaveExternal, async (_event, args) => {
    const owner = currentWorkspaceUser()
    const request = args as SaveWorkspaceOutputArgs
    const picked = await showSaveDialog({
      title: tNative('dialog.saveImage'),
      defaultPath: join(app.getPath('downloads'), workspaceSegment(request?.name, 'image')),
      filters: [{ name: tNative('dialog.imageFilter'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    })
    const destination = picked.filePath
    if (picked.canceled || !destination) return { saved: false, canceled: true }
    const confirm = await showMessageBox({
      type: 'warning',
      title: tNative('workspace.externalConfirmTitle'),
      message: tNative('workspace.externalConfirmTitle'),
      detail: tNative('workspace.externalConfirmBody', { name: basename(destination) }),
      buttons: [tNative('workspace.externalConfirmOk'), tNative('quit.cancel')],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    })
    if (confirm.response !== 0) return { saved: false, canceled: true }
    return saveComfyOutputOutside(db, owner, request, destination, app.getPath('userData'))
  })
}
