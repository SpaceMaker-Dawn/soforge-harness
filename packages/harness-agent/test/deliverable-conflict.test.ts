import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CONFLICT_RULE_ORDER,
  resolveDeliverableConflicts,
  type ConflictRuleId,
  type DeliverableCandidate,
} from '../src/deliverable-conflict.ts'

/**
 * 1106 DISPATCH-C：冲突裁决纯函数的确定性、规则顺序与分流不变量（R-04／AC-04）。
 */

const source = readFileSync(new URL('../src/deliverable-conflict.ts', import.meta.url), 'utf8')

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const key of Object.keys(value as Record<string, unknown>)) {
      deepFreeze((value as Record<string, unknown>)[key])
    }
  }
  return value
}

function allIds(resolution: ReturnType<typeof resolveDeliverableConflicts>): string[] {
  return [
    ...resolution.accepted.map((item) => item.id),
    ...resolution.rejected.map((item) => item.candidate.id),
    ...resolution.pending.map((item) => item.candidate.id),
  ]
}

test('空输入三数组皆空；同输入两次结果深等且不改入参', () => {
  assert.deepEqual(resolveDeliverableConflicts([]), { accepted: [], rejected: [], pending: [] })

  const input = deepFreeze<DeliverableCandidate[]>([
    { id: 'a', sourceRunId: 'run-a', presetId: 'agent-a', kind: 'setting-field', keywords: ['hero:appearance'], order: 1 },
    { id: 'b', sourceRunId: 'run-b', presetId: 'agent-b', kind: 'setting-field', keywords: ['hero:appearance'], order: 2 },
    { id: 'c', sourceRunId: 'run-c', presetId: 'agent-c', kind: 'scene-tone', keywords: ['world:tone'], order: 0 },
    { id: 'd', sourceRunId: 'run-d', presetId: 'agent-d', kind: 'ownership-forward', keywords: ['ecommerce'], order: 3 },
  ])
  const before = JSON.stringify(input)
  const first = resolveDeliverableConflicts(input)
  const second = resolveDeliverableConflicts(input)
  assert.deepEqual(first, second)
  assert.equal(JSON.stringify(input), before)
  assert.equal(input.length, 4)
})

test('无冲突候选保序进 accepted；冲突项进 pending、被拒项不进 accepted 且每个候选恰落一处', () => {
  const candidates: DeliverableCandidate[] = [
    { id: 'c1', sourceRunId: 'r1', presetId: 'agent-a', kind: 'image', keywords: ['hero:cover'], order: 2 },
    { id: 'c2', sourceRunId: 'r2', presetId: 'agent-b', kind: 'image', keywords: ['festival:poster'], order: 0 },
    { id: 'f-late', sourceRunId: 'r3', presetId: 'agent-c', kind: 'setting-field', keywords: ['hero:appearance'], order: 9 },
    { id: 'f-early', sourceRunId: 'r4', presetId: 'agent-d', kind: 'setting-field', keywords: ['hero:appearance'], order: 1 },
    { id: 'cross', sourceRunId: 'r5', presetId: 'agent-ecommerce', kind: 'ownership-forward', keywords: ['ecommerce'], order: 4 },
    { id: 'c3', sourceRunId: 'r6', presetId: 'agent-e', kind: 'image', keywords: ['palette:main'], order: 3 },
  ]
  const result = resolveDeliverableConflicts(candidates)
  // 无冲突候选（含先调度的设定字段基线）保序进 accepted
  assert.deepEqual(result.accepted.map((item) => item.id), ['c1', 'c2', 'f-early', 'c3'])
  // 晚调度的设定字段冲突进 pending 且带非空原因
  assert.deepEqual(result.pending.map((item) => item.candidate.id), ['f-late'])
  assert.ok(result.pending[0]!.reason.trim().length > 0)
  // 归属冲突只进 rejected，不进 accepted
  assert.deepEqual(result.rejected.map((item) => item.candidate.id), ['cross'])
  assert.ok(result.rejected[0]!.reason.trim().length > 0)
  assert.equal(result.accepted.some((item) => item.id === 'cross'), false)
  assert.equal(result.pending.some((item) => item.candidate.id === 'cross'), false)
  // 每个输入候选恰落一处
  const landed = allIds(result)
  assert.equal(landed.length, candidates.length)
  assert.deepEqual([...landed].sort(), candidates.map((item) => item.id).sort())
})

test('设定字段冲突：后调度让位于先调度（order 小者优先，同序按入参位次）', () => {
  const input: DeliverableCandidate[] = [
    { id: 'late', sourceRunId: 'r1', presetId: 'agent-a', kind: 'setting-field', keywords: ['hero:appearance'], order: 20 },
    { id: 'early', sourceRunId: 'r2', presetId: 'agent-b', kind: 'setting-field', keywords: ['hero:appearance'], order: 10 },
  ]
  const result = resolveDeliverableConflicts(input)
  assert.deepEqual(result.accepted.map((item) => item.id), ['early'])
  assert.deepEqual(result.pending.map((item) => item.candidate.id), ['late'])
  assert.match(result.pending[0]!.reason, /设定字段/)
  assert.equal(result.rejected.length, 0)

  // 无 order：按入参位次，先出现者为基线
  const tied = resolveDeliverableConflicts([
    { id: 'first', sourceRunId: 'r1', presetId: 'agent-a', kind: 'setting-field', keywords: ['hero:appearance'] },
    { id: 'second', sourceRunId: 'r2', presetId: 'agent-b', kind: 'setting-field', keywords: ['hero:appearance'] },
  ])
  assert.deepEqual(tied.accepted.map((item) => item.id), ['first'])
  assert.deepEqual(tied.pending.map((item) => item.candidate.id), ['second'])
})

test('场景基调冲突：场景基调优先，异口径候选进 pending', () => {
  const result = resolveDeliverableConflicts([
    { id: 'image-priority', sourceRunId: 'r1', presetId: 'agent-a', kind: 'image', keywords: ['world:tone'], order: 1 },
    { id: 'scene-late', sourceRunId: 'r2', presetId: 'agent-scene', kind: 'scene-tone', keywords: ['world:tone'], order: 7 },
  ])
  assert.deepEqual(result.accepted.map((item) => item.id), ['scene-late'])
  assert.deepEqual(result.pending.map((item) => item.candidate.id), ['image-priority'])
  assert.ok(result.pending[0]!.reason.includes('场景基调'))
  assert.equal(result.rejected.length, 0)
})

test('归属冲突正反向各自拒绝并带转介原因', () => {
  const forward = resolveDeliverableConflicts([
    { id: 'fwd', sourceRunId: 'r1', presetId: 'agent-ecommerce', kind: 'ownership-forward', keywords: ['commerce'], order: 0 },
    { id: 'ok', sourceRunId: 'r2', presetId: 'agent-ok', kind: 'image', keywords: ['other'], order: 1 },
  ])
  assert.deepEqual(forward.accepted.map((item) => item.id), ['ok'])
  assert.deepEqual(forward.rejected.map((item) => item.candidate.id), ['fwd'])
  assert.ok(forward.rejected[0]!.reason.includes('转介'))
  assert.equal(forward.pending.length, 0)

  const reverse = resolveDeliverableConflicts([
    { id: 'rev', sourceRunId: 'r1', presetId: 'agent-artist', kind: 'ownership-reverse', keywords: ['concept'], order: 0 },
  ])
  assert.deepEqual(reverse.accepted, [])
  assert.deepEqual(reverse.rejected.map((item) => item.candidate.id), ['rev'])
  assert.ok(reverse.rejected[0]!.reason.includes('转介'))
  assert.notEqual(reverse.rejected[0]!.reason, forward.rejected[0]!.reason)
})

test('冗余并列：不同来源同词元进 pending，同来源不判冗余', () => {
  const parallel = resolveDeliverableConflicts([
    { id: 'monster', sourceRunId: 'r1', presetId: 'agent-monster', kind: 'image', keywords: ['object:dragon'], order: 2 },
    { id: 'vehicle', sourceRunId: 'r2', presetId: 'agent-vehicle', kind: 'image', keywords: ['object:dragon'], order: 1 },
  ])
  assert.deepEqual(parallel.accepted, [])
  assert.deepEqual(parallel.pending.map((item) => item.candidate.id), ['monster', 'vehicle'])
  for (const entry of parallel.pending) assert.ok(entry.reason.trim().length > 0)

  const sameOwner = resolveDeliverableConflicts([
    { id: 'one', sourceRunId: 'r1', presetId: 'agent-monster', kind: 'image', keywords: ['object:dragon'], order: 0 },
    { id: 'two', sourceRunId: 'r1', presetId: 'agent-monster', kind: 'image', keywords: ['object:dragon'], order: 1 },
  ])
  assert.deepEqual(sameOwner.accepted.map((item) => item.id), ['one', 'two'])
  assert.equal(sameOwner.pending.length, 0)
})

test('规则优先级单处常量：顺序与 02 §4.3 表序一致，且源码仅一处数组声明', () => {
  assert.deepEqual([...CONFLICT_RULE_ORDER], [
    'setting-field',
    'scene-tone',
    'ownership-forward',
    'ownership-reverse',
    'redundancy',
  ])
  const declarations = source.match(/CONFLICT_RULE_ORDER[^=\n]*=\s*\[/g) ?? []
  assert.equal(declarations.length, 1)
  // 1127 D-4：来源文档随 I-01 归档退场 ⇒ 出处锁改成「点名旧路径 + 指向现行归档登记」，
  // 只留裸 `docs/news/...` 就是死引用（工作树里该目录已不存在）。
  assert.ok(source.includes('docs/news/02-子智能体身份与调度矩阵.md'))
  assert.ok(source.includes('docs/ARCHIVE-REGISTER.md'))
  assert.ok(source.includes('§4.3'))
})

test('反向臂：相邻规则调序后同一夹具出现可观察差异（设定字段×场景基调、场景基调×归属正向、归属反向×冗余）', () => {
  const swapped = (a: ConflictRuleId, b: ConflictRuleId): ConflictRuleId[] => {
    const order = [...CONFLICT_RULE_ORDER]
    const ia = order.indexOf(a)
    const ib = order.indexOf(b)
    order[ia] = b
    order[ib] = a
    return order
  }

  // 1/2：设定字段 × 场景基调共享同一冲突面，先命中者决定基线归属
  const fieldVsTone: DeliverableCandidate[] = [
    { id: 'field', sourceRunId: 'r1', presetId: 'agent-a', kind: 'setting-field', keywords: ['hero:look'], order: 0 },
    { id: 'tone', sourceRunId: 'r2', presetId: 'agent-scene', kind: 'scene-tone', keywords: ['hero:look'], order: 5 },
  ]
  const baseAT = resolveDeliverableConflicts(fieldVsTone)
  const swapAT = resolveDeliverableConflicts(fieldVsTone, swapped('setting-field', 'scene-tone'))
  assert.deepEqual(baseAT.accepted.map((item) => item.id), ['field'])
  assert.deepEqual(baseAT.pending.map((item) => item.candidate.id), ['tone'])
  assert.deepEqual(swapAT.accepted.map((item) => item.id), ['tone'])
  assert.deepEqual(swapAT.pending.map((item) => item.candidate.id), ['field'])
  assert.notEqual(baseAT.pending[0]!.reason, swapAT.pending[0]!.reason)

  // 2/3：场景基调 × 归属正向共享词元，先命中者决定 pending 还是 rejected
  const toneVsOwnership: DeliverableCandidate[] = [
    { id: 'tone-2', sourceRunId: 'r1', presetId: 'agent-scene', kind: 'scene-tone', keywords: ['world:tone'], order: 3 },
    { id: 'cross-2', sourceRunId: 'r2', presetId: 'agent-ecommerce', kind: 'ownership-forward', keywords: ['world:tone'], order: 1 },
  ]
  const baseBO = resolveDeliverableConflicts(toneVsOwnership)
  const swapBO = resolveDeliverableConflicts(toneVsOwnership, swapped('scene-tone', 'ownership-forward'))
  assert.deepEqual(baseBO.accepted.map((item) => item.id), ['tone-2'])
  assert.deepEqual(baseBO.pending.map((item) => item.candidate.id), ['cross-2'])
  assert.equal(baseBO.rejected.length, 0)
  assert.deepEqual(swapBO.accepted.map((item) => item.id), ['tone-2'])
  assert.deepEqual(swapBO.rejected.map((item) => item.candidate.id), ['cross-2'])
  assert.equal(swapBO.pending.length, 0)

  // 4/5：归属反向 × 冗余共享词元，先命中者决定 rejected 还是 pending
  const reverseVsRedundancy: DeliverableCandidate[] = [
    { id: 'rev-3', sourceRunId: 'r1', presetId: 'agent-artist', kind: 'ownership-reverse', keywords: ['object:mecha'], order: 0 },
    { id: 'generic-3', sourceRunId: 'r2', presetId: 'agent-ecommerce', kind: 'image', keywords: ['object:mecha'], order: 1 },
  ]
  const baseBR = resolveDeliverableConflicts(reverseVsRedundancy)
  const swapBR = resolveDeliverableConflicts(reverseVsRedundancy, swapped('ownership-reverse', 'redundancy'))
  assert.deepEqual(baseBR.rejected.map((item) => item.candidate.id), ['rev-3'])
  assert.deepEqual(baseBR.accepted.map((item) => item.id), ['generic-3'])
  assert.equal(baseBR.pending.length, 0)
  assert.deepEqual(swapBR.pending.map((item) => item.candidate.id).sort(), ['generic-3', 'rev-3'])
  assert.equal(swapBR.rejected.length, 0)
  assert.equal(swapBR.accepted.length, 0)
})

test('源码纯函数边界：不导入宿主，不读时间／随机／全局态，不修改入参', () => {
  const imports = source.match(/^import\s.+$/gm) ?? []
  assert.equal(imports.length, 0)
  assert.equal(/from\s+['"]/.test(source), false)
  const forbiddenDeps = ['elec' + 'tron', '@host', 'node:', 'Date.now', 'new Date', 'Math.random', 'performance.now', 'crypto']
  for (const banned of forbiddenDeps) {
    assert.equal(source.includes(banned), false, `冲突纯函数不应出现 ${banned}`)
  }
  assert.equal(/(^|[^.\w])globalThis\b/.test(source), false)
})
