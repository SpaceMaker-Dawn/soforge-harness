import { afterEach, describe, expect, test, vi } from 'vitest'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'

/**
 * 1128 I-01／AC-06：工作区包含性判据（宿主唯一判定面）。
 *
 * 本机 Windows 未开开发者模式，`fs.symlinkSync` 的 `file`／`dir`／缺省三型实测 EPERM（同
 * `skill-symlink-escape.test.ts` 的既有结论），因此「目录落在根外」多数臂用可控的 `realpathSync`
 * 模拟：生产代码仍走真实的 `realpathSync` 判定，没有测试专用分支。前缀替换按目录逐段生效，
 * 与真实链接的解析结果同形。
 * 例外是下面那枚 **真 junction 臂**：`symlinkSync(target, link, 'junction')` 在本机可建
 * （`lstatSync().isSymbolicLink()===true`、`realpathSync` 解到根外），故该臂把 `realpath` 交回内核
 * （`control.realRealpath`），证据落在真盘面而不是替身表。
 */
const control = vi.hoisted(() => ({
  links: new Map<string, string>(),
  throwing: new Set<string>(),
  realRealpath: false,
}))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    realpathSync: ((path: Parameters<typeof actual.realpathSync>[0]) => {
      const key = String(path)
      // 真 junction 臂专用：不经替身表，直接取内核读数（其余臂仍走下面的前缀替换）
      if (control.realRealpath) return actual.realpathSync(key)
      if (control.throwing.has(key)) throw new Error('EPERM: operation not permitted')
      for (const [from, to] of control.links) {
        if (key === from) return to
        if (key.startsWith(from + sep) || key.startsWith(`${from}/`)) return to + key.slice(from.length)
      }
      return key
    }) as unknown as typeof actual.realpathSync,
  }
})

import {
  WORKSPACE_ESCAPE_CODE,
  WORKSPACE_IMAGES_SUBDIR,
  WORKSPACE_OUTPUTS_DIRNAME,
  WorkspaceBoundaryError,
  assertWorkspaceContained,
  assertWorkspaceRealContained,
  isRelativePathContained,
  isWorkspaceContained,
  isWorkspaceRealContained,
  workspaceOutputDir,
  workspaceOutputRelDir,
  workspaceSegment,
} from '@host/main/workspace-containment'

const roots: string[] = []

/**
 * 本机能否建目录级 junction（模块加载期实测一次，判据是「建得成且 `lstat` 认它是链接」）。
 * 建不成 ⇒ 真 junction 臂按环境显式 skip，不保留「一条断言都不执行却计 passed」。
 */
function probeJunctionSupport(): boolean {
  const dir = mkdtempSync(join(tmpdir(), 'sf-1128-jn-'))
  try {
    const target = join(dir, 'target')
    const link = join(dir, 'link')
    mkdirSync(target)
    symlinkSync(target, link, 'junction')
    return lstatSync(link).isSymbolicLink()
  } catch {
    return false
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const JUNCTION_OK = probeJunctionSupport()

function tempRoot(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `sf-1128-${label}-`))
  roots.push(dir)
  return dir
}

afterEach(() => {
  control.links.clear()
  control.throwing.clear()
  control.realRealpath = false
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('1128 I-01：产出目录字面的唯一来源', () => {
  test('常量与相对段形制＝outputs/images/<会话段>', () => {
    expect(WORKSPACE_OUTPUTS_DIRNAME).toBe('outputs')
    expect(WORKSPACE_IMAGES_SUBDIR).toBe('images')
    expect(workspaceOutputRelDir('session-7')).toBe('outputs/images/session-7')
    expect(workspaceOutputRelDir('')).toBe('outputs/images/session')
    // 绝对落点由相对段派生（读写两侧都只经这里），分隔符随平台
    const fakeRoot = ['D:', 'ws', 'root'].join(sep)
    expect(workspaceOutputDir(fakeRoot, 's-1')).toBe(resolve(fakeRoot, 'outputs', 'images', 's-1'))
    expect(workspaceOutputDir(fakeRoot, 's-1').split(sep).slice(-3).join('/')).toBe('outputs/images/s-1')
  })

  test('历史 outputs/<会话段>/x.png 仍在新前缀的包含判定内（读侧不必迁移）', () => {
    const root = tempRoot('legacy')
    const legacy = join(root, WORKSPACE_OUTPUTS_DIRNAME, 'sess-old', 'a.png')
    mkdirSync(join(root, WORKSPACE_OUTPUTS_DIRNAME, 'sess-old'), { recursive: true })
    writeFileSync(legacy, 'old')
    expect(isWorkspaceRealContained(join(root, WORKSPACE_OUTPUTS_DIRNAME), legacy)).toBe(true)
    expect(isWorkspaceRealContained(join(root, WORKSPACE_OUTPUTS_DIRNAME), resolve(root, 'a.png'))).toBe(false)
  })
})

describe('1128 AC-03：段归一与包含性判定', () => {
  test('会话段／文件名片段的越界形制一律塌成单段（与迁出前 safeSegment 行为对等）', () => {
    const arms = ['..', '../..', '/etc/passwd', 'C:\\Windows\\evil', 'D:/x', '~/.ssh/keys', '../../windows', 'a/b\\c.png']
    for (const value of arms) {
      const segment = workspaceSegment(value, 'fallback')
      expect(segment, value).not.toContain('/')
      expect(segment, value).not.toContain(sep)
      expect(segment, value).not.toContain('..')
      expect(segment, value).not.toMatch(/^[.-]/)
    }
    expect(workspaceSegment('   ', 'fallback')).toBe('fallback')
    expect(workspaceSegment('', 'fallback')).toBe('fallback')
    // 归一是 ASCII 闭集：非 `[\w.-]` 的字符成段换成 `-` 并剥掉头部分隔符，纯中文名只剩 fallback
    expect(workspaceSegment('正常名字', 'fallback')).toBe('fallback')
    expect(workspaceSegment('海报 01', 'fallback')).toBe('01')
    expect(workspaceSegment('x'.repeat(300), 'fallback').length).toBe(120)
  })

  test('isWorkspaceContained 不吃前缀名兄弟目录、不吃同一路径、不吃父路径', () => {
    const root = resolve(tempRoot('contain'), 'ws')
    expect(isWorkspaceContained(root, join(root, 'outputs', 'a.png'))).toBe(true)
    expect(isWorkspaceContained(root, `${root}-evil`)).toBe(false)
    expect(isWorkspaceContained(root, root)).toBe(false)
    expect(isWorkspaceContained(root, resolve(root, '..'))).toBe(false)
    expect(isWorkspaceContained(root, resolve(root, 'outputs', '..', 'secrets'))).toBe(true)
    expect(isWorkspaceContained(root, resolve(root, 'outputs', '..', '..', 'escape'))).toBe(false)
  })

  test('引擎文件名按相对段判定：穿越与绝对形制判出界，subfolder 形制放行', () => {
    expect(isRelativePathContained('ComfyUI_00001_.png')).toBe(true)
    expect(isRelativePathContained('text2image/00012_.png')).toBe(true)
    expect(isRelativePathContained('../../../../tmp/pwn.png')).toBe(false)
    expect(isRelativePathContained('../x.png')).toBe(false)
    expect(isRelativePathContained('..')).toBe(false)
    expect(isRelativePathContained('/etc/passwd.png')).toBe(false)
    expect(isRelativePathContained('C:\\Windows\\win.ini')).toBe(false)
    expect(isRelativePathContained('')).toBe(false)
  })
})

describe('1128 AC-06：真实落点复判（符号链接臂）', () => {
  test('outputs 整层是链接时判出界；未挂链接时判在界内', () => {
    const root = tempRoot('link')
    const outside = tempRoot('outside')
    const directory = join(root, WORKSPACE_OUTPUTS_DIRNAME, 'images', 's-1')
    mkdirSync(directory, { recursive: true })
    // 对照臂：盘面没有链接，realpath 即自身 ⇒ 在界内
    expect(isWorkspaceRealContained(root, directory)).toBe(true)
    // 注入臂：`outputs` 落在根外
    control.links.set(join(root, WORKSPACE_OUTPUTS_DIRNAME), outside)
    expect(isWorkspaceRealContained(root, directory)).toBe(false)
    // 根下的普通文件在真实落点判定里是「界内」（它还没落盘，尾段按祖先补回）；
    // 把它挡在可服务范围外的是产出前缀那一轴——读侧两轴缺一不可。
    expect(isWorkspaceRealContained(root, join(root, 'notes.txt'))).toBe(true)
    expect(isWorkspaceContained(join(root, WORKSPACE_OUTPUTS_DIRNAME), join(root, 'notes.txt'))).toBe(false)
  })

  test('realpath 失败按出界处理（判不出归属就不写、就不服务）', () => {
    const root = tempRoot('fail')
    const file = join(root, WORKSPACE_OUTPUTS_DIRNAME, 'x.png')
    mkdirSync(join(root, WORKSPACE_OUTPUTS_DIRNAME), { recursive: true })
    writeFileSync(file, 'x')
    expect(isWorkspaceRealContained(root, file)).toBe(true)
    control.throwing.add(file)
    expect(isWorkspaceRealContained(root, file)).toBe(false)
  })

  test('目标尚未落盘时按最近存在祖先复判，祖先链出界即整体出界', () => {
    const root = tempRoot('ancestor')
    const outside = tempRoot('ancestor-out')
    const pending = join(root, WORKSPACE_OUTPUTS_DIRNAME, 'images', 's-2', 'new.png')
    expect(existsSync(pending)).toBe(false)
    // 整条祖先链都还不存在：没有可跟的链接 ⇒ resolve 层在界内即允许（写侧 `mkdir -p` 的前提）
    expect(isWorkspaceRealContained(root, pending)).toBe(true)
    mkdirSync(join(root, WORKSPACE_OUTPUTS_DIRNAME, 'images'), { recursive: true })
    expect(isWorkspaceRealContained(root, pending)).toBe(true)
    // 祖先已落盘后再挂链接：realpath 判到 `images` 那层，缺失的尾段补回去仍指向根外
    control.links.set(join(root, WORKSPACE_OUTPUTS_DIRNAME), outside)
    expect(isWorkspaceRealContained(root, pending)).toBe(false)
  })

  test('断言函数抛的就是带稳定码的边界错误', () => {
    const root = tempRoot('assert')
    expect(assertWorkspaceContained(root, join(root, 'outputs', 'a.png'), 'escape-before-write', '拒绝'))
      .toBe(resolve(root, 'outputs', 'a.png'))
    let escaped: unknown
    try {
      assertWorkspaceContained(root, resolve(root, '..', 'outside.png'), 'escape-before-write', '拒绝')
    } catch (error) {
      escaped = error
    }
    expect(escaped).toBeInstanceOf(WorkspaceBoundaryError)
    expect((escaped as WorkspaceBoundaryError).code).toBe(WORKSPACE_ESCAPE_CODE)
    expect((escaped as WorkspaceBoundaryError).reason).toBe('escape-before-write')
    expect((escaped as WorkspaceBoundaryError).message).toBe('拒绝')
    expect(() => assertWorkspaceRealContained(root, root, 'escape-after-realpath', '同一路径不算子项'))
      .toThrow(WorkspaceBoundaryError)
  })

  test.skipIf(!JUNCTION_OK)(
    '真 junction 臂（本机建不成 junction 时按环境跳过）：outputs/images 指向根外必判出界',
    () => {
      const root = tempRoot('jn')
      const outside = tempRoot('jn-out')
      mkdirSync(join(root, WORKSPACE_OUTPUTS_DIRNAME), { recursive: true })
      writeFileSync(join(outside, 'kept.png'), 'outside-bytes')
      const link = join(root, WORKSPACE_OUTPUTS_DIRNAME, WORKSPACE_IMAGES_SUBDIR)
      symlinkSync(outside, link, 'junction')
      // 夹具自证：链接真落住了，且它是本机唯一可建的 reparse 形制（file／dir／缺省型实测 EPERM）
      expect(lstatSync(link).isSymbolicLink(), '夹具：junction 未落住').toBe(true)
      control.realRealpath = true
      const target = join(link, 's-9', 'frame.png')
      // 字符归那一轴看不出来（路径全在根内）——逃逸只有真实落点这一轴抓得到，两轴缺一不可
      expect(isWorkspaceContained(root, target)).toBe(true)
      expect(isWorkspaceRealContained(root, target)).toBe(false)
      expect(() => assertWorkspaceRealContained(root, target, 'escape-after-realpath', '拒绝'))
        .toThrow(WorkspaceBoundaryError)
      // 对照臂：同一根下没挂链接的兄弟目录判在界内 ⇒ 上面那枚 false 来自链接，不是判定整条被关死
      expect(isWorkspaceRealContained(root, join(root, WORKSPACE_OUTPUTS_DIRNAME, 'plain', 'x.png'))).toBe(true)
      // 夹具自证②：链接按内核解析确实落到根外（`control.realRealpath` 已把 realpath 交回内核，非前缀替换）
      expect(isWorkspaceContained(realpathSync(root), realpathSync(link))).toBe(false)
    },
  )
})
