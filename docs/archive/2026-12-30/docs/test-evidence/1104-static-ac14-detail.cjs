/**
 * 1104 第二轮 · 静态探针 S-10：AC-14 三条改判的逐值复算（六表挂点 + 文档面 data-ui-theme 计数）
 * 口径：出现次数 = 逐文件 split(属性名).length-1；跳过 node_modules / 各级 dist / out / tmp / .vite。
 */
const fs = require('node:fs')
const path = require('path')
const ROOT = 'D:/code/github/soforge-harness'
const B = String.fromCharCode(92)
const SKIP = new RegExp('[' + B + '/](node_modules|dist|out|tmp|' + '.vite)[' + B + '/]')
const ATTRS = ['data-ui-theme', 'data-so-theme', 'data-theme-mode', 'data-theme-style']
const out = { at: new Date().toISOString(), sixTables: {}, docsUiTheme: [], codeUiTheme: [] }

const dir = path.join(ROOT, 'apps/desktop/src/renderer/src/styles')
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.css'))) {
  const t = fs.readFileSync(path.join(dir, f), 'utf8')
  out.sixTables[f] = ATTRS.reduce((a, k) => Object.assign(a, { [k]: t.split(k).length - 1 }), {})
}

function walk(d, key, acc) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name)
    if (e.isDirectory()) { if (SKIP.test(p)) continue; walk(p, key, acc); continue }
    if (!/\.(md|ts|tsx|js|jsx|css|html|json)$/.test(e.name)) continue
    const n = fs.readFileSync(p, 'utf8').split(key).length - 1
    if (n) acc.push(p.replace(ROOT + path.sep, '') + ' x' + n)
  }
  return acc
}
out.docsUiTheme = walk(path.join(ROOT, 'docs'), 'data-ui-theme', [])
out.codeUiTheme = walk(path.join(ROOT, 'apps'), 'data-ui-theme', []).concat(walk(path.join(ROOT, 'packages'), 'data-ui-theme', [])).concat(walk(path.join(ROOT, 'scripts'), 'data-ui-theme', []))
out.rendererDistCheck = fs.existsSync(path.join(ROOT, 'apps/desktop/src/renderer/dist')) ? walk(path.join(ROOT, 'apps/desktop/src/renderer/dist'), 'data-theme-style', []) : 'absent'

fs.writeFileSync(path.join(ROOT, 'tmp/acceptance-1104/ac14-detail.json'), JSON.stringify(out, null, 1))
console.log('SIX TABLES', JSON.stringify(out.sixTables, null, 1))
console.log('DOCS data-ui-theme', out.docsUiTheme.length, 'files /', out.docsUiTheme.reduce((a, x) => a + Number(x.split(' x')[1]), 0), 'hits ::', out.docsUiTheme.join(' | '))
console.log('CODE data-ui-theme', JSON.stringify(out.codeUiTheme))
console.log('renderer/dist data-theme-style', JSON.stringify(out.rendererDistCheck).slice(0, 300))
