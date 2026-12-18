import { useEffect, useState } from 'react'
import { translate } from '@/runtime/services/i18n'
import {
  hasWindowBridge,
  readWindowMaximized,
  runWindowAction,
  type WindowActionName,
} from '@/runtime/services/window-actions'
import { skeletonLabelsOf, type SkeletonLabels } from '@/runtime/services/skeleton-labels'

/**
 * 1115 `R-03`：header 自身抛错时的同栏高裸壳控件行。
 *
 * 与正常态的 `WindowBar` 共用 `.window-bar`／`.window-controls`／`.window-control` 三个既有
 * 类名与 `apps/desktop/src/renderer/index.html` 的内联 sprite，所以栏高、控件尺寸、悬停与
 * 拖拽区都来自同一批规则——不新增布局数值，也不引入 `soforge-design`、`@/ui`、`useI18n`
 * （provider 与包件本身可能在炸点里，回退件依赖它们等于把兜底一起带走，方案评估 D-02／V-2）。
 *
 * 无 props 是刻意的：能走到本件的前提就是外层拿不到可靠的状态。
 */
export function WindowBarFallback() {
  const [labels, setLabels] = useState<SkeletonLabels>(() => skeletonLabelsOf())
  const [maximized, setMaximized] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    setLabels(skeletonLabelsOf())
    if (!hasWindowBridge()) {
      setNote(translate('errorSurface.noBridge'))
      return
    }
    // 只读状态，绝不在挂载时动窗口：读失败按未最大化处理
    void readWindowMaximized().then(setMaximized)
  }, [])

  async function run(name: WindowActionName): Promise<void> {
    const outcome = await runWindowAction(name)
    if (!outcome.ok) {
      setNote(`${translate('errorSurface.bridgeFailed')}: ${outcome.detail ?? 'unknown'}`)
      return
    }
    if (name === 'maximize') setMaximized(Boolean(outcome.maximized))
  }

  return (
    <header className="window-bar" data-testid="window-bar-fallback">
      <div className="window-brand">
        <b>SOFORGE</b>
        <span>HARNESS</span>
      </div>
      <div className="window-crumb">
        {note ? (
          <span role="status" data-testid="window-bar-fallback-note">
            {note}
          </span>
        ) : null}
      </div>
      <div className="window-controls">
        <button type="button" className="window-control" aria-label={labels.minimize} onClick={() => void run('minimize')}>
          <svg className="icon" aria-hidden="true">
            <use href="#i-window-min" />
          </svg>
        </button>
        <button
          type="button"
          className="window-control"
          aria-label={maximized ? labels.restore : labels.maximize}
          onClick={() => void run('maximize')}
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-window-max" />
          </svg>
        </button>
        <button
          type="button"
          className="window-control window-control--close"
          aria-label={labels.close}
          onClick={() => void run('close')}
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-window-close" />
          </svg>
        </button>
      </div>
    </header>
  )
}
