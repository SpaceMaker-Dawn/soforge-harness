/**
 * 1104 收口终态（第六轮）· 门禁全量复跑器（新件，新名，不覆写旧 1104-gate-rc.tsv）。
 * 逐条执行并记录：命令、RC、开始/结束时间戳、尾行摘要（去 ANSI）。
 * 产出：
 *   docs/test-evidence/1104-closure-gate-rc.tsv     （id \t rc \t endIso \t tail）
 *   docs/test-evidence/1104-closure-gate-detail.json（完整明细）
 *   tmp/acceptance-1104/closure-gate-logs/<id>.log  （原始输出）
 */
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')

const ROOT = path.resolve(__dirname, '..', '..')
const EV = path.join(ROOT, 'docs', 'test-evidence')
const LOG_DIR = path.join(ROOT, 'tmp', 'acceptance-1104', 'closure-gate-logs')
fs.mkdirSync(LOG_DIR, { recursive: true })

const TSV = path.join(EV, '1104-closure-gate-rc.tsv')
const DETAIL = path.join(EV, '1104-closure-gate-detail.json')

function decode(buf) {
  if (!buf) return ''
  if (typeof buf === 'string') return buf
  const s = new TextDecoder('utf-8', { fatal: false }).decode(buf)
  const bad = (s.match(/\uFFFD/g) || []).length
  if (bad > 3) {
    try {
      return new TextDecoder('gbk', { fatal: false }).decode(buf)
    } catch {}
  }
  return s
}
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '')
const oneLine = (s) => stripAnsi(s).replace(/\t/g, ' ').replace(/\s+/g, ' ').trim()

const NODE = process.execPath
const COMMANDS = [
  { id: 'check-package-boundaries', cmd: NODE, args: ['scripts/check-package-boundaries.mjs'] },
  { id: 'check-ai-constraints', cmd: NODE, args: ['scripts/check-ai-constraints.mjs'] },
  { id: 'check-five-piece', cmd: NODE, args: ['scripts/check-five-piece.mjs'] },
  { id: 'check-doc-refs', cmd: NODE, args: ['scripts/check-doc-refs.mjs'] },
  { id: 'check-news-copy', cmd: NODE, args: ['scripts/check-news-copy.mjs'] },
  { id: 'check-agent-keywords', cmd: NODE, args: ['scripts/check-agent-keywords.mjs'] },
  { id: 'contract-snapshot', cmd: NODE, args: ['scripts/contract-snapshot.mjs', '--check'] },
  { id: 'typecheck', cmd: 'npm', args: ['run', 'typecheck'], shell: true },
  { id: 'check-docs', cmd: 'npm', args: ['run', 'check:docs'], shell: true },
  { id: 'build', cmd: 'npm', args: ['run', 'build'], shell: true },
  { id: 'smoke-desktop', cmd: 'npm', args: ['run', 'smoke:desktop'], shell: true },
  { id: 'git-diff-check', cmd: 'git', args: ['diff', '--check'] },
  { id: 'test', cmd: 'npm', args: ['test', '--workspaces', '--if-present'], shell: true },
]

function quoteWin(a) {
  return /\s/.test(a) ? '"' + a + '"' : a
}

const entries = []
const tsvRows = []
for (const c of COMMANDS) {
  const startedAt = new Date().toISOString()
  const t0 = Date.now()
  const res = cp.spawnSync(c.cmd, c.args, {
    cwd: ROOT,
    shell: !!c.shell,
    encoding: 'buffer',
    maxBuffer: 128 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
  })
  const endedAt = new Date().toISOString()
  const durationMs = Date.now() - t0
  const out = decode(res.stdout) + (res.stderr && res.stderr.length ? '\n' + decode(res.stderr) : '')
  const logFile = path.join(LOG_DIR, c.id + '.log')
  fs.writeFileSync(logFile, out, 'utf8')
  const rc = typeof res.status === 'number' ? res.status : -1
  const lines = stripAnsi(out).split(/\r?\n/).map((x) => x.trimEnd()).filter((x) => x.trim().length > 0)
  const tailLines = lines.slice(-8).map(oneLine)
  let tail = tailLines.join(' | ')
  if (tail.length > 900) tail = tail.slice(0, 900) + '…'
  const command = [c.cmd === NODE ? 'node' : c.cmd, ...c.args.map(quoteWin)].join(' ')
  const entry = {
    id: c.id,
    command,
    startedAt,
    endedAt,
    durationMs,
    rc,
    signal: res.signal || null,
    error: res.error ? String(res.error.message || res.error) : null,
    tail,
    tailLines,
    logFile: path.relative(ROOT, logFile).split(path.sep).join('/'),
  }
  if (rc !== 0) {
    // 失败时把关键行单独摘出，便于归因（全部行仍在 logFile）
    const key = lines.filter((l) => /FAIL|Failed|Error|error TS|✗|×|AssertionError|Test Files|Tests\s|pass\s+\d+|fail\s+\d+|not ok/i.test(stripAnsi(l))).slice(-40).map(oneLine)
    entry.failKeyLines = key
  }
  entries.push(entry)
  tsvRows.push([c.id, String(rc), endedAt, tail].join('\t'))
  console.log(`[${c.id}] rc=${rc} ${durationMs}ms :: ${tail.slice(0, 200)}`)
}

fs.writeFileSync(TSV, tsvRows.join('\n') + '\n', 'utf8')

let head = null
try {
  head = cp.execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim()
} catch {}
const detail = {
  at: new Date().toISOString(),
  purpose: '1104 收口终态（第六轮）· 门禁全量复跑（在带 6 份文档改动的当前工作树上）',
  script: 'docs/test-evidence/1104-closure-gate-run.cjs',
  head,
  cwd: ROOT,
  node: process.version,
  platform: process.platform,
  tsv: 'docs/test-evidence/1104-closure-gate-rc.tsv',
  note: '旧件 docs/test-evidence/1104-gate-rc.tsv 不覆写；本文件为收口轮新件。rc 取进程退出码（-1=未正常退出）。',
  summary: {
    total: entries.length,
    passed: entries.filter((e) => e.rc === 0).length,
    failed: entries.filter((e) => e.rc !== 0).map((e) => ({ id: e.id, rc: e.rc })),
  },
  entries,
}
fs.writeFileSync(DETAIL, JSON.stringify(detail, null, 1) + '\n', 'utf8')
console.log('SUMMARY', JSON.stringify(detail.summary))
process.exit(detail.summary.failed.length === 0 ? 0 : 1)
