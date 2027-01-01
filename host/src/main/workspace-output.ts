import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import type {
  ComfyImageRef,
  SaveWorkspaceOutputArgs,
  WorkspaceExternalSaveResult,
  WorkspaceOutputSaved,
} from '@soforge/harness-protocol'
import { tNative } from './locale'
import type { WorkspaceDb } from './workspace-db'
import {
  WorkspaceBoundaryError,
  assertWorkspaceContained,
  assertWorkspaceRealContained,
  isRelativePathContained,
  isWorkspaceRealContained,
  workspaceOutputDir,
  workspaceOutputRelDir,
  workspaceSegment,
} from './workspace-containment'

/**
 * 1141 去 Electron 耦：取 ComfyUI 产出字节用的网络实现由宿主注入。
 * 桌面主进程注入 Electron `net.fetch`（`host/src/main/index.ts`）；Web 宿主使用全局 `fetch`（缺省即全局）。
 */
type WorkspaceOutputFetch = (input: string) => Promise<Response>
let outputFetchImpl: WorkspaceOutputFetch = (input) => fetch(input)

export function setWorkspaceOutputFetcher(impl: WorkspaceOutputFetch): void {
  outputFetchImpl = impl
}

/**
 * ComfyUI 产出的落盘腿（1128 收口）。
 *
 * 两条通道各管一件事，共用同一段取字节逻辑：
 * - `saveComfyOutput`（`workspace:save-output`）：自动落盘**只在当前工作区根内**，目录字面一律
 *   经 `workspace-containment.ts` 取（读写同源＝AC-13），落点 `outputs/images/<会话段>/`。
 * - `saveComfyOutputOutside`（`workspace:save-external`）：唯一例外通道，目标位置只来自宿主原生
 *   对话框（渲染层不回传路径＝FE-01／FE-03），且**只放开写类**——落点已存在即恒拒（Q-07=A）。
 *
 * 恒拒判在**实际写盘点**上（`named`），不判在对话框返回串上：无扩展名的返回会补上闭集扩展名，
 * 只判 `target` 就给扩展名回落留了覆写缝（评审 P0-1）。
 *
 * 边界判据是解析后的真实路径（含符号链接落地），不是输入字符串是否好看；越界一律抛
 * `WorkspaceBoundaryError`，由 `bindings/ipc/transport.ts` 的 structured 判定把 `code` 透传给渲染层。
 * 回收腿（`recycleOwn`）只删**本轮自己新建**的那一枚，且必留一条可见记录——红线本身仍是
 * 「不删工作区外的文件」，这条是自回收的例外，不是红线的例外（定档见实施方案 §7）。
 */

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
}

/** 扩展名不在闭集内的回落档（D-04 ②：本批不保留「拒绝」分支，回落必须可分辨） */
const EXTENSION_FALLBACK = '.png'

/** 例外通道审计件的落点文件名（只落 userData，内容不含任何绝对路径明文＝Q-08=A） */
const EXTERNAL_WRITE_LOG = 'workspace-external-writes.jsonl'

/** 整路径指纹的长度：够定位一次例外，又不足以被人反推目录结构 */
const PATH_HASH_CHARS = 12

/** 路径指纹（Q-08=A：绝对路径只以指纹出现，明文不落审计面与日志行） */
function pathFingerprint(path: string): string {
  return createHash('sha256').update(resolve(path)).digest('hex').slice(0, PATH_HASH_CHARS)
}

/**
 * 回收本轮自己刚建的那一枚，并留一条可见记录（评审裁定①＝不得静默）。
 *
 * 调用方负责先证明「这枚是我们建的」：写侧走 `flag: 'wx'`（EEXIST＝别人的件，直接不回收），
 * 或在写前取 `existsSync` 基线。这里只删一个明确的路径，不删目录、不做批量清理。
 */
function recycleOwn(file: string, workspaceId: string, reason: string): void {
  const name = basename(file)
  const hash = pathFingerprint(file)
  rmSync(file, { force: true })
  console.warn(`[1128] recycle reason=${reason} workspace=${workspaceId} name=${name} pathHash=${hash}`)
}

function assertEndpoint(raw: string) {
  const url = new URL(raw)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('ComfyUI 只支持 http/https')
  return `${url.origin}${url.pathname}`.replace(/\/+$/, '')
}

export function mimeForPath(path: string) {
  return MIME[extname(path).toLowerCase()] ?? 'application/octet-stream'
}

/** 扩展名过 `MIME` 键闭集（与 `mimeForPath` 天然同集）；未命中回落 `.png`（1131 R-06：回落位不再随返回值外发，判据就是 `relPath` 后缀本身） */
function extensionFor(filename: string): string {
  const raw = extname(filename).toLowerCase()
  return Object.prototype.hasOwnProperty.call(MIME, raw) ? raw : EXTENSION_FALLBACK
}

function assertImageRef(image: ComfyImageRef | undefined): asserts image is ComfyImageRef {
  if (!image || typeof image.filename !== 'string' || !image.filename) {
    throw new Error('ComfyUI 未返回产出文件名')
  }
}

/**
 * 引擎响应里的 `filename` 是不可信输入：先按相对段过同一条包含性判定，再取扩展名。
 *
 * 本批只用它的扩展名落盘，但判定先行——越界形制（`../../../x.png`、`C:\\Windows\\x.ini`）必须
 * 拿到稳定拒绝码而不是「碰巧被扩展名规则救回来」（AC-02 两臂）。合法的 `subfolder/x.png` 放行。
 */
function assertEngineFilename(image: ComfyImageRef, denied: string): void {
  if (isRelativePathContained(image.filename)) return
  throw new WorkspaceBoundaryError('escape-before-write', denied)
}

async function fetchComfyBytes(endpoint: string, image: ComfyImageRef): Promise<Buffer> {
  const params = new URLSearchParams({
    filename: image.filename,
    subfolder: image.subfolder ?? '',
    type: image.type ?? 'output',
  })
  const response = await outputFetchImpl(`${assertEndpoint(endpoint)}/view?${params.toString()}`)
  if (!response.ok) throw new Error(`读取 ComfyUI 产出失败（HTTP ${response.status}）`)
  return Buffer.from(await response.arrayBuffer())
}

/** 同名不覆盖：在工作区内递增串行序号（递增面始终在同一个目录内） */
function uniqueWithin(directory: string, stem: string, suffix: string): string {
  let file = join(directory, `${stem}${suffix}`)
  let serial = 1
  while (existsSync(file)) {
    file = join(directory, `${stem}-${serial}${suffix}`)
    serial += 1
  }
  return file
}

export async function saveComfyOutput(
  db: WorkspaceDb,
  userId: string,
  args: SaveWorkspaceOutputArgs,
): Promise<WorkspaceOutputSaved> {
  const root = db.workspacePath(userId, args.workspaceId)
  if (!root) {
    throw new WorkspaceBoundaryError('output-root-missing', tNative('workspace.outputRootMissing'))
  }
  assertImageRef(args.image)
  const denied = tNative('workspace.outputOutsideDenied')
  assertEngineFilename(args.image, denied)
  const bytes = await fetchComfyBytes(args.endpoint, args.image)

  const relDir = workspaceOutputRelDir(args.sessionId)
  const directory = workspaceOutputDir(root, args.sessionId)
  // 断言①：解析后的目录仍在根内（`workspaceSegment` 已吃掉穿越，这一步挡的是绝对路径与盘符注入）。
  assertWorkspaceContained(root, directory, 'escape-before-write', denied)
  // 目录已存在时先复判真实落点，链接出界就不写、也不借 `mkdir -p` 在根外铺目录。
  if (existsSync(directory)) assertWorkspaceRealContained(root, directory, 'escape-after-realpath', denied)
  mkdirSync(directory, { recursive: true })

  const suffix = extensionFor(args.image.filename)
  const file = uniqueWithin(directory, workspaceSegment(args.name, 'image'), suffix)
  assertWorkspaceContained(root, file, 'escape-before-write', denied)
  // 裁定②（红线）：写前再取一次存在性基线。`uniqueWithin` 已按同一谓词选过名，这一步守的是它到 `wx`
  // 之间的那道缝；真正的硬保证是下面的 `wx`（内核级 O_EXCL）。已存在就不是我们的件，绝不覆、更绝不删。
  if (existsSync(file)) throw new WorkspaceBoundaryError('outside-overwrite-rejected', denied)
  try {
    // `wx` 把「只删自己新建的那一枚」变成内核级保证：文件已存在即 EEXIST，我们没建过任何东西。
    writeFileSync(file, bytes, { flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      // 裁定②：`wx` 撞 EEXIST＝该名字在选名之后被别人占了。我们没建过任何东西——绝不覆、绝不删，
      // 只按「已被占用」拒（与上面写前基线同一码同文案），不外泄裸 errno 给渲染层。
      throw new WorkspaceBoundaryError('outside-overwrite-rejected', denied)
    }
    // P1-1：本轮半成品不留在工作区内。能进到这里说明 `wx` 已建出文件、只是写失败，回收的是自己的件。
    recycleOwn(file, args.workspaceId, 'write-failed')
    throw error
  }

  // 断言②：写后按 realpath 复判——`outputs` 整层或会话目录被换成链接、或链接在写的一瞬前后被
  // 换上，都要回收本轮产物（I-03：工作区外不留临时件）。能走到这里就说明 `wx` 写成功，
  // 该件必由本轮新建，故回收不违反「不删他人文件」的红线。
  if (!isWorkspaceRealContained(root, file)) {
    recycleOwn(file, args.workspaceId, 'escape-after-realpath')
    throw new WorkspaceBoundaryError('escape-after-realpath', denied)
  }

  return {
    workspaceId: args.workspaceId,
    relPath: `${relDir}/${basename(file)}`,
  }
}

/** 例外通道的审计行：绝对路径只以指纹出现，明文不进审计件（Q-08=A） */
function externalWriteRecord(destination: string, workspaceId: string, outcome: string) {
  return {
    time: new Date().toISOString(),
    workspaceId,
    riskAccepted: true,
    name: basename(destination),
    pathHash: pathFingerprint(destination),
    outcome,
  }
}

function appendExternalWriteRecord(auditDir: string, record: Record<string, unknown>): void {
  mkdirSync(auditDir, { recursive: true })
  appendFileSync(join(auditDir, EXTERNAL_WRITE_LOG), `${JSON.stringify(record)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  })
}

/**
 * 1128 I-09：例外通道（仅写类）。
 *
 * 前置在 `bindings/ipc/workspace-ipc.ts`：原生对话框指认 → 默认项为取消的警告确认 → 才进到这里。
 * 本函数不弹框、不读档位（Q-10=A＝逐次确认、无可复位状态），并且：
 * - 目标已存在即恒拒——删除／覆盖类一律不走例外（Q-07=A），复用边界拒绝同一码与文案，不新造话术；
 * - 每次执行留一条审计，只含 `basename` ＋整路径哈希前缀（AC-09）；
 * - 写失败也要留痕（`outcome`＝`write-failed`），再抛非边界错误供界面走「失败」而非「越界」文案。
 */
export async function saveComfyOutputOutside(
  db: WorkspaceDb,
  userId: string,
  args: SaveWorkspaceOutputArgs,
  destination: string,
  auditDir: string,
): Promise<WorkspaceExternalSaveResult> {
  const root = db.workspacePath(userId, args.workspaceId)
  if (!root) {
    throw new WorkspaceBoundaryError('output-root-missing', tNative('workspace.outputRootMissing'))
  }
  assertImageRef(args.image)
  // 目标只可能是原生对话框返回的绝对路径：相对形制或空串一律按「未指认」失败，绝不落到 cwd。
  if (typeof destination !== 'string' || !destination.trim() || !isAbsolute(destination)) {
    throw new Error(tNative('workspace.externalNoTarget'))
  }
  const target = resolve(destination)
  const denied = tNative('workspace.outputOutsideDenied')
  assertEngineFilename(args.image, denied)
  const suffix = extensionFor(args.image.filename)
  // 用户点名的扩展名保留（另存为语义），只在没给扩展名时补闭集内的那一枚。
  const named = extname(target) ? target : `${target}${suffix}`
  // 恒拒判在**实际写盘点** `named` 上，且 `target` 一并判（评审 P0-1）：
  // - 只判 `target` 时，无扩展名的对话框返回值会补上闭集扩展名再落盘，正好绕过恒拒去覆既有文件；
  // - `target` 自身存在（文件或同名目录）也拒——它意味着用户指认的位置已被占用，写进去要么覆要么错。
  // 删除／覆盖类一律不走例外（Q-07=A），复用边界拒绝的同码同文案，不新造话术。
  if (existsSync(target) || existsSync(named)) {
    throw new WorkspaceBoundaryError('outside-overwrite-rejected', denied)
  }
  const bytes = await fetchComfyBytes(args.endpoint, args.image)
  mkdirSync(dirname(named), { recursive: true })
  try {
    writeFileSync(named, bytes)
  } catch {
    appendExternalWriteRecord(auditDir, externalWriteRecord(named, args.workspaceId, 'write-failed'))
    throw new Error(tNative('workspace.externalWriteFailed'))
  }
  appendExternalWriteRecord(auditDir, externalWriteRecord(named, args.workspaceId, 'written'))
  return {
    saved: true,
    canceled: false,
    name: basename(named),
    bytes: bytes.byteLength,
  }
}
