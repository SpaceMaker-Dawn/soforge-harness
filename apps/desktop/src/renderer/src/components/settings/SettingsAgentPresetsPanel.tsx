import { useEffect, type CSSProperties } from 'react'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { agentPresetGroupsOf } from '@desktop/shared/agentPresets'
import { loadAgentCatalog, useAgentCatalog, useAgentCatalogStatus } from '@/services/agents'

export interface SettingsAgentPresetsPanelProps {
  style?: CSSProperties
}

/**
 * 1105 落地、更名批：设置中心只读「Agent 预设」页（WP-PANEL，原称「会话模式」）。
 *
 * 数据全部来自预设目录（`useAgentCatalog`），条数不写死。只读：无保存、编辑、启停控件
 * （启停仍在「智能体管理」页）。状态按 `useAgentCatalogStatus()` 分支：`error` 只显示
 * 告警，不渲染空态或分组，避免把加载失败画成「0 个预设」。
 *
 * 1109（用户裁定「搬家深度＝只搬 `assetAgent` 分组」）：本面不再渲染「资产子智能体」那组，
 * 该组改由 `SettingsSubagentsPanel.tsx` 挂在「技能管理」槽。每行行尾「可调用的子智能体」元信息
 * 按裁定留在本页。分层判据仍在 `@desktop/shared/agentPresets.ts`，本面只在消费处过滤。
 */
export function SettingsAgentPresetsPanel({ style }: SettingsAgentPresetsPanelProps) {
  const { t } = useI18n()
  const agents = useAgentCatalog()
  const status = useAgentCatalogStatus()

  useEffect(() => {
    if (status === 'idle') void loadAgentCatalog().catch(() => undefined)
  }, [status])

  // 1109：只取专项能力组——资产子智能体组改在「技能管理」页渲染，分组函数本身不改
  const groups = agentPresetGroupsOf(agents).filter((group) => group.id === 'rolePreset')
  const formLabel = (agent: AgentPresetDescriptor): string => {
    if (!agent.forms || agent.forms.length === 0) return t('settings.agentPresets.valueUnknown')
    return agent.forms.map((mode) => t(`agents.form.${mode}`)).join(' · ')
  }
  const shapeLabel = (agent: AgentPresetDescriptor): string =>
    agent.sessionShape === 'free-create'
      ? t('settings.agentPresets.shapeFreeCreate')
      : agent.sessionShape === 'plan'
        ? t('settings.agentPresets.shapePlan')
        : t('settings.agentPresets.valueUnknown')
  const callableLabel = (agent: AgentPresetDescriptor): string =>
    agent.callablePresets && agent.callablePresets.length > 0
      ? agent.callablePresets.join(' · ')
      : t('settings.agentPresets.callableNone')

  return (
    <section className="settings-page" aria-label={t('settings.agentPresets.aria')} style={style}>
      <header className="settings-page-head">
        <span className="settings-eyebrow">{t('settings.agentPresets.eyebrow')}</span>
        <h1 tabIndex={-1}>{t('settings.agentPresets.title')}</h1>
        <p>{t('settings.agentPresets.desc')}</p>
      </header>

      {status === 'error' && (
        <p className="settings-inline-error" role="alert" data-testid="agent-presets-error">
          {t('settings.agentPresets.loadFailed')}
        </p>
      )}

      {status === 'loading' && (
        <p className="settings-agents-empty" data-testid="agent-presets-loading">
          {t('settings.agentPresets.loading')}
        </p>
      )}

      {status === 'ready' && agents.length === 0 && (
        <p className="settings-agents-empty" data-testid="agent-presets-empty">
          {t('settings.agentPresets.empty')}
        </p>
      )}

      {status === 'ready' && agents.length > 0 && (
        <div data-testid="agent-presets-groups">
          {groups.map((group) => (
            <div key={group.id} className="settings-section" data-testid={`agent-presets-group-${group.id}`}>
              <div className="settings-section-head">
                <h2>{t(`settings.agentPresets.groups.${group.id}`)}</h2>
                <span>{t('settings.agentPresets.count', { count: group.items.length })}</span>
              </div>
              <div className="settings-card">
                {group.items.map((agent) => (
                  <div key={agent.presetId} className="settings-row" data-testid={`agent-preset-row-${agent.presetId}`}>
                    <div className="settings-row-copy">
                      <b>
                        {agent.name}
                        <small className="settings-agents-id">{agent.presetId}</small>
                      </b>
                      <small>{agent.description ?? t('settings.agentPresets.descFallback')}</small>
                      <small className="settings-agents-plan">
                        {t('settings.agentPresets.metaForms')}: {formLabel(agent)} ·{' '}
                        {t('settings.agentPresets.metaSessionShape')}: {shapeLabel(agent)} ·{' '}
                        {t('settings.agentPresets.metaCallable')}: {callableLabel(agent)}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="settings-agents-note">{t('settings.agentPresets.note')}</p>
    </section>
  )
}
