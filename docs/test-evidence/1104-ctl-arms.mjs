/**
 * 1104 第二轮 · 对照臂（不改仓内文件：全部在 tmp 里对「注前副本 / 注后文本 / 合成残留」跑新旧两版谓词）
 * 目的：
 *  A. 证明 AC-11 的注入不是恒真/无操作注入 —— 旧版谓词（a4ab55b 的 patchRules 形制）与新版在同一注入下**都为红**；
 *  B. 证明 bc501d9 的谓词域修复没有把锁修钝 —— 正文真残留时新谓词仍红（下限），且旧谓词在干净表上假红（这就是它被修的原因）；
 *  C. 复算 modal ① 的扫描根加宽与下限锁是否 live（旧根 vs 新根的文件数/站点数）。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const HERE = import.meta.dirname
const ROOT = resolve(HERE, '../..')
const SRC = join(ROOT, 'apps/desktop/src/renderer/src')
const OUT = {}

const clean = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/styles/soforge-patch.css'), 'utf8')
const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '')
const rules = (t) => [...strip(t).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: (m[1] ?? '').replace(/\s+/g, ' ').trim(), body: (m[2] ?? '').trim() }))
const ED = [
  [".so-drawer-overlay[data-state='closed'] {\n  pointer-events: auto;", ".so-drawer-overlay[data-state='closed'] {\n  /*INJ-AC11 pointer-events: auto;*/"],
  [".so-drawer-overlay[data-state='closed'] > .so-drawer {\n  pointer-events: none;", ".so-drawer-overlay[data-state='closed'] > .so-drawer {\n  /*INJ-AC11 pointer-events: none;*/"],
  [".sf-modal-hit-safe[data-state='closed'] {\n  pointer-events: auto;", ".sf-modal-hit-safe[data-state='closed'] {\n  /*INJ-AC11 pointer-events: auto;*/"],
  [".sf-modal-hit-safe[data-state='closed'] > .so-modal {\n  pointer-events: none;", ".sf-modal-hit-safe[data-state='closed'] > .so-modal {\n  /*INJ-AC11 pointer-events: none;*/"],
]
const injected = ED.reduce((acc, [a, b]) => acc.replace(a, b), clean)
OUT.A_inject = { bytes_clean: clean.length, bytes_injected: injected.length, anchorHits: ED.map(([a]) => clean.split(a).length - 1) }

// A. pointer-events 文本锁（新旧同形制：都跑在剔注正文上）
const peLock = (t, sel, re) => { const r = rules(t).find((x) => x.selector === sel); return r ? re.test(r.body) : false }
const CASES = [[".so-drawer-overlay[data-state='closed'] > .so-drawer", /pointer-events:\s*none/], [".so-drawer-overlay[data-state='closed']", /pointer-events:\s*auto/], [".sf-modal-hit-safe[data-state='closed'] > .so-modal", /pointer-events:\s*none/], [".sf-modal-hit-safe[data-state='closed']", /pointer-events:\s*auto/]]
OUT.A_peLock = CASES.map(([s, re]) => ({ sel: s, clean: peLock(clean, s, re), injected: peLock(injected, s, re) }))

// B. 旧包类名锁：旧谓词（原文） vs 新谓词（剔注），三种现场
const UI = /(?<![\w-])ui-[A-Za-z0-9_-]+/
const residue = clean.replace(".so-drawer-overlay[data-state='closed'] > .so-drawer {", ".ui-drawer-overlay[data-state='closed'] > .ui-drawer {\n  pointer-events: none;\n}\n\n.so-drawer-overlay[data-state='closed'] > .so-drawer {")
OUT.B_uiLock = {
  old_raw_on_clean: UI.test(clean),
  new_stripped_on_clean: UI.test(strip(clean)),
  new_stripped_on_body_residue: UI.test(strip(residue)),
  old_raw_on_body_residue: UI.test(residue),
  rawHits_clean: (clean.match(UI) || []).slice(0, 4),
  strippedHits_clean: (strip(clean).match(UI) || []).slice(0, 4),
}
OUT.B_injectUi = { old_raw_on_injected: UI.test(injected), new_stripped_on_injected: UI.test(strip(injected)) }

// C. modal ① 扫描根
const tsx = (d, acc = []) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) tsx(p, acc); else if (/\.(ts|tsx)$/.test(e.name)) acc.push(p) } return acc }
const sites = (root) => tsx(root).map((f) => { const s = readFileSync(f, 'utf8'); return { tags: (s.match(/<SoModal\b/g) || []).length, hooked: (s.match(/classNames=\{\{[^}]*overlay\s*:/gs) || []).length } }).filter((x) => x.tags)
const oldRoot = join(SRC, 'components'), newRoot = SRC
OUT.C_scanRoot = { files_old: tsx(oldRoot).length, files_new: tsx(newRoot).length, sites_old: sites(oldRoot).reduce((a, x) => a + x.tags, 0), sites_new: sites(newRoot).reduce((a, x) => a + x.tags, 0), hooked_new: sites(newRoot).reduce((a, x) => a + x.hooked, 0), lowerBoundLive: tsx(newRoot).length > tsx(oldRoot).length }

// D. AC-16 的读盘面：目标集是否含包路径（HEAD 现读，非注后）
const fmg = readFileSync(join(ROOT, 'apps/desktop/tests/renderer/free-mode-gate.test.ts'), 'utf8')
const targets = [...new Set([...fmg.matchAll(/readFileSync\(\s*([^,)]+)/g)].map((m) => m[1].trim()))]
OUT.D_ac16 = { readTargets: targets, pkgHits: (fmg.match(/react-ui|node_modules|soforge-design\/dist/g) || []).length, pkgHitLines: fmg.split(/\r?\n/).map((l, i) => [i + 1, l]).filter(([, l]) => /react-ui|node_modules|soforge-design\/dist/.test(l)).map(([i, l]) => i + ':' + l.trim().slice(0, 90)) }
console.log(JSON.stringify(OUT, null, 1))
