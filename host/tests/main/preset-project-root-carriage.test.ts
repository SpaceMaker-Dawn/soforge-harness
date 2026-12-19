import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { scanPresetRoot } from '@soforge/harness-agent'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { IPC } from '@soforge/harness-protocol'
import { createAgentHostPlugins } from '@host/main/harness-agent-host'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'

/**
 * 1131 R-07：用户自供预设包的项目级装载根两态落地。
 *
 * 读侧三元式（`host/src/main/index.ts` 的 `presetRoots.project`）在 1117 之后就一直指着
 * `resources/presets`／`process.resourcesPath/presets`，但两态都没有真目录、打包清单也不搬这一项
 * ——装载器静默扫空，规范 §9 的「用户不改内核即可新增预设」在装机态只能落 `userData`。
 * 本件按现盘实物钉三件事：两态根都真实存在且随包映射在场、随包的投放说明件不被误判成预设、
 * 空根/缺根都不报错且 `agents:list` 只给内置。装机态（`app.asar`／安装目录）本机跑不到，
 * 归口 `docs/VERSION-NEXT-BACKLOG.md`，不以本件的 dev 读数冒充。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const DEV_PROJECT_ROOT = join(ROOT, 'apps/desktop/resources/presets')
const BUILDER_YML = join(ROOT, 'apps/desktop/electron-builder.yml')
const MAIN_INDEX = join(ROOT, 'host/src/main/index.ts')
const BUILTIN_IDS = AGENT_PRESET_MANIFEST.map((entry) => entry.preset.descriptor.presetId)

const temps: string[] = []
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true })
  vi.restoreAllMocks()
})

function tempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-1131-preset-root-'))
  temps.push(dir)
  return dir
}

/** 随包投放说明件与技能腿同形制：根级只放说明，不放任何伪造预设。 */
function readSource(path: string): string {
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
}

describe('1131 R-07 预设装载根两态落地', () => {
  it('dev 态项目根在盘上真实存在，且打包映射与读侧三元式同批在场', () => {
    expect(statSync(DEV_PROJECT_ROOT, { throwIfNoEntry: false })?.isDirectory(), 'dev 态装载根目录').toBe(true)
    const yml = readSource(BUILDER_YML)
    // `extraResources` 的 from→to 逐字锁：映射漏写或改错目标名即红（读侧取 `resourcesPath/presets`）
    expect(/extraResources:[\s\S]*?\n {2}- from: resources\/presets\n {4}to: presets\n/.test(yml), '打包态 presets 映射').toBe(true)
    // 读侧三元式仍在同一处（本批不改行为，只补目录与映射）
    expect(readSource(MAIN_INDEX)).toContain(
      "project: app.isPackaged ? join(process.resourcesPath, 'presets') : resourcePath('presets')",
    )
  })

  it('随包根只有投放说明时扫出 0 包，说明件不被误判成预设', () => {
    expect(readdirSync(DEV_PROJECT_ROOT).length, '装载根不得是空壳（须带投放说明）').toBeGreaterThan(0)
    const records = scanPresetRoot('project', DEV_PROJECT_ROOT)
    expect(records.map((record) => record.id), '说明件不得进预设清单').toEqual([])
  })

  it('空根／缺根都不报错：agents:list 仍只给内置，对账日志点名 packages=0', () => {
    const base = tempRoot()
    const logged: string[] = []
    vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '))
    })
    const provided = new Map<string, unknown>()
    const context = {
      harness: { listSkills: vi.fn(async () => []), invoke: vi.fn() },
      llm: { complete: vi.fn(), model: 'test-model' },
      auth: { currentUserId: () => 'user-1' },
      audit: { write: vi.fn() },
      models: undefined,
      packages: { attach: () => () => {}, reconcileAll: () => [] },
      provide: (name: string, value: unknown) => provided.set(name, value),
      on: () => {},
      effect: () => {},
    }
    const plugins = createAgentHostPlugins({
      db: { listAgentSettings: () => [], interruptActiveAgentRuns: () => 0 } as never,
      license: { requireAccess: () => ({ userId: 'user-1' }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
      presetRoots: {
        project: DEV_PROJECT_ROOT,
        custom: join(base, 'never-created-custom'),
        user: join(base, 'never-created-user'),
      },
      presetStatePath: join(base, 'preset-packages.json'),
    })
    expect(() => plugins['agent-runtime']!.component.apply(context as never)).not.toThrow()
    for (const { pluginId } of AGENT_PRESET_MANIFEST) plugins[pluginId]!.component.apply(context as never)
    const executor = provided.get('agents') as {
      list(): { agents: Array<{ presetId: string; available: boolean }> }
    }
    const agents = executor.list().agents
    expect(agents.map((agent) => agent.presetId)).toEqual(BUILTIN_IDS)
    expect(agents.every((agent) => agent.available), '内置预设不受装载根存在性影响').toBe(true)

    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => handlers.set(channel, fn)) as never,
      {
        db: { selectSessionAgent: vi.fn() },
        agents: () => executor,
        authStore: { currentUserId: () => 'user-1' },
      } as never,
    )
    const listed = handlers.get(IPC.agentsList)!({}) as { agents: Array<{ presetId: string }> }
    expect(existsSync(join(base, 'never-created-custom')), '缺根用例前提').toBe(false)
    expect(listed.agents.map((agent) => agent.presetId), '缺根不得让 agents:list 报错').toEqual(BUILTIN_IDS)

    const projectLine = logged.find((line) => /\[presets\] root project=/.test(line)) ?? ''
    expect(projectLine).toContain(`project=${DEV_PROJECT_ROOT}`)
    expect(projectLine).toContain('packages=0')
    expect(logged.some((line) => /root custom=.*packages=0/.test(line)), '缺根按空列表点卷').toBe(true)
  })

  it('窄判据只退 readme 一族：非说明件的坏 md 仍逐枚点名', () => {
    const root = tempRoot()
    writeFileSync(join(root, 'README.md'), '# 投放说明\n\n把预设包放这里。\n', 'utf8')
    writeFileSync(join(root, 'readme.md'), '# 小写形制同样退场\n', 'utf8')
    writeFileSync(join(root, 'NOTES.md'), '随手写的笔记（无 frontmatter）\n', 'utf8')
    mkdirSync(join(root, 'agent-broken'), { recursive: true })
    writeFileSync(join(root, 'agent-broken', 'AGENT.md'), '---\nkind: agent\nid: agent-broken\n---\n', 'utf8')
    const records = scanPresetRoot('project', root)
    expect(records.map((record) => record.id).sort()).toEqual(['NOTES', 'agent-broken'])
    const notes = records.find((record) => record.id === 'NOTES')!
    expect(notes.error, '坏 md 不得被静默吞掉').toMatch(/缺少 frontmatter/)
    expect(records.some((record) => /readme/i.test(record.id)), 'readme 一族不得成包').toBe(false)
  })
})
