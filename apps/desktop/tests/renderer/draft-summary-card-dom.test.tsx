import { render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { GenerationRequest } from '@desktop/shared/workspace'
import { resolveComposerDispatch } from '@/workspace/composerOwnership'
import { PromptDraftStore } from '@/workspace/promptDraft'
import { WorkspacePromptDraftCard } from '@/components/workspace/WorkspacePromptDraftCard'

/**
 * 2026-12-13 用户口径：整理后的回答卡要依次给出「意图分析 → 正向 → 反向 → 总结」。
 * 本用例只验渲染面两件事：① 有总结时反向块之后出现总结区，且复用既有 `draft-body` 视觉；
 * ② 没有总结（重放链逐字复刻、或模型未返回该字段）时不出现空总结块——否则卡片会挂一枚光秃的标签。
 * 措辞更正（2026-12-14 必修 1）：「原文直发」自 2026-12-13 起已不是生产路径，关闭态与失败降级都走
 * 规则兑底、都带总结句；留总结块缺席判据的是重放链（复刻上一轮**实际提交**的那份，非用户原始输入）。
 */

function request(): GenerationRequest {
  return {
    mode: 't2i',
    prompt: '我需要生成一个性感身材的古风女性角色',
    count: 1,
    ratio: { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' },
    negative: '',
    seed: '',
    steps: '',
    cfg: '',
    invocation: 'local',
    endpoint: '',
  }
}

function readyDraft(summary?: string) {
  const store = new PromptDraftStore()
  const req = request()
  // 1114 D-01：决策链的入口键 `mode` 换成归属轴 `ownership`（值域只剩 agent／free）
  const chain = resolveComposerDispatch({ ownership: 'free', agentId: null, skillId: req.mode, confirmed: false })
  const draft = store.begin('s1', req, chain)
  store.succeed('s1', draft.seq, {
    prompt: '古风女性角色，汉服，10 头身，全身构图',
    negative: '低质量，模糊',
    intent: { subject: '古风女性角色' },
    ...(summary === undefined ? {} : { summary }),
    model: 'llama3.1:8b',
  })
  return store.get('s1')!
}

function renderCard(draft: ReturnType<typeof readyDraft>) {
  return render(
    <WorkspacePromptDraftCard
      draft={draft}
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
      onRetry={vi.fn()}
      onQuote={vi.fn()}
      onCopy={vi.fn()}
      onCopyNegative={vi.fn()}
    />,
  )
}

describe('确认卡的总结块（2026-12-13）', () => {
  test('整理给出总结时，总结区排在反向块之后并复用既有 draft-body 类', () => {
    const { container } = renderCard(readyDraft('本轮按 10 头身与纯色背景补齐，保留汉服设定'))
    const summary = container.querySelector('[data-draft-summary]')
    expect(summary).not.toBeNull()
    expect(summary?.parentElement).toHaveClass('draft-body')
    expect(summary).toHaveTextContent('本轮按 10 头身与纯色背景补齐')
    expect(screen.getByText('总结')).toBeVisible()

    const bodies = [...container.querySelectorAll('.draft-body')]
    const labels = bodies.map((body) => body.querySelector('.draft-label')?.textContent)
    // 1108 I-07：该原文命中内置「身材」「服装」两枚预设片段 ⇒ 末尾多一块「预设片段」，
    // 逐枚的两态判据见 `draft-preset-visibility-dom.test.tsx`（AC-13）
    expect(labels).toEqual(['正向提示词', '反向提示词', '总结', '预设片段'])
  })

  test('无总结（重放链逐字复刻或未返回该字段）时不渲染空总结块', () => {
    for (const summary of [undefined, '   ']) {
      const { container, unmount } = renderCard(readyDraft(summary))
      expect(container.querySelector('[data-draft-summary]')).toBeNull()
      // 正向 + 反向 + 预设片段（命中两枚内置片段）
      expect(container.querySelectorAll('.draft-body')).toHaveLength(3)
      unmount()
    }
  })
})
