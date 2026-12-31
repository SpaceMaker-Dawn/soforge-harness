/**
 * 1104 第二轮 · 静态探针 S-12：AC-19 在 HEAD（3dfc76c）上的复算
 * 判据：实施方案 §4 表逐行四列无空格；每行「包侧实测」须指到具体符号/规则形制（反引号内出现可 grep 的符号名）。
 * 另复算 E-05 / E-09 两行的裸竖杆是否已修（第一轮报 8 行断列）。
 */
const fs = require('node:fs')
const P = 'D:/code/github/soforge-harness/docs/02-需求/1104-UI框架全面适配为soforge-design/1104-UI框架全面适配为soforge-design-实施方案.md'
const lines = fs.readFileSync(P, 'utf8').split(/\r?\n/)
const rows = []
let headerCols = 0
for (let i = 0; i < lines.length; i++) {
  const l = lines[i]
  if (!/^\s*\|/.test(l)) continue
  const cells = l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(/(?<!\\)\|/).map((x) => x.trim())
  if (/^\s*\|?[\s:-]*\|/.test(l) && /^[\s|:-]+$/.test(l)) continue
  if (/^编号$/.test(cells[0] || '')) headerCols = cells.length
  if (/^E-\d/.test(cells[0] || '')) rows.push({ line: i + 1, id: cells[0], cells, n: cells.length, raw: l })
}
const out = { at: new Date().toISOString(), headerCols, rowCount: rows.length, colMismatch: [], emptyCells: [], noSymbol: [] }
for (const r of rows) {
  if (headerCols && r.n !== headerCols) out.colMismatch.push({ line: r.line, id: r.id, cols: r.n })
  r.cells.forEach((c, i) => { if (!c) out.emptyCells.push(r.id + ' 第' + (i + 1) + '列 @' + r.line) })
  const cellText = (r.raw.match(/`([^`]+)`/g) || []).map((x) => x.slice(1, -1))
  const measured = r.cells[2] !== undefined ? r.cells[2] : cellText[cellText.length - 1]
  const syms = (measured.match(/`([^`]+)`/g) || []).map((x) => x.slice(1, -1))
  const live = syms.filter((s) => /[A-Za-z_.-]{3,}/.test(s))
  if (!live.length) out.noSymbol.push({ id: r.id, line: r.line, cell: measured.slice(0, 90) })
}
console.log('header cols', headerCols, '| E rows', rows.length, rows.map((r) => r.id + '@' + r.line).join(','))
console.log('colMismatch', JSON.stringify(out.colMismatch))
console.log('emptyCells', JSON.stringify(out.emptyCells))
console.log('noSymbol', JSON.stringify(out.noSymbol, null, 1))
console.log('cellCountPerRow', rows.map((r) => r.id + ':' + r.n).join(' '))
fs.writeFileSync('D:/code/github/soforge-harness/tmp/acceptance-1104/ac19-at-head.json', JSON.stringify({ at: out.at, headerCols, rowCount: rows.length, colMismatch: out.colMismatch, emptyCells: out.emptyCells, noSymbol: out.noSymbol, rows: rows.map((r) => ({ id: r.id, line: r.line, n: r.n })) }, null, 1))
