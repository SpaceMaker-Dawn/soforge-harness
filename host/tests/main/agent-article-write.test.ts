import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
}))

import { createAgentGateway } from '@host/main/harness-agent-host'
import { createWorkspaceArticlePort } from '@host/main/workspace-article'
import { ARTICLE_OUTPUT_DIR, MAX_ARTICLE_CONTENT_CHARS, WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import {
  BuiltinSkillSource,
  CustomSkillSource,
  HarnessRuntime,
  HarnessSkillCatalog,
  type HarnessAuditEntry,
  type HarnessConfirmationRequest,
  type ToolApprovalOutcome,
  type ToolPipelineEvent,
  type WorkspaceArticlePort,
} from '@soforge/harness-runtime'

/**
 * 1114 I-09：章节写盘在**应用链**上的挂载点与效力。
 *
 * 与 `agent-load-skill-tier.test.ts` 同一分层，因为要防的是同一类缺陷（「写了但没挂上」）：
 * - **形制层（假 runtime）**：网关确实把 `token` 的会话/档位两枚并进 `writeWorkspaceArticle` 的
 *   context，并且**过 `planReadOnly()`**——这是与装载支相反的一档裁定：写盘是副作用，
 *   规划态与待评审相位必须压成只读拒绝（`planReadOnly` ⇒ `plan.read-only`，R-07 压过任何档位），不靠提示词自觉。
 * - **效力层（真 runtime + 真管道 + 假应答面 + 真端口/真临时目录）**：放行才落文件、
 *   拒绝不留文件只留 `denied` 审计、规划态连确认都不弹、非法入参在管道之前即拒（连 `tool/call`
 *   都不发）、缺注入按环境不可用拒、放行审计落不进账就不写文件。
 * - 效力层入口是 `gateway.callTool(WORKSPACE_WRITE_TOOL_ID, …)`，不是运行时直调，
 *   所以整组同时充当装配锁（撤掉 `callTool` 的 `write_article` 分支即转红）。
 */

const USER = 'user-1'
const SESSION = 'session-article'
const WORKSPACE = 'ws-1'

const runtimes: HarnessRuntime[] = []
const roots: string[] = []
afterEach(async () => {
  for (const runtime of runtimes.splice(0)) await runtime.dispose()
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function tempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-article-gw-'))
  roots.push(dir)
  return dir
}

const token = (extra: Record<string, unknown> = {}) => ({ signal: new AbortController().signal, ...extra })

const gatewayDeps = (planPhase: 'normal' | 'planning' | 'review') => ({
  db: {
    projectSession: () => ({
      plan: planPhase === 'normal'
        ? { known: false }
        : { known: true, planning: planPhase === 'planning', review: planPhase === 'review' ? 'pending' : 'none' },
    }),
  },
  broadcastStep: vi.fn(),
  broadcastToken: vi.fn(),
}) as never

/** 章题带全角冒号：一路到磁盘都该被折成连字符（Windows 不允许 `：` 入文件名） */
const articleArgs = { path: '第1章：初见', content: '夜色压下来，灯还亮着。' }

/** 真端口 + 调用计数：越界与非法臂要断「`stage` 从未被调」，即磁盘上不出现任何试探痕迹 */
function spyPort(root: string | null, bound = true) {
  const inner = createWorkspaceArticlePort({
    sessionWorkspaceId: (userId: string, sessionId: string) =>
      (bound && userId === USER && sessionId === SESSION ? WORKSPACE : null),
    workspacePath: (userId: string, id: string) => (userId === USER && id === WORKSPACE ? root : null),
  })
  const calls: string[] = []
  const port: WorkspaceArticlePort = {
    stage: (userId, args) => {
      calls.push(`stage:${args.relPath}`)
      return inner.stage(userId, args)
    },
    commit: (userId, args) => {
      calls.push(`commit:${args.target.relPath}`)
      return inner.commit(userId, args)
    },
  }
  return { calls, port }
}

function liveGateway(options: {
  confirm: (request: never) => Promise<ToolApprovalOutcome>
  audit: HarnessAuditEntry[]
  events?: ToolPipelineEvent[]
  articles?: WorkspaceArticlePort
  planPhase?: 'normal' | 'planning' | 'review'
  auditRequiredFails?: boolean
}) {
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
    store: {
      audit: (entry: HarnessAuditEntry) => options.audit.push(entry),
      auditRequired: (entry: HarnessAuditEntry) => {
        if (options.auditRequiredFails) throw new Error('audit ledger unavailable')
        options.audit.push(entry)
      },
    },
    endpoint: () => 'http://127.0.0.1:8188',
    confirm: options.confirm,
    ...(options.articles ? { workspaceArticles: options.articles } : {}),
    ...(options.events ? { events: (event: ToolPipelineEvent) => options.events?.push(event) } : {}),
  })
  runtimes.push(runtime)
  return createAgentGateway(
    runtime,
    {} as never,
    { currentUserId: () => USER } as never,
    { write: (entry: HarnessAuditEntry) => options.audit.push(entry) },
    gatewayDeps(options.planPhase ?? 'normal'),
  )
}

/** 假 runtime：只捕获 `writeWorkspaceArticle` 收到的 context，不参与判定 */
function captureGateway(planPhase: 'normal' | 'planning' | 'review' = 'normal') {
  const seen: Record<string, unknown>[] = []
  const runtime = {
    writeWorkspaceArticle: async (_args: unknown, context: Record<string, unknown>) => {
      seen.push(context)
      return { relPath: `${ARTICLE_OUTPUT_DIR}/第1章.md`, bytes: 12 }
    },
  } as never
  const gateway = createAgentGateway(
    runtime,
    {} as never,
    { currentUserId: () => USER } as never,
    { write: () => {} },
    gatewayDeps(planPhase),
  )
  return { seen, gateway }
}

const kinds = (events: ToolPipelineEvent[]): string[] => events.map((event) => event.kind)
const writeRows = (audit: HarnessAuditEntry[]): HarnessAuditEntry[] =>
  audit.filter((entry) => entry.tool === 'workspace.write')

describe('章节写盘的挂载点形制：网关过 planReadOnly 把会话与档位并进 context（1114 I-09）', () => {
  it('注入 ask ⇒ writeWorkspaceArticle 收到 policyOverride:ask，policyReason 同行带过', async () => {
    const { seen, gateway } = captureGateway()
    await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, {
      ...token({ sessionId: SESSION }),
      policyOverride: 'ask',
      policyReason: 'tier:ask-every-time',
    })
    expect(seen[0]).toMatchObject({
      client: 'agent',
      sessionId: SESSION,
      policyOverride: 'ask',
      policyReason: 'tier:ask-every-time',
    })
  })

  it('规划态压档：注入 allow 仍被 planReadOnly 压成拒绝，且原因不再是档位串', async () => {
    const { seen, gateway } = captureGateway('planning')
    await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, {
      ...token({ sessionId: SESSION }),
      policyOverride: 'allow',
      policyReason: 'tier:full-access',
    })
    expect(seen[0]?.planReadOnly).toBe(true)
    expect(seen[0]?.policyReason, '档位串不得活到规划态拒绝理由上').not.toBe('tier:full-access')
    expect(String(seen[0]?.policyReason)).toContain('规划态只读')
  })

  it('待评审相位同样只读拒绝（与图像工具同一判定，不按工具类型分叉）', async () => {
    const { seen, gateway } = captureGateway('review')
    await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION }))
    expect(seen[0]?.planReadOnly).toBe(true)
  })

  it('缺省 ⇒ 档位两枚键都不存在（零注入，与接线前逐字同形）', async () => {
    const { seen, gateway } = captureGateway()
    await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION }))
    const carried = Object.keys(seen[0] ?? {}).filter((key) => key.startsWith('policy'))
    expect(carried).toEqual([])
    expect(seen[0]?.client).toBe('agent')
    expect(seen[0]?.sessionId).toBe(SESSION)
  })

  it('返回形制：runId 带落点、wait 给可读落点与字节数（无图片）', async () => {
    const { gateway } = captureGateway()
    const invocation = await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION }))
    expect(invocation.runId).toBe(`article:${ARTICLE_OUTPUT_DIR}/第1章.md`)
    const outcome = await invocation.wait()
    expect(outcome).toMatchObject({ status: 'succeeded', images: [] })
    expect(outcome.content).toContain(`${ARTICLE_OUTPUT_DIR}/第1章.md`)
    expect(outcome.content).toContain('12 字节')
  })

  it('无会话上下文时不把空 sessionId 伪装成有效值（写盘支需要会话定位工作区）', async () => {
    const { seen, gateway } = captureGateway()
    await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token())
    expect(Object.keys(seen[0] ?? {})).not.toContain('sessionId')
  })
})

describe('章节写盘的效力：真管道下放行才落文件，拒绝与规划态都不碰磁盘', () => {
  it('allowed-once ⇒ 文件在场、确认载荷交出最终落点、放行审计与 tool/result 各一枚', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const events: ToolPipelineEvent[] = []
    const confirm = vi.fn(async () => 'allowed-once' as ToolApprovalOutcome)
    const { calls, port } = spyPort(root)
    const gateway = liveGateway({ confirm, audit, events, articles: port })

    const invocation = await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION }))
    const outcome = await invocation.wait()

    const relPath = `${ARTICLE_OUTPUT_DIR}/第1章-初见.md`
    expect(outcome.status).toBe('succeeded')
    expect(readFileSync(join(resolve(root), ...relPath.split('/')), 'utf8')).toBe(articleArgs.content)
    expect(calls).toEqual([`stage:${relPath}`, `commit:${relPath}`])
    expect(confirm, '写盘是副作用，必须逐枚显式确认').toHaveBeenCalledTimes(1)
    const request = confirm.mock.calls[0][0] as unknown as HarnessConfirmationRequest
    expect(request).toMatchObject({ toolId: WORKSPACE_WRITE_TOOL_ID, sessionId: SESSION })
    expect(request.skillName, '对话框要显示最终落点，用户确认的就是实际写入路径').toContain(relPath)
    expect(request.skillId).toBe(relPath)
    expect(kinds(events)).toEqual(['tool/call', 'tool/approval', 'tool/result'])
    const settled = events[events.length - 1].payload
    expect(settled).toMatchObject({ toolId: WORKSPACE_WRITE_TOOL_ID, status: 'succeeded', relPath })
    expect(typeof settled.bytes).toBe('number')
    expect(writeRows(audit).map((entry) => entry.confirmation)).toEqual(['allowed'])
    expect(writeRows(audit)[0]).toMatchObject({ client: 'agent', tool: 'workspace.write' })
  })

  it('章数 == 文件数：同一章题连写三章各弹一次确认，旧稿逐字不变', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const confirm = vi.fn(async () => 'allowed-once' as ToolApprovalOutcome)
    const { port } = spyPort(root)
    const gateway = liveGateway({ confirm, audit, articles: port })
    const drafts = ['第一稿', '第二稿', '第三稿']
    for (const content of drafts) {
      const invocation = await gateway.callTool(WORKSPACE_WRITE_TOOL_ID, { path: '第1章', content }, token({ sessionId: SESSION }))
      expect((await invocation.wait()).status).toBe('succeeded')
    }
    expect(confirm, '每枚文件一次确认（OPEN-12 裁定）').toHaveBeenCalledTimes(3)
    const dir = resolve(root, ARTICLE_OUTPUT_DIR)
    expect(readdirSync(dir).sort()).toEqual(['第1章-1.md', '第1章-2.md', '第1章.md'])
    expect(readFileSync(join(dir, '第1章.md'), 'utf8')).toBe('第一稿')
    expect(writeRows(audit).filter((entry) => entry.confirmation === 'allowed')).toHaveLength(3)
  })

  it('应答拒绝 ⇒ 抛 TOOL_APPROVAL_REJECTED、无文件、只留一行 denied 审计、无 tool/result', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const events: ToolPipelineEvent[] = []
    const { calls, port } = spyPort(root)
    const gateway = liveGateway({ confirm: async () => 'rejected' as ToolApprovalOutcome, audit, events, articles: port })
    await expect(
      gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION })),
    ).rejects.toMatchObject({ code: 'TOOL_APPROVAL_REJECTED' })
    expect(calls, '被拒之后不该再碰文件系统').toEqual([])
    expect(existsSync(resolve(root, ARTICLE_OUTPUT_DIR))).toBe(false)
    const rows = writeRows(audit)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ confirmation: 'denied', errorCode: 'TOOL_APPROVAL_REJECTED', client: 'agent' })
    expect(kinds(events), '「没执行」与「执行失败」在事件谱上必须可区分').toEqual(['tool/call', 'tool/approval'])
  })

  it('规划态 deny ⇒ 确认面一次都不被调，磁盘无痕迹，审计留 denied', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const events: ToolPipelineEvent[] = []
    const confirm = vi.fn(async () => 'allowed-once' as ToolApprovalOutcome)
    const { calls, port } = spyPort(root)
    const gateway = liveGateway({ confirm, audit, events, articles: port, planPhase: 'planning' })
    await expect(
      gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, {
        ...token({ sessionId: SESSION }),
        policyOverride: 'allow',
        policyReason: 'tier:full-access',
      }),
    ).rejects.toMatchObject({ code: 'TOOL_APPROVAL_REJECTED' })
    expect(confirm, '规划态连问都不问：R-07 压过任何档位').not.toHaveBeenCalled()
    expect(calls).toEqual([])
    expect(readdirSync(root)).toEqual([])
    expect(writeRows(audit)[0]).toMatchObject({ confirmation: 'denied' })
    expect(events[1]?.payload).toMatchObject({ decision: 'deny', reason: expect.stringContaining('规划态只读') })
  })

  it('入参非法四臂在管道之前即拒：不弹确认、不发事件、端口一次都不被调', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const events: ToolPipelineEvent[] = []
    const confirm = vi.fn(async () => 'allowed-once' as ToolApprovalOutcome)
    const { calls, port } = spyPort(root)
    const gateway = liveGateway({ confirm, audit, events, articles: port })
    const oversized = 'a'.repeat(MAX_ARTICLE_CONTENT_CHARS + 1)
    const cases: Array<[string, Record<string, unknown>]> = [
      ['空 path', { path: '   ', content: '正文' }],
      ['path 非字符串', { path: 7, content: '正文' }],
      ['正文为空', { path: '第1章', content: '   ' }],
      ['正文超上限', { path: '第1章', content: oversized }],
      ['越界到别的一级目录', { path: 'outputs/other/第1章.md', content: '正文' }],
      ['上级段', { path: 'outputs/articles/../../escape.md', content: '正文' }],
    ]
    for (const [label, args] of cases) {
      await expect(gateway.callTool(WORKSPACE_WRITE_TOOL_ID, args, token({ sessionId: SESSION })), label)
        .rejects.toMatchObject({ code: 'TOOL_ARGS_INVALID' })
    }
    expect(confirm, '非法入参不该先问用户再拒').not.toHaveBeenCalled()
    expect(events, '拒在管道之前 ⇒ 连 tool/call 都不发').toEqual([])
    expect(calls).toEqual([])
    expect(readdirSync(root)).toEqual([])
    expect(writeRows(audit), '环境性/入参性拒绝不得伪装成用户拒绝').toEqual([])
  })

  it('缺写盘面注入 ⇒ TOOL_ENVIRONMENT_UNAVAILABLE，不弹确认也不落文件', async () => {
    const audit: HarnessAuditEntry[] = []
    const confirm = vi.fn(async () => 'allowed-once' as ToolApprovalOutcome)
    const gateway = liveGateway({ confirm, audit })
    await expect(
      gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION })),
    ).rejects.toMatchObject({ code: 'TOOL_ENVIRONMENT_UNAVAILABLE' })
    expect(confirm).not.toHaveBeenCalled()
    expect(writeRows(audit)).toEqual([])
  })

  it('会话未绑定工作区 ⇒ 落点备不出：拒绝发生在确认之后、写之前，事件谱留一次失败', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const events: ToolPipelineEvent[] = []
    const { calls, port } = spyPort(root, false)
    const gateway = liveGateway({ confirm: async () => 'allowed-once' as ToolApprovalOutcome, audit, events, articles: port })
    await expect(
      gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION })),
    ).rejects.toMatchObject({ code: 'TOOL_ENVIRONMENT_UNAVAILABLE' })
    expect(calls).toEqual([`stage:${ARTICLE_OUTPUT_DIR}/第1章-初见.md`])
    expect(readdirSync(root)).toEqual([])
    expect(kinds(events)).toEqual(['tool/call', 'tool/approval', 'tool/result'])
    expect(events[2]?.payload).toMatchObject({ status: 'failed', errorCode: 'TOOL_ENVIRONMENT_UNAVAILABLE' })
    expect(writeRows(audit), '放行但未写盘 ⇒ 不留 allowed 行，避免审计与磁盘不一致').toEqual([])
  })

  it('放行审计落不进账 ⇒ 结算失败并拒绝写盘（审计先于副作用）', async () => {
    const root = tempWorkspace()
    const audit: HarnessAuditEntry[] = []
    const events: ToolPipelineEvent[] = []
    const { calls, port } = spyPort(root)
    const gateway = liveGateway({
      confirm: async () => 'allowed-once' as ToolApprovalOutcome,
      audit,
      events,
      articles: port,
      auditRequiredFails: true,
    })
    await expect(
      gateway.callTool(WORKSPACE_WRITE_TOOL_ID, articleArgs, token({ sessionId: SESSION })),
    ).rejects.toMatchObject({ code: 'execution_failed' })
    expect(calls, '落账失败后不得继续写盘').toEqual([`stage:${ARTICLE_OUTPUT_DIR}/第1章-初见.md`])
    expect(existsSync(resolve(root, ARTICLE_OUTPUT_DIR))).toBe(false)
    // `settle()` 只结算调用记录、不发 `tool/result`（管道口径：被拒/取消/未执行都不写结论）。
    // 本次失败的可见面在步骤结算上——`loop.ts` 的 `settleStep` 把异常落成 `failed` 步并持久化。
    expect(kinds(events)).toEqual(['tool/call', 'tool/approval'])
    expect(writeRows(audit)).toEqual([])
  })
})
