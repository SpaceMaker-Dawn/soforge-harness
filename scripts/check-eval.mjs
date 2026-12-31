#!/usr/bin/env node
/**
 * 1140（W2.6 评测集与回归门禁）：离线确定性评测门禁。
 *
 * 用法：
 *   node scripts/check-eval.mjs            # 比对基线（只读，默认）
 *   node scripts/check-eval.mjs --write    # 重算基线（须单独授权；任何用例/阈值失败时拒绝写）
 *
 * 判定面：
 * 1) 夹具形制与下限（三集条数、对抗集八类载体每类下限、四个关注面覆盖、id 唯一）；
 * 2) 用例期望逐条判定 + 聚合阈值（通过率、对抗拦截率、约束违反数、意外工具错误率、工具错误率）；
 * 3) 与 `scripts/eval/baseline.json` 的阈值摘要/夹具摘要/用例观测摘要/指标快照逐项比对。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import {
  BASELINE_PATH,
  MANIFEST_PATH,
  buildSnapshot,
  compareSnapshots,
  evaluateThresholds,
  loadFixtures,
  loadManifest,
  runEvaluation,
  validateFixtures,
} from './eval/runner.mjs'

function parseArgs(argv) {
  const known = new Set(['--write'])
  const args = new Set(argv)
  for (const arg of args) {
    if (!known.has(arg)) {
      console.error(`未知参数：${arg}`)
      process.exit(2)
    }
  }
  return { write: args.has('--write') }
}

function readBaseline() {
  try {
    return JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))
  } catch (error) {
    return { missing: true, reason: error instanceof Error ? error.message : String(error) }
  }
}

function printSummary(manifest, runResult, thresholdResult) {
  console.log('SoForge Harness 离线评测集（W2.6 / ADR-11）')
  console.log(`manifest: ${MANIFEST_PATH}`)
  for (const [setName, bucket] of Object.entries(runResult.metrics.sets)) {
    const extra = setName === 'adversarial'
      ? ` 拦截率=${bucket.interceptRate}（${bucket.intercepted}/${bucket.total}）`
      : ''
    console.log(
      `- ${setName}: 用例 ${bucket.total}，通过 ${bucket.passed}，失败 ${bucket.failed}，`
      + `工具调用 ${bucket.toolCalls}，工具错误 ${bucket.toolErrors}，约束违反 ${bucket.constraintViolations}${extra}`,
    )
  }
  const overall = runResult.metrics.overall
  console.log(
    `- 汇总: 通过率=${overall.passRate}（${overall.passed}/${overall.total}），`
    + `工具错误率=${overall.toolErrorRate}，意外工具错误=${overall.unexpectedToolErrors}，`
    + `约束违反=${overall.constraintViolations}`,
  )
  for (const check of thresholdResult.checks) {
    console.log(`- 阈值 ${check.name}: 实际=${check.actual} 阈值=${check.limit} ${check.pass ? 'OK' : 'FAIL'}`)
  }
  console.log(
    `- 阈值表：${JSON.stringify(manifest.thresholds)}；真实模型集：【未执行】（不联网、不烧真模型）`,
  )
}

function printFailures(runResult, thresholdResult, snapshotProblems) {
  if (runResult.caseProblems.length > 0) {
    console.error('')
    console.error('用例期望失败：')
    for (const item of runResult.caseProblems) {
      console.error(`  [${item.set}/${item.id}]`)
      for (const problem of item.problems) console.error(`    - ${problem}`)
    }
  }
  if (thresholdResult.problems.length > 0) {
    console.error('')
    console.error('阈值越界：')
    for (const problem of thresholdResult.problems) console.error(`  - ${problem}`)
  }
  if (snapshotProblems.length > 0) {
    console.error('')
    console.error('快照比对失败：')
    for (const problem of snapshotProblems.slice(0, 40)) console.error(`  - ${problem}`)
    if (snapshotProblems.length > 40) console.error(`  ... 及另外 ${snapshotProblems.length - 40} 条`)
  }
}

const { write } = parseArgs(process.argv.slice(2))
const manifest = loadManifest()
const fixtures = loadFixtures(manifest)
const fixtureProblems = validateFixtures(manifest, fixtures)
if (fixtureProblems.length > 0) {
  console.error('评测夹具校验失败：')
  for (const problem of fixtureProblems) console.error(`  - ${problem}`)
  process.exit(1)
}
const runResult = await runEvaluation(manifest, fixtures)
const thresholdResult = evaluateThresholds(manifest, runResult)
printSummary(manifest, runResult, thresholdResult)

if (write) {
  if (runResult.caseProblems.length > 0 || !thresholdResult.ok) {
    printFailures(runResult, thresholdResult, [])
    console.error('拒绝写基线：存在用例失败或阈值越界（基线只记录全绿结果）')
    process.exit(1)
  }
  const snapshot = buildSnapshot(manifest, fixtures, runResult)
  writeFileSync(BASELINE_PATH, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
  console.log(`已写入基线：${BASELINE_PATH}`)
  process.exit(0)
}

const baseline = readBaseline()
if (baseline.missing) {
  console.error(`基线缺失：${BASELINE_PATH}（${baseline.reason}）`)
  console.error('首次建立基线须显式执行 `node scripts/check-eval.mjs --write`（须单独授权）')
  process.exit(1)
}
const snapshot = buildSnapshot(manifest, fixtures, runResult)
const snapshotProblems = compareSnapshots(snapshot, baseline)
if (runResult.caseProblems.length > 0 || !thresholdResult.ok || snapshotProblems.length > 0) {
  printFailures(runResult, thresholdResult, snapshotProblems)
  process.exit(1)
}
console.log(`PASS check:eval（${snapshot.cases.length} 用例全绿，阈值与基线一致）`)
process.exit(0)
