import { render, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, test } from 'vitest'
import type { ExternalConfirmPolicy } from '@desktop/shared/ipc'
import { ExternalConfirmPolicyBadge } from '@/components/settings/ExternalConfirmPolicyBadge'

/**
 * 1106 AUTH-1 · I-06：只读徽标四态与六语五键（DOM 结构判据）。
 *
 * 徽标只经桥面 `getExternalConfirmPolicy` 读回：一致显 `policyAsk`/`policyAllow`、失配显
 * `policyMismatch`、读回失败／无桥／`ok:false`／超时／非法值显 `policyUnknown`（失败态不得显已生效文案）；
 * 容器内零控件；六语 `externalConfirm.policy*` 五键非空且键集合一致，`settings.modes` 仍缺省。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const
const POLICY_KEYS = ['policyTitle', 'policyAsk', 'policyAllow', 'policyMismatch', 'policyUnknown'] as const
const PANEL = join(ROOT, 'apps/desktop/src/renderer/src/components/settings/SettingsGeneralPanel.tsx')
const BADGE = join(ROOT, 'apps/desktop/src/renderer/src/components/settings/ExternalConfirmPolicyBadge.tsx')

function desktopJson(locale: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(join(ROOT, `apps/desktop/src/renderer/src/locales/${locale}/desktop.json`), 'utf8'),
  ) as Record<string, unknown>
}

function externalCopy(locale: string): Record<string, string> {
  return (desktopJson(locale).externalConfirm ?? {}) as Record<string, string>
}

const ZH = externalCopy('zh-CN')

function setBridge(getExternalConfirmPolicy?: unknown): void {
  if (getExternalConfirmPolicy === undefined) {
    delete (window as unknown as Record<string, unknown>).soforgeDesktop
    return
  }
  Object.defineProperty(window, 'soforgeDesktop', {
    value: { getExternalConfirmPolicy },
    configurable: true,
  })
}

function badgeOf(container: HTMLElement): HTMLElement {
  const badge = container.querySelector('.settings-external-confirm-policy-badge') as HTMLElement | null
  expect(badge, '徽标容器缺失').not.toBeNull()
  return badge!
}

function expectNoControls(badge: HTMLElement): void {
  expect(badge.querySelectorAll('button')).toHaveLength(0)
  expect(badge.querySelectorAll('input')).toHaveLength(0)
  expect(badge.querySelectorAll('select')).toHaveLength(0)
  expect(badge.querySelectorAll('textarea')).toHaveLength(0)
  expect(badge.querySelectorAll('[role="switch"]')).toHaveLength(0)
}

afterEach(() => {
  setBridge()
})

describe('1106 AUTH-1 I-06：只读徽标四态与无控件', () => {
  test('读回一致：ask 与 allow 各显对应已生效文案，容器内零控件', async () => {
    const cases: Array<{
      expected: ExternalConfirmPolicy
      readback: unknown
      copyKey: 'policyAsk' | 'policyAllow'
    }> = [
      {
        expected: { policyOverride: 'ask' },
        readback: { ok: true, data: { policyOverride: 'ask' } },
        copyKey: 'policyAsk',
      },
      {
        expected: { policyOverride: 'allow', policyReason: 'auth.tier.full-access' },
        readback: { ok: true, data: { policyOverride: 'allow', policyReason: 'auth.tier.full-access' } },
        copyKey: 'policyAllow',
      },
    ]
    for (const item of cases) {
      setBridge(async () => item.readback)
      const { container, unmount } = render(<ExternalConfirmPolicyBadge expected={item.expected} />)
      const badge = badgeOf(container)
      await waitFor(() => expect(badge.textContent).toContain(ZH[item.copyKey]))
      expect(badge.textContent).toContain(ZH.policyTitle)
      expect(badge.textContent).not.toContain(ZH.policyUnknown)
      expectNoControls(badge)
      unmount()
    }
  })

  test('读回失配显 policyMismatch（期望 allow／读到 ask 与反向均判失配）', async () => {
    const cases: Array<{ expected: ExternalConfirmPolicy; readback: unknown }> = [
      {
        expected: { policyOverride: 'allow', policyReason: 'auth.tier.full-access' },
        readback: { ok: true, data: { policyOverride: 'ask' } },
      },
      {
        expected: { policyOverride: 'ask' },
        readback: { ok: true, data: { policyOverride: 'allow', policyReason: 'auth.tier.full-access' } },
      },
    ]
    for (const item of cases) {
      setBridge(async () => item.readback)
      const { container, unmount } = render(<ExternalConfirmPolicyBadge expected={item.expected} />)
      const badge = badgeOf(container)
      await waitFor(() => expect(badge.textContent).toContain(ZH.policyMismatch))
      expect(badge.textContent).not.toContain(ZH.policyAsk)
      expect(badge.textContent).not.toContain(ZH.policyAllow)
      expectNoControls(badge)
      unmount()
    }
  })

  test('读回失败（无桥／抛错／ok:false／非法值／超时）显 policyUnknown，不显已生效文案', async () => {
    const failureCases: Array<{ name: string; bridge?: unknown; timeoutMs?: number }> = [
      { name: '无桥', bridge: undefined },
      {
        name: '同步抛错',
        bridge: () => {
          throw new Error('bridge failed')
        },
      },
      { name: '异步失败', bridge: () => Promise.reject(new Error('ipc failed')) },
      { name: 'ok:false', bridge: async () => ({ ok: false, error: { code: 'unknown', message: 'x' } }) },
      { name: '非法 override', bridge: async () => ({ ok: true, data: { policyOverride: 'deny' } }) },
      { name: 'data 非对象', bridge: async () => ({ ok: true, data: 'ask' }) },
      { name: 'data 为数组', bridge: async () => ({ ok: true, data: [] }) },
      { name: '超时', bridge: () => new Promise(() => {}), timeoutMs: 5 },
    ]
    for (const item of failureCases) {
      setBridge(item.bridge)
      const { container, unmount } = render(
        <ExternalConfirmPolicyBadge expected={{ policyOverride: 'ask' }} timeoutMs={item.timeoutMs} />,
      )
      const badge = badgeOf(container)
      await waitFor(() => expect(badge.textContent, item.name).toContain(ZH.policyUnknown))
      expect(badge.textContent, item.name).not.toContain(ZH.policyAsk)
      expect(badge.textContent, item.name).not.toContain(ZH.policyAllow)
      expect(badge.textContent, item.name).not.toContain(ZH.policyMismatch)
      expectNoControls(badge)
      unmount()
    }
  })
})

describe('1106 AUTH-1 I-06：挂载与六语五键', () => {
  test('设置页外部确认段挂载只读徽标；徽标只读不写、不绕经 services/desktop 取数', () => {
    const panel = readFileSync(PANEL, 'utf8')
    expect(panel).toContain("import { ExternalConfirmPolicyBadge } from './ExternalConfirmPolicyBadge'")
    expect(panel).toContain('<ExternalConfirmPolicyBadge />')
    const badge = readFileSync(BADGE, 'utf8')
    expect(badge).toContain('getExternalConfirmPolicy')
    expect(badge).toContain('policyMismatchOf')
    expect(badge).toContain('settings-external-confirm-policy-badge')
    expect(badge).toContain("externalConfirm.policyTitle")
    expect(badge).toContain("externalConfirm.policyAsk")
    expect(badge).toContain("externalConfirm.policyAllow")
    expect(badge).toContain("externalConfirm.policyMismatch")
    expect(badge).toContain("externalConfirm.policyUnknown")
    expect(badge).not.toContain('setExternalConfirmPolicy')
    expect(badge).not.toContain('services/desktop')
  })

  test('六语 externalConfirm.policy* 五键非空且键集合一致；settings.modes 仍缺省', () => {
    const reference = [...POLICY_KEYS].sort()
    for (const locale of LOCALES) {
      const json = desktopJson(locale)
      const external = externalCopy(locale)
      expect(
        POLICY_KEYS.filter((key) => key in external).sort(),
        `${locale} 缺 policy* 键`,
      ).toEqual(reference)
      for (const key of POLICY_KEYS) {
        expect(typeof external[key], `${locale}.${key} 非字符串`).toBe('string')
        expect(external[key].trim().length, `${locale}.${key} 空白`).toBeGreaterThan(1)
      }
      expect((json.settings as Record<string, unknown> | undefined)?.modes, `${locale} settings.modes 仍缺省`).toBeUndefined()
    }
  })
})
