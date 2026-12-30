import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TOOL_RISK_TIER,
  IMAGE_TOOL_IDS,
  IMAGE_TOOLS,
  SKILL_LOAD_TOOL,
  SKILL_LOAD_TOOL_ID,
  TOOL_RISK_TIERS,
  WORKSPACE_READ_TOOL,
  WORKSPACE_READ_TOOL_ID,
  WORKSPACE_WRITE_TOOL,
  WORKSPACE_WRITE_TOOL_ID,
  evaluateToolPolicy,
  imageTool,
  isToolRiskTier,
  resolveToolRiskTier,
  toolRiskTierRank,
} from '@soforge/harness-tool'
import {
  ENTER_PLAN_TOOL,
  EXIT_PLAN_TOOL,
  PLAN_ENTER_TOOL_ID,
  PLAN_EXIT_TOOL_ID,
  READ_DOCUMENT_TOOL,
  READ_DOCUMENT_TOOL_ID,
  REPORT_LONG_TASK_UNIT_TOOL,
  REPORT_LONG_TASK_UNIT_TOOL_ID,
  type ToolDefinition,
} from '@soforge/harness-agent'

/**
 * 1135（AC-01）：工具风险等级纯函数与内置工具声明。
 *
 * 闭集四档 read/draft/write/send，未声明默认 write；覆盖只升不降；11 枚内置工具
 * 逐枚声明风险等级（6 枚只读 read、5 枚写入 write）。
 */
describe('1135 风险等级纯函数（AC-01）', () => {
  it('闭集为 read/draft/write/send，默认 write，序值 0..3，isToolRiskTier 只认闭集字符串', () => {
    expect(TOOL_RISK_TIERS).toEqual(['read', 'draft', 'write', 'send'])
    expect(DEFAULT_TOOL_RISK_TIER).toBe('write')
    expect(TOOL_RISK_TIERS.map(toolRiskTierRank)).toEqual([0, 1, 2, 3])
    for (const tier of TOOL_RISK_TIERS) {
      expect(isToolRiskTier(tier), tier).toBe(true)
    }
    for (const invalid of ['bogus', '', 'READ', 'Send', null, undefined, 0, 3, {}, []]) {
      expect(isToolRiskTier(invalid), String(invalid)).toBe(false)
    }
  })

  it('resolveToolRiskTier：缺省/非法声明回落 write；缺省/非法覆盖回落声明等级且无 rejected', () => {
    expect(resolveToolRiskTier({ toolId: 'tool-x' })).toEqual({ riskTier: 'write', declared: 'write' })
    expect(resolveToolRiskTier({ toolId: 'tool-x', declared: undefined })).toEqual({
      riskTier: 'write',
      declared: 'write',
    })
    expect(resolveToolRiskTier({ toolId: 'tool-x', declared: 'bogus' })).toEqual({
      riskTier: 'write',
      declared: 'write',
    })
    expect('rejected' in resolveToolRiskTier({ toolId: 'tool-x' })).toBe(false)

    for (const declared of TOOL_RISK_TIERS) {
      const resolved = resolveToolRiskTier({ toolId: 'tool-x', declared })
      expect(resolved).toEqual({ riskTier: declared, declared })
      expect('rejected' in resolved).toBe(false)
    }
    expect(resolveToolRiskTier({ toolId: 'tool-x', declared: 'read', overrides: {} })).toEqual({
      riskTier: 'read',
      declared: 'read',
    })
    expect(resolveToolRiskTier({ toolId: 'tool-x', declared: 'read', overrides: { 'tool-y': 'send' } })).toEqual({
      riskTier: 'read',
      declared: 'read',
    })
    expect(resolveToolRiskTier({ toolId: 'tool-x', declared: 'read', overrides: { 'tool-x': 'bogus' } })).toEqual({
      riskTier: 'read',
      declared: 'read',
    })
    expect(resolveToolRiskTier({ toolId: 'tool-x', declared: 'read', overrides: { 'tool-x': 3 } })).toEqual({
      riskTier: 'read',
      declared: 'read',
    })
  })

  it('resolveToolRiskTier：覆盖只升不降，升级生效、降级回落声明并给出 rejected', () => {
    // 升级与同级生效
    expect(resolveToolRiskTier({ toolId: 't', declared: 'read', overrides: { t: 'draft' } })).toEqual({
      riskTier: 'draft',
      declared: 'read',
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'read', overrides: { t: 'write' } })).toEqual({
      riskTier: 'write',
      declared: 'read',
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'read', overrides: { t: 'send' } })).toEqual({
      riskTier: 'send',
      declared: 'read',
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'write', overrides: { t: 'write' } })).toEqual({
      riskTier: 'write',
      declared: 'write',
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'write', overrides: { t: 'send' } })).toEqual({
      riskTier: 'send',
      declared: 'write',
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'draft', overrides: { t: 'write' } })).toEqual({
      riskTier: 'write',
      declared: 'draft',
    })

    // 降级被拒绝：回落声明等级并带 requested/declared
    expect(resolveToolRiskTier({ toolId: 't', declared: 'write', overrides: { t: 'read' } })).toEqual({
      riskTier: 'write',
      declared: 'write',
      rejected: { requested: 'read', declared: 'write' },
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'write', overrides: { t: 'draft' } })).toEqual({
      riskTier: 'write',
      declared: 'write',
      rejected: { requested: 'draft', declared: 'write' },
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'send', overrides: { t: 'write' } })).toEqual({
      riskTier: 'send',
      declared: 'send',
      rejected: { requested: 'write', declared: 'send' },
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'send', overrides: { t: 'read' } })).toEqual({
      riskTier: 'send',
      declared: 'send',
      rejected: { requested: 'read', declared: 'send' },
    })
    expect(resolveToolRiskTier({ toolId: 't', declared: 'draft', overrides: { t: 'read' } })).toEqual({
      riskTier: 'draft',
      declared: 'draft',
      rejected: { requested: 'read', declared: 'draft' },
    })
  })

  it('evaluateToolPolicy：结果恒带有效 riskTier，缺省按 write；send 恒逐次 ask', () => {
    expect(evaluateToolPolicy({ toolId: 't', declared: 'allow' })).toEqual({
      decision: 'allow',
      policyRef: 'policy.declared.allow',
      riskTier: 'write',
    })
    expect(evaluateToolPolicy({ toolId: 't', declared: 'allow', riskTier: 'read' })).toEqual({
      decision: 'allow',
      policyRef: 'policy.declared.allow',
      riskTier: 'read',
    })
    expect(evaluateToolPolicy({ toolId: 't', declared: 'ask', riskTier: 'draft' })).toEqual({
      decision: 'ask',
      policyRef: 'policy.declared.ask',
      riskTier: 'draft',
    })
    expect(evaluateToolPolicy({ toolId: 't', declared: 'allow', riskTier: 'send' })).toEqual({
      decision: 'ask',
      policyRef: 'risk.send',
      riskTier: 'send',
    })
    expect(evaluateToolPolicy({ toolId: 't', declared: 'ask', riskTier: 'send', override: 'allow' })).toEqual({
      decision: 'ask',
      policyRef: 'risk.send',
      riskTier: 'send',
    })
  })
})

describe('1135 内置工具风险等级声明（AC-01）', () => {
  const READ_TOOLS: Array<{ id: string; tool: ToolDefinition }> = [
    { id: SKILL_LOAD_TOOL_ID, tool: SKILL_LOAD_TOOL },
    { id: WORKSPACE_READ_TOOL_ID, tool: WORKSPACE_READ_TOOL },
    { id: READ_DOCUMENT_TOOL_ID, tool: READ_DOCUMENT_TOOL },
    { id: PLAN_ENTER_TOOL_ID, tool: ENTER_PLAN_TOOL },
    { id: PLAN_EXIT_TOOL_ID, tool: EXIT_PLAN_TOOL },
    { id: REPORT_LONG_TASK_UNIT_TOOL_ID, tool: REPORT_LONG_TASK_UNIT_TOOL },
  ]
  const WRITE_TOOLS: Array<{ id: string; tool: ToolDefinition }> = [
    { id: WORKSPACE_WRITE_TOOL_ID, tool: WORKSPACE_WRITE_TOOL },
    ...IMAGE_TOOLS.map((tool) => ({ id: tool.id as string, tool: tool as unknown as ToolDefinition })),
  ]

  it('6 枚只读工具全部声明 riskTier=read 且 id 一一对应', () => {
    expect(READ_TOOLS).toHaveLength(6)
    expect(READ_TOOLS.map(({ id }) => id)).toEqual([
      'skill_load',
      'read_workspace',
      'read_document',
      'enter_plan',
      'exit_plan_mode',
      'report_unit',
    ])
    for (const { id, tool } of READ_TOOLS) {
      expect(tool.id, id).toBe(id)
      expect(tool.riskTier, id).toBe('read')
      expect(tool.policy, id).toBe('allow')
      expect(tool.available, id).toBe(true)
    }
  })

  it('5 枚写入工具（write_article + 4 图像工具）全部声明 riskTier=write', () => {
    expect(WRITE_TOOLS).toHaveLength(5)
    expect(WRITE_TOOLS.map(({ id }) => id).sort()).toEqual([
      'image.archive',
      'image.custom',
      'image.edit',
      'image.t2i',
      'write_article',
    ])
    for (const { id, tool } of WRITE_TOOLS) {
      expect(tool.id, id).toBe(id)
      expect(tool.riskTier, id).toBe('write')
      expect(tool.available, id).toBe(true)
    }

    expect(WORKSPACE_WRITE_TOOL.id).toBe('write_article')
    expect(WORKSPACE_WRITE_TOOL.policy).toBe('ask')
    expect(WORKSPACE_WRITE_TOOL.riskTier).toBe('write')
    expect(IMAGE_TOOLS.map((tool) => tool.id)).toEqual([
      IMAGE_TOOL_IDS.t2i,
      IMAGE_TOOL_IDS.edit,
      IMAGE_TOOL_IDS.archive,
      IMAGE_TOOL_IDS.custom,
    ])
    expect(IMAGE_TOOLS.every((tool) => tool.riskTier === 'write')).toBe(true)
  })

  it('内置声明恰 11 枚，无重复；imageTool 按 id 命中原对象且未知 id 返回 undefined', () => {
    const allIds = [...READ_TOOLS, ...WRITE_TOOLS].map(({ id }) => id)
    expect(allIds).toHaveLength(11)
    expect(new Set(allIds).size).toBe(11)

    for (const image of IMAGE_TOOLS) {
      const found = imageTool(image.id)
      expect(found, image.id).toBe(image)
      expect(found?.riskTier).toBe('write')
    }
    expect(imageTool('image.unknown')).toBeUndefined()
    expect(imageTool('write_article')).toBeUndefined()
    expect(imageTool('')).toBeUndefined()
  })
})
