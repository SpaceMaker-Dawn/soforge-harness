/**
 * 探针 24：1104 四篇文档的 markdown 表格列数自检
 * 正确谓词：GFM 表格里「单元格内的竖杆」必须写成 `\|` 才不分列，代码跨度内亦然。
 *   ⇒ 判分列的只能是「前面没有反斜杠」的竖杆。
 * 反斜杠在 shell/正则里双层转义易被吃掉，故正则用字符码拼装并当场打印源文本自证（避免假 0 命中 / 假命中）。
 * 自证臂：同一次运行打印 转义形制的两处用例（实施方案:170 与 方案评估:56）——
 *   若脚本正确，则「写 `\|` 的行」在去转义口径下不该被判为断列，「写裸 `|` 的行」才该被判。
 */
import { readFileSync } from 'node:fs'

const DIR = 'docs/02-需求/1104-UI框架全面适配为soforge-design'
const files = [
  `${DIR}/1104-UI框架全面适配为soforge-design-实施方案.md`,
  `${DIR}/1104-UI框架全面适配为soforge-design-方案评估.md`,
  `${DIR}/1104-UI框架全面适配为soforge-design-需求清单.md`,
  `${DIR}/1104-UI框架全面适配为soforge-design-前端对接文档.md`,
]
const BS = String.fromCharCode(92)
const ESC = new RegExp(BS + BS + BS + '|', 'g') // 源文本 \\ \|  → 匹配「反斜杠+竖杆」
const ALL = /\|/g
console.log('ESC.source =', JSON.stringify(ESC.source), '（应匹配 反斜杠+竖杆）')
const cells = (l) => l.replace(ESC, '@').replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').length
const cellsNaive = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').length

let total = 0
const all = []
for (const f of files) {
  const ls = readFileSync(f, 'utf8').split(/\r?\n/)
  const bad = []
  let i = 0
  while (i < ls.length) {
    if (/^\s*\|/.test(ls[i]) && i + 1 < ls.length && /^\s*\|[\s:|-]+\|\s*$/.test(ls[i + 1])) {
      const cols = cells(ls[i])
      let j = i
      while (j < ls.length && /^\s*\|/.test(ls[j])) {
        const c = cells(ls[j])
        if (c !== cols) bad.push({ line: j + 1, cells: c, headerCols: cols, pipes: (ls[j].match(ALL) || []).length, escaped: (ls[j].match(ESC) || []).length, naive: cellsNaive(ls[j]), head: ls[j].trim().slice(0, 52) })
        j++
      }
      i = j
    } else i++
  }
  console.log('\n==', f.replace(/^.*\//, ''), '列数不符行数=' + bad.length)
  for (const b of bad) console.log('  行' + b.line, '本行列=' + b.cells, '表头列=' + b.headerCols, '竖杆总=' + b.pipes, '其中转义=' + b.escaped, '未去转义口径列=' + b.naive, '|', b.head)
  total += bad.length
  all.push(...bad.map((b) => f.replace(/^.*\//, '').replace('1104-UI框架全面适配为soforge-design-', '') + ':' + b.line))
}
console.log('\nTOTAL', total)
console.log(all.join(' '))
