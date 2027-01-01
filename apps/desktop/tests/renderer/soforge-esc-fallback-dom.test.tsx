import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SoDrawer, SoModal } from 'soforge-design'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { ModelConnectionPublic, ModelState } from '@desktop/shared/ipc'
import type { ModelsSnapshot } from '@/services/models'

/**
 * 1104 · Esc 退场通道的 app 兜底锁（缺口记为 `E-09（待 1104 文档面登记）`）。
 *
 * 包侧 `useOverlay` 的 `handleKeyDown` 由**面板节点**的 React `onKeyDown` 承载（`overlay.js` 的
 * Escape 分支先 `stopPropagation()` 再 `onEscape()`）。于是「焦点被丢回 body」的场景里键盘退场通道断掉
 * ——真机上这一步是遮罩点击的副作用：脏态点遮罩被 `closeOnBackdrop` 挡下，浮层还开着，焦点却已离开面板。
 * `SettingsModelPanel` 在基线就带一段文档级监听补通道，本文件钉住这条行为并盘点兜底注册面。
 *
 * 判定对象：
 * ①② 前提锁（抽屉与弹窗各一腿，包侧形制）：焦点滞留 body 时按 Esc **不**关闭（通道确实挂在面板上），
 *     焦点在面板内按 Esc 关闭（通道本身是活的）。上游把 Esc 提到 overlay/document 后 ①② 的「不关闭」
 *     会转红 —— 那是**回收信号**（app 兜底可撤），不是回归；本棒不改包、也不新增生产守卫。
 * ③ 兜底生效锁：真渲染 `SettingsModelPanel` 的脏态表单，焦点滞留 body 时 Esc 仍能关抽屉。
 *     既有 `settings-model-panel-dom.test.tsx` 的 `h` 锁的是「关闭且不落库」，本条只锁通道；
 *     删掉那段 useEffect 里任一行必红。
 * ④ 兜底注册面盘点：app 里每一处「把遮罩关闭条件化」的浮层都必须配套文档级 Esc 兜底——
 *     新增挡遮罩的调用点而不兜底即红（当前唯一命中就是模型表单抽屉）。
 *
 * 未覆盖面：jsdom 不模拟「点遮罩把焦点丢回 body」这一步，故 ③ 用显式 `blur()` 复刻真机副作用；
 * 焦点陷阱（Tab 轮转）与真实键盘事件路径不在本文件射程。
 */

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../packages/harness-ui/src')
const COMPONENTS = join(SRC, 'components')

const fakes = vi.hoisted(() => ({
  snapshot: { status: 'idle', state: null } as { status: string; state: unknown },
}))

vi.mock('@/services/models', () => ({
  useModels: () => fakes.snapshot as unknown as ModelsSnapshot,
  ensureModelsLoaded: vi.fn(async () => {}),
  probeModel: vi.fn(async () => ({ ok: true, latencyMs: 1, model: 'm', sample: 'pong' })),
  setModelEnabled: vi.fn(async () => fakes.snapshot.state),
  deleteModel: vi.fn(async () => fakes.snapshot.state),
  saveModel: vi.fn(async () => fakes.snapshot.state),
}))

vi.mock('@/services/toast', () => ({ showToast: vi.fn() }))

import { saveModel } from '@/services/models'
import { SettingsModelPanel } from '@/components/settings/SettingsModelPanel'

function connectionOf(id: string): ModelConnectionPublic {
  return {
    id,
    name: `连接 ${id}`,
    protocol: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'llama3.1',
    hasKey: false,
    createdAt: 0,
    updatedAt: 0,
  }
}

/** 递归收集渲染层组件源码（不依赖 git，也不碰 `node_modules`）。 */
function tsxFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...tsxFiles(full))
    else if (/\.(tsx|ts)$/.test(entry.name)) out.push(full)
  }
  return out
}

async function openFormDrawer(user: ReturnType<typeof userEvent.setup>) {
  const head = document.querySelector<HTMLElement>('.settings-page-head')
  if (!head) throw new Error('标题行 .settings-page-head 不存在')
  await user.click(within(head).getByRole('button', { name: '添加连接' }))
  return screen.findByRole('dialog')
}

async function waitOverlaysGone(selector: string): Promise<void> {
  await waitFor(() => {
    expect(document.querySelectorAll(selector)).toHaveLength(0)
  })
}

describe('Esc 退场通道与 app 文档级兜底（1104 E-09）', () => {
  beforeEach(() => {
    fakes.snapshot = {
      status: 'ready',
      state: {
        connections: [connectionOf('c1')],
        activeId: 'c1',
        persisted: true,
        effective: {
          source: 'user',
          model: 'llama3.1',
          connectionId: 'c1',
          connectionName: '连接 c1',
        },
      } as unknown as ModelState,
    }
    vi.mocked(saveModel).mockClear()
  })

  test('① 抽屉腿：包侧 Esc 挂在面板节点上（焦点滞留 body 时断、面板内时通）', async () => {
    const onOpenChange = vi.fn()
    render(
      <SoDrawer open title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </SoDrawer>,
    )
    const panel = (await screen.findByRole('dialog')) as HTMLElement
    // 包侧开层即把焦点收进面板（`focusPanel`：autofocus 元素或首个可聚焦节点），此刻通道是通的
    await waitFor(() =>
      expect(document.activeElement === panel || panel.contains(document.activeElement)).toBe(true),
    )

    ;(document.activeElement as HTMLElement).blur()
    expect(document.activeElement).toBe(document.body)
    // 断的是「上报数」而非「dialog 还在」——`open` 恒 true 时后者空转，会把包侧已修的形态也读成绿
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(
      onOpenChange,
      '焦点在 body 上包侧就已上报关闭 ⇒ 上游已把 Esc 提到 overlay/document，app 兜底可撤（E-09 回收）',
    ).not.toHaveBeenCalled()

    fireEvent.keyDown(panel, { key: 'Escape' })
    // 本用例是全控 (`open` 恒 true)，包侧只负责上报，不断言卸载
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  test('② 弹窗腿：SoModal 的 Esc 通道同形制（无 app 兜底，缺口只此一处被挡遮罩）', async () => {
    const onOpenChange = vi.fn()
    render(
      <SoModal open title="确认删除" onOpenChange={onOpenChange}>
        弹窗内容
      </SoModal>,
    )
    const panel = (await screen.findByRole('dialog')) as HTMLElement
    await waitFor(() =>
      expect(document.activeElement === panel || panel.contains(document.activeElement)).toBe(true),
    )

    ;(document.activeElement as HTMLElement).blur()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(
      onOpenChange,
      '弹窗腿同样转红即上游已修（E-09 回收信号），本批不给弹窗加生产守卫',
    ).not.toHaveBeenCalled()

    fireEvent.keyDown(panel, { key: 'Escape' })
    // 同 ①：`open` 恒 true，包侧只负责上报关闭意图，不断言卸载
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledTimes(1))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  test('③ 兜底生效：脏态 + 焦点滞留 body 时 Esc 仍能关表单抽屉', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openFormDrawer(user)
    await user.type(within(dialog).getByLabelText('名称'), 'x')
    // 真机上这一步是遮罩点击的副作用（jsdom 不模拟）：焦点被丢回 body
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitOverlaysGone('.so-drawer-overlay')
    expect(saveModel, 'Esc 丢弃表单不得落库').not.toHaveBeenCalled()
  })

  test('④ 兜底注册面：每处「条件化遮罩关闭」的浮层都带文档级 Esc 兜底', () => {
    const guarded: string[] = []
    const missing: string[] = []
    for (const file of tsxFiles(COMPONENTS)) {
      const src = readFileSync(file, 'utf8')
      // 挡遮罩的调用点：`closeOnBackdrop={…}` 传的不是字面 true（缺省即 true，不算条件化）
      const gated = [...src.matchAll(/closeOnBackdrop=\{([^}]*)\}/g)].some(
        (match) => (match[1] ?? '').trim() !== 'true',
      )
      if (!gated) continue
      guarded.push(file)
      if (!/document\.addEventListener\(\s*'keydown'/.test(src)) missing.push(file)
    }
    expect(guarded.length, 'app 里已无条件化遮罩关闭的浮层，本用例空转').toBeGreaterThan(0)
    expect(missing, `挡了遮罩却没补 Esc 通道：${missing.join(', ')}`).toHaveLength(0)
  })
})
