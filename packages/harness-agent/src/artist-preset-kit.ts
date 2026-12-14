import { composePreset, type AgentPlanStep, type AgentPreset } from './preset.ts'
import { LLM_RETRIES, LLM_TIMEOUT_MS, SKILL_TIMEOUT_MS, type FieldSpec } from './preset-kit.ts'

/**
 * 1101a I-02：原画师骨架（自由创作五步链）。
 *
 * **需求分析 → 确认门 → 文生图 → 参考图编辑（可选） → 角色档案**：分析步产出严格 JSON 建议卡
 * （正向/反向提示词、成图说明、可选领域字段、改图要求与点名调起），经确认门挂起等待用户放行后
 * 才进入出图；`revise` 仅在建议卡给了改图要求时执行（`when` 与 `optional` 两处一致，
 * 遵守 DESIGN §13.1 第 4 条），否则记 `skipped`。执行由 `free-create-chain.ts` 固定驱动，
 * 不进入自主循环。派生面：`skillScope` = `['t2i','edit']`、
 * `toolWhitelist` = `['image.t2i','image.edit']`，与既有五枚视觉预设同形。
 *
 * 可调集只在本骨架的 spec 入参处声明一次（1098 R-04）；调起路径见 1098 I-06…I-10 与 1101a I-02。
 * 隔离红线同其它骨架：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

const JSON_ONLY = '除该 JSON 外不要输出任何其他文本。'

export interface ArtistPresetSpec {
  presetId: string
  name: string
  description: string
  /** 分析步的系统提示词（AGENT.md 逐字镜像，改一处必须同步另一处） */
  refineSystem: string
  /** 改写要求里的结构化说明字段（顺序即展示顺序） */
  fields: readonly FieldSpec[]
  /** 主图提示词该写什么（进分析指令的措辞位） */
  mainPromptHint: string
  /** 改图提示词该写什么（无改图需求时输出空串） */
  revisePromptHint: string
  /** 正向提示词为空时的出图兜底提示词 */
  promptFallback: string
  /** 确认门文案（运行弹窗展示） */
  confirmText: string
  /** 成图比例（工作流比例枚举内的值） */
  ratio: string
  /** 1098 R-04：可点名调起的子智能体集——声明面，不构成授权；越集调起由宿主调度支在调用边界拒 */
  callablePresets?: readonly string[]
  /** 运行弹窗输入位文案（预设自带中文，不走六语词条） */
  inputHints: {
    createLabel?: string
    instructionPlaceholder?: string
  }
}

function fieldLines(fields: readonly FieldSpec[]): string {
  return fields
    .map(([key, description], index) => `    "${key}": "${description}"${index === fields.length - 1 ? '' : ','}`)
    .join('\n')
}

/** 需求分析指令：输出建议卡 JSON（正向/反向/总结 + 可选领域字段、改图要求与点名调起）。 */
function analyzeInstruction(spec: ArtistPresetSpec): string {
  const callable = spec.callablePresets?.length
    ? `可调起的子智能体（dispatches 的 presetId 只能从这份名单里选）：${spec.callablePresets.join('、')}`
    : '本轮未声明可调起的子智能体，dispatches 省略或输出空数组。'
  return `请先分析用户的出图需求，给出一张单张成图的建议卡，严格输出 JSON 对象，字段约定：
{
  "positive": "正向提示词（中文）：${spec.mainPromptHint}，具体可视化，60词以内",
  "negative": "负向提示词（中文，可为空串）",
  "summary": "成图说明：一两句话写清成图会是什么样，只写实际采用的处理",
  "intent": {
    "subject": "主体",
    "appearance": "外观特征",
    "scene": "场景",
    "composition": "构图",
    "lighting": "光线",
    "style": "风格",
    "quality": "画质"
  },
  "details": {
${fieldLines(spec.fields)}
  },
  "revisePrompt": "改图提示词（中文）：${spec.revisePromptHint}；无则输出空字符串",
  "dispatches": [{ "presetId": "子智能体 id", "text": "交代给它的任务文本" }]
}
要求：保留用户原话里的主体与意图，只补构图、视角、风格与光线；改写说明要指出动了哪几处，不要复述正向提示词本身。
intent 七键与 details 四键均可选，只写有把握的项；正向提示词为空时的兜底文案：${spec.promptFallback}。
${callable}
默认最多调起一个子智能体（显式点名才调起）；不点名时 dispatches 省略或输出空数组。
${JSON_ONLY}

用户选择的预设提示词（必须原样放入提示词字段，不得改写或删减；为空则忽略）：
{{input.promptPresetText}}

用户的出图要求：
{{input.instruction}}`
}

/**
 * 五步计划：仅系统提示词、字段词表、措辞位与比例由 spec 注入。
 * `revise` 的 `when` 与 `optional` 同指分析结果的 `revisePrompt`——没有改图要求就跳过，不算失败。
 */
export function createArtistPreset(spec: ArtistPresetSpec): AgentPreset {
  const steps: readonly AgentPlanStep[] = [
    {
      kind: 'llm',
      key: 'analyze',
      title: '需求分析',
      system: spec.refineSystem,
      instruction: analyzeInstruction(spec),
      expect: 'json',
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
      promptFrom: 'steps.analyze.positive',
      negativeFrom: 'steps.analyze.negative',
      promptFallback: spec.promptFallback,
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
      promptFrom: 'steps.analyze.revisePrompt',
      referenceFrom: 'steps.generate.images[0]',
      when: 'steps.analyze.revisePrompt',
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
      // 不声明即不写键（实施方案 §4.3 不变式 4）
      ...(spec.callablePresets ? { callablePresets: spec.callablePresets } : {}),
    },
    plan: steps,
  })
}
