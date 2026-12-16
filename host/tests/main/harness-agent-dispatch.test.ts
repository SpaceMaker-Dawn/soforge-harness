import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import {
  AgentError,
  AgentExecutor,
  AgentRegistry,
  createOrchestrationPreset,
  type AgentGateway,
  type AgentPreset,
} from '@soforge/harness-agent'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'
import { IPC, type AgentRunInput, type AgentRunPolicy, type AgentRunSnapshot } from '@soforge/harness-protocol'
import type { HarnessAuditEntry } from '@soforge/harness-runtime'
import { createAgentGateway, type AgentDispatchDeps } from '@host/main/harness-agent-host'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'
import type { WorkspaceKeyProtector } from '@host/main/workspace-snapshot'
import { WorkspaceDb } from '@host/main/workspace-db'

/**
 * 1098 I-09／I-10（AC-11…AC-14）：宿主调度支的三层拒止与异步语义。
 *
 * 分层照同目录 `agent-load-skill-tier.test.ts`：
 * - **形制层**（前两个 describe）：`dispatch.run` 是记账假件——只证判定顺序、§4.2 每一行的错误串、
 *   载荷落位与档位透传，并断「被拒的臂一次都没有触达运行入口」（防先起后拒的半成品运行）。
 * - **效力层**（最后一个用例）：`dispatch.run` 交给真 `AgentExecutor`＋真注册表（15 员生产描述符），
 *   由模型回复经自主循环真实发起调起，证子运行入队、审计落子运行 id、父运行不等终态。
 *
 * 集合与深度按 `registry()` 回读，token 自报的 `callerPresetId` 只作键使用——所以「谎报集合」
 * 不需要单独一臂：谎报无处可读（自引用臂锁的是回读的那份集合也不放行）。
 */

const USER = 'user-1'
const DISPATCH = 'dispatch_agent'

/** `callTool` 的 args 位仍是图像工具的形状（§4.3 第 2 条：本批不改网关签名），调度参数在这里收窄一次。 */
const asToolArgs = (args: Record<string, unknown>) => args as unknown as Parameters<AgentGateway['callTool']>[1]
const asToken = (overrides: Record<string, unknown> = {}) =>
  ({ signal: new AbortController().signal, agentRunId: 'run-parent', callerPresetId: 'agent-retail-ops', ...overrides }) as Parameters<AgentGateway['callTool']>[2]

const productionRegistry = () => {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => AGENT_PRESET_MANIFEST.map((entry) => entry.preset) })
  return registry
}

/**
 * 编排夹具调用方：生产清单里**没有**任何一员把 `agent-storyboard`／`agent-artist` 写进可调集
 * （1098 转写表如此），因此「创作形态载荷位」与「不可用目标」两臂只能用夹具表达集合关系。
 */
function callerFixture(name: string, presetId: string, callable: readonly string[]): AgentPreset {
  return createOrchestrationPreset({
    presetId,
    name,
    description: `${name}的夹具描述，用于锁宿主调度支的判定顺序。`,
    first: { key: 'first', title: '首步', system: 's', instruction: 'i' },
    confirmTitle: '确认',
    confirmText: 'c',
    last: { key: 'last', title: '末步', system: 's', instruction: 'i' },
    inputHints: { createLabel: '夹具输入位' },
    callablePresets: callable,
  })
}

function makeGateway(options: {
  dispatch?: AgentDispatchDeps
  llm?: (options: { messages: unknown[]; signal?: AbortSignal }) => Promise<{ text: string }>
  db?: unknown
} = {}) {
  const auditSink: HarnessAuditEntry[] = []
  const complete = options.llm ?? (async () => ({ text: '{"calls":[]}' }))
  const gateway = createAgentGateway(
    // 调度支不触达 runtime（§4.3 第 3 条：起的是**运行**，不是绕过管道的工具执行）
    {} as never,
    {
      configured: true,
      model: 'test-model',
      complete,
      /**
       * 1114 D-06：宿主的会话补全统一走流式腿。整段回一次增量＝「上游忽略 stream」的形制；
       * 替身缺这枚成员会把用例变成 TypeError 而不是可见断言。
       */
      completeStreaming: async (
        request: unknown,
        onDelta: (delta: { channel: string; text: string }) => void,
      ) => {
        const result = await complete(request as { messages: unknown[] })
        onDelta({ channel: 'content', text: result.text })
        return result
      },
    } as never,
    { currentUserId: () => USER } as never,
    { write: (entry: HarnessAuditEntry) => void auditSink.push(entry) },
    {
      db: (options.db ?? { listAgentSettings: () => [] }) as never,
      license: { requireAccess: () => ({ userId: USER }) },
      broadcastStep: vi.fn(),
      broadcastToken: vi.fn(),
    },
    undefined,
    options.dispatch,
  )
  return { auditSink, gateway }
}

/** 形制层假运行入口：记录每一次到达，返回一枚可辨的子运行快照（`status` 可注入以演 queued/running）。 */
function makeRunRecorder(snapshot: Partial<AgentRunSnapshot> = {}) {
  const runs: Array<{ params: { presetId: string; input: AgentRunInput; dispatchedByRunId?: string }; client: string; policy?: AgentRunPolicy }> = []
  const run = (
    params: { presetId: string; input: AgentRunInput; dispatchedByRunId?: string },
    client: string,
    policy?: AgentRunPolicy,
  ): AgentRunSnapshot => {
    runs.push({ params, client, policy })
    return {
      agentRunId: 'child-run-1',
      presetId: params.presetId,
      status: 'queued',
      steps: [],
      ...snapshot,
    } as AgentRunSnapshot
  }
  return { run, runs }
}

const caught = async (thunk: () => Promise<unknown>) => {
  try {
    await thunk()
    return undefined
  } catch (error) {
    return error as AgentError
  }
}

describe('1098 I-09 调度支：拒止臂逐条锁 §4.2', () => {
  it('晚绑定缺位 ⇒ `service_unavailable`＋「调度执行面未就绪」（I-10 判据）', async () => {
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: undefined })
    const error = await caught(() => gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-ecommerce', text: '出主图' }), asToken()))
    expect(error).toBeInstanceOf(AgentError)
    expect(error!.code).toBe('service_unavailable')
    expect(error!.message).toBe('调度执行面未就绪')
    expect(recorder.runs).toHaveLength(0)
  })

  it('token 缺调用方身份 ⇒ 「调度工具需要调用方预设身份」，不猜集合', async () => {
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: productionRegistry } })
    const error = await caught(() =>
      gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-ecommerce', text: '出主图' }), asToken({ callerPresetId: undefined })),
    )
    expect(error!.code).toBe('invalid_arguments')
    expect(error!.message).toBe('调度工具需要调用方预设身份')
    expect(recorder.runs).toHaveLength(0)
  })

  it('AC-11：retail-ops 点名视觉族 ⇒ 「网店运营智能体不可调度该智能体：agent-character」', async () => {
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: productionRegistry } })
    const error = await caught(() =>
      gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-character', text: '画角色主图' }), asToken()),
    )
    expect(error!.code).toBe('invalid_arguments')
    expect(error!.message).toContain('网店运营智能体不可调度该智能体：agent-character')
    expect(recorder.runs).toHaveLength(0)
  })

  it('AC-12：目标不在册 ⇒ 注册表既有串「智能体不存在: 」（半角冒号）；空串与非串同臂', async () => {
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: productionRegistry } })
    const missing = await caught(() => gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-nope', text: 'x' }), asToken()))
    expect(missing!.message).toBe('智能体不存在: agent-nope')
    expect(missing!.message).not.toContain('智能体不存在：')
    // I-09 ④ 的「非空串」并进注册表回读，本文件不写第 9 条串
    const blank = await caught(() => gateway.callTool(DISPATCH, asToolArgs({ presetId: '   ', text: 'x' }), asToken()))
    expect(blank!.message).toBe('智能体不存在: ')
    const nonString = await caught(() => gateway.callTool(DISPATCH, asToolArgs({ presetId: 42, text: 'x' }), asToken()))
    expect(nonString!.message).toBe('智能体不存在: ')
    expect(recorder.runs).toHaveLength(0)
  })

  it('AC-13：集合合法但 token 带 `dispatchedByRunId` ⇒ 深度上限串', async () => {
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: productionRegistry } })
    const error = await caught(() =>
      gateway.callTool(
        DISPATCH,
        asToolArgs({ presetId: 'agent-character', text: '出主图' }),
        asToken({ callerPresetId: 'agent-script', dispatchedByRunId: 'run-parent' }),
      ),
    )
    expect(error!.code).toBe('invalid_arguments')
    expect(error!.message).toBe('子运行不可再调起智能体（调度深度上限 1）')
    expect(recorder.runs).toHaveLength(0)
  })

  it('目标 available 为假 ⇒ 「{名称}当前不可用：{原因}」，原因缺省落「未标注原因」', async () => {
    const targetOf = (reason?: string): AgentPreset => ({
      descriptor: {
        presetId: 'agent-target',
        name: '靶智能体',
        version: '1.0.0',
        capabilities: [],
        available: false,
        ...(reason ? { unavailableReason: reason } : {}),
      },
      steps: [],
    })
    const caller = createOrchestrationPreset({
      presetId: 'agent-caller',
      name: '调用方夹具',
      description: '夹具描述，用于锁宿主支的可用性判定。',
      first: { key: 'first', title: '首步', system: 's', instruction: 'i' },
      confirmTitle: '确认',
      confirmText: 'c',
      last: { key: 'last', title: '末步', system: 's', instruction: 'i' },
      inputHints: { createLabel: '夹具输入位' },
      callablePresets: ['agent-target'],
    })
    const live: AgentPreset[] = [caller, targetOf('模型服务未就绪')]
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => live })
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: () => registry } })
    const withReason = await caught(() =>
      gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-target', text: 'x' }), asToken({ callerPresetId: 'agent-caller' })),
    )
    expect(withReason!.message).toBe('靶智能体当前不可用：模型服务未就绪')
    live[1] = targetOf()
    const withoutReason = await caught(() =>
      gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-target', text: 'x' }), asToken({ callerPresetId: 'agent-caller' })),
    )
    expect(withoutReason!.message).toBe('靶智能体当前不可用：未标注原因')
    expect(recorder.runs).toHaveLength(0)
  })

  it('自引用即便写进了集合也拒（§4.2 第 3 行「含自引用」）', async () => {
    const caller = createOrchestrationPreset({
      presetId: 'agent-self',
      name: '自引用夹具',
      description: '夹具描述，用于锁宿主支的自引用拒止。',
      first: { key: 'first', title: '首步', system: 's', instruction: 'i' },
      confirmTitle: '确认',
      confirmText: 'c',
      last: { key: 'last', title: '末步', system: 's', instruction: 'i' },
      inputHints: { createLabel: '夹具输入位' },
      // 刻意违反静态判据（`check.mjs` 判据 10 会红）：这里只锁宿主支的独立复算，静态与运行期不同源即失败
      callablePresets: ['agent-self'],
    })
    const registry = new AgentRegistry()
    registry.registerSource({ list: () => [caller] })
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: () => registry } })
    const error = await caught(() =>
      gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-self', text: 'x' }), asToken({ callerPresetId: 'agent-self' })),
    )
    expect(error!.message).toBe('自引用夹具不可调度该智能体：agent-self')
    expect(recorder.runs).toHaveLength(0)
  })
})

describe('1098 I-09 调度支：合法调起的载荷与档位', () => {
  /**
   * 1114 D-01：这两位原先按「分析形态／创作形态」称呼——那是随轴退场的用户可选形态。
   * 载荷位的选择面没变，变的是依据：`dispatchRunInputOf` 现读**目标预设首步是否引用
   * `input.chapterText`**，据此在 `{chapterText}` 与 `{instruction}` 之间分流，且不再随载荷带形态值
   * （原断言是 `toEqual({ mode: 'analyze', chapterText })`，多出的 `mode` 一枚即本批的删除面）。
   */
  it('首步引用资料位的目标：文本落 chapterText、父档位原样透传（D-05 不升档）、正文含子运行 id', async () => {
    const recorder = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: productionRegistry } })
    const invocation = await gateway.callTool(
      DISPATCH,
      asToolArgs({ presetId: 'agent-ecommerce', text: '给这款咖啡做主图建议' }),
      asToken({ callerPresetId: 'agent-retail-ops', policyOverride: 'ask', policyReason: 'auth.tier.ask-every-time' }),
    )
    const outcome = await invocation.wait()
    expect(recorder.runs).toHaveLength(1)
    const [only] = recorder.runs
    expect(only!.params.presetId).toBe('agent-ecommerce')
    expect(only!.params.input).toEqual({ chapterText: '给这款咖啡做主图建议' })
    expect(only!.params.dispatchedByRunId).toBe('run-parent')
    expect(only!.client).toBe('agent')
    expect(only!.policy).toEqual({ policyOverride: 'ask', policyReason: 'auth.tier.ask-every-time' })
    expect(invocation.runId).toBe('child-run-1')
    expect(outcome.status).toBe('succeeded')
    expect(outcome.images).toEqual([])
    expect(outcome.content).toContain('child-run-1')
    expect(outcome.content).toContain('不等待其终态')
  })

  it('首步不引用资料位的目标（storyboard）落 instruction 位；缺省档位＝空覆盖对象，不注入 deny', async () => {
    const recorder = makeRunRecorder()
    const registry = productionRegistry()
    registry.registerSource({ list: () => [callerFixture('创作腿夹具', 'agent-create-caller', ['agent-storyboard'])] })
    const { gateway } = makeGateway({ dispatch: { run: recorder.run, registry: () => registry } })
    await gateway.callTool(
      DISPATCH,
      asToolArgs({ presetId: 'agent-storyboard', text: '把这场戏拆成 8 个镜头' }),
      asToken({ callerPresetId: 'agent-create-caller' }),
    )
    expect(recorder.runs[0]!.params.input).toEqual({ instruction: '把这场戏拆成 8 个镜头' })
    expect(recorder.runs[0]!.policy).toEqual({})
  })
})

describe('1098 I-09/I-10 效力层：生产路径的异步调起（AC-14）', () => {
  it('同账号队列已满 ⇒ 原样抛既有 `run_limit` 串，调度支不吞不改写（§4.2 第 8 行）', async () => {
    const registry = productionRegistry()
    let executorRef: AgentExecutor | undefined
    let llmCalls = 0
    const { gateway } = makeGateway({
      llm: async ({ signal }) => {
        llmCalls += 1
        if (llmCalls === 1) {
          // 父运行停在第一轮（占住并发槽）——同账号串行是既有模型，子运行只能入队
          return new Promise<{ text: string }>((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
          })
        }
        return { text: '{"calls":[]}' }
      },
      dispatch: {
        run: (params, client, policy) => executorRef!.run(params, client, policy),
        registry: () => registry,
      },
    })
    const executor = new AgentExecutor({ gateway, registry, policy: { assertCanRun: () => {} } })
    executorRef = executor
    const parent = executor.run({ presetId: 'agent-retail-ops', input: { instruction: '占位' } }, 'desktop')
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(executor.getRun(parent.agentRunId).status).toBe('running')

    const queued: string[] = []
    for (const target of ['agent-food', 'agent-furniture', 'agent-ecommerce']) {
      const invocation = await gateway.callTool(
        DISPATCH,
        asToolArgs({ presetId: target, text: '出一张图' }),
        asToken({ agentRunId: parent.agentRunId }),
      )
      queued.push(invocation.runId)
    }
    expect(executor.getRun(queued[0]!).status).toBe('queued')
    const overflow = await caught(() =>
      gateway.callTool(DISPATCH, asToolArgs({ presetId: 'agent-food', text: '再出一张' }), asToken({ agentRunId: parent.agentRunId })),
    )
    expect(overflow).toBeInstanceOf(AgentError)
    expect(overflow!.code).toBe('run_limit')
    expect(overflow!.message).toBe('队列已满（最多 3 个等待运行）')
    await executor.dispose()
  })


  it('模型发起 dispatch_agent ⇒ 子运行入队、审计落子运行 id、父运行不等终态、无 run_limit 误抛', async () => {
    const registry = productionRegistry()
    const childStatusesAtDispatch: string[] = []
    const childIds: string[] = []
    let llmCalls = 0
    // 网关↔执行器互为依赖（生产装配同款）：调度支以闭包回填，回填前调用即 §4.2 第 7 行
    let executorRef: AgentExecutor | undefined
    const { auditSink, gateway } = makeGateway({
      llm: async () => {
        llmCalls += 1
        if (llmCalls === 1) {
          return { text: '{"calls":[{"tool":"dispatch_agent","args":{"presetId":"agent-ecommerce","text":"给新品做主图"}}]}' }
        }
        return { text: '{"calls":[]}' }
      },
      dispatch: {
        run: (params, client, policy) => {
          const snapshot = executorRef!.run(params, client, policy)
          childIds.push(snapshot.agentRunId)
          childStatusesAtDispatch.push(executorRef!.getRun(snapshot.agentRunId).status)
          return snapshot
        },
        registry: () => registry,
      },
    })
    const executor = new AgentExecutor({ gateway, registry, policy: { assertCanRun: () => {} } })
    executorRef = executor
    const parent = executor.run({ presetId: 'agent-retail-ops', input: { instruction: '整理今日上新' } }, 'desktop')
    await new Promise((resolve) => setTimeout(resolve, 20))

    const parentFinal = executor.getRun(parent.agentRunId)
    expect(parentFinal.status).toBe('succeeded')
    // 同账号串行 ⇒ 调起的那一刻子运行在队列里，父运行没有等它
    expect(childStatusesAtDispatch).toEqual(['queued'])
    const child = executor.getRun(childIds[0]!)
    expect(child.presetId).toBe('agent-ecommerce')
    expect(child.error?.code ?? undefined).not.toBe('run_limit')
    expect(parentFinal.error?.message ?? '').not.toContain('队列已满')

    // 父运行的调用步骤记录（不新增 step kind 的可见代价：调度腿落成 `skill` 型步骤）
    const dispatchStep = parentFinal.steps.find((step) => (step.output as { tool?: string } | undefined)?.tool === DISPATCH)
    expect(dispatchStep, '父运行步骤里没有调度腿').toBeDefined()
    expect(dispatchStep!.kind).toBe('skill')
    expect(dispatchStep!.status).toBe('succeeded')
    expect((dispatchStep!.output as { runId?: string }).runId).toBe(childIds[0])
    expect(String((dispatchStep!.output as { content?: string }).content)).toContain(childIds[0]!)

    const dispatchAudit = auditSink.filter((entry) => entry.tool === 'agents.dispatch')
    expect(dispatchAudit).toHaveLength(1)
    expect(dispatchAudit[0]!.runId).toBe(childIds[0])
    expect(dispatchAudit[0]!.client).toBe('agent')
    // 子运行自身的运行入口审计照旧（同一执行器、同一持久化面）
    expect(auditSink.some((entry) => entry.tool === 'agents.run' && entry.runId === childIds[0])).toBe(true)

    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(executor.getRun(childIds[0]!).status).toBe('succeeded')
    await executor.dispose()
  })
})

describe('1106 DISPATCH-P C3：父子运行落盘与列表透出', () => {
  const roots: string[] = []
  const tempRoot = () => {
    const dir = mkdtempSync(join(tmpdir(), 'sf-dispatch-parent-'))
    roots.push(dir)
    return dir
  }
  const sealedProtector: WorkspaceKeyProtector = {
    available: () => true,
    seal: (value) => Buffer.from(value, 'utf8').toString('base64'),
    open: (value) => Buffer.from(value, 'base64').toString('utf8'),
  }
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  it('带父派发的子运行落盘后 getAgentRun／agentRunsList 读到 parentRunId；父运行与顶层行不出键', async () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    const registry = productionRegistry()
    const childIds: string[] = []
    let llmCalls = 0
    let executorRef: AgentExecutor | undefined
    const { gateway } = makeGateway({
      db,
      llm: async () => {
        llmCalls += 1
        if (llmCalls === 1) {
          return { text: '{"calls":[{"tool":"dispatch_agent","args":{"presetId":"agent-ecommerce","text":"给新品做主图"}}]}' }
        }
        return { text: '{"calls":[]}' }
      },
      dispatch: {
        run: (params, client, policy) => {
          const snapshot = executorRef!.run(params, client, policy)
          childIds.push(snapshot.agentRunId)
          return snapshot
        },
        registry: () => registry,
      },
    })
    const executor = new AgentExecutor({ gateway, registry, policy: { assertCanRun: () => {} } })
    executorRef = executor
    const parent = executor.run({ presetId: 'agent-retail-ops', input: { instruction: '整理今日上新' } }, 'desktop')
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(executor.getRun(parent.agentRunId).status).toBe('succeeded')
    expect(executor.getRun(childIds[0]!).status).toBe('succeeded')
    await new Promise((resolve) => setTimeout(resolve, 60))

    // 执行器对外快照带父键；父运行快照不带
    expect(executor.getRun(childIds[0]!).parentRunId).toBe(parent.agentRunId)
    expect('parentRunId' in executor.getRun(parent.agentRunId)).toBe(false)

    // 落盘读回：getAgentRun 与 listAgentRunsByParent 均按账号读到父键
    const childRow = db.getAgentRun(USER, childIds[0]!)!.run as Record<string, unknown>
    expect(childRow.parentRunId).toBe(parent.agentRunId)
    const parentRow = db.getAgentRun(USER, parent.agentRunId)!.run as Record<string, unknown>
    expect('parentRunId' in parentRow).toBe(false)
    expect(db.listAgentRunsByParent(USER, parent.agentRunId).map((row) => row.agentRunId)).toEqual([childIds[0]!])

    // agents:runs-list 映射：有父行透出 parentRunId，无父行不出键
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        handlers.set(channel, fn)
      }) as never,
      {
        db,
        authStore: { currentUserId: () => USER },
        license: { requireAccess: () => ({ userId: USER }) },
        agents: () => executor,
      } as never,
    )
    const listAll = handlers.get(IPC.agentRunsList)!({} as never, USER, undefined) as Array<Record<string, unknown>>
    const listedChild = listAll.find((row) => row.agentRunId === childIds[0])!
    const listedParent = listAll.find((row) => row.agentRunId === parent.agentRunId)!
    expect(listedChild.parentRunId).toBe(parent.agentRunId)
    expect('parentRunId' in listedParent).toBe(false)
    const listByAgent = handlers.get(IPC.agentRunsList)!({} as never, USER, 'agent-ecommerce') as Array<Record<string, unknown>>
    expect(listByAgent).toHaveLength(1)
    expect(listByAgent[0]!.parentRunId).toBe(parent.agentRunId)
    await executor.dispose()
    db.close()
  })

  it('不派发子运行的顶层运行落盘与 agentRunsList 都不出现 parentRunId 键', async () => {
    const db = new WorkspaceDb(join(tempRoot(), 'data'), sealedProtector)
    const { gateway } = makeGateway({ db })
    const executor = new AgentExecutor({ gateway, registry: productionRegistry(), policy: { assertCanRun: () => {} } })
    const top = executor.run({ presetId: 'agent-retail-ops', input: { instruction: '只跑顶层' } }, 'desktop')
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(executor.getRun(top.agentRunId).status).toBe('succeeded')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect('parentRunId' in (db.getAgentRun(USER, top.agentRunId)!.run as Record<string, unknown>)).toBe(false)
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
    registerAgentIpc(
      ((channel: string, fn: (event: unknown, ...args: unknown[]) => unknown) => {
        handlers.set(channel, fn)
      }) as never,
      {
        db,
        authStore: { currentUserId: () => USER },
        license: { requireAccess: () => ({ userId: USER }) },
        agents: () => executor,
      } as never,
    )
    const rows = handlers.get(IPC.agentRunsList)!({} as never, USER) as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect('parentRunId' in rows[0]!).toBe(false)
    await executor.dispose()
    db.close()
  })
})
