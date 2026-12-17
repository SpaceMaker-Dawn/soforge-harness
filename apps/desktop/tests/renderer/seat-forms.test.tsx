import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { agentCatalogStatusStore, agentCatalogStore } from '@/services/agents'
import { toastStore } from '@/services/toast'
// 1107 第二批收口 X4：真实目录的一行锁——按内置清单复算，不手写条数与档名
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'

/**
 * 座位面（1114 D-01 形态轴退场后本文件只剩**归属**一轴）。
 *
 * 原「1101a I-01：智能体描述符 forms 驱动形态控件」 describe 的九条用例里，四形态芯片／只读形态名／
 * 「+」菜单按 forms 过滤／`selectAgent` 落 `forms[0]` 源码锁共五条失去对象，一并登记为删锁；
 * 从 `composer-mode-menu-dom.test.tsx`（本批删除）接过来两条仍然成立的界面半边：
 * 锁定态下「指定智能体」随控件退场、空框回车被拦截且不发起运行。
 */

vi.mock('@/services/agents', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/agents')>()
  return { ...actual, loadAgentCatalog: async () => actual.agentCatalogStore.get() }
})

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const VIEW = join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx')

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
    seatSource: 'manual' as const,
    seatLocked: false,
    onSeatPick: vi.fn(),
    onChapterImport: vi.fn(),
    organizePrompt: false,
    onOrganizePromptChange: vi.fn(),
    onRunAgent: vi.fn(),
    isDraftCommand: () => false,
    onCancel: vi.fn(),
    onOpenFolder: vi.fn(),
    onRefreshBranch: vi.fn(),
    onOpenModelSettings: vi.fn(),
    planPhase: null,
    planBusy: false,
    onTogglePlan: vi.fn(),
    ...overrides,
  }
}

/** 1114 D-01：夹具不再有 `forms`——座位只认「可落座的预设描述符」，判据是 `callablePresets` 非空 */
function agent(presetId: string, name: string) {
  return {
    presetId,
    name,
    version: '1',
    capabilities: ['image'],
    available: true,
    callablePresets: ['agent-character'],
  }
}

const TWELVE = Array.from({ length: 12 }, (_, index) => agent(`agent-${index + 1}`, `智能体${index + 1}`))

beforeEach(() => {
  agentCatalogStatusStore.set('ready')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  toastStore.set({ visible: false, message: '' })
})

describe('1101a I-01 → 1114 D-01：座位下拉只承载归属一轴', () => {
  test('座位下拉选项＝夹具里每枚可落座描述符，两枚哨兵行不再在场', async () => {
    // 行为修正批（用户 2026-12-16 拍板）：「自动（按需求）」与「直接生成（不归属智能体）」整体退场
    agentCatalogStore.set(TWELVE as never)
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    const trigger = container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement
    fireEvent.click(trigger)
    const listbox = await screen.findByRole('listbox')
    const options = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    // 行数按夹具复算（只有每枚 preset）：写死条数时目录增员这里是假绿
    expect(options).toHaveLength(TWELVE.length)
    const listed = options.map((row) => row.textContent ?? '').join('\n')
    expect(listed).not.toContain('自动（按需求）')
    expect(listed).not.toContain('直接生成')
    expect(options[0]!.textContent).toContain('智能体1')
    await userEvent.keyboard('{Escape}')
  })

  test('座位下拉只列启用中的预设：停用的描述符连行都不出现', async () => {
    // 判据 D-01 的用户可见半边——「设置里选得出、座位绑不上」的假开关必须由下拉侧同源拦掉
    const mixed = [
      agent('agent-on', '启用员'),
      { ...agent('agent-off', '停用员'), available: false },
    ]
    agentCatalogStore.set(mixed as never)
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    fireEvent.click(container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement)
    const listbox = await screen.findByRole('listbox')
    const rows = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    expect(rows).toHaveLength(1)
    expect(rows[0]!.textContent).toContain('启用员')
    expect(rows.map((row) => row.textContent ?? '').join('\n')).not.toContain('停用员')
    await userEvent.keyboard('{Escape}')
  })

  test('1107 第二批 WP-UI：preset 行说明取描述符现文，截断钩子带 `title` 全文', async () => {
    const longText = '这是一句刻意写长的描述语，用来验证说明行只占两行而全文仍可悬停取到'.repeat(3)
    const THREE = [
      { ...agent('agent-long', '长说明员'), description: longText },
      { ...agent('agent-short', '短说明员'), description: '短句说明' },
      agent('agent-bare', '无说明员'),
    ]
    agentCatalogStore.set(THREE as never)
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    fireEvent.click(container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement)
    const listbox = await screen.findByRole('listbox')
    const rows = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    // 行数按夹具复算（只有每枚 preset）：改前这里写死 5，与上面那句注释互打
    expect(rows).toHaveLength(THREE.length)
    const rowOf = (name: string) => rows.find((row) => (row.textContent ?? '').includes(name)) as HTMLElement
    for (const name of ['长说明员', '短说明员']) {
      const desc = rowOf(name).querySelector<HTMLElement>('.composer-seat-desc') as HTMLElement
      expect(desc, `${name} 的说明行没挂上截断钩子`).toBeTruthy()
      expect(desc.getAttribute('title'), `${name} 的说明行没有悬停全文`).toBe(desc.textContent)
    }
    expect(rowOf('长说明员').querySelector('.composer-seat-desc')?.textContent).toBe(longText)
    expect(rowOf('短说明员').querySelector('.composer-seat-desc')?.textContent).toBe('短句说明')
    // 说明来自注册表，不是界面侧写死的那句「手动」；描述符没给这句话就不落第二行
    expect(rowOf('长说明员').textContent).not.toContain('手动指定')
    expect(rowOf('无说明员').querySelector('.so-option__description')).toBeNull()
    // 三枚行名互不相同（哨兵行退场后不该出现同文重复行）
    expect(rows).toHaveLength(new Set(rows.map((row) => row.textContent)).size)
    expect(document.querySelector('.so-select__menu.composer-seat-menu')).toBeTruthy()
    await userEvent.keyboard('{Escape}')
  })

  /**
   * 1107 第二批收口 X4：手写夹具覆盖不到真实目录——某枚新角色从下拉里缺席也不会红。
   * 本例把夹具换成 `AGENT_PRESET_MANIFEST` 的逐枚投影（条数与名单同源），三枚新角色再逐枚点名。
   *
   * 行为修正批（用户 2026-12-16 拍板）翻正：座位只剩「预设智能体」＝可调集非空那一组，
   * 所以条数与点名集都按可调集复算；被排除的资产子智能体改用「不在场」锁钉住，
   * 并留下限断言防止「判据把整组筛空也让本例绿」。
   */
  test('1107 第二批收口 X4：真实目录逐枚进座位下拉，三枚新角色点名在场', async () => {
    const catalog = AGENT_PRESET_MANIFEST.map((entry) => {
      const descriptor = entry.preset.descriptor
      return {
        presetId: descriptor.presetId,
        name: descriptor.name,
        version: descriptor.version,
        capabilities: descriptor.capabilities,
        available: descriptor.available,
        description: descriptor.description,
        // 可调集仍随目录带出：它是设置页分组与调起面的判据，不再决定能否落座（1114 Q-01）
        callablePresets: descriptor.callablePresets,
      }
    })
    const seatable = catalog.filter((item) => item.available)
    const assetRows = catalog.filter(
      (item) => item.available && (item.callablePresets?.length ?? 0) === 0,
    )
    // 下限：两组都非空，否则「放开面」退化成「名单本来就全铺」的空转判据
    expect(seatable.length, '内置清单里一枚预设都没有，分组判据失效').toBeGreaterThan(0)
    expect(assetRows.length, '内置清单里一枚资产子智能体都没有，放开面无从复算').toBeGreaterThan(0)
    expect(assetRows.length).toBeLessThan(seatable.length)
    agentCatalogStore.set(catalog as never)
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    fireEvent.click(container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement)
    const listbox = await screen.findByRole('listbox')
    const rows = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    // 条数由清单复算（每一枚启用且可用的 preset）：本例的目录是测试自己按 manifest 铺进下拉的，
    // 红只证明「渲染层把 manifest 逐枚铺进下拉」；宿主装配腿与 `agents:list` 出参形状不在本例射程内，
    // 装配完整性另见 tests/domain/agent-preset-manifest.test.ts。
    expect(rows).toHaveLength(seatable.length)
    const listed = rows.map((row) => row.textContent ?? '').join('\n')
    for (const entry of seatable) {
      expect(listed, `座位下拉里没有 ${entry.presetId} 的档名`).toContain(entry.name)
    }
    // 1114 Q-01 翻正（用户 2026-12-17 拍板「放开到全部 15 枚」）：原断言是「座位下拉里仍有资产子智能体
    // `${entry.presetId}`」即资产行不得在场，现按同一条枚数复算——资产行必须逐枚出现在下拉里。
    for (const entry of assetRows) {
      expect(listed, `座位下拉里没有放开的资产预设 ${entry.presetId}`).toContain(entry.name)
    }
    for (const presetId of ['agent-video-blogger', 'agent-ad-creative', 'agent-novelist']) {
      const entry = seatable.find((item) => item.presetId === presetId)
      expect(entry, `内置清单里没有 ${presetId}`).toBeTruthy()
      const name = String(entry!.name)
      const row = rows.find((node) => (node.textContent ?? '').includes(name)) as HTMLElement
      expect(row, `座位下拉里没有 ${presetId} 那一行`).toBeTruthy()
      // 1107 收口第二轮 F-6：toContain('') 恒真，说明位为空时上一枚断言会静默放行——先钉下限再比子串
      const desc = String(entry!.description)
      expect(desc.length, `${presetId} 的描述符没有说明`).toBeGreaterThan(0)
      expect(row.textContent, `${presetId} 那行没带描述符说明`).toContain(desc)
    }
    await userEvent.keyboard('{Escape}')
  })

  test('落座后 hero 行零形态控件：无芯片、无只读形态名、无旧徽章、无撤销条', () => {
    const four = [
      agent('agent-artist', '原画师'),
      agent('agent-writer', '文案'),
      agent('agent-director', '导演'),
      agent('agent-editor', '剪辑'),
    ]
    agentCatalogStore.set(four as never)
    for (const item of four) {
      const { container, unmount } = render(
        <WorkspaceComposer {...composerProps({ activeAgentId: item.presetId })} />,
      )
      expect(container.querySelectorAll('[data-testid="composer-form-chip"]')).toHaveLength(0)
      expect(container.querySelectorAll('[data-testid="composer-form-readonly"]')).toHaveLength(0)
      expect(container.querySelector('[data-testid="composer-mode-badge"]')).toBeNull()
      expect(container.querySelector('[data-testid="composer-mode-undo"]')).toBeNull()
      // 行为修正批：来源徽章（自动分派／手动改选／未分派）随关键词腿退场，座位只剩预设名本身
      expect(container.querySelector('.composer-seat-badge')).toBeNull()
      expect(container.querySelector('.composer-seat-select')?.textContent).toContain(item.name)
      unmount()
    }
  })

  /**
   * 从 `composer-mode-menu-dom.test.tsx` 接过来的两条界面半边（该文件随形态轴整面删除）：
   * 1095 D-03 / AC-40 的「锁定即控件不存在」与 1095 验收第 2 轮 N1 的「空框不静默发空包」。
   * 原判词里的形态读数（`aria-current` 行集、撤销条播报「切后」档、菜单零枚举字面量）不再有意义，
   * 组件零形态字面量那条改由 `free-mode-gate.test.ts` 的 T1 死名锁承担。
   */
  test('D-03 / AC-40：锁定态下「指定智能体」不是死钮——锁定即控件不存在', async () => {
    agentCatalogStore.set([agent('agent-character', '角色设计')] as never)
    const { container, rerender } = render(
      <WorkspaceComposer {...composerProps({ activeAgentId: 'agent-character', seatLocked: true })} />,
    )
    await userEvent.click(container.querySelector('.composer-add') as HTMLElement)
    const lockedMenu = await screen.findByRole('menu')
    // 锁态下座位已是只读标签（WorkspaceView 渲 `agent-seat-locked`），这一项按下去无事发生 → 移除
    expect(lockedMenu.textContent).not.toContain('指定智能体')
    // 导入项仍在：移除的是锁态那一枚入口，不是整个「+」菜单
    expect(lockedMenu.querySelectorAll('[data-testid="composer-chapter-import"]')).toHaveLength(1)
    rerender(<WorkspaceComposer {...composerProps({ activeAgentId: 'agent-character', seatLocked: false })} />)
    const openMenu = (screen.getByRole('menu') as HTMLElement).textContent ?? ''
    expect(openMenu).toContain('指定智能体')
  })

  test('N1 第三腿：空框回车被指令位空值文案拦下，不发起运行', async () => {
    agentCatalogStore.set([agent('agent-character', '角色设计')] as never)
    const onRunAgent = vi.fn()
    render(
      <WorkspaceComposer
        {...composerProps({ value: '', activeAgentId: 'agent-character', onRunAgent })}
      />,
    )
    toastStore.set({ visible: false, message: '' })
    await userEvent.click(screen.getByRole('textbox') as HTMLTextAreaElement)
    await userEvent.keyboard('{Enter}')
    expect(onRunAgent).not.toHaveBeenCalled()
    await waitFor(() => expect(toastStore.get().message).toContain('请填写创作指令或章节文本'))
  })

  test('selectAgent(presetId) 只落归属与来源，不再顺带落形态（源码接线锁）', () => {
    const source = readFileSync(VIEW, 'utf8')
    const start = source.indexOf('function selectAgent(')
    expect(start, 'WorkspaceView 缺 selectAgent').toBeGreaterThan(0)
    const end = source.indexOf('\n    function ', start + 10)
    const body = source.slice(start, end > start ? end : start + 4000)
    /**
     * 1114 D-01：原四条形态半边失去对象，照录在此——
     * `expect(body).toContain('.forms?.[0]')`、
     * `expect(body).toContain('switchComposerMode(targetForm, { chapterLoaded: chapterLoadedRef.current })')`、
     * `expect(body).toMatch(/1099|D-18/)`（1099 D-18「切智能体顺带落形态」的例外登记随轴退场）、
     * 以及 1100a 起加的 `expect(body).toContain("modeSource: 'manual'")`。
     * 反向锁取而代之：切座只写归属两枚字段，形态符号一律不得回来。
     */
    expect(body).not.toMatch(/switchComposerMode|forms\?\.|agentMode|hydrateAgentMode|modeSource/)
    expect(body).toContain("writeAgentContext(sessionId, { presetId, source: 'manual' })")
    // 行为修正批：座位只能是明确预设，「清空归属」那一档（原 `presetId: ''` 分支）随之退场
    expect(body).not.toContain("presetId: ''")
    expect(body).toContain('invalidatePassThrough(')
    expect(body).toContain('seatTouchedRef.current = true')
  })
})
