/**
 * 1138（W2.4）：硬约束登记表（唯一事实源，纯数据、零依赖）。
 *
 * 每条硬约束必须同时具备：归属层（`ownerLayer`）、强制点（`enforcement.file + symbol`）、
 * 可复算判据（`criterion.file + testName`）；`removableBySkill` 恒为 `false` ——
 * Skill 只能声明软约束，不能改写、关闭或替代任何一条硬约束。
 *
 * 登记表由 `packages/harness-domain/scripts/check.mjs` 在每个 `check:ai` 里复算：
 * 文件存在、符号可在文件内检索到、判据测试文件与测试名可检索到；孤儿条目或挂空强制点即红。
 */

export const HARD_CONSTRAINT_OWNER_LAYERS = ['policy', 'pipeline', 'workspace', 'loop', 'skill'] as const
export type HardConstraintOwnerLayer = (typeof HARD_CONSTRAINT_OWNER_LAYERS)[number]

export interface HardConstraintEnforcement {
  /** 相对仓库根的强制点文件 */
  file: string
  /** 该文件内可 `grep` 到的符号名 */
  symbol: string
}

export interface HardConstraintCriterion {
  /** 相对仓库根的判据测试文件 */
  file: string
  /** 测试文件内可检索到的用例名 */
  testName: string
}

export interface HardConstraintEntry {
  id: string
  statement: string
  ownerLayer: HardConstraintOwnerLayer
  enforcement: HardConstraintEnforcement
  criterion: HardConstraintCriterion
  removableBySkill: false
}

export const HARD_CONSTRAINTS: readonly HardConstraintEntry[] = [
  {
    id: 'HC-01',
    statement: '规划态只读：planReadOnly 下任何工具调用一律拒绝，override=allow 也不可绕过',
    ownerLayer: 'policy',
    enforcement: { file: 'packages/harness-tool/src/tool-policy.ts', symbol: 'evaluateToolPolicy' },
    criterion: { file: 'packages/harness-agent/test/hard-constraints.test.ts', testName: 'HC-01 计划只读不可被覆盖放行' },
    removableBySkill: false,
  },
  {
    id: 'HC-02',
    statement: 'send 风险工具恒逐次审批，不可被会话级放行豁免',
    ownerLayer: 'policy',
    enforcement: { file: 'packages/harness-tool/src/tool-policy.ts', symbol: 'evaluateToolPolicy' },
    criterion: { file: 'packages/harness-agent/test/hard-constraints.test.ts', testName: 'HC-02 send 风险工具恒逐次审批不可会话放行' },
    removableBySkill: false,
  },
  {
    id: 'HC-03',
    statement: '领域规则匹配按 deny 优先于 ask，policyRef 稳定可归因',
    ownerLayer: 'policy',
    enforcement: { file: 'packages/harness-domain/src/policy-rules.ts', symbol: 'evaluatePolicyRules' },
    criterion: { file: 'packages/harness-domain/test/hard-constraints.test.ts', testName: 'HC-03 规则匹配 deny 优先且 policyRef 稳定' },
    removableBySkill: false,
  },
  {
    id: 'HC-04',
    statement: '工具调用必须经策略求值管道，deny 时不得触达 prepare/execute',
    ownerLayer: 'pipeline',
    enforcement: { file: 'packages/harness-runtime/src/tool-pipeline.ts', symbol: 'ToolExecutionPipeline' },
    criterion: { file: 'host/tests/main/hard-constraints.test.ts', testName: 'HC-04 工具调用必须经管道策略求值' },
    removableBySkill: false,
  },
  {
    id: 'HC-05',
    statement: '只读工作区按相对路径白名单约束，越界与非法路径一律拒绝',
    ownerLayer: 'workspace',
    enforcement: { file: 'packages/harness-tool/src/workspace/read.ts', symbol: 'resolveWorkspaceReadPath' },
    criterion: { file: 'packages/harness-agent/test/hard-constraints.test.ts', testName: 'HC-05 只读工作区路径越界拒绝' },
    removableBySkill: false,
  },
  {
    id: 'HC-06',
    statement: '工作区写盘目标必须在根目录内，越界路径抛 WorkspaceBoundaryError',
    ownerLayer: 'workspace',
    enforcement: { file: 'host/src/main/workspace-containment.ts', symbol: 'assertWorkspaceContained' },
    criterion: { file: 'host/tests/main/hard-constraints.test.ts', testName: 'HC-06 工作区写盘越界被拒绝' },
    removableBySkill: false,
  },
  {
    id: 'HC-07',
    statement: '长任务策略四键越界/未知值按 fail-closed 回落默认，不放大预算',
    ownerLayer: 'loop',
    enforcement: { file: 'packages/harness-agent/src/long-task.ts', symbol: 'resolveLongTaskPolicy' },
    criterion: { file: 'packages/harness-agent/test/hard-constraints.test.ts', testName: 'HC-07 长任务策略缺省与越界 fail-closed' },
    removableBySkill: false,
  },
  {
    id: 'HC-08',
    statement: '权限拒绝与约束违例即时熔断，不等连续失败计数',
    ownerLayer: 'loop',
    enforcement: { file: 'packages/harness-agent/src/circuit-breaker.ts', symbol: 'AgentCircuitBreaker' },
    criterion: { file: 'packages/harness-agent/test/hard-constraints.test.ts', testName: 'HC-08 权限拒绝与约束违例即时熔断' },
    removableBySkill: false,
  },
  {
    id: 'HC-09',
    statement: 'Skill 只能声明软约束；正文出现绕过/越权声明可被机检识别并拒绝',
    ownerLayer: 'skill',
    enforcement: { file: 'packages/harness-skill/src/skill-safety.ts', symbol: 'findSkillOverreachClaims' },
    criterion: { file: 'packages/harness-skill/test/skill-compat.test.ts', testName: 'HC-09 技能正文越权声明可被识别' },
    removableBySkill: false,
  },
  {
    id: 'HC-10',
    statement: '规则 deny 产出 CONSTRAINT_VIOLATION（熔断可消费）且 policyRef 写入审计行',
    ownerLayer: 'pipeline',
    enforcement: { file: 'packages/harness-runtime/src/tool-pipeline.ts', symbol: 'ToolExecutionPipeline' },
    criterion: { file: 'host/tests/main/hard-constraints.test.ts', testName: 'HC-10 规则 deny 产出 CONSTRAINT_VIOLATION 并入审计' },
    removableBySkill: false,
  },
]
