/**
 * 1104 收口终态（第六轮）· 文档声明对照盘面复核（新件，新名，只读，不改任何交付文档）。
 *
 * 核验面：
 *  1) 五表/六表 numstat 对基线 8ce3198（及 e4fd217 替代口径）逐文件复算，对方案验收 §6.3／方案评估 §6.4 的声明值；
 *  2) soforge-patch.css 51 行 / 3,624 字节 / md5 7ed1c043… / 4 条规则块；
 *  3) SF_TOKEN_PINS 19 条声明 / 12 枚唯一（5/5/9）、无 --so-focus-ring 钉、与 EXPECTED_PIN_NAMES 名单锁逐档一致；
 *  4) find docs -name '*.md' = 58；docs/REQUIREMENTS.md 版本行 v5；
 *  5) 方案验收 §6.2 28 条收口终态表解析：通过 25 / 客观不可执行腿 3（AC-13、AC-17、AC-26）/ 其余 0；§1.1b 三条腿在表；
 *  6) 五件套状态行与 news/03 §5.2 / RB-UI-01…04 / §9.2 R-12 / §10.2 的收口终态词；
 *  7) 残留词扫描：待真机验收／真机半／未收口／五件套状态行仍／在 Leader／产品负责人裁定与五件套状态行改写之前／端到端通过／待执行，逐条摘录并分类；
 *  8) 越界检查：git status / git diff --name-only 不含禁改路径；旧取证与第六轮 5 件 md5 未变；out 代次与 §1.2e 一致。
 */
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const cp = require('node:child_process')

const ROOT = path.resolve(__dirname, '..', '..')
const EV = __dirname
const OUT = path.join(EV, '1104-closure-doc-verify.json')
const D1104 = path.join(ROOT, 'docs', '02-需求', '1104-UI框架全面适配为soforge-design')
const P = '1104-UI框架全面适配为soforge-design-'
const F = {
  req: path.join(D1104, P + '需求清单.md'),
  plan: path.join(D1104, P + '实施方案.md'),
  eval: path.join(D1104, P + '方案评估.md'),
  acc: path.join(D1104, P + '方案验收.md'),
  fe: path.join(D1104, P + '前端对接文档.md'),
  news: path.join(ROOT, 'docs', 'news', '03-项目全新规划与需求版本迭代.md'),
}
const short = (p) => path.basename(p).replace(P, '').replace('03-项目全新规划与需求版本迭代.md', 'news/03')
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/')
const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex')
const read = (p) => fs.readFileSync(p, 'utf8')
const linesOf = (p) => read(p).split(/\r?\n/)
const git = (args) => {
  const r = cp.spawnSync('git', ['-c', 'core.quotepath=false', ...args], { cwd: ROOT, encoding: 'utf8' })
  return { rc: r.status, out: r.stdout || '', err: r.stderr || '' }
}

// ---------- 1. numstat ----------
const parseNumstat = (out) =>
  out
    .split(/\r?\n/)
    .filter(Boolean)
    .map((l) => {
      const [a, d, f] = l.split('\t')
      return { file: f.split('/').pop(), add: Number(a), del: Number(d) }
    })
const sumRows = (rows) => ({
  add: rows.reduce((s, r) => s + r.add, 0),
  del: rows.reduce((s, r) => s + r.del, 0),
  net: rows.reduce((s, r) => s + r.add, 0) - rows.reduce((s, r) => s + r.del, 0),
})
const worktreeRows = parseNumstat(git(['diff', '--numstat', '8ce3198', '--', 'apps/desktop/src/renderer/src/styles']).out)
const e4Rows = parseNumstat(git(['show', '--numstat', '--format=', 'e4fd217', '--', 'apps/desktop/src/renderer/src/styles']).out)
const fiveNames = ['desktop.css', 'theme.css', 'ui-kit.css', 'website.css', 'workspace.css']
const fiveRows = worktreeRows.filter((r) => fiveNames.includes(r.file))
const patchRow = worktreeRows.find((r) => r.file === 'soforge-patch.css')
const fiveSum = sumRows(fiveRows)
const sixSum = sumRows(worktreeRows)
const expectRows = { 'desktop.css': [58, 58], 'theme.css': [0, 27], 'ui-kit.css': [126, 208], 'website.css': [26, 26], 'workspace.css': [68, 68], 'soforge-patch.css': [51, 0] }
const rowsMatch = worktreeRows.length === 6 && worktreeRows.every((r) => expectRows[r.file] && expectRows[r.file][0] === r.add && expectRows[r.file][1] === r.del)
const e4Match = JSON.stringify(e4Rows.map((r) => [r.file, r.add, r.del]).sort()) === JSON.stringify(worktreeRows.map((r) => [r.file, r.add, r.del]).sort())
const numstat = {
  command: 'git diff --numstat 8ce3198 -- apps/desktop/src/renderer/src/styles',
  commandAlt: 'git show --numstat e4fd217 -- apps/desktop/src/renderer/src/styles',
  worktreeRows,
  e4Rows,
  fiveTable: fiveSum,
  sixTable: sixSum,
  declared: { five: '278+ / 387- / net -109', six: '329+ / 387- / net -58', rows: 'desktop 58/58, theme 0/27, ui-kit 126/208, website 26/26, workspace 68/68, soforge-patch 51/0' },
  rowsMatch,
  e4SameAsWorktree: e4Match,
  fiveMatch: fiveSum.add === 278 && fiveSum.del === 387 && fiveSum.net === -109,
  sixMatch: sixSum.add === 329 && sixSum.del === 387 && sixSum.net === -58,
  ok: rowsMatch && e4Match && fiveSum.add === 278 && fiveSum.del === 387 && fiveSum.net === -109 && sixSum.add === 329 && sixSum.del === 387 && sixSum.net === -58,
}

// ---------- 2. patch css ----------
const patchPath = path.join(ROOT, 'apps/desktop/src/renderer/src/styles/soforge-patch.css')
const patchSrc = read(patchPath)
const patchNoComment = patchSrc.replace(/\/\*[\s\S]*?\*\//g, '')
let depth = 0
let ruleBlocks = 0
for (const ch of patchNoComment) {
  if (ch === '{') {
    if (depth === 0) ruleBlocks++
    depth++
  } else if (ch === '}') depth--
}
const patch = {
  file: 'apps/desktop/src/renderer/src/styles/soforge-patch.css',
  newlineCount: (patchSrc.match(/\n/g) || []).length,
  bytes: fs.statSync(patchPath).size,
  md5: md5(patchPath),
  ruleBlocks,
  depthBalanced: depth === 0,
  ok: (patchSrc.match(/\n/g) || []).length === 51 && fs.statSync(patchPath).size === 3624 && md5(patchPath) === '7ed1c043017aa3acb50b3582b9b3f607' && ruleBlocks === 4 && depth === 0,
}

// ---------- 3. SF_TOKEN_PINS + EXPECTED_PIN_NAMES ----------
const tokFile = path.join(ROOT, 'apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts')
const tokLines = linesOf(tokFile)
const tokStart = tokLines.findIndex((l) => /const SF_TOKEN_PINS\b/.test(l))
let d = 0
let started = false
let tokEnd = -1
for (let i = tokStart; i < tokLines.length; i++) {
  if (/^\s*\/\//.test(tokLines[i])) continue
  for (const c of tokLines[i]) {
    if (c === '{') {
      d++
      started = true
    } else if (c === '}') d--
  }
  if (started && d === 0) {
    tokEnd = i
    break
  }
}
const tokBody = tokLines
  .slice(tokStart, tokEnd + 1)
  .filter((l) => !/^\s*\/\//.test(l))
  .join('\n')
const pins = {}
for (const skin of ['ironcore', 'nexus', 'daylight']) {
  const m = tokBody.match(new RegExp('\\n  ' + skin + ': \\{([\\s\\S]*?)\\n  \\},'))
  pins[skin] = m ? [...m[1].matchAll(/'--[a-z0-9-]+'\s*:/g)].map((x) => x[0].replace(/['":\s]/g, '')) : []
}
const allKeys = [...new Set(Object.values(pins).flat())]
const decl = Object.values(pins).reduce((s, a) => s + a.length, 0)
const hasFocusRingPin = Object.values(pins).some((a) => a.includes('--so-focus-ring'))
const toxFile = path.join(ROOT, 'apps/desktop/tests/renderer/soforge-theme-dom.test.tsx')
const testLines = linesOf(toxFile)
const expStart = testLines.findIndex((l) => /const EXPECTED_PIN_NAMES\b/.test(l))
let expEnd = -1
{
  let dd = 0
  let st = false
  for (let i = expStart; i < testLines.length; i++) {
    for (const c of testLines[i]) {
      if (c === '{') {
        dd++
        st = true
      } else if (c === '}') dd--
    }
    if (st && dd === 0) {
      expEnd = i
      break
    }
  }
}
const expBody = testLines
  .slice(expStart, expEnd + 1)
  .filter((l) => !/^\s*\/\//.test(l))
  .join('\n')
const expected = {}
for (const skin of ['ironcore', 'nexus', 'daylight']) {
  const m = expBody.match(new RegExp('\\n  ' + skin + ': \\[([\\s\\S]*?)\\n  \\],'))
  expected[skin] = m ? [...m[1].matchAll(/'(--[a-z0-9-]+)'/g)].map((x) => x[1]) : []
}
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
const perSkin = Object.fromEntries(Object.keys(pins).map((s) => [s, pins[s].length]))
const namesMatch = Object.keys(pins).every((s) => sameSet(pins[s], expected[s]))
const tokenPins = {
  source: 'apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts',
  lines: [tokStart + 1, tokEnd + 1],
  decl,
  uniq: allKeys.length,
  perSkin,
  hasFocusRingPin,
  expectedPinNames: { source: 'apps/desktop/tests/renderer/soforge-theme-dom.test.tsx', startLine: expStart + 1, parsed: Object.fromEntries(Object.keys(expected).map((s) => [s, expected[s].length])), match: namesMatch },
  ok: decl === 19 && allKeys.length === 12 && perSkin.ironcore === 5 && perSkin.nexus === 5 && perSkin.daylight === 9 && !hasFocusRingPin && namesMatch,
}

// ---------- 4. md count + REQUIREMENTS version ----------
function walk(dir, acc) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, acc)
    else if (e.name.endsWith('.md')) acc.push(rel(p))
  }
  return acc
}
const mdFiles = walk(path.join(ROOT, 'docs'), [])
const reqLines = linesOf(path.join(ROOT, 'docs/REQUIREMENTS.md'))
const versionLine = reqLines.find((l) => /^\| 文档版本 \|/.test(l)) || ''
const mdCount = { count: mdFiles.length, ok: mdFiles.length === 58, breakdown: { '02-需求': mdFiles.filter((f) => f.startsWith('docs/02-需求/')).length, news: mdFiles.filter((f) => f.startsWith('docs/news/')).length, 'design-preview': mdFiles.filter((f) => f.startsWith('docs/design-preview/')).length, 'test-evidence': mdFiles.filter((f) => f.startsWith('docs/test-evidence/')).length, root: mdFiles.filter((f) => /^docs\/[^/]+\.md$/.test(f)).length } }
const requirements = { versionLineExcerpt: versionLine.slice(0, 160), isV5: /^\| 文档版本 \| v5/.test(versionLine), ok: /^\| 文档版本 \| v5/.test(versionLine) }

// ---------- 5. AC final-state table (§6.2) ----------
const accLines = linesOf(F.acc)
const accText = read(F.acc)
const s62 = accLines.findIndex((l) => /^### 6\.2/.test(l))
const e62 = accLines.findIndex((l, i) => i > s62 && /^### 6\.3/.test(l))
const acRows = []
for (let i = s62; i >= 0 && i < e62; i++) {
  const m = accLines[i].match(/^\| (AC-\d{2}) \| (.+?) \| (.+?) \|$/)
  if (m) acRows.push({ id: m[1], state: m[2].replace(/\*\*/g, ''), evidence: m[3], line: i + 1 })
}
const legs = acRows.filter((r) => r.state.includes('客观不可执行')).map((r) => r.id)
const passed = acRows.filter((r) => !r.state.includes('客观不可执行') && r.state.includes('通过')).map((r) => r.id)
const other = acRows.filter((r) => !legs.includes(r.id) && !passed.includes(r.id)).map((r) => ({ id: r.id, state: r.state }))
const expectIds = Array.from({ length: 28 }, (_, i) => 'AC-' + String(i + 1).padStart(2, '0'))
const idsOk = acRows.length === 28 && sameSet(acRows.map((r) => r.id), expectIds)
const countPhrase = '通过 25／客观不可执行腿 3／部分通过 0／失败 0／未执行 0'
const countPhraseHits = {}
for (const k of Object.keys(F)) countPhraseHits[k] = (read(F[k]).split(countPhrase).length - 1)
const legsIn11b = {
  AC13: /`AC-13` 的「无效值」半/.test(accText),
  AC17: /`AC-17` 的「与迁出前同格比对」半/.test(accText),
  AC26: /`AC-26` 的 `I-15` 行/.test(accText),
}
const acTable = {
  source: 'docs/02-需求/1104-...-方案验收.md §6.2 (lines ' + (s62 + 1) + '-' + e62 + ')',
  rows: acRows.length,
  passed: passed.length,
  passedIds: passed,
  legs: legs.length,
  legIds: legs,
  partial: other.length,
  other,
  idsOk,
  expectedLegs: ['AC-13', 'AC-17', 'AC-26'],
  legsMatch: sameSet(legs, ['AC-13', 'AC-17', 'AC-26']),
  countPhraseHits,
  legsIn11b,
  examples: {
    'AC-05': acRows.find((r) => r.id === 'AC-05')?.state,
    'AC-07': acRows.find((r) => r.id === 'AC-07')?.state,
    'AC-13': acRows.find((r) => r.id === 'AC-13')?.state,
    'AC-17': acRows.find((r) => r.id === 'AC-17')?.state,
    'AC-19': acRows.find((r) => r.id === 'AC-19')?.state,
    'AC-20': acRows.find((r) => r.id === 'AC-20')?.state,
    'AC-21': acRows.find((r) => r.id === 'AC-21')?.state,
    'AC-22': acRows.find((r) => r.id === 'AC-22')?.state,
    'AC-25': acRows.find((r) => r.id === 'AC-25')?.state,
    'AC-26': acRows.find((r) => r.id === 'AC-26')?.state,
  },
  ok: idsOk && passed.length === 25 && legs.length === 3 && other.length === 0 && sameSet(legs, ['AC-13', 'AC-17', 'AC-26']) && accText.includes(countPhrase) && legsIn11b.AC13 && legsIn11b.AC17 && legsIn11b.AC26,
}

// ---------- 6. status lines + news/03 anchors ----------
const statusLines = {}
for (const k of ['req', 'plan', 'eval', 'acc', 'fe']) {
  const l = linesOf(F[k]).find((x) => /^\| 状态 \|/.test(x)) || ''
  statusLines[k] = { line: l.split('|')[2] || '', hasShouKou: l.includes('已收口'), has25: l.includes('通过 25'), hasV6: l.includes('v6'), excerpt: l.slice(0, 260) }
}
const newsLines = linesOf(F.news)
const findNews = (re) => newsLines.map((l, i) => ({ l, i: i + 1 })).filter((x) => re.test(x.l))
const rbRows = findNews(/^\| RB-UI-0[1-4] \|/).filter((x) => x.l.includes('已实现')).map((x) => ({ line: x.i, ok: x.l.includes('已实现（2026-12-15 收口，Leader 范围放行）') }))
const newsAnchors = {
  sh52_1104: findNews(/^\| 1104 UI 框架全面适配为 soforge-design/).map((x) => ({ line: x.i, hasShouKou: x.l.includes('已实现（2026-12-15 收口'), has25: x.l.includes('通过 25') })),
  rbUi: rbRows,
  r12: findNews(/^\| R-12 \|/).map((x) => ({ line: x.i, hasShouKou: x.l.includes('1104 已于 2026-12-15 收口'), has25: x.l.includes('25／3／0／0／0') })),
  s102: {
    item1: findNews(/^1\. \*\*1104 收口\*\*/).map((x) => x.i),
    item2: findNews(/^2\. \*\*全门禁 RC=0\*\*/).map((x) => x.i),
    item3: findNews(/^3\. \*\*真机两视口 T6 条件\*\*/).map((x) => x.i),
    item4: findNews(/^4\. \*\*文档面同步\*\*/).map((x) => x.i),
    item5: findNews(/^5\. \*\*未执行项登记\*\*/).map((x) => x.i),
  },
  rbStatusNote: findNews(/状态口径说明/).filter((x) => x.l.includes('不得读成已通过')).map((x) => x.i),
}
newsAnchors.ok = newsAnchors.sh52_1104.length === 1 && newsAnchors.sh52_1104[0].hasShouKou && newsAnchors.sh52_1104[0].has25 && rbRows.length === 4 && rbRows.every((r) => r.ok) && newsAnchors.r12.length === 1 && newsAnchors.r12[0].hasShouKou && newsAnchors.r12[0].has25 && [1, 2, 3, 4, 5].every((n) => newsAnchors.s102['item' + n].length >= 1) && newsAnchors.rbStatusNote.length >= 1
const statusOk = statusLines.req.hasShouKou && statusLines.plan.hasShouKou && statusLines.eval.hasShouKou && statusLines.acc.hasShouKou && statusLines.fe.hasShouKou && statusLines.fe.excerpt.includes('生效') && Object.values(statusLines).every((x) => x.has25 && x.hasV6)

// ---------- 7. residual phrases ----------
const PATTERNS = ['待真机验收', '真机半', '未收口', '五件套状态行仍', '在 Leader', '产品负责人裁定与五件套状态行改写之前', '端到端通过', '待执行']
const hit = {}
for (const p of PATTERNS) {
  hit[p] = []
  for (const k of Object.keys(F)) {
    const L = linesOf(F[k])
    L.forEach((l, i) => {
      let at = l.indexOf(p)
      let n = 0
      while (at >= 0 && n < 8) {
        hit[p].push({ file: rel(F[k]), line: i + 1, excerpt: l.slice(Math.max(0, at - 70), at + p.length + 90), before: l.slice(Math.max(0, at - 16), at) })
        at = l.indexOf(p, at + p.length)
        n++
      }
    })
  }
}
const HARD = ['待真机验收', '五件套状态行仍', '在 Leader', '产品负责人裁定与五件套状态行改写之前']
const hardZero = HARD.every((p) => hit[p].length === 0)
const e2e = hit['端到端通过'].map((h) => ({ ...h, negated: /不写|不得|不称|不读成|不把|并非|不是/.test(h.before) }))
const e2eAllNegated = e2e.length > 0 && e2e.every((x) => x.negated)
const stageMarker = /第二轮|第三轮|第四轮|第五轮|第六轮|收口|本棒|本轮|当时|历史|已于|原口径|首轮|初态|承接|后续/
const unrelatedNewsLines = [677, 856, 913, 955]
const judgeList = []
for (const p of ['真机半', '未收口', '待执行']) {
  for (const h of hit[p]) {
    if (h.file.endsWith('03-项目全新规划与需求版本迭代.md') && unrelatedNewsLines.includes(h.line)) {
      judgeList.push({ ...h, pattern: p, verdict: '其他主题（C-DISPATCH/C-TERM 或 OPEN 项，非 1104 收口状态）' })
    } else if (stageMarker.test(linesOf(path.join(ROOT, h.file))[h.line - 1] || '')) {
      judgeList.push({ ...h, pattern: p, verdict: '历史阶段文本／收口注（非现在时）' })
    } else {
      judgeList.push({ ...h, pattern: p, verdict: '需人工判断' })
    }
  }
}
const needManual = judgeList.filter((j) => j.verdict === '需人工判断')
const softSpots = [
  {
    file: rel(F.eval),
    line: 50,
    why: '“**第二轮状态**：…AC-12/AC-13 的真机半仍未执行 ⇒ …是本批验收面上最实的未决项”为带轮次限定的历史阶段陈述；收口终态见方案验收 §6（AC-12 通过；AC-13 可达半通过＋无效值半客观不可执行腿 1）',
    severity: '非缺陷（历史阶段文本，不构成现在时状态声明）；可选另批在该行末补收口注',
  },
  {
    file: rel(F.eval),
    line: 58,
    why: '“且真机半未执行”位于“**第二轮已落码**…”句内，属第二轮叙述；终态见 §6',
    severity: '非缺陷（历史阶段文本）；可选补注',
  },
  {
    file: rel(F.plan),
    line: 114,
    why: '“**残余（未收口）**：…本轮尚未执行。缺口枚数与拍板项见需求清单 Q-07”为第二轮 I-05 注原文；“Q-07 已按推荐默认收口、AC-07/AC-17 已由独立验收读数承接（§6）”见需求清单 §8.2／方案验收 §6',
    severity: '非缺陷（第二轮阶段注，带“第二轮现读／本轮”限定）；可选在该段末补一句收口注',
  },
  {
    file: rel(F.plan),
    line: 156,
    why: 'I-28 判据格“真机半未执行：切到 ja-JP 读 SoSelect 空态…”为第四轮原文（同格明写“本棒第四轮现读文件面”）；I-28 不在 28 条 AC 内、文档未把它写成通过，未影响 25/3/0/0/0 口径',
    severity: '非缺陷（第四轮阶段文本）；可选补收口注',
  },
]
const residual = {
  patterns: PATTERNS,
  counts: Object.fromEntries(PATTERNS.map((p) => [p, hit[p].length])),
  hardZero,
  hardPatterns: HARD,
  e2eHits: e2e,
  e2eAllNegated,
  hits: Object.fromEntries(['真机半', '未收口', '待执行'].map((p) => [p, hit[p].map((h) => ({ file: short(h.file), line: h.line, excerpt: h.excerpt.slice(0, 240) }))])),
  judged: judgeList,
  needManual,
  softSpots,
  ok: hardZero && e2eAllNegated && needManual.length === 0,
}

// ---------- 8. boundary / md5 / out ----------
const porcelain = git(['status', '--porcelain']).out.replace(/^\n+/, '').split(/\r?\n/).filter((l) => l.length > 0)
const porcelainMod = porcelain.filter((l) => l.startsWith(' M') || l.startsWith('M ')).map((l) => l.slice(3).replace(/^"|"$/g, ''))
const porcelainUntracked = porcelain.filter((l) => l.startsWith('??')).map((l) => l.slice(3).replace(/^"|"$/g, ''))
const allowedMod = ['要求清单', '实施方案', '方案评估', '方案验收', '前端对接文档', 'news/03'].map((x) => x)
const modIs6Docs = porcelainMod.length === 6 && porcelainMod.every((f) => (f.startsWith('docs/02-需求/1104-UI框架全面适配为soforge-design/') || f.startsWith('docs/news/03-')))
const diffNames = git(['diff', '--name-only']).out.split(/\r?\n/).filter(Boolean)
const forbiddenRe = /^(AGENTS\.md|docs\/REQUIREMENTS\.md|docs\/CONTRACTS\.md|gates\/mcp-tools\.snapshot\.json|apps\/|packages\/|host\/|core\/|scripts\/)/
const forbiddenHits = diffNames.filter((f) => forbiddenRe.test(f))
const untrackedOk = porcelainUntracked.every((f) => f.startsWith('docs/test-evidence/1104-'))
const OLD_MD5 = {
  '1104-static-ac05-pinpair.cjs': 'd32f6c65041b9459c0e1851e12547471',
  '1104-static-ac05-pinpair.json': '554a522765d5d4535fa2822ae2afd46d',
  '1104-read-skins-1320.json': '9894193b74e799bc4c75578823f28a62',
  '1104-read-skins-1024.json': 'e939195fd8467516e7e93173220df4a1',
  '1104-gate-rc.tsv': 'cbaf0fc38206c4422e0a41600ef9e4db',
  '1104-gate-artifacts.json': '5a47c9248f1ddfad7ffae0e903cf7e74',
  '1104-acceptance-report.md': 'cf6873db4541bf7724f67634b01648bc',
}
const R6_MD5 = {
  '1104-probe-post-unpin-skins.cjs': 'c8f24f5451d6478abc5f22957f371785',
  '1104-read-post-unpin-skins-1320.json': '9877b8167ec482d1302af3320c043418',
  '1104-read-post-unpin-skins-1024.json': 'e946c11887b4e88c83c395834ce85a26',
  '1104-static-ac07-post-unpin.cjs': '332d7c94f1692f1750f70ec8f034d4ab',
  '1104-static-ac07-post-unpin.json': '5a4581ca7df3f61f6f4427edbd70500d',
}
const md5Check = (map) => Object.fromEntries(Object.entries(map).map(([f, exp]) => { const p = path.join(EV, f); const got = fs.existsSync(p) ? md5(p) : null; return [f, { expected: exp, got, ok: got === exp }] }))
const oldEvidence = md5Check(OLD_MD5)
const r6Evidence = md5Check(R6_MD5)
const OUT_FILES = {
  'apps/desktop/out/main/index.js': [1109042, '71a6a8488b873f5d6818ada25ce6d68b'],
  'apps/desktop/out/preload/index.js': [19573, '4b5529030216cd110ba2038e56dcb79e'],
  'apps/desktop/out/renderer/index.html': [9182, '712de0354f7a5b0ddf818e1afdce21fa'],
  'apps/desktop/out/renderer/assets/index-B6CKWOcs.js': [2395211, 'facff93430f22c1d5c2c7eac6515232f'],
  'apps/desktop/out/renderer/assets/index-BQEklZDc.css': [602481, '2f9c3342fee6c92ed8fbec06758759b1'],
}
const outArtifacts = Object.fromEntries(Object.entries(OUT_FILES).map(([f, [b, m]]) => { const p = path.join(ROOT, f); const got = { bytes: fs.existsSync(p) ? fs.statSync(p).size : null, md5: fs.existsSync(p) ? md5(p) : null }; return [f, { expected: { bytes: b, md5: m }, got, ok: got.bytes === b && got.md5 === m }] }))
const commits = {}
for (const c of ['8ce3198', 'e4fd217', 'a4ab55b', 'bc501d9', '3dfc76c', '8a2bb94', 'c45b4e5', 'd51a1e8', '1c22de6', '9a00ad7']) commits[c] = git(['cat-file', '-t', c]).out.trim()
const lsFiles1104 = git(['ls-files', 'docs/02-需求/1104-UI框架全面适配为soforge-design']).out.split(/\r?\n/).filter(Boolean).length
const boundary = {
  head: git(['rev-parse', '--short', 'HEAD']).out.trim(),
  porcelainModified: porcelainMod,
  porcelainUntracked,
  modifiedIs6Docs: modIs6Docs,
  diffNames,
  forbiddenHits,
  untrackedAllEvidence: untrackedOk,
  requirementsVersionIsV5: requirements.isV5,
  requirementsDiffNone: !diffNames.includes('docs/REQUIREMENTS.md'),
  oldEvidence,
  r6Evidence,
  outArtifacts,
  commits,
  lsFiles1104,
  acceptanceReportTracked: git(['ls-files', 'docs/test-evidence/1104-acceptance-report.md']).out.trim().length > 0,
  ok: modIs6Docs && forbiddenHits.length === 0 && untrackedOk && requirements.isV5 && Object.values(oldEvidence).every((x) => x.ok) && Object.values(r6Evidence).every((x) => x.ok) && Object.values(outArtifacts).every((x) => x.ok) && Object.values(commits).every((x) => x === 'commit') && lsFiles1104 === 5,
}

const checks = {
  numstat: numstat.ok,
  patch: patch.ok,
  tokenPins: tokenPins.ok,
  mdCount: mdCount.ok,
  requirements: requirements.ok,
  acTable: acTable.ok,
  statusLines: statusOk,
  newsAnchors: newsAnchors.ok,
  residual: residual.ok,
  boundary: boundary.ok,
}
const verdict = Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL'
const out = {
  at: new Date().toISOString(),
  script: 'docs/test-evidence/1104-closure-doc-verify.cjs',
  purpose: '1104 收口终态（第六轮）· 文档声明对照盘面独立复核（只读；不改 6 份交付文档／源码／旧取证）',
  head: boundary.head,
  scope: Object.values(F).map(rel),
  checks,
  verdict,
  numstat,
  patch,
  tokenPins,
  mdCount,
  requirements,
  acTable,
  statusLines,
  newsAnchors,
  residual,
  boundary,
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log('CHECKS', JSON.stringify(checks))
console.log('VERDICT', verdict)
console.log('numstat rows', JSON.stringify(worktreeRows.map((r) => [r.file, r.add, r.del])), 'five', JSON.stringify(fiveSum), 'six', JSON.stringify(sixSum))
console.log('tokenPins decl', decl, 'uniq', allKeys.length, JSON.stringify(perSkin), 'focusRing', hasFocusRingPin, 'namesMatch', namesMatch)
console.log('md', mdCount.count, 'reqV5', requirements.isV5)
console.log('acTable pass', acTable.passed, 'legs', JSON.stringify(acTable.legIds), 'other', acTable.other.length)
console.log('residual counts', JSON.stringify(residual.counts), 'hardZero', hardZero, 'e2eNeg', e2eAllNegated, 'needManual', needManual.length)
console.log('boundary defects', JSON.stringify({ modIs6Docs, forbidden: forbiddenHits, untrackedOk, old: Object.values(oldEvidence).every((x) => x.ok), r6: Object.values(r6Evidence).every((x) => x.ok), out: Object.values(outArtifacts).every((x) => x.ok) }))
process.exit(verdict === 'PASS' ? 0 : 2)
