import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * 1118 `R-06`／`R-08`／`I-11`：语言档位退场（六语 → 三语）的结构性护栏。
 *
 * 退场集＝`zh-TW`／`ja-JP`／`de-DE`。本件钉三件事：
 * ① 运行期代码里不再出现退场档**作为对象键或数组元素**；
 * ② 词条面（目录＋JSON 键）不再出现退场档，`account.languages` 恰三枚；
 * ③ 协议闭集 `AppLocale` 仍是本仓唯一合法列退场档的地方（`Q-01` 的可见缺口，另批授权才动）。
 *
 * 谓词刻意只断**代码形制**，不断裸子串：`host/src/main/locale.ts` 与 `runtime/services/i18n.ts`
 * 的说明注释按字面提到退场档（写明「越界档位在宿主侧归一到 `zh-CN`」这件事必须能说出来），
 * 裸子串谓词对它们恒红——那只会逼后来人去加豁免表（豁免位＝后门）。所以先剥注释再匹配，
 * 且只匹配 `'xx-XX':` 与 `[... 'xx-XX' ...]` 两种形制。
 *
 * 灵敏度自证：③ 那条「协议面命中集」既是 carve-out 也是正对照——谓词若在别处失效（正则写坏、
 * 扫描根为空），`protocolHits` 会先变空而转红；`scanned` 下限同理，防「扫了 0 个文件」的恒绿。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

/** 本件自身落在 `apps/desktop/tests/`——不在扫描根内，故退场档字面不会自污染判据 */
const RETIRED = ['zh-TW', 'ja-JP', 'de-DE'] as const
const KEPT = ['zh-CN', 'en-US', 'ko-KR'] as const

const CODE_ROOTS = ['apps/desktop/src', 'host/src', 'core', 'scripts']
const CONTRACT_ROOT = 'packages'
/** 协议闭集（六值）——`Q-01` 未授权前的唯一允许命中处，路径写死而非目录通配，新增命中即红 */
const CONTRACT_FILE = 'packages/harness-protocol/src/desktop-ipc.ts'
const SKIP_DIRS = new Set(['node_modules', 'dist', 'out', 'coverage', '.vite'])

const LOCALE_DIR = 'apps/desktop/src/renderer/src/locales'

const KEY_FORM = new RegExp(`(?:${RETIRED.join('|')})'\\s*:`, '')
const QUOTED = RETIRED.map((code) => new RegExp(`['"\`]${code}['"\`]`))

function codeOnly(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}

/** 退场档是否以「对象键」或「数组元素」形制出现在代码里（注释已剥） */
function retiredForms(code: string): string[] {
  const found: string[] = []
  const lines = code.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    for (const code2 of RETIRED) {
      if (new RegExp(`['"\`]${code2}['"\`]\\s*:`).test(line)) found.push(`line ${i + 1} [object key ${code2}]`)
      else if (QUOTED[RETIRED.indexOf(code2)].test(line) && /[[\]]/.test(line)) found.push(`line ${i + 1} [array element ${code2}]`)
    }
    if (/'zh-Hant/i.test(line)) found.push(`line ${i + 1} [literal zh-Hant]`)
  }
  return found
}

function walkFiles(dir: string, exts: RegExp, out: string[] = []): string[] {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, exts, out)
    else if (exts.test(entry.name)) out.push(full)
  }
  return out
}

function rel(file: string): string {
  return file.slice(ROOT.length + 1).split(sep).join('/')
}

function flatKeys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') return [prefix]
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => flatKeys(v, prefix ? `${prefix}.${k}` : k))
}

describe('1118 语言收敛：运行期代码不再以退场档为键或元素', () => {
  const files = CODE_ROOTS.flatMap((dir) => walkFiles(join(ROOT, dir), /\.(ts|tsx|mts|mjs|cjs)$/))

  test('扫描面非空（谓词确实在读代码，防恒绿）', () => {
    // 写盘时点实测 283 个代码件（四根之和），下限只断「扫描没有整根落空」，不钉死枚数以免并发批漂移
    expect(files.length, '扫描根没读到文件＝判据空转').toBeGreaterThan(250)
  })

  test('退场档的对象键 / 数组元素形制在运行期代码里零命中', () => {
    const hits: string[] = []
    for (const file of files) {
      const found = retiredForms(codeOnly(readFileSync(file, 'utf8')))
      for (const f of found) hits.push(`${rel(file)} ${f}`)
    }
    expect(hits).toEqual([])
  })

  test('协议闭集是唯一仍列退场档的地方（`Q-01` 未授权前的可见缺口，同时充当谓词正对照）', () => {
    const contractFiles = walkFiles(join(ROOT, CONTRACT_ROOT), /\.(ts|tsx|mts|mjs|cjs)$/)
    const hits: string[] = []
    for (const file of contractFiles) {
      const code = codeOnly(readFileSync(file, 'utf8'))
      for (let i = 0; i < RETIRED.length; i++) {
        if (KEY_FORM.test(code) || QUOTED[i].test(code)) hits.push(rel(file))
      }
    }
    expect(new Set(hits)).toEqual(new Set([CONTRACT_FILE]))
    const protocol = readFileSync(join(ROOT, CONTRACT_FILE), 'utf8')
    for (const code of RETIRED) expect(protocol, `${CONTRACT_FILE} 不再列 ${code}`).toContain(`'${code}'`)
  })
})

describe('1118 语言收敛：词条面只剩三语', () => {
  const localeDir = join(ROOT, LOCALE_DIR)

  test('词条目录恰为保留三语，退场三档目录缺席', () => {
    const dirs = readdirSync(localeDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    expect(dirs.sort()).toEqual([...KEPT].sort())
    for (const code of RETIRED) expect(existsSync(join(localeDir, code)), `${code} 目录仍在`).toBe(false)
  })

  test('三语两份 JSON 的扁平键集里无退场档，且 `account.languages` 收敛为三枚', () => {
    for (const locale of KEPT) {
      for (const name of ['desktop.json', 'workspace.json']) {
        const parsed = JSON.parse(readFileSync(join(localeDir, locale, name), 'utf8')) as Record<string, unknown>
        const offenders = flatKeys(parsed).filter((key) => RETIRED.some((code) => key.split('.').includes(code)))
        expect(offenders, `${locale}/${name} 仍含退场档键`).toEqual([])
      }
      const labels = (JSON.parse(readFileSync(join(localeDir, locale, 'desktop.json'), 'utf8')) as {
        account: { languages: Record<string, string> }
      }).account.languages
      expect(Object.keys(labels).sort()).toEqual([...KEPT].sort())
    }
  })

  /** 档位注册表（`desktopLocaleOptions` 三枚）与标签词条同源：少一枚标签就会让下拉露出键名 */
  test('每枚保留档都有非空母语名标签，且三语标签集一致', () => {
    const perLocale = KEPT.map((locale) => {
      const labels = (JSON.parse(readFileSync(join(localeDir, locale, 'desktop.json'), 'utf8')) as {
        account: { languages: Record<string, string> }
      }).account.languages
      for (const code of KEPT) {
        expect(labels[code], `${locale} 缺 ${code} 的语言名`).toBeTruthy()
        expect(labels[code], `${locale} 的 ${code} 落成了键名`).not.toBe(code)
      }
      return Object.entries(labels).map(([k, v]) => `${k}=${v}`).join('|')
    })
    expect(new Set(perLocale).size, '三语的语言名段应逐字一致').toBe(1)
  })
})
