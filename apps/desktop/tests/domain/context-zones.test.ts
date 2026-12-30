import { describe, expect, it } from 'vitest'
import {
  CONTEXT_PROTECTED_KEYS,
  DEFAULT_CONTEXT_ACTIVE_WINDOW,
  DEFAULT_CONTEXT_BUDGET_TOKENS,
  checkProtectedItems,
  compactContextMessages,
  contextZoneOf,
  tokensEstimate,
  type ContextMessage,
} from '@soforge/harness-domain'

/**
 * 1134 R-06（AC-08）：四区上下文压缩纯函数。
 *
 * 确定性（无模型调用）、保护项拒绝不改消息、摘要位置固定在固定区之后与 active 之前。
 */

describe('1134 四区压缩纯函数', () => {
  it('tokensEstimate = ceil(len/4) 且默认预算/窗口取常量', () => {
    expect(tokensEstimate('')).toBe(0)
    expect(tokensEstimate('a')).toBe(1)
    expect(tokensEstimate('abcd')).toBe(1)
    expect(tokensEstimate('abcde')).toBe(2)
    expect(DEFAULT_CONTEXT_BUDGET_TOKENS).toBe(24000)
    expect(DEFAULT_CONTEXT_ACTIVE_WINDOW).toBe(4)
  })

  it('contextZoneOf 四区边界：0 fixed、1 fixed-head、末尾 activeWindow 条 active、其余 compressed', () => {
    expect(contextZoneOf(0, 10, 4)).toBe('fixed')
    expect(contextZoneOf(1, 10, 4)).toBe('fixed-head')
    expect(contextZoneOf(2, 10, 4)).toBe('compressed')
    expect(contextZoneOf(5, 10, 4)).toBe('compressed')
    expect(contextZoneOf(6, 10, 4)).toBe('active')
    expect(contextZoneOf(9, 10, 4)).toBe('active')
    // activeWindow 覆盖消息尾部时中间无 compressed 区
    expect(contextZoneOf(2, 6, 4)).toBe('active')
    expect(contextZoneOf(1, 6, 4)).toBe('fixed-head')
  })

  it('低于预算返回 under-budget 且消息原样', () => {
    const messages: ContextMessage[] = [
      { role: 'system', content: '系统' },
      { role: 'user', content: '初始输入' },
      { role: 'assistant', content: '较早回复' },
    ]
    const result = compactContextMessages(messages, { budgetTokens: 1000, activeWindow: 1 })
    expect(result.compacted).toBe(false)
    expect(result.reason).toBe('under-budget')
    expect(result.messages).toBe(messages)
    expect(result.dropped).toBe(0)
    expect(result.tokensBefore).toBe(result.tokensAfter)
  })

  it('缺 system 或首条 user 保护项返回 missing-protected-items 且不改消息', () => {
    const noSystem: ContextMessage[] = [
      { role: 'assistant', content: '第一条不是 system' },
      { role: 'user', content: '第二条是 user' },
      { role: 'assistant', content: 'x'.repeat(400) },
    ]
    const first = compactContextMessages(noSystem, { budgetTokens: 1, activeWindow: 0 })
    expect(first.compacted).toBe(false)
    expect(first.reason).toBe('missing-protected-items')
    expect(first.missingProtected).toEqual(['system'])
    expect(first.messages).toBe(noSystem)

    const noInitialUser: ContextMessage[] = [
      { role: 'system', content: '系统' },
      { role: 'assistant', content: '第二条不是 user' },
      { role: 'assistant', content: 'x'.repeat(400) },
    ]
    const second = compactContextMessages(noInitialUser, { budgetTokens: 1, activeWindow: 0 })
    expect(second.compacted).toBe(false)
    expect(second.reason).toBe('missing-protected-items')
    expect(second.missingProtected).toEqual(['initial-user'])
    expect(second.messages).toBe(noInitialUser)

    expect(checkProtectedItems(noSystem)).toEqual({ ok: false, missing: ['system'] })
    expect(checkProtectedItems(noInitialUser)).toEqual({ ok: false, missing: ['initial-user'] })
  })

  it('可压缩时保留固定区与 active 尾部，摘要位于固定区之后、active 之前，读数自洽', () => {
    const activeTailA: ContextMessage = { role: 'assistant', content: `尾部A ${'A'.repeat(80)}` }
    const activeTailB: ContextMessage = { role: 'user', content: `尾部B ${'B'.repeat(80)}` }
    const messages: ContextMessage[] = [
      { role: 'system', content: '系统提示' },
      { role: 'user', content: '初始用户输入' },
      { role: 'assistant', content: `压缩一 ${'x'.repeat(400)}` },
      { role: 'user', content: `压缩二 ${'y'.repeat(400)}` },
      { role: 'assistant', content: `压缩三 ${'z'.repeat(400)}` },
      activeTailA,
      activeTailB,
    ]
    const result = compactContextMessages(messages, { budgetTokens: 10, activeWindow: 2 })
    expect(result.compacted).toBe(true)
    expect(result.reason).toBeUndefined()
    expect(result.protectedKeys).toEqual([...CONTEXT_PROTECTED_KEYS])
    expect(result.dropped).toBe(3)
    expect(result.tokensBefore).toBe(messages.reduce((sum, message) => sum + tokensEstimate(message.content), 0))
    expect(result.tokensAfter).toBe(result.messages.reduce((sum, message) => sum + tokensEstimate(message.content), 0))
    expect(result.tokensAfter).toBeLessThan(result.tokensBefore)

    // 固定区：system 与首条 user 原样保留在前两位
    expect(result.messages[0]).toBe(messages[0])
    expect(result.messages[1]).toBe(messages[1])
    // 摘要紧随固定区之后，且位于 active 之前
    expect(result.messages[2]?.role).toBe('user')
    expect(result.messages[2]?.content).toContain('[上下文压缩摘要]')
    expect(result.messages[2]?.content).toContain('已压缩 3 条')
    // active 尾部原样保留在末尾
    expect(result.messages.slice(3)).toEqual([activeTailA, activeTailB])
  })

  it('预算命中但无可压缩区返回 nothing-to-compact', () => {
    const messages: ContextMessage[] = [
      { role: 'system', content: '系统' },
      { role: 'user', content: '初始输入' },
      { role: 'assistant', content: 'x'.repeat(400) },
    ]
    const result = compactContextMessages(messages, { budgetTokens: 1, activeWindow: 1 })
    expect(result.compacted).toBe(false)
    expect(result.reason).toBe('nothing-to-compact')
    expect(result.messages).toBe(messages)
  })
})
