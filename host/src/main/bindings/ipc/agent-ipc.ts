import type { AgentRunInput, AgentRunPolicy } from '@soforge/harness-protocol'
import { IPC } from '@soforge/harness-protocol'
import { createAuthGuards, type IpcHandle, type IpcServices } from './transport'

export function registerAgentIpc(handle: IpcHandle, services: IpcServices): void {
  const { workspaceUser } = createAuthGuards(services)
  const db = services.db
  /** 1127（1119 B2-T1）：运行类通道的账号来源与网关 `auth.currentUserId() ?? ''` 同源。 */
  const currentUserId = (): string => services.authStore.currentUserId() ?? ''

  handle(IPC.agentsList, () => services.agents().list())

  handle(IPC.agentsRun, (_event, params) => {
    const candidate = params as
      | { presetId?: unknown; input?: unknown; policyOverride?: unknown; policyReason?: unknown; verifierId?: unknown }
      | null
    if (!candidate || typeof candidate.presetId !== 'string' || !candidate.presetId) {
      throw new Error('智能体标识不合法')
    }
    // 1134 D-05：运行覆盖验证器（可选）——只收非空字符串，其余在写会话锁与入队前以参数错误拒绝。
    let verifierId: string | undefined
    if (candidate.verifierId !== undefined) {
      if (typeof candidate.verifierId !== 'string' || !candidate.verifierId.trim()) {
        throw new Error('验证器标识不合法')
      }
      verifierId = candidate.verifierId.trim()
    }
    const input = (candidate.input ?? {}) as Partial<AgentRunInput>
    // 1114 D-01：形态轴退场——宿主不再校验 `input.mode`（该字段已从协议移除，携带即被忽略）。
    // 历史 `input_json` 里残留的 `mode` 键读侧零消费，不做迁移、不改写。
    const executor = services.agents()
    // Agent Long Task §13（NX-04 补充）：不可用目录包（停用/撤信/坏包）在**会话锁写入之前**拒，
    // 避免把会话定格到一个永远跑不起来的 presetId；原因来自 `agents:list` 同源描述符。
    const unavailable = unavailableReasonOf(executor, candidate.presetId)
    if (unavailable !== undefined) {
      throw new Error(unavailable ? `智能体不可用：${unavailable}` : '智能体不可用')
    }
    // 1093 I-06：绑定即锁定——带会话归属的运行先把智能体落到 `agent/select` 事件
    // （首值权威；历史会话允许补齐，异值拒绝且不创建运行）。没有会话归属的调用面不受影响。
    const sessionId = typeof input.sessionId === 'string' ? input.sessionId.trim() : ''
    if (sessionId) {
      const owner = services.authStore.currentUserId()
      if (!owner) throw new Error('未登录，无法运行智能体')
      db.selectSessionAgent(owner, sessionId, candidate.presetId)
    }
    // 1127（1119 B2-T1）：提交/排队/占用槽/限流/确认门归 `ctx.runs`（RunScheduler）；目录与不可用预拒仍读 runner。
    const snapshot = services.runs().submit(
      {
        presetId: candidate.presetId,
        input: input as AgentRunInput,
        ...(verifierId !== undefined ? { verifierId } : {}),
      },
      'desktop',
      // 1097 L2-②：档位解析出的策略覆盖随启动载荷进调度器（收口见本文件末尾 `runPolicyOf`）
      runPolicyOf(candidate),
    )
    return snapshot
  })

  handle(IPC.agentsRunGet, (_event, agentRunId) => services.runs().get(currentUserId(), String(agentRunId)))
  handle(IPC.agentsRunCancel, (_event, agentRunId) => services.runs().cancel(currentUserId(), String(agentRunId)))
  // 1127（1119 B2-T1）：limits 只读投影；通道不迁 agents:runs-list（历史仍走 db.listAgentRuns）。
  handle(IPC.agentsRunLimits, () => services.runs().limits())
  handle(IPC.agentsBudgetEstimate, (_event, params) => {
    const candidate = (params ?? {}) as { presetId?: unknown; input?: unknown } | null
    const presetId = candidate && typeof candidate.presetId === 'string' ? candidate.presetId : ''
    const input = (candidate?.input ?? {}) as Partial<AgentRunInput>
    // 未知 preset 的 AgentError('invalid_arguments') 由调度器原样重抛；其他读取失败由
    // `estimateBudget` 折成 degraded（见 1119 §4.3），本 handler 不二次猜测。
    return services.runs().estimateBudget(presetId, input as AgentRunInput)
  })

  handle(IPC.agentSettingsList, (_event, userId) => db.listAgentSettings(workspaceUser(userId)))
  handle(IPC.agentSettingsPut, (_event, userId, agentId, enabled) => {
    const owner = workspaceUser(userId)
    if (typeof agentId !== 'string' || !agentId.startsWith('agent-')) throw new Error('智能体标识不合法')
    db.putAgentSetting(owner, agentId, enabled === true)
    return null
  })

  handle(IPC.agentRunsList, (_event, userId, agentId) => {
    const owner = workspaceUser(userId)
    const runs = db.listAgentRuns(owner)
    const filtered = typeof agentId === 'string' && agentId ? runs.filter((run) => run.agentId === agentId) : runs
    // 1127 I-10：父子归因轴整面退场——本通道不再按行补任何键，出参即 `listAgentRuns` 的原样投影
    //（1106 那枚「有父行才透出」的条件映射已无数据来源）。
    return filtered as never
  })
}

/** 从同一执行器目录读 `available:false` 的原因；无目录面（旧替身）返回 undefined。 */
function unavailableReasonOf(
  executor: ReturnType<IpcServices['agents']>,
  presetId: string,
): string | undefined {
  try {
    const found = executor.list().agents.find((agent) => agent.presetId === presetId)
    if (found && found.available === false) return found.unavailableReason ?? ''
  } catch {
    // 测试替身可能只挂 run；无目录面按未知放行，由调度器 submit 自行拒绝
  }
  return undefined
}

/**
 * 1097 L2-②：运行载荷策略面的**宿主收口**——渲染层传来的值在这里过白名单，宿主不信上游。
 *
 * 两枚字段按各自的失败形状**分别**处置（第 7 轮 F2：旧注释写成「任一枚不合就整对丢」，与实现相反）：
 * ① `policyOverride` 只认既有闭集三值——非字符串或表外值 ⇒ 整对丢回 `undefined`，绝不产生半个覆盖；
 * ② `policyReason` 只认机器码形状（`[a-z0-9._-]` ≤ 64）——不合形 ⇒ 只丢 reason、策略值仍生效：
 *    reason 只是进审计行的说明串，丢它属安全降级；绝对路径 / 自由文本 / 凭据形状由此借不进协议面。
 *
 * 定义留在本文件末尾（函数声明提升 ⇒ 调用点在前不受影响）：1089 / 1090 的对接文档把本文件 handler 区的多枚单行锚钉死在上方，中间插行就是搬锚。
 */
const RUN_POLICY_VALUES = new Set(['allow', 'ask', 'deny'])
const RUN_POLICY_REASON = /^[a-z0-9._-]{1,64}$/

function runPolicyOf(
  params: { policyOverride?: unknown; policyReason?: unknown } | null,
): AgentRunPolicy | undefined {
  const value = params?.policyOverride
  if (typeof value !== 'string' || !RUN_POLICY_VALUES.has(value)) return undefined
  const reason = params?.policyReason
  return {
    policyOverride: value as AgentRunPolicy['policyOverride'],
    ...(typeof reason === 'string' && RUN_POLICY_REASON.test(reason) ? { policyReason: reason } : {}),
  }
}
