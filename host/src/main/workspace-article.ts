import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { ARTICLE_OUTPUT_DIR, MAX_ARTICLE_CONTENT_CHARS, resolveArticlePath } from '@soforge/harness-tool'
import type { WorkspaceArticlePort } from '@soforge/harness-runtime'
import { isWorkspaceRealContained } from './workspace-containment'
import type { WorkspaceDb } from './workspace-db'

/**
 * 1114 I-09：章节写盘的宿主实现（`harness-runtime` 的写盘端口）。
 *
 * 归属判定：工作区根与文件系统属宿主系统能力，`harness-tool` 只交出纯路径判定，
 * `harness-runtime` 只在管道之后调用本端口——三段各有一处强制点，互不替代。
 * 两条不变量：
 * 1. **只在会话绑定的工作区内写**：根来自 `sessions.workspace_id` → `workspaces.path`，
 *    不接受调用方自报工作区；归一后的绝对路径必须落在 `outputs/articles` 之下，
 *    且解链后的**真实落点**仍须在工作区内（1131 R-01），断言发生在任何 `mkdir`/`write` 之前。
 * 2. **不覆盖**：同名时追加串行序号（`第1章-1.md`），序号用尽即拒，绝不静默替换旧稿。
 *
 * 问题串只说形制与计数，不回传工作区绝对路径（模型可见文本里不留本机目录）。
 */

/** 同名串行序号上限：超过即报「同名文件过多」，不再往上试（防死循环与目录无界膨胀） */
const MAX_SERIAL_TRIES = 200

/** 单次写盘的字节上限（与字符上限同向的纵深防御，防多字节标题把体积抬过预期） */
const MAX_ARTICLE_BYTES = MAX_ARTICLE_CONTENT_CHARS * 4

function articleDir(root: string): string {
  return resolve(join(root, ARTICLE_OUTPUT_DIR))
}

/** 归一后的绝对路径是否仍在「工作区根 ∩ articles 目录」内；越界返回 null（写盘前硬断言） */
function safeTarget(root: string, relPath: string): string | null {
  const rootAbs = resolve(root)
  const dirAbs = articleDir(root)
  const target = resolve(rootAbs, relPath)
  if (!target.startsWith(rootAbs + sep)) return null
  if (!target.startsWith(dirAbs + sep)) return null
  if (target === dirAbs || target === rootAbs) return null
  /**
   * 1131 R-01：上面三条是**词法**轴，挡不住 `outputs`／`outputs/articles` 位上预置的 junction／符号链接
   * ——`commit` 的 `mkdirSync(recursive)`＋`writeFileSync` 会顺着链接把章节写到工作区外（红线漏洞）。
   * 真实落点复判取工作区**根**为对照（而非 articles 目录）：目标与祖先链都还不存在时，以未落盘的
   * `dirAbs` 为根会让 `realpathSync` 抛错、把「首写的目录尚不存在」误判成出界。原语内部按最近存在
   * 祖先解链再补回缺失段，故新文件照常放行；出界的判定发生在任何 mkdir／写盘之前 ⇒ 零副作用。
   */
  if (!isWorkspaceRealContained(rootAbs, target)) return null
  return target
}

/** 把绝对路径折回「相对工作区根、正斜杠分隔」的形制（与工具交出的 `relPath` 同构） */
function toRelPath(root: string, abs: string): string {
  return relative(resolve(root), abs).split(sep).join('/')
}

/** 端口只按会话取根，不写库——按 `Pick` 收口，用例可直接注入两枚读方法的替身 */
type ArticleReadDb = Pick<WorkspaceDb, 'sessionWorkspaceId' | 'workspacePath'>

function rootOfSession(db: ArticleReadDb, userId: string, sessionId: string): string | null {
  const workspaceId = db.sessionWorkspaceId(userId, sessionId)
  if (!workspaceId) return null
  return db.workspacePath(userId, workspaceId)
}

export function createWorkspaceArticlePort(db: ArticleReadDb): WorkspaceArticlePort {
  return {
    stage(userId, { sessionId, relPath }) {
      const resolved = resolveArticlePath(relPath)
      if (!resolved.ok) return { ok: false, problem: resolved.problem }
      if (resolved.relPath !== relPath) {
        return { ok: false, problem: `章节路径归一后与确认载荷不一致：${resolved.relPath}` }
      }
      const root = rootOfSession(db, userId, sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，无法确定章节落点' }
      const first = safeTarget(root, relPath)
      if (!first) return { ok: false, problem: '章节路径越出本会话工作区的 articles 目录，已拒绝' }
      let serial = 0
      let target = first
      while (existsSync(target) && serial < MAX_SERIAL_TRIES) {
        serial += 1
        target = join(dirname(first), `${basename(first, '.md')}-${serial}.md`)
        if (!safeTarget(root, toRelPath(root, target))) {
          return { ok: false, problem: '同名序号形制越界，已拒绝' }
        }
      }
      if (existsSync(target)) {
        return { ok: false, problem: `同名章节文件已达 ${MAX_SERIAL_TRIES} 枚，请先清理 ${ARTICLE_OUTPUT_DIR}` }
      }
      return { ok: true, target: { relPath: toRelPath(root, target) } }
    },

    commit(userId, { sessionId, target, content }) {
      if (content.length > MAX_ARTICLE_CONTENT_CHARS) {
        return { ok: false, problem: `章节正文超过 ${MAX_ARTICLE_CONTENT_CHARS} 字符上限` }
      }
      const bytes = Buffer.byteLength(content, 'utf8')
      if (bytes > MAX_ARTICLE_BYTES) {
        return { ok: false, problem: `章节正文 ${bytes} 字节，超过写盘上限` }
      }
      const root = rootOfSession(db, userId, sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，章节未写入' }
      const abs = safeTarget(root, target.relPath)
      if (!abs) return { ok: false, problem: '章节落点在写入前被复判为越界，已拒绝' }
      if (existsSync(abs)) {
        return { ok: false, problem: `目标文件已存在（${target.relPath}），本工具不覆盖旧稿` }
      }
      try {
        mkdirSync(dirname(abs), { recursive: true })
        writeFileSync(abs, content, 'utf8')
      } catch (error) {
        return { ok: false, problem: error instanceof Error ? error.message : '章节写入失败' }
      }
      return { ok: true }
    },
  }
}
