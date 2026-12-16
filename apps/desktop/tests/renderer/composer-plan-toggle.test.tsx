import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { toastStore } from '@/services/toast'

/**
 * 1095 B4 ① 注入面说明（评审要求写明「绕开了什么、为何不是假覆盖」）：
 * jsdom 里没有桌面桥，真实 loadAgentCatalog() 会走 agentCatalogStore.set([]) 这条无桥降级支
 * （services/agents.ts:100），把下面注入的座位名单在挂载 effect 里抹掉。本 mock 只把**取数动作**
 * 换成「原样返回当前 store」——被替身化的仅此一环：座位解析（resolveAgentSeat）、锁定态 hero
 * 形状、runsAgent 提交分叉、「+」菜单条目全部仍是组件真代码，断言落在真 DOM 与真回调上。
 * 该 effect 在目录恒空时的反复自触发是 HEAD 既有缺陷（已登记给 1093 修复批），不在本用例面内。
 */
vi.mock('@/services/agents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/agents')>()
  return { ...actual, loadAgentCatalog: async () => actual.agentCatalogStore.get() }
})

/**
 * 1093 I-06 / 1094 Q-03：Composer 的档位与形态选择器退场，规划态开关仍在工具条（FE-02 / FE-03）。
 *
 * - 档位下拉不再存在（DOM 上无 `composer-tier-select`），1094 起输入形态下拉也随 hero 座位重构退场；
 * - 座位控件（`[data-testid="agent-seat"]`）接管「选谁 + 什么形态」，规划开关紧随「+」落在工具条；
 * - 1094 的挂载态计数判据 C-04 / C-05 / C-06 / C-07 在本文件复算（jsdom 真渲真点，不靠源码字符串）；
 * - 规划态开关按投影相位同步 `.chip-plan` 与 `aria-pressed`（一次 `session:plan-set`
 *   往返后由 `session:projection.plan` 驱动），点击只上抛一次切换意图；
 * - 视图侧 enter/exit 判定直接读相位，不另立第二份状态。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

/** 1102：直接挂载 composer 时没有 WorkspaceView 的目录取数 effect，显式模拟「目录已到货」。 */
beforeEach(() => {
  agentCatalogStatusStore.set('ready')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
})

const contextUsage = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }
const environment: ComposerEnvironment = { name: null, path: null, branch: null }

function composerProps(overrides: Record<string, unknown> = {}) {
  return {
    value: '',
    mode: 't2i' as never,
    running: false,
    runProgress: 0,
    runStep: 0,
    runSteps: 0,
    runCount: 0,
    runStage: 0,
    runArchive: false,
    invocation: 'local' as never,
    environment,
    contextUsage,
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    activeAgentId: null,
    seatSource: 'auto' as const,
    seatLocked: false,
    onSeatPick: vi.fn(),
    agentMode: 'analyze' as const,
    onChapterImport: vi.fn(),
    chapterLoaded: false,
    onChapterClear: vi.fn(),
    organizePrompt: false,
    onOrganizePromptChange: vi.fn(),
    onRunAgent: vi.fn(),
    onCancel: vi.fn(),
    onOpenFolder: vi.fn(),
    onRefreshBranch: vi.fn(),
    onOpenModelSettings: vi.fn(),
    planPhase: null as 'planning' | 'review' | 'locked' | null,
    planBusy: false,
    onTogglePlan: vi.fn(),
    ...overrides,
  }
}

/**
 * C-06 的「点一遍」：hero 行 + 工具条内所有可点控件（jsdom 的 click 会经根容器触发 React 处理器）。
 *
 * 判定对象 `min` 是**该挂载态下这两处 `<button>` 的枚数下限**，防的是「DOM 空转导致点无可点」的假覆盖：
 * 默认 3 = 未分派锁定态（工具位 + 「+」 + 规划开关）；1095 B4 的「已分派 + 锁定」传 2——
 * 座位下拉与工具位按帧 6 双双退场，高级抽屉入口又随 `runsAgent` 隐藏，2 枚就是设计真值。
 * 何时必须变：hero 行或工具条增删按钮（例如锁定态重新开放某枚下拉）时同步改这个数，不得为过测试而放宽。
 */
function sweepClickable(hero: HTMLElement, container: HTMLElement, min = 3): void {
  const nodes = [
    ...Array.from(hero.querySelectorAll('button')),
    ...Array.from(container.querySelectorAll('.composer-tools button')),
  ]
  expect(nodes.length).toBeGreaterThanOrEqual(min)
  for (const node of nodes) node.click()
}

describe('1093 I-06 / 1094 Q-03 Composer：档位与形态控件退场，座位/规划开关就位（工具位改由附件驱动）', () => {
  test('档位/形态/芯片三枚旧控件均不在 DOM；hero 行座位控件就位', () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    expect(container.querySelector('.composer-tier-select')).toBeNull()
    expect(container.querySelector('[data-testid="composer-tier-select"]')).toBeNull()
    // 1094 Q-03：形态下拉与 preset 芯片一起退场，「选谁 + 什么形态」收进 hero 行座位
    expect(container.querySelector('.composer-mode-select')).toBeNull()
    expect(container.querySelector('.composer-skill-chip, .composer-agent-chip')).toBeNull()
    expect(container.querySelector('[data-testid="agent-seat"]')).not.toBeNull()
  })

  /**
   * 1094 设计预览 C-04 / C-05 / C-06 / C-07 的挂载态计数（jsdom 真渲真点，非源码字符串）。
   *
   * 判定对象：C-04/C-05 数的是**同一挂载态下 hero 行 / `.composer-bar` 里 `[role="combobox"]` 的枚数**，
   * 不是样式类出现次数——枚数就是帧 1/2 的契约（新会话期 hero 只有座位一枚；模型位留在工具条）。
   * 何时必须变：只有帧 1/2/6 的控件布局改动（例如 hero 行再加一枚下拉、或模型位上移）才允许改数字，
   * 改文案、改 i18n、加非下拉控件都不得影响它。
   *
   * C-06 的主体按评审裁决写成「**写回 `activeAgentId` 的可点控件命中数 = 0**」：锁定态把 hero 行
   * 与工具条里每个 `<button>` 真点一遍，唯一写回入口 `onSeatPick` 必须零调用。工具位曾按
   * 「承载单次出图入参、不写回归属」被豁免出 C-06，行为修正批（2026-12-16）连那枚豁免一起收掉——
   * 工具位下拉退场，锁定态 hero 不再有任何 `[role="combobox"]`。
   *
   * 本节只覆盖**未分派**的锁定态：`composerProps()` 默认不传 `activeAgentId`，目录为空时
   * `WorkspaceComposer.tsx` 的「补拉一次」effect 还会随 `agentCatalog` 的新数组身份反复自触发
   * （HEAD 既有行为，非本批引入）。「已分派 + 锁定」的真渲染面见本文件末节 1095 B4 补盲用例，
   * 那里用 `agentCatalogStore.set()` 注入目录绕开该 effect——原「改由源码分支断言覆盖」的登记作废。
   */
  test('C-04/C-05/C-06：座位 combobox 新会话期 = 1，锁定态归零且无写回入口', () => {
    const onSeatPick = vi.fn()
    const { container, rerender } = render(<WorkspaceComposer {...composerProps({ onSeatPick })} />)
    const hero = () => container.querySelector('.composer-hero') as HTMLElement
    // 新会话期：hero 只有座位一枚 combobox，模型位留在 .composer-bar
    expect(container.querySelector('[data-testid="agent-seat-locked"]')).toBeNull()
    expect(hero().querySelectorAll('[role="combobox"]')).toHaveLength(1)
    expect(container.querySelectorAll('.composer-bar [role="combobox"]')).toHaveLength(1)

    rerender(<WorkspaceComposer {...composerProps({ onSeatPick, seatLocked: true })} />)
    expect(screen.getByTestId('agent-seat-locked')).toBeInTheDocument()
    expect(container.querySelector('[data-testid="agent-seat"]')).toBeNull()
    // 行为修正批翻正（用户 2026-12-16 拍板）：锁定态 hero 的可写回下拉枚数归零——
    // 原「只剩工具位一枚」的那枚随工具位下拉退场（本轮工具面改由附件给出），路由提示条同批删除
    expect(hero().querySelectorAll('[role="combobox"]')).toHaveLength(0)
    expect(hero().querySelector('[data-testid="composer-tool-slot"]')).toBeNull()
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()
    // 锁定标签是只读 `<span>`（C-06「不存在，而非 disabled」），内部不得再藏可写回控件
    const label = screen.getByTestId('agent-seat-locked')
    expect(label.tagName).toBe('SPAN')
    expect(label.querySelector('button')).toBeNull()
    expect(label.closest('.composer-agent-seat')).toBeNull()
    sweepClickable(hero(), container)
    expect(onSeatPick).toHaveBeenCalledTimes(0)
    // 源码面：锁定分支只渲染 `composer-seat-label`，座位下拉整体在 `seatLocked` 的 else 支里
    const composer = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx'),
      'utf8',
    )
    expect(composer).toContain('{seatLocked ? (')
    expect(composer).toContain('className="composer-seat-label"')
    expect(composer).toContain('<span ref={seatShellRef} className="composer-agent-seat"')
  })

  /**
   * C-07 的圆形「+」：DOM 命中数 + 几何（几何在 CSS 源码断言，jsdom 不加载外部样式表）。
   */
  test('C-07：.composer-add 命中数 = 1，样式为 32×32 圆形', () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    const add = container.querySelectorAll('.composer-add')
    expect(add).toHaveLength(1)
    expect(add[0]?.closest('.composer-tools')).not.toBeNull()
    const css = readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/styles/desktop.css'), 'utf8')
    const rule = /\.composer-add\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
    expect(rule).toMatch(/width:\s*32px/)
    expect(rule).toMatch(/height:\s*32px/)
    expect(rule).toMatch(/border-radius:\s*(999px|50%)/)
  })

  test('工具条顺序是「+ → 档位芯片 → 规划开关 → 其余」', () => {
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    const tools = container.querySelector('.composer-tools')
    expect(tools).not.toBeNull()
    const add = tools?.querySelector('.composer-add-shell')
    const toggle = tools?.querySelector('.composer-plan-toggle')
    expect(add).not.toBeNull()
    expect(toggle).not.toBeNull()
    // 两枚都是工具条的直接子节点，「+」占首位
    expect(add?.parentElement).toBe(tools)
    expect(toggle?.parentElement).toBe(tools)
    const children = Array.from(tools?.children ?? [])
    expect(children[0]).toBe(add)
    // 1113 起档位芯片常驻并夹在「+」与规划开关之间 ⇒ 规划开关的绝对下标由 1 变 2：本例改钉「芯片在场 + 相对顺序」两条，比原来的裸下标更耐搬动
    expect(children[1]?.classList.contains('auth-tier-chip'), '芯片没夹在中间＝工具条顺序变了').toBe(true)
    expect(children.indexOf(toggle as Element), '规划开关仍紧跟芯片').toBe(2)
  })

  test('规划态开关随投影相位同步 .chip-plan / aria-pressed，点击只上抛一次', async () => {
    const user = userEvent.setup()
    const onTogglePlan = vi.fn()
    const { container, rerender } = render(
      <WorkspaceComposer {...composerProps({ onTogglePlan })} />,
    )
    const toggle = screen.getByTestId('composer-plan-toggle')
    expect(toggle).not.toHaveClass('chip-plan')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await user.click(toggle)
    expect(onTogglePlan).toHaveBeenCalledTimes(1)

    rerender(<WorkspaceComposer {...composerProps({ onTogglePlan, planPhase: 'planning' })} />)
    const active = screen.getByTestId('composer-plan-toggle')
    expect(active).toHaveClass('chip-plan')
    expect(active).toHaveAttribute('aria-pressed', 'true')
    expect(container.querySelectorAll('.chip-plan')).toHaveLength(1)

    rerender(<WorkspaceComposer {...composerProps({ onTogglePlan, planPhase: 'review', planBusy: true })} />)
    const busy = screen.getByTestId('composer-plan-toggle')
    expect(busy).toHaveClass('chip-plan')
    expect(busy).toBeDisabled()
  })

  test('视图侧 enter/exit 读投影相位：planning/review → exit，其余 → enter', () => {
    const view = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx'),
      'utf8',
    )
    expect(view).toContain('planPhase={planCard?.phase ?? null}')
    expect(view).toContain("const phase = planCard?.phase")
    expect(view).toContain("void runPlanAction(phase === 'planning' || phase === 'review' ? 'exit' : 'enter')")
    // 未知相位（无计划事件）点击不写计划，先要求选智能体
    expect(view).toContain("t('agents.error.noAgent')")
  })
})

/**
 * 1095 C-16 / 帧 5：两级匹配的**界面**分档——分值在 c+ 下不再表示置信度，
 * 所以二级命中必须在提示条文案上区别于一级（i18n 无桥时回落 zh-CN，见 `readDesktopLocale`）。
 */
/**
 * 行为修正批（用户 2026-12-16 拍板「两腿整体退场」）翻正：本节原本是 1095 C-16 的挂载态判据——
 * 一级独占命中显「命中词」、二级共享命中显「弱线索」，并保留候选改选按钮。
 * 载体 `composer-routing` 提示条随关键词自动分派腿整族删除（座位只显示明确预设，敲入文本不改座位），
 * 所以原判据已无对象可断。这里保留**夹具的真实命中条件**（灌满 `routingKeywords` 的目录 + 三类命中句），
 * 把结论换成退场锁：命中成立也不得长出任何分派面。
 *
 * 词表算法与 `scripts/check-agent-keywords.mjs` 的 C-09 闸门仍在位（`agentRouting.test.ts` 覆盖），
 * 残余是「该算法已无渲染层消费者」，已登记进 `docs/REQUIREMENTS.md` 的对应 REQ 行；
 * 词条面与源码引用面的同批退场证据见 `locale-mode-terms.test.ts` 的 1094 路由提示词条节。
 */
describe('1095 C-16 → 退场：命中词不再产生路由提示条', () => {
  // 1102：词面随目录描述符投影到客户端；这里只灌几句夹具够用的词面，规则常量仍是渲染层真实现
  beforeEach(() => {
    const catalog = (presetId: string, object: string[], context: string[] = []) => ({
      presetId,
      name: presetId,
      version: '1',
      capabilities: ['image'],
      available: true,
      // 行为修正批：可调集非空才是「预设智能体」，夹具行过这道门槛才落得了座
      callablePresets: ['agent-asset-probe'],
      routingKeywords: { object, context },
    })
    agentCatalogStore.set([
      catalog('agent-character', ['女性角色', '立绘']),
      catalog('agent-ecommerce', ['主图']),
      catalog('agent-scene', ['场景']),
      catalog('agent-furniture', ['沙发']),
    ] as never)
  })

  // 三句分别落在改前的「一级独占」「二级共享」与「二级待定」三档上：命中条件必须真的成立，
  // 否则本例只是「没命中所以没提示条」的空转锁。
  const HITTING = ['画一个女性角色的立绘', '给这个商品出一张主图', '这张沙发的场景怎么搭']

  test('命中句也不再渲染 composer-routing 及其候选按钮', () => {
    for (const value of HITTING) {
      const { container, unmount } = render(<WorkspaceComposer {...composerProps({ value })} />)
      expect(container.querySelector('[data-testid="composer-routing"]'), `${value} 仍长出分派提示条`).toBeNull()
      expect(container.querySelector('.composer-routing-weak')).toBeNull()
      expect(container.querySelector('.composer-routing-actions')).toBeNull()
      // 分派面唯一的另一枚载体：hero 行的来源徽章（auto/manual/unassigned 三态同批退场）
      expect(container.querySelector('.composer-seat-badge')).toBeNull()
      unmount()
    }
  })

  test('座位恒取名单首枚，命中句不改归属也不上抛改选', () => {
    const onSeatPick = vi.fn()
    for (const value of HITTING) {
      const { container, unmount } = render(<WorkspaceComposer {...composerProps({ value, onSeatPick })} />)
      const trigger = container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement
      expect(trigger, `${value} 一轮座位触发器不在场`).not.toBeNull()
      // 名单首枚是 agent-character（夹具注入序），与句子里命中哪枚无关
      expect(trigger.textContent).toContain('agent-character')
      unmount()
    }
    expect(onSeatPick).toHaveBeenCalledTimes(0)
  })
})

/**
 * 1095 B4 ①：把上一批刻意绕开的**「已分派 + 锁定」**形状改成真渲染真点。
 *
 * 绕开的是缺陷、不是被测面：jsdom 无桥 ⇒ `loadAgentCatalog()` 恒置空数组 ⇒「补拉一次」effect
 * 随 `agentCatalog` 新数组身份反复自触发（HEAD 既有行为，已登记待 1093 修复批处理）。这里用
 * `agentCatalogStore.set()` 把目录预先灌满，effect 首行 `agentCatalog.some(...)` 命中即 return，
 * 于是被测形状走的是**生产同一条分支**（`seat.presetId` + 目录命中 ⇒ `runsAgent` ⇒ 锁定标签），
 * 不是替身：断言仍落在 DOM 与回调上，不读源码字符串。
 */
describe('1095 B4：已分派 + 锁定态真渲染（座位只读、Enter 仍走 onRunAgent、零写回入口）', () => {
  // 目录项按 AgentPresetDescriptor 的最小可用形状注入（座位模型读 presetId/name/available 与可调集）
  const catalog = (presetId: string, name: string) => ({
    presetId,
    name,
    version: '1',
    capabilities: ['image'],
    available: true,
    // 行为修正批：可调集非空才是「预设智能体」，夹具行过这道门槛才落得了座
    callablePresets: ['agent-asset-probe'],
  })
  const setCatalog = (...entries: Array<[string, string]>) =>
    agentCatalogStore.set(entries.map(([presetId, name]) => catalog(presetId, name)) as never)

  afterEach(() => {
    // 目录是模块级 store，不还原会污染同文件后续用例
    agentCatalogStore.set([])
    toastStore.set({ visible: false, message: '' })
  })

  test('锁定 + 已分派：hero 只剩只读标签，无来源徽章、无工具位、无提示条', () => {
    agentCatalogStore.set([catalog('agent-character', '角色设计'), catalog('agent-scene', '场景设计')])
    const onSeatPick = vi.fn()
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({
          activeAgentId: 'agent-character',
          seatSource: 'manual' as const,
          seatLocked: true,
          agentMode: 'create' as const,
          value: '把主角改成短发',
          onSeatPick,
        })}
      />,
    )
    const hero = container.querySelector('.composer-hero') as HTMLElement
    const label = screen.getByTestId('agent-seat-locked')
    // 名称取自注入的目录（不是 presetId 兜底）；来源徽章随自动腿退场，锁定标签只报档名
    expect(label).toHaveTextContent('角色设计')
    expect(label).not.toHaveTextContent('agent-character')
    expect(hero.querySelector('.composer-seat-badge')).toBeNull()
    expect(label.textContent).not.toContain('手动改选')
    expect(label.textContent).not.toContain('自动分派')
    // 判定对象：锁定且已分派时 hero 行的可写回下拉枚数（帧 6 值域表：锁定态不再读输入框）。
    // 何时必须变：只有「锁定态重新开放某枚下拉」这类设计改动才允许非 0；已退场的工具位更不该回流。
    expect(hero.querySelectorAll('[role="combobox"]')).toHaveLength(0)
    expect(container.querySelector('[data-testid="composer-tool-slot"]')).toBeNull()
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()
    // 发送键的可访问名跟着归属走（帧 3：已分派即「发起运行」）
    expect(container.querySelector('.send-btn')).toHaveAttribute('aria-label', '发起运行')
    // C-06 同款点一遍：hero 行此时一枚按钮都不该剩（帧 6），工具条只剩「+」与规划开关可点
    expect(hero.querySelectorAll('button')).toHaveLength(0)
    sweepClickable(hero, container, 2)
    expect(onSeatPick).toHaveBeenCalledTimes(0)
  })

  test('锁定 + 已分派：Enter 提交仍带上 presetId 与本轮来源，落 onRunAgent 而非 onSubmit', async () => {
    const user = userEvent.setup()
    agentCatalogStore.set([catalog('agent-character', '角色设计')])
    const onRunAgent = vi.fn()
    const onSubmit = vi.fn()
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({
          activeAgentId: 'agent-character',
          seatSource: 'manual' as const,
          seatLocked: true,
          agentMode: 'create' as const,
          value: '把主角改成短发',
          onRunAgent,
          onSubmit,
        })}
      />,
    )
    await user.click(container.querySelector('.send-btn') as HTMLElement)
    expect(onRunAgent).toHaveBeenCalledTimes(1)
    // 1101a I-05：agent 分支新增 `request` 字段（prompt 用输入框原文、不套 composeFreePrompt）。
    const payload = onRunAgent.mock.calls[0]?.[0] as {
      presetId: string
      mode: string
      text: string
      source: string
      request?: { mode: string; prompt: string; negative: string }
    }
    expect(payload).toMatchObject({
      presetId: 'agent-character',
      mode: 'create',
      text: '把主角改成短发',
      source: 'manual',
    })
    expect(payload.request).toMatchObject({
      mode: 't2i',
      prompt: '把主角改成短发',
      negative: '',
    })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  /**
   * 1095 B2：`analyze` 形态只随「导入章节文本」写入，框里没正文时它必须**粘不住**——
   * 短指令改按 `{instruction}` 发，并明说本轮不跑章节提取步；真有正文时照旧走 `{chapterText}`。
   */
  test('无章节正文的 analyze 落回创作指令并明提示；有正文时仍按章节发', async () => {
    const user = userEvent.setup()
    agentCatalogStore.set([catalog('agent-character', '角色设计')])
    const sticky = vi.fn()
    const { unmount } = render(
      <WorkspaceComposer
        {...composerProps({
          activeAgentId: 'agent-character',
          seatSource: 'manual' as const,
          agentMode: 'analyze' as const,
          chapterLoaded: false,
          value: '给主角加一句台词',
          onRunAgent: sticky,
        })}
      />,
    )
    await user.type(screen.getByRole('textbox', { name: '提示词' }), '{Enter}')
    expect(sticky).toHaveBeenCalledTimes(1)
    expect(sticky).toHaveBeenCalledWith(expect.objectContaining({ mode: 'create' }))
    expect(toastStore.get().message).toContain('本轮不跑章节提取步')
    unmount()

    const chapter = vi.fn()
    agentCatalogStore.set([catalog('agent-character', '角色设计')])
    const loaded = render(
      <WorkspaceComposer
        {...composerProps({
          activeAgentId: 'agent-character',
          seatSource: 'manual' as const,
          agentMode: 'analyze' as const,
          chapterLoaded: true,
          value: '第三章：他推门而入……',
          onRunAgent: chapter,
        })}
      />,
    )
    // 提示条是模块级 store，上一半的落点会留到下一半：先复位再断言「有正文即不打扰」
    toastStore.set({ visible: false, message: '' })
    await user.type(loaded.getByRole('textbox', { name: '提示词' }), '{Enter}')
    expect(chapter).toHaveBeenCalledWith(expect.objectContaining({ mode: 'analyze' }))
    expect(toastStore.get().message).not.toContain('本轮不跑章节提取步')
  })

  test('「+」菜单给出与「导入章节文本」对称的回切入口，点击上抛 onChapterClear', async () => {
    const user = userEvent.setup()
    const onChapterClear = vi.fn()
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({
          agentMode: 'analyze' as const,
          chapterLoaded: true,
          onChapterClear,
        })}
      />,
    )
    // 创作形态下不给这枚入口（没有可回切的东西）
    expect(screen.queryByText('改用创作指令')).toBeNull()
    await user.click(container.querySelector('.composer-add') as HTMLElement)
    const item = await screen.findByText('改用创作指令')
    // 1095 验收第 2 轮 N1：有正文时说明改口为「正文保留…」——单框模型下这枚入口不得承诺清空
    expect(item.parentElement?.textContent).toContain('正文保留')
    expect(item.parentElement?.textContent).not.toContain('清空')
    await user.click(item.closest('button') as HTMLElement)
    expect(onChapterClear).toHaveBeenCalledTimes(1)
    // 回切后菜单收起，不留下一个点不动的死入口
    expect(container.querySelector('.composer-add-menu')).toBeNull()
  })

  test('无章节正文时菜单项说明改口为「本轮不跑章节提取步」', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <WorkspaceComposer {...composerProps({ agentMode: 'analyze' as const, chapterLoaded: false })} />,
    )
    await user.click(container.querySelector('.composer-add') as HTMLElement)
    const item = await screen.findByText('改用创作指令')
    expect(item.parentElement?.textContent).toContain('本轮不跑章节提取步')
    expect(item.parentElement?.textContent).not.toContain('正文保留')
  })

  /**
   * 1095 B1 复核（评审要求评估的那条）：智能体分支排在 `if (running)` 之前**不能改**。
   * `running` 只跟踪直调出图（`runsRef`），一条在途铸造任务不构成会话归属锁定，
   * 此时发智能体指令是合法入口；把顺序倒过来会把它掐成「仍有铸造任务在运行」。
   * 直调提交一侧的门禁必须原样生效——两半一起断言，否则「不挡智能体」等于没测。
   */
  test('运行中：智能体分支照发，直调分支仍被 running 门禁挡下', async () => {
    const user = userEvent.setup()
    agentCatalogStore.set([catalog('agent-character', '角色设计')])
    const onRunAgent = vi.fn()
    const onSubmit = vi.fn()
    const { unmount } = render(
      <WorkspaceComposer
        {...composerProps({
          activeAgentId: 'agent-character',
          seatSource: 'manual' as const,
          agentMode: 'create' as const,
          running: true,
          value: '给主角换一身铠甲',
          onRunAgent,
          onSubmit,
        })}
      />,
    )
    await user.type(screen.getByRole('textbox', { name: '提示词' }), '{Enter}')
    expect(onRunAgent).toHaveBeenCalledTimes(1)
    expect(onSubmit).not.toHaveBeenCalled()
    unmount()

    agentCatalogStore.set([])
    const nextRun = vi.fn()
    const nextSubmit = vi.fn()
    const direct = render(
      <WorkspaceComposer
        {...composerProps({
          activeAgentId: null,
          seatSource: 'manual' as const,
          running: true,
          value: '画一张海报',
          onRunAgent: nextRun,
          onSubmit: nextSubmit,
        })}
      />,
    )
    await user.type(direct.getByRole('textbox', { name: '提示词' }), '{Enter}')
    expect(nextRun).not.toHaveBeenCalled()
    expect(nextSubmit).not.toHaveBeenCalled()
    expect(toastStore.get().message).toBe('当前仍有铸造任务在运行')
  })
})

/**
 * 1102 水合硬要求：catalog 未就绪时自动分派不可用、发送被实际提交门禁拦住，
 * 绝不静默退化直调或直接生成；就绪后同一句恢复自动命中与提交。
 */
describe('1102 水合门禁：目录未就绪不发车，到货后恢复', () => {
  test('loading 时发送钮禁用、Enter 不触达 onSubmit/onRunAgent、座位不可选；ready 后恢复', async () => {
    agentCatalogStatusStore.set('loading')
    agentCatalogStore.set([
      {
        presetId: 'agent-character',
        name: '角色设计',
        version: '1',
        capabilities: ['image'],
        available: true,
        // 行为修正批：可调集非空才是「预设智能体」，夹具行过这道门槛才落得了座
        callablePresets: ['agent-asset-probe'],
        routingKeywords: { object: ['立绘'], context: [] },
      },
    ] as never)
    const onSubmit = vi.fn()
    const onRunAgent = vi.fn()
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({
          value: '画一张立绘',
          onSubmit,
          onRunAgent,
        })}
      />,
    )
    const send = container.querySelector('.send-btn') as HTMLButtonElement
    expect(send.disabled).toBe(true)
    expect(container.querySelector('[data-testid="agent-seat"] button')?.hasAttribute('disabled')).toBe(true)
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onRunAgent).not.toHaveBeenCalled()

    act(() => agentCatalogStatusStore.set('ready'))
    await waitFor(() => expect((container.querySelector('.send-btn') as HTMLButtonElement).disabled).toBe(false))
    expect(container.querySelector('[data-testid="agent-seat"] button')?.hasAttribute('disabled')).toBe(false)
    // 行为修正批翻正：目录到货后座位恢复可选，但不再长出路由提示条——命中词已不参与归属判定
    expect(container.querySelector('[data-testid="composer-routing"]')).toBeNull()
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', code: 'Enter' })
    await waitFor(() => expect(onRunAgent).toHaveBeenCalledTimes(1))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
