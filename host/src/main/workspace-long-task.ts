import { createHash, randomBytes } from 'node:crypto'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { normalizeWorkspaceRelativePath } from '@soforge/harness-tool'
import { isWorkspaceRealContained } from './workspace-containment'
import type { WorkspaceDb } from './workspace-db'

/**
 * Agent Long Task 规范（`docs/DESIGN-LONG-TASK-SPEC.md`）：进度台账的宿主落盘实现。
 *
 * 定位：
 * - 台账是会话工作区内的**进度镜像**（`.soforge/long-task/<会话哈希>/<运行哈希>.json`），按运行命名空间隔离；
 * - 产物文件才是完成事实：`report_unit(done)` 带 `artifactPath` 时必须先核验产物存在；
 *   续跑时「产物在、台账未记完成」自动补记 done，「台账记 done、产物缺失」在台账里回退为 pending；
 * - 台账写采用「临时文件 + 原子替换」，读取对损坏/符号链接 fail closed，问题串不回传工作区绝对路径。
 *
 * 不变量：本文件只按会话绑定的工作区根落盘（`sessions.workspace_id` → `workspaces.path`），
 * 不接受调用方自报工作区；台账三条触盘腿（写／读／续跑扫描）之前的路径复判都含**祖先链解链**
 * （1131 R-01／E2：`.soforge` 或 `.soforge/long-task` 被做成指向根外的链接时拒写、拒读、拒扫，
 * 不留根外文件与 `.tmp` 残件，也不把根外台账读进投影）；不 import electron。
 */

export const LONG_TASK_LEDGER_VERSION = 1
/** 工作区内的相对目录（统一正斜杠） */
export const LONG_TASK_LEDGER_DIR = '.soforge/long-task'
export const LONG_TASK_LEDGER_MAX_BYTES = 256 * 1024

export const LONG_TASK_LEDGER_STATUSES = ['pending', 'running', 'done', 'skipped', 'failed'] as const
export type LongTaskLedgerStatus = (typeof LONG_TASK_LEDGER_STATUSES)[number]

export interface LongTaskLedgerUnit {
  key: string
  title: string
  status: LongTaskLedgerStatus
  artifactPath?: string
}

export interface LongTaskLedgerRecord {
  version: 1
  runId: string
  sessionId: string
  units: LongTaskLedgerUnit[]
  updatedAt: string
}

export type LongTaskLedgerParse =
  | { ok: true; ledger: LongTaskLedgerRecord }
  | { ok: false; problem: string }

export type LongTaskLedgerRepairReason = 'artifact-present' | 'artifact-missing'

export interface LongTaskLedgerRepair {
  key: string
  from: LongTaskLedgerStatus
  to: LongTaskLedgerStatus
  reason: LongTaskLedgerRepairReason
}

export interface LongTaskResumeOutcome {
  ok: true
  /** 本会话最近一次其它运行的有效台账（已按产物对账）；没有台账时为 null */
  ledger: LongTaskLedgerRecord | null
  repairs: LongTaskLedgerRepair[]
  /** 对账后台账是否被改写（产物补齐/缺失修正） */
  changed: boolean
  /** 会话台账目录里被忽略的坏文件名（仅文件名，不含绝对路径） */
  problems: string[]
}

export type LongTaskArtifactCheck =
  | { ok: true; exists: boolean }
  | { ok: false; problem: string }

export interface WorkspaceLongTaskPort {
  read(userId: string, input: { sessionId: string; runId: string }): { ok: true; ledger: LongTaskLedgerRecord | null } | { ok: false; problem: string }
  write(userId: string, ledger: LongTaskLedgerRecord): { ok: true } | { ok: false; problem: string }
  resume(userId: string, input: { sessionId: string; runId: string }): LongTaskResumeOutcome | { ok: false; problem: string }
  /** 核验产物文件是否真实存在于会话工作区内（禁符号链接/越界） */
  checkArtifact(userId: string, input: { sessionId: string; relPath: string }): LongTaskArtifactCheck
}

/**
 * 1127（1119 B2-T2）：`ctx.checkpoints` 的服务类型——即本机工作区台账端口的**结构别名**。
 * 结构零改（read／write／resume／checkArtifact），台账 v1／256 KiB／原子写／符号链接断言全部不变；
 * `WorkspaceLongTaskPort` 仍是它在本机工作区的实现。
 */
export type LongTaskCheckpointStore = WorkspaceLongTaskPort

type LongTaskDb = Pick<WorkspaceDb, 'sessionWorkspaceId' | 'workspacePath'>

const MAX_UNIT_KEY_CHARS = 120
const MAX_UNIT_TITLE_CHARS = 200
const MAX_ID_CHARS = 200

function isStatus(value: unknown): value is LongTaskLedgerStatus {
  return typeof value === 'string' && (LONG_TASK_LEDGER_STATUSES as readonly string[]).includes(value)
}

function isTerminal(status: LongTaskLedgerStatus): boolean {
  return status === 'done' || status === 'skipped' || status === 'failed'
}

/** 稳定且文件系统安全的命名空间片段：sha256 前 16 位十六进制（避免任意会话/运行 id 注入路径） */
export function ledgerNamespaceHash(id: string): string {
  return createHash('sha256').update(id, 'utf8').digest('hex').slice(0, 16)
}

/** 相对工作区的台账文件路径（形制稳定，供规范/测试引用） */
export function longTaskLedgerRelPath(sessionId: string, runId: string): string {
  return `${LONG_TASK_LEDGER_DIR}/${ledgerNamespaceHash(sessionId)}/${ledgerNamespaceHash(runId)}.json`
}

/** 形制校验：严格字段闭集 + 重复 key 拒绝；任何缺失/未知/非法都整份拒（fail closed）。 */
export function parseLongTaskLedger(value: unknown): LongTaskLedgerParse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, problem: '台账必须是 JSON 对象' }
  const record = value as Record<string, unknown>
  const allowedTop = new Set(['version', 'runId', 'sessionId', 'units', 'updatedAt'])
  for (const key of Object.keys(record)) {
    if (!allowedTop.has(key)) return { ok: false, problem: `台账含未知键 ${key}` }
  }
  if (record.version !== LONG_TASK_LEDGER_VERSION) {
    return { ok: false, problem: `台账 version 必须是 ${LONG_TASK_LEDGER_VERSION}` }
  }
  const runId = typeof record.runId === 'string' ? record.runId.trim() : ''
  if (!runId || runId.length > MAX_ID_CHARS) return { ok: false, problem: '台账 runId 不合法' }
  const sessionId = typeof record.sessionId === 'string' ? record.sessionId.trim() : ''
  if (!sessionId || sessionId.length > MAX_ID_CHARS) return { ok: false, problem: '台账 sessionId 不合法' }
  const updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt.trim() : ''
  if (!updatedAt) return { ok: false, problem: '台账缺少 updatedAt' }
  if (!Array.isArray(record.units)) return { ok: false, problem: '台账 units 必须是数组' }
  const units: LongTaskLedgerUnit[] = []
  const seen = new Set<string>()
  for (const raw of record.units) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, problem: '台账单元必须是对象' }
    const entry = raw as Record<string, unknown>
    for (const key of Object.keys(entry)) {
      if (!['key', 'title', 'status', 'artifactPath'].includes(key)) {
        return { ok: false, problem: `台账单元含未知键 ${key}` }
      }
    }
    const key = typeof entry.key === 'string' ? entry.key.trim() : ''
    if (!key || key.length > MAX_UNIT_KEY_CHARS) return { ok: false, problem: '台账单元 key 不合法' }
    if (seen.has(key)) return { ok: false, problem: `台账单元 key 重复：${key}` }
    seen.add(key)
    if (!isStatus(entry.status)) return { ok: false, problem: `台账单元 ${key} 的 status 不合法` }
    if (entry.title !== undefined && typeof entry.title !== 'string') {
      return { ok: false, problem: `台账单元 ${key} 的 title 不合法` }
    }
    const title = typeof entry.title === 'string' ? entry.title.trim().slice(0, MAX_UNIT_TITLE_CHARS) : ''
    let artifactPath: string | undefined
    if (entry.artifactPath !== undefined) {
      const normalized = normalizeWorkspaceRelativePath(entry.artifactPath)
      if (!normalized.ok) return { ok: false, problem: `台账单元 ${key} 的 artifactPath 不合法：${normalized.problem}` }
      artifactPath = normalized.relPath
    }
    units.push({ key, title, status: entry.status, ...(artifactPath ? { artifactPath } : {}) })
  }
  return { ok: true, ledger: { version: 1, runId, sessionId, units, updatedAt } }
}

/**
 * 同 key 合并小单元（写侧去重）：同 key 复用既有条目、状态按投影同一条单调纪律
 * （终态不回退；终态之间允许变更），标题非空覆盖，`artifactPath` 取新值或沿用旧值。
 */
export function applyLongTaskLedgerUnit(
  units: readonly LongTaskLedgerUnit[],
  incoming: LongTaskLedgerUnit,
): LongTaskLedgerUnit[] {
  const key = incoming.key.trim()
  if (!key) return [...units]
  const title = incoming.title.trim()
  const at = units.findIndex((unit) => unit.key === key)
  if (at < 0) {
    return [...units, {
      key,
      title,
      status: incoming.status,
      ...(incoming.artifactPath ? { artifactPath: incoming.artifactPath } : {}),
    }]
  }
  const existing = units[at]!
  const status = isTerminal(existing.status) && !isTerminal(incoming.status) ? existing.status : incoming.status
  const nextTitle = title || existing.title
  const artifactPath = incoming.artifactPath ?? existing.artifactPath
  const next = [...units]
  next[at] = {
    key,
    title: nextTitle,
    status,
    ...(artifactPath ? { artifactPath } : {}),
  }
  return next
}

/**
 * 以产物文件为准对账台账（纯函数）：
 * - 台账 `pending`/`running` 且带 `artifactPath` 的单元，产物已存在 → 修正为 `done`（artifact-present）；
 * - 台账 `done` 且带 `artifactPath` 的单元，产物缺失 → 回退为 `pending`（artifact-missing）；
 * - 不带 `artifactPath` 的单元（非文件产物/人工回报）不按磁盘推断，保持台账原状。
 */
export function reconcileLongTaskLedger(
  ledger: LongTaskLedgerRecord,
  artifactExists: (relPath: string) => boolean,
  now: string = new Date().toISOString(),
): { ledger: LongTaskLedgerRecord; repairs: LongTaskLedgerRepair[] } {
  const repairs: LongTaskLedgerRepair[] = []
  const units = ledger.units.map((unit) => {
    if (!unit.artifactPath) return unit
    const exists = artifactExists(unit.artifactPath)
    if (exists && (unit.status === 'pending' || unit.status === 'running')) {
      repairs.push({ key: unit.key, from: unit.status, to: 'done', reason: 'artifact-present' })
      return { ...unit, status: 'done' as const }
    }
    if (!exists && unit.status === 'done') {
      repairs.push({ key: unit.key, from: 'done', to: 'pending', reason: 'artifact-missing' })
      return { ...unit, status: 'pending' as const }
    }
    return unit
  })
  if (repairs.length === 0) return { ledger, repairs }
  return { ledger: { ...ledger, units, updatedAt: now }, repairs }
}

function rootOfSession(db: LongTaskDb, userId: string, sessionId: string): string | null {
  const workspaceId = db.sessionWorkspaceId(userId, sessionId)
  if (!workspaceId) return null
  return db.workspacePath(userId, workspaceId)
}

function sessionDirOf(root: string, sessionId: string): string {
  return join(resolve(root), ...LONG_TASK_LEDGER_DIR.split('/'), ledgerNamespaceHash(sessionId))
}

function ledgerFileOf(root: string, sessionId: string, runId: string): string {
  return join(sessionDirOf(root, sessionId), `${ledgerNamespaceHash(runId)}.json`)
}

function isSymlink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

/** 工作区根内的文件存在性（禁符号链接、真实落点仍须在工作区根内） */
function artifactFileExists(root: string, relPath: string): boolean {
  const checked = normalizeWorkspaceRelativePath(relPath)
  if (!checked.ok) return false
  const rootAbs = resolve(root)
  const candidate = resolve(rootAbs, ...checked.relPath.split('/'))
  if (!candidate.startsWith(rootAbs + sep)) return false
  try {
    const link = lstatSync(candidate)
    if (link.isSymbolicLink() || !link.isFile()) return false
    const realRoot = realpathSync(rootAbs)
    const realTarget = realpathSync(candidate)
    return realTarget.startsWith(realRoot + sep)
  } catch {
    return false
  }
}

function writeRecordToDisk(root: string, ledger: LongTaskLedgerRecord): { ok: true } | { ok: false; problem: string } {
  const parsed = parseLongTaskLedger(ledger)
  if (!parsed.ok) return parsed
  const serialized = `${JSON.stringify(parsed.ledger, null, 2)}\n`
  if (Buffer.byteLength(serialized, 'utf8') > LONG_TASK_LEDGER_MAX_BYTES) {
    return { ok: false, problem: `长任务台账超过 ${LONG_TASK_LEDGER_MAX_BYTES} 字节上限` }
  }
  const dir = sessionDirOf(root, parsed.ledger.sessionId)
  const target = ledgerFileOf(root, parsed.ledger.sessionId, parsed.ledger.runId)
  if (!target.startsWith(resolve(root) + sep)) return { ok: false, problem: '台账路径越出工作区，已拒绝' }
  /**
   * 1131 R-01：词法前缀只挡 `..` 与绝对形制，挡不住祖先链上预置的 junction／符号链接——原先只有
   * `mkdir` 之后对**叶子**目录／文件判 `isSymlink`，于是把 `.soforge` 或 `.soforge/long-task` 做成
   * 指向根外的链接后，`mkdirSync(recursive)` 会顺着链接在根外造目录、台账真落到工作区外（红线漏洞）。
   * 真实落点复判走 `workspace-containment` 的原语（目标尚未落盘时它按最近存在祖先判，不会误判新文件
   * 出界），且发生在任何 `mkdir`／写盘之前 ⇒ 拒绝即零副作用、不留 `.tmp` 残件。
   */
  if (!isWorkspaceRealContained(resolve(root), target)) {
    return { ok: false, problem: '台账路径真实落点越出本会话工作区，已拒绝' }
  }
  try {
    mkdirSync(dir, { recursive: true })
    if (isSymlink(dir)) return { ok: false, problem: '台账目录是符号链接，已拒绝' }
    if (existsSync(target) && isSymlink(target)) return { ok: false, problem: '台账文件是符号链接，已拒绝' }
  } catch (error) {
    return { ok: false, problem: `台账目录不可用：${error instanceof Error ? error.message : '未知错误'}` }
  }
  const temp = `${target}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
  try {
    writeFileSync(temp, serialized, 'utf8')
    renameSync(temp, target)
  } catch (error) {
    try {
      unlinkSync(temp)
    } catch {
      // 清理临时文件失败不改变错误结果
    }
    return { ok: false, problem: `台账写入失败：${error instanceof Error ? error.message : '未知错误'}` }
  }
  return { ok: true }
}

function readRecordFromDisk(root: string, sessionId: string, runId: string): { ok: true; ledger: LongTaskLedgerRecord | null } | { ok: false; problem: string } {
  const target = ledgerFileOf(root, sessionId, runId)
  if (!target.startsWith(resolve(root) + sep)) return { ok: false, problem: '台账路径越出工作区，已拒绝' }
  /**
   * 1131 E（R-01 读腿）：与写腿同一条真实落点判定，且排在任何 `existsSync`／`lstatSync`／`readFileSync`
   * 之前——词法前缀只挡 `..` 与绝对形制，祖先链上预置的 junction 会让根外那枚文件经链接名位被读回，
   * 当成「本会话台账」喂进续跑投影（叶子 `isSymlink` 判不到，因为出界的是一段祖先目录）。
   * 目标尚未落盘时该原语按最近存在祖先判，缺文件的正常路径照旧返回 `{ ok: true, ledger: null }`。
   */
  if (!isWorkspaceRealContained(resolve(root), target)) {
    return { ok: false, problem: '台账路径真实落点越出本会话工作区，已拒绝' }
  }
  if (!existsSync(target)) return { ok: true, ledger: null }
  if (isSymlink(target)) return { ok: false, problem: '台账文件是符号链接，已拒绝' }
  let text: string
  try {
    const size = lstatSync(target).size
    if (size > LONG_TASK_LEDGER_MAX_BYTES) return { ok: false, problem: `台账超过 ${LONG_TASK_LEDGER_MAX_BYTES} 字节上限` }
    text = readFileSync(target, 'utf8')
  } catch {
    return { ok: false, problem: '台账文件不可读' }
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, problem: '台账不是合法 JSON' }
  }
  const parsed = parseLongTaskLedger(raw)
  if (!parsed.ok) return parsed
  if (parsed.ledger.sessionId !== sessionId || parsed.ledger.runId !== runId) {
    return { ok: false, problem: '台账归属（sessionId/runId）与路径不一致' }
  }
  return { ok: true, ledger: parsed.ledger }
}

export function createWorkspaceLongTaskPort(db: LongTaskDb): WorkspaceLongTaskPort {
  return {
    read(userId, { sessionId, runId }) {
      const root = rootOfSession(db, userId, sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，无法读取长任务台账' }
      return readRecordFromDisk(root, sessionId, runId)
    },

    write(userId, ledger) {
      const root = rootOfSession(db, userId, ledger.sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，无法写入长任务台账' }
      return writeRecordToDisk(root, ledger)
    },

    resume(userId, { sessionId, runId }) {
      const root = rootOfSession(db, userId, sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，无法扫描长任务台账' }
      const dir = sessionDirOf(root, sessionId)
      /**
       * 1131 E2（R-01 扫描腿）：与读／写腿同一条真实落点判定，且排在 `existsSync`／`readdirSync` 之前。
       * 本腿原先只判叶子（目录 `isSymlink`、逐文件 `isSymlink`），祖先链不判：`.soforge` 或
       * `.soforge/long-task` 是指向根外的 junction 时，会话目录的**叶子不是链接**，叶子判据吃不到，
       * 于是根外那枚台账被扫读回来当「本会话最近一次其它运行」，越界数据进续跑投影并触发一次对账回写。
       * 词法前缀判在这里补不上去：`sessionDirOf` 只拼哈希段，`..` 与绝对形制本来就进不来，真洞在解链。
       */
      if (!isWorkspaceRealContained(resolve(root), dir)) {
        return { ok: false, problem: '台账目录真实落点越出本会话工作区，已拒绝' }
      }
      if (!existsSync(dir)) return { ok: true, ledger: null, repairs: [], changed: false, problems: [] }
      if (isSymlink(dir)) return { ok: false, problem: '台账目录是符号链接，已拒绝' }
      let names: string[]
      try {
        names = readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
      } catch {
        return { ok: false, problem: '台账目录不可读' }
      }
      let latest: LongTaskLedgerRecord | null = null
      let latestAt = Number.NEGATIVE_INFINITY
      const problems: string[] = []
      for (const name of names) {
        const file = join(dir, name)
        if (isSymlink(file)) {
          problems.push(`${name}: 符号链接已忽略`)
          continue
        }
        /**
         * 1131 E2：逐文件也走同一条真实落点复判，排在 `lstatSync`／`readFileSync` 之前；拒因入
         * `problems`（与「符号链接已忽略」同形制），不把单枚坏名位升级成整腿失败。本机任何出界名位
         * 都先被上面的叶子 `isSymlink` 吃掉 ⇒ 本行是 belt（防 `isSymlink` 与 realpath 两轴不一致的
         * 平台／Node 版本），故不另立用例，红证见 dir 那枚臂。
         */
        if (!isWorkspaceRealContained(resolve(root), file)) {
          problems.push(`${name}: 真实落点越出本会话工作区已忽略`)
          continue
        }
        let raw: unknown
        try {
          if (lstatSync(file).size > LONG_TASK_LEDGER_MAX_BYTES) {
            problems.push(`${name}: 超过大小上限已忽略`)
            continue
          }
          raw = JSON.parse(readFileSync(file, 'utf8'))
        } catch {
          problems.push(`${name}: 不是合法 JSON 已忽略`)
          continue
        }
        const parsed = parseLongTaskLedger(raw)
        if (!parsed.ok) {
          problems.push(`${name}: ${parsed.problem}`)
          continue
        }
        if (parsed.ledger.sessionId !== sessionId) {
          problems.push(`${name}: sessionId 与目录不一致已忽略`)
          continue
        }
        if (parsed.ledger.runId === runId) continue
        const at = Date.parse(parsed.ledger.updatedAt)
        const rank = Number.isFinite(at) ? at : 0
        if (!latest || rank > latestAt || (rank === latestAt && parsed.ledger.runId > latest.runId)) {
          latest = parsed.ledger
          latestAt = rank
        }
      }
      if (!latest) return { ok: true, ledger: null, repairs: [], changed: false, problems }
      const reconciled = reconcileLongTaskLedger(latest, (relPath) => artifactFileExists(root, relPath))
      let changed = reconciled.repairs.length > 0
      if (changed) {
        const written = writeRecordToDisk(root, reconciled.ledger)
        if (!written.ok) {
          problems.push(`对账台账回写失败：${written.problem}`)
          changed = false
        }
      }
      return { ok: true, ledger: reconciled.ledger, repairs: reconciled.repairs, changed, problems }
    },

    checkArtifact(userId, { sessionId, relPath }) {
      const resolved = normalizeWorkspaceRelativePath(relPath)
      if (!resolved.ok) return { ok: false, problem: resolved.problem }
      const root = rootOfSession(db, userId, sessionId)
      if (!root) return { ok: false, problem: '当前会话没有绑定工作区，无法核验产物文件' }
      return { ok: true, exists: artifactFileExists(root, resolved.relPath) }
    },
  }
}
