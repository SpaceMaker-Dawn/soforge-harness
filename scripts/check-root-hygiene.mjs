#!/usr/bin/env node
/**
 * 根目录纪律（铁律）复算：仓库根目录条目是闭集，白名单外的文件/目录一律报红。
 *
 * 允许的根级条目分两类：
 * 1. 入库白名单 TRACKED_ALLOW：仓结构本身，新增须先改本表并在 AGENTS.md §3「根目录纪律」登记归属；
 * 2. 本机忽略目录 LOCAL_ALLOW：运行时/构建/工具产物，必须已在 .gitignore 列明，不入库。
 * 其余条目——临时脚本、导出文件、素材、截图、品牌/设计源文件、随手命名文件、未登记顶层目录——均属违规。
 *
 * 只读脚本：不改盘、不删文件。退出码 0＝根目录干净，1＝有白名单外条目。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** 入库白名单（根级）。 */
const TRACKED_ALLOW = new Set([
  '.agents',
  '.gitignore',
  '.oxlintrc.json',
  'AGENTS.md',
  'README.md',
  'apps',
  'config',
  'core',
  'docs',
  'design', // 仅 design/harness/ 桌面端设计稿（2027-01-01 用户指定输出位，见 AGENTS.md §3）
  'gates',
  'host',
  'packages',
  'scripts',
  'package.json',
  'package-lock.json',
])

/** 本机忽略目录（根级，不入库；必须在 .gitignore 列明）。 */
const LOCAL_ALLOW = new Set([
  '.git',
  '.workbuddy',
  '.workbuddy-ai',
  'node_modules',
  'dist',
  'build',
  'out',
  'tmp',
  'coverage',
  'logs',
])

function isDirectory(path) {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function isEmptyDirectory(path) {
  try {
    return isDirectory(path) && readdirSync(path).length === 0
  } catch {
    return false
  }
}

const gitignoreLines = new Set(
  readFileSync(join(ROOT, '.gitignore'), 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#')),
)

const violations = []

for (const entry of readdirSync(ROOT, { withFileTypes: true })) {
  const name = entry.name
  const path = join(ROOT, name)
  if (TRACKED_ALLOW.has(name)) continue
  if (LOCAL_ALLOW.has(name)) {
    if (name === '.git') continue
    const ignored = gitignoreLines.has(`${name}/`) || gitignoreLines.has(name)
    if (!ignored) {
      violations.push({ name, kind: 'dir', reason: '本机忽略目录未在 .gitignore 列明（见 LOCAL_ALLOW）' })
    }
    continue
  }
  if (isDirectory(path)) {
    violations.push({
      name,
      kind: 'dir',
      reason: isEmptyDirectory(path) ? '未登记顶层目录（空目录，未入库）' : '未登记顶层目录',
    })
  } else {
    violations.push({ name, kind: 'file', reason: '白名单外的根级文件' })
  }
}

if (violations.length === 0) {
  console.log('[root-hygiene] PASS：根目录条目全在闭集白名单内。')
  process.exit(0)
}

console.error(`[root-hygiene] FAIL：根目录有 ${violations.length} 项白名单外条目（AGENTS.md §3「根目录纪律」）：`)
for (const item of violations) {
  console.error(`  - ${item.name}${item.kind === 'dir' ? '/' : ''}  （${item.reason}）`)
}
console.error(
  '[root-hygiene] 处置：临时文件进 tmp/；要入库的资产按归属落包/客户端/文档目录；' +
    '过期物直接删除（docs/archive/ 已于 2027-01-01 清空，仓内不再保留归档面）；确属新顶层结构须先登记 AGENTS.md §3 与本脚本白名单。',
)
process.exit(1)
