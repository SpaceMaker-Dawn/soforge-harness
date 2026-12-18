import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createAgentHostPlugins } from '@host/main/harness-agent-host'
import { createInfrastructurePlugins } from '@host/main/harness-bindings'
import { HarnessAuditStore } from '@host/main/audit-store'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'
import { IPC } from '@soforge/harness-protocol'

/**
 * NX-04 宿主接线：目录化预设包经 `presetRoots`/`presetStatePath` 进入注册表——
 * 只注册已启用且可信的目录包；保留 id 不与内置清单冲突；启动对账日志点名不可用包。
 */

const roots: string[] = []
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-preset-host-'))
  roots.push(dir)
  return dir
}

function writePackage(root: string, dirName: string, frontmatter: string): void {
  const dir = join(root, dirName)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'AGENT.md'), `---\n${frontmatter}\n---\n\n# ${dirName}\n`, 'utf8')
}

function makeContext() {
  let executor:
    | {
      list(): { agents: Array<{ presetId: string; name: string; available: boolean; unavailableReason?: string; longTask?: unknown }> }
    }
    | undefined
  let runs: { submit(params: { presetId: string; input: Record<string, unknown> }, client: string): unknown } | undefined
  const effects: Array<() => void> = []
  const audit = { write: vi.fn() }
  const attached = new Map<string, unknown>()
  const context = {
    harness: { listSkills: vi.fn(async () => []), invoke: vi.fn() },
    llm: { complete: vi.fn() },
    auth: { currentUserId: () => 'user-1' },
    audit,
    models: undefined,
    // 1127（1119 B1）：agent-runtime 经 `ctx.packages.attach` 挂入预设 provider。
    packages: {
      attach(provider: { kind: string }) {
        attached.set(provider.kind, provider)
        return () => attached.delete(provider.kind)
      },
      reconcileAll: () => [],
    },
    // 1127（1119 B2-T1）：两缝按 name 分开记——目录读 runner，提交走调度器（ctx.runs）。
    provide(name: string, value: unknown) {
      if (name === 'runs') runs = value as typeof runs
      else if (name === 'agents') executor = value as typeof executor
    },
    on() {},
    effect(fn: () => () => void) {
      effects.push(fn())
    },
  }
  return { context, effects, audit, attached, executor: () => executor!, runs: () => runs! }
}

describe('NX-04 目录化预设包宿主接线', () => {
  it('启用并可信的目录包进入 agents 目录（携带 longTask）；保留 id 不遮蔽内置；不可用包在启动对账日志点名', () => {
    const base = tempDir()
    const project = join(base, 'presets')
    mkdirSync(project, { recursive: true })
    const fm = (id: string, name: string, maxTurns: number) =>
      [
        'kind: agent',
        `id: ${id}`,
        `name: ${name}`,
        'description: 目录化专项预设',
        'version: 1.0.0',
        'sessionShape: plan',
        'longTask:',
        `  maxTurns: ${maxTurns}`,
        '  unitChars: 1000',
        '  readScope: [outputs/articles]',
        '  progressMode: unit',
      ].join('\n')
    writePackage(project, 'agent-dir', fm('agent-dir', '目录专项', 10))
    // 与内置 id 重名：注册来源过滤，不得遮蔽内置
    writePackage(project, 'agent-novelist', fm('agent-novelist', '目录撞名', 9))
    // 坏包：非法 longTask，只进对账日志不可注册
    writePackage(project, 'agent-broken', fm('agent-broken', '坏包', 0))
    // 合法但未在状态里启用的包：列进 agents 目录，available=false + 预设包未启用
    writePackage(project, 'agent-disabled', fm('agent-disabled', '未启用包', 8))

    const statePath = join(base, 'preset-packages.json')
    writeFileSync(
      statePath,
      JSON.stringify({
        version: 1,
        roots: { project: { enabled: true }, custom: { enabled: false }, user: { enabled: false } },
        packages: {
          'project:agent-dir': { enabled: true },
          'project:agent-novelist': { enabled: true },
          'project:agent-broken': { enabled: true },
        },
      }),
      'utf8',
    )
    const logged: string[] = []
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '))
    })

    const { context, effects, attached, executor, runs } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
      presetRoots: { project, custom: join(base, 'custom'), user: join(base, 'user') },
      presetStatePath: statePath,
    })
    plugins['agent-runtime']!.component.apply(context as never)
    plugins['agent-novelist']!.component.apply(context as never)
    expect(attached.get('agent-preset'), '预设 provider 已 attach 到统一目录包服务').toBeTruthy()
    expect(effects.length, 'attach/unregister 与执行器清理均挂在 ctx.effect').toBeGreaterThanOrEqual(3)

    const agents = executor().list().agents
    expect(agents.map((agent) => agent.presetId)).toEqual([
      'agent-broken',
      'agent-dir',
      'agent-disabled',
      'agent-novelist',
    ])
    const dirPreset = agents.find((agent) => agent.presetId === 'agent-dir')!
    expect(dirPreset.available).toBe(true)
    expect(dirPreset.longTask).toEqual({
      maxTurns: 10,
      unitChars: 1000,
      readScope: ['outputs/articles'],
      progressMode: 'unit',
    })
    // 不可用目录包也进入 agents:list 目录：available=false + unavailableReason，不静默消失
    const broken = agents.find((agent) => agent.presetId === 'agent-broken')!
    expect(broken.available).toBe(false)
    expect(broken.unavailableReason).toMatch(/longTask 声明不合法/)
    const disabled = agents.find((agent) => agent.presetId === 'agent-disabled')!
    expect(disabled.available).toBe(false)
    expect(disabled.unavailableReason).toMatch(/预设包未启用/)
    // 撞名包被过滤，内置 novelist 保留原名
    expect(agents.find((agent) => agent.presetId === 'agent-novelist')?.name).toBe('小说创作智能体')
    expect(logged.some((line) => /\[presets\] root project=.*enabled=true packages=4/.test(line))).toBe(true)
    expect(logged.some((line) => /project:agent-broken unavailable: .*longTask 声明不合法/.test(line))).toBe(true)

    // 运行入口拒绝不可用预设并带原因（不进入队列/会话锁）
    let rejected: unknown
    try {
      runs().submit({ presetId: 'agent-broken', input: { instruction: '写' } }, 'desktop')
    } catch (error) {
      rejected = error
    }
    expect(rejected).toMatchObject({ code: 'plugin_unavailable' })
    expect((rejected as Error).message).toMatch(/智能体不可用：.*longTask 声明不合法/)
  })

  it('agents:list IPC 透出 available:false + unavailableReason；agents:run 在会话锁写入前拒绝不可用预设', () => {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    const selectSessionAgent = vi.fn()
    const run = vi.fn()
    const executor = {
      list: () => ({
        agents: [
          { presetId: 'agent-dir', name: '目录专项', available: true },
          { presetId: 'agent-broken', name: '坏包', available: false, unavailableReason: 'longTask 声明不合法：maxTurns 越界' },
        ],
      }),
      run,
    }
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => handlers.set(channel, fn)) as never,
      {
        db: { selectSessionAgent },
        agents: () => executor,
        authStore: { currentUserId: () => 'user-1' },
      } as never,
    )
    const listed = handlers.get(IPC.agentsList)!({}) as {
      agents: Array<{ presetId: string; available: boolean; unavailableReason?: string }>
    }
    expect(listed.agents).toContainEqual({
      presetId: 'agent-broken',
      name: '坏包',
      available: false,
      unavailableReason: 'longTask 声明不合法：maxTurns 越界',
    })
    const runHandler = handlers.get(IPC.agentsRun)!
    expect(() => runHandler({}, { presetId: 'agent-broken', input: { sessionId: 's-1', instruction: '写' } }))
      .toThrow(/智能体不可用：longTask 声明不合法：maxTurns 越界/)
    expect(selectSessionAgent, '不可用预设不得先写会话锁').not.toHaveBeenCalled()
    expect(run, '不可用预设不得触达执行器运行入口').not.toHaveBeenCalled()
  })
  it('1127 C 档：确认信任经宿主适配器落 presets.trust 行，行内带 `presetId` 归因', () => {
    const { provider, audit, view } = mountTrustPackage()
    provider.confirmTrust('agent-exec', view.hash)
    const rows = trustRows(audit)
    expect(rows, '确认信任须恰好写一行 presets.trust').toHaveLength(1)
    expect(rows[0]).toMatchObject({ client: 'desktop', tool: 'presets.trust', confirmation: 'allowed', presetId: 'agent-exec' })
    expect(typeof rows[0]!.time, '行内须带宿主转写的时间戳').toBe('string')
    // 原 N-3 的四键锁（「扩闭键需另行授权」）已随用户拍板 C 档翻正：`HarnessAuditEntry` 现含
    // 可选 `presetId`，适配器转写五键。键集锁继续留着——自由文本位或多转写键出现即红。
    expect(Object.keys(rows[0]!).sort(), '宿主适配器转写五键（含归因位）').toEqual(['client', 'confirmation', 'presetId', 'time', 'tool'])
  })

  it('1127 C 档：撤销信任同通道写 denied 行，不因确认行在前而静默', () => {
    const { provider, audit, view } = mountTrustPackage()
    provider.confirmTrust('agent-exec', view.hash)
    provider.revokeTrust('agent-exec')
    const rows = trustRows(audit)
    expect(rows, '确认与撤销各写一行').toHaveLength(2)
    // 归因位只在 case 甲断一次：确认与撤销走适配器里**同一条转写语句**，两处都断会让同一注入
    // 出两枚红（评审纪律要求「去掉转写那一行⇒恰 1 红」）；包层对两条行的发射面见
    // `packages/harness-agent/test/preset-fs.test.ts:239`（逐键 `deepEqual`）。
    expect(rows[1]).toMatchObject({ client: 'desktop', tool: 'presets.trust', confirmation: 'denied' })
  })

  /**
   * 1127 C 档 · 落盘腿（`host/src/main/audit-store.ts` 的逐键白名单）：
   * ① 带归因位的条目要真落进 JSONL；② 现网历史行没有该键——缺键既不许报错，也不许被写成空串
   * （否则旧行与新行在同一个键上形状不同，按键存在性判定的消费方会读假值）。
   */
  it('1127 C 档：落盘白名单转写 `presetId`，缺该键的历史行形状不变', () => {
    const dir = tempDir()
    const store = new HarnessAuditStore(dir, () => [])
    store.audit({
      time: '2026-12-18T00:00:00.000Z',
      client: 'desktop',
      tool: 'presets.trust',
      presetId: 'agent-exec',
      confirmation: 'allowed',
    })
    store.audit({
      time: '2026-11-27T00:00:00.000Z',
      client: 'desktop',
      tool: 'presets.trust',
      confirmation: 'denied',
    })
    const lines = readFileSync(join(dir, 'harness-audit.jsonl'), 'utf8')
      .trimEnd()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(lines, '两条审计行都须可解析（缺键旧行不得炸读侧）').toHaveLength(2)
    expect(lines[0]!.presetId, '带归因位时逐键白名单须转写该键').toBe('agent-exec')
    expect(Object.keys(lines[1]!).sort(), '缺键的历史行不得被补成空串键').toEqual(['client', 'confirmation', 'time', 'tool'])
  })

  /**
   * 1127 C 档 · 第三腿（`host/src/main/harness-bindings.ts` 的 `toAppEntry`：`audit-jsonl` 插件把
   * core 条目转成 runtime 条目）。生产写链上的三处逐键转写至此全部列出 `presetId`，真机
   * `harness-audit.jsonl` 行才真能指回具体包。原「残余缺口锁」随该腿落码翻正为正向五键锁；
   * 同例继续钉住缺键形状——该腿按 `=== undefined ? {} : {…}` 条件转写，历史行不得被补成空串键。
   */
  it('1127 C 档：`audit-jsonl` 插件腿转写 `presetId`，缺该键不补空串键', () => {
    const rows: Array<Record<string, unknown>> = []
    const plugins = createInfrastructurePlugins({
      db: {},
      authStore: {},
      license: {},
      auditStore: { audit: (entry) => rows.push(entry as Record<string, unknown>), auditRequired: (entry) => rows.push(entry as Record<string, unknown>) },
      confirm: async () => ({}),
    } as never)
    let service: { write(entry: Record<string, unknown>): void } | undefined
    plugins['audit-jsonl']!.component.apply({
      provide: (_name: string, value: unknown) => {
        service = value as typeof service
      },
    } as never)
    service!.write({
      time: '2026-12-18T00:00:00.000Z',
      client: 'desktop',
      tool: 'presets.trust',
      presetId: 'agent-exec',
      confirmation: 'allowed',
    })
    service!.write({
      time: '2026-11-27T00:00:00.000Z',
      client: 'desktop',
      tool: 'presets.trust',
      confirmation: 'denied',
    })
    expect(rows, 'audit 服务写一条即转写一条').toHaveLength(2)
    expect(Object.keys(rows[0]!).sort(), '该腿须转写 presetId（三腿闭环）').toEqual(['client', 'confirmation', 'presetId', 'time', 'tool'])
    expect(Object.keys(rows[1]!).sort(), '缺该键的历史行不得被补成空串键').toEqual(['client', 'confirmation', 'time', 'tool'])
  })
})


/** 1127 收口 N-3：只取 `presets.trust` 审计行（其余审计面不参与本断言）。 */
function trustRows(audit: { write: ReturnType<typeof vi.fn> }): Array<Record<string, unknown>> {
  return audit.write.mock.calls
    .map((call: unknown[]) => call[0] as Record<string, unknown>)
    .filter((entry) => entry.tool === 'presets.trust')
}

/**
 * 1127 收口 N-3：挂一个含可执行内容的目录预设包，返回 provider／宿主审计替身／包视图。
 * 走真实宿主适配器（`harness-agent-host.ts` 的 `audit` 回调），断的是转写腿而非包层发射腿——
 * 包层已带 presetId 的断言见 `packages/harness-agent/test/preset-fs.test.ts`。
 */
function mountTrustPackage() {
  const base = tempDir()
  const project = join(base, 'presets')
  mkdirSync(project, { recursive: true })
  const dir = join(project, 'agent-exec')
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'AGENT.md'),
    [
      '---',
      'kind: agent',
      'id: agent-exec',
      'name: 可执行预设',
      'description: 含脚本的目录化预设包',
      'version: 1.0.0',
      'sessionShape: plan',
      '---',
      '',
      '# agent-exec',
      '',
    ].join('\n'),
    'utf8',
  )
  writeFileSync(join(dir, 'run.py'), 'print("hi")\n', 'utf8')
  const statePath = join(base, 'preset-packages.json')
  writeFileSync(
    statePath,
    JSON.stringify({
      version: 1,
      roots: { project: { enabled: true }, custom: { enabled: false }, user: { enabled: false } },
      packages: {},
    }),
    'utf8',
  )
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const { context, audit, attached } = makeContext()
  const plugins = createAgentHostPlugins({
    db: { listAgentSettings: () => [] } as never,
    license: { requireAccess: () => ({ userId: 'user-1' }) },
    broadcastStep: vi.fn(),
    presetRoots: { project, custom: join(base, 'custom'), user: join(base, 'user') },
    presetStatePath: statePath,
  })
  plugins['agent-runtime']!.component.apply(context as never)
  const provider = attached.get('agent-preset') as unknown as {
    list(): Array<{ id: string; hash: string; executable: boolean; trusted: boolean }>
    confirmTrust(id: string, hash: string): unknown
    revokeTrust(id: string): unknown
  }
  const view = provider.list().find((entry) => entry.id === 'agent-exec')
  expect(view, '目录包须被扫到').toBeTruthy()
  expect(view!.executable, '含 run.py 的包按可执行内容对待').toBe(true)
  return { provider, audit, view: view! }
}