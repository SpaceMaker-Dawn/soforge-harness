/**
 * 1104 第二轮 · 静态探针 LC-2：六语档位「露简中」的确切口径（供报告条目 ④ 引用）
 * 三条轴分开数，不混报：
 *  A) app 侧词条表：六目录 × 两文件，键集是否与 zh-CN 齐平（missing / extra）；
 *  B) app 侧同值残留：某档值与 zh-CN 值逐字相同的键数，其中含汉字者单列 —— 含汉字同值 ≠ 缺陷（CJK 有共用字形，如 最小化 / 生成 / 停止）；
 *  C) 包侧自绘文案：soforge-design 只有 zhCN / enUS 两表，app 桥 SF_LOCALE_BY_DESKTOP 把另五档显式落到 zhCN
 *     ⇒「露简中」只可能发生在包自绘面（关闭件无障碍名、空态、清空钮），与 app 词条面无关。
 * 另锁一条归属闭环：真机 zh-TW 档读到的「关闭弹窗」在 app 源面 0 命中、在包 locale.js 命中 ⇒ 归属包侧。
 */
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const ROOT = 'D:/code/github/soforge-harness'
const LOC = path.join(ROOT, 'apps/desktop/src/renderer/src/locales')
const HAN = new RegExp('[\\u3400-\\u9fff]')
const TIERS = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE']
const FILES = ['workspace.json', 'desktop.json']

function flat(o, pre) {
  const r = {}
  for (const k of Object.keys(o)) {
    const key = pre ? pre + '.' + k : k
    const v = o[k]
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(r, flat(v, key))
    else r[key] = Array.isArray(v) ? JSON.stringify(v) : v
  }
  return r
}

const out = { at: new Date().toISOString(), app: {}, pkg: {}, bridge: {}, closeLabel: {} }

for (const f of FILES) {
  const tables = {}
  for (const t of TIERS) tables[t] = flat(JSON.parse(fs.readFileSync(path.join(LOC, t, f), 'utf8')), null)
  const zh = tables['zh-CN']
  const zhKeys = Object.keys(zh)
  const tiers = {}
  for (const t of TIERS) {
    if (t === 'zh-CN') continue
    const o = tables[t]
    const ok = Object.keys(o)
    const missing = zhKeys.filter((k) => ok.indexOf(k) < 0)
    const extra = ok.filter((k) => zhKeys.indexOf(k) < 0)
    const same = zhKeys.filter((k) => ok.indexOf(k) >= 0 && String(o[k]) === String(zh[k]))
    const sameHan = same.filter((k) => HAN.test(String(zh[k])))
    tiers[t] = { keys: ok.length, missing: missing.length, extra: extra.length, sameValue: same.length, sameValueHan: sameHan.length,
      sameHanSample: sameHan.slice(0, 12).map((k) => k + '=' + String(zh[k]).slice(0, 16)) }
  }
  out.app[f] = { zhKeys: zhKeys.length, tiers }
}

const P = path.join(ROOT, 'node_modules/soforge-design/dist')
const loc = fs.readFileSync(path.join(P, 'locale.js'), 'utf8')
const keyNames = [...loc.matchAll(/^ {2}([a-zA-Z][A-Za-z0-9]*):/gm)].map((m) => m[1])
out.pkg = {
  locale_js: { bytes: loc.length, md5: crypto.createHash('md5').update(loc).digest('hex'),
    tables: [...new Set([...loc.matchAll(/(?:const|var|let)\s+([A-Za-z]+)\s*=\s*\{/g)].map((m) => m[1]))],
    keyLineTotal: keyNames.length },
  distLocaleFaces: fs.readdirSync(P).filter((x) => /locale|lang|i18n/i.test(x)),
  tierTokenHits: ['zh-TW', 'zhTW', 'ja-JP', 'jaJP', 'ko-KR', 'koKR', 'de-DE', 'deDE'].map((k) => ({ token: k, hits: loc.split(k).length - 1 }))
}

const bridge = fs.readFileSync(path.join(ROOT, 'apps/desktop/src/renderer/src/runtime/services/soforge-locale.ts'), 'utf8')
const main = fs.readFileSync(path.join(ROOT, 'apps/desktop/src/renderer/src/main.tsx'), 'utf8')
out.bridge = {
  bytes: bridge.length, md5: crypto.createHash('md5').update(bridge).digest('hex'),
  maps: [...bridge.matchAll(/'(zh-CN|zh-TW|en-US|ja-JP|ko-KR|de-DE)':\s*(SF_LOCALE_[A-Z]+)/g)].map((m) => m[1] + '->' + m[2]),
  mainHits: main.split(/\r?\n/).map((l, i) => (/LocaleProvider|useSoforgeLocale/.test(l) ? (i + 1) + ':' + l.trim() : null)).filter(Boolean)
}

function grep(dir, needle, skip) {
  const hits = []
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, e.name)
      if (e.isDirectory()) { if (skip && skip.test(fp)) continue; walk(fp); continue }
      if (!/\.(ts|tsx|json|css|js)$/.test(e.name)) continue
      const n = fs.readFileSync(fp, 'utf8').split(needle).length - 1
      if (n) hits.push(fp.replace(ROOT + '/', '') + ' x' + n)
    }
  }
  walk(dir)
  return hits
}
out.closeLabel = {
  needle: '关闭弹窗',
  appSrc: grep(path.join(ROOT, 'apps/desktop/src'), '关闭弹窗', /node_modules|[\\/]out[\\/]|[\\/]dist[\\/]/),
  pkgDist: grep(path.join(ROOT, 'node_modules/soforge-design'), '关闭弹窗', null)
}

fs.writeFileSync(path.join(ROOT, 'tmp/acceptance-1104/locale-census.json'), JSON.stringify(out, null, 1))
console.log(JSON.stringify(out.app, null, 1).slice(0, 1800))
console.log('PKG', JSON.stringify(out.pkg))
console.log('BRIDGE', JSON.stringify(out.bridge.maps), out.bridge.mainHits.join(' | '))
console.log('CLOSELBL app', JSON.stringify(out.closeLabel.appSrc), 'pkg', JSON.stringify(out.closeLabel.pkgDist))
