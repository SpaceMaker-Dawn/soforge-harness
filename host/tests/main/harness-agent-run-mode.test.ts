import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { IPC } from '@soforge/harness-protocol'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'

type Handler = (event: unknown, ...args: unknown[]) => unknown

const runs: Array<{ presetId: string; input: Record<string, unknown> }> = []

/** 只挂 agents 面：db/authStore 等按需懒解析，注册期不触碰 */
function mount() {
  const handlers = new Map<string, Handler>()
  const services = {
    db: {},
    agents: () => ({
      run: (params: { presetId: string; input: Record<string, unknown> }) => {
        runs.push({ presetId: params.presetId, input: { ...params.input } })
        return { agentRunId: 'run-1', status: 'queued' }
      },
    }),
  }
  registerAgentIpc(((channel: string, fn: Handler) => handlers.set(channel, fn)) as never, services as never)
  return (params: unknown): unknown => handlers.get(IPC.agentsRun)?.({} as never, params)
}

beforeEach(() => {
  runs.length = 0
})

describe('1099 D-09：agents:run 边界按两值白名单拒绝，不做别名归一', () => {
  test('历史 extract 不再归一为 analyze，按非法形态拒绝且不触达执行器', () => {
    const call = mount()
    expect(() =>
      call({ presetId: 'agent-x', input: { mode: 'extract', chapterText: '少年握刀' } }),
    ).toThrow('运行输入形态不合法')
    expect(runs).toHaveLength(0)
  })

  test('analyze 与 create 原样进入执行器', () => {
    const call = mount()
    call({ presetId: 'agent-x', input: { mode: 'analyze', chapterText: '资料' } })
    call({ presetId: 'agent-x', input: { mode: 'create', instruction: '赛博少女' } })
    expect(runs.map((item) => item.input.mode)).toEqual(['analyze', 'create'])
  })

  test('未知形态仍然拒绝且不触达执行器', () => {
    const call = mount()
    expect(() => call({ presetId: 'agent-x', input: { mode: 'turbo' } })).toThrow(
      '运行输入形态不合法',
    )
    expect(() => call({ presetId: 'agent-x', input: {} })).toThrow('运行输入形态不合法')
    expect(runs).toHaveLength(0)
  })

  test('缺少 presetId 时先报错，不猜形态', () => {
    const call = mount()
    expect(() => call({ input: { mode: 'turbo' } })).toThrow('智能体标识不合法')
    expect(runs).toHaveLength(0)
  })

  // 1099 D-18：直调链内部标记 `free` 不进 agents:run；旧档位值 `minimal` 同样按未知形态拒绝
  test('minimal 与 free 不再允许进入 agents:run', () => {
    const call = mount()
    for (const mode of ['minimal', 'free']) {
      expect(() =>
        call({ presetId: 'agent-x', input: { mode, instruction: '赛博少女', toolId: 'image.t2i' } }),
      ).toThrow('运行输入形态不合法')
    }
    expect(runs).toHaveLength(0)
  })
})
