import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RESOLUTION_TIER,
  OFFERED_RESOLUTION_TIER_IDS,
  fitSizePair,
  imageSizeFor,
  instructionSize,
  nearestRatio,
  normalizeSkillSampling,
  offeredTierOf,
  parseInstructionSize,
  resolutionFor,
  resolveSizePlan,
} from '@core'

describe('1108 I-01 消息文本的尺寸意图解析', () => {
  it('用户举例两串逐字命中（AC-01／AC-02）', () => {
    const portrait = instructionSize('画一个角色立绘 9/16 1080*1920，古风')
    expect(portrait).toMatchObject({ width: 1080, height: 1920, ratio: '9:16', tier: '1k', clamped: false })
    const landscape = instructionSize('电影画质 1080p（16/9，1920*1080）')
    expect(landscape).toMatchObject({ width: 1920, height: 1080, ratio: '16:9', tier: '1k', clamped: false })
  })

  it('全角与乘号形制归一后同解（R-05）', () => {
    expect(instructionSize('角色立绘（９／16－1080×1920）')).toMatchObject({
      width: 1080,
      height: 1920,
      ratio: '9:16',
    })
  })

  it('表外比例词与未知档位返回未命中，不做猜测（AC-05）', () => {
    expect(parseInstructionSize('写实人像 4:5 构图')).toBeNull()
    expect(parseInstructionSize('一张普通的海边风景')).toBeNull()
    expect(parseInstructionSize('')).toBeNull()
    expect(offeredTierOf('16k')).toBeNull()
    expect(offeredTierOf('8k')).toBe('4k')
    expect(OFFERED_RESOLUTION_TIER_IDS).toEqual(['1k', '2k', '4k'])
  })

  it('写死的像素对强于档位词，比例词只作回显（D-01）', () => {
    const plan = instructionSize('出图 2K 1920x1080')
    expect(plan).toMatchObject({ source: 'pixels', width: 1920, height: 1080, ratio: '16:9' })
  })

  it('只有档位或只有比例时按缺省补全（R-06）', () => {
    expect(instructionSize('超清一点', '9:16')).toMatchObject({ source: 'tier', tier: '4k', width: 2160, height: 3840 })
    expect(instructionSize('手机壁纸竖屏')).toMatchObject({ source: 'ratio', tier: DEFAULT_RESOLUTION_TIER, width: 1080, height: 1920 })
    expect(instructionSize('方图')).toMatchObject({ ratio: '1:1', width: 1080, height: 1080 })
  })

  it('命中词随计划带出，供界面回显本轮依据', () => {
    expect(instructionSize('角色立绘 9/16 1080p')?.terms).toEqual(['9/16', '1080p'])
  })
})

describe('1108 I-04 显存护栏的等比收敛（R-07）', () => {
  it('逐边硬夹的旧读数在成对收敛下仍成立', () => {
    expect(fitSizePair(8, 99999)).toMatchObject({ width: 256, height: 4096 })
    expect(fitSizePair(1000, 1795)).toMatchObject({ width: 1000, height: 1792, clamped: true })
    expect(fitSizePair(1024, 1024)).toEqual({ width: 1024, height: 1024, clamped: false })
  })

  it('4K×21:9 触顶组合保住宽高比（AC-06）', () => {
    const before = resolutionFor('21:9', '4k')
    expect(before).toEqual({ width: 5040, height: 2160 })
    const plan = imageSizeFor('21:9', '4k')
    expect(plan).toMatchObject({ width: 4096, height: 1752, clamped: true })
    expect(Math.max(plan.width, plan.height)).toBeLessThanOrEqual(4096)
    expect(plan.width % 8).toBe(0)
    expect(plan.height % 8).toBe(0)
    expect(Math.abs(plan.width / plan.height / (21 / 9) - 1)).toBeLessThanOrEqual(0.015)
  })

  it('未开放档位先收档再收敛', () => {
    expect(imageSizeFor('9:16', '8k')).toMatchObject({ tier: '4k', width: 2160, height: 3840, clamped: false })
    expect(imageSizeFor('1:1', '8k')).toMatchObject({ width: 2160, height: 2160 })
  })

  it('normalizeSkillSampling 与 imageSizeFor 共用同一套护栏', () => {
    expect(normalizeSkillSampling({ width: 5040, height: 2160 })).toMatchObject({ width: 4096, height: 1752 })
    expect(normalizeSkillSampling({ width: 8, height: 99999 })).toMatchObject({ width: 256, height: 4096 })
    expect(normalizeSkillSampling({ width: 768 })).toEqual({})
  })

  it('像素对回落到最近白名单比例', () => {
    expect(nearestRatio(2000, 1500)).toBe('4:3')
    expect(nearestRatio(1080, 2160)).toBe('9:16')
    expect(nearestRatio(1440, 1080)).toBe('4:3')
  })
})

describe('1108 I-03 尺寸决定链的优先级（模型 > 规则表 > 会话比例）', () => {
  it('模型给出档位时按模型口径换算，规则表只补它没说的那一项', () => {
    expect(
      resolveSizePlan({ text: '角色立绘 9/16 1080p', sessionRatio: '1:1', modelRatio: '9:16', modelTier: '2k' }),
    ).toMatchObject({ width: 1440, height: 2560, ratio: '9:16', tier: '2k' })
    expect(
      resolveSizePlan({ text: '横屏 4K', sessionRatio: '1:1', modelRatio: '16:9' }),
    ).toMatchObject({ width: 3840, height: 2160, ratio: '16:9' })
  })

  it('模型没有尺寸结论时回落规则表，规则表也没有则返回 null 交给技能默认', () => {
    // 消息里既有像素又有 1080p：写死的像素对优先，档位词只作回显（D-01）
    expect(resolveSizePlan({ text: '电影画质 1080p（16/9，1920*1080）', sessionRatio: '1:1' })).toMatchObject({
      width: 1920,
      height: 1080,
      source: 'pixels',
      tier: '1k',
    })
    // 只有写死的像素对时按像素对取值（护栏收敛后）
    expect(resolveSizePlan({ text: '出一张 2400x1350 的横图', sessionRatio: '1:1' })).toMatchObject({
      width: 2400,
      height: 1352,
      source: 'pixels',
      ratio: '16:9',
    })
    expect(resolveSizePlan({ text: '一张海边的照片', sessionRatio: '3:4' })).toBeNull()
    expect(resolveSizePlan({ text: '', sessionRatio: '3:4' })).toBeNull()
  })

  it('只有会话比例时不臆造档位，但会话比例参与换算（R-06 静默回落）', () => {
    expect(resolveSizePlan({ text: '竖屏', sessionRatio: '9:16' })).toMatchObject({
      width: 1080,
      height: 1920,
      tier: '1k',
    })
  })
})
