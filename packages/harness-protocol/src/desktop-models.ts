/**
 * 1076：用户手动添加的模型连接（OpenAI 兼容）。
 *
 * 密钥字段只允许出现在 `models:save` / `models:probe` 的请求体；
 * 任何响应、事件与公共投影都不得包含密钥。
 */

export type ModelProtocol = 'openai-compatible'

export const DEFAULT_MODEL_PROTOCOL: ModelProtocol = 'openai-compatible'

/**
 * 接入方式（1076 只增可选字段）：与渲染层 `ModelProviderKind` 同词表。
 * 它只记录用户选的卡片，不改变落库协议（两者都是 `openai-compatible`），
 * 也不参与宿主侧的取数与探测；因此老数据没有这一位时按「未提供」处理。
 */
export type ModelConnectionKind = 'remote' | 'local'

export function isModelConnectionKind(value: unknown): value is ModelConnectionKind {
  return value === 'remote' || value === 'local'
}

export const MODEL_CONNECTION_LIMITS = {
  maxConnections: 20,
  name: 60,
  baseUrl: 2048,
  model: 200,
  apiKey: 4096,
} as const

/**
 * 远端型号列表的投影上限（1111 R-04）：条数在宿主投影处截断，界面不承接无界列表。
 * 逐条长度沿用 `MODEL_CONNECTION_LIMITS.model`——列表里选中的型号最终要落进同一字段，
 * 两处用同一个数才不会「列出来却存不下」。抬数值属协议数值变更，需单独授权。
 */
export const MODEL_REMOTE_LIST_LIMITS = {
  maxModels: 60,
} as const

export interface ModelConnectionInput {
  id?: string
  name: string
  protocol?: ModelProtocol
  baseUrl: string
  model: string
  /** 接入方式；未提供即不带该位（不会覆写已存值以外的语义） */
  kind?: ModelConnectionKind
  /**
   * 可选池开关（1076b）：`false` 把该连接移出会话区可选池。
   * 未提供即不带该位，落库侧保留原值；**缺席就是启用**，不是停用。
   */
  enabled?: boolean
  /** 仅保存/探测请求携带；不进入任何响应 */
  apiKey?: string
  /** 编辑时显式清除已存密钥 */
  clearKey?: boolean
  /**
   * 批量位（1111 R-06）：非空即「一次添加多枚型号」，宿主按 `[model, ...models]` 去重后展开成
   * N 条单型号连接（同一 `baseUrl` 与同一密文 key）。只出现在写侧请求体：落库后每行仍是
   * 一枚型号，本位不回读、不进 `ModelConnectionPublic`。缺席即单条保存，与改造前逐字一致。
   */
  models?: string[]
}

export interface ModelConnectionPublic {
  id: string
  name: string
  protocol: ModelProtocol
  baseUrl: string
  model: string
  /** 老连接没有这一位时字段缺席（不是 `remote`）：派生口径在渲染层预设表 */
  kind?: ModelConnectionKind
  /** 可选池成员（1076b）：字段缺席就是启用，只有显式 `false` 才表示停用 */
  enabled?: boolean
  hasKey: boolean
  createdAt: number
  updatedAt: number
}

export type ModelEffectiveSource = 'user' | 'config' | 'none'

export interface ModelEffective {
  source: ModelEffectiveSource
  model: string | null
  connectionId: string | null
  connectionName: string | null
}

export interface ModelState {
  connections: ModelConnectionPublic[]
  activeId: string | null
  /**
   * 每会话模型选择（1076b）：`sessionId -> connectionId`。
   * 无记录＝该会话没有显式选择（不是「选第一条」），运行时按全局默认链解析；
   * 停用与删除不回填、不迁移。取数判据是 (会话, 连接) 这一对成立（连接存在且启用），
   * 不成立时静默按全局默认解析——写入面才拒绝挑停用行。
   */
  sessionModels?: Record<string, string>
  /** 本次运行是否能持久化（系统安全存储可用且最近一次写入成功） */
  persisted: boolean
  effective: ModelEffective
}

export interface ModelProbeRequest {
  id?: string
  draft?: ModelConnectionInput
}

/**
 * 远端型号列表请求（1111 R-04）：与探测请求同形制——`draft` 给「还没保存的表单」，
 * `id` 给「已存连接重新拉取」。密钥只随 `draft.apiKey` 出现在**请求体**，出参不含密钥。
 */
export interface ModelRemoteListRequest {
  id?: string
  draft?: ModelConnectionInput
}

/** 远端型号列表的有界结果（1111）：条目是型号 id 字符串，顺序沿用远端返回。 */
export interface ModelRemoteListResult {
  models: string[]
  /** 远端返回多于 `MODEL_REMOTE_LIST_LIMITS.maxModels` 时为真——截断必须对用户可见 */
  truncated: boolean
}

function trimText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * 批量位的校验（1111）：只认字符串数组，逐条 trim 后按 `model` 同一长度位收口、按插入序去重。
 * 形制非法（非数组、条目非字符串、条目超长）当场抛错——那是客户端缺陷，静默吞掉会让用户以为已保存。
 * 空串条目只丢这一条；空数组与缺省同义（回到单条保存）。**条数不在这里限**：勾选数是用户显式意图，
 * 超出连接上限要在写侧整批拒（见 `MODEL_CONNECTION_LIMITS.maxConnections`），不能悄悄截掉一半。
 */
function normalizeModelIdList(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) throw new Error('型号列表不合法')
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') throw new Error('型号列表含非法条目')
    const model = item.trim()
    if (!model) continue
    if (model.length > MODEL_CONNECTION_LIMITS.model) throw new Error('型号 ID 过长')
    if (!out.includes(model)) out.push(model)
  }
  return out.length ? out : undefined
}

/** 仅接受 http(s)、无查询串与锚点的地址；去掉尾部斜杠。 */
export function normalizeModelBaseUrl(value: unknown): string | null {
  const trimmed = trimText(value)
  if (!trimmed || trimmed.length > MODEL_CONNECTION_LIMITS.baseUrl) return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (!url.hostname || url.search || url.hash) return null
  return trimmed.replace(/\/+$/, '')
}

/**
 * 校验并规范化模型连接输入；非法时抛出可直接展示的中文消息。
 * 名称缺省回落为模型 ID，方便只用预设快速添加。
 */
export function normalizeModelConnectionInput(value: unknown): ModelConnectionInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('模型连接参数不合法')
  }
  const record = value as Record<string, unknown>

  if (record.protocol !== undefined && record.protocol !== DEFAULT_MODEL_PROTOCOL) {
    throw new Error('不支持的模型协议')
  }

  // `null` 与缺省同义（老客户端可能显式送空值），其余非词表值按非法拒绝
  const kind = record.kind === null || record.kind === '' ? undefined : record.kind
  if (kind !== undefined && !isModelConnectionKind(kind)) {
    throw new Error('接入方式不合法')
  }

  // `null` 与 `''` 与缺省同义（老客户端可能显式送空值）；只有布尔值才是有效载荷。
  // 停用是 `false`，因此这里必须用 `!== undefined` 判存在——truthy 判断会把显式停用吞成「未提供」。
  const enabled = record.enabled === null || record.enabled === '' ? undefined : record.enabled
  if (enabled !== undefined && typeof enabled !== 'boolean') {
    throw new Error('模型启用状态不合法')
  }

  const id = trimText(record.id)
  if (id.length > 100) throw new Error('模型连接标识不合法')

  const model = trimText(record.model)
  if (!model) throw new Error('请输入模型 ID')
  if (model.length > MODEL_CONNECTION_LIMITS.model) throw new Error('模型 ID 过长')
  const models = normalizeModelIdList(record.models)

  const baseUrl = normalizeModelBaseUrl(record.baseUrl)
  if (!baseUrl) throw new Error('请输入合法的 http(s) 接口地址')

  const name = trimText(record.name) || model
  if (name.length > MODEL_CONNECTION_LIMITS.name) throw new Error('连接名称过长')

  const apiKey = trimText(record.apiKey)
  if (apiKey.length > MODEL_CONNECTION_LIMITS.apiKey) throw new Error('API Key 过长')
  const clearKey = record.clearKey === true

  return {
    ...(id ? { id } : {}),
    name,
    protocol: DEFAULT_MODEL_PROTOCOL,
    baseUrl,
    model,
    ...(models ? { models } : {}),
    ...(kind !== undefined ? { kind } : {}),
    ...(enabled !== undefined ? { enabled } : {}),
    ...(apiKey ? { apiKey } : {}),
    ...(clearKey ? { clearKey: true } : {}),
  }
}
