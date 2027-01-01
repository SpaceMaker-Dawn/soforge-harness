import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fireEvent, render, waitFor } from '@testing-library/react'
import { SoModal } from 'soforge-design'
import { describe, expect, test, vi } from 'vitest'

/**
 * 1104 · 弹窗退场窗口的点穿兜底（`E-01` 的姊妹项，走阶梯①：框架 part 注入 + app 自有钩子类）。
 *
 * 定性（本轮实测，别写成「遮罩关闭失效」）：包侧 `SoModal.js` 的遮罩**绑了**关闭
 * （`onClick` 在 `closeOnBackdrop` 下 `requestClose()`），缺陷是另一句同形制规则
 * `.so-modal-overlay[data-state='closed'] { pointer-events: none }` —— 遮罩在退场窗口里关掉命中，
 * 面板还要等 `transitionDuration + EXIT_SETTLE_MS` 才卸载，这段窗口的点击会穿到背层页面控件。
 *
 * 判定对象：
 * ① 注入面——app 里每一处 `<SoModal` 都带 `classNames={{ overlay: 'sf-modal-hit-safe' }}`
 *    （新增调用点漏注入即红；`SoModalPart` 含 `overlay` 键，故走 prop 而非类名压制。扫描根是整个
 *    `src/renderer/src`，第四轮由 `components/` 加宽，另配一条「根已加宽」的文件数下限锁）；
 * ② 规则形制与位置——兜底只命中自有钩子类（不再新增按包档名压制的规则）、落在面板节点本身、
 *    无 `!important`，且补丁表整体未分层 + 在 `main.tsx` 里排在包样式之后（层叠取胜的两条依据）；
 * ③ 运行时配对——注入补丁文本后渲染真 `SoModal`，遮罩节点确实带上钩子类（prop 打错键这里就红）、
 *    退场窗口的面板被 ② 那条选择器命中且计算样式 `pointer-events: none`、点遮罩不二次上报关闭。
 *
 * 未覆盖面（写清楚）：本仓 jsdom（25.0.1）不解析 `@layer`（报 `Could not parse CSS stylesheet`），
 * 「未分层压过包内分层规则」的**名次**在测试里断不出来，只锁两条依据（本表无 `@layer` 文本 +
 * 导入序），真浏览器 CSSOM 现读交下一棒；包样式表内部不在本用例射程（不指 `node_modules`）。
 */

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../packages/harness-ui/src')
const COMPONENTS = join(SRC, 'components')
/**
 * 注入面扫描根：整个渲染层源码目录。
 * 原根是 `COMPONENTS`——今天 10 处 `<SoModal` 确实全在 `components/` 下，但调用点一旦挪进
 * `layouts/` / `workspace/` 之类的别的顶层目录就会**静默少算并保持绿**（漏注入的遮罩没人发现）。
 * 「根已加宽」由 ① 里的文件数下限锁住，不是靠注释。
 */
const SCAN_ROOT = SRC
const PATCH_CSS = readFileSync(join(SRC, 'styles/soforge-patch.css'), 'utf8')
const MAIN_TSX = readFileSync(join(SRC, 'main.tsx'), 'utf8')
const HOOK = 'sf-modal-hit-safe'

interface Rule {
  selector: string
  body: string
}

/** 只解析本补丁表：去块注释后按 `selector { body }` 平铺（文件内无嵌套规则）。 */
function patchRules(text: string): Rule[] {
  return [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: (match[1] ?? '').replace(/\s+/g, ' ').trim(),
    body: (match[2] ?? '').trim(),
  }))
}

/** 递归收集渲染层源码文件（不依赖 git，也不碰 `node_modules`）。 */
function tsxFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...tsxFiles(full))
    else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) out.push(full)
  }
  return out
}

function modalSites(root: string): Array<{ file: string; tags: number; hooked: number }> {
  return tsxFiles(root)
    .map((file) => {
      const src = readFileSync(file, 'utf8')
      return {
        file,
        tags: (src.match(/<SoModal\b/g) ?? []).length,
        hooked: (
          src.match(/classNames=\{\{\s*overlay:\s*['"]sf-modal-hit-safe['"]\s*\}\}/g) ?? []
        ).length,
      }
    })
    .filter((item) => item.tags > 0)
}

describe('soforge-design 弹窗退场兜底（1104 E-01 姊妹项）', () => {
  test(`① 注入面：每处 <SoModal 都带 ${HOOK} 钩子类`, () => {
    const sites = modalSites(SCAN_ROOT)
    expect(sites.length, 'app 里已无 <SoModal 调用点，本用例空转').toBeGreaterThan(0)
    const total = sites.reduce((sum, item) => sum + item.tags, 0)
    const hooked = sites.reduce((sum, item) => sum + item.hooked, 0)
    expect(hooked, `调用点 ${total} 处 / 注入 ${hooked} 处 ⇒ 有遮罩漏兜底`).toBe(total)
    // 根加宽锁：扫描根必须看得见 `components/` 之外的文件，否则等于把根挪回旧口径（旧根下调用点
    // 挪出 `components/` 会静默少算并保持绿）。现读 `SRC` 下 .tsx/.ts 文件数严格多于 `components/`。
    expect(
      tsxFiles(SCAN_ROOT).length,
      '扫描根只剩 components/ 口径 ⇒ 根被窄化，本用例的注入面统计会静默少算',
    ).toBeGreaterThan(tsxFiles(COMPONENTS).length)
    // 下限锁：调用点合计不得掉到既有 10 处之下（掉档=扫描面或注入面被削），也不得等于 0
    expect(total, '调用点合计低于 10 处 ⇒ 扫描面回退').toBeGreaterThanOrEqual(10)
    // 钩子类必须是自有档：借包类名（`so-modal-overlay`）即回到「压制库选择器」的形制
    expect(HOOK).toMatch(/^sf-/)
    for (const item of sites) {
      expect(item.hooked, `${item.file} 的 <SoModal 未注入 overlay 钩子`).toBe(item.tags)
    }
  })

  test('② 规则形制与位置：只命中自有钩子、兜底在面板节点、未分层且晚于包样式', () => {
    const rules = patchRules(PATCH_CSS)
    const overlayRule = rules.filter((rule) => rule.selector === `.${HOOK}[data-state='closed']`)
    const panelRule = rules.filter((rule) =>
      new RegExp(`^\\.${HOOK}\\[data-state='closed'\\]\\s*>\\s*\\.so-modal$`).test(rule.selector),
    )
    expect(overlayRule, '缺遮罩放行那一行').toHaveLength(1)
    expect(overlayRule[0]?.body).toMatch(/pointer-events:\s*auto/)
    expect(panelRule, '缺面板退出交互那一行').toHaveLength(1)
    expect(panelRule[0]?.body).toMatch(/pointer-events:\s*none/)

    for (const rule of rules) {
      expect(rule.body, `${rule.selector} 用了 !important`).not.toContain('!important')
      // 自有钩子那两条不得再挂包档名（否则又变成全局压制库选择器）
      if (rule.selector.includes(HOOK)) expect(rule.selector).not.toContain('so-modal-overlay')
    }
    // 内层元素兜底会漏掉 header/footer 的按钮
    expect(panelRule[0]?.selector).not.toMatch(/\.so-modal__/)

    // 层叠依据一：本表未分层（判据跑在剥注释后的正文上——表头注释里会出现 `@layer` 这个词）
    expect(PATCH_CSS.replace(/\/\*[\s\S]*?\*\//g, ''), '补丁表内出现 @layer，未分层取胜的前提没了').not.toMatch(
      /@layer/,
    )
    // 层叠依据二：导入序排在包样式之后
    const pkg = MAIN_TSX.indexOf("import 'soforge-design/styles.css'")
    const patch = MAIN_TSX.indexOf("import './styles/soforge-patch.css'")
    expect(pkg, 'main.tsx 未导入包样式表').toBeGreaterThanOrEqual(0)
    expect(patch, 'main.tsx 未导入补丁表').toBeGreaterThanOrEqual(0)
    expect(patch, '补丁表必须排在包样式之后').toBeGreaterThan(pkg)
  })

  test('③ 运行时配对：遮罩带上钩子类、退场面板被命中且不二次上报关闭', async () => {
    const node = document.createElement('style')
    node.setAttribute('data-probe', 'soforge-modal-patch')
    node.textContent = PATCH_CSS
    document.head.appendChild(node)

    const onOpenChange = vi.fn()
    const view = render(
      <SoModal open title="确认删除" onOpenChange={onOpenChange} classNames={{ overlay: HOOK }}>
        弹窗内容
      </SoModal>,
    )
    const doc = view.container.ownerDocument
    await waitFor(() => {
      expect(doc.querySelector('.so-modal-overlay')).toHaveAttribute('data-state', 'open')
    })
    view.rerender(
      <SoModal
        open={false}
        title="确认删除"
        onOpenChange={onOpenChange}
        classNames={{ overlay: HOOK }}
      >
        弹窗内容
      </SoModal>,
    )

    const overlay = doc.querySelector(`.so-modal-overlay.${HOOK}`) as HTMLElement | null
    expect(
      overlay,
      'classNames.overlay 没落到遮罩节点 ⇒ part 键或包形制变了，本兜底失效',
    ).toBeInstanceOf(HTMLElement)
    expect(overlay).toHaveAttribute('data-state', 'closed')
    const panel = overlay?.querySelector(':scope > .so-modal') as HTMLElement | null
    expect(panel, '面板不是遮罩的直接子节点 ⇒ 子代组合器选错，本锁失效').toBeInstanceOf(HTMLElement)

    const guard = patchRules(PATCH_CSS).find((rule) =>
      new RegExp(`^\\.${HOOK}\\[data-state='closed'\\]\\s*>\\s*\\.so-modal$`).test(rule.selector),
    ) as Rule
    expect(panel?.matches(guard.selector)).toBe(true)
    // jsdom 计算样式（本表未分层）：面板退出交互。遮罩那一行在 jsdom 里恒为缺省 `auto`，
    // 证伪不了，故只在 ② 里做文本锁。
    expect(window.getComputedStyle(panel as HTMLElement).pointerEvents).toBe('none')

    const calls = onOpenChange.mock.calls.length
    fireEvent.click(overlay as HTMLElement)
    expect(onOpenChange, '受控同值早退应挡住二次上报').toHaveBeenCalledTimes(calls)

    await waitFor(() => expect(doc.querySelector('.so-modal-overlay')).toBeNull(), { timeout: 1500 })
    doc.head.querySelector('style[data-probe="soforge-modal-patch"]')?.remove()
  })
})
