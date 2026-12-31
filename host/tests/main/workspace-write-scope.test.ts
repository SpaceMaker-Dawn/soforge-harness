import { readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { join, relative, sep } from 'node:path'

/**
 * 1128 I-08（AC-10／R-08）：写／删作用域机检。
 *
 * 判据只有两条不变量，**不写死普查行数**（行数会随任何一批增删写盘点而变）：
 * 1. 生产面的写／删原语调用点必须逐文件落进下面这张作用域表——「未分类命中＝0」；
 * 2. 产出目录字面（`'outputs'`）除 `workspace-containment.ts` 的定义点外为 0（AC-13 的字面臂）。
 *
 * 作用域表逐条抄自方案评估 §2.5 的显式豁免清单，并按「文件名＋根来源」登记：每条腿都要在盘上
 * 找得到根来源证据（`needles`），把某条 C 组腿的根来源改成接收渲染层路径段，证据即消失、本件即红
 * （AC-10 的注入臂）。分组代号同 §2.2。
 *
 * 评审 P1-2 的三点加固（本批落）：①`needles` 只在**剥注释后的代码面**匹配——原先按整文件文本找，
 * 一句注释就能买到豁免；②C 组的成员集合改为具名清单逐条点名（换组、改名、借前缀都要动这张表）；
 * ③三枚活探针自证锁是活的：清单外出现写／删腿必红、撤掉某登记腿的写盘命中必红、只在注释里出现的
 * 根来源证据必判缺失。`absent` 那组子串仍只是**辅助形制锁**（改名即躲），真保证是「未分类＝0」＋
 * Args 字段扫描＋上面三点具名化，本文件不用它冒充硬判据。
 */
type ScopeCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'R'

interface ScopedLeg {
  file: string
  code: ScopeCode
  rootSource: string
  needles: Array<[string, string]>
  /** 该腿不得出现的形制（出现即说明根来源已改吃外部输入） */
  absent: string[]
}

const userDataNeedle = (file: string): Array<[string, string]> => [[file, 'userData']]
const prefsNeedle = (file: string): Array<[string, string]> => [[file, 'prefsFile']]
const C_LEG = (file: string, ...needles: Array<[string, string]>): ScopedLeg => ({
  file,
  code: 'C',
  rootSource: 'userData／宿主注入的 prefsFile（宿主常量拼接，不接收渲染层路径段）',
  needles: needles.length ? needles : userDataNeedle(file),
  absent: ['args.destination', 'args.absolutePath', 'args.outDir'],
})

const LEGS: ScopedLeg[] = [
  {
    // 本批改造面：产出链已收进包含性断言，例外通道的目标只来自原生对话框返回值。
    file: 'host/src/main/workspace-output.ts',
    code: 'B',
    rootSource: '产出链＝db.workspacePath＋断言；例外通道＝destination 参数（仅绝对路径放行）',
    needles: [
      ['host/src/main/workspace-output.ts', 'db.workspacePath(userId'],
      ['host/src/main/workspace-output.ts', 'isAbsolute(destination)'],
      ['host/src/main/workspace-output.ts', 'assertWorkspaceContained('],
    ],
    absent: ['args.destination', 'args.absolutePath'],
  },
  {
    file: 'host/src/main/workspace-long-task.ts',
    code: 'B',
    rootSource: 'db.workspacePath ＋ 写前 startsWith 根断言',
    needles: [['host/src/main/workspace-long-task.ts', 'db.workspacePath(userId']],
    absent: ['args.absolutePath'],
  },
  {
    file: 'host/src/main/workspace-article.ts',
    code: 'B',
    rootSource: 'db.workspacePath ＋ 读侧根断言',
    needles: [['host/src/main/workspace-article.ts', 'db.workspacePath(userId']],
    absent: ['args.absolutePath'],
  },
  C_LEG('host/src/main/workspace-db.ts'),
  C_LEG('host/src/main/workspace-snapshot.ts'),
  {
    // 图库根由宿主构造时注入（`new WorkspaceAssets(join(userDataDir, 'thumbnails'))` 在 workspace-db.ts）
    file: 'host/src/main/workspace-assets.ts',
    code: 'C',
    rootSource: '构造入参 root，注入点＝workspace-db.ts 的 join(userDataDir, thumbnails)',
    needles: [
      ['host/src/main/workspace-assets.ts', 'this.root = root'],
      ['host/src/main/workspace-db.ts', "new WorkspaceAssets(join(userDataDir, 'thumbnails')"],
    ],
    absent: ['args.destination'],
  },
  C_LEG('host/src/main/auth-store.ts'),
  C_LEG('host/src/main/model-connection-store.ts'),
  C_LEG('host/src/main/workbench-license.ts'),
  C_LEG('host/src/main/mcp-transport-store.ts'),
  C_LEG('host/src/main/audit-store.ts'),
  C_LEG('host/src/main/confirm-prefs.ts'),
  C_LEG('host/src/main/index.ts'),
  C_LEG('host/src/main/notifications.ts', ...prefsNeedle('host/src/main/notifications.ts')),
  C_LEG('host/src/main/tray.ts', ...prefsNeedle('host/src/main/tray.ts')),
  C_LEG('host/src/main/bindings/ipc/plugins-ipc.ts'),
  {
    file: 'host/src/main/engine-config.ts',
    code: 'C',
    rootSource: 'userDataDir ＋ 设置页指认的绝对引擎目录（原生对话框选或文本输入，均经 requireAbsolute）',
    needles: [
      ['host/src/main/engine-config.ts', 'userDataDir'],
      ['host/src/main/engine-config.ts', 'requireAbsolute'],
    ],
    absent: ['args.absolutePath'],
  },
  {
    file: 'packages/harness-agent/src/preset-fs.ts',
    code: 'D',
    rootSource: 'setRootPath（既有产品意图：预设包可放任意目录，D-07 ① 本批只登记）',
    needles: [['packages/harness-agent/src/preset-fs.ts', '#rootPath(source)']],
    absent: [],
  },
  {
    file: 'packages/harness-skill/src/skill-provider.ts',
    code: 'D',
    rootSource: 'setRootPath（对话框选定后回传）',
    needles: [['packages/harness-skill/src/skill-provider.ts', '#rootPath(source)']],
    absent: [],
  },
  {
    file: 'host/src/main/files.ts',
    code: 'D',
    rootSource: 'showSaveDialog／showOpenDialog 结果（非产出链）',
    needles: [['host/src/main/files.ts', 'dialog.showSaveDialog(']],
    absent: [],
  },
  {
    file: 'packages/harness-skill/src/skill-fs.ts',
    code: 'R',
    rootSource: '根内扫描，openSync 只用 r 旗标',
    needles: [['packages/harness-skill/src/skill-fs.ts', "openSync"]],
    absent: [],
  },
  {
    file: 'scripts/smoke-desktop.mjs',
    code: 'E',
    rootSource: 'mkdtempSync 临时档案目录（非运行期）',
    needles: [['scripts/smoke-desktop.mjs', 'mkdtempSync(join(tmpdir()']],
    absent: [],
  },
  {
    file: 'scripts/contract-snapshot.mjs',
    code: 'E',
    rootSource: '仓内快照件常量（非运行期）',
    needles: [['scripts/contract-snapshot.mjs', 'writeFileSync(SNAPSHOT']],
    absent: [],
  },
  {
    file: 'scripts/check-renderer-fsd.mjs',
    code: 'E',
    rootSource: '仓内基线件常量（非运行期；仅 --write-baseline 迁移批写 scripts/renderer-fsd-baseline.json）',
    needles: [['scripts/check-renderer-fsd.mjs', 'writeFileSync(BASELINE_PATH']],
    absent: [],
  },
  {
    file: 'scripts/check-hard-constraints.mjs',
    code: 'E',
    rootSource: '1138 验收 runner：临时改名仓内 Skill 目录并在 finally 还原（非运行期）',
    needles: [['scripts/check-hard-constraints.mjs', 'renameSync(SKILLS_DIR, BACKUP_DIR)']],
    absent: [],
  },
  {
    file: 'scripts/check-eval.mjs',
    code: 'E',
    rootSource: '1140 评测门禁：仓内基线件常量（非运行期；仅 --write 重算 scripts/eval/baseline.json）',
    needles: [['scripts/check-eval.mjs', 'writeFileSync(BASELINE_PATH']],
    absent: [],
  },
]

const WRITE_PRIMITIVES = [
  'writeFileSync', 'appendFileSync', 'mkdirSync', 'rmSync', 'unlinkSync', 'renameSync',
  'copyFileSync', 'mkdtempSync', 'createWriteStream', 'openSync', 'truncateSync',
]
const PRIMITIVE_RE = new RegExp(`(?<![\\w$.])(${WRITE_PRIMITIVES.join('|')})\\s*\\(`)
const QUOTED_OUTPUTS_RE = /['"`]outputs['"`]/
const NESTED_OUTPUTS_RE = /['"`]outputs\/[A-Za-z0-9_-]/
/**
 * 以 `outputs/` 为前缀的**其它**子树：章节链（`write_article`）自有的落点，与图片产出链不同轴。
 * `packages/harness-tool` 不得反向 import 宿主 helper，故这两处字面无法收进同一常量——显式登记、
 * 新增即红（判据仍是「未登记命中＝0」，不写死条数）。
 */
const NESTED_OUTPUTS_LEGITIMATE = [
  'packages/harness-tool/src/workspace/article-write.ts',
  'packages/harness-agent/src/identity.ts',
]
const SCAN_FACES = ['host/src/main', 'packages', 'core', 'scripts', 'apps/desktop/src']
/**
 * C 组具名清单（评审 P1-2）：文件名 → 该腿必须在**剥注释后的代码面**举证的根来源 token。
 * 换组、改名、把证据降级成一句注释，都要同时动这张表与 `LEGS`，否则本件即红；不按目录前缀放行。
 */
const C_GROUP_EVIDENCE: Array<[string, string]> = [
  ['host/src/main/audit-store.ts', 'userData'],
  ['host/src/main/auth-store.ts', 'userData'],
  ['host/src/main/bindings/ipc/plugins-ipc.ts', 'userData'],
  ['host/src/main/confirm-prefs.ts', 'userData'],
  ['host/src/main/engine-config.ts', 'requireAbsolute'],
  ['host/src/main/index.ts', 'userData'],
  ['host/src/main/mcp-transport-store.ts', 'userData'],
  ['host/src/main/model-connection-store.ts', 'userData'],
  ['host/src/main/notifications.ts', 'prefsFile'],
  ['host/src/main/tray.ts', 'prefsFile'],
  ['host/src/main/workbench-license.ts', 'userData'],
  ['host/src/main/workspace-assets.ts', 'new WorkspaceAssets(join(userDataDir,'],
  ['host/src/main/workspace-db.ts', 'userData'],
  ['host/src/main/workspace-snapshot.ts', 'userData'],
]
/** 活探针用的合成写盘腿：只喂给 `classify` 的同一谓词，不往仓内落文件 */
const ROGUE = 'host/src/main/1128-probe-rogue.ts'
const ROGUE_BODY = [
  "import { writeFileSync } from 'node:fs'",
  'export const rogueWrite = (file: string, bytes: Buffer) => writeFileSync(file, bytes)',
  '',
].join('\n')
const SKIP_DIRS = new Set(['node_modules', 'dist', 'out', 'release', '.git'])
const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

function walk(dir: string, out: string[]): string[] {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(?:ts|tsx|mjs|js)$/.test(entry)) out.push(full)
  }
  return out
}

interface ScanEntry {
  rel: string
  body: string
}

interface Scanned {
  files: number
  writeLegs: Map<string, string[]>
  outputsLiterals: string[]
  nestedOutputs: string[]
}

/** 剥注释后的代码面：与扫描体同一谓词（剥 `//` 尾注释、跳过块注释续行与 `import` 行） */
const stripComment = (raw: string) => raw.replace(/\/\/.*$/, '')
function isCodeLine(stripped: string): boolean {
  const text = stripped.trim()
  return !!text && !text.startsWith('import ') && !text.startsWith('*')
}
function codeLines(body: string): string[] {
  return body.split(/\r?\n/).map(stripComment).filter(isCodeLine)
}

function codeBody(body: string): string {
  return codeLines(body).join('\n')
}

function readEntries(): { total: number; entries: ScanEntry[] } {
  const files: string[] = []
  for (const face of SCAN_FACES) {
    try {
      walk(join(ROOT, face), files)
    } catch {
      throw new Error(`作用域机检的扫描面缺失：${face}（扫描面变形即判不过）`)
    }
  }
  const entries: ScanEntry[] = []
  for (const absolute of files) {
    const rel = relative(ROOT, absolute).split(sep).join('/')
    if (rel.includes('/tests/') || /\.test\./.test(rel) || rel.endsWith('.d.ts')) continue
    entries.push({ rel, body: readFileSync(absolute, 'utf8') })
  }
  return { total: files.length, entries }
}

/** 分类谓词：喂什么面就判什么面，活探针据此注入合成条目而不必动仓内文件 */
function classify(entries: ScanEntry[]): Omit<Scanned, 'files'> {
  const writeLegs = new Map<string, string[]>()
  const outputsLiterals: string[] = []
  const nestedOutputs: string[] = []
  for (const { rel, body } of entries) {
    const hits: string[] = []
    body.split(/\r?\n/).forEach((raw, index) => {
      const line = stripComment(raw)
      if (!isCodeLine(line)) return
      const hit = line.match(PRIMITIVE_RE)
      if (hit) hits.push(`${index + 1}:${hit[1]}`)
      if (QUOTED_OUTPUTS_RE.test(line)) outputsLiterals.push(`${rel}:${index + 1}`)
      if (NESTED_OUTPUTS_RE.test(line)) nestedOutputs.push(rel)
    })
    if (hits.length) writeLegs.set(rel, hits)
  }
  return { writeLegs, outputsLiterals, nestedOutputs }
}

function scanProduction(): Scanned {
  const { total, entries } = readEntries()
  return { files: total, ...classify(entries) }
}

/** 未分类的写／删腿（不变量①的谓词本体） */
function unexplainedLegs(writeLegs: Map<string, string[]>): string[] {
  const declared = new Set(LEGS.map((leg) => leg.file))
  return [...writeLegs.keys()].filter((file) => !declared.has(file)).sort()
}

/**
 * 根来源证据缺失集（评审 P1-2：needle 只在剥注释后的代码面找）。
 * `read` 可注入，供活探针喂「证据只写在注释里」的形制。
 */
function missingNeedles(needles: Array<[string, string]>, read: (file: string) => string): string[] {
  const bodies = new Map<string, string>()
  const missing: string[] = []
  for (const [file, needle] of needles) {
    if (!bodies.has(file)) bodies.set(file, codeBody(read(file)))
    if (!bodies.get(file)!.includes(needle)) missing.push(`${file} :: ${needle}`)
  }
  return missing
}

describe('1128 I-08：写／删作用域未分类命中为 0', () => {
  test('生产面每一条写／删腿都在作用域表里登记（新写盘面必须显式归类）', () => {
    const { writeLegs } = scanProduction()
    const unexplained = unexplainedLegs(writeLegs)
    const detail = unexplained.map((file) => `${file} → ${writeLegs.get(file)!.join(' ')}`).join('\n')
    expect(unexplained, `未分类的写／删腿：\n${detail}`).toEqual([])
    const dead = LEGS.filter((leg) => !writeLegs.has(leg.file)).map((leg) => leg.file)
    expect(dead, '作用域表里已无写盘命中的登记项（删腿要同时撤登记）').toEqual([])
  })

  test('活探针①：清单外出现写／删腿必红（不靠当时的盘面绿来背书）', () => {
    const { entries } = readEntries()
    const { writeLegs } = classify([...entries, { rel: ROGUE, body: ROGUE_BODY }])
    expect(unexplainedLegs(writeLegs), '注入未登记文件后必须落进未分类集').toEqual([ROGUE])
  })

  test('活探针②：撤掉某条登记腿的写盘命中必红（空转登记项＝判据已失效）', () => {
    const dropped = 'host/src/main/confirm-prefs.ts'
    const { entries } = readEntries()
    const { writeLegs } = classify(entries.filter((entry) => entry.rel !== dropped))
    expect(LEGS.filter((leg) => !writeLegs.has(leg.file)).map((leg) => leg.file)).toEqual([dropped])
    expect(unexplainedLegs(writeLegs)).toEqual([])
  })

  test('每条腿的根来源在盘上找得到代码级证据（AC-10 注入臂：改吃渲染层路径段即红）', () => {
    for (const leg of LEGS) {
      const missing = missingNeedles(leg.needles, (file) => readFileSync(join(ROOT, file), 'utf8'))
      expect(missing, `${leg.file} 的根来源证据缺失（needle 须在剥注释后的代码面出现）`).toEqual([])
      const body = readFileSync(join(ROOT, leg.file), 'utf8')
      for (const forbidden of leg.absent) {
        expect(body.includes(forbidden), `${leg.file} 出现了越界根来源形制：${forbidden}`).toBe(false)
      }
    }
  })

  test('活探针③：证据只在注释里必判缺失（注释买不到豁免）', () => {
    const read = () => '// userData 由宿主注入\n/* prefsFile */\nexport const noop = 1\n'
    expect(missingNeedles([['any/file.ts', 'userData']], read), '剥注释后不得再匹配到根来源').toEqual(['any/file.ts :: userData'])
    expect(missingNeedles([['any/file.ts', 'noop']], read)).toEqual([])
  })

  test('C 组按「文件＋根来源」具名集合断言，D 组逐条点名（豁免不按目录前缀放行）', () => {
    const cGroup = LEGS.filter((leg) => leg.code === 'C')
    expect(cGroup.map((leg) => leg.file).sort()).toEqual(C_GROUP_EVIDENCE.map(([file]) => file).sort())
    for (const [file, token] of C_GROUP_EVIDENCE) {
      const leg = cGroup.find((item) => item.file === file)
      expect(leg, `C 组具名清单里的 ${file} 未登记`).toBeTruthy()
      // 具名 token 必须在该腿 needles 覆盖的任一文件的**代码面**找得到——不信 `rootSource` 的自述文案
      const faces = new Set<string>([file, ...leg!.needles.map(([needleFile]) => needleFile)])
      const found = [...faces].some((face) => codeBody(readFileSync(join(ROOT, face), 'utf8')).includes(token))
      expect(found, `${file} 的具名根来源在代码面找不到：${token}`).toBe(true)
      expect(leg!.absent.length, file).toBeGreaterThan(0)
    }
    const dGroup = LEGS.filter((leg) => leg.code === 'D').map((leg) => leg.file).sort()
    expect(dGroup).toEqual([
      'host/src/main/files.ts',
      'packages/harness-agent/src/preset-fs.ts',
      'packages/harness-skill/src/skill-provider.ts',
    ])
  })
})

describe('1128 AC-13 字面臂：产出目录字面只在 helper 出现', () => {
  test('产品面除 workspace-containment.ts 的定义点外，outputs 独立字面为 0', () => {
    const { outputsLiterals } = scanProduction()
    const offenders = outputsLiterals.filter((hit) => !hit.startsWith('host/src/main/workspace-containment.ts:'))
    expect(offenders, `残留的目录字面：\n${offenders.join('\n')}`).toEqual([])
    expect(outputsLiterals.some((hit) => hit.startsWith('host/src/main/workspace-containment.ts:'))).toBe(true)
  })

  test('outputs/ 前缀的其它子树字面逐条登记（章节链不同轴，新增即红）', () => {
    const { nestedOutputs } = scanProduction()
    const offenders = [...new Set(nestedOutputs)].filter((file) => !NESTED_OUTPUTS_LEGITIMATE.includes(file))
    expect(offenders, `未登记的 outputs/ 前缀字面：\n${offenders.join('\n')}`).toEqual([])
  })
})

describe('1128 FE-01／Q-10=A：越界入口的结构性判据', () => {
  test('协议里以 Args 结尾的形状不含绝对路径字段', () => {
    const dir = join(ROOT, 'packages', 'harness-protocol', 'src')
    const files = readdirSync(dir).filter((name) => name.endsWith('.ts'))
    const offenders: string[] = []
    for (const name of files) {
      const lines = readFileSync(join(dir, name), 'utf8').split(/\r?\n/)
      let current = ''
      lines.forEach((line, index) => {
        const header = line.match(/export interface (\w*Args)\b/)
        if (header) current = header[1]!
        if (/^\}/.test(line)) current = ''
        if (current && /(^|[;,\s])(absolutePath|destination|destPath|targetPath|outDir|absPath)\??\s*:/.test(line)) {
          offenders.push(`${name}:${index + 1} ${current}`)
        }
      })
    }
    expect(offenders, `Args 形状里出现了绝对路径字段：\n${offenders.join('\n')}`).toEqual([])
  })

  test('仓内不存在可复位的「允许越界」档位键', () => {
    const names = [
      'allowWorkspaceOutside', 'workspaceEscapeAllowed', 'bypassWorkspaceBoundary',
      'skipWorkspaceContainment', 'externalSaveAllowed',
    ]
    const files: string[] = []
    for (const face of SCAN_FACES) {
      try {
        walk(join(ROOT, face), files)
      } catch {
        throw new Error(`档位普查的扫描面缺失：${face}`)
      }
    }
    const unique = [...new Set(files)].filter((f) => !relative(ROOT, f).split(sep).join('/').includes('/tests/'))
    const offenders: string[] = []
    for (const absolute of unique) {
      const body = readFileSync(absolute, 'utf8')
      for (const name of names) if (body.includes(name)) offenders.push(`${relative(ROOT, absolute)} → ${name}`)
    }
    expect(offenders, `出现了档位键：\n${offenders.join('\n')}`).toEqual([])
  })
})
