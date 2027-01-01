import { afterEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import type { SaveWorkspaceOutputArgs } from '@soforge/harness-protocol'

/**
 * 1128 I-02／I-03（AC-01…AC-05、AC-13 写侧半臂）：ComfyUI 产出自动落盘。
 *
 * `electron.net.fetch` 用桩件顶替（本机无条件跑真引擎，方案验收 §3 已标在线臂未执行）；
 * 符号链接臂同 `workspace-containment.test.ts` 的按目录前缀替换 `realpathSync` 形制。
 */
const control = vi.hoisted(() => ({
  links: new Map<string, string>(),
  throwing: new Set<string>(),
  body: 'fake-png-bytes-1128',
  status: 200,
  urls: [] as string[],
  /** 评审 P1-1：按目标路径注入「写盘中途失败」——先落一段字节再抛，才是真半成品 */
  failWriteFor: new Map<string, string>(),
  /** 评审裁定②：模拟选名与写盘之间的竞态（该路径明明存在，`existsSync` 却看不见） */
  hideExisting: new Set<string>(),
}))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    realpathSync: ((path: Parameters<typeof actual.realpathSync>[0]) => {
      const key = String(path)
      if (control.throwing.has(key)) throw new Error('EPERM: operation not permitted')
      for (const [from, to] of control.links) {
        if (key === from) return to
        if (key.startsWith(from + sep) || key.startsWith(`${from}/`)) return to + key.slice(from.length)
      }
      return key
    }) as unknown as typeof actual.realpathSync,
    existsSync: ((path: Parameters<typeof actual.existsSync>[0]) => {
      if (control.hideExisting.has(String(path))) return false
      return actual.existsSync(path)
    }) as typeof actual.existsSync,
    writeFileSync: ((...args: Parameters<typeof actual.writeFileSync>) => {
      const code = control.failWriteFor.get(String(args[0]))
      if (code && code !== 'EEXIST') {
        actual.writeFileSync(String(args[0]), 'half-written', 'utf8')
        throw Object.assign(new Error(`${code}: simulated mid-write failure`), { code })
      }
      return actual.writeFileSync(...(args as never))
    }) as typeof actual.writeFileSync,
  }
})

vi.mock('electron', () => ({
  net: {
    fetch: async (url: string) => {
      control.urls.push(url)
      const buffer = Buffer.from(control.body)
      const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
      if (control.status !== 200) {
        return { ok: false, status: control.status, arrayBuffer: async () => new ArrayBuffer(0) }
      }
      return { ok: true, status: 200, arrayBuffer: async () => arrayBuffer }
    },
  },
}))

import { WORKSPACE_OUTPUTS_DIRNAME, isWorkspaceRealContained, workspaceOutputDir, workspaceSegment } from '@host/main/workspace-containment'
import { saveComfyOutput } from '@host/main/workspace-output'
import { net as electronNet } from 'electron'
import { setWorkspaceOutputFetcher } from '@host/main/workspace-output'
setWorkspaceOutputFetcher((input) => (electronNet.fetch as unknown as (url: string) => Promise<Response>)(input))
import { tNative } from '@host/main/locale'

const roots: string[] = []

function tempRoot(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `sf-1128-out-${label}-`))
  roots.push(dir)
  return dir
}

function fakeDb(root: string | null) {
  return { workspacePath: () => root } as never
}

function argsFor(root: string, patch: Partial<SaveWorkspaceOutputArgs> = {}): SaveWorkspaceOutputArgs {
  return {
    workspaceId: 'ws-1',
    sessionId: 'sess-7',
    endpoint: 'http://127.0.0.1:8188',
    image: { filename: 'ComfyUI_00001_.png', subfolder: '', type: 'output' },
    name: 'sf-abcd1234-01',
    ...patch,
  }
}

function entriesOf(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir) : []
}

afterEach(() => {
  control.links.clear()
  control.throwing.clear()
  control.status = 200
  control.body = 'fake-png-bytes-1128'
  control.urls = []
  control.failWriteFor.clear()
  control.hideExisting.clear()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('1128 AC-01／AC-13：定稿落点与读写同源', () => {
  test('relPath 前缀＝outputs/images/<会话段>/，且落点可由读侧前缀解析', async () => {
    const root = tempRoot('landing')
    const saved = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root))
    expect(saved.relPath).toBe('outputs/images/sess-7/sf-abcd1234-01.png')
    const file = resolve(root, saved.relPath.split('/').join(sep))
    expect(existsSync(file)).toBe(true)
    expect(readFileSync(file, 'utf8')).toBe(control.body)
    // 同源半臂：返回值的前缀就是读侧（media-protocol）唯一的可服务范围常量派生点
    expect(isWorkspaceRealContained(join(root, WORKSPACE_OUTPUTS_DIRNAME), file)).toBe(true)
    expect(saved.workspaceId).toBe('ws-1')
  })

  test('同名不覆盖：第二轮递增串行序号，两件都在会话目录内', async () => {
    const root = tempRoot('conflict')
    const first = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root))
    const second = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root))
    expect(first.relPath).toBe('outputs/images/sess-7/sf-abcd1234-01.png')
    expect(second.relPath).toBe('outputs/images/sess-7/sf-abcd1234-01-1.png')
    expect(entriesOf(workspaceOutputDir(root, 'sess-7')).sort()).toEqual([
      'sf-abcd1234-01-1.png',
      'sf-abcd1234-01.png',
    ])
  })
})

describe('1128 AC-02／AC-03：越界注入不落盘', () => {
  test('引擎文件名的穿越与绝对形制一律拒绝，工作区内外零新增', async () => {
    const root = tempRoot('inject-filename')
    const outside = tempRoot('inject-filename-out')
    for (const filename of ['../../../../tmp/pwn.png', '../../Windows/win.ini', '/etc/passwd.png']) {
      await expect(saveComfyOutput(fakeDb(root), 'u1', argsFor(root, { image: { filename } })))
        .rejects.toMatchObject({ code: 'workspace_escape' })
      // 判定先于建目录：拒绝后根内连 `outputs` 都不该出现，工作区外更零新增
      expect(entriesOf(root), filename).toEqual([])
      expect(entriesOf(outside), filename).toEqual([])
      // 判定先于取字节：越界形制不应该被原样发给引擎
      expect(control.urls).toHaveLength(0)
    }
  })

  test('sessionId／name 的绝对路径与盘符形制归一为单段且落点在根内', async () => {
    const root = tempRoot('inject-segment')
    for (const sessionId of ['..', 'C:\\evil\\..\\..\\x', '/etc/passwd', '../../windows', '~/.ssh']) {
      const saved = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root, { sessionId }))
      const rel = saved.relPath.split('/')
      expect(rel.length, sessionId).toBe(4)
      expect(rel[2], sessionId).toBe(workspaceSegment(sessionId, 'session'))
      expect(rel[2], sessionId).not.toContain('/')
      expect(rel[2], sessionId).not.toContain(sep)
      expect(isWorkspaceRealContained(join(root, WORKSPACE_OUTPUTS_DIRNAME), resolve(root, saved.relPath.split('/').join(sep))), sessionId).toBe(true)
    }
    const named = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root, { name: '../../../evil/x' }))
    expect(named.relPath.split('/').length).toBe(4)
    expect(named.relPath.split('/')[3]).not.toContain('/')
  })

  test('根不存在＝边界码（不是引擎故障），且拒绝文案与产出链同一条', async () => {
    await expect(saveComfyOutput(fakeDb(null), 'u1', argsFor('unused')))
      .rejects.toMatchObject({ code: 'workspace_escape', reason: 'output-root-missing' })
  })

  test('引擎不可达与边界拒绝可分辨：非 2xx 抛普通错误、无 code', async () => {
    const root = tempRoot('engine')
    control.status = 503
    const error = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root)).catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as { code?: string }).code).toBeUndefined()
    expect(entriesOf(join(root, WORKSPACE_OUTPUTS_DIRNAME))).toEqual([])
  })

  test('非 http/https 端点保持既有失败语义（不进边界码面）', async () => {
    const root = tempRoot('endpoint')
    const error = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root, { endpoint: 'file:///C:/x' }))
      .catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as { code?: string }).code).toBeUndefined()
  })
})

describe('1128 AC-04：扩展名闭集与可观察回落', () => {
  test('闭集内逐字保留，闭集外回落 .png（1131 R-06：extensionFallback 标记位随字段退场）', async () => {
    const root = tempRoot('extension')
    const kept = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root, {
      name: 'kept', image: { filename: 'a.webp' },
    }))
    expect(kept.relPath).toBe('outputs/images/sess-7/kept.webp')
    for (const [filename, label] of [['page.html', 'html'], ['run.bat', 'bat'], ['noext', 'none']] as const) {
      const fell = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root, { name: label, image: { filename } }))
      expect(fell.relPath, filename).toBe(`outputs/images/sess-7/${label}.png`)
    }
  })
})

describe('1128 I-03：真实落点出界时拒绝并回收', () => {
  test('目录已存在且被换成链接：写前拦截，链接目标目录不留产物', async () => {
    const root = tempRoot('pre-link')
    const outside = tempRoot('pre-link-out')
    const directory = workspaceOutputDir(root, 'sess-7')
    mkdirSync(directory, { recursive: true })
    control.links.set(join(root, WORKSPACE_OUTPUTS_DIRNAME), outside)
    await expect(saveComfyOutput(fakeDb(root), 'u1', argsFor(root)))
      .rejects.toMatchObject({ code: 'workspace_escape', reason: 'escape-after-realpath' })
    expect(entriesOf(outside)).toEqual([])
    expect(existsSync(join(outside, 'images', 'sess-7', 'sf-abcd1234-01.png'))).toBe(false)
    expect(tNative('workspace.outputOutsideDenied').length > 0).toBe(true)
  })

  test('写后被换上链接：本轮临时件被回收，工作区外不留产物', async () => {
    const root = tempRoot('post-link')
    const outside = tempRoot('post-link-out')
    mkdirSync(join(root, WORKSPACE_OUTPUTS_DIRNAME), { recursive: true })
    control.links.set(join(root, WORKSPACE_OUTPUTS_DIRNAME), outside)
    const error = await saveComfyOutput(fakeDb(root), 'u1', argsFor(root)).catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as { code?: string }).code).toBe('workspace_escape')
    expect((error as { reason?: string }).reason).toBe('escape-after-realpath')
    // 回收面：写下的那件已删（模拟链接时盘面是真目录，断言按写侧实际使用的路径）
    expect(existsSync(join(workspaceOutputDir(root, 'sess-7'), 'sf-abcd1234-01.png'))).toBe(false)
    expect(entriesOf(workspaceOutputDir(root, 'sess-7'))).toEqual([])
  })
})

describe('1128 评审返工：写失败回收与「只删自己新建的那一枚」', () => {
  test('P1-1：工作区内写失败＝回收本轮新建件，不留半成品', async () => {
    const root = tempRoot('write-fail')
    const directory = workspaceOutputDir(root, 'sess-7')
    const target = join(directory, 'sf-abcd1234-01.png')
    // 桩件先落一段字节再抛，才是「中途失败」的真实形状（否则不存在可回收的残件）
    control.failWriteFor.set(target, 'EIO')
    await expect(saveComfyOutput(fakeDb(root), 'u1', argsFor(root))).rejects.toMatchObject({ code: 'EIO' })
    expect(existsSync(target), '半成品不得留在工作区内').toBe(false)
    expect(entriesOf(directory)).toEqual([])
  })

  test('裁定①：回收不得静默——留一条只含 basename＋哈希的可见记录', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = tempRoot('recycle-log')
    const outside = tempRoot('recycle-log-out')
    mkdirSync(join(root, WORKSPACE_OUTPUTS_DIRNAME), { recursive: true })
    control.links.set(join(root, WORKSPACE_OUTPUTS_DIRNAME), outside)
    await expect(
      saveComfyOutput(fakeDb(root), 'u1', argsFor(root)),
    ).rejects.toMatchObject({ reason: 'escape-after-realpath' })
    const line = warn.mock.calls.map((call) => String(call[0])).find((x) => x.includes('[1128]'))
    expect(line, '回收必须留下可见记录').toBeTruthy()
    expect(line).toContain('name=sf-abcd1234-01.png')
    expect(line).toContain('workspace=ws-1')
    expect(line).toMatch(/pathHash=[0-9a-f]{12}/)
    expect(line).not.toContain(root)
    expect(line).not.toContain(outside)
    warn.mockRestore()
  })

  test('裁定②：竞态下同名件已由他人建出＝既不覆也不回收', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const root = tempRoot('race')
    const directory = workspaceOutputDir(root, 'sess-7')
    mkdirSync(directory, { recursive: true })
    const foreign = join(directory, 'sf-abcd1234-01.png')
    writeFileSync(foreign, 'user-original-bytes')
    const baseline = createHash('md5').update(readFileSync(foreign)).digest('hex')
    // 选名与写盘之间看不见该件（竞态窗口）：三道存在性关卡全被桩件放行，只剩 `wx` 挡覆写与误删
    control.hideExisting.add(foreign)
    await expect(saveComfyOutput(fakeDb(root), 'u1', argsFor(root)))
      .rejects.toMatchObject({ code: 'workspace_escape', reason: 'outside-overwrite-rejected' })
    // 存在性一律按真实盘面读（`existsSync` 已被本用例的竞态桩污染，不能用它自证）
    expect(entriesOf(directory), '别人的件不得被回收').toEqual(['sf-abcd1234-01.png'])
    expect(createHash('md5').update(readFileSync(foreign)).digest('hex'), '别人的件不得被覆写').toBe(baseline)
    // `wx` 撞 EEXIST＝我们没建过任何东西：回收腿整条不该被触发（无记录＝未回收）
    expect(warn.mock.calls.map((call) => String(call[0])).filter((x) => x.includes('[1128] recycle'))).toEqual([])
    warn.mockRestore()
  })
})
