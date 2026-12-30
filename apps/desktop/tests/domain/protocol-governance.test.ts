import { describe, expect, it } from 'vitest'
import {
  AGENT_TERMINATION_REASONS,
  isAgentTerminationReason,
  type AgentPresetDescriptor,
  type AgentRunParams,
  type AgentRunSnapshot,
} from '@soforge/harness-protocol'

/**
 * 1134 协议层：终态原因闭集、验证器证据字段与运行参数覆盖的纯类型/守卫面。
 */
describe('1134 协议：运行终态原因与验证器字段', () => {
  it('AGENT_TERMINATION_REASONS 恰为四值闭集且守卫只放行四值', () => {
    expect(AGENT_TERMINATION_REASONS).toEqual([
      'verified',
      'budget_exhausted',
      'circuit_broken',
      'human_required',
    ])
    for (const value of AGENT_TERMINATION_REASONS) {
      expect(isAgentTerminationReason(value), value).toBe(true)
    }
    for (const value of ['', 'VERIFIED', 'cancelled', 'interrupted', 'verified ', null, undefined, 0, {}]) {
      expect(isAgentTerminationReason(value), String(value)).toBe(false)
    }
  })

  it('快照/预设/运行参数接受 1134 可选字段且保持既有必填形状', () => {
    const snapshot: AgentRunSnapshot = {
      agentRunId: 'run-1',
      presetId: 'agent-storyboard',
      status: 'succeeded',
      steps: [],
      terminationReason: 'verified',
      verifierId: 'default-no-tool-call',
      evidence: { verifier: 'default-no-tool-call', checked: 'no-tool-call', turn: 1, candidateChars: 4 },
    }
    expect(snapshot.terminationReason).toBe('verified')
    expect(snapshot.verifierId).toBe('default-no-tool-call')
    expect(snapshot.evidence).toMatchObject({ checked: 'no-tool-call' })

    const preset = { verifierId: 'v-hard' } as Pick<AgentPresetDescriptor, 'verifierId'>
    const params: AgentRunParams = {
      presetId: 'p',
      input: { instruction: 'do it' },
      requestId: 'req-1',
      verifierId: 'v-hard',
    }
    expect(preset.verifierId).toBe('v-hard')
    expect(params.verifierId).toBe('v-hard')
  })
})
