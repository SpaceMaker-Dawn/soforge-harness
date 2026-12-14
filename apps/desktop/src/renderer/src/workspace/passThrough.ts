import { useSyncExternalStore } from 'react'

/**
 * 1101a I-05：直通态（本轮直通）。
 *
 * 「引用」按钮把上一张卡的正 / 反向提示词写回输入框，并给该会话挂上直通标记；
 * 下一次发送跳过整理 / 调起，直接按输入框原文与引用的反向提示词起图。
 * 状态只活在渲染层内存：模块级表 + 版本号 + useSyncExternalStore，无 IPC、无偏好落盘。
 */

interface PassThroughState {
  fallbackNegative: string
  seq: number
}

const armed = new Map<string, PassThroughState>()
const listeners = new Set<() => void>()
let version = 0
let seq = 0

function emit(): void {
  version += 1
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function passThroughVersion(): number {
  return version
}

export function armPassThrough(sessionId: string, fallbackNegative: string): void {
  if (!sessionId) return
  seq += 1
  armed.set(sessionId, { fallbackNegative, seq })
  emit()
}

export function passThroughArmed(sessionId: string | null | undefined): boolean {
  if (!sessionId) return false
  return armed.has(sessionId)
}

export function peekPassThrough(
  sessionId: string | null | undefined,
): { fallbackNegative: string } | null {
  if (!sessionId) return null
  const state = armed.get(sessionId)
  return state ? { fallbackNegative: state.fallbackNegative } : null
}

export function consumePassThrough(
  sessionId: string | null | undefined,
): { fallbackNegative: string } | null {
  if (!sessionId) return null
  const state = armed.get(sessionId)
  if (!state) return null
  armed.delete(sessionId)
  emit()
  return { fallbackNegative: state.fallbackNegative }
}

export function invalidatePassThrough(sessionId: string | null | undefined): void {
  if (!sessionId) return
  if (!armed.delete(sessionId)) return
  emit()
}

export function clearAllPassThrough(): void {
  if (armed.size === 0) return
  armed.clear()
  emit()
}

export function usePassThroughArmed(sessionId: string | null | undefined): boolean {
  return useSyncExternalStore(
    subscribe,
    () => (sessionId ? armed.has(sessionId) : false),
    () => false,
  )
}
