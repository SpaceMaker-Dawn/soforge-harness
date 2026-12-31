/**
 * 1104 收口复验 · 静态核验 S-U1（摘钉后）：SF_TOKEN_PINS 自证 19 条 / 12 枚唯一，
 * 并对两份新真机读数（1104-read-post-unpin-skins-1320.json / -1024.json）逐枚对账。
 *
 * 判据（摘钉后，新件新名；不改旧 1104-static-ac05-pinpair.cjs/.json 与 1104-read-skins-*.json）：
 *  - 解析自证：从当前工作树现读 SF_TOKEN_PINS，须为 19 条声明 / 12 枚唯一（ironcore 5 / nexus 5 / daylight 9），
 *    并与 apps/desktop/tests/renderer/soforge-theme-dom.test.tsx 的 EXPECTED_PIN_NAMES 名单锁逐档一致；
 *  - 钉表自证：`--so-focus-ring` 在 SF_TOKEN_PINS 中 0 条声明（Q-09 摘钉后），只记录其真机计算值，不参与等值断言；
 *  - AC-05 子句①：逐档真机 `--so-color-primary` == 钉回值（缺则包内置值）；
 *  - AC-05/AC-07 子句②：对当前 19 条钉回声明逐枚比真机 getComputedStyle(root).getPropertyValue('--so-*')
 *    与钉回字面（trim + 小写比较），报相等枚数、差枚清单与两视口分别结果；
 *  - 代次自证：读数 JSON 的 gen_before / gen_after 与现盘 apps/desktop/out/renderer/assets 摘要三方一致。
 *
 * 数据源均现读，不写死行锚（行位随源码变动）；脚本零依赖、纯 stdlib。
 */
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const cp = require('node:child_process')

const ROOT = path.resolve(__dirname, '..', '..')
const OUT_FILE = path.join(__dirname, '1104-static-ac07-post-unpin.json')

const PINS_FILE = 'apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts'
const TEST_FILE = 'apps/desktop/tests/renderer/soforge-theme-dom.test.tsx'
const SKINS = ['ironcore', 'nexus', 'daylight']
/** 包内置主色（现读 node_modules/soforge-design/dist/preset-tokens.js 的 ironcore:dark / nexus:dark / daylight:light）；
 *  daylight 档的 `--so-color-primary` 被本仓钉为 `#0e7490`（包内置 `#155e75` 被钉值覆盖），子句①走钉值分支。 */
const PKG_BUILTIN_PRIMARY = { ironcore: '#f0a030', nexus: '#00f0ff', daylight: '#155e75' }
const RUNS = [
  { tag: '1320', file: '1104-read-post-unpin-skins-1320.json' },
  { tag: '1024', file: '1104-read-post-unpin-skins-1024.json' },
]

const norm = (s) => String(s == null ? '' : s).trim()
const eqCi = (a, b) => norm(a).toLowerCase() === norm(b).toLowerCase()
const sortArr = (a) => [...a].sort()
const sameSet = (a, b) => JSON.stringify(sortArr(a)) === JSON.stringify(sortArr(b))

/** 自 startLine 起按花括号深度切出对象块（跳过整行注释；字符串内花括号不存在于本块）。 */
function sliceBraceBlock(lines, startLine) {
  let depth = 0
  let started = false
  for (let i = startLine; i < lines.length; i++) {
    if (/^\s*\/\//.test(lines[i])) continue
    for (const c of lines[i]) {
      if (c === '{') {
        depth++
        started = true
      } else if (c === '}') depth--
    }
    if (started && depth === 0) return { text: lines.slice(startLine, i + 1).join('\n'), endLine: i }
  }
  return null
}

// ---------- 1. 现读 SF_TOKEN_PINS ----------
const pinsSrc = fs.readFileSync(path.join(ROOT, PINS_FILE), 'utf8')
const pinsLines = pinsSrc.split(/\r?\n/)
const pinsStart = pinsLines.findIndex((l) => /const\s+SF_TOKEN_PINS\b/.test(l) && /=/.test(l))
const pinsBlock = pinsStart >= 0 ? sliceBraceBlock(pinsLines, pinsStart) : null
const pins = {}
let pinsParseNotes = []
if (pinsBlock) {
  const blkLines = pinsBlock.text.split(/\r?\n/)
  for (const skin of SKINS) {
    const at = blkLines.findIndex((l) => new RegExp('^\\s{2}' + skin + '\\s*:\\s*\\{').test(l))
    if (at < 0) {
      pinsParseNotes.push(`缺 ${skin} 档块`)
      continue
    }
    const inner = sliceBraceBlock(blkLines, at)
    if (!inner) {
      pinsParseNotes.push(`${skin} 档块括号未闭合`)
      continue
    }
    const body = inner.text
      .split(/\r?\n/)
      .filter((l) => !/^\s*\/\//.test(l))
      .join('\n')
    pins[skin] = {}
    const re = /'(--[a-z0-9-]+)'\s*:\s*'([^']*)'/g
    let m
    while ((m = re.exec(body))) pins[skin][m[1]] = m[2]
    const keyHits = (body.match(/'--[a-z0-9-]+'\s*:/g) || []).length
    if (keyHits !== Object.keys(pins[skin]).length) {
      pinsParseNotes.push(`${skin} 档键数 ${keyHits} != 解析枚数 ${Object.keys(pins[skin]).length}`)
    }
  }
}
const allPinKeys = [...new Set(Object.values(pins).flatMap((x) => Object.keys(x)))]
const decl = Object.values(pins).reduce((a, x) => a + Object.keys(x).length, 0)
const perSkin = Object.fromEntries(SKINS.map((s) => [s, Object.keys(pins[s] || {}).length]))
const parseSelfCheck = {
  ok:
    !!pinsBlock &&
    pinsParseNotes.length === 0 &&
    SKINS.length === 3 &&
    decl === 19 &&
    allPinKeys.length === 12 &&
    perSkin.ironcore === 5 &&
    perSkin.nexus === 5 &&
    perSkin.daylight === 9,
  decl,
  uniq: allPinKeys.length,
  perSkin,
  expected: '19 条声明 / 12 枚唯一（ironcore 5 / nexus 5 / daylight 9）',
  notes: pinsParseNotes,
}
const focusRingDecls = Object.values(pins).reduce((a, x) => a + ('--so-focus-ring' in x ? 1 : 0), 0)
const focusRingUnpinned = focusRingDecls === 0 && !allPinKeys.includes('--so-focus-ring')

// ---------- 2. 现读 EXPECTED_PIN_NAMES 名单锁并交叉自证 ----------
const testSrc = fs.readFileSync(path.join(ROOT, TEST_FILE), 'utf8')
const testLines = testSrc.split(/\r?\n/)
const expStart = testLines.findIndex((l) => /const\s+EXPECTED_PIN_NAMES\b/.test(l))
const expBlock = expStart >= 0 ? sliceBraceBlock(testLines, expStart) : null
const expectedNames = {}
if (expBlock) {
  const lines = expBlock.text.split(/\r?\n/)
  for (const skin of SKINS) {
    const at = lines.findIndex((l) => new RegExp('^\\s{2}' + skin + '\\s*:\\s*\\[').test(l))
    if (at < 0) continue
    const buf = []
    for (let i = at; i < lines.length; i++) {
      const line = lines[i].replace(/\/\/.*$/, '')
      if (line.includes('[') && i === at) {
        // 同行开数组时，取 `[` 之后的内容
        const after = line.slice(line.indexOf('[') + 1)
        for (const m of after.matchAll(/'(--[a-z0-9-]+)'/g)) buf.push(m[1])
      } else {
        for (const m of line.matchAll(/'(--[a-z0-9-]+)'/g)) buf.push(m[1])
      }
      if (line.includes(']')) break
    }
    expectedNames[skin] = buf
  }
}
const expectedNamesCompare = {
  parsed: Object.fromEntries(SKINS.map((s) => [s, (expectedNames[s] || []).length])),
  matches: SKINS.every((s) => sameSet(expectedNames[s] || [], Object.keys(pins[s] || {}))),
  diff: SKINS.filter((s) => !sameSet(expectedNames[s] || [], Object.keys(pins[s] || {}))).map((s) => ({
    skin: s,
    justExpect: (expectedNames[s] || []).filter((k) => !(k in (pins[s] || {}))),
    justPins: Object.keys(pins[s] || {}).filter((k) => !(expectedNames[s] || []).includes(k)),
  })),
  sourceFile: TEST_FILE,
  sourceLine: expStart + 1,
}

// ---------- 3. 现盘产物摘要（代次自证用） ----------
const OUT_DIR = path.join(ROOT, 'apps/desktop/out')
function digestDir(dir, exts) {
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((f) => exts.some((e) => f.endsWith(e)))
    .sort()
    .map((f) => {
      const st = fs.statSync(path.join(dir, f))
      return {
        f,
        bytes: st.size,
        md5: crypto.createHash('md5').update(fs.readFileSync(path.join(dir, f))).digest('hex'),
        mtime: st.mtime.toISOString(),
      }
    })
}
const assetsDigestNow = digestDir(path.join(OUT_DIR, 'renderer/assets'), ['.js', '.css'])
const buildGen = {
  main: digestDir(path.join(OUT_DIR, 'main'), ['.js']),
  preload: digestDir(path.join(OUT_DIR, 'preload'), ['.js']),
  rendererHtml: digestDir(path.join(OUT_DIR, 'renderer'), ['.html']),
  rendererAssets: assetsDigestNow,
}
const normDigest = (arr) => JSON.stringify((arr || []).map((x) => [x.f, x.bytes, x.md5, x.mtime]))
const digestKey = (arr) => JSON.stringify((arr || []).map((x) => [x.f, x.bytes, x.md5]))

// ---------- 4. 两份新真机读数逐枚对账 ----------
const runs = {}
const focusRingLive = {}
let clause1All = true
let clause2All = true
let genAll = true
let clicksAll = true

for (const { tag, file } of RUNS) {
  const p = path.join(__dirname, file)
  const d = JSON.parse(fs.readFileSync(p, 'utf8'))
  const steps = d.steps || {}
  const genBefore = steps.gen_before || []
  const genAfter = steps.gen_after || []
  const gen = {
    beforeEqAfter: normDigest(genBefore) === normDigest(genAfter),
    matchesBuildNow: digestKey(genBefore) === digestKey(assetsDigestNow),
    before: genBefore,
  }
  if (!gen.beforeEqAfter || !gen.matchesBuildNow) genAll = false

  const rows = []
  let eqTotal = 0
  let neTotal = []
  let clause1Ok = 0
  let clause1Fail = 0
  let clicksOk = 0
  let inlineOk = 0
  const primaryBySkin = {}
  const ringBySkin = {}
  const inlineRingBySkin = {}

  for (const skin of SKINS) {
    const sk = (steps.skins || []).find((x) => x && x.skin === skin)
    if (!sk) {
      rows.push({ skin, error: '真机读数缺该档' })
      clause1All = false
      clause2All = false
      clicksAll = false
      continue
    }
    const tok = sk.tok || {}
    const P = pins[skin] || {}

    // 真点击切换自证：activeAfterClick.isClass === is-<skin> 且 attrs.soTheme === sf-<skin>
    const clickOk =
      sk.attrs &&
      sk.attrs.soTheme === 'sf-' + skin &&
      sk.attrs.style === skin &&
      sk.activeAfterClick &&
      sk.activeAfterClick.isClass === 'is-' + skin
    if (clickOk) clicksOk++
    else clicksAll = false

    // AC-05 子句①：--so-color-primary == 钉回值（缺则包内置值）
    const pinPrimary = P['--so-color-primary']
    const expectedPrimary = pinPrimary || PKG_BUILTIN_PRIMARY[skin]
    const livePrimaryRaw = tok['--so-color-primary']
    const livePrimary = norm(livePrimaryRaw)
    const primaryOk = eqCi(livePrimary, expectedPrimary)
    if (primaryOk) clause1Ok++
    else {
      clause1Fail++
      clause1All = false
    }
    primaryBySkin[skin] = {
      live: livePrimary,
      expected: expectedPrimary,
      expectedSource: pinPrimary ? 'pin' : 'builtin',
      ok: primaryOk,
    }

    // AC-05/AC-07 子句②：19 条钉回声明逐枚等值（trim + 小写）
    let eq = 0
    const ne = []
    for (const key of Object.keys(P)) {
      const live = norm(tok[key])
      const lit = norm(P[key])
      if (eqCi(live, lit)) eq++
      else ne.push({ key, pin: lit.slice(0, 200), live: live.slice(0, 200) })
    }
    eqTotal += eq
    neTotal = neTotal.concat(ne.map((x) => ({ skin, ...x })))

    // 行内写集（provider 真写 style="--so-*"）应与该档钉集逐名一致（`--so-focus-ring` 不再出现）
    const inlineSo = Array.isArray(sk.inlineSo) ? sk.inlineSo : []
    const inlineMatchesPins = sameSet(inlineSo, Object.keys(P))
    if (inlineMatchesPins) inlineOk++
    const inlineHasRing = inlineSo.includes('--so-focus-ring')

    // `--so-focus-ring`：只记录，不参与等值断言
    ringBySkin[skin] = norm(tok['--so-focus-ring'])
    inlineRingBySkin[skin] = { inlineHasRing, inlineSoCount: inlineSo.length }

    rows.push({
      skin,
      soTheme: sk.attrs ? sk.attrs.soTheme : null,
      style: sk.attrs ? sk.attrs.style : null,
      mode: sk.attrs ? sk.attrs.mode : null,
      clickSwitched: clickOk,
      activeAfterClick: sk.activeAfterClick || null,
      primary: primaryBySkin[skin],
      pins: Object.keys(P).length,
      eq,
      ne,
      inlineMatchesPins,
      inlineSoCount: inlineSo.length,
      inlineHasRing,
      focusRingLive: ringBySkin[skin],
    })
  }

  const allNe = neTotal.slice()
  const clause1 = { ok: clause1Ok, fail: clause1Fail, all: clause1Fail === 0 && clause1Ok === SKINS.length }
  const clause2 = {
    declarations: decl,
    eq: eqTotal,
    diff: allNe.length,
    all: eqTotal === decl && allNe.length === 0,
  }
  if (!clause2.all) clause2All = false
  if (!clause1.all) clause1All = false

  runs[tag] = {
    json: 'docs/test-evidence/' + file,
    meta: {
      startedAt: d.meta ? d.meta.startedAt : null,
      finishedAt: d.meta ? d.meta.finishedAt : null,
      electron: d.meta ? d.meta.electron : null,
      appVersion: d.meta ? d.meta.appVersion : null,
      flow: d.meta ? String(d.meta.flow).split(/[\\/]/).pop() : null,
    },
    viewport: steps.viewport || null,
    errors: d.errors || [],
    errorCount: (d.errors || []).length,
    gen,
    reset: steps.reset || null,
    inlineTokensAtLoad: steps.inline_tokens || null,
    rows,
    summary: {
      skins: SKINS.length,
      clicksSwitched: clicksOk,
      inlineMatchesPins: inlineOk,
      clause1,
      clause2,
      focusRingLive: ringBySkin,
      focusRingInline: inlineRingBySkin,
      pass: clause1.all && clause2.all && clicksOk === SKINS.length && inlineOk === SKINS.length && (d.errors || []).length === 0,
    },
  }
  focusRingLive[tag] = ringBySkin
}

const verdict = {
  parseSelfCheck: parseSelfCheck.ok,
  expectedPinNamesMatch: expectedNamesCompare.matches,
  focusRingUnpinned,
  focusRingDeclarations: focusRingDecls,
  clause1PrimaryAll: clause1All,
  clause2PinsAll: clause2All,
  clicksSwitchedAll: clicksAll,
  generationMatched: genAll,
  overall: null,
}
verdict.overall =
  verdict.parseSelfCheck &&
  verdict.expectedPinNamesMatch &&
  verdict.focusRingUnpinned &&
  verdict.clause1PrimaryAll &&
  verdict.clause2PinsAll &&
  verdict.clicksSwitchedAll &&
  verdict.generationMatched &&
  Object.values(runs).every((r) => r.summary.pass)
    ? 'PASS'
    : 'FAIL'

let head = null
try {
  head = cp.execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim()
} catch {}

const out = {
  at: new Date().toISOString(),
  script: 'docs/test-evidence/1104-static-ac07-post-unpin.cjs',
  head,
  purpose: '1104 收口复验（Q-09 摘钉后）：SF_TOKEN_PINS 19/12 自证 + 两视口三皮肤真机逐枚对账（AC-05 子句①、AC-05/AC-07 子句②）',
  sources: {
    pinsFile: PINS_FILE,
    pinsLine: pinsStart + 1,
    pinsEndLine: pinsBlock ? pinsBlock.endLine + 1 : null,
    expectedPinNamesFile: TEST_FILE,
    reads: RUNS.map((r) => 'docs/test-evidence/' + r.file),
    outDir: 'apps/desktop/out',
  },
  pins: Object.fromEntries(SKINS.map((s) => [s, { count: Object.keys(pins[s] || {}).length, toks: Object.keys(pins[s] || {}) }])),
  pinsLiterals: pins,
  parseSelfCheck,
  expectedPinNamesCompare: expectedNamesCompare,
  focusRing: {
    pinnedDeclarations: focusRingDecls,
    unpinned: focusRingUnpinned,
    live: focusRingLive,
    note: '`--so-focus-ring` 已按 Q-09 摘钉（SF_TOKEN_PINS 0 条声明）；真机计算值由包侧主题定义给出，仅记录、不参与等值断言。',
  },
  pkgBuiltinPrimary: PKG_BUILTIN_PRIMARY,
  pkgBuiltinPrimaryNote:
    '包内置主色现读 node_modules/soforge-design/dist/preset-tokens.js（ironcore:dark / nexus:dark / daylight:light）；daylight 档本仓钉 `--so-color-primary`=#0e7490（包内置 #155e75 被钉值覆盖），子句①按钉值判。',
  buildGen,
  runs,
  verdict,
}
fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 1) + '\n')

console.log('head', head, '| pins lines', pinsStart + 1, '-', pinsBlock ? pinsBlock.endLine + 1 : '?')
console.log('parseSelfCheck', JSON.stringify(parseSelfCheck))
console.log('expectedPinNamesCompare', JSON.stringify({ parsed: expectedNamesCompare.parsed, matches: expectedNamesCompare.matches }))
console.log('focusRingUnpinned', focusRingUnpinned, 'decls', focusRingDecls)
for (const { tag } of RUNS) {
  const r = runs[tag]
  console.log('== run', tag, 'viewport', JSON.stringify(r.viewport), 'errors', r.errorCount, 'gen', JSON.stringify({ beforeEqAfter: r.gen.beforeEqAfter, matchesBuildNow: r.gen.matchesBuildNow }))
  for (const row of r.rows) {
    if (row.error) {
      console.log('  ', row.skin, 'ERROR', row.error)
      continue
    }
    console.log(
      '  ',
      row.skin,
      'click', row.clickSwitched,
      '| primary', row.primary.live, '(expect ' + row.primary.expected + ' from ' + row.primary.expectedSource + ')', row.primary.ok ? 'OK' : 'FAIL',
      '| pins', row.pins, 'eq', row.eq, 'ne', JSON.stringify(row.ne).slice(0, 240),
      '| inline', row.inlineSoCount, 'inlineHasRing', row.inlineHasRing,
    )
  }
  console.log('   clause1', JSON.stringify(r.summary.clause1), 'clause2', JSON.stringify(r.summary.clause2), 'pass', r.summary.pass)
  console.log('   focusRingLive', JSON.stringify(r.summary.focusRingLive))
}
console.log('VERDICT', JSON.stringify(verdict))
console.log('wrote', OUT_FILE.replace(ROOT + path.sep, '').split(path.sep).join('/'))
process.exit(verdict.overall === 'PASS' ? 0 : 2)
