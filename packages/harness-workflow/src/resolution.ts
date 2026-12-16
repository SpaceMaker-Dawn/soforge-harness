import { fitSizePair } from './archive.ts'
import { resolutionSize } from './config.ts'

/**
 * 分辨率阶梯（2026-12-02；2026-12-03 标记 experimental，1087 I-07；2026-12-16 由 1108 接入生成链路）。
 *
 * 定义方式：**按短边定级**，长边由比例推出并按 8 取整。这样横竖屏、方图、超宽屏
 * 共用一条规则，不需要为每个比例各写一张表：
 *
 *   短边 = 1080 / 1440 / 2160 / 4320  →  1K / 2K / 4K / 8K
 *   长边 = 短边 × (长边比例 / 短边比例)，按 8 对齐
 *
 * 现状（1108 起）：`imageSizeFor` 是桌面出图的档位换算入口，`resolutionFor` 由此获得
 * 首个生产调用者；`8k` 仍只留在词表，不对指令与模型输出开放（`OFFERED_RESOLUTION_TIER_IDS`）。
 * 详见 `packages/harness-domain/RESOLUTION.md`。
 */

export type ResolutionTierId = '1k' | '2k' | '4k' | '8k'

export interface ResolutionTier {
  id: ResolutionTierId
  /** 展示用标签 */
  label: string
  /** 短边像素，档位的唯一定义 */
  shortEdge: number
  /** 典型设备（不是精确适配表，设备实际像素各不相同） */
  devices: readonly string[]
  note: string
}

export const RESOLUTION_TIERS: readonly ResolutionTier[] = [
  {
    id: '1k',
    label: '1K',
    shortEdge: 1080,
    devices: ['手机（1080p 竖屏/横屏）', '网页与社媒配图'],
    note: '移动端主力档，出图最快、文件最小',
  },
  {
    id: '2k',
    label: '2K',
    shortEdge: 1440,
    devices: ['旗舰手机（1440p）', '平板', '笔记本（1440p/1600p）'],
    note: '高分屏安全档，兼顾清晰度与耗时',
  },
  {
    id: '4k',
    label: '4K',
    shortEdge: 2160,
    devices: ['桌面显示器（2160p）', 'UHD 电视'],
    note: '大屏展示与详情页长图；耗时明显上升',
  },
  {
    id: '8k',
    label: '8K',
    shortEdge: 4320,
    devices: ['8K 电视', '展陈大屏与灯箱'],
    note: '显存与耗时最高；超出模型可接受边长会直接失败，需实测',
  },
]

/** 与 `ratioOptions` 同序，避免界面列表与文档表格两套顺序。 */
export const RESOLUTION_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'] as const

export type ResolutionOrientation = 'portrait' | 'landscape' | 'square'

export interface ResolutionSize {
  width: number
  height: number
}

export function orientationOf(ratio: string): ResolutionOrientation {
  const [width, height] = ratio.split(':').map(Number)
  if (!width || !height) return 'square'
  if (width > height) return 'landscape'
  if (width < height) return 'portrait'
  return 'square'
}

/** 档位 + 比例 → 像素；短边精确等于档位短边，长边按 8 对齐。非法输入按 1:1 处理。 */
export function resolutionFor(ratio: string, tierId: ResolutionTierId, multiple = 8): ResolutionSize {
  const tier = RESOLUTION_TIERS.find((item) => item.id === tierId) ?? RESOLUTION_TIERS[0]!
  const [rawWidth, rawHeight] = ratio.split(':').map(Number)
  const width = rawWidth || 1
  const height = rawHeight || 1
  const short = Math.min(width, height)
  const long = Math.max(width, height)
  const aligned = Math.max(multiple, Math.round((tier.shortEdge * long) / short / multiple) * multiple)
  return width >= height
    ? { width: aligned, height: tier.shortEdge }
    : { width: tier.shortEdge, height: aligned }
}

export function formatResolution(size: ResolutionSize): string {
  return `${size.width} × ${size.height}`
}

/**
 * 当前生成链路的基准尺寸（1 MP = 1024×1024，见 `resolutionSize`）。
 * 用于在约束文档里量化「阶梯与现状的差距」，接线后应改为按档位取值。
 */
export function baselineResolution(ratio: string): ResolutionSize {
  return resolutionSize(ratio)
}

/** 1108 C-08：本批对指令与模型输出开放的档位，`8k` 只留在词表里不对用户开放。 */
export const OFFERED_RESOLUTION_TIER_IDS = ['1k', '2k', '4k'] as const
export type OfferedResolutionTierId = typeof OFFERED_RESOLUTION_TIER_IDS[number]

/** 消息与模型都没给出清晰度时的缺省档；与既有 1MP 基准相比是抬升，故取最低可用档。 */
export const DEFAULT_RESOLUTION_TIER: OfferedResolutionTierId = '1k'

export function isOfferedResolutionTier(value: unknown): value is OfferedResolutionTierId {
  return typeof value === 'string' && (OFFERED_RESOLUTION_TIER_IDS as readonly string[]).includes(value)
}

/** 档位 + 比例 → 本批可用的档位；表外值（含 `8k`）收敛到开放档集合的最近一档。 */
export function offeredTierOf(tierId: string | undefined): OfferedResolutionTierId | null {
  if (!tierId) return null
  const normalized = tierId.trim().toLowerCase()
  if (isOfferedResolutionTier(normalized)) return normalized
  if (normalized === '8k') return '4k'
  return null
}

/** 换算结果：名义档位与实际像素同时给出，界面显示的一律是收敛后的 `width`／`height`。 */
export interface ImageSizePlan extends ResolutionSize {
  ratio: string
  tier: OfferedResolutionTierId
  /** 名义档位与显存护栏冲突而被等比收敛（R-07） */
  clamped: boolean
}

/** 档位 + 比例 → 本轮实际生效像素：先按短边定级，再交给成对护栏等比收敛。 */
export function imageSizeFor(
  ratio: string,
  tierId: string | undefined = DEFAULT_RESOLUTION_TIER,
): ImageSizePlan {
  const tier = offeredTierOf(tierId) ?? DEFAULT_RESOLUTION_TIER
  const nominal = resolutionFor(ratio, tier)
  const fitted = fitSizePair(nominal.width, nominal.height)
  return { ...fitted, ratio, tier }
}

/** 白名单里与给定宽高最接近的比例；用于把用户手写的像素对归到可显示的比例。 */
export function nearestRatio(width: number, height: number): string {
  const aspect = width / height
  let best: string = RESOLUTION_RATIOS[0]!
  let bestGap = Number.POSITIVE_INFINITY
  for (const ratio of RESOLUTION_RATIOS) {
    const [rw, rh] = ratio.split(':').map(Number)
    const gap = Math.abs(Math.log(aspect / (rw! / rh!)))
    if (gap < bestGap) {
      bestGap = gap
      best = ratio
    }
  }
  return best
}

/** 像素对 → 描述性档位（按短边取最近一档），只用于界面回显，不参与尺寸决定。 */
export function tierNearestTo(width: number, height: number): OfferedResolutionTierId {
  const short = Math.min(width, height)
  let best: OfferedResolutionTierId = DEFAULT_RESOLUTION_TIER
  let bestGap = Number.POSITIVE_INFINITY
  for (const id of OFFERED_RESOLUTION_TIER_IDS) {
    const edge = RESOLUTION_TIERS.find((item) => item.id === id)?.shortEdge ?? 0
    const gap = Math.abs(Math.log(short / edge))
    if (gap < bestGap) {
      bestGap = gap
      best = id
    }
  }
  return best
}

