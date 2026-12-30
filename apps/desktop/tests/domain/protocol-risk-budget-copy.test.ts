import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * 1135 I-09 / AC-09（文案半边）：三语词条实字面锁。
 *
 * - `workspace.json` 的 `tools.approval.sendNotice` 由 `ToolApprovalDialog` 在 send 请求上渲染；
 * - `desktop.json` 的 `externalConfirm.wait5m` / `wait2m` 由 1135 D-03 从「取消」改为「超时」口径，
 *   与工具审批桥超时结算 `{ outcome: 'unavailable', reason: 'timeout' }` 对齐。
 *
 * 断言针对这两个键的**取值本身**，不做全文扫描，避免误伤别的键。
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const LOCALES = ['zh-CN', 'en-US', 'ko-KR'] as const

function readJson(rel: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(ROOT, rel), 'utf8')) as Record<string, unknown>
}

function dig(value: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (!acc || typeof acc !== 'object') return undefined
    return (acc as Record<string, unknown>)[key]
  }, value)
}

/** 实施方案 §3.6 的定稿实字面 */
const SEND_NOTICE: Record<(typeof LOCALES)[number], string> = {
  'zh-CN': '发送类工具每次调用都需要单独确认，不能设为本次会话允许。',
  'en-US': 'Send-type tools require confirmation on every call and cannot be allowed for the session.',
  'ko-KR': '전송형 도구는 호출할 때마다 매번 확인해야 하며 세션 허용으로 설정할 수 없습니다.',
}

const WAIT_COPY: Record<(typeof LOCALES)[number], { wait5m: string; wait2m: string }> = {
  'zh-CN': { wait5m: '等待 5 分钟后超时', wait2m: '等待 2 分钟后超时' },
  'en-US': { wait5m: 'Time out after 5 minutes', wait2m: 'Time out after 2 minutes' },
  'ko-KR': { wait5m: '5분 대기 후 시간 초과', wait2m: '2분 대기 후 시간 초과' },
}

/** 旧版「取消」语义：只在这两个键的取值上反证，不全文扫 */
const OLD_CANCEL_WORD: Record<(typeof LOCALES)[number], RegExp> = {
  'zh-CN': /取消/,
  'en-US': /cancel/i,
  'ko-KR': /취소/,
}

describe('1135 AC-09 · 三语审批与外部确认超时文案', () => {
  test('三语 workspace.json 的 tools.approval.sendNotice 等于实施方案 §3.6 实字面且非空', () => {
    for (const locale of LOCALES) {
      const json = readJson(`apps/desktop/src/renderer/src/locales/${locale}/workspace.json`)
      const value = dig(json, 'tools.approval.sendNotice')
      expect(typeof value, `${locale} 缺 tools.approval.sendNotice`).toBe('string')
      expect(value, `${locale}.tools.approval.sendNotice`).toBe(SEND_NOTICE[locale])
    }
  })

  test('三语 desktop.json 的 externalConfirm.wait5m/wait2m 为「超时」实字面且不再含旧「取消」语义', () => {
    for (const locale of LOCALES) {
      const json = readJson(`apps/desktop/src/renderer/src/locales/${locale}/desktop.json`)
      for (const key of ['wait5m', 'wait2m'] as const) {
        const value = dig(json, `externalConfirm.${key}`)
        expect(typeof value, `${locale} 缺 externalConfirm.${key}`).toBe('string')
        expect(value, `${locale}.externalConfirm.${key}`).toBe(WAIT_COPY[locale][key])
        expect(value as string, `${locale}.externalConfirm.${key} 仍含旧「取消」语义`).not.toMatch(
          OLD_CANCEL_WORD[locale],
        )
      }
    }
  })
})
