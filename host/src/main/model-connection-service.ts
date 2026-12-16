import {
  createOpenAiCompatibleLlm,
  LlmError,
  type LlmModelListSource,
  type LlmProbeResult,
  type LlmService,
} from '@soforge/harness-llm'
import {
  MODEL_CONNECTION_LIMITS,
  MODEL_REMOTE_LIST_LIMITS,
  normalizeModelBaseUrl,
  normalizeModelConnectionInput,
  type ModelConnectionInput,
  type ModelEffective,
  type ModelProbeRequest,
  type ModelRemoteListRequest,
  type ModelRemoteListResult,
  type ModelState,
} from '@soforge/harness-protocol'
import { isBatchSaveInput, type ModelConnectionStore, type StoredModelConnection } from './model-connection-store'

export interface ModelFallbackConfig {
  baseUrl?: string
  apiKey?: string
  model?: string
}

export interface ModelConnectionServiceOptions {
  store: ModelConnectionStore
  fallback: ModelFallbackConfig
}

interface ResolvedModel {
  source: 'user' | 'config'
  baseUrl: string
  apiKey: string
  model: string
  connectionId: string | null
  connectionName: string | null
}

function adapterOf(
  config: { baseUrl: string; model: string; apiKey: string },
): LlmService & LlmModelListSource {
  return createOpenAiCompatibleLlm(config)
}

function resolveFromConnection(connection: StoredModelConnection): ResolvedModel {
  return {
    source: 'user',
    baseUrl: connection.baseUrl,
    apiKey: connection.apiKey,
    model: connection.model,
    connectionId: connection.id,
    connectionName: connection.name,
  }
}

/** 可选池成员判定（1076b）：字段缺席就是启用，只有显式 `false` 才停用。 */
function isEnabled(connection: StoredModelConnection | null): connection is StoredModelConnection {
  return connection !== null && connection.enabled !== false
}

function sessionIdOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * 剔掉不可打印字符（1111 R-04）：控制字符进不了型号 id，也绝不该跟着进界面、审计与档案。
 * 按码位判而不写字面转义序列——本仓的取证脚本在 shell 里容易被吞掉反斜杠，判据要经得起复算。
 */
function stripControlChars(value: string): string {
  let out = ''
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 0x20 || code === 0x7f) continue
    out += ch
  }
  return out
}

/**
 * 远端列表的有界投影（1111 R-04）：条数截断、逐条剔控制字符并按落库长度位收口、按插入序去重。
 * 远端多带一张字段表、返回几十个条目都是常态，非法条目按未提供处理；但**到上限就停手要让用户
 * 看见**（`truncated`）——把 60 枚之外的型号吞成「这家只有这些」是静默失真。
 */
function projectRemoteModels(raw: readonly string[]): ModelRemoteListResult {
  const models: string[] = []
  let truncated = false
  for (const item of raw) {
    if (models.length >= MODEL_REMOTE_LIST_LIMITS.maxModels) {
      truncated = true
      break
    }
    const model = stripControlChars(item).trim().slice(0, MODEL_CONNECTION_LIMITS.model)
    if (!model || models.includes(model)) continue
    models.push(model)
  }
  return { models, truncated }
}

/**
 * 生效模型解析与探测：全局默认＝「启用」的激活连接优先，其次统一配置三元组；两者不混用字段。
 * 1076b 另起一条独立链：`resolvedFor(sessionId)` 按该会话的显式选择取数；会话无记录、或该记录
 * 指向的行已停用/已消失（(会话, 连接) 这一对不成立）时按全局默认解析。
 * 每次调用都按当前状态新建适配器，保证「改完即生效」。
 */
export class ModelConnectionService {
  private readonly store: ModelConnectionStore
  private readonly fallback: ModelFallbackConfig

  constructor(options: ModelConnectionServiceOptions) {
    this.store = options.store
    this.fallback = options.fallback
  }

  state(): ModelState {
    const snapshot = this.store.snapshot()
    // 停用的行不在可选池里，也就不能再充当全局默认：否则「全局关掉该模型」只关掉了一半
    const active = this.enabledActive()
    const fallbackModel = this.fallback.model?.trim() ?? ''
    const fallbackBaseUrl = this.fallback.baseUrl?.trim() ?? ''
    let effective: ModelEffective
    if (active) {
      effective = {
        source: 'user',
        model: active.model || null,
        connectionId: active.id,
        connectionName: active.name,
      }
    } else if (fallbackBaseUrl && fallbackModel) {
      effective = {
        source: 'config',
        model: fallbackModel,
        connectionId: null,
        connectionName: null,
      }
    } else {
      effective = { source: 'none', model: null, connectionId: null, connectionName: null }
    }
    return { ...snapshot, effective }
  }

  save(input: ModelConnectionInput): ModelState {
    // 批量位只在这一层分流：store 的两条写腿各自完整，服务层负责把「一次勾选」收成一次持久化
    if (isBatchSaveInput(input)) this.store.saveBatch(input)
    else this.store.save(input)
    return this.state()
  }

  remove(id: string): ModelState {
    this.store.remove(id)
    return this.state()
  }

  /**
   * 1076b 单通道写入（不新开频道）：带 `sessionId` 写该会话的选择，不带即写全局默认 `activeId`。
   * 面板已无「激活」入口，无会话那一腿只留给既有调用面与首条自动置位。
   */
  activate(id: string | null, sessionId?: string | null): ModelState {
    const session = sessionIdOf(sessionId)
    if (session) this.store.setSessionModel(session, id)
    else this.store.activate(id)
    return this.state()
  }

  /** 审计脱敏名单：已配置的连接密钥 + 统一配置回落密钥（只读，永不打印）。 */
  secretApiKeys(): string[] {
    const fallback = this.fallback.apiKey?.trim() ?? ''
    const keys = this.store.secretApiKeys()
    return fallback ? [...keys, fallback] : keys
  }

  /** 全局默认：启用态的激活连接优先，其次统一配置三元组；都不可用时返回 null。 */
  resolved(): ResolvedModel | null {
    const active = this.enabledActive()
    if (active) return resolveFromConnection(active)
    const baseUrl = this.fallback.baseUrl?.trim() ?? ''
    const model = this.fallback.model?.trim() ?? ''
    if (!baseUrl || !model) return null
    return {
      source: 'config',
      baseUrl,
      model,
      apiKey: this.fallback.apiKey?.trim() ?? '',
      connectionId: null,
      connectionName: null,
    }
  }

  /**
   * 该会话的取数目标（1076b）。判据是 **(会话, 连接) 这一对**成立：该会话有记录、记录指向的连接
   * 仍在档案里、且那一行是启用的。三者缺一即「这一对不成立」，静默按全局默认解析——裸连接标识
   * 不因别处新建/改名而同名复活，失效选择也不该把一次运行卡成红字。
   * 写入面（`setSessionModel`）才是硬校验：用户主动挑一条不可挑的行要当场拒绝，那有明确的下一步。
   * 删行会连带抹掉引用它的会话选择，所以「不成立」主要来自外部改档案与并发停用。
   */
  resolvedFor(sessionId: string | null | undefined): ResolvedModel | null {
    const session = sessionIdOf(sessionId)
    const connectionId = session ? this.store.sessionModelOf(session) : null
    if (!connectionId) return this.resolved()
    const connection = this.store.find(connectionId)
    return connection && isEnabled(connection) ? resolveFromConnection(connection) : this.resolved()
  }

  private enabledActive(): StoredModelConnection | null {
    const active = this.store.active()
    return isEnabled(active) ? active : null
  }

  /** 供 `ctx.llm` 使用的当前生效适配器。 */
  adapter(): LlmService {
    return this.adapterOfResolved(this.resolved())
  }

  /** 按会话解析的适配器：智能体主循环用这一条，非会话调用面继续用 `adapter()`。 */
  adapterFor(sessionId: string | null | undefined): LlmService {
    return this.adapterOfResolved(this.resolvedFor(sessionId))
  }

  private adapterOfResolved(resolved: ResolvedModel | null): LlmService {
    return resolved
      ? adapterOf({ baseUrl: resolved.baseUrl, model: resolved.model, apiKey: resolved.apiKey })
      : createOpenAiCompatibleLlm({})
  }

  async probe(request: ModelProbeRequest | null | undefined, signal?: AbortSignal): Promise<LlmProbeResult> {
    const target = request && typeof request === 'object' ? request : {}
    if (target.draft) {
      const draft = normalizeModelConnectionInput(target.draft)
      let apiKey = draft.clearKey ? '' : draft.apiKey ?? ''
      if (!apiKey && draft.id) apiKey = this.store.find(draft.id)?.apiKey ?? ''
      return adapterOf({ baseUrl: draft.baseUrl, model: draft.model, apiKey }).testConnection(signal)
    }
    const id = typeof target.id === 'string' ? target.id.trim() : ''
    if (id) {
      const connection = this.store.find(id)
      if (!connection) throw new Error('模型连接不存在')
      return adapterOf({
        baseUrl: connection.baseUrl,
        model: connection.model,
        apiKey: connection.apiKey,
      }).testConnection(signal)
    }
    // 空请求体＝探测**全局默认链**（1076b 后它不再叫「当前激活」）：启用态激活连接 → 统一配置 → 未配置
    return this.adapter().testConnection(signal)
  }

  /**
   * 远端型号列表读侧（1111 R-04）：一次 `GET /models`，无计费、无缓存、不落任何凭据。
   * 两腿与 `probe()` 同形——`draft` 服务「正在填的表单」，`id` 服务「已存连接重新拉取」；
   * 与探测不同的是**不要求型号 id**（用户正是先列再挑），也**不回落到全局默认链**：
   * 列表要的是「这一家有什么」，拿别的地址去敲只会列出无关型号。
   * 密钥只进请求头，出参只有型号 id 字符串。
   */
  async listRemote(
    request: ModelRemoteListRequest | null | undefined,
    signal?: AbortSignal,
  ): Promise<ModelRemoteListResult> {
    const target = request && typeof request === 'object' ? request : {}
    const draft = target.draft
    let baseUrl = ''
    let apiKey = ''
    if (draft) {
      baseUrl = normalizeModelBaseUrl(draft.baseUrl) ?? ''
      const typed = typeof draft.apiKey === 'string' ? draft.apiKey.trim() : ''
      // 编辑已有行时用户通常不动 Key 框：留空即沿用该行已存的密钥，显式清除则按空处理
      const stored = draft.id ? this.store.find(draft.id.trim()) : null
      apiKey = draft.clearKey ? '' : typed || (stored?.apiKey ?? '')
    } else {
      const id = typeof target.id === 'string' ? target.id.trim() : ''
      if (id) {
        const connection = this.store.find(id)
        if (!connection) throw new Error('模型连接不存在')
        baseUrl = connection.baseUrl
        apiKey = connection.apiKey
      }
    }
    if (!baseUrl) throw new LlmError('not_configured', '请先填写合法的接口地址')
    return projectRemoteModels(await adapterOf({ baseUrl, model: '', apiKey }).listModels(signal))
  }
}

/** 委托型 LlmService：每次读写都解析当前生效连接，激活切换无需重载插件。 */
export function createModelRouter(service: ModelConnectionService): LlmService {
  const adapter = () => service.adapter()
  return {
    get configured() {
      return adapter().configured
    },
    get model() {
      return adapter().model
    },
    complete: (request) => adapter().complete(request),
    completeStreaming: (request, onDelta) => adapter().completeStreaming(request, onDelta),
    testConnection: (signal) => adapter().testConnection(signal),
  }
}
