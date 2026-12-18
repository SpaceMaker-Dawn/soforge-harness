import { afterEach, describe, expect, test, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'

/**
 * 1128 I-06（AC-13 读侧半臂／F-2）：`sf-media://workspace/view` 的可服务范围。
 *
 * 前缀必须与写侧同取 `WORKSPACE_OUTPUTS_DIRNAME`，且按真实落点复判（链接出界即 404）。
 * 夹具里的「链接」用可控 `realpathSync` 前缀替换模拟（本机 `fs.symlinkSync` 实测 EPERM）。
 */
const control = vi.hoisted(() => ({
  handlers: new Map<string, (request: { url: string }) => Promise<Response>>(),
  links: new Map<string, string>(),
}))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    realpathSync: ((path: Parameters<typeof actual.realpathSync>[0]) => {
      const key = String(path)
      for (const [from, to] of control.links) {
        if (key === from) return to
        if (key.startsWith(from + sep) || key.startsWith(`${from}/`)) return to + key.slice(from.length)
      }
      return key
    }) as unknown as typeof actual.realpathSync,
  }
})

vi.mock('electron', () => ({
  protocol: {
    handle: (scheme: string, handler: (request: { url: string }) => Promise<Response>) => {
      control.handlers.set(scheme, handler)
    },
  },
  net: { fetch: async () => new Response('remote', { status: 200 }) },
}))

import { MEDIA_SCHEME, registerMediaProtocol } from '@host/main/bindings/media-protocol'
import { WORKSPACE_OUTPUTS_DIRNAME, workspaceOutputDir, workspaceOutputRelDir } from '@host/main/workspace-containment'

const roots: string[] = []
let root = ''

function mount(userId: string | null = 'u1') {
  const handlers = new Map<string, (request: { url: string }) => Promise<Response>>()
  control.handlers.clear()
  registerMediaProtocol(
    { endpointFor: () => 'http://127.0.0.1:8188' } as never,
    { workspacePath: (_user: string, id: string) => (id === 'ws-1' ? root : null), readThumbnail: () => null } as never,
    { currentUserId: () => userId } as never,
  )
  for (const [scheme, handler] of control.handlers) handlers.set(scheme, handler)
  return handlers.get(MEDIA_SCHEME)!
}

function viewUrl(relPath: string, workspaceId = 'ws-1') {
  const params = new URLSearchParams({ id: workspaceId, path: relPath })
  return `sf-media://${'workspace'}/view?${params.toString()}`
}

function newRoot(label: string) {
  root = mkdtempSync(join(tmpdir(), `sf-1128-media-${label}-`))
  roots.push(root)
  return root
}

afterEach(() => {
  control.links.clear()
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('1128 I-06：读取侧与写侧同源、越界即 404', () => {
  test('新落点（由同一常量派生）可被服务，content-type 随扩展名', async () => {
    newRoot('serve')
    const directory = workspaceOutputDir(root, 'sess-7')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'a.png')
    writeFileSync(file, 'bytes')
    const response = await mount().call(null, { url: viewUrl(`${workspaceOutputRelDir('sess-7')}/a.png`) })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(await response.text()).toBe('bytes')
  })

  test('历史 outputs/<会话段>/x.png 仍服务（不迁移即读得到）', async () => {
    newRoot('legacy')
    const legacyDir = join(root, WORKSPACE_OUTPUTS_DIRNAME, 'sess-old')
    mkdirSync(legacyDir, { recursive: true })
    writeFileSync(join(legacyDir, 'old.jpg'), 'old')
    const response = await mount().call(null, { url: viewUrl(`${WORKSPACE_OUTPUTS_DIRNAME}/sess-old/old.jpg`) })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/jpeg')
  })

  test('根内非产出子树、穿越段、盘符绝对形制一律 404', async () => {
    newRoot('reject')
    mkdirSync(join(root, 'src'), { recursive: true })
    writeFileSync(join(root, 'src', 'secret.ts'), 'secret')
    const outside = mkdtempSync(join(tmpdir(), 'sf-1128-media-outside-'))
    roots.push(outside)
    writeFileSync(join(outside, 'pwn.png'), 'pwn')
    const handler = mount()
    const arms = [
      'src/secret.ts',
      '../src/secret.ts',
      `${WORKSPACE_OUTPUTS_DIRNAME}/../../src/secret.ts`,
      'secrets.env',
      outside.replace(/\\/g, '/') + '/pwn.png',
    ]
    for (const relPath of arms) {
      const response = await handler.call(null, { url: viewUrl(relPath) })
      expect(response.status, relPath).toBe(404)
    }
  })

  test('产出子树里的符号链接出界即 404（F-2 的关闭证据）', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'sf-1128-media-link-out-'))
    roots.push(outside)
    newRoot('link')
    const directory = join(root, WORKSPACE_OUTPUTS_DIRNAME, 'images', 'sess-7')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'a.png')
    writeFileSync(file, 'inside-bytes')
    writeFileSync(join(outside, 'a.png'), 'outside-bytes')
    const handler = mount()
    expect((await handler.call(null, { url: viewUrl(`${workspaceOutputRelDir('sess-7')}/a.png`) })).status).toBe(200)
    control.links.set(join(root, WORKSPACE_OUTPUTS_DIRNAME), outside)
    const escaped = await handler.call(null, { url: viewUrl(`${workspaceOutputRelDir('sess-7')}/a.png`) })
    expect(escaped.status).toBe(404)
    expect(await escaped.text()).not.toContain('outside-bytes')
  })

  test('未登录／未知工作区／缺路径参数都不落到磁盘（404）', async () => {
    newRoot('guard')
    mkdirSync(workspaceOutputDir(root, 's'), { recursive: true })
    expect((await mount(null).call(null, { url: viewUrl('outputs/images/s/a.png') })).status).toBe(404)
    expect((await mount().call(null, { url: viewUrl('outputs/images/s/a.png', 'ws-x') })).status).toBe(404)
    expect((await mount().call(null, { url: 'sf-media://workspace/view?id=ws-1' })).status).toBe(404)
    expect(resolve(root)).toBe(root)
  })
})
