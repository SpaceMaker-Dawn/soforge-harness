/**
 * 1104 第二轮 · 静态+真机配对探针 S-11：AC-05 改判后两条子句的逐枚对账
 * ① 逐档 --so-color-primary == 「该档钉回值，缺则包内置档位值」；
 * ② 只在 app 钉了的枚上断等号：真机 getComputedStyle().getPropertyValue() == SF_TOKEN_PINS 字面。
 * 数据源：SF_TOKEN_PINS 从 apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts 现读（不沿用旧行锚）；
 *        真机读数从 tmp/acceptance-1104/probe-r2skins{1320,1024}.json 的 steps.skins[].tok 现读。
 */
const fs = require('node:fs')
const ROOT = 'D:/code/github/soforge-harness'
const src = fs.readFileSync(ROOT + '/apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts', 'utf8')
const lines = src.split(/\r?\n/)
const start = lines.findIndex((l) => /SF_TOKEN_PINS/.test(l) && /=/.test(l))
let depth = 0, end = -1
for (let i = start; i < lines.length; i++) { for (const c of lines[i]) { if (c === '{') depth++; else if (c === '}') depth-- } if (depth === 0 && i > start && /\}/.test(lines[i])) { end = i; break } }
const block = lines.slice(start, end + 1).join('\n').replace(/^\s*\/\/.*$/gm, '')
const pins = {}
const re = /(ironcore|nexus|daylight)\s*:\s*\{([\s\S]*?)\n {2}\}/g
let m
while ((m = re.exec(block))) {
  const skin = m[1]
  const body = m[2]
  pins[skin] = {}
  const kre = /'(--[a-z0-9-]+)'\s*:\s*'([^']+)'/g
  let k
  while ((k = kre.exec(body))) pins[skin][k[1]] = k[2]
}
const out = { at: new Date().toISOString(), pinLine: start + 1, pinEndLine: end + 1, pins: {}, pkgPresetPrimary: { ironcore: '#f0a030', nexus: '#00f0ff', daylight: '#155e75' }, runs: {} }
// 解析自证：枚数须等于文档口径（5/6/9 声明、13 唯一），否则本探针的等号对账无意义
const decl = Object.values(pins).reduce((a, x) => a + Object.keys(x).length, 0)
const uniq = new Set(Object.values(pins).flatMap((x) => Object.keys(x)))
out.parseSelfCheck = { skins: Object.keys(pins), decl, uniq: uniq.size, perSkin: Object.keys(pins).map((k) => k + ':' + Object.keys(pins[k]).length).join(','), ok: Object.keys(pins).length === 3 && decl === 20 && uniq.size === 13 }
if (!out.parseSelfCheck.ok) { console.log('PARSE FAIL', JSON.stringify(out.parseSelfCheck)); process.exit(2) }
for (const s of Object.keys(pins)) out.pins[s] = { count: Object.keys(pins[s]).length, toks: Object.keys(pins[s]) }

for (const tag of ['1320', '1024']) {
  const d = JSON.parse(fs.readFileSync(ROOT + '/tmp/acceptance-1104/probe-r2skins' + tag + '.json', 'utf8'))
  const rows = []
  for (const sk of d.steps.skins) {
    const name = sk.skin
    const tok = sk.tok || {}
    const P = pins[name] || {}
    const cmp = []
    let eq = 0, ne = []
    for (const key of Object.keys(P)) {
      const live = (String(tok[key] || '')).trim()
      const lit = P[key].trim()
      const same = live.toLowerCase() === lit.toLowerCase()
      if (same) eq++; else ne.push({ key, pin: lit, live: live.slice(0, 90) })
      cmp.push({ key, pin: lit, live: live.slice(0, 90), same })
    }
    const primary = String(tok['--so-color-primary'] || '').trim().toLowerCase()
    const pinned = P['--so-color-primary'] ? P['--so-color-primary'].toLowerCase() === primary : null
    rows.push({ skin: name, soTheme: sk.attrs && sk.attrs.soTheme, style: sk.attrs && sk.attrs.style, mode: sk.attrs && sk.attrs.mode, primary, primaryPinned: P['--so-color-primary'] || null, clause1_ok: P['--so-color-primary'] ? primary === P['--so-color-primary'].toLowerCase() : primary === out.pkgPresetPrimary[name].toLowerCase(), pins: Object.keys(P).length, eq, ne })
  }
  out.runs[tag] = { viewport: d.steps.viewport, rows }
}
fs.writeFileSync(ROOT + '/tmp/acceptance-1104/ac05-pinpair.json', JSON.stringify(out, null, 1))
console.log('SF_TOKEN_PINS block lines', out.pinLine, '-', out.pinEndLine, JSON.stringify(out.pins))
for (const tag of Object.keys(out.runs)) { console.log('== run', tag, JSON.stringify(out.runs[tag].viewport)); for (const r of out.runs[tag].rows) console.log('  ', r.skin, 'soTheme', r.soTheme, 'mode', r.mode, 'primary', r.primary, 'clause1', r.clause1_ok, 'pins', r.pins, 'literalEq', r.eq, 'diff', JSON.stringify(r.ne).slice(0, 260)) }
