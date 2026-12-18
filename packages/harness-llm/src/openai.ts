import {
  LlmError,
  type LlmDeltaHandler,
  type LlmModelListSource,
  type LlmProbeResult,
  type LlmRequest,
  type LlmResult,
  type LlmService,
  type LlmUsage,
} from './contracts.ts'

export interface OpenAiCompatibleOptions {
  baseUrl?: string
  apiKey?: string
  model?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

interface ChatCompletionResponse {
  model?: string
  choices?: Array<{
    message?: { content?: string | null; reasoning_content?: string | null }
    finish_reason?: string | null
  }>
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

/** 流式分帧：OpenAI 兼容端点把增量放在 `choices[0].delta`，推理道放同一层的 `reasoning_content`。 */
interface ChatCompletionChunk {
  model?: string
  choices?: Array<{
    delta?: { content?: string | null; reasoning_content?: string | null }
    finish_reason?: string | null
  }>
  usage?: { prompt_tokens?: number; completion_tokens?: number }
}

/**
 * 1116：`finish_reason: 'length'` 是唯一能证明「正文被输出上限截断」的上游信号。
 * 此前只按流是否干净收口判残缺，而截断的流照样发 `[DONE]`，于是半截 JSON 会被下游
 * 当成完整终稿（`parseAgentReply` 认不出 ⇒ 误判纯文本完成）。
 */
function truncatedByLength(finishReason: string | null | undefined): boolean {
  return finishReason === 'length'
}

/** OpenAI 兼容的列表响应形状：只认 `data[].id` 是字符串的那些条目。 */
interface RemoteModelsResponse {
  data?: Array<{ id?: unknown }>
}

const DEFAULT_TIMEOUT_MS = 60_000

function normalizeBaseUrl(value: string | undefined): string {
  return (value ?? '').trim().replace(/\/+$/, '')
}

function elapsed(started: number): number {
  return Math.max(0, Math.round(performance.now() - started))
}

/** 补全两腿共用的错误映射：鉴权／限流／其它非 2xx 三段，措辞与改前逐字一致。 */
function assertResponseOk(response: Response): void {
  if (response.status === 401 || response.status === 403) {
    throw new LlmError('unauthorized', '模型鉴权失败，请检查密钥', response.status)
  }
  if (response.status === 429) {
    throw new LlmError('rate_limited', '模型请求被限流', response.status)
  }
  if (!response.ok) {
    throw new LlmError('upstream_error', `模型请求失败（HTTP ${response.status}）`, response.status)
  }
}

function projectUsage(usage: ChatCompletionResponse['usage']): LlmUsage | undefined {
  if (!usage) return undefined
  return {
    ...(usage.prompt_tokens === undefined ? {} : { promptTokens: usage.prompt_tokens }),
    ...(usage.completion_tokens === undefined ? {} : { completionTokens: usage.completion_tokens }),
  }
}

/**
 * OpenAI 兼容的 `chat/completions` 适配器。
 *
 * 补全只按标准字段收发，不猜提供商私有字段；唯一例外是推理道 `reasoning_content`（1114 R-05
 * 的取证口径）——它已是 DeepSeek／QwQ／vLLM 一类兼容端点的事实标准字段，缺席即不写键，不做同名猜测。
 * `listModels` 是同前缀下的一次轻量 GET，不产生计费。错误按可识别分类抛出，由上层决定是否重试或提示配置。密钥由宿主注入，不落盘。
 */
export function createOpenAiCompatibleLlm(
  options: OpenAiCompatibleOptions,
): LlmService & LlmModelListSource {
  const baseUrl = normalizeBaseUrl(options.baseUrl)
  const model = options.model?.trim() || null
  const apiKey = options.apiKey?.trim() ?? ''
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const fetchImpl = options.fetchImpl ?? fetch
  const configured = Boolean(baseUrl && model)

  async function complete(request: LlmRequest): Promise<LlmResult> {
    if (!configured) {
      throw new LlmError('not_configured', '未配置模型：需要 baseUrl 与 model')
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new LlmError('timeout', '模型请求超时')), timeoutMs)
    const signal = request.signal
      ? AbortSignal.any([request.signal, controller.signal])
      : controller.signal

    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (apiKey) headers.authorization = `Bearer ${apiKey}`

      const response = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify({
          model: request.model ?? model,
          messages: request.messages,
          ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
          ...(request.maxTokens === undefined ? {} : { max_tokens: request.maxTokens }),
        }),
      })

      assertResponseOk(response)

      let payload: ChatCompletionResponse
      try {
        payload = (await response.json()) as ChatCompletionResponse
      } catch {
        throw new LlmError('invalid_response', '模型返回不是合法 JSON')
      }

      const text = payload.choices?.[0]?.message?.content
      if (typeof text !== 'string') {
        throw new LlmError('invalid_response', '模型返回缺少 choices[0].message.content')
      }

      const reasoning = payload.choices?.[0]?.message?.reasoning_content
      const usage = projectUsage(payload.usage)
      return {
        text,
        model: payload.model ?? request.model ?? (model as string),
        ...(typeof reasoning === 'string' && reasoning.length > 0 ? { reasoning } : {}),
        ...(truncatedByLength(payload.choices?.[0]?.finish_reason) ? { incomplete: true } : {}),
        ...(usage ? { usage } : {}),
      }
    } catch (error) {
      if (error instanceof LlmError) throw error
      if (controller.signal.reason instanceof LlmError) throw controller.signal.reason
      if (signal.aborted) throw new LlmError('aborted', '模型请求已取消')
      throw new LlmError(
        'upstream_error',
        error instanceof Error ? error.message : '模型请求失败',
      )
    } finally {
      clearTimeout(timer)
    }
  }

  /**
   * 1114 D-06：流式补全。
   *
   * 三处与整段腿不同的取舍：
   * 1. **计时改空闲口径**——每收到一帧重新挂表，`timeoutMs` 表达「多久没动静」而不是「总共多久」；
   *    整段腿仍是一次性挂表，长回复不会被 60 秒总闸掐掉，短连接卡死也照样在 timeoutMs 处失败。
   * 2. **半截帧不猜**——只处理已按换行收全的 `data:` 行；跨帧残段留在缓冲区，流收满后再处理一次，
   *    仍解析不出来的残段与被吞掉的畸形帧都按不完整落定，不拿半截 JSON 冒充内容。
   * 3. **取消与中断有半截也落定**——已收到正文时返回 `{ text: 半截, incomplete: true }`
   *    （R-12 要求界面把已看到的字留住并标注不完整）；一帧都没收到才继续抛 `aborted`／`timeout`，
   *    保持整段腿的取消语义不变。
   *
   * 上游若忽略 `stream: true` 直接回一整个 JSON（兼容端点的常态偏差），按整段应答处理并只回调一次，
   * 免得界面拿到空正文；推理字段只认 `delta.reasoning_content`，缺席即 `reasoning` 键不写。
   */
  async function completeStreaming(request: LlmRequest, onDelta: LlmDeltaHandler): Promise<LlmResult> {
    if (!configured) {
      throw new LlmError('not_configured', '未配置模型：需要 baseUrl 与 model')
    }

    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const armTimer = () => {
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(() => controller.abort(new LlmError('timeout', '模型请求超时')), timeoutMs)
    }
    armTimer()
    const signal = request.signal
      ? AbortSignal.any([request.signal, controller.signal])
      : controller.signal

    let text = ''
    let reasoning = ''
    let sawReasoning = false
    let sawDone = false
    let sawLengthLimit = false
    let sawDataLine = false
    let unclean = false
    let streamModel = ''
    let usage: LlmUsage | undefined
    /** 解码后的全量文本：只在「上游完全没发 SSE 帧」时用来兜一次整段 JSON 解析 */
    let decodedAll = ''

    const emit = (channel: 'content' | 'reasoning', value: string) => {
      if (value.length === 0) return
      try {
        onDelta({ channel, text: value })
      } catch {
        // 推送腿失败不改写补全结果：渲染层合并出错时，结算记录仍是完整正文
      }
    }

    /** 收口读数：`forcedIncomplete` 用于「异常但已有半截正文」的落定臂。 */
    const finish = (forcedIncomplete = false): LlmResult => ({
      text,
      model: streamModel || request.model || (model as string),
      ...(sawReasoning ? { reasoning } : {}),
      ...(!sawDone || unclean || sawLengthLimit || forcedIncomplete ? { incomplete: true } : {}),
      ...(usage ? { usage } : {}),
    })

    const handleFrame = (payload: string) => {
      sawDataLine = true
      if (payload === '[DONE]') {
        sawDone = true
        return
      }
      let frame: ChatCompletionChunk
      try {
        frame = JSON.parse(payload) as ChatCompletionChunk
      } catch {
        unclean = true
        return
      }
      if (typeof frame.model === 'string' && frame.model.length > 0) streamModel = frame.model
      const projected = projectUsage(frame.usage)
      if (projected) usage = projected
      const delta = frame.choices?.[0]?.delta
      if (truncatedByLength(frame.choices?.[0]?.finish_reason)) sawLengthLimit = true
      const content = delta?.content
      if (typeof content === 'string' && content.length > 0) {
        text += content
        emit('content', content)
      }
      const piece = delta?.reasoning_content
      if (typeof piece === 'string' && piece.length > 0) {
        sawReasoning = true
        reasoning += piece
        emit('reasoning', piece)
      }
    }

    /** 忽略 `stream: true` 的端点：整段 JSON 当成一帧正文，仍走同一条回调道。 */
    function handleWholeJson(body: string): void {
      let payload: ChatCompletionResponse
      try {
        payload = JSON.parse(body) as ChatCompletionResponse
      } catch {
        unclean = true
        return
      }
      const content = payload.choices?.[0]?.message?.content
      const piece = payload.choices?.[0]?.message?.reasoning_content
      if (typeof payload.model === 'string' && payload.model.length > 0) streamModel = payload.model
      const projected = projectUsage(payload.usage)
      if (projected) usage = projected
      if (truncatedByLength(payload.choices?.[0]?.finish_reason)) sawLengthLimit = true
      if (typeof piece === 'string' && piece.length > 0) {
        sawReasoning = true
        reasoning += piece
        emit('reasoning', piece)
      }
      if (typeof content !== 'string' || content.length === 0) {
        unclean = true
        return
      }
      sawDataLine = true
      sawDone = true
      text += content
      emit('content', content)
    }

    try {
      const headers: Record<string, string> = { 'content-type': 'application/json', accept: 'text/event-stream' }
      if (apiKey) headers.authorization = `Bearer ${apiKey}`

      const response = await fetchImpl(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify({
          model: request.model ?? model,
          messages: request.messages,
          stream: true,
          ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
          ...(request.maxTokens === undefined ? {} : { max_tokens: request.maxTokens }),
        }),
      })

      assertResponseOk(response)

      if (!response.body) {
        // 没有可读主体时按整段应答读：与「上游忽略了 stream」同一处理
        const whole = await response.text()
        if (whole.trim().length > 0) handleWholeJson(whole)
        else unclean = true
      } else {
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        for (;;) {
          const chunk = await reader.read()
          armTimer()
          if (chunk.value) {
            // 只按 \n 切行：行尾 \r 交给 trim 收掉，跨帧的 \r\n 也不会误切成两帧
            const piece = decoder.decode(chunk.value, { stream: true })
            // 全量副本只为「上游忽略了 stream」这一枚兜底留着；一旦确认是 SSE 流就不再留，
            // 否则一次长回复会在内存里存两份正文
            if (!sawDataLine) decodedAll += piece
            buffer += piece
            let cut = buffer.indexOf('\n')
            while (cut >= 0) {
              const line = buffer.slice(0, cut).trim()
              buffer = buffer.slice(cut + 1)
              cut = buffer.indexOf('\n')
              if (line.startsWith('data:')) handleFrame(line.slice('data:'.length).trim())
            }
          }
          if (chunk.done) break
        }
        // 收尾：末帧没有带换行时也要读到（`data: [DONE]` 直接结尾是常见形制）
        const tail = (buffer + decoder.decode()).trim()
        if (tail.startsWith('data:')) handleFrame(tail.slice('data:'.length).trim())
        // 从没出现过 SSE 帧时，残段就是那枚被忽略的整段 JSON，交 handleWholeJson 判定，不算脏尾
        else if (tail.length > 0 && sawDataLine) unclean = true
        if (!sawDataLine && decodedAll.length > 0) handleWholeJson(decodedAll)
      }

      if (!sawDataLine) {
        throw new LlmError('invalid_response', '模型流式响应没有可解析的正文帧')
      }

      return finish()
    } catch (error) {
      // 任一中断形态（取消／超时／断流／坏帧）只要已经收到半截，就先落定并标注不完整（R-12／AC-18）；
      // 一帧都没收到才继续抛，保持整段腿的失败语义不变。鉴权与限流都在收帧之前，不受该臂影响。
      if (text.length > 0 || reasoning.length > 0) return finish(true)
      if (error instanceof LlmError) throw error
      const timedOut = controller.signal.reason instanceof LlmError
      if (timedOut) throw controller.signal.reason as LlmError
      if (signal.aborted) throw new LlmError('aborted', '模型请求已取消')
      throw new LlmError(
        'upstream_error',
        error instanceof Error ? error.message : '模型请求失败',
      )
    } finally {
      if (timer !== undefined) clearTimeout(timer)
    }
  }

  async function testConnection(signal?: AbortSignal): Promise<LlmProbeResult> {
    const started = performance.now()
    if (!configured) {
      return {
        ok: false,
        latencyMs: 0,
        model: null,
        error: { code: 'not_configured', message: '未配置模型：需要 baseUrl 与 model' },
      }
    }
    try {
      const result = await complete({
        messages: [{ role: 'user', content: 'ping' }],
        maxTokens: 16,
        temperature: 0,
        signal,
      })
      return {
        ok: true,
        latencyMs: elapsed(started),
        model: result.model,
        sample: result.text.slice(0, 80),
      }
    } catch (error) {
      const failure = error instanceof LlmError
        ? error
        : new LlmError('upstream_error', error instanceof Error ? error.message : '模型请求失败')
      return {
        ok: false,
        latencyMs: elapsed(started),
        model,
        error: { code: failure.code, message: failure.message },
      }
    }
  }

  async function listModels(signal?: AbortSignal): Promise<string[]> {
    // 列表只依赖地址，不依赖 `model`：抽屉里用户正是要「先列出再挑一枚」
    if (!baseUrl) {
      throw new LlmError('not_configured', '未配置接口地址：无法读取型号列表')
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new LlmError('timeout', '型号列表请求超时')), timeoutMs)
    const merged = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal

    try {
      const headers: Record<string, string> = { accept: 'application/json' }
      if (apiKey) headers.authorization = `Bearer ${apiKey}`

      const response = await fetchImpl(`${baseUrl}/models`, {
        method: 'GET',
        headers,
        signal: merged,
      })

      if (response.status === 401 || response.status === 403) {
        throw new LlmError('unauthorized', '型号列表鉴权失败，请检查密钥', response.status)
      }
      if (response.status === 429) {
        throw new LlmError('rate_limited', '型号列表请求被限流', response.status)
      }
      if (!response.ok) {
        throw new LlmError(
          'upstream_error',
          `型号列表请求失败（HTTP ${response.status}）`,
          response.status,
        )
      }

      let payload: RemoteModelsResponse
      try {
        payload = (await response.json()) as RemoteModelsResponse
      } catch {
        throw new LlmError('invalid_response', '型号列表返回不是合法 JSON')
      }
      if (!Array.isArray(payload.data)) {
        throw new LlmError('invalid_response', '型号列表缺少 data 数组')
      }
      // 只收字符串 id：远端多带一张字段表是常态，非法条目按未提供处理，不为此判整批失败
      return payload.data
        .map((item) => (typeof item?.id === 'string' ? item.id.trim() : ''))
        .filter((id) => id.length > 0)
    } catch (error) {
      if (error instanceof LlmError) throw error
      if (controller.signal.reason instanceof LlmError) throw controller.signal.reason
      if (merged.aborted) throw new LlmError('aborted', '型号列表请求已取消')
      throw new LlmError(
        'upstream_error',
        error instanceof Error ? error.message : '型号列表请求失败',
      )
    } finally {
      clearTimeout(timer)
    }
  }

  return { configured, model, complete, completeStreaming, testConnection, listModels }
}
