import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '@/i18n'
import type { ComfyLinkState } from '@/workspace/types'
import {
  closeWindow,
  minimizeWindow,
  onWindowState,
  toggleMaximizeWindow,
} from '@/services/desktop'
import { reportFailure } from '@/runtime/services/error-surface'
import forgeIcon from '../../../../apps/desktop/resources/icon.png'

interface WindowBarProps {
  crumb: string
  session: string
  engine: ComfyLinkState
  maximized: boolean
  onMaximize: (maximized: boolean) => void
}

export function WindowBar({ crumb, session, engine, maximized, onMaximize }: WindowBarProps) {
  const { t } = useI18n()
  const [isMaximized, setIsMaximized] = useState(maximized)

  useEffect(() => {
    setIsMaximized(maximized)
  }, [maximized])

  useEffect(() => {
    return onWindowState((state) => {
      setIsMaximized(state.maximized)
      onMaximize(state.maximized)
    })
  }, [onMaximize])

  const engineLabel = useMemo(() => {
    if (engine === 'online') return t('window.engine')
    if (engine === 'checking') return t('window.engineProbe')
    if (engine === 'offline') return t('window.engineOffline')
    return t('window.engineStandby')
  }, [engine, t])

  /**
   * 1115 `R-07`：三枚控件的失败一律可见。此前 onClick 写作 `void minimizeWindow()`，
   * 桥缺失（`DesktopError('bridge-unavailable')`）与主进程取不到窗口的拒绝都被吞掉，
   * 用户只看到「点了没反应」。
   */
  async function runControl<T>(action: 'minimize' | 'maximize' | 'close', call: () => Promise<T>): Promise<T | undefined> {
    try {
      return await call()
    } catch (error) {
      reportFailure({ category: 'bridge', error, dedupKey: `window:${action}` })
      return undefined
    }
  }

  async function toggleMaximize() {
    const state = await runControl('maximize', toggleMaximizeWindow)
    if (!state) return
    setIsMaximized(state.maximized)
    onMaximize(state.maximized)
  }

  return (
    <header className="window-bar">
      <div className="window-brand">
        <img className="window-sigil" src={forgeIcon} alt="" aria-hidden="true" draggable={false} />
        <b>SOFORGE</b>
        <span>HARNESS</span>
      </div>
      <div className="window-crumb">
        <span>{crumb}</span>
        <i aria-hidden="true"></i>
        <span>{session}</span>
      </div>
      <div className="window-meta">
        <span className={`engine-status${engine === 'online' ? ' is-online' : ''}`}>
          <i></i>
          {engineLabel}
        </span>
      </div>
      <div className="window-controls" aria-label={t('window.workspace')}>
        <button
          type="button"
          className="window-control"
          aria-label={t('window.minimize')}
          onClick={() => void runControl('minimize', minimizeWindow)}
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-window-min" />
          </svg>
        </button>
        <button
          type="button"
          className="window-control"
          aria-label={isMaximized ? t('window.restore') : t('window.maximize')}
          onClick={() => void toggleMaximize()}
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-window-max" />
          </svg>
        </button>
        <button
          type="button"
          className="window-control window-control--close"
          aria-label={t('window.close')}
          onClick={() => void runControl('close', closeWindow)}
        >
          <svg className="icon" aria-hidden="true">
            <use href="#i-window-close" />
          </svg>
        </button>
      </div>
    </header>
  )
}