/**
 * 1104 验收探针主进程（仓外，不进仓、不改仓内源码）。
 * 形制沿用 host/smoke-main.cjs：在应用外 require 真实主进程入口，挂 browser-window-created，
 * 用 webContents.executeJavaScript + sendInputEvent 做真 Chromium 读数与真输入事件。
 */
const { app } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const logPath = process.env.SOFORGE_PROBE_LOG
const outPath = process.env.SOFORGE_PROBE_OUT
const flowPath = process.env.SOFORGE_PROBE_FLOW
const startedAt = Date.now()
const hardMs = Number(process.env.SOFORGE_PROBE_QUIT_MS ?? '180000')
const targetW = Number(process.env.SOFORGE_PROBE_W || '0')
const targetH = Number(process.env.SOFORGE_PROBE_H || '0')

function log(line) {
  const text = `${new Date().toISOString()} +${Date.now() - startedAt}ms ${line}\n`
  if (logPath) {
    try {
      fs.appendFileSync(logPath, text)
    } catch {}
  }
  process.stdout.write(text)
}

const results = {
  meta: {
    startedAt: new Date(startedAt).toISOString(),
    flow: flowPath,
    argv: process.argv.slice(1).map((a) => (a.startsWith('--user-data-dir') ? '<tmp userdata>' : a)),
    appVersion: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    userData: (() => {
      try {
        return app.getPath('userData')
      } catch {
        return 'unknown'
      }
    })(),
  },
  steps: {},
  errors: [],
}

function flush(exitCode) {
  results.meta.finishedAt = new Date().toISOString()
  results.meta.durationMs = Date.now() - startedAt
  if (outPath) {
    try {
      fs.writeFileSync(outPath, JSON.stringify(results, null, 2))
      log(`[probe] wrote ${outPath}`)
    } catch (e) {
      log(`[probe] write failed ${String(e)}`)
    }
  }
  app.exit(exitCode)
}

let booted = false
app.on('browser-window-created', (_e, win) => {
  if (booted) return
  booted = true
  const wc = win.webContents
  wc.on('render-process-gone', (_ev, d) => {
    results.errors.push(`render-process-gone ${JSON.stringify(d)}`)
    log(`[probe] render-process-gone ${JSON.stringify(d)}`)
  })
  wc.on('did-fail-load', (_ev, code, desc, url) => {
    results.errors.push(`did-fail-load ${code} ${desc} ${url}`)
    log(`[probe] did-fail-load ${code} ${desc} ${url}`)
  })
  wc.on('console-message', (_ev, level, message) => {
    if (level >= 3) results.errors.push(`console.error ${message.slice(0, 300)}`)
  })
  wc.on('did-finish-load', () => {
    log('[probe] did-finish-load')
    void runProbe(win).catch((e) => {
      results.errors.push(`flow threw ${String(e && e.stack ? e.stack : e)}`)
      log(`[probe] flow threw ${String(e)}`)
      flush(1)
    })
  })
})

/** 求值并 JSON 往返（避免宿主侧拿到无法克隆的对象）；异常与超时都记进结果。 */
async function evl(wc, expr, timeoutMs = 10000) {
  const wrapped = `JSON.stringify((function(){ return (${expr}) })())`
  return Promise.race([
    wc.executeJavaScript(wrapped, true).then(
      (s) => (typeof s === 'string' ? JSON.parse(s) : { __nonString: String(s) }),
      (e) => ({ __err: String(e && e.message ? e.message : e) }),
    ),
    new Promise((r) => setTimeout(() => r({ __timeout: timeoutMs }), timeoutMs)),
  ])
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function runProbe(win) {
  const wc = win.webContents
  // 等渲染层挂载完成（#app 有子节点），最多 25s
  let ready = false
  for (let i = 0; i < 100; i++) {
    const r = await evl(wc, `document.querySelectorAll('#app *').length`, 4000)
    if (typeof r === 'number' && r > 20) {
      ready = true
      results.steps.mount = { nodes: r, polls: i + 1 }
      break
    }
    await sleep(250)
  }
  if (!ready) {
    results.errors.push('renderer never mounted (#app child count stayed low)')
    flush(1)
    return
  }

  if (targetW && targetH) {
    win.setContentSize(targetW, targetH)
    await sleep(400)
  }

  const ctx = makeCtx(win, wc)
  const flow = require(flowPath)
  await flow.run(ctx)
  results.meta.killedByHardBound = false
  flush(0)
}

function makeCtx(win, wc) {
  const ev = (expr, ms) => evl(wc, expr, ms)
  const ctx = {
    log,
    results,
    win,
    wc,
    ev,
    sleep,
    put: (name, value) => {
      results.steps[name] = value
      log(`[probe] step ${name} recorded`)
    },
    err: (m) => results.errors.push(String(m)),
    async waitFor(expr, ms = 8000, step = 100) {
      const t0 = Date.now()
      for (;;) {
        const v = await ev(expr, 4000)
        if (v && v.__err === undefined && v.__timeout === undefined && v === true) return true
        if (Date.now() - t0 > ms) return false
        await sleep(step)
      }
    },
    async click(x, y, opts = {}) {
      wc.sendInputEvent({ type: 'mouseMove', x: Math.round(x), y: Math.round(y) })
      await sleep(opts.preMs ?? 30)
      wc.sendInputEvent({
        type: 'mouseDown',
        x: Math.round(x),
        y: Math.round(y),
        button: 'left',
        clickCount: 1,
      })
      await sleep(opts.holdMs ?? 40)
      wc.sendInputEvent({
        type: 'mouseUp',
        x: Math.round(x),
        y: Math.round(y),
        button: 'left',
        clickCount: 1,
      })
      await sleep(opts.postMs ?? 120)
    },
    async clickSel(sel, opts = {}) {
      const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height,vis:!!e.offsetParent||getComputedStyle(e).display!=='none'}})()`)
      if (!r || r.__err || r.x === undefined) return { ok: false, reason: 'no-rect', sel, r }
      await ctx.click(r.x, r.y, opts)
      return { ok: true, sel, rect: r }
    },
    /** React 受控输入：走原型 setter + input 事件，绕过 __reactFiber 直写不触发更新 */
    async type(sel, text) {
      return ev(`(() => {
        const el = document.querySelector(${JSON.stringify(sel)})
        if (!el) return { ok: false, reason: 'no-el' }
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
        const d = Object.getOwnPropertyDescriptor(proto, 'value')
        if (!d || !d.set) return { ok: false, reason: 'no-value-setter', tag: el.tagName }
        d.set.call(el, ${JSON.stringify(text)})
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return { ok: true, back: el.value, tag: el.tagName }
      })()`)
    },
    async focus(sel) {
      return ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; e.focus(); return document.activeElement === e })()`)
    },
    async key(kCode, opts = {}) {
      wc.sendInputEvent({ type: 'keyDown', keyCode: kCode })
      await sleep(opts.holdMs ?? 30)
      wc.sendInputEvent({ type: 'keyUp', keyCode: kCode })
      await sleep(opts.postMs ?? 120)
    },
    async shot(name) {
      try {
        const img = await wc.capturePage()
        const p = path.join(path.dirname(outPath), `${name}.png`)
        fs.writeFileSync(p, img.toPNG())
        return p
      } catch (e) {
        results.errors.push(`shot ${name} failed ${String(e)}`)
        return null
      }
    },
    async size(w, h) {
      win.setContentSize(w, h)
      await sleep(500)
      return ev(`({innerWidth:window.innerWidth,innerHeight:window.innerHeight,dpr:window.devicePixelRatio,zoom:window.devicePixelRatio,uiZoom:getComputedStyle(document.documentElement).getPropertyValue('--ui-zoom')})`)
    },
  }
  return ctx
}

const entry = process.env.SOFORGE_APP_ENTRY
if (!entry) {
  log('[probe] missing SOFORGE_APP_ENTRY')
  app.exit(2)
} else {
  log(`[probe] require ${entry}`)
  if (!fs.existsSync(flowPath)) {
    log(`[probe] missing flow ${flowPath}`)
    app.exit(2)
  }
  require(entry)
  setTimeout(() => {
    log(`[probe] HARD BOUND ${hardMs}ms reached, flushing`)
    results.meta.killedByHardBound = true
    results.errors.push(`hard bound ${hardMs}ms reached before flow completed`)
    flush(3)
  }, hardMs)
}
