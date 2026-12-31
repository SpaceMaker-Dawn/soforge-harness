/**
 * 1104 收口 · 修订轮定向复验（只验受影响面）· 新件，不覆写任何旧取证。
 * 产出 docs/test-evidence/1104-closure-fix-recheck.json：
 *   时间戳 / HEAD / git diff --stat / 受影响面门禁 RC 与读数 /
 *   修订项逐项核对 / 残留 grep / 不可变面复核 / 结论。
 */
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')
const crypto = require('node:crypto')

const ROOT = path.resolve(__dirname, '..', '..')
const OUT = path.join(__dirname, '1104-closure-fix-recheck.json')
const SELF_NAMES = new Set(['1104-closure-fix-recheck.cjs', '1104-closure-fix-recheck.json'])

const D = 'docs/02-需求/1104-UI框架全面适配为soforge-design/1104-UI框架全面适配为soforge-design-'
const F = {
  jd: D + '前端对接文档.md',
  ss: D + '实施方案.md',
  pg: D + '方案评估.md',
  ys: D + '方案验收.md',
  xq: D + '需求清单.md',
  news: 'docs/news/03-项目全新规划与需求版本迭代.md',
}
const DOCS6 = [F.jd, F.ss, F.pg, F.ys, F.xq, F.news]
const UNPIN5 = [
  '1104-probe-post-unpin-skins.cjs',
  '1104-read-post-unpin-skins-1320.json',
  '1104-read-post-unpin-skins-1024.json',
  '1104-static-ac07-post-unpin.cjs',
  '1104-static-ac07-post-unpin.json',
]
const CLOSURE5 = [
  '1104-closure-gate-rc.tsv',
  '1104-closure-gate-detail.json',
  '1104-closure-gate-run.cjs',
  '1104-closure-doc-verify.cjs',
  '1104-closure-doc-verify.json',
]
const OLD_MD5 = {
  'docs/test-evidence/1104-gate-rc.tsv': 'cbaf0fc38206c4422e0a41600ef9e4db',
  'docs/test-evidence/1104-gate-artifacts.json': '5a47c9248f1ddfad7ffae0e903cf7e74',
  'docs/test-evidence/1104-acceptance-report.md': 'cf6873db4541bf7724f67634b01648bc',
  'docs/test-evidence/1104-probe-post-unpin-skins.cjs': 'c8f24f5451d6478abc5f22957f371785',
  'docs/test-evidence/1104-read-post-unpin-skins-1320.json': '9877b8167ec482d1302af3320c043418',
  'docs/test-evidence/1104-read-post-unpin-skins-1024.json': 'e946c11887b4e88c83c395834ce85a26',
  'docs/test-evidence/1104-static-ac07-post-unpin.cjs': '332d7c94f1692f1750f70ec8f034d4ab',
  'docs/test-evidence/1104-static-ac07-post-unpin.json': '5a4581ca7df3f61f6f4427edbd70500d',
  'docs/test-evidence/1104-closure-gate-rc.tsv': '36af682b0281c9ea818b182ae4dc1399',
  'docs/test-evidence/1104-closure-gate-detail.json': '2592ebfb2c344d8be5efacd006f9e02e',
  'docs/test-evidence/1104-closure-gate-run.cjs': '1f522ee49bc64696b4af27ae47046b44',
  'docs/test-evidence/1104-closure-doc-verify.cjs': '12c4a3eeaba1c99c256823b89d597a7a',
  'docs/test-evidence/1104-closure-doc-verify.json': 'b4ad7b04393dcf0c85c6033dc8fb9696',
}

function decode(buf) {
  if (!buf) return ''
  if (typeof buf === 'string') return buf
  const s = new TextDecoder('utf-8', { fatal: false }).decode(buf)
  const bad = (s.match(/\uFFFD/g) || []).length
  if (bad > 3) {
    try { return new TextDecoder('gbk', { fatal: false }).decode(buf) } catch {}
  }
  return s
}
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '')

function run(cmd, args, opts = {}) {
  const t0 = Date.now()
  const startedAt = new Date().toISOString()
  const res = cp.spawnSync(cmd, args, {
    cwd: ROOT,
    shell: !!opts.shell,
    encoding: 'buffer',
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  })
  const endedAt = new Date().toISOString()
  const out = stripAnsi(decode(res.stdout) + (res.stderr && res.stderr.length ? '\n' + decode(res.stderr) : ''))
  const lines = out.split(/\r?\n/).map((x) => x.trimEnd()).filter((x) => x.trim().length > 0)
  return {
    rc: typeof res.status === 'number' ? res.status : -1,
    durationMs: Date.now() - t0,
    startedAt,
    endedAt,
    out,
    lines,
  }
}

function git(args) {
  const r = run('git', ['-c', 'core.quotepath=false', ...args])
  // 过滤 git 写进 stderr 的 LF/CRLF 提示行（不是命令输出）
  const lines = r.lines.filter((l) => !/^warning: /i.test(l))
  return { rc: r.rc, out: r.out, lines }
}

const textCache = new Map()
function textOf(rel) {
  if (!textCache.has(rel)) textCache.set(rel, fs.readFileSync(path.join(ROOT, rel), 'utf8'))
  return textCache.get(rel)
}
function linesOf(rel) {
  return textOf(rel).split(/\r?\n/)
}
function findLine(rel, sub) {
  const ls = linesOf(rel)
  for (let i = 0; i < ls.length; i++) {
    if (ls[i].includes(sub)) return { line: i + 1, text: ls[i] }
  }
  return null
}
function findLines(rel, sub) {
  const ls = linesOf(rel)
  const out = []
  for (let i = 0; i < ls.length; i++) if (ls[i].includes(sub)) out.push({ line: i + 1, text: ls[i] })
  return out
}
function findPrefixLine(rel, prefix) {
  const ls = linesOf(rel)
  for (let i = 0; i < ls.length; i++) {
    if (ls[i].startsWith(prefix)) return { line: i + 1, text: ls[i] }
  }
  return null
}
function countOccurrences(rel, sub) {
  return textOf(rel).split(sub).length - 1
}
function md5(rel) {
  return crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex')
}
function excerpt(s, n = 220) {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}

const checks = []
function chk(id, ok, evidence) {
  checks.push({ id, ok: !!ok, evidence })
}

// ---------- 0. 快照（HEAD / status / diff） ----------
const at = new Date().toISOString()
const head = git(['rev-parse', 'HEAD']).lines[0] || ''
const headShort = git(['rev-parse', '--short', 'HEAD']).lines[0] || ''
const statusLinesRaw = git(['status', '--porcelain']).lines
const statusOthers = statusLinesRaw.filter((l) => !SELF_NAMES.has(path.basename(l.slice(3).replace(/^"|"$/g, ''))))
const statusM = statusOthers.filter((l) => l.startsWith(' M ') || l.startsWith('M  '))
const statusQ = statusOthers.filter((l) => l.startsWith('?? '))
const untrackedNames = statusQ.map((l) => path.basename(l.slice(3).replace(/^"|"$/g, '')))
const diffNameOnly = git(['diff', '--name-only']).lines
const diffStatLine = (git(['diff', '--stat']).lines.slice(-1)[0] || '').trim()
const protectedDiff = git([
  'diff', '--name-only', '--',
  'AGENTS.md', 'docs/CONTRACTS.md', 'docs/README.md', 'docs/REQUIREMENTS.md',
  'gates/mcp-tools.snapshot.json', 'apps', 'packages', 'host', 'core', 'scripts',
]).lines

// ---------- 1. 受影响面门禁 ----------
const gates = []
function recordGate(id, r, extra = {}) {
  const tail = r.lines.slice(-2).map((x) => x.replace(/\s+/g, ' ').trim()).join(' | ')
  gates.push({
    id,
    rc: r.rc,
    endedAt: r.endedAt,
    durationMs: r.durationMs,
    tail: tail.length > 600 ? tail.slice(0, 600) + '…' : tail,
    ...extra,
  })
}
{
  const r = run(process.execPath, ['scripts/check-five-piece.mjs'])
  const m = r.out.match(/(\d+)\s*个需求目录\s*×\s*(\d+)\s*份文档/)
  recordGate('check-five-piece', r, { observed: m ? { dirs: +m[1], filesPerDir: +m[2] } : null })
}
{
  const r = run(process.execPath, ['scripts/check-doc-refs.mjs'])
  const g = (re) => { const m = r.out.match(re); return m ? +m[1] : null }
  recordGate('check-doc-refs', r, {
    observed: {
      docs: g(/(\d+)\s*份文档/),
      strong: g(/强断言\s*(\d+)\s*条/),
      weak: g(/弱断言\s*(\d+)\s*条/),
      deadPaths: g(/死路径\s*(\d+)\s*条/),
      shortAnchors: g(/简写锚\s*(\d+)\s*条/),
    },
  })
}
{
  const r = run(process.execPath, ['scripts/check-news-copy.mjs'])
  const g = (re) => { const m = r.out.match(re); return m ? +m[1] : null }
  recordGate('check-news-copy', r, {
    observed: {
      scannedDocs: g(/扫描\s*(\d+)\s*份文档/),
      hits: g(/命中\s*(\d+)/),
      failed: g(/判失败\s*(\d+)/),
    },
  })
}
{
  const r = run(process.execPath, ['scripts/check-package-boundaries.mjs'])
  recordGate('check-package-boundaries', r, { observed: { passed: r.out.includes('包边界检查通过') } })
}
{
  const r = run(process.execPath, ['scripts/check-ai-constraints.mjs'])
  recordGate('check-ai-constraints', r, { observed: { passed: r.out.includes('检查通过') } })
}
{
  const r = run(process.execPath, ['scripts/check-agent-keywords.mjs'])
  const m = r.out.match(/C-09b\s*词条槽\s*(\d+)/)
  recordGate('check-agent-keywords', r, { observed: { passed: r.out.includes('词表门禁通过'), slots: m ? +m[1] : null } })
}
{
  const r = run('npm', ['run', 'check:docs'], { shell: true })
  recordGate('npm-run-check-docs', r)
}
{
  const r = run('git', ['-c', 'core.quotepath=false', 'diff', '--check', '--', 'docs'])
  const warnCrlf = r.lines.filter((l) => l.includes('LF will be replaced')).length
  const wsErr = r.lines.filter((l) => /trailing whitespace|whitespace error|space before tab/i.test(l))
  recordGate('git-diff-check-docs', r, { observed: { crlfWarnings: warnCrlf, whitespaceErrors: wsErr.length } })
}

// md 总数
function walkMd(dirAbs, relBase) {
  let n = 0
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const abs = path.join(dirAbs, e.name)
    if (e.isDirectory()) n += walkMd(abs, relBase + '/' + e.name)
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) n++
  }
  return n
}
const mdCount = walkMd(path.join(ROOT, 'docs'), 'docs')

// ---------- 2. 修订项逐项核对 ----------
// 方案评估
{
  const l = findLine(F.pg, '| 可逆性 |')
  chk('pg.reversibility-note', !!l && l.text.includes('收口注（2026-12-15）') && l.text.includes('git revert') && l.text.includes('8a2bb94'), l ? `L${l.line}: ${excerpt(l.text, 160)}` : 'not found')
}
{
  const l = findLine(F.pg, '是本批验收面上最实的未决项')
  chk('pg.s2.2-realhalf-note', !!l && l.text.includes('收口注（2026-12-15）') && l.text.includes('AC-12 已通过') && l.text.includes('客观不可执行腿'), l ? `L${l.line}: ${excerpt(l.text.slice(l.text.indexOf('收口注')), 200)}` : 'not found')
}
{
  const l = findLine(F.pg, '且真机半未执行')
  chk('pg.s2.3-realhalf-note', !!l && l.text.includes('收口注（2026-12-15）') && l.text.includes('真机皮肤读数已由独立验收取到'), l ? `L${l.line}: ${excerpt(l.text.slice(l.text.indexOf('收口注')), 200)}` : 'not found')
}
{
  const l = findPrefixLine(F.pg, '| G7 |')
  const ok = !!l && l.text.includes('收口轮定稿') && l.text.includes('1104-read-ac28-tab.json') && l.text.includes('14 步') && l.text.includes('1104-read-ac28-backdrop.json') && l.text.includes('AC-21') && !l.text.includes('真机键盘走查（未执行）')
  chk('pg.g7-walk-record', ok, l ? `L${l.line}: ${excerpt(l.text.slice(l.text.indexOf('收口轮定稿')), 260)}` : 'not found')
}
{
  const h = findPrefixLine(F.pg, '### 6.4')
  const l = findLine(F.pg, '接受理由与 G3／G7 真机走查记录引用')
  chk('pg.s6.4-heading-G3-G7', !!h && !!l, { headingLine: h ? h.line : null, subLine: l ? l.line : null, sub: l ? excerpt(l.text, 120) : 'not found' })
}
{
  const l = findLine(F.pg, '- **G7**')
  chk('pg.s6.4-g7-bullet', !!l && l.text.includes('1104-read-ac28-tab.json') && l.text.includes('1104-read-ac28-backdrop.json'), l ? `L${l.line}: ${excerpt(l.text, 220)}` : 'not found')
}
{
  const l = findLine(F.pg, '- **G3**')
  chk('pg.s6.4-g3-bullet', !!l && l.text.includes('1104-read-legs5.json') && l.text.includes('1104-read-ac28-backdrop.json'), l ? `L${l.line}: ${excerpt(l.text, 200)}` : 'not found')
}
{
  const l = findLine(F.pg, '除本次收口轮修改的 6 份文档')
  const namesOk = !!l && UNPIN5.concat(CLOSURE5).every((n) => l.text.includes(n))
  const limitOk = !!l && l.text.includes('待入库') && l.text.includes('1104 五件套与 `docs/news/03-项目全新规划与需求版本迭代.md`') && l.text.includes('与未入库取证文件外，1104 代码／测试侧无未提交改动')
  chk('pg.s6.3-3-limit-and-lists', limitOk && namesOk, l ? `L${l.line}: namesOk=${namesOk} limitOk=${limitOk}` : 'not found')
}
{
  const l = findLine(F.pg, '与本文 §6.1')
  chk('pg.s6.4-crossref', !!l && l.text.includes('口径见实施方案 §2.3'), l ? `L${l.line}: ${excerpt(l.text, 160)}` : 'not found')
}

// 方案验收
{
  const b = findLine(F.ys, '- **`AC-20`（提交拆分与净减说明）**')
  const hit = findLines(F.ys, '方案评估 §6.1（口径见实施方案 §2.3）').map((x) => x.line)
  chk('ys.s6.3-crossref', !!b && b.text.includes('方案评估 §6.1（口径见实施方案 §2.3）') && hit.length >= 2, b ? { line: b.line, hitLines: hit } : 'not found')
}
{
  const l = findPrefixLine(F.ys, '| AC-25 |')
  const ok = !!l && !l.text.includes('实施方案 §6.1') && l.text.includes('按方案评估 §6.1') && l.text.includes('方案评估 §6.1（口径见实施方案 §2.3）')
  chk('ys.ac25-crossrefs', ok, l ? `L${l.line}: ${excerpt(l.text.slice(0, 200), 200)}` : 'not found')
}
{
  const rows = findLines(F.ys, '| AC-21 |').filter((x) => x.text.startsWith('| AC-21 |'))
  const bullet = findLine(F.ys, '- **`AC-21`**')
  const ok = rows.length >= 2 && rows.every((r) => r.text.includes('G3／G7')) && !!bullet && bullet.text.includes('G3／G7')
  chk('ys.g3-g7-unified', ok, { rows: rows.map((r) => ({ line: r.line, has: r.text.includes('G3／G7') })), bulletLine: bullet ? bullet.line : null })
}
{
  const h = findPrefixLine(F.ys, '### 6.5')
  const tail = h ? linesOf(F.ys).slice(h.line - 1).join('\n') : ''
  const namesOk = UNPIN5.concat(CLOSURE5).every((n) => tail.includes(n))
  const ok = !!h && h.text.includes('两组各 5 件') && tail.includes('unpin 复验组（5 件）') && tail.includes('独立验收组（5 件）') && namesOk && tail.includes('13/13 RC=0') && tail.includes('144 files／1324 passed＋1 skipped') && tail.includes('时点读数')
  chk('ys.s6.5-two-groups', ok, h ? { line: h.line, namesOk } : 'not found')
}
{
  const l = findPrefixLine(F.ys, '| 结论 |')
  chk('ys.s1.2e-conclusion-ref', !!l && l.text.includes('见 §6.5'), l ? `L${l.line}: ${excerpt(l.text.slice(-90), 120)}` : 'not found')
}

// 实施方案
{
  const l = findLine(F.ss, '残余（未收口')
  chk('ss.i05-stage-and-note', !!l && l.text.includes('（未收口，第二轮时点）') && l.text.includes('收口注（2026-12-15）'), l ? `L${l.line}: ${excerpt(l.text.slice(0, 80), 90)} … ${excerpt(l.text.slice(l.text.indexOf('收口注')), 120)}` : 'not found')
}
{
  const l = findPrefixLine(F.ss, '| I-28 |')
  chk('ss.i28-final-state', !!l && l.text.includes('真机半（第四轮时点现读）') && l.text.includes('收口轮终态：仍属未执行登记（见方案验收 §3）'), l ? `L${l.line}: ${excerpt(l.text.slice(l.text.indexOf('**真机半')), 200)}` : 'not found')
}
{
  const a = findPrefixLine(F.ss, '| I-18 |')
  const b = findPrefixLine(F.ss, '| I-31 |')
  const oa = !!a && a.text.includes('第四轮记为未执行') && a.text.includes('收口轮终态') && a.text.includes('`AC-10` 通过')
  const ob = !!b && b.text.includes('第四轮记为未执行') && b.text.includes('收口轮终态') && b.text.includes('`AC-27` 通过')
  chk('ss.i18-i31-final-state', oa && ob, { i18: oa ? `L${a.line}` : null, i31: ob ? `L${b.line}` : null })
}
{
  const l = findPrefixLine(F.ss, '| P5 |')
  const n = l ? l.text.split('方案评估 §6.1').length - 1 : 0
  const bad = findLines(F.ss, '实施方案 §6.1').length
  const ok = !!l && n >= 2 && l.text.includes('口径见 §2.3') && !l.text.includes('实施方案 §6.1') && bad === 0
  chk('ss.p5-crossrefs', ok, l ? { line: l.line, countInP5: n, hasCaliber: l.text.includes('口径见 §2.3'), badCount: bad } : 'not found')
}

// news/03
{
  const claims = findLines(F.news, '本次收口轮修改').filter((x) => /无未提交改动|无其他未提交改动/.test(x.text))
  const allQualified = claims.every((x) => x.text.includes('待入库') && x.text.includes('1104 代码／测试侧无'))
  const unqual = findLines(F.news, '1104 侧无未提交改动').length
  chk('news.worktree-limit-rewrites', claims.length >= 5 && allQualified && unqual === 0, { claimLines: claims.map((x) => x.line), allQualified, unqualifiedRaw: unqual })
}
{
  const t = textOf(F.news)
  const ok = t.includes('已随 `34b3165` 入库') && t.includes('`git ls-files` 现读 5') && t.includes('a68d286') && t.includes('a5365bf') && t.includes('81122dc') && t.includes('34b3165')
  chk('news.1106-facts', ok, { has34b: t.includes('34b3165'), hasLsFiles5: t.includes('`git ls-files` 现读 5') })
}
{
  const l = findLine(F.news, '1104 收口轮复跑（2026-12-15）')
  chk('news.s10.4-rerun-row', !!l, l ? `L${l.line}` : 'not found')
}

// ---------- 3. 事实句复核（盘面） ----------
{
  const tab = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/test-evidence/1104-read-ac28-tab.json'), 'utf8'))
  const tw = tab.steps && tab.steps.tab_walk
  const ok = !!tw && tw.steps === 14 && tw.atBody === false && Array.isArray(tw.trace) && tw.trace.length === 14
  chk('fact.ac28-tab-14steps', ok, { steps: tw && tw.steps, traceLen: tw && tw.trace && tw.trace.length, atBody: tw && tw.atBody })
}
{
  const bd = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/test-evidence/1104-read-ac28-backdrop.json'), 'utf8'))
  const s = bd.steps || {}
  const docEsc = !!(s.C_esc_on_body && s.C_esc_on_body.closed === true && s.C_esc_on_body.unmounted === true)
  const panelEsc = !!(s.D_dirty_inpanel_esc && s.D_dirty_inpanel_esc.res && s.D_dirty_inpanel_esc.res.stateAfter && s.D_dirty_inpanel_esc.res.stateAfter.mounted === false)
  chk('fact.ac28-backdrop-esc', docEsc && panelEsc, { docLevelEsc: docEsc, panelLevelEsc: panelEsc, legs: Object.keys(s).filter((k) => /^[A-D]_/.test(k)) })
}
{
  const ls = git(['ls-files', 'docs/02-需求/1106-调度持久化与授权收口']).lines
  chk('fact.1106-five-piece-tracked', ls.length === 5, { count: ls.length })
  const commits = {}
  for (const c of ['a68d286', 'a5365bf', '81122dc', '34b3165']) {
    const r = run('git', ['cat-file', '-e', c + '^{commit}'])
    const subj = run('git', ['log', '-1', '--format=%s', c]).lines[0] || ''
    commits[c] = { exists: r.rc === 0, subject: subj }
  }
  chk('fact.1106-commits-exist', Object.values(commits).every((x) => x.exists), commits)
}
{
  const exist = {}
  for (const n of UNPIN5.concat(CLOSURE5)) exist[n] = fs.existsSync(path.join(ROOT, 'docs/test-evidence', n))
  const ok = Object.values(exist).every(Boolean)
  chk('fact.round6-evidence-10-exist', ok, exist)
}
{
  const bad = []
  for (const [rel, want] of Object.entries(OLD_MD5)) {
    const got = md5(rel)
    if (got !== want) bad.push({ rel, want, got })
  }
  chk('fact.old-evidence-md5-unchanged', bad.length === 0, { checked: Object.keys(OLD_MD5).length, mismatches: bad })
}

// 盘面复算：SF_TOKEN_PINS 19 / 12（5/5/9），focus-ring 0
{
  const src = fs.readFileSync(path.join(ROOT, 'apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts'), 'utf8')
  const idx = src.indexOf('const SF_TOKEN_PINS')
  const brace = src.indexOf('{', idx)
  let depth = 0, end = -1
  for (let i = brace; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') { depth--; if (depth === 0) { end = i; break } }
  }
  const block = src.slice(brace, end + 1)
  const perSkin = {}
  for (const skin of ['ironcore', 'nexus', 'daylight']) {
    const re = new RegExp('\\n  ' + skin + ': \\{([\\s\\S]*?)\\n  \\},')
    const m = block.match(re)
    const body = m ? m[1].replace(/\/\/.*$/gm, '') : ''
    perSkin[skin] = (body.match(/'(--[a-z0-9-]+)'\s*:/g) || []).length
  }
  const noComments = block.replace(/\/\/.*$/gm, '')
  const decl = noComments.match(/'(--[a-z0-9-]+)'\s*:/g) || []
  const uniq = new Set(decl.map((x) => x.match(/'([^']+)'/)[1]))
  const focusRing = (noComments.match(/--so-focus-ring/g) || []).length
  const ok = decl.length === 19 && uniq.size === 12 && perSkin.ironcore === 5 && perSkin.nexus === 5 && perSkin.daylight === 9 && focusRing === 0
  chk('fact.q09-unpin-19-12', ok, { decl: decl.length, unique: uniq.size, perSkin, focusRingDecl: focusRing })
}

// REQUIREMENTS 版本行 v5
{
  const l = findPrefixLine('docs/REQUIREMENTS.md', '| 文档版本 |')
  const ok = !!l && l.text.startsWith('| 文档版本 | v5（2026-12-14')
  chk('fact.requirements-v5', ok, l ? `L${l.line}: ${excerpt(l.text, 80)}` : 'not found')
}

// ---------- 4. 残留 grep（6 份文档） ----------
const residual = {}
function collectHits(pattern, flag = 'g') {
  const out = []
  const re = new RegExp(pattern, flag)
  for (const rel of DOCS6) {
    const ls = linesOf(rel)
    for (let i = 0; i < ls.length; i++) {
      re.lastIndex = 0
      let m
      while ((m = re.exec(ls[i])) !== null) {
        const s = Math.max(0, m.index - 30)
        const e = Math.min(ls[i].length, m.index + m[0].length + 30)
        const cs = Math.max(0, m.index - 70)
        const ce = Math.min(ls[i].length, m.index + m[0].length + 70)
        const context = ls[i].slice(cs, ce).replace(/\s+/g, ' ').trim()
        out.push({ file: path.basename(rel), line: i + 1, match: m[0], excerpt: excerpt(ls[i].slice(s, e), 120), context })
        if (m[0].length === 0) re.lastIndex++
      }
    }
  }
  return out
}
residual.implPlanRef61 = collectHits('实施方案 §6\\.1')
residual.unqualifiedWorktreeClaim = collectHits('1104 侧无未提交改动')
residual.onlyFiveLeft = collectHits('仅余 5 个')
residual.e2ePass = collectHits('端到端通过').map((h) => ({ ...h, negated: /不写|不得|不称|不读成|不把|并非|不是|不算/.test(h.context) }))
{
  // 1106 未入库类命中：逐条判定（上下文取命中前后各 70 字符；仅在上下文里出现 1106 才判与 1106 相关）
  const tokens = collectHits('未入库|未形成新提交|未提交入库|在册未入库')
  const qual = /当时|时为|后续|已随|已入库|原|曾|过期|此前|取数时|只读|不改|待入库|取证/
  const list = tokens.map((h) => {
    const has1106 = /1106/.test(h.context)
    const qualified = qual.test(h.context)
    return { ...h, mentions1106: has1106, qualified }
  })
  const unqualified1106 = list.filter((h) => h.mentions1106 && !h.qualified)
  residual.unfiled1106 = {
    total: list.length,
    with1106: list.filter((h) => h.mentions1106).length,
    unqualified1106: unqualified1106.length,
    hitsWith1106: list.filter((h) => h.mentions1106),
    note: '上下文=命中前后各 70 字符；仅上下文含 1106 判相关；qualifier=当时/时为/后续/已随/已入库/原/曾/过期/此前/取数时/只读/不改/待入库/取证；带限定者判历史时点句或取证只读句',
  }
}
residual.ok = residual.implPlanRef61.length === 0 && residual.unqualifiedWorktreeClaim.length === 0 && residual.onlyFiveLeft.length === 0 &&
  residual.e2ePass.length > 0 && residual.e2ePass.every((h) => h.negated) && residual.unfiled1106.unqualified1106 === 0
chk('residual.grep', residual.ok, {
  implPlanRef61: residual.implPlanRef61.length,
  unqualifiedWorktreeClaim: residual.unqualifiedWorktreeClaim.length,
  onlyFiveLeft: residual.onlyFiveLeft.length,
  e2ePassTotal: residual.e2ePass.length,
  e2eAllNegated: residual.e2ePass.every((h) => h.negated),
  unfiled1106Total: residual.unfiled1106.total,
  unfiled1106With1106: residual.unfiled1106.with1106,
  unfiled1106Unqualified: residual.unfiled1106.unqualified1106,
})

// ---------- 5. 不可变面 ----------
// 5.1 §6.2 AC 终态表解析
let acTable = null
{
  const ls = linesOf(F.ys)
  const start = ls.findIndex((l) => l.startsWith('### 6.2'))
  let end = ls.length
  for (let i = start + 1; i < ls.length; i++) {
    if (ls[i].startsWith('### ')) { end = i; break }
  }
  const rows = []
  for (let i = start + 1; i < end; i++) {
    const l = ls[i]
    if (!l.startsWith('| AC-')) continue
    const cols = l.split('|').map((s) => s.trim())
    rows.push({ ac: cols[1], state: cols[2] })
  }
  const legs = rows.filter((r) => r.state.includes('客观不可执行腿')).map((r) => r.ac)
  const pass = rows.filter((r) => r.state.startsWith('通过')).map((r) => r.ac)
  const other = rows.filter((r) => !r.state.startsWith('通过') && !r.state.includes('客观不可执行腿')).map((r) => ({ ac: r.ac, state: r.state }))
  acTable = { total: rows.length, passCount: pass.length, legCount: legs.length, legs, other }
  const ok = rows.length === 28 && pass.length === 25 && legs.length === 3 && JSON.stringify(legs) === JSON.stringify(['AC-13', 'AC-17', 'AC-26']) && other.length === 0 &&
    rows.find((r) => r.ac === 'AC-13').state.includes('无效值半') && rows.find((r) => r.ac === 'AC-17').state.includes('迁出前同格比对半') && rows.find((r) => r.ac === 'AC-26').state.includes('I-15')
  chk('immutable.ac-table-25-3-0-0-0', ok, { total: acTable.total, pass: acTable.passCount, legs: acTable.legs, other: acTable.other })
}
// 5.2 三条腿纪律 / 未执行登记
{
  const ys = textOf(F.ys)
  const nw = textOf(F.news)
  const discipline = ys.includes('不计入通过集、不算失败') && ys.includes('不得读成已通过') && nw.includes('不计入通过集、不算失败') && nw.includes('不得读成已通过')
  const t6 = ys.includes('真机 T6 全条件') && ys.includes('未执行＋条件缺失') && nw.includes('真机 T6 全条件') && nw.includes('未执行＋条件缺失')
  const others = ys.includes('1101a AC-12') && ys.includes('GAP-07') && nw.includes('1101a AC-12') && nw.includes('GAP-07')
  chk('immutable.legs-discipline-and-unexecuted', discipline && t6 && others, { discipline, t6, others })
}
// 5.3 Q 项收口（需求清单 §8.2）
{
  const ls = linesOf(F.xq)
  const q = {}
  for (let n = 1; n <= 9; n++) {
    const id = 'Q-0' + n
    const l = ls.find((x) => x.startsWith('| ' + id + ' |'))
    q[id] = !!l && l.includes('收口轮（第六轮）')
  }
  const block = ls.some((l) => l.includes('§8.2 收口轮（第六轮）结论') && l.includes('全部 Q 项收口'))
  chk('immutable.q-items-closed', Object.values(q).every(Boolean) && block, { q, blockquote: block })
}
// 5.4 P0–P7 终态
{
  const ls = linesOf(F.ss)
  const rows = {}
  for (const l of ls) {
    const m = l.match(/^\| (P[0-7]) \| ([^|]+) \|/)
    if (m) rows[m[1]] = m[2].trim()
  }
  const ok = Object.keys(rows).length === 8 &&
    rows.P1.includes('收口轮') && rows.P4.includes('收口轮') && rows.P5.includes('已接受的提交形态偏差') && rows.P6.includes('已完（收口轮') && rows.P7.includes('已做完（收口轮') && rows.P0.includes('已完') && rows.P2.includes('已完') && rows.P3.includes('改写分支')
  chk('immutable.p0-p7-final', ok, rows)
}
// 5.5 边界
{
  const want = DOCS6.slice().sort()
  const got = diffNameOnly.slice().sort()
  const only6 = JSON.stringify(want) === JSON.stringify(got)
  chk('immutable.diff-only-6-docs', only6 && protectedDiff.length === 0, { diffNameOnly: got, protectedDiff })
  const untrackedOk = JSON.stringify(untrackedNames.slice().sort()) === JSON.stringify(UNPIN5.concat(CLOSURE5).sort())
  chk('immutable.status-6M-10untracked', statusM.length === 6 && statusQ.length === 10 && untrackedOk, { modified: statusM.length, untracked: statusQ.length, untrackedNames: untrackedNames.sort(), rawSelfFiltered: statusLinesRaw.length - statusOthers.length })
  chk('immutable.md-count-58', mdCount === 58, { mdCount })
}

// ---------- 6. 结论 ----------
const gatesOk = gates.every((g) => g.rc === 0)
const failedChecks = checks.filter((c) => !c.ok)
const verdict = gatesOk && failedChecks.length === 0 ? 'PASS' : 'FAIL'

const result = {
  at,
  purpose: '1104 收口 · 修订轮定向复验（只验受影响面）：6 份文档文档措辞修订核验 + 受影响面门禁复跑',
  script: 'docs/test-evidence/1104-closure-fix-recheck.cjs',
  head,
  headShort,
  git: {
    diffStat: diffStatLine,
    diffNameOnly: diffNameOnly.slice().sort(),
    statusModified: statusM.length,
    statusUntracked: statusQ.length,
    statusUntrackedNames: untrackedNames.sort(),
    selfEvidenceExcludedFromStatusCount: statusLinesRaw.length - statusOthers.length,
    protectedPathsDiff: protectedDiff,
  },
  gates,
  gatesAllZero: gatesOk,
  docsMdCount: mdCount,
  revisionChecks: checks.filter((c) => /^(pg|ys|ss|news)\./.test(c.id)),
  factChecks: checks.filter((c) => /^fact\./.test(c.id)),
  residual,
  immutableChecks: checks.filter((c) => /^immutable\./.test(c.id)),
  acTable,
  summary: {
    checksTotal: checks.length,
    checksPassed: checks.length - failedChecks.length,
    checksFailed: failedChecks.map((c) => c.id),
    gatesTotal: gates.length,
    gatesZero: gates.filter((g) => g.rc === 0).length,
  },
  verdict,
  scopeNote: '本轮仅改文档（6 份 docs，无源码/测试/脚本/配置改动，git diff --name-only 仅 6 份 docs），故只复跑受影响面门禁；typecheck／build／smoke:desktop／全量测试未重跑——上一轮（HEAD 同 9a00ad7、代码树未变）已 13/13 RC=0，代码树此后未变。',
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n', 'utf8')
console.log('GATES', gates.map((g) => `${g.id}:${g.rc}`).join(' '))
console.log('CHECKS_FAILED', JSON.stringify(result.summary.checksFailed))
console.log('SUMMARY', JSON.stringify(result.summary), 'VERDICT', verdict)
process.exit(verdict === 'PASS' ? 0 : 1)
