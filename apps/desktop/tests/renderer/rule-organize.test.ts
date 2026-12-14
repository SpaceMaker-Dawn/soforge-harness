import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { ruleOrganizeDraft } from '@/workspace/ruleOrganize'

/**
 * 2026-12-13（用户口径「统一走 LLM；显式关闭时也要给模拟回答」）：确认卡内容的**确定性规则整理**单测。
 *
 * 这一节钉的是「兑底说了什么真话」：正向逐字含原文、反向是缺陷词条的并集、总结不在这里组。
 * 界面侧（`rule` 标识、重试入口、降级不落死胡同）在
 * `workspace-view-hydrate-send-dom.test.tsx` 的 2026-12-13 D 节用例里从真入口点验。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const SOURCE_PATH = join(ROOT, 'apps/desktop/src/renderer/src/workspace/ruleOrganize.ts')
/**
 * 判据对象是**代码**，不是文档：本模块的头注释里就写着「不得 import `host/`」「不 import i18n」，
 * 直接扫原文会让红线说明本身命中（写这条锁的人第一次跑就撞）。故先剥块注释与行注释再扫。
 */
function codeOnly(): string {
  return readFileSync(SOURCE_PATH, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '')
}

/** 用户在本轮给的原句：三段样例与单测同源，避免「测试造一句、界面上另一句」 */
const SAMPLE = '我需要生成一个性感身材的古风女性角色'

describe('2026-12-13 规则整理：跨层与确定性红线', () => {
  test('模块零运行时依赖：不 import、不 require，尤其不引宿主整理面', () => {
    const code = codeOnly()
    expect(code).not.toMatch(/\bimport\b/)
    expect(code).not.toMatch(/\brequire\(/)
    for (const forbidden of ['@host', 'host/', 'prompt-organize', '@/i18n', 'mergeNegativeTerms']) {
      expect(code, `规则整理出现了 ${forbidden}`).not.toContain(forbidden)
    }
  })

  test('不读时间、不用随机、不发网络、不碰存储——同输入必同输出的来源是"没有输入外的状态"', () => {
    const code = codeOnly()
    for (const token of ['Date.', 'Math.random', 'fetch(', 'localStorage', 'await ']) {
      expect(code, `规则整理出现了 ${token}`).not.toContain(token)
    }
  })

  test('同输入连调三次全等', () => {
    const input = { prompt: SAMPLE, negative: '低质量，模糊', mode: 'archive' }
    const first = ruleOrganizeDraft(input)
    expect(ruleOrganizeDraft(input)).toEqual(first)
    expect(ruleOrganizeDraft({ ...input })).toEqual(first)
  })

  test('返回形状只有正向与反向：总结句归 i18n 词条、意图七字段留空（规不得假装理解）', () => {
    expect(Object.keys(ruleOrganizeDraft({ prompt: SAMPLE })).sort()).toEqual(['negative', 'prompt'])
  })
})

describe('2026-12-13 规则整理：正向 = 原文逐字保留 + 形态通用词', () => {
  test('用户原文整段在前；正文里的逗号不被拆条去重（那是改写用户的话）', () => {
    const result = ruleOrganizeDraft({ prompt: '  古风，人像，古风。 ', mode: 't2i' })
    expect(result.prompt.startsWith('古风，人像，古风'), result.prompt).toBe(true)
    expect(result.prompt.match(/古风/g)?.length).toBe(2)
    expect(result.prompt.endsWith('。'), '句末标点尾巴该剥掉').toBe(false)
  })

  test('样例句（t2i）成品：原文 + 四枚通用画质词，不含题材猜测', () => {
    const result = ruleOrganizeDraft({ prompt: SAMPLE, mode: 't2i' })
    expect(result.prompt).toBe(`${SAMPLE}，高质量，细节丰富，构图完整，光影自然`)
    const appended = result.prompt.replace(SAMPLE, '')
    for (const guessed of ['人体结构', '手指', '五官', '性感', '汉服']) {
      expect(appended, `追加词里出现了题材猜测 ${guessed}`).not.toContain(guessed)
    }
  })

  test('形态分支只吃注册表里那两枚（edit / archive），其余形态只加通用词', () => {
    const edit = ruleOrganizeDraft({ prompt: SAMPLE, mode: 'edit' }).prompt
    /**
     * 2026-12-14 必修 3（原/新对比）：原断言是 `expect(edit).toContain('保持原图人物与构图')`，
     * 本轮把它从 `MODE_QUALITY_TERMS.edit` 撤掉——宿主对同一形态的口径是让模型自己分辨保留项与
     * 改动项（`host/src/main/prompt-organize.ts` 的 `MODE_HINTS.edit`），规则面替用户断言「保持原图人物」
     * 会在「把人物换成一只猫」这类要求上直接与用户对立（＝规则假装理解）。判据换成缺席锁。
     */
    expect(edit, 'edit 形态重新追加了保留断言').not.toMatch(/保持(原图|人物|构图|设定)/)
    expect(edit).toContain('改动区域自然过渡')
    const archive = ruleOrganizeDraft({ prompt: SAMPLE, mode: 'archive' }).prompt
    expect(archive).toContain('角色一致性')
    expect(archive).toContain('三视角结构可用')
    // 未列出的形态（含自定义工作流）不编造专属要求——口径对齐宿主 MODE_HINTS：那里也只说槽位落点
    for (const mode of ['t2i', 'custom-anything', '', undefined]) {
      const plain = ruleOrganizeDraft({ prompt: SAMPLE, mode }).prompt
      expect(plain, `形态 ${String(mode)} 串到了别的形态的结构词`).not.toContain('角色一致性')
      expect(plain).not.toMatch(/保持(原图|人物|构图|设定)/)
    }
  })

  /**
   * 2026-12-14 必修 3：edit 形态的保留断言与用户的改动要求同源冲突——这条用例就是那条撤掉的
   * `toContain` 的反面（把 `edit: ['改动区域自然过渡']` 改回旧值，本用例即红）。
   */
  test('edit 不得替用户断言保留项：换掉人物的要求与「保持原图人物」直接对立', () => {
    const edit = ruleOrganizeDraft({ prompt: '把人物换成一只猫', mode: 'edit' }).prompt
    expect(edit).toContain('把人物换成一只猫')
    expect(edit).not.toMatch(/保持(原图|人物|构图|设定)/)
    expect(edit).toContain('改动区域自然过渡')
  })

  test('空正文不把正向变成空串；纯标点剥空后回落折叠原文', () => {
    expect(ruleOrganizeDraft({ prompt: '', mode: 't2i' }).prompt).toBe('高质量，细节丰富，构图完整，光影自然')
    expect(ruleOrganizeDraft({ prompt: '   。！ ', mode: 't2i' }).prompt.startsWith('。！')).toBe(true)
  })

  test('超长正文不截断：截断守卫在提交面与宿主，这里静默截等于改掉用户的要求', () => {
    const long = '长'.repeat(5000)
    const result = ruleOrganizeDraft({ prompt: long, mode: 't2i' })
    expect(result.prompt.startsWith(long)).toBe(true)
    expect(result.prompt.length).toBeGreaterThan(long.length)
  })
})

describe('2026-12-13 规则整理：反向 = 输入框已有项在前 + 通用缺陷词在后', () => {
  test('样例句（未填反向）成品：只给通用缺陷词，不含任何题材判断', () => {
    expect(ruleOrganizeDraft({ prompt: SAMPLE, mode: 't2i' }).negative).toBe(
      '低质量，模糊，畸变，多余肢体，构图裁切，水印，文字',
    )
  })

  test('用户项排在前面、大小写不敏感去重、保序（与宿主 mergeNegativeTerms 入参序同形）', () => {
    const terms = ruleOrganizeDraft({ prompt: SAMPLE, negative: '畸形手， 模糊 ', mode: 't2i' })
      .negative.split('，')
    expect(terms.slice(0, 2)).toEqual(['畸形手', '模糊'])
    expect(terms.filter((term) => term === '模糊')).toHaveLength(1)
    expect(new Set(terms.map((term) => term.toLowerCase())).size).toBe(terms.length)
    expect(terms).not.toContain('')
  })

  test('中英逗号、顿号、分号都算分隔；带括号的采样权重整条保留', () => {
    const negative = ruleOrganizeDraft({ prompt: '', negative: 'a, b、c;d；(word:1.4)', mode: 't2i' }).negative
    expect(negative.startsWith('a，b，c，d，(word:1.4)，')).toBe(true)
  })

  test('拉丁词条按小写去重，只留首次出现的那一枚', () => {
    const terms = ruleOrganizeDraft({ prompt: '', negative: 'Watermark, WATERMARK', mode: 't2i' }).negative.split('，')
    expect(terms.filter((term) => term.toLowerCase() === 'watermark')).toHaveLength(1)
    expect(terms[0]).toBe('Watermark')
  })
})
