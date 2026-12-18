import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LlmError } from '../src/contracts.ts'
import { createOpenAiCompatibleLlm } from '../src/openai.ts'

const base = {
  baseUrl: 'https://llm.example/v1',
  apiKey: 'k',
  model: 'demo',
}

test('baseUrl 与 model 都存在时 configured 为 true', () => {
  const llm = createOpenAiCompatibleLlm(base)
  assert.equal(llm.configured, true)
  assert.equal(llm.model, 'demo')
})

test('没有 apiKey 也可配置：本地兼容端点不需要密钥', () => {
  const llm = createOpenAiCompatibleLlm({ baseUrl: base.baseUrl, model: base.model })
  assert.equal(llm.configured, true)
})

test('缺少 baseUrl 时 configured 为 false，model 仍可读', () => {
  const llm = createOpenAiCompatibleLlm({ model: 'demo' })
  assert.equal(llm.configured, false)
  assert.equal(llm.model, 'demo')
})

test('缺少 model 时 configured 为 false，model 为 null', () => {
  const llm = createOpenAiCompatibleLlm({ baseUrl: base.baseUrl })
  assert.equal(llm.configured, false)
  assert.equal(llm.model, null)
})

test('空白配置按未配置处理', () => {
  const llm = createOpenAiCompatibleLlm({
    baseUrl: '   ',
    model: '   ',
    apiKey: '   ',
  })
  assert.equal(llm.configured, false)
  assert.equal(llm.model, null)
})

test('configured 时请求使用去除尾斜杠的 baseUrl 与去空格的 model', async () => {
  const calls: string[] = []
  let body: Record<string, unknown> = {}
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push(url)
    body = JSON.parse(String(init.body)) as Record<string, unknown>
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
      status: 200,
    })
  }) as unknown as typeof fetch

  const llm = createOpenAiCompatibleLlm({
    baseUrl: ' https://llm.example/v1/// ',
    model: ' demo ',
    fetchImpl,
  })
  assert.equal(llm.configured, true)
  assert.equal(llm.model, 'demo')

  await llm.complete({ messages: [{ role: 'user', content: 'hi' }] })
  assert.deepEqual(calls, ['https://llm.example/v1/chat/completions'])
  assert.equal(body.model, 'demo')
})

test('成功返回文本、模型与用量', async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({
    model: 'demo-20260101',
    choices: [{ message: { content: '你好' } }],
    usage: { prompt_tokens: 3, completion_tokens: 2 },
  }), { status: 200 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  const result = await llm.complete({ messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(result.text, '你好')
  assert.equal(result.model, 'demo-20260101')
  assert.deepEqual(result.usage, { promptTokens: 3, completionTokens: 2 })
})

test('未配置时明确报 not_configured', async () => {
  const llm = createOpenAiCompatibleLlm({})
  assert.equal(llm.configured, false)
  await assert.rejects(
    () => llm.complete({ messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof LlmError && error.code === 'not_configured',
  )
})

test('鉴权失败映射为 unauthorized', async () => {
  const fetchImpl = (async () => new Response('', { status: 401 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  await assert.rejects(
    () => llm.complete({ messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof LlmError && error.code === 'unauthorized',
  )
})

test('限流映射为 rate_limited', async () => {
  const fetchImpl = (async () => new Response('', { status: 429 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  await assert.rejects(
    () => llm.complete({ messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof LlmError && error.code === 'rate_limited',
  )
})

test('非法 JSON 映射为 invalid_response', async () => {
  const fetchImpl = (async () => new Response('not-json', { status: 200 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  await assert.rejects(
    () => llm.complete({ messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof LlmError && error.code === 'invalid_response',
  )
})

test('缺少 content 映射为 invalid_response', async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({ choices: [{}] }), { status: 200 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  await assert.rejects(
    () => llm.complete({ messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof LlmError && error.code === 'invalid_response',
  )
})

test('超时映射为 timeout', async () => {
  const fetchImpl = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl, timeoutMs: 10 })
  await assert.rejects(
    () => llm.complete({ messages: [{ role: 'user', content: 'hi' }] }),
    (error: unknown) => error instanceof LlmError && error.code === 'timeout',
  )
})

test('可达性探测成功返回延迟、模型与样例', async () => {
  const fetchImpl = (async () => new Response(JSON.stringify({
    model: 'demo-live',
    choices: [{ message: { content: 'pong' } }],
  }), { status: 200 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  const probe = await llm.testConnection()
  assert.equal(probe.ok, true)
  assert.equal(probe.model, 'demo-live')
  assert.equal(probe.sample, 'pong')
  assert.ok(probe.latencyMs >= 0)
  assert.equal(probe.error, undefined)
})

test('可达性探测失败返回错误分类而不是抛错', async () => {
  const fetchImpl = (async () => new Response('', { status: 401 })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  const probe = await llm.testConnection()
  assert.equal(probe.ok, false)
  assert.equal(probe.error?.code, 'unauthorized')
  assert.ok(probe.latencyMs >= 0)
})

test('未配置时可达性探测直接返回 not_configured 且不发请求', async () => {
  let called = 0
  const fetchImpl = (async () => {
    called += 1
    return new Response('', { status: 200 })
  }) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ fetchImpl })
  const probe = await llm.testConnection()
  assert.equal(probe.ok, false)
  assert.equal(probe.error?.code, 'not_configured')
  assert.equal(probe.latencyMs, 0)
  assert.equal(called, 0)
})

// ── 1111 R-04：远端型号列表读侧 ──────────────────────────────────────────

test('适配器形状锁：listModels 是第五员且不并进补全契约，流式腿与整段腿同数', () => {
  const llm = createOpenAiCompatibleLlm(base)
  assert.deepEqual(Object.keys(llm).sort(), [
    'complete',
    'completeStreaming',
    'configured',
    'listModels',
    'model',
    'testConnection',
  ])
  assert.equal(typeof llm.listModels, 'function')
  // 1114 D-06：带回调的完成方法是 `LlmService` 成员、不是 `LlmModelListSource` 那种侧挂读侧
  assert.equal(llm.completeStreaming.length, 2)
})

test('列表用 GET 打 /models、带鉴权头、不送请求体，只收字符串 id 且逐字沿用远端序（去重在宿主投影）', async () => {
  let url = ''
  let method = ''
  let init: RequestInit | null = null
  const fetchImpl = (async (u: string, i: RequestInit) => {
    url = u
    method = i.method ?? ''
    init = i
    return new Response(
      JSON.stringify({
        object: 'list',
        data: [
          { id: ' deepseek-v4-flash ', object: 'model' },
          { id: 42, object: 'model' },
          { id: null, object: 'model' },
          {},
          { id: '', object: 'model' },
          { id: 'deepseek-v4-pro', object: 'model' },
          { id: 'deepseek-v4-flash', object: 'model' },
        ],
      }),
      { status: 200 },
    )
  }) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })

  const models = await llm.listModels()

  assert.equal(url, 'https://llm.example/v1/models')
  assert.equal(method, 'GET')
  assert.equal(init?.body, undefined)
  // 传输层只做「非空字符串 + 去空格」：重复与截断归宿主投影，这里逐字沿用远端序
  assert.deepEqual(models, ['deepseek-v4-flash', 'deepseek-v4-pro', 'deepseek-v4-flash'])
  assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer k')
})

test('本机端点无密钥也可列表：不带 authorization 头而不是带空 Bearer', async () => {
  let headers: Headers | null = null
  const fetchImpl = (async (_u: string, init: RequestInit) => {
    headers = new Headers(init.headers)
    return new Response(JSON.stringify({ data: [{ id: 'llama3.1:8b' }] }), { status: 200 })
  }) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'llama3.1:8b',
    fetchImpl,
  })

  assert.deepEqual(await llm.listModels(), ['llama3.1:8b'])
  assert.equal(headers?.get('authorization'), null)
})

test('缺少 baseUrl 时列表返回 not_configured 且不发请求', async () => {
  let called = 0
  const fetchImpl = (async () => {
    called += 1
    return new Response(JSON.stringify({ data: [] }), { status: 200 })
  }) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ model: 'demo', fetchImpl })

  await assert.rejects(
    () => llm.listModels(),
    (error: unknown) => error instanceof LlmError && error.code === 'not_configured',
  )
  assert.equal(called, 0)
})

test('列表 401/403/429/其它状态分别落到既有错误码闭集', async () => {
  const cases: Array<[number, string]> = [
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [429, 'rate_limited'],
    [500, 'upstream_error'],
  ]
  for (const [status, code] of cases) {
    const llm = createOpenAiCompatibleLlm({
      ...base,
      fetchImpl: (async () => new Response('nope', { status })) as unknown as typeof fetch,
    })
    await assert.rejects(
      () => llm.listModels(),
      (error: unknown) =>
        error instanceof LlmError && error.code === code && error.status === status,
      `status ${status}`,
    )
  }
})

test('列表响应非 JSON 或缺 data 数组都按 invalid_response，不静默给空表', async () => {
  const html = createOpenAiCompatibleLlm({
    ...base,
    fetchImpl: (async () => new Response('<html>gateway</html>', { status: 200 })) as unknown as typeof fetch,
  })
  await assert.rejects(
    () => html.listModels(),
    (error: unknown) => error instanceof LlmError && error.code === 'invalid_response',
  )

  const shaped = createOpenAiCompatibleLlm({
    ...base,
    fetchImpl: (async () => new Response(JSON.stringify({ models: ['x'] }), { status: 200 })) as unknown as typeof fetch,
  })
  await assert.rejects(
    () => shaped.listModels(),
    (error: unknown) => error instanceof LlmError && error.code === 'invalid_response',
  )
})

test('列表超时映射为 timeout', async () => {
  const fetchImpl = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl, timeoutMs: 10 })
  await assert.rejects(
    () => llm.listModels(),
    (error: unknown) => error instanceof LlmError && error.code === 'timeout',
  )
})

test('调用方取消映射为 aborted，而不是伪装成上游故障', async () => {
  const controller = new AbortController()
  const fetchImpl = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal?.addEventListener('abort', () => reject(new Error('fetch failed')))
  })) as unknown as typeof fetch
  const llm = createOpenAiCompatibleLlm({ ...base, fetchImpl })
  const pending = llm.listModels(controller.signal)
  controller.abort()
  await assert.rejects(
    () => pending,
    (error: unknown) => error instanceof LlmError && error.code === 'aborted',
  )
})

// ── 1114 D-06／R-05／R-12：流式补全与推理透传 ────────────────────────────

const encoder = new TextEncoder()

function frame(content?: string, reasoning?: string): string {
  const delta: Record<string, string> = {}
  if (content !== undefined) delta.content = content
  if (reasoning !== undefined) delta.reasoning_content = reasoning
  return `data: ${JSON.stringify({ model: 'demo-live', choices: [{ delta }] })}\n\n`
}

/** 逐块入队的 SSE 体；`stall` 用来模拟「首块之后连接不再产出」的断流／取消形制。 */
function sseBody(frames: readonly string[], opts: { stall?: boolean; signal?: AbortSignal | null } = {}) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const item of frames) controller.enqueue(encoder.encode(item))
      if (opts.stall) {
        opts.signal?.addEventListener('abort', () => {
          controller.error(opts.signal?.reason ?? new Error('aborted'))
        })
        return
      }
      controller.close()
    },
  })
}

function streamLlm(body: ReadableStream<Uint8Array>, timeoutMs?: number) {
  return createOpenAiCompatibleLlm({
    ...base,
    timeoutMs,
    fetchImpl: (async () => new Response(body, { status: 200 })) as unknown as typeof fetch,
  })
}

/** 需要「按请求信号把断流演出来」的臂（超时／取消）：假件在 abort 时把主体 error 掉。 */
function streamingLlm(
  bodyOf: (signal: AbortSignal | null | undefined) => ReadableStream<Uint8Array>,
  timeoutMs?: number,
) {
  return createOpenAiCompatibleLlm({
    ...base,
    timeoutMs,
    fetchImpl: (async (_u: string, init: RequestInit) =>
      new Response(bodyOf(init.signal), { status: 200 })) as unknown as typeof fetch,
  })
}

const ask = { messages: [{ role: 'user' as const, content: 'hi' }] }

test('多帧正文按到达序重组等于整段，且每帧回调一次（R-06 的逐字增长面）', async () => {
  const deltas: Array<{ channel: string; text: string }> = []
  const llm = streamLlm(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"你"}}]}\n\n'))
      // 一枚 JSON 拆两块到达：半截帧不得被当成内容
      controller.enqueue(encoder.encode('data: {"choices":[{"delta":{"content":"好"}}]}\n'))
      controller.enqueue(encoder.encode('\ndata: '))
      controller.enqueue(encoder.encode('{"choices":[{"delta":{"content":"，少女"}}]}\n\ndata: [DONE]\n\n'))
      controller.close()
    },
  }))

  const result = await llm.completeStreaming(ask, (delta) => deltas.push(delta))

  assert.equal(result.text, '你好，少女')
  assert.deepEqual(deltas, [
    { channel: 'content', text: '你' },
    { channel: 'content', text: '好' },
    { channel: 'content', text: '，少女' },
  ])
  assert.equal(result.incomplete, undefined)
  // 这批帧没带 model 字段 ⇒ 回落适配器自身的型号，而不是留空串
  assert.equal(result.model, 'demo')
})

test('请求体带 stream:true 且沿用整段腿的鉴权头与模型名', async () => {
  let init: RequestInit | null = null
  const llm = createOpenAiCompatibleLlm({
    ...base,
    fetchImpl: (async (_u: string, i: RequestInit) => {
      init = i
      return new Response(sseBody([frame('ok'), 'data: [DONE]\n\n']), { status: 200 })
    }) as unknown as typeof fetch,
  })
  await llm.completeStreaming({ ...ask, temperature: 0.2, maxTokens: 64 }, () => {})
  const body = JSON.parse(String(init?.body)) as Record<string, unknown>
  assert.equal(body.stream, true)
  assert.equal(body.model, 'demo')
  assert.equal(body.temperature, 0.2)
  assert.equal(body.max_tokens, 64)
  assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer k')
})

test('推理道与正文道分离回调，终稿同时给出 text 与 reasoning', async () => {
  const seen: Array<string> = []
  const llm = streamLlm(
    sseBody([frame(undefined, '先想'), frame('再答'), frame(undefined, '，再想'), 'data: [DONE]\n\n']),
  )
  const result = await llm.completeStreaming(ask, (delta) => {
    seen.push(`${delta.channel}:${delta.text}`)
  })
  assert.equal(result.text, '再答')
  assert.equal(result.reasoning, '先想，再想')
  assert.deepEqual(seen, ['reasoning:先想', 'content:再答', 'reasoning:，再想'])
})

test('上游不给推理字段时 reasoning 键缺席；同一假件注入推理后即在场（防空壳的配对锁）', async () => {
  const without = await streamLlm(sseBody([frame('只有正文'), 'data: [DONE]\n\n'])).completeStreaming(ask, () => {})
  assert.equal('reasoning' in without, false)
  assert.equal(without.reasoning, undefined)

  const withReasoning = await streamLlm(
    sseBody([frame('同样正文', '有推理'), 'data: [DONE]\n\n']),
  ).completeStreaming(ask, () => {})
  assert.equal(withReasoning.reasoning, '有推理')
})

test('流未收到 [DONE] 就结束 ⇒ 半截正文照实落定并标 incomplete', async () => {
  const result = await streamLlm(sseBody([frame('半句'), frame('就断了')])).completeStreaming(ask, () => {})
  assert.equal(result.text, '半句就断了')
  assert.equal(result.incomplete, true)
})

test('畸形帧不污染正文：内容仍等于完好帧之和，结果标 incomplete', async () => {
  const result = await streamLlm(
    sseBody([frame('甲'), 'data: {不是合法JSON\n\n', frame('乙'), 'data: [DONE]\n\n']),
  ).completeStreaming(ask, () => {})
  assert.equal(result.text, '甲乙')
  assert.equal(result.incomplete, true)
})

test('CRLF 分帧与尾随空格：data: 后的空格、行尾 \\r 都不进正文', async () => {
  const body = sseBody([
    'data:  {"choices":[{"delta":{"content":"干净"}}]} \r\n\r\n',
    'data: [DONE]\r\n\r\n',
  ])
  const result = await streamLlm(body).completeStreaming(ask, () => {})
  assert.equal(result.text, '干净')
  assert.equal(result.incomplete, undefined)
})

test('忽略 stream:true 的端点按整段应答兜住：给一次增量、不标 incomplete', async () => {
  const deltas: Array<{ channel: string; text: string }> = []
  const whole = JSON.stringify({ model: 'demo-plain', choices: [{ message: { content: '整段回', reasoning_content: '整段想' } }] })
  const llm = createOpenAiCompatibleLlm({
    ...base,
    fetchImpl: (async () => new Response(whole, { status: 200 })) as unknown as typeof fetch,
  })
  const result = await llm.completeStreaming(ask, (delta) => deltas.push(delta))
  assert.equal(result.text, '整段回')
  assert.equal(result.reasoning, '整段想')
  assert.equal(result.incomplete, undefined)
  assert.equal(result.model, 'demo-plain')
  assert.deepEqual(deltas, [
    { channel: 'reasoning', text: '整段想' },
    { channel: 'content', text: '整段回' },
  ])
})

test('既无 SSE 帧又非合法 JSON ⇒ invalid_response，不静默给空正文', async () => {
  await assert.rejects(
    () => streamLlm(sseBody(['<html>502 bad gateway</html>'])).completeStreaming(ask, () => {}),
    (error: unknown) => error instanceof LlmError && error.code === 'invalid_response',
  )
})

test('流式腿沿用同一错误码闭集：401/429/500 在收帧之前抛出，不受半截落定影响', async () => {
  const cases: Array<[number, string]> = [
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [429, 'rate_limited'],
    [500, 'upstream_error'],
  ]
  for (const [status, code] of cases) {
    const llm = createOpenAiCompatibleLlm({
      ...base,
      fetchImpl: (async () => new Response('nope', { status })) as unknown as typeof fetch,
    })
    await assert.rejects(
      () => llm.completeStreaming(ask, () => {}),
      (error: unknown) => error instanceof LlmError && error.code === code && error.status === status,
      `status ${status}`,
    )
  }
})

test('未配置时流式腿同样报 not_configured', async () => {
  const llm = createOpenAiCompatibleLlm({})
  await assert.rejects(
    () => llm.completeStreaming(ask, () => {}),
    (error: unknown) => error instanceof LlmError && error.code === 'not_configured',
  )
})

test('计时是空闲口径：帧持续到达时总时长超过 timeoutMs 也不被掐', async () => {
  const frames = Array.from({ length: 6 }, (_v, i) => frame(`段${i}`)).concat(['data: [DONE]\n\n'])
  let index = 0
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          if (index < frames.length) controller.enqueue(encoder.encode(frames[index++]))
          else controller.close()
          resolve()
        }, 15)
      })
    },
  })
  const result = await streamLlm(body, 40).completeStreaming(ask, () => {})
  assert.equal(result.text, '段0段1段2段3段4段5')
  assert.equal(result.incomplete, undefined)
})

test('静默超过 timeoutMs 才判超时；已有半截时按不完整落定（两臂）', async () => {
  const settled = await streamingLlm(
    (signal) => sseBody([frame('已收到')], { stall: true, signal }),
    20,
  ).completeStreaming(ask, () => {})
  assert.equal(settled.text, '已收到')
  assert.equal(settled.incomplete, true)

  const silent = streamingLlm((signal) => sseBody([], { stall: true, signal }), 20)
  await assert.rejects(
    () => silent.completeStreaming(ask, () => {}),
    (error: unknown) => error instanceof LlmError && error.code === 'timeout',
  )
})

test('用户取消：已有半截正文落定，一帧未收才抛 aborted（R-12 的取消臂）', async () => {
  async function streaming(signal: AbortSignal | null | undefined, first: string | null) {
    const llm = createOpenAiCompatibleLlm({
      ...base,
      fetchImpl: (async () =>
        new Response(
          sseBody(first === null ? [] : [first], { stall: true, signal }),
          { status: 200 },
        )) as unknown as typeof fetch,
    })
    return llm.completeStreaming({ ...ask, signal: signal ?? undefined }, () => {})
  }

  const controller = new AbortController()
  const partial = streaming(controller.signal, frame('取消前已看到'))
  await new Promise((resolve) => setTimeout(resolve, 5))
  controller.abort()
  const settled = await partial
  assert.equal(settled.text, '取消前已看到')
  assert.equal(settled.incomplete, true)

  const cold = new AbortController()
  const nothing = streaming(cold.signal, null)
  await new Promise((resolve) => setTimeout(resolve, 5))
  cold.abort()
  await assert.rejects(
    () => nothing,
    (error: unknown) => error instanceof LlmError && error.code === 'aborted',
  )
})

test('回调自身抛错不影响补全结果：结算记录仍是完整正文', async () => {
  const llm = streamLlm(sseBody([frame('甲'), frame('乙'), 'data: [DONE]\n\n']))
  const result = await llm.completeStreaming(ask, () => {
    throw new Error('渲染层合并失败')
  })
  assert.equal(result.text, '甲乙')
  assert.equal(result.incomplete, undefined)
})

test('流式腿的 usage 只在帧里带时才投影，缺省不写键', async () => {
  const plain = await streamLlm(sseBody([frame('ok'), 'data: [DONE]\n\n'])).completeStreaming(ask, () => {})
  assert.equal('usage' in plain, false)

  const withUsage = await streamLlm(
    sseBody([
      'data: {"choices":[{"delta":{"content":"ok"}}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\n',
      'data: [DONE]\n\n',
    ]),
  ).completeStreaming(ask, () => {})
  assert.deepEqual(withUsage.usage, { promptTokens: 5, completionTokens: 2 })
})

/**
 * 1116：`finish_reason: 'length'` 是唯一能证明「正文被输出上限截断」的上游信号。
 * 旧实现完全不读它，而截断的流照样发 `[DONE]`，于是半截 JSON 在下游被判成完整终稿。
 * 两态成对：`length` 标残缺、`stop` 不标，缺字段同样不标（老端点不破）。
 */
test('finish_reason 为 length 时标 incomplete（流式与整段两条腿）', async () => {
  const cut = '{"calls":[{"tool":"write_article","args":{"content":"第一章'
  const streamed = streamLlm(sseBody([
    `data: ${JSON.stringify({ choices: [{ delta: { content: cut }, finish_reason: 'length' }] })}\n\n`,
    'data: [DONE]\n\n',
  ]))
  const live = await streamed.completeStreaming(ask, () => {})
  assert.equal(live.text, cut)
  assert.equal(live.incomplete, true)

  const whole = createOpenAiCompatibleLlm({
    ...base,
    fetchImpl: (async () => new Response(JSON.stringify({
      model: 'demo-plain',
      choices: [{ message: { content: cut }, finish_reason: 'length' }],
    }), { status: 200 })) as unknown as typeof fetch,
  })
  assert.equal((await whole.complete(ask)).incomplete, true)
})

test('finish_reason 为 stop 或缺席时不标 incomplete（正常收口的对照臂）', async () => {
  for (const reason of ['stop', undefined]) {
    const streamed = streamLlm(sseBody([
      `data: ${JSON.stringify({ choices: [{ delta: { content: '完' }, finish_reason: reason }] })}\n\n`,
      'data: [DONE]\n\n',
    ]))
    assert.equal((await streamed.completeStreaming(ask, () => {})).incomplete, undefined)
  }
  const whole = createOpenAiCompatibleLlm({
    ...base,
    fetchImpl: (async () => new Response(JSON.stringify({
      model: 'demo-plain',
      choices: [{ message: { content: '完' }, finish_reason: 'stop' }],
    }), { status: 200 })) as unknown as typeof fetch,
  })
  assert.equal((await whole.complete(ask)).incomplete, undefined)
})
