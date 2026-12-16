import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * 1114 I-08 装配锁：增量链的每一段是否**真的挂上**。
 *
 * 本节的每条断言都是源码文本锁，不是行为锁——被包装体自身的用例全绿不证明挂载
 * （1097 第 18b／20 轮的教训：内核侧早已就位、应用链没透传）。DOM 用例能测到合并与呈现，
 * 测不到「桥里根本没订阅」「存档面把新字段吃掉」这两类静默失效，故在此单独立锁。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const SRC = join(ROOT, 'apps/desktop/src/renderer/src')
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8')

const BRIDGE = 'services/agent-run-bridge.ts'
const AGENTS = 'services/agents.ts'
const STREAM = 'services/agent-stream.ts'
const CARD = 'components/workspace/WorkspaceAgentCard.tsx'
const VIEW = 'components/WorkspaceView.tsx'
const PRELOAD = join(ROOT, 'apps/desktop/src/preload/index.ts')

describe('增量链装配锁（1114 I-08／FE-02）', () => {
  test('桥把 token 推送接到合并入口，且终态与卸载都回收读数', () => {
    const text = read(BRIDGE)
    expect(text).toContain('bindAgentTokenEvents(applyAgentToken)')
    expect(text).toContain('clearAgentStream(active.agentRunId)')
    expect(text).toContain('offTokenEvents = bindAgentTokenEvents(applyAgentToken)')
    expect(text).toContain('offTokenEvents?.()')
    expect(text).toContain('resetAgentStreams()')
  })

  test('服务层订阅的是协议通道本身，不是又一处轮询', () => {
    const text = read(AGENTS)
    expect(text).toContain('b.onAgentTokenEvent(onDelta)')
    // 装配下限：绑定腿只此一处，出现第二处即说明有人在绕过桥自行订阅
    expect(text.split('onAgentTokenEvent').length - 1).toBe(1)
  })

  test('preload 侧退订腿仍在（推送通道不是单向泄漏）', () => {
    const text = readFileSync(PRELOAD, 'utf8')
    expect(text).toContain('onAgentTokenEvent: (listener) => {')
    expect(text).toContain('ipcRenderer.removeListener(IPC.agentTokenEvent, handler)')
  })

  test('合并件的发布只走一个窗口，且换步重开草稿', () => {
    const text = read(STREAM)
    expect(text).toContain('draft.stepId !== delta.stepId')
    expect(text.split('setTimeout(').length - 1).toBe(1)
    expect(text).toContain('export const AGENT_STREAM_FLUSH_MS')
  })

  test('卡片消费两枚抽取器，正文过共享渲染件、思考区不过', () => {
    const text = read(CARD)
    expect(text).toContain('agentAnswerOf(message, liveView)')
    expect(text).toContain('agentThinkingOf(message, liveView)')
    expect(text).toContain('<MarkdownLite body={answer.text}')
    expect(text).toContain('{thinking}')
    // 思考区必须仍是字面文本节点：过渲染件即违反 FE-04
    expect(text).not.toContain('<MarkdownLite body={thinking}')
  })

  /**
   * AC-12 的存档回路：会话文档的两个映射面都用 `{ ...step }` 展开，
   * 新增的 text／reasoning／incomplete／stepId 才能随卡片落盘又随重进会话回读。
   * 写成 allowlist 的那一侧一旦改回逐键挑选，本条即红（不是靠人记得补键）。
   */
  test('会话文档读写两侧都整枚展开步骤，新键不被静默丢弃', () => {
    const text = read(VIEW)
    const fromDoc = text.match(/steps: doc\.steps\.map\(\(step\) => \(\{ \.\.\.step \}\)\)/g) ?? []
    const toDoc = text.match(/steps: message\.steps\.map\(\(step\) => \(\{ \.\.\.step \}\)\)/g) ?? []
    expect(fromDoc.length, '回读侧未见整枚展开').toBe(1)
    expect(toDoc.length, '存档侧未见整枚展开').toBe(1)
  })
})
