/**
 * 1104 第二轮 · 静态探针 S-15：把「zh-TW 露简中」的指纹计数换成严格异形字对照的逐元素清单
 * 背景：R2-4e 的 face 指纹里 S_MARKS/T_MARKS 混了 CJK 共用字形（言／高／智／慧／登／起…），计数不能当残留证据。
 * 本探针只吃已落盘的真机读数（probe-r2locale4/5.json 的 arias / mTitle / mBody），用「确有繁简两形」的对照表判残留。
 */
const fs = require('node:fs')
const T = 'D:/code/github/soforge-harness/tmp/acceptance-1104/'
const STRICT = { '关': '關', '闭': '閉', '设': '設', '进': '進', '证': '證', '们': '們', '当': '當', '语': '語', '级': '級', '确': '確', '认': '認', '开': '開', '发': '發', '时': '時', '说': '說', '对': '對', '问': '問', '样': '樣', '异': '異', '连': '連', '区': '區', '号': '號', '录': '錄', '记': '記', '选': '選', '项': '項', '话': '話', '载': '載', '个': '個', '东': '東', '两': '兩', '为': '為', '导': '導', '调': '調', '图': '圖', '词': '詞', '会': '會', '议': '議', '应': '應', '实': '實', '产': '產', '长': '長', '风': '風', '云': '雲', '礼': '禮', '针': '針', '铃': '鈴', '声': '聲', '备': '備', '档': '檔' }
const PKG_ONLY = ['关闭弹窗', '关闭抽屉', '关闭面板']
const out = { at: new Date().toISOString(), tiers: {} }
const add = (tier, field, txt) => {
  const hits = [...new Set([...String(txt)].filter((c) => STRICT[c]))]
  const pkg = PKG_ONLY.filter((p) => String(txt).includes(p))
  const o = (out.tiers[tier] = out.tiers[tier] || { strings: 0, simpRows: [], pkgRows: [] })
  o.strings++
  if (hits.length) o.simpRows.push({ field, txt: String(txt).slice(0, 26), simp: hits.map((c) => c + '→' + STRICT[c]).join(',') })
  if (pkg.length) o.pkgRows.push({ field, txt: String(txt).slice(0, 26), pkgLabel: pkg.join('/') })
}
for (const tag of ['probe-r2locale4.json', 'probe-r2locale5.json']) {
  const d = JSON.parse(fs.readFileSync(T + tag, 'utf8'))
  for (const k of Object.keys(d.steps)) {
    if (!/^L_/.test(k)) continue
    const tier = k.slice(2)
    const r = d.steps[k]
    for (const a of (r.arias || [])) add(tier, tag.slice(6, -5) + '.aria', a)
    if (r.mTitle) add(tier, tag.slice(6, -5) + '.modalTitle', r.mTitle)
    if (r.mBody) add(tier, tag.slice(6, -5) + '.modalBody', r.mBody)
    if (r.closeAria) add(tier, tag.slice(6, -5) + '.closeAria', r.closeAria)
  }
}
for (const t of Object.keys(out.tiers)) {
  const o = out.tiers[t]
  o.simpCount = o.simpRows.length
  o.pkgCount = o.pkgRows.length
  console.log('==', t, 'strings', o.strings, '严格简中形残留行', o.simpCount, '包自绘中文行', o.pkgCount)
  for (const r of o.simpRows) console.log('   [简中]', r.field, JSON.stringify(r.txt), r.simp)
  for (const r of o.pkgRows.slice(0, 4)) console.log('   [包自绘]', r.field, JSON.stringify(r.txt), r.pkgLabel)
}
fs.writeFileSync(T + 'strict-locale.json', JSON.stringify(out, null, 1))
