/**
 * 1104 第二轮 · 探针 R2-5：AC-18 真机半（OS prefers-reduced-motion: reduce 下的落层结果）
 * 控制步先行：matchMedia 读数必须为 true，否则整支是空跑（--force-prefers-reduced-motion 未生效时读数会全绿假阴）。
 * 逐枚取 .so-drawer / .so-modal / .so-switch__thumb / .so-button 的 transition-duration + animation-name，并在 CSSOM 里列出「命中该元素且声明了 transition/animation 的规则 + 其所在层」，
 * 用来判「包 @layer so-components 的 !important」与「app 未分层 0.01ms !important」谁落窗（重要声明层级倒序 ⇒ 预期包侧 none 胜，即 0s）。
 * 对照：无减动效代次上 legs5 读到 panel transitionDuration = 0.24s（抽屉）/ 0.24s,0.24s（弹窗）。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const SELS = [['.so-drawer', 'drawer'], ['.so-modal', 'modal'], ['.so-switch__thumb', 'switch-thumb'], ['.so-button', 'button'], ['.so-drawer-overlay', 'drawer-overlay'], ['.so-modal-overlay', 'modal-overlay']]

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () => fs.readdirSync(DIR).filter((f) => /\.(css|js)$/.test(f)).map((f) => { const st = fs.statSync(`${DIR}/${f}`); return { f, bytes: st.size, md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'), mtime: st.mtime.toISOString() } })
  ctx.put('gen_before', digest())
  let ready = false
  for (let i = 0; i < 50; i++) { if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) { ready = true; break } await ctx.sleep(400) }
  if (!ready) { ctx.err('textarea 未出现'); return }
  ctx.put('media_control', await ctx.ev(`({ rm: matchMedia('(prefers-reduced-motion: reduce)').matches, noPref: matchMedia('(prefers-reduced-motion: no-preference)').matches, theme: document.documentElement.dataset.soTheme })`))

  /** 命中某元素的所有 transition/animation 规则 + 层名 */
  const rulesFor = (sel) => ctx.ev(`(() => { const out = []
    const walk = (rs, L) => { for (const r of rs) { let N = L; if (r.type === CSSRule.LAYER_RULE || r.constructor.name === 'CSSLayerBlockRule') N = 'layer:' + (r.name || ''); else if (r.type === CSSRule.MEDIA_RULE || r.constructor.name === 'CSSMediaRule') N = (L ? L + ' > ' : '') + '@media ' + (r.conditionText || '').slice(0, 40)
      if (r.selectorText && /transition|animation/.test(r.cssText || '')) { const important = /!important/.test(r.cssText || ''); out.push({ sel: r.selectorText.replace(/\\s+/g, ' ').slice(0, 70), L: N || '未分层', imp: important, td: r.style.getPropertyValue('transition-duration') || (r.style.getPropertyValue('transition') || '').slice(0, 40), an: r.style.getPropertyValue('animation-name') || (r.style.getPropertyValue('animation') || '').slice(0, 30) }) }
      if (r.cssRules) walk(r.cssRules, N) } }
    for (const s of document.styleSheets) { try { walk(s.cssRules, null) } catch (e) {} }
    const hit = out.filter((x) => { const parts = x.sel.split(',').map((p) => p.trim()).filter(Boolean); return parts.some((p) => { try { return document.querySelector(${JSON.stringify(sel)}) && document.querySelector(${JSON.stringify(sel)}).matches(p) } catch (e) { return false } }) })
    return { total: out.length, hit: hit.slice(0, 12) } })()`)

  const readOne = (sel) => ctx.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const c = getComputedStyle(e); return { present: true, td: c.transitionDuration, tp: c.transitionProperty, an: c.animationName, ad: c.animationDuration, imp: (e.getAttribute('class') || '').slice(0, 50) } })()`)

  const rows = []
  // 抽屉（真点开才有面板节点）
  const adv = await ctx.ev(`(() => { const x = [...document.querySelectorAll('button')].find((y) => /高级|Advanced/i.test((y.getAttribute('aria-label')||'') + ' ' + (y.title||'') + ' ' + (y.textContent||''))); if (!x) return null; x.setAttribute('data-sfr','adv'); return { aria: x.getAttribute('aria-label') } })()`)
  if (adv) { await ctx.clickSel('[data-sfr="adv"]', { postMs: 250 }); await ctx.waitFor(`Boolean(document.querySelector('.so-drawer-overlay[data-state="open"]'))`, 5000) }
  // 弹窗
  await ctx.focus('textarea'); await ctx.type('textarea', '1104 R2-5 减动效取样'); await ctx.key('Return', { postMs: 500 })
  await ctx.waitFor(`Boolean(document.querySelector('.so-modal-overlay[data-state="open"]'))`, 6000)
  for (const [sel, name] of SELS) {
    const v = await readOne(sel)
    rows.push({ name, sel, value: v, rules: v ? await rulesFor(sel) : null })
  }
  ctx.put('reduced_motion', rows)
  ctx.put('close_attempt', { drawer: await ctx.ev(`(() => { const o = document.querySelector('.so-drawer-overlay'); return o && o.getAttribute('data-state') })()`), modal: await ctx.ev(`(() => { const o = document.querySelector('.so-modal-overlay'); return o && o.getAttribute('data-state') })()`) })
  ctx.put('shot', await ctx.shot('r2-rm'))
  ctx.put('gen_after', digest())
}
module.exports = { run }
