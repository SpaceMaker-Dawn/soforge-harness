import { describe, expect, it, vi } from 'vitest'

/**
 * 1098 本批验收自跑探针（测试验收，只验不改）。
 * 运行方式见 docs/test-evidence/README.md；判据编号对应方案验收表 AC-11…AC-14 与 P-1 三臂。
 * 夹具由本文件自造：拒止臂用「记账假件」证明未触达运行入口，效力臂用真 AgentExecutor＋真注册表。
 */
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
import type { AgentRunInput, AgentRunPolicy, AgentRunSnapshot, HarnessAuditEntry } from '@soforge/harness-protocol'
import { createAgentGateway, type AgentDispatchDeps } from '@host/main/harness-agent-host'

const USER = 'probe-user'
const DISPATCH = 'dispatch_agent'
const asArgs = (args: Record<string, unknown>) => args as unknown as Parameters<AgentGateway['callTool']>[1]
const asToken = (overrides: Record<string, unknown> = {}) =>
  ({
    signal: new AbortController().signal,
    agentRunId: 'run-probe-parent',
    callerPresetId: 'agent-retail-ops',
    ...overrides,
  }) as Parameters<AgentGateway['callTool']>[2]

const productionRegistry = () => {
  const registry = new AgentRegistry()
  registry.registerSource({ list: () => AGENT_PRESET_MANIFEST.map((entry) => entry.preset) })
  return registry
}

/** 生产描述符的内存改写（不动源文件）：只用于「集合内容是否真被读」这一条判别。 */
function manifestPresetWith(presetId: string, patch: Record<string, unknown>): AgentPreset {
  const preset = AGENT_PRESET_MANIFEST.find((entry) => entry.preset.descriptor.presetId === presetId)!.preset
  return { ...preset, descriptor: { ...preset.descriptor, ...patch } }
}

function makeGateway(options: {
  dispatch?: AgentDispatchDeps
  llm?: (o: { messages: unknown[]; signal?: AbortSignal }) => Promise<{ text: string }>
} = {}) {
  const auditSink: HarnessAuditEntry[] = []
  const gateway = createAgentGateway(
    {} as never,
    { configured: true, model: 'probe-model', complete: options.llm ?? (async () => ({ text: '{"calls":[]}' })) } as never,
    { currentUserId: () => USER } as never,
    { write: (entry: HarnessAuditEntry) => void auditSink.push(entry) },
    { db: { listAgentSettings: () => [] } as never, license: { requireAccess: () => ({ userId: USER }) }, broadcastStep: vi.fn() },
    undefined,
    options.dispatch,
  )
  return { auditSink, gateway }
}

function makeRunRecorder() {
  const runs: Array<{ params: { presetId: string; input: AgentRunInput; dispatchedByRunId?: string }; client: string; policy?: AgentRunPolicy }> = []
  const run = (
    params: { presetId: string; input: AgentRunInput; dispatchedByRunId?: string },
    client: string,
    policy?: AgentRunPolicy,
  ): AgentRunSnapshot => {
    runs.push({ params, client, policy })
    return { agentRunId: 'probe-child-1', presetId: params.presetId, status: 'queued', steps: [] } as AgentRunSnapshot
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

describe('AC-11／AC-12／AC-13 宿主调度支拒止（自跑，含判别臂）', () => {
  it('AC-11 retail-ops 点名 agent-character ⇒ 拒且未触达运行入口', async () => {
    const rec = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: rec.run, registry: productionRegistry } })
    const error = await caught(() => gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-character', text: '画角色主图' }), asToken()))
    expect(error).toBeInstanceOf(AgentError)
    expect(error!.code).toBe('invalid_arguments')
    expect(error!.message).toBe('网店运营智能体不可调度该智能体：agent-character')
    expect(rec.runs).toHaveLength(0)
    console.log(`AC-11 发射位置：${String(error!.stack).split('\n')[1]?.trim()}`)
  })

  it('判别臂（运行期恒真排除）：只改内存里的声明集，同一目标即放行 ⇒ 判定真读集合、族别禁集不在运行期生效', async () => {
    const widened = manifestPresetWith('agent-retail-ops', { callablePresets: ['agent-character'] })
    const registry = new AgentRegistry()
    // 先注册改写件（同 id 首个来源胜出），再挂生产清单，靶才可被 registry.get 解析
    registry.registerSource({ list: () => [widened] })
    registry.registerSource({ list: () => AGENT_PRESET_MANIFEST.map((entry) => entry.preset) })
    const rec = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: rec.run, registry: () => registry } })
    const invocation = await gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-character', text: '画角色主图' }), asToken())
    expect(rec.runs).toHaveLength(1)
    expect(invocation.runId).toBe('probe-child-1')
    expect(rec.runs[0]!.params.input).toEqual({ mode: 'analyze', chapterText: '画角色主图' })
  })

  it('AC-12 目标不在册 ⇒ 注册表既有串「智能体不存在: 」（半角冒号），先于集合判定', async () => {
    const rec = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: rec.run, registry: productionRegistry } })
    const missing = await caught(() => gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-nope', text: 'x' }), asToken()))
    expect(missing!.code).toBe('invalid_arguments')
    expect(missing!.message).toBe('智能体不存在: agent-nope')
    expect(missing!.message).not.toContain('智能体不存在：')
    expect(rec.runs).toHaveLength(0)
    console.log(`AC-12 发射位置：${String(missing!.stack).split('\n')[1]?.trim()}`)
  })

  it('AC-13 集合合法＋token 带 dispatchedByRunId ⇒ 深度上限串；同臂去掉父 id 即放行', async () => {
    const rec = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: { run: rec.run, registry: productionRegistry } })
    const deep = await caught(() =>
      gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-ecommerce', text: '出主图' }), asToken({ dispatchedByRunId: 'run-grandparent' })),
    )
    expect(deep!.code).toBe('invalid_arguments')
    expect(deep!.message).toBe('子运行不可再调起智能体（调度深度上限 1）')
    expect(rec.runs).toHaveLength(0)
    const top = await gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-ecommerce', text: '出主图' }), asToken())
    expect(top.runId).toBe('probe-child-1')
    expect(rec.runs).toHaveLength(1)
  })

  it('调度支缺位 ⇒ service_unavailable「调度执行面未就绪」（I-10 缺省即本批前的装配行为）', async () => {
    const rec = makeRunRecorder()
    const { gateway } = makeGateway({ dispatch: undefined })
    const error = await caught(() => gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-ecommerce', text: 'x' }), asToken()))
    expect(error!.code).toBe('service_unavailable')
    expect(error!.message).toBe('调度执行面未就绪')
    expect(rec.runs).toHaveLength(0)
  })
})

describe('AC-14 效力层：真执行器下的异步调起（自跑）', () => {
  it('模型发起 dispatch_agent ⇒ wait 即刻 succeeded 且含子运行 id；父判 completed 时子仍 queued；审计落子运行 id；无 run_limit 误抛', async () => {
    const registry = productionRegistry()
    let executorRef: AgentExecutor | undefined
    const waitOutcome: { status?: string; content?: string; runId?: string; childStatusAtWait: string } = { childStatusAtWait: '' }
    const childIds: string[] = []
    let llmCalls = 0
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
          return snapshot
        },
        registry: () => registry,
      },
    })
    const executor = new AgentExecutor({ gateway, registry, policy: { assertCanRun: () => {} } })
    executorRef = executor
    const parent = executor.run({ presetId: 'agent-retail-ops', input: { mode: 'create', instruction: '整理今日上新' } }, 'desktop')

    // 直接观测 wait 的返回形制（不借父运行步骤），并在返回的同一刻取子运行状态
    const invocation = await gateway.callTool(DISPATCH, asArgs({ presetId: 'agent-ecommerce', text: '观测臂' }), asToken({ agentRunId: parent.agentRunId }))
    const outcome = await invocation.wait()
    waitOutcome.status = outcome.status
    waitOutcome.content = outcome.content
    waitOutcome.runId = invocation.runId
    waitOutcome.childStatusAtWait = executor.getRun(invocation.runId).status
    console.log(`AC-14 wait 读数：runId=${waitOutcome.runId} status=${waitOutcome.status} 子状态=${waitOutcome.childStatusAtWait} 正文=${waitOutcome.content}`)
    expect(waitOutcome.status).toBe('succeeded')
    expect(waitOutcome.content).toContain(invocation.runId)
    expect(waitOutcome.childStatusAtWait).not.toBe('succeeded')
    expect(waitOutcome.childStatusAtWait).not.toBe('failed')

    for (let i = 0; i < 400; i += 1) {
      const s = executor.getRun(parent.agentRunId).status
      if (s !== 'running' && s !== 'queued') break
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    const parentFinal = executor.getRun(parent.agentRunId)
    const childSnapshot = executor.getRun(childIds[0]!)
    console.log(`AC-14 读数：父运行=${parent.agentRunId}/${parentFinal.status} 子运行=${childIds.join(',')} 子状态=${childSnapshot.status} 父终态刻第一子状态=${executor.getRun(childIds[0]!).status} 父步骤数=${parentFinal.steps.length}`)
    expect(parentFinal.status).toBe('succeeded')
    expect(parentFinal.error?.message ?? '').not.toContain('队列已满')
    expect(childSnapshot.error?.code ?? undefined).not.toBe('run_limit')

    const dispatchAudit = auditSink.filter((entry) => entry.tool === 'agents.dispatch')
    console.log(`AC-14 审计行：${JSON.stringify(dispatchAudit)} 总审计数=${auditSink.length}`)
    expect(dispatchAudit.length).toBeGreaterThanOrEqual(1)
    expect(dispatchAudit.some((entry) => entry.runId === childIds[0])).toBe(true)

    await executor.dispose()
  })
})
