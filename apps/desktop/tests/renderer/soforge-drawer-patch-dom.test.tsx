import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, waitFor } from '@testing-library/react'
import { SoDrawer } from 'soforge-design'
import { describe, expect, test, vi } from 'vitest'

/**
 * 1104 · 抽屉退场点穿的 app 侧补丁（`I-18` / `D-01`，tier② 的 F4 档）。
 *
 * 包侧 `soforge-design@0.3.0` 只把收起态的命中关掉在**遮罩**上（`.so-drawer-overlay[data-state='closed']
 * { pointer-events: none }`），面板还要等 `transitionDuration + EXIT_SETTLE_MS` 才卸载，这段窗口里
 * 点击会穿到背层按钮。仓内原包修过同一形制（遮罩继续吃点击、只让面板退出交互），npm 只带回了 JS
 * 生命周期那一半、丢了 CSS 那一半，故本批在 app 侧补一张补丁样式表并配这组断言。
 *
 * 判定对象：
 * ① 补丁文本的形制——兜底必须落在面板节点本身（子代组合器 + `> .so-drawer`），不能挂内层元素、
 *    不能用 `!important`，且不得把遮罩自身再写成 `pointer-events: none`（那是缺陷形制）；
 * ② 补丁在 `main.tsx` 的导入序列里排在包样式之后（层叠依据见样式表头注释）；
 * ③ 运行时配对——把补丁文本注进 jsdom 后，退场窗口的真实 DOM 必须被该选择器命中（串锁与真树
 *    只各自为真不算锁）；遮罩重新吃点击后，点它**不会**二次上报关闭（受控同值早退挡住 `onOpenChange`，
 *    所以补 `auto` 不会把「重复关闭」带回来）。
 *
 * 未覆盖面（写清楚）：本仓 jsdom（25.0.1）不解析 `@layer`，包样式表无法在同一文档里注入，
 * 因此「补丁压过包内规则」的**层叠名次**只能由下一棒在真浏览器 CSSOM 现读（`AC-17`／`AC-26`）。
 */

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../packages/harness-ui/src')
const PATCH_CSS = readFileSync(join(SRC, 'styles/soforge-patch.css'), 'utf8')
const MAIN_TSX = readFileSync(join(SRC, 'main.tsx'), 'utf8')

interface Rule {
  selector: string
  body: string
}

/** 剥块注释：补丁表的文本锁一律跑在**正文**上（表头注释要解释缺陷形制，合法地会提到旧包路径与旧类名）。 */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** 只解析本补丁表：去块注释后按 `selector { body }` 平铺（文件内无嵌套规则）。 */
function patchRules(text: string): Rule[] {
  return [...stripComments(text).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: (match[1] ?? '').replace(/\s+/g, ' ').trim(),
    body: (match[2] ?? '').trim(),
  }))
}

function injectPatchStylesheet(): void {
  const node = document.createElement('style')
  node.setAttribute('data-probe', 'soforge-patch')
  node.textContent = PATCH_CSS
  document.head.appendChild(node)
}

describe('soforge-design 抽屉补丁（1104 I-18/D-01）', () => {
  test('① 补丁形制：兜底落在面板本身、遮罩放行、无 !important、无 ui- 残留', () => {
    const rules = patchRules(PATCH_CSS)
    expect(rules.length).toBeGreaterThanOrEqual(2)

    const panelGuard = rules.filter(
      (rule) => /\.so-drawer-overlay\[data-state='closed'\]\s*>\s*\.so-drawer(?![\w-])/.test(rule.selector),
    )
    expect(panelGuard.length, '缺 `.so-drawer-overlay[data-state=closed] > .so-drawer` 兜底').toBe(1)
    expect(panelGuard[0]?.body).toMatch(/pointer-events:\s*none/)
    for (const rule of rules) expect(rule.body).not.toContain('!important')
    // 内层元素（`__body` / `__header`）兜底会漏掉 header/footer 的按钮
    for (const rule of panelGuard) expect(rule.selector).not.toMatch(/\.so-drawer__/)

    // 缺陷形制的反向锁：遮罩自身不得再关掉命中（补丁必须把它交回 `auto`）
    const overlaySelf = rules.filter((rule) => rule.selector === ".so-drawer-overlay[data-state='closed']")
    expect(overlaySelf.length, '缺遮罩放行那一行').toBe(1)
    expect(overlaySelf[0]?.body).toMatch(/pointer-events:\s*auto/)
    // 表内不得留旧包类名（改名回退即死锁）。谓词跑在剔注正文上——原样跑在含注释的原文上等于
    // 「往表头加一句解释旧类名的注释就假红」，与 `@layer` 那条锁（见 `soforge-modal-hit-safe-dom.test.tsx` ②）同形制。
    expect(stripComments(PATCH_CSS), '补丁正文残留旧包 `ui-*` 类名').not.toMatch(/(?<![\w-])ui-[A-Za-z0-9_-]+/)
  })

  test('② 导入位置：补丁表排在包样式之后', () => {
    const pkg = MAIN_TSX.indexOf("import 'soforge-design/styles.css'")
    const patch = MAIN_TSX.indexOf("import './styles/soforge-patch.css'")
    expect(pkg, 'main.tsx 未导入包样式表').toBeGreaterThanOrEqual(0)
    expect(patch, 'main.tsx 未导入补丁表').toBeGreaterThanOrEqual(0)
    expect(patch, '补丁表必须排在包样式之后').toBeGreaterThan(pkg)
  })

  test('③ 退场窗口的真 DOM 被补丁选择器命中，且点遮罩不二次上报关闭', async () => {
    injectPatchStylesheet()
    const onOpenChange = vi.fn()
    const view = render(
      <SoDrawer open title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </SoDrawer>,
    )
    const doc = view.container.ownerDocument
    await waitFor(() => {
      expect(doc.querySelector('.so-drawer-overlay')).toHaveAttribute('data-state', 'open')
    })
    view.rerender(
      <SoDrawer open={false} title="高级" onOpenChange={onOpenChange}>
        抽屉内容
      </SoDrawer>,
    )

    const overlay = doc.querySelector('.so-drawer-overlay') as HTMLElement | null
    expect(overlay, '遮罩应留在 DOM 里播退场').toBeInstanceOf(HTMLElement)
    expect(overlay).toHaveAttribute('data-state', 'closed')
    expect(overlay).toHaveAttribute('aria-hidden', 'true')
    const panel = overlay?.querySelector(':scope > .so-drawer') as HTMLElement | null
    expect(panel, '面板不是遮罩的直接子节点 ⇒ 子代组合器选错，本锁失效').toBeInstanceOf(HTMLElement)

    // 串锁与真树的配对：补丁里那条选择器必须真命中这棵树
    const guard = patchRules(PATCH_CSS).find((rule) =>
      /\.so-drawer-overlay\[data-state='closed'\]\s*>\s*\.so-drawer(?![\w-])/.test(rule.selector),
    ) as Rule
    expect(panel?.matches(guard.selector)).toBe(true)
    // jsdom 计算样式（无 `@layer` 参与，本表未分层）：面板退出交互。
    // 遮罩那一行的计算值在 jsdom 里恒为 `auto`（缺省即 `auto`），证伪不了，故只在 ① 里做文本锁。
    expect(window.getComputedStyle(panel as HTMLElement).pointerEvents).toBe('none')

    const calls = onOpenChange.mock.calls.length
    fireEvent.click(overlay as HTMLElement)
    expect(onOpenChange, '受控同值早退应挡住二次上报').toHaveBeenCalledTimes(calls)

    await waitFor(() => expect(doc.querySelector('.so-drawer-overlay')).toBeNull(), { timeout: 1500 })
    document.head.querySelector('style[data-probe="soforge-patch"]')?.remove()
  })
})
