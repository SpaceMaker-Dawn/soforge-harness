import type { PromptIntent } from '@desktop/shared/ipc'
import { ratioOptionOf, resolveSizePlan, type InstructionSizePlan } from '@core'
import type { GenerationRequest } from '@/workspace/types'
import type { ComposerDispatchFace, ComposerDispatchPlan, ComposerInputForm } from '@/workspace/composerMode'
import { chainableComposerModeIds } from '@/workspace/composerModes'

/** 1080：会话内待确认的提示词草稿；只存在于渲染层内存，不落库、不同步。 */
export interface PendingPromptDraft {
  sessionId: string
  /** 每会话递增；旧整理响应按序号丢弃 */
  seq: number
  status: 'organizing' | 'ready' | 'failed'
  /** 用户原文（直接生成使用） */
  source: string
  /** 整理结果（ready 时有效） */
  prompt: string
  /** 2026-12-02：整理后的反向提示词；空值回落输入框已有值 */
  negative: string
  /** 2026-12-02：意图分析，仅用于确认前展示 */
  intent?: PromptIntent
  /**
   * 2026-12-13：整理结果的一句话总结。恒为串（无总结＝空串），卡片按 `trim()` 决定是否渲染；
   * 重放路径不经整理因此是空串，规则整理路径由 `ruleOrganize` 组一句真话（明写未走模型）。
   */
  summary: string
  /**
   * 2026-12-13（用户口径「关闭也要给模拟回答」）：卡片内容的成因——`'llm'` 本轮模型整理、
   * `'rule'` 本轮确定性规则整理（未调模型）、**缺省** 本轮未整理（重放链逐字复刻上一轮**实际提交**的那份
   * 提示词，可能是整理后的结果）。
   * 渲染层内部字段，不进 IPC 契约面；卡片据 `'rule'` 显「规则整理（未走模型）」标识。
   */
  origin?: 'llm' | 'rule'
  /**
   * 仅 `origin === 'rule'` 有意义：`'off'` 用户显式关闭整理；其余取值是整理失败的错误码
   * （如 `not_configured`）——非 `'off'` 即自动降级，ready 态据此保留「重试整理」入口。
   */
  ruleCause?: string
  model?: string
  error?: { code: string; message: string }
  /**
   * 1108 R-05／R-07：本轮尺寸结论（比例 + 护栏收敛后的实际像素 + 命中词）。
   * 建卡时先按消息文本走规则腿，整理回来后若模型给了比例／档位则复算覆盖；
   * 缺省表示本轮没有任何尺寸信号，`request` 里的会话比例与技能默认原样生效。
   */
  size?: InstructionSizePlan
  /** 1101a I-04：自由创作链的关联运行号（非空才写）；草稿由分析步建议卡回填 */
  agentRunId?: string
  /** 提交时的参数快照；确认生成时不再读取输入框 */
  request: GenerationRequest
  /**
   * 1089 第二批（O-B）：提交时解析出的「模式 → 智能体 → 技能 → 工具」决策链快照（**必填**）。
   * 确认放行只在这条链上把 `confirmed` 翻成 true 复算（见 `confirmComposerDispatch`）；
   * 第三批（B1）取消缺省链：漏传链属于会放行未确认生成的错误。
   * 第五批（R-09）改准口径：`tests/**` 不在 `tsconfig.web.json` 的 include 内，所以拦截是
   * 「**生产调用点由类型层拦**」+「**未类型检查面由 `assertDraftChain` 运行期 fail closed**」两条，不是全仓编译期保证。
   */
  chain: ComposerDispatchPlan
}

/**
 * 1089 第三批（B1）：链是草稿的必填组成——缺省链会让「未确认即放行」在类型层失去拦截。
 * 1089 第五批（R-09）：**只校 `mayInvoke` 是 boolean 太弱**——一个缺 `face` 的对象能通过，
 * 而 `confirmComposerDispatch` 会拿 `plan.face === undefined` 回落成**提交面**的环 3 极简白名单，
 * 于是历史 `archive` / `custom-*` 的重放卡变成「点确认永远只提示链路已变化」的死卡。
 * 因此这里逐字段断言（含 `face` 只能是 submit / replay），缺任何一项即抛错、不落卡。
 */
const CHAIN_FACES: readonly ComposerDispatchFace[] = ['submit', 'replay']

function assertDraftChain(chain: ComposerDispatchPlan): ComposerDispatchPlan {
  const missing: string[] = []
  if (!chain || typeof chain !== 'object') {
    missing.push('chain')
  } else {
    if (typeof chain.mayInvoke !== 'boolean') missing.push('mayInvoke')
    if (!CHAIN_FACES.includes(chain.face)) missing.push('face')
    if (!CHAIN_MODES.includes(chain.mode)) missing.push('mode')
    if (chain.agentId !== null && typeof chain.agentId !== 'string') missing.push('agentId')
    if (chain.skillId !== null && typeof chain.skillId !== 'string') missing.push('skillId')
    if (chain.toolId !== null && typeof chain.toolId !== 'string') missing.push('toolId')
  }
  if (missing.length) {
    // 未类型检查的调用面（测试、后续 JS 入口）漏传链或漏 face 时 fail closed，绝不静默降级成提交面
    throw new Error(`PromptDraftStore.begin 的决策链不完整（缺 ${missing.join(' / ')}）：必须携带完整的「模式→智能体→技能→工具→入口面」链`)
  }
  return chain
}

export type PromptDraftCommand = 'confirm' | 'cancel'

/**
 * 链的形态取值域：由注册表回答（`selectable` 项 + 不进智能体的内部直调标记），
 * 不再在本文件手抄第二份值集——1094 会话态可扩展轮的判据是「加一行注册表，这里自动多一项」。
 * 值域由注册表派生：已退役的历史形态不在值域里，链快照只落表内可放行的形态。
 */
const CHAIN_MODES: readonly ComposerInputForm[] = chainableComposerModeIds()

const CONFIRM_WORDS: readonly string[] = [
  '确认',
  '確認',
  '确认生成',
  '確認生成',
  '继续',
  '繼續',
  '继续生成',
  '繼續生成',
  // 2026-12-13 用户口径：单独的「开始 / 执行」也是确认字样。仍守整句匹配——
  // 「开始生成一张竖构图的古风角色」这类创作长句不在此表内，不会被误判成指令。
  '开始',
  '開始',
  '执行',
  '執行',
  '开始执行',
  '開始執行',
  '开始生成',
  '開始生成',
  '开始生图',
  '開始生圖',
  '生成',
  '可以',
  '好',
  '好的',
  'confirm',
  'proceed',
  'go ahead',
  'generate',
  '확인',
  'bestätigen',
  'generieren',
]
const CANCEL_WORDS: readonly string[] = [
  '取消',
  '放弃',
  '放棄',
  'cancel',
  'discard',
  '취소',
  'abbrechen',
]

/** trim 后整句匹配，允许一个结尾标点；未命中返回 null（按普通创作要求提交）。 */
export function parsePromptDraftCommand(text: string): PromptDraftCommand | null {
  const value = text.trim().replace(/[\s!！。.,，]+$/g, '')
  const normalized = value.toLowerCase()
  if (CONFIRM_WORDS.includes(normalized)) return 'confirm'
  if (CANCEL_WORDS.includes(normalized)) return 'cancel'
  return null
}

/**
 * 生成请求：确认使用整理后的正/反向提示词，直接生成保留用户原文。
 * 1108 R-05：两条出路都套用本轮尺寸结论——比例写回 `ratio`，像素写进 `skillConfig`，
 * 由工作流编译侧的成对护栏兜住（显示值与生效值同源）。
 */
export function draftGenerationRequest(
  draft: PendingPromptDraft,
  kind: 'organized' | 'source',
): GenerationRequest {
  const sized = applyDraftSize(draft)
  if (kind === 'source') return sized
  return {
    ...sized,
    prompt: draft.prompt,
    negative: draft.negative.trim() || draft.request.negative,
  }
}

/** 没有尺寸结论时原样返回提交快照，不凭空写 `skillConfig`。 */
function applyDraftSize(draft: PendingPromptDraft): GenerationRequest {
  const size = draft.size
  if (!size) return { ...draft.request }
  return {
    ...draft.request,
    ratio: ratioOptionOf(size.ratio),
    skillConfig: { ...draft.request.skillConfig, width: size.width, height: size.height },
  }
}

/**
 * 1101a I-04：反向提示词合并（建议卡回填草稿用）。
 * 建议值空 → 保留基础值；否则两侧按 `[，,、;；]+` 拆分、去空白、小写去重
 * （先 base 后 suggested、保留首次出现的原文形），以 `，` 连接。
 */
export function mergeDraftNegative(base: string, suggested: string): string {
  if (!suggested.trim()) return base.trim()
  const tokens: string[] = []
  const seen = new Set<string>()
  for (const source of [base, suggested]) {
    for (const part of source.split(/[，,、;；]+/)) {
      const value = part.trim()
      if (!value) continue
      const key = value.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      tokens.push(value)
    }
  }
  return tokens.join('，')
}

export interface QuotedPromptSegments {
  positive: string
  negative: string
  duplicateLabel: boolean
}

const QUOTE_POSITIVE_LABELS: readonly string[] = ['正向提示词', '正向', 'positive']
const QUOTE_NEGATIVE_LABELS: readonly string[] = ['反向提示词', '反向', '负向', 'negative']
const QUOTE_SEPARATOR = /^[\s：:【】[\]]/
const QUOTE_LEADING_TOKEN = /^\s*([^\s：:【】[\]]+)/

/** 行首标签：标签后只能是行尾或分隔符/空白（「正向思维」这类正文不算标签）。 */
function quoteLabelOf(line: string): { kind: 'positive' | 'negative'; rest: string } | null {
  const match = QUOTE_LEADING_TOKEN.exec(line)
  if (!match) return null
  const token = match[1]!.toLowerCase()
  let kind: 'positive' | 'negative' | null = null
  if (QUOTE_POSITIVE_LABELS.includes(token)) kind = 'positive'
  else if (QUOTE_NEGATIVE_LABELS.includes(token)) kind = 'negative'
  if (!kind) return null
  let rest = line.slice(match[0].length)
  if (rest.length > 0 && !QUOTE_SEPARATOR.test(rest)) return null
  let openedCloser: '】' | ']' | null = null
  while (rest.length > 0 && QUOTE_SEPARATOR.test(rest)) {
    const ch = rest[0]!
    if (ch === '【') openedCloser = '】'
    else if (ch === '[') openedCloser = ']'
    rest = rest.slice(1)
  }
  if (openedCloser && rest.endsWith(openedCloser)) rest = rest.slice(0, -1)
  return { kind, rest }
}

function cleanQuotedSegment(raw: string): string {
  return raw.replace(/\r?\n/g, ' ').trim()
}

/**
 * 1101a I-05 / D-14：拆引用文本。
 * 逐行按行首标签（正向／正向提示词／positive、反向／负向／反向提示词／negative）切段，
 * 先拆后清（清洗对每段各自做，不把全文 `\s+` 折叠）；首次出现的标签开启该段，
 * 后续同类标签行视为重复（`duplicateLabel = true`，只取第一次出现的段）。
 * 没有任何标签时整段按正向原文返回、反向为空串。
 */
export function splitQuotedPrompt(text: string): QuotedPromptSegments {
  const lines = text.split(/\r?\n/)
  if (!lines.some((line) => quoteLabelOf(line))) {
    return { positive: cleanQuotedSegment(text), negative: '', duplicateLabel: false }
  }
  const buffers: Record<'positive' | 'negative', string[]> = { positive: [], negative: [] }
  const seen = { positive: false, negative: false }
  let current: 'positive' | 'negative' | null = null
  let duplicateLabel = false
  for (const line of lines) {
    const label = quoteLabelOf(line)
    if (label) {
      if (seen[label.kind]) {
        duplicateLabel = true
        current = null
        continue
      }
      seen[label.kind] = true
      current = label.kind
      buffers[label.kind].push(label.rest)
      continue
    }
    if (current) buffers[current].push(line)
  }
  return {
    positive: cleanQuotedSegment(buffers.positive.join('\n')),
    negative: cleanQuotedSegment(buffers.negative.join('\n')),
    duplicateLabel,
  }
}

export class PromptDraftStore {
  private drafts = new Map<string, PendingPromptDraft>()
  private seqs = new Map<string, number>()

  /**
   * 1089 第五批（R-11）：同会话是否已有一张「还在用」的卡（整理中 / 已成型）。
   * `begin` 一直无条件覆盖槽位，第四批后重放也会落卡，于是「点重新生成」会静默顶掉
   * 一张刚整理好的提交卡（反之亦然）。调用方据此**先提示再替换**（已选口径：不拒绝，
   * 拒绝会让用户以为按钮坏了；`failed` 态不提示——重算是它的正常出路）。
   */
  hasOccupiedSlot(sessionId: string): boolean {
    const draft = this.drafts.get(sessionId)
    return Boolean(draft && (draft.status === 'ready' || draft.status === 'organizing'))
  }

  begin(
    sessionId: string,
    request: GenerationRequest,
    chain: ComposerDispatchPlan,
    agentRunId?: string,
  ): PendingPromptDraft {
    // 先校链再动状态：坏链必须「无副作用地」被拒（不占序号、不顶掉当前卡）
    const checked = assertDraftChain(chain)
    const seq = (this.seqs.get(sessionId) ?? 0) + 1
    this.seqs.set(sessionId, seq)
    const draft: PendingPromptDraft = {
      sessionId,
      seq,
      status: 'organizing',
      source: request.prompt,
      prompt: '',
      negative: request.negative,
      summary: '',
      request,
      chain: checked,
      size: resolveSizePlan({ text: request.prompt, sessionRatio: request.ratio.ratio }) ?? undefined,
      ...(agentRunId && agentRunId.trim() ? { agentRunId } : {}),
    }
    this.drafts.set(sessionId, draft)
    return draft
  }

  get(sessionId: string | null | undefined): PendingPromptDraft | undefined {
    if (!sessionId) return undefined
    return this.drafts.get(sessionId)
  }

  /** 1101a I-04：按关联运行号找草稿（建议卡回填与终态收敛用） */
  findByAgentRunId(agentRunId: string): PendingPromptDraft | undefined {
    for (const draft of this.drafts.values()) {
      if (draft.agentRunId === agentRunId) return draft
    }
    return undefined
  }

  /**
   * 1101a 返工：把草稿从关联运行脱钩（关联运行已终态，卡面保留但运行号失效）。
   * 只清 `agentRunId`，不动状态与序号；命中并清除返回 true。
   */
  detachAgentRun(sessionId: string, seq: number): boolean {
    const draft = this.drafts.get(sessionId)
    if (!draft || draft.seq !== seq || !draft.agentRunId) return false
    delete draft.agentRunId
    return true
  }

  /** 只接受当前序号且仍在整理中的结果；过期响应返回 false，不改动新草稿。 */
  succeed(
    sessionId: string,
    seq: number,
    result: {
      prompt: string
      negative?: string
      intent?: PromptIntent
      summary?: string
      /** 1108：整理链判定的比例／档位（宿主已按白名单过滤），任一在场就复算本轮尺寸 */
      ratio?: string
      tier?: InstructionSizePlan['tier']
      model: string
      origin?: 'llm' | 'rule'
      ruleCause?: string
    },
  ): boolean {
    const draft = this.currentOrganizing(sessionId, seq)
    if (!draft) return false
    draft.status = 'ready'
    draft.prompt = result.prompt
    draft.negative = result.negative?.trim() || draft.request.negative
    draft.intent = result.intent
    draft.summary = result.summary?.trim() ?? ''
    draft.model = result.model
    draft.origin = result.origin
    draft.ruleCause = result.origin === 'rule' ? (result.ruleCause ?? 'off') : undefined
    draft.error = undefined
    if (result.ratio || result.tier) {
      const sized = resolveSizePlan({
        text: draft.source,
        sessionRatio: draft.request.ratio.ratio,
        modelRatio: result.ratio,
        modelTier: result.tier,
      })
      if (sized) draft.size = sized
    }
    // 1101a 返工：规则降级卡不归宿主确认门管（confirmGate 会报「没有等待中的确认步骤」），
    // 成型即脱钩运行号，让「开始生成」走直调链；模型建议卡仍保留运行号交给确认门放行。
    if (result.origin === 'rule') delete draft.agentRunId
    return true
  }

  fail(sessionId: string, seq: number, error: { code: string; message: string }): boolean {
    const draft = this.currentOrganizing(sessionId, seq)
    if (!draft) return false
    draft.status = 'failed'
    draft.prompt = ''
    draft.error = error
    return true
  }

  remove(sessionId: string): PendingPromptDraft | undefined {
    const draft = this.drafts.get(sessionId)
    this.drafts.delete(sessionId)
    return draft
  }

  clearAll(): void {
    this.drafts.clear()
    this.seqs.clear()
  }

  private currentOrganizing(sessionId: string, seq: number): PendingPromptDraft | null {
    const draft = this.drafts.get(sessionId)
    if (!draft || draft.seq !== seq || draft.status !== 'organizing') return null
    return draft
  }
}
