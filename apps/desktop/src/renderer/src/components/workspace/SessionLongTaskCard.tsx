import type { SessionLongTaskProjection, SessionLongTaskUnitStatus } from '@desktop/shared/workspace'
import { useI18n } from '@/i18n'

export interface SessionLongTaskCardProps {
  longTask: SessionLongTaskProjection
  /** 整条事件流的水位；与计划卡/清单卡展示同一个值 */
  watermark: number
  /** 运行卡片内的紧凑形制：只显计数、进度条与当前单元，不铺单元清单 */
  compact?: boolean
}

const TERMINAL_STATUSES: ReadonlySet<SessionLongTaskUnitStatus> = new Set(['done', 'skipped', 'failed'])

/** 进度百分比：限制在 0–100，总数为 0 时按 0 显示，不出现 NaN/越界宽度。 */
export function longTaskPercentOf(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)))
}

/**
 * Agent Long Task 规范：长任务进度卡（用户可见反馈）。
 *
 * 数据只读 `SessionProjection.longTask`（由 `session:projection` 从事件折叠而来），
 * 本组件不维护第二份进度真值、不自行计时。运行中每有 `unit`/`progress` 事件落账并刷新投影，
 * 卡片即重渲染（当前单元、完成数、进度条、单元状态），终态单元不回退。
 */
export function SessionLongTaskCard({ longTask, watermark, compact = false }: SessionLongTaskCardProps) {
  const { t } = useI18n()
  if (!longTask.known) return null

  const total = longTask.total
  const done = longTask.done
  const percent = longTaskPercentOf(done, total)
  const currentUnit = longTask.currentKey
    ? longTask.units.find((unit) => unit.key === longTask.currentKey)
    : undefined
  const currentTitle = currentUnit?.title || longTask.currentKey || ''
  const settled = total > 0 && longTask.units.every((unit) => TERMINAL_STATUSES.has(unit.status))
  /** 1127（1119 D-04）：只有终态才把单元清单呈现为交付摘要；紧凑条永不铺摘要。 */
  const showSummary = settled && !compact

  return (
    <article
      className={`ws-long-task-card${compact ? ' is-compact' : ''}`}
      data-testid="long-task-card"
      data-watermark={watermark}
      data-done={done}
      data-total={total}
      data-current={longTask.currentKey ?? ''}
      data-finished={settled ? 'true' : 'false'}
      aria-label={t('workspace.longTask.title')}
    >
      <header className="ws-long-task-head">
        <span className="ws-long-task-title">{t('workspace.longTask.title')}</span>
        <span className="ws-long-task-count" data-testid="long-task-count">
          {t('workspace.longTask.count', { done, total })}
        </span>
        {longTask.currentKey ? (
          <span
            className="chip chip-cyan ws-long-task-current"
            data-testid="long-task-current"
            title={currentTitle}
          >
            {t('workspace.longTask.current', { title: currentTitle })}
          </span>
        ) : null}
        {settled ? (
          <span className="chip chip-green" data-testid="long-task-finished">
            {t('workspace.longTask.finished')}
          </span>
        ) : null}
      </header>

      <div
        className="ws-long-task-bar"
        role="progressbar"
        aria-label={t('workspace.longTask.progressAria')}
        aria-valuemin={0}
        aria-valuemax={Math.max(total, 1)}
        aria-valuenow={done}
        data-testid="long-task-bar"
      >
        <span className="ws-long-task-bar-fill" style={{ width: `${percent}%` }} />
      </div>

      {compact ? null : total > 0 ? (
        <section
          className={showSummary ? 'ws-long-task-summary' : undefined}
          data-testid={showSummary ? 'long-task-summary' : undefined}
          aria-label={showSummary ? t('workspace.longTask.summaryTitle') : undefined}
        >
          {showSummary ? (
            <h3 className="ws-long-task-summary-title">{t('workspace.longTask.summaryTitle')}</h3>
          ) : null}
          <ul className="ws-long-task-units" aria-label={t('workspace.longTask.unitsAria')}>
            {longTask.units.map((unit) => (
              <li
                key={unit.key}
                className={`ws-long-task-unit is-${unit.status}`}
                data-testid="long-task-unit"
                data-unit-key={unit.key}
                data-unit-status={unit.status}
              >
                <span className="ws-long-task-unit-status">{t(`workspace.longTask.status.${unit.status}`)}</span>
                <span className="ws-long-task-unit-title">{unit.title || unit.key}</span>
                <span className="ws-long-task-unit-key">{unit.key}</span>
                {showSummary && unit.conclusion ? (
                  <span
                    className="ws-long-task-unit-conclusion"
                    data-testid="long-task-unit-conclusion"
                  >
                    {unit.conclusion}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className="ws-long-task-empty">{t('workspace.longTask.empty')}</p>
      )}
    </article>
  )
}
