import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { SoSelect, SoSwitch, type SoSelectOption } from 'soforge-design'
import { useI18n } from '@/i18n'
import type { AgentPresetDescriptor } from '@desktop/shared/ipc'
import { selectableAgentEntries } from '@desktop/shared/agents'
import { listWorkspaces } from '@/services/desktop'
import { readLastWorkspace } from '@/services/prefs'
import {
  hasWorkspaceDefaultSeat,
  resolveEffectiveMode,
  resolveEffectiveSeat,
  writeWorkspaceDefaultMode,
  writeWorkspaceDefaultSeat,
  type EffectiveModeResolution,
} from '@/services/agent-context-prefs'
import {
  BUILTIN_DEFAULT_MODE,
  agentFormOf,
  composerModeName,
  defaultableComposerModes,
  hasWorkspaceDefaultMode,
  type AgentFormMode,
} from '@/workspace/composerMode'
import {
  currentUserId,
  loadAgentCatalog,
  loadAgentSettings,
  setAgentEnabled,
  useAgentSettings,
} from '@/services/agents'
import { SettingsAuthTierSection } from './SettingsAuthTierSection'
export interface SettingsAgentsPanelProps {
  style?: CSSProperties
}

/**
 * 1094 会话态可扩展轮（帧 17 已拍）：「本工作区默认会话态」这一节要同时显出**存的那层**与**生效的那层**，
 * 两者在降级/失效时不同值，故整节读同一条链的复算结果（`resolveEffectiveMode` 的唯一会话层以下用法）。
 */
interface DefaultModeLayer {
  workspaceId: string | null
  workspaceName: string | null
  /** 工作区层是否显式配过（未配过时「恢复内置默认」无意义，按钮置灰） */
  stored: boolean
  resolution: EffectiveModeResolution
}

/** 帧 17 的读法：工作区层 + 生效复算一次读完（写后即时复读同一函数，不缓存派生态） */
function readDefaultModeLayer(workspaceId: string | null, workspaceName: string | null): DefaultModeLayer {
  return {
    workspaceId,
    workspaceName,
    stored: hasWorkspaceDefaultMode(workspaceId),
    // 会话层传 null：设置页的「当前生效」是**新建会话**要落的值，与已开会话无关
    resolution: resolveEffectiveMode(null, workspaceId),
  }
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
  const [defaultLayer, setDefaultLayer] = useState<DefaultModeLayer | null>(null)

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

  /**
   * 帧 17：作用域徽章必须显出「改的是哪个工作区」——按工作区存之后，
   * 设置里的默认值不再是一个全局数。名称只读现成的工作区列表，取不到时退占位文案（值仍按 id 存取）。
   */
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const userId = currentUserId()
      const workspaceId = readLastWorkspace(userId)
      let workspaceName: string | null = null
      if (workspaceId) {
        try {
          const records = await listWorkspaces(userId, true)
          workspaceName =
            records.find((item) => item.id === workspaceId || item.remoteId === workspaceId)?.name ?? null
        } catch {
          workspaceName = null
        }
      }
      if (!cancelled) setDefaultLayer(readDefaultModeLayer(workspaceId, workspaceName))
    })()
    return () => {
      cancelled = true
    }
  }, [t])

  function writeDefaultMode(mode: AgentFormMode | null) {
    const workspaceId = defaultLayer?.workspaceId
    if (!workspaceId) return
    writeWorkspaceDefaultMode(workspaceId, mode)
    setDefaultLayer(readDefaultModeLayer(workspaceId, defaultLayer?.workspaceName ?? null))
  }

  /**
   * 1107 第二批 WP-DEFAULT：默认座位写的是同一行 `ws.<id>` 的另一个字段（`patchWorkspaceDefault` 按字段合并），
   * 所以改座位不会抹掉已配的默认形态，反之亦然。传 `null` = 撤配置（删字段）；行为修正批起内置层不再是
   * 「自动分派」，而是**可落座名单首枚**（见 `resolveEffectiveSeat` 的 `builtinSeat()`）。
   */
  function writeDefaultSeat(value: string | null) {
    const workspaceId = defaultLayer?.workspaceId
    if (!workspaceId) return
    writeWorkspaceDefaultSeat(workspaceId, value)
    setDefaultLayer(readDefaultModeLayer(workspaceId, defaultLayer?.workspaceName ?? null))
  }

  /** 下拉只列注册表 `defaultable` 项：加一行注册表 = 这里自动多一项（帧 20 ① 第 5 步的判据） */
  const defaultModeOptions: SoSelectOption[] = defaultableComposerModes().map((row) => {
    const mode = agentFormOf(row.id)
    return { label: composerModeName(mode, t), value: mode, description: t(row.hintKey) }
  })
  const defaultMode = defaultLayer?.resolution
  const defaultModeSourceKey =
    defaultMode?.source === 'workspace'
      ? 'settings.agents.defaultModeSourceWorkspace'
      : defaultMode?.source === 'registry'
        ? 'settings.agents.defaultModeSourceRegistry'
        : 'settings.agents.defaultModeSourceBuiltin'

  /** 值失效（存着但这一层认不出来）时在来源行尾追加一次说明——只提示，绝不回填已存值（与 1089 B6 同口径） */
  const defaultModeSourceText = defaultMode
    ? t(defaultModeSourceKey) +
      (defaultMode.stale && defaultMode.staleValue
        ? ` · ${t('settings.agents.defaultModeStale', {
            value: defaultMode.staleValue,
            name: composerModeName(defaultMode.mode, t),
          })}`
        : '')
    : ''

  const knownNames = new Map(agents.map((agent) => [agent.presetId, agent.name]))

  /**
   * 1107 第二批 WP-DEFAULT → 行为修正批（用户 2026-12-16 拍板）：默认座位下拉只列**可落座**的预设
   * （启用且 `available`，与 composer 座位下拉、视图侧默认链共用 `selectableAgentEntries`），
   * 原「自动分派」哨兵行随关键词腿退场。停用行不列（免得出现「设置里选得出、座位绑不上」的假开关）；
   * 加一枚预设 = 这里自动多一行。
   */
  const seatEntries = useMemo(() => selectableAgentEntries(agents, settings), [agents, settings])
  // 生效值不缓存：`writeDefaultSeat` 之后本组件靠 `setDefaultLayer` 重渲染，纯读一条链即可。
  // 名单为空（目录还没到货）时传 `null` = 这一轮不夹，避免首屏把配过的默认座位误报成失效。
  const seatIds = useMemo(() => seatEntries.map((agent) => agent.presetId), [seatEntries])
  const defaultSeat = resolveEffectiveSeat(
    null,
    defaultLayer?.workspaceId ?? null,
    seatIds.length > 0 ? seatIds : null,
  )
  const defaultSeatOptions: SoSelectOption[] = seatEntries.map((agent) => ({
    value: agent.presetId,
    label: agent.name,
    description: agent.description ?? undefined,
  }))
  /** 内置层的生效值＝名单首枚；名单为空（全停用／目录空）才显「暂无可落座」 */
  const builtinSeatName = seatEntries.length
    ? knownNames.get(seatIds[0]!) ?? seatIds[0]!
    : t('settings.agents.defaultSeatNone')
  const defaultSeatName = defaultSeat.presetId
    ? knownNames.get(defaultSeat.presetId) ?? defaultSeat.presetId
    : t('settings.agents.defaultSeatNone')
  const defaultSeatSourceKey =
    defaultSeat.layer === 'workspace' ? 'settings.agents.defaultSeatSourceWorkspace' : 'settings.agents.defaultSeatSourceBuiltin'
  /** 存着但这一层认不出来（停用／退役／脏值）时在来源行尾追加一次说明——只提示，绝不回填（与形态轴同口径） */
  const defaultSeatSourceText =
    t(defaultSeatSourceKey) +
    (defaultSeat.stale && defaultSeat.staleValue
      ? ` · ${t('settings.agents.defaultSeatStale', {
          name: knownNames.get(defaultSeat.staleValue) ?? defaultSeat.staleValue,
        })}`
      : '')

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

      {defaultLayer?.workspaceId && defaultMode && (
        <div className="settings-section">
          <div className="settings-section-head">
            <h2>{t('settings.agents.defaultModeTitle')}</h2>
            <span>
              {defaultLayer.workspaceName
                ? t('settings.agents.defaultModeScope', { name: defaultLayer.workspaceName })
                : t('settings.agents.defaultModeScopeUnknown')}
            </span>
          </div>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>{t('settings.agents.defaultModeLabel')}</b>
                <small>{t('settings.agents.defaultModeNote')}</small>
              </div>
              <div className="settings-agents-value">
                <SoSelect
                  className="settings-row-select"
                  size="small"
                  aria-label={t('settings.agents.defaultModeLabel')}
                  options={defaultModeOptions}
                  value={defaultMode.mode}
                  onChange={(value) => {
                    if (typeof value === 'string') writeDefaultMode(value as AgentFormMode)
                  }}
                />
                <button
                  type="button"
                  className="settings-badge"
                  data-testid="settings-default-mode-reset"
                  disabled={!defaultLayer.stored}
                  onClick={() => writeDefaultMode(null)}
                >
                  {t('settings.agents.defaultModeReset')}
                </button>
              </div>
            </div>
            <div className="settings-row" data-testid="settings-default-mode-effective">
              <div className="settings-row-copy">
                <b>{t('settings.agents.defaultModeEffective')}</b>
                <small>{defaultModeSourceText}</small>
              </div>
              <div className="settings-agents-value">
                <span className="settings-badge is-accent">
                  {composerModeName(defaultMode.mode, t)}
                </span>
                <span className="settings-badge is-muted">
                  {t('settings.agents.defaultModeBuiltin', {
                    name: composerModeName(agentFormOf(BUILTIN_DEFAULT_MODE), t),
                  })}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1107 第二批 WP-DEFAULT：默认 Agent 预设（座位）——与会话态那节同形，读同一条链的工作区层以下 */}
      {defaultLayer?.workspaceId && (
        <div className="settings-section">
          <div className="settings-section-head">
            <h2>{t('settings.agents.defaultSeatTitle')}</h2>
            <span>
              {defaultLayer.workspaceName
                ? t('settings.agents.defaultModeScope', { name: defaultLayer.workspaceName })
                : t('settings.agents.defaultModeScopeUnknown')}
            </span>
          </div>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>{t('settings.agents.defaultSeatLabel')}</b>
                <small>{t('settings.agents.defaultSeatNote')}</small>
              </div>
              <div className="settings-agents-value">
                <SoSelect
                  className="settings-row-select"
                  size="small"
                  aria-label={t('settings.agents.defaultSeatLabel')}
                  options={defaultSeatOptions}
                  value={defaultSeat.presetId}
                  placeholder={t('settings.agents.defaultSeatNone')}
                  onValueChange={(value) => {
                    if (typeof value === 'string' && value) writeDefaultSeat(value)
                  }}
                />
                <button
                  type="button"
                  className="settings-badge"
                  data-testid="settings-default-seat-reset"
                  disabled={!hasWorkspaceDefaultSeat(defaultLayer.workspaceId)}
                  onClick={() => writeDefaultSeat(null)}
                >
                  {t('settings.agents.defaultSeatReset')}
                </button>
              </div>
            </div>
            <div className="settings-row" data-testid="settings-default-seat-effective">
              <div className="settings-row-copy">
                <b>{t('settings.agents.defaultSeatEffective')}</b>
                <small>{defaultSeatSourceText}</small>
              </div>
              <div className="settings-agents-value">
                <span className="settings-badge is-accent">{defaultSeatName}</span>
                <span className="settings-badge is-muted">
                  {t('settings.agents.defaultSeatBuiltin', { name: builtinSeatName })}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1097 L1-7 / F-12：默认授权档位＝模式轴那两行的形制镜像，本批零落库（L2-② 未授权） */}
      <SettingsAuthTierSection />

      <p className="settings-agents-note">{t('settings.agents.note')}</p>
    </section>
  )
}
