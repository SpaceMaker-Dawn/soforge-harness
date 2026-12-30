import type { ToolDefinition } from '../tool-registry.ts'

/**
 * 1114 I-09：面向模型的章节写盘工具（小说预设独享）。
 *
 * 本文件只做**纯判定**：入参形状、路径清洗与归一，不碰文件系统——真正的落盘与
 * 「按会话绑定工作区取根」在宿主侧，调用入口仍是 `harness-runtime` 的工具管道
 * （`policy → approval → guard → exec`），`policy` 取 `ask` 意味着每枚文件一次显式确认。
 *
 * 路径面刻意只开一个目录（`outputs/articles`）且拒绝一切分隔符歧义、上级段与绝对形制，
 * 使「越界」在纯函数层即可判定；宿主侧再做一次归一后前缀断言作为纵深防御。
 */
export const WORKSPACE_WRITE_TOOL_ID = 'write_article'

/** 章节正文的唯一落点（相对工作区根） */
export const ARTICLE_OUTPUT_DIR = 'outputs/articles'

/** 单次写盘的正文上限（字符）：超限按入参不合法拒绝，避免把半截长文静默截断 */
export const MAX_ARTICLE_CONTENT_CHARS = 60_000

/** `articles` 之下最多再给的段数（1＝直接给文件名，2＝一层卷/分卷目录 + 文件名） */
const MAX_ARTICLE_PATH_SEGMENTS = 2

/** 单段清洗后的长度上限（标题型文件名容易过长，过短则不可读） */
const MAX_SEGMENT_CHARS = 80

const ARTICLE_DIR_SEGMENTS = ARTICLE_OUTPUT_DIR.split('/')

export interface WorkspaceArticleInput {
  path: string
  content: string
}

export const WORKSPACE_WRITE_TOOL: ToolDefinition = {
  id: WORKSPACE_WRITE_TOOL_ID,
  name: '写入章节文件',
  description:
    `把一章正文写入当前工作区的 ${ARTICLE_OUTPUT_DIR} 目录（Markdown 文件）。同名不覆盖：已存在时自动追加串行序号。`,
  inputSchema: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description:
          `相对工作区的 .md 路径，须以 ${ARTICLE_OUTPUT_DIR}/ 开头；也可以只给章节标题，由系统落到该目录`,
      },
      content: { type: 'string', description: '章节正文（Markdown）' },
    },
    required: ['path', 'content'],
    additionalProperties: false,
  },
  // 1114 OPEN-12（用户 2026-12-16 裁定）：每枚文件一次确认——写盘是副作用，不静默发生。
  policy: 'ask',
  riskTier: 'write',
  available: true,
}

export function isWorkspaceArticleInput(value: unknown): value is WorkspaceArticleInput {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as { path?: unknown }).path === 'string'
    && (value as { path: string }).path.trim().length > 0
    && typeof (value as { content?: unknown }).content === 'string',
  )
}

export type ArticlePathOutcome =
  | { ok: true; relPath: string }
  | { ok: false; problem: string }

/** Windows 保留设备名（大小写不敏感，判不含扩展名的词干） */
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** 文件名末段要剥掉的文档扩展名（模型常自带 `.md`）；其它点号视为标题的一部分 */
const DOC_EXT = /\.(md|markdown|txt|doc|docx)$/i

/** 控制字符判定（含 NUL）：刻意不用正则转义，避免源码里落进真实控制字节 */
function hasControlChar(value: string): boolean {
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 32 || code === 127) return true
  }
  return false
}

/**
 * 保留 Unicode 字母与数字（含中日韩），把其余字符折成连字符。
 * 既有 `workspace-output.ts` 的 `safeSegment` 用 `[^\w.-]`，`\w` 只覆盖 ASCII
 * ⇒ 中文标题整段被吃掉、章节名塌成 `---.md`；本函数是 1114 为写盘面定的替代形制。
 */
function cleanSegment(value: string): string {
  const cleaned = value
    .replace(/[^\p{L}\p{N}._ -]/gu, '-')
    .replace(/\s+/g, ' ')
    .replace(/-{2,}/g, '-')
    .replace(/^[-. ]+/, '')
    .replace(/[-. ]+$/, '')
    .slice(0, MAX_SEGMENT_CHARS)
  // 截断可能把分隔符留在末尾，二次收尾保证文件名不以 `.`/`-` 结尾
  return cleaned.replace(/[-. ]+$/, '')
}

/**
 * 把模型给的 `path` 归一成 `outputs/articles/<….md>`。
 *
 * 拒绝形制（逐条对应方案验收 AC-17 的臂）：绝对路径与盘符、反斜杠、`..`/`.` 段、
 * 控制字符、家目录展开、`articles` 之外的相对路径、空段、超段数、Windows 保留名、
 * 清洗后为空的段。返回问题串而不抛错，调用方据此选错误码；问题串只复述输入形制，
 * 不含工作区绝对路径。只有末段强制 `.md`，中间段（分卷目录）保持清洗后的原名。
 */
export function resolveArticlePath(raw: unknown): ArticlePathOutcome {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, problem: '章节路径为空或不是字符串' }
  }
  const value = raw.trim()
  if (hasControlChar(value)) return { ok: false, problem: '章节路径含控制字符' }
  if (value.includes('\\')) return { ok: false, problem: '章节路径不得使用反斜杠分隔' }
  if (/^[a-zA-Z]:/.test(value)) return { ok: false, problem: '章节路径不得带盘符，只接受工作区相对路径' }
  if (value.startsWith('/')) return { ok: false, problem: '章节路径不得以斜杠开头，只接受工作区相对路径' }
  if (value.includes('~')) return { ok: false, problem: '章节路径不得含家目录展开' }

  const segments = value.split('/').filter((segment) => segment.length > 0)
  if (segments.length === 0) return { ok: false, problem: '章节路径没有有效段' }
  if (segments.includes('..')) return { ok: false, problem: '章节路径不得含上级段（..）' }
  if (segments.includes('.')) return { ok: false, problem: '章节路径不得含当前段（.）' }

  // 前缀判定先于深度：未落在 articles 下的多段路径是「越界」，不是「太深」。
  let tail: string[]
  if (segments[0] === ARTICLE_DIR_SEGMENTS[0]) {
    if (segments[1] !== ARTICLE_DIR_SEGMENTS[1]) {
      return { ok: false, problem: `${ARTICLE_DIR_SEGMENTS[0]} 下只允许写 ${ARTICLE_OUTPUT_DIR}` }
    }
    tail = segments.slice(2)
  } else if (segments[0] === ARTICLE_DIR_SEGMENTS[1]) {
    tail = segments.slice(1)
  } else if (segments.length === 1) {
    tail = segments // 只给了章节标题：由系统落到唯一目录
  } else {
    return { ok: false, problem: `章节路径必须落在 ${ARTICLE_OUTPUT_DIR} 内，或只给一个标题` }
  }
  if (tail.length === 0) return { ok: false, problem: '章节路径只给了目录，没有文件名' }
  if (tail.length > MAX_ARTICLE_PATH_SEGMENTS) {
    return {
      ok: false,
      problem: `${ARTICLE_OUTPUT_DIR} 之后最多再分 ${MAX_ARTICLE_PATH_SEGMENTS} 段（一层分卷目录 + 文件名）`,
    }
  }

  const fileNames: string[] = []
  for (const [index, segment] of tail.entries()) {
    const last = index === tail.length - 1
    const stem = last ? segment.replace(DOC_EXT, '') : segment
    const safe = cleanSegment(stem)
    if (!safe) return { ok: false, problem: '章节文件名清洗后为空，只剩符号或保留字符' }
    if (RESERVED_NAMES.test(safe)) return { ok: false, problem: `章节文件名命中系统保留名：${safe}` }
    fileNames.push(last ? `${safe}.md` : safe)
  }
  const relPath = `${ARTICLE_OUTPUT_DIR}/${fileNames.join('/')}`
  if (relPath.split('/').some((segment) => segment === '..' || segment === '.')) {
    return { ok: false, problem: '归一后的章节路径仍含相对上级段，已拒绝' }
  }
  return { ok: true, relPath }
}
