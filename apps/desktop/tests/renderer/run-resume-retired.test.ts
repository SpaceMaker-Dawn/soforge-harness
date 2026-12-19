import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * 1131：`agents:run-resume` 通道整面退场（不留兼容投影、不留 TODO）。
 *
 * 该通道从来没有可用语义：`run-scheduler.ts :: resume` 只 `#owned()` 校验归属就无条件
 * `throw AgentError('invalid_arguments', …)`，渲染层 `resumeAgentRun` 的调用者为 0。真正的
 * 「续跑」载体是台账对账（`host/src/main/workspace-long-task.ts :: resumeLedgerForRun`，由
 * `harness-agent-host.ts` 在首次持久化时自动触发），与 IPC 无关。
 *
 * 判据是**逐件源码文本**（两侧读数）：每面既要「无 resume 字面」，也要「cancel 同族字面在场」
 * 作正向对照——后者保证扫描面不是空文件或路径写错（路径写错时 readFileSync 直接抛）。
 * 1131 R-02／R-06 更正对照面：原先的正向对照取 `confirm` 同族（确认门面），该面已随 free-create 链
 * 整面退场，对照字面改取 `cancel` 同族——同为「运行通道」且五面都在场，防空文件/错路径的效力不变。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

const FACES: Array<{ rel: string; sibling: string }> = [
  { rel: 'packages/harness-agent/src/run-scheduler.ts', sibling: 'cancel(userId: string, agentRunId: string): Promise<AgentRunSnapshot>' },
  { rel: 'host/src/main/bindings/ipc/agent-ipc.ts', sibling: 'IPC.agentsRunCancel' },
  { rel: 'apps/desktop/src/preload/index.ts', sibling: 'agentsRunCancel:' },
  { rel: 'apps/desktop/src/renderer/src/services/agents.ts', sibling: 'b.agentsRunCancel(agentRunId)' },
  { rel: 'packages/harness-protocol/src/desktop-ipc.ts', sibling: "agentsRunCancel: 'agents:run-cancel'" },
]

const BANNED = ['agentsRunResume', 'agents:run-resume', 'resumeAgentRun']

describe('续跑通道退场：五面源码零 resume 字面，cancel 同族仍在（1131）', () => {
  test.each(FACES)('$rel', ({ rel, sibling }) => {
    const source = readFileSync(join(ROOT, rel), 'utf8')
    expect(source.length, `${rel} 读取为空＝判据空转`).toBeGreaterThan(200)
    expect(source, `${rel} 仍有 cancel 同族字面＝扫描面对了`).toContain(sibling)
    for (const word of BANNED) {
      expect(source, `${rel} 残留 ${word}`).not.toContain(word)
    }
    // 方法定义轴：`resume(` 形式的成员/函数声明一律不得再出现
    expect(/[\s({.]resume\s*[(:]/.test(source), `${rel} 仍有 resume 方法定义或调用`).toBe(false)
  })

  test('退场是整面：五件全部扫到（少一件即扫描面塌了）', () => {
    expect(FACES).toHaveLength(5)
    expect(new Set(FACES.map((face) => face.rel)).size).toBe(5)
  })
})
