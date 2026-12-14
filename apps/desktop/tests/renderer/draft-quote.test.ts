import { describe, expect, test } from 'vitest'
import { mergeDraftNegative, splitQuotedPrompt } from '@/workspace/promptDraft'

/**
 * 1101a I-05 / D-14：引用文本拆分与反向合并的纯函数判据。
 * 最要紧的一条是「先拆后清」：两行各自带缩进的正文不能被全文空白折叠成一行。
 */
describe('1101a I-05 splitQuotedPrompt：引用文本拆段', () => {
  test('标准两行：正向 / 反向各归各段', () => {
    expect(splitQuotedPrompt('正向：银发少女，庭院逆光\n\n反向：模糊，多余肢体')).toEqual({
      positive: '银发少女，庭院逆光',
      negative: '模糊，多余肢体',
      duplicateLabel: false,
    })
  })

  test('前导空白与中英文冒号 / 方括号标签都能识别', () => {
    expect(splitQuotedPrompt('  正向：甲\n  反向：乙')).toEqual({
      positive: '甲',
      negative: '乙',
      duplicateLabel: false,
    })
    expect(splitQuotedPrompt('正向提示词: 甲\n负向【乙】')).toEqual({
      positive: '甲',
      negative: '乙',
      duplicateLabel: false,
    })
    expect(splitQuotedPrompt('positive[甲]\nnegative：乙')).toEqual({
      positive: '甲',
      negative: '乙',
      duplicateLabel: false,
    })
  })

  test('没有任何标签时整段按正向原文返回、反向为空（含换行清洗）', () => {
    expect(splitQuotedPrompt(' 银发少女\n庭院逆光 ')).toEqual({
      positive: '银发少女 庭院逆光',
      negative: '',
      duplicateLabel: false,
    })
  })

  test('只有反向段时正向为空、反向前置也可识别', () => {
    expect(splitQuotedPrompt('反向：模糊')).toEqual({
      positive: '',
      negative: '模糊',
      duplicateLabel: false,
    })
  })

  test('同类标签重复：只取第一次出现的段，并置 duplicateLabel', () => {
    expect(splitQuotedPrompt('正向：甲\n正向：乙\n反向：丙')).toEqual({
      positive: '甲',
      negative: '丙',
      duplicateLabel: true,
    })
    expect(splitQuotedPrompt('反向：乙\n反向：丙')).toEqual({
      positive: '',
      negative: '乙',
      duplicateLabel: true,
    })
  })

  test('正文里的「正向：」不在行首，不当作标签', () => {
    expect(splitQuotedPrompt('正向：写着正向：二字的构图\n反向：模糊')).toEqual({
      positive: '写着正向：二字的构图',
      negative: '模糊',
      duplicateLabel: false,
    })
    // 「正向思维」这类同前缀词不是标签（标签后只允许分隔符/行尾）
    expect(splitQuotedPrompt('正向思维构图')).toEqual({
      positive: '正向思维构图',
      negative: '',
      duplicateLabel: false,
    })
  })

  test('先拆后清反例：带缩进 / 行首含标签词的正文各自成段保留，不被全文折叠或误认标签', () => {
    const result = splitQuotedPrompt('正向：甲\n正向说明 乙\n反向：丙')
    // 若先对全文做 `\s+ → 空格`，第二行会黏到正文里；逐行拆段后，
    // 「正向说明」不是标签、正文保留为清洗后的「甲 正向说明 乙」。
    expect(result).toEqual({ positive: '甲 正向说明 乙', negative: '丙', duplicateLabel: false })
    const indented = splitQuotedPrompt('正向：甲\n  乙\n反向：丙')
    expect(indented.negative).toBe('丙')
    expect(indented.positive).toContain('甲')
    expect(indented.positive).toContain('乙')
    expect(indented.positive).not.toContain('反向')
  })

  test('空正向被保留为空串，反向原样', () => {
    expect(splitQuotedPrompt('正向：\n反向：模糊')).toEqual({
      positive: '',
      negative: '模糊',
      duplicateLabel: false,
    })
  })
})

describe('1101a I-04 mergeDraftNegative：建议反向与已有反向合并', () => {
  test('建议为空保留基础值（trim）', () => {
    expect(mergeDraftNegative(' 模糊 ', '  ')).toBe('模糊')
  })

  test('拆分去重后以中文逗号连接，保留首次出现原文形', () => {
    expect(mergeDraftNegative('模糊, 水印', '水印，低质量；模糊')).toBe('模糊，水印，低质量')
    expect(mergeDraftNegative('LowQuality', 'lowquality、畸形')).toBe('LowQuality，畸形')
  })

  test('基础为空直接取建议段', () => {
    expect(mergeDraftNegative('', ' 水印，低质量 ')).toBe('水印，低质量')
  })
})
