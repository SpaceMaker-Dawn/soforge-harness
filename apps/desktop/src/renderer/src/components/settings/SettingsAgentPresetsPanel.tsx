import { useEffect, useState, type CSSProperties } from 'react'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { dedicatedCarrierEntries, selectableAgentEntries } from '@desktop/shared/agents'
import { readLastWorkspace } from '@/services/prefs'
import {
  hasWorkspaceDefaultSeat,
  resolveEffectiveSeat,
  writeWorkspaceDefaultSeat,
} from '@/services/agent-context-prefs'
import {
  currentUserId,
  loadAgentCatalog,
  loadAgentSettings,
  useAgentCatalog,
  useAgentCatalogStatus,
  useAgentSettings,
} from '@/services/agents'
import { PresetPackagesSection } from './PresetPackagesSection'

export interface SettingsAgentPresetsPanelProps {
  style?: CSSProperties
}

/**
 * 1105 落地、更名批、1110 Phase 1：设置中心「Agent 预设」页（原称「会话模式」）。
 *
 * 1110 把只读行式列表改成卡网格，并把「本工作区默认 Agent 预设」的写侧收到卡上（用户拍板 Q-03=c：
 * 卡上一枚「设为默认」，整卡不可点）。写侧只调 `writeWorkspaceDefaultSeat`，与「智能体管理」页共用
 * 同一条链；生效值不缓存，每次渲染重读 `resolveEffectiveSeat`，写完即刻复读。
 *
 * 启停控件仍属「智能体管理」页，本页只把停用态显出来（`available` 在描述符里恒真，不是停用信号）。
 * 状态按 `useAgentCatalogStatus()` 分支：`error` 只显示告警，不渲染空态或分组，避免把加载失败画成「0 个预设」。
 *
 * 1117 I-02：可调集轴整面退场，本页不再分「资产型／调度型」两组（FE-01）。
 * 1117 第三批：本页只列 `carrier: 'dedicated'` 的专项能力预设，资产预设改由「技能管理」页列示
 * （`assetCarrierEntries`，两页互斥且并集＝目录全量；FE-04 的目录技能装载属另一腿）。
 * 默认座位的取值域仍是目录全量（1114 Q-01），不随本页分区收窄——故停用／生效链仍读 `agents`。
 * 1117 第五腿：正因取值域是全目录，内置首枚可能落在资产侧 ⇒ 页头提示按真值分两枚词条
 * （`headHintBuiltin` / `headHintBuiltinOffPage`），不改成「只指本桶首枚」——那会把生效值说假。
 */
export function SettingsAgentPresetsPanel({ style }: SettingsAgentPresetsPanelProps) {
  const { t } = useI18n()
  const agents = useAgentCatalog()
  const status = useAgentCatalogStatus()
  const settings = useAgentSettings()
  const [scope, setScope] = useState<{ workspaceId: string | null } | null>(null)

  useEffect(() => {
    if (status === 'idle') void loadAgentCatalog().catch(() => undefined)
  }, [status])

  // 停用态要读账号级启停记录，默认座位要落在「上一次进入的工作区」，两者都在挂载时取一次
  useEffect(() => {
    const userId = currentUserId()
    void loadAgentSettings(userId).catch(() => undefined)
    setScope({ workspaceId: readLastWorkspace(userId) })
  }, [])

  // 1117 第三批：本页列专项那一批，条数由分区结果现读（不写死）；分组轴本身已在 I-02 退场
  // 生效值不缓存：每次渲染重读同一条链；`scope` 是对象形制，写后必触发重渲染
  const presets = dedicatedCarrierEntries(agents)
  const workspaceId = scope?.workspaceId ?? null
  // 与「智能体管理」页的默认座位下拉同一把夹子：停用与 `available: false` 的行都不落座
  const seatIds = selectableAgentEntries(agents, settings).map((agent) => agent.presetId)
  // 目录未到货时传 null，避免首屏把配过的默认座位误报成失效
  const defaultSeat = resolveEffectiveSeat(null, workspaceId, seatIds.length > 0 ? seatIds : null)
  const names = new Map(agents.map((agent) => [agent.presetId, agent.name]))

  function writeDefault(presetId: string | null) {
    if (!workspaceId) return
    writeWorkspaceDefaultSeat(workspaceId, presetId)
    // 写完不缓存生效值：本组件靠下一次渲染重读同一条链
    setScope({ workspaceId: readLastWorkspace(currentUserId()) })
  }

  const shapeLabel = (agent: AgentPresetDescriptor): string =>
    agent.sessionShape === 'free-create'
      ? t('settings.agentPresets.shapeFreeCreate')
      : agent.sessionShape === 'plan'
        ? t('settings.agentPresets.shapePlan')
        : t('settings.agentPresets.valueUnknown')
  const isDefaultSeat = (agent: AgentPresetDescriptor): boolean =>
    defaultSeat.layer === 'workspace' && defaultSeat.presetId === agent.presetId
  const isOff = (agent: AgentPresetDescriptor): boolean => !(settings[agent.presetId] ?? true)
  // 生效值自行为修正批起分三档：本工作区配过 / 内置层＝名单首枚 / 名单为空（全停用或目录未到货）
  // 1117 第五腿：内置首枚取的是**座位取值域**（目录全量）的首枚，第三批分区后它可能属资产承载
  // （不在本页列示）。提示仍报真实生效的那枚（改指本桶首枚会把生效值说假），只补一句它在哪一页。
  const headHint = defaultSeat.presetId
    ? t(
        defaultSeat.layer === 'workspace'
          ? 'settings.agentPresets.headHintDefault'
          : presets.some((agent) => agent.presetId === defaultSeat.presetId)
            ? 'settings.agentPresets.headHintBuiltin'
            : 'settings.agentPresets.headHintBuiltinOffPage',
        { name: names.get(defaultSeat.presetId) ?? defaultSeat.presetId },
      )
    : t('settings.agentPresets.headHintNone')

  return (
    <section
      className="settings-page"
      aria-label={t('settings.agentPresets.aria')}
      data-testid="agent-presets-panel"
      style={style}
    >
      <header className="settings-page-head is-split">
        <div className="settings-head-copy">
          <span className="settings-eyebrow">{t('settings.agentPresets.eyebrow')}</span>
          <h1 tabIndex={-1}>{t('settings.agentPresets.title')}</h1>
          <p>{t('settings.agentPresets.desc')}</p>
        </div>
        <div className="settings-head-actions">
          <p className="settings-head-hint" data-testid="agent-presets-head-hint">
            {headHint}
          </p>
          <button
            type="button"
            className="settings-badge"
            data-testid="agent-presets-reset-default"
            disabled={!hasWorkspaceDefaultSeat(workspaceId)}
            onClick={() => writeDefault(null)}
          >
            {t('settings.agents.defaultSeatReset')}
          </button>
        </div>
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

      {status === 'ready' && presets.length === 0 && (
        <p className="settings-agents-empty" data-testid="agent-presets-empty">
          {t('settings.agentPresets.empty')}
        </p>
      )}

      {status === 'ready' && presets.length > 0 && (
        <div data-testid="agent-presets-list" className="settings-section">
          <div className="settings-section-head">
            <span data-testid="agent-presets-count">{t('settings.agentPresets.count', { count: presets.length })}</span>
          </div>
          <div className="agent-preset-card-grid" data-testid="agent-preset-grid">
            {presets.map((agent) => (
              <div
                key={agent.presetId}
                className={`agent-preset-card${isDefaultSeat(agent) ? ' is-current' : ''}${
                  isOff(agent) ? ' is-off' : ''
                }`}
                data-testid={`agent-preset-row-${agent.presetId}`}
              >
                <div className="agent-preset-head">
                  <b className="agent-preset-name" data-testid={`agent-preset-name-${agent.presetId}`}>
                    {agent.name}
                  </b>
                  {isDefaultSeat(agent) && (
                    <span
                      className="settings-badge agent-preset-badge is-default"
                      data-testid={`agent-preset-default-badge-${agent.presetId}`}
                    >
                      {t('settings.agentPresets.defaultBadge')}
                    </span>
                  )}
                  {isOff(agent) && (
                    <span className="settings-badge agent-preset-badge is-off">{t('settings.agents.disabled')}</span>
                  )}
                  <code className="agent-preset-key" data-testid={`agent-preset-key-${agent.presetId}`}>
                    {agent.presetId}
                  </code>
                </div>
                <p
                  className="agent-preset-desc"
                  data-testid={`agent-preset-desc-${agent.presetId}`}
                  title={agent.description ?? t('settings.agentPresets.descFallback')}
                >
                  {agent.description ?? t('settings.agentPresets.descFallback')}
                </p>
                <div className="agent-preset-meta" data-testid={`agent-preset-shape-${agent.presetId}`}>
                  {t('settings.agentPresets.metaSessionShape')}: {shapeLabel(agent)}
                </div>
                <button
                  type="button"
                  className="settings-badge agent-preset-set-default"
                  data-testid={`agent-preset-set-default-${agent.presetId}`}
                  aria-label={t('settings.agentPresets.setAsDefaultFor', { name: agent.name })}
                  disabled={!workspaceId || isOff(agent) || isDefaultSeat(agent)}
                  title={workspaceId ? undefined : t('settings.agentPresets.setDefaultNoScope')}
                  onClick={() => writeDefault(agent.presetId)}
                >
                  {t('settings.agentPresets.setAsDefault')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1127（1119 B2-T7）：目录预设管理（非内置包；来源根／启停／信任／不可用原因）。 */}
      <PresetPackagesSection userId={currentUserId()} />

      <p className="settings-agents-note" data-testid="agent-presets-note">
        {t('settings.agentPresets.note')}
      </p>
    </section>
  )
}
