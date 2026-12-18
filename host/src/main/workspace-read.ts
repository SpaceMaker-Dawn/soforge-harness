import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import { WORKSPACE_READ_MAX_BYTES, resolveWorkspaceReadPath } from '@soforge/harness-tool'
import type { WorkspaceReadPort, WorkspaceReadResult } from '@soforge/harness-runtime'
import type { WorkspaceDb } from './workspace-db'

/**
 * Agent Long Task 规范：工作区只读的宿主实现（`harness-runtime` 的读端口）。
 *
 * 与 `workspace-article.ts` 同形制：工作区根只由会话归属解析（`sessions.workspace_id` →
 * `workspaces.path`），不接受调用方自报工作区；归一后的真实路径必须同时落在工作区根与
 * 预设 `readScope` 白名单内（realpath 之后复核，防止包内符号链接把读取引到白名单外）。
 * 问题串只述形制与计数，不回传工作区绝对路径。
 */

type ReadDb = Pick<WorkspaceDb, 'sessionWorkspaceId' | 'workspacePath'>

function rootOfSession(db: ReadDb, userId: string, sessionId: string): string | null {
  const workspaceId = db.sessionWorkspaceId(userId, sessionId)
  if (!workspaceId) return null
  return db.workspacePath(userId, workspaceId)
}

export function createWorkspaceReadPort(db: ReadDb): WorkspaceReadPort {
  return {
    read(userId, { sessionId, relPath, readScope }): WorkspaceReadResult {
      const checked = resolveWorkspaceReadPath(relPath, readScope)
      if (!checked.ok) return { ok: false, problem: checked.problem }
      if (checked.relPath !== relPath) {
        return { ok: false, problem: `读取路径归一后不一致：${checked.relPath}` }
      }
      const root = rootOfSession(db, userId, sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，无法确定读取根' }
      const rootAbs = resolve(root)
      const candidate = resolve(rootAbs, relPath)
      if (!candidate.startsWith(rootAbs + sep)) {
        return { ok: false, problem: '读取路径越出本会话工作区，已拒绝' }
      }
      try {
        if (lstatSync(candidate).isSymbolicLink()) {
          return { ok: false, problem: '读取路径是符号链接，已拒绝' }
        }
      } catch {
        return { ok: false, problem: `文件不存在：${relPath}` }
      }
      let realRoot: string
      let realTarget: string
      try {
        realRoot = realpathSync(rootAbs)
        realTarget = realpathSync(candidate)
      } catch {
        return { ok: false, problem: `文件不可读：${relPath}` }
      }
      if (!realTarget.startsWith(realRoot + sep)) {
        return { ok: false, problem: '读取路径真实落点越出本会话工作区，已拒绝' }
      }
      const realRel = relative(realRoot, realTarget).split(sep).join('/')
      const realChecked = resolveWorkspaceReadPath(realRel, readScope)
      if (!realChecked.ok) {
        return { ok: false, problem: `读取路径真实落点越出 readScope 白名单：${realChecked.problem}` }
      }
      let stats
      try {
        stats = statSync(realTarget)
      } catch {
        return { ok: false, problem: `文件不可读：${relPath}` }
      }
      if (!stats.isFile()) return { ok: false, problem: `路径不是普通文件：${relPath}` }
      if (stats.size > WORKSPACE_READ_MAX_BYTES) {
        return { ok: false, problem: `文件 ${stats.size} 字节，超过单次读取上限 ${WORKSPACE_READ_MAX_BYTES} 字节` }
      }
      let bytes: Buffer
      try {
        bytes = readFileSync(realTarget)
      } catch {
        return { ok: false, problem: `文件不可读：${relPath}` }
      }
      if (bytes.length > WORKSPACE_READ_MAX_BYTES) {
        return { ok: false, problem: `文件 ${bytes.length} 字节，超过单次读取上限 ${WORKSPACE_READ_MAX_BYTES} 字节` }
      }
      if (bytes.includes(0)) return { ok: false, problem: `文件不是 UTF-8 文本：${relPath}` }
      return { ok: true, content: bytes.toString('utf8'), bytes: bytes.length }
    },
  }
}
