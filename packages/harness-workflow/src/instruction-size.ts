import { fitSizePair } from './archive.ts'
import {
  DEFAULT_RESOLUTION_TIER,
  imageSizeFor,
  nearestRatio,
  offeredTierOf,
  RESOLUTION_RATIOS,
  tierNearestTo,
  type ImageSizePlan,
  type OfferedResolutionTierId,
} from './resolution.ts'

/**
 * 消息文本 → 尺寸意图（1108 R-05／R-06 的规则腿）。
 *
 * 识别三类信号，强度自高到低：写死的像素对（`1080*1920`）直接决定本轮尺寸；
 * 比例（数值 `9/16` 或语义词 `竖版`）决定画面比例；清晰度（`1080p`／`4K`）决定档位。
 * 表外比例（如 `4:5`）与未知档位一律视为未给出、不做猜测，由调用方回落（方案评估 D-01／D-04）。
 */

export interface InstructionSizeMatch {
  /** 命中的白名单比例；未命中为 null */
  ratio: string | null
  /** 命中的清晰度档位；`8k` 词按 `4k` 收（需求清单 C-08） */
  tier: OfferedResolutionTierId | null
  /** 消息里写死的像素对（原始值，未经护栏收敛） */
  pixels: { width: number; height: number } | null
  /** 命中的原词，按在文本中出现的位置排序，供界面回显「本轮依据」 */
  terms: string[]
}

export interface InstructionSizePlan extends ImageSizePlan {
  /** 尺寸来源，用于区分「按指令像素」与「按档位换算」 */
  source: 'pixels' | 'ratio-tier' | 'ratio' | 'tier'
  terms: string[]
}

interface Hit {
  term: string
  start: number
  groups: string[]
}

/** 比例语义词：只收无歧义的说法，平台俗称（小红书、PPT）不进表——那是猜测而不是规则（R-06）。 */
const RATIO_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  '1:1': ['方图', '方形', '头像'],
  '2:3': ['竖幅写真'],
  '3:2': ['横幅写真'],
  '3:4': ['竖版海报'],
  '4:3': ['传统画幅'],
  '9:16': ['竖版', '竖屏', '竖图', '手机壁纸', '手机海报', '短视频', '抖音', '快手', '视频号'],
  '16:9': ['横版', '横屏', '横图', '宽屏', '电脑壁纸', '桌面壁纸', '壁纸'],
  '21:9': ['超宽屏', '带鱼屏'],
}

/** 清晰度语义词；`8k` 组的值经 `offeredTierOf` 收进开放档，不作为最终显示档位。 */
const TIER_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  '1k': ['1080p', '1080i', '1k', '1080', '高清'],
  '2k': ['2k', '1440p', '1440'],
  '4k': ['4k', '2160p', '2160', 'uhd', '超清'],
  '8k': ['8k', '4320p'],
}

const PIXEL_PATTERN = /(\d{3,4})x(\d{3,4})/g
const RATIO_NUMBER_PATTERN = /(\d{1,2})[:/](\d{1,2})/g
const RATIO_LIST: ReadonlySet<string> = new Set(RESOLUTION_RATIOS as readonly string[])

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[×＊*]/g, 'x')
    .replace(/：/g, ':')
}

/** 长词优先拼alternation，配合左到右扫描，`竖版海报` 不会被 `竖版` 抢先吃掉。 */
function keywordPattern(words: readonly string[]): RegExp {
  const sorted = [...new Set(words)].sort((a, b) => b.length - a.length)
  return new RegExp(`(?<![0-9a-z])(?:${sorted.map(escapeRegExp).join('|')})(?![0-9])`, 'gi')
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function scan(haystack: string, pattern: RegExp): Hit[] {
  const out: Hit[] = []
  for (const match of haystack.matchAll(pattern)) {
    if (match.index === undefined || !match[0]) continue
    out.push({ term: match[0], start: match.index, groups: match.slice(1).map((v) => v ?? '') })
  }
  return out
}

function erase(haystack: string, hit: Hit): string {
  const chars = [...haystack]
  for (let i = hit.start; i < hit.start + hit.term.length; i += 1) chars[i] = ' '
  return chars.join('')
}

function keyOf(table: Readonly<Record<string, readonly string[]>>) {
  const index = new Map<string, string>()
  for (const [key, words] of Object.entries(table)) {
    for (const word of words) index.set(word.toLowerCase(), key)
  }
  return (term: string): string | undefined => index.get(term.toLowerCase())
}

const ratioWordKey = keyOf(RATIO_KEYWORDS)
const tierWordKey = keyOf(TIER_KEYWORDS)

export function parseInstructionSize(text: string): InstructionSizeMatch | null {
  let haystack = normalize(text ?? '')
  if (!haystack.trim()) return null
  const found: { start: number; term: string }[] = []

  let pixels: InstructionSizeMatch['pixels'] = null
  for (const hit of scan(haystack, PIXEL_PATTERN)) {
    const width = Number(hit.groups[0])
    const height = Number(hit.groups[1])
    if (width > 0 && height > 0) {
      pixels = { width, height }
      found.push({ start: hit.start, term: hit.term })
      haystack = erase(haystack, hit)
      break
    }
  }

  let ratio: string | null = null
  for (const hit of scan(haystack, RATIO_NUMBER_PATTERN)) {
    const candidate = `${Number(hit.groups[0])}:${Number(hit.groups[1])}`
    if (!RATIO_LIST.has(candidate)) continue
    ratio = candidate
    found.push({ start: hit.start, term: hit.term })
    haystack = erase(haystack, hit)
    break
  }

  let tier: OfferedResolutionTierId | null = null
  for (const hit of scan(haystack, keywordPattern(Object.values(TIER_KEYWORDS).flat()))) {
    const offered = offeredTierOf(tierWordKey(hit.term))
    if (!offered) continue
    tier = offered
    found.push({ start: hit.start, term: hit.term })
    haystack = erase(haystack, hit)
    break
  }

  if (!ratio) {
    for (const hit of scan(haystack, keywordPattern(Object.values(RATIO_KEYWORDS).flat()))) {
      const key = ratioWordKey(hit.term)
      if (!key || !RATIO_LIST.has(key)) continue
      ratio = key
      found.push({ start: hit.start, term: hit.term })
      break
    }
  }

  if (!pixels && !ratio && !tier) return null
  found.sort((a, b) => a.start - b.start)
  return { ratio, tier, pixels, terms: found.map((item) => item.term) }
}

/**
 * 尺寸意图 → 本轮实际像素。返回 null 表示消息里没有任何尺寸信号，调用方继续走
 * 技能默认与设置页兜底链；带出的 `width`／`height` 已过护栏，界面显示的就是它（R-07）。
 */
export function sizeFromInstruction(
  match: InstructionSizeMatch | null,
  fallbackRatio = '1:1',
): InstructionSizePlan | null {
  if (!match) return null
  const { terms } = match
  if (match.pixels) {
    const fitted = fitSizePair(match.pixels.width, match.pixels.height)
    const ratio = match.ratio ?? nearestRatio(fitted.width, fitted.height)
    return {
      ...fitted,
      ratio,
      tier: tierNearestTo(match.pixels.width, match.pixels.height),
      source: 'pixels',
      terms,
    }
  }
  const tier = match.tier ?? DEFAULT_RESOLUTION_TIER
  if (match.ratio) {
    return { ...imageSizeFor(match.ratio, tier), source: match.tier ? 'ratio-tier' : 'ratio', terms }
  }
  return { ...imageSizeFor(fallbackRatio, tier), source: 'tier', terms }
}

/** 一步到位：消息文本 → 尺寸；无信号返回 null。 */
export function instructionSize(text: string, fallbackRatio = '1:1'): InstructionSizePlan | null {
  return sizeFromInstruction(parseInstructionSize(text), fallbackRatio)
}

export interface SizeResolutionInput {
  /** 用户消息原文——规则腿的唯一输入 */
  text: string
  /** 会话当前选定的比例，缺省档位也按它换算 */
  sessionRatio?: string
  /** 整理链（模型）判定的比例；宿主已按白名单过滤，表外值不会到这里 */
  modelRatio?: string | null
  /** 整理链（模型）判定的清晰度档位 */
  modelTier?: string | null
}

/**
 * 尺寸决定链（I-03／方案评估 D-01）：模型判定 > 消息规则表 > 会话比例 > 技能默认与设置页兜底。
 *
 * 返回 null 表示本轮没有任何尺寸信号，调用方保持既有 `ratio` 与技能默认——
 * 这条链不设失败态、不询问用户（R-06），但结果值始终来自这里，界面显示即生效值（R-07）。
 */
export function resolveSizePlan(input: SizeResolutionInput): InstructionSizePlan | null {
  const sessionRatio = input.sessionRatio ?? '1:1'
  const match = parseInstructionSize(input.text)
  const rule = sizeFromInstruction(match, sessionRatio)
  // 像素对自带的 `tier` 只是「这一档大约是多少」的回显，不能当作用户要求了清晰度
  const ruleTier = match?.pixels ? null : match?.tier ?? null
  const ratio = input.modelRatio ?? match?.ratio ?? rule?.ratio ?? sessionRatio
  const tier = input.modelTier ?? ruleTier
  if (tier) {
    return { ...imageSizeFor(ratio, tier), source: rule ? 'ratio-tier' : 'tier', terms: rule?.terms ?? [] }
  }
  if (rule?.source === 'pixels') return rule
  if (match?.ratio) {
    return { ...imageSizeFor(match.ratio, DEFAULT_RESOLUTION_TIER), source: 'ratio', terms: rule?.terms ?? [] }
  }
  return null
}
