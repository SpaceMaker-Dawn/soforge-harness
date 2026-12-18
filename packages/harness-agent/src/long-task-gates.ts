import { IMAGE_TOOL_IDS, WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'

/**
 * Agent Long Task 规范（`docs/DESIGN-LONG-TASK-SPEC.md` §3／§12）：**确认门落单元边界**判据。
 *
 * 两条互补口径：
 * 1. **声明面**（`longTaskGatePlanProblems`）：长任务至少要声明 1 个确认门，每枚门写明所属单元与
 *    边界（`before-unit` / `after-unit`）；0 门、边界不在闭集、同一单元同一边界超过 1 枚均拒。
 *    （当前编译期预设的静态计划由包内门禁判据 8 保证恰有 1 枚 `gate` 步；目录包声明 gates 时复用本函数。）
 * 2. **运行面**（`classifyLongTaskGate`）：运行中的确认门只允许落在单元开始前或完成后：
 *    - 单元执行中（`report_unit(running)` 之后、终态之前）出现确认请求时，只有**交付产物工具**
 *      （`write_article` 与图像工具）可视为该单元的「完成后确认」（与 `write_article` 逐文件 `ask`
 *      的兼容口径）；其他工具要求确认即判「门落在单元中间」拒绝；
 *    - 无活动单元时按「开始前确认」放行。
 *
 * 本文件只做纯判定：不读写库、不 import electron、不改变任何工具的确认机制。
 */

export const LONG_TASK_GATE_BOUNDARIES = ['before-unit', 'after-unit'] as const
export type LongTaskGateBoundary = (typeof LONG_TASK_GATE_BOUNDARIES)[number]

/** 交付产物工具：其逐次确认等价于单元完成边界的确认（不判为单元中间拦截）。 */
export const LONG_TASK_GATE_ARTIFACT_TOOL_IDS: readonly string[] = [
  WORKSPACE_WRITE_TOOL_ID,
  ...Object.values(IMAGE_TOOL_IDS),
]

export interface LongTaskGateMark {
  /** 确认门标识（同一计划内唯一） */
  key: string
  /** 门所属交付单元 key */
  unitKey: string
  /** 边界：单元开始前 / 单元完成后 */
  boundary: LongTaskGateBoundary
}

function isGateBoundary(value: unknown): value is LongTaskGateBoundary {
  return typeof value === 'string' && (LONG_TASK_GATE_BOUNDARIES as readonly string[]).includes(value)
}

const MAX_GATE_KEY_CHARS = 120

/**
 * 声明面校验：返回问题串数组（空数组＝合法）。
 * 0 门 → 红；边界不在 `before-unit`/`after-unit`（例如落在单元中间）→ 红；
 * 同一单元同一边界超过 1 枚 → 红（「一个单元内最多在开始前、完成后各一次确认」）。
 */
export function longTaskGatePlanProblems(gates: unknown): string[] {
  if (gates === undefined || gates === null) return ['确认门为 0：长任务至少需要 1 个落在单元边界的确认门']
  if (!Array.isArray(gates)) return ['确认门声明必须是数组']
  if (gates.length === 0) return ['确认门为 0：长任务至少需要 1 个落在单元边界的确认门']
  const problems: string[] = []
  const keys = new Set<string>()
  const used = new Set<string>()
  for (const raw of gates) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      problems.push('确认门条目必须是对象')
      continue
    }
    const record = raw as Record<string, unknown>
    const key = typeof record.key === 'string' ? record.key.trim() : ''
    const unitKey = typeof record.unitKey === 'string' ? record.unitKey.trim() : ''
    if (!key || key.length > MAX_GATE_KEY_CHARS) problems.push('确认门缺少合法 key（≤120 字符）')
    else if (keys.has(key)) problems.push(`确认门 key 重复：${key}`)
    else keys.add(key)
    if (!unitKey) problems.push(`确认门 ${key || '（无 key）'} 缺少所属单元 unitKey`)
    if (!isGateBoundary(record.boundary)) {
      problems.push(
        `确认门 ${key || '（无 key）'} 的边界不合法：必须是 ${LONG_TASK_GATE_BOUNDARIES.join(' / ')}（确认门不得落在单元中间）`,
      )
      continue
    }
    if (unitKey) {
      const slot = `${unitKey}:${record.boundary}`
      if (used.has(slot)) {
        problems.push(`单元 ${unitKey} 的 ${record.boundary} 边界最多 1 个确认门`)
      }
      used.add(slot)
    }
  }
  return problems
}

export interface LongTaskGateCallInput {
  toolId: string
  /** 本次调用是否会弹确认（仅 `ask` 策略的调用计入确认门；`allow`/`deny` 不构成门） */
  asksConfirmation: boolean
  /** 当前处于 `running` 的交付单元 key；无活动单元为 null（单元前/单元间的边界） */
  activeUnitKey: string | null
  /** 无活动单元时下一枚待做单元 key（仅用于归因，可缺省） */
  nextPendingUnitKey?: string | null
  /** 兼容的产物工具集合覆盖（缺省 `LONG_TASK_GATE_ARTIFACT_TOOL_IDS`） */
  artifactToolIds?: readonly string[]
}

export type LongTaskGateCallVerdict =
  | { ok: true; gate: false }
  | { ok: true; gate: true; boundary: LongTaskGateBoundary; unitKey: string | null }
  | { ok: false; problem: string }

/** 运行面判定：一次要求确认的工具调用是否落在交付单元边界。 */
export function classifyLongTaskGate(input: LongTaskGateCallInput): LongTaskGateCallVerdict {
  if (!input.asksConfirmation) return { ok: true, gate: false }
  const active = input.activeUnitKey?.trim() || null
  if (!active) {
    return {
      ok: true,
      gate: true,
      boundary: 'before-unit',
      unitKey: input.nextPendingUnitKey?.trim() || null,
    }
  }
  const artifactTools = input.artifactToolIds ?? LONG_TASK_GATE_ARTIFACT_TOOL_IDS
  if (artifactTools.includes(input.toolId)) {
    // 与 write_article 逐文件 ask 的兼容口径：交付产物工具的确认＝该单元的完成后确认。
    return { ok: true, gate: true, boundary: 'after-unit', unitKey: active }
  }
  return {
    ok: false,
    problem:
      `确认门落在交付单元 ${active} 中间：工具 ${input.toolId} 不是交付产物工具，` +
      '不能在单元执行中要求确认；请先在单元开始前或完成后确认（先 report_unit 收口当前单元）',
  }
}
