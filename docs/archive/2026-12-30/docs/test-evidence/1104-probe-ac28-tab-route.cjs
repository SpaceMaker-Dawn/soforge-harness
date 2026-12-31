/**
 * 1104 第二轮 · 探针 R2-8：AC-28 重写判据的「键盘通道可用性那半」在新代次上的原样复现
 * 判据（3dfc76c 现读）：真浏览器打开**表单抽屉** → 点一次面板内非输入元素 → Tab 到 body（读 document.activeElement === document.body）→ 按 Esc → 断言抽屉关闭。
 * 靶面是 SettingsModelPanel 的 SoDrawer（全仓唯一带条件化 closeOnBackdrop 的浮层，:615），不是「高级」抽屉：
 *   R2-5/legs2 已读到「高级」抽屉与登录弹窗在焦点落 body 时 Esc 不开（那两面没有 app 文档级兜底），属另一族事实，另记残留项。
 * 步骤：设置 → 逐个 .settings-nav-item 找到「模型设置」→ 点面板内的新增/添加按钮开表单抽屉 → 面板内点一枚非输入元素 →
 *   Tab ≤14 次直到 activeElement 是 body（每步记 activeElement，防「Tab 出面板但停在别处」的假达成）→ Esc → 读 data-state 与挂载。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const NONINPUT = 'BUTTON, [role=button], .so-select__trigger, .so-tabs__tab, a[href]'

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

  // 1) 进设置
  const entry = await ctx.ev(`(() => { const V = ${V}; const EN = /设置|設定|Settings|설정|Einstellungen/i; const x = [...document.querySelectorAll('button')].filter(V).find((y) => EN.test((y.getAttribute('aria-label') || '') + ' ' + (y.textContent || ''))); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  if (entry) await ctx.click(entry.x, entry.y, { postMs: 900 })
  ctx.put('settings_open', { entry: Boolean(entry), nav: await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).length })()`) })

  // 2) 找到「模型设置」面板
  const navs = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).map((x) => { const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 12) } }) })()`)
  let model = null
  for (const n of navs) { await ctx.click(n.x, n.y, { postMs: 550 }); const k = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('button')].filter(V).filter((b) => /添加模型|新增模型|Add model|新建连接|添加连接|添加服务商/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || ''))).length })()`); if (k) { model = { txt: n.txt, k }; break } }
  ctx.put('model_panel', model)
  if (!model) { ctx.err('未找到模型设置面板或其新增按钮'); ctx.put('nav_texts', navs.map((x) => x.txt)); ctx.put('shot', await ctx.shot('r2-ac28-miss')); ctx.put('gen_after', digest()); return }

  // 3) 开表单抽屉
  const btn = await ctx.ev(`(() => { const V = ${V}; const x = [...document.querySelectorAll('button')].filter(V).find((b) => /添加模型|新增模型|Add model|新建连接|添加连接|添加服务商/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.textContent || ''))); if (!x) return null; x.setAttribute('data-sf28','add'); const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), label: (x.textContent || x.getAttribute('aria-label') || '').trim().slice(0, 18) } })()`)
  await ctx.click(btn.x, btn.y, { postMs: 900 })
  const opened = await ctx.waitFor(`Boolean(document.querySelector('.so-drawer-overlay[data-state="open"]'))`, 6000)
  ctx.put('form_open', { btn: btn && btn.label, opened, state: await ctx.ev(OVC) })
  if (!opened) { ctx.err('表单抽屉未开'); ctx.put('shot', await ctx.shot('r2-ac28-noform')); ctx.put('gen_after', digest()); return }

  // 4) 点一次面板内非输入元素（判据指定的动作）
  const ni = await ctx.ev(`(() => { const V = ${V}; const p = document.querySelector('.so-drawer'); const x = [...p.querySelectorAll(${JSON.stringify(NONINPUT)})].filter(V).find((e) => !e.querySelector('input,textarea') && !/关闭|Close/i.test(e.getAttribute('aria-label') || '')); if (!x) return null; x.setAttribute('data-sf28','ni'); const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), cls: String(x.className || '').slice(0, 40), txt: (x.textContent || '').trim().slice(0, 14) } })()`)
  if (ni) await ctx.click(ni.x, ni.y, { postMs: 500 })
  ctx.put('noninput', ni)

  // 5) Tab 到 body（每步记 activeElement，最多 14 次）
  const tabs = []
  let atBody = false
  for (let i = 0; i < 14; i++) {
    await ctx.key('Tab', { postMs: 180 })
    const a = await ctx.ev(AE)
    tabs.push({ i, ae: a && a.el, isBody: Boolean(a && a.isBody), inPanel: a && a.inPanel })
    if (a && a.isBody) { atBody = true; break }
  }
  ctx.put('tab_walk', { atBody, steps: tabs.length, trace: tabs })
  ctx.put('before_esc', { ae: await ctx.ev(AE), state: await ctx.ev(OVC) })

  // 6) Esc
  await ctx.key('Escape', { postMs: 700 })
  const after = await ctx.ev(OVC)
  const unmounted = await ctx.waitFor(`Boolean(!document.querySelector('.so-drawer-overlay'))`, 4000, 20)
  ctx.put('esc_result', { atBody, closed: after.state === 'closed' || !after.mounted, state: after, unmounted })

  // 7) 对照：焦点在面板内时 Esc（既有腿，确认兜底不是唯一通道）
  const reopen = await ctx.clickSel('[data-sf28="add"]', { postMs: 900 })
  const op2 = await ctx.waitFor(`Boolean(document.querySelector('.so-drawer-overlay[data-state="open"]'))`, 6000)
  let inpanel = null
  if (op2) {
    await ctx.focus('.so-drawer input, .so-drawer textarea, .so-drawer button')
    await ctx.key('Escape', { postMs: 700 })
    inpanel = { ae: await ctx.ev(AE), state: await ctx.ev(OVC) }
    await ctx.waitFor(`Boolean(!document.querySelector('.so-drawer-overlay'))`, 4000, 20)
  }
  ctx.put('control_inpanel', { reopen: Boolean(reopen), op2, inpanel })
  ctx.put('shot', await ctx.shot('r2-ac28'))
  ctx.put('gen_after', digest())
}
module.exports = { run }
