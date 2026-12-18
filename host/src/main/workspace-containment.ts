import { existsSync, realpathSync } from 'node:fs'
import { isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'

/**
 * 1128 I-01：工作区产出边界的唯一判据面（宿主）。
 *
 * 这里只收口三件事：
 * 1. **目录字面的唯一来源**——`WORKSPACE_OUTPUTS_DIRNAME`／`WORKSPACE_IMAGES_SUBDIR`／
 *    `workspaceOutputRelDir`。写侧（落盘目录与返回的相对路径）与读侧（`bindings/media-protocol.ts`
 *    的可服务范围前缀）都从这里取值，改一处即两侧同变；此前盘上是三处独立字面，
 *    漏改任一处就是「写到一个目录、从另一个目录读」（判据＝方案验收 AC-13）。
 * 2. **包含性判定按解析后的真实路径**（D-03 ③）：先 `resolve` 比相对段，再对存在的最深祖先做
 *    `realpathSync` 复判。字符归一不等于防逃——归一只挡 `..` 与分隔符，挡不住目录里
 *    预先放好的符号链接。
 * 3. **拒绝的载体** `WorkspaceBoundaryError`：带稳定 `code`（`bindings/ipc/transport.ts` 的
 *    structured 判定把它透传进 IPC 信封，渲染层据此区分边界拒绝与引擎故障）与可诊断的 `reason`。
 *
 * 盘符大小写与分隔符差异由「两侧同过 `resolve`」消化，比较一律用 `relative` 的相对段形制，
 * 不做 `startsWith(root + sep)` 式的字符串前缀（那种写法在大小写盘符与尾分隔符上都会走偏）。
 */

/** 产出总目录名（读取侧前缀锚）：工作区根下唯一可服务的子树 */
export const WORKSPACE_OUTPUTS_DIRNAME = 'outputs'
/** 产出总目录下的图片层：定稿落点＝产出目录／图片层／会话段（Q-02＋Q-05） */
export const WORKSPACE_IMAGES_SUBDIR = 'images'
/** 边界拒绝的稳定错误码字面（`IpcResult.error.code`） */
export const WORKSPACE_ESCAPE_CODE = 'workspace_escape'

/** 拒绝成因：只用于日志与用例定位，不进用户文案 */
export type WorkspaceBoundaryReason =
  | 'output-root-missing'
  | 'escape-before-write'
  | 'escape-after-realpath'
  | 'outside-overwrite-rejected'

export class WorkspaceBoundaryError extends Error {
  readonly code = WORKSPACE_ESCAPE_CODE
  readonly reason: WorkspaceBoundaryReason

  constructor(reason: WorkspaceBoundaryReason, message: string) {
    super(message)
    this.name = 'WorkspaceBoundaryError'
    this.reason = reason
  }
}

/**
 * 会话段／文件名片段的字符归一（自 `workspace-output.ts` 迁出，行为逐字保持）。
 *
 * 它只是「让名字可落盘」，不是包含性判定：归一后再过 `resolve` 复判才是边界（R-02）。
 */
export function workspaceSegment(value: string, fallback: string): string {
  const cleaned = String(value ?? '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, 120)
  return cleaned || fallback
}

/** 产出目录的相对路径（正斜杠、相对工作区根）：图片层在总目录之下，会话段在图片层之下 */
export function workspaceOutputRelDir(sessionSegment: string): string {
  return [WORKSPACE_OUTPUTS_DIRNAME, WORKSPACE_IMAGES_SUBDIR, workspaceSegment(sessionSegment, 'session')].join('/')
}

/** 产出目录的绝对路径（写侧唯一的目录构造点） */
export function workspaceOutputDir(root: string, sessionSegment: string): string {
  return resolve(root, workspaceOutputRelDir(sessionSegment))
}

/** `target` 解析后是否为 `rootDir` 的**真子项**（同一路径不算在内） */
export function isWorkspaceContained(rootDir: string, target: string): boolean {
  const rel = relative(resolve(rootDir), resolve(target))
  if (!rel) return false
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/**
 * 把「外部响应给出的相对路径形制输入」（引擎回的文件名）按**相对段**过同一条包含性判定。
 *
 * 空串与 `.` 视作非法；`..` 起头、绝对路径、跨盘符都判出界。合法的 `subfolder/x.png` 不受影响
 * ——本批只取它的扩展名，但判定先行，越界注入才拿得到稳定拒绝码（AC-02 的两臂即此形制）。
 */
export function isRelativePathContained(value: string): boolean {
  const rel = relative('.', normalize(String(value ?? '')))
  if (!rel || rel === '.') return false
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

/** 沿父链找到最近存在的祖先（目标尚未落盘时，realpath 只能判到已存在的那一层） */
function nearestExisting(target: string): string | null {
  let current = resolve(target)
  for (let depth = 0; depth < 64; depth += 1) {
    if (existsSync(current)) return current
    const parent = resolve(current, '..')
    if (parent === current) return null
    current = parent
  }
  return null
}

/**
 * `target` 的**真实落点**是否仍在 `rootDir` 的真实落点内。
 *
 * 目标与其父链都不存在时退化为 `resolve` 判定（没有可跟的链接）；`realpathSync` 失败按出界处理
 * ——判不出归属就不写、就不服务，宁可拒一次也不放行一条读不到的路径。
 *
 * 目标尚未落盘时，`realpath` 只能判到已存在的最深祖先，缺失的那一段要补回去再比：否则「根目录下
 * 一个还没写出的新文件」会退化成「根 vs 根」而被误判出界（写侧第一次 `mkdir` 就走这条路）。
 */
export function isWorkspaceRealContained(rootDir: string, target: string): boolean {
  const rootAbs = resolve(rootDir)
  const targetAbs = resolve(target)
  if (!isWorkspaceContained(rootAbs, targetAbs)) return false
  const probe = nearestExisting(targetAbs)
  if (!probe) return true
  try {
    const effective = probe === targetAbs
      ? realpathSync(probe)
      : join(realpathSync(probe), relative(probe, targetAbs))
    return isWorkspaceContained(realpathSync(rootAbs), effective)
  } catch {
    return false
  }
}

/** 解析层断言：出界即抛（消息由调用方给本地化文案，本模块不依赖词条表） */
export function assertWorkspaceContained(
  rootDir: string,
  target: string,
  reason: WorkspaceBoundaryReason,
  message: string,
): string {
  const abs = resolve(target)
  if (!isWorkspaceContained(rootDir, abs)) throw new WorkspaceBoundaryError(reason, message)
  return abs
}

/** 真实落点复判（写后与「已存在的目录」两处用；出界即抛） */
export function assertWorkspaceRealContained(
  rootDir: string,
  target: string,
  reason: WorkspaceBoundaryReason,
  message: string,
): string {
  const abs = resolve(target)
  if (!isWorkspaceRealContained(rootDir, abs)) throw new WorkspaceBoundaryError(reason, message)
  return abs
}
