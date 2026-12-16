export type LlmRole = 'system' | 'user' | 'assistant'

export interface LlmMessage {
  role: LlmRole
  content: string
}

export interface LlmRequest {
  messages: readonly LlmMessage[]
  /** 覆盖默认模型；不传时使用配置里的 model */
  model?: string
  temperature?: number
  maxTokens?: number
  signal?: AbortSignal
}

export interface LlmUsage {
  promptTokens?: number
  completionTokens?: number
}

/** 1114 D-06：增量通道——正文道与推理道分离，思考内容不与回复混在同一条道上。 */
export type LlmDeltaChannel = 'content' | 'reasoning'

export interface LlmStreamDelta {
  channel: LlmDeltaChannel
  text: string
}

/**
 * 增量回调：同步消费，实现方不 await 其返回值。
 * 回调里抛错按「推送腿自身失败」处理，不改写补全结果（渲染层合并失败不该让一次模型应答变红）。
 */
export type LlmDeltaHandler = (delta: LlmStreamDelta) => void

export interface LlmResult {
  text: string
  model: string
  /**
   * 1114 R-05：模型返回的推理原文。上游未给推理字段时**该键缺席**（不写空串），
   * 渲染层据此决定思考区整块不出现；`stream_options` 类私有开关本批不使用。
   */
  reasoning?: string
  /**
   * 1114 R-12：流在未收到 `[DONE]` 前结束 ⇒ 已收部分照实落定并打这枚标记。
   * 非流式补全恒不写该键。
   */
  incomplete?: boolean
  usage?: LlmUsage
}

export type LlmErrorCode =
  | 'not_configured'
  | 'unauthorized'
  | 'rate_limited'
  | 'timeout'
  | 'upstream_error'
  | 'invalid_response'
  | 'aborted'

export class LlmError extends Error {
  readonly code: LlmErrorCode
  readonly status?: number

  constructor(code: LlmErrorCode, message: string, status?: number) {
    super(message)
    this.name = 'LlmError'
    this.code = code
    this.status = status
  }
}

/** 模型访问的最小契约；提供商由插件装配，调用方只依赖这个接口。 */
export interface LlmProbeResult {
  ok: boolean
  latencyMs: number
  model: string | null
  sample?: string
  error?: { code: LlmErrorCode; message: string }
}

export interface LlmService {
  readonly configured: boolean
  readonly model: string | null
  complete(request: LlmRequest): Promise<LlmResult>
  /**
   * 1114 D-06：流式补全——发 `stream: true`，每收到一段增量即回调一次，返回体仍是整段结果。
   *
   * 必填而非可选：可选方法会让「适配器漏实现」退化成静默整段应答，而那正是本批要消灭的现象
   * （方案评估 §4 D-13 的判据是两条链逐枚 15／15 单调增长）。委托型路由与替身都要显式表态。
   */
  completeStreaming(request: LlmRequest, onDelta: LlmDeltaHandler): Promise<LlmResult>
  /** 可达性探测：一次最小补全，返回延迟与模型摘要，不抛错。 */
  testConnection(signal?: AbortSignal): Promise<LlmProbeResult>
}

/**
 * 远端型号列表读侧（1111 R-04）。
 *
 * 刻意不并进 `LlmService`：`createModelRouter` 与既有替身都按那四员实现，扩接口会让所有
 * 委托型假件同时欠一员；而「列出型号」是一次无计费的 GET，与「能否补全」是两件事。
 * 失败按 `LlmErrorCode` 闭集抛出（不新造分类），由调用方决定降级文案。
 */
export interface LlmModelListSource {
  /** `GET {baseUrl}/models` 的 `data[].id`，顺序沿用远端返回；条数与清洗在调用方投影。 */
  listModels(signal?: AbortSignal): Promise<string[]>
}
