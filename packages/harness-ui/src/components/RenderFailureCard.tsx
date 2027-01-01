import { useEffect, useState } from 'react'
import { translate } from '@/runtime/services/i18n'
import { describeUnknownError, failureCount } from '@/runtime/services/error-surface'
import { runWindowAction } from '@/runtime/services/window-actions'

/**
 * 1115 `R-01`／`D-03`：内容区被故障替换后的留场载体。
 *
 * toast 是单条自动消失的载体，承不住「这块界面已经崩了」；所以边界接住错误的同时给一张
 * 留在内容区里的卡，两条出口都必须可用。原因只走 `describeUnknownError` 的收敛面，
 * 不把 `error.stack` 或原始 `message` 渲染上屏（`R-10`／方案评估 K-3）。
 */
interface RenderFailureCardProps {
  origin: 'body' | 'root'
  error: unknown
  /**
   * 与边界写入侧同键：`SkeletonBoundary` 按 `render:<段名>` 记账，卡片必须按同一把键取次数，
   * 否则「同类问题已出现 N 次」这条永远点不亮（原因串每次不同）。
   */
  dedupKey?: string
}

export function RenderFailureCard({ origin, error, dedupKey }: RenderFailureCardProps) {
  const [closeDetail, setCloseDetail] = useState<string | null>(null)
  const reason = describeUnknownError(error)
  const [seen, setSeen] = useState(() => failureCount({ category: 'render', error, dedupKey }))

  // 记账发生在边界的 componentDidCatch（提交阶段），比本件的 render 晚一拍：
  // 首帧读到的是「上一次为止」的次数，落定后再读一次才不会少报一档。
  useEffect(() => {
    setSeen(failureCount({ category: 'render', error, dedupKey }))
  }, [error, dedupKey])

  function reload(): void {
    window.location.reload()
  }

  function close(): void {
    void runWindowAction('close').then((outcome) => {
      if (!outcome.ok) setCloseDetail(outcome.detail ?? 'unknown')
    })
  }

  return (
    <section className="render-failure" data-testid={`render-failure-${origin}`} role="alert">
      <h2 className="render-failure-title">{translate('errorSurface.title')}</h2>
      <p className="render-failure-detail">
        {translate('errorSurface.detail', { reason })}
        {seen > 1 ? translate('errorSurface.count', { times: seen }) : ''}
      </p>
      <p className="render-failure-hint">{translate('errorSurface.hint')}</p>
      {closeDetail ? (
        <p className="render-failure-fallback" data-testid="render-failure-close-detail">
          {translate('errorSurface.bridgeFailed')}: {closeDetail}
        </p>
      ) : null}
      <div className="render-failure-actions">
        <button type="button" className="btn btn-sm" onClick={reload}>
          {translate('errorSurface.reload')}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={close}>
          {translate('errorSurface.close')}
        </button>
      </div>
    </section>
  )
}
