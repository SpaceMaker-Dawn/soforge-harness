import { Context } from 'cordis'
import type { Component, Fiber } from 'cordis'
import {
  enabledPlugins,
  resolveAssembly,
  type AssemblyIssue,
  type AssemblyResult,
  type HarnessBundle,
  type HarnessPatch,
  type HarnessPluginId,
  type HarnessProfile,
} from './assembly.ts'
import {
  PLUGIN_KINDS,
  type HarnessPluginCatalog,
  type PluginDescriptor,
  type PluginDescriptorView,
  type PluginFiberStateView,
  type PluginKind,
} from './plugin-descriptor.ts'

/** Cordis 的 FiberState 是 const enum，运行时不可导入；这里按字符串值镜像（cordis rc.16 起为字符串枚举）。 */
const FIBER_STATE = {
  PENDING: 'PENDING',
  VALIDATING: 'VALIDATING',
  LOADING: 'LOADING',
  ACTIVE: 'ACTIVE',
  UPDATING: 'UPDATING',
  UNLOADING: 'UNLOADING',
  FAILED: 'FAILED',
  DISPOSED: 'DISPOSED',
} as const

export interface HarnessPluginModule {
  component: Component<any>
  config?: Readonly<Record<string, unknown>>
}

export type HarnessPluginTable = Partial<Record<HarnessPluginId, HarnessPluginModule>>

export interface HarnessKernelOptions {
  profile: HarnessProfile
  bundles: readonly HarnessBundle[]
  patch?: HarnessPatch
  /** 可注入描述符目录（测试用）；缺省＝编译期目录 `HARNESS_PLUGIN_DESCRIPTORS`。 */
  descriptors?: Readonly<Record<string, PluginDescriptor>>
  plugins: HarnessPluginTable
  /** 等待插件脱离 LOADING 的上限；PENDING（缺依赖）不等待。 */
  settleMs?: number
}

export interface HarnessKernel {
  context: Context
  assembly: AssemblyResult
  fibers: ReadonlyMap<HarnessPluginId, Fiber>
  issues: readonly AssemblyIssue[]
  states: () => Readonly<Record<string, string>>
  /** 按插件 id 卸载单个插件；cordis 在 provide 清理时会等待其依赖方先卸载。 */
  disposePlugin: (id: HarnessPluginId) => Promise<void>
  /** 按插件 id 卸载并重新装配（沿用装配期 config）；返回新 fiber 的状态值。 */
  reloadPlugin: (id: HarnessPluginId) => Promise<string>
  dispose: () => Promise<void>
}

/**
 * 建立根上下文并装配插件。
 *
 * 事实源：ARC-07 第 3、10 章；1068 I-03。
 * 不在这里执行具体能力：插件由宿主传入，缺少插件只记 issue，不静默跳过。
 */
export async function createHarnessKernel(options: HarnessKernelOptions): Promise<HarnessKernel> {
  const assembly = resolveAssembly(options.profile, options.bundles, options.patch, options.descriptors)
  const issues: AssemblyIssue[] = [...assembly.issues]
  const context = new Context()
  const fibers = new Map<HarnessPluginId, Fiber>()
  const settleMs = options.settleMs ?? 200
  /** 装配期就拍板的组件与配置；reloadPlugin 按它重入，不重新走 bundle/patch。 */
  const definitions = new Map<HarnessPluginId, HarnessPluginModule & { config: Record<string, unknown> }>()
  let lifecycle: Promise<unknown> = Promise.resolve()
  let disposed = false
  let disposePromise: Promise<void> | null = null

  const serialize = <T>(work: () => Promise<T>): Promise<T> => {
    const run = lifecycle.then(work, work)
    lifecycle = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  for (const entry of enabledPlugins(assembly)) {
    const plugin = options.plugins[entry.id]
    if (!plugin) {
      issues.push({
        code: 'plugin_missing',
        pluginId: entry.id,
        message: `插件未提供实现：${entry.id}`,
      })
      continue
    }
    const config = entry.config ?? plugin.config ?? {}
    definitions.set(entry.id, { ...plugin, config })
    try {
      const fiber = context.use(plugin.component, config)
      fibers.set(entry.id, fiber)
    } catch (error) {
      issues.push({
        code: 'plugin_failed',
        pluginId: entry.id,
        message: `插件装配失败：${entry.id}：${messageOf(error)}`,
      })
    }
  }

  await settle(fibers, settleMs)

  for (const [id, fiber] of fibers) {
    if (String(fiber.state) === FIBER_STATE.FAILED) {
      issues.push({ code: 'plugin_failed', pluginId: id, message: `插件加载失败：${id}` })
    } else if (String(fiber.state) === FIBER_STATE.PENDING) {
      issues.push({ code: 'plugin_pending', pluginId: id, message: `插件等待依赖：${id}` })
    }
  }

  const withIssues: AssemblyResult = { ...assembly, issues, ok: issues.length === 0 }
  const catalog = createPluginCatalog(withIssues, fibers, issues)
  // 1127（1119 D-01）：描述符目录与 fiber 状态只有内核持有；由根上下文提供，不新增插件 id。
  context.provide('plugins', catalog)

  return {
    context,
    assembly: withIssues,
    fibers,
    issues,
    states: () => Object.fromEntries([...fibers].map(([id, fiber]) => [id, fiber.state])),
    disposePlugin: (id) => serialize(async () => {
      if (disposed) throw new Error(`内核已停止，无法卸载：${id}`)
      const fiber = fibers.get(id)
      if (!fiber) throw new Error(`插件未装配，无法卸载：${id}`)
      // dispose 会等依赖方先卸载（cordis provide 清理语义），返回时依赖方已回 PENDING。
      await fiber.dispose()
      fibers.delete(id)
    }),
    reloadPlugin: (id) => serialize(async () => {
      if (disposed) throw new Error(`内核已停止，无法重载：${id}`)
      const definition = definitions.get(id)
      if (!definition) throw new Error(`插件无实现，无法重载：${id}`)
      const existing = fibers.get(id)
      if (existing) {
        await existing.dispose()
        fibers.delete(id)
      }
      const fiber = context.use(definition.component, definition.config)
      fibers.set(id, fiber)
      await settle(new Map([[id, fiber]]), settleMs)
      return String(fiber.state)
    }),
    dispose: () => {
      if (disposePromise) return disposePromise
      disposed = true
      disposePromise = serialize(async () => {
        const ordered = [...fibers.values()].reverse()
        for (const fiber of ordered) {
          try {
            await fiber.dispose()
          } catch {
            // 单个插件清理失败不阻断其余插件；退出路径以尽量收敛为准。
          }
        }
        fibers.clear()
      })
      return disposePromise
    },
  }
}

const FIBER_STATE_NAME: Readonly<Record<string, PluginFiberStateView>> = {
  PENDING: 'pending',
  VALIDATING: 'pending',
  LOADING: 'loading',
  ACTIVE: 'active',
  UPDATING: 'active',
  UNLOADING: 'unloading',
  FAILED: 'failed',
  DISPOSED: 'disposed',
}

function createPluginCatalog(
  assembly: AssemblyResult,
  fibers: ReadonlyMap<HarnessPluginId, Fiber>,
  issues: readonly AssemblyIssue[],
): HarnessPluginCatalog {
  const views = (): PluginDescriptorView[] => assembly.descriptors.map((descriptor) => {
    const fiber = fibers.get(descriptor.id as HarnessPluginId)
    // 配置值不得进入只读投影：描述符只暴露 7 字段闭集，configKeys 只给键名。
    const { enabled, config, ...base } = descriptor
    return {
      descriptor: base,
      enabled,
      state: fiber ? FIBER_STATE_NAME[String(fiber.state)] ?? 'absent' : 'absent',
      configKeys: Object.keys(config ?? {}),
    }
  })
  const list = () => views()
  return {
    list,
    get: (id) => list().find((view) => view.descriptor.id === id),
    byKind: (kind: PluginKind) => list().filter((view) => view.descriptor.kind === kind),
    kinds: () => {
      const present = new Set(list().map((view) => view.descriptor.kind))
      return PLUGIN_KINDS.filter((kind) => present.has(kind))
    },
    issues: () => issues.map((issue) => ({ ...issue })),
  }
}

async function settle(fibers: ReadonlyMap<HarnessPluginId, Fiber>, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const loading = [...fibers.values()].some((fiber) => {
      const state = String(fiber.state)
      return state === FIBER_STATE.LOADING || state === FIBER_STATE.VALIDATING || state === FIBER_STATE.UPDATING
    })
    if (!loading) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
