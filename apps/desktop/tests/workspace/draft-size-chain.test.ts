import { describe, expect, test } from 'vitest'
import { prepareWorkflow } from '@/workspace/data/workflows'
import { resolveComposerDispatch } from '@/workspace/composerOwnership'
import { PromptDraftStore, draftGenerationRequest } from '@/workspace/promptDraft'
import { ratioOptionOf } from '@core'
import type { GenerationRequest, SkillGenerationConfig } from '@/workspace/types'

/**
 * 1108 I-03／方案验收 AC-07：出图尺寸的优先级链在**产物层**落地。
 *
 * 判定对象不是 `resolveSizePlan` 自己算了几何（那是 I-01 的纯函数用例），而是这条链装配出的
 * 请求经工作流编译后，空 Latent（`459:456`）的宽高是否变成**数字字面值**——若仍是 `['13', 0]`
 * 这种「连到分辨率选择器」的形制，说明像素根本没下发，出图尺寸由模板说了算而不是本轮结论。
 * 三态各一枚：模型值压过设置页／规则压过设置页／两腿皆空用设置页，另加一枚表外比例的负控。
 */

/** 设置页里维护的宽高（本轮两条腿都没给结论时的兜底，1108 裁定降为「仅兜底」）。 */
const SETTINGS_SIZE: SkillGenerationConfig = { width: 768, height: 1152 }
const SESSION_RATIO = '2:3'

function composeLikeRequest(promptText: string): GenerationRequest {
  return {
    mode: 't2i',
    prompt: promptText,
    count: 1,
    ratio: ratioOptionOf(SESSION_RATIO),
    negative: '',
    seed: '',
    steps: '',
    cfg: '',
    invocation: 'local',
    endpoint: 'http://127.0.0.1:8188',
    skillConfig: { ...SETTINGS_SIZE },
  }
}

function draftFor(promptText: string) {
  const store = new PromptDraftStore()
  const request = composeLikeRequest(promptText)
  const chain = resolveComposerDispatch({ ownership: 'free', agentId: null, skillId: request.mode, confirmed: false })
  const draft = store.begin('s1', request, chain)
  return { store, draft }
}

/** 空 Latent 的宽高必须是数字，不能是「连到分辨率选择器」的 `[nodeId, slot]` 形制。 */
function latentSize(graph: Record<string, { inputs: Record<string, unknown> }>) {
  const inputs = graph['459:456']!.inputs
  expect(inputs.width, '宽度仍是连线形制 ⇒ 本轮尺寸没下发到出图').toBeTypeOf('number')
  expect(inputs.height).toBeTypeOf('number')
  expect(Array.isArray(inputs.width)).toBe(false)
  return { width: inputs.width as number, height: inputs.height as number }
}

describe('1108 I-03：尺寸决定链的产物级断言', () => {
  test('两腿皆空（无指令信号、模型未返回）⇒ 用设置页宽高，卡片显示值同源', () => {
    const { draft } = draftFor('画一只在窗台上的橘猫')
    const ready = draftGenerationRequest(draft, 'organized')
    expect(draft.size).toBeUndefined()
    expect(ready.skillConfig).toMatchObject(SETTINGS_SIZE)
    expect(ready.ratio.ratio).toBe(SESSION_RATIO)
    const prepared = prepareWorkflow(ready)
    expect(latentSize(prepared.build())).toEqual({ width: 768, height: 1152 })
    expect(prepared.meta.resolution).toBe('768 × 1152')
  })

  test('消息指令命中「角色立绘 9/16 1080p」⇒ 规则腿压过设置页，两条出路同一结论', () => {
    const { store, draft } = draftFor('角色立绘 9/16 1080p')
    store.succeed('s1', draft.seq, { prompt: '立绘', negative: '', model: 'llama3.1:8b' })
    const ready = store.get('s1')!
    expect(ready.size).toMatchObject({ ratio: '9:16', tier: '1k', width: 1080, height: 1920 })
    for (const kind of ['organized', 'source'] as const) {
      const prepared = prepareWorkflow(draftGenerationRequest(ready, kind))
      expect(latentSize(prepared.build()), kind).toEqual({ width: 1080, height: 1920 })
      expect(prepared.meta.resolution, kind).toBe('1080 × 1920')
      expect(draftGenerationRequest(ready, kind).ratio.ratio, kind).toBe('9:16')
    }
  })

  test('整理链给出 16:9 / 2K ⇒ 模型值压过规则腿与设置页', () => {
    const { store, draft } = draftFor('角色立绘 9/16 1080p')
    store.succeed('s1', draft.seq, {
      prompt: '立绘',
      negative: '',
      model: 'llama3.1:8b',
      ratio: '16:9',
      tier: '2k',
    })
    const ready = store.get('s1')!
    expect(ready.size).toMatchObject({ ratio: '16:9', tier: '2k', width: 2560, height: 1440 })
    const prepared = prepareWorkflow(draftGenerationRequest(ready, 'organized'))
    expect(latentSize(prepared.build())).toEqual({ width: 2560, height: 1440 })
    expect(prepared.meta.resolution).toBe('2560 × 1440')
  })

  test('表外比例（4:5）不猜测：整轮无尺寸信号，仍落设置页', () => {
    const { draft } = draftFor('一张 4:5 的图片')
    expect(draft.size).toBeUndefined()
    const graph = prepareWorkflow(draftGenerationRequest(draft, 'organized')).build()
    expect(latentSize(graph)).toEqual({ width: 768, height: 1152 })
  })
})
