import { mkdirSync } from 'node:fs'
import { IPC } from '@soforge/harness-protocol'
import type { PluginDescriptor } from '@soforge/harness-protocol'
import { pluginsRoot, scanPlugins } from '../../extensions'
import type { IpcHandle, IpcServices } from './contract'

export function registerPluginsIpc(handle: IpcHandle, services: IpcServices): void {
  handle<PluginDescriptor[]>(IPC.pluginsList, () => scanPlugins(services.ports.app.paths().userData))
  handle(IPC.pluginsOpenFolder, async () => {
    const root = pluginsRoot(services.ports.app.paths().userData)
    mkdirSync(root, { recursive: true })
    const failure = await services.ports.shell.openPath(root)
    if (failure) throw new Error(failure)
    return null
  })
}
