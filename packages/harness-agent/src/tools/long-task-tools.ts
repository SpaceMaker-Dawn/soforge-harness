import { normalizeWorkspaceRelativePath, type ToolDefinition } from '@soforge/harness-tool'

/**
 * Agent Long Task 规范：交付单元回报工具（`report_unit`）。
 *
 * 当前交付单元状态是会话内一等事实（`unit`／`progress` 事件折叠到
 * `SessionProjection.longTask`）。本工具不生成产物，只把「开始／完成／跳过／失败」回报给宿主，
 * 由宿主的 `AgentGateway.callTool` 支路写入 `session_events`；因此它按规划工具同形制
 * 走网关直处理，不进 `HarnessRuntime.invoke` 的技能/图像工具面。
 *
 * 暴露面：仅在预设声明了 `longTask` 时由 `capabilitySurfaceOf` 并入。策略固定 `allow`
 * （回报不是副作用；不弹确认，不构成授权）。`key` 必须是稳定交付单元 key（计划清单的 `item-N`
 * 或预设自行约定的稳定 slug），续跑不复用序号。
 */

export const REPORT_LONG_TASK_UNIT_TOOL_ID = 'report_unit'

export const LONG_TASK_UNIT_STATUSES = ['pending', 'running', 'done', 'skipped', 'failed'] as const
export type LongTaskUnitStatus = (typeof LONG_TASK_UNIT_STATUSES)[number]

export function isLongTaskUnitStatus(value: unknown): value is LongTaskUnitStatus {
  return typeof value === 'string' && (LONG_TASK_UNIT_STATUSES as readonly string[]).includes(value)
}

export interface ReportLongTaskUnitInput {
  key: string
  status: LongTaskUnitStatus
  title?: string
  /** 该单元对应的产物文件（相对工作区路径）；报 `done` 时若携带，宿主先核验产物确实存在（以产物为准，不记假完成） */
  artifactPath?: string
  /** 该单元交付完成后的一句话结论（可选，≤200 字符；纯空白视为未提供） */
  conclusion?: string
}

const MAX_UNIT_KEY_CHARS = 120
const MAX_UNIT_TITLE_CHARS = 200
const MAX_ARTIFACT_PATH_CHARS = 240
/** 交付单元一句话结论的字符上限（含首尾空白 trim 后计长；摘要卡逐单元展示）。 */
export const MAX_UNIT_CONCLUSION_CHARS = 200

export function isReportLongTaskUnitInput(value: unknown): value is ReportLongTaskUnitInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  if (typeof record.key !== 'string') return false
  const key = record.key.trim()
  if (!key || key.length > MAX_UNIT_KEY_CHARS) return false
  if (!isLongTaskUnitStatus(record.status)) return false
  if (record.title !== undefined) {
    if (typeof record.title !== 'string' || record.title.trim().length > MAX_UNIT_TITLE_CHARS) return false
  }
  if (record.artifactPath !== undefined) {
    if (typeof record.artifactPath !== 'string') return false
    const path = record.artifactPath.trim()
    if (!path || path.length > MAX_ARTIFACT_PATH_CHARS) return false
    const normalized = normalizeWorkspaceRelativePath(path)
    if (!normalized.ok || normalized.relPath !== path) return false
  }
  if (record.conclusion !== undefined) {
    if (typeof record.conclusion !== 'string') return false
    if (record.conclusion.trim().length > MAX_UNIT_CONCLUSION_CHARS) return false
  }
  return true
}

export const REPORT_LONG_TASK_UNIT_TOOL: ToolDefinition = {
  id: REPORT_LONG_TASK_UNIT_TOOL_ID,
  name: '回报交付单元',
  description:
    '在长任务执行中回报一个交付单元的状态：开始一个单元用 running，完成用 done，跳过用 skipped，失败用 failed。' +
    'key 必须与计划清单里的稳定单元 key 一致（如 item-1，或预设自行约定的稳定 slug），续跑不得换 key；' +
    '若该单元产出落成工作区文件，报 done 时同时给 artifactPath（相对工作区路径），宿主会先核验产物存在再记完成。' +
    '完成（或失败）时可用 conclusion 给出一句话结论（≤200 字符），摘要卡会逐单元展示。' +
    '系统据此更新进度投影（已完成/总数 + 当前单元）并落盘进度台账；本预设 progressMode 为 off 时只落台账、不发进度事件。',
  inputSchema: {
    type: 'object',
    properties: {
      key: { type: 'string', description: '稳定交付单元 key（计划清单 item-N 或稳定 slug）' },
      status: {
        type: 'string',
        enum: [...LONG_TASK_UNIT_STATUSES],
        description: '单元状态：pending / running / done / skipped / failed',
      },
      title: { type: 'string', description: '单元标题（可选；缺省沿用既有标题）' },
      artifactPath: { type: 'string', description: '该单元产物文件（相对工作区路径，如 outputs/articles/ch1.md；可选）' },
      conclusion: {
        type: 'string',
        maxLength: MAX_UNIT_CONCLUSION_CHARS,
        description: '该单元交付完成后的一句话结论（可选；≤200 字符，空/纯空白视为未提供）',
      },
    },
    required: ['key', 'status'],
    additionalProperties: false,
  },
  policy: 'allow',
  riskTier: 'read',
  available: true,
}
