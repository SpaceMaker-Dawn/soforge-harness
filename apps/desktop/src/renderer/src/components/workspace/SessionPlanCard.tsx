import { useEffect, useState } from 'react'
import { SoButton } from 'soforge-design'
import { planTitleOfBody, type WorkspacePlanMessageDoc, type WorkspacePlanPhase } from '@desktop/shared/workspace'
import { useI18n } from '@/i18n'
import { MarkdownLite } from '@/components/workspace/MarkdownLite'

export interface SessionPlanCardProps {
  plan: WorkspacePlanMessageDoc
  /** 整条事件流的水位；计划卡与清单卡展示同一个值 */
  watermark: number
  busy?: boolean
  onSave(body: string): void
  onSubmit(body: string): void
  onOpenReview(): void
}

const PHASE_CHIP: Record<WorkspacePlanPhase, string> = {
  planning: 'chip chip-cyan',
  review: 'chip chip-gold',
  locked: 'chip chip-green',
}

const PHASE_ICON: Record<WorkspacePlanPhase, string> = {
  planning: '#i-clock',
  review: '#i-clock',
  locked: '#i-check',
}

export function SessionPlanCard({
  plan,
  watermark,
  busy = false,
  onSave,
  onSubmit,
  onOpenReview,
}: SessionPlanCardProps) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(plan.body)

  // 保存/评审/智能体写入后都以投影回读为准（不在卡片里维护第二份计划）。
  useEffect(() => {
    setDraft(plan.body)
  }, [plan.body])

  const title = planTitleOfBody(draft) || planTitleOfBody(plan.body) || plan.title
  const missingTitle = !planTitleOfBody(draft)

  return (
    <article
      className={`ws-plan-card is-${plan.phase}`}
      data-testid="plan-card"
      data-plan-id={plan.id}
      data-watermark={watermark}
    >
      <header className="ws-plan-card-head">
        <span className={PHASE_CHIP[plan.phase]} data-testid="plan-phase-chip">
          <svg className="icon" aria-hidden="true">
            <use href={PHASE_ICON[plan.phase]} />
          </svg>
          {t(`workspace.plan.chip.${plan.phase}`)}
        </span>
        <span className="ws-plan-card-title" title={title}>
          {title || t('workspace.plan.untitled')}
        </span>
        <span className="ws-plan-card-time">{plan.time}</span>
      </header>

      {plan.phase === 'planning' ? (
        <>
          <textarea
            className="ws-plan-card-editor"
            aria-label={t('workspace.plan.bodyAria')}
            placeholder={t('workspace.plan.bodyPlaceholder')}
            value={draft}
            spellCheck={false}
            onChange={(event) => setDraft(event.target.value)}
          />
          {missingTitle ? (
            <p className="ws-plan-card-warning" role="alert" data-testid="plan-title-warning">
              {t('workspace.plan.titleMissing')}
            </p>
          ) : null}
          <div className="ws-plan-card-actions">
            <SoButton
              variant="secondary"
              size="small"
              disabled={busy || missingTitle}
              data-testid="plan-save"
              onClick={() => onSave(draft)}
            >
              {busy ? t('workspace.plan.saving') : t('workspace.plan.save')}
            </SoButton>
            <SoButton
              variant="primary"
              size="small"
              disabled={busy || missingTitle}
              data-testid="plan-submit"
              onClick={() => onSubmit(draft)}
            >
              {t('workspace.plan.submit')}
            </SoButton>
          </div>
        </>
      ) : (
        <>
          {missingTitle ? (
            <p className="ws-plan-card-warning" role="alert" data-testid="plan-title-warning">
              {t('workspace.plan.titleMissing')}
            </p>
          ) : null}
          <MarkdownLite body={plan.body} className="ws-plan-md" testId="plan-markdown" />
          {plan.phase === 'review' ? (
            <div className="ws-plan-card-actions">
              <SoButton
                variant="primary"
                size="small"
                data-testid="plan-open-review"
                onClick={onOpenReview}
              >
                {t('workspace.plan.openReview')}
              </SoButton>
            </div>
          ) : null}
        </>
      )}
    </article>
  )
}
