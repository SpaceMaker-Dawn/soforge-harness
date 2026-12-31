/**
 * 1104 第二轮 · 注入臂还原自证（报告 §三 引用）
 * 逐字节比较「注前备份 vs 现盘」，并打印 EOL 形制（本仓 MSYS 工具把 CRLF 读成 LF，故一律 Node 现读）。
 */
const fs = require('node:fs')
const crypto = require('node:crypto')
const ROOT = 'D:/code/github/soforge-harness'
const T = ROOT + '/tmp/acceptance-1104'
const PAIRS = [
  ['apps/desktop/src/renderer/src/styles/soforge-patch.css', T + '/pre-ac11.bak'],
  ['apps/desktop/tests/renderer/free-mode-gate.test.ts', T + '/pre-ac16.bak']
]
const md5 = (b) => crypto.createHash('md5').update(b).digest('hex')
const eol = (b) => { const s = b.toString('latin1'); let crlf = 0, lone = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '\n') { if (i > 0 && s[i - 1] === '\r') crlf++; else lone++ } } return { crlf, loneLf: lone } }
const out = []
for (const [live, bak] of PAIRS) {
  const a = fs.readFileSync(ROOT + '/' + live), b = fs.readFileSync(bak)
  out.push({ live, bak: bak.replace(ROOT + '/', ''), liveBytes: a.length, bakBytes: b.length, liveMd5: md5(a), bakMd5: md5(b), match: a.equals(b), eol: eol(a) })
}
console.log(JSON.stringify(out, null, 1))
fs.writeFileSync(T + '/restore-proof.json', JSON.stringify({ at: new Date().toISOString(), pairs: out }, null, 1))
