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

export interface LlmResult {
  text: string
  model: string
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
