/**
 * 1104 收口复验 · 探针 U-1（摘钉后）：三皮肤 × 双视口令牌现读
 * 背景：Q-09 已按用户裁定删除 nexus 档 `--so-focus-ring` 死钉（提交 8a2bb94）。
 *  - 皮肤切换走真实点击（.settings-theme-card，Electron sendInputEvent）；结束复位 ironcore；
 *  - 读数：document.documentElement 的 getComputedStyle().getPropertyValue('--so-*') 现读；
 *  - 代次自证：out/renderer/assets 的 md5/bytes/mtime 前后各一次。
 * 本件为摘钉后新件（新名），不覆盖旧 `1104-probe-skins-focus-ring.cjs` 与旧 `1104-read-skins-*.json`。
 */
const DIR = 'D:/code/github/soforge-harness/apps/desktop/out/renderer/assets'
const SKINS = ['ironcore', 'nexus', 'daylight']
const TOKS = [
  '--so-color-primary',
  '--so-color-primary-hover',
  '--so-color-primary-active',
  '--so-color-danger',
  '--so-color-warning',
  '--so-color-success',
  '--so-color-info',
  '--so-color-on-overlay',
  '--so-color-bg-page',
  '--so-shadow-card-hover',
  '--so-shadow-button',
  '--so-shadow-button-hover',
  '--so-focus-ring',
  '--so-color-focus',
  '--so-control-height',
  '--so-control-height-sm',
  '--so-control-height-lg',
  '--so-z-dropdown',
  '--so-z-modal',
  '--so-z-message',
]

async function run(ctx) {
  const fs = require('node:fs')
  const crypto = require('node:crypto')
  const digest = () =>
    fs
      .readdirSync(DIR)
      .filter((f) => /\.(css|js)$/.test(f))
      .map((f) => {
        const st = fs.statSync(`${DIR}/${f}`)
        return {
          f,
          bytes: st.size,
          md5: crypto.createHash('md5').update(fs.readFileSync(`${DIR}/${f}`)).digest('hex'),
          mtime: st.mtime.toISOString(),
        }
      })
  ctx.put('gen_before', digest())
  ctx.put(
    'viewport',
    await ctx.ev(`(() => {
      const w = window
      return {
        innerWidth: w.innerWidth,
        innerHeight: w.innerHeight,
        dpr: w.devicePixelRatio,
        outerWidth: w.outerWidth,
        outerHeight: w.outerHeight,
        vW: w.innerWidth,
        vH: w.innerHeight,
        reqW: w.outerWidth,
        reqH: w.outerHeight,
      }
    })()`),
  )

  let ready = false
  for (let i = 0; i < 50; i++) {
    if ((await ctx.ev(`document.querySelectorAll('textarea').length`)) > 0) {
      ready = true
      break
    }
    await ctx.sleep(400)
  }
  if (!ready) {
    ctx.err('textarea 未出现')
    return
  }
  const V = `(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 })`
  const b = await ctx.ev(`(() => { const V = ${V}; const x = [...document.querySelectorAll('button')].filter(V).find((y) => /设置|Settings/i.test((y.getAttribute('aria-label') || '') + ' ' + (y.textContent || ''))); if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } })()`)
  if (b) await ctx.click(b.x, b.y, { postMs: 800 })
  const items = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-nav-item')].filter(V).map((x) => { const r = x.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), txt: (x.textContent || '').trim().slice(0, 8) } }) })()`)
  for (const it of items) {
    await ctx.click(it.x, it.y, { postMs: 400 })
    const n = await ctx.ev(`(() => { const V = ${V}; return [...document.querySelectorAll('.settings-theme-card')].filter(V).length })()`)
    if (n > 0) break
  }

  // 行内令牌面（provider 是否真写 style="--so-*"；含 --so-focus-ring 是否仍被行内写入）
  ctx.put(
    'inline_tokens',
    await ctx.ev(`(() => {
      const de = document.documentElement
      const all = [...de.style]
      return {
        total: all.length,
        so: all.filter((p) => p.startsWith('--so-')).length,
        brand: all.filter((p) => p.startsWith('--brand-')).length,
        soSample: all.filter((p) => p.startsWith('--so-')).slice(0, 10),
        ringInline: de.style.getPropertyValue('--so-focus-ring').trim().slice(0, 120),
      }
    })()`),
  )

  const cardOf = (id) =>
    ctx.ev(`(() => { const V = ${V}; const b = [...document.querySelectorAll('.settings-theme-card')].filter(V).find((x) => { const p = x.querySelector('.settings-theme-preview'); return p && p.classList.contains('is-${id}') }); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), active: b.classList.contains('is-active'), checked: b.getAttribute('aria-checked') } })()`)

  const activeSkin = () =>
    ctx.ev(`(() => {
      const V = ${V}
      const a = [...document.querySelectorAll('.settings-theme-card')].filter(V).filter((x) => x.classList.contains('is-active'))
      if (!a.length) return null
      const p = a[0].querySelector('.settings-theme-preview')
      const cls = p ? [...p.classList] : []
      return {
        isClass: cls.find((c) => c.startsWith('is-') && c !== 'is-active') || null,
        previewCls: cls.join(' '),
        checked: a[0].getAttribute('aria-checked'),
      }
    })()`)

  const rows = []
  for (const s of SKINS) {
    const c = await cardOf(s)
    if (!c) {
      rows.push({ skin: s, error: '卡片不可见' })
      continue
    }
    await ctx.click(c.x, c.y, { postMs: 700 })
    const r = await ctx.ev(`(() => {
      const de = document.documentElement
      const cs = getComputedStyle(de)
      const tok = {}
      for (const n of ${JSON.stringify(TOKS)}) tok[n] = cs.getPropertyValue(n).trim()
      const inline = [...de.style].filter((p) => p.startsWith('--so-'))
      return {
        attrs: {
          soTheme: de.dataset.soTheme,
          style: de.getAttribute('data-theme-style'),
          mode: de.getAttribute('data-theme-mode'),
          uiTheme: de.getAttribute('data-ui-theme'),
        },
        tok,
        inlineSo: inline,
        inlineN: inline.length,
      }
    })()`)
    const act = await activeSkin()
    rows.push({ skin: s, card: c, activeAfterClick: act, ...r })
  }
  ctx.put('skins', rows)

  // 复位 ironcore
  const ic = await cardOf('ironcore')
  if (ic) await ctx.click(ic.x, ic.y, { postMs: 500 })
  ctx.put(
    'reset',
    await ctx.ev(`({
      t: document.documentElement.dataset.soTheme,
      s: document.documentElement.getAttribute('data-theme-style'),
      primary: getComputedStyle(document.documentElement).getPropertyValue('--so-color-primary').trim(),
    })`),
  )
  ctx.put('gen_after', digest())
}
module.exports = { run }
