import { useEffect, type CSSProperties } from 'react'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { assetCarrierEntries } from '@desktop/shared/agents'
import { loadAgentCatalog, useAgentCatalog, useAgentCatalogStatus } from '@/services/agents'

export interface SettingsSubagentsPanelProps {
  style?: CSSProperties
}

/**
 * 1109：设置中心「技能管理」分区腾空后改承载预设目录的只读一览。
 *
 * 1117 I-02：可调集轴整面退场 ⇒ 原分组判据（`shared/agentPresets.ts` 两符号）不存在。
 * 1117 第三批：本页改列 `carrier: 'asset'` 的资产预设（`assetCarrierEntries`），与「Agent 预设」页
 * 互斥且并集＝目录全量；条数由分区结果现读（不写死）。
 * 1106 AUTH-3 的「可调用的子智能体」只读段随轴退场（`SettingsAgentsPanel.tsx` 一侧同批）。
 *
 * 只读：无启停、无保存、无编辑入口（启停仍在「智能体管理」，技能与默认参数已整页并入「工具管理」）。
 * 词条复用而非另立新词：条数与会话链标签取 `settings.agentPresets.*`（1114 D-01 起形态行退场），
 * 失败态取 `settings.agents.loadFailed`（同一份目录），描述缺省取 `settings.agents.descFallback`。
 * 本页只新增加载／空态／脚注三键。
 *
 * 1117 第五腿：键名也退场——`settings.skills.subagent*` 三枚改名 `assetLoading`／`assetEmpty`／
 * `assetNote`（三语 JSON、本页消费点与用例锁同批改；旧键名由用例钉「不回场」）。
 * 后续接续只剩 FE-04／I-18：把本页数据源换成目录技能（`skill:list-packages`）。
 */
export function SettingsSubagentsPanel({ style }: SettingsSubagentsPanelProps) {
  const { t } = useI18n()
  const agents = useAgentCatalog()
  const status = useAgentCatalogStatus()

  useEffect(() => {
    if (status === 'idle') void loadAgentCatalog().catch(() => undefined)
  }, [status])

  const assets = assetCarrierEntries(agents)

  const shapeLabel = (agent: AgentPresetDescriptor): string =>
    agent.sessionShape === 'free-create'
      ? t('settings.agentPresets.shapeFreeCreate')
      : agent.sessionShape === 'plan'
        ? t('settings.agentPresets.shapePlan')
        : t('settings.agentPresets.valueUnknown')

  return (
    <section
      className="settings-page"
      aria-label={t('settings.skills.aria')}
      data-testid="subagents-panel"
      style={style}
    >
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
          {t('settings.skills.assetLoading')}
        </p>
      )}

      {status === 'ready' && assets.length === 0 && (
        <p className="settings-agents-empty" data-testid="subagents-empty">
          {t('settings.skills.assetEmpty')}
        </p>
      )}

      {status === 'ready' && assets.length > 0 && (
        <div className="settings-section" data-testid="subagents-list">
          <div className="settings-section-head">
            <span data-testid="subagents-count">{t('settings.agentPresets.count', { count: assets.length })}</span>
          </div>
          <div className="settings-card">
            {assets.map((agent) => (
              <div key={agent.presetId} className="settings-row" data-testid={`subagents-row-${agent.presetId}`}>
                <div className="settings-row-copy">
                  <b data-testid={`subagents-name-${agent.presetId}`}>
                    {agent.name}
                    <small className="settings-agents-id" data-testid={`subagents-id-${agent.presetId}`}>
                      {agent.presetId}
                    </small>
                  </b>
                  <small data-testid={`subagents-desc-${agent.presetId}`}>
                    {agent.description ?? t('settings.agents.descFallback')}
                  </small>
                  <small className="settings-agents-plan" data-testid={`subagents-shape-${agent.presetId}`}>
                    {t('settings.agentPresets.metaSessionShape')}: {shapeLabel(agent)}
                  </small>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="settings-agents-note" data-testid="subagents-note">
        {t('settings.skills.assetNote')}
      </p>
    </section>
  )
}
