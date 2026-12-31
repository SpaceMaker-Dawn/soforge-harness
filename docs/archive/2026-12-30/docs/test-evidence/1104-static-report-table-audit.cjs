/**
 * 1104 第二轮 · 自审：本轮报告自身的 markdown 表格列数一致性
 * 谓词：按「连续以竖杆开头的行」切表块，块内首行为表头，列数 = 表头未转义竖杆分列数；
 *       后续每行必须同列数。只在本块区间内比较，不做全文阈值判定（避免跨表误报）。
 * 竖杆计数一律走 split 字面序列，不用正则alternation（上一版把 ESC 源写成 `\\|` 退化成「匹配空串」）。
 */
const fs = require('node:fs')
const B = String.fromCharCode(92)
const ESC_SEQ = B + '|'          // 源文本里的「反斜杠+竖杆」＝转义竖杆
const PLAIN = '|'
const cells = (l) => {
  const masked = l.split(ESC_SEQ).join('@') // 转义竖杆先占位，不分列
  return masked.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split(PLAIN).length
}
const file = 'D:/code/github/soforge-harness/docs/test-evidence/1104-acceptance-report.md'
const src = fs.readFileSync(file, 'utf8')
const lines = src.split(/\r?\n/)
// 自证谓词：已知写法 `\|` 的行不该分列
const selfTest = cells('| a ' + ESC_SEQ + ' b | c |')
console.log('predicate self-test cells(| a \\| b | c |) =', selfTest, '（期望 2：转义竖杆不分列）')
let i = 0, blocks = 0, bad = 0
const rows = []
while (i < lines.length) {
  if (!/^\s*\|/.test(lines[i])) { i++; continue }
  let j = i
  while (j < lines.length && /^\s*\|/.test(lines[j])) j++
  const block = lines.slice(i, j)
  blocks++
  const head = cells(block[0])
  block.forEach((l, k) => {
    const c = cells(l)
    if (c !== head) {
      bad++
      rows.push({ line: i + k + 1, head, got: c, esc: l.split(ESC_SEQ).length - 1, plain: l.split(PLAIN).length - 1, text: l.slice(0, 66) })
    }
  })
  i = j
}
console.log('bytes', Buffer.byteLength(src), 'lines', lines.length, 'tableBlocks', blocks, 'colMismatchLines', bad)
for (const r of rows) console.log('  ~:' + r.line, 'head', r.head, 'got', r.got, 'escaped', r.esc, 'pipes', r.plain, JSON.stringify(r.text))
