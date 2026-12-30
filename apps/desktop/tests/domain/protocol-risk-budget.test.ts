import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import {
  DEFAULT_APP_CONFIG,
  RISK_TIER_VALUES,
  isRiskTierValue,
  mergeAppConfigs,
  normalizeAppConfigPatch,
  toPublicAppConfig,
  type AgentRunSnapshot,
  type AgentRunUsage,
  type AppConfigPatch,
  type RiskTierValue,
  type ToolApprovalRequest,
} from '@soforge/harness-protocol'
import {
  RISK_TIER_VALUES as SHARED_RISK_TIER_VALUES,
  type ToolApprovalRequest as DesktopSharedToolApprovalRequest,
} from '@desktop/shared/ipc'

/**
 * 1135 I-01 / I-02 协议与配置归一化：
 * - AC-01 协议侧风险等级词表 `RISK_TIER_VALUES` / `isRiskTierValue`；
 * - AC-02 配置归一化（`approval.timeoutMs` / `run.maxTokens` / `run.maxDurationMs` / `tools.riskTier`）与深合并；
 * - AC-05 回归：`run.maxTurns` 被忽略（回合轴只归 `longTask.maxTurns`）；
 * - AC-08 `AgentRunUsage` 形制与 `AgentRunSnapshot` 11 字段锁。
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

describe('1135 AC-01 · 协议风险等级词表', () => {
  test('RISK_TIER_VALUES 恰为 read/draft/write/send 四值闭集，且 @desktop/shared/ipc 再导出同源', () => {
    expect(RISK_TIER_VALUES).toEqual(['read', 'draft', 'write', 'send'])
    expect(SHARED_RISK_TIER_VALUES).toBe(RISK_TIER_VALUES)
    const tiers: RiskTierValue[] = [...RISK_TIER_VALUES]
    expect(tiers).toEqual(['read', 'draft', 'write', 'send'])
  })

  test('isRiskTierValue 只放行四值原字面；空串/大小写/空白/非字符串一律 false', () => {
    for (const value of RISK_TIER_VALUES) {
      expect(isRiskTierValue(value), value).toBe(true)
    }
    for (const value of [
      '',
      'READ',
      'Write',
      'SEND',
      'read ',
      ' send',
      'write\t',
      ' read',
      'unknown',
      'draftt',
      null,
      undefined,
      0,
      1,
      true,
      {},
      [],
    ]) {
      expect(isRiskTierValue(value), String(value)).toBe(false)
    }
  })

  test('ToolApprovalRequest 携带 riskTier / sessionGrantAllowed 可选字段（含 @desktop/shared/ipc 再导出可赋值）', () => {
    const approval: ToolApprovalRequest = {
      requestId: 'approval-1',
      toolId: 'mail.send',
      toolName: '发送邮件',
      reason: 'policy.ask',
      riskTier: 'send',
      sessionGrantAllowed: false,
    }
    expect(approval.riskTier).toBe('send')
    expect(approval.sessionGrantAllowed).toBe(false)
    const legacy: ToolApprovalRequest = {
      requestId: 'approval-2',
      toolId: 'image.t2i',
      toolName: '文生图工作流',
      reason: 'policy.ask',
    }
    expect(legacy.riskTier).toBeUndefined()
    expect(legacy.sessionGrantAllowed).toBeUndefined()
    // @desktop/shared/ipc 是 `export * from '@soforge/harness-protocol'` 的薄转发：
    // 同一请求对象可按再导出类型原样赋值（字段缺失即编译期红）。
    const viaShared: DesktopSharedToolApprovalRequest = approval
    expect(viaShared.riskTier).toBe('send')
    expect(viaShared.sessionGrantAllowed).toBe(false)
  })
})

describe('1135 AC-08 · 用量快照类型与 11 字段锁', () => {
  test('AgentRunUsage 最小形状与可选 token 字段可构造，AgentRunSnapshot.usage 可挂载', () => {
    const minimal: AgentRunUsage = { turns: 1 }
    const withDuration: AgentRunUsage = { turns: 1, durationMs: 0 }
    const full: AgentRunUsage = { turns: 3, promptTokens: 120, completionTokens: 45, durationMs: 980 }
    expect(minimal.turns).toBe(1)
    expect(withDuration).toEqual({ turns: 1, durationMs: 0 })
    expect(full).toEqual({ turns: 3, promptTokens: 120, completionTokens: 45, durationMs: 980 })

    const snapshot: AgentRunSnapshot = {
      agentRunId: 'run-1',
      presetId: 'agent-novelist',
      status: 'succeeded',
      steps: [],
      usage: full,
    }
    expect(snapshot.usage).toBe(full)
    expect(snapshot.usage?.turns).toBe(3)
    expect(snapshot.usage?.promptTokens).toBe(120)
    expect(snapshot.usage?.completionTokens).toBe(45)
    expect(snapshot.usage?.durationMs).toBe(980)
  })

  test('AgentRunSnapshot 接口恰 11 个成员键且含 usage（源码文本锁，字段只增不删）', () => {
    const source = readFileSync(join(ROOT, 'packages/harness-protocol/src/index.ts'), 'utf8')
    const start = source.indexOf('export interface AgentRunSnapshot {')
    expect(start, '找不到 export interface AgentRunSnapshot').toBeGreaterThanOrEqual(0)
    const bodyStart = source.indexOf('{', start) + 1
    const end = source.indexOf('\n}', bodyStart)
    expect(end).toBeGreaterThan(bodyStart)
    const cleaned = source
      .slice(bodyStart, end)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
    const keys = [...cleaned.matchAll(/^\s*([A-Za-z_$][\w$]*)\??\s*:/gm)].map((match) => match[1])
    expect(keys).toHaveLength(11)
    expect(new Set(keys).size).toBe(11)
    expect(keys).toContain('usage')
    for (const field of [
      'agentRunId',
      'presetId',
      'status',
      'steps',
      'outputs',
      'error',
      'queuePosition',
      'terminationReason',
      'verifierId',
      'evidence',
    ]) {
      expect(keys, `快照缺既有字段 ${field}`).toContain(field)
    }
  })
})

describe('1135 AC-02/AC-05 · 配置归一化与合并', () => {
  test('DEFAULT_APP_CONFIG 三节默认值：approval/run/tools', () => {
    expect(DEFAULT_APP_CONFIG.approval).toEqual({ timeoutMs: 300_000 })
    expect(DEFAULT_APP_CONFIG.run).toEqual({})
    expect(DEFAULT_APP_CONFIG.tools).toEqual({ riskTier: {} })
    expect('maxTurns' in DEFAULT_APP_CONFIG.run).toBe(false)
  })

  test('approval.timeoutMs 闭区间 1–86,400,000 接受，越界/非整数/非数字/NaN 丢弃且空对象不产出', () => {
    const timeout = (value: unknown) =>
      normalizeAppConfigPatch({ approval: { timeoutMs: value } }).approval?.timeoutMs
    for (const good of [1, 86_400_000, 300_000]) {
      expect(timeout(good), String(good)).toBe(good)
    }
    for (const bad of [0, -1, 86_400_001, 1.5, NaN, Infinity, 'abc', '', null, undefined, true, {}, []]) {
      expect(timeout(bad), String(bad)).toBeUndefined()
    }
    // 非法值整键丢弃：approval 过滤后为空 ⇒ 不产出 approval 节
    expect(normalizeAppConfigPatch({ approval: { timeoutMs: 0 } })).toEqual({})
    expect(normalizeAppConfigPatch({ approval: { timeoutMs: 86_400_001 } })).toEqual({})
    expect(normalizeAppConfigPatch({ approval: { timeoutMs: 1.5 } })).toEqual({})
    expect(normalizeAppConfigPatch({ approval: {} })).toEqual({})
  })

  test('run.maxTokens 闭区间 1–1,000,000,000、run.maxDurationMs 闭区间 1–86,400,000；非法值丢弃', () => {
    const tokens = (value: unknown) => normalizeAppConfigPatch({ run: { maxTokens: value } }).run?.maxTokens
    expect(tokens(1)).toBe(1)
    expect(tokens(1_000_000_000)).toBe(1_000_000_000)
    for (const bad of [0, -1, 1_000_000_001, 1.5, NaN, Infinity, 'abc', null, undefined, {}, []]) {
      expect(tokens(bad), String(bad)).toBeUndefined()
    }
    const duration = (value: unknown) =>
      normalizeAppConfigPatch({ run: { maxDurationMs: value } }).run?.maxDurationMs
    expect(duration(1)).toBe(1)
    expect(duration(86_400_000)).toBe(86_400_000)
    for (const bad of [0, -1, 86_400_001, 1.5, NaN, Infinity, 'abc', null, undefined, {}, []]) {
      expect(duration(bad), String(bad)).toBeUndefined()
    }
    expect(normalizeAppConfigPatch({ run: { maxTokens: 0 } })).toEqual({})
    expect(normalizeAppConfigPatch({ run: { maxDurationMs: 1.5 } })).toEqual({})
    expect(normalizeAppConfigPatch({ run: {} })).toEqual({})
    expect(normalizeAppConfigPatch({ run: { maxTokens: 100, maxDurationMs: 2_000 } })).toEqual({
      run: { maxTokens: 100, maxDurationMs: 2_000 },
    })
  })

  test('AC-05 回归：run.maxTurns 被归一化忽略，不产出（回合轴仍归预设 longTask.maxTurns）', () => {
    expect(normalizeAppConfigPatch({ run: { maxTurns: 12 } })).toEqual({})
    const mixed = normalizeAppConfigPatch({ run: { maxTurns: 12, maxTokens: 50 } })
    expect(mixed).toEqual({ run: { maxTokens: 50 } })
    expect('maxTurns' in (mixed.run ?? {})).toBe(false)
    const merged = mergeAppConfigs(mixed)
    expect(merged.run).toEqual({ maxTokens: 50 })
    expect('maxTurns' in merged.run).toBe(false)
  })

  test('tools.riskTier 只收合法四值、键 trim 非空；过滤后空 map 不产出 tools 节', () => {
    const patch = normalizeAppConfigPatch({
      tools: {
        riskTier: {
          write_article: 'send',
          ' image.t2i ': 'write',
          read_tool: 'read',
          draft_tool: 'draft',
          bad_value: 'WRITE',
          numeric_value: 1,
          null_value: null,
          '   ': 'send',
          '': 'read',
        },
      },
    })
    expect(patch).toEqual({
      tools: {
        riskTier: {
          write_article: 'send',
          'image.t2i': 'write',
          read_tool: 'read',
          draft_tool: 'draft',
        },
      },
    })
    expect(normalizeAppConfigPatch({ tools: { riskTier: {} } })).toEqual({})
    expect(normalizeAppConfigPatch({ tools: { riskTier: { x: 'bogus', ' ': 'send' } } })).toEqual({})
    expect(normalizeAppConfigPatch({ tools: { riskTier: 'send' } })).toEqual({})
    expect(normalizeAppConfigPatch({ tools: {} })).toEqual({})
  })

  test('mergeAppConfigs：默认 + 补丁合并；tools.riskTier 按键合并（不整表替换）且默认不被原地改', () => {
    const patchOne: AppConfigPatch = {
      approval: { timeoutMs: 120_000 },
      run: { maxTokens: 1_000 },
      tools: { riskTier: { write_article: 'send' } },
    }
    const patchTwo: AppConfigPatch = {
      tools: { riskTier: { 'image.t2i': 'read', write_article: 'write' } },
    }
    const merged = mergeAppConfigs(patchOne, patchTwo)
    expect(merged.approval.timeoutMs).toBe(120_000)
    expect(merged.run).toEqual({ maxTokens: 1_000 })
    expect(merged.tools.riskTier).toEqual({ write_article: 'write', 'image.t2i': 'read' })
    // 未给 patch 的节保持默认
    const onlyTools = mergeAppConfigs({ tools: { riskTier: { a: 'read' } } })
    expect(onlyTools.approval.timeoutMs).toBe(300_000)
    expect(onlyTools.run).toEqual({})
    // 默认对象没有被原地改
    expect(DEFAULT_APP_CONFIG.tools.riskTier).toEqual({})
    expect(DEFAULT_APP_CONFIG.approval).toEqual({ timeoutMs: 300_000 })
    expect(DEFAULT_APP_CONFIG.run).toEqual({})
    // 合并产物是新对象，不与默认/patch 共享引用
    const fresh = mergeAppConfigs()
    expect(fresh).not.toBe(DEFAULT_APP_CONFIG)
    expect(fresh.approval).not.toBe(DEFAULT_APP_CONFIG.approval)
    expect(fresh.run).not.toBe(DEFAULT_APP_CONFIG.run)
    expect(fresh.tools).not.toBe(DEFAULT_APP_CONFIG.tools)
    expect(fresh.tools.riskTier).not.toBe(DEFAULT_APP_CONFIG.tools.riskTier)
    expect(merged.tools.riskTier).not.toBe(patchOne.tools!.riskTier)
    // 改合并产物不回写默认，也不污染下一次合并
    merged.tools.riskTier.mutated = 'send'
    expect(DEFAULT_APP_CONFIG.tools.riskTier).toEqual({})
    expect(mergeAppConfigs().tools.riskTier).toEqual({})
  })

  test('toPublicAppConfig 不暴露 approval/run/tools 三节（序列化后无 timeoutMs/riskTier/maxTokens）', () => {
    const config = mergeAppConfigs({
      approval: { timeoutMs: 120_000 },
      run: { maxTokens: 500, maxDurationMs: 9_000 },
      tools: { riskTier: { write_article: 'send' } },
    })
    const publicConfig = toPublicAppConfig(config)
    expect(Object.keys(publicConfig).sort()).toEqual(['backend', 'comfy', 'llm', 'schema'])
    expect('approval' in publicConfig).toBe(false)
    expect('run' in publicConfig).toBe(false)
    expect('tools' in publicConfig).toBe(false)
    const json = JSON.stringify(publicConfig)
    expect(json).not.toContain('timeoutMs')
    expect(json).not.toContain('riskTier')
    expect(json).not.toContain('maxTokens')
    expect(json).not.toContain('maxDurationMs')
    // 密钥同样不进投影
    expect((publicConfig.llm as unknown as Record<string, unknown>).apiKey).toBeUndefined()
  })
})
