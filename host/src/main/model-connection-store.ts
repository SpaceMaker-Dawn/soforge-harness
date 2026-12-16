import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  DEFAULT_MODEL_PROTOCOL,
  MODEL_CONNECTION_LIMITS,
  isModelConnectionKind,
  normalizeModelConnectionInput,
  type ModelConnectionInput,
  type ModelConnectionKind,
  type ModelConnectionPublic,
  type ModelProtocol,
} from '@soforge/harness-protocol'
import type { WorkspaceKeyProtector } from './workspace-snapshot'

export const MODEL_CONNECTIONS_FILE = 'models.bin'

const STORE_VERSION = 1

/**
 * 会话选择表的条数护栏（1076b 必修 5）：`sessionModels` 的键是会话 id，会话可以无限建，而本仓没有
 * 会话删除的回写钩子（工作台库在别处，删会话不会通知这里），不清就会随会话数线性长胖。
 * 判据取**插入序 FIFO**（淘汰最早写入的那一格），不用 TTL/最近使用——那要额外的时间位与可复算口径，
 * 而这份档案只有 `sessionId -> connectionId` 两列。读写两侧同一判据：读侧遇到超限档案同样只留前 512 格。
 * 被淘汰的会话不会报错：解析面按 (会话, 连接) 判据静默回落全局默认（见 CONTRACTS §1076b）。
 */
const SESSION_MODEL_LIMIT = 512

export interface StoredModelConnection {
  id: string
  name: string
  protocol: ModelProtocol
  baseUrl: string
  model: string
  /** 接入方式；老 `models.bin` 没有该位时字段缺席（不抬版本、不补写） */
  kind?: ModelConnectionKind
  /** 可选池成员（1076b）；字段缺席就是启用，只有显式 `false` 才停用（同样不抬版本、不补写） */
  enabled?: boolean
  apiKey: string
  createdAt: number
  updatedAt: number
}

interface StoredModelState {
  version: number
  activeId: string | null
  connections: StoredModelConnection[]
  /** `sessionId -> connectionId`（1076b）；无记录＝该会话未显式选择。老文件没有这一格，按空表处理 */
  sessionModels: Record<string, string>
}

export interface ModelConnectionSnapshot {
  connections: ModelConnectionPublic[]
  activeId: string | null
  sessionModels: Record<string, string>
  persisted: boolean
}

function emptyState(): StoredModelState {
  return { version: STORE_VERSION, activeId: null, connections: [], sessionModels: {} }
}

function toPublic(connection: StoredModelConnection): ModelConnectionPublic {
  const { apiKey: _apiKey, ...rest } = connection
  return { ...rest, hasKey: connection.apiKey.length > 0 }
}

function timestampOf(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
}

function parseStoredConnection(value: unknown): StoredModelConnection | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const id = typeof record.id === 'string' ? record.id.trim() : ''
  if (!id || id.length > 100) return null
  // 读侧对 `kind` / `enabled` 宽松：词表外的值（未来版本写入的新枚举、非布尔写法）按未提供处理，
  // 不能因为一个只驱动表单联动与池成员的判别位把整条连接判成损坏。
  let input: ModelConnectionInput
  try {
    input = normalizeModelConnectionInput({
      ...record,
      // 批量位只活在写侧请求体：档案里出现它即是脏值（不落库），也不该让它把整行判坏
      models: undefined,
      ...(isModelConnectionKind(record.kind) ? {} : { kind: undefined }),
      ...(typeof record.enabled === 'boolean' ? {} : { enabled: undefined }),
    })
  } catch {
    return null
  }
  const apiKey = typeof record.apiKey === 'string'
    ? record.apiKey.trim().slice(0, MODEL_CONNECTION_LIMITS.apiKey)
    : ''
  const createdAt = timestampOf(record.createdAt, Date.now())
  const updatedAt = timestampOf(record.updatedAt, createdAt)
  return {
    id,
    name: input.name,
    protocol: input.protocol ?? DEFAULT_MODEL_PROTOCOL,
    baseUrl: input.baseUrl,
    model: input.model,
    ...(input.kind ? { kind: input.kind } : {}),
    // 停用是 `false`：存在性判据必须是 `!== undefined`，不能照抄上一行的 truthy 展开
    ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
    apiKey,
    createdAt,
    updatedAt,
  }
}

function parseStoredState(value: unknown): StoredModelState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyState()
  const record = value as Record<string, unknown>
  const raw = Array.isArray(record.connections) ? record.connections : []
  const connections: StoredModelConnection[] = []
  for (const item of raw) {
    if (connections.length >= MODEL_CONNECTION_LIMITS.maxConnections) break
    const parsed = parseStoredConnection(item)
    if (parsed) connections.push(parsed)
  }
  const activeCandidate = typeof record.activeId === 'string' ? record.activeId : null
  const activeId = activeCandidate && connections.some((item) => item.id === activeCandidate)
    ? activeCandidate
    : null
  const sessionModels = parseStoredSessionModels(record.sessionModels)
  return { version: STORE_VERSION, activeId, connections, sessionModels }
}

/**
 * 每会话选择的读侧收口：只认「非空字符串 → 非空字符串」的条目，其余整格丢弃（老文件没有这一格）；
 * 条数按 `SESSION_MODEL_LIMIT` 截断，与写侧淘汰同一判据（超出的旧档案只留前 512 格）。
 */
function parseStoredSessionModels(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const entries: [string, string][] = []
  for (const [sessionId, connectionId] of Object.entries(value as Record<string, unknown>)) {
    if (entries.length >= SESSION_MODEL_LIMIT) break
    const session = sessionId.trim()
    const connection = typeof connectionId === 'string' ? connectionId.trim() : ''
    if (!session || session.length > 100 || !connection || connection.length > 100) continue
    entries.push([session, connection])
  }
  return Object.fromEntries(entries)
}

/**
 * 批量位判定（1111 R-06）：只有「含至少一枚非空字符串」的数组才是批量意图。
 * 形制非法（`"a,b"` 这类）故意不在这里拒——它会被分流到单条路径的 `normalizeModelConnectionInput`
 * 里抛出「型号列表不合法」，而不是在这里被静默当成没送批量位。
 */
export function isBatchSaveInput(input: ModelConnectionInput): boolean {
  const models = (input as { models?: unknown }).models
  return Array.isArray(models) && models.some((item) => typeof item === 'string' && item.trim().length > 0)
}

/**
 * 批量展开的型号集（1111 R-06）：`model` 恒在首位，`models` 追加其后并按插入序去重。
 * 缺省（没送批量位）即单条保存，展开结果就是那一枚——调用方不必分两条路径判空。
 */
function requestedModelIds(input: ModelConnectionInput): string[] {
  const out: string[] = []
  for (const model of [input.model, ...(input.models ?? [])]) {
    const trimmed = model.trim()
    if (trimmed && !out.includes(trimmed)) out.push(trimmed)
  }
  return out
}

/**
 * 模型连接的加密持久化：整份清单（含密钥）以系统安全存储加密后写入
 * `userData/models.bin`；安全存储不可用时只保留内存态，绝不写明文。
 */
export class ModelConnectionStore {
  readonly file: string
  private readonly protector: WorkspaceKeyProtector
  private loaded = false
  private available = false
  private writeFailed = false
  private state: StoredModelState = emptyState()

  constructor(userDataDir: string, protector: WorkspaceKeyProtector) {
    this.file = join(userDataDir, MODEL_CONNECTIONS_FILE)
    this.protector = protector
  }

  private ensureLoaded(): void {
    if (this.loaded) return
    this.loaded = true
    this.available = this.protector.available()
    if (!this.available || !existsSync(this.file)) return
    try {
      const parsed = JSON.parse(this.protector.open(readFileSync(this.file, 'utf8'))) as unknown
      this.state = parseStoredState(parsed)
    } catch {
      // 不输出异常内容：解析错误消息可能携带文件片段（含密钥）
      console.warn(`[models] ${this.file} 无法解密或解析，按空清单启动`)
      this.state = emptyState()
    }
  }

  get persisted(): boolean {
    this.ensureLoaded()
    return this.available && !this.writeFailed
  }

  snapshot(): ModelConnectionSnapshot {
    this.ensureLoaded()
    return {
      connections: this.state.connections.map(toPublic),
      activeId: this.state.activeId,
      sessionModels: { ...this.state.sessionModels },
      persisted: this.available && !this.writeFailed,
    }
  }

  /** 该会话显式选过的连接标识；没有记录即「未选择」（不等于第一条）。 */
  sessionModelOf(sessionId: string): string | null {
    this.ensureLoaded()
    return this.state.sessionModels[sessionId] ?? null
  }

  find(id: string): StoredModelConnection | null {
    this.ensureLoaded()
    return this.state.connections.find((item) => item.id === id) ?? null
  }

  /**
   * 审计脱敏名单（1093 I-02 前置二）：全部已配置的连接密钥，只读、永不打印。
   * `apiKey` 为空串的条目在归一化时不入库，这里再滤一次，防止空串参与 `split/join`。
   */
  secretApiKeys(): string[] {
    this.ensureLoaded()
    return this.state.connections
      .map((item) => item.apiKey)
      .filter((key) => key.length > 0)
  }

  active(): StoredModelConnection | null {
    this.ensureLoaded()
    if (!this.state.activeId) return null
    return this.state.connections.find((item) => item.id === this.state.activeId) ?? null
  }

  save(input: ModelConnectionInput): ModelConnectionPublic {
    this.ensureLoaded()
    const normalized = normalizeModelConnectionInput(input)
    const index = normalized.id
      ? this.state.connections.findIndex((item) => item.id === normalized.id)
      : -1
    if (normalized.id && index < 0) throw new Error('模型连接不存在')
    if (index < 0 && this.state.connections.length >= MODEL_CONNECTION_LIMITS.maxConnections) {
      throw new Error(`最多添加 ${MODEL_CONNECTION_LIMITS.maxConnections} 个模型连接`)
    }
    const existing = index >= 0 ? this.state.connections[index] : null
    const now = Date.now()
    const apiKey = normalized.clearKey
      ? ''
      : normalized.apiKey !== undefined
        ? normalized.apiKey
        : existing?.apiKey ?? ''
    const kind = normalized.kind ?? existing?.kind
    // 存在性判据用 `!== undefined`：`enabled: false` 是有效载荷，不能用 truthy 判断（会把停用吞成未提供）
    const enabled = normalized.enabled !== undefined ? normalized.enabled : existing?.enabled
    const connection: StoredModelConnection = {
      id: existing?.id ?? randomUUID(),
      name: normalized.name,
      protocol: normalized.protocol ?? DEFAULT_MODEL_PROTOCOL,
      baseUrl: normalized.baseUrl,
      model: normalized.model,
      // 未送该位时留原值（老客户端编辑不该把本地方式抹成未提供），送了以送来的为准
      ...(kind ? { kind } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
      apiKey,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }
    if (existing) this.state.connections[index] = connection
    else this.state.connections.push(connection)
    if (!existing && this.state.activeId === null) this.state.activeId = connection.id
    this.persist()
    return toPublic(connection)
  }

  /**
   * 批量落连接（1111 R-06／R-09／R-10）：一次调用内完成「额度校验 → 同 baseUrl 同型号去重 →
   * 同 baseUrl 兄弟行密钥覆写 → 展开 N 条单型号连接 → 一次原子写」。
   *
   * 原子性靠**先算后写**：全程只改本地副本 `next`，任何一条校验不过就抛错，`this.state` 与磁盘
   * 都保持原状——不存在「落了 2 条、第 3 条失败」的半成品。逐条调 `save()` 做不到这一点
   * （每次都读改写整份加密档案），这也是本方法存在的理由。
   *
   * 去重判据是 `(baseUrl, model)` 这一对：同型号配不同地址是两条合法连接，同地址同型号才重复。
   * 密钥覆写只在请求真的带 key（或显式清除）时发生——编辑一行却留空 Key 是「保留」语义，
   * 不能顺手把兄弟行抹成无密钥。
   */
  saveBatch(input: ModelConnectionInput): ModelConnectionPublic[] {
    this.ensureLoaded()
    const normalized = normalizeModelConnectionInput(input)
    const requested = requestedModelIds(normalized)
    const baseUrl = normalized.baseUrl
    const explicitName = typeof input.name === 'string' && input.name.trim().length > 0
    // 勾选数就是用户的批量意图，据此决定名称是否带型号后缀；已存在的行不占额度，故先按去重数判额度
    const fresh = requested.filter(
      (model) => !this.state.connections.some((item) => item.baseUrl === baseUrl && item.model === model),
    )
    const limit = MODEL_CONNECTION_LIMITS.maxConnections
    if (this.state.connections.length + fresh.length > limit) {
      const room = Math.max(0, limit - this.state.connections.length)
      throw new Error(`最多添加 ${limit} 个模型连接，本次还能添加 ${room} 条`)
    }

    const suppliedKey = normalized.clearKey ? '' : normalized.apiKey ?? ''
    const overwritesSiblings = normalized.clearKey === true || normalized.apiKey !== undefined
    // 没带 key 也没要求清除时，新行沿用同地址已有行的密钥（用户在已存端点上补型号不必重填）
    const inheritedKey = this.state.connections.find(
      (item) => item.baseUrl === baseUrl && item.apiKey.length > 0,
    )?.apiKey ?? ''
    const key = overwritesSiblings ? suppliedKey : inheritedKey
    const now = Date.now()

    const next = this.state.connections.slice()
    const created: StoredModelConnection[] = []
    for (const model of requested) {
      const at = next.findIndex((item) => item.baseUrl === baseUrl && item.model === model)
      if (at >= 0) continue
      // 未填名称时每行取**自己**的型号（归一化出的行名是按主型号算的，直接复用会把
      // 后两行都冠上第一枚型号）；填了名称且是一次批量勾选才带型号后缀，让同名兄弟行可辨。
      const name = explicitName && requested.length > 1
        ? `${normalized.name} · ${model}`
        : explicitName
          ? normalized.name
          : model
      if (name.length > MODEL_CONNECTION_LIMITS.name) throw new Error('连接名称过长')
      const connection: StoredModelConnection = {
        id: randomUUID(),
        name,
        protocol: normalized.protocol ?? DEFAULT_MODEL_PROTOCOL,
        baseUrl,
        model,
        ...(normalized.kind ? { kind: normalized.kind } : {}),
        // 停用是 `false`：与单条保存同样用 `!== undefined` 判存在，truthy 判断会把显式停用吞成未提供
        ...(normalized.enabled !== undefined ? { enabled: normalized.enabled } : {}),
        apiKey: key,
        createdAt: now,
        updatedAt: now,
      }
      next.push(connection)
      created.push(connection)
    }

    if (overwritesSiblings) {
      for (let index = 0; index < next.length; index += 1) {
        const item = next[index] as StoredModelConnection
        if (item.baseUrl !== baseUrl || item.apiKey === suppliedKey) continue
        next[index] = { ...item, apiKey: suppliedKey, updatedAt: now }
      }
    }

    this.state.connections = next
    if (this.state.activeId === null && created.length > 0) this.state.activeId = created[0]?.id ?? null
    this.persist()
    return created.map(toPublic)
  }

  remove(id: string): void {
    this.ensureLoaded()
    const index = this.state.connections.findIndex((item) => item.id === id)
    if (index < 0) throw new Error('模型连接不存在')
    this.state.connections.splice(index, 1)
    if (this.state.activeId === id) this.state.activeId = null
    // 会话选择引用的是连接标识：行没了引用即成空指，必须一起抹掉（留着只会是一条永不生效的死记录）
    for (const [session, connectionId] of Object.entries(this.state.sessionModels)) {
      if (connectionId === id) delete this.state.sessionModels[session]
    }
    this.persist()
  }

  /**
   * 写某个会话的模型选择（1076b）：`null` 清除该会话的记录（回到「未显式选择」，按全局默认解析）。
   * 只接受存在且启用的连接——停用行不在可选池里，写进去只会得到一条永不生效、界面却显示成已选的死记录。
   */
  setSessionModel(sessionId: string, id: string | null): void {
    this.ensureLoaded()
    const session = sessionId.trim()
    if (!session) throw new Error('会话标识不合法')
    if (id === null) {
      delete this.state.sessionModels[session]
      this.persist()
      return
    }
    const connection = this.state.connections.find((item) => item.id === id)
    if (!connection) throw new Error('模型连接不存在')
    if (connection.enabled === false) throw new Error('该模型已停用，无法在会话中选择')
    // 条数护栏：只有新会话才占新位（改选既有键不挪插入序）；满 `SESSION_MODEL_LIMIT` 时按插入序逐出最早那一格。
    if (!(session in this.state.sessionModels)) {
      while (Object.keys(this.state.sessionModels).length >= SESSION_MODEL_LIMIT) {
        const oldest = Object.keys(this.state.sessionModels)[0]
        if (oldest === undefined) break
        delete this.state.sessionModels[oldest]
      }
    }
    this.state.sessionModels[session] = connection.id
    this.persist()
  }

  activate(id: string | null): void {
    this.ensureLoaded()
    if (id !== null && !this.state.connections.some((item) => item.id === id)) {
      throw new Error('模型连接不存在')
    }
    this.state.activeId = id
    this.persist()
  }

  private persist(): void {
    this.available = this.protector.available()
    if (!this.available) return
    try {
      const sealed = this.protector.seal(JSON.stringify(this.state))
      mkdirSync(dirname(this.file), { recursive: true })
      const temp = `${this.file}.tmp`
      try {
        writeFileSync(temp, sealed, { mode: 0o600 })
        renameSync(temp, this.file)
      } catch {
        writeFileSync(this.file, sealed, { mode: 0o600 })
      }
      this.writeFailed = false
    } catch {
      this.writeFailed = true
      console.warn(`[models] 模型连接无法写入 ${this.file}，改动仅本次运行有效`)
    }
  }
}
