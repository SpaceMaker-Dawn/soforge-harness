/**
 * 1104 第二轮 · 机检面复算（按 3dfc76c 重写后的判据）
 * 覆盖：AC-14 三条改判 / AC-18 静态锁（31·28·15）/ AC-05 两条真回退判据的静态半 / 焦点环消费面 / AC-16 读盘面 / AC-28 枚举面
 * 全部只读；跳过 node_modules（包 dist 单列）、各级 dist / out / tmp / .vite、以及 apps/desktop/src/renderer/dist（旧构建产物，朴素 grep 会误算）。
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const OUT = {}
const sh = (a) => { try { return { rc: 0, out: execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 128e6 }) } } catch (e) { return { rc: e && e.status, out: String((e && e.stdout) || '') } } }
const rd = (p) => { try { return readFileSync(join(ROOT, p), 'utf8') } catch { return '' } }
const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '')
const DIR = 'apps/desktop/src/renderer/src/styles'
const FIVE = ['desktop.css', 'theme.css', 'ui-kit.css', 'website.css', 'workspace.css']
const SIX = [...FIVE, 'soforge-patch.css']
// 出现次数口径（逐文件 split 计数）；默认跳 node_modules / 各级 dist / out / tmp / .vite
const relOf = (p) => p.replace(ROOT + '\\', '').split('\\').join('/')
const scan = (needle, roots, opt = {}) => {
  const per = {}
  const bad = opt.keepRendererDist ? /node_modules|\/out\/|\/tmp\/|\/\.vite\// : /node_modules|\/dist\/|\/out\/|\/tmp\/|\/\.vite\//
  const walk = (abs) => {
    for (const e of readdirSync(abs, { withFileTypes: true })) {
      const r = relOf(join(abs, e.name))
      if (bad.test(r)) continue
      if (e.isDirectory()) { walk(join(ROOT, r)); continue }
      const n = rd(r).split(needle).length - 1
      if (n > 0) per[r] = n
    }
  }
  for (const x of roots) { const p = join(ROOT, x); if (existsSync(p)) walk(p) }
  return { files: Object.keys(per).length, hits: Object.values(per).reduce((a, b) => a + b, 0), per }
}

// ---------- AC-14 三条改判 ----------
{
  const app = scan('data-theme-style', ['apps/desktop'])
  const appRaw = scan('data-theme-style', ['apps/desktop'], { keepRendererDist: true })
  const pkg = { dist: {} }
  for (const f of ['styles.css', 'tokens.css', 'theme.js', 'preset-tokens.js', 'theme-config.js']) {
    const t = (() => { try { return readFileSync(join(ROOT, 'node_modules/soforge-design/dist', f), 'utf8') } catch { return '' } })()
    pkg.dist[f] = { 'data-theme-style': t.split('data-theme-style').length - 1, 'data-so-theme': t.split('data-so-theme').length - 1, 'data-theme-mode': t.split('data-theme-mode').length - 1, 'data-ui-theme': t.split('data-ui-theme').length - 1 }
  }
  const code = {}
  for (const a of ['data-ui-theme', 'data-so-theme', 'data-theme-mode']) {
    const c = scan(a, ['apps', 'packages', 'scripts', 'host', 'core'])
    const docs = scan(a, ['docs'])
    code[a] = { codeFiles: c.files, codeHits: c.hits, codePer: c.per, docsFiles: docs.files, docsHits: docs.hits }
  }
  // ② data-theme-style 逐值 ∈ 三枚短名、无 sf- 双写
  const vals = {}
  for (const f of SIX) { const t = rd(`${DIR}/${f}`); for (const m of t.matchAll(/data-theme-style\s*=\s*["']?([A-Za-z0-9_-]+)/g)) vals[m[1]] = (vals[m[1]] || 0) + 1 }
  // ③ 六表内 data-so-theme / data-theme-mode 挂点
  const hooks = {}
  for (const f of SIX) { const t = rd(`${DIR}/${f}`); hooks[f] = { soTheme: t.split('data-so-theme').length - 1, themeMode: t.split('data-theme-mode').length - 1, themeStyle: t.split('data-theme-style').length - 1 } }
  OUT.AC14 = { appExclRendererDist: { files: app.files, hits: app.hits }, appInclRendererDist: { files: appRaw.files, hits: appRaw.hits }, pkgDist: pkg.dist, threeAttrs: code, styleVals: vals, sixTableHooks: hooks, appTablesThemeStyle: SIX.reduce((a, f) => a + (rd(`${DIR}/${f}`).split('data-theme-style').length - 1), 0) }
}

// ---------- AC-18 静态锁 ----------
{
  const per = {}
  let lit = 0, str = 0, inRm = 0
  for (const f of SIX) {
    const raw = rd(`${DIR}/${f}`), s = strip(raw)
    const l = (raw.match(/!important/g) || []).length, m = (s.match(/!important/g) || []).length
    const rmBlocks = [...raw.matchAll(/@media[^{]*prefers-reduced-motion[^{]*\{([\s\S]*?)\n\}/g)]
    const rmHits = rmBlocks.reduce((a, b) => a + ((b[0].match(/!important/g) || []).length), 0)
    per[f] = { literal: l, stripped: m, rmBlocks: rmBlocks.length, rmImportant: rmHits }
    lit += l; str += m; inRm += rmHits
  }
  const noAnimWrites = sh(['grep', '-rn', 'no-animations', '--', 'apps/desktop/src', 'packages', 'host/src', 'scripts']).out.split(/\r?\n/).filter(Boolean)
  const pkgRm = (() => { try { return (readFileSync(join(ROOT, 'node_modules/soforge-design/dist/styles.css'), 'utf8').match(/@media[^{]*prefers-reduced-motion/g) || []).length } catch { return -1 } })()
  OUT.AC18 = { sixTable: per, totalLiteral: lit, totalStripped: str, totalInReducedMotion: inRm, noAnimHits: noAnimWrites.map((x) => x.slice(0, 110)), pkgRmBlocks: pkgRm }
}

// ---------- AC-05 两条真回退判据的静态半 ----------
{
  const td = rd('apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts')
  const pins = {}
  for (const m of td.matchAll(/(ironcore|nexus|daylight)\s*:\s*\{([\s\S]*?)\n  \},/g)) {
    const body = m[2]
    pins[m[1]] = [...body.matchAll(/'(--so-[a-z0-9-]+)':\s*\n?\s*'([^']*)'/g)].map((x) => ({ tok: x[1], val: x[2] }))
  }
  const pt = rd('node_modules/soforge-design/dist/preset-tokens.js')
  const preset = {}
  for (const m of pt.matchAll(/"([a-z]+):([a-z-]+)"\s*:\s*\{([\s\S]*?)\n  \}/g)) {
    const g = (k) => (m[3].match(new RegExp('"--so-[a-z0-9-]*' + k + '"\\s*:\\s*"([^"]*)"')) || [])[1]
    preset[m[1] + ':' + m[2]] = { primary: g('primary'), danger: g('danger'), warning: g('warning'), success: g('success'), overlay: g('on-overlay'), focus: g('focus') }
  }
  OUT.AC05 = { pinsPerSkin: Object.fromEntries(Object.entries(pins).map(([k, v]) => [k, { count: v.length, toks: v.map((x) => x.tok) }])), unique: new Set(Object.values(pins).flat().map((x) => x.tok)).size, declarations: Object.values(pins).flat().length, pkgPreset: preset }
}

// ---------- 焦点环消费面（静态）----------
{
  const css = (() => { try { return readFileSync(join(ROOT, 'apps/desktop/out/renderer/assets/index-BQEklZDc.css'), 'utf8') } catch { return '' } })()
  const pkg = ['styles.css', 'tokens.css', 'preset-tokens.js', 'theme.js', 'theme-config.js', 'components/SoButton.js', 'components/SoInput.js', 'components/SoSelect.js']
  const perFile = {}
  for (const f of pkg) { try { const t = readFileSync(join(ROOT, 'node_modules/soforge-design/dist', f), 'utf8'); perFile[f] = { def: (t.match(/--so-focus-ring\s*:/g) || []).length, occurrences: t.split('--so-focus-ring').length - 1, use: (t.match(/var\(\s*--so-focus-ring/g) || []).length } } catch { perFile[f] = 'absent' } }
  const allJs = (() => { const out = []; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|css)$/.test(e.name)) out.push(p) } }; walk(join(ROOT, 'node_modules/soforge-design')); return out })()
  let useAll = 0, defAll = 0
  for (const p of allJs) { const t = readFileSync(p, 'utf8'); useAll += (t.match(/var\(\s*--so-focus-ring/g) || []).length; defAll += (t.match(/--so-focus-ring\s*:/g) || []).length }
  const focus = {}
  for (const m of css.matchAll(/--so-color-focus\s*:\s*([^;]{0,60})/g)) focus[m[1].trim()] = (focus[m[1].trim()] || 0) + 1
  OUT.focusRing = { artifactOccurrences: css.split('--so-focus-ring').length - 1, artifactVarUse: css.split('var(--so-focus-ring').length - 1, pkgFiles: perFile, pkgAllFiles: { jsCss: allJs.length, defs: defAll, uses: useAll }, appSixTablesUse: SIX.reduce((a, f) => a + (rd(`${DIR}/${f}`).split('var(--so-focus-ring').length - 1), 0), appSrcUse: sh(['grep', '-rn', 'var(--so-focus-ring', '--', 'apps/desktop/src']).out.split(/\r?\n/).filter(Boolean).length, soColorFocusValuesInArtifact: focus }
}

// ---------- AC-16 读盘面 + AC-28 枚举面 ----------
{
  const t = rd('apps/desktop/tests/renderer/free-mode-gate.test.ts')
  const targets = [...new Set([...t.matchAll(/readFileSync\(\s*([^,)]+)/g)].map((m) => m[1].trim()))]
  OUT.AC16 = { targets, pkgPathHits: [...t.matchAll(/readFileSync\([^)]*(react-ui|soforge-design|node_modules)/g)].map((x) => x[0].slice(0, 80)), negLockAnchorHits: (t.match(/expect\(composer\)\.toMatch\(\/import/g) || []).length }
  const walk = (d, acc = []) => { for (const e of readdirSync(join(ROOT, d), { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p, acc); else if (/\.tsx$/.test(e.name)) acc.push(p) } return acc }
  const rows = []
  for (const f of walk('apps/desktop/src/renderer/src')) {
    const s = rd(f)
    const cob = s.match(/closeOnBackdrop=\{([^}]*)\}/g) || []
    if (!cob.length) continue
    rows.push({ f, cob, docKeydown: (s.match(/addEventListener\(\s*['"]keydown/g) || []).length, esc: /Escape/.test(s) })
  }
  OUT.AC28 = { conditionalBackdrop: rows }
}
console.log(JSON.stringify(OUT, null, 1))
