import { mkdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import type { IpcHostPorts } from '../main/bindings/ipc/contract'

export interface WebPortsOptions {
  dataDir: string
  appName?: string
  appVersion?: string
}

/**
 * Web 宿主的系统能力端口（1141 D-05／D-07／D-09）：
 * - 没有系统文件夹选择框：`workspace:add` 在数据目录 `workspaces/` 下新建目录并登记；
 * - 没有系统保存/打开文件与确认框：`saveFile`/`openFile` 按取消结算、`messageBox` 默认取拒绝项；
 * - 没有系统窗口/托盘/剪贴板/外链打开：窗口端口空、外链与剪贴板在浏览器桥本地处理；
 * - 所有数据落在 Web 数据目录，不触碰桌面 userData。
 */
export function createWebIpcPorts(options: WebPortsOptions): IpcHostPorts {
  const dataDir = options.dataDir
  const workspacesDir = join(dataDir, 'workspaces')
  return {
    dialogs: {
      openDirectory: async () => {
        mkdirSync(workspacesDir, { recursive: true })
        const directory = mkdtempSync(join(workspacesDir, 'ws-'))
        return { canceled: false, filePaths: [directory] }
      },
      openFile: async () => ({ canceled: true, filePaths: [] }),
      saveFile: async () => ({ canceled: true }),
      messageBox: async () => ({ response: 1 }),
    },
    shell: {
      openPath: async () => 'Web 版无法打开系统文件夹，请在服务端数据目录查看工作区文件',
      openExternal: async () => {},
    },
    clipboard: {
      writeText: () => {},
    },
    app: {
      info: () => ({
        name: options.appName ?? 'SoForge Harness',
        version: options.appVersion ?? '0.1.0',
        platform: 'web',
        arch: process.arch,
        isPackaged: false,
        electron: '',
        chrome: '',
        node: process.versions.node ?? '',
        safeMode: false,
      }),
      quit: () => {},
      relaunch: () => {},
      reload: () => {},
      paths: () => ({
        userData: dataDir,
        downloads: join(dataDir, 'downloads'),
        documents: join(dataDir, 'documents'),
      }),
    },
    window: {
      active: () => null,
    },
  }
}
