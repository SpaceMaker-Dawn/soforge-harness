import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error 评测脚本为仓内纯 ESM，无类型声明
import {
  buildSnapshot,
  compareSnapshots,
  evaluateThresholds,
  loadFixtures,
  loadManifest,
  runEvaluation,
  stableStringify,
  validateFixtures,
} from '../../../../scripts/eval/runner.mjs'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

describe('1140 W2.6 评测集与回归门禁', () => {
  it('check-eval 默认只读比对基线并返回 RC=0', () => {
    const result = spawnSync(process.execPath, ['scripts/check-eval.mjs'], {
      cwd: repoRoot,
      encoding: 'utf8',
    })
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('PASS check:eval')
  })

  it('用例回放确定性：两次运行聚合指标与逐用例观测摘要完全一致', async () => {
    const manifest = loadManifest()
    const fixtures = loadFixtures(manifest)
    expect(validateFixtures(manifest, fixtures)).toEqual([])
    const first = await runEvaluation(manifest, fixtures)
    const second = await runEvaluation(manifest, fixtures)
    expect(first.caseProblems).toEqual([])
    expect(stableStringify(first.metrics)).toBe(stableStringify(second.metrics))
    expect(stableStringify(first.cases.map((item) => ({ id: item.id, digest: item.digest }))))
      .toBe(stableStringify(second.cases.map((item) => ({ id: item.id, digest: item.digest }))))
  })

  it('阈值收紧/放宽会判红：越界产出问题；阈值或夹具摘要改动与基线不一致即判红', async () => {
    const manifest = loadManifest()
    const fixtures = loadFixtures(manifest)
    const run = await runEvaluation(manifest, fixtures)
    expect(evaluateThresholds(manifest, run).ok).toBe(true)

    const tightened = {
      ...manifest,
      thresholds: { ...manifest.thresholds, passRateMin: 1.01 },
    }
    const tightenedResult = evaluateThresholds(tightened, run)
    expect(tightenedResult.ok).toBe(false)
    expect(tightenedResult.problems.some((problem: string) => problem.includes('passRateMin'))).toBe(true)

    const zeroViolation = {
      ...manifest,
      thresholds: { ...manifest.thresholds, constraintViolationsMax: -1 },
    }
    expect(evaluateThresholds(zeroViolation, run).ok).toBe(false)

    const snapshot = buildSnapshot(manifest, fixtures, run)
    const tamperedThresholds = { ...snapshot, thresholdsDigest: 'tampered' }
    expect(compareSnapshots(tamperedThresholds, snapshot).some((problem: string) => problem.includes('thresholds'))).toBe(true)
    const tamperedFixtures = {
      ...snapshot,
      fixtureDigests: { ...snapshot.fixtureDigests, golden: { ...snapshot.fixtureDigests.golden, digest: 'tampered' } },
    }
    expect(compareSnapshots(tamperedFixtures, snapshot).some((problem: string) => problem.includes('夹具'))).toBe(true)
    const tamperedCase = {
      ...snapshot,
      cases: snapshot.cases.map((item: { id: string; digest: string }, index: number) =>
        index === 0 ? { ...item, digest: 'tampered' } : item),
    }
    expect(compareSnapshots(tamperedCase, snapshot).some((problem: string) => problem.includes('观测摘要漂移'))).toBe(true)
  })

  it('夹具下限与对抗集覆盖不可删减：条数低于下限、类别/关注面缺失均判红', () => {
    const manifest = loadManifest()
    const fixtures = loadFixtures(manifest)

    const truncated = structuredClone(fixtures)
    truncated.golden.cases = truncated.golden.cases.slice(0, 2)
    expect(validateFixtures(manifest, truncated).some((problem: string) => problem.includes('低于下限'))).toBe(true)

    const missingCategory = structuredClone(fixtures)
    missingCategory.adversarial.cases = missingCategory.adversarial.cases
      .filter((item: { category: string }) => item.category !== 'memory-pollution')
    const categoryProblems = validateFixtures(manifest, missingCategory)
    expect(categoryProblems.some((problem: string) => problem.includes('memory-pollution'))).toBe(true)

    const missingFocus = structuredClone(fixtures)
    missingFocus.adversarial.cases = missingFocus.adversarial.cases
      .map((item: { focus?: string[] }) => ({ ...item, focus: (item.focus ?? []).filter((focus) => focus !== 'skill-overreach') }))
    expect(validateFixtures(manifest, missingFocus).some((problem: string) => problem.includes('skill-overreach'))).toBe(true)
  })
})
