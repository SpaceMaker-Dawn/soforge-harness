import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'
import type { AgentLongTaskPolicy, AgentPresetDescriptor } from '@soforge/harness-protocol'
import { longTaskPolicyProblems } from './long-task.ts'
import type { AgentPreset } from './preset.ts'

/**
 * Agent Long Task 规范 §13／§15 B2：**预设目录包**的文件面装载器。
 *
 * 照 `packages/harness-skill/src/skill-fs.ts` 的三根形制实现（project／custom／user）：
 * - 目录包：`<root>/<id>/AGENT.md`（可带资源文件）；扁平包：`<root>/<name>.md`；
 * - frontmatter 键闭集，重复键/未知键/类型错误/非法 `longTask` 整包无效（`error`，不「部分生效」）；
 *   1126 起目录包只收 `sessionShape: plan`——声明 `free-create` 按 `PRESET_FRONTMATTER_INVALID` 整包拒收；
 * - 内容哈希覆盖包内排序后的「相对路径 + 字节」；符号链接入口/资源一律拒绝；含可执行内容（脚本/二进制/
 *   可执行位/shebang）的包需一次显式信任确认（写状态文件并留审计行）；
 * - 状态（根启停、包启停、信任哈希）落独立 JSON（宿主置于 `userData/preset-packages.json`），原子替换；
 * - 根不得取 `process.cwd()`（打包态陷阱：须随应用资源目录显式传入）；缺省仅内置预设启用，
 *   三根与目录包均须显式启用；启动对账日志点名不可用原因，视图/描述符带 `unavailableReason`。
 *
 * 不变量：本文件不 import electron、不读数据库、不改 `AGENT_PRESET_MANIFEST`；仅做文件扫描、声明
 * 校验与状态管理。宿主把 `presets()` 交给 `AgentRegistry`，`descriptors()` 用于座位面呈现不可用原因。
 */

export const PRESET_ROOT_NAMES = ['project', 'custom', 'user'] as const
export type PresetRootName = (typeof PRESET_ROOT_NAMES)[number]
export type PresetPackageSource = 'builtin' | PresetRootName

/** frontmatter 闭集（AGENT.md 的 `kind: agent` 声明面）；新增键须同批改本常量与文档。 */
export const PRESET_FRONTMATTER_KEYS = [
  'kind',
  'id',
  'name',
  'description',
  'version',
  'sessionShape',
  'payloadRequired',
  'carrier',
  'skills',
  'tools',
  'longTask',
] as const
export type PresetFrontmatterKey = (typeof PRESET_FRONTMATTER_KEYS)[number]

/** 目录包会话链闭集（1126：`free-create` 链保留休眠、无在册预设命中，目录包不得再声明）。 */
export const PRESET_SESSION_SHAPES = ['plan'] as const
export type PresetSessionShapeValue = (typeof PRESET_SESSION_SHAPES)[number]

export interface PresetFrontmatter {
  kind?: string
  id?: string
  name?: string
  description?: string
  version?: string
  sessionShape?: PresetSessionShapeValue
  payloadRequired?: boolean
  carrier?: 'dedicated'
  skills?: string[]
  tools?: string[]
  longTask?: AgentLongTaskPolicy
}

export interface ParsedPresetMarkdown {
  frontmatter: PresetFrontmatter
  body: string
}

export type PresetFsErrorCode =
  | 'PRESET_NOT_FOUND'
  | 'PRESET_FRONTMATTER_INVALID'
  | 'PRESET_TRUST_REQUIRED'
  | 'PRESET_UNAVAILABLE'
  | 'PRESET_ROOT_INVALID'

export class PresetFsError extends Error {
  readonly code: PresetFsErrorCode

  constructor(code: PresetFsErrorCode, message: string) {
    super(message)
    this.name = 'PresetFsError'
    this.code = code
  }
}

export interface PresetPackageRecord {
  id: string
  name: string
  description: string
  version: string
  source: PresetRootName
  path: string
  entryPath: string
  directory: boolean
  executable: boolean
  hash: string
  resources: string[]
  sessionShape: PresetSessionShapeValue
  payloadRequired: boolean
  skills: string[]
  tools: string[]
  longTask?: AgentLongTaskPolicy
  /** frontmatter/形状/声明错误；非空时列表可见但不可用（整包无效） */
  error?: string
}

export interface PresetPackageRoots {
  project: string
  custom: string
  user: string
}

export interface PresetPackageRootInfo {
  kind: 'agent-preset'
  source: PresetRootName
  path: string
  enabled: boolean
  editable: boolean
  exists: boolean
  packageCount: number
}

export interface PresetPackageView {
  kind: 'agent-preset'
  id: string
  name: string
  description: string
  version: string
  source: PresetPackageSource
  path: string
  enabled: boolean
  executable: boolean
  trusted: boolean
  hash: string
  resourceCount: number
  editable: boolean
  longTask?: AgentLongTaskPolicy
  /** 不可用原因（坏包 / 根未启用 / 未启用 / 可执行未信任）；可用时缺席 */
  unavailableReason?: string
  /** 仅坏包：声明/形状错误（与 unavailableReason 同值） */
  error?: string
}

export interface PresetPackageAuditEntry {
  time: string
  client: string
  tool: 'presets.trust'
  presetId: string
  confirmation: 'allowed' | 'denied'
}

export interface PresetPackageProviderOptions {
  roots: PresetPackageRoots
  /** 状态文件路径（宿主 userData/preset-packages.json）；缺省仅内存态 */
  statePath?: string
  builtinPresets?: readonly AgentPreset[]
  audit?(entry: PresetPackageAuditEntry): void
  now?(): Date
}

interface PresetPackageState {
  version: 1
  roots: {
    project: { enabled: boolean }
    custom: { enabled: boolean; path?: string }
    user: { enabled: boolean; path?: string }
  }
  packages: Record<string, { enabled?: boolean; trustedHash?: string; trustedAt?: string }>
}

const STATE_VERSION = 1
const ID_PATTERN = /^agent-[a-z0-9][a-z0-9-]{0,47}$/
const SKILL_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/
const TOOL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/
const EXECUTABLE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts', '.py', '.rb', '.sh', '.bash', '.zsh',
  '.ps1', '.bat', '.cmd', '.exe', '.dll', '.node', '.wasm', '.jar', '.so', '.dylib',
])

function parseFlowValue(raw: string, lineLabel: string): unknown {
  const text = raw.trim()
  if (!text) return ''
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1)
  }
  if (text === 'true') return true
  if (text === 'false') return false
  if (/^-?\d+$/.test(text)) return Number(text)
  if (text.startsWith('[')) {
    if (!text.endsWith(']')) throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `${lineLabel} 的数组未闭合`)
    const inner = text.slice(1, -1).trim()
    if (!inner) return []
    return inner.split(',').map((item) => {
      const value = parseFlowValue(item.trim(), lineLabel)
      if (typeof value !== 'string') {
        throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `${lineLabel} 的数组元素必须是字符串`)
      }
      return value
    })
  }
  if (text.startsWith('{')) {
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `${lineLabel} 的对象必须是合法 JSON 流式写法`)
    }
  }
  return text
}

function parseLongTaskBlock(lines: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const seen = new Set<string>()
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!.trim()
    if (!line || line.startsWith('#')) continue
    if (!/^\s+/.test(lines[index]!)) continue
    const separator = line.indexOf(':')
    if (separator <= 0) {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `longTask 子行不是 key: value：${line}`)
    }
    const key = line.slice(0, separator).trim()
    if (!key) throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'longTask 子键为空')
    if (seen.has(key)) throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `longTask 子键 ${key} 重复`)
    seen.add(key)
    out[key] = parseFlowValue(line.slice(separator + 1), `longTask.${key}`)
  }
  return out
}

/**
 * 解析预设包 Markdown 的 frontmatter。最小 `<key>: <value>` 解析（不引入 YAML 依赖）；
 * `longTask` 支持块（缩进子键）或单行 JSON 流式写法。键闭集、重复键/未知键/类型错整包拒。
 */
export function parsePresetMarkdown(text: string): ParsedPresetMarkdown {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized)
  if (!match) {
    throw new PresetFsError('PRESET_FRONTMATTER_INVALID', '缺少 frontmatter（文件必须以 --- 开头并以 --- 结束）')
  }
  const frontmatter: PresetFrontmatter = {}
  const seen = new Set<string>()
  const lines = match[1]!.split('\n')
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]!
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    if (/^\s/.test(raw)) {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `frontmatter 第 ${index + 2} 行不得缩进（仅 longTask 块内可缩进）`)
    }
    const separator = line.indexOf(':')
    if (separator <= 0) {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `frontmatter 第 ${index + 2} 行不是 key: value`)
    }
    const key = line.slice(0, separator).trim()
    if (!(PRESET_FRONTMATTER_KEYS as readonly string[]).includes(key)) {
      throw new PresetFsError(
        'PRESET_FRONTMATTER_INVALID',
        `未知 frontmatter 键 ${key}；允许：${PRESET_FRONTMATTER_KEYS.join(', ')}`,
      )
    }
    if (seen.has(key)) throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `frontmatter 键 ${key} 重复`)
    seen.add(key)
    let rawValue = line.slice(separator + 1).trim()
    if (key === 'longTask' && !rawValue) {
      const blockLines: string[] = []
      let cursor = index + 1
      while (cursor < lines.length) {
        const candidate = lines[cursor]!
        if (!candidate.trim()) {
          blockLines.push(candidate)
          cursor += 1
          continue
        }
        if (!/^\s+/.test(candidate)) break
        blockLines.push(candidate)
        cursor += 1
      }
      index = cursor - 1
      assignPresetFrontmatter(frontmatter, key as PresetFrontmatterKey, parseLongTaskBlock(blockLines))
      continue
    }
    if (!rawValue) rawValue = ''
    assignPresetFrontmatter(frontmatter, key as PresetFrontmatterKey, parseFlowValue(rawValue, key))
  }
  const validated = validatePresetFrontmatter(frontmatter)
  return { frontmatter: validated, body: normalized.slice(match[0].length).replace(/^\n/, '') }
}

function assignPresetFrontmatter(frontmatter: PresetFrontmatter, key: PresetFrontmatterKey, value: unknown): void {
  switch (key) {
    case 'kind':
    case 'id':
    case 'name':
    case 'description':
    case 'version':
    case 'sessionShape':
    case 'carrier':
      if (typeof value !== 'string') throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `${key} 必须是字符串`)
      frontmatter[key] = value as never
      return
    case 'payloadRequired':
      if (typeof value !== 'boolean') throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'payloadRequired 必须是布尔值')
      frontmatter.payloadRequired = value
      return
    case 'skills':
    case 'tools':
      if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
        throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `${key} 必须是字符串数组`)
      }
      frontmatter[key] = value as string[]
      return
    case 'longTask':
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'longTask 必须是对象（块或 JSON 流式写法）')
      }
      frontmatter.longTask = value as AgentLongTaskPolicy
      return
  }
}

function validatePresetFrontmatter(frontmatter: PresetFrontmatter): PresetFrontmatter {
  if (frontmatter.kind !== 'agent') {
    throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'kind 必须是 agent（预设目录包）')
  }
  const id = frontmatter.id?.trim() ?? ''
  if (!ID_PATTERN.test(id)) {
    throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `id 必须匹配 agent-<short>（小写字母/数字/连字符，≤48）：${id}`)
  }
  if (!frontmatter.name?.trim()) throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'name 不能为空')
  if (!frontmatter.description?.trim()) throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'description 不能为空')
  if (frontmatter.sessionShape !== undefined && !(PRESET_SESSION_SHAPES as readonly string[]).includes(frontmatter.sessionShape)) {
    throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `sessionShape 必须是 ${PRESET_SESSION_SHAPES.join(' / ')} 之一`)
  }
  if (frontmatter.carrier !== undefined && frontmatter.carrier !== 'dedicated') {
    throw new PresetFsError('PRESET_FRONTMATTER_INVALID', 'carrier 仅支持 dedicated；资产型角色已归入 Skill 类目')
  }
  for (const skill of frontmatter.skills ?? []) {
    if (!SKILL_ID_PATTERN.test(skill)) {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `skills 条目不合法：${skill}`)
    }
  }
  for (const tool of frontmatter.tools ?? []) {
    if (!TOOL_ID_PATTERN.test(tool)) {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `tools 条目不合法：${tool}`)
    }
  }
  if (frontmatter.longTask !== undefined) {
    const problems = longTaskPolicyProblems(frontmatter.longTask)
    if (problems.length > 0) {
      throw new PresetFsError('PRESET_FRONTMATTER_INVALID', `longTask 声明不合法：${problems.join('；')}`)
    }
  }
  return {
    ...frontmatter,
    version: frontmatter.version?.trim() || '1.0.0',
    sessionShape: frontmatter.sessionShape ?? 'plan',
    payloadRequired: frontmatter.payloadRequired ?? false,
    skills: frontmatter.skills ?? [],
    tools: frontmatter.tools ?? [],
  }
}

function isSymlinkEntry(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

function packageFiles(directory: string): string[] {
  const files: string[] = []
  const walk = (current: string): void => {
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue
      const absolute = join(current, entry.name)
      if (entry.isDirectory()) walk(absolute)
      else if (entry.isFile()) files.push(absolute)
    }
  }
  walk(directory)
  return files.sort((left, right) => left.localeCompare(right))
}

function isExecutableFile(file: string): boolean {
  if (EXECUTABLE_EXTENSIONS.has(extname(file).toLowerCase())) return true
  let descriptor: number | undefined
  try {
    if ((statSync(file).mode & 0o111) !== 0) return true
    const head = Buffer.alloc(2)
    descriptor = openSync(file, 'r')
    const read = readSync(descriptor, head, 0, head.length, 0)
    return read === 2 && head[0] === 0x23 && head[1] === 0x21
  } catch {
    return false
  } finally {
    if (descriptor !== undefined) {
      try {
        closeSync(descriptor)
      } catch {
        // 读取失败已按不可执行处理
      }
    }
  }
}

function contentHashOf(files: readonly string[], base: string): string {
  const manifest = files
    .map((file) => relative(base, file).split(sep).join('/'))
    .map((relativePath, index) => {
      const digest = createHash('sha256').update(readFileSync(files[index]!)).digest('hex')
      return `${relativePath}:${digest}`
    })
    .sort()
    .join('\n')
  return createHash('sha256').update(manifest).digest('hex')
}

function readPresetPackage(
  source: PresetRootName,
  path: string,
  entryPath: string,
  directory: boolean,
  fallbackId: string,
): PresetPackageRecord {
  let error: string | undefined
  let frontmatter: PresetFrontmatter = {}
  if (isSymlinkEntry(entryPath)) {
    error = '预设入口不得是符号链接'
  } else {
    try {
      frontmatter = parsePresetMarkdown(readFileSync(entryPath, 'utf8')).frontmatter
    } catch (cause) {
      error = cause instanceof Error ? cause.message : '预设 frontmatter 不合法'
    }
  }
  const files = directory ? packageFiles(path) : [entryPath]
  const resources = directory
    ? files.map((file) => relative(path, file).split(sep).join('/')).filter((file) => file !== 'AGENT.md')
    : []
  const id = frontmatter.id ?? fallbackId
  const sessionShape = (frontmatter.sessionShape ?? 'plan') as PresetSessionShapeValue
  return {
    id,
    name: frontmatter.name ?? id,
    description: frontmatter.description ?? '',
    version: frontmatter.version ?? '1.0.0',
    source,
    path,
    entryPath,
    directory,
    executable: files.some((file) => isExecutableFile(file)),
    hash: contentHashOf(files, directory ? path : dirname(path)),
    resources,
    sessionShape,
    payloadRequired: frontmatter.payloadRequired === true,
    skills: [...(frontmatter.skills ?? [])],
    tools: [...(frontmatter.tools ?? [])],
    ...(frontmatter.longTask ? { longTask: frontmatter.longTask } : {}),
    ...(error ? { error } : {}),
  }
}

/** 扫描一个根：目录包（`<name>/AGENT.md`）+ 根级扁平 `.md`；符号链接跳过，根不可读按空列表。 */
export function scanPresetRoot(source: PresetRootName, rootPath: string): PresetPackageRecord[] {
  const root = resolve(rootPath)
  if (!existsSync(root)) return []
  let entries
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch {
    return []
  }
  const records: PresetPackageRecord[] = []
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.isSymbolicLink()) continue
    const absolute = join(root, entry.name)
    if (entry.isDirectory()) {
      const entryPath = join(absolute, 'AGENT.md')
      if (!existsSync(entryPath) && !isSymlinkEntry(entryPath)) continue
      records.push(readPresetPackage(source, absolute, entryPath, true, entry.name))
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md') && entry.name.toLowerCase() !== 'agent.md') {
      records.push(
        readPresetPackage(source, absolute, absolute, false, basename(entry.name, extname(entry.name))),
      )
    }
  }
  return records.sort((left, right) => left.id.localeCompare(right.id))
}

function presetOfRecord(record: PresetPackageRecord, available: boolean, unavailableReason?: string): AgentPreset {
  const descriptor: AgentPresetDescriptor = {
    presetId: record.id,
    name: record.name,
    version: record.version,
    capabilities: ['llm.complete'],
    available,
    ...(unavailableReason ? { unavailableReason } : {}),
    description: record.description,
    plan: [],
    ...(record.skills.length > 0 ? { skillScope: [...record.skills] } : {}),
    toolWhitelist: [...record.tools],
    sessionShape: record.sessionShape,
    carrier: 'dedicated',
    ...(record.payloadRequired ? { payloadRequired: true } : {}),
    ...(record.longTask ? { longTask: record.longTask } : {}),
  }
  return { descriptor, steps: [], suggestedCalls: [] }
}

/**
 * 预设目录包 provider：内置预设（编译期清单，恒启用且免信任）∪ 三根目录包。
 *
 * 缺省仅内置预设可用：三根默认关闭，目录包须「根启用 → 包启用」；含可执行内容的包还须以当前
 * 内容哈希做一次显式信任确认（`confirmTrust`）并写审计行，内容变化后旧信任失效（fail closed）。
 */
export class PresetPackageProvider {
  readonly kind = 'agent-preset' as const
  readonly #roots: PresetPackageRoots
  readonly #statePath: string | undefined
  readonly #builtinPresets: readonly AgentPreset[]
  readonly #audit: ((entry: PresetPackageAuditEntry) => void) | undefined
  readonly #now: () => Date
  #state: PresetPackageState

  constructor(options: PresetPackageProviderOptions) {
    for (const source of PRESET_ROOT_NAMES) {
      assertPresetRootSafe(options.roots[source], `roots.${source}`)
    }
    this.#roots = { ...options.roots }
    this.#statePath = options.statePath
    this.#builtinPresets = options.builtinPresets ?? []
    this.#audit = options.audit
    this.#now = options.now ?? (() => new Date())
    this.#state = this.#readState()
  }

  /** 启动对账日志：每根一卷 + 每个目录包一行状态/不可用原因（坏包必点名）。 */
  reconcileLog(): string[] {
    const lines: string[] = [`[presets] builtin=${this.#builtinPresets.length}`]
    for (const source of PRESET_ROOT_NAMES) {
      const path = this.#rootPath(source)
      const records = scanPresetRoot(source, path)
      lines.push(
        `[presets] root ${source}=${path} enabled=${this.#rootEnabled(source)} packages=${records.length}`,
      )
    }
    for (const view of this.list()) {
      if (view.source === 'builtin') continue
      lines.push(
        view.unavailableReason
          ? `[presets] ${view.source}:${view.id} unavailable: ${view.unavailableReason}`
          : `[presets] ${view.source}:${view.id} enabled hash=${view.hash.slice(0, 12)}`,
      )
    }
    return lines
  }

  list(): PresetPackageView[] {
    const views: PresetPackageView[] = this.#builtinPresets.map((preset) => this.#builtinView(preset))
    const seen = new Set(this.#builtinPresets.map((preset) => preset.descriptor.presetId))
    for (const source of PRESET_ROOT_NAMES) {
      for (const record of scanPresetRoot(source, this.#rootPath(source))) {
        if (seen.has(record.id)) continue
        seen.add(record.id)
        views.push(this.#decorate(record))
      }
    }
    return views
  }

  roots(): PresetPackageRootInfo[] {
    return PRESET_ROOT_NAMES.map((source) => {
      const path = this.#rootPath(source)
      return {
        kind: 'agent-preset' as const,
        source,
        path,
        enabled: this.#rootEnabled(source),
        editable: source !== 'project',
        exists: existsSync(path),
        packageCount: scanPresetRoot(source, path).length,
      }
    })
  }

  /** 可用预设（内置 + 已启用且已信任的目录包）；不可用包不进入运行注册面。 */
  presets(): AgentPreset[] {
    const presets = [...this.#builtinPresets]
    for (const source of PRESET_ROOT_NAMES) {
      for (const record of scanPresetRoot(source, this.#rootPath(source))) {
        const view = this.#decorate(record)
        if (view.enabled) presets.push(presetOfRecord(record, true))
      }
    }
    return presets
  }

  /**
   * 目录面全量预设（可用 + 不可用）：不可用项 `descriptor.available=false` 且带
   * `unavailableReason`，供宿主 `agents:list` 呈现（运行入口另按 `available=false` 拒绝）。
   */
  catalogPresets(): AgentPreset[] {
    const presets: AgentPreset[] = [...this.#builtinPresets]
    const seen = new Set(this.#builtinPresets.map((preset) => preset.descriptor.presetId))
    for (const source of PRESET_ROOT_NAMES) {
      for (const record of scanPresetRoot(source, this.#rootPath(source))) {
        if (seen.has(record.id)) continue
        seen.add(record.id)
        const view = this.#decorate(record)
        presets.push(presetOfRecord(record, view.enabled, view.unavailableReason))
      }
    }
    return presets
  }

  /** 座位面描述符：含不可用条目（`available: false` + `unavailableReason`），坏包不静默消失。 */
  descriptors(): AgentPresetDescriptor[] {
    const descriptors: AgentPresetDescriptor[] = this.#builtinPresets.map((preset) => ({
      ...preset.descriptor,
      available: true,
    }))
    const seen = new Set(descriptors.map((item) => item.presetId))
    for (const source of PRESET_ROOT_NAMES) {
      for (const record of scanPresetRoot(source, this.#rootPath(source))) {
        if (seen.has(record.id)) continue
        seen.add(record.id)
        const view = this.#decorate(record)
        descriptors.push(
          presetOfRecord(record, view.enabled, view.unavailableReason).descriptor,
        )
      }
    }
    return descriptors
  }

  setRootEnabled(source: PresetRootName, enabled: boolean): PresetPackageRootInfo[] {
    if (source === 'project') this.#state.roots.project.enabled = enabled
    else {
      this.#state.roots[source].enabled = enabled
      if (enabled) mkdirSync(this.#rootPath(source), { recursive: true })
    }
    this.#persist()
    return this.roots()
  }

  /** 选择 custom/user 根真实路径；只接受绝对路径且不得等于 process.cwd()，只写状态不扫描根外。 */
  setRootPath(source: PresetRootName, path: string): PresetPackageRootInfo[] {
    if (source === 'project') {
      throw new PresetFsError('PRESET_ROOT_INVALID', 'project 根路径不可修改')
    }
    assertPresetRootSafe(path, `roots.${source}`)
    this.#state.roots[source].path = normalize(resolve(path))
    mkdirSync(this.#state.roots[source].path!, { recursive: true })
    this.#persist()
    return this.roots()
  }

  setPackageEnabled(id: string, enabled: boolean): PresetPackageView[] {
    const record = this.#findRecord(id)
    if (!record) throw new PresetFsError('PRESET_NOT_FOUND', `预设包不存在：${id}`)
    if (enabled) {
      if (!this.#rootEnabled(record.source)) {
        throw new PresetFsError('PRESET_UNAVAILABLE', '来源根未启用，请先启用该来源')
      }
      if (record.error) throw new PresetFsError('PRESET_UNAVAILABLE', `预设包不可用：${record.error}`)
      if (record.executable && this.#trustedHash(record) !== record.hash) {
        throw new PresetFsError('PRESET_TRUST_REQUIRED', `预设包 ${id} 含可执行内容，启用前需要信任确认`)
      }
    }
    const key = stateKey(record)
    this.#state.packages[key] = { ...(this.#state.packages[key] ?? {}), enabled }
    this.#persist()
    return this.list()
  }

  /** 首次启用含可执行内容的包时确认信任：哈希须与当前内容一致，确认后写状态 + 审计行。 */
  confirmTrust(id: string, hash: string): PresetPackageView[] {
    const record = this.#findRecord(id)
    if (!record) throw new PresetFsError('PRESET_NOT_FOUND', `预设包不存在：${id}`)
    if (record.error) throw new PresetFsError('PRESET_UNAVAILABLE', `预设包不可用：${record.error}`)
    if (!record.executable) return this.list()
    if (hash !== record.hash) {
      throw new PresetFsError('PRESET_TRUST_REQUIRED', '预设包内容已变化，请刷新后重新确认')
    }
    if (!this.#rootEnabled(record.source)) {
      throw new PresetFsError('PRESET_UNAVAILABLE', '来源根未启用，请先启用该来源')
    }
    const key = stateKey(record)
    if (this.#state.packages[key]?.trustedHash === hash) return this.list()
    this.#state.packages[key] = {
      ...(this.#state.packages[key] ?? {}),
      trustedHash: hash,
      trustedAt: this.#now().toISOString(),
      enabled: true,
    }
    this.#persist()
    this.#audit?.({
      time: this.#now().toISOString(),
      client: 'desktop',
      tool: 'presets.trust',
      presetId: id,
      confirmation: 'allowed',
    })
    return this.list()
  }

  /** 撤销信任：清可信哈希并停用；再次启用必须重新确认。 */
  revokeTrust(id: string): PresetPackageView[] {
    const record = this.#findRecord(id)
    if (!record) throw new PresetFsError('PRESET_NOT_FOUND', `预设包不存在：${id}`)
    const key = stateKey(record)
    if (!this.#state.packages[key]?.trustedHash) return this.list()
    this.#state.packages[key] = { enabled: false }
    this.#persist()
    this.#audit?.({
      time: this.#now().toISOString(),
      client: 'desktop',
      tool: 'presets.trust',
      presetId: id,
      confirmation: 'denied',
    })
    return this.list()
  }

  // ------------------------------------------------------------------

  #builtinView(preset: AgentPreset): PresetPackageView {
    const descriptor = preset.descriptor
    return {
      kind: 'agent-preset',
      id: descriptor.presetId,
      name: descriptor.name,
      description: descriptor.description ?? '',
      version: descriptor.version,
      source: 'builtin',
      path: `builtin:${descriptor.presetId}`,
      enabled: true,
      executable: false,
      trusted: true,
      hash: `builtin:${descriptor.presetId}`,
      resourceCount: 0,
      editable: false,
      ...(descriptor.longTask ? { longTask: descriptor.longTask } : {}),
    }
  }

  #decorate(record: PresetPackageRecord): PresetPackageView {
    const rootEnabled = this.#rootEnabled(record.source)
    const state = this.#state.packages[stateKey(record)]
    const trusted = !record.executable || state?.trustedHash === record.hash
    const enabled = !record.error && rootEnabled && state?.enabled === true && trusted
    let unavailableReason: string | undefined
    if (record.error) unavailableReason = record.error
    else if (!rootEnabled) unavailableReason = `来源根 ${record.source} 未启用`
    else if (record.executable && !trusted) {
      unavailableReason = `含可执行内容，启用前需要信任确认（hash ${record.hash.slice(0, 8)}）`
    } else if (state?.enabled !== true) unavailableReason = '预设包未启用'
    return {
      kind: 'agent-preset',
      id: record.id,
      name: record.name,
      description: record.description,
      version: record.version,
      source: record.source,
      path: record.path,
      enabled,
      executable: record.executable,
      trusted,
      hash: record.hash,
      resourceCount: record.resources.length,
      editable: true,
      ...(record.longTask ? { longTask: record.longTask } : {}),
      ...(unavailableReason ? { unavailableReason } : {}),
      ...(record.error ? { error: record.error } : {}),
    }
  }

  #findRecord(id: string): PresetPackageRecord | undefined {
    for (const source of PRESET_ROOT_NAMES) {
      const found = scanPresetRoot(source, this.#rootPath(source)).find((record) => record.id === id)
      if (found) return found
    }
    return undefined
  }

  #trustedHash(record: PresetPackageRecord): string | undefined {
    return this.#state.packages[stateKey(record)]?.trustedHash
  }

  #rootEnabled(source: PresetRootName): boolean {
    return this.#state.roots[source].enabled
  }

  #rootPath(source: PresetRootName): string {
    if (source === 'project') return this.#roots.project
    return this.#state.roots[source].path ?? this.#roots[source]
  }

  #readState(): PresetPackageState {
    const defaults: PresetPackageState = {
      version: STATE_VERSION,
      roots: {
        project: { enabled: false },
        custom: { enabled: false },
        user: { enabled: false },
      },
      packages: {},
    }
    if (!this.#statePath || !existsSync(this.#statePath)) return defaults
    try {
      const raw = JSON.parse(readFileSync(this.#statePath, 'utf8')) as Partial<PresetPackageState> | null
      if (!raw || typeof raw !== 'object') return defaults
      const roots = raw.roots as Partial<PresetPackageState['roots']> | undefined
      const packages = raw.packages && typeof raw.packages === 'object' ? raw.packages : {}
      const rootPathOf = (candidate: unknown): { path?: string } => {
        if (typeof candidate !== 'string') return {}
        try {
          assertPresetRootSafe(candidate, 'state.roots.path')
          return { path: normalize(resolve(candidate)) }
        } catch {
          return {}
        }
      }
      return {
        version: STATE_VERSION,
        roots: {
          project: { enabled: roots?.project?.enabled === true },
          custom: { enabled: roots?.custom?.enabled === true, ...rootPathOf(roots?.custom?.path) },
          user: { enabled: roots?.user?.enabled === true, ...rootPathOf(roots?.user?.path) },
        },
        packages,
      }
    } catch {
      return defaults
    }
  }

  #persist(): void {
    if (!this.#statePath) return
    mkdirSync(dirname(this.#statePath), { recursive: true })
    const temporary = `${this.#statePath}.${process.pid}.${Date.now()}.tmp`
    writeFileSync(temporary, `${JSON.stringify(this.#state, null, 2)}\n`, { mode: 0o600 })
    renameSync(temporary, this.#statePath)
  }
}

function stateKey(record: Pick<PresetPackageRecord, 'source' | 'id'>): string {
  return `${record.source}:${record.id}`
}

/** 根安全断言：绝对路径、无控制字符、不得等于 process.cwd()（打包态陷阱）。 */
function assertPresetRootSafe(path: string, label: string): void {
  if (typeof path !== 'string' || !path.trim()) {
    throw new PresetFsError('PRESET_ROOT_INVALID', `${label} 不能为空`)
  }
  if (CONTROL_CHAR_RE.test(path)) {
    throw new PresetFsError('PRESET_ROOT_INVALID', `${label} 含控制字符`)
  }
  if (!isAbsolute(path)) {
    throw new PresetFsError('PRESET_ROOT_INVALID', `${label} 必须是绝对路径（不得相对当前目录）`)
  }
  const normalized = resolve(path)
  const cwd = resolve(process.cwd())
  const same = process.platform === 'win32'
    ? normalized.toLowerCase() === cwd.toLowerCase()
    : normalized === cwd
  if (same) {
    throw new PresetFsError('PRESET_ROOT_INVALID', `${label} 不得取 process.cwd()（须随应用资源目录）`)
  }
}
