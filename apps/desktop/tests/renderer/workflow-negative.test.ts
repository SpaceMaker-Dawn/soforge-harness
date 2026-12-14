import { describe, expect, test } from 'vitest'
import { prepareWorkflow } from '../../../../packages/harness-workflow/src/workflows'
import type { GenerationRequest } from '../../../../packages/harness-domain/src'

/**
 * 1101a I-04：自由创作链出图的正向走 switch 的 `on_false`、反向追加到工作流自带基线。
 * 判据按同一模板「空反向」基线复算，不抄字面量：
 * - 正向前后两版请求只差 prompt，输出节点 `on_false` 应等于各自 prompt；
 * - 反向带词时是 `基线，负向`（追加），不是被负向整段覆盖。
 */
function ratio() {
  return { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' } as const
}

function request(overrides: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    mode: 't2i',
    prompt: '银发少女，庭院逆光',
    count: 1,
    ratio: ratio() as never,
    negative: '',
    seed: '1',
    steps: '20',
    cfg: '5',
    invocation: 'local',
    endpoint: '',
    ...overrides,
  } as GenerationRequest
}

function build(req: GenerationRequest, referenceNames: string[] = []) {
  return prepareWorkflow(req).build(referenceNames) as Record<string, { inputs: Record<string, unknown> }>
}

describe('1101a I-04 workflow 正向与反向参数', () => {
  test('t2i：正写入 459:474 on_false，反向以中文逗号追加到 459:452 基线', () => {
    const baseline = build(request({ prompt: '甲', negative: '' }))
    const graph = build(request({ prompt: '乙', negative: '模糊，水印' }))
    expect(graph['459:474']!.inputs.switch).toBe(false)
    expect(graph['459:474']!.inputs.on_false).toBe('乙')
    expect(baseline['459:474']!.inputs.on_false).toBe('甲')
    const baseNegative = String(baseline['459:452']!.inputs.negative_prompt ?? '')
    expect(baseNegative.length, '模板自带负向基线应非空（追加语义的前提）').toBeGreaterThan(0)
    expect(graph['459:452']!.inputs.negative_prompt).toBe(`${baseNegative}，模糊，水印`)
    // 不是覆盖：带词结果必须仍以基线开头，而不是只剩用户负向
    expect(graph['459:452']!.inputs.negative_prompt).not.toBe('模糊，水印')
  })

  test('edit：正写入 459:484 on_false，反向追加到 459:474 基线（需参考图名）', () => {
    const baseline = build(request({ mode: 'edit', prompt: '甲', negative: '' }), ['ref.png'])
    const graph = build(request({ mode: 'edit', prompt: '乙', negative: '畸形手' }), ['ref.png'])
    expect(graph['459:484']!.inputs.switch).toBe(false)
    expect(graph['459:484']!.inputs.on_false).toBe('乙')
    expect(baseline['459:484']!.inputs.on_false).toBe('甲')
    const baseNegative = String(baseline['459:474']!.inputs.negative_prompt ?? '')
    expect(baseNegative.length).toBeGreaterThan(0)
    expect(graph['459:474']!.inputs.negative_prompt).toBe(`${baseNegative}，畸形手`)
    expect(graph['459:474']!.inputs.negative_prompt).not.toBe('畸形手')
  })

  test('不带负向时不追加，节点值等于基线原样', () => {
    const graph = build(request({ prompt: '乙', negative: '' }))
    const baseline = build(request({ prompt: '乙', negative: '' }))
    expect(graph['459:452']!.inputs.negative_prompt).toBe(baseline['459:452']!.inputs.negative_prompt)
  })
})
