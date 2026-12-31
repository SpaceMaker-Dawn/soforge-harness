/**
 * 1104 第二轮 · 探针 R2-4e：补齐 ja-JP / ko-KR / de-DE 三档的真机可见效果（R2-4d 的三条未执行腿）
 * R2-4d 已用真 UI 点坐实 zh-CN / en-US / zh-TW，但 ja-JP/ko-KR/de-DE 三腿报「全面板未定位」——成因是我的设置入口按钮谓词
 *   `/设置|Settings/i` 只覆盖简中与英文：zh-TW/ja-JP 是「設定」、ko-KR 是「설정」、de-DE 是「Einstellungen」（现读 locales 各档 desktop.json 的 window.settings）。
 *   切到 zh-TW 后，简中形的「设置」钮在 DOM 里已不存在 ⇒ openSettings 拿不到入口 ⇒ 后续腿在错误界面上扫面板。属**探针缺陷**，不是应用缺陷。
 * 本探针把入口谓词换成六语实名，且先自证入口钮文本；其余通道与 R2-4d 逐字相同（真点 → 校验 ls/lang/显示值三合 → .settings-back 回工作台 → face 指纹 → 打开弹窗取 overlay 指纹 + .so-modal__close 无障碍名）。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const ORDER = ['ja-JP', 'ko-KR', 'de-DE', 'zh-TW']
const END = { 'zh-CN': '简体中文', 'zh-TW': '繁體中文', 'en-US': 'English', 'ja-JP': '日本語', 'ko-KR': '한국어', 'de-DE': 'Deutsch' }
const LANG = { 'zh-CN': 'zh-CN', 'zh-TW': 'zh-Hant', 'en-US': 'en', 'ja-JP': 'ja', 'ko-KR': 'ko', 'de-DE': 'de' }
const ENTRY = '/设置|設定|Settings|설정|Einstellungen/i'
const T_MARKS = '設進證們當前語言高級確認關開發時說對起問樣異連關閉區號智慧登記錄選擇項對話清除載發個東兩為導搜尋寬調整圖紀錄詞內容導覽會話'
const S_MARKS = '设进证们当前语言高级确认关开发时说对起问样异连关闭区号智慧登记录选择项对话清除载发个东两为导搜索宽调整图纪录词内容导航会话'

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () => fs.readdirSync(DIR).filter((f) => /\.(css|js)$/.test(f)).map((f) => { const st = fs.statSync(`${DIR}/${f}`); return { f, bytes: st.size, md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'), mtime: st.mtime.toISOString() } })
  ctx.put('gen_before', digest())
  let ready = false
  for (let i = 0; i < 50; i++) { if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) { ready = true; break } await ctx.sleep(400) }
  if (!ready) { ctx.err('textarea 未出现'); return }
  const V = `(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })`
  const RX = `/^简体中文$|^繁體中文$|^English$|^日本語$|^한국어$|^Deutsch$/`
  const FIND = `(() => { const V = ${V}; const RX = ${RX}; document.querySelectorAll('[data-sfl]').forEach((e) => e.removeAttribute('data-sfl')); const sels = [...document.querySelectorAll('.so-select')].filter(V)
    const hit = sels.find((s) => RX.test(((s.querySelector('.so-select__value') || {}).textContent || '').trim()))
    if (!hit) return { err: 'notfound', vals: sels.map((s) => ((s.querySelector('.so-select__value') || {}).textContent || '').trim()) }
    hit.scrollIntoView({ block: 'center' }); const t = hit.querySelector('.so-select__trigger'); const r = t.getBoundingClientRect(); t.setAttribute('data-sfl', '1')
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), val: ((hit.querySelector('.so-select__value') || {}).textContent || '').trim(),
      efp: (() => { const e = document.elementFromPoint(Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)); return e ? e.tagName + '.' + String(e.className || '').trim().split(/\\s+/).filter(Boolean).slice(0, 3).join('.') : null })() } })()`
  const OPTS = `(() => { const V = ${V}; const m = [...document.querySelectorAll('.so-select__menu')].find(V); if (!m) return null; return [...m.querySelectorAll('[role=option]')].map((o) => { const r = o.getBoundingClientRect(); return { txt: (o.textContent || '').trim(), x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), vis: V(o), h: Math.round(r.height) } }) })()`

  const openSettings = async () => {
    if (await ctx.ev(`(() => { const V = ${V}; return Boolean([...document.querySelectorAll('.settings-nav-item')].find(V)) })()`)) return { already: true }
    const b = await ctx.ev(`(() => { const V = ${V}; const EN = ${ENTRY}; const x = [...document.querySelectorAll('button')].filter(V).find((y) => EN.test((y.getAttribute('aria-label') || '') + ' ' + (y.textContent || ''))); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 16) || x.getAttribute('aria-label') } })()`)
    if (!b) return { noEntry: true, cands: await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('button')].filter(V).map((x) => ((x.getAttribute('aria-label') || '') + '/' + (x.textContent || '')).trim().slice(0, 18)).slice(0, 24) })()`) }
    await ctx.click(b.x, b.y, { postMs: 1000 })
    return { b, nav: await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).length })()`) }
  }
  const findLang = async () => {
    const d = await ctx.ev(FIND)
    if (!d.err) return Object.assign({ panel: 'direct' }, d)
    const items = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).map((x) => { const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 12) } }) })()`)
    for (let pass = 0; pass < 2; pass++) {
      for (const it of items) {
        await ctx.click(it.x, it.y, { postMs: 600 })
        const hit = await ctx.ev(FIND)
        if (!hit.err) return Object.assign({ panel: it.txt }, hit)
      }
    }
    return { err: '全面板未定位', vals: d.vals, panels: items.map((x) => x.txt) }
  }
  const readBack = () => ctx.ev(`(() => { const V = ${V}; const RX = ${RX}; const s = [...document.querySelectorAll('.so-select')].filter(V).find((x) => RX.test(((x.querySelector('.so-select__value') || {}).textContent || '').trim()))
    return { shown: s ? ((s.querySelector('.so-select__value') || {}).textContent || '').trim() : null, ls: localStorage.getItem('locale'), lang: document.documentElement.lang } })()`)
  const pick = async (code) => {
    const loc = await findLang()
    if (loc.err) return { how: 'ui-fail', why: loc.err, vals: loc.vals, panels: loc.panels }
    if (loc.val === END[code]) return { how: 'already', loc, after: await readBack() }
    await ctx.click(loc.x, loc.y, { postMs: 900 })
    let opts = await ctx.ev(OPTS)
    let how = 'ui-click'
    if (!opts) {
      await ctx.key('Escape', { postMs: 250 }); await ctx.focus('[data-sfl="1"]'); await ctx.key('Enter', { postMs: 900 })
      opts = await ctx.ev(OPTS); how = 'kbd'
    }
    if (!opts) return { how: 'ui-fail', why: how + ' 无菜单', loc }
    const t = opts.find((o) => o.txt === END[code] && o.vis && o.h > 0)
    if (!t) { await ctx.key('Escape', { postMs: 250 }); return { how: 'ui-fail', why: '目标档缺席', target: END[code], opts: opts.map((o) => o.txt) } }
    await ctx.click(t.x, t.y, { postMs: 1200 })
    return { how, loc, opts: opts.map((o) => o.txt), after: await readBack() }
  }
  const fp = () => ctx.ev(`(() => {
    const T = ${JSON.stringify(T_MARKS)}, S = ${JSON.stringify(S_MARKS)}
    const txt = (document.body.innerText || '').replace(/\\s+/g, ' ').trim()
    const cnt = (re) => (txt.match(re) || []).length
    let h = 2166136261; for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 16777619) }
    const V = ${V}
    return { lang: document.documentElement.lang, ls: localStorage.getItem('locale'), chars: txt.length, sha: (h >>> 0).toString(16),
      han: cnt(/[\\u4e00-\\u9fff]/g), kana: cnt(/[\\u3040-\\u30ff]/g), hangul: cnt(/[\\uac00-\\ud7af]/g), latin: cnt(/[A-Za-z]/g),
      trad: [...txt].filter((c) => T.includes(c)).length, simp: [...txt].filter((c) => S.includes(c)).length,
      arias: [...new Set([...document.querySelectorAll('[aria-label]')].filter(V).map((e) => (e.getAttribute('aria-label') || '').trim()).filter((x) => x && x.length < 22))].slice(0, 20) } })()`)
  const overlayLeg = async () => {
    await ctx.focus('textarea'); await ctx.type('textarea', '1104 档位可见性'); await ctx.key('Return', { postMs: 800 })
    const opened = await ctx.waitFor(`Boolean(document.querySelector('.so-modal-overlay[data-state="open"]'))`, 6000)
    if (!opened) return { opened: false }
    const face = await fp()
    const pkg = await ctx.ev(`(() => { const V = ${V}; const m = [...document.querySelectorAll('.so-modal')].filter(V)[0]; if (!m) return null; const c = m.querySelector('.so-modal__close')
      return { closeAria: c ? c.getAttribute('aria-label') : null, title: ((m.querySelector('.so-modal__title') || {}).textContent || '').trim().slice(0, 28), body: (m.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 100) } })()`)
    const bd = await ctx.ev(`(() => { const o = document.querySelector('.so-modal-overlay'); if (!o) return null; const r = o.getBoundingClientRect(); return { x: Math.round(r.x + 20), y: Math.round(r.y + r.height - 20) } })()`)
    if (bd) await ctx.click(bd.x, bd.y, { postMs: 600 })
    await ctx.waitFor(`!document.querySelector('.so-modal-overlay')`, 3000, 20)
    return { opened: true, face, pkg, closed: await ctx.ev(`Boolean(!document.querySelector('.so-modal-overlay'))`) }
  }
  const out = {}
  for (const code of ORDER) {
    const os = await openSettings()
    const p = await pick(code)
    if (p.how === 'ui-fail') { out[code] = { os, pick: p }; ctx.put('L_' + code, { how: 'ui-fail', why: p.why, os: os.noEntry ? os.cands : null, loc: p.loc, opts: p.opts }); continue }
    const ok = p.after && p.after.ls === code && p.after.lang === LANG[code] && p.after.shown === END[code]
    const back = await ctx.ev(`(() => { const V = ${V}; const e = [...document.querySelectorAll('.settings-back')].filter(V)[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
    if (back) await ctx.click(back.x, back.y, { postMs: 900 })
    const face = await fp()
    const ov = await overlayLeg()
    out[code] = { os, pick: p, applied: Boolean(ok), face, ov }
    ctx.put('L_' + code, { how: p.how, applied: Boolean(ok), after: p.after, faceSha: face.sha, fhan: face.han, fkana: face.kana, fhangul: face.hangul, flat: face.latin, ftrad: face.trad, fsimp: face.simp,
      ovOpen: ov.opened, ovSha: ov.face && ov.face.sha, ovhan: ov.face && ov.face.han, ovsimp: ov.face && ov.face.simp, closeAria: ov.pkg && ov.pkg.closeAria, mTitle: ov.pkg && ov.pkg.title, mBody: ov.pkg && ov.pkg.body, closed: ov.closed, arias: face.arias })
  }
  const rp = await (async () => { await openSettings(); return pick('zh-CN') })()
  ctx.put('reset', { rp: rp.how, after: rp.after || null })
  ctx.put('shot', await ctx.shot('r2-locale5'))
  ctx.put('gen_after', digest())
  fs.writeFileSync('D:/code/github/soforge-harness/tmp/acceptance-1104/locale5-full.json', JSON.stringify({ at: new Date().toISOString(), out }, null, 1))
}
module.exports = { run }
