import { useEffect, type CSSProperties } from 'react'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { sessionModeGroupsOf } from '@desktop/shared/sessionModes'
import { loadAgentCatalog, useAgentCatalog, useAgentCatalogStatus } from '@/services/agents'

export interface SettingsSessionModesPanelProps {
  style?: CSSProperties
}

/**
 * 1105 会话模式落地：设置中心只读「会话模式」页（WP-PANEL）。
 *
 * 数据全部来自预设目录（`useAgentCatalog`），条数不写死。只读：无保存、编辑、启停控件
 * （启停仍在「智能体管理」页）。状态按 `useAgentCatalogStatus()` 分支：`error` 只显示
 * 告警，不渲染空态或分组，避免把加载失败画成「0 个模式」。
 *
 * 1109（用户裁定「搬家深度＝只搬 `assetAgent` 分组」）：本面不再渲染「资产子智能体」那组，
 * 该组改由 `SettingsSubagentsPanel.tsx` 挂在「技能管理」槽。每行行尾「可调用的子智能体」元信息
 * 按裁定留在本页。分层判据仍在 `@desktop/shared/sessionModes.ts`，本面只在消费处过滤。
 */
export function SettingsSessionModesPanel({ style }: SettingsSessionModesPanelProps) {
  const { t } = useI18n()
  const agents = useAgentCatalog()
  const status = useAgentCatalogStatus()

  useEffect(() => {
    if (status === 'idle') void loadAgentCatalog().catch(() => undefined)
  }, [status])

  // 1109：只取角色组——资产子智能体组改在「技能管理」页渲染，分组函数本身不改
  const groups = sessionModeGroupsOf(agents).filter((group) => group.id === 'sessionMode')
  const formLabel = (agent: AgentPresetDescriptor): string => {
    if (!agent.forms || agent.forms.length === 0) return t('settings.sessionModes.valueUnknown')
    return agent.forms.map((mode) => t(`agents.form.${mode}`)).join(' · ')
  }
  const shapeLabel = (agent: AgentPresetDescriptor): string =>
    agent.sessionShape === 'free-create'
      ? t('settings.sessionModes.shapeFreeCreate')
      : agent.sessionShape === 'plan'
        ? t('settings.sessionModes.shapePlan')
        : t('settings.sessionModes.valueUnknown')
  const callableLabel = (agent: AgentPresetDescriptor): string =>
    agent.callablePresets && agent.callablePresets.length > 0
      ? agent.callablePresets.join(' · ')
      : t('settings.sessionModes.callableNone')

  return (
    <section className="settings-page" aria-label={t('settings.sessionModes.aria')} style={style}>
      <header className="settings-page-head">
        <span className="settings-eyebrow">{t('settings.sessionModes.eyebrow')}</span>
        <h1 tabIndex={-1}>{t('settings.sessionModes.title')}</h1>
        <p>{t('settings.sessionModes.desc')}</p>
      </header>

      {status === 'error' && (
        <p className="settings-inline-error" role="alert" data-testid="session-modes-error">
          {t('settings.sessionModes.loadFailed')}
        </p>
      )}

      {status === 'loading' && (
        <p className="settings-agents-empty" data-testid="session-modes-loading">
          {t('settings.sessionModes.loading')}
        </p>
      )}

      {status === 'ready' && agents.length === 0 && (
        <p className="settings-agents-empty" data-testid="session-modes-empty">
          {t('settings.sessionModes.empty')}
        </p>
      )}

      {status === 'ready' && agents.length > 0 && (
        <div data-testid="session-modes-groups">
          {groups.map((group) => (
            <div key={group.id} className="settings-section" data-testid={`session-modes-group-${group.id}`}>
              <div className="settings-section-head">
                <h2>{t(`settings.sessionModes.groups.${group.id}`)}</h2>
                <span>{t('settings.sessionModes.count', { count: group.items.length })}</span>
              </div>
              <div className="settings-card">
                {group.items.map((agent) => (
                  <div key={agent.presetId} className="settings-row" data-testid={`session-mode-row-${agent.presetId}`}>
                    <div className="settings-row-copy">
                      <b>
                        {agent.name}
                        <small className="settings-agents-id">{agent.presetId}</small>
                      </b>
                      <small>{agent.description ?? t('settings.sessionModes.descFallback')}</small>
                      <small className="settings-agents-plan">
                        {t('settings.sessionModes.metaForms')}: {formLabel(agent)} ·{' '}
                        {t('settings.sessionModes.metaSessionShape')}: {shapeLabel(agent)} ·{' '}
                        {t('settings.sessionModes.metaCallable')}: {callableLabel(agent)}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="settings-agents-note">{t('settings.sessionModes.note')}</p>
    </section>
  )
}
