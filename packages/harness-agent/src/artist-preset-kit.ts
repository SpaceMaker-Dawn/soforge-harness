import { composePreset, type AgentPlanStep, type AgentPreset } from './preset.ts'
import { LLM_RETRIES, LLM_TIMEOUT_MS, SKILL_TIMEOUT_MS, type FieldSpec } from './preset-kit.ts'

/**
 * 1101a I-02：原画师骨架。
 *
 * 1126：并链改走 `runAgentLoop`——`agent-artist` 的 `sessionShape` 改为 `plan` 并声明 `longTask: {}`，
 * 静态五步计划只作派生源与历史任务说明，不再由 `free-create-chain.ts` 固定驱动。
 * 原画五步：**需求分析 → 确认门 → 文生图 → 参考图编辑（可选） → 角色档案**；`analyze` 不再要求
 * 严格 JSON 建议卡（无 `expect: 'json'`），`system`／`instruction` 改为 loop 调用协议下的领域指引；
 * 技能步去掉模板占位字段（`promptFrom`／`negativeFrom`／`referenceFrom`／`when`），只保留 `ratio` 与 `optional`。
 * 派生面：`skillScope` = `['t2i','edit']`、`toolWhitelist` = `['image.t2i','image.edit']`，与既有五枚视觉预设同形。
 *
 * 隔离红线同其它骨架：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

export interface ArtistPresetSpec {
  presetId: string
  name: string
  description: string
  /** 分析步的系统提示词（AGENT.md 逐字镜像，改一处必须同步另一处） */
  refineSystem: string
  /** 改写说明的四要点字段（按顺序拼成纯文本提示） */
  fields: readonly FieldSpec[]
  /** 主图提示词该写什么（进分析指令的措辞位） */
  mainPromptHint: string
  /** 改图提示词该写什么（无改图需求时不调用改图工具） */
  revisePromptHint: string
  /** 正向提示词为空时的出图兜底提示词 */
  promptFallback: string
  /** 确认门文案（运行弹窗展示） */
  confirmText: string
  /** 成图比例（工作流比例枚举内的值） */
  ratio: string
  /** 运行弹窗输入位文案（预设自带中文，不走三语词条） */
  inputHints: {
    createLabel?: string
    instructionPlaceholder?: string
  }
}

/** 需求分析指令：按 loop 调用协议给出出图方案并调用图像工具（不再输出建议卡 JSON）。 */
function analyzeInstruction(spec: ArtistPresetSpec): string {
  const detailHints = spec.fields.map(([, description]) => description).join('；')
  return `请先整理用户的出图需求，按 loop 调用协议直接执行：
1. 先用两三句话给出出图方案：正向提示词（中文，${spec.mainPromptHint}，具体可视化，60词以内）、反向提示词（中文，可为空）与成图说明（一两句话写清成图会是什么样，只写实际采用的处理）；
2. 保留用户原话里的主体与意图，只补构图、视角、风格与光线；用户选择了预设提示词（promptPresetText）时，把它原样并入正向提示词，不得改写或删减；
3. 改写说明指出动了哪几处，不要复述正向提示词本身，按四点写清：${detailHints}；
4. 调用 image.t2i 生成单张成图：比例 3:4、单张；正向提示词为空时用兜底文案：${spec.promptFallback}；
5. 有改图要求时，以上一步成图为参考调用 image.edit，改图提示词：${spec.revisePromptHint}；无改图要求不调用。

用户的出图要求见本次输入（instruction）。`
}

/**
 * 五步计划：仅系统提示词、字段词表、措辞位与比例由 spec 注入。
 * `revise` 以 `optional: true` 记可跳过；loop 运行不按步骤执行，静态计划仅作派生源与历史指引。
 */
export function createArtistPreset(spec: ArtistPresetSpec): AgentPreset {
  const steps: readonly AgentPlanStep[] = [
    {
      kind: 'llm',
      key: 'analyze',
      title: '需求分析',
      system: spec.refineSystem,
      instruction: analyzeInstruction(spec),
      retries: LLM_RETRIES,
      timeoutMs: LLM_TIMEOUT_MS,
    },
    { kind: 'gate', key: 'confirm', title: '确认门', confirmText: spec.confirmText },
    {
      kind: 'skill',
      key: 'generate',
      title: '文生图',
      skillId: 't2i',
      responsibility: 'main-visual',
      ratio: spec.ratio,
      retries: 1,
      backoffMs: 2000,
      timeoutMs: SKILL_TIMEOUT_MS,
    },
    {
      kind: 'skill',
      key: 'revise',
      title: '参考图编辑',
      skillId: 'edit',
      responsibility: 'detail',
      optional: true,
      ratio: spec.ratio,
      retries: 1,
      backoffMs: 2000,
      timeoutMs: SKILL_TIMEOUT_MS,
    },
    { kind: 'persist', key: 'archive', title: '角色档案' },
  ]

  // 1093 I-06 口径不变：作用域 / 白名单 / 绑定 / 建议调用全部由这份计划派生。
  return composePreset({
    descriptor: {
      presetId: spec.presetId,
      name: spec.name,
      version: '1.0.0',
      capabilities: ['skills.invoke', 'llm.complete'],
      available: true,
      description: spec.description,
      inputHints: spec.inputHints,
    },
    plan: steps,
  })
}
