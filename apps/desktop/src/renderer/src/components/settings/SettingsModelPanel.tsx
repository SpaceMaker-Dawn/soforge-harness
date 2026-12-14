import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { SoDrawer, SoSelect, SoSwitch } from 'soforge-design'
import type { SoSelectOption, SoSelectValue } from 'soforge-design'
import { normalizeModelBaseUrl } from '@desktop/shared/ipc'
import type {
  LlmProbeResult,
  ModelConnectionInput,
  ModelConnectionPublic,
} from '@desktop/shared/ipc'
import {
  baseUrlKindOf,
  CUSTOM_PROVIDER_ID,
  MODEL_PROVIDER_PRESETS,
  matchModelPreset,
  presetsOfKind,
  providerKindOf,
  type ModelProviderKind,
} from '@desktop/shared/model-presets'
import {
  matchModelBrand,
  modelDisplayName,
  presetBrand,
} from '@desktop/shared/model-brand'
import { ModelBrandIcon } from '@/components/ModelBrandIcon'
import { useI18n } from '@/i18n'
import { showToast } from '@/services/toast'
import {
  deleteModel,
  ensureModelsLoaded,
  probeModel,
  saveModel,
  setModelEnabled,
  useModels,
} from '@/services/models'

export interface SettingsModelPanelProps {
  style?: CSSProperties
}

interface ModelDraft {
  id?: string
  name: string
  provider: string
  /**
   * 接入方式是抽屉自己的草稿字段：点卡即粘住，之后改地址不会再翻回远程。
   * `null` 是**未定态**（用户没点过卡，档案里也没落过位）——它不等于 `remote`：
   * 老代码把默认值 `remote` 一路提交，新建局域网连接不点卡就被记成远程（POOL-2）。
   */
  kind: ModelProviderKind | null
  baseUrl: string
  model: string
  apiKey: string
  clearKey: boolean
  hasKey: boolean
}

function emptyDraft(): ModelDraft {
  return {
    name: '',
    provider: CUSTOM_PROVIDER_ID,
    kind: null,
    baseUrl: '',
    model: '',
    apiKey: '',
    clearKey: false,
    hasKey: false,
  }
}

/**
 * 「命中预设 > 地址形状」两级派生，1076b 必修2 后是本面板**唯一**的反推口径：
 * 卡片高亮 / 下拉过滤 / Key 框显隐用它给未定态反馈，提交口用它把未定态解析成落库值。
 * `providerKindOf` 对「没命中预设」和「预设本身是远程」给的是同一个 `remote`，
 * 所以未命中时必须换 `baseUrlKindOf`，否则局域网 Ollama 会翻成「远程 API」并弹出 Key 框。
 */
function derivedKindOf(draft: Pick<ModelDraft, 'provider' | 'baseUrl'>): ModelProviderKind {
  return draft.provider === CUSTOM_PROVIDER_ID
    ? baseUrlKindOf(draft.baseUrl)
    : providerKindOf(draft.provider)
}

function draftOf(connection: ModelConnectionPublic): ModelDraft {
  return {
    id: connection.id,
    name: connection.name,
    provider: matchModelPreset(connection.baseUrl),
    // 只认档案里落过的位：没落过就是「未定」，界面按 `derivedKindOf` 反推给反馈，
    // 但不把反推值塞进草稿——否则老行只开一次抽屉就会被回填成某种方式（1076b 必修2）。
    kind: connection.kind ?? null,
    baseUrl: connection.baseUrl,
    model: connection.model,
    apiKey: '',
    clearKey: false,
    hasKey: connection.hasKey,
  }
}

/**
 * 地址变化只带动厂商：命中「本方式」的预设才跟随，跨方式或无命中一律落自定义。
 * 这里绝不返回 `kind`——接入方式由用户点卡决定，地址编辑不再翻回远程。
 */
function providerForUrl(value: string, kind: ModelProviderKind): string {
  const matched = matchModelPreset(value)
  return matched !== CUSTOM_PROVIDER_ID && providerKindOf(matched) === kind
    ? matched
    : CUSTOM_PROVIDER_ID
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** 脏比对基线：只比用户可改的字段，id/hasKey 是打开时的上下文而非输入 */
function draftSignature(draft: ModelDraft): string {
  return [
    draft.name,
    draft.kind,
    draft.provider,
    draft.baseUrl,
    draft.model,
    draft.apiKey,
    draft.clearKey ? '1' : '0',
  ].join('\n')
}

/** 抽屉顶部的两张接入方式卡（SoSegmented 无说明槽，故自绘） */
const KIND_CARDS: Array<{ id: ModelProviderKind; titleKey: string; descKey: string }> = [
  { id: 'remote', titleKey: 'settings.model.kindRemote', descKey: 'settings.model.kindRemoteDesc' },
  { id: 'local', titleKey: 'settings.model.kindLocal', descKey: 'settings.model.kindLocalDesc' },
]

export function SettingsModelPanel({ style }: SettingsModelPanelProps) {
  const { t } = useI18n()
  const snapshot = useModels()
  const bridgeReady = snapshot.status === 'ready'
  const effective = snapshot.state.effective

  const [draft, setDraft] = useState<ModelDraft | null>(null)
  // 抽屉的展开态与表单值拆开：关闭只收抽屉，表单值留到退场动画结束，下次打开时整体覆写
  const [formOpen, setFormOpen] = useState(false)
  const [baseline, setBaseline] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [probingEffective, setProbingEffective] = useState(false)
  const [effectiveProbe, setEffectiveProbe] = useState<LlmProbeResult | null>(null)
  const [probingId, setProbingId] = useState<string | null>(null)
  const [probes, setProbes] = useState<Record<string, LlmProbeResult>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    void ensureModelsLoaded()
  }, [])

  // 缺陷 5 的面板侧兜底：脏态点遮罩被 `closeOnBackdrop` 挡下后，浏览器把焦点丢回 body，
  // 而 `SoDrawer` 的 Esc 通道挂在面板元素（包侧 `SoDrawer.js` 面板节点的 onKeyDown）上 → 键盘通道断。
  // 这里加文档级监听补通道；`SoDrawer` 自己处理过的 Esc 会 stopPropagation，不会重复关闭。
  // 根治仍在组件侧（把 Esc 提到 overlay/document）：包侧 `useOverlay` 的 `handleKeyDown` 由面板
  // 节点的 React `onKeyDown` 承载，本批不碰框架源仓，故文档级监听继续作为 app 侧兜底。
  // 该缺口记为 `E-09（待 1104 文档面登记）`：五件套本体本棒不改，编号沿用实施方案 §4 的 E 序列。
  useEffect(() => {
    if (!formOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeForm()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [formOpen])

  // 未定态（`draft.kind === null`）按派生值给联动反馈，但派生值不回写草稿：
  // 改地址不会把「没点过卡」钉成某一种方式，提交时才现算（见 `validate`）。
  const kind: ModelProviderKind = draft ? draft.kind ?? derivedKindOf(draft) : 'remote'
  // 本地方式默认只给四条本机预设；但用户手改过非预设地址后 provider 会落 custom，
  // 此时必须把「自定义」留在选项里，否则下拉值无匹配、显示为空。
  const showCustomOption = kind === 'remote' || draft?.provider === CUSTOM_PROVIDER_ID

  const providerOptions: SoSelectOption[] = useMemo(
    () => [
      ...presetsOfKind(kind).map((preset) => ({
        value: preset.id,
        label: (
          <span className="model-option-label">
            <ModelBrandIcon brand={presetBrand(preset.id)} />
            <span>{preset.label}</span>
          </span>
        ),
        description: preset.baseUrl,
      })),
      ...(showCustomOption
        ? [
            {
              value: CUSTOM_PROVIDER_ID,
              label: (
                <span className="model-option-label">
                  <ModelBrandIcon brand="generic" />
                  <span>{t('settings.model.providerCustom')}</span>
                </span>
              ),
              description: t('settings.model.providerCustomHint'),
            },
          ]
        : []),
    ],
    [t, kind, showCustomOption],
  )

  const sourceLabel =
    effective.source === 'user'
      ? effective.connectionName || t('settings.model.effectiveUser')
      : effective.source === 'config'
        ? t('settings.model.effectiveConfig')
        : t('settings.model.effectiveNone')

  async function probeEffective() {
    if (probingEffective) return
    setProbingEffective(true)
    try {
      setEffectiveProbe(await probeModel({}))
    } catch (error) {
      showToast(errorText(error, t('settings.model.probeFailed')))
    } finally {
      setProbingEffective(false)
    }
  }

  async function testConnection(id: string) {
    if (probingId) return
    setProbingId(id)
    try {
      const result = await probeModel({ id })
      setProbes((current) => ({ ...current, [id]: result }))
    } catch (error) {
      showToast(errorText(error, t('settings.model.testFailed')))
    } finally {
      setProbingId(null)
    }
  }

  /**
   * 行内开关＝全局关闭该模型的可选状态（1076b 取代「激活」这个用户动作）：
   * 关掉即从会话区可选池里消失，非会话调用面的全局默认链也不再取它。
   * 整行回写 `models:save`，不送 `apiKey` 即留原密钥；关闭抽屉不影响这里。
   */
  async function toggleEnabled(connection: ModelConnectionPublic, next: boolean) {
    if (busyId) return
    setBusyId(connection.id)
    try {
      await setModelEnabled(connection, next)
    } catch (error) {
      showToast(errorText(error, t('settings.model.saveFailed')))
    } finally {
      setBusyId(null)
    }
  }

  async function remove(connection: ModelConnectionPublic) {
    if (busyId) return
    if (!window.confirm(t('settings.model.deleteConfirm', { name: connection.name }))) return
    setBusyId(connection.id)
    try {
      await deleteModel(connection.id)
      if (draft?.id === connection.id) closeForm()
      showToast(t('settings.model.deleted'))
    } catch (error) {
      showToast(errorText(error, t('settings.model.deleteFailed')))
    } finally {
      setBusyId(null)
    }
  }

  function openAdd() {
    setFormError('')
    const next = emptyDraft()
    setDraft(next)
    setBaseline(draftSignature(next))
    setFormOpen(true)
  }

  function openEdit(connection: ModelConnectionPublic) {
    setFormError('')
    const next = draftOf(connection)
    setDraft(next)
    setBaseline(draftSignature(next))
    setFormOpen(true)
  }

  /** 关闭一律直接丢弃（与改造前的「取消」一致），不弹二次确认 */
  function closeForm() {
    setFormOpen(false)
    setFormError('')
    // 抽屉的表单值要留到退场动画放完（内容不能瞬间变空），但明文 Key 不该多活这一帧：
    // ✕/取消立刻清零，退场期间滑出的是 name/baseUrl/model，Key 清零肉眼不可见。
    setDraft((current) => (current ? { ...current, apiKey: '', clearKey: false } : current))
  }

  function patchDraft(patch: Partial<ModelDraft>) {
    setFormError('')
    setDraft((current) => (current ? { ...current, ...patch } : current))
  }

  function chooseProvider(next: SoSelectValue) {
    if (typeof next !== 'string') return
    const preset = MODEL_PROVIDER_PRESETS.find((item) => item.id === next)
    if (!preset) {
      patchDraft({ provider: CUSTOM_PROVIDER_ID })
      return
    }
    patchDraft({ provider: preset.id, baseUrl: preset.baseUrl, model: preset.model })
  }

  /**
   * 接入方式卡：点一次就粘住（`kind` 是草稿字段，之后改地址不会再翻回远程）。
   * 只有地址为空时才代填本方式首条预设的 baseUrl/model——绝不覆写用户已填的端点；
   * 当前厂商不属于这一类时退回自定义（两类下拉都容得下 custom）。
   */
  function chooseKind(next: ModelProviderKind) {
    if (!draft || draft.kind === next) return
    if (!draft.baseUrl.trim()) {
      const head = presetsOfKind(next)[0]
      if (!head) return
      patchDraft({
        kind: next,
        provider: head.id,
        baseUrl: head.baseUrl,
        model: draft.model.trim() ? draft.model : head.model,
      })
      return
    }
    patchDraft({
      kind: next,
      ...(providerKindOf(draft.provider) === next ? {} : { provider: CUSTOM_PROVIDER_ID }),
    })
  }

  function validate(current: ModelDraft): ModelConnectionInput | null {
    const name = current.name.trim()
    const model = current.model.trim()
    if (name.length > 60) {
      setFormError(t('settings.model.errorName'))
      return null
    }
    if (!model || model.length > 200) {
      setFormError(t('settings.model.errorModel'))
      return null
    }
    const baseUrl = normalizeModelBaseUrl(current.baseUrl)
    if (baseUrl === null) {
      setFormError(t('settings.model.errorBaseUrl'))
      return null
    }
    // 未定态在这里现算，不再靠草稿默认值：新建局域网地址不点卡也要落 `local`（POOL-2），
    // 点过卡（`kind` 非 null）或档案落过位则原样送出——反推值永远盖不掉已落的显式选择。
    const resolvedKind = current.kind ?? derivedKindOf(current)
    // 本地方式隐藏了 Key 输入：先前留下的残值与清 Key 勾选都不该提交（协议本就允许无 Key）
    const keyVisible = resolvedKind === 'remote'
    return {
      ...(current.id ? { id: current.id } : {}),
      name: name || model,
      protocol: 'openai-compatible',
      baseUrl,
      model,
      // 方式位随表单提交落库：G-1 的根因是它只活在草稿里，重开编辑只能按地址反推
      kind: resolvedKind,
      ...(keyVisible && current.apiKey.trim() ? { apiKey: current.apiKey.trim() } : {}),
      ...(keyVisible && current.clearKey ? { clearKey: true } : {}),
    }
  }

  async function saveDraft(andTest: boolean) {
    if (!draft || saving) return
    const input = validate(draft)
    if (!input) return
    setSaving(true)
    try {
      const state = await saveModel(input)
      const saved = state.connections.find((item) => item.id === input.id) ??
        state.connections[state.connections.length - 1]
      closeForm()
      showToast(t('settings.model.saved'))
      if (andTest && saved) void testConnection(saved.id)
    } catch (error) {
      const message = errorText(error, t('settings.model.saveFailed'))
      showToast(
        message.includes('最多') ? t('settings.model.maxReached') : message,
      )
    } finally {
      setSaving(false)
    }
  }

  const maxReached = bridgeReady && snapshot.state.connections.length >= 20
  const canAdd = bridgeReady && !maxReached
  const dirty = formOpen && draft !== null && draftSignature(draft) !== baseline

  return (
    <section className="settings-page" aria-label={t('settings.model.aria')} style={style}>
      <header className="settings-page-head is-split">
        <div className="settings-head-copy">
          <span className="settings-eyebrow">{t('settings.model.eyebrow')}</span>
          <h1 tabIndex={-1}>{t('settings.model.title')}</h1>
          <p>{t('settings.model.desc')}</p>
        </div>
        <div className="settings-head-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!canAdd || formOpen}
            title={maxReached ? t('settings.model.maxReached') : undefined}
            onClick={openAdd}
          >
            <svg className="icon">
              <use href="#i-plus" />
            </svg>
            {t('settings.model.add')}
          </button>
          {maxReached && <p className="settings-head-hint">{t('settings.model.maxReached')}</p>}
        </div>
      </header>

      {/* 第一块＝全局默认（1076b）：本会话没显式选模型时走这一条链（启用的激活连接 → 统一配置 → 无），
          「测试」按钮测的也是它；行内开关决定谁进可选池，池里才谈得上会话区选择。 */}
      <div className="settings-section">
        <div className="settings-section-head">
          <h2>{t('settings.model.effectiveTitle')}</h2>
          <span>{t('settings.model.effectiveMono')}</span>
        </div>
        <div className="settings-card">
          <div className="settings-row">
            <div className="settings-row-copy">
              <b>
                {effective.model ? (
                  <span className="model-inline">
                    <ModelBrandIcon brand={matchModelBrand(effective.model)} />
                    {modelDisplayName(effective.model)}
                  </span>
                ) : (
                  t('settings.model.unset')
                )}{' '}
                <span
                  className={`settings-badge ${effective.source === 'none' ? 'is-muted' : 'is-accent'}`}
                >
                  {sourceLabel}
                </span>
              </b>
              <small>{t('settings.model.effectiveHint')}</small>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={probingEffective}
              onClick={() => void probeEffective()}
            >
              <svg className="icon">
                <use href="#i-refresh" />
              </svg>
              {probingEffective ? t('settings.model.checking') : t('settings.model.probeEffective')}
            </button>
          </div>
          {effectiveProbe && (
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>
                  {effectiveProbe.ok
                    ? t('settings.model.online', { latency: effectiveProbe.latencyMs })
                    : effectiveProbe.error?.code === 'not_configured'
                      ? t('settings.model.unconfigured')
                      : t('settings.model.offline')}
                </b>
                <small>
                  {effectiveProbe.error
                    ? `${effectiveProbe.error.code} · ${effectiveProbe.error.message}`
                    : `${modelDisplayName(effectiveProbe.model) || '—'} · ${effectiveProbe.sample ?? ''}`}
                </small>
              </div>
              <span className={`settings-badge ${effectiveProbe.ok ? 'is-accent' : 'is-muted'}`}>
                {effectiveProbe.ok ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>
          )}
          {/* 连接行紧凑并入「全局默认」同一张卡：模型连接板块外壳（小节标题 + mono + 说明段）已删 */}
          {snapshot.status === 'loading' && (
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>{t('settings.model.loading')}</b>
              </div>
            </div>
          )}
          {snapshot.status === 'error' && (
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>{t('settings.model.loadFailed')}</b>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void ensureModelsLoaded(true)}
              >
                {t('settings.model.retry')}
              </button>
            </div>
          )}
          {snapshot.status === 'unavailable' && (
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>{t('settings.model.emptyBridge')}</b>
              </div>
            </div>
          )}
          {bridgeReady && snapshot.state.connections.length === 0 && (
            <div className="settings-row">
              <div className="settings-row-copy">
                <b>{t('settings.model.empty')}</b>
                <small>{t('settings.model.emptyHint')}</small>
              </div>
            </div>
          )}
          {snapshot.state.connections.map((connection) => {
            const enabled = connection.enabled !== false
            const probe = probes[connection.id]
            const testing = probingId === connection.id
            return (
              <div key={connection.id} className="settings-row">
                <div className="settings-row-copy">
                  <b>
                    <span className="model-inline">
                      <ModelBrandIcon
                        brand={matchModelBrand(connection.model, connection.baseUrl)}
                      />
                      <span title={connection.model}>{connection.name}</span>
                    </span>{' '}
                    <span className="settings-badge is-muted">
                      {connection.hasKey ? t('settings.model.hasKey') : t('settings.model.noKey')}
                    </span>
                  </b>
                  <small>
                    <code>{connection.model}</code> · <code>{connection.baseUrl}</code>
                  </small>
                  {probe && (
                    <small>
                      {probe.ok
                        ? t('settings.model.online', { latency: probe.latencyMs })
                        : probe.error?.code === 'not_configured'
                          ? t('settings.model.unconfigured')
                          : `${t('settings.model.probeOffline')} · ${probe.error?.code ?? 'unknown'}`}
                    </small>
                  )}
                </div>
                {/* 行内四件套（1076b）：可选开关 + 测试/编辑/删除三枚语义图标；「激活」这一动作已退场 */}
                <div className="settings-field-actions is-model-row">
                  <SoSwitch
                    className="model-enabled-switch"
                    checked={enabled}
                    disabled={busyId === connection.id}
                    label={`${connection.name} · ${t('settings.model.enabledLabel')}`}
                    onCheckedChange={(next) => void toggleEnabled(connection, next)}
                  />
                  <span className="model-row-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={testing || busyId === connection.id}
                      aria-label={testing ? t('settings.model.testing') : t('settings.model.test')}
                      title={testing ? t('settings.model.testing') : t('settings.model.test')}
                      onClick={() => void testConnection(connection.id)}
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href="#i-wifi" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={busyId === connection.id}
                      aria-label={t('settings.model.edit')}
                      title={t('settings.model.edit')}
                      onClick={() => openEdit(connection)}
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href="#i-pencil" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={busyId === connection.id}
                      aria-label={t('settings.model.delete')}
                      title={t('settings.model.delete')}
                      onClick={() => void remove(connection)}
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href="#i-trash" />
                      </svg>
                    </button>
                  </span>
                </div>
              </div>
            )
          })}
          {bridgeReady && !snapshot.state.persisted && (
            <div className="settings-row">
              <div className="settings-row-copy">
                <small>{t('settings.model.persistedOff')}</small>
              </div>
            </div>
          )}
        </div>
      </div>

      <SoDrawer
        open={formOpen}
        onOpenChange={(next) => {
          if (!next) closeForm()
        }}
        title={draft?.id ? t('settings.model.formEditTitle') : t('settings.model.formAddTitle')}
        description={t('settings.model.addHint')}
        closeOnBackdrop={!dirty}
        className="sf-site"
        footer={
          <div className="settings-field-actions model-form-footer">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={saving}
              onClick={closeForm}
            >
              {t('settings.model.cancel')}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={saving}
              onClick={() => void saveDraft(false)}
            >
              {t('settings.model.save')}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={saving}
              onClick={() => void saveDraft(true)}
            >
              <svg className="icon">
                <use href="#i-refresh" />
              </svg>
              {saving ? t('settings.model.saving') : t('settings.model.saveAndTest')}
            </button>
          </div>
        }
      >
        {draft && (
          <div className="model-form">
            <p className="model-form-protocol">OPENAI COMPATIBLE</p>

            <div className="settings-field">
              <span className="settings-field-label" id="modelKindLabel">
                {t('settings.model.kindTitle')}
              </span>
              <div className="model-kind-grid" role="group" aria-labelledby="modelKindLabel">
                {KIND_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className={`model-kind-card${kind === card.id ? ' is-active' : ''}`}
                    aria-pressed={kind === card.id}
                    onClick={() => chooseKind(card.id)}
                  >
                    <b>{t(card.titleKey)}</b>
                    <small>{t(card.descKey)}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="modelProvider">
                {t('settings.model.provider')}
              </label>
              <SoSelect
                id="modelProvider"
                options={providerOptions}
                value={draft.provider}
                searchable
                onValueChange={chooseProvider}
              />
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="modelName">
                {t('settings.model.name')}
              </label>
              <div className="settings-input-shell so-control">
                <input
                  id="modelName"
                  value={draft.name}
                  className="so-control__input"
                  type="text"
                  maxLength={60}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t('settings.model.namePlaceholder')}
                  onChange={(event) => patchDraft({ name: event.target.value })}
                />
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="modelBaseUrl">
                {t('settings.model.baseUrl')}
              </label>
              <div className="settings-input-shell so-control">
                <span className="so-control__affix" aria-hidden="true">
                  <svg className="icon">
                    <use href="#i-link" />
                  </svg>
                </span>
                <input
                  id="modelBaseUrl"
                  value={draft.baseUrl}
                  className="so-control__input"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t('settings.model.baseUrlPlaceholder')}
                  onChange={(event) => {
                    const value = event.target.value
                    patchDraft({ baseUrl: value, provider: providerForUrl(value, kind) })
                  }}
                />
              </div>
              <p className="settings-field-hint">{t('settings.model.baseUrlHint')}</p>
            </div>

            <div className="settings-field">
              <label className="settings-field-label" htmlFor="modelId">
                {t('settings.model.modelId')}
              </label>
              <div className="settings-input-shell so-control">
                <input
                  id="modelId"
                  value={draft.model}
                  className="so-control__input"
                  type="text"
                  maxLength={200}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t('settings.model.modelPlaceholder')}
                  onChange={(event) => patchDraft({ model: event.target.value })}
                />
              </div>
            </div>

            {/* 本地服务免 Key：字段与清除勾选一起隐藏（协议本就允许无 Key，校验不变） */}
            {kind === 'remote' && (
              <div className="settings-field">
                <label className="settings-field-label" htmlFor="modelApiKey">
                  {t('settings.model.apiKey')}
                </label>
                <div className="settings-input-shell so-control">
                  <input
                    id="modelApiKey"
                    value={draft.apiKey}
                    className="so-control__input"
                    type="password"
                    spellCheck={false}
                    autoComplete="new-password"
                    placeholder={
                      draft.hasKey
                        ? t('settings.model.apiKeyKeep')
                        : t('settings.model.apiKeyNew')
                    }
                    onChange={(event) => patchDraft({ apiKey: event.target.value })}
                  />
                </div>
                <p className="settings-field-hint">{t('settings.model.apiKeyHint')}</p>
                {draft.hasKey && (
                  <label className="settings-field-hint">
                    <input
                      type="checkbox"
                      checked={draft.clearKey}
                      onChange={(event) =>
                        patchDraft({ clearKey: event.target.checked })
                      }
                    />{' '}
                    {t('settings.model.clearKey')}
                  </label>
                )}
              </div>
            )}

            {formError && (
              <p className="settings-field-error" role="alert">
                {formError}
              </p>
            )}
          </div>
        )}
      </SoDrawer>
    </section>
  )
}
