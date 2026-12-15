import { beforeEach, describe, expect, test, vi } from 'vitest'

/**
 * 1106 AUTH-1 · I-06：读回对账（`policyMismatchOf` / `pushExternalConfirmPolicy(tier, verify)`）。
 *
 * 复位/切账号重推路径（`resetAuthTierMemory()` → `verify = true`）在读成功结算后读回对账：
 * 一致不多推；失配 / 抛错 / `ok:false` / 非法读回逐类只重推 `{ policyOverride: 'ask' }` 一次、
 * 清 `pushedTier` 并记日志；旧桥桩缺 `getExternalConfirmPolicy` 时跳过对账、不额外推送。
 */

const NS = 'soforge.authRunTier'

const mocks = vi.hoisted(() => ({
  setExternalConfirmPolicy: vi.fn(async (_value: unknown) => null),
  readback: undefined as undefined | (() => Promise<unknown>),
  readCalls: 0,
  uid: 'user-1',
  scope: 'ws-alpha',
  rows: new Map<string, Record<string, unknown>>(),
}))

const bridgeOf = () => ({
  setExternalConfirmPolicy: mocks.setExternalConfirmPolicy,
  ...(mocks.readback
    ? {
        getExternalConfirmPolicy: () => {
          mocks.readCalls += 1
          return mocks.readback!()
        },
      }
    : {}),
})

vi.mock('@/runtime/adapters/electron/bridge', () => ({ desktopBridge: () => bridgeOf() }))
vi.mock('@/services/auth', () => ({
  authStore: { get: () => ({ session: mocks.uid ? { user: { id: mocks.uid } } : null }) },
}))
vi.mock('@/services/prefs', () => ({
  prefsService: {
    readPluginValue: (pluginId: string, key: string) =>
      pluginId === NS ? mocks.rows.get(key) : undefined,
    writePluginValue: (pluginId: string, key: string, value: unknown) => {
      if (pluginId !== NS) return
      if (value === undefined) mocks.rows.delete(key)
      else mocks.rows.set(key, value as Record<string, unknown>)
    },
    pluginValues: (pluginId: string) =>
      pluginId === NS ? { ...Object.fromEntries(mocks.rows) } : {},
  },
  readLastWorkspace: () => mocks.scope,
  writeLastWorkspace: () => {},
}))

import {
  policyMismatchOf,
  pruneSessionTiers,
  resetAuthTierMemory,
  writeSessionTier,
} from '@/services/auth-tier-prefs'
import { authTierPolicyOverride } from '@/workspace/authTier'

const pushes = (): unknown[] => mocks.setExternalConfirmPolicy.mock.calls.map((call) => call[0])
const flush = async (): Promise<void> => {
  await new Promise<void>((resolve) => void setTimeout(resolve, 0))
  await new Promise<void>((resolve) => void setTimeout(resolve, 0))
}

let warnCalls = 0

beforeEach(() => {
  mocks.rows.clear()
  mocks.uid = 'user-1'
  mocks.scope = 'ws-alpha'
  mocks.readback = undefined
  mocks.readCalls = 0
  mocks.setExternalConfirmPolicy.mockClear()
  warnCalls = 0
  vi.spyOn(console, 'warn').mockImplementation(() => {
    warnCalls += 1
  })
})

describe('1106 AUTH-1 I-06：policyMismatchOf 对账判据', () => {
  test('相同形状与缺省 reason 视同空串返回 null；override 或 reason 不同返回非空说明串', () => {
    expect(policyMismatchOf({ policyOverride: 'ask' }, { policyOverride: 'ask' })).toBeNull()
    expect(
      policyMismatchOf(
        { policyOverride: 'allow', policyReason: 'auth.tier.full-access' },
        { policyOverride: 'allow', policyReason: 'auth.tier.full-access' },
      ),
    ).toBeNull()
    // 缺省 reason 与空串按同一口径（都视作空）
    expect(policyMismatchOf({ policyOverride: 'allow' }, { policyOverride: 'allow', policyReason: '' })).toBeNull()
    const overrideDiff = policyMismatchOf({ policyOverride: 'ask' }, { policyOverride: 'allow' })
    expect(overrideDiff).toBeTypeOf('string')
    expect(overrideDiff?.length).toBeGreaterThan(0)
    const reasonDiff = policyMismatchOf(
      { policyOverride: 'allow' },
      { policyOverride: 'allow', policyReason: 'auth.tier.full-access' },
    )
    expect(reasonDiff).toBeTypeOf('string')
    expect(reasonDiff?.length).toBeGreaterThan(0)
    const otherReason = policyMismatchOf(
      { policyOverride: 'allow', policyReason: 'a.b' },
      { policyOverride: 'allow', policyReason: 'c.d' },
    )
    expect(otherReason).toBeTypeOf('string')
    expect(otherReason?.length).toBeGreaterThan(0)
  })
})

describe('1106 AUTH-1 I-06：复位重推读回对账', () => {
  test('读回一致时不多推；期望 allow 与读回 allow 同形也一致', async () => {
    const expected = { policyOverride: 'ask' }
    mocks.readback = async () => ({ ok: true, data: { ...expected } })
    resetAuthTierMemory()
    await flush()
    expect(pushes()).toEqual([{ policyOverride: 'ask' }])
    expect(mocks.readCalls).toBe(1)
    expect(warnCalls).toBe(0)

    // allow 期望（工作区默认档 full-access）与读回逐字段一致 ⇒ 不重推
    mocks.rows.set('ws.ws-alpha', { defaultAuthTier: 'full-access', owner: 'user-1' })
    mocks.setExternalConfirmPolicy.mockClear()
    mocks.readCalls = 0
    const fullAccess = authTierPolicyOverride('full-access')
    expect(fullAccess.policyOverride).toBe('allow')
    mocks.readback = async () => ({ ok: true, data: { ...fullAccess } })
    resetAuthTierMemory()
    await flush()
    expect(pushes()).toEqual([fullAccess])
    expect(mocks.readCalls).toBe(1)
    expect(warnCalls).toBe(0)
  })

  test('读回失配、抛错、ok:false、非法形状逐类只重推 ask 一次并记日志（不循环）', async () => {
    const cases: Array<{ name: string; readback: () => Promise<unknown> }> = [
      {
        name: '失配',
        readback: async () => ({ ok: true, data: { policyOverride: 'allow', policyReason: 'auth.tier.full-access' } }),
      },
      {
        name: '抛错',
        readback: async () => {
          throw new Error('ipc failed')
        },
      },
      { name: 'ok:false', readback: async () => ({ ok: false, error: { code: 'unknown', message: 'x' } }) },
      { name: '非法形状', readback: async () => ({ ok: true, data: { policyOverride: 'deny' } }) },
      { name: '非法值类型', readback: async () => ({ ok: true, data: 'ask' }) },
      { name: '非法 reason 类型', readback: async () => ({ ok: true, data: { policyOverride: 'ask', policyReason: 1 } }) },
    ]
    for (const item of cases) {
      mocks.rows.clear()
      mocks.setExternalConfirmPolicy.mockClear()
      mocks.readCalls = 0
      warnCalls = 0
      mocks.readback = item.readback
      resetAuthTierMemory()
      await flush()
      expect(pushes(), `${item.name}：恰好期望推送 + 一次重推 ask`).toEqual([
        { policyOverride: 'ask' },
        { policyOverride: 'ask' },
      ])
      expect(mocks.readCalls, `${item.name}：只读回一次，重推不递归读回`).toBe(1)
      expect(warnCalls, `${item.name}：失配不静默`).toBe(1)
    }
  })

  test('失配重推后 pushedTier 不再冒充已镜像档位（prune 不再把残留档当镜像源多推）', async () => {
    // 载入一枚与复位默认层同档（builtin auto-approve）的会话：若 pushedTier 未清，删它时会误判「删到镜像源」而多推
    mocks.rows.set('session.s-auto', { tier: 'auto-approve', owner: 'user-1' })
    mocks.readback = async () => ({ ok: true, data: { policyOverride: 'allow' } })
    resetAuthTierMemory()
    await flush()
    expect(pushes()).toEqual([{ policyOverride: 'ask' }, { policyOverride: 'ask' }])
    mocks.setExternalConfirmPolicy.mockClear()
    pruneSessionTiers(['s-other'])
    await flush()
    expect(pushes(), 'pushedTier 已清空 ⇒ prune 不把刚删会话的档当作已镜像源').toEqual([])
  })

  test('桥桩缺 getExternalConfirmPolicy 时跳过对账、不额外推送也不读回', async () => {
    mocks.readback = undefined
    resetAuthTierMemory()
    await flush()
    expect(pushes()).toEqual([{ policyOverride: 'ask' }])
    expect(mocks.readCalls).toBe(0)
    expect(warnCalls).toBe(0)
  })

  test('非复位推送（writeSessionTier / 设置页写）不触发读回', async () => {
    mocks.readback = async () => ({ ok: true, data: { policyOverride: 'allow' } })
    writeSessionTier('s1', 'full-access')
    await flush()
    expect(pushes()).toHaveLength(1)
    expect(pushes().at(-1)).toMatchObject({ policyOverride: 'allow' })
    expect(mocks.readCalls).toBe(0)
    expect(warnCalls).toBe(0)
  })
})
