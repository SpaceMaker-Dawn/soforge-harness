import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { createAgentHostPlugins } from '@host/main/harness-agent-host'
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
      run(params: { presetId: string; input: Record<string, unknown> }, client: string): unknown
    }
    | undefined
  const effects: Array<() => void> = []
  const audit = { write: vi.fn() }
  const context = {
    harness: { listSkills: vi.fn(async () => []), invoke: vi.fn() },
    llm: { complete: vi.fn() },
    auth: { currentUserId: () => 'user-1' },
    audit,
    models: undefined,
    provide(_name: string, value: typeof executor) {
      executor = value
    },
    on() {},
    effect(fn: () => () => void) {
      effects.push(fn())
    },
  }
  return { context, effects, audit, executor: () => executor! }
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

    const { context, executor } = makeContext()
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [] } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
      presetRoots: { project, custom: join(base, 'custom'), user: join(base, 'user') },
      presetStatePath: statePath,
    })
    plugins['agent-runtime']!.component.apply(context as never)
    plugins['agent-novelist']!.component.apply(context as never)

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
      executor().run({ presetId: 'agent-broken', input: { instruction: '写' } }, 'desktop')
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
})
