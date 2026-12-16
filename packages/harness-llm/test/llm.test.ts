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

test('适配器形状锁：listModels 是第五员且不并进补全契约', () => {
  const llm = createOpenAiCompatibleLlm(base)
  assert.deepEqual(Object.keys(llm).sort(), [
    'complete',
    'configured',
    'listModels',
    'model',
    'testConnection',
  ])
  assert.equal(typeof llm.listModels, 'function')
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
