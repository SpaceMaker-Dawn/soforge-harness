import { composePreset, type AgentLlmStep, type AgentPlanStep, type AgentPreset } from './preset.ts'
import { LLM_RETRIES, LLM_TIMEOUT_MS } from './preset-kit.ts'

/**
 * 1098 R-02：编排角色骨架（DESIGN-AGENTS-SKILLS.md §5.12／§5.13／§5.15 的公共形制）。
 *
 * 四步控制流固定：**首步判定（llm）→ 确认门（gate）→ 末步产出（llm）→ 归档（persist）**。
 * 与五步视觉骨架的唯一区别是本骨架**没有技能步**——这三枚角色交付的是决策与规范，本身不出图，
 * 因此 `skillScope`／`skillBindings`／`suggestedCalls`
 * 恒派生成空集（DESIGN §5.11 共同前提 3：无技能步在判据下合法，代价是该角色运行期拿不到出图工具）。
 * `toolWhitelist` 自 1114 I-10 起不再恒空：步骤可在 `tools` 上声明非技能类能力工具
 * （目前只有小说预设的末步声明章节写盘），未声明的角色仍派生成空集。
 *
 * 1117 I-02：可调集轴整面退场——本骨架的 spec 不再有该入参，描述符也不再投影该字段；
 * 调起执行链（工具模块／能力面并入腿／宿主调起支）已随 I-03／I-04 整件退场。
 *
 * 隔离红线同视觉骨架：只产出编译期预设常量，不 import 宿主能力、不 import electron。
 */

/** 编排角色的文本步骤声明（首步与末步同形制） */
export interface OrchestrationStepSpec {
  key: string
  title: string
  system: string
  instruction: string
  /**
   * 1114 I-10：该步额外声明的能力工具 id（无技能步的编排角色唯一能带上工具面的口子）。
   * 不写即不声明——派生出的白名单与本批前逐字相同；写了也只进暴露面，授权仍由调用边界的
   * 策略管道判定（`write_article` 取 `ask`，每枚文件一次确认）。
   */
  tools?: readonly string[]
}

export interface OrchestrationPresetSpec {
  presetId: string
  name: string
  description: string
  /** 首步：读资料判定（步键 `analyze`）或按指令构思（步键 `create`）——1114 D-01 起这是步键，不是用户可选形态 */
  first: OrchestrationStepSpec
  /** 首步是否只在有资料文本时执行——引用 `input.chapterText` 的骨架置真，按指令构思的骨架必做 */
  firstOnPayload?: boolean
  /** 首步输出是否按 JSON 解析（拆解结论、图规范给结构化字段时为真） */
  firstExpectJson?: boolean
  /** 确认门标题与运行弹窗文案（预设自带中文，不进三语词条） */
  confirmTitle: string
  confirmText: string
  /** 末步：把判定结论落成可交付的报告／提示词序列／图规范 */
  last: OrchestrationStepSpec
  /** 运行弹窗输入位文案（预设自带中文，不走三语词条） */
  inputHints: {
    createLabel?: string
    instructionPlaceholder?: string
  }
}

/**
 * 四步计划：步骤键、标题与提示词由 spec 注入，重试与超时取视觉骨架同一组编译期常量。
 * 确认门固定在首末步之间——用户先看到判定结论，再决定是否让它继续产出交付物。
 */
export function createOrchestrationPreset(spec: OrchestrationPresetSpec): AgentPreset {
  const llmStep = (step: OrchestrationStepSpec, extra: Partial<AgentLlmStep> = {}): AgentPlanStep => ({
    kind: 'llm',
    key: step.key,
    title: step.title,
    system: step.system,
    instruction: step.instruction,
    retries: LLM_RETRIES,
    timeoutMs: LLM_TIMEOUT_MS,
    ...(step.tools ? { tools: step.tools } : {}),
    ...extra,
  })
  const steps: readonly AgentPlanStep[] = [
    llmStep(spec.first, {
      ...(spec.firstExpectJson ? { expect: 'json' as const } : {}),
      ...(spec.firstOnPayload ? { when: 'input.chapterText' } : {}),
    }),
    { kind: 'gate', key: 'confirm', title: spec.confirmTitle, confirmText: spec.confirmText },
    llmStep(spec.last),
    { kind: 'persist', key: 'archive', title: '运行归档' },
  ]

  // 能力面同样只由这份计划派生：无技能步 ⇒ 作用域/绑定/建议调用皆空集，
  // 白名单只在步骤显式声明 `tools` 时才非空（1114 I-10）。
  return composePreset({
    descriptor: {
      presetId: spec.presetId,
      name: spec.name,
      version: '1.0.0',
      capabilities: ['llm.complete'],
      available: true,
      description: spec.description,
      inputHints: spec.inputHints,
    },
    plan: steps,
  })
}
