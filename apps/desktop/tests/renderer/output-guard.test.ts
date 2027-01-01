import { afterEach, describe, expect, test, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DesktopError } from '@core'
import { callBridge } from '@/runtime/adapters/electron/bridge'
import {
  WORKSPACE_ESCAPE_CODE,
  isWorkspaceBoundaryRejection,
  outputSaveOutcome,
  outputSaveToastKeys,
} from '@/workspace/data/outputGuard'

/**
 * 1128 FE-02／AC-14 的渲染层半臂：码要活着到达分派点。
 *
 * `ipc-transport.test.ts` 证的是宿主把 `workspace_escape` 放进信封，本件证解包侧不把它压成
 * `bridge-failed`（`KNOWN_CODES` 少登记一枚即回归），并且三态分派只认码不认文案。
 */
function stubBridge(methods: Record<string, unknown>) {
  vi.stubGlobal('window', { soforgeDesktop: methods })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('1128 AC-14：桥接解包保留边界码', () => {
  test('workspace_escape 逐字穿过 callBridge，未知码仍回落 bridge-failed', async () => {
    stubBridge({
      workspaceSaveOutput: async () => ({ ok: false, error: { code: WORKSPACE_ESCAPE_CODE, message: '已拒绝' } }),
    })
    const escaped = await callBridge((bridge) =>
      (bridge as { workspaceSaveOutput: () => Promise<never> }).workspaceSaveOutput(),
    ).catch((error) => error)
    expect(escaped).toBeInstanceOf(DesktopError)
    expect((escaped as DesktopError).code).toBe(WORKSPACE_ESCAPE_CODE)
    expect(isWorkspaceBoundaryRejection(escaped)).toBe(true)

    stubBridge({
      workspaceSaveOutput: async () => ({ ok: false, error: { code: 'desktop_error', message: '引擎故障' } }),
    })
    const plain = await callBridge((bridge) =>
      (bridge as { workspaceSaveOutput: () => Promise<never> }).workspaceSaveOutput(),
    ).catch((error) => error)
    expect((plain as DesktopError).code).toBe('bridge-failed')
    expect(isWorkspaceBoundaryRejection(plain)).toBe(false)
  })
})

describe('1128 FE-02：保存结果三态与提示分派', () => {
  test('落盘／边界拒绝／其它失败各归一态，卡片不因失败丢已落盘件', async () => {
    const saved = await outputSaveOutcome(Promise.resolve({ relPath: 'outputs/images/s-1/a.png' }))
    const rejected = await outputSaveOutcome(
      Promise.reject(new DesktopError(WORKSPACE_ESCAPE_CODE, '已拒绝越界')),
    )
    const failed = await outputSaveOutcome(Promise.reject(new Error('engine down')))
    expect(saved).toEqual({ status: 'saved', file: { relPath: 'outputs/images/s-1/a.png' } })
    expect(rejected).toEqual({ status: 'rejected' })
    expect(failed).toEqual({ status: 'failed' })
    // 同码但非 DesktopError（裸对象）不得被当成分派命中：判定按实例，不按字段形状
    await expect(
      outputSaveOutcome(Promise.reject({ code: WORKSPACE_ESCAPE_CODE })),
    ).resolves.toEqual({ status: 'failed' })
  })

  test('同轮既有拒绝又有失败＝两条提示，拒绝在前；全成功＝零提示', () => {
    expect(outputSaveToastKeys([{ status: 'saved' }, { status: 'rejected' }, { status: 'failed' }])).toEqual([
      'workspace.toasts.outputBoundaryRejected',
      'workspace.toasts.outputSaveFailed',
    ])
    expect(outputSaveToastKeys([{ status: 'rejected' }, { status: 'rejected' }])).toEqual([
      'workspace.toasts.outputBoundaryRejected',
    ])
    expect(outputSaveToastKeys([{ status: 'saved' }])).toEqual([])
    expect(outputSaveToastKeys([])).toEqual([])
  })

  test('分派用到的三枚文案键在三语目录里都存在（宿主兜底是 zh-CN）', () => {
    const keys = ['toasts.outputBoundaryRejected', 'toasts.outputSaveFailed', 'toasts.outputExternalSaved']
    for (const locale of ['zh-CN', 'en-US', 'ko-KR']) {
      const file = fileURLToPath(new URL(`../../../../packages/harness-ui/src/locales/${locale}/workspace.json`, import.meta.url))
      const catalog = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
      for (const key of keys) {
        const [section, name] = key.split('.')
        expect((catalog[section!] as Record<string, unknown>)[name!], `${locale}/${key}`).toBeTypeOf('string')
      }
    }
  })
})
