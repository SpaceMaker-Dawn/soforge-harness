/**
 * 1104 第二轮 · 静态探针 S-14：`var(--so-focus-ring` 在 app 源面的命中是否只活在注释里
 * 背景：theme-definitions.ts 在 bc501d9 新增的「死钉候选」注释自陈「`var(--so-focus-ring` 全域 0 命中」，
 * 而该注释自身就写了这串字面 ⇒ 朴素 split 计数会把注释算成消费点（自引用）。本探针逐行定位并做去注释复算。
 */
const fs = require('node:fs')
const path = require('node:path')
const ROOT = 'D:/code/github/soforge-harness'
const SRC = path.join(ROOT, 'apps/desktop/src')
const NEEDLE = 'var(--so-focus-ring'
const B = String.fromCharCode(92)
const SKIP = new RegExp('[' + B + '/](node_modules|dist|out)[' + B + '/]')
const rows = []
function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) { if (SKIP.test(p)) continue; walk(p); continue }
    if (!/\.(ts|tsx|css)$/.test(e.name)) continue
    const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/)
    lines.forEach((l, i) => { if (l.includes(NEEDLE)) rows.push({ f: p.replace(ROOT + path.sep, ''), line: i + 1, isComment: /^\s*(\/\/|\*|\/\*)/.test(l), text: l.trim().slice(0, 110) }) })
  }
}
walk(SRC)
const stripBlock = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '')
let strippedHits = 0
for (const f of ['apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts']) {
  const t = fs.readFileSync(path.join(ROOT, f), 'utf8')
  strippedHits += stripBlock(t).split(/\r?\n/).filter((l) => l.includes(NEEDLE) && !/^\s*\/\//.test(l)).length
}
console.log('needle', NEEDLE, 'raw line hits', rows.length)
for (const r of rows) console.log('  ', r.f + ':' + r.line, r.isComment ? '[注释]' : '[代码]', r.text)
console.log('theme-definitions 去注释后代码行命中', strippedHits)
fs.writeFileSync(path.join(ROOT, 'tmp/acceptance-1104/focus-ring-selfref.json'), JSON.stringify({ at: new Date().toISOString(), needle: NEEDLE, rows, strippedCodeHits: strippedHits }, null, 1))
