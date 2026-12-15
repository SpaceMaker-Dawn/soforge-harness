import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getName: () => 'SoForge Harness',
    getVersion: () => '0.0.0-test',
    isPackaged: false,
    relaunch: vi.fn(),
    exit: vi.fn(),
    quit: vi.fn(),
    getPath: () => '',
  },
  clipboard: { writeText: vi.fn() },
  shell: { openExternal: vi.fn() },
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { EXTERNAL_CONFIRM_POLICIES, IPC } from '@soforge/harness-protocol'
import { registerAppIpc } from '@host/main/bindings/ipc/app-ipc'
import { setExternalConfirmPolicy } from '@host/main/external-confirm-policy'

/**
 * 1106 AUTH-1 I-05：宿主只读读回通道（`IPC.externalConfirmPolicyGet`）。
 * 契约判据见 `docs/02-需求/1106-调度持久化与授权收口/1106-调度持久化与授权收口-方案验收.md` AC-05。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')

type Handler = (event: unknown, ...args: unknown[]) => unknown

function mount(): Map<string, Handler> {
  const handlers = new Map<string, Handler>()
  registerAppIpc(
    ((channel: string, fn: Handler) => handlers.set(channel, fn)) as never,
    {
      tray: () => null,
      notifications: () => null,
      startupNotice: () => null,
    } as never,
  )
  return handlers
}

afterEach(() => {
  setExternalConfirmPolicy(null)
})

describe('1106 AUTH-1 I-05：宿主只读读回通道', () => {
  it('通道名与 handler 已注册：默认 ask，设 allow 后读回同值，设 null 回默认', () => {
    expect(IPC.externalConfirmPolicyGet).toBe('confirm:get-external-policy')
    expect(IPC.externalConfirmPolicySet).toBe('confirm:set-external-policy')
    const handlers = mount()
    const get = handlers.get(IPC.externalConfirmPolicyGet)
    const set = handlers.get(IPC.externalConfirmPolicySet)
    expect(get, 'externalConfirmPolicyGet handler 未注册').toBeTypeOf('function')
    expect(set, 'externalConfirmPolicySet handler 未注册').toBeTypeOf('function')

    expect(get!({})).toEqual({ policyOverride: 'ask' })

    set!({}, { policyOverride: 'allow', policyReason: 'auth.tier.full-access' })
    expect(get!({})).toEqual({ policyOverride: 'allow', policyReason: 'auth.tier.full-access' })

    set!({}, null)
    expect(get!({})).toEqual({ policyOverride: 'ask' })
    const reset = get!({}) as Record<string, unknown>
    expect('policyReason' in reset).toBe(false)
  })

  it('写侧非法值整对丢回缺省，读回不出现半个覆盖', () => {
    const handlers = mount()
    const get = handlers.get(IPC.externalConfirmPolicyGet)!
    const set = handlers.get(IPC.externalConfirmPolicySet)!
    set!({}, { policyOverride: 'allow', policyReason: 'C:\\Users\\x\\secret' })
    expect(get!({})).toEqual({ policyOverride: 'allow' })
    set!({}, { policyOverride: 'deny' })
    expect(get!({})).toEqual({ policyOverride: 'ask' })
    set!({}, { policyOverride: 'allow', policyReason: 'ok.reason' })
    set!({}, { policyOverride: 'nope' })
    expect(get!({})).toEqual({ policyOverride: 'ask' })
  })

  it('读回对象是副本：改返回对象不影响后续读回（反向臂）', () => {
    const handlers = mount()
    const get = handlers.get(IPC.externalConfirmPolicyGet)!
    setExternalConfirmPolicy({ policyOverride: 'allow', policyReason: 'auth.tier.full-access' })
    const first = get!({}) as { policyOverride: string; policyReason?: string }
    expect(first).toEqual({ policyOverride: 'allow', policyReason: 'auth.tier.full-access' })
    first.policyOverride = 'ask'
    first.policyReason = 'tampered'
    expect(get!({})).toEqual({ policyOverride: 'allow', policyReason: 'auth.tier.full-access' })

    const second = get!({}) as { policyOverride: string; policyReason?: string }
    second.policyOverride = 'ask'
    expect(get!({})).toEqual({ policyOverride: 'allow', policyReason: 'auth.tier.full-access' })
  })

  it('策略值集无新增：仍恰 ask／allow 两枚；写侧与读侧签名未改', () => {
    expect([...EXTERNAL_CONFIRM_POLICIES]).toEqual(['ask', 'allow'])
    const protocol = readFileSync(join(ROOT, 'packages/harness-protocol/src/desktop-ipc.ts'), 'utf8')
    expect(protocol).toContain("externalConfirmPolicyGet: 'confirm:get-external-policy'")
    expect(protocol).toContain('setExternalConfirmPolicy(value: ExternalConfirmPolicy | null): Promise<IpcResult<null>>')
    expect(protocol).toContain('getExternalConfirmPolicy(): Promise<IpcResult<ExternalConfirmPolicy>>')
    const appIpc = readFileSync(join(ROOT, 'host/src/main/bindings/ipc/app-ipc.ts'), 'utf8')
    expect(appIpc).toContain('handle(IPC.externalConfirmPolicySet, (_event, value) => {')
    expect(appIpc).toContain('handle(IPC.externalConfirmPolicyGet, () => externalConfirmPolicySnapshot())')
    expect(appIpc).toContain(
      "import { externalConfirmPolicySnapshot, setExternalConfirmPolicy } from '../../external-confirm-policy'",
    )
    const preload = readFileSync(join(ROOT, 'apps/desktop/src/preload/index.ts'), 'utf8')
    expect(preload).toContain('getExternalConfirmPolicy: () => ipcRenderer.invoke(IPC.externalConfirmPolicyGet)')
    expect(preload).toContain('setExternalConfirmPolicy: (value) => ipcRenderer.invoke(IPC.externalConfirmPolicySet, value)')
    const service = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/services/desktop.ts'), 'utf8')
    expect(service).toContain('export function getExternalConfirmPolicy(): Promise<ExternalConfirmPolicy> {')
    expect(service).toContain('return callBridge((bridge) => bridge.getExternalConfirmPolicy())')
    expect(service).toContain("import { callBridge, desktopBridge, requireDesktopBridge } from '@/runtime/adapters/electron/bridge'")
  })
})
