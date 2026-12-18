import { useSyncExternalStore } from 'react'

/**
 * 1101a I-05：直通态（本轮直通）。
 *
 * 「引用」按钮把上一张卡的正 / 反向提示词写回输入框，并给该会话挂上直通标记；
 * 下一次发送跳过三处加工：座位智能体的运行分支（`WorkspaceComposer.tsx` 的 `runsAgent` 判据）、
 * 命中预设的正／负向串合并（`composeFreePrompt`／`composeFreeNegative`）、草稿卡 settle（视图侧直接走
 * `submitPassThrough`），也就是按输入框原文与引用的反向提示词起图。
 * 原句「跳过整理 / 调起」里的调起一半已无处可跳——调起执行链随 1117 I-03／I-04 整件退场，
 * 第六腿按现态改写成上面的逐项枚举；状态面本身不变（仍只活在渲染层内存）。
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
