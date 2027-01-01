import { afterEach, describe, expect, test } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IPC } from '@soforge/harness-protocol'
import type { AuthSession } from '@soforge/harness-protocol'
import type { ConfirmationRequest } from '@soforge/harness-core'
import { startWebHost, type WebHost } from '@host/web/bootstrap'
import { startWebServer, type WebServer } from '@host/web/main'
import { createWebApprovalController } from '@host/web/tool-approval'
import { AuthStore } from '@host/main/auth-store'
import type { WorkbenchLicenseManager } from '@host/main/workbench-license'

/**
 * 1141 Web 宿主用例（AC-04…AC-08）：
 * 装配、信封、SSE 与工具审批、核心链路可用性、桥接↔通道装配锁。
 */
const here = resolve(fileURLToPath(new URL('.', import.meta.url)))
const projectRoot = resolve(here, '../../..')
const roots: string[] = []
const closers: Array<() => Promise<void>> = []

function tempDir(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `sf-web-${label}-`))
  roots.push(dir)
  return dir
}

function session(userId = 'u1'): AuthSession {
  return {
    token: 'web-test-token',
    refreshToken: 'web-test-refresh',
    expiresAt: 2_000_000_000_000,
    user: {
      id: userId,
      email: `${userId}@example.test`,
      nickname: userId,
      avatarUrl: '',
      role: 'member',
      levelCode: '',
      vipLevel: 'none',
      vipExpireAt: -1,
    },
  }
}

function stubLicense(userId = 'u1'): WorkbenchLicenseManager {
  return { requireAccess: () => ({ userId }) } as unknown as WorkbenchLicenseManager
}

function confirmation(requestId = 'req-1'): ConfirmationRequest {
  return {
    requestId,
    toolId: 'image.t2i',
    client: 'agent',
    skillId: 't2i',
    skillName: '文生图',
    reason: 'policy.ask',
    prompt: 'a cat',
    count: 1,
    ratio: '1:1',
    seed: '1',
    steps: 20,
    cfg: '7',
  }
}

afterEach(async () => {
  while (closers.length) await closers.pop()!().catch(() => null)
  while (roots.length) rmSync(roots.pop()!, { recursive: true, force: true })
})

describe('1141 AC-04／AC-05：Web 宿主装配与信封', () => {
  test('内核进入 running；未登录工作区通道按既有错误拒绝；未知通道返回失败信封', async () => {
    const host = await startWebHost({ dataDir: tempDir('boot'), projectRoot })
    closers.push(() => host.close())
    expect(host.kernelHost.status().state).toBe('running')

    const info = await host.transport.invoke(IPC.appInfo, [], new AbortController().signal)
    expect(info.ok).toBe(true)
    if (info.ok) {
      const data = info.data as { platform: string; name: string; node: string }
      expect(data.platform).toBe('web')
      expect(data.name).toBe('SoForge Harness')
      expect(data.node).toBe(process.versions.node)
    }

    const denied = await host.transport.invoke(IPC.workspaceEnsureDefault, ['u1', '工作区'], new AbortController().signal)
    expect(denied.ok).toBe(false)
    if (!denied.ok) {
      expect(denied.error.code).toBe('desktop_error')
      expect(denied.error.message).toContain('未登录')
    }

    const unknown = await host.transport.invoke('no:such-channel', [], new AbortController().signal)
    expect(unknown.ok).toBe(false)
    if (!unknown.ok) expect(unknown.error.message).toContain('未知通道')
  })

  test('注入已登录会话与许可后，工作区/会话/模型/智能体/技能通道可用（核心链路）', async () => {
    const dataDir = tempDir('core')
    const auth = new AuthStore(dataDir)
    auth.save(session('u1'), false)
    const host = await startWebHost({
      dataDir,
      projectRoot,
      overrides: { authStore: auth, license: stubLicense('u1') },
    })
    closers.push(() => host.close())
    const signal = new AbortController().signal

    const workspace = await host.transport.invoke(IPC.workspaceEnsureDefault, ['u1', '工作区'], signal)
    expect(workspace.ok).toBe(true)
    const listed = await host.transport.invoke(IPC.workspaceList, ['u1', false], signal)
    expect(listed.ok).toBe(true)
    if (listed.ok) expect((listed.data as unknown[]).length).toBeGreaterThan(0)

    const models = await host.transport.invoke(IPC.modelsList, [], signal)
    expect(models.ok).toBe(true)

    const agents = await host.transport.invoke(IPC.agentsList, [], signal)
    expect(agents.ok).toBe(true)
    if (agents.ok) {
      const presets = (agents.data as { agents?: unknown[] }).agents ?? []
      expect(presets.length).toBeGreaterThan(0)
    }

    const skills = await host.transport.invoke(IPC.skillList, ['u1'], signal)
    expect(skills.ok).toBe(true)
  })
})

describe('1141 AC-06：Web 工具审批桥与 SSE', () => {
  test('审批事件经 SSE 推出，tool:approval-decide 结算等待表；未知请求返回 false', async () => {
    const dataDir = tempDir('sse')
    const auth = new AuthStore(dataDir)
    auth.save(session('u1'), false)
    const instance: WebServer = await startWebServer({
      dataDir,
      projectRoot,
      port: 0,
      host: '127.0.0.1',
      overrides: { authStore: auth, license: stubLicense('u1') },
    })
    closers.push(() => instance.close())
    const base = instance.url

    // HTTP 信封与 Content-Type 约束
    const info = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: IPC.appInfo, args: [] }),
    })
    const envelope = (await info.json()) as { ok: boolean; data?: { platform: string } }
    expect(envelope.ok).toBe(true)
    expect(envelope.data?.platform).toBe('web')

    const plain = await fetch(`${base}/api/rpc`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })
    expect(plain.status).toBe(415)

    const configResponse = await fetch(`${base}/api/config`)
    const config = (await configResponse.json()) as { backend?: unknown }
    expect(config.backend).toBeTruthy()

    // SSE：订阅事件流 → 发起审批 → 读帧 → 回传决策
    const stream = await fetch(`${base}/api/events`)
    expect(stream.status).toBe(200)
    const reader = stream.body!.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    const readFrame = async (): Promise<{ channel: string; payload: unknown }> => {
      for (;;) {
        const index = buffer.indexOf('\n\n')
        if (index >= 0) {
          const frame = buffer.slice(0, index)
          buffer = buffer.slice(index + 2)
          const dataLine = frame.split('\n').find((line) => line.startsWith('data: '))
          if (dataLine) return JSON.parse(dataLine.slice(6)) as { channel: string; payload: unknown }
          continue
        }
        const chunk = await reader.read()
        if (chunk.done) throw new Error('SSE 流已结束')
        buffer += decoder.decode(chunk.value, { stream: true })
      }
    }
    // 先等连接帧被消费（`: connected` 是注释帧，无 data 行）
    const pending = instance.host.approval.request(confirmation('req-http'))
    const event = await readFrame()
    expect(event.channel).toBe(IPC.toolApprovalEvent)
    expect((event.payload as { requestId: string }).requestId).toBe('req-http')

    const decide = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: IPC.toolApprovalDecide, args: ['req-http', 'allow-once'] }),
    })
    const decided = (await decide.json()) as { ok: boolean; data?: boolean }
    expect(decided).toMatchObject({ ok: true, data: true })
    await expect(pending).resolves.toBe('allowed-once')

    const again = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: IPC.toolApprovalDecide, args: ['req-http', 'reject'] }),
    })
    expect(await again.json()).toMatchObject({ ok: true, data: false })
    await reader.cancel().catch(() => null)
  })

  test('审批等待到点按 unavailable + timeout 结算', async () => {
    const emitted: string[] = []
    const controller = createWebApprovalController({
      emit: (channel) => emitted.push(channel),
      timeoutMs: 10,
    })
    const reply = await controller.request(confirmation('req-timeout'))
    expect(reply).toEqual({ outcome: 'unavailable', reason: 'timeout' })
    expect(emitted).toEqual([IPC.toolApprovalEvent])
    expect(controller.pendingCount()).toBe(0)
  })
})

describe('1141 AC-07：桥接 ↔ 通道装配锁', () => {
  test('浏览器桥接里每个 rpc(IPC.*) 通道都在 Web 宿主注册，事件订阅名都在协议事件常量内', async () => {
    const host = await startWebHost({ dataDir: tempDir('lock'), projectRoot })
    closers.push(() => host.close())
    const source = readFileSync(resolve(projectRoot, 'apps/web/src/web-bridge.ts'), 'utf8')
    const rpcChannels = [...source.matchAll(/rpc\(IPC\.([A-Za-z0-9_]+)/g)].map((match) => match[1]!)
    expect(rpcChannels.length).toBeGreaterThan(40)
    const missing = rpcChannels.filter((name) => {
      const channel = (IPC as Record<string, string>)[name]
      return !channel || !host.transport.has(channel)
    })
    expect(missing).toEqual([])
    const events = [...source.matchAll(/subscribe\(IPC\.([A-Za-z0-9_]+)/g)].map((match) => match[1]!)
    expect(events.length).toBeGreaterThanOrEqual(7)
    for (const name of events) expect(typeof (IPC as Record<string, string>)[name]).toBe('string')
  })
})
