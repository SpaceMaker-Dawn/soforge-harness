import { act, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type {
  WorkspaceAgentMessage,
  WorkspaceAgentRunStatus,
  WorkspaceAgentStepDoc,
} from '@desktop/shared/workspace'
import { WorkspaceAgentCard } from '@/components/workspace/WorkspaceAgentCard'
import {
  AGENT_STREAM_FLUSH_MS,
  agentStreamOf,
  agentStreamPendingRuns,
  applyAgentToken,
  clearAgentStream,
  resetAgentStreams,
} from '@/services/agent-stream'

/**
 * 1114 I-08／AC-08…AC-10：智能体卡片的正文气泡与折叠思考区。
 *
 * 四组判据各管一处假绿面：
 * - 气泡**结算优先**（FE-03）：只测增量拼接证明不了「界面文本等于结算记录」；
 * - 思考区缺席锁必须与在场锁成对（§4 假绿面第 2 条）——`queryByTestId` 恒为 null 的
 *   写法在渲染件整体坏掉时同样全绿；
 * - 增量合并用长度单调增 + 中途严格小于终值，不以「出现过文本」代替；
 * - 类名两侧读数防 1106 的 `.settings-agents-callable*` 陷阱（类名有、样式表零规则）。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const COMPONENT = join(ROOT, 'apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx')
const CSS = join(ROOT, 'apps/desktop/src/renderer/src/styles/workspace.css')

function message(
  runId: string,
  status: WorkspaceAgentRunStatus,
  steps: WorkspaceAgentStepDoc[],
): WorkspaceAgentMessage {
  return {
    kind: 'agent',
    id: `msg-${runId}`,
    time: '12:00',
    agentRunId: runId,
    presetId: 'agent-a',
    agentName: '角色智能体',
    input: '聊聊这个世界观',
    status,
    steps,
    images: [],
  }
}

function renderCard(value: WorkspaceAgentMessage, live = true) {
  return render(
    <WorkspaceAgentCard
      message={value}
      live={live}
      onCancel={vi.fn()}
      onZoomImage={vi.fn()}
      onCopyInput={vi.fn()}
    />,
  )
}

function flush(): void {
  act(() => {
    vi.advanceTimersByTime(AGENT_STREAM_FLUSH_MS)
  })
}

function answerBox(container: HTMLElement): Element | null {
  return container.querySelector('.agent-card-answer-md')
}

describe('正文气泡与思考区（1114 AC-08／AC-09）', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetAgentStreams()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetAgentStreams()
  })

  test('结算记录带正文即出气泡，且正文经共享渲染件排版（标题成结构节点）', () => {
    const { container } = renderCard(
      message('run-a', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '## 结论\n- 甲\n- 乙',
        },
      ]),
      false,
    )
    const bubble = answerBox(container)
    expect(bubble, 'AC-08：结算步有 text 却不出气泡').not.toBeNull()
    expect(bubble?.textContent).toBe('结论· 甲· 乙')
    // 九类形制在气泡内确实生效（不是纯文本回显）
    expect(bubble?.querySelector('p.ws-plan-md-heading.ws-plan-md-heading-2')?.textContent).toBe('结论')
    expect(bubble?.querySelectorAll('p.ws-plan-md-item')).toHaveLength(2)
    expect(container.querySelector('.agent-card-answer')?.className).not.toContain('is-pending')
  })

  test('思考区默认收起，展开后按字面呈现推理原文且不解析词形', () => {
    const { container } = renderCard(
      message('run-b', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '答复',
          reasoning: '先看**星号**再定调\n换行保留',
        },
      ]),
      false,
    )
    const toggle = screen.getByRole('button', { name: '思考过程' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    // 折叠态：文本节点整块不在 DOM 里（不是靠 CSS 藏起来）
    expect(container.querySelector('.agent-card-thinking-text')).toBeNull()

    act(() => {
      toggle.click()
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const text = container.querySelector('.agent-card-thinking-text')
    expect(text, '展开后思考文本缺席').not.toBeNull()
    expect(text?.textContent).toBe('先看**星号**再定调\n换行保留')
    // 推理原文不过 Markdown：星号不得变成 strong／em 元素（FE-04）
    expect(text?.querySelector('strong')).toBeNull()
    expect(text?.querySelector('em')).toBeNull()
  })

  test('缺席／在场成对：模型未给推理时思考区命中 0，给推理时命中 1', () => {
    const withoutThinking = renderCard(
      message('run-c', 'succeeded', [
        { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'succeeded', stepId: 'st-1', text: '答复' },
      ]),
      false,
    )
    expect(withoutThinking.container.querySelector('.agent-card-thinking')).toBeNull()
    expect(withoutThinking.queryByTestId('agent-thinking-text')).toBeNull()
    // 空壳判据：不得留下占位文案或空容器
    expect(withoutThinking.container.textContent, '推理缺席却仍有占位文案').not.toContain('思考过程')
    withoutThinking.unmount()

    const withThinking = renderCard(
      message('run-d', 'succeeded', [
        { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'succeeded', stepId: 'st-1', reasoning: '只有思考' },
      ]),
      false,
    )
    expect(withThinking.container.querySelectorAll('.agent-card-thinking')).toHaveLength(1)
    expect(screen.getByRole('button', { name: '思考过程' })).toBeInTheDocument()
    // 只给推理不给正文 ⇒ 气泡整块不出现（无空壳同一条口径）
    expect(withThinking.container.querySelector('.agent-card-answer')).toBeNull()
  })

  test('中断半截正文：气泡保留已收到的字并明示未完整（R-12）', () => {
    const { container } = renderCard(
      message('run-e', 'cancelled', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'cancelled',
          stepId: 'st-1',
          text: '只写了半句',
          incomplete: true,
        },
      ]),
      false,
    )
    expect(answerBox(container)?.textContent).toBe('只写了半句')
    expect(screen.getByTestId('agent-answer-incomplete')).toHaveTextContent('回复未完整')
  })

  /**
   * 无正文即无气泡（AC-09 的「无空壳」判据）：本批之前落库的运行、以及任何只带结构化结果的结算步，
   * 都不许长出一枚空气泡。原用例标题把这条写成「`agent-artist` 结算只写 suggestion」——1114 D-14 起
   * 链侧已补正文，该前提不再成立，故改按形制命名，并在下一条补上 artist 正文的真实排版读数。
   */
  test('结算步不带正文（旧落盘行／纯结构化结果）不出空气泡', () => {
    const { container } = renderCard(
      message('run-f', 'succeeded', [
        { key: 'analyze', kind: 'llm', title: '需求分析', status: 'succeeded', stepId: 'st-1' },
      ]),
      false,
    )
    expect(container.querySelector('.agent-card-answer')).toBeNull()
  })

  /**
   * 1114 D-14：`agent-artist` 的正文＝链侧逐字段拼出的三行建议（正向／反向／总结），
   * 经与其余 14 枚同一条 `MarkdownLite` 腿排版——每行是独立段落节点，不是把 `\n` 直接塞进一个文本节点。
   */
  test('1114 D-14：`agent-artist` 的三行正文按 Markdown 段落排版，与卡片同字面', () => {
    const body = '正向：雪夜城门俯视图\n反向：模糊，畸变\n总结：一张雪夜城门的高落差俯视成图'
    const { container } = renderCard(
      message('run-g-artist', 'succeeded', [
        {
          key: 'analyze',
          kind: 'llm',
          title: '需求分析',
          status: 'succeeded',
          stepId: 'st-1',
          text: body,
        },
      ]),
      false,
    )
    const bubble = answerBox(container)
    expect(bubble?.textContent).toContain('正向：雪夜城门俯视图')
    expect(bubble?.textContent).toContain('总结：一张雪夜城门的高落差俯视成图')
    const lines = bubble?.querySelectorAll('.agent-card-answer-md > *') ?? []
    expect(lines).toHaveLength(3)
    expect(Array.from(lines).map((node) => node.textContent)).toEqual([
      '正向：雪夜城门俯视图',
      '反向：模糊，畸变',
      '总结：一张雪夜城门的高落差俯视成图',
    ])
  })
})

/**
 * 协议信封不进气泡 + 思考区随正文自动开合。
 *
 * 模型按调用协议收口时常把 `{"calls":[]}` 和正文写在同一轮回复里，结算记录的 `text` 因此带着它；
 * 记录是事实源不在源头改写，剥除发生在取用为气泡时——所以判据必须同时覆盖**结算腿**与**流式腿**：
 * 只测结算会漏掉逐字长出来的半截信封，只测流式会漏掉入库后的历史卡片。
 */
describe('协议信封剥除与思考区自动开合', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetAgentStreams()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetAgentStreams()
  })

  test('结算正文前导的空信封不进气泡，正文本身逐字保留', () => {
    const { container } = renderCard(
      message('run-env-1', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '{"calls":[]}\n\n已完成第一章成稿写入。\n\n一、已交付文件',
        },
      ]),
      false,
    )
    const bubble = answerBox(container)
    expect(bubble?.textContent).toBe('已完成第一章成稿写入。一、已交付文件')
    expect(bubble?.textContent).not.toContain('calls')
    expect(bubble?.querySelectorAll('p.ws-plan-md-line')).toHaveLength(2)
  })

  test('围栏形制与结尾形制同样剥除；真 JSON 正文不误伤', () => {
    const fenced = renderCard(
      message('run-env-2', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '```json\n{"calls": []}\n```\n正文',
        },
      ]),
      false,
    )
    expect(answerBox(fenced.container)?.textContent).toBe('正文')
    fenced.unmount()

    // 模型写的交付 JSON 不是信封，不能连正文一起吃掉
    const kept = renderCard(
      message('run-env-3', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '{"title":"第一章","words":3000}',
        },
      ]),
      false,
    )
    expect(answerBox(kept.container)?.textContent).toBe('{"title":"第一章","words":3000}')
  })

  test('只有信封没有正文 ⇒ 整块气泡不出现（无空壳）', () => {
    const { container } = renderCard(
      message('run-env-4', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '{"calls":[]}',
        },
      ]),
      false,
    )
    expect(container.querySelector('.agent-card-answer')).toBeNull()
  })

  test('流式腿：半截信封先不显示，补全后仍不显示，正文一到就只显示正文', () => {
    const { container } = renderCard(
      message('run-env-5', 'running', [
        { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'running', stepId: 'st-1' },
      ]),
    )
    for (const piece of ['{', '"cal', 'ls":[]}', '\n\n已完成第一章']) {
      act(() => {
        applyAgentToken({ agentRunId: 'run-env-5', stepId: 'st-1', channel: 'content', text: piece })
      })
      flush()
    }
    expect(answerBox(container)?.textContent).toBe('已完成第一章')
    expect(answerBox(container)?.textContent).not.toContain('{')
  })

  test('思考区在正文开始前自动展开，正文一出现自动收起', () => {
    const { container } = renderCard(
      message('run-th-1', 'running', [
        { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'running', stepId: 'st-1' },
      ]),
    )
    const toggle = () => screen.getByRole('button', { name: '思考过程' })
    act(() => {
      applyAgentToken({ agentRunId: 'run-th-1', stepId: 'st-1', channel: 'reasoning', text: '先定基调' })
    })
    flush()
    expect(container.querySelector('.agent-card-thinking')).not.toBeNull()
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    expect(container.querySelector('.agent-card-thinking-text')?.textContent).toBe('先定基调')

    act(() => {
      applyAgentToken({ agentRunId: 'run-th-1', stepId: 'st-1', channel: 'content', text: '正文开头' })
    })
    flush()
    expect(toggle(), '正式输出已开始却仍摊开思考区').toHaveAttribute('aria-expanded', 'false')
    expect(container.querySelector('.agent-card-thinking-text')).toBeNull()
    expect(answerBox(container)?.textContent).toBe('正文开头')
  })

  test('用户手动开合后不再自动改（自动态让位于人的操作）', () => {
    const { container } = renderCard(
      message('run-th-2', 'running', [
        { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'running', stepId: 'st-1' },
      ]),
    )
    act(() => {
      applyAgentToken({ agentRunId: 'run-th-2', stepId: 'st-1', channel: 'reasoning', text: '推理' })
      applyAgentToken({ agentRunId: 'run-th-2', stepId: 'st-1', channel: 'content', text: '正文' })
    })
    flush()
    const toggle = screen.getByRole('button', { name: '思考过程' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    act(() => {
      toggle.click()
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    act(() => {
      applyAgentToken({ agentRunId: 'run-th-2', stepId: 'st-1', channel: 'content', text: '继续长' })
    })
    flush()
    expect(toggle, '正文继续增长时把用户手动展开的思考区又收了起来').toHaveAttribute('aria-expanded', 'true')
  })
})

describe('增量合并与结算校平（1114 AC-10／FE-02）', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetAgentStreams()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetAgentStreams()
  })

  const running = message('run-g', 'running', [
    { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'running', stepId: 'st-1' },
  ])
  const settled = message('run-g', 'succeeded', [
    {
      key: 'turn-1',
      kind: 'llm',
      title: '第 1 轮',
      status: 'succeeded',
      stepId: 'st-1',
      text: '甲乙丙丁完整正文',
      reasoning: '完整推理',
    },
  ])

  test('长度单调增、中途严格小于终值，结算后界面文本等于记录', () => {
    const { container, rerender } = renderCard(running)
    expect(answerBox(container), '在途首帧前就该有气泡容器').toBeNull()

    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '甲乙' })
    })
    flush()
    const first = answerBox(container)?.textContent ?? ''
    expect(first).toBe('甲乙')

    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '丙丁' })
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'reasoning', text: '想' })
    })
    flush()
    const second = answerBox(container)?.textContent ?? ''
    expect(second.length, '增量合并后长度未增长').toBeGreaterThan(first.length)
    expect(second).toBe('甲乙丙丁')

    // 中途读数严格小于结算终值（AC-10 的「小于」半边）
    expect(second.length).toBeLessThan('甲乙丙丁完整正文'.length)
    // 在途兜底态：气泡带 pending 标记，但不出「未完整」提示
    expect(container.querySelector('.agent-card-answer')?.className).toContain('is-pending')
    expect(container.querySelector('.agent-card-answer-incomplete')).toBeNull()
    // 推理道与正文道分离（D-06）：思考区拿到的是推理原文，不是正文片段
    const toggle = screen.getByRole('button', { name: '思考过程' })
    expect(toggle).toBeInTheDocument()

    rerender(
      <WorkspaceAgentCard
        message={settled}
        live={false}
        onCancel={vi.fn()}
        onZoomImage={vi.fn()}
        onCopyInput={vi.fn()}
      />,
    )
    expect(answerBox(container)?.textContent).toBe('甲乙丙丁完整正文')
    expect(container.querySelector('.agent-card-answer')?.className).not.toContain('is-pending')
  })

  test('换步即重开草稿：上一轮的中间文本不并入下一轮气泡', () => {
    const { container } = renderCard(running)
    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '第一轮旁白' })
    })
    flush()
    expect(answerBox(container)?.textContent).toBe('第一轮旁白')

    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-2', channel: 'content', text: '第二轮开头' })
    })
    flush()
    expect(answerBox(container)?.textContent).toBe('第二轮开头')
  })

  test('运行进入终态作废在途读数：没有结算正文就不留幽灵气泡', () => {
    const { container } = renderCard(running)
    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '半截' })
    })
    flush()
    expect(answerBox(container)?.textContent).toBe('半截')

    act(() => {
      clearAgentStream('run-g')
    })
    expect(answerBox(container), '终态清理后仍在渲染增量读数').toBeNull()
    expect(agentStreamOf('run-g')).toBeNull()
  })

  test('非在途卡片不消费增量（历史卡片只按记录渲染）', () => {
    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '在途字' })
    })
    flush()
    expect(agentStreamOf('run-g')?.text).toBe('在途字')
    const { container } = renderCard(running, false)
    expect(answerBox(container)).toBeNull()
  })

  test('重置只作废读数、不掉订阅：换账号后同一张卡片仍能继续长字', () => {
    const { container } = renderCard(running)
    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '甲' })
    })
    flush()
    expect(answerBox(container)?.textContent).toBe('甲')

    act(() => {
      resetAgentStreams()
    })
    flush()
    expect(answerBox(container), '重置后旧读数仍在渲染').toBeNull()

    act(() => {
      applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: '乙' })
    })
    flush()
    expect(answerBox(container)?.textContent, '重置连订阅一起清了：在途卡片永久停在空白').toBe('乙')
  })

  test('合帧确实发生：同一窗口内多帧只发布一次读数', () => {
    act(() => {
      for (const piece of ['一', '二', '三', '四']) {
        applyAgentToken({ agentRunId: 'run-g', stepId: 'st-1', channel: 'content', text: piece })
      }
    })
    // 窗口未到：尚未发布（草稿只在合并窗口落一次）
    expect(agentStreamOf('run-g')).toBeNull()
    expect(agentStreamPendingRuns()).toBe(1)
    flush()
    expect(agentStreamOf('run-g')?.text).toBe('一二三四')
    expect(agentStreamPendingRuns(), '合并窗口未回收，定时器泄漏').toBe(0)
  })
})

/**
 * 两侧读数（1114 §4 假绿面第 4 条）：卡片用到的 `agent-card*` 类名逐枚要在样式表里有规则；
 * 类名集合从组件源码现读复算，不写死清单（写死会让改名变成静默绿）。
 */
describe('卡片类名两侧读数（1114 I-08 附带判据）', () => {
  test('组件用到的每枚 agent-card* 类名在 workspace.css 都有规则', () => {
    const source = readFileSync(COMPONENT, 'utf8')
    const css = readFileSync(CSS, 'utf8')
    const used = [...new Set([...source.matchAll(/agent-card[a-z0-9-]*/g)].map((m) => m[0]))]
      .filter((cls) => !cls.endsWith('-'))
      .sort()
    expect(used.length, '类名集合过小意味着检索面塌了，判据不得静默空转').toBeGreaterThanOrEqual(20)
    for (const cls of [
      'agent-card-answer',
      'agent-card-answer-md',
      'agent-card-answer-incomplete',
      'agent-card-thinking',
      'agent-card-thinking-toggle',
      'agent-card-thinking-text',
      'agent-card-thinking-chevron',
      'agent-card-thinking-label',
    ]) {
      expect(used, `组件未再使用 ${cls}`).toContain(cls)
    }
    for (const cls of used) {
      const pattern = new RegExp('\\.' + cls + '(?![A-Za-z0-9_-])')
      expect(css, `workspace.css 缺 .${cls} 规则`).toMatch(pattern)
    }
  })

  test('气泡与思考区各有非零排版属性，防「规则在场但形制塌了」', () => {
    const css = readFileSync(CSS, 'utf8')
    const ruleBody = (selector: string): string => {
      const at = css.indexOf(`${selector} {`)
      if (at < 0) throw new Error(`workspace.css 没有 ${selector} 规则`)
      return css.slice(at, css.indexOf('}', at))
    }
    // 1116 改判：交付物不是引用块，左侧高亮条撤掉（原断言为 `toContain('border-left')`）。
    // 只锁「没有 border-left」不够——`border` 简写也能画出左缘，故连 `border-left` 的显式声明一起禁。
    expect(ruleBody('.ws-page .agent-card-answer')).not.toContain('border-left')
    expect(ruleBody('.ws-page .agent-card-answer')).toContain('border: 1px solid')
    // 在途态仍要有可见区别：整圈虚线（原先只把左边改虚线，随左边框一起退场）
    expect(ruleBody('.ws-page .agent-card-answer.is-pending')).toContain('dashed')
    // 正文是给人读的：字号与行高不得退回「一行一段挤成一片」的形制
    expect(ruleBody('.ws-page .agent-card-answer-md')).toContain('font-size: 13px')
    expect(ruleBody('.ws-page .agent-card-answer-md')).toContain('line-height: 1.85')
    // 推理原文要能保住换行与等宽，否则整段糊成一行
    expect(ruleBody('.ws-page .agent-card-thinking-text')).toContain('white-space: pre-wrap')
    expect(ruleBody('.ws-page .agent-card-thinking-text')).toContain('font-family: var(--font-mono)')
    // 折叠态的可访问性指示：箭头转向由 aria-expanded 驱动（不靠额外类名）
    expect(ruleBody(".ws-page .agent-card-thinking-toggle[aria-expanded='true'] .agent-card-thinking-chevron"))
      .toContain('rotate(90deg)')
  })
})

/**
 * 1116：带内容的调用块与截断调用块。
 *
 * 实测缺陷：模型把十章正文塞进一次 `write_article` 调用、输出被上限截断，
 * `parseAgentReply` 认不出这坨半截 JSON ⇒ 走「0 调用 = 纯文本终稿」那条腿，
 * 原始协议字符（含整章正文）当成正式回答铺进气泡。旧剥除腿只认空信封 `{"calls":[]}`。
 */
describe('调用块不进正式回答（1116）', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetAgentStreams()
  })
  afterEach(() => {
    vi.useRealTimers()
    resetAgentStreams()
  })

  test('带内容的完整调用块不进气泡，同轮的正文字面保留', () => {
    const { container } = renderCard(
      message('run-blk-1', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '已完成第一章。\n{"calls":[{"tool":"write_article","args":{"path":"第一章.md","content":"正文"}}]}\n\n稍后继续。',
        },
      ]),
      false,
    )
    const bubble = answerBox(container)
    expect(bubble?.textContent).toBe('已完成第一章。稍后继续。')
    expect(bubble?.textContent).not.toContain('write_article')
    expect(bubble?.textContent).not.toContain('{')
  })

  test('截断的调用块整段不显示 ⇒ 不留幽灵气泡（无空壳）', () => {
    const { container } = renderCard(
      message('run-blk-2', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          text: '{"calls":[{"tool":"write_article","args":{"path":"第一章.md","content":"# 第一章\n\n陈传青今天接了个怪单',
        },
      ]),
      false,
    )
    expect(container.querySelector('.agent-card-answer')).toBeNull()
  })

  test('正文里的花括号不提前判闭：字符串字面量感知', () => {
    const { container } = renderCard(
      message('run-blk-3', 'succeeded', [
        {
          key: 'turn-1',
          kind: 'llm',
          title: '第 1 轮',
          status: 'succeeded',
          stepId: 'st-1',
          // content 里有一枚 `}`，按朴素花括号计数会在它这里闭合、把尾巴 `]}` 漏进气泡
          text: '{"calls":[{"tool":"write_article","args":{"content":"他说完就走了} 关上门"}}]}\n\n第一章已写入。',
        },
      ]),
      false,
    )
    expect(answerBox(container)?.textContent).toBe('第一章已写入。')
  })

  test('流式腿：调用块长字期间不显示，收口后的正文才进气泡', () => {
    const { container } = renderCard(
      message('run-blk-4', 'running', [
        { key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'running', stepId: 'st-1' },
      ]),
    )
    for (const piece of [
      '{"calls":[{"tool":"write_article"',
      ',"args":{"content":"十章正文',
      '"}}]}\n\n',
      '第一章已写入',
    ]) {
      act(() => {
        applyAgentToken({ agentRunId: 'run-blk-4', stepId: 'st-1', channel: 'content', text: piece })
      })
      flush()
      expect(answerBox(container)?.textContent ?? '').not.toContain('calls')
    }
    expect(answerBox(container)?.textContent).toBe('第一章已写入')
  })
})
