import { afterEach, describe, expect, test } from 'vitest'
import {
  armPassThrough,
  clearAllPassThrough,
  consumePassThrough,
  invalidatePassThrough,
  passThroughArmed,
  peekPassThrough,
} from '@/workspace/passThrough'

/**
 * 1101a I-05：直通态模块表。
 * 只活在内存、按会话 id 记账；peek 不消费，consume 只成功一次。
 */
describe('1101a I-05 passThrough 直通态', () => {
  afterEach(() => {
    clearAllPassThrough()
  })

  test('arm → armed；peek 不消费；consume 只成功一次', () => {
    expect(passThroughArmed('s-1')).toBe(false)
    expect(peekPassThrough('s-1')).toBeNull()
    armPassThrough('s-1', '模糊')
    expect(passThroughArmed('s-1')).toBe(true)
    expect(passThroughArmed('s-2')).toBe(false)
    expect(peekPassThrough('s-1')).toEqual({ fallbackNegative: '模糊' })
    // 手动改输入框不清直通态（布防与输入框文本是两件事）
    expect(passThroughArmed('s-1')).toBe(true)
    expect(peekPassThrough('s-1')).toEqual({ fallbackNegative: '模糊' })
    expect(consumePassThrough('s-1')).toEqual({ fallbackNegative: '模糊' })
    expect(passThroughArmed('s-1')).toBe(false)
    expect(consumePassThrough('s-1')).toBeNull()
  })

  test('invalidate 只撤该会话，clearAll 清全部', () => {
    armPassThrough('s-1', '甲')
    armPassThrough('s-2', '乙')
    invalidatePassThrough('s-1')
    expect(passThroughArmed('s-1')).toBe(false)
    expect(passThroughArmed('s-2')).toBe(true)
    clearAllPassThrough()
    expect(passThroughArmed('s-2')).toBe(false)
    expect(peekPassThrough('s-2')).toBeNull()
  })

  test('空会话 id 是 no-op，null/undefined 查询安全', () => {
    armPassThrough('', '模糊')
    expect(passThroughArmed('')).toBe(false)
    expect(passThroughArmed(null)).toBe(false)
    expect(passThroughArmed(undefined)).toBe(false)
    expect(peekPassThrough(null)).toBeNull()
    expect(consumePassThrough(undefined)).toBeNull()
    expect(() => invalidatePassThrough(null)).not.toThrow()
  })
})
