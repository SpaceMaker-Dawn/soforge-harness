import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BuiltinSkillSource,
  CustomSkillSource,
  HarnessRuntime,
  HarnessSkillCatalog,
  type HarnessAuditEntry,
  type HarnessComfyGateway,
  type HarnessRunSnapshot,
  type HarnessRuntimeContext,
  type ToolApprovalReply,
  type ToolPolicyPort,
  type WorkspaceArticlePort,
} from '@soforge/harness-runtime'
import { HarnessToolError } from '@soforge/harness-runtime'
import type { HarnessPackagesService } from '@soforge/harness-skill'

/**
 * 1135（AC-04 运行时审计原因）：审批失败/超时与 `send` 会话放行降级在运行时
 * 三条路径（`invoke` / `loadSkill` / `writeWorkspaceArticle`）写入的审计行必须带
 * `reason`（timeout / session-grant-downgraded），普通放行/拒绝则不带 `reason` 键。
 */
class FakeComfy implements HarnessComfyGateway {
  queueCalls = 0
  configure(endpoint: string): string {
    return endpoint
  }
  async probe(): Promise<{ online: boolean; latencyMs: number }> {
    return { online: true, latencyMs: 1 }
  }
  async upload(_endpoint: string, filename: string, mimeType: string, bytes: ArrayBuffer) {
    return { filename: filename || 'uploaded.png', subfolder: '', type: 'input' }
  }
  async connect(): Promise<void> {}
  async queue(): Promise<{ promptId: string; number: number }> {
    this.queueCalls += 1
    return { promptId: 'prompt-1', number: 1 }
  }
  disconnect(): void {}
  async stop() {
    return { interrupted: true, removed: true }
  }
  async history(): Promise<unknown> {
    return {
      'prompt-1': {
        outputs: { '461': { images: [{ filename: 'result.png', subfolder: '', type: 'output' }] } },
      },
    }
  }
  async readImage(): Promise<ArrayBuffer> {
    return new Uint8Array([137, 80, 78, 71]).buffer
  }
  onEvent(): () => void {
    return () => undefined
  }
}

const runtimes: HarnessRuntime[] = []

const LOADED_SKILL = {
  id: 'demo',
  name: 'Demo',
  source: 'custom' as const,
  path: '/tmp/demo',
  hash: 'h1',
  content: 'body',
}

function setup(options: {
  confirm?: () => Promise<ToolApprovalReply>
  policy?: ToolPolicyPort
  packages?: HarnessPackagesService
  workspaceArticles?: WorkspaceArticlePort
} = {}) {
  const comfy = new FakeComfy()
  const audit: HarnessAuditEntry[] = []
  const catalog = new HarnessSkillCatalog({
    currentUserId: () => 'user-1',
    requireAccess: (ownerId) => ({ userId: ownerId }),
  })
  const emptyDb = { listSkills: () => [], listCustomSkills: () => [] }
  catalog.registerSource(new BuiltinSkillSource(emptyDb))
  catalog.registerSource(new CustomSkillSource(emptyDb))
  const packages = options.packages
    ?? ({ loadSkill: () => LOADED_SKILL } as unknown as HarnessPackagesService)
  const runtime = new HarnessRuntime({
    catalog,
    comfy,
    store: {
      audit: (entry) => audit.push(entry),
      auditRequired: (entry) => audit.push(entry),
    },
    endpoint: () => 'http://127.0.0.1:8188',
    confirm: options.confirm ?? (async () => 'allowed-once'),
    packages,
    ...(options.policy ? { policy: options.policy } : {}),
    ...(options.workspaceArticles ? { workspaceArticles: options.workspaceArticles } : {}),
  })
  runtimes.push(runtime)
  return { runtime, comfy, audit }
}

function context(extra: Partial<HarnessRuntimeContext> = {}): HarnessRuntimeContext {
  return { client: 'test-harness', signal: new AbortController().signal, ...extra }
}

function approvalRow(
  audit: HarnessAuditEntry[],
  tool: string,
): HarnessAuditEntry {
  const row = audit.find((entry) => entry.kind === 'approval' && entry.tool === tool)
  if (!row) throw new Error(`missing approval audit row for ${tool}`)
  return row
}

function captureError(error: unknown): HarnessToolError {
  if (!(error instanceof HarnessToolError)) throw error
  return error
}

async function waitForStatus(
  runtime: HarnessRuntime,
  runId: string,
  status: HarnessRunSnapshot['status'],
): Promise<HarnessRunSnapshot> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const snapshot = await runtime.getRun(runId, context())
    if (snapshot.status === status) return snapshot
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`Run did not reach ${status}`)
}

const TIMEOUT_CONFIRM = async (): Promise<ToolApprovalReply> => ({
  outcome: 'unavailable',
  reason: 'timeout',
})
const SEND_POLICY: ToolPolicyPort = {
  evaluate: () => ({ decision: 'ask', policyRef: 'risk.send', riskTier: 'send' }),
}

afterEach(async () => {
  for (const runtime of runtimes.splice(0)) await runtime.dispose()
})

describe('1135 运行时审批审计 reason 归因（AC-04）', () => {
  it('结构化 timeout：invoke / loadSkill / writeWorkspaceArticle 的 denied 审计行带 decision=unavailable 与 reason=timeout', async () => {
    const stage = vi.fn()
    const commit = vi.fn()
    const { runtime, audit, comfy } = setup({
      confirm: TIMEOUT_CONFIRM,
      workspaceArticles: { stage, commit } as never,
    })

    // invoke
    const invokeError = await runtime.invoke(
      { skillId: 't2i', prompt: 'timeout hero' },
      context({ sessionId: 'sess-timeout-invoke' }),
    ).catch(captureError)
    expect(invokeError.code).toBe('TOOL_APPROVAL_UNAVAILABLE')
    expect(invokeError.approvalDecision).toBe('unavailable')
    expect(invokeError.approvalReason).toBe('timeout')
    const invokeRow = approvalRow(audit, 'skills.invoke')
    expect(invokeRow).toMatchObject({
      tool: 'skills.invoke',
      skillId: 't2i',
      confirmation: 'denied',
      kind: 'approval',
      policyRef: 'policy.declared.ask',
      decision: 'unavailable',
      reason: 'timeout',
      sessionId: 'sess-timeout-invoke',
      toolCallId: invokeError.toolCallId,
    })
    expect(comfy.queueCalls).toBe(0)

    // loadSkill（声明 allow → 用 policyOverride ask 进入审批）
    const loadError = await runtime.loadSkill(
      { name: 'demo' },
      context({ sessionId: 'sess-timeout-load', policyOverride: 'ask' }),
    ).catch(captureError)
    expect(loadError.code).toBe('TOOL_APPROVAL_UNAVAILABLE')
    expect(loadError.approvalDecision).toBe('unavailable')
    expect(loadError.approvalReason).toBe('timeout')
    const loadRow = approvalRow(audit, 'skills.load')
    expect(loadRow).toMatchObject({
      tool: 'skills.load',
      skillId: 'demo',
      confirmation: 'denied',
      kind: 'approval',
      decision: 'unavailable',
      reason: 'timeout',
      sessionId: 'sess-timeout-load',
      toolCallId: loadError.toolCallId,
    })

    // writeWorkspaceArticle
    const writeError = await runtime.writeWorkspaceArticle(
      { path: 'outputs/articles/ch1.md', content: '正文' },
      context({ sessionId: 'sess-timeout-write' }),
    ).catch(captureError)
    expect(writeError.code).toBe('TOOL_APPROVAL_UNAVAILABLE')
    expect(writeError.approvalDecision).toBe('unavailable')
    expect(writeError.approvalReason).toBe('timeout')
    const writeRow = approvalRow(audit, 'workspace.write')
    expect(writeRow).toMatchObject({
      tool: 'workspace.write',
      confirmation: 'denied',
      errorCode: 'TOOL_APPROVAL_UNAVAILABLE',
      kind: 'approval',
      policyRef: 'policy.declared.ask',
      decision: 'unavailable',
      reason: 'timeout',
      sessionId: 'sess-timeout-write',
      toolCallId: writeError.toolCallId,
    })
    expect(stage).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalled()
  })

  it('send 会话放行被降级：三条路径的 allowed 审计行带 decision=allowed-once 与 reason=session-grant-downgraded', async () => {
    const stage = vi.fn(() => ({ ok: true as const, target: { relPath: 'outputs/articles/ch1.md' } }))
    const commit = vi.fn(() => ({ ok: true as const }))
    const { runtime, audit, comfy } = setup({
      confirm: async () => 'allowed-session',
      policy: SEND_POLICY,
      workspaceArticles: { stage, commit } as never,
    })

    // invoke
    const queued = await runtime.invoke(
      { skillId: 't2i', prompt: 'downgrade hero' },
      context({ sessionId: 'sess-downgrade-invoke' }),
    )
    await waitForStatus(runtime, queued.runId, 'succeeded')
    const invokeRow = approvalRow(audit, 'skills.invoke')
    expect(invokeRow).toMatchObject({
      tool: 'skills.invoke',
      skillId: 't2i',
      confirmation: 'allowed',
      kind: 'approval',
      policyRef: 'risk.send',
      decision: 'allowed-once',
      reason: 'session-grant-downgraded',
      sessionId: 'sess-downgrade-invoke',
    })
    expect(typeof invokeRow.toolCallId).toBe('string')
    expect(comfy.queueCalls).toBe(1)

    // loadSkill
    const loaded = await runtime.loadSkill(
      { name: 'demo' },
      context({ sessionId: 'sess-downgrade-load' }),
    )
    expect(loaded).toEqual(LOADED_SKILL)
    const loadRow = approvalRow(audit, 'skills.load')
    expect(loadRow).toMatchObject({
      tool: 'skills.load',
      skillId: 'demo',
      confirmation: 'allowed',
      kind: 'approval',
      policyRef: 'risk.send',
      decision: 'allowed-once',
      reason: 'session-grant-downgraded',
      sessionId: 'sess-downgrade-load',
    })

    // writeWorkspaceArticle
    const written = await runtime.writeWorkspaceArticle(
      { path: 'outputs/articles/ch1.md', content: '正文' },
      context({ sessionId: 'sess-downgrade-write' }),
    )
    expect(written).toEqual({
      relPath: 'outputs/articles/ch1.md',
      bytes: Buffer.byteLength('正文', 'utf8'),
    })
    const writeRow = approvalRow(audit, 'workspace.write')
    expect(writeRow).toMatchObject({
      tool: 'workspace.write',
      confirmation: 'allowed',
      kind: 'approval',
      policyRef: 'risk.send',
      decision: 'allowed-once',
      reason: 'session-grant-downgraded',
      sessionId: 'sess-downgrade-write',
    })
    expect(stage).toHaveBeenCalledTimes(1)
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it('普通放行与普通拒绝不携带 reason 键（无超时/无降级）', async () => {
    const allowed = setup({ confirm: async () => 'allowed-once' })
    const queued = await allowed.runtime.invoke(
      { skillId: 't2i', prompt: 'normal hero' },
      context({ sessionId: 'sess-normal-allow' }),
    )
    await waitForStatus(allowed.runtime, queued.runId, 'succeeded')
    const allowedRow = approvalRow(allowed.audit, 'skills.invoke')
    expect(allowedRow).toMatchObject({
      tool: 'skills.invoke',
      skillId: 't2i',
      confirmation: 'allowed',
      kind: 'approval',
      policyRef: 'policy.declared.ask',
      decision: 'allowed-once',
      sessionId: 'sess-normal-allow',
    })
    expect('reason' in allowedRow).toBe(false)

    const rejected = setup({ confirm: async () => 'rejected' })
    const rejectError = await rejected.runtime.invoke(
      { skillId: 't2i', prompt: 'normal reject' },
      context({ sessionId: 'sess-normal-reject' }),
    ).catch(captureError)
    expect(rejectError.code).toBe('TOOL_APPROVAL_REJECTED')
    expect(rejectError.approvalDecision).toBe('rejected')
    expect(rejectError.approvalReason).toBeUndefined()
    const rejectedRow = approvalRow(rejected.audit, 'skills.invoke')
    expect(rejectedRow).toMatchObject({
      tool: 'skills.invoke',
      skillId: 't2i',
      confirmation: 'denied',
      kind: 'approval',
      policyRef: 'policy.declared.ask',
      decision: 'rejected',
      sessionId: 'sess-normal-reject',
      toolCallId: rejectError.toolCallId,
    })
    expect('reason' in rejectedRow).toBe(false)
    expect(rejected.comfy.queueCalls).toBe(0)
  })
})
