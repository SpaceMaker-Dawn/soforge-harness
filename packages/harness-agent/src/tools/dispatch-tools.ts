import type { ToolDefinition } from '@soforge/harness-tool'
import type { AgentRunInput, AgentRunInputMode } from '@soforge/harness-protocol'
import { agentRunModeSpecOf, type AgentRunPayloadField } from '../run-modes.ts'
import type { AgentPreset, AgentPlanStep } from '../preset.ts'

/**
 * 1098 I-06：模型可见的**点名调起**工具（调度执行面的声明位）。
 *
 * 与规划工具同形制：本文件只出词表与 schema，不执行任何运行——真正起子运行的是宿主
 * `host/src/main/harness-agent-host.ts` 的调度支（I-09）。它不进 MCP `toolDefinitions()`
 * （那是 `packages/harness-runtime/src/mcp.ts` 的 4 枚工具，本批不动快照），也不占第 10 个网关成员。
 * 能力面只在预设声明了非空可调集时才并入本工具（I-07），因此「集合为空／缺省」的角色
 * 连工具名都看不到，越界调用由循环预检按既有串拒绝（§4.2 第 1 行）。
 */

export const AGENT_DISPATCH_TOOL_ID = 'dispatch_agent'

/** 调度工具 id 闭集：宿主 `callTool` 与循环能力面共用同一份词表（照 `PLAN_TOOL_IDS` 形制）。 */
export const DISPATCH_TOOL_IDS = [AGENT_DISPATCH_TOOL_ID] as const

export type DispatchToolId = (typeof DISPATCH_TOOL_IDS)[number]

export function isDispatchToolId(value: string): value is DispatchToolId {
  return (DISPATCH_TOOL_IDS as readonly string[]).includes(value)
}

/** 调度工具的模型侧入参（`additionalProperties: false`，两枚都必填）。 */
export interface DispatchAgentInput {
  /** 目标预设 id——必须落在调用方描述符声明的可调集内 */
  presetId: string
  /** 父角色交代给子角色的任务文本 */
  text: string
}

export const DISPATCH_AGENT_TOOL: ToolDefinition = {
  id: AGENT_DISPATCH_TOOL_ID,
  name: '调起子智能体',
  description:
    '把一段任务文本点名交给一名子智能体：只限本智能体声明的可调集内的预设。调用立即返回子运行 id，父运行不等待子运行完成，也不得再次调起（调度深度上限 1）。',
  inputSchema: {
    type: 'object',
    properties: {
      presetId: {
        type: 'string',
        description: '目标智能体预设 id（须在本智能体的可调集内）',
      },
      text: {
        type: 'string',
        description: '交代给目标智能体的任务文本',
      },
    },
    required: ['presetId', 'text'],
    additionalProperties: false,
  },
  /** D-05：缺省声明 `allow`；父档位由宿主透传，不升档也不降档 */
  policy: 'allow',
  available: true,
}

export const DISPATCH_TOOLS: readonly ToolDefinition[] = [DISPATCH_AGENT_TOOL]

/** 分析形态的载荷引用名（`when` 与模板占位符里都按它写，见各 kit 的首步）。 */
const CHAPTER_TEXT_PATH = 'input.chapterText'

/** 步骤自身的文本位（`when`／`system`／`instruction`／`promptFallback`…）：只取字符串成员。 */
function stepTextsOf(step: AgentPlanStep): string[] {
  return Object.values(step).filter((value): value is string => typeof value === 'string')
}

/**
 * 实施方案 §4.1 的「目标预设的默认形态」在仓内**没有现成声明位**（渲染层的载荷字段位挂在形态行上、
 * 由「此刻是否挂着正文」决定，`BUILTIN_DEFAULT_MODE` 是全局值而非按预设的映射），因此这里按
 * **目标预设首步实际消费的载荷位**现算：首步引用 `input.chapterText` ⇒ 该角色以资料分析开场，
 * 父任务文本落 `chapterText`；否则落 `instruction`。现读 15 员的分布（11 analyze / 4 create：
 * `agent-storyboard`、`agent-artist`、`agent-ad-creative`、`agent-novelist`）由 `packages/harness-agent/test/dispatch-tools.test.ts` 锁定。
 * 字段名不在本文件写字面量：取 `run-modes.ts` 声明表的 `payloadField`（闭集唯一事实源）。
 */
export function dispatchRunInputOf(preset: AgentPreset, text: string): AgentRunInput {
  const entry = preset.steps[0]
  const analyzesMaterials = entry ? stepTextsOf(entry).some((value) => value.includes(CHAPTER_TEXT_PATH)) : false
  const mode: AgentRunInputMode = analyzesMaterials ? 'analyze' : 'create'
  // 两枚形态都在声明表内（`agentRunModeTableProblem()` 恒零问题），因此不写「查不到表」的投机分支。
  // 计算键在 TS 里落不到 `Pick<AgentRunInput, AgentRunPayloadField>` 的字面量形制上，收窄一次即免掉字段名副本。
  const field = agentRunModeSpecOf(mode)!.payloadField
  const payload = { [field]: text } as Pick<AgentRunInput, AgentRunPayloadField>
  return { mode, ...payload }
}
