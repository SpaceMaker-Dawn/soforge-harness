import { useEffect, type CSSProperties } from 'react'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { agentPresetGroupsOf } from '@desktop/shared/agentPresets'
import { loadAgentCatalog, useAgentCatalog, useAgentCatalogStatus } from '@/services/agents'

export interface SettingsSubagentsPanelProps {
  style?: CSSProperties
}

/**
 * 1109：设置中心「技能管理」分区腾空后改承载子智能体（用户裁定 1：搬家深度＝只搬 `assetAgent` 分组）。
 *
 * 本页内容＝原「会话模式」（现「Agent 预设」）页的第二组「资产子智能体」，逐员列行（条数由 `agentPresetGroupsOf` 复算，
 * 不写死）。1106 AUTH-3 的「可调用的子智能体」只读段按裁定 3 仍留在「智能体管理」页，本页不复制它；
 * `shared/agentPresets.ts` 的分层判据未动。
 *
 * 只读：无启停、无保存、无编辑入口（启停仍在「智能体管理」，技能与默认参数已整页并入「工具管理」）。
 * 词条复用而非另立新词：分组名／条数／形态与会话链标签取 `settings.agentPresets.*`，
 * 失败态取 `settings.agents.loadFailed`（同一份目录），描述缺省取 `settings.agents.descFallback`。
 * 本页只新增加载／空态／脚注三键。
 */
export function SettingsSubagentsPanel({ style }: SettingsSubagentsPanelProps) {
  const { t } = useI18n()
  const agents = useAgentCatalog()
  const status = useAgentCatalogStatus()

  useEffect(() => {
    if (status === 'idle') void loadAgentCatalog().catch(() => undefined)
  }, [status])

  const assets = agentPresetGroupsOf(agents).find((group) => group.id === 'assetAgent')?.items ?? []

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

  return (
    <section className="settings-page" aria-label={t('settings.skills.aria')} style={style}>
      <header className="settings-page-head">
        <span className="settings-eyebrow">{t('settings.skills.eyebrow')}</span>
        <h1 tabIndex={-1}>{t('settings.skills.title')}</h1>
        <p>{t('settings.skills.desc')}</p>
      </header>

      {status === 'error' && (
        <p className="settings-inline-error" role="alert" data-testid="subagents-error">
          {t('settings.agents.loadFailed')}
        </p>
      )}

      {status === 'loading' && (
        <p className="settings-agents-empty" data-testid="subagents-loading">
          {t('settings.skills.subagentLoading')}
        </p>
      )}

      {status === 'ready' && agents.length === 0 && (
        <p className="settings-agents-empty" data-testid="subagents-empty">
          {t('settings.skills.subagentEmpty')}
        </p>
      )}

      {status === 'ready' && agents.length > 0 && (
        <div data-testid="subagents-groups">
          <div className="settings-section" data-testid="subagents-asset-group">
            <div className="settings-section-head">
              <h2>{t('settings.agentPresets.groups.assetAgent')}</h2>
              <span>{t('settings.agentPresets.count', { count: assets.length })}</span>
            </div>
            <div className="settings-card">
              {assets.length === 0 && (
                <p className="settings-agents-empty" data-testid="subagents-asset-none">
                  {t('settings.skills.subagentEmpty')}
                </p>
              )}
              {assets.map((agent) => (
                <div key={agent.presetId} className="settings-row" data-testid={`subagents-asset-row-${agent.presetId}`}>
                  <div className="settings-row-copy">
                    <b>
                      {agent.name}
                      <small className="settings-agents-id">{agent.presetId}</small>
                    </b>
                    <small>{agent.description ?? t('settings.agents.descFallback')}</small>
                    <small className="settings-agents-plan">
                      {t('settings.agentPresets.metaForms')}: {formLabel(agent)} ·{' '}
                      {t('settings.agentPresets.metaSessionShape')}: {shapeLabel(agent)}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      <p className="settings-agents-note">{t('settings.skills.subagentNote')}</p>
    </section>
  )
}
