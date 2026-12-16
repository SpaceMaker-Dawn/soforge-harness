import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IPC, MODEL_CONNECTION_LIMITS, MODEL_REMOTE_LIST_LIMITS } from '@soforge/harness-protocol'
import { LlmError } from '@soforge/harness-llm'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { isBatchSaveInput, MODEL_CONNECTIONS_FILE, ModelConnectionStore } from '@host/main/model-connection-store'
import { ModelConnectionService, createModelRouter } from '@host/main/model-connection-service'
import { registerModelsIpc } from '@host/main/bindings/ipc/models-ipc'
import type { IpcHandle, IpcServices } from '@host/main/bindings/ipc/transport'

const SECRET = 'sk-test-1076-secret'
const tempDirs: string[] = []

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-models-'))
  tempDirs.push(dir)
  return dir
}

function protector(available = true): WorkspaceKeyProtector {
  const prefix = 'sealed:'
  return {
    available: () => available,
    seal: (value) => prefix + Buffer.from(value, 'utf8').toString('base64'),
    open: (value) => {
      if (!value.startsWith(prefix)) throw new Error('bad payload')
      return Buffer.from(value.slice(prefix.length), 'base64').toString('utf8')
    },
  }
}

function connection(overrides: Record<string, unknown> = {}) {
  return {
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    apiKey: SECRET,
    ...overrides,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('ModelConnectionStore（加密持久化）', () => {
  it('落盘文件不含明文密钥，重启后恢复且公共投影只暴露 hasKey', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection())

    expect(saved.hasKey).toBe(true)
    expect(JSON.stringify(saved)).not.toContain(SECRET)
    expect(JSON.stringify(store.snapshot())).not.toContain(SECRET)
    expect(store.persisted).toBe(true)

    const raw = readFileSync(join(dir, MODEL_CONNECTIONS_FILE), 'utf8')
    expect(raw).not.toContain(SECRET)

    const reloaded = new ModelConnectionStore(dir, protector())
    expect(reloaded.snapshot().activeId).toBe(saved.id)
    expect(reloaded.find(saved.id)?.apiKey).toBe(SECRET)
    expect(reloaded.snapshot().connections[0]?.hasKey).toBe(true)
  })

  it('编辑留空保留密钥，clearKey 显式清除', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection())

    store.save({
      id: saved.id,
      name: 'DeepSeek 改名',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
    })
    expect(store.find(saved.id)?.name).toBe('DeepSeek 改名')
    expect(store.find(saved.id)?.apiKey).toBe(SECRET)

    store.save({
      id: saved.id,
      name: 'DeepSeek 改名',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      clearKey: true,
    })
    expect(store.find(saved.id)?.apiKey).toBe('')
    expect(store.snapshot().connections[0]?.hasKey).toBe(false)
  })

  it('删除激活连接后 activeId 归空', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection())
    expect(store.snapshot().activeId).toBe(saved.id)

    store.remove(saved.id)
    expect(store.snapshot().activeId).toBeNull()
    expect(store.snapshot().connections).toEqual([])
  })

  it('安全存储不可用时只保留内存态且不写文件', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector(false))
    const saved = store.save(connection())

    expect(saved.hasKey).toBe(true)
    expect(store.find(saved.id)?.apiKey).toBe(SECRET)
    expect(store.persisted).toBe(false)
    expect(existsSync(join(dir, MODEL_CONNECTIONS_FILE))).toBe(false)
  })

  it('最多 20 个连接', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    for (let index = 0; index < 20; index += 1) {
      store.save(connection({ name: `连接 ${index}`, model: `model-${index}` }))
    }
    expect(() => store.save(connection({ name: '第 21 个' }))).toThrow(/最多/)
  })

  it('文件损坏时按空清单启动，警告不泄露文件内容', () => {
    const dir = tempDir()
    writeFileSync(join(dir, MODEL_CONNECTIONS_FILE), `garbage-${SECRET}`)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const store = new ModelConnectionStore(dir, protector())
    expect(store.snapshot().connections).toEqual([])
    expect(store.snapshot().activeId).toBeNull()
    expect(warn.mock.calls.flat().join(' ')).not.toContain(SECRET)
  })

  it('接入方式 kind 写侧落盘、重启回读，且非法值被拒', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection({ baseUrl: 'http://192.168.1.5:11434/v1', kind: 'local' }))

    expect(saved.kind).toBe('local')
    expect(store.snapshot().connections[0]?.kind).toBe('local')

    const reloaded = new ModelConnectionStore(dir, protector())
    expect(reloaded.find(saved.id)?.kind).toBe('local')
    expect(reloaded.snapshot().connections[0]?.kind).toBe('local')

    // 未命中任何预设的远程地址也能显式记 remote
    const remote = store.save(connection({ name: '公网', model: 'gpt-4o-mini', kind: 'remote' }))
    expect(remote.kind).toBe('remote')

    expect(() => store.save(connection({ kind: 'lan' }))).toThrow(/接入方式/)
    expect(() => store.save(connection({ kind: 1 }))).toThrow(/接入方式/)
    // 拒绝非法值不得写坏已有清单
    expect(store.snapshot().connections).toHaveLength(2)
  })

  it('编辑未送 kind 时保留原值（老客户端不该把本地方式抹掉）', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection({ kind: 'local' }))
    expect(store.find(saved.id)?.kind).toBe('local')

    store.save({ id: saved.id, name: '改名', baseUrl: connection().baseUrl, model: connection().model })
    expect(store.find(saved.id)?.kind).toBe('local')

    store.save({ id: saved.id, name: '改名', baseUrl: connection().baseUrl, model: connection().model, kind: 'remote' })
    expect(store.find(saved.id)?.kind).toBe('remote')
  })

  it('旧 models.bin（无 kind 行）原样读回：不抬版本、不补写文件、字段缺席而非 remote', () => {
    const dir = tempDir()
    const writer = new ModelConnectionStore(dir, protector())
    const saved = writer.save(connection())
    expect('kind' in saved).toBe(false)
    const before = readFileSync(join(dir, MODEL_CONNECTIONS_FILE))
    const payload = JSON.parse(protector().open(before.toString('utf8'))) as {
      version: number
      connections: Array<Record<string, unknown>>
    }
    expect(payload.version).toBe(1)
    expect('kind' in payload.connections[0]).toBe(false)

    // 只读打开一次：读侧不得写盘（迁移/补写都算越界）
    const reader = new ModelConnectionStore(dir, protector())
    expect(reader.snapshot().connections[0]?.id).toBe(saved.id)
    expect(reader.snapshot().connections[0]?.kind).toBeUndefined()
    expect('kind' in (reader.snapshot().connections[0] ?? {})).toBe(false)
    expect(readFileSync(join(dir, MODEL_CONNECTIONS_FILE)).equals(before)).toBe(true)
  })

  it('kind 值在词表外（新版本写入）时整行仍可读，只把该位当未提供', () => {
    const dir = tempDir()
    const sealed = protector().seal(
      JSON.stringify({
        version: 1,
        activeId: 'old-1',
        connections: [
          {
            id: 'old-1',
            name: '未来方式',
            protocol: 'openai-compatible',
            baseUrl: 'http://192.168.1.5:11434/v1',
            model: 'qwen-local',
            kind: 'lan',
            apiKey: SECRET,
            createdAt: 1,
            updatedAt: 2,
          },
        ],
      }),
    )
    writeFileSync(join(dir, MODEL_CONNECTIONS_FILE), sealed)

    const store = new ModelConnectionStore(dir, protector())
    expect(store.snapshot().connections).toHaveLength(1)
    expect(store.snapshot().connections[0]?.model).toBe('qwen-local')
    expect(store.snapshot().connections[0]?.hasKey).toBe(true)
    expect('kind' in (store.snapshot().connections[0] ?? {})).toBe(false)
    expect(store.snapshot().activeId).toBe('old-1')
  })

  it('enabled 写侧按存在性判据落盘：显式 false 写进去、重启回读，非布尔被拒', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection())
    expect(saved.enabled).toBeUndefined()

    const off = store.save({ id: saved.id, name: 'DeepSeek', baseUrl: connection().baseUrl, model: connection().model, enabled: false })
    expect(off.enabled).toBe(false)
    expect(store.find(saved.id)?.enabled).toBe(false)

    const reloaded = new ModelConnectionStore(dir, protector())
    expect(reloaded.find(saved.id)?.enabled).toBe(false)
    expect(reloaded.snapshot().connections[0]?.enabled).toBe(false)

    // 翻回启用同样是显式载荷
    store.save({ id: saved.id, name: 'DeepSeek', baseUrl: connection().baseUrl, model: connection().model, enabled: true })
    expect(store.find(saved.id)?.enabled).toBe(true)

    expect(() => store.save(connection({ enabled: 'no' }))).toThrow(/启用状态/)
    expect(() => store.save(connection({ enabled: 0 }))).toThrow(/启用状态/)
    expect(store.snapshot().connections).toHaveLength(1)
  })

  it('编辑未送 enabled 时保留原值（一次改名不该把停用抹成启用）', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const saved = store.save(connection({ enabled: false }))
    expect(store.find(saved.id)?.enabled).toBe(false)

    store.save({ id: saved.id, name: '改名', baseUrl: connection().baseUrl, model: connection().model })
    expect(store.find(saved.id)?.enabled).toBe(false)

    // `null` 与 `''` 与缺省同义，不得被当成停用值写坏
    store.save({ id: saved.id, name: '改名', baseUrl: connection().baseUrl, model: connection().model, enabled: null })
    expect(store.find(saved.id)?.enabled).toBe(false)
  })

  it('旧 models.bin（无 enabled、无会话选择格）原样读回：不抬版本、不补写、缺席即启用', () => {
    const dir = tempDir()
    const legacy = protector().seal(
      JSON.stringify({
        version: 1,
        activeId: 'lg-1',
        connections: [
          {
            id: 'lg-1',
            name: '老连接一',
            protocol: 'openai-compatible',
            baseUrl: 'https://api.deepseek.com/v1',
            model: 'deepseek-chat',
            apiKey: SECRET,
            createdAt: 1,
            updatedAt: 2,
          },
          {
            id: 'lg-2',
            name: '老连接二',
            protocol: 'openai-compatible',
            baseUrl: 'http://127.0.0.1:11434/v1',
            model: 'qwen-local',
            apiKey: SECRET,
            createdAt: 3,
            updatedAt: 4,
          },
        ],
      }),
    )
    writeFileSync(join(dir, MODEL_CONNECTIONS_FILE), legacy)
    const before = readFileSync(join(dir, MODEL_CONNECTIONS_FILE))

    const reader = new ModelConnectionStore(dir, protector())
    expect(reader.snapshot().connections.map((item) => item.id)).toEqual(['lg-1', 'lg-2'])
    // 读侧把缺席当启用，而不是补一个 `true` 落盘
    expect('enabled' in (reader.snapshot().connections[0] ?? {})).toBe(false)
    expect(reader.snapshot().sessionModels).toEqual({})
    expect(readFileSync(join(dir, MODEL_CONNECTIONS_FILE)).equals(before)).toBe(true)

    // 写一次：版本仍为 1；只给被改的那行落 enabled，另一行不被回填
    reader.save({
      id: 'lg-1',
      name: '老连接一',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      enabled: false,
    })
    const payload = JSON.parse(
      protector().open(readFileSync(join(dir, MODEL_CONNECTIONS_FILE)).toString('utf8')),
    ) as { version: number; connections: Array<Record<string, unknown>> }
    expect(payload.version).toBe(1)
    expect(payload.connections[0]?.enabled).toBe(false)
    expect('enabled' in (payload.connections[1] ?? {})).toBe(false)
    expect('apiKey' in (payload.connections[1] ?? {})).toBe(true)
  })

  it('enabled 值是非布尔（新版本写法）时整行仍可读，只把该位当未提供', () => {
    const dir = tempDir()
    const sealed = protector().seal(
      JSON.stringify({
        version: 1,
        activeId: 'old-2',
        connections: [
          {
            id: 'old-2',
            name: '未来开关写法',
            protocol: 'openai-compatible',
            baseUrl: 'https://api.deepseek.com/v1',
            model: 'deepseek-chat',
            enabled: 'no',
            apiKey: SECRET,
            createdAt: 1,
            updatedAt: 2,
          },
        ],
      }),
    )
    writeFileSync(join(dir, MODEL_CONNECTIONS_FILE), sealed)

    const store = new ModelConnectionStore(dir, protector())
    expect(store.snapshot().connections).toHaveLength(1)
    expect(store.snapshot().connections[0]?.model).toBe('deepseek-chat')
    expect('enabled' in (store.snapshot().connections[0] ?? {})).toBe(false)
  })

  it('会话选择落盘与回读；删行连带抹掉引用它的会话选择', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const kept = store.save(connection({ name: '留着' }))
    const doomed = store.save(connection({ name: '要删', model: 'model-doomed' }))

    store.setSessionModel('session-a', doomed.id)
    store.setSessionModel('session-b', kept.id)
    expect(store.sessionModelOf('session-a')).toBe(doomed.id)
    expect(store.snapshot().sessionModels).toEqual({ 'session-a': doomed.id, 'session-b': kept.id })

    const reloaded = new ModelConnectionStore(dir, protector())
    expect(reloaded.sessionModelOf('session-a')).toBe(doomed.id)
    expect(reloaded.sessionModelOf('session-missing')).toBeNull()

    reloaded.remove(doomed.id)
    expect(reloaded.sessionModelOf('session-a')).toBeNull()
    expect(reloaded.sessionModelOf('session-b')).toBe(kept.id)

    // 清除腿：显式 null 只删这一条记录，不动全局默认
    reloaded.setSessionModel('session-b', null)
    expect(reloaded.sessionModelOf('session-b')).toBeNull()
    expect(reloaded.snapshot().activeId).toBe(kept.id)

    expect(() => reloaded.setSessionModel('', kept.id)).toThrow(/会话标识/)
    expect(() => reloaded.setSessionModel('session-c', 'no-such-connection')).toThrow(/模型连接不存在/)
  })

  it('会话选择条数护栏：写侧满 512 按插入序逐出最旧，读侧同判据截断', () => {
    const dir = tempDir()
    const seed = new ModelConnectionStore(dir, protector())
    const conn = seed.save(connection({ name: '护栏靶' }))

    // 先用一份「已有 512 格」的档案把水位顶满（读侧必须原样收下 512，不提前逐出）
    const sessions = (count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, i) => [`session-${String(i).padStart(3, '0')}`, conn.id]))
    const writeArchive = (entries: Record<string, string>) => {
      writeFileSync(
        join(dir, MODEL_CONNECTIONS_FILE),
        protector().seal(JSON.stringify({
          version: 1,
          activeId: conn.id,
          connections: [{ ...connection(), id: conn.id }],
          sessionModels: entries,
        })),
      )
    }
    writeArchive(sessions(512))

    const store = new ModelConnectionStore(dir, protector())
    expect(Object.keys(store.snapshot().sessionModels)).toHaveLength(512)
    expect(store.sessionModelOf('session-000')).toBe(conn.id)
    expect(store.sessionModelOf('session-511')).toBe(conn.id)

    // 满水位写新会话：逐出插入序最旧那一格，总数仍是 512，落盘回读同形
    store.setSessionModel('session-512', conn.id)
    expect(Object.keys(store.snapshot().sessionModels)).toHaveLength(512)
    expect(store.sessionModelOf('session-000')).toBeNull()
    expect(store.sessionModelOf('session-001')).toBe(conn.id)
    expect(store.sessionModelOf('session-512')).toBe(conn.id)
    expect(Object.keys(new ModelConnectionStore(dir, protector()).snapshot().sessionModels)).toHaveLength(512)

    // 改选既有会话不占新位、不逐出任何格
    const before = Object.keys(store.snapshot().sessionModels).join(',')
    store.setSessionModel('session-300', conn.id)
    expect(Object.keys(store.snapshot().sessionModels).join(',')).toBe(before)

    // 读侧同判据：超水位档案（600 格）只留前 512 格，不静默收下整表
    writeArchive(sessions(600))
    const capped = new ModelConnectionStore(dir, protector())
    const keys = Object.keys(capped.snapshot().sessionModels)
    expect(keys).toHaveLength(512)
    expect(keys[keys.length - 1]).toBe('session-511')
    expect(capped.sessionModelOf('session-599')).toBeNull()
  })
})

describe('ModelConnectionService（全局默认解析）', () => {
  function serviceOf(dir = tempDir()) {
    const store = new ModelConnectionStore(dir, protector())
    const service = new ModelConnectionService({
      store,
      fallback: {
        baseUrl: 'https://fallback.example.com/v1',
        apiKey: 'sk-fallback',
        model: 'fallback-model',
      },
    })
    return { service, store }
  }

  it('无连接时回落到统一配置，落库首条自动成为全局默认，删除后回落', () => {
    const { service } = serviceOf()
    expect(service.state().effective).toEqual({
      source: 'config',
      model: 'fallback-model',
      connectionId: null,
      connectionName: null,
    })

    const state = service.save(connection({ model: 'user-model', name: '用户模型' }))
    const id = state.connections[0]?.id ?? ''
    expect(service.state().effective).toEqual({
      source: 'user',
      model: 'user-model',
      connectionId: id,
      connectionName: '用户模型',
    })

    service.remove(id)
    expect(service.state().effective.source).toBe('config')
  })

  it('投影透传 kind：保存返回与重开取数都带该位，取数口径不受影响', () => {
    const dir = tempDir()
    const { service, store } = serviceOf(dir)
    const state = service.save(connection({ baseUrl: 'http://192.168.1.5:11434/v1', kind: 'local' }))
    const id = state.connections[0]?.id ?? ''

    expect(state.connections[0]?.kind).toBe('local')
    expect(service.state().connections[0]?.kind).toBe('local')
    // 生效解析与适配器只认 baseUrl/model/apiKey，kind 不参与
    expect(service.resolved()?.connectionId).toBe(id)
    expect(store.find(id)?.kind).toBe('local')

    const reopened = new ModelConnectionService({ store: new ModelConnectionStore(dir, protector()), fallback: {} })
    expect(reopened.state().connections[0]?.kind).toBe('local')
  })

  it('委托型路由器随激活切换，无需重建', () => {
    const { service } = serviceOf()
    const router = createModelRouter(service)
    expect(router.configured).toBe(true)
    expect(router.model).toBe('fallback-model')

    const state = service.save(connection({ model: 'user-model' }))
    expect(router.model).toBe('user-model')

    service.activate(null)
    expect(router.model).toBe('fallback-model')
    expect(state.connections[0]?.hasKey).toBe(true)
  })

  it('草稿探测使用输入密钥，编辑留空复用已存密钥并携带鉴权头', async () => {
    const { service } = serviceOf()
    let authorization: string | null = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        authorization = new Headers(init.headers).get('authorization')
        return new Response(
          JSON.stringify({ model: 'deepseek-chat', choices: [{ message: { content: 'pong' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }),
    )

    const draft = await service.probe({
      draft: connection({ apiKey: 'sk-draft-only' }),
    })
    expect(draft.ok).toBe(true)
    expect(authorization).toBe('Bearer sk-draft-only')

    const saved = service.save(connection())
    const id = saved.connections[0]?.id ?? ''
    authorization = null
    const reused = await service.probe({
      draft: {
        id,
        name: 'DeepSeek',
        baseUrl: 'https://api.deepseek.com/v1',
        model: 'deepseek-chat',
      },
    })
    expect(reused.ok).toBe(true)
    expect(authorization).toBe(`Bearer ${SECRET}`)
  })

  it('已存连接探测把 401 归类为 unauthorized', async () => {
    const { service } = serviceOf()
    const saved = service.save(connection())
    const id = saved.connections[0]?.id ?? ''
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('denied', { status: 401 })),
    )

    const result = await service.probe({ id })
    expect(result.ok).toBe(false)
    expect(result.error?.code).toBe('unauthorized')
  })

  it('停用的行不再充当全局默认：state / resolved / adapter 三条链一起跳过', () => {
    const { service } = serviceOf()
    const state = service.save(connection({ model: 'user-model', name: '用户模型' }))
    const id = state.connections[0]?.id ?? ''
    expect(service.state().effective.connectionId).toBe(id)

    service.save({ id, name: '用户模型', baseUrl: connection().baseUrl, model: 'user-model', enabled: false })

    expect(service.state().effective).toEqual({
      source: 'config',
      model: 'fallback-model',
      connectionId: null,
      connectionName: null,
    })
    expect(service.resolved()?.connectionId).toBeNull()
    expect(service.adapter().model).toBe('fallback-model')
    // activeId 承载不动（读侧原样、不写回、不清空）
    expect(service.state().activeId).toBe(id)
    // 上限统计的是「添加过的连接」，停用行照样占位
    expect(service.state().connections).toHaveLength(1)
  })

  it('会话选择只作用本会话：带记录的会话取那条，其余会话与无会话面照旧走全局默认', () => {
    const { service } = serviceOf()
    const first = service.save(connection({ model: 'model-a', name: '连接 A' }))
    const idA = first.connections[0]?.id ?? ''
    const idB = service.save(connection({ model: 'model-b', name: '连接 B' })).connections[1]?.id ?? ''

    service.activate(idB, 'session-1')

    expect(service.resolvedFor('session-1')?.connectionId).toBe(idB)
    expect(service.adapterFor('session-1').model).toBe('model-b')
    // 别的会话没记录 → 全局默认（首条自动置位的那条 = A）
    expect(service.resolvedFor('session-2')?.connectionId).toBe(idA)
    expect(service.resolvedFor(null)?.connectionId).toBe(idA)
    expect(service.resolvedFor('')?.connectionId).toBe(idA)
    // 全局链本身不因会话写入而漂移
    expect(service.state().activeId).toBe(idA)
    expect(service.state().sessionModels).toEqual({ 'session-1': idB })
  })

  it('会话选择的判据是 (会话, 连接) 这一对：停用或空指时按全局默认解析，不报错也不认错行', () => {
    const { service } = serviceOf()
    const state = service.save(connection({ model: 'model-a', name: '连接 A' }))
    const idA = state.connections[0]?.id ?? ''
    const idB = service.save(connection({ model: 'model-b', name: '连接 B' })).connections[1]?.id ?? ''
    service.activate(idB, 'session-x')
    expect(service.resolvedFor('session-x')?.connectionId).toBe(idB)

    // 停用被会话引用的那一行：这一对不再成立 → 按全局默认（A）解析，运行不被红掉
    service.save({ id: idB, name: '连接 B', baseUrl: connection().baseUrl, model: 'model-b', enabled: false })
    expect(service.resolved()?.connectionId).toBe(idA)
    expect(service.resolvedFor('session-x')?.connectionId).toBe(idA)
    expect(service.adapterFor('session-x').model).toBe('model-a')

    // 会话记录不会因回落被抹掉：重新启用后仍按原选择取数
    service.save({ id: idB, name: '连接 B', baseUrl: connection().baseUrl, model: 'model-b', enabled: true })
    expect(service.resolvedFor('session-x')?.connectionId).toBe(idB)

    // 空指：裸连接标识不得被当成「没选」而复活成默认，也不得认错行——判据要求该行真实存在
    const dangling = protector().seal(
      JSON.stringify({
        version: 1,
        activeId: idA,
        connections: service.state().connections.map((item) => ({ ...item, apiKey: SECRET })),
        sessionModels: { 'session-y': 'gone', 'session-x': idB },
      }),
    )
    const dir = tempDir()
    writeFileSync(join(dir, MODEL_CONNECTIONS_FILE), dangling)
    const revived = new ModelConnectionService({
      store: new ModelConnectionStore(dir, protector()),
      fallback: { baseUrl: 'https://fallback.example.com/v1', model: 'fallback-model' },
    })
    // 档案里根本没有 'gone' 这一行 → 全局默认（activeId=idA）
    expect(revived.resolvedFor('session-y')?.connectionId).toBe(idA)
    // 'session-x' 指向的 idB 是档案里真实存在且启用的一行 → 仍然认它（不等于默认）
    expect(revived.resolvedFor('session-x')?.connectionId).toBe(idB)
  })

  it('同一通道两义：带 sessionId 只动会话表，不带才写全局默认', () => {
    const { service } = serviceOf()
    const state = service.save(connection({ model: 'model-a', name: '连接 A' }))
    const idA = state.connections[0]?.id ?? ''
    const idB = service.save(connection({ model: 'model-b', name: '连接 B' })).connections[1]?.id ?? ''

    service.activate(idB)
    expect(service.state().activeId).toBe(idB)
    expect(service.state().sessionModels).toEqual({})

    service.activate(idA, 'session-1')
    expect(service.state().activeId).toBe(idB)
    expect(service.state().sessionModels).toEqual({ 'session-1': idA })

    service.activate(null, 'session-1')
    expect(service.state().sessionModels).toEqual({})
    expect(service.state().activeId).toBe(idB)
  })

  it('会话选择拒绝停用行与未知连接', () => {
    const { service } = serviceOf()
    const state = service.save(connection({ enabled: false }))
    const id = state.connections[0]?.id ?? ''
    expect(() => service.activate(id, 'session-1')).toThrow(/已停用/)
    expect(() => service.activate('no-such-id', 'session-1')).toThrow(/模型连接不存在/)
    expect(service.state().sessionModels).toEqual({})
  })
})

describe('models:activate 的 IPC 投影（同通道两义的入参收口）', () => {
  function mount() {
    const store = new ModelConnectionStore(tempDir(), protector())
    const service = new ModelConnectionService({
      store,
      fallback: { baseUrl: 'https://fallback.example.com/v1', apiKey: 'sk-fallback', model: 'fallback-model' },
    })
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerModelsIpc(((channel, fn) => handlers.set(channel, fn)) as unknown as IpcHandle, {
      models: () => service,
    } as unknown as IpcServices)
    return { service, activate: (event: unknown, ...args: unknown[]) => handlers.get(IPC.modelsActivate)?.(event, ...args) }
  }

  it('sessionId 非字符串即拒，不再被 String() 折成一条死记录', () => {
    const { service, activate } = mount()
    const id = service.save(connection()).connections[0]?.id ?? ''

    // 三种「无会话」写法都落全局默认腿
    activate(undefined, id)
    expect(service.state().activeId).toBe(id)
    activate(undefined, null, undefined)
    expect(service.state().sessionModels).toEqual({})
    activate(undefined, id, null)
    activate(undefined, id, '')
    expect(service.state().sessionModels).toEqual({})

    // 字符串才写会话表
    activate(undefined, id, 'session-1')
    expect(service.state().sessionModels).toEqual({ 'session-1': id })
    expect(service.state().activeId).toBe(id)

    // 非字符串（含对象与数字）就地拒绝：`String({})` 会得 '[object Object]'、`String(123)` 得 '123'，
    // 两者都是真值 → 曾经落出一条永不生效、界面却显示成已选的死记录
    expect(() => activate(undefined, id, {})).toThrow(/会话标识/)
    expect(() => activate(undefined, id, 123)).toThrow(/会话标识/)
    expect(() => activate(undefined, id, ['session-2'])).toThrow(/会话标识/)
    expect(service.state().sessionModels).toEqual({ 'session-1': id })
  })
})

// ── 1111 R-04／R-06／R-09／R-10：远端列表读侧与批量落库 ──────────────────

describe('ModelConnectionService.listRemote（远端型号列表读侧）', () => {
  function serviceOf(dir = tempDir()) {
    const store = new ModelConnectionStore(dir, protector())
    const service = new ModelConnectionService({
      store,
      fallback: {
        baseUrl: 'https://fallback.example.com/v1',
        apiKey: 'sk-fallback',
        model: 'fallback-model',
      },
    })
    return { service, store }
  }

  /** 替身只记「打了哪、带了什么鉴权头」，返回体由用例给——列表腿不碰补全腿。 */
  function stubList(payload: unknown, status = 200) {
    const seen: Array<{ url: string; authorization: string | null }> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        seen.push({
          url: String(url),
          authorization: new Headers(init.headers).get('authorization'),
        })
        return new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), { status })
      }),
    )
    return seen
  }

  it('草稿腿按输入密钥发一次 GET，出参只有型号与截断位', async () => {
    const { service } = serviceOf()
    const seen = stubList({ data: [{ id: 'deepseek-v4-flash' }, { id: 'deepseek-v4-pro' }] })

    const result = await service.listRemote({
      draft: connection({ model: 'placeholder', apiKey: 'sk-draft-only' }),
    })

    expect(result).toEqual({ models: ['deepseek-v4-flash', 'deepseek-v4-pro'], truncated: false })
    expect(seen).toHaveLength(1)
    expect(seen[0]?.url).toBe('https://api.deepseek.com/v1/models')
    expect(seen[0]?.authorization).toBe('Bearer sk-draft-only')
    // 密钥只出现在请求头这一侧：出参连同其序列化都不带它
    expect(JSON.stringify(result)).not.toContain('sk-draft-only')
  })

  it('列表腿不要求型号 id：草稿型号留空也能拉（用户正是先列后挑）', async () => {
    const { service } = serviceOf()
    stubList({ data: [{ id: 'gpt-4o-mini' }] })

    const result = await service.listRemote({
      draft: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: '', apiKey: 'sk-draft-only' },
    })
    expect(result.models).toEqual(['gpt-4o-mini'])
  })

  it('编辑留空 Key 复用该行已存密钥，显式清除则按无密钥请求', async () => {
    const { service } = serviceOf()
    const saved = service.save(connection())
    const id = saved.connections[0]?.id ?? ''
    const seen = stubList({ data: [{ id: 'deepseek-chat' }] })

    await service.listRemote({
      draft: { id, name: 'DeepSeek', baseUrl: connection().baseUrl, model: '' },
    })
    expect(seen[0]?.authorization).toBe(`Bearer ${SECRET}`)

    seen.length = 0
    await service.listRemote({
      draft: { id, name: 'DeepSeek', baseUrl: connection().baseUrl, model: '', clearKey: true },
    })
    expect(seen[0]?.authorization).toBeNull()
  })

  it('已存连接腿复用档案密钥；未知标识按「模型连接不存在」拒，与探测腿同形制', async () => {
    const { service } = serviceOf()
    const saved = service.save(connection())
    const id = saved.connections[0]?.id ?? ''
    const seen = stubList({ data: [{ id: 'deepseek-chat' }] })

    await expect(service.listRemote({ id })).resolves.toEqual({
      models: ['deepseek-chat'],
      truncated: false,
    })
    expect(seen[0]?.authorization).toBe(`Bearer ${SECRET}`)

    await expect(service.listRemote({ id: 'no-such-row' })).rejects.toThrow(/模型连接不存在/)
  })

  it('空请求体与非法地址都归 not_configured，且不敲远端', async () => {
    const { service } = serviceOf()
    const seen = stubList({ data: [{ id: 'x' }] })

    await expect(service.listRemote(null)).rejects.toMatchObject({ code: 'not_configured' })
    await expect(service.listRemote({})).rejects.toMatchObject({ code: 'not_configured' })
    await expect(
      service.listRemote({ draft: { name: 'n', baseUrl: 'ftp://nope', model: '' } }),
    ).rejects.toMatchObject({ code: 'not_configured' })
    expect(seen).toHaveLength(0)
  })

  it('上游失败抛出 LlmError 而不是通用码：401 在信封里仍是 unauthorized', async () => {
    const { service } = serviceOf()
    const saved = service.save(connection())
    const id = saved.connections[0]?.id ?? ''
    stubList('denied', 401)

    await expect(service.listRemote({ id })).rejects.toBeInstanceOf(LlmError)
    await expect(service.listRemote({ id })).rejects.toMatchObject({ code: 'unauthorized' })
  })

  it('投影有界：按上限截断并明示 truncated、剔控制字符、按落库长度收口、按插入序去重', async () => {
    const { service } = serviceOf()
    const nul = String.fromCharCode(0)
    const bell = String.fromCharCode(7)
    const long = 'm'.repeat(MODEL_CONNECTION_LIMITS.model + 40)
    const many = Array.from({ length: MODEL_REMOTE_LIST_LIMITS.maxModels + 10 }, (_, index) => ({
      id: `model-${index}`,
    }))
    stubList({
      data: [
        { id: `deep${nul}seek-v4` },
        { id: `qwen${bell}-plus` },
        { id: long },
        { id: `deep${bell}seek-v4` },
        ...many,
      ],
    })

    const result = await service.listRemote({ draft: connection({ model: '' }) })

    expect(result.models[0]).toBe('deepseek-v4')
    expect(result.models[1]).toBe('qwen-plus')
    expect(result.models[2]).toHaveLength(MODEL_CONNECTION_LIMITS.model)
    // 剔完控制字符后与首条同形 → 按插入序去重，不产生第二枚
    expect(result.models.filter((id) => id === 'deepseek-v4')).toHaveLength(1)
    expect(result.truncated).toBe(true)
    expect(result.models).toHaveLength(MODEL_REMOTE_LIST_LIMITS.maxModels)
    expect(JSON.stringify(result)).not.toContain(nul)
    expect(JSON.stringify(result)).not.toContain(bell)
  })

  it('IPC 投影注册新通道并把 event.signal 透到读侧', async () => {
    const store = new ModelConnectionStore(tempDir(), protector())
    const service = new ModelConnectionService({ store, fallback: {} })
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerModelsIpc(((channel, fn) => handlers.set(channel, fn)) as unknown as IpcHandle, {
      models: () => service,
    } as unknown as IpcServices)

    expect(handlers.has(IPC.modelsListRemote)).toBe(true)
    const controller = new AbortController()
    const spy = vi.spyOn(service, 'listRemote').mockResolvedValue({ models: ['a'], truncated: false })

    await handlers.get(IPC.modelsListRemote)?.({ signal: controller.signal }, { id: 'x' })

    expect(spy).toHaveBeenCalledWith({ id: 'x' }, controller.signal)
  })
})

describe('ModelConnectionStore.saveBatch（一次勾选展开为多行）', () => {
  function batch(overrides: Record<string, unknown> = {}) {
    return connection({
      model: 'deepseek-v4-flash',
      models: ['deepseek-v4-pro', 'deepseek-reasoner'],
      ...overrides,
    })
  }

  it('三枚型号落三行、逐枚可会话选择，显式命名时行名带型号后缀', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const created = store.saveBatch(batch())

    expect(created.map((item) => item.model)).toEqual([
      'deepseek-v4-flash',
      'deepseek-v4-pro',
      'deepseek-reasoner',
    ])
    expect(created.map((item) => item.name)).toEqual([
      'DeepSeek · deepseek-v4-flash',
      'DeepSeek · deepseek-v4-pro',
      'DeepSeek · deepseek-reasoner',
    ])
    expect(new Set(created.map((item) => item.id)).size).toBe(3)
    // 首条自动成为全局默认，其余进可选池：逐枚都能被会话选中
    expect(store.snapshot().activeId).toBe(created[0]?.id)
    for (const item of created) store.setSessionModel('session-1', item.id)
    expect(store.sessionModelOf('session-1')).toBe(created[2]?.id)
  })

  it('未填名称时行名就是型号 id，不加后缀', () => {
    const store = new ModelConnectionStore(tempDir(), protector())
    const created = store.saveBatch(batch({ name: '   ' }))
    expect(created.map((item) => item.name)).toEqual([
      'deepseek-v4-flash',
      'deepseek-v4-pro',
      'deepseek-reasoner',
    ])
  })

  it('去重按 (baseUrl, model) 成对判：同地址同型号不产生第二行，同型号换地址仍是两条', () => {
    const store = new ModelConnectionStore(tempDir(), protector())
    // 预置一行与批量首枚同地址同型号：这一枚不该再落第二行
    store.save(connection({ model: 'deepseek-v4-flash' }))
    const created = store.saveBatch(batch())

    expect(created.map((item) => item.model)).toEqual(['deepseek-v4-pro', 'deepseek-reasoner'])
    expect(
      store.snapshot().connections.filter((item) => item.model === 'deepseek-v4-flash'),
    ).toHaveLength(1)

    store.saveBatch({
      name: '同城另一家',
      baseUrl: 'https://other.example.com/v1',
      model: 'deepseek-v4-flash',
    })
    expect(
      store.snapshot().connections.filter((item) => item.model === 'deepseek-v4-flash'),
    ).toHaveLength(2)
  })

  it('带新 Key 覆写同地址兄弟行；留空 Key 沿用兄弟密钥；显式清除一起清空', () => {
    const store = new ModelConnectionStore(tempDir(), protector())
    const first = store.save(connection())

    store.saveBatch(batch({ apiKey: 'sk-rotated' }))
    expect(store.find(first.id)?.apiKey).toBe('sk-rotated')

    // 在已存端点上补一枚新型号：不重填 Key，新行沿用该行密钥，旧行不被抹
    store.saveBatch({
      name: 'DeepSeek',
      baseUrl: connection().baseUrl,
      model: 'deepseek-v4-coder',
    })
    const coder = store.snapshot().connections.find((item) => item.model === 'deepseek-v4-coder')
    expect(coder?.hasKey).toBe(true)
    expect(store.find(coder?.id ?? '')?.apiKey).toBe('sk-rotated')

    store.saveBatch({
      name: 'DeepSeek',
      baseUrl: connection().baseUrl,
      model: 'deepseek-v4-vm',
      clearKey: true,
    })
    expect(store.find(first.id)?.apiKey).toBe('')
    const vm = store.snapshot().connections.find((item) => item.model === 'deepseek-v4-vm')
    expect(store.find(vm?.id ?? '')?.apiKey).toBe('')
  })

  it('额度不足整批不落：行数与档案文件都不动，报错文案给出剩余位', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const room = 2
    for (let i = 0; i < MODEL_CONNECTION_LIMITS.maxConnections - room; i += 1) {
      store.save(connection({ model: `seed-${i}`, name: `seed-${i}` }))
    }
    const before = readFileSync(join(dir, MODEL_CONNECTIONS_FILE), 'utf8')

    expect(() => store.saveBatch(batch())).toThrow(/还能添加 2 条/)
    expect(store.snapshot().connections).toHaveLength(MODEL_CONNECTION_LIMITS.maxConnections - room)
    expect(readFileSync(join(dir, MODEL_CONNECTIONS_FILE), 'utf8')).toBe(before)
  })

  it('已存在的行不占额度：额度按「净新增」判，全重复的一批即使满仓也能落', () => {
    const store = new ModelConnectionStore(tempDir(), protector())
    const models = Array.from({ length: MODEL_CONNECTION_LIMITS.maxConnections }, (_, i) => `seed-${i}`)
    for (const model of models) store.save(connection({ model, name: model }))
    expect(store.snapshot().connections).toHaveLength(MODEL_CONNECTION_LIMITS.maxConnections)

    // 逐字重复的一批：净新增 0 → 不越额度，落 0 行
    const created = store.saveBatch({
      name: 'DeepSeek',
      baseUrl: connection().baseUrl,
      model: models[0] as string,
      models: models.slice(1),
    })
    expect(created).toHaveLength(0)
    expect(store.snapshot().connections).toHaveLength(MODEL_CONNECTION_LIMITS.maxConnections)
  })

  it('批量位含非法条目即拒（空值剔除、超长与非字符串各自成码）', () => {
    const store = new ModelConnectionStore(tempDir(), protector())

    // 空串与纯空白被剔掉，剩下两枚正常落库
    expect(() => store.saveBatch(batch({ models: ['', '   ', 'deepseek-v4-pro'] }))).not.toThrow()
    expect(store.snapshot().connections).toHaveLength(2)

    expect(() => store.saveBatch(batch({ models: ['x'.repeat(MODEL_CONNECTION_LIMITS.model + 1)] }))).toThrow(
      /型号 ID 过长/,
    )
    expect(() => store.saveBatch(batch({ models: 'deepseek-v4-pro' as unknown as string[] }))).toThrow(
      /型号列表不合法/,
    )
    expect(() => store.saveBatch(batch({ models: [42 as unknown as string] }))).toThrow(/型号列表含非法条目/)
    expect(store.snapshot().connections).toHaveLength(2)
  })

  it('展开后的行名超上限时整批不落（校验先于写入）', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const longName = 'n'.repeat(MODEL_CONNECTION_LIMITS.name - 1)

    expect(() => store.saveBatch(batch({ name: longName }))).toThrow(/连接名称过长/)
    expect(store.snapshot().connections).toHaveLength(0)
    expect(existsSync(join(dir, MODEL_CONNECTIONS_FILE))).toBe(false)
  })

  it('批量落盘的档案不含明文密钥，重启后逐行读回同一把 Key', () => {
    const dir = tempDir()
    const store = new ModelConnectionStore(dir, protector())
    const created = store.saveBatch(batch())

    const raw = readFileSync(join(dir, MODEL_CONNECTIONS_FILE), 'utf8')
    expect(raw).not.toContain(SECRET)
    expect(created.every((item) => item.hasKey)).toBe(true)

    const reloaded = new ModelConnectionStore(dir, protector())
    expect(reloaded.snapshot().connections).toHaveLength(3)
    for (const item of reloaded.snapshot().connections) {
      expect(reloaded.find(item.id)?.apiKey).toBe(SECRET)
    }
  })

  it('服务层按批量位分流，单条保存行为与现盘逐字一致', () => {
    const store = new ModelConnectionStore(tempDir(), protector())
    const service = new ModelConnectionService({ store, fallback: {} })

    const single = service.save(connection())
    expect(single.connections).toHaveLength(1)
    expect(single.connections[0]?.name).toBe('DeepSeek')
    expect(isBatchSaveInput(single.connections[0] as never)).toBe(false)

    const state = service.save(batch({ model: 'deepseek-v4-flash', models: ['deepseek-v4-pro'] }))
    expect(state.connections).toHaveLength(3)
    expect(state.connections[2]?.name).toBe('DeepSeek · deepseek-v4-pro')
    // 批量位不回读：公共投影里每行仍是一枚型号
    expect(state.connections.every((item) => !('models' in item))).toBe(true)
  })
})
