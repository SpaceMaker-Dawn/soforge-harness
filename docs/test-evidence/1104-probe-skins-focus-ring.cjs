/**
 * 1104 第二轮 · 探针 R2-2：三皮肤 × 双视口的令牌/外观现读 + Q-05 改判后的两条真回退判据 + 焦点环消费面（新增项）
 * 皮肤切换走真点击（.settings-theme-card）；结束复位 ironcore。代次自证：assets md5/bytes/mtime 前后各一次。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const SKINS = ['ironcore', 'nexus', 'daylight']
const TOKS = ['--so-color-primary', '--so-color-primary-hover', '--so-color-primary-active', '--so-color-danger', '--so-color-warning', '--so-color-success', '--so-color-info', '--so-color-on-overlay', '--so-shadow-card-hover', '--so-shadow-button', '--so-shadow-button-hover', '--so-focus-ring', '--so-color-focus', '--so-control-height', '--so-control-height-sm', '--so-control-height-lg', '--so-z-dropdown', '--so-z-modal', '--so-z-message']

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () => fs.readdirSync(DIR).filter((f) => /\.(css|js)$/.test(f)).map((f) => { const st = fs.statSync(`${DIR}/${f}`); return { f, bytes: st.size, md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'), mtime: st.mtime.toISOString() } })
  ctx.put('gen_before', digest())
  ctx.put('viewport', { vW: await ctx.ev('innerWidth'), vH: await ctx.ev('innerHeight'), dpr: await ctx.ev('devicePixelRatio'), reqW: await ctx.ev('window.outerWidth'), reqH: await ctx.ev('window.outerHeight') })

  let ready = false
  for (let i = 0; i < 50; i++) { if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) { ready = true; break } await ctx.sleep(400) }
  if (!ready) { ctx.err('textarea 未出现'); return }
  const V = `(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })`
  const b = await ctx.ev(`(() => { const V = ${V}; const x = [...document.querySelectorAll('button')].filter(V).find((y) => /设置|Settings/i.test((y.getAttribute('aria-label') || '') + ' ' + (y.textContent || ''))); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  if (b) await ctx.click(b.x, b.y, { postMs: 800 })
  const items = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).map((x) => { const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 8) } }) })()`)
  for (const it of items) { await ctx.click(it.x, it.y, { postMs: 400 }); const n = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-theme-card')].filter(V).length })()`); if (n > 0) break }

  // 行内令牌面（provider 是否真写 style="--so-*"）
  ctx.put('inline_tokens', await ctx.ev(`(() => { const de = document.documentElement; const all = [...de.style]; return { total: all.length, so: all.filter((p) => p.startsWith('--so-')).length, brand: all.filter((p) => p.startsWith('--brand-')).length, soSample: all.filter((p) => p.startsWith('--so-')).slice(0, 10), ring: de.style.getPropertyValue('--so-focus-ring').trim().slice(0, 90) } })()`))

  // 焦点环消费面：CSSOM 全域扫「值里出现 var(--so-focus-ring」的规则
  const ringUse = () => ctx.ev(`(() => {
    const defs = [], uses = []
    const walk = (rs, L) => { for (const r of rs) { let N = L; if (r.type === CSSRule.LAYER_RULE || r.constructor.name === 'CSSLayerBlockRule') N = 'layer:' + (r.name || ''); else if (r.type === CSSRule.MEDIA_RULE || r.constructor.name === 'CSSMediaRule') N = (L ? L + '>' : '') + '@media'; if (r.selectorText) { if (r.style && r.style.getPropertyValue('--so-focus-ring')) defs.push({ sel: r.selectorText.slice(0, 54), L: N || '未分层' }); if (/var\\(\\s*--so-focus-ring/.test(r.cssText || '')) uses.push({ sel: r.selectorText.slice(0, 54), L: N || '未分层', css: (r.cssText || '').replace(/\\s+/g, ' ').slice(0, 90) }) } if (r.cssRules) walk(r.cssRules, N) } }
    for (const s of document.styleSheets) { try { walk(s.cssRules, null) } catch (e) {} }
    return { defs: defs.length, defSample: defs.slice(0, 6), uses: uses.length, useSample: uses.slice(0, 6) }
  })()`)
  ctx.put('ring_cssom', await ringUse())

  const cardOf = (id) => ctx.ev(`(() => { const V = ${V}; const b = [...document.querySelectorAll('.settings-theme-card')].filter(V).find((x) => { const p = x.querySelector('.settings-theme-preview'); return p && p.classList.contains('is-${id}') }); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), active: b.classList.contains('is-active'), checked: b.getAttribute('aria-checked') } })()`)

  const rows = []
  for (const s of SKINS) {
    const c = await cardOf(s)
    if (!c) { rows.push({ skin: s, error: '卡片不可见' }); continue }
    await ctx.click(c.x, c.y, { postMs: 700 })
    const r = await ctx.ev(`(() => {
      const de = document.documentElement, cs = getComputedStyle(de), d = (el) => el ? el.tagName + '.' + String(el.className || '').trim().split(/\\s+/).filter(Boolean).slice(0, 3).join('.') : null
      const tok = {}
      for (const n of ${JSON.stringify(TOKS)}) tok[n] = cs.getPropertyValue(n).trim()
      const ctl = [...document.querySelectorAll('button.so-button, .so-select__trigger, .so-control')].filter(${V})[0]
      const inline = [...de.style].filter((p) => p.startsWith('--so-'))
      return { attrs: { soTheme: de.dataset.soTheme, style: de.getAttribute('data-theme-style'), mode: de.getAttribute('data-theme-mode'), uiTheme: de.getAttribute('data-ui-theme') }, tok, inlineSo: inline, inlineN: inline.length, ctlCls: d(ctl) }
    })()`)
    // 真键盘 Tab 取 :focus-visible 焦点环外观（程序 focus 不一定命中 focus-visible）
    const tabs = []
    for (let i = 0; i < 4; i++) {
      await ctx.key('Tab', { postMs: 160 })
      tabs.push(await ctx.ev(`(() => { const el = document.activeElement; if (!el) return null; const c = getComputedStyle(el); const rules = []
        const walk = (rs, L) => { for (const r of rs) { let N = L; if (r.type === CSSRule.LAYER_RULE || r.constructor.name === 'CSSLayerBlockRule') N = 'layer:' + (r.name || ''); else if (r.type === CSSRule.MEDIA_RULE || r.constructor.name === 'CSSMediaRule') N = (L ? L + '>' : '') + '@media'; if (r.selectorText && /outline/.test(r.cssText || '')) { let m = false; try { m = el.matches(r.selectorText) } catch (e) {} if (m) rules.push({ sel: r.selectorText.slice(0, 60), L: N || '未分层', o: (r.style.getPropertyValue('outline') || r.style.outline || '').slice(0, 40), oc: r.style.getPropertyValue('outline-color') }) } if (r.cssRules) walk(r.cssRules, N) } }
        for (const s of document.styleSheets) { try { walk(s.cssRules, null) } catch (e) {} }
        return { el: el.tagName + '.' + String(el.className || '').trim().split(/\\s+/).filter(Boolean).slice(0,3).join('.'), fv: el.matches(':focus-visible'), fp: el.matches(':focus'), oColor: c.outlineColor, oWidth: c.outlineWidth, oStyle: c.outlineStyle, oOffset: c.outlineOffset, bShadow: c.boxShadow.slice(0, 70), ring: c.getPropertyValue('--so-focus-ring').trim().slice(0, 70), focusRules: rules.slice(0, 6) } })()`))
    }
    rows.push({ skin: s, card: c, ...r, focusTabs: tabs })
  }
  ctx.put('skins', rows)
  // 复位 ironcore
  const ic = await cardOf('ironcore')
  if (ic) await ctx.click(ic.x, ic.y, { postMs: 500 })
  ctx.put('reset', await ctx.ev(`({ t: document.documentElement.dataset.soTheme, s: document.documentElement.getAttribute('data-theme-style'), primary: getComputedStyle(document.documentElement).getPropertyValue('--so-color-primary').trim() })`))
  ctx.put('shot', await ctx.shot('r2-skins'))
  ctx.put('gen_after', digest())
}
module.exports = { run }
