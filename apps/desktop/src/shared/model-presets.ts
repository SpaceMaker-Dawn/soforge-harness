/**
 * 接入方式：远程走公网 OpenAI 兼容接口（要填 Key），本机服务跑在 127.0.0.1
 * （通常免 Key）。判别位只影响表单联动，不改变落库协议（两者都是 openai-compatible）。
 */
export type ModelProviderKind = 'remote' | 'local'

/**
 * 常见 OpenAI 兼容厂商的接入预设：只填接口地址与示例模型 ID，
 * 用户仍可在表单里覆盖。顺序按使用频率排列。
 */
export interface ModelProviderPreset {
  id: string
  label: string
  baseUrl: string
  model: string
  /** 缺省即 remote：只有本机服务四条显式标 local，自定义也按 remote 处理 */
  kind?: ModelProviderKind
  /**
   * 远端 `/models` 拉不到时的兜底候选，只收该厂商文档化、可直接当请求 id 用的稳定名。
   * 未声明即取 `model` 那一枚；不给目录型厂商（SiliconFlow / OpenRouter）编 id。
   */
  knownModels?: string[]
}

export const CUSTOM_PROVIDER_ID = 'custom'

export const MODEL_PROVIDER_PRESETS: ModelProviderPreset[] = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-flash',
    // 官方 `/v1/models` 现发这两枚 id（展示名分别是 DeepSeek-V4.1-Flash / DeepSeek-V4-Pro），
    // 列表拉不通时也照它们兜底；旧的 `deepseek-chat` 仅保留展示名映射（历史数据）。
    knownModels: ['deepseek-flash', 'deepseek-v4-pro'],
  },
  { id: 'moonshot', label: 'Moonshot Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { id: 'zhipu', label: '智谱 GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
  {
    id: 'qwen',
    label: '通义千问 DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  { id: 'minimax', label: 'MiniMax', baseUrl: 'https://api.minimax.chat/v1', model: 'MiniMax-Text-01' },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
  },
  {
    id: 'ollama',
    label: 'Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'llama3.1',
    kind: 'local',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio',
    baseUrl: 'http://127.0.0.1:1234/v1',
    model: 'local-model',
    kind: 'local',
  },
  {
    id: 'llamacpp',
    label: 'llama.cpp',
    baseUrl: 'http://127.0.0.1:8080/v1',
    model: 'qwen2.5-7b-instruct-q4_k_m.gguf',
    kind: 'local',
  },
  {
    id: 'vllm',
    label: 'vLLM',
    baseUrl: 'http://127.0.0.1:8000/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
    kind: 'local',
  },
]

export function matchModelPreset(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '')
  const preset = MODEL_PROVIDER_PRESETS.find((item) => item.baseUrl === normalized)
  return preset?.id ?? CUSTOM_PROVIDER_ID
}

/** 该接入方式下的预设（表内顺序即下拉顺序；本地四条按声明序） */
export function presetsOfKind(kind: ModelProviderKind): ModelProviderPreset[] {
  return MODEL_PROVIDER_PRESETS.filter((preset) => (preset.kind ?? 'remote') === kind)
}

/** 厂商 id → 接入方式；custom 与未知 id 归 remote（自定义远程接口仍要手填地址） */
export function providerKindOf(providerId: string): ModelProviderKind {
  return MODEL_PROVIDER_PRESETS.find((preset) => preset.id === providerId)?.kind ?? 'remote'
}

/**
 * 远端型号列表拉不通时的兜底候选（自定义端点与未知厂商一律给空——没有可信来源就不编 id）。
 * 这些值只进候选区当「可勾的一枚」，落库与请求路径与远端拉来的 id 完全同形。
 */
export function knownModelsOfPreset(providerId: string): string[] {
  const preset = MODEL_PROVIDER_PRESETS.find((item) => item.id === providerId)
  if (!preset) return []
  return preset.knownModels ?? [preset.model]
}

/** 回环与本机监听地址；URL 解析出的 IPv6 主机带方括号，两种形制都收。 */
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'])

/**
 * 按地址形状反推接入方式——**只**在「这条连接没落 `kind`、地址又没命中任何预设」时兜底（1076b 必修缺陷）。
 * `providerKindOf` 对未命中的 id 一律给 `remote`，于是局域网里的 Ollama（`192.168.x.x:11434`）、
 * 自建端口的本机服务（`127.0.0.1:8686` 之外的写法）都会翻成「远程 API」并弹 Key 框。
 * 口径：回环 / RFC1918 私有段（10/8、172.16/12、192.168/16）/ `*.local` 算本机服务，其余算远程；
 * 地址解析不出来按远程处理（宁可多问一次 Key，也不要把云端接口当免 Key 的本机服务）。
 */
export function baseUrlKindOf(baseUrl: string): ModelProviderKind {
  let host = ''
  try {
    host = new URL(baseUrl.trim()).hostname.toLowerCase()
  } catch {
    return 'remote'
  }
  if (!host) return 'remote'
  if (LOOPBACK_HOSTS.has(host) || host.endsWith('.local')) return 'local'
  const octets = host.split('.').map(Number)
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part))) return 'remote'
  const [first, second] = octets
  if (first === 10) return 'local'
  if (first === 172 && second >= 16 && second <= 31) return 'local'
  if (first === 192 && second === 168) return 'local'
  return 'remote'
}
