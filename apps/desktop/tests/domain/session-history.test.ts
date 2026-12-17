import { describe, expect, test } from 'vitest'
import {
  AGENT_HISTORY_CLIP_MARKER,
  AGENT_HISTORY_MIN_CHARS_PER_ROUND,
  SESSION_TURN_CLIP_MARKER,
  SESSION_TURN_TEXT_MAX_BYTES,
  agentHistoryLimitsReject,
  agentHistoryOf,
  sessionTurnEventInput,
  type SessionTurnItem,
} from '@desktop/shared/workspace'

/**
 * 1114 I-04／I-05：轮次写侧载荷与模型历史前缀装配的纯函数判据。
 *
 * 折叠层（`session-events-fold.test.ts`）只保证「轮次序列可信」，本文件保证两端：
 * 写侧不越出单条事件字节上限、读侧「超限只截正文、丢整轮只在轮数上限处发生且可见」。
 * 落库与取数在宿主（`host/tests/main/session-turns.test.ts`）。
 */

const bytes = (value: string) => new TextEncoder().encode(value).byteLength
const turn = (seq: number, role: 'user' | 'assistant', text: string, runId: string | null = null): SessionTurnItem => ({
  seq,
  role,
  runId,
  text,
})

describe('1114 I-04 轮次事件写侧载荷', () => {
  test('kind 与角色一一对应，可选字段缺省时不落键', () => {
    expect(sessionTurnEventInput('user', { text: '问' })).toEqual({
      kind: 'turn/user',
      payload: { role: 'user', text: '问' },
    })
    expect(sessionTurnEventInput('assistant', { text: '答', runId: 'run-a', presetId: 'agent-novelist' })).toEqual({
      kind: 'turn/assistant',
      payload: { role: 'assistant', text: '答', runId: 'run-a', presetId: 'agent-novelist' },
    })
    // 空串 runId／presetId 不落键（事件载荷不留「有值但无意义」的位）
    expect(sessionTurnEventInput('user', { text: '问', runId: '', presetId: '' }).payload).not.toHaveProperty('runId')
  })

  test('未超预算的正文逐字保留、不留标记', () => {
    const text = '第一章：血色的黎明\n'.repeat(8)
    const input = sessionTurnEventInput('user', { text })
    expect(input.payload?.text).toBe(text)
    expect(String(input.payload?.text)).not.toContain(SESSION_TURN_CLIP_MARKER)
  })

  test('超预算按 UTF-8 字节截断：截后仍在上限内、带标记、且保留的是前缀', () => {
    const text = '章节正文'.repeat(6_000) // 24000 字符 = 72000 字节 > 49152
    expect(bytes(text)).toBeGreaterThan(SESSION_TURN_TEXT_MAX_BYTES)
    const clipped = String(sessionTurnEventInput('user', { text }).payload?.text)
    expect(bytes(clipped)).toBeLessThanOrEqual(SESSION_TURN_TEXT_MAX_BYTES)
    expect(clipped.endsWith(SESSION_TURN_CLIP_MARKER)).toBe(true)
    const body = clipped.slice(0, clipped.length - SESSION_TURN_CLIP_MARKER.length)
    expect(text.startsWith(body)).toBe(true)
    expect(body.length).toBeGreaterThan(0)
  })

  test('截断落在多字节字符中间时不产生孤立代理位（JSON 序列化不炸）', () => {
    const text = '🙂'.repeat(40_000) // 每枚 emoji 4 字节，切点必然落在字符中间
    const clipped = String(sessionTurnEventInput('assistant', { text }).payload?.text)
    expect(bytes(clipped)).toBeLessThanOrEqual(SESSION_TURN_TEXT_MAX_BYTES)
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(clipped), '残留孤立高位代理').toBe(false)
    expect(() => JSON.stringify(clipped)).not.toThrow()
  })
})

describe('1114 I-05 历史上限校验（装载处回落的前半段）', () => {
  test('三形制各自给出原因码，合法配置返回 null', () => {
    expect(agentHistoryLimitsReject({ rounds: 0, maxChars: 8_000 })).toBe('roundsNonPositive')
    expect(agentHistoryLimitsReject({ rounds: 1.5, maxChars: 8_000 })).toBe('roundsNonPositive')
    expect(agentHistoryLimitsReject({ rounds: 6, maxChars: 0 })).toBe('maxCharsNonPositive')
    expect(agentHistoryLimitsReject({ rounds: -3, maxChars: 8_000 })).toBe('roundsNonPositive')
    // 跨字段下界：保留 N 轮时每轮至少放得下一条「标记 + 余量」
    expect(agentHistoryLimitsReject({ rounds: 6, maxChars: 6 * AGENT_HISTORY_MIN_CHARS_PER_ROUND - 1 })).toBe(
      'budgetBelowRounds',
    )
    expect(agentHistoryLimitsReject({ rounds: 6, maxChars: 6 * AGENT_HISTORY_MIN_CHARS_PER_ROUND })).toBeNull()
    expect(agentHistoryLimitsReject({ rounds: 6, maxChars: 8_000 })).toBeNull()
  })
})

describe('1114 I-05 模型历史前缀装配', () => {
  const qa = (count: number, prefix = '内容') =>
    Array.from({ length: count }, (_, index) => index + 1).flatMap((index) => [
      turn(index * 2 - 1, 'user', `${prefix}-问${index}`),
      turn(index * 2, 'assistant', `${prefix}-答${index}`),
    ])

  test('轮数上限从最新往回数：丢掉最旧整轮并显式回报 droppedRounds', () => {
    const assembly = agentHistoryOf(qa(4), { rounds: 2, maxChars: 8_000 })
    expect(assembly.totalRounds).toBe(4)
    expect(assembly.droppedRounds).toBe(2)
    expect(assembly.messages.map((item) => item.content)).toEqual(['内容-问3', '内容-答3', '内容-问4', '内容-答4'])
    expect(assembly.messages.map((item) => item.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
  })

  test('excludeRunId 摘掉本次运行自己的轮次（当前输入不重复喂给模型）', () => {
    const turns = [
      turn(1, 'user', '第一问', 'run-a'),
      turn(2, 'assistant', '第一答', 'run-a'),
      turn(3, 'user', '第二问', 'run-b'),
      turn(4, 'assistant', '第二答（本轮重放的半成品）', 'run-b'),
    ]
    expect(agentHistoryOf(turns, { rounds: 6, maxChars: 8_000, excludeRunId: 'run-b' }).messages).toEqual([
      { role: 'user', content: '第一问' },
      { role: 'assistant', content: '第一答' },
    ])
    // 不传排除键时本轮也在（写侧幂等靠宿主，不靠这里）
    expect(agentHistoryOf(turns, { rounds: 6, maxChars: 8_000 }).messages).toHaveLength(4)
  })

  test('同轮多枚助手轮只取最后一条终稿（取消后补记不双计）', () => {
    const assembly = agentHistoryOf(
      [turn(1, 'user', '问'), turn(2, 'assistant', '半截', 'run-a'), turn(3, 'assistant', '终稿', 'run-a')],
      { rounds: 6, maxChars: 8_000 },
    )
    expect(assembly.messages).toEqual([
      { role: 'user', content: '问' },
      { role: 'assistant', content: '终稿' },
    ])
    expect(assembly.droppedRounds).toBe(0)
  })

  test('先有助手轮自成一轮（历史会话补齐／异常序不吞消息）', () => {
    const assembly = agentHistoryOf([turn(1, 'assistant', '答零'), turn(2, 'user', '问一')], {
      rounds: 6,
      maxChars: 8_000,
    })
    expect(assembly.totalRounds).toBe(2)
    expect(assembly.messages).toEqual([
      { role: 'assistant', content: '答零' },
      { role: 'user', content: '问一' },
    ])
  })

  test('字符超限只切正文：轮数不丢、每条都留得住、总和恒不越预算', () => {
    const turns = qa(6, '很长的章节正文'.repeat(30))
    const maxChars = 600
    expect(agentHistoryLimitsReject({ rounds: 6, maxChars })).toBeNull()
    const assembly = agentHistoryOf(turns, { rounds: 6, maxChars })
    expect(assembly.droppedRounds).toBe(0)
    expect(assembly.messages).toHaveLength(12)
    expect(assembly.clippedMessages).toBe(12)
    expect(assembly.chars).toBeLessThanOrEqual(maxChars)
    // 「截断不丢整轮」的可复算形态：每条都非空，且带标记后仍在均摊位内
    const perItem = Math.floor(maxChars / assembly.messages.length)
    for (const message of assembly.messages) {
      expect(message.content.length).toBeLessThanOrEqual(perItem)
      expect(message.content.length).toBeGreaterThan(0)
      expect(message.content).toContain(AGENT_HISTORY_CLIP_MARKER)
    }
  })

  test('预算紧张时标记自身也受均摊位约束（不反噬预算）', () => {
    const turns = qa(2, 'x'.repeat(500))
    const assembly = agentHistoryOf(turns, { rounds: 2, maxChars: 4 * AGENT_HISTORY_MIN_CHARS_PER_ROUND })
    expect(assembly.droppedRounds).toBe(0)
    expect(assembly.chars).toBeLessThanOrEqual(4 * AGENT_HISTORY_MIN_CHARS_PER_ROUND)
    expect(assembly.messages.every((item) => item.content.length > 0)).toBe(true)
  })

  test('无轮次即空前缀：形状与改动前逐字一致（不带历史腿的会话不受影响）', () => {
    const assembly = agentHistoryOf([], { rounds: 6, maxChars: 8_000 })
    expect(assembly).toMatchObject({ messages: [], totalRounds: 0, droppedRounds: 0, clippedMessages: 0, chars: 0 })
  })
})
