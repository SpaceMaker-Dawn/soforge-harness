import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

import { createAgentGateway } from '@host/main/harness-agent-host'
import { createWorkspaceReadPort } from '@host/main/workspace-read'
import { WORKSPACE_READ_TOOL_ID } from '@soforge/harness-tool'
import {
  BuiltinSkillSource,
  CustomSkillSource,
  HarnessRuntime,
  HarnessSkillCatalog,
  type WorkspaceReadPort,
} from '@soforge/harness-runtime'

/**
 * Agent Long Task 规范：read_workspace 从网关到宿主端口的整链取证。
 *
 * - 形制层：token 的 `readScope` 原样交到 runtime（缺失时为空集＝不可读）；
 * - 效力层：真管道 + 真端口 + 真临时目录——白名单内可读、越界/空白名单/符号链接/未绑定工作区均拒；
 *   `policy: allow` 不弹确认，`tool/call` 与 `tool/result` 事件仍落账。
 */

const USER = 'user-1'
const SESSION = 'session-read'
const WORKSPACE = 'ws-1'

const roots: string[] = []
const runtimes: HarnessRuntime[] = []

afterEach(async () => {
  for (const runtime of runtimes.splice(0)) await runtime.dispose()
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function tempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-read-'))
  roots.push(dir)
  mkdirSync(join(dir, 'outputs', 'articles'), { recursive: true })
  writeFileSync(join(dir, 'outputs', 'articles', 'ch1.md'), '第一章正文', 'utf8')
  writeFileSync(join(dir, 'secret.md'), '不要读我', 'utf8')
  return dir
}

function portFor(root: string | null, bound = true): WorkspaceReadPort {
  return createWorkspaceReadPort({
    sessionWorkspaceId: (userId, sessionId) =>
      bound && userId === USER && sessionId === SESSION ? WORKSPACE : null,
    workspacePath: (userId, id) => (userId === USER && id === WORKSPACE ? root : null),
  })
}

function liveGateway(options: { port?: WorkspaceReadPort; events?: unknown[] }) {
  const db = { listSkills: () => [], listCustomSkills: () => [] }
  const catalog = new HarnessSkillCatalog({
    currentUserId: () => USER,
    requireAccess: (ownerId: string) => ({ userId: ownerId }),
  })
  catalog.registerSource(new BuiltinSkillSource(db as never))
  catalog.registerSource(new CustomSkillSource(db as never))
  const runtime = new HarnessRuntime({
    catalog,
    comfy: {} as never,
    store: { audit: () => {}, auditRequired: () => {} },
    endpoint: () => 'http://127.0.0.1:8188',
    confirm: async () => 'rejected',
    ...(options.port ? { workspaceRead: options.port } : {}),
    ...(options.events ? { events: (event: unknown) => options.events?.push(event) } : {}),
  })
  runtimes.push(runtime)
  return createAgentGateway(
    runtime,
    {} as never,
    { currentUserId: () => USER } as never,
    { write: () => {} },
    {
      db: { projectSession: () => ({ plan: { known: false } }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
    } as never,
  )
}

const token = (readScope?: readonly string[]) => ({
  signal: new AbortController().signal,
  sessionId: SESSION,
  ...(readScope ? { readScope } : {}),
})

describe('read_workspace 宿主链（Agent Long Task 规范）', () => {
  it('白名单内可读：返回正文、不弹确认，tool/call 与 tool/result 落事件', async () => {
    const events: { kind: string }[] = []
    const gateway = liveGateway({ port: portFor(tempWorkspace()), events })
    const invocation = await gateway.callTool(
      WORKSPACE_READ_TOOL_ID,
      { path: 'outputs/articles/ch1.md' },
      token(['outputs/articles']),
    )
    expect(invocation.runId).toBe('read:outputs/articles/ch1.md')
    await expect(invocation.wait()).resolves.toMatchObject({
      status: 'succeeded',
      content: '第一章正文',
      images: [],
    })
    expect(events.map((event) => event.kind)).toContain('tool/call')
    expect(events.map((event) => event.kind)).toContain('tool/result')
    expect(events.map((event) => event.kind)).not.toContain('tool/approval')
  })

  it('越界与缺省 readScope 在调用边界拒绝（不进入读盘）', async () => {
    const port = portFor(tempWorkspace())
    let reads = 0
    const spyPort: WorkspaceReadPort = {
      read: (...args) => {
        reads += 1
        return port.read(...args)
      },
    }
    const gateway = liveGateway({ port: spyPort })
    await expect(
      gateway.callTool(WORKSPACE_READ_TOOL_ID, { path: 'secret.md' }, token(['outputs/articles'])),
    ).rejects.toThrow(/不在 readScope 白名单/)
    await expect(
      gateway.callTool(WORKSPACE_READ_TOOL_ID, { path: 'outputs/articles/ch1.md' }, token()),
    ).rejects.toThrow(/readScope 为空/)
    expect(reads, '被拒的读取不应触达宿主端口').toBe(0)
  })

  it('未绑定工作区与缺注入都按环境不可用拒绝（不静默放行）', async () => {
    const gateway = liveGateway({ port: portFor(tempWorkspace(), false) })
    await expect(
      gateway.callTool(WORKSPACE_READ_TOOL_ID, { path: 'outputs/articles/ch1.md' }, token(['outputs/articles'])),
    ).rejects.toThrow(/没有绑定工作区|读取工作区文件失败/)
    const noPort = liveGateway({})
    await expect(
      noPort.callTool(WORKSPACE_READ_TOOL_ID, { path: 'outputs/articles/ch1.md' }, token(['outputs/articles'])),
    ).rejects.toThrow(/没有工作区读取面/)
  })

  it('符号链接与真实落点越界拒绝（本机建不成文件级链接时走真 junction 目录臂）', async () => {
    const root = tempWorkspace()
    const port = portFor(root)
    const gateway = liveGateway({ port })
    let path = 'outputs/articles/link.md'
    let rejection = /符号链接/
    try {
      symlinkSync(join(root, 'secret.md'), join(root, 'outputs', 'articles', 'link.md'))
    } catch {
      /**
       * 本机 Windows 未开开发者模式：`symlinkSync` 的 `file`／`dir`／缺省三型实测全 EPERM，
       * 只有目录级 `junction` 能建（`lstatSync().isSymbolicLink()===true`、`realpathSync` 解到根外）。
       * 旧写法在这里 `catch { return }`——本机一条断言都不执行却计 passed。现改成可见分流：
       * 退到真盘面能覆盖的那条轴（宿主端口的 realpath 复核），仍然必拒。
       */
      const outside = tempWorkspace()
      writeFileSync(join(outside, 'leak.md'), '根外正文', 'utf8')
      symlinkSync(outside, join(root, 'outputs', 'articles', 'leakdir'), 'junction')
      path = 'outputs/articles/leakdir/leak.md'
      rejection = /真实落点越出本会话工作区/
    }
    await expect(
      gateway.callTool(WORKSPACE_READ_TOOL_ID, { path }, token(['outputs/articles'])),
    ).rejects.toThrow(rejection)
    // 对照臂：同一 `readScope` 内的真文件仍可读 ⇒ 拒绝来自链接判定，不是把整条读取通道关死
    expect(port.read(USER, { sessionId: SESSION, relPath: 'outputs/articles/ch1.md', readScope: ['outputs/articles'] }).ok).toBe(true)
  })

  it('宿主端口复核真实路径白名单与体积上限', () => {
    const root = tempWorkspace()
    const port = portFor(root)
    expect(port.read(USER, { sessionId: SESSION, relPath: 'outputs/articles/ch1.md', readScope: ['outputs/articles'] }))
      .toEqual({ ok: true, content: '第一章正文', bytes: Buffer.byteLength('第一章正文', 'utf8') })
    expect(port.read(USER, { sessionId: SESSION, relPath: '../secret.md', readScope: ['outputs/articles'] }).ok).toBe(false)
    expect(port.read(USER, { sessionId: SESSION, relPath: 'secret.md', readScope: ['outputs/articles'] }).ok).toBe(false)
  })
})
