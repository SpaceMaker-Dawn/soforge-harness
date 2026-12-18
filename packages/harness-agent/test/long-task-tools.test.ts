import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_UNIT_CONCLUSION_CHARS,
  REPORT_LONG_TASK_UNIT_TOOL,
  REPORT_LONG_TASK_UNIT_TOOL_ID,
  isReportLongTaskUnitInput,
} from '../src/tools/long-task-tools.ts'

/**
 * 1127（1119 D-04）：report_unit 只增可选 conclusion（≤200 字符，trim 后校验；空/纯空白视为未提供）。
 */

test('report_unit schema：只增 conclusion，required 与 additionalProperties 不变', () => {
  assert.equal(REPORT_LONG_TASK_UNIT_TOOL_ID, 'report_unit')
  assert.equal(MAX_UNIT_CONCLUSION_CHARS, 200)
  const schema = REPORT_LONG_TASK_UNIT_TOOL.inputSchema as {
    type?: string
    properties?: Record<string, { type?: string; maxLength?: number; description?: string }>
    required?: string[]
    additionalProperties?: boolean
  }
  assert.equal(schema.type, 'object')
  assert.deepEqual(schema.required, ['key', 'status'])
  assert.equal(schema.additionalProperties, false)
  assert.deepEqual(Object.keys(schema.properties ?? {}).sort(), ['artifactPath', 'conclusion', 'key', 'status', 'title'])
  assert.equal(schema.properties?.conclusion?.type, 'string')
  assert.equal(schema.properties?.conclusion?.maxLength, MAX_UNIT_CONCLUSION_CHARS)
  assert.match(schema.properties?.conclusion?.description ?? '', /200/)
  assert.match(REPORT_LONG_TASK_UNIT_TOOL.description, /conclusion/)
  assert.match(REPORT_LONG_TASK_UNIT_TOOL.description, /200/)
})

test('report_unit 入参校验：conclusion 可选、≤200（trim 后），空/纯空白合法', () => {
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'done' }), true)
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'done', conclusion: '第一章完成' }), true)
  assert.equal(
    isReportLongTaskUnitInput({ key: 'item-1', status: 'done', conclusion: 'x'.repeat(MAX_UNIT_CONCLUSION_CHARS) }),
    true,
  )
  // 首尾空白不计入超长判据（宿主写事件时统一 trim）
  assert.equal(
    isReportLongTaskUnitInput({
      key: 'item-1',
      status: 'done',
      conclusion: `  ${'x'.repeat(MAX_UNIT_CONCLUSION_CHARS)}  `,
    }),
    true,
  )
  // 空串/纯空白合法（宿主不写结论键，不拒绝运行）
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'done', conclusion: '' }), true)
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'done', conclusion: '   \n\t ' }), true)
})

test('report_unit 入参校验：非字符串与 trim 后超长 conclusion 拒绝', () => {
  for (const bad of [42, null, true, {}, []]) {
    assert.equal(
      isReportLongTaskUnitInput({ key: 'item-1', status: 'done', conclusion: bad as never }),
      false,
      `conclusion=${JSON.stringify(bad)} 应被拒`,
    )
  }
  assert.equal(
    isReportLongTaskUnitInput({ key: 'item-1', status: 'done', conclusion: 'x'.repeat(MAX_UNIT_CONCLUSION_CHARS + 1) }),
    false,
  )
  // 既有约束不因新增字段放松
  assert.equal(isReportLongTaskUnitInput({ key: '', status: 'done' }), false)
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'finished' }), false)
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'done', title: 42 }), false)
  assert.equal(isReportLongTaskUnitInput({ key: 'item-1', status: 'done', artifactPath: '../x' }), false)
})
