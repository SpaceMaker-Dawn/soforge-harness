import { describe, expect, test } from 'vitest'
import type { GenerationRequest } from '@desktop/shared/workspace'
import { resolveComposerDispatch, type ComposerDispatchPlan } from '@/workspace/composerOwnership'
import {
  draftGenerationRequest,
  parsePromptDraftCommand,
  PromptDraftStore,
} from '@/workspace/promptDraft'

/**
 * 1089 第三批（B1）：`PromptDraftStore.begin` 的决策链改为**必填**（缺省链会默认「确认即放行」，
 * 属 fail-open）。测试显式复刻提交面的未确认解析，不再依赖生产代码的缺省值。
 * 1114 D-01：入参键 `mode` 随形态轴退场换成归属轴 `ownership`（值域只剩 `agent | free`，本夹具取 `free`）；
 * `skillId: req.mode` 是技能位、与被退场的形态轴无关，按 1114 口径原样保留。
 */
function unconfirmedChain(req: GenerationRequest): ComposerDispatchPlan {
  return resolveComposerDispatch({
    ownership: 'free',
    agentId: null,
    skillId: req.mode,
    confirmed: false,
  })
}

function request(prompt = '银发少女，汉服，庭院逆光'): GenerationRequest {
  return {
    mode: 't2i',
    prompt,
    count: 2,
    ratio: { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' },
    negative: '',
    seed: '',
    steps: '',
    cfg: '',
    invocation: 'local',
    endpoint: '',
  }
}

describe('1080 确认文字指令解析', () => {
  test('确认类词整句命中，允许结尾标点', () => {
    for (const text of [
      '确认',
      '继续',
      '开始执行',
      '开始生成',
      '开始生图',
      '确认生成',
      '生成',
      '开始',
      '開始',
      '执行',
      '執行',
      '可以',
      '確認',
      '繼續',
      '開始執行',
      'confirm',
      'Proceed',
      'go ahead',
      'GENERATE',
      '好',
      '好的',
      '확인',
      'bestätigen',
      ' 确认 ',
      '继续！',
      '开始生成。',
    ]) {
      expect(parsePromptDraftCommand(text)).toBe('confirm')
    }
  })

  test('2026-12-13：新增的「开始 / 执行」只在整句时命中，带宾语的创作长句仍按普通输入提交', () => {
    // 整句匹配（trim + 去尾标点）语义没动：这三条正是"若改成包含匹配就会立刻误判"的句子。
    for (const text of ['开始生成一张竖构图的古风角色', '执行三段档案工作流', '开始吧，先出三视图', '执行一次参考图编辑']) {
      expect(parsePromptDraftCommand(text)).toBeNull()
    }
    for (const text of ['开始！', '執行。', ' 执行 ', '開始，']) {
      expect(parsePromptDraftCommand(text)).toBe('confirm')
    }
  })

  test('取消类词整句命中', () => {
    for (const text of ['取消', '放弃', '放棄', 'cancel', 'Discard', '취소', 'abbrechen', '取消！', ' 放弃 。']) {
      expect(parsePromptDraftCommand(text)).toBe('cancel')
    }
  })

  test('非整句或无草稿语义的文本不命中', () => {
    // 2026-12-13：'开始' 从本例移入上一例——用户口径把单独的「开始 / 执行」也算确认字样。
    // 整句匹配语义不变，所以带宾语的创作长句（下面两条与上一例的长句）仍不命中。
    for (const text of ['确认一下构图', '继续优化光影', '取消参考图', 'hello', '', '开始生成一张竖构图的古风角色', '生成一个场景']) {
      expect(parsePromptDraftCommand(text)).toBeNull()
    }
  })
})

describe('1080 草稿状态机', () => {
  test('开始整理后返回 organizing 草稿并记录原文快照', () => {
    const store = new PromptDraftStore()
    const draft = store.begin('s1', request(), unconfirmedChain(request()))
    expect(draft.status).toBe('organizing')
    expect(draft.source).toBe('银发少女，汉服，庭院逆光')
    expect(draft.seq).toBe(1)
    expect(store.get('s1')).toBe(draft)
    expect(store.get('other')).toBeUndefined()
    expect(store.get(null)).toBeUndefined()
  })

  test('整理成功进入 ready 并携带意图、正/反向文本与模型名', () => {
    const store = new PromptDraftStore()
    const draft = store.begin('s1', request(), unconfirmedChain(request()))
    const intent = { subject: '银发少女', scene: '庭院', lighting: '逆光' }
    expect(
      store.succeed('s1', draft.seq, {
        prompt: 'silver hair girl, hanfu',
        negative: 'low quality, blurry',
        intent,
        model: 'deepseek-chat',
      }),
    ).toBe(true)
    const current = store.get('s1')
    expect(current?.status).toBe('ready')
    expect(current?.prompt).toBe('silver hair girl, hanfu')
    expect(current?.negative).toBe('low quality, blurry')
    expect(current?.intent).toEqual(intent)
    expect(current?.model).toBe('deepseek-chat')
    expect(current?.error).toBeUndefined()
  })

  test('模型未返回反向提示词时保留输入框已有值', () => {
    const store = new PromptDraftStore()
    const draft = store.begin('s1', { ...request(), negative: '畸形手' }, unconfirmedChain({ ...request(), negative: '畸形手' }))
    store.succeed('s1', draft.seq, { prompt: 'p', model: 'm' })
    expect(store.get('s1')?.negative).toBe('畸形手')
  })

  test('整理失败进入 failed 并保留错误码与原文', () => {
    const store = new PromptDraftStore()
    const draft = store.begin('s1', request(), unconfirmedChain(request()))
    expect(
      store.fail('s1', draft.seq, { code: 'not_configured', message: '模型未配置' }),
    ).toBe(true)
    const current = store.get('s1')
    expect(current?.status).toBe('failed')
    expect(current?.prompt).toBe('')
    expect(current?.error?.code).toBe('not_configured')
    expect(current?.source).toBe('银发少女，汉服，庭院逆光')
  })

  test('再次提交替换旧草稿，过期响应按序号丢弃', () => {
    const store = new PromptDraftStore()
    const first = store.begin('s1', request('第一版'), unconfirmedChain(request('第一版')))
    const second = store.begin('s1', request('第二版'), unconfirmedChain(request('第二版')))
    expect(second.seq).toBe(first.seq + 1)
    expect(store.succeed('s1', first.seq, { prompt: '旧结果', model: 'm' })).toBe(false)
    expect(store.fail('s1', first.seq, { code: 'timeout', message: '超时' })).toBe(false)
    const current = store.get('s1')
    expect(current?.seq).toBe(second.seq)
    expect(current?.status).toBe('organizing')
    expect(current?.source).toBe('第二版')
    expect(store.succeed('s1', second.seq, { prompt: '新结果', model: 'm' })).toBe(true)
    expect(store.get('s1')?.prompt).toBe('新结果')
  })

  test('重试整理重新进入 organizing 并递增序号', () => {
    const store = new PromptDraftStore()
    const first = store.begin('s1', request(), unconfirmedChain(request()))
    store.fail('s1', first.seq, { code: 'timeout', message: '超时' })
    const retry = store.begin('s1', store.get('s1')!.request, unconfirmedChain(store.get('s1')!.request))
    expect(retry.seq).toBe(first.seq + 1)
    expect(retry.status).toBe('organizing')
    expect(store.succeed('s1', first.seq, { prompt: '旧', model: 'm' })).toBe(false)
    expect(store.succeed('s1', retry.seq, { prompt: '新', model: 'm' })).toBe(true)
  })

  test('2026-12-13：总结随整理结果落卡；模型没给就是空串，不残留上一轮', () => {
    const store = new PromptDraftStore()
    const draft = store.begin('s1', request(), unconfirmedChain(request()))
    expect(draft.summary).toBe('')
    store.succeed('s1', draft.seq, {
      prompt: 'p',
      summary: '  补齐了头身比与背景口径  ',
      model: 'm',
    })
    expect(store.get('s1')?.summary).toBe('补齐了头身比与背景口径')
    const next = store.begin('s1', request(), unconfirmedChain(request()))
    expect(next.summary).toBe('')
    store.succeed('s1', next.seq, { prompt: 'p2', model: 'm' })
    expect(store.get('s1')?.summary).toBe('')
  })

  test('2026-12-13：origin / ruleCause 只说本轮做了什么——重放不认领整理，规则卡必带成因', () => {
    const store = new PromptDraftStore()
    // ① 不传 origin（重放链 `seedDraftFromSource` 的入参形状）：成因字段整组留空，
    //    卡片据此既不显「规则整理」标识、也不给「重试整理」——重放认领整理就是谎报本轮走过模型
    const replay = store.begin('s1', request(), unconfirmedChain(request()))
    store.succeed('s1', replay.seq, { prompt: '原样', negative: '水印', model: '' })
    expect(store.get('s1')?.origin).toBeUndefined()
    expect(store.get('s1')?.ruleCause).toBeUndefined()
    // ② 规则整理且未给成因＝用户显式关闭 ⇒ 落 'off'（ready 态据此**不给**重试入口）
    const off = store.begin('s1', request(), unconfirmedChain(request()))
    store.succeed('s1', off.seq, { prompt: 'p', model: '', origin: 'rule' })
    expect(store.get('s1')?.ruleCause).toBe('off')
    // ③ 自动降级：成因码原样留在 ready 卡上（重试入口与「未配置模型」指引都读它）
    const downgraded = store.begin('s1', request(), unconfirmedChain(request()))
    store.succeed('s1', downgraded.seq, {
      prompt: 'p',
      model: '',
      origin: 'rule',
      ruleCause: 'not_configured',
    })
    expect(store.get('s1')?.ruleCause).toBe('not_configured')
    // ④ 走过模型时不得残留成因：`origin: 'llm'` 一律把 ruleCause 清空，
    //    否则「重试整理」会挂在一枚本轮真用了模型的卡上
    const llm = store.begin('s1', request(), unconfirmedChain(request()))
    store.succeed('s1', llm.seq, { prompt: 'p', model: 'm', origin: 'rule', ruleCause: 'timeout' })
    const succeeded = store.begin('s1', request(), unconfirmedChain(request()))
    store.succeed('s1', succeeded.seq, { prompt: 'p2', model: 'm', origin: 'llm' })
    expect(store.get('s1')?.origin).toBe('llm')
    expect(store.get('s1')?.ruleCause, 'llm 轮次残留规则成因').toBeUndefined()
  })

  test('取消移除草稿，不产生任何生成请求', () => {
    const store = new PromptDraftStore()
    store.begin('s1', request(), unconfirmedChain(request()))
    expect(store.remove('s1')?.status).toBe('organizing')
    expect(store.get('s1')).toBeUndefined()
    expect(store.remove('s1')).toBeUndefined()
    expect(store.succeed('s1', 1, { prompt: 'p', model: 'm' })).toBe(false)
  })

  test('清空全部草稿（账号切换/登出）', () => {
    const store = new PromptDraftStore()
    store.begin('s1', request(), unconfirmedChain(request()))
    store.begin('s2', request(), unconfirmedChain(request()))
    store.clearAll()
    expect(store.get('s1')).toBeUndefined()
    expect(store.get('s2')).toBeUndefined()
    const fresh = store.begin('s1', request(), unconfirmedChain(request()))
    expect(fresh.seq).toBe(1)
  })

  test('确认把整理后的正向/反向写入请求，来源支保留用户原文与负向', () => {
    const store = new PromptDraftStore()
    const draft = store.begin('s1', { ...request('原始创作要求'), negative: '畸形手' }, unconfirmedChain({ ...request('原始创作要求'), negative: '畸形手' }))
    store.succeed('s1', draft.seq, {
      prompt: 'organized prompt',
      negative: 'low quality, blurry',
      model: 'm',
    })
    const ready = store.get('s1')!
    const organized = draftGenerationRequest(ready, 'organized')
    expect(organized.prompt).toBe('organized prompt')
    expect(organized.negative).toBe('low quality, blurry')
    expect(organized.count).toBe(2)
    expect(organized.mode).toBe('t2i')
    const source = draftGenerationRequest(ready, 'source')
    expect(source.prompt).toBe('原始创作要求')
    expect(source.negative).toBe('畸形手')
    expect(source).not.toBe(ready.request)
  })
})
