import { beforeEach, describe, expect, test, vi } from 'vitest'

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
}))

import { IPC } from '@soforge/harness-protocol'
import { registerAgentIpc } from '@host/main/bindings/ipc/agent-ipc'

/**
 * 1099 D-09 立的是「`agents:run` 边界按两值白名单拒绝形态值」，1114 D-01 把这条边整枚撤掉：
 * 协议里 `AgentRunInput.mode` 已删，宿主对载荷不再有形态校验，只保留身份一位（见本文件末两枚用例）。
 *
 * 本文件因此改守**反面**：历史 `mode` 键（`extract`／`analyze`／`create`／`minimal`／`free`／任意未知值）
 * 进入 `agents:run` 时一律原样透传、既不认领也不拒绝——老库里 `input_json` 的残留键读侧零消费，
 * 若宿主哪天重新长出形态校验，这两枚用例就是第一处变红的地方。
 */

type Handler = (event: unknown, ...args: unknown[]) => unknown

const runs: Array<{ presetId: string; input: Record<string, unknown> }> = []

/** 只挂 agents（目录/不可用预拒）与 runs（提交）两面：db/authStore 等按需懒解析，注册期不触碰 */
function mount() {
  const handlers = new Map<string, Handler>()
  const services = {
    db: {},
    agents: () => ({ list: () => ({ agents: [] }) }),
    runs: () => ({
      submit: (params: { presetId: string; input: Record<string, unknown> }) => {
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

describe('1114 D-01：agents:run 不再校验载荷形态，只剩身份一位', () => {
  // 原句登记（1099 D-09）：「历史 extract 不再归一为 analyze，按非法形态拒绝且不触达执行器」
  // → 该拒绝面随轴退场：现在 extract 与其余历史值同形，原样进执行器。
  test('历史 extract 既不归一也不拒绝，整枚载荷原样透传', () => {
    const call = mount()
    call({ presetId: 'agent-x', input: { mode: 'extract', chapterText: '少年握刀' } })
    expect(runs).toEqual([{ presetId: 'agent-x', input: { mode: 'extract', chapterText: '少年握刀' } }])
  })

  test('未知形态与整枚缺省都不再抛错（原先两枚 toThrow 的拒绝面已撤）', () => {
    const call = mount()
    expect(() => call({ presetId: 'agent-x', input: { mode: 'turbo' } })).not.toThrow()
    expect(() => call({ presetId: 'agent-x', input: {} })).not.toThrow()
    expect(() => call({ presetId: 'agent-x' })).not.toThrow()
    expect(runs.map((item) => item.input)).toEqual([{ mode: 'turbo' }, {}, {}])
  })

  test('analyze 与 create 仍原样进入执行器——但这是透传，不是白名单命中', () => {
    const call = mount()
    call({ presetId: 'agent-x', input: { mode: 'analyze', chapterText: '资料' } })
    call({ presetId: 'agent-x', input: { mode: 'create', instruction: '赛博少女' } })
    expect(runs.map((item) => item.input.mode)).toEqual(['analyze', 'create'])
  })

  // 1099 D-18 曾把「直调链内部标记 `free` 不进 agents:run」与旧档位值 `minimal` 一起按未知形态拒绝；
  // 1114 D-01 撤掉拒绝面之后，这两位只剩「载荷字段不被宿主改写」这一条可守。
  test('minimal 与 free 不再被拒，携带的 `toolId` 也不被宿主消费', () => {
    const call = mount()
    for (const mode of ['minimal', 'free']) {
      expect(() =>
        call({ presetId: 'agent-x', input: { mode, instruction: '赛博少女', toolId: 'image.t2i' } }),
      ).not.toThrow()
    }
    expect(runs).toHaveLength(2)
    expect(runs.map((item) => item.input.toolId)).toEqual(['image.t2i', 'image.t2i'])
  })

  test('缺少 presetId 时仍然先报错', () => {
    const call = mount()
    expect(() => call({ input: { mode: 'turbo' } })).toThrow('智能体标识不合法')
    expect(runs).toHaveLength(0)
  })
})
