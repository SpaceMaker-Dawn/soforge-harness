import { afterEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import type { SaveWorkspaceOutputArgs } from '@soforge/harness-protocol'

/**
 * 1128 I-09（AC-08②③／FE-01／Q-10=A）：例外通道的 IPC 层形状。
 *
 * 写侧的落盘与审计在 `workspace-external-write.test.ts`，本件只管三件事：对话框取消即零写零审计
 * 且不弹确认、确认框默认项是取消、目标位置只来自对话框返回值（渲染层传来的路径字段一律不生效）。
 */
const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>(),
  saveDialog: vi.fn(),
  messageBox: vi.fn(),
  paths: { downloads: '', userData: '' },
  body: 'external-ipc-bytes-1128',
}))

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  ipcMain: {
    handle: (channel: string, fn: (event: unknown, ...args: unknown[]) => Promise<unknown>) => {
      mocks.handlers.set(channel, fn)
    },
    removeHandler: (channel: string) => {
      mocks.handlers.delete(channel)
    },
  },
  dialog: {
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    showSaveDialog: (options: unknown) => mocks.saveDialog(options) as never,
    showMessageBox: (options: unknown) => mocks.messageBox(options) as never,
  },
  app: { getPath: (name: string) => (name === 'downloads' ? mocks.paths.downloads : mocks.paths.userData) },
  shell: { openPath: async () => '' },
  net: {
    fetch: async () => {
      const buffer = Buffer.from(mocks.body)
      const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
      return { ok: true, status: 200, arrayBuffer: async () => arrayBuffer }
    },
  },
}))

import { createIpcTransportPlugin } from '@host/main/bindings/ipc/transport'
import { registerWorkspaceIpc } from '@host/main/bindings/ipc/workspace-ipc'
import { net as electronNet } from 'electron'
import { setWorkspaceOutputFetcher } from '@host/main/workspace-output'
setWorkspaceOutputFetcher((input) => (electronNet.fetch as unknown as (url: string) => Promise<Response>)(input))
import { IPC } from '@soforge/harness-protocol'

const LEDGER = 'workspace-external-writes.jsonl'
const roots: string[] = []
const cleanups: Array<() => void> = []

function tempRoot(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `sf-1128-extipc-${label}-`))
  roots.push(dir)
  return dir
}

function sender() {
  const emitter = new EventEmitter() as EventEmitter & { isDestroyed: () => boolean }
  emitter.isDestroyed = () => false
  return emitter
}

function mount(root: string) {
  let cleanup: (() => void) | undefined
  const plugin = createIpcTransportPlugin(
    {
      db: { workspacePath: () => root } as never,
      license: { requireAccess: () => ({ userId: 'u1' }) } as never,
      authStore: { currentUserId: () => 'u1' } as never,
    } as never,
    [registerWorkspaceIpc],
  )
  plugin.component.apply({ effect: (fn: () => () => void) => { cleanup = fn() } } as never)
  const dispose = () => cleanup?.()
  cleanups.push(dispose)
  return async (args: unknown) => {
    const envelope = await mocks.handlers.get(IPC.workspaceSaveExternal)!({ sender: sender() }, args)
    return envelope as {
      ok: boolean
      data?: { saved: boolean; canceled: boolean; name?: string; bytes?: number }
      error?: { code: string; message: string }
    }
  }
}

function argsFor(patch: Partial<SaveWorkspaceOutputArgs> = {}): SaveWorkspaceOutputArgs {
  return {
    workspaceId: 'ws-1',
    sessionId: 'sess-7',
    endpoint: 'http://127.0.0.1:8188',
    image: { filename: 'ComfyUI_00001_.png' },
    name: 'sf-abcd1234-01',
    ...patch,
  }
}

function ledger(auditDir: string): Record<string, unknown>[] {
  const file = join(auditDir, LEDGER)
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>)
}

afterEach(() => {
  while (cleanups.length) cleanups.pop()!()
  mocks.saveDialog.mockReset()
  mocks.messageBox.mockReset()
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('1128 AC-08②：对话框取消即零写盘、零审计、不弹确认', () => {
  test('canceled／空 filePath 两种关窗形制都只回三态，且不开第二跳', async () => {
    const root = tempRoot('cancel')
    const audit = tempRoot('cancel-audit')
    mocks.paths.userData = audit
    const call = mount(root)
    for (const picked of [{ canceled: true, filePath: '' }, { canceled: false, filePath: '' }]) {
      mocks.saveDialog.mockResolvedValueOnce(picked)
      const envelope = await call(argsFor())
      expect(envelope.ok).toBe(true)
      expect(envelope.data).toEqual({ saved: false, canceled: true })
    }
    expect(mocks.saveDialog).toHaveBeenCalledTimes(2)
    expect(mocks.messageBox).not.toHaveBeenCalled()
    expect(readdirSync(audit)).toEqual([])
    expect(readdirSync(root)).toEqual([])
  })
})

describe('1128 AC-08③：确认框默认取消（无可复位档位）', () => {
  test('选项含 defaultId／cancelId＝1、两枚按钮，拒绝即零写零审计', async () => {
    const root = tempRoot('deny')
    const outside = tempRoot('deny-target')
    const audit = tempRoot('deny-audit')
    mocks.paths.userData = audit
    const destination = join(outside, 'not-chosen.png')
    mocks.saveDialog.mockResolvedValueOnce({ canceled: false, filePath: destination })
    mocks.messageBox.mockResolvedValueOnce({ response: 1 })
    const envelope = await mount(root)(argsFor())
    expect(envelope.data).toEqual({ saved: false, canceled: true })
    expect(existsSync(destination)).toBe(false)
    expect(readdirSync(audit)).toEqual([])
    const options = mocks.messageBox.mock.calls[0]![0] as Record<string, unknown>
    expect(options.defaultId).toBe(1)
    expect(options.cancelId).toBe(1)
    expect(options.type).toBe('warning')
    expect(options.noLink).toBe(true)
    expect(options.buttons).toHaveLength(2)
    expect(String(options.message).length > 0).toBe(true)
    // 确认文案点名文件，但不点名目录（Q-08=A：绝对路径不进任何外发面）
    expect(String(options.detail)).toContain('not-chosen.png')
    expect(String(options.detail)).not.toContain(outside)
    expect(String(options.detail)).not.toContain(sep)
  })
})

describe('1128 FE-01：目标位置只来自对话框', () => {
  test('请求体里塞绝对路径也不生效——写点＝对话框返回值，审计只有一条', async () => {
    const root = tempRoot('spoof')
    const outside = tempRoot('outside-ignored')
    const audit = tempRoot('spoof-audit')
    mocks.paths.userData = audit
    const spoof = join(outside, 'renderer-chosen.png')
    const pickedPath = join(outside, 'dialog-chosen.png')
    mocks.saveDialog.mockResolvedValueOnce({ canceled: false, filePath: pickedPath })
    mocks.messageBox.mockResolvedValueOnce({ response: 0 })
    const envelope = await mount(root)({ ...argsFor(), absolutePath: spoof, destination: spoof, path: spoof })
    expect(envelope.ok).toBe(true)
    expect(envelope.data).toEqual({ saved: true, canceled: false, name: 'dialog-chosen.png', bytes: mocks.body.length })
    expect(existsSync(spoof)).toBe(false)
    expect(existsSync(pickedPath)).toBe(true)
    expect(readdirSync(outside)).toEqual(['dialog-chosen.png'])
    const lines = ledger(audit)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ outcome: 'written', name: 'dialog-chosen.png' })
    // 返回值三态之外不带路径：任何分隔符／盘符出现即违反 R-04
    const raw = JSON.stringify(envelope.data)
    expect(raw).not.toContain(sep)
    expect(raw).not.toContain('/')
    expect(raw).not.toMatch(/[A-Za-z]:/)
  })

  test('对话框的默认名取自请求的 name（归一为单段），下载目录只作起点', async () => {
    const root = tempRoot('default')
    const downloads = tempRoot('default-downloads')
    const audit = tempRoot('default-audit')
    mocks.paths.downloads = downloads
    mocks.paths.userData = audit
    mocks.saveDialog.mockResolvedValueOnce({ canceled: true, filePath: '' })
    await mount(root)(argsFor({ name: '..\\..\\evil\\x.png' }))
    const options = mocks.saveDialog.mock.calls[0]![0] as { defaultPath: string; title: string; filters: unknown[] }
    // 归一为单段（`..` 与分隔符被吃掉）：起点目录之下不再出现任何路径段
    expect(options.defaultPath).toBe(join(downloads, 'evil-x.png'))
    expect(options.defaultPath).not.toContain('..')
    expect(options.title.length > 0).toBe(true)
    expect(options.filters).toHaveLength(1)
    expect(existsSync(join(downloads, 'evil-x.png'))).toBe(false)
  })
})

describe('1128 Q-10=A：通道不记状态', () => {
  test('第二次调用重新弹对话框与确认框，两跳都在', async () => {
    const root = tempRoot('again')
    const outside = tempRoot('again-target')
    const audit = tempRoot('again-audit')
    mocks.paths.userData = audit
    const call = mount(root)
    for (const name of ['first.png', 'second.png']) {
      mocks.saveDialog.mockResolvedValueOnce({ canceled: false, filePath: join(outside, name) })
      mocks.messageBox.mockResolvedValueOnce({ response: 0 })
      const envelope = await call(argsFor())
      expect(envelope.data?.saved).toBe(true)
    }
    expect(mocks.saveDialog).toHaveBeenCalledTimes(2)
    expect(mocks.messageBox).toHaveBeenCalledTimes(2)
    expect(readdirSync(outside).sort()).toEqual(['first.png', 'second.png'])
    expect(ledger(audit).map((line) => line.outcome)).toEqual(['written', 'written'])
  })
})
