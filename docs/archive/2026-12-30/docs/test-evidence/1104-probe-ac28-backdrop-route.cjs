/**
 * 1104 第二轮 · 探针 R2-8b：AC-28 键盘通道的**可达路径**复现（替代 R2-8 的 Tab 路线）
 * R2-8（tag r2ac28）实测：表单抽屉里 Tab 连按 14 次，activeElement 全在面板内并在第 10 步回卷到首元素
 *   ⇒ 面板自带焦点陷阱，判据原句「点一次面板内非输入元素后 Tab 到 body」在该面上不可达（探针路线缺陷，非应用缺陷）。
 * 判据真正的因果面是文档自陈的那条：**脏态下点遮罩被 closeOnBackdrop 挡掉、焦点落回 body**，此时键盘退出通道是否仍可用。
 * 本探针按该路径取三腿：
 *   A) 净态点遮罩 ⇒ 抽屉应关（证 closeOnBackdrop 生效、遮罩点击路线本身可用；否则 B 的「被挡」无意义）；
 *   B) 脏态点遮罩 ⇒ 抽屉不关 + 读 activeElement 是否 body（判据前置条件的真机形制）；
 *   C) 在 B 之后按 Esc ⇒ 断言抽屉关闭（E-09 文档级兜底在新代次上生效），并记录是否出现阻塞式确认框（confirm 会挂住 CDP eval，用耗时与后续读数反证）。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const ADD = '/添加模型|新增模型|Add model|新建连接|添加连接|添加服务商/i'

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () => fs.readdirSync(DIR).filter((f) => /\.(css|js)$/.test(f)).map((f) => { const st = fs.statSync(`${DIR}/${f}`); return { f, bytes: st.size, md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'), mtime: st.mtime.toISOString() } })
  ctx.put('gen_before', digest())
  let ready = false
  for (let i = 0; i < 50; i++) { if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) { ready = true; break } await ctx.sleep(400) }
  if (!ready) { ctx.err('textarea 未出现'); return }
  const V = `(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })`
  const AE = `(() => { const e = document.activeElement; if (!e) return null; const d = document.querySelector('.so-drawer'); return { el: e.tagName + '.' + String(e.className || '').trim().split(/\\s+/).filter(Boolean).slice(0,2).join('.'), isBody: e === document.body, inPanel: d ? d.contains(e) : null } })()`
  const OVC = `(() => { const o = document.querySelector('.so-drawer-overlay'); const p = document.querySelector('.so-drawer'); return { mounted: Boolean(o), state: o ? o.getAttribute('data-state') : null, panels: document.querySelectorAll('.so-drawer').length, panelPE: p ? getComputedStyle(p).pointerEvents : null } })()`
  const BD = `(() => { const o = document.querySelector('.so-drawer-overlay'); const p = document.querySelector('.so-drawer'); if (!o || !p) return null; const or = o.getBoundingClientRect(); const pr = p.getBoundingClientRect()
    const x = Math.round(or.x + 14); const y = Math.round(or.y + or.height / 2)
    const inside = x >= pr.x && x <= pr.right && y >= pr.y && y <= pr.bottom
    const e = document.elementFromPoint(x, y); return { x, y, inside, panelRect: [Math.round(pr.x), Math.round(pr.y), Math.round(pr.width), Math.round(pr.height)], hit: e ? (e.tagName + '.' + String(e.className || '').trim().split(/\\s+/)[0]) : null } })()`

  // 进设置 → 模型设置 → 开表单抽屉
  const entry = await ctx.ev(`(() => { const V = ${V}; const EN = /设置|設定|Settings|설정|Einstellungen/i; const x = [...document.querySelectorAll('button')].filter(V).find((y) => EN.test((y.getAttribute('aria-label') || '') + ' ' + (y.textContent || ''))); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  if (entry) await ctx.click(entry.x, entry.y, { postMs: 900 })
  const navs = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).map((x) => { const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 12) } }) })()`)
  let model = null
  for (const n of navs) { await ctx.click(n.x, n.y, { postMs: 550 }); const k = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('button')].filter(V).filter((b) => ${ADD.toString()}.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || ''))).length })()`); if (k) { model = { txt: n.txt, k }; break } }
  ctx.put('model_panel', model)
  if (!model) { ctx.err('未找到模型设置面板'); ctx.put('nav_texts', navs.map((x) => x.txt)); ctx.put('gen_after', digest()); return }
  const openForm = async () => {
    const btn = await ctx.ev(`(() => { const V = ${V}; const x = [...document.querySelectorAll('button')].filter(V).find((b) => ${ADD.toString()}.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || ''))); if (!x) return null; x.setAttribute('data-sf28b','add'); const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
    if (!btn) return false
    await ctx.click(btn.x, btn.y, { postMs: 900 })
    return ctx.waitFor(`Boolean(document.querySelector('.so-drawer-overlay[data-state="open"]'))`, 6000)
  }

  // A) 净态点遮罩 ⇒ 应关
  const aOpen = await openForm()
  const bdA = await ctx.ev(BD)
  if (bdA) await ctx.click(bdA.x, bdA.y, { postMs: 700 })
  const aAfter = await ctx.ev(OVC)
  const aGone = await ctx.waitFor(`Boolean(!document.querySelector('.so-drawer-overlay'))`, 4000, 20)
  ctx.put('A_clean_backdrop', { opened: aOpen, pt: bdA, stateAfter: aAfter, closed: aAfter.state === 'closed' || !aAfter.mounted, unmounted: aGone })

  // B) 脏态点遮罩 ⇒ 不关 + 焦点形制
  const bOpen = await openForm()
  const inp = await ctx.ev(`(() => { const V = ${V}; const p = document.querySelector('.so-drawer'); if (!p) return null; const i = [...p.querySelectorAll('input')].filter(V).find((x) => !x.disabled && x.type !== 'checkbox' && x.type !== 'radio'); if (!i) return null; i.setAttribute('data-sf28b','d'); const r = i.getBoundingClientRect(); return { type: i.type, ph: i.placeholder || null, inPanel: true } })()`)
  ctx.put('dirty_target', inp)
  if (inp) { await ctx.focus('[data-sf28b="d"]'); await ctx.type('[data-sf28b="d"]', 'zz-dirty-probe'); await ctx.sleep(400) }
  const bdB = await ctx.ev(BD)
  const beforeClick = await ctx.ev(AE)
  if (bdB) await ctx.click(bdB.x, bdB.y, { postMs: 700 })
  const bState = await ctx.ev(OVC)
  const bAE = await ctx.ev(AE)
  ctx.put('B_dirty_backdrop', { opened: bOpen, pt: bdB, beforeClick, stateAfter: bState, stillOpen: bState.state === 'open', aeAfter: bAE, isBody: Boolean(bAE && bAE.isBody) })

  // C) 焦点落 body 后按 Esc ⇒ 断言关闭（判据的键盘半）
  const t0 = Date.now()
  await ctx.key('Escape', { postMs: 800 })
  const cState = await ctx.ev(OVC)
  const cGone = await ctx.waitFor(`Boolean(!document.querySelector('.so-drawer-overlay'))`, 4000, 20)
  ctx.put('C_esc_on_body', { attempted: Boolean(bAE && bAE.isBody), closed: cState.state === 'closed' || !cState.mounted, stateAfter: cState, unmounted: cGone, msForEsc: Date.now() - t0, aeAfter: await ctx.ev(AE) })

  // D) 对照：脏态但焦点仍在面板内（不点遮罩）按 Esc ⇒ 同样关闭（说明兜底与包侧面板通道两条都在，Q-08 的静默丢弃两路都触发）
  const dOpen = await openForm()
  let dRes = null
  if (dOpen) {
    const i2 = await ctx.ev(`(() => { const V = ${V}; const p = document.querySelector('.so-drawer'); const i = [...p.querySelectorAll('input')].filter(V).find((x) => !x.disabled && x.type !== 'checkbox' && x.type !== 'radio'); if (!i) return null; i.setAttribute('data-sf28b','d2'); return { type: i.type } })()`)
    if (i2) { await ctx.focus('[data-sf28b="d2"]'); await ctx.type('[data-sf28b="d2"]', 'zz-keep'); await ctx.sleep(350) }
    const aeBefore = await ctx.ev(AE)
    await ctx.key('Escape', { postMs: 800 })
    dRes = { aeBefore, stateAfter: await ctx.ev(OVC) }
    await ctx.waitFor(`Boolean(!document.querySelector('.so-drawer-overlay'))`, 4000, 20)
  }
  ctx.put('D_dirty_inpanel_esc', { opened: dOpen, res: dRes })

  // 回工作台，避免临时档案停在设置面
  const back = await ctx.ev(`(() => { const V = ${V}; const e = [...document.querySelectorAll('.settings-back')].filter(V)[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  if (back) await ctx.click(back.x, back.y, { postMs: 700 })
  ctx.put('shot', await ctx.shot('r2-ac28b'))
  ctx.put('gen_after', digest())
}
module.exports = { run }
