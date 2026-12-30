import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { SoSelect } from 'soforge-design'
import type { SoSelectOption, SoSelectValue } from 'soforge-design'
import { pickImageFiles } from '@/services/desktop'
import {
  composeFreeNegative,
  composeFreePrompt,
} from '@/workspace/composerOwnership'
import { resolveAgentSeat, type AgentSeatSource } from '@/workspace/agentRouting'
import { useCustomSkills, useSkillSettings } from '@/services/skills'
import {
  agentRunInFlight, currentUserId,
  estimateAgentBudget,
  loadAgentCatalog,
  loadAgentSettings,
  useAgentCatalog,
  useAgentCatalogStatus,
  useAgentSettings,
} from '@/services/agents'
import { showToast } from '@/services/toast'
import { loadPromptPresets, usePromptPresets } from '@/services/prompt-presets'
import { resolvePromptPresets } from '@desktop/shared/workspace'
import type { WorkspacePlanPhase } from '@desktop/shared/workspace'
import type { LongTaskBudgetEstimate } from '@desktop/shared/ipc'
import { selectableAgentEntries } from '@desktop/shared/agents'
import { ratioOptionOf } from '@core'
import { AuthTierAnnounce, AuthTierChip, useAuthTierMenu } from '@/components/workspace/AuthTierChip'
import { AuthTierMenu } from '@/components/workspace/AuthTierMenu'
import {
  comfyEndpointValue,
  useComfyEndpoint,
  workspaceModes,
} from '@/workspace/data/config'
import { isBuiltinSkillId, MAX_EDIT_REFERENCE_IMAGES } from '@/workspace/types'
import {
  decodeDocumentBytes,
  MAX_ATTACHED_DOCUMENTS,
  MAX_ATTACHED_DOCUMENT_CHARS,
  MAX_ATTACHED_DOCUMENT_NAME_CHARS,
  type DecodedTextEncoding,
} from '@/workspace/textDecoding'
import type { AiContextUsage } from '@/workspace/contextUsage'
import type {
  ComfyInvocationMode,
  CustomSkillRecord,
  GenerationRequest,
  RatioOption,
  SkillGenerationConfig,
  SkillGenerationDefaults,
} from '@/workspace/types'
import { SlotHost } from '@/ui'
import { useI18n } from '@/i18n'
import { ensureModelsLoaded, selectSessionModel, useDraftModel, useModels, writeDraftModel } from '@/services/models'
import { matchModelBrand, modelConnectionLabel, modelDisplayName } from '@desktop/shared/model-brand'
import { ModelBrandIcon } from '@/components/ModelBrandIcon'

export interface WorkspaceComposerHandle {
  focusInput: () => void
  clearAfterSend: () => void
  /** 1101a I-05：引用回填——覆盖写输入框并聚焦（与 insertPrompt 的插入形制分开） */
  setPromptText: (text: string) => void
  /** 1094 Q-03：`/` 面板退场后，欢迎页与「+」入口改为把焦点交给 hero 行座位 */
  openAgentSeat: () => void
}

/** 输入区下方环境标识：由 WorkspaceView 加载，组件只做展示与事件上抛 */
export interface ComposerEnvironment {
  name: string | null
  path: string | null
  branch: string | null
}
interface WorkspaceComposerProps {
  value: string
  mode: SkillGenerationDefaults['id']
  running: boolean
  runProgress: number
  runStep: number
  runSteps: number
  runCount: number
  runStage: number
  runArchive: boolean
  invocation: ComfyInvocationMode
  environment: ComposerEnvironment | null
  /** 1081：本会话 AI 上下文用量快照；由 WorkspaceView 组装，组件只做展示 */
  contextUsage: AiContextUsage
  onChange: (value: string) => void
  onSubmit: (request: GenerationRequest) => void
  /** 1094：座位当前落位的 presetId（原「本框归属智能体」）；null = 未落位 */
  activeAgentId: string | null
  /** 1094 Q-08：座位来源——auto = 默认链/名单兜底落位，manual = 用户手选 */
  seatSource: AgentSeatSource
  /** 1094 帧 2 / 1090 AC-40：首条用户消息落库即锁，座位渲染为只读标签且不出任何可写回控件 */
  seatLocked: boolean
  /** 行为修正批：座位改选只回传可落座名单内的 presetId（两枚哨兵已删） */
  onSeatPick: (value: string) => void
  /** 1133：导入已改为文档附件卡，本回调保留为受控兼容 prop，不再由导入触发 */
  onChapterImport: (text: string) => void
  /** 1133：成功挂上文档附件后通知宿主（视图据此失效直通槽，避免附件被直调分支忽略） */
  onDocumentImport?: () => void
  /** 1097 L1-3 / L1-7：档位芯片的作用域 = 会话 id（本批一律不落盘，档位只活在本机内存；提供即渲染芯片） */
  authTierSessionId?: string | null
  /** 1093 I-06：规划态投影相位（null = 本会话还没有计划事件） */
  planPhase?: WorkspacePlanPhase | null
  /** 1093 I-06：规划写入在途（session:plan-set 一次往返） */
  planBusy?: boolean
  /** 1093 I-06：规划态开关——进入/退出规划各走一次 `session:plan-set` */
  onTogglePlan?: () => void
  /** 1089 Q-06/Q-07：本轮是否用 LLM 整理提示词（全局本机偏好，由 WorkspaceView 读写；1114 D-01 前写作「极简态」） */
  organizePrompt: boolean
  onOrganizePromptChange: (enabled: boolean) => void
  /** 1088/1094：以座位落位的智能体发起运行；`source` 供视图按 Q-08 记账 */
  onRunAgent: (input: {
    presetId: string
    text: string
    source: AgentSeatSource
    /** 1133：本轮随消息附带的文档附件（已按编码感知解码的纯文本） */
    documents?: { name: string; text: string }[]
  }) => void
  /** 1101a I-05：本轮是否处于直通态（「引用」回填后布防）——直通态不套自由提示词、不抢进智能体分支 */
  passThroughArmed?: boolean
  /** 1080：确认/取消文字指令可跳过编辑模式的参考图前置校验 */
  isDraftCommand?: (text: string) => boolean
  /** 1093 I-05：`/plan` 与 `/plan off` 由视图落到规划态写通道；提供即接管这两个整句命令 */
  onPlanCommand?: (command: 'enter' | 'exit') => void
  onCancel: () => void
  onOpenFolder: () => void
  onRefreshBranch: () => void
  onOpenModelSettings: () => void
}

const MODEL_UNSET_VALUE = '__sf_model_unset__'
const MODEL_SETTINGS_VALUE = '__sf_model_settings__'
/** 1127（1119 D-05）：预算估算只在输入停顿后请求，避免每个按键都打一次 IPC。 */
const BUDGET_ESTIMATE_DEBOUNCE_MS = 200

/** 1108 I-05：张数步进的作用域——上限沿用抽屉里的硬夹，下限固定 1（0 张没有出图语义）。 */
const MIN_COMPOSER_COUNT = 1
const MAX_COMPOSER_COUNT = 4

/** 1093 I-05：规划命令只认整句（前后空白允许），不做前缀/模糊匹配。 */
function planCommandOf(text: string): 'enter' | 'exit' | null {
  const command = text.trim()
  if (command === '/plan') return 'enter'
  if (command === '/plan off') return 'exit'
  return null
}

/**
 * 1107 第二批 WP-UI：座位菜单说明行的承载节点——两行截断 + 悬停 `title` 全文。
 * `SoSelect` 的说明节点由包侧渲染、不给它挂 `title`，所以全文挂在自有的内层 span 上；
 * 浮层 Portal 到 body，截断样式因此落 `desktop.css` 的 `.composer-seat-desc`（不能挂 `.ws-page` 作用域）。
 */
function seatOptionDesc(text: string): ReactNode {
  return (
    <span className="composer-seat-desc" title={text}>
      {text}
    </span>
  )
}

interface AttachedReferenceImage {
  file: File
  url: string
}

/** 1133：已解码的文档附件；`text` 不进 textarea，只在发送时随运行提交给智能体 */
interface AttachedDocument {
  id: string
  name: string
  text: string
  encoding: DecodedTextEncoding
}

export const WorkspaceComposer = forwardRef<WorkspaceComposerHandle, WorkspaceComposerProps>(
  function WorkspaceComposer(
    {
      value,
      mode,
      running,
      runProgress,
      runStep,
      runSteps,
      runCount,
      runStage,
      runArchive,
      invocation,
      environment,
      contextUsage,
      onChange,
      onSubmit,
      activeAgentId,
      seatSource,
      seatLocked,
      onSeatPick,
      onDocumentImport,
      planPhase,
      planBusy,
      onTogglePlan,
      organizePrompt,
      onOrganizePromptChange,
      onRunAgent,
      isDraftCommand,
      onPlanCommand,
      onCancel,
      onOpenFolder,
      onRefreshBranch,
      onOpenModelSettings,
      authTierSessionId,
      passThroughArmed = false,
    },
    ref,
  ) {
    const { t } = useI18n()
    const skillSettings = useSkillSettings()
    const customSkills = useCustomSkills()
    useComfyEndpoint()
    const modeConfig = useMemo(
      () => workspaceModes.find((item) => item.id === mode) ?? workspaceModes[0]!,
      [mode],
    )
    const customSkill: CustomSkillRecord | null = useMemo(
      () =>
        isBuiltinSkillId(mode)
          ? null
          : customSkills.find((item) => item.skillId === mode) ?? null,
      [customSkills, mode],
    )
    const [count, setCount] = useState(modeConfig.defaultCount)
    const [attachFiles, setAttachFiles] = useState<AttachedReferenceImage[]>([])
    const [attachDocs, setAttachDocs] = useState<AttachedDocument[]>([])
    const isCustom = Boolean(customSkill)
    const isEdit = mode === 'edit'
    const isArchive = mode === 'archive'
    const [shake, setShake] = useState(false)
    const [composing, setComposing] = useState(false)
    const [budgetHint, setBudgetHint] = useState<{ key: string; estimate: LongTaskBudgetEstimate | null } | null>(null)
    // 1094：「+」菜单（附件 / 指令 / 归属指针）与座位下拉；1097 L1-3：档位菜单与它互斥开合
    const [addOpen, setAddOpen] = useState(false)
    const tier = useAuthTierMenu(authTierSessionId ?? null)
    const agentCatalog = useAgentCatalog()
    const agentCatalogStatus = useAgentCatalogStatus()
    const agentSettings = useAgentSettings()
    const promptPresets = usePromptPresets()
    const catalogReady = agentCatalogStatus === 'ready'
    /**
     * 座位名单取 `selectableAgentEntries`（启用且 `available`），与设置页默认座位、视图侧默认链同源：
     * 1114 Q-01 放开到目录内全部预设，停用与不可用两行仍不列。
     */
    const seatAgents = useMemo(
      () =>
        selectableAgentEntries(agentCatalog, agentSettings).map((agent) => ({
          presetId: agent.presetId,
          name: agent.name,
          description: agent.description ?? agent.unavailableReason ?? '',
        })),
      [agentCatalog, agentSettings],
    )
    /** 可落座名单＝下拉行集，也是「没配默认预设」时兜底取首枚的取值域 */
    const seatIds = useMemo(() => seatAgents.map((agent) => agent.presetId), [seatAgents])
    /** presetId → 名称：锁定标签与名单外只读项都从这份表取名（停用/退役只要目录在场就有名字） */
    const seatNames = useMemo(() => {
      const map = new Map<string, string>()
      for (const item of seatAgents) map.set(item.presetId, item.name)
      for (const item of agentCatalog) if (!map.has(item.presetId)) map.set(item.presetId, item.name)
      return map
    }, [agentCatalog, seatAgents])
    /**
     * 座位视图模型由纯函数折算（来源 × 存值 × 是否锁定 × 目录是否到货）；
     * 未落座的新轮次兜到名单首枚，提交链路的分叉只认这里的 `runsAgent`。
     */
    const seat = useMemo(
      () =>
        resolveAgentSeat({
          source: seatSource,
          presetId: activeAgentId,
          locked: seatLocked,
          catalogReady,
          selectableIds: seatIds,
        }),
      [activeAgentId, catalogReady, seatIds, seatLocked, seatSource],
    )
    /** 座位落位的 preset 描述符；目录未加载完则为空，本轮按直调链走（不硬塞默认） */
    const activeAgent = useMemo(
      () => (seat.presetId ? agentCatalog.find((item) => item.presetId === seat.presetId) ?? null : null),
      [agentCatalog, seat.presetId],
    )
    /**
     * 本轮是否走智能体链路。挂着参考图的那一轮改走直调编辑链（图生图／张数／整理都在直调侧），
     * 座位仍读得出归属，只是本帧不发 `agents:run`。
     * false = 直调基础工具并必过确认草稿。
     */
    const runsAgent = seat.runsAgent && Boolean(activeAgent) && attachFiles.length === 0
    /** 1089：本框本轮不归属智能体时走直调基础工具（I-06 起不再有独立的「极简形态」） */
    const direct = !runsAgent
    /**
     * 本轮出图链：挂着参考图就是参考图编辑轮。工具位下拉退场后（行为修正批，用户 2026-12-16 拍板），
     * 这一次取值由**附件**给出，不再由座位或下拉给出；座位只回答「本帧发往哪枚预设」。
     */
    const roundEdit = attachFiles.length > 0 && !isCustom && !isArchive
    /** 能吃图的轮次：编辑链、带图入参的自定义技能，以及「座位已落预设」的智能体轮（挂图即转编辑链） */
    const supportsReference =
      isEdit || roundEdit || Boolean(customSkill?.analysis.imageInputId) || seat.runsAgent
    const maxReferenceCount =
      isEdit || roundEdit || seat.runsAgent ? MAX_EDIT_REFERENCE_IMAGES : supportsReference ? 1 : 0
    /**
     * 1114 D-01：会话态注册表随形态轴退场，「+」菜单的导入项自此是本组件自有的一条动作项
     * （动作轴：一个 id 一枚文件选择器），不再有「导入即落某形态」的映射。
     */
    const importRows = [{ id: 'chapter', labelKey: 'composer.addMenu.chapter', hintKey: 'composer.addMenu.chapterHint', icon: 'i-file' }]
    // 1089：命中预设的提示在两种归属下都会真正参与出图（智能体注入 / 直调合并），故都要可见
    const presetResolution = useMemo(
      () => resolvePromptPresets(value, promptPresets),
      [promptPresets, value],
    )
    const agentPresetHits = presetResolution.matched
    /** I-06：规划态开关只表达「当前是否有计划事件」，label/动作由相位决定 */
    const planKnown = planPhase != null
    const planToggleActive = planPhase === 'planning' || planPhase === 'review'

    /**
     * 1127（1119 D-05）：预算估算只服务即将走 `agents:run` 的这一轮；无座位/挂参考图转直调时不请求。
     * 以 `presetId + 输入` 作请求键，旧请求清理后不可回写，避免切换预设或连续输入时旧结果覆盖新结果。
     */
    const budgetPresetId = runsAgent && activeAgent ? activeAgent.presetId : null
    // 1133：文档附件正文参与预算估算，签名（名字＋字数）进请求键让附件增删也重算一次。
    const documentsKey = attachDocs.map((doc) => `${doc.name}${doc.text.length}`).join('\u0001')
    const budgetKey = budgetPresetId ? `${budgetPresetId}\u0000${value}\u0000${documentsKey}` : null
    useEffect(() => {
      if (!budgetKey || !budgetPresetId) {
        setBudgetHint(null)
        return
      }
      let alive = true
      const timer = window.setTimeout(() => {
        const documents = attachDocsRef.current.map(({ name, text }) => ({ name, text }))
        void estimateAgentBudget(budgetPresetId, {
          instruction: value,
          ...(documents.length > 0 ? { documents } : {}),
        })
          .then((estimate) => {
            if (!alive) return
            if (estimate === null) setBudgetHint(null)
            else setBudgetHint({ key: budgetKey, estimate })
          })
          .catch(() => {
            if (alive) setBudgetHint(null)
          })
      }, BUDGET_ESTIMATE_DEBOUNCE_MS)
      return () => {
        alive = false
        window.clearTimeout(timer)
      }
      // documentsKey 是文档附件的签名，随 budgetKey 一并触发重算；正文从 ref 现读避免把整篇带进依赖。
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [budgetKey, budgetPresetId, value])

    // 目录就绪后，会话记忆恢复出的智能体可能早于目录加载：补一次拉取，避免芯片显示为空
    useEffect(() => {
      if (agentCatalogStatus !== 'ready') return
      if (!activeAgentId || agentCatalog.some((item) => item.presetId === activeAgentId)) return
      void (async () => {
        try {
          await loadAgentCatalog()
          const userId = currentUserId()
          if (userId) {
            await loadAgentSettings(userId)
            loadPromptPresets(userId)
          }
        } catch {
          /* 无桥/未登录：保留选中态，提交时由工作台校验 */
        }
      })()
    }, [activeAgentId, agentCatalog, agentCatalogStatus])

    // 座位常驻：目录在 idle（初挂载与账号切换复位后）自动水合一次；loading／ready／error 不重复发起，
    // error 保持禁用并等待显式重新水合。无桥时 loadAgentCatalog 直接落 []+ready。
    useEffect(() => {
      if (agentCatalogStatus !== 'idle') return
      void (async () => {
        try {
          await loadAgentCatalog()
          const userId = currentUserId()
          if (userId) await loadAgentSettings(userId)
        } catch {
          /* 无桥/未登录/切号竞态：失败落 error，座位名单退化为空并等待显式重新水合 */
        }
      })()
    }, [agentCatalogStatus])

    /**
     * 座位下拉的取值域：**只有可落座的预设**（行为修正批，用户 2026-12-16 拍板——
     * 「自动（按需求）」与「直接生成」两枚哨兵行整体退场）。行数由 `seatAgents` 复算，
     * 组件不点名条数——加一枚预设 = 这里自动多一行。三处硬约束：
     * - `SoSelect` 对不在 options 内的值会直显原始值（`renderValue` 失效），所以受控值
     *   必须恒为表内项——`resolveAgentSeat` 的 `value` 即按此约束给出，无座位时传 `null`
     *   走 `placeholder` 分支（哨兵已删，不再用字符串冒充「没有座位」）；
     * - preset 行**不显图标**（15 条 preset 的 `descriptor.icon` 恒未赋值；1107 增员后复算：`grep -rn "icon" packages/harness-agent/src/` 零命中），整张菜单零新增 sprite；
     * - 每行都是「档名 + 说明」两行结构，说明取 `descriptor.description` 现文
     *   （1107 第二批 WP-UI = 方案 A：说明由身份记录单源给出，界面不再写「手动」）——
     *   `unavailableReason` 在协议描述符里有键无生产者（15 员 `description` 实测全非空），
     *   上面那枚 `??` 只是跨包预留；三语长度不齐 ⇒ 两行截断 + 悬停全文。
     */
    const seatSelectOptions: SoSelectOption[] = useMemo(() => {
      const options: SoSelectOption[] = seatAgents.map((agent) => ({
        value: agent.presetId,
        label: <b>{agent.name}</b>,
        // 方案 A：说明＝该 preset 的描述符现文；描述符没给这句话时该行只有档名一行，不编界面侧兜底文案。
        description: agent.description ? seatOptionDesc(agent.description) : undefined,
      }))
      // 锁定/复原出的 preset 可能不在可落座名单里（切号、停用、退役），补一枚只读项让受控值始终有归属
      const stale = seat.value
      if (stale && !seatIds.includes(stale)) {
        options.unshift({
          value: stale,
          label: <b>{seatNames.get(stale) ?? stale}</b>,
          // 目录里查得到描述符仍取现文；只有目录也没有（退役／跨账号）才落「手动指定该智能体」那句
          description: seatOptionDesc(
            agentCatalog.find((item) => item.presetId === stale)?.description ??
              t('composer.agentSeat.pickManual'),
          ),
        })
      }
      return options
    }, [agentCatalog, seat.value, seatAgents, seatIds, seatNames, t])

    /** 座位触发器与锁定标签的显示值：已落座取预设名，未落座取占位文案（目录未到／名单为空） */
    const seatLabel = seat.presetId
      ? seatNames.get(seat.presetId) ?? seat.presetId
      : t(seat.state === 'loading' ? 'composer.agentSeat.catalogLoading' : 'composer.agentSeat.none')
    const seatIcon = seat.locked ? 'i-lock' : seat.presetId ? 'i-sparkles' : 'i-info'
    /** 帧 9：可访问名恒为「智能体座位 · 当前值」——来源徽章两枚随关键词腿退场，窄屏不再挤掉档名 */
    const seatAriaLabel = `${t('composer.agentSeat.label')} · ${seatLabel}`
    const seatTitle = seatLabel
    /** 规划命令是本地命令，不依赖智能体目录；除此之外目录未就绪不得发送 */
    const planCommandPending = Boolean(planCommandOf(value) && onPlanCommand)

    /** 越界值（含锁定态的误触发）一律不认领；只接受可落座名单内的 presetId */
    function onSeatSelect(next: SoSelectValue) {
      if (seatLocked) return
      const picked = String(next)
      if (seatIds.includes(picked)) onSeatPick(picked)
    }

    /**
     * 1094 Q-03：`/` 面板退场后归属只有座位一个入口。包侧 `SoSelect` 另有受控展开
     * （`open` / `onOpenChange`），但本组件不为「指定智能体」新增一份面板状态位——
     * 座位下拉的展开仍由组件内部持有，故这里继续聚焦并触发座位自身，
     * 键盘后续走 `SoSelect` 既有契约（触发器即 `role="combobox"` 且带 `aria-expanded`）。
     */
    function openAgentSeat() {
      const trigger = seatShellRef.current?.querySelector<HTMLButtonElement>('[role="combobox"]')
      if (!trigger) return
      trigger.focus()
      if (trigger.getAttribute('aria-expanded') !== 'true') trigger.click()
    }

    /** 「+」菜单项统一出口：先收菜单再执行动作（含聚焦座位） */
    function addAction(action: () => void) {
      setAddOpen(false)
      action()
    }

    const addBtnRef = useRef<HTMLButtonElement | null>(null)
    const chapterInput = useRef<HTMLInputElement | null>(null)

    // 「+」菜单的点外与 Esc 关闭：菜单渲染在 composer 盒内，容器判定用 composer 盒本身
    useEffect(() => {
      if (!addOpen) return
      function onPointerDown(event: MouseEvent) {
        if (!composerBox.current?.contains(event.target as Node | null)) setAddOpen(false)
      }
      function onKeyDown(event: globalThis.KeyboardEvent) {
        if (event.key !== 'Escape') return
        setAddOpen(false)
        // 焦点从菜单项/输入框回到「+」，不让 Esc 把光标丢到 body 上
        addBtnRef.current?.focus()
      }
      document.addEventListener('mousedown', onPointerDown)
      document.addEventListener('keydown', onKeyDown)
      return () => {
        document.removeEventListener('mousedown', onPointerDown)
        document.removeEventListener('keydown', onKeyDown)
      }
    }, [addOpen])

    /**
     * 导入动作 → 隐藏 input。这里的分支属**动作轴**（一个 id 一枚文件选择器）；
     * 1114 D-01 形态轴退场后，导入只负责把正文并进输入框，不再落任何会话态。
     */
    function pickImport(id: string) {
      if (id === 'chapter') chapterInput.current?.click()
    }

    /**
     * 1133：导入的文本文件不再灌进输入框，而是按编码感知（BOM → 严格 UTF-8 → 严格 GB18030）
     * 解码成文档附件，在附件区像图片一样显示文件卡；正文只在发送时随 `agents:run` 的
     * `documents` 提交给智能体，用户输入框只保留用户自己写下的关键指令。
     */
    async function onChapterFile(event: ChangeEvent<HTMLInputElement>) {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      if (attachDocsRef.current.length >= MAX_ATTACHED_DOCUMENTS) {
        showToast(t('composer.toasts.maxDocuments', { max: MAX_ATTACHED_DOCUMENTS }))
        return
      }
      try {
        const decoded = decodeDocumentBytes(await file.arrayBuffer())
        if (!decoded) {
          showToast(t('toasts.filePickFailed'))
          return
        }
        const trimmedName = file.name.trim().slice(0, MAX_ATTACHED_DOCUMENT_NAME_CHARS)
        const name = trimmedName || `DOCUMENT ${attachDocsRef.current.length + 1}`
        const text = decoded.text.length > MAX_ATTACHED_DOCUMENT_CHARS
          ? decoded.text.slice(0, MAX_ATTACHED_DOCUMENT_CHARS)
          : decoded.text
        const doc: AttachedDocument = {
          id: `doc-${++docSeq.current}`,
          name,
          text,
          encoding: decoded.encoding,
        }
        commitDocs([...attachDocsRef.current, doc])
        onDocumentImport?.()
        showToast(t('composer.addMenu.chapterDone', { name: file.name }))
      } catch {
        showToast(t('toasts.filePickFailed'))
      }
    }

    const textarea = useRef<HTMLTextAreaElement | null>(null)
    const composerBox = useRef<HTMLDivElement | null>(null)
    const seatShellRef = useRef<HTMLSpanElement | null>(null)
    const shakeTimer = useRef(0)
    const attachFilesRef = useRef<AttachedReferenceImage[]>([])
    const attachDocsRef = useRef<AttachedDocument[]>([])
    const docSeq = useRef(0)

    /**
     * 1076b：这枚控件从「只读展示当前生效模型」改成「读可选池 + 写本会话选择」。
     * 可选池＝设置里处于开启状态的连接，**条数与顺序都与列表一致**（用户原话第 2、3 条）；
     * 没显式选过的会话仍是「当前模型」那一档＝走全局默认链。文案一律复用 `composer.model.*` 现有键。
     * 这一处不做 `useMemo`：清单上限 20 行，缓存反而把「同一数组引用被就地改」的更新吞掉。
     *
     * 1111 收口批：会话还没 mint（「新会话」草稿态）时同样列出可选池——旧写法把整段闸在
     * `sessionScopeId` 之后，用户在刚打开的输入框前看不到任何自己添加过的连接。草稿态的选择落
     * `services/models.ts` 的草稿层，随第一条消息转成那枚会话的会话选择（与 1113 草稿档同形）。
     */
    const models = useModels()
    const draftModel = useDraftModel()
    const sessionScopeId = authTierSessionId ?? ''
    const modelPool = models.state.connections.filter((item) => item.enabled !== false)
    const sessionModelId = sessionScopeId
      ? models.state.sessionModels?.[sessionScopeId] ?? ''
      : draftModel.id ?? ''
    const pickedModel = modelPool.find((item) => item.id === sessionModelId) ?? null
    const effectiveModel = models.state.effective.model ?? ''
    const configuredModelName = pickedModel
      ? modelConnectionLabel(pickedModel.name, pickedModel.model)
      : modelDisplayName(effectiveModel)
    const configuredBrand = pickedModel
      ? matchModelBrand(pickedModel.model, pickedModel.baseUrl)
      : matchModelBrand(effectiveModel)
    useEffect(() => {
      void ensureModelsLoaded()
    }, [])
    // 首档「当前模型」的两读法：有会话标识时报全局默认链的生效连接名；草稿态没有可写入的目标，
    // 副行改说「随第一条消息带走」，避免留下一个按下去看不出后果的选择。
    // 1076b 必修3：「未配置模型」只能说真话的那一件事——`effective.source === 'none'`
    // （既没有启用的连接，也没有统一配置兜底）。空池但走 config 兜底时全局默认链确实在用配置里
    // 那个模型（芯片已经显示它），下拉首档却写「未配置」，两处互相打脸；停用行的会话选择被
    // 解析面静默回落也属于这一类（D-3：判据是 (会话, 连接) 这一对，不成对就按默认链走）。
    const noModelConfigured = models.state.effective.source === 'none'
    const modelSelectOptions: SoSelectOption[] = [
      ...(modelPool.length
        ? [
            {
              value: MODEL_UNSET_VALUE,
              label: t('composer.model.active'),
              description: sessionScopeId
                ? models.state.effective.source === 'user'
                  ? modelConnectionLabel(
                      models.state.effective.connectionName,
                      models.state.effective.model,
                    ) || t('composer.model.active')
                  : t('composer.model.active')
                : t('composer.model.draftHint'),
            },
            ...modelPool.map((item) => ({
              value: item.id,
              label: (
                <span className="model-option-label">
                  <ModelBrandIcon brand={matchModelBrand(item.model, item.baseUrl)} />
                  <span>{modelConnectionLabel(item.name, item.model)}</span>
                </span>
              ),
              description: item.model,
            })),
          ]
        : [
            {
              // 空池＝没有可选的行，不等于没有模型：有兜底时首档报出实际在用的那个名字
              value: MODEL_UNSET_VALUE,
              label: noModelConfigured
                ? t('composer.model.unset')
                : configuredModelName || t('composer.model.active'),
              description: noModelConfigured
                ? t('composer.model.unsetHint')
                : t('composer.model.active'),
            },
          ]),
      {
        value: MODEL_SETTINGS_VALUE,
        label: t('composer.model.settings'),
        description: t('composer.model.settingsHint'),
      },
    ]

    async function onModelSelect(next: SoSelectValue) {
      if (typeof next !== 'string') return
      if (next === MODEL_SETTINGS_VALUE) {
        onOpenModelSettings()
        return
      }
      const id = next === MODEL_UNSET_VALUE ? null : next
      if (!sessionScopeId) {
        // 草稿态：宿主侧还没有可归属的会话，只写内存这一枚，发送时由 `ensureActiveSession()` 转交
        writeDraftModel(id)
        return
      }
      try {
        await selectSessionModel(sessionScopeId, id)
      } catch (error) {
        // 写入被宿主拒绝（挑的行在别处被停用/删除）：显宿主原话并重读，选择器落回真实池，不留一个假选中值
        showToast(error instanceof Error && error.message ? error.message : t('composer.model.unset'))
        void ensureModelsLoaded(true)
      }
    }

    /**
     * 单段内置技能（文生图、参考图编辑）在设置页维护分辨率、采样器、调度器与降噪；
     * 输入区没有这些控件，所以每次生成都按已存设置透传，步数/CFG/种子仍由高级面板覆盖。
     */
    const skillConfig: SkillGenerationConfig | undefined = useMemo(() => {
      if (isCustom || isArchive) return undefined
      const config = skillSettings[mode]?.generation
      if (!config) return undefined
      const payload: SkillGenerationConfig = {}
      if (config.width != null && config.height != null) {
        payload.width = config.width
        payload.height = config.height
      }
      if (config.sampler) payload.sampler = config.sampler
      if (config.scheduler) payload.scheduler = config.scheduler
      if (config.denoise != null) payload.denoise = config.denoise
      return Object.keys(payload).length ? payload : undefined
    }, [isArchive, isCustom, mode, skillSettings])

    // 1108 I-05：高级抽屉退场后比例不再有手填入口——取本轮模式的缺省比例，
    // 实际出图尺寸由「模型指令 → 消息指令规则表 → 会话缺省」这条链决定（见 `resolveSizePlan`）。
    const ratio: RatioOption = ratioOptionOf(modeConfig.defaultRatio)
    /**
     * 1095 D-04 的占位符取向在 1114 D-01 后只剩一条：归属已定（座位落了一枚预设）时读预设
     * `inputHints.instructionPlaceholder`，缺省回落 `agents.input.instructionPlaceholder`。
     * 行为修正批起座位恒为一枚明确预设，剩下「还没归属」的两轮是目录未到货与可落座名单为空——
     * 这两轮也走同一句，而不是落回 `skills.<mode>.placeholder`（归档、自定义技能不接管）。
     */
    const pendingDispatch = !activeAgent && !isArchive
    const placeholder = (activeAgent && runsAgent) || pendingDispatch
      ? activeAgent?.inputHints?.instructionPlaceholder?.trim() || t('agents.input.instructionPlaceholder')
      : customSkill
        ? t('composer.customPlaceholder', { name: customSkill.name })
        : t(`skills.${mode}.placeholder`)
    const progressStyle: CSSProperties = {
      width: `${Math.min(100, Math.max(0, runProgress))}%`,
    }
    const runStepLabel = runSteps > 0 ? `${String(runStep).padStart(2, '0')} / ${runSteps}` : '—'
    const runQueueLabel = `${runCount} / ${runCount}`
    const runStageLabel = `${runStage} / ${runCount}`
    const usageTone =
      contextUsage.percent >= 90 ? ' is-danger' : contextUsage.percent >= 65 ? ' is-warn' : ''
    const usageFill = contextUsage.usedTokens > 0 ? Math.max(6, contextUsage.percent) : 0
    const usageTitle = t(
      contextUsage.estimated
        ? 'composer.context.usageTitleEstimated'
        : 'composer.context.usageTitle',
      {
        percent: contextUsage.percent,
        used: contextUsage.usedTokens,
        window: contextUsage.windowTokens,
        model: modelDisplayName(contextUsage.model) || t('composer.model.unsetShort'),
      },
    )
    const activeBudget = budgetKey && budgetHint?.key === budgetKey ? budgetHint.estimate : null
    let budgetState: 'estimate' | 'over' | 'limit' | null = null
    let budgetLine = ''
    let budgetProblem = ''
    if (activeBudget) {
      const capParams = {
        turns: activeBudget.maxTurns,
        unitChars: activeBudget.unitChars,
        limit: activeBudget.budgetLimitChars,
      }
      if (
        activeBudget.degraded !== null
        || activeBudget.estimatedTotalChars === null
        || activeBudget.estimatedUnits === null
      ) {
        budgetState = 'limit'
        budgetLine = t('workspace.longTask.budget.limit', capParams)
      } else {
        budgetLine = t('workspace.longTask.budget.estimate', {
          chars: activeBudget.estimatedTotalChars,
          units: activeBudget.estimatedUnits,
          ...capParams,
        })
        budgetProblem = activeBudget.problem ?? ''
        budgetState = budgetProblem ? 'over' : 'estimate'
      }
    }

    function autoGrow() {
      const area = textarea.current
      if (!area) return
      area.style.height = 'auto'
      area.style.height = `${Math.min(area.scrollHeight, 164)}px`
    }

    function commitAttachments(next: AttachedReferenceImage[]) {
      attachFilesRef.current = next
      setAttachFiles(next)
    }

    function commitDocs(next: AttachedDocument[]) {
      attachDocsRef.current = next
      setAttachDocs(next)
    }

    function clearDocs() {
      commitDocs([])
    }

    function clearAttach() {
      for (const item of attachFilesRef.current) URL.revokeObjectURL(item.url)
      commitAttachments([])
      clearDocs()
    }

    function removeAttach(index: number) {
      const current = attachFilesRef.current
      const removed = current[index]
      if (removed) URL.revokeObjectURL(removed.url)
      commitAttachments(current.filter((_, itemIndex) => itemIndex !== index))
    }

    function removeDoc(index: number) {
      commitDocs(attachDocsRef.current.filter((_, itemIndex) => itemIndex !== index))
    }

    useEffect(() => {
      const config = workspaceModes.find((item) => item.id === mode) ?? workspaceModes[0]!
      setCount(config.defaultCount)
      if (!(mode === 'edit' || Boolean(customSkill?.analysis.imageInputId))) clearAttach()
      else if (mode !== 'edit' && attachFilesRef.current.length > 1) clearAttach()
      // 1133：切换生成模式不沿用上一模式的文档附件，避免误发到不相关的轮次。
      clearDocs()
      requestAnimationFrame(autoGrow)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode])

    useEffect(() => {
      requestAnimationFrame(autoGrow)
    }, [value])

    useEffect(() => {
      return () => {
        window.clearTimeout(shakeTimer.current)
        for (const item of attachFilesRef.current) URL.revokeObjectURL(item.url)
      }
    }, [])

    useImperativeHandle(ref, () => ({
      focusInput() {
        requestAnimationFrame(() => textarea.current?.focus())
      },
      clearAfterSend: clearAttach,
      setPromptText(text: string) {
        onChange(String(text ?? ''))
        requestAnimationFrame(() => textarea.current?.focus())
      },
      openAgentSeat,
    }))

    function insertPrompt(text: string): void {
      const insert = String(text ?? '')
      if (!insert) return
      const area = textarea.current
      const start = area?.selectionStart ?? value.length
      const end = area?.selectionEnd ?? start
      const next = `${value.slice(0, start)}${insert}${value.slice(end)}`
      onChange(next)
      requestAnimationFrame(() => {
        const target = textarea.current
        if (!target) return
        target.focus()
        const caret = start + insert.length
        target.setSelectionRange(caret, caret)
      })
    }

    function changeCount(delta: number) {
      setCount((current) => Math.min(MAX_COMPOSER_COUNT, Math.max(MIN_COMPOSER_COUNT, current + delta)))
    }

    function applyFiles(files: File[]) {
      if (!supportsReference || maxReferenceCount === 0 || !files.length) return
      const current = attachFilesRef.current
      if (current.length >= maxReferenceCount) {
        showToast(t('composer.toasts.maxReferences', { max: maxReferenceCount }))
        return
      }
      const accepted = files.filter((file) => ['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
      if (accepted.length !== files.length) {
        showToast(t('composer.toasts.unsupportedType'))
      }
      const remaining = maxReferenceCount - current.length
      const selected = accepted.slice(0, remaining)
      if (accepted.length > remaining) {
        showToast(t('composer.toasts.maxReferences', { max: maxReferenceCount }))
      }
      if (!selected.length) return
      const next = selected.map((file) => ({ file, url: URL.createObjectURL(file) }))
      commitAttachments([...current, ...next])
      showToast(t('composer.toasts.attached'))
    }

    async function openFilePicker() {
      if (!supportsReference || maxReferenceCount === 0) return
      if (attachFilesRef.current.length >= maxReferenceCount) {
        showToast(t('composer.toasts.maxReferences', { max: maxReferenceCount }))
        return
      }
      try {
        const files = await pickImageFiles(maxReferenceCount > 1)
        applyFiles(files)
      } catch (error) {
        showToast(error instanceof Error ? error.message : t('toasts.filePickFailed'))
      }
    }

    function onDrop(event: DragEvent<HTMLDivElement>) {
      applyFiles(Array.from(event.dataTransfer?.files ?? []))
    }

    function shakeComposer() {
      setShake(true)
      window.clearTimeout(shakeTimer.current)
      shakeTimer.current = window.setTimeout(() => setShake(false), 420)
    }

    function submit() {
      // 1101a I-05：草稿确认/取消整句先判——草稿卡在场时「确认」「取消」不得被智能体分支抢成新运行，
      // 直通态也不得借「确认」绕过直通路由。
      const draftCommand = isDraftCommand?.(value.trim()) ?? false
      // 1093 I-05：规划命令先于智能体归属、生成中门禁、空值与参考图校验。
      const planCommand = planCommandOf(value)
      if (planCommand && onPlanCommand) {
        onPlanCommand(planCommand)
        return
      }
      // 1102 水合硬门禁：目录未就绪时座位落不出来，走直调也会绕过用户本意（那轮本可能属于某个智能体），
      // 因此整条提交停在这里；按钮同步禁用，Enter 也走同一个 `submit`，不存在旁路。
      if (!catalogReady) return
      // 1101a I-05：单处组装请求负载，智能体分支与直调分支共用（避免两处字段漂移）。
      // 1108 I-05／I-06：抽屉退场后本轮不再带出手填的 seed/steps/cfg 与分段覆盖，
      // 这些参数回到「技能设置 → 技能缺省」的既有回落链（`prepareBuiltin`）。
      const buildRequest = (promptText: string, negativeText: string): GenerationRequest => ({
        mode: roundEdit ? 'edit' : mode,
        prompt: promptText,
        count: isCustom || isArchive ? 1 : count,
        ratio,
        negative: negativeText,
        seed: '',
        steps: '',
        cfg: '',
        reference: !isEdit && !roundEdit && supportsReference ? attachFiles[0]?.file : undefined,
        references: isEdit || roundEdit ? attachFiles.map((item) => item.file) : undefined,
        invocation,
        endpoint: comfyEndpointValue(),
        skillConfig,
      })
      // 1094：只有座位判定为「走智能体」的态才发起运行（命中 / 手动指定）；
      // 未命中与同分待定都落回 onSubmit(GenerationRequest)——Q-06 的「不猜」即落在这里。
      // 1095 B1 复核：本分支排在 `running` 门禁之前是有意为之——`running` 只跟踪直调出图（`runsRef`），
      // 一条在途的铸造任务并不构成会话归属锁定，此时发智能体指令仍是合法入口；把顺序调过来会掐断它。
      // 窗口内的重复 Enter 由视图侧 `startAgentFromComposer` 的在途守卫拦下，不在这里判。
      // 1101a I-05：草稿整句指令与直通态都不进智能体分支——前者交给草稿卡分流，后者走直通发送。
      if (runsAgent && activeAgent && !draftCommand && !passThroughArmed) {
        const agentText = value.trim()
        const documents = attachDocsRef.current.map(({ name, text }) => ({ name, text }))
        // 1106 AUTH-2：描述符 `payloadRequired === true` 并入既有空值判据；1133：带文档附件时允许只发文档。
        if ((!agentText && documents.length === 0) || (activeAgent.payloadRequired === true && !agentText && documents.length === 0)) {
          shakeComposer()
          // 1114 D-01：无形态可取，空值提示恒用指令位文案（预设覆盖随轴退场）
          showToast(t('agents.error.needInstruction'))
          textarea.current?.focus()
          return
        }
        onRunAgent({
          presetId: activeAgent.presetId,
          // 1101a I-05：智能体分支原始原文不套 composeFreePrompt；反向也不套预设合并
          text: agentText,
          // Q-08：来源随本轮记账（徽章面已随两腿退场，本值只剩会话记忆行读得出）
          source: seat.source,
          ...(documents.length > 0 ? { documents } : {}),
        })
        return
      }
      if (running) {
        showToast(t('composer.toasts.running'))
        return
      }
      const text = value.trim()
      if (!text) {
        shakeComposer()
        showToast(t('composer.toasts.emptyPrompt'))
        textarea.current?.focus()
        return
      }
      if (isEdit && attachFiles.length === 0 && !draftCommand) {
        shakeComposer()
        showToast(t('composer.toasts.needReference'))
        void openFilePicker()
        return
      }

      // 1089 Q-06：直调（无智能体）把命中的现成预设（1079）并进正/负向串——草稿卡展示什么就发什么。
      // 确认/取消这类文字指令、直通态都按原文走，不把预设串拼进去。
      const prompt = direct && !draftCommand && !passThroughArmed ? composeFreePrompt(text, presetResolution.prompt) : text
      // 1108 I-06：手填反向退场，本轮反向只可能来自命中的提示词预设（预设的负向字段继续消费）。
      const negativeText =
        direct && !draftCommand && !passThroughArmed
          ? composeFreeNegative('', presetResolution.negativePrompt)
          : ''

      onSubmit(buildRequest(prompt, negativeText))
    }

    /**
     * 1094 Q-03：`/` 面板退场后本框只剩两条键盘语义——规划命令与提交。
     * 座位是 `SoSelect`（自带 ↑↓/Enter/Esc 契约），「+」菜单的 Esc 由容器监听兜下，
     * 都不需要从 textarea 里截。
     */
    function onTextareaKeydown(event: KeyboardEvent<HTMLTextAreaElement>) {
      // 1093 I-05：规划命令的 Enter 先于其它分支（`/` 面板已退场，无需再让位）。
      if (
        event.key === 'Enter'
        && !event.shiftKey
        && !composing
        && onPlanCommand
        && planCommandOf(value)
      ) {
        event.preventDefault()
        submit()
        return
      }
      if (event.key === 'Enter' && !event.shiftKey && !composing) {
        event.preventDefault()
        submit()
      }
    }

    return (
      <div className="composer-wrap">
        {/* 输入框上方居中：智能体座位（会话开始即转只读标签，1090 AC-40）+ 目录水合可见态（1114 D-01 起形态芯片随形态轴退场） */}
        <div className="composer-hero">
          <div className="composer-hero-end">
            {seatLocked ? (
              <span
                className="composer-seat-label"
                data-testid="agent-seat-locked"
                title={seatTitle}
              >
                <svg className="icon" aria-hidden="true">
                  <use href="#i-lock" />
                </svg>
                <b>{seatLabel}</b>
              </span>
            ) : (
              <span ref={seatShellRef} className="composer-agent-seat" data-testid="agent-seat" title={seatTitle}>
                <SoSelect
                  className={`composer-seat-select${seat.presetId ? '' : ' is-soft'}`}
                  classNames={{ menu: 'composer-seat-menu' }}
                  size="small"
                  value={seat.value}
                  placeholder={seatLabel}
                  options={seatSelectOptions}
                  onValueChange={onSeatSelect}
                  disabled={!catalogReady}
                  aria-label={seatAriaLabel}
                  renderValue={() => (
                    <>
                      <svg className="icon" aria-hidden="true">
                        <use href={`#${seatIcon}`} />
                      </svg>
                      <b>{seatLabel}</b>
                    </>
                  )}
                />
              </span>
            )}
            {/* 1101a I-06：目录水合可见态——idle/loading 骨架条、error 失败文案＋重试；ready 不渲染 */}
            {agentCatalogStatus === 'idle' || agentCatalogStatus === 'loading' ? (
              <span
                className="composer-catalog-skeleton"
                data-testid="composer-catalog-state"
                data-mode="loading"
              >
                {t('composer.agentSeat.catalogLoading')}
              </span>
            ) : agentCatalogStatus === 'error' ? (
              <span
                className="composer-catalog-error"
                data-testid="composer-catalog-state"
                data-mode="error"
              >
                {t('composer.agentSeat.catalogError')}
                <button
                  type="button"
                  className="composer-catalog-retry"
                  data-testid="composer-catalog-retry"
                  onClick={() => void loadAgentCatalog().catch(() => undefined)}
                >
                  {t('composer.agentSeat.catalogRetry')}
                </button>
              </span>
            ) : null}
          </div>
        </div>
        <div
          ref={composerBox}
          className={`composer${shake ? ' is-shake' : ''}${running ? ' is-running' : ''}`}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault()
            onDrop(event)
          }}
        >
          {(attachFiles.length > 0 || attachDocs.length > 0) && (
            <div className="attach-list">
              {attachFiles.map((item, index) => (
                <div className="attach-row" key={item.url}>
                  <span className="attach-thumb">
                    <img src={item.url} alt={t('composer.referencePreviewAlt')} />
                  </span>
                  <span className="attach-copy">
                    <b>{isEdit || roundEdit ? `REFERENCE ${index + 1}` : 'REFERENCE'}</b>
                    <small>{item.file.name}</small>
                  </span>
                  <button
                    className="attach-remove"
                    type="button"
                    aria-label={t('composer.removeReference')}
                    onClick={() => removeAttach(index)}
                  >
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-close" />
                    </svg>
                  </button>
                </div>
              ))}
              {attachDocs.map((doc, index) => (
                <div className="attach-row" key={doc.id} data-testid="attach-document-row">
                  <span className="attach-thumb attach-thumb-doc" aria-hidden="true">
                    <svg className="icon">
                      <use href="#i-file" />
                    </svg>
                  </span>
                  <span className="attach-copy">
                    <b>{`DOCUMENT ${index + 1}`}</b>
                    <small>{doc.name}</small>
                  </span>
                  <button
                    className="attach-remove"
                    type="button"
                    aria-label={t('composer.removeDocument')}
                    onClick={() => removeDoc(index)}
                  >
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-close" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 1101a I-05：直通态标识与常驻说明——只在「引用」回填布防后出现 */}
          {passThroughArmed ? (
            <>
              <span className="composer-passthrough-badge" data-testid="pass-through-chip">
                {t('workspace.draft.passThroughBadge')}
              </span>
              <span className="composer-passthrough-hint" data-testid="pass-through-hint">
                {t('workspace.draft.quoteHintOld')}
              </span>
            </>
          ) : null}

          <textarea
            ref={textarea}
            value={value}
            rows={2}
            placeholder={placeholder}
            aria-label={t('composer.promptAria')}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onTextareaKeydown}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
          ></textarea>

          {/* 行为修正批（用户 2026-12-16 拍板）：关键词分派提示条整条退场，只留这一句——
              座位已落一枚预设，但本轮挂了参考图，提交改走直调编辑链（图生图／张数／整理在直调侧）。
              不解释就是「选了智能体却没发往智能体」的静默分叉，故可见明示（1102 水合同口径：不用按钮代替说明）。 */}
          {seat.runsAgent && attachFiles.length > 0 ? (
            <p className="composer-direct-note" data-testid="composer-direct-note" aria-live="polite">
              {t('composer.agentSeat.directRound', { name: seatLabel })}
            </p>
          ) : null}

          {/* 1127（1119 D-05）：启动前预算提示只读估算结果，不参与 submit/运行门禁（超限仍可发送）。 */}
          {budgetState ? (
            <p
              className={`composer-budget-hint${budgetState === 'over' ? ' is-over' : ''}`}
              data-testid="composer-budget-hint"
              data-state={budgetState}
              data-degraded={activeBudget?.degraded ?? undefined}
              role="status"
              aria-live="polite"
            >
              <span className="composer-budget-estimate">{budgetLine}</span>
              {budgetProblem ? (
                <span className="composer-budget-problem" data-testid="composer-budget-problem">
                  {budgetProblem}
                </span>
              ) : null}
            </p>
          ) : null}

          {/* 1097 L1-4 / F-05：高危档选中后的一次播报（5s 自动收起，形制对齐上面的可撤销条与
              `ToolApprovalOutcome` 的 `role="status"`）——不叠模态、不常驻横幅。 */}
          {tier.announce && <AuthTierAnnounce text={tier.announce} />}

          {/* 1089：命中提示在有归属与无归属两条链上都可能生效，条件已收在 agentPresetHits 里 */}
          {agentPresetHits.length > 0 && (
            <div className="composer-agent-presets" aria-live="polite">
              <span>{t('agents.input.presetHint')}</span>
              <div>
                {agentPresetHits.map((preset) => (
                  <em key={preset.id}>{preset.name}</em>
                ))}
              </div>
            </div>
          )}

          <div className="composer-bar">
            {running && (
              <span className="composer-progress" aria-hidden="true">
                <i style={progressStyle}></i>
              </span>
            )}
            <span className={`composer-hint${running ? ' is-running' : ''}`}>
              {running ? (
                <>
                  <span>
                    STEP <b>{runStepLabel}</b>
                  </span>
                  <span>
                    ETA <b>—</b>
                  </span>
                  <span>
                    {runArchive ? 'STAGE' : 'QUEUE'}{' '}
                    <b>{runArchive ? runStageLabel : runQueueLabel}</b>
                  </span>
                </>
              ) : (
                <>
                  <b>Enter</b> {runsAgent ? t('agents.action.run') : t('composer.generate')} ·{' '}
                  <b>Shift + Enter</b> {t('composer.newline')}
                </>
              )}
            </span>
            <div className="composer-tools">
              {/* 1094 帧 4：圆形「+」= 动作聚合（附件 / 指令），永不列 preset 名单，避免与座位打架 */}
              <span className="composer-add-shell">
                <button
                  ref={addBtnRef}
                  className={`composer-add${addOpen ? ' is-open' : ''}`}
                  type="button"
                  aria-expanded={addOpen}
                  aria-haspopup="menu"
                  aria-label={t('composer.addMenu.title')}
                  title={t('composer.addMenu.title')}
                  onClick={() => {
                    setAddOpen((current) => !current)
                    tier.close()
                  }}
                >
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-plus" />
                  </svg>
                </button>
                <input
                  ref={chapterInput}
                  type="file"
                  accept=".txt,.md,.markdown,text/plain"
                  hidden
                  onChange={(event) => void onChapterFile(event)}
                />
              </span>

              {/* 1097 L1-3 / F-01：授权档位芯片紧跟「+」与回形针之后，26px 与同行等高、不改 bar 行高。
                  1113 起常驻：`authTierSessionId` 缺省（「新会话」草稿态）时芯片读写草稿层，会话诞生时由
                  `WorkspaceView.tsx` 的 `promoteDraftTierTo` 转成那枚会话的会话档——草稿态不再是「写不进去的档位」。 */}
              <AuthTierChip
                state={tier}
                onToggle={() => {
                  setAddOpen(false)
                  tier.toggle()
                }}
              />

              {/* 1093 I-06 / 1094 帧 3：规划态开关迁入工具位，紧跟「+」 */}
              {onTogglePlan ? (
                <button
                  type="button"
                  className={`composer-plan-toggle${planKnown ? ' chip-plan' : ''}${planToggleActive ? ' is-on' : ''}`}
                  data-testid="composer-plan-toggle"
                  aria-pressed={planToggleActive}
                  disabled={planBusy}
                  title={t(planToggleActive ? 'workspace.plan.exit' : 'workspace.plan.enter')}
                  onClick={onTogglePlan}
                >
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-clock" />
                  </svg>
                  <b>{t(planToggleActive ? 'workspace.plan.exit' : 'workspace.plan.enter')}</b>
                </button>
              ) : null}

              {isArchive && !runsAgent && (
                <span className="ctl ctl-fixed">
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-layers" />
                  </svg>
                  {t('composer.archiveFixed')}
                </span>
              )}

              {/* 1108 I-05：高级抽屉整体退场后，张数是输入区唯一保留的生成参数控件；
                  比例/尺寸/反向改由「模型指令 → 消息指令规则表 → 会话缺省」决定。
                  角色档案固定单张、自定义技能由工作流参数固定，两者都不出现该步进（沿用抽屉里的既有条件）。 */}
              {!runsAgent && !isCustom && !isArchive ? (
                <span className="ctl ctl-count" title={t('composer.countTitle')}>
                  <button
                    type="button"
                    aria-label={t('composer.decreaseCount')}
                    disabled={count <= MIN_COMPOSER_COUNT}
                    onClick={() => changeCount(-1)}
                  >
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-minus" />
                    </svg>
                  </button>
                  <b data-testid="composer-count">{count}</b>
                  <button
                    type="button"
                    aria-label={t('composer.increaseCount')}
                    disabled={count >= MAX_COMPOSER_COUNT}
                    onClick={() => changeCount(1)}
                  >
                    <svg className="icon" aria-hidden="true">
                      <use href="#i-plus" />
                    </svg>
                  </button>
                </span>
              ) : null}
            </div>

            <SlotHost
              slot="workspace.composer.toolbar"
              context={{
                skillId: mode,
                prompt: value,
                disabled: running,
                insertPrompt,
              }}
            />

            <div className="composer-send">
              <SlotHost
                slot="workspace.composer.actions"
                context={{
                  skillId: mode,
                  running,
                  submit,
                  stop: () => onCancel(),
                }}
              />
              <span
                className="composer-model-shell"
                title={
                  pickedModel
                    ? `${modelConnectionLabel(pickedModel.name, pickedModel.model)} · ${pickedModel.model}`
                    : effectiveModel || undefined
                }
              >
                <SoSelect
                  className="composer-model-select"
                  size="small"
                  value={pickedModel?.id ?? MODEL_UNSET_VALUE}
                  options={modelSelectOptions}
                  onValueChange={onModelSelect}
                  // 1089 第四批（B3）：透传生效后名字会盖掉可见值，故把当前模型一起写进 aria-label
                  aria-label={`${t('composer.model.label')} · ${
                    configuredModelName || t('composer.model.unsetShort')
                  }`}
                  renderValue={() => (
                    <>
                      <ModelBrandIcon brand={configuredBrand} />
                      <b>{configuredModelName || t('composer.model.unsetShort')}</b>
                    </>
                  )}
                />
              </span>
              {running ? (
                <button
                  className="send-btn is-stop"
                  type="button"
                  onClick={onCancel}
                  aria-label={t('composer.stop')}
                  title={t('composer.stop')}
                >
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-stop" />
                  </svg>
                </button>
              ) : (
                <button
                  className="send-btn"
                  type="button"
                  onClick={submit}
                  disabled={!catalogReady && !planCommandPending}
                  aria-label={runsAgent ? t('agents.action.run') : t('composer.generate')}
                  title={runsAgent ? t('agents.action.run') : t('composer.generate')}
                >
                  <svg className="icon" aria-hidden="true">
                    <use href="#i-arrow-up" />
                  </svg>
                </button>
              )}
            </div>
          {/* 1097 L1-3：档位弹层与「+」菜单同层——都挂在 `.composer-bar` 之下，
              因为 `.composer-tools` 是 `overflow-x:auto`，向上开的弹层会被裁掉（见 desktop.css 的同名注释）。 */}
          {tier.open && <AuthTierMenu state={tier} running={agentRunInFlight()} />}
          {addOpen && (
            <div className="composer-add-menu" role="menu" aria-label={t('composer.addMenu.title')}>
              <div className="composer-add-menu-title">{t('composer.addMenu.title')}</div>
              <ul>
                {/* 附件即引用（本仓无独立 @ 引用）：当前轮次吃图即可挂——智能体轮挂了图转参考图编辑轮 */}
                {supportsReference && (
                  <>
                    <li className="composer-add-group" role="presentation">
                      {t('composer.addMenu.referenceGroup')}
                    </li>
                    <li role="none">
                      <button
                        type="button"
                        role="menuitem"
                        className="composer-add-item"
                        onClick={() => addAction(() => void openFilePicker())}
                      >
                        <svg className="icon" aria-hidden="true">
                          <use href="#i-ws-paperclip" />
                        </svg>
                        <b>{t('composer.addMenu.attach')}</b>
                        <small>
                          {isEdit || roundEdit
                            ? t('composer.attachTitle')
                            : customSkill
                              ? t('composer.customAttachTitle')
                              : t('composer.seatAttachTitle')}
                        </small>
                      </button>
                    </li>
                  </>
                )}
                <li className="composer-add-group" role="presentation">
                  {t('composer.addMenu.commandGroup')}
                </li>
                {/* 1114 D-01：导入项自此是本组件自有的一条动作项（会话态注册表退场，「落哪个形态」无人回答） */}
                {importRows.map((row) => (
                  <li key={row.id} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      className="composer-add-item"
                      data-testid="composer-chapter-import"
                      onClick={() => addAction(() => pickImport(row.id))}
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href={`#${row.icon}`} />
                      </svg>
                      <b>{t(row.labelKey)}</b>
                      <small>{t(row.hintKey)}</small>
                    </button>
                  </li>
                ))}
                {/* Q-03：`/` 面板退场后的二次决策入口——只把焦点交给座位，不列名单。
                    1095 D-03 / AC-40：会话锁定后座位本身已成只读标签（:910 的 `agent-seat-locked`），
                    「跳到上方座位改选」按下去什么也不会发生——锁定即控件不存在，本项直接从菜单移除 */}
                {!seatLocked && (
                  <li role="none">
                    <button
                      type="button"
                      role="menuitem"
                      className="composer-add-item"
                      onClick={() => addAction(openAgentSeat)}
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href="#i-user" />
                      </svg>
                      <b>{t('composer.addMenu.pickAgent')}</b>
                      <small>{t('composer.addMenu.pickAgentHint')}</small>
                    </button>
                  </li>
                )}
                {/* 1089 Q-06/Q-07：LLM 整理只服务直调草稿，归属智能体时本轮没有草稿 */}
                {direct && (
                  <li role="none">
                    <button
                      type="button"
                      role="menuitem"
                      className={`composer-add-item${organizePrompt ? ' is-on' : ''}`}
                      aria-pressed={organizePrompt}
                      onClick={() =>
                        addAction(() => onOrganizePromptChange(!organizePrompt))
                      }
                    >
                      <svg className="icon" aria-hidden="true">
                        <use href="#i-sparkles" />
                      </svg>
                      <b>{t('agents.free.organize')}</b>
                      <small>{t('composer.addMenu.organizeHint')}</small>
                    </button>
                  </li>
                )}
              </ul>
              <div className="composer-add-menu-hint">
                <svg className="icon" aria-hidden="true">
                  <use href="#i-info" />
                </svg>
                <span>{t('composer.addMenu.hint')}</span>
              </div>
            </div>
          )}
          </div>
        </div>

        <div className="composer-context">
          <span className="composer-context__item is-local">
            <svg className="icon" aria-hidden="true">
              <use href="#i-ws-pc" />
            </svg>
            {t('composer.context.local')}
          </span>
          {environment?.name ? (
            <button
              className="composer-context__item"
              type="button"
              onClick={onOpenFolder}
              title={
                // 1096 第 3 轮 N3-02：本机绝对路径不进 DOM——`title` 与无障碍树一样可被采集，与协议/审计/日志同一红线；
                environment.name ? t('composer.context.openFolderTitle', { path: environment.name }) : t('composer.context.openFolder')
                // 目录名已由按钮正文显示，故提示只喂 `name`，不再插值 `environment.path`。
              }
            >
              <svg className="icon" aria-hidden="true">
                <use href="#i-folder" />
              </svg>
              <span>{environment.name}</span>
            </button>
          ) : null}
          {environment?.branch ? (
            <button
              className="composer-context__item"
              type="button"
              onClick={onRefreshBranch}
              title={t('composer.context.refreshBranchTitle')}
            >
              <svg className="icon" aria-hidden="true">
                <use href="#i-git-branch" />
              </svg>
              <span>{environment.branch}</span>
            </button>
          ) : null}
          <span
            className="composer-context__item composer-context__usage"
            title={usageTitle}
            aria-label={usageTitle}
          >
            <span className={`context-battery${usageTone}`} aria-hidden="true">
              <i style={{ width: `${usageFill}%` }}></i>
            </span>
            <b>{contextUsage.percent}%</b>
          </span>
        </div>
      </div>
    )
  },
)
