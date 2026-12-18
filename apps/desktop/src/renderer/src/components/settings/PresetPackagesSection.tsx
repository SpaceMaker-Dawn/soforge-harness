import { useEffect, useState } from 'react'
import { SoModal, SoSwitch } from 'soforge-design'
import type {
  PresetPackageDescriptor,
  PresetRootDescriptor,
  PresetRootSource,
} from '@desktop/shared/ipc'
import { useI18n } from '@/i18n'
import {
  confirmPresetTrust,
  listPresetPackages,
  listPresetRoots,
  revokePresetTrust,
  setPresetPackageEnabled,
  setPresetRoot,
} from '@/services/desktop'
import { rootPathHint } from './SkillPackagesSection'

/**
 * 1127（1119 B2-T7）：目录预设管理。
 *
 * 只列非内置目录包（内置 7 枚 Agent 预设由上方卡片网格展示）；来源根路径可改 custom/user，
 * 可执行包启用前必须一次显式信任确认（确认／撤销写 presets.trust 审计行）。
 * 内置包不在这里启停或信任。
 */
export interface PresetPackagesSectionProps {
  userId: string
}

const ROOT_SOURCES: readonly PresetRootSource[] = ['project', 'custom', 'user']
const SOURCE_LABEL_KEYS: Record<PresetRootSource, string> = {
  project: 'settings.presetPackages.sourceProject',
  custom: 'settings.presetPackages.sourceCustom',
  user: 'settings.presetPackages.sourceUser',
}

export function PresetPackagesSection({ userId }: PresetPackagesSectionProps) {
  const { t } = useI18n()
  const [packages, setPackages] = useState<PresetPackageDescriptor[]>([])
  const [roots, setRoots] = useState<PresetRootDescriptor[]>([])
  const [pathDrafts, setPathDrafts] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [trustTarget, setTrustTarget] = useState<PresetPackageDescriptor | null>(null)

  const applyRoots = (next: PresetRootDescriptor[]) => {
    setRoots(next)
    setPathDrafts(Object.fromEntries(next.map((root) => [root.source, root.path])))
  }

  const reload = async () => {
    try {
      const [nextPackages, nextRoots] = await Promise.all([
        listPresetPackages(userId),
        listPresetRoots(userId),
      ])
      setPackages(nextPackages)
      applyRoots(nextRoots)
      setError('')
    } catch {
      setError(t('settings.presetPackages.loadFailed'))
    }
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void Promise.all([listPresetPackages(userId), listPresetRoots(userId)])
      .then(([nextPackages, nextRoots]) => {
        if (cancelled) return
        setPackages(nextPackages)
        applyRoots(nextRoots)
        setError('')
      })
      .catch(() => {
        if (!cancelled) setError(t('settings.presetPackages.loadFailed'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId])

  const directoryPackages = packages.filter((item) => item.source !== 'builtin')
  const rootOf = (source: PresetRootSource) => roots.find((item) => item.source === source)

  async function toggleRoot(source: PresetRootSource, enabled: boolean) {
    setBusy(true)
    try {
      applyRoots(await setPresetRoot(userId, source, { enabled }))
      await reload()
    } catch {
      setError(t('settings.presetPackages.toggleFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function applyRootPath(source: PresetRootSource) {
    const value = (pathDrafts[source] ?? '').trim()
    if (!value) {
      setError(t('settings.presetPackages.pathRequired'))
      return
    }
    setBusy(true)
    try {
      applyRoots(await setPresetRoot(userId, source, { path: value }))
      await reload()
    } catch {
      setError(t('settings.presetPackages.pathFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function togglePackage(item: PresetPackageDescriptor, enabled: boolean) {
    if (enabled && item.executable && !item.trusted) {
      setTrustTarget(item)
      return
    }
    setBusy(true)
    try {
      setPackages(await setPresetPackageEnabled(userId, item.id, enabled))
      setError('')
    } catch {
      setError(t('settings.presetPackages.toggleFailed'))
      await reload()
    } finally {
      setBusy(false)
    }
  }

  async function confirmTrustTarget() {
    if (!trustTarget) return
    setBusy(true)
    try {
      setPackages(await confirmPresetTrust(userId, trustTarget.id, trustTarget.hash))
      setTrustTarget(null)
      setError('')
    } catch {
      setError(t('settings.presetPackages.trustFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function revoke(item: PresetPackageDescriptor) {
    setBusy(true)
    try {
      setPackages(await revokePresetTrust(userId, item.id))
      setError('')
    } catch {
      setError(t('settings.presetPackages.trustFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="skills-packages preset-packages" data-testid="preset-packages-section">
      <div className="settings-section-head">
        <span data-testid="preset-packages-title">{t('settings.presetPackages.title')}</span>
      </div>
      <p className="skills-packages-hint">{t('settings.presetPackages.desc')}</p>

      <details className="skills-roots" data-testid="preset-roots">
        <summary>{t('settings.presetPackages.rootsTitle')}</summary>
        {ROOT_SOURCES.map((source) => {
          const root = rootOf(source)
          const editable = source !== 'project'
          return (
            <div className="skills-root-row" data-testid={`preset-root-${source}`} key={source}>
              <span className="skills-root-name">
                {t(SOURCE_LABEL_KEYS[source])}
                {!editable && <i>{t('settings.presetPackages.rootFixed')}</i>}
              </span>
              <SoSwitch
                className="skills-root-switch"
                checked={root?.enabled ?? false}
                disabled={busy || !editable}
                onCheckedChange={(next) => void toggleRoot(source, next)}
                label={t('settings.presetPackages.rootSwitchAria', { source: t(SOURCE_LABEL_KEYS[source]) })}
                data-testid={`preset-root-toggle-${source}`}
              />
              {editable ? (
                <div className="settings-input-shell so-control preset-root-input-wrap">
                  <input
                    className="so-control__input preset-root-input"
                    value={pathDrafts[source] ?? ''}
                    placeholder={t('settings.presetPackages.rootPathPlaceholder')}
                    aria-label={t('settings.presetPackages.rootPathAria', { source: t(SOURCE_LABEL_KEYS[source]) })}
                    onChange={(event) => setPathDrafts((draft) => ({ ...draft, [source]: event.target.value }))}
                    data-testid={`preset-root-input-${source}`}
                  />
                </div>
              ) : (
                <span className="skills-root-path" title={rootPathHint(root?.path)} data-testid={`preset-root-path-${source}`}>
                  {rootPathHint(root?.path) || t('settings.presetPackages.rootNotScanned')}
                </span>
              )}
              {editable && (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm skills-root-pick"
                    disabled={busy}
                    onClick={() => void applyRootPath(source)}
                    data-testid={`preset-root-apply-${source}`}
                  >
                    {t('settings.presetPackages.rootApply')}
                  </button>
                </>
              )}
            </div>
          )
        })}
      </details>

      {error && (
        <p className="skills-packages-error" role="alert" data-testid="preset-packages-error">
          {error}
        </p>
      )}

      {loading && directoryPackages.length === 0 ? (
        <p className="skills-empty" data-testid="preset-packages-loading">
          {t('settings.presetPackages.loading')}
        </p>
      ) : directoryPackages.length === 0 ? (
        <p className="skills-empty" data-testid="preset-packages-empty">
          {t('settings.presetPackages.empty')}
        </p>
      ) : (
        <div className="skills-group" data-testid="preset-package-list">
          {directoryPackages.map((item) => (
            <div
              className={`skills-item${item.enabled ? '' : ' is-off'}`}
              data-testid={`preset-package-${item.id}`}
              key={item.id}
            >
              <span className="skills-item-icon" aria-hidden="true">
                <svg className="icon">
                  <use href={`#${item.executable ? 'i-shield' : 'i-folder'}`} />
                </svg>
              </span>
              <span className="skills-item-copy">
                <b>
                  {item.name}
                  {item.executable && (
                    <i className="skills-draft-tag">{t('settings.presetPackages.packageExecutable')}</i>
                  )}
                  {item.executable && !item.trusted && (
                    <i className="skills-draft-tag is-warn">{t('settings.presetPackages.packageUntrusted')}</i>
                  )}
                  <i className="skills-draft-tag">{item.source}</i>
                </b>
                <small>
                  {item.unavailableReason || item.error || item.description || t('settings.presetPackages.noDescription')}
                </small>
              </span>
              {item.executable && item.trusted && (
                <button
                  type="button"
                  className="skills-package-action"
                  disabled={busy}
                  onClick={() => void revoke(item)}
                  data-testid={`preset-package-revoke-${item.id}`}
                >
                  {t('settings.presetPackages.packageRevoke')}
                </button>
              )}
              <SoSwitch
                className="skills-item-switch"
                checked={item.enabled}
                disabled={busy || Boolean(item.error)}
                onCheckedChange={(next) => void togglePackage(item, next)}
                label={t('settings.presetPackages.switchAria', { name: item.name })}
                data-testid={`preset-package-switch-${item.id}`}
              />
            </div>
          ))}
        </div>
      )}

      <SoModal
        classNames={{ overlay: 'sf-modal-hit-safe' }}
        open={trustTarget !== null}
        onOpenChange={(open) => {
          if (!open) setTrustTarget(null)
        }}
        title={t('settings.presetPackages.trustTitle', { name: trustTarget?.name ?? '' })}
        description={t('settings.presetPackages.trustBody')}
        size="small"
        confirmText={t('settings.presetPackages.trustConfirm')}
        cancelText={t('settings.presetPackages.trustCancel')}
        confirmLoading={busy}
        onConfirm={() => void confirmTrustTarget()}
        onCancel={() => setTrustTarget(null)}
      >
        {trustTarget && (
          <div className="skills-trust-summary" data-testid="preset-trust-dialog">
            <p>
              <span>{t('settings.presetPackages.trustSource')}</span>
              <code>{trustTarget.path}</code>
            </p>
            <p>
              <span>{t('settings.presetPackages.trustFiles', { count: trustTarget.resourceCount })}</span>
              <code>{trustTarget.hash.slice(0, 8)}</code>
            </p>
            <p className="skills-trust-note">{t('settings.presetPackages.trustNoExec')}</p>
          </div>
        )}
      </SoModal>
    </div>
  )
}
