/**
 * 模型展示派生：品牌判定与友好名称映射只存在于展示层，
 * 模型请求 ID、连接存储与协议 DTO 不受影响。
 */

export type ModelBrandId =
  | 'deepseek'
  | 'openai'
  | 'qwen'
  | 'zhipu'
  | 'moonshot'
  | 'minimax'
  | 'siliconflow'
  | 'openrouter'
  | 'ollama'
  | 'meta'
  | 'generic'

const MODEL_FAMILY_RULES: Array<{ brand: ModelBrandId; pattern: RegExp }> = [
  { brand: 'deepseek', pattern: /deepseek/i },
  { brand: 'openai', pattern: /gpt-|^o[1-4]|openai/i },
  { brand: 'qwen', pattern: /qwen|tongyi/i },
  { brand: 'zhipu', pattern: /glm|chatglm|zhipu/i },
  { brand: 'moonshot', pattern: /moonshot|kimi/i },
  { brand: 'minimax', pattern: /minimax/i },
  { brand: 'meta', pattern: /llama/i },
]

const BASE_URL_HOST_RULES: Array<{ brand: ModelBrandId; host: string }> = [
  { brand: 'deepseek', host: 'api.deepseek.com' },
  { brand: 'openai', host: 'api.openai.com' },
  { brand: 'moonshot', host: 'api.moonshot.cn' },
  { brand: 'zhipu', host: 'open.bigmodel.cn' },
  { brand: 'qwen', host: 'dashscope.aliyuncs.com' },
  { brand: 'minimax', host: 'api.minimax.chat' },
  { brand: 'siliconflow', host: 'api.siliconflow.cn' },
  { brand: 'openrouter', host: 'openrouter.ai' },
]

const PRESET_BRANDS: Record<string, ModelBrandId> = {
  openai: 'openai',
  deepseek: 'deepseek',
  moonshot: 'moonshot',
  zhipu: 'zhipu',
  qwen: 'qwen',
  minimax: 'minimax',
  siliconflow: 'siliconflow',
  openrouter: 'openrouter',
  ollama: 'ollama',
}

/** 友好名称：大小写不敏感精确匹配，未知模型原样返回。 */
const DISPLAY_NAMES: Record<string, string> = {
  'deepseek-chat': 'DeepSeek-V4.1 Flash',
  'deepseek-flash': 'DeepSeek-V4.1 Flash',
  'deepseek-reasoner': 'DeepSeek-V4 Pro',
  'deepseek-v4-pro': 'DeepSeek-V4 Pro',
  'deepseek-v3': 'DeepSeek-V3',
  'deepseek-ai/deepseek-v3': 'DeepSeek-V3',
  'deepseek-r1': 'DeepSeek-R1',
  'gpt-4o': 'GPT-4o',
  'gpt-4o-mini': 'GPT-4o mini',
  'openai/gpt-4o-mini': 'GPT-4o mini',
  'gpt-4.1': 'GPT-4.1',
  'moonshot-v1-8k': 'Moonshot v1 8K',
  'moonshot-v1-32k': 'Moonshot v1 32K',
  'moonshot-v1-128k': 'Moonshot v1 128K',
  'glm-4-flash': 'GLM-4 Flash',
  'qwen-plus': 'Qwen Plus',
  'minimax-text-01': 'MiniMax Text 01',
  'llama3.1': 'Llama 3.1',
}

function hostnameOf(baseUrl: string | null | undefined): string | null {
  const raw = baseUrl?.trim()
  if (!raw) return null
  try {
    return new URL(raw).hostname.toLowerCase()
  } catch {
    const match = raw.match(/^(?:https?:\/\/)?([^/:?#]+)/i)
    return match ? match[1]!.toLowerCase() : null
  }
}

export function matchModelBrand(
  model: string | null | undefined,
  baseUrl?: string | null,
): ModelBrandId {
  const id = model?.trim()
  if (id) {
    for (const rule of MODEL_FAMILY_RULES) {
      if (rule.pattern.test(id)) return rule.brand
    }
  }
  const host = hostnameOf(baseUrl)
  if (host) {
    for (const rule of BASE_URL_HOST_RULES) {
      if (host === rule.host || host.endsWith(`.${rule.host}`)) return rule.brand
    }
  }
  return 'generic'
}

export function presetBrand(presetId: string): ModelBrandId {
  return PRESET_BRANDS[presetId.trim().toLowerCase()] ?? 'generic'
}

export function modelDisplayName(model: string | null | undefined): string {
  const id = model?.trim() ?? ''
  if (!id) return ''
  return DISPLAY_NAMES[id.toLowerCase()] ?? id
}

/** 批量落库时宿主给同名兄弟行补的分隔符（`host/src/main/model-connection-store.ts` 里 `${normalized.name} · ${model}` 那一支） */
const MODEL_SUFFIX_SEP = ' · '

/** 基座本身就像一枚型号原串（无空格、无中日韩）：说明它是「留空自动取名」派生出来的，不是用户写的词 */
const MODEL_ID_LIKE = /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/

/**
 * 连接行的显示名：自动取名的行（行名等于型号原串，或宿主批量补的 `<基座> · <型号>` 后缀且基座本身就是型号串）
 * 改用友好名；用户自己填过的行名一律照原样，只把末尾的型号串换成友好名，不被整行盖掉。
 * 只作用于展示，存储与协议仍拿原始 id。
 */
export function modelConnectionLabel(
  name: string | null | undefined,
  model: string | null | undefined,
): string {
  const raw = model?.trim() ?? ''
  const label = name?.trim() ?? ''
  const friendly = modelDisplayName(raw)
  if (!label) return friendly || raw
  if (friendly && friendly !== raw) {
    if (label === raw) return friendly
    const suffix = `${MODEL_SUFFIX_SEP}${raw}`
    if (label.endsWith(suffix)) {
      const base = label.slice(0, -suffix.length).trim()
      return !base || MODEL_ID_LIKE.test(base) ? friendly : `${base} · ${friendly}`
    }
  }
  return label
}
