import { useEffect, useState, type CSSProperties } from 'react'
import { SoSwitch } from 'soforge-design'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import {
  currentUserId,
  loadAgentCatalog,
  loadAgentSettings,
  setAgentEnabled,
  useAgentSettings,
} from '@/services/agents'

export interface SettingsAgentsPanelProps {
  style?: CSSProperties
}

/** 1106 AUTH-3：只读可调子智能体摘要（已知项带名称、未知 id 原样、缺省／空集显式空） */
function callableSummaryOf(
  descriptor: AgentPresetDescriptor,
  knownNames: ReadonlyMap<string, string>,
): { known: { id: string; name: string }[]; unknown: string[]; empty: boolean } {
  const callable = descriptor.callablePresets ?? []
  if (callable.length === 0) return { known: [], unknown: [], empty: true }
  const known: { id: string; name: string }[] = []
  const unknown: string[] = []
  for (const id of callable) {
    const name = knownNames.get(id)
    if (name !== undefined) known.push({ id, name })
    else unknown.push(id)
  }
  return { known, unknown, empty: false }
}

/** 1070：设置中心「智能体管理」分区——查看已装配智能体并按账号启停（不支持自建）。 */
export function SettingsAgentsPanel({ style }: SettingsAgentsPanelProps) {
  const { t } = useI18n()
  const settings = useAgentSettings()
  const [agents, setAgents] = useState<AgentPresetDescriptor[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const list = await loadAgentCatalog()
        if (cancelled) return
        setAgents(list)
        await loadAgentSettings(currentUserId())
        if (!cancelled) setLoaded(true)
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : t('settings.agents.loadFailed'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [t])

  function toggle(agentId: string, enabled: boolean) {
    void setAgentEnabled(currentUserId(), agentId, enabled).catch((cause) => {
      setError(cause instanceof Error ? cause.message : t('settings.agents.saveFailed'))
    })
  }

  const knownNames = new Map(agents.map((agent) => [agent.presetId, agent.name]))

  return (
    <section className="settings-page" aria-label={t('settings.agents.aria')} style={style}>
      <header className="settings-page-head">
        <span className="settings-eyebrow">{t('settings.agents.eyebrow')}</span>
        <h1 tabIndex={-1}>{t('settings.agents.title')}</h1>
        <p>{t('settings.agents.desc')}</p>
      </header>

      {error && (
        <p className="settings-inline-error" role="alert">
          {error}
        </p>
      )}

      {loaded && agents.length === 0 && <p className="settings-agents-empty">{t('settings.agents.empty')}</p>}

      <div className="settings-card">
        {agents.map((agent) => {
          const enabled = settings[agent.presetId] ?? true
          const callable = callableSummaryOf(agent, knownNames)
          return (
            <div key={agent.presetId} className="settings-row">
              <div className="settings-row-copy">
                <b>
                  {agent.name}
                  <small className="settings-agents-id">{agent.presetId}</small>
                </b>
                <small>{agent.description ?? t('settings.agents.descFallback')}</small>
                {agent.plan && agent.plan.length > 0 && (
                  <small className="settings-agents-plan">
                    {agent.plan.map((step) => t(`agents.kind.${step.kind}`)).join(' → ')}
                  </small>
                )}
                <div className="settings-agents-callable">
                  <b className="settings-agents-callable-title">{t('settings.agents.callableTitle')}</b>
                  {callable.empty ? (
                    <small className="settings-agents-callable-empty">{t('settings.agents.callableEmpty')}</small>
                  ) : (
                    <span className="settings-agents-callable-list">
                      {callable.known.map((item) => (
                        <span key={`known-${item.id}`} className="settings-agents-callable-item">
                          {item.name}
                          <small className="settings-agents-callable-id">{item.id}</small>
                        </span>
                      ))}
                      {callable.unknown.map((id, index) => (
                        <span key={`unknown-${id}-${index}`} className="settings-agents-callable-item">
                          {id}
                          <small className="settings-agents-callable-unknown">
                            {t('settings.agents.callableUnknown')}
                          </small>
                        </span>
                      ))}
                    </span>
                  )}
                  <small className="settings-agents-callable-hint">{t('settings.agents.callableHint')}</small>
                </div>
              </div>
              <div className="settings-agents-toggle">
                <span>{enabled ? t('settings.agents.enabled') : t('settings.agents.disabled')}</span>
                <SoSwitch
                  checked={enabled}
                  disabled={!agent.available}
                  onCheckedChange={(next) => toggle(agent.presetId, next)}
                  label={`${agent.name} ${enabled ? t('settings.agents.enabled') : t('settings.agents.disabled')}`}
                />
              </div>
            </div>
          )
        })}
      </div>

      <p className="settings-agents-note">{t('settings.agents.note')}</p>
    </section>
  )
}
