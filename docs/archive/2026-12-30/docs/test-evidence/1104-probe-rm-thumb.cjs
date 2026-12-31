/**
 * 1104 第二轮 · 探针 R2-5c：AC-18 第三枚选择器 .so-switch__thumb 的可达面重取
 * R2-5b 在「高级」抽屉里读到 thumbs 0（该抽屉的 SoSwitch 在访客态不渲染）⇒ 未验证。设置 → 通用面板有 4 枚 <SoSwitch（SettingsGeneralPanel.tsx 现读）。
 * 手法：真点 设置 → 逐个 .settings-nav-item，逐面板读 .so-switch__thumb 存在性与 transition-duration/animation-name；控制步先证 matchMedia 生效。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () => fs.readdirSync(DIR).filter((f) => /\.(css|js)$/.test(f)).map((f) => { const st = fs.statSync(`${DIR}/${f}`); return { f, bytes: st.size, md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'), mtime: st.mtime.toISOString() } })
  ctx.put('gen_before', digest())
  let ready = false
  for (let i = 0; i < 50; i++) { if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) { ready = true; break } await ctx.sleep(400) }
  if (!ready) { ctx.err('textarea 未出现'); return }
  ctx.put('media_control', await ctx.ev(`({ rm: matchMedia('(prefers-reduced-motion: reduce)').matches, theme: document.documentElement.dataset.soTheme })`))
  const V = `(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })`
  const b = await ctx.ev(`(() => { const V = ${V}; const x = [...document.querySelectorAll('button')].filter(V).find((y) => /设置|Settings/i.test((y.getAttribute('aria-label') || '') + ' ' + (y.textContent || ''))); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  if (b) await ctx.click(b.x, b.y, { postMs: 900 })
  const items = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).map((x) => { const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 10) } }) })()`)
  ctx.put('nav_items', items)
  const out = []
  for (const it of items) {
    await ctx.click(it.x, it.y, { postMs: 500 })
    const n = await ctx.ev(`document.querySelectorAll('.so-switch__thumb').length`)
    if (!n) { out.push({ panel: it.txt, thumbs: 0 }); continue }
    const rows = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.so-switch__thumb')].filter(V).slice(0, 4).map((e) => { const c = getComputedStyle(e); return { cls: (e.getAttribute('class') || '').slice(0, 40), td: c.transitionDuration, tp: c.transitionProperty, an: c.animationName, ad: c.animationDuration } }) })()`)
    const hit = await ctx.ev(`(() => { const e = document.querySelector('.so-switch__thumb'); if (!e) return null; const out = []
      const walk = (rs, L) => { for (const r of rs) { let N = L; if (r.type === CSSRule.LAYER_RULE || r.constructor.name === 'CSSLayerBlockRule') N = 'layer:' + (r.name || ''); else if (r.type === CSSRule.MEDIA_RULE || r.constructor.name === 'CSSMediaRule') N = (L ? L + ' > ' : '') + '@media ' + (r.conditionText || '').slice(0, 36)
        if (r.selectorText && /transition|animation/.test(r.cssText || '')) { const ps = r.selectorText.split(',').map((p) => p.trim()).filter(Boolean); if (ps.some((p) => { try { return e.matches(p) } catch (x) { return false } })) out.push({ sel: r.selectorText.replace(/\\s+/g, ' ').slice(0, 64), L: N || '未分层', imp: /!important/.test(r.cssText || ''), td: r.style.getPropertyValue('transition-duration') || (r.style.getPropertyValue('transition') || '').slice(0, 30), an: r.style.getPropertyValue('animation-name') }) } if (r.cssRules) walk(r.cssRules, N) } }
      for (const s of document.styleSheets) { try { walk(s.cssRules, null) } catch (x) {} } return out.slice(0, 8) })()`)
    out.push({ panel: it.txt, thumbs: n, visibleReadings: rows, hitRules: hit }); break
  }
  ctx.put('switch_rm', out)
  ctx.put('shot', await ctx.shot('r2-rm3'))
  ctx.put('gen_after', digest())
}
module.exports = { run }
