import { beforeEach, describe, expect, test } from 'vitest'
import {
  createThreadFollow,
  distanceFromBottom,
  FOLLOW_STICK_GAP,
  type ScrollBox,
} from '@/services/thread-follow'

/**
 * 会话流跟读状态：判据全是几何与方向，因此用假盒就能逐臂复现，不依赖真实布局。
 *
 * 每条臂都成对写（钉／不钉），否则「恒不钉」或「恒钉」的实现都能全绿：
 * - 内容增长且未离底 ⇒ 钉底；用户上翻 ⇒ 不钉；回到底部 ⇒ 恢复钉；
 * - `resume()` 的平滑动画途中离底不算用户意图（否则发送后立刻自断跟读）；
 * - 内容变矮导致的 scrollTop 夹小不得被判成上翻（思考区自动收起正发生在流式起点）。
 */

class FakeBox implements ScrollBox {
  scrollTop = 0
  writes: { top: number; behavior?: string }[] = []
  constructor(public scrollHeight = 1000, public clientHeight = 400) {}

  scrollTo(options: { top: number; behavior?: string }): void {
    this.writes.push(options)
    // 浏览器会夹到最大可滚动位置，假盒同样夹，否则序列读数与真机不同形
    this.scrollTop = Math.max(0, Math.min(options.top, this.scrollHeight - this.clientHeight))
  }

  /** 模拟内容增长：只加高度，scrollTop 不动（浏览器行为） */
  grow(by: number): void {
    this.scrollHeight += by
  }

  /** 模拟内容变矮：浏览器把 scrollTop 夹小并派发一次 scroll 事件 */
  shrink(by: number): void {
    this.scrollHeight -= by
    this.scrollTop = Math.max(0, Math.min(this.scrollTop, this.scrollHeight - this.clientHeight))
  }

  get writeCount(): number {
    return this.writes.length
  }
}

describe('createThreadFollow 跟读判定', () => {
  let box: FakeBox

  beforeEach(() => {
    box = new FakeBox()
  })

  test('贴着底部时内容增长即钉底，且用即时滚动而非平滑动画', () => {
    const follow = createThreadFollow()
    box.scrollTop = 600 // 1000 - 400
    follow.onScroll(box)
    box.grow(200)
    expect(follow.pin(box), '在底部却不钉底').toBe(true)
    expect(box.scrollTop).toBe(800)
    // 'instant' 不是可选项：`.stage-scroll` 上有 `scroll-behavior: smooth`，'auto' 会沿用它，
    // 逐帧钉底就变成逐帧重启动画（真机 Chromium 实测钉不住）。
    expect(box.writes.map((w) => w.behavior)).toEqual(['instant'])
  })

  test('已经贴底时不重复写入，避免每帧一次无谓滚动', () => {
    const follow = createThreadFollow()
    box.scrollTop = 600
    expect(box.scrollHeight - box.scrollTop - box.clientHeight).toBe(0)
    expect(follow.pin(box)).toBe(false)
    expect(box.writeCount).toBe(0)
  })

  test('用户上翻即停钉，回到距底阈值内即恢复', () => {
    const follow = createThreadFollow()
    box.scrollTop = 600
    follow.onScroll(box)
    box.scrollTop = 200
    follow.onScroll(box)
    expect(follow.engaged).toBe(false)
    box.grow(300)
    expect(follow.pin(box), '用户在上翻却被强行拉回底部').toBe(false)
    expect(box.scrollTop).toBe(200)

    box.scrollTop = box.scrollHeight - box.clientHeight - FOLLOW_STICK_GAP
    follow.onScroll(box)
    expect(follow.engaged).toBe(true)
    box.grow(300)
    expect(follow.pin(box)).toBe(true)
  })

  test('resume 的平滑动画途中离底不算用户意图，落底后自动确认', () => {
    const follow = createThreadFollow()
    box.scrollTop = 0
    follow.resume(box)
    expect(follow.engaged).toBe(true)
    // 动画中间帧：离底很远，但 scrollTop 在变大
    box.scrollTop = 300
    follow.onScroll(box)
    expect(follow.engaged).toBe(true)
    box.grow(200)
    expect(follow.pin(box), '动画途中内容增长就不再跟读').toBe(true)
    expect(follow.engaged).toBe(true)
  })

  test('resume 后用户把动画拖走即停读（方向向上优先于动画等待）', () => {
    const follow = createThreadFollow()
    box.scrollTop = 0
    follow.resume(box)
    box.scrollTop = 400
    follow.onScroll(box)
    box.scrollTop = 120
    follow.onScroll(box)
    expect(follow.engaged).toBe(false)
    box.grow(200)
    expect(follow.pin(box)).toBe(false)
    expect(box.scrollTop).toBe(120)
  })

  test('内容变矮把 scrollTop 夹小不判成上翻（思考区收起正发生在流式起点）', () => {
    const follow = createThreadFollow()
    box.scrollTop = 600
    follow.onScroll(box)
    box.shrink(300)
    follow.onScroll(box)
    expect(follow.engaged).toBe(true)
    box.grow(150)
    expect(follow.pin(box)).toBe(true)
    expect(box.scrollTop).toBe(box.scrollHeight - box.clientHeight)
  })

  test('disengage 用于切会话看开头，此后内容增长不再钉底', () => {
    const follow = createThreadFollow()
    box.scrollTop = 600
    follow.onScroll(box)
    box.scrollTop = 0
    follow.disengage()
    follow.onScroll(box)
    box.grow(400)
    expect(follow.pin(box)).toBe(false)
  })

  test('没有 scrollTo 的盒子退回直接赋值', () => {
    const follow = createThreadFollow()
    const plain: ScrollBox = { scrollTop: 0, scrollHeight: 900, clientHeight: 300 }
    follow.resume(plain)
    expect(follow.pin(plain)).toBe(true)
    expect(plain.scrollTop).toBe(900)
  })

  test('distanceFromBottom 与阈值常量：判据不是恒真', () => {
    expect(distanceFromBottom({ scrollTop: 0, scrollHeight: 1000, clientHeight: 400 })).toBe(600)
    expect(distanceFromBottom({ scrollTop: 600, scrollHeight: 1000, clientHeight: 400 })).toBe(0)
    expect(FOLLOW_STICK_GAP).toBeGreaterThan(0)
    expect(FOLLOW_STICK_GAP).toBeLessThan(120)
  })
})
