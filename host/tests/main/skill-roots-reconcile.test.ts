import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SkillPackageProvider } from '@soforge/harness-skill'
import { reconcileSkillRoots } from '@host/main/harness-plugins'

/**
 * 1117 I-13（前置）：目录包的装载根与启动对账日志。
 *
 * 施工前的形态是「根取自 `process.cwd()` ＋ 缺根时 `scanSkillRoot` 返回空数组」，两者叠加会让
 * 打包态把随包资源扫成 0 枚而全测试照绿（方案评估 C-5／E-09，判据 AC-28）。本件钉两条：
 * ① 对账日志把 **缺根 / 根在但空（默认停用）/ 在册 N 枚 / 断件** 四种形态分开打印——
 *    「少几枚」必须能在日志里指到是哪一根、哪一包；
 * ② 装配处不再按进程工作目录拼根，装载根一律取注入值，且宿主侧生产注入随应用路径解析。
 *    ②是源码现文锁：本批改的是"取数口径"，运行期无法在不打包的前提下证到安装态，
 *    故把可机检的那半（不再有 cwd 回落）钉在文本面，另半交 AC-28 的产物层读数。
 */

const created: string[] = []

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-skill-roots-'))
  created.push(dir)
  return dir
}

function writePackage(root: string, id: string, frontmatter: string): void {
  mkdirSync(join(root, id), { recursive: true })
  writeFileSync(join(root, id, 'SKILL.md'), `---\n${frontmatter}\n---\n\n正文 ${id}\n`, 'utf8')
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const dir of created.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function logLines(provider: SkillPackageProvider): string[] {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  reconcileSkillRoots(provider)
  return log.mock.calls.map((call) => call.join(' ')).filter((line) => line.startsWith('[skill-roots]'))
}

describe('1117 I-13：对账日志区分缺根 / 空根 / 在册 / 断件', () => {
  it('三根各打印一行，缺根与"根在但 0 枚"不得写成同一种读数', () => {
    const base = tempRoot()
    const project = join(base, 'project')
    const custom = join(base, 'custom')
    writePackage(project, 'probe-ok', 'kind: skill\nid: probe-ok\nname: 探针包')
    mkdirSync(custom, { recursive: true })
    // user 根刻意不建：缺根必须被点名，而不是与空根同样表现为 0 枚
    const provider = new SkillPackageProvider({
      roots: { project, custom, user: join(base, 'user-absent') },
      watch: false,
    })

    const lines = logLines(provider)
    expect(lines.length, '三根各一行').toBe(3)
    expect(lines.join('\n')).toContain(`project 在册 1 枚 probe-ok path=${project}`)
    expect(lines.find((line) => line.includes(' custom ')) ?? '').toContain('停用 0 枚')
    expect(lines.find((line) => line.includes(' user ')) ?? '').toContain('缺根 0 枚')
    expect(lines.some((line) => line.includes('probe-ok'))).toBe(true)
    provider.dispose()
  })

  it('frontmatter 断件在所属根那行点名并带拒因，不静默计为在册', () => {
    const base = tempRoot()
    const project = join(base, 'project')
    writePackage(project, 'probe-ok', 'kind: skill\nid: probe-ok\nname: 探针包')
    writePackage(project, 'probe-bad', 'kind: agent\nid: probe-bad\nname: 断件包')
    const provider = new SkillPackageProvider({
      roots: { project, custom: join(base, 'custom'), user: join(base, 'user') },
      watch: false,
    })

    const line = logLines(provider).find((entry) => entry.startsWith('[skill-roots] project')) ?? ''
    expect(line, '断件也要进在册枚数').toContain('2 枚')
    expect(line).toContain('断件')
    expect(line, '拒因须随包名一起落日志').toContain('kind 必须是 skill')
    provider.dispose()
  })
})

describe('1117 I-13：装载根不再取自进程工作目录', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
  const readCode = (relative: string): string =>
    readFileSync(join(repoRoot, relative), 'utf8')
    // 谓词只看代码形制：本批的说明注释按字面写着「不再回落 `process.cwd()`」，
    // 裸子串谓词对它们恒红，只会逼后来人加豁免表。剥注释与 `locale-surface-retired.test.ts` 同源。
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')

  it('装配处的根取注入值，且文件内不再出现按 cwd 拼根的调用形制', () => {
    const assembly = readCode('host/src/main/harness-plugins.ts')
    expect(assembly).toContain('roots: deps.skillRoots')
    expect(assembly).not.toMatch(/join\(\s*process\.cwd\(/)
    expect(assembly).not.toMatch(/skillRoots\?\./)
  })

  it('宿主生产装配按应用路径解析 project 根（打包态走 resourcesPath，dev 态走应用目录）', () => {
    const production = readCode('host/src/main/index.ts')
    expect(production).toMatch(/project:\s*app\.isPackaged \? join\(process\.resourcesPath, 'skills'\) : resourcePath\('skills'\)/)
    expect(production).not.toMatch(/join\(\s*process\.cwd\(/)
  })
})
