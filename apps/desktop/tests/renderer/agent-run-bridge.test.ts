import { beforeEach, describe, expect, test, vi } from 'vitest'

const fakes = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const applied: Array<[string, unknown]> = []
  let bindCount = 0
  let releaseCount = 0
  let tokenBindCount = 0
  let tokenReleaseCount = 0
  let promoted = 0
  let refreshed: string[] = []
  let state: { active: Record<string, unknown> | null; queue: unknown[] } = { active: null, queue: [] }
  let onStep: ((agentRunId: string, step: unknown) => void) | null = null
  let onToken: ((delta: unknown) => void) | null = null
  return {
    applied,
    bindAgentStepEvents: vi.fn((callback: (agentRunId: string, step: unknown) => void) => {
      bindCount += 1
      onStep = callback
      return () => {
        releaseCount += 1
        onStep = null
      }
    }),
    // 1114 I-08：回调不 mock，交给真合并件——挂载点若被换成空函数，本文件的 token 用例即红
    bindAgentTokenEvents: vi.fn((callback: (delta: never) => void) => {
      tokenBindCount += 1
      onToken = callback as (delta: unknown) => void
      return () => {
        tokenReleaseCount += 1
        onToken = null
      }
    }),
    applyAgentStep: (agentRunId: string, step: unknown) => {
      applied.push([agentRunId, step])
    },
    promoteQueuedRun: vi.fn(async () => {
      promoted += 1
    }),
    refreshAgentRun: vi.fn(async (agentRunId: string) => {
      refreshed.push(agentRunId)
      return state.active
    }),
    agentRunStore: {
      get: () => state,
      subscribe(listener: () => void) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    counters: () => ({ bindCount, releaseCount, tokenBindCount, tokenReleaseCount, promoted, refreshed: [...refreshed] }),
    resetCounters() {
      bindCount = 0
      releaseCount = 0
      tokenBindCount = 0
      tokenReleaseCount = 0
      promoted = 0
      refreshed = []
      applied.length = 0
      onStep = null
      onToken = null
    },
    fireStep(agentRunId: string, step: unknown) {
      onStep?.(agentRunId, step)
      return onStep !== null
    },
    fireToken(delta: unknown) {
      onToken?.(delta)
      return onToken !== null
    },
    setActive(active: Record<string, unknown> | null) {
      state = { ...state, active }
      for (const listener of listeners) listener()
    },
  }
})

vi.mock('@/services/agents', () => fakes)

import {
  agentRunBridgeState,
  startAgentRunBridge,
  stopAgentRunBridge,
} from '@/services/agent-run-bridge'
import {
  AGENT_STREAM_FLUSH_MS,
  agentStreamOf,
  agentStreamPendingRuns,
  resetAgentStreams,
} from '@/services/agent-stream'

function run(agentRunId: string, status: string): Record<string, unknown> {
  return { agentRunId, presetId: 'agent-a', status, steps: [] }
}

beforeEach(() => {
  vi.useFakeTimers()
  fakes.resetCounters()
  fakes.setActive(null)
  stopAgentRunBridge()
})

describe('智能体运行生命周期桥', () => {
  test('重复启动只订阅一次，最后持有者停止才释放', () => {
    startAgentRunBridge()
    startAgentRunBridge()
    expect(fakes.counters().bindCount).toBe(1)
    expect(agentRunBridgeState().started).toBe(true)

    stopAgentRunBridge()
    expect(fakes.counters().releaseCount).toBe(0)
    expect(agentRunBridgeState().started).toBe(true)

    stopAgentRunBridge()
    expect(fakes.counters().releaseCount).toBe(1)
    expect(agentRunBridgeState().started).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  test('在途运行按轮询兜底刷新，无在途运行不建定时器', () => {
    fakes.setActive(run('run-1', 'running'))
    startAgentRunBridge()
    expect(agentRunBridgeState().polling).toBe(true)

    vi.advanceTimersByTime(1_200)
    expect(fakes.counters().refreshed).toEqual(['run-1'])

    stopAgentRunBridge()
    fakes.setActive(run('run-2', 'queued'))
    startAgentRunBridge()
    expect(agentRunBridgeState().polling).toBe(true)
    stopAgentRunBridge()
    expect(agentRunBridgeState().polling).toBe(false)

    fakes.setActive(null)
    startAgentRunBridge()
    expect(agentRunBridgeState().polling).toBe(false)
    stopAgentRunBridge()
  })

  test('进入终态停止轮询并只推进一次队列', async () => {
    fakes.setActive(run('run-1', 'running'))
    startAgentRunBridge()
    vi.advanceTimersByTime(1_200)

    fakes.setActive(run('run-1', 'succeeded'))
    await Promise.resolve()
    expect(agentRunBridgeState().polling).toBe(false)
    expect(fakes.counters().promoted).toBe(1)

    // 同一终态再次广播（重渲染、重复事件）不应重复推进
    fakes.setActive(run('run-1', 'succeeded'))
    expect(fakes.counters().promoted).toBe(1)

    fakes.setActive(run('run-2', 'failed'))
    expect(fakes.counters().promoted).toBe(2)
    stopAgentRunBridge()
  })

  test('等待确认每轮只通知一次，换新运行后重新通知', () => {
    const onNeedsAttention = vi.fn()
    fakes.setActive(run('run-1', 'awaiting-confirmation'))
    startAgentRunBridge({ onNeedsAttention })
    expect(onNeedsAttention).toHaveBeenCalledTimes(1)

    fakes.setActive(run('run-1', 'awaiting-confirmation'))
    expect(onNeedsAttention).toHaveBeenCalledTimes(1)

    fakes.setActive(run('run-1', 'running'))
    fakes.setActive(run('run-1', 'awaiting-confirmation'))
    expect(onNeedsAttention).toHaveBeenCalledTimes(1)

    fakes.setActive(run('run-2', 'awaiting-confirmation'))
    expect(onNeedsAttention).toHaveBeenCalledTimes(2)
    stopAgentRunBridge()
  })

  test('步骤事件并入 store，停止后事件入口被撤销', () => {
    startAgentRunBridge()
    const step = { stepId: 'st-1', key: 'forge', status: 'succeeded' }
    expect(fakes.fireStep('run-1', step)).toBe(true)
    expect(fakes.applied).toEqual([['run-1', step]])

    stopAgentRunBridge()
    expect(fakes.fireStep('run-1', step)).toBe(false)
    expect(fakes.applied).toHaveLength(1)
  })

  /**
   * 1114 I-08／FE-02 的行为级装配锁：桥把真 `applyAgentToken` 挂到推送腿上，
   * 所以喂一帧就要在真合并件里读得到——静态文本锁只证「写了这行」，本条证「这行有效」。
   */
  test('token 增量腿随桥起落：在途累积、终态作废、退订后不再入箱', () => {
    resetAgentStreams()
    fakes.setActive(run('run-7', 'running'))
    startAgentRunBridge()
    startAgentRunBridge()
    expect(fakes.counters().tokenBindCount).toBe(1)

    expect(fakes.fireToken({ agentRunId: 'run-7', stepId: 'st-1', channel: 'content', text: '半句' })).toBe(true)
    vi.advanceTimersByTime(AGENT_STREAM_FLUSH_MS)
    expect(agentStreamOf('run-7')?.text, '推送腿没接到真合并件').toBe('半句')
    expect(agentStreamOf('run-7')?.stepId).toBe('st-1')

    // 终态一到：在途读数整枚作废（D-04），气泡只能由结算记录重新长出
    fakes.setActive(run('run-7', 'succeeded'))
    expect(agentStreamOf('run-7')).toBeNull()
    expect(agentStreamPendingRuns()).toBe(0)

    stopAgentRunBridge()
    expect(fakes.counters().tokenReleaseCount).toBe(0)
    stopAgentRunBridge()
    expect(fakes.counters().tokenReleaseCount).toBe(1)
    expect(fakes.fireToken({ agentRunId: 'run-8', stepId: 'st-1', channel: 'content', text: '迟到的帧' })).toBe(false)
    expect(agentStreamOf('run-8')).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  test('桥未启动时没有任何在途草稿（弹窗入口全关不攒 token）', () => {
    resetAgentStreams()
    expect(agentStreamPendingRuns()).toBe(0)
    fakes.setActive(run('run-9', 'running'))
    expect(agentStreamOf('run-9')).toBeNull()
  })
})
