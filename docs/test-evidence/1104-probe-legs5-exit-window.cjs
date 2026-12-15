/**
 * 1104 第二轮 · 探针 R2-3e：退场窗口不穿点的「自证活计数器」双臂
 * legs4 的靶选择器漏写前导点 ⇒ 撤规则 removed:0，四条腿全在补丁态取样、计数器无正对照 ⇒ 整支读数不可用（本仓构建产物面未动，rules 恒 3069 可自证）。
 * 本 flow 修正：选择器带点、同一被装监听元素、同坐标，先跑补丁臂（预期 0）再撤规则跑裸臂（预期 >0）＝计数器正对照；裸臂后回插并核总数与 present。
 * 只在内存 CSSOM 撤/回插规则，不改任何仓内文件。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const DP = [".so-drawer-overlay[data-state='closed']", ".so-drawer-overlay[data-state='closed'] > .so-drawer"]
const MP = [".sf-modal-hit-safe[data-state='closed']", ".sf-modal-hit-safe[data-state='closed'] > .so-modal"]

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () => fs.readdirSync(DIR).filter((f) => /\.(css|js)$/.test(f)).map((f) => { const st = fs.statSync(`${DIR}/${f}`); return { f, bytes: st.size, md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'), mtime: st.mtime.toISOString() } })
  ctx.put('gen_before', digest())
  let ready = false
  for (let i = 0; i < 50; i++) { if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) { ready = true; break } await ctx.sleep(400) }
  if (!ready) { ctx.err('textarea 未出现'); return }
  const D = `(el => el ? (el.tagName + '.' + String(typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class') || '')).trim().split(/\\s+/).filter(Boolean).slice(0,3).join('.')) : null)`

  /** 装靶：命中即记上下文；同一元素重复装靶只装一次（__sf5 幂等），返回计数句柄 */
  const arm = (ovSel, pnSel) => ctx.ev(`(() => {
    const d = ${D}; const ov = document.querySelector(${JSON.stringify(ovSel)})
    if (!ov) return { error: 'overlay 未挂载' }
    const or = ov.getBoundingClientRect()
    const cands = [...document.querySelectorAll('button, a[href], input, [role=button], textarea')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 10 && r.height > 10 && !e.closest(${JSON.stringify(ovSel)}) && r.x + r.width / 2 < or.right - 430 && r.y > or.top + 40 && r.y < or.bottom - 40 })
    const pick = cands[0]; if (!pick) return { none: true }
    const r0 = pick.getBoundingClientRect(); const cx = Math.round(r0.x + r0.width / 2), cy = Math.round(r0.y + r0.height / 2)
    if (!pick.__sf5) { pick.__sf5 = 1; pick.addEventListener('click', () => {
      const o = document.querySelector(${JSON.stringify(ovSel)}); const p = o && o.querySelector(${JSON.stringify(pnSel)}); const q = document.elementFromPoint(cx, cy)
      window.__C.log.push({ t: Math.round(performance.now() - window.__C.t0), ovMounted: Boolean(o), state: o && o.getAttribute('data-state'), overlayPE: o && getComputedStyle(o).pointerEvents, efp: d(q), efpIsPick: q === pick || Boolean(pick.contains && pick.contains(q)) }) }, true) }
    return { target: d(pick), x: cx, y: cy, cands: cands.length, listenerArmed: true }
  })()`)

  const leg = async (ovSel, pnSel, bg) => {
    await ctx.ev(`(() => { window.__C = { log: [], t0: performance.now() }; return true })()`)
    await ctx.click(bg.x, bg.y, { preMs: 0, holdMs: 20, postMs: 0 })
    const reached = await ctx.waitFor(`(() => { const o = document.querySelector(${JSON.stringify(ovSel)}); return !o || o.getAttribute('data-state') === 'closed' })()`, 2500, 10)
    const atClosed = await ctx.ev(`(() => { const o = document.querySelector(${JSON.stringify(ovSel)}); const p = o && o.querySelector(${JSON.stringify(pnSel)}); const q = document.elementFromPoint(${bg.x}, ${bg.y}); const b = p && p.getBoundingClientRect()
      return { mounted: Boolean(o), state: o && o.getAttribute('data-state'), overlayPE: o && getComputedStyle(o).pointerEvents, panelPE: p && getComputedStyle(p).pointerEvents, pnRect: b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null, efp: ${D}(q) } })()`)
    const tW = Date.now()
    await ctx.click(bg.x, bg.y, { preMs: 0, holdMs: 20, postMs: 80 })
    const hits = await ctx.ev(`window.__C.log.slice()`)
    const gone = await ctx.waitFor(`!document.querySelector(${JSON.stringify(ovSel)})`, 3000, 15)
    return { reachedClosed: reached, atClosed, exitWindowHits: hits.length, hitContexts: hits, msWindowClickToUnmount: gone ? undefined : null, unmounted: gone }
  }

  const cut = (pair, key) => ctx.ev(`(() => { const sh = document.styleSheets[0]; window.${key} = ${JSON.stringify(pair)}.map((s) => { const i = [...sh.cssRules].findLastIndex((r) => r.selectorText && r.selectorText.replace(/"/g, "'") === s); return i >= 0 ? { i, text: sh.cssRules[i].cssText } : null }); window.${key}.filter(Boolean).sort((a,b)=>b.i-a.i).forEach((x) => sh.deleteRule(x.i)); return { wanted: ${JSON.stringify(pair)}.length, removed: window.${key}.filter(Boolean).length, rulesAfter: sh.cssRules.length } })()`)
  const restore = (pair, key) => ctx.ev(`(() => { const sh = document.styleSheets[0]; (window.${key}||[]).filter(Boolean).forEach((x) => { try { sh.insertRule(x.text, x.i) } catch (e) {} }); return { rules: sh.cssRules.length, present: ${JSON.stringify(pair)}.map((s) => [...sh.cssRules].some((r) => r.selectorText && r.selectorText.replace(/"/g, "'") === s)) } })()`)

  const openDrawer = async () => {
    await ctx.waitFor(`!document.querySelector('.so-drawer-overlay')`, 4000, 20)
    const b = await ctx.ev(`(() => { const x = [...document.querySelectorAll('button')].find((y) => /高级|Advanced/i.test((y.getAttribute('aria-label')||'') + ' ' + (y.title||'') + ' ' + (y.textContent||''))); if (!x) return null; x.setAttribute('data-sf5','adv'); return { aria: x.getAttribute('aria-label') } })()`)
    if (!b) return { ok: false }
    await ctx.clickSel('[data-sf5="adv"]', { postMs: 200 })
    return { ok: await ctx.waitFor(`Boolean(document.querySelector('.so-drawer-overlay[data-state="open"]'))`, 5000) }
  }
  const openModal = async () => {
    await ctx.waitFor(`!document.querySelector('.so-modal-overlay')`, 4000, 20)
    await ctx.focus('textarea')
    await ctx.type('textarea', '1104 R2-3e 计数器双臂取样')
    await ctx.key('Return', { postMs: 500 })
    return { ok: await ctx.waitFor(`Boolean(document.querySelector('.so-modal-overlay[data-state="open"]'))`, 6000) }
  }

  // ===== 抽屉：补丁臂（预 0）→ 裸臂（正对照，预 >0）=====
  ctx.put('d_open', await openDrawer())
  const dbg = await arm('.so-drawer-overlay', '.so-drawer')
  ctx.put('d_patched', { bg: dbg, leg: dbg && dbg.x !== undefined ? await leg('.so-drawer-overlay', '.so-drawer', dbg) : { error: JSON.stringify(dbg) } })
  const cutD = await cut(DP, '__e1')
  const reopenD = await openDrawer()
  const dbgD = await arm('.so-drawer-overlay', '.so-drawer')
  const legD = dbgD && dbgD.x !== undefined ? await leg('.so-drawer-overlay', '.so-drawer', dbgD) : { error: JSON.stringify(dbgD) }
  const resD = await restore(DP, '__e1')
  ctx.put('d_unpatched', { cut: cutD, reopen: reopenD, bg: dbgD, leg: legD, restored: resD })

  // ===== 弹窗：同形双臂 =====
  ctx.put('m_open', await openModal())
  const mbg = await arm('.so-modal-overlay', '.so-modal')
  ctx.put('m_patched', { bg: mbg, leg: mbg && mbg.x !== undefined ? await leg('.so-modal-overlay', '.so-modal', mbg) : { error: JSON.stringify(mbg) } })
  const cutM = await cut(MP, '__e2')
  const reopenM = await openModal()
  const mbgM = await arm('.so-modal-overlay', '.so-modal')
  const legM = mbgM && mbgM.x !== undefined ? await leg('.so-modal-overlay', '.so-modal', mbgM) : { error: JSON.stringify(mbgM) }
  const resM = await restore(MP, '__e2')
  ctx.put('m_unpatched', { cut: cutM, reopen: reopenM, bg: mbgM, leg: legM, restored: resM })

  ctx.put('final_rules', await ctx.ev(`(() => { const sh = document.styleSheets[0]; const all = [...${JSON.stringify(DP)}, ...${JSON.stringify(MP)}]; return { top: sh.cssRules.length, present: all.map((s) => [...sh.cssRules].some((r) => r.selectorText && r.selectorText.replace(/"/g, "'") === s)) } })()`))
  ctx.put('shot', await ctx.shot('r2-legs5'))
  ctx.put('gen_after', digest())
}
module.exports = { run }
