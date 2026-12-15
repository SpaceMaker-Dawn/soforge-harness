/**
 * 1104 第二轮 · 探针 S-9：AC-28 归属复算（配对 hunk 归一化比较，不用「单边是否含改名形制」的粗判）
 * 口径：把 8ce3198→HEAD 的 diff 按 hunk 拆成「删除序列 / 新增序列」，两侧同长度时逐对比较：
 *   norm(旧) := 旧行做 Ui<X>→So<X>、ui-→so-、@soforge/react-ui→soforge-design 三型映射；
 *   norm(旧) === 新行 ⇒ 纯改名行；否则若任一侧是注释 ⇒ 注释行；否则记为**行为行**。
 * 归属判据：行为行 = 0 ⇒ 本批未改该文件的运行行为（Esc 直调 closeForm / closeOnBackdrop={!dirty} / 「不弹二次确认」注释三件均可在基线逐字复现）。
 */
const cp = require('node:child_process')
const FILE = 'apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx'
const BASE = process.argv[2] || '8ce3198'
const HEAD = process.argv[3] || 'HEAD'
const raw = cp.execSync(`git diff -U0 ${BASE} ${HEAD} -- ${FILE}`, { cwd: 'D:/code/github/soforge-harness', maxBuffer: 1 << 24 }).toString()
const norm = (s) => s
  .replace(/@soforge\/react-ui/g, 'soforge-design')
  .replace(/\bUi([A-Z])/g, 'So$1')
  .replace(/\bui-([a-z])/g, 'so-$1')
  .replace(/'soforge-design'/g, "'soforge-design'")
const isComment = (s) => /^\s*(\/\/|\/\*|\*)/.test(s)
const lines = raw.split('\n')
const hunks = []
let cur = null
for (const l of lines) {
  if (!/^@@/.test(l)) { if (/^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l) && cur) { (l[0] === '-' ? cur.rem : cur.add).push(l.slice(1)) } continue }
  cur = { h: l, rem: [], add: [] }
  hunks.push(cur)
}
const rows = { pureRename: 0, comment: 0, behavioral: [], unequal: [] }
for (const k of hunks) {
  if (k.rem.length === k.add.length) {
    for (let i = 0; i < k.rem.length; i++) {
      const a = k.rem[i], b = k.add[i]
      if (norm(a) === b) { rows.pureRename++; continue }
      if (isComment(a) || isComment(b)) { rows.comment++; continue }
      rows.behavioral.push({ old: a.trim().slice(0, 96), nu: norm(a).trim().slice(0, 96), neu: b.trim().slice(0, 96) })
    }
  } else rows.unequal.push({ h: k.h, rem: k.rem.length, add: k.add.length, remText: k.rem.map((x) => x.trim().slice(0, 70)), addText: k.add.map((x) => x.trim().slice(0, 70)) })
}
console.log(`diff ${BASE}..${HEAD} -- ${FILE}`)
console.log('hunks', hunks.length, '纯改名对', rows.pureRename, '注释对', rows.comment, '行为对', rows.behavioral.length, '长短不等 hunk', rows.unequal.length)
for (const b of rows.behavioral) console.log(' 行为对:\n   旧 ' + b.old + '\n   旧归一 ' + b.nu + '\n   新 ' + b.neu)
for (const u of rows.unequal) console.log(' 不等长 hunk:', u.h, 'rem', u.rem, 'add', u.add, JSON.stringify({ u: u.remText, a: u.addText }).slice(0, 400))
require('node:fs').writeFileSync('D:/code/github/soforge-harness/tmp/acceptance-1104/ac28-attribution.json', JSON.stringify({ at: new Date().toISOString(), base: BASE, head: HEAD, file: FILE, summary: { hunks: hunks.length, pureRename: rows.pureRename, comment: rows.comment, behavioral: rows.behavioral.length, unequal: rows.unequal.length }, behavioral: rows.behavioral, unequal: rows.unequal }, null, 1))
