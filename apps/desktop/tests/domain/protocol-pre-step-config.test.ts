import { describe, expect, test } from 'vitest'
import {
  DEFAULT_APP_CONFIG,
  mergeAppConfigs,
  normalizeAppConfigPatch,
  toPublicAppConfig,
} from '@soforge/harness-protocol'

/**
 * 1136 I-02：`agent.preStepTimeoutMs` 配置归一化、默认值、合并与公版投影边界。
 */
describe('1136 配置 agent.preStepTimeoutMs', () => {
  test('默认 50；合并生成新对象；渲染层投影不含 agent 段', () => {
    expect(DEFAULT_APP_CONFIG.agent.preStepTimeoutMs).toBe(50)
    const fresh = mergeAppConfigs({})
    expect(fresh.agent.preStepTimeoutMs).toBe(50)
    expect(fresh.agent).not.toBe(DEFAULT_APP_CONFIG.agent)
    expect('agent' in toPublicAppConfig(fresh)).toBe(false)
  })

  test('归一化：接受 1–10000 的整数，非法值整键丢弃回落默认', () => {
    expect(normalizeAppConfigPatch({ agent: { preStepTimeoutMs: 120 } })).toEqual({
      agent: { preStepTimeoutMs: 120 },
    })
    expect(normalizeAppConfigPatch({ agent: { preStepTimeoutMs: 1 } })).toEqual({
      agent: { preStepTimeoutMs: 1 },
    })
    expect(normalizeAppConfigPatch({ agent: { preStepTimeoutMs: 10_000 } })).toEqual({
      agent: { preStepTimeoutMs: 10_000 },
    })
    for (const bad of [0, -1, 10_001, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 'abc', '', null, {}, []]) {
      expect(normalizeAppConfigPatch({ agent: { preStepTimeoutMs: bad } }), `${String(bad)} 应被丢弃`).toEqual({})
    }
    // 与既有 agent 数值键混合：合法键保留、非法键不产出
    expect(normalizeAppConfigPatch({ agent: { historyRounds: 4, preStepTimeoutMs: 80 } })).toEqual({
      agent: { historyRounds: 4, preStepTimeoutMs: 80 },
    })
  })

  test('合并覆盖：后写者覆盖，缺省保留前值，不污染默认', () => {
    const merged = mergeAppConfigs({ agent: { preStepTimeoutMs: 80 } }, { agent: { preStepTimeoutMs: 200 } })
    expect(merged.agent.preStepTimeoutMs).toBe(200)
    expect(mergeAppConfigs({ agent: { preStepTimeoutMs: 80 } }, {}).agent.preStepTimeoutMs).toBe(80)
    expect(mergeAppConfigs({}).agent.preStepTimeoutMs).toBe(50)
    expect(DEFAULT_APP_CONFIG.agent.preStepTimeoutMs).toBe(50)
  })
})
