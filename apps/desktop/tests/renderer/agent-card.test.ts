import { describe, expect, test } from 'vitest'
import type { AgentRunSnapshot, AgentStepSnapshot } from '@desktop/shared/ipc'
import {
  agentAnswerOf,
  agentThinkingOf,
  applyAgentSnapshot,
  beginAgentMessage,
  isActiveAgentRun,
  isTerminalAgentRun,
  type AgentCardSeed,
} from '@/workspace/agentCard'

function step(overrides: Partial<AgentStepSnapshot> = {}): AgentStepSnapshot {
  return {
    stepId: 'st-1',
    key: 'extract',
    kind: 'skill',
    status: 'running',
    attempt: 1,
    ...overrides,
  }
}

function snapshot(overrides: Partial<AgentRunSnapshot> = {}): AgentRunSnapshot {
  return { agentRunId: 'run-1', presetId: 'agent-a', status: 'running', steps: [], ...overrides }
}

const seed: AgentCardSeed = {
  id: 'msg-1',
  time: '12:00',
  presetId: 'agent-a',
  agentName: '角色智能体',
  input: '章节正文',
}

describe('智能体卡片纯映射', () => {
  test('在途与终态口径互斥且覆盖全部状态', () => {
    expect(['queued', 'running', 'awaiting-confirmation'].every(isActiveAgentRun)).toBe(true)
    expect(['succeeded', 'partial', 'failed', 'cancelled', 'interrupted'].every(isTerminalAgentRun)).toBe(
      true,
    )
    expect(isTerminalAgentRun('awaiting-confirmation')).toBe(false)
    expect(isActiveAgentRun('interrupted')).toBe(false)
  })

  test('起始卡片按快照落定状态、步骤、产物图引用与确认门文案', () => {
    const card = beginAgentMessage({ ...seed, promptPresetIds: ['preset-hanfu'] }, snapshot({
      status: 'queued',
      steps: [
        step({
          key: 'forge',
          title: '主图生成',
          durationMs: 1_420,
          output: {
            images: [
              { index: 0, filename: 'a_0001.png', subfolder: '角色', type: 'png' },
              { index: 1, filename: 'a_0002.png' },
              { index: 0, filename: 'a_0001.png', subfolder: '角色', type: 'png' },
            ],
          },
        }),
        step({ key: 'gate', kind: 'gate', title: '设定确认', output: { confirmText: '确认按该设定出图？' } }),
      ],
      outputs: { structured: { name: '洛尘', appearance: '银发' } },
    }))

    expect(card.kind).toBe('agent')
    expect(card.status).toBe('queued')
    expect(card.agentRunId).toBe('run-1')
    expect(card.gateHint).toBe('确认按该设定出图？')
    expect(card.structured).toEqual({ name: '洛尘', appearance: '银发' })
    expect(card.promptPresetIds).toEqual(['preset-hanfu'])
    expect(card.steps.map((item) => item.title)).toEqual(['主图生成', '设定确认'])
    expect(card.steps[0]).toMatchObject({ durationMs: 1_420 })
    // 同名同序号只保留一份；无 subfolder 的条目不带上行字段
    expect(card.images).toEqual([
      { index: 0, filename: 'a_0001.png', subfolder: '角色', type: 'png' },
      { index: 1, filename: 'a_0002.png' },
    ])
  })

  test('缺文件名的输出条目忽略，无标题步骤回落 key，非对象结构化结果不落卡', () => {
    const card = beginAgentMessage(seed, snapshot({
      steps: [step({ key: 'persist', title: undefined, output: { images: [{ index: 0 }, null, { filename: '' }] } })],
      outputs: { structured: ['不是对象'] },
    }))
    expect(card.images).toEqual([])
    expect(card.steps[0]!.title).toBe('persist')
    expect(card.steps[0]!.durationMs).toBeUndefined()
    expect(card.structured).toBeUndefined()
    expect(card.gateHint).toBeUndefined()
  })

  test('快照无实质变化时复用原对象，避免会话流无谓重渲染', () => {
    const first = beginAgentMessage(seed, snapshot({
      steps: [step({ key: 'forge', status: 'running', output: { images: [{ index: 0, filename: 'a.png' }] } })],
    }))
    const same = applyAgentSnapshot(first, snapshot({
      steps: [step({ key: 'forge', status: 'running', output: { images: [{ index: 0, filename: 'a.png' }] } })],
    }))
    expect(same).toBe(first)
  })

  test('步骤推进或新增产物图时并入新对象并带上运行级错误', () => {
    const first = beginAgentMessage(seed, snapshot({
      steps: [step({ key: 'forge', status: 'running', output: { images: [{ index: 0, filename: 'a.png' }] } })],
    }))
    const next = applyAgentSnapshot(first, snapshot({
      status: 'partial',
      steps: [
        step({
          key: 'forge',
          status: 'succeeded',
          output: { images: [{ index: 0, filename: 'a.png' }, { index: 1, filename: 'b.png' }] },
        }),
      ],
      error: { code: 'engine_offline', message: 'ComfyUI 连接中断' },
    }))
    expect(next).not.toBe(first)
    expect(next.status).toBe('partial')
    expect(next.error).toBe('ComfyUI 连接中断')
    expect(next.images.map((item) => item.filename)).toEqual(['a.png', 'b.png'])
    // 原对象不被改写，会话流仍持有旧引用
    expect(first.status).toBe('running')
    expect(first.images).toHaveLength(1)
  })

  test('不属于该卡片的运行快照直接忽略', () => {
    const card = beginAgentMessage(seed, snapshot())
    expect(applyAgentSnapshot(card, snapshot({ agentRunId: 'run-other', status: 'succeeded' }))).toBe(card)
  })

  test('1114 I-08：结算步 output 的正文／推理／未完整并入步骤档，缺席即不写键', () => {
    const card = beginAgentMessage(seed, snapshot({
      steps: [
        step({ stepId: 'st-1', key: 'turn-1', kind: 'llm', status: 'succeeded', output: { calls: 2, sawBlock: false } }),
        step({
          stepId: 'st-2',
          key: 'turn-2',
          kind: 'llm',
          status: 'succeeded',
          output: { text: '最终回复', reasoning: '先想清楚再答', incomplete: true },
        }),
        step({ stepId: 'st-3', key: 'turn-3', kind: 'llm', status: 'succeeded', output: { text: '', reasoning: '' } }),
      ],
    }))
    expect(card.steps[0]!.stepId).toBe('st-1')
    expect(card.steps[0], '带工具调用的轮次不写正文').not.toHaveProperty('text')
    expect(card.steps[1]).toMatchObject({ text: '最终回复', reasoning: '先想清楚再答', incomplete: true })
    // 空串不得落成键——AC-09 的「无空壳、无占位文案」靠这一条从源头兜住
    expect(card.steps[2]).not.toHaveProperty('text')
    expect(card.steps[2]).not.toHaveProperty('reasoning')
    expect(card.steps[2]).not.toHaveProperty('incomplete')
  })

  test('1114 AC-08：气泡取最后一步携带的正文，思考区取推理原文', () => {
    const card = beginAgentMessage(seed, snapshot({
      status: 'succeeded',
      steps: [
        step({ key: 'turn-1', kind: 'llm', status: 'succeeded', output: { text: '更早的一轮' } }),
        step({ key: 'turn-2', kind: 'llm', status: 'succeeded', output: { text: '## 结论\n够了', reasoning: '推理原文' } }),
      ],
    }))
    expect(agentAnswerOf(card)).toEqual({ text: '## 结论\n够了', incomplete: false, pending: false })
    expect(agentThinkingOf(card)).toBe('推理原文')
  })

  test('1114 FE-03：结算记录到达即校平增量读数；记录缺席才用兜底并标 pending', () => {
    const settled = beginAgentMessage(seed, snapshot({
      status: 'succeeded',
      steps: [step({ key: 'turn-1', kind: 'llm', status: 'succeeded', output: { text: '终稿全文' } })],
    }))
    expect(agentAnswerOf(settled, { stepId: 'st-1', text: '终稿全文还要更长', reasoning: '' })).toEqual({
      text: '终稿全文',
      incomplete: false,
      pending: false,
    })

    const running = beginAgentMessage(seed, snapshot({
      steps: [step({ key: 'turn-1', kind: 'llm', status: 'running' })],
    }))
    expect(agentAnswerOf(running, { stepId: 'st-1', text: '正在长', reasoning: '在想' })).toEqual({
      text: '正在长',
      incomplete: false,
      pending: true,
    })
    expect(agentThinkingOf(running, { stepId: 'st-1', text: '正在长', reasoning: '在想' })).toBe('在想')
    // 两枚来源都空 ⇒ null：整块不渲染，不留空壳
    expect(agentAnswerOf(running)).toBeNull()
    expect(agentThinkingOf(running)).toBeNull()
  })

  test('1114 R-12／D-05：取消留下的半截正文带 incomplete，不静默消失', () => {
    const card = beginAgentMessage(seed, snapshot({
      status: 'cancelled',
      steps: [
        step({
          key: 'turn-1',
          kind: 'llm',
          status: 'cancelled',
          output: { calls: 0, sawBlock: false, text: '只写了半句', incomplete: true },
        }),
      ],
    }))
    expect(agentAnswerOf(card)).toEqual({ text: '只写了半句', incomplete: true, pending: false })
  })

  /**
   * 1114 D-14（用户 2026-12-17 拍板「补正文气泡」）改写本条：原形制是自由创作链的结算只写
   * `suggestion`、无 `output.text`，`agent-artist` 因此只有思考区没有正文（`expect(agentAnswerOf(card)).toBeNull()`）；
   * 现形制是链侧补写与卡片同源的 `text`，投影读到的就是两枚并存。渲染层不为此加特例——它只认 `output.text`。
   */
  test('1114 D-14：`agent-artist` 结算带正文时气泡与思考区并存，旧落盘行（无 text）不凭空造气泡', () => {
    const withText = beginAgentMessage(seed, snapshot({
      status: 'succeeded',
      steps: [
        step({
          key: 'analyze',
          kind: 'llm',
          status: 'succeeded',
          output: {
            text: '正向：p\n总结：s',
            suggestion: { positive: 'p', summary: 's' },
            reasoning: '分析过程',
          },
        }),
      ],
    }))
    expect(agentAnswerOf(withText)).toEqual({ text: '正向：p\n总结：s', incomplete: false, pending: false })
    expect(agentThinkingOf(withText)).toBe('分析过程')

    // 本批之前落库的运行仍只有 `suggestion`：投影不得替它编一段正文出来
    const legacy = beginAgentMessage(seed, snapshot({
      status: 'succeeded',
      steps: [
        step({
          key: 'analyze',
          kind: 'llm',
          status: 'succeeded',
          output: { suggestion: { positive: 'p', summary: 's' }, reasoning: '分析过程' },
        }),
      ],
    }))
    expect(agentAnswerOf(legacy)).toBeNull()
    expect(agentThinkingOf(legacy)).toBe('分析过程')
  })

  test('1114 I-08：只有正文变化（状态未动）也要产出新对象，否则气泡停在上一帧', () => {
    const first = beginAgentMessage(seed, snapshot({
      steps: [step({ key: 'turn-1', kind: 'llm', status: 'succeeded', output: { text: '第一段' } })],
    }))
    const next = applyAgentSnapshot(first, snapshot({
      steps: [step({ key: 'turn-1', kind: 'llm', status: 'succeeded', output: { text: '第一段补完了' } })],
    }))
    expect(next).not.toBe(first)
    expect(next.steps[0]!.text).toBe('第一段补完了')
    expect(applyAgentSnapshot(next, snapshot({
      steps: [step({ key: 'turn-1', kind: 'llm', status: 'succeeded', output: { text: '第一段补完了' } })],
    }))).toBe(next)
  })
})
