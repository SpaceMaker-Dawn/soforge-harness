import { useEffect, useState } from 'react'
import { EXTERNAL_CONFIRM_POLICIES, type ExternalConfirmPolicy } from '@desktop/shared/ipc'
import { useI18n } from '@/i18n'
import { desktopBridge } from '@/runtime/adapters/electron/bridge'
import { policyMismatchOf, resolveEffectiveTier } from '@/services/auth-tier-prefs'
import { authTierPolicyOverride } from '@/workspace/authTier'

/**
 * 1106 AUTH-1：外部确认策略只读徽标。
 *
 * 只经桥面 `getExternalConfirmPolicy()` 读回宿主位与期望策略值对账，不做任何写入；
 * 读回失败／无桥／`ok:false`／超时／非法值一律按未知显示，不抛到渲染树，也不显已生效文案。
 */

type BadgeState = 'ask' | 'allow' | 'mismatch' | 'unknown'

const DEFAULT_READBACK_TIMEOUT_MS = 3000

export interface ExternalConfirmPolicyBadgeProps {
  /** 期望策略值；缺省按当下生效授权档解析（只读） */
  expected?: ExternalConfirmPolicy
  /** 读回等待上限（毫秒）；超时按未知显示 */
  timeoutMs?: number
}

function expectedPolicyFromEffectiveTier(): ExternalConfirmPolicy {
  const product = authTierPolicyOverride(resolveEffectiveTier(null).tier)
  return product.policyOverride === 'allow'
    ? { policyOverride: 'allow', ...(product.policyReason ? { policyReason: product.policyReason } : {}) }
    : { policyOverride: 'ask' }
}

function readbackPolicyOf(result: unknown): ExternalConfirmPolicy | null {
  if (!result || typeof result !== 'object') return null
  const envelope = result as { ok?: unknown; data?: unknown }
  if (envelope.ok !== true || !envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
    return null
  }
  const raw = envelope.data as { policyOverride?: unknown; policyReason?: unknown }
  if (
    typeof raw.policyOverride !== 'string' ||
    !(EXTERNAL_CONFIRM_POLICIES as readonly string[]).includes(raw.policyOverride)
  ) {
    return null
  }
  if (raw.policyReason !== undefined && typeof raw.policyReason !== 'string') return null
  const policyOverride = raw.policyOverride as ExternalConfirmPolicy['policyOverride']
  return raw.policyReason === undefined
    ? { policyOverride }
    : { policyOverride, policyReason: raw.policyReason }
}

export function ExternalConfirmPolicyBadge({
  expected,
  timeoutMs = DEFAULT_READBACK_TIMEOUT_MS,
}: ExternalConfirmPolicyBadgeProps) {
  const { t } = useI18n()
  const [state, setState] = useState<BadgeState>('unknown')
  const expectedOverride = expected?.policyOverride
  const expectedReason = expected?.policyReason

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = async (): Promise<unknown> => {
      const bridge = desktopBridge()
      if (!bridge || typeof bridge.getExternalConfirmPolicy !== 'function') {
        throw new Error('readback unavailable')
      }
      return bridge.getExternalConfirmPolicy()
    }
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('readback timeout')), timeoutMs)
    })
    Promise.race([read(), timeout])
      .then((result) => {
        if (cancelled) return
        const actual = readbackPolicyOf(result)
        if (!actual) {
          setState('unknown')
          return
        }
        const expectedValue: ExternalConfirmPolicy =
          expectedOverride === undefined
            ? expectedPolicyFromEffectiveTier()
            : expectedOverride === 'allow'
              ? { policyOverride: 'allow', ...(expectedReason ? { policyReason: expectedReason } : {}) }
              : { policyOverride: 'ask' }
        if (policyMismatchOf(expectedValue, actual) !== null) {
          setState('mismatch')
          return
        }
        setState(actual.policyOverride === 'allow' ? 'allow' : 'ask')
      })
      .catch(() => {
        if (!cancelled) setState('unknown')
      })
    return () => {
      cancelled = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [expectedOverride, expectedReason, timeoutMs])

  const copyKey =
    state === 'ask'
      ? 'externalConfirm.policyAsk'
      : state === 'allow'
        ? 'externalConfirm.policyAllow'
        : state === 'mismatch'
          ? 'externalConfirm.policyMismatch'
          : 'externalConfirm.policyUnknown'

  return (
    <div className="settings-external-confirm-policy-badge" data-policy-state={state}>
      <span className="settings-external-confirm-policy-title">{t('externalConfirm.policyTitle')}</span>
      <span className="settings-external-confirm-policy-value">{t(copyKey)}</span>
    </div>
  )
}
