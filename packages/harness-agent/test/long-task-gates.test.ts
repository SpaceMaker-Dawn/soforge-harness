import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  LONG_TASK_GATE_ARTIFACT_TOOL_IDS,
  classifyLongTaskGate,
  longTaskGatePlanProblems,
} from '../src/long-task-gates.ts'

/**
 * Agent Long Task：确认门落单元边界判据（纯函数）。
 * 三臂：0 门红／边界不在闭集红（门落单元中间）／≥1 门合法；运行面按活动单元与工具类别裁决。
 */

test('声明面三臂：0 门红；边界不在 before/after（门落中间）红；≥1 枚合法', () => {
  assert.match(longTaskGatePlanProblems(undefined).join('；'), /确认门为 0/)
  assert.match(longTaskGatePlanProblems(null).join('；'), /确认门为 0/)
  assert.deepEqual(longTaskGatePlanProblems([]).some((item) => /确认门为 0/.test(item)), true)
  assert.match(longTaskGatePlanProblems('x' as never).join('；'), /必须是数组/)

  const mid = longTaskGatePlanProblems([{ key: 'gate-1', unitKey: 'item-1', boundary: 'mid-unit' }])
  assert.ok(mid.some((item) => /边界不合法/.test(item) && /before-unit \/ after-unit/.test(item)))
  assert.ok(mid.some((item) => /不得落在单元中间/.test(item)))

  assert.deepEqual(longTaskGatePlanProblems([{ key: 'gate-1', unitKey: 'item-1', boundary: 'before-unit' }]), [])
  assert.deepEqual(longTaskGatePlanProblems([
    { key: 'gate-1', unitKey: 'item-1', boundary: 'before-unit' },
    { key: 'gate-2', unitKey: 'item-1', boundary: 'after-unit' },
  ]), [])
})

test('声明面：同一单元同一边界最多 1 枚确认门；key 重复与缺 unitKey 拒绝', () => {
  const dupSlot = longTaskGatePlanProblems([
    { key: 'gate-1', unitKey: 'item-1', boundary: 'after-unit' },
    { key: 'gate-2', unitKey: 'item-1', boundary: 'after-unit' },
  ])
  assert.ok(dupSlot.some((item) => /单元 item-1 的 after-unit 边界最多 1 个确认门/.test(item)))
  const dupKey = longTaskGatePlanProblems([
    { key: 'gate-1', unitKey: 'item-1', boundary: 'before-unit' },
    { key: 'gate-1', unitKey: 'item-2', boundary: 'before-unit' },
  ])
  assert.ok(dupKey.some((item) => /确认门 key 重复/.test(item)))
  const noUnit = longTaskGatePlanProblems([{ key: 'gate-1', boundary: 'before-unit' }])
  assert.ok(noUnit.some((item) => /缺少所属单元/.test(item)))
})

test('运行面：非确认调用不构成门；无活动单元＝开始前边界；产物工具在活动单元中＝完成后边界', () => {
  assert.deepEqual(
    classifyLongTaskGate({ toolId: 'write_article', asksConfirmation: false, activeUnitKey: 'item-1' }),
    { ok: true, gate: false },
  )
  assert.deepEqual(
    classifyLongTaskGate({ toolId: 'skill_load', asksConfirmation: true, activeUnitKey: null, nextPendingUnitKey: 'item-1' }),
    { ok: true, gate: true, boundary: 'before-unit', unitKey: 'item-1' },
  )
  assert.deepEqual(
    classifyLongTaskGate({ toolId: 'write_article', asksConfirmation: true, activeUnitKey: 'item-1' }),
    { ok: true, gate: true, boundary: 'after-unit', unitKey: 'item-1' },
  )
  assert.ok(LONG_TASK_GATE_ARTIFACT_TOOL_IDS.includes('image.t2i'))
  assert.deepEqual(
    classifyLongTaskGate({ toolId: 'image.t2i', asksConfirmation: true, activeUnitKey: 'item-1' }),
    { ok: true, gate: true, boundary: 'after-unit', unitKey: 'item-1' },
  )
})

test('运行面：活动单元执行中非产物工具要求确认 → 门落单元中间拒绝；可覆盖产物工具集合', () => {
  const rejected = classifyLongTaskGate({ toolId: 'custom.ask', asksConfirmation: true, activeUnitKey: 'item-1' })
  assert.equal(rejected.ok, false)
  if (rejected.ok) return
  assert.match(rejected.problem, /落在交付单元 item-1 中间/)
  assert.match(rejected.problem, /不是交付产物工具/)

  const overridden = classifyLongTaskGate({
    toolId: 'custom.ask',
    asksConfirmation: true,
    activeUnitKey: 'item-1',
    artifactToolIds: ['custom.ask'],
  })
  assert.deepEqual(overridden, { ok: true, gate: true, boundary: 'after-unit', unitKey: 'item-1' })
  // 同一工具在无活动单元时仍按开始前边界放行
  assert.deepEqual(
    classifyLongTaskGate({ toolId: 'custom.ask', asksConfirmation: true, activeUnitKey: null }),
    { ok: true, gate: true, boundary: 'before-unit', unitKey: null },
  )
})
