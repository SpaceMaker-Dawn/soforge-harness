import { describe, expect, test } from 'vitest'
import {
  DEFAULT_APP_CONFIG,
  normalizeAppConfigPatch,
  mergeAppConfigs,
  toPublicAppConfig,
} from '@soforge/harness-protocol'

/**
 * 1138（W2.4）：`policy.rules` 配置段归一化、非法条目丢弃与层级合并（只增配置段）。
 */
const validRule = {
  id: 'no-send-mail',
  version: '1.0.0',
  owner: 'governance',
  severity: 'hard',
  effect: 'deny',
  match: { toolId: 'mail.send' },
  message: '禁止发送外部邮件',
  citation: 'SEC-03',
}

describe('1138 policy.rules 配置', () => {
  test('默认配置含 policy.rules 空表；toPublicAppConfig 不暴露 policy', () => {
    expect(DEFAULT_APP_CONFIG.policy).toEqual({ rules: [] })
    const publicConfig = toPublicAppConfig({ ...DEFAULT_APP_CONFIG })
    expect('policy' in publicConfig).toBe(false)
  })

  test('合法规则归一化保留字段（含可选 policyRef）；非法条目整条丢弃，合法条仍生效', () => {
    const patch = normalizeAppConfigPatch({
      policy: {
        rules: [
          validRule,
          { ...validRule, id: 'with-ref', policyRef: 'rule.custom-ref' },
          { ...validRule, id: '', },
          { ...validRule, id: 'missing-message', message: '  ' },
          { ...validRule, id: 'bad-severity', severity: 'soft' },
          { ...validRule, id: 'bad-effect', effect: 'allow' },
          { ...validRule, id: 'empty-match', match: {} },
          { ...validRule, id: 'bad-risk', match: { riskTier: 'root' } },
          'not-an-object',
        ],
      },
      // 非数组的 rules 不产生 patch
      schema: 2,
    })
    expect(patch.schema).toBe(2)
    expect(patch.policy?.rules).toHaveLength(2)
    expect(patch.policy?.rules?.[0]).toEqual(validRule)
    expect(patch.policy?.rules?.[1]).toEqual({ ...validRule, id: 'with-ref', policyRef: 'rule.custom-ref' })

    const nonArray = normalizeAppConfigPatch({ policy: { rules: 'nope' } })
    expect(nonArray.policy).toBeUndefined()
  })

  test('层级合并：patch 提供 policy.rules 时替换（空数组可清空）；未提供时保留基线', () => {
    const base = mergeAppConfigs(
      DEFAULT_APP_CONFIG,
      normalizeAppConfigPatch({ policy: { rules: [validRule] } }),
    )
    expect(base.policy.rules).toHaveLength(1)
    expect(base.policy.rules[0]!.id).toBe('no-send-mail')

    const untouched = mergeAppConfigs(base, normalizeAppConfigPatch({ schema: 2 }))
    expect(untouched.policy.rules).toHaveLength(1)

    const replaced = mergeAppConfigs(
      base,
      normalizeAppConfigPatch({ policy: { rules: [{ ...validRule, id: 'replacement' }] } }),
    )
    expect(replaced.policy.rules.map((rule) => rule.id)).toEqual(['replacement'])

    const cleared = mergeAppConfigs(base, normalizeAppConfigPatch({ policy: { rules: [] } }))
    expect(cleared.policy.rules).toEqual([])
  })
})
