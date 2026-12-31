/**
 * 1104 第二轮 · 静态探针 S-13：第一轮结论在 HEAD（3dfc76c）上的存续复算
 * 覆盖 AC-01 / AC-08 / AC-09 / AC-22 / AC-25 / AC-27 六条的机检面（这些条第一轮判「通过」，
 * 本批 a4ab55b..HEAD 只动 main.tsx 注释、theme-definitions.ts 注释、三张测试、一枚脚本与文档面，
 * 故复算的作用是「证明读数未随注释/文档改动漂移」，而不是重新推导。
 */
const cp = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = 'D:/code/github/soforge-harness'
const SRC = path.join(ROOT, 'apps/desktop/src')
const out = { at: new Date().toISOString() }

const walk = (dir, skip) => {
  const acc = []
  const rec = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) { if (skip && skip.test(p)) continue; rec(p); continue }
      if (!/\.(ts|tsx|css|html|json)$/.test(e.name)) continue
      acc.push(p)
    }
  }
  rec(dir)
  return acc
}
const SKIPRX = new RegExp('[' + String.fromCharCode(92) + '/](node_modules|dist|out)[' + String.fromCharCode(92) + '/]')
const files = walk(SRC, SKIPRX)

// AC-01
const a1 = files.filter((f) => fs.readFileSync(f, 'utf8').includes('@soforge/react-ui'))
out.AC01 = { files: a1.length, hits: a1.reduce((s, f) => s + fs.readFileSync(f, 'utf8').split('@soforge/react-ui').length - 1, 0) }

// AC-08 / AC-09：app 五表 + patch 表里的 .ui-* / .so-* 类名
const CSS = files.filter((f) => f.endsWith('.css'))
let ui = new Set(), so = new Set(), uiHits = 0
for (const f of CSS) {
  const t = fs.readFileSync(f, 'utf8')
  for (const m of t.matchAll(/\.ui-([A-Za-z0-9_-]+)/g)) { ui.add('ui-' + m[1]); uiHits++ }
  for (const m of t.matchAll(/\.so-([A-Za-z0-9_-]+)/g)) so.add('so-' + m[1])
}
out.AC08 = { uiUniqueInAppCss: ui.size, uiOccurrences: uiHits, soUniqueInAppCss: so.size, cssFiles: CSS.length }

// AC-09：app 自有 ui-*（含 tsx 里的 className）
const appOwn = new Set()
for (const f of files) {
  const t = fs.readFileSync(f, 'utf8')
  for (const m of t.matchAll(/\bui-[a-z][A-Za-z0-9_-]*/g)) appOwn.add(m[0])
}
out.AC09 = { uiUniqueAcrossAppSrc: appOwn.size }

// AC-22：components 下 useState + 受控 value/onChange 的文件数
const compDir = path.join(SRC, 'renderer/src/components')
let n22 = 0, us = 0, va = 0, ch = 0
for (const f of fs.readdirSync(compDir, { recursive: true }).map((x) => String(x)).filter((x) => x.endsWith('.tsx'))) {
  const p = path.join(compDir, f)
  const t = fs.readFileSync(p, 'utf8')
  const u = (t.match(/\buseState\s*\(/g) || []).length
  const v = (t.match(/\bvalue=\{/g) || []).length
  const c = (t.match(/\bonChange=\{/g) || []).length
  us += u; va += v; ch += c
  if (u && (v || c)) n22++
}
out.AC22 = { files: n22, useState: us, value: va, onChange: ch }

// AC-25：五表 + patch 表 numstat
out.AC25 = cp.execSync('git diff --numstat 8ce3198 HEAD -- apps/desktop/src/renderer/src/styles', { cwd: ROOT, encoding: 'utf8' }).trim().split(/\r?\n/)

// AC-27：SoModal 出现处与 overlay 钩子配对 + 补丁表选择器面
let modal = 0, hook = 0
for (const f of files.filter((x) => /\.(tsx)$/.test(x))) {
  const t = fs.readFileSync(f, 'utf8')
  modal += (t.match(/<SoModal\b/g) || []).length
  hook += (t.match(/overlay:\s*'[^']*sf-modal-hit-safe[^']*'|sf-modal-hit-safe/g) || []).length
}
const patch = fs.readFileSync(path.join(SRC, 'renderer/src/styles/soforge-patch.css'), 'utf8')
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '')
const sels = [...strip(patch).matchAll(/([^{}]+)\{/g)].map((m) => m[1].replace(/\s+/g, ' ').trim())
out.AC27 = { soModalSites: modal, hookSites: hook, patchBytes: Buffer.byteLength(patch), patchMd5: require('node:crypto').createHash('md5').update(patch).digest('hex'), selectors: sels, pkgOverlayInSelectors: sels.some((s) => s.includes('.so-modal-overlay')) }

fs.writeFileSync(path.join(ROOT, 'tmp/acceptance-1104/hold-at-head.json'), JSON.stringify(out, null, 1))
console.log(JSON.stringify(out, null, 1).slice(0, 2200))
