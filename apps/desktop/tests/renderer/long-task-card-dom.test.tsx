import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type {
  SessionLongTaskProjection,
  WorkspaceAgentMessage,
} from '@desktop/shared/workspace'
import { SessionLongTaskCard, longTaskPercentOf } from '@/components/workspace/SessionLongTaskCard'
import { WorkspaceAgentCard } from '@/components/workspace/WorkspaceAgentCard'

/**
 * Agent Long Task 规范：长任务进度的用户可见反馈。
 *
 * 断言卡片只读投影（`count`/`current`/`progressbar`/单元状态），刷新后跟着投影重渲染、
 * 终态与空/未知态不伪造、运行卡片内走紧凑形制；另锁三语 `workspace.longTask` 键集一致。
 */

function projection(overrides: Partial<SessionLongTaskProjection> = {}): SessionLongTaskProjection {
  return {
    known: true,
    units: [
      { key: 'item-1', title: '第一章 初见', status: 'done' },
      { key: 'item-2', title: '第二章 夜行', status: 'running' },
      { key: 'item-3', title: '第三章 归途', status: 'pending' },
    ],
    total: 3,
    done: 1,
    currentKey: 'item-2',
    derivedFromSeq: 7,
    ...overrides,
  }
}

function agentMessage(): WorkspaceAgentMessage {
  return {
    kind: 'agent',
    id: 'msg-long-task',
    time: '12:00',
    agentRunId: 'run-long-task',
    presetId: 'agent-novelist',
    agentName: '小说创作智能体',
    input: '续写三章',
    status: 'running',
    steps: [{ key: 'turn-1', kind: 'llm', title: '第 1 轮', status: 'succeeded', turnIndex: 1 }],
    images: [],
  }
}

describe('SessionLongTaskCard 用户可见进度', () => {
  test('展示计数、当前单元、进度条与单元状态；水位来自投影', () => {
    render(<SessionLongTaskCard longTask={projection()} watermark={7} />)

    const card = screen.getByTestId('long-task-card')
    expect(card).toHaveAttribute('data-watermark', '7')
    expect(card).toHaveAttribute('data-done', '1')
    expect(card).toHaveAttribute('data-total', '3')
    expect(card).toHaveAttribute('data-current', 'item-2')
    expect(card).toHaveAttribute('data-finished', 'false')
    expect(screen.getByTestId('long-task-count')).toHaveTextContent('1/3 已完成')
    expect(screen.getByTestId('long-task-current')).toHaveTextContent('当前单元：第二章 夜行')

    const bar = screen.getByRole('progressbar', { name: '长任务完成进度' })
    expect(bar).toHaveAttribute('aria-valuenow', '1')
    expect(bar).toHaveAttribute('aria-valuemax', '3')
    expect(bar.querySelector('.ws-long-task-bar-fill')).toHaveStyle({ width: '33%' })

    const units = screen.getAllByTestId('long-task-unit')
    expect(units.map((item) => item.getAttribute('data-unit-key'))).toEqual(['item-1', 'item-2', 'item-3'])
    expect(units.map((item) => item.getAttribute('data-unit-status'))).toEqual(['done', 'running', 'pending'])
    expect(units[0]).toHaveTextContent('已完成')
    expect(units[1]).toHaveTextContent('进行中')
    expect(units[2]).toHaveTextContent('待执行')
    expect(screen.queryByTestId('long-task-finished')).toBeNull()
  })

  test('投影刷新后进度/当前单元/状态跟着重渲染，不保留第二份本地真值', () => {
    const { rerender } = render(<SessionLongTaskCard longTask={projection()} watermark={7} />)
    const next = projection({
      units: [
        { key: 'item-1', title: '第一章 初见', status: 'done' },
        { key: 'item-2', title: '第二章 夜行', status: 'done' },
        { key: 'item-3', title: '第三章 归途（修订）', status: 'running' },
      ],
      total: 3,
      done: 2,
      currentKey: 'item-3',
      derivedFromSeq: 12,
    })
    rerender(<SessionLongTaskCard longTask={next} watermark={12} />)

    expect(screen.getByTestId('long-task-card')).toHaveAttribute('data-watermark', '12')
    expect(screen.getByTestId('long-task-count')).toHaveTextContent('2/3 已完成')
    expect(screen.getByTestId('long-task-current')).toHaveTextContent('当前单元：第三章 归途（修订）')
    expect(screen.getByRole('progressbar', { name: '长任务完成进度' })).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByRole('progressbar').querySelector('.ws-long-task-bar-fill')).toHaveStyle({ width: '67%' })
    expect(screen.getAllByTestId('long-task-unit')[1]).toHaveAttribute('data-unit-status', 'done')
    expect(screen.getAllByTestId('long-task-unit')[2]).toHaveAttribute('data-unit-status', 'running')
  })

  test('全部单元到终态显示「全部单元已收口」，失败/跳过各自可读；没有当前单元芯片', () => {
    render(
      <SessionLongTaskCard
        longTask={projection({
          units: [
            { key: 'item-1', title: '第一章', status: 'done' },
            { key: 'item-2', title: '第二章', status: 'failed' },
            { key: 'item-3', title: '第三章', status: 'skipped' },
          ],
          total: 3,
          done: 1,
          currentKey: null,
          derivedFromSeq: 20,
        })}
        watermark={20}
      />,
    )
    expect(screen.getByTestId('long-task-finished')).toHaveTextContent('全部单元已收口')
    expect(screen.getByTestId('long-task-summary')).toBeInTheDocument()
    expect(screen.queryAllByTestId('long-task-unit-conclusion')).toHaveLength(0)
    expect(screen.queryByTestId('long-task-current')).toBeNull()
    const units = screen.getAllByTestId('long-task-unit')
    expect(units[1]).toHaveAttribute('data-unit-status', 'failed')
    expect(units[2]).toHaveAttribute('data-unit-status', 'skipped')
    expect(units[1]).toHaveTextContent('失败')
    expect(units[2]).toHaveTextContent('已跳过')
  })

  test('空账本显示空态；未知态整卡不渲染；百分比有界', () => {
    const empty = render(
      <SessionLongTaskCard
        longTask={projection({ units: [], total: 0, done: 0, currentKey: null, derivedFromSeq: 1 })}
        watermark={1}
      />,
    )
    expect(screen.getByText('暂无交付单元')).toBeVisible()
    expect(screen.queryAllByTestId('long-task-unit')).toHaveLength(0)
    expect(screen.queryByTestId('long-task-summary')).toBeNull()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    empty.unmount()

    const unknown = render(
      <SessionLongTaskCard
        longTask={{ known: false, units: [], total: 0, done: 0, currentKey: null, derivedFromSeq: 0 }}
        watermark={0}
      />,
    )
    expect(unknown.container.firstChild).toBeNull()

    expect(longTaskPercentOf(1, 3)).toBe(33)
    expect(longTaskPercentOf(4, 3)).toBe(100)
    expect(longTaskPercentOf(-1, 3)).toBe(0)
    expect(longTaskPercentOf(0, 0)).toBe(0)
  })

  test('紧凑形制只保留计数/进度条/当前单元，不铺单元清单（运行卡片内使用）', () => {
    render(<SessionLongTaskCard longTask={projection()} watermark={9} compact />)
    expect(screen.getByTestId('long-task-card')).toHaveClass('is-compact')
    expect(screen.getByTestId('long-task-count')).toHaveTextContent('1/3 已完成')
    expect(screen.getByTestId('long-task-current')).toHaveTextContent('当前单元：第二章 夜行')
    expect(screen.queryAllByTestId('long-task-unit')).toHaveLength(0)
  })

  test('终态摘要区：逐单元状态/标题/结论，缺失结论不占位，标题回退 key', () => {
    render(
      <SessionLongTaskCard
        longTask={projection({
          units: [
            { key: 'item-1', title: '第一章 初见', status: 'done', conclusion: '开篇与人物关系已落定' },
            { key: 'item-2', title: '', status: 'failed', conclusion: '资料不足，未能续写' },
            { key: 'item-3', title: '第三章 归途', status: 'skipped' },
          ],
          total: 3,
          done: 1,
          currentKey: null,
          derivedFromSeq: 20,
        })}
        watermark={20}
      />,
    )
    const summary = screen.getByTestId('long-task-summary')
    expect(summary).toHaveClass('ws-long-task-summary')
    expect(summary).toHaveTextContent('交付清单')
    const rows = screen.getAllByTestId('long-task-unit')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('已完成')
    expect(rows[0]).toHaveTextContent('第一章 初见')
    expect(within(rows[0]!).getByTestId('long-task-unit-conclusion')).toHaveTextContent('开篇与人物关系已落定')
    expect(rows[1]).toHaveTextContent('失败')
    expect(rows[1]).toHaveTextContent('item-2')
    expect(within(rows[1]!).getByTestId('long-task-unit-conclusion')).toHaveTextContent('资料不足，未能续写')
    expect(rows[2]).toHaveTextContent('已跳过')
    expect(within(rows[2]!).queryByTestId('long-task-unit-conclusion')).toBeNull()
    expect(screen.getAllByTestId('long-task-unit-conclusion')).toHaveLength(2)
  })

  test('非终态不渲染摘要与结论（即使投影已带 conclusion）；不泄漏到进度行', () => {
    render(
      <SessionLongTaskCard
        longTask={projection({
          units: [
            { key: 'item-1', title: '第一章', status: 'running', conclusion: '运行中结论不展示' },
            { key: 'item-2', title: '第二章', status: 'pending' },
          ],
          total: 2,
          done: 0,
          currentKey: 'item-1',
          derivedFromSeq: 8,
        })}
        watermark={8}
      />,
    )
    expect(screen.queryByTestId('long-task-summary')).toBeNull()
    expect(screen.queryAllByTestId('long-task-unit-conclusion')).toHaveLength(0)
    expect(screen.getAllByTestId('long-task-unit')).toHaveLength(2)
  })

  test('终态紧凑形制仍不渲染摘要/结论/单元清单', () => {
    render(
      <SessionLongTaskCard
        longTask={projection({
          units: [
            { key: 'item-1', title: '第一章', status: 'done', conclusion: '完成' },
            { key: 'item-2', title: '第二章', status: 'failed', conclusion: '失败原因' },
          ],
          total: 2,
          done: 1,
          currentKey: null,
          derivedFromSeq: 20,
        })}
        watermark={20}
        compact
      />,
    )
    expect(screen.getByTestId('long-task-card')).toHaveClass('is-compact')
    expect(screen.queryByTestId('long-task-summary')).toBeNull()
    expect(screen.queryAllByTestId('long-task-unit')).toHaveLength(0)
    expect(screen.queryAllByTestId('long-task-unit-conclusion')).toHaveLength(0)
  })
})

describe('WorkspaceAgentCard 内联长任务反馈', () => {
  test('在途运行卡片内显示紧凑长任务进度；非在途或无投影时不显示', () => {
    const live = render(
      <WorkspaceAgentCard
        message={agentMessage()}
        live
        longTask={projection()}
        onCancel={vi.fn()}
        onZoomImage={vi.fn()}
        onCopyInput={vi.fn()}
      />,
    )
    const inline = live.getByTestId('long-task-card')
    expect(inline).toHaveClass('is-compact')
    expect(inline).toHaveTextContent('1/3 已完成')
    expect(inline).toHaveTextContent('当前单元：第二章 夜行')
    live.unmount()

    const history = render(
      <WorkspaceAgentCard
        message={agentMessage()}
        live={false}
        longTask={projection()}
        onCancel={vi.fn()}
        onZoomImage={vi.fn()}
        onCopyInput={vi.fn()}
      />,
    )
    expect(history.queryByTestId('long-task-card')).toBeNull()
    history.unmount()

    const noProjection = render(
      <WorkspaceAgentCard
        message={agentMessage()}
        live
        onCancel={vi.fn()}
        onZoomImage={vi.fn()}
        onCopyInput={vi.fn()}
      />,
    )
    expect(noProjection.queryByTestId('long-task-card')).toBeNull()
  })
})

describe('长任务词条三语契约', () => {
  const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../packages/harness-ui/src/locales')
  const LOCALES = ['zh-CN', 'en-US', 'ko-KR'] as const

  function flatten(value: unknown, prefix = ''): string[] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return prefix ? [prefix] : []
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      flatten(child, prefix ? `${prefix}.${key}` : key),
    )
  }
  function leaf(value: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((acc, key) => {
      if (!acc || typeof acc !== 'object') return undefined
      return (acc as Record<string, unknown>)[key]
    }, value)
  }

  test('workspace.longTask 键集三语一致、无空词条、占位符用单花括号', () => {
    const files = new Map(LOCALES.map((locale) => [
      locale,
      JSON.parse(readFileSync(join(ROOT, locale, 'workspace.json'), 'utf8')) as Record<string, unknown>,
    ]))
    const baseline = flatten(files.get('zh-CN')!.longTask, 'longTask').sort()
    expect(baseline.length).toBeGreaterThan(10)
    for (const locale of LOCALES) {
      const keys = flatten(files.get(locale)!.longTask, 'longTask').sort()
      expect(keys, `${locale} 的 longTask 键集与 zh-CN 不一致`).toEqual(baseline)
      for (const key of keys) {
        const text = leaf(files.get(locale), key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        expect(text, `${locale} 的 ${key} 为空`).not.toBe('')
      }
      const count = leaf(files.get(locale), 'longTask.count') as string
      expect(count).toContain('{done}')
      expect(count).toContain('{total}')
      expect(count).not.toContain('{{')
      expect(typeof leaf(files.get(locale), 'longTask.summaryTitle')).toBe('string')
      const estimate = leaf(files.get(locale), 'longTask.budget.estimate') as string
      for (const token of ['{chars}', '{units}', '{turns}', '{unitChars}', '{limit}']) {
        expect(estimate, `${locale} budget.estimate 缺占位符 ${token}`).toContain(token)
      }
      const limit = leaf(files.get(locale), 'longTask.budget.limit') as string
      for (const token of ['{turns}', '{unitChars}', '{limit}']) {
        expect(limit, `${locale} budget.limit 缺占位符 ${token}`).toContain(token)
      }
    }
  })
})
