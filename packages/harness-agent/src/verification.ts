import type { AgentPresetDescriptor } from '@soforge/harness-protocol'
import { AgentError } from './preset.ts'

/**
 * 1134 I-11（D-05）：终态验证器契约。
 *
 * 完成候选不再仅凭「一轮无工具调用」直接标成功：循环必须在收口前调用执行器解析出的验证器，
 * 通过才返回 `completed`（执行器写 `terminationReason:'verified'` 与验证器证据）。
 * 验证器注册表是纯数据结构；宿主经 `ctx.termination` 注入实现，内置 `default-no-tool-call` 保底。
 */

export const DEFAULT_VERIFIER_ID = 'default-no-tool-call'

export interface AgentVerifyRequest {
  presetId: string
  agentRunId: string
  turn: number
  candidateText: string
  calls: readonly unknown[]
  output?: unknown
}

export interface AgentVerifyOutcome {
  passed: boolean
  retryable?: boolean
  reason?: string
  evidence?: Record<string, unknown>
}

export interface AgentVerifier {
  id: string
  verify(request: AgentVerifyRequest): AgentVerifyOutcome | Promise<AgentVerifyOutcome>
}

/** 1134：执行器消费的最小验证器查询面（宿主 `ctx.termination` 经适配器满足）。 */
export interface AgentVerifierLookup {
  get(id: string): AgentVerifier | undefined
  /** 动态默认验证器 id；缺省回退 `DEFAULT_VERIFIER_ID`。 */
  defaultVerifierId?(): string
}

export class AgentVerifierRegistry implements AgentVerifierLookup {
  readonly #verifiers = new Map<string, AgentVerifier>()

  /** 注册验证器；id 必须为非空字符串且不可重复（重复即拒绝，避免后注册者静默覆盖治理验证器）。 */
  register(verifier: AgentVerifier): () => void {
    if (!verifier || typeof verifier !== 'object') {
      throw new AgentError('invalid_arguments', '验证器必须是对象')
    }
    if (typeof verifier.id !== 'string' || !verifier.id.trim()) {
      throw new AgentError('invalid_arguments', '验证器 id 必须是非空字符串')
    }
    const id = verifier.id.trim()
    if (typeof verifier.verify !== 'function') {
      throw new AgentError('invalid_arguments', `验证器 ${id} 缺少 verify 方法`)
    }
    if (this.#verifiers.has(id)) {
      throw new AgentError('invalid_arguments', `验证器 id 重复：${id}`)
    }
    this.#verifiers.set(id, { id, verify: verifier.verify.bind(verifier) })
    return () => {
      if (this.#verifiers.get(id)?.id === id) this.#verifiers.delete(id)
    }
  }

  get(id: string): AgentVerifier | undefined {
    return this.#verifiers.get(id)
  }

  ids(): readonly string[] {
    return [...this.#verifiers.keys()]
  }

  defaultVerifierId(): string {
    return DEFAULT_VERIFIER_ID
  }
}

/**
 * 内置默认验证器：候选轮无工具调用即通过；携带调用则判可重试失败（要求模型给出无调用的最终回复）。
 * `exit_plan_mode` 这类已由工具成功结算的完成候选在循环侧以空调用列表提交，因此默认可通过。
 */
export const DEFAULT_NO_TOOL_CALL_VERIFIER: AgentVerifier = {
  id: DEFAULT_VERIFIER_ID,
  verify(request: AgentVerifyRequest): AgentVerifyOutcome {
    if (request.calls.length === 0) {
      return {
        passed: true,
        evidence: {
          verifier: DEFAULT_VERIFIER_ID,
          checked: 'no-tool-call',
          turn: request.turn,
          candidateChars: request.candidateText.length,
        },
      }
    }
    return {
      passed: false,
      retryable: true,
      reason: `完成轮不允许携带工具调用（收到 ${request.calls.length} 个）`,
    }
  },
}

/** 构造带内置默认验证器的注册表（测试/无宿主装配时的最小可用面）。 */
export function createDefaultVerifierRegistry(): AgentVerifierRegistry {
  const registry = new AgentVerifierRegistry()
  registry.register(DEFAULT_NO_TOOL_CALL_VERIFIER)
  return registry
}

/** 从预设描述符解析验证器 id 的回退名（描述符声明为空时回退默认，不把空串当 id）。 */
export function verifierIdOfDescriptor(descriptor: Pick<AgentPresetDescriptor, 'verifierId'>): string {
  const declared = typeof descriptor.verifierId === 'string' ? descriptor.verifierId.trim() : ''
  return declared || DEFAULT_VERIFIER_ID
}
