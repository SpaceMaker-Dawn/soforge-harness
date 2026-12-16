import { useMemo } from 'react'
import { useI18n } from '@/i18n'
import { skillTitle } from '@/services/skills'
import { usePromptPresets } from '@/services/prompt-presets'
import { resolvePromptPresets } from '@desktop/shared/workspace'
import { matchModelBrand, modelDisplayName } from '@desktop/shared/model-brand'
import { ModelBrandIcon } from '@/components/ModelBrandIcon'
import type { PendingPromptDraft } from '@/workspace/promptDraft'

const INTENT_FIELDS = [
  ['subject', 'workspace.draft.intent.subject'],
  ['appearance', 'workspace.draft.intent.appearance'],
  ['scene', 'workspace.draft.intent.scene'],
  ['composition', 'workspace.draft.intent.composition'],
  ['lighting', 'workspace.draft.intent.lighting'],
  ['style', 'workspace.draft.intent.style'],
  ['quality', 'workspace.draft.intent.quality'],
] as const

export interface WorkspacePromptDraftCardProps {
  draft: PendingPromptDraft
  onConfirm: (draft: PendingPromptDraft) => void
  onCancel: (draft: PendingPromptDraft) => void
  onRetry: (draft: PendingPromptDraft) => void
  onQuote: (draft: PendingPromptDraft) => void
  onCopy: (draft: PendingPromptDraft) => void
  onCopyNegative: (draft: PendingPromptDraft) => void
}

export function WorkspacePromptDraftCard({
  draft,
  onConfirm,
  onCancel,
  onRetry,
  onQuote,
  onCopy,
  onCopyNegative,
}: WorkspacePromptDraftCardProps) {
  const { t } = useI18n()
  const organizing = draft.status === 'organizing'
  const ready = draft.status === 'ready'
  const failed = draft.status === 'failed'
  const statusLine = organizing
    ? t('workspace.draft.statusOrganizing')
    : ready
      ? t('workspace.draft.statusReady')
      : t('workspace.draft.statusFailed')
  const notConfigured = draft.error?.code === 'not_configured'
  // 2026-12-13：整理失败自动降级成的规则卡（ready 态）仍要留住「未配置模型」指引与「重试整理」入口，
  // 否则降级把「去哪里配置」「再试一次」一起弄丢（`ruleCause === 'off'` 是用户主动关闭，没调过模型，不给重试）
  const downgraded = draft.origin === 'rule' && Boolean(draft.ruleCause) && draft.ruleCause !== 'off'
  const showNotConfigured = notConfigured || (draft.origin === 'rule' && draft.ruleCause === 'not_configured')
  const intentEntries = INTENT_FIELDS.flatMap(([key, labelKey]) => {
    const value = draft.intent?.[key]?.trim()
    return value ? [{ key, label: t(labelKey), value }] : []
  })
  const promptPresets = usePromptPresets()
  // 1108 R-09：本轮填进提示词的预设片段名，判定与提交面同源（按用户原文的触发词命中）
  const presetNames = useMemo(
    () => resolvePromptPresets(draft.source, promptPresets).matched.map((preset) => preset.name.trim()).filter(Boolean),
    [draft.source, promptPresets],
  )
  // 1108 R-06／R-07：有尺寸结论时把「比例 · 实际像素」并显，缺省仍只显会话比例
  const sizeLabel = draft.size
    ? `${draft.size.ratio} · ${draft.size.width} × ${draft.size.height}`
    : draft.request.ratio.ratio

  // 2026-12-14 项 1：`is-${draft.status}` 的装配形制不动（下游样式与用例都依赖 `is-ready`），
  // 降级那一轮另加 `is-degraded` 钩子位去取警示档；`ruleCause === 'off'` 不在 `downgraded` 集合内 ⇒ 不上色。
  return (
    <article
      className={`msg msg-forge msg-draft is-${draft.status}${downgraded ? ' is-degraded' : ''}`}
    >
      <div className="forge-head">
        <span className="forge-avatar" aria-hidden="true">
          <svg className="icon">
            <use href="#i-sparkles" />
          </svg>
        </span>
        <div className="forge-id">
          <b>
            {t('workspace.draft.title')} · {skillTitle(draft.request.mode)}
          </b>
          <span>{statusLine}</span>
        </div>
        <div className="forge-params">
          {draft.request.mode === 'archive' ? (
            <span>{t('workspace.generation.stageCount')}</span>
          ) : (
            <span>{t('workspace.generation.imageCount', draft.request.count)}</span>
          )}
          <span data-draft-size>{sizeLabel}</span>
          {Number(draft.request.steps) > 0 ? (
            <span>{t('workspace.generation.steps', Number(draft.request.steps))}</span>
          ) : null}
          {draft.request.seed ? <span>SEED {draft.request.seed}</span> : null}
        </div>
      </div>

      {organizing ? (
        <div className="draft-status" role="status">
          <span className="draft-dot" aria-hidden="true" />
          <div>
            <b>{t('workspace.draft.organizing')}</b>
            <p>{t('workspace.draft.organizingHint')}</p>
          </div>
        </div>
      ) : null}

      {ready ? (
        <>
          {intentEntries.length ? (
            <div className="draft-intent">
              <span className="draft-label">{t('workspace.draft.intentLabel')}</span>
              <dl>
                {intentEntries.map((entry) => (
                  <div className="draft-intent-row" key={entry.key}>
                    <dt>{entry.label}</dt>
                    <dd>{entry.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}

          <div className="draft-body">
            <span className="draft-label">{t('workspace.draft.positiveLabel')}</span>
            <p className="draft-prompt" data-draft-prompt>
              {draft.prompt}
            </p>
          </div>

          {draft.negative.trim() ? (
            <div className="draft-body">
              <span className="draft-label">{t('workspace.draft.negativeLabel')}</span>
              <p className="draft-prompt is-negative" data-draft-negative>
                {draft.negative}
              </p>
              <div className="draft-meta">
                <span>{t('workspace.draft.negativeHint')}</span>
              </div>
            </div>
          ) : null}

          {/* 2026-12-13：总结块复用正向/反向同一套 draft-body / -label / -prompt 类，不另起视觉 */}
          {draft.summary.trim() ? (
            <div className="draft-body">
              <span className="draft-label">{t('workspace.draft.summaryLabel')}</span>
              <p className="draft-prompt" data-draft-summary>
                {draft.summary}
              </p>
            </div>
          ) : null}

          {/* 1108 R-09：命中的预设片段名复用 draft-meta 视觉，无命中整块不渲染（不留空标题） */}
          {presetNames.length ? (
            <div className="draft-body">
              <span className="draft-label">{t('workspace.draft.presetLabel')}</span>
              <div className="draft-meta" data-draft-presets>
                {presetNames.map((name) => (
                  <span key={name}>{name}</span>
                ))}
              </div>
            </div>
          ) : null}

          {/* 与 is-failed 态同用一个判定：ready 态里 draft.error 已被 succeed() 清空，
              「未配置模型」指引只能靠 ruleCause 传下来（摘掉这条合取，降级就把指引连同出路一起弄丢） */}
          {showNotConfigured ? <p className="draft-note">{t('workspace.draft.notConfigured')}</p> : null}

          <div className="draft-meta">
            {/* 规则整理卡没有模型可报，占同一枚 `draft-model` 位说明成因，不新造视觉 */}
            {draft.origin === 'rule' ? (
              <span className="draft-model" data-draft-rule>
                {t('workspace.draft.ruleBadge')}
              </span>
            ) : draft.model ? (
              <span className="draft-model" title={draft.model}>
                <ModelBrandIcon brand={matchModelBrand(draft.model)} />
                {t('workspace.draft.model', { model: modelDisplayName(draft.model) })}
              </span>
            ) : null}
            <span>{t('workspace.draft.textCommandHint')}</span>
          </div>
        </>
      ) : null}

      {failed ? (
        <div className="gen-error" role="alert">
          <b>{t('workspace.draft.titleFailed')}</b>
          <p>{draft.error?.message || t('workspace.draft.failedDefault')}</p>
          {showNotConfigured ? <p className="draft-note">{t('workspace.draft.notConfigured')}</p> : null}
        </div>
      ) : null}

      <div className="result-bar">
        <div className="result-note">{t('workspace.draft.pendingNote')}</div>
        <div className="result-actions">
          {organizing ? (
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => onCancel(draft)}>
              {t('workspace.draft.cancel')}
            </button>
          ) : null}
          {ready ? (
            <>
              <button className="btn btn-primary btn-sm" type="button" onClick={() => onConfirm(draft)}>
                <svg className="icon" aria-hidden="true">
                  <use href="#i-check" />
                </svg>
                {t('workspace.draft.start')}
              </button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => onQuote(draft)}>
                <svg className="icon" aria-hidden="true">
                  <use href="#i-copy" />
                </svg>
                {t('workspace.draft.quote')}
              </button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => onCopy(draft)}>
                <svg className="icon" aria-hidden="true">
                  <use href="#i-copy" />
                </svg>
                {t('workspace.draft.copyPositive')}
              </button>
              {draft.negative.trim() ? (
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  onClick={() => onCopyNegative(draft)}
                >
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-copy" />
                  </svg>
                  {t('workspace.draft.copyNegative')}
                </button>
              ) : null}
              {downgraded ? (
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => onRetry(draft)}>
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-refresh" />
                  </svg>
                  {t('workspace.draft.retry')}
                </button>
              ) : null}
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => onCancel(draft)}>
                {t('workspace.draft.cancel')}
              </button>
            </>
          ) : null}
          {failed ? (
            <>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => onCancel(draft)}>
                {t('workspace.draft.cancel')}
              </button>
              <button className="btn btn-primary btn-sm" type="button" onClick={() => onRetry(draft)}>
                <svg className="icon" aria-hidden="true">
                  <use href="#i-refresh" />
                </svg>
                {t('workspace.draft.retry')}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  )
}
