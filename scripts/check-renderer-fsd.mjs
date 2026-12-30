#!/usr/bin/env node
/**
 * 渲染层 FSD 边界判据（docs/monorepo/03-边界判据与门禁接入.md 的 R-FSD-01..09）。
 *
 * 与 scripts/check-package-boundaries.mjs 并列、扫描面不重叠：本脚本只扫
 * apps/desktop/src/renderer/src/，管渲染层内部的 FSD 六层；跨包/宿主隔离归前者。
 *
 * 规则：
 *   R-FSD-01 层级方向：跨层导入必须 rank(from) > rank(to)（app 6 / pages 5 / widgets 4 / features 3 / entities 2 / shared 1）
 *   R-FSD-02 同层跨 slice 禁止互引
 *   R-FSD-03 公共 API：跨 slice/跨层导入只能到 slice 根或层根，禁止深层路径
 *   R-FSD-04 顶层目录闭集：只允许六层目录 + 白名单顶层文件
 *   R-FSD-05 相对路径卫生：跨层/跨 slice 禁止 `../` 相对导入，必须 `@/` 别名
 *   R-FSD-06 数据进入点：`@core` 只允许 shared/api/** 与 slice 的 api/** 段；禁止 @soforge/*、electron、host/*
 *   R-FSD-07 样式作用域：slice 内不得新增非 .module.css 文件，不得 import 全局 .css
 *   R-FSD-08 外部白名单：soforge-design 只允许 shared/ui/** 与 app/**
 *   R-FSD-09 slice 根 index.ts 只做 re-export（无函数/常量/类定义）
 *
 * 迁移期基线：scripts/renderer-fsd-baseline.json（只缩不增）。键＝`相对路径|规则号`。
 *   node scripts/check-renderer-fsd.mjs                  # 检查（退出码 0 通过 / 1 违规 / 2 运行错误）
 *   node scripts/check-renderer-fsd.mjs --write-baseline # 按现盘重写基线（仅迁移批允许，逐条带原因）
 *   node scripts/check-renderer-fsd.mjs --verbose        # 打印每条基线豁免
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

const ROOT = process.cwd()
const RENDERER_SRC = join(ROOT, 'apps', 'desktop', 'src', 'renderer', 'src')
const BASELINE_PATH = join(ROOT, 'scripts', 'renderer-fsd-baseline.json')
const LAYERS = ['app', 'pages', 'widgets', 'features', 'entities', 'shared']
const RANK = { app: 6, pages: 5, widgets: 4, features: 3, entities: 2, shared: 1 }
const ALLOWED_TOP_FILES = new Set(['main.tsx', 'App.tsx', 'crash.ts', 'env.d.ts'])
const SOURCE_EXT = /\.(ts|tsx|js|mjs|cjs)$/
const SKIP_DIRS = new Set(['node_modules', 'dist', 'out', 'coverage', '.vite'])
const args = new Set(process.argv.slice(2))
const WRITE_BASELINE = args.has('--write-baseline')
const VERBOSE = args.has('--verbose')

const violations = []

function posix(p) {
  return p.split(sep).join('/')
}

function relOf(abs) {
  return posix(relative(ROOT, abs))
}

function walk(dir, visitor) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(dir, name)
    const stat = statSync(full)
    if (stat.isDirectory()) walk(full, visitor)
    else visitor(full)
  }
}

/** 去注释，避免文档示例误命中（与 check-package-boundaries.mjs 同形制：语句级近似）。 */
function stripComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1')
}

const SPEC_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s+)?['"]([^'"]+)['"]/g

function specifiersOf(text) {
  const found = []
  const body = stripComments(text)
  let m
  while ((m = SPEC_RE.exec(body)) !== null) found.push(m[1])
  return found
}

function relToRenderer(abs) {
  const rel = relative(RENDERER_SRC, abs)
  if (rel.startsWith('..') || rel.startsWith(sep + '..')) return null
  return posix(rel)
}

function classify(relInRenderer) {
  const segs = relInRenderer.split('/')
  const layer = LAYERS.includes(segs[0]) ? segs[0] : null
  const slice = layer ? (segs[1] ?? '') : null
  return { layer, slice, segs }
}

function resolveSpecifier(fromAbs, spec) {
  if (spec === '@' || spec.startsWith('@/')) {
    const rest = spec === '@' ? '' : spec.slice(2)
    if (rest === 'runtime') return join(RENDERER_SRC, 'runtime', 'index.ts')
    return join(RENDERER_SRC, rest)
  }
  if (spec.startsWith('./') || spec.startsWith('../')) return resolve(dirname(fromAbs), spec)
  return null
}

/** R-FSD-06 进入点：@core 允许的位置＝shared/api/** 或 <layer>/<slice>/api/**（迁移期也认顶层 api/）。 */
function isAllowedCoreEntry(relInRenderer) {
  const segs = relInRenderer.split('/')
  if (segs[0] === 'shared' && segs[1] === 'api') return true
  if (segs[0] === 'api') return true
  return segs.length >= 4 && segs[2] === 'api'
}

function isAllowedDesignSystemEntry(relInRenderer) {
  const segs = relInRenderer.split('/')
  return (segs[0] === 'shared' && segs[1] === 'ui') || segs[0] === 'app'
}

function checkTopLevel() {
  for (const name of readdirSync(RENDERER_SRC)) {
    if (SKIP_DIRS.has(name)) continue
    const full = join(RENDERER_SRC, name)
    const stat = statSync(full)
    const rel = relOf(full)
    if (stat.isDirectory()) {
      if (!LAYERS.includes(name)) {
        violations.push({ file: rel, rule: 'R-FSD-04', message: `渲染层顶层目录不在六层闭集（app/pages/widgets/features/entities/shared）：${name}/` })
      }
    } else if (SOURCE_EXT.test(name) || name.endsWith('.css')) {
      if (!ALLOWED_TOP_FILES.has(name)) {
        violations.push({ file: rel, rule: 'R-FSD-04', message: `渲染层顶层文件不在白名单（main.tsx/App.tsx/crash.ts/env.d.ts）：${name}` })
      }
    }
  }
}

function checkIndexReexport(abs, relInRenderer) {
  const segs = relInRenderer.split('/')
  // slice 根与层根同为「深度 2 的 index.ts」（layer/index.ts 或 layer/slice/index.ts）；
  // 迁移前顶层目录（runtime/i18n/ui/layouts）就是层根先例，一并检查，不要求目录已在六层闭集内。
  const isRootIndex = segs.length === 2 && segs[1] === 'index.ts'
  if (!isRootIndex) return
  const body = stripComments(readFileSync(abs, 'utf8'))
  const logic = /^\s*(?:export\s+)?(?:async\s+)?(?:function|const|let|var|class)\s/m.exec(body)
  if (logic) {
    violations.push({ file: relOf(abs), rule: 'R-FSD-09', message: `slice/层根 index.ts 只做 re-export，不写定义：${logic[0].trim()}` })
  }
}

function checkSource(abs) {
  const relInRenderer = relToRenderer(abs)
  if (relInRenderer === null) return
  const src = classify(relInRenderer)
  const text = readFileSync(abs, 'utf8')
  const rel = relOf(abs)

  checkIndexReexport(abs, relInRenderer)

  for (const spec of specifiersOf(text)) {
    // 外部与数据边界
    if (spec === '@core' || spec.startsWith('@core/')) {
      if (!isAllowedCoreEntry(relInRenderer)) {
        violations.push({ file: rel, rule: 'R-FSD-06', message: `@core 只允许在 shared/api 或 slice 的 api/ 段导入：${spec}` })
      }
      continue
    }
    if (spec.startsWith('@soforge/') || spec === 'electron' || spec.startsWith('host/')) {
      violations.push({ file: rel, rule: 'R-FSD-06', message: `渲染层禁止直连能力包/宿主/electron：${spec}` })
      continue
    }
    if (spec === 'soforge-design' || spec.startsWith('soforge-design/')) {
      if (!isAllowedDesignSystemEntry(relInRenderer)) {
        violations.push({ file: rel, rule: 'R-FSD-08', message: `soforge-design 只允许 shared/ui 与 app 导入：${spec}` })
      }
      continue
    }
    if (spec === '@desktop/shared' || spec.startsWith('@desktop/shared/')) continue
    if (spec.endsWith('.css') && !spec.endsWith('.module.css')) {
      const segs = relInRenderer.split('/')
      const isGlobalStyleEntry = segs[0] === 'app' && segs[1] === 'styles'
      if (src.layer && !isGlobalStyleEntry) {
        violations.push({ file: rel, rule: 'R-FSD-07', message: `slice 内不得 import 全局 .css：${spec}` })
      }
      continue
    }

    const targetAbs = resolveSpecifier(abs, spec)
    if (!targetAbs) continue
    const targetRel = relToRenderer(targetAbs)
    if (targetRel === null) continue
    const tgt = classify(targetRel)
    if (!src.layer || !tgt.layer) continue

    const crossSlice = src.layer !== tgt.layer || src.slice !== tgt.slice
    if (crossSlice && (spec.startsWith('../') || spec.startsWith('./'))) {
      violations.push({ file: rel, rule: 'R-FSD-05', message: `跨层/跨 slice 禁止相对导入（用 @/ 别名）：${spec}` })
    }
    if (tgt.segs.length > 2) {
      violations.push({ file: rel, rule: 'R-FSD-03', message: `深层路径导入（只允许 slice 根/层根公共 API）：${spec}` })
    }
    if (tgt.layer === src.layer && tgt.slice !== src.slice) {
      violations.push({ file: rel, rule: 'R-FSD-02', message: `同层跨 slice 禁止互引：${spec}` })
    }
    if (RANK[src.layer] < RANK[tgt.layer]) {
      violations.push({ file: rel, rule: 'R-FSD-01', message: `层级方向违规（下层不得引用上层）：${spec}` })
    }
  }
}

function checkCss(abs) {
  const relInRenderer = relToRenderer(abs)
  if (relInRenderer === null) return
  const segs = relInRenderer.split('/')
  if (!LAYERS.includes(segs[0])) return
  const isModule = abs.endsWith('.module.css')
  const isGlobalStyleEntry = segs[0] === 'app' && segs[1] === 'styles'
  if (!isModule && !isGlobalStyleEntry) {
    violations.push({ file: relOf(abs), rule: 'R-FSD-07', message: 'slice 内不得新增非 .module.css 样式文件（全局样式只允许 app/styles/）' })
  }
}

if (!existsSync(RENDERER_SRC)) {
  console.error('未找到渲染层目录：apps/desktop/src/renderer/src')
  process.exit(2)
}

checkTopLevel()
let scanned = 0
walk(RENDERER_SRC, (abs) => {
  if (SOURCE_EXT.test(abs)) {
    scanned += 1
    checkSource(abs)
  } else if (abs.endsWith('.css')) {
    checkCss(abs)
  }
})

const keyOf = (v) => `${v.file}|${v.rule}`

if (WRITE_BASELINE) {
  const seen = new Map()
  for (const v of violations) {
    if (!seen.has(keyOf(v))) seen.set(keyOf(v), { file: v.file, rule: v.rule, reason: `迁移前存量（P1 基线，随 P2/P3 收敛）：${v.message}` })
  }
  const entries = [...seen.values()].sort((a, b) => `${a.file}|${a.rule}`.localeCompare(`${b.file}|${b.rule}`))
  writeFileSync(BASELINE_PATH, JSON.stringify({ version: 1, entries }, null, 2) + '\n', 'utf8')
  console.log(`已写入基线：${relOf(BASELINE_PATH)}（${entries.length} 条，扫描 ${scanned} 文件）`)
  process.exit(0)
}

const baseline = new Map()
if (existsSync(BASELINE_PATH)) {
  try {
    const parsed = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))
    for (const entry of parsed.entries ?? []) baseline.set(`${entry.file}|${entry.rule}`, entry)
  } catch (error) {
    console.error(`基线文件解析失败：${relOf(BASELINE_PATH)}：${error instanceof Error ? error.message : String(error)}`)
    process.exit(2)
  }
}

const fresh = []
const exempt = []
for (const v of violations) {
  if (baseline.has(keyOf(v))) exempt.push(v)
  else fresh.push(v)
}

if (VERBOSE) {
  for (const v of exempt) console.log(`  [基线豁免] ${v.file}: ${v.rule} ${v.message}`)
}
for (const entry of baseline.values()) {
  const still = violations.some((v) => keyOf(v) === `${entry.file}|${entry.rule}`)
  if (!still) console.log(`  [基线可删] ${entry.file}: ${entry.rule}（违规已消失，迁移批请删除该基线条目）`)
}

if (fresh.length > 0) {
  console.error(`渲染层 FSD 检查失败（新增违规 ${fresh.length} 项，基线豁免 ${exempt.length} 项）：`)
  for (const v of fresh) console.error(`  - ${v.file}: ${v.rule} ${v.message}`)
  process.exit(1)
}

console.log(`渲染层 FSD 检查通过：扫描 ${scanned} 个源文件 + 渲染层 css；新增违规 0，基线豁免 ${exempt.length} 项（基线条目 ${baseline.size} 条，只缩不增）。`)
