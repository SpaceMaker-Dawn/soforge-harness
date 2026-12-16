import { render } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { GenerationRequest } from '@desktop/shared/workspace'
import { resolveComposerDispatch } from '@/workspace/composerOwnership'
import { PromptDraftStore } from '@/workspace/promptDraft'
import { defaultPromptPresets } from '@desktop/shared/workspace'
import { promptPresetService } from '@/services/prompt-presets'
import { WorkspacePromptDraftCard } from '@/components/workspace/WorkspacePromptDraftCard'

/**
 * 1108 I-07／方案验收 AC-13：命中的提示词预设片段要在建议卡上看得见（用户原话
 * 「可由 AI 触发填充预设提示词片段，如：关于身材的沙漏型性感身材、关于服装的古风高交领右衽服装」）。
 * 三条判据：① 启用且命中 ⇒ 列出其名；② 停用该片断 ⇒ 区块不再出现；③ 无命中 ⇒ 整块不渲染（不留空标题）。
 * 判定与提交面同源——都读 `resolvePromptPresets(draft.source, …)`，所以这里只验渲染面不再新增口径。
 */

const TRIGGER_TEXT = '画一个沙漏身材的角色，全身立绘'
const HIT_NAME = '成年女性角色 · 国漫身材'

function readyDraft(source: string) {
  const request: GenerationRequest = {
    mode: 't2i',
    prompt: source,
    count: 1,
    ratio: { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' },
    negative: '',
    seed: '',
    steps: '',
    cfg: '',
    invocation: 'local',
    endpoint: '',
  }
  const store = new PromptDraftStore()
  // 1114 D-01：决策链的入口键 `mode` 换成归属轴 `ownership`（值域只剩 agent／free）；`skillId` 取的是技能位，不在退场面
  const chain = resolveComposerDispatch({ ownership: 'free', agentId: null, skillId: request.mode, confirmed: false })
  const draft = store.begin('s1', request, chain)
  store.succeed('s1', draft.seq, { prompt: '角色立绘', negative: '', model: 'llama3.1:8b' })
  return store.get('s1')!
}

function renderCard(source: string) {
  return render(
    <WorkspacePromptDraftCard
      draft={readyDraft(source)}
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
      onRetry={vi.fn()}
      onQuote={vi.fn()}
      onCopy={vi.fn()}
      onCopyNegative={vi.fn()}
    />,
  )
}

afterEach(() => {
  promptPresetService.store.set(defaultPromptPresets())
})

test('启用片段命中 ⇒ 建议卡列出该片断名，未命中的名不出现', () => {
  const { container } = renderCard(TRIGGER_TEXT)
  const block = container.querySelector('[data-draft-presets]')
  expect(block).not.toBeNull()
  expect(block?.textContent).toContain(HIT_NAME)
  expect(block?.textContent).not.toContain('3D CG 画面风格')
  expect(container.textContent).toContain('预设片段')
})

test('停用该片段 ⇒ 预设区块整体不再出现（不是留空标题）', () => {
  promptPresetService.store.set(
    defaultPromptPresets().map((preset) => (preset.name === HIT_NAME ? { ...preset, enabled: false } : preset)),
  )
  const { container } = renderCard(TRIGGER_TEXT)
  expect(container.querySelector('[data-draft-presets]')).toBeNull()
  expect(container.textContent).not.toContain('预设片段')
})

test('消息未命中任何片段 ⇒ 整块不渲染，正向/反向块不受影响', () => {
  const { container } = renderCard('画一张普通的海边日落风景')
  expect(container.querySelector('[data-draft-presets]')).toBeNull()
  expect(container.querySelector('[data-draft-prompt]')).not.toBeNull()
})
