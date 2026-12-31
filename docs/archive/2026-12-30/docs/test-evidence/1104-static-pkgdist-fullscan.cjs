/**
 * 1104 第二轮 · 静态探针 S-16：`data-ui-theme` 的三面对账（包 dist 全树含 sourcemap / app 源面 / 1104 文档面）
 * 起因：我在报告 §九-5 一度写下「包 dist 实测 32 处 data-ui-theme 残留」的「更正」——
 *   那 32 处其实属于 data-theme-style；且 round2 的 pkgDist 臂只点了 5 个文件名，
 *   不能排除 Table.js / useSorting.js / *.map 之类未列入的面。本探针改为整树递归复算。
 * 三处探针自证（都因上一版踩过坑而写死）：
 *   (1) 跳目录改用 path.sep 分段比较，不用正则：上一版 [\/](dist|out)[\/] 既漏「路径末尾即 dist」，
 *       又把字符类末尾的反斜杠写成未闭合类（SyntaxError）。
 *   (2) 同时报「跳 dist/out」与「不跳」两条腿，把判据要求跳过 renderer/dist 的理由量化出来。
 *   (3) 扩展名白名单含 .map（sourcemap 的 sourcesContent 会带源码文本），map 另立一条腿单列命中。
 */
const fs = require('node:fs')
const path = require('node:path')
const ROOT = 'D:/code/github/soforge-harness'
const KEYS = ['data-ui-theme', 'data-theme-style', 'data-so-theme', 'data-theme-mode']
const out = { at: new Date().toISOString(), keys: KEYS }

const isIgnoredSeg = (f) => f.split(path.sep).some((s) => s === 'dist' || s === 'out' || s === 'node_modules' || s === '.vite')

const scan = (dir, label, skipIgnored, extRe) => {
  const per = {}
  for (const k of KEYS) per[k] = { files: 0, hits: 0, rows: [] }
  let n = 0
  const rec = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name)
      if (e.isDirectory()) { if (skipIgnored && isIgnoredSeg(f)) continue; rec(f); continue }
      if (!extRe.test(e.name)) continue
      let t
      try { t = fs.readFileSync(f, 'utf8') } catch (x) { continue }
      n++
      for (const k of KEYS) {
        const c = t.split(k).length - 1
        if (c) { per[k].files++; per[k].hits += c; per[k].rows.push({ f: f.replace(ROOT + path.sep, '').split(path.sep).join('/'), n: c }) }
      }
    }
  }
  rec(dir)
  for (const k of KEYS) per[k].rows.sort((a, b) => b.n - a.n)
  out[label] = { scanned: n, per }
}

const TEXT = /\.(css|js|mjs|cjs|ts|tsx|json|html|map)$/
scan(path.join(ROOT, 'node_modules/soforge-design/dist'), 'pkgDistAllText', false, TEXT)
scan(path.join(ROOT, 'node_modules/soforge-design/dist'), 'pkgDistMapsOnly', false, /\.map$/)
scan(path.join(ROOT, 'apps/desktop/src'), 'appSrcSkipIgnoredDirs', true, TEXT)
scan(path.join(ROOT, 'apps/desktop/src'), 'appSrcNoSkip', false, TEXT)
scan(path.join(ROOT, 'docs/02-需求/1104-UI框架全面适配为soforge-design'), 'docs1104', false, /\.md$/)

for (const t of Object.keys(out)) {
  if (!out[t].per) continue
  console.log('==', t, 'scanned files', out[t].scanned)
  for (const k of KEYS) {
    const p = out[t].per[k]
    console.log('   ', k, 'files', p.files, 'hits', p.hits, p.rows.slice(0, 4).map((r) => r.f.split('/').pop() + ':' + r.n).join(' '))
  }
}
const st = out.pkgDistAllText.per['data-theme-style']
console.log('归属校验：判据里「包 dist 32 处」属 data-theme-style，hits', st.hits, '=', st.rows.map((r) => r.n).join('+'))
console.log('结论：data-ui-theme 包 dist 全树', out.pkgDistAllText.per['data-ui-theme'].hits,
  '| app 源面（跳 dist/out）', out.appSrcSkipIgnoredDirs.per['data-ui-theme'].hits,
  '| app 面不跳', out.appSrcNoSkip.per['data-ui-theme'].hits,
  '| 1104 文档面', out.docs1104.per['data-ui-theme'].hits)
fs.writeFileSync(path.join(ROOT, 'tmp/acceptance-1104/pkgdist-fullscan.json'), JSON.stringify(out, null, 1))
