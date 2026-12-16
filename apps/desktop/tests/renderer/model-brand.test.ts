import { describe, expect, test } from 'vitest'
import {
  matchModelBrand,
  modelConnectionLabel,
  modelDisplayName,
  presetBrand,
} from '@desktop/shared/model-brand'

describe('1083 友好名称映射', () => {
  test('DeepSeek 显示名按 C-2 映射', () => {
    expect(modelDisplayName('deepseek-chat')).toBe('DeepSeek-V4.1 Flash')
    expect(modelDisplayName('deepseek-flash')).toBe('DeepSeek-V4.1 Flash')
    expect(modelDisplayName('deepseek-reasoner')).toBe('DeepSeek-V4 Pro')
    expect(modelDisplayName('deepseek-v3')).toBe('DeepSeek-V3')
    expect(modelDisplayName('deepseek-ai/DeepSeek-V3')).toBe('DeepSeek-V3')
    expect(modelDisplayName('deepseek-r1')).toBe('DeepSeek-R1')
  })

  test('常见预设模型友好化且大小写不敏感', () => {
    expect(modelDisplayName('gpt-4o-mini')).toBe('GPT-4o mini')
    expect(modelDisplayName('openai/gpt-4o-mini')).toBe('GPT-4o mini')
    expect(modelDisplayName('GPT-4.1')).toBe('GPT-4.1')
    expect(modelDisplayName('moonshot-v1-8k')).toBe('Moonshot v1 8K')
    expect(modelDisplayName('Moonshot-V1-128K')).toBe('Moonshot v1 128K')
    expect(modelDisplayName('glm-4-flash')).toBe('GLM-4 Flash')
    expect(modelDisplayName('qwen-plus')).toBe('Qwen Plus')
    expect(modelDisplayName('MiniMax-Text-01')).toBe('MiniMax Text 01')
    expect(modelDisplayName('llama3.1')).toBe('Llama 3.1')
  })

  test('未知模型与空值原样返回，不改变请求 ID', () => {
    expect(modelDisplayName('my-private-model')).toBe('my-private-model')
    expect(modelDisplayName('')).toBe('')
    expect(modelDisplayName(null)).toBe('')
    expect(modelDisplayName(undefined)).toBe('')
  })
})

describe('1083 品牌判定', () => {
  test('模型 ID 家族优先于 baseUrl', () => {
    expect(matchModelBrand('deepseek-chat')).toBe('deepseek')
    expect(matchModelBrand('gpt-4o-mini')).toBe('openai')
    expect(matchModelBrand('o3-mini')).toBe('openai')
    expect(matchModelBrand('qwen-plus', 'https://api.deepseek.com/v1')).toBe('qwen')
    expect(matchModelBrand('glm-4-flash')).toBe('zhipu')
    expect(matchModelBrand('moonshot-v1-8k')).toBe('moonshot')
    expect(matchModelBrand('kimi-k2')).toBe('moonshot')
    expect(matchModelBrand('MiniMax-Text-01')).toBe('minimax')
    expect(matchModelBrand('llama3.1')).toBe('meta')
  })

  test('未知模型回退 baseUrl 主机', () => {
    expect(matchModelBrand('custom-a', 'https://api.deepseek.com/v1')).toBe('deepseek')
    expect(matchModelBrand('custom-a', 'https://api.openai.com/v1')).toBe('openai')
    expect(matchModelBrand('custom-a', 'https://api.moonshot.cn/v1')).toBe('moonshot')
    expect(matchModelBrand('custom-a', 'https://open.bigmodel.cn/api/paas/v4')).toBe('zhipu')
    expect(
      matchModelBrand('custom-a', 'https://dashscope.aliyuncs.com/compatible-mode/v1'),
    ).toBe('qwen')
    expect(matchModelBrand('custom-a', 'https://api.minimax.chat/v1')).toBe('minimax')
    expect(matchModelBrand('custom-a', 'https://api.siliconflow.cn/v1')).toBe('siliconflow')
    expect(matchModelBrand('custom-a', 'https://openrouter.ai/api/v1')).toBe('openrouter')
  })

  test('无法判定时回退 generic', () => {
    expect(matchModelBrand('custom-a')).toBe('generic')
    expect(matchModelBrand(null)).toBe('generic')
    expect(matchModelBrand('custom-a', 'https://example.com/v1')).toBe('generic')
    expect(matchModelBrand('custom-a', 'not a url')).toBe('generic')
  })

  test('厂商预设单独映射', () => {
    expect(presetBrand('openai')).toBe('openai')
    expect(presetBrand('deepseek')).toBe('deepseek')
    expect(presetBrand('siliconflow')).toBe('siliconflow')
    expect(presetBrand('ollama')).toBe('ollama')
    expect(presetBrand('custom')).toBe('generic')
    expect(presetBrand('unknown')).toBe('generic')
  })
})

/**
 * 1111 收口批：连接行的展示名。症状是「添加了 deepseek，输入框右下角认不出哪枚是 v4.1 flash / pro」——
 * 自动取名的行名本身就是型号原串（批量兄弟行还被宿主补成 `<基座> · <型号>`），界面于是只报 `deepseek-chat`。
 * 只改展示面：存储、载荷与协议仍拿原始 id（`modelDisplayName` 的映射表不因本函数扩列）。
 */
describe('连接行展示名（友好名只在展示层）', () => {
  test('留空自动取名那一类：行名等于型号原串或为空时改报友好名', () => {
    expect(modelConnectionLabel('deepseek-chat', 'deepseek-chat')).toBe('DeepSeek-V4.1 Flash')
    expect(modelConnectionLabel('deepseek-reasoner', 'deepseek-reasoner')).toBe('DeepSeek-V4 Pro')
    expect(modelConnectionLabel('', 'llama3.1')).toBe('Llama 3.1')
    expect(modelConnectionLabel(null, 'gpt-4o-mini')).toBe('GPT-4o mini')
    // 首尾空白是展示噪音，不参与「等于原串」的判定
    expect(modelConnectionLabel('  deepseek-chat  ', ' deepseek-chat ')).toBe('DeepSeek-V4.1 Flash')
  })

  test('宿主批量补的型号后缀：基座本身是型号串时整行只报友好名', () => {
    expect(modelConnectionLabel('deepseek-chat · deepseek-chat', 'deepseek-chat')).toBe('DeepSeek-V4.1 Flash')
    expect(modelConnectionLabel('deepseek-chat · deepseek-reasoner', 'deepseek-reasoner')).toBe('DeepSeek-V4 Pro')
  })

  test('用户填过基座的批量行：基座照留，只把后缀那枚型号换成友好名', () => {
    expect(modelConnectionLabel('我的备用 · deepseek-chat', 'deepseek-chat')).toBe('我的备用 · DeepSeek-V4.1 Flash')
    // 不含「 · <本行型号>」后缀的行名是用户写的整句，一个字符都不动
    expect(modelConnectionLabel('我的备用', 'deepseek-chat')).toBe('我的备用')
    expect(modelConnectionLabel('deepseek-chat 备份', 'deepseek-chat')).toBe('deepseek-chat 备份')
  })

  test('映射表没有的型号不臆造：未知串原样返回，兄弟行仍靠型号串区分', () => {
    expect(modelConnectionLabel('zed-model', 'zed-model')).toBe('zed-model')
    expect(modelConnectionLabel('zed-model · zed-model', 'zed-model')).toBe('zed-model · zed-model')
    expect(modelConnectionLabel('我的备用 · zed-model', 'zed-model')).toBe('我的备用 · zed-model')
    expect(modelConnectionLabel('', '')).toBe('')
    expect(modelConnectionLabel('我的备用', '')).toBe('我的备用')
  })
})
