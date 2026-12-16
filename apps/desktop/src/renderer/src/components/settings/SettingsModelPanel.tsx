import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { SoDrawer, SoSelect, SoSwitch } from 'soforge-design'
import type { SoSelectOption, SoSelectValue } from 'soforge-design'
import {
  MODEL_CONNECTION_LIMITS,
  normalizeModelBaseUrl,
  type LlmProbeResult,
  type ModelConnectionInput,
  type ModelConnectionPublic,
} from '@desktop/shared/ipc'
import {
  baseUrlKindOf,
  CUSTOM_PROVIDER_ID,
  knownModelsOfPreset,
  MODEL_PROVIDER_PRESETS,
  matchModelPreset,
  presetsOfKind,
  providerKindOf,
  type ModelProviderKind,
} from '@desktop/shared/model-presets'
import {
  matchModelBrand,
  modelConnectionLabel,
  modelDisplayName,
  presetBrand,
} from '@desktop/shared/model-brand'
import { ModelBrandIcon } from '@/components/ModelBrandIcon'
import { useI18n } from '@/i18n'
import { showToast } from '@/services/toast'
import {
  deleteModel,
  ensureModelsLoaded,
  listRemoteModels,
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

/**
 * 候选区取数态（1111 R-05）：与「能否补全」的探测是两件事——失败只把候选区降级成
 * 「手填仍可用」，绝不阻塞保存，所以不复用 `LlmProbeResult` 的 ok 语义。
 */
type CandidatesStatus = 'idle' | 'loading' | 'ready' | 'error'

interface CandidateModel {
  /** 远端返回的型号 id，逐字作为落库值 */
  id: string
  /** 该 (baseUrl, id) 已在档案里 → 标灰不可勾（V-10：以文字而非颜色承载状态） */
  added: boolean
  /** 来自厂商预设的兜底行（非远端实列），勾中前该账号是否可用未经验证 */
  preset?: boolean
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

/** 候选区自动拉取的防抖窗（1111 D-07）：地址与 Key 都是逐字符敲进来的，不等就变成每敲一键一次 GET */
const LIST_DEBOUNCE_MS = 320

/** 抽屉顶部的两张接入方式卡（SoSegmented 无说明槽，故自绘） */
const KIND_CARDS: Array<{ id: ModelProviderKind; titleKey: string; descKey: string }> = [
  { id: 'remote', titleKey: 'settings.model.kindRemote', descKey: 'settings.model.kindRemoteDesc' },
  { id: 'local', titleKey: 'settings.model.kindLocal', descKey: 'settings.model.kindLocalDesc' },
]

export function SettingsModelPanel({ style }: SettingsModelPanelProps) {
  const { t } = useI18n()
  const snapshot = useModels()
  const bridgeReady = snapshot.status === 'ready'

  const [draft, setDraft] = useState<ModelDraft | null>(null)
  // 抽屉的展开态与表单值拆开：关闭只收抽屉，表单值留到退场动画结束，下次打开时整体覆写
  const [formOpen, setFormOpen] = useState(false)
  const [baseline, setBaseline] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [probingId, setProbingId] = useState<string | null>(null)
  const [probes, setProbes] = useState<Record<string, LlmProbeResult>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  // 1111 R-04／R-05：型号候选区只在「新增 + 远端 + 地址合法 + 本次填了 Key」时取数。
  // 值刻意不进 `ModelDraft`：候选是**该端点的属性**而非这条连接的字段，混进草稿会让脏比对
  // 把「列表刚返回」算成用户改动（遮罩关闭、Esc 丢弃的判据都会跟着抖）。
  const [candidateIds, setCandidateIds] = useState<string[]>([])
  // 用户点过「加为一条」的型号：远端列表里没有它，刷新时要把它留在候选区，否则勾选会隐形
  const manualIds = useRef<string[]>([])
  const [candidatesTruncated, setCandidatesTruncated] = useState(false)
  const [candidatesStatus, setCandidatesStatus] = useState<CandidatesStatus>('idle')
  const [candidatesError, setCandidatesError] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  // 单飞：地址连着敲、Key 粘贴、重试连点都只让**最后一次**请求落地，其余按过期读数丢弃
  const listSeq = useRef(0)
  const listAbort = useRef<AbortController | null>(null)
  // 用户手工勾过之后，后续拉取只保留仍有效的勾选，不再代填（否则「取消全选」会被下一轮拉回来的自动全选盖掉）
  const picksTouched = useRef(false)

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

  // ── 型号候选区（1111 R-04／R-05）：只在「新增 + 远端 + 地址合法 + 本次填了 Key」时取数 ──
  // 编辑态不列候选：那一腿的主键是**这一行自己的**型号，勾第二枚会把「编辑一行」变成「加一行」，
  // 与 R-03 的「行行为一致」不是同一件事。要补型号请走新增（同地址会自动沿用已存密钥）。
  const adding = Boolean(draft && !draft.id)
  const listBaseUrl =
    draft && adding && kind === 'remote' ? normalizeModelBaseUrl(draft.baseUrl) ?? '' : ''
  const listApiKey = draft?.apiKey.trim() ?? ''
  const canList = Boolean(listBaseUrl && listApiKey)

  /** 去重键与宿主 `saveBatch` 逐字同形：`(baseUrl, model)` 成对，界面不能各算一套 */
  const addedModels = useMemo(() => {
    const at = listBaseUrl || normalizeModelBaseUrl(draft?.baseUrl ?? '') || ''
    return new Set(
      snapshot.state.connections.filter((item) => item.baseUrl === at).map((item) => item.model),
    )
  }, [listBaseUrl, draft?.baseUrl, snapshot.state.connections])

  // 兜底候选：远端一条没给（拉取失败 / 空返回）时，用厂商预设里文档化的稳定 id 顶上，
  // 免得「选了 DeepSeek 却看不到 Flash / Pro」只剩一个手填框。远端给出即以远端为准，不混排。
  const presetFallback = useMemo(() => {
    if (candidateIds.length > 0) return []
    if (candidatesStatus !== 'error' && candidatesStatus !== 'ready') return []
    return knownModelsOfPreset(draft?.provider ?? CUSTOM_PROVIDER_ID)
  }, [candidateIds.length, candidatesStatus, draft?.provider])

  const candidates: CandidateModel[] = useMemo(
    () =>
      candidateIds.length > 0
        ? candidateIds.map((id) => ({ id, added: addedModels.has(id) }))
        : presetFallback.map((id) => ({ id, added: addedModels.has(id), preset: true })),
    [candidateIds, addedModels, presetFallback],
  )
  const pickable = useMemo(() => candidates.filter((item) => !item.added), [candidates])
  const usingPresetFallback = candidates.some((item) => item.preset)

  function loadCandidates() {
    if (!canList) return
    listAbort.current?.abort()
    const controller = new AbortController()
    listAbort.current = controller
    const seq = (listSeq.current += 1)
    const at = listBaseUrl
    const key = listApiKey
    setCandidatesStatus('loading')
    setCandidatesError('')
    void listRemoteModels({ draft: { name: draft?.name ?? '', baseUrl: at, model: '', apiKey: key } })
      .then((result) => {
        if (seq !== listSeq.current) return
        // 手填那一枚不因为一次刷新而消失：它没有远端行，只有 `manualIds` 记得它被加过
        const pool = [...new Set([...result.models, ...manualIds.current])]
        setCandidateIds(pool)
        setCandidatesTruncated(result.truncated)
        setCandidatesStatus('ready')
        // 在途期间档案里可能多了同 (baseUrl, model) 的行：`addedModels` 随快照重算，勾选只保留仍可加的
        const pickableIds = pool.filter((id) => !addedModels.has(id))
        setPicked((current) => {
          const alive = current.filter((id) => pickableIds.includes(id))
          if (picksTouched.current || alive.length > 0) return alive
          // 首次成功拉取才代勾，且代勾数不越过剩余额度：一进来就撞额度红字不是「自行获取」的诚意
          return pickableIds.slice(0, Math.max(0, MODEL_CONNECTION_LIMITS.maxConnections - snapshot.state.connections.length))
        })
      })
      .catch((error: unknown) => {
        if (seq !== listSeq.current) return
        setCandidatesStatus('error')
        setCandidatesError(errorText(error, t('settings.model.modelsFailed')))
      })
  }

  useEffect(() => {
    if (!canList) {
      // 条件一没（地址清空 / Key 删完 / 切本机方式）就整区归零：连勾选一起清，
      // 否则页脚会报「本次添加 N 条」而列表里一枚都看不见
      resetCandidates()
      return
    }
    // 防抖：Key 是逐字符敲进来的，每个字符敲一次 GET 会把远端当本地输入法用
    const timer = setTimeout(loadCandidates, LIST_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      listAbort.current?.abort()
    }
  }, [canList, listBaseUrl, listApiKey])

  useEffect(
    () => () => {
      listSeq.current += 1
      listAbort.current?.abort()
    },
    [],
  )

  function toggleCandidate(id: string, next: boolean) {
    picksTouched.current = true
    setFormError('')
    setPicked((current) =>
      next
        ? current.includes(id)
          ? current
          : [...current, id]
        : current.filter((item) => item !== id),
    )
  }

  function toggleAllCandidates() {
    picksTouched.current = true
    setFormError('')
    setPicked((current) => {
      const ids = pickable.map((item) => item.id)
      return ids.length > 0 && ids.every((id) => current.includes(id)) ? [] : ids
    })
  }

  /** 手填兜底（V-08）：列表不含用户要的型号时，把输入位那枚加进勾选集，与候选同一条保存腿。 */
  function addManualCandidate() {
    const id = draft?.model.trim() ?? ''
    if (!id) {
      setFormError(t('settings.model.errorModel'))
      return
    }
    if (id.length > MODEL_CONNECTION_LIMITS.model) {
      setFormError(t('settings.model.errorModel'))
      return
    }
    picksTouched.current = true
    setFormError('')
    if (!manualIds.current.includes(id)) manualIds.current = [...manualIds.current, id]
    // 没有远端行就先造一行，否则「加为一条」点下去界面没有任何东西被勾上
    setCandidateIds((current) => (current.includes(id) ? current : [...current, id]))
    setPicked((current) => (current.includes(id) ? current : [...current, id]))
  }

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

  /** 候选区随抽屉一起归零：地址与 Key 是上一次的输入，型号列表不该跨开合残留（也不留缓存） */
  function resetCandidates() {
    listSeq.current += 1
    listAbort.current?.abort()
    listAbort.current = null
    picksTouched.current = false
    manualIds.current = []
    setCandidateIds([])
    setCandidatesTruncated(false)
    setCandidatesStatus('idle')
    setCandidatesError('')
    setPicked([])
  }

  function openAdd() {
    setFormError('')
    resetCandidates()
    const next = emptyDraft()
    setDraft(next)
    setBaseline(draftSignature(next))
    setFormOpen(true)
  }

  function openEdit(connection: ModelConnectionPublic) {
    setFormError('')
    resetCandidates()
    const next = draftOf(connection)
    setDraft(next)
    setBaseline(draftSignature(next))
    setFormOpen(true)
  }

  /** 关闭一律直接丢弃（与改造前的「取消」一致），不弹二次确认 */
  function closeForm() {
    setFormOpen(false)
    setFormError('')
    resetCandidates()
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

  /**
   * 待落库的型号集（1111 R-06）：新增流以勾选集为准（候选勾选 + 手填加入，顺序即插入序），
   * 编辑流仍是输入框那一枚——编辑一行不该顺带新增兄弟行。
   */
  function pendingModels(current: ModelDraft): string[] {
    if (current.id) {
      const model = current.model.trim()
      return model ? [model] : []
    }
    const typed = current.model.trim()
    // 一枚都没勾时以手填那一枚为准：纯手填的用户不必先点「加为一条」才能保存
    if (picked.length === 0) return typed ? [typed] : []
    return picked.filter((id) => id.trim().length > 0)
  }

  /** 手填框里还有一枚没并入勾选集——不点明就会被静默丢弃，那是最坏的一种「保存成功」 */
  const manualPending = Boolean(
    adding &&
      picked.length > 0 &&
      draft?.model.trim() &&
      !picked.includes(draft?.model.trim() ?? ''),
  )

  function validate(current: ModelDraft): ModelConnectionInput | null {
    const name = current.name.trim()
    const models = pendingModels(current)
    if (name.length > MODEL_CONNECTION_LIMITS.name) {
      setFormError(t('settings.model.errorName'))
      return null
    }
    if (
      models.length === 0 ||
      models.some((id) => id.length > MODEL_CONNECTION_LIMITS.model)
    ) {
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
    const [head = ''] = models
    return {
      ...(current.id ? { id: current.id } : {}),
      // 行名基座留空时取首枚型号；批量落库时宿主再逐行补型号后缀
      name: name || head,
      protocol: 'openai-compatible',
      baseUrl,
      model: head,
      // 新增流一律带批量位（哪怕只勾一枚）：同地址的密钥沿用与兄弟覆写因此只有一条腿，
      // 不会因「这次只加一枚」而悄悄换成单条语义。编辑行不带——那是一行自己的事。
      ...(current.id ? {} : { models }),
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
    const models = pendingModels(draft)
    setSaving(true)
    try {
      const state = await saveModel(input)
      // 批量落库时 `models:save` 返回的是整份快照：按 (baseUrl, 勾选集) 回捞本次新增的行，
      // 而不是猜「最后一条」——同地址已有行排在前面，猜末位只在单条时恰好对
      const created = state.connections.filter(
        (item) => item.baseUrl === input.baseUrl && models.includes(item.model),
      )
      closeForm()
      showToast(
        created.length > 1
          ? t('settings.model.savedBatch', { count: created.length })
          : t('settings.model.saved'),
      )
      // 「保存并测试」在批量下只探首行：逐行探测会把一次点击放大成 N 次上游请求
      const probed = input.id
        ? state.connections.find((item) => item.id === input.id)
        : created[0]
      if (andTest && probed) void testConnection(probed.id)
    } catch (error) {
      const message = errorText(error, t('settings.model.saveFailed'))
      showToast(
        message.includes('最多') ? t('settings.model.maxReached') : message,
      )
    } finally {
      setSaving(false)
    }
  }

  const maxReached =
    bridgeReady && snapshot.state.connections.length >= MODEL_CONNECTION_LIMITS.maxConnections
  const canAdd = bridgeReady && !maxReached
  const dirty = formOpen && draft !== null && draftSignature(draft) !== baseline

  // 页脚三件事（V-09）：新增条数 / 剩余额度 / 同地址密钥是否会被覆写——后两件看不见就会后悔
  const quotaRoom = Math.max(
    0,
    MODEL_CONNECTION_LIMITS.maxConnections - snapshot.state.connections.length,
  )
  // 计数口径＝**真要落库那一集**（`pendingModels`），不是勾选集：本机方式没有候选区，
  // 只读 `picked` 会对手填好的那一枚恒报「本次添加 0 条」，而保存实际会落 1 行
  const willAdd = draft
    ? pendingModels(draft).filter((id) => !addedModels.has(id)).length
    : 0
  const keyOverwrite = Boolean(
    adding &&
      listApiKey &&
      listBaseUrl &&
      snapshot.state.connections.some((item) => item.baseUrl === listBaseUrl),
  )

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
          {maxReached ? (
            <p className="settings-head-hint">{t('settings.model.maxReached')}</p>
          ) : (
            bridgeReady && (
              <p className="settings-head-hint">
                {t('settings.model.quotaLeft', { left: quotaRoom })}
              </p>
            )
          )}
        </div>
      </header>

      {/* 连接卡是页面第一块内容（1111 V-01）：「全局默认 / GLOBAL DEFAULT」这一层连同它的
          「测试全局默认」按钮一起退场。默认链（启用的激活连接 → 统一配置 → 无）不再由界面单列
          展示，它的说明改到卡尾一句无按钮的 `foot-note`（V-03：该按钮不以任何次要形态回归）。
          协议字段 `ModelState.effective` 与宿主解析链**不动**——composer 的「当前模型」档仍读它。
          自本批起 `probeModel({})`（空 body＝探默认链）在应用侧无调用点，宿主用例仍覆盖那条腿。 */}
      <div className="settings-section">
        <div className="settings-card">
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
                      <span title={connection.model}>{modelConnectionLabel(connection.name, connection.model)}</span>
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
                    label={`${modelConnectionLabel(connection.name, connection.model)} · ${t('settings.model.enabledLabel')}`}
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
          {/* 卡尾一句默认链说明（V-03）：复用退场前那行现文，零新键；只说明，不给按钮 */}
          <p className="foot-note">{t('settings.model.effectiveHint')}</p>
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
            {adding && (
              <p className="model-form-tally">
                <span>{t('settings.model.willAdd', { count: willAdd })}</span>
                <span aria-hidden="true">·</span>
                <span>{t('settings.model.quotaLeft', { left: quotaRoom })}</span>
                {keyOverwrite && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{t('settings.model.keyOverwrite')}</span>
                  </>
                )}
              </p>
            )}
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

            {/* 第三段＝型号候选区（1111 R-04／R-08）：地址与 Key 一填齐就自动拉一次；失败或远端
                不支持列表都不阻塞保存——下面的手填位始终在（V-08）。本机方式不列候选。 */}
            {adding && kind === 'remote' && (
              <div className="settings-field">
                <span className="settings-field-label" id="modelCandidatesLabel">
                  {candidatesStatus === 'loading'
                    ? t('settings.model.modelsLoading')
                    : candidatesStatus === 'error'
                      ? t('settings.model.modelsFailed')
                      : t('settings.model.candidatesTitle')}
                </span>
                <div className="models" role="group" aria-labelledby="modelCandidatesLabel">
                  <div className="models-h">
                    <span aria-live="polite">
                      {candidatesStatus === 'ready'
                        ? t('settings.model.candidateCount', {
                            total: pickable.length,
                            picked: picked.filter((id) => !addedModels.has(id)).length,
                          })
                        : candidatesStatus === 'loading'
                          ? t('settings.model.modelsLoading')
                          : candidatesStatus === 'error'
                            ? t('settings.model.modelsFailed')
                            : canList
                              ? t('settings.model.modelsIdle')
                              : t('settings.model.modelsNeedKey')}
                    </span>
                    {candidatesStatus === 'error' ? (
                      <em
                        role="button"
                        tabIndex={0}
                        onClick={loadCandidates}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') loadCandidates()
                        }}
                      >
                        {t('settings.model.retry')}
                      </em>
                    ) : (
                      <em
                        role="button"
                        tabIndex={candidatesStatus === 'ready' && pickable.length ? 0 : -1}
                        aria-disabled={candidatesStatus !== 'ready' || pickable.length === 0}
                        onClick={toggleAllCandidates}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') toggleAllCandidates()
                        }}
                      >
                        {t('settings.model.selectAll')}
                      </em>
                    )}
                  </div>
                  {candidatesStatus === 'ready' && candidates.length === 0 && (
                    <div className="mrow is-empty">
                      <span className="txt">
                        <b>{t('settings.model.modelsEmpty')}</b>
                      </span>
                    </div>
                  )}
                  {candidates.map((item) => {
                    const on = picked.includes(item.id)
                    return (
                      <div key={item.id} className={`mrow${item.added ? ' is-added' : ''}`}>
                        <button
                          type="button"
                          className="cbx"
                          role="checkbox"
                          aria-checked={on}
                          disabled={item.added}
                          aria-label={item.id}
                          onClick={() => toggleCandidate(item.id, !on)}
                        >
                          {on ? '✓' : ''}
                        </button>
                        <span className="txt">
                          <b title={item.id}>{modelDisplayName(item.id)}</b>
                          <small>{item.id}</small>
                        </span>
                        {item.added ? (
                          <span className="tagline">{t('settings.model.addedTag')}</span>
                        ) : item.preset ? (
                          <span className="tagline">{t('settings.model.presetTag')}</span>
                        ) : null}
                      </div>
                    )
                  })}
                  {candidatesTruncated && (
                    <div className="mrow is-note">
                      <span className="txt">
                        <small>{t('settings.model.modelsTruncated')}</small>
                      </span>
                    </div>
                  )}
                </div>
                {/* 失败原因原先只挂在 title 上：401 与断网在界面上是同一句「模型列表获取失败」 */}
                {candidatesStatus === 'error' && candidatesError && (
                  <p className="settings-field-hint is-warn">
                    {t('settings.model.modelsFailedReason', { reason: candidatesError })}
                  </p>
                )}
                {usingPresetFallback && (
                  <p className="settings-field-hint">{t('settings.model.presetFallbackHint')}</p>
                )}
              </div>
            )}

            {/* 手填位：候选区在场时它是「列表不含这一枚」的兜底，不在场时它就是唯一入口 */}
            <div className="settings-field">
              <label className="settings-field-label" htmlFor="modelId">
                {adding ? t('settings.model.manualModel') : t('settings.model.modelId')}
              </label>
              <div className="model-manual-row">
                <div className="settings-input-shell so-control">
                  <input
                    id="modelId"
                    value={draft.model}
                    className="so-control__input"
                    type="text"
                    maxLength={MODEL_CONNECTION_LIMITS.model}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={t('settings.model.modelPlaceholder')}
                    onChange={(event) => patchDraft({ model: event.target.value })}
                  />
                </div>
                {adding && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={addManualCandidate}
                  >
                    {t('settings.model.addOne')}
                  </button>
                )}
              </div>
              {adding && picked.length > 0 && (
                <p
                  className={`settings-field-hint${manualPending ? ' is-warn' : ''}`}
                  role={manualPending ? 'status' : undefined}
                >
                  {manualPending
                    ? t('settings.model.manualNotPicked')
                    : t('settings.model.pickedHint', { count: picked.length })}
                </p>
              )}
            </div>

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
