import type { ToolDefinition } from '../tool-registry.ts'

/**
 * Agent Long Task 规范：工作区只读工具（`read_workspace`）。
 *
 * 与 `write_article` 的分工：本文件只做**纯路径判定**（归一、白名单前缀），
 * 不触碰文件系统——会话绑定的工作区根解析、真实读盘与体积上限在宿主端口
 * （`host/src/main/workspace-read.ts`），调用入口仍是同一条工具管道
 * （`policy → approval → guard → exec`）。
 *
 * 策略固定 `allow`：读取是只读动作，不弹确认；安全强度由调用边界的两层强制承担——
 * ① 工具能力面只在预设声明了非空 `longTask.readScope` 时暴露；
 * ② 每次调用的路径必须在 `readScope` 白名单内（越界即按入参不合法拒绝）。
 * 确认弹窗不是读盘的安全依赖（DESIGN-PRESET-SPEC §11）。
 */

export const WORKSPACE_READ_TOOL_ID = 'read_workspace'

/** 单次读取的字节上限：只读任务资料/先前产物，不允许把整库读进上下文。 */
export const WORKSPACE_READ_MAX_BYTES = 64 * 1024

export interface WorkspaceReadInput {
  path: string
}

export const WORKSPACE_READ_TOOL: ToolDefinition = {
  id: WORKSPACE_READ_TOOL_ID,
  name: '读取工作区文件',
  description:
    `读取当前工作区内一个文本文件（UTF-8，单次最多 ${WORKSPACE_READ_MAX_BYTES} 字节）。` +
    'path 必须是相对工作区的路径，且落在本预设声明的 readScope 白名单内；越界路径在调用边界直接拒绝。',
  inputSchema: {
    type: 'object',
    properties: {
      path: { type: 'string', description: '相对工作区的文本文件路径（须落在 readScope 白名单内）' },
    },
    required: ['path'],
    additionalProperties: false,
  },
  policy: 'allow',
  riskTier: 'read',
  available: true,
}

export function isWorkspaceReadInput(value: unknown): value is WorkspaceReadInput {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as { path?: unknown }).path === 'string'
    && (value as { path: string }).path.trim().length > 0,
  )
}

export type ReadScopeOutcome =
  | { ok: true; entries: string[] }
  | { ok: false; problem: string }

export type WorkspaceReadPathOutcome =
  | { ok: true; relPath: string }
  | { ok: false; problem: string }

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/

/**
 * 归一一条相对路径（返回 `a/b/c` 形制）。拒绝绝对路径、盘符、反斜杠、`~`、
 * 空段、`.`/`..` 段与控制字符；不解析磁盘，所以对任何输入都是确定性的。
 */
function normalizeRelativePath(raw: unknown): { ok: true; relPath: string; segments: string[] } | { ok: false; problem: string } {
  if (typeof raw !== 'string' || !raw.trim()) return { ok: false, problem: '路径为空或不是字符串' }
  const value = raw.trim()
  if (CONTROL_CHAR_RE.test(value)) return { ok: false, problem: '路径含控制字符' }
  if (value.includes('\\')) return { ok: false, problem: '路径不得使用反斜杠分隔' }
  if (/^[a-zA-Z]:/.test(value)) return { ok: false, problem: '路径不得带盘符，只接受工作区相对路径' }
  if (value.startsWith('/')) return { ok: false, problem: '路径不得以斜杠开头，只接受工作区相对路径' }
  if (value.includes('~')) return { ok: false, problem: '路径不得含家目录展开' }
  const segments = value.split('/').filter((segment) => segment.length > 0)
  if (segments.length === 0) return { ok: false, problem: '路径没有有效段' }
  if (segments.includes('..')) return { ok: false, problem: '路径不得含上级段（..）' }
  if (segments.includes('.')) return { ok: false, problem: '路径不得含当前段（.）' }
  return { ok: true, relPath: segments.join('/'), segments }
}

/** 归一一条工作区相对路径（供长任务台账等非读取面复用同一套安全路径口径）。 */
export function normalizeWorkspaceRelativePath(raw: unknown): WorkspaceReadPathOutcome {
  const result = normalizeRelativePath(raw)
  return result.ok ? { ok: true, relPath: result.relPath } : { ok: false, problem: result.problem }
}

/** 归一 `longTask.readScope` 白名单；任一条目非法即整表无效（fail closed）。 */
export function normalizeReadScope(raw: unknown): ReadScopeOutcome {
  if (raw === undefined || raw === null) return { ok: true, entries: [] }
  if (!Array.isArray(raw)) return { ok: false, problem: 'readScope 必须是字符串数组' }
  const entries: string[] = []
  for (const item of raw) {
    const normalized = normalizeRelativePath(item)
    if (!normalized.ok) return { ok: false, problem: `readScope 条目「${String(item)}」不合法：${normalized.problem}` }
    if (!entries.includes(normalized.relPath)) entries.push(normalized.relPath)
  }
  return { ok: true, entries }
}

/**
 * 判定模型请求的读取路径是否落在 `readScope` 白名单内。
 *
 * 白名单条目是**目录前缀或精确文件**，按路径段比较（`outputs/articles` 不匹配
 * `outputs/articles-other`）；白名单为空时一律拒绝（「未声明即不可读」）。
 */
export function resolveWorkspaceReadPath(rawPath: unknown, rawScope: unknown): WorkspaceReadPathOutcome {
  const pathResult = normalizeRelativePath(rawPath)
  if (!pathResult.ok) return { ok: false, problem: pathResult.problem }
  const scopeResult = normalizeReadScope(rawScope)
  if (!scopeResult.ok) return { ok: false, problem: scopeResult.problem }
  if (scopeResult.entries.length === 0) {
    return { ok: false, problem: '本预设未声明工作区读取白名单（readScope 为空），不可读取工作区文件' }
  }
  const targetSegments = pathResult.segments
  for (const entry of scopeResult.entries) {
    const entrySegments = entry.split('/')
    if (entrySegments.length > targetSegments.length) continue
    if (entrySegments.every((segment, index) => targetSegments[index] === segment)) {
      return { ok: true, relPath: pathResult.relPath }
    }
  }
  return { ok: false, problem: `读取路径 ${pathResult.relPath} 不在 readScope 白名单（${scopeResult.entries.join(', ')}）内` }
}
