/**
 * 内核服务契约（1068 I-03；B2 收口）。
 *
 * 这些接口是能力包与宿主之间的端口：能力包只依赖接口，宿主提供实现。
 * 只放最小字段，避免把工作台数据库或 Electron 类型泄漏进 packages。
 * store 的端口类型随消费方走（技能目录见 harness-runtime/skills.ts 的
 * HarnessSkillDatabase；IPC handler 面由宿主在 bindings 侧声明）。
 */
import type { HarnessPluginCatalog } from './plugin-descriptor.ts'

export interface AuthService {
  currentUserId(): string | null
  requireAccess(userId: string): { userId: string }
  /** 宿主 IPC 检测到账号切换后调用；经 cordis 事件广播给订阅插件（如取消在途运行）。 */
  notifyAccountChanged(previousUserId: string): void
}

export type HarnessRunStatus = 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'

export type HarnessAuditKind =
  | 'tool'
  | 'approval'
  | 'policy'
  | 'agents.run'
  | 'skill'
  | 'preset'
  | 'memory'
  | 'governance'

export type HarnessAuditDecision =
  | 'allow'
  | 'ask'
  | 'deny'
  | 'allowed-once'
  | 'allowed-session'
  | 'rejected'
  | 'cancelled'
  | 'unavailable'

export interface HarnessAuditEntry {
  time: string
  client: string
  tool: string
  skillId?: string
  /** 1127 C 档：目录化预设包的归因位（`presets.trust` 行）；可选——历史审计行没有该键。 */
  presetId?: string
  runId?: string
  confirmation?: 'allowed' | 'denied'
  status?: HarnessRunStatus
  errorCode?: string
  /** 1134：16 闭键扩展（归因/策略/终态）；1135：16→17。 */
  kind?: HarnessAuditKind
  sessionId?: string
  toolCallId?: string
  agentId?: string
  policyRef?: string
  decision?: HarnessAuditDecision
  terminationReason?: string
  /** 1135：审批/风险归因原因码（如 `timeout`、`session-grant-downgraded`）；可选。 */
  reason?: string
}

/** 1134：策略覆盖值闭集（与工具声明同形，core 不依赖能力包故独立声明）。 */
export type PolicyValue = 'allow' | 'ask' | 'deny'
export type PolicyRiskTier = 'read' | 'draft' | 'write' | 'send'

export interface PolicyEvaluationRequest {
  toolId: string
  declared: PolicyValue
  riskTier?: PolicyRiskTier
  planReadOnly?: boolean
  override?: PolicyValue
  overrideReason?: string
  sessionGrant?: boolean
  client: string
  sessionId?: string
  agentRunId?: string
}

export interface PolicyEvaluationResult {
  decision: PolicyValue
  policyRef: string
  /** 1135：策略服务回传的有效风险等级（声明等级叠加 `tools.riskTier` 覆盖后；缺省由调用方按声明等级回落）。 */
  riskTier?: PolicyRiskTier
}

/** 治理评估器：返回最强决策（allow 视为不参与）；与基础层一起由 `ctx.policy.evaluate` 统一求值。 */
export type PolicyEvaluator = (request: PolicyEvaluationRequest) => PolicyEvaluationResult | null | undefined

export interface PolicyService {
  evaluate(request: PolicyEvaluationRequest): PolicyEvaluationResult
  /** 注册治理评估器；返回撤销句柄（插件卸载自动撤销）。 */
  register(evaluator: PolicyEvaluator): () => void
}

/** 1134：验证器端口（结构与 `harness-agent` 的 `AgentVerifierRegistry` 等价，宿主适配）。 */
export interface AgentVerificationOutcome {
  passed: boolean
  retryable?: boolean
  reason?: string
  evidence?: Readonly<Record<string, unknown>>
}

export interface AgentVerificationRequest {
  presetId: string
  agentRunId: string
  turn: number
  candidateText: string
  calls: readonly unknown[]
  output?: unknown
}

export interface AgentVerifier {
  id: string
  verify(request: AgentVerificationRequest): AgentVerificationOutcome | Promise<AgentVerificationOutcome>
}

export interface TerminationService {
  register(verifier: AgentVerifier): () => void
  get(id: string): AgentVerifier | undefined
  ids(): readonly string[]
  defaultVerifierId(): string
}

export interface CompactionService {
  readonly enabled: boolean
  readonly budgetTokens: number
  readonly activeWindow: number
}

export interface AuditService {
  /** 尽力写入；失败只记录，不阻断调用。 */
  write(entry: HarnessAuditEntry): void
  /** 必须写入；失败时调用方应拒绝执行。 */
  writeRequired(entry: HarnessAuditEntry): void
}

/**
 * 审批结果闭集（1093 I-02）：与工具管道的 `ToolApprovalOutcome` 同值。
 * 本包不依赖能力包，这里是结构等价的独立声明，由宿主适配层对接。
 */
export type ConfirmOutcome =
  | 'allowed-once'
  | 'allowed-session'
  | 'rejected'
  | 'cancelled'
  | 'unavailable'

/**
 * 1135：结构化审批回复（可携带机器原因码，如超时 `timeout`）。
 * 字符串返回值仍合法（见 `ConfirmReply`），既有确认实现可不改。
 */
export interface ConfirmResult {
  outcome: ConfirmOutcome
  reason?: string
}

/** 1135：审批回复——兼容既有 5 值闭集字符串与结构化 `ConfirmResult`。 */
export type ConfirmReply = ConfirmOutcome | ConfirmResult

const CONFIRM_OUTCOMES: readonly ConfirmOutcome[] = [
  'allowed-once',
  'allowed-session',
  'rejected',
  'cancelled',
  'unavailable',
]

function isConfirmOutcome(value: unknown): value is ConfirmOutcome {
  return typeof value === 'string' && (CONFIRM_OUTCOMES as readonly string[]).includes(value)
}

/** 1135：把审批回复归一成结构化 `ConfirmResult`；非法输入回落 `unavailable`（失败关闭）。 */
export function normalizeConfirmReply(reply: unknown): ConfirmResult {
  if (typeof reply === 'string') {
    return isConfirmOutcome(reply) ? { outcome: reply } : { outcome: 'unavailable' }
  }
  if (typeof reply !== 'object' || reply === null || Array.isArray(reply)) {
    return { outcome: 'unavailable' }
  }
  const candidate = reply as { outcome?: unknown; reason?: unknown }
  if (!isConfirmOutcome(candidate.outcome)) return { outcome: 'unavailable' }
  const reason = typeof candidate.reason === 'string' ? candidate.reason.trim() : ''
  return reason ? { outcome: candidate.outcome, reason } : { outcome: candidate.outcome }
}

export interface ConfirmationRequest {
  /** 一次审批的唯一键：桌面渲染层凭它回传决策 */
  requestId: string
  /** 触发审批的工具 id（工具名随 toolId 由宿主解析） */
  toolId: string
  client: string
  skillId: string
  skillName: string
  prompt: string
  count: number
  ratio: string
  seed: string
  steps: number
  cfg: string
  referenceName?: string
  referenceBytes?: number
  reason: string
  sessionId?: string
  agentRunId?: string
  /** 1135：本次调用的有效风险等级（缺省按 `write`） */
  riskTier?: PolicyRiskTier
  /** 1135：是否允许会话放行；`send` 恒 false */
  sessionGrantAllowed?: boolean
}

export interface ConfirmService {
  request(request: ConfirmationRequest): Promise<ConfirmReply>
}

declare module 'cordis' {
  interface Context {
    auth?: AuthService
    audit?: AuditService
    confirm?: ConfirmService
    /** 1127（1119 B1）：内核根上下文提供的只读插件描述符目录与 fiber 状态投影。 */
    plugins?: HarnessPluginCatalog
    /** 1134：治理服务（policy-approval / termination-verifier / context-compaction 提供）。 */
    policy?: PolicyService
    termination?: TerminationService
    compaction?: CompactionService
  }
}
