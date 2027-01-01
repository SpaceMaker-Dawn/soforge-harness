/**
 * 会话流的「跟读」状态：内容在长（流式正文、思考区、延迟落图的产物）时，是否把滚动位置钉在底部。
 *
 * 只回答一个问题——**用户此刻是不是在读最新的那一屏**。判据全部来自几何与滚动方向，
 * 不依赖调用方自觉：向上滚（含拖动滚动条、平滑动画途中被打断）即停用，回到底部即恢复。
 * 渲染层之外没有第二个持有者，宿主与协议层不参与。
 */

/** 距底多少像素内仍算「在读最新」：留一点余量，避免亚像素舍入把跟读打断 */
export const FOLLOW_STICK_GAP = 32

/** 只声明用到的那几枚滚动属性，便于用假盒断言（jsdom 没有真实布局） */
export interface ScrollBox {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
  scrollTo?(options: { top: number; behavior?: 'auto' | 'instant' | 'smooth' }): void
}

export function distanceFromBottom(box: ScrollBox): number {
  return box.scrollHeight - box.scrollTop - box.clientHeight
}

export interface ThreadFollow {
  /** 当前是否处于跟读态 */
  readonly engaged: boolean
  /** 滚动事件：方向向上即退出跟读，落回底部即恢复 */
  onScroll(box: ScrollBox): void
  /** 内容增长：跟读中则钉到底部，返回是否真的写了滚动位置 */
  pin(box: ScrollBox): boolean
  /** 用户主动要求看最新（发送消息、点「回到最新消息」） */
  resume(box: ScrollBox): void
  /** 明确要求停读（切会话并滚到顶部） */
  disengage(): void
}

export function createThreadFollow(gap: number = FOLLOW_STICK_GAP): ThreadFollow {
  let engaged = true
  /** `resume()` 之后、动画落底之前为真：这段里的「离底」是程序自己造成的，不算用户意图 */
  let settling = false
  let lastTop: number | null = null

  return {
    get engaged() {
      return engaged
    },
    onScroll(box) {
      // 程序钉底只会让 scrollTop 变大；变小一般是用户在往上翻（含平滑动画被拖走）。
      // 但思考区自动收起这类「内容变矮」也会让浏览器把 scrollTop 夹小，所以先认底部：
      // 只要还贴着底就仍算在读最新，不判成用户离底。
      const atBottom = distanceFromBottom(box) <= gap
      const scrolledUp = lastTop !== null && box.scrollTop < lastTop - 1
      lastTop = box.scrollTop
      if (atBottom) {
        engaged = true
        settling = false
        return
      }
      if (scrolledUp) {
        engaged = false
        settling = false
        return
      }
      if (!settling) engaged = false
    },
    pin(box) {
      if (!engaged) return false
      if (distanceFromBottom(box) <= 1) return false
      // 必须显式 `'instant'`：样式表在 `.stage-scroll` 上写了 `scroll-behavior: smooth`，
      // 而 `'auto'` 的语义是「沿用元素的 scroll-behavior」，逐帧钉底会不断重启平滑动画、位置反而追不上。
      if (typeof box.scrollTo === 'function') box.scrollTo({ top: box.scrollHeight, behavior: 'instant' })
      else box.scrollTop = box.scrollHeight
      lastTop = box.scrollHeight - box.clientHeight
      return true
    },
    resume(box) {
      engaged = true
      settling = distanceFromBottom(box) > gap
    },
    disengage() {
      engaged = false
      settling = false
    },
  }
}
