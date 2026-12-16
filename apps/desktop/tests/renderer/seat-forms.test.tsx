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
import { selectableComposerModes } from '@/workspace/composerMode'
// 1107 第二批收口 X4：真实目录的一行锁——按内置清单复算，不手写条数与档名
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'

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
    agentMode: 'create' as const,
    onModeSwitch: vi.fn(),
    onModeUndo: vi.fn(),
    modeUndo: null,
    onChapterImport: vi.fn(),
    chapterLoaded: false,
    onChapterClear: vi.fn(),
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

function agent(presetId: string, name: string, forms?: string[]) {
  return {
    presetId,
    name,
    version: '1',
    capabilities: ['image'],
    available: true,
    // 行为修正批：座位只列预设智能体（判据＝可调集非空），夹具行了这道门槛才落得了座
    callablePresets: ['agent-character'],
    ...(forms ? { forms } : {}),
  }
}

const TWELVE = Array.from({ length: 12 }, (_, index) =>
  agent(`agent-${index + 1}`, `智能体${index + 1}`, ['create']),
)

beforeEach(() => {
  agentCatalogStatusStore.set('ready')
})

afterEach(() => {
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
  toastStore.set({ visible: false, message: '' })
})

describe('1101a I-01：智能体描述符 forms 驱动形态控件', () => {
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
      agent('agent-on', '启用员', ['create']),
      { ...agent('agent-off', '停用员', ['create']), available: false },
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
      { ...agent('agent-long', '长说明员', ['create']), description: longText },
      { ...agent('agent-short', '短说明员', ['create']), description: '短句说明' },
      agent('agent-bare', '无说明员', ['create']),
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
    // 两枚有说明的行不同句（哨兵行退场后不该出现同文重复行）
    expect(rows).toHaveLength(new Set(rows.map((row) => row.textContent)).size)
    expect(document.querySelector('.so-select__menu.composer-seat-menu')).toBeTruthy()
    await userEvent.keyboard('{Escape}')
  })

  /**
   * 1107 第二批收口 X4：上面两枚条数锁读的是手写夹具，真实目录（内置清单 15 枚）与三枚新角色
   * 从下拉里缺席也不会红。本例把夹具换成 `AGENT_PRESET_MANIFEST` 的逐枚投影——条数与名单同源，
   * 三枚新 id 再逐枚点名一次（档名 + 描述符说明都得在那一行上）。
   *
   * 行为修正批（用户 2026-12-16 拍板）翻正：座位只剩「预设智能体」＝可调集非空那一组，
   * 所以条数与点名集都按可调集复算；被排除的那几枚资产子智能体改用「不在场」锁钉住，
   * 并留一枚下限断言防止「判据把整组筛空也让本例绿」。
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
        forms: descriptor.forms,
        // 可调集是「预设／资产」分组的唯一判据，缺了这一位整组都落不了座
        callablePresets: descriptor.callablePresets,
      }
    })
    const seatable = catalog.filter(
      (item) => item.available && (item.callablePresets?.length ?? 0) > 0,
    )
    const assetRows = catalog.filter(
      (item) => item.available && (item.callablePresets?.length ?? 0) === 0,
    )
    // 下限：两组都非空，否则本例退化成「全铺进下拉」的空转判据
    expect(seatable.length, '内置清单里一枚预设都没有，分组判据失效').toBeGreaterThan(0)
    expect(assetRows.length, '内置清单里一枚资产子智能体都没有，退场锁失效').toBeGreaterThan(0)
    expect(seatable.length + assetRows.length).toBe(catalog.length)
    agentCatalogStore.set(catalog as never)
    const { container } = render(<WorkspaceComposer {...composerProps()} />)
    fireEvent.click(container.querySelector('[data-testid="agent-seat"] [role="combobox"]') as HTMLElement)
    const listbox = await screen.findByRole('listbox')
    const rows = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]'))
    // 条数由清单复算（只有每枚可落座 preset）：本例的目录是测试自己按 manifest 铺进下拉的，
    // 红只证明「渲染层把 manifest 逐枚铺进下拉」；宿主装配腿与 `agents:list` 出参形状不在本例射程内，
    // 装配完整性另见 tests/domain/agent-preset-manifest.test.ts。
    expect(rows).toHaveLength(seatable.length)
    const listed = rows.map((row) => row.textContent ?? '').join('\n')
    for (const entry of seatable) {
      expect(listed, `座位下拉里没有 ${entry.presetId} 的档名`).toContain(entry.name)
    }
    // 资产子智能体只被预设调起，不再出现在座位面上（原话：「只作为预设 Agent 调用」）
    for (const entry of assetRows) {
      expect(listed, `座位下拉里仍有资产子智能体 ${entry.presetId}`).not.toContain(entry.name)
    }
    for (const presetId of ['agent-video-blogger', 'agent-ad-creative', 'agent-novelist']) {
      const entry = seatable.find((item) => item.presetId === presetId)
      expect(entry, `内置清单里没有 ${presetId}，或它没声明可调集`).toBeTruthy()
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

  test('四身份单形态：无形态芯片、无旧形态徽章、无只读形态名', () => {
    const four = [
      agent('agent-artist', '原画师', ['create']),
      agent('agent-writer', '文案', ['analyze']),
      agent('agent-director', '导演', ['create']),
      agent('agent-editor', '剪辑', ['analyze']),
    ]
    agentCatalogStore.set(four as never)
    for (const item of four) {
      const { container, unmount } = render(
        <WorkspaceComposer
          {...composerProps({
            activeAgentId: item.presetId,
            agentMode: item.forms![0],
          })}
        />,
      )
      expect(container.querySelectorAll('[data-testid="composer-form-chip"]')).toHaveLength(0)
      expect(container.querySelectorAll('[data-testid="composer-form-readonly"]')).toHaveLength(0)
      expect(container.querySelector('[data-testid="composer-mode-badge"]')).toBeNull()
      // 行为修正批：来源徽章（自动分派／手动改选／未分派）随关键词腿退场，座位只剩预设名本身
      expect(container.querySelector('.composer-seat-badge')).toBeNull()
      expect(container.querySelector('.composer-seat-select')?.textContent).toContain(item.name)
      unmount()
    }
  })

  test('多形态座位未锁定：渲染芯片，选中态跟当前形态，点击上抛注册表形态 id', async () => {
    agentCatalogStore.set([agent('agent-multi', '多面手', ['analyze', 'create'])] as never)
    const onModeSwitch = vi.fn()
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({ activeAgentId: 'agent-multi', agentMode: 'create', onModeSwitch })}
      />,
    )
    const chips = () => Array.from(container.querySelectorAll<HTMLElement>('[data-testid="composer-form-chip"]'))
    expect(chips().map((chip) => chip.textContent)).toEqual(['分析模式', '创作模式'])
    expect(chips().map((chip) => chip.dataset.form)).toEqual(['analyze', 'create'])
    expect(chips()[1]!.getAttribute('aria-pressed')).toBe('true')
    expect(chips()[0]!.getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(chips()[0]!)
    expect(onModeSwitch).toHaveBeenCalledTimes(1)
    expect(onModeSwitch).toHaveBeenCalledWith('analyze')
    expect(container.querySelector('[data-testid="composer-mode-badge"]')).toBeNull()
  })

  test('多形态座位已锁定：不出可点芯片，出只读形态名', () => {
    agentCatalogStore.set([agent('agent-multi', '多面手', ['analyze', 'create'])] as never)
    const { container } = render(
      <WorkspaceComposer
        {...composerProps({ activeAgentId: 'agent-multi', agentMode: 'analyze', seatLocked: true })}
      />,
    )
    expect(container.querySelectorAll('[data-testid="composer-form-chip"]')).toHaveLength(0)
    const readonly = container.querySelector('[data-testid="composer-form-readonly"]')
    expect(readonly?.textContent).toBe('分析模式')
  })

  test('「+」菜单形态组只列描述符 forms 内的行；纯生成座位保留全量注册表行', async () => {
    agentCatalogStore.set([agent('agent-single', '单面手', ['create'])] as never)
    const { container } = render(
      <WorkspaceComposer {...composerProps({ activeAgentId: 'agent-single', agentMode: 'create' })} />,
    )
    await userEvent.click(container.querySelector('.composer-add') as HTMLElement)
    const menu = await screen.findByRole('menu')
    const rows = Array.from(menu.querySelectorAll<HTMLElement>('[data-composer-mode]'))
    expect(rows.map((row) => row.getAttribute('data-composer-mode'))).toEqual(['create'])
    await userEvent.keyboard('{Escape}')

    agentCatalogStore.set([])
    const second = render(<WorkspaceComposer {...composerProps({ activeAgentId: null })} />)
    await userEvent.click(second.container.querySelector('.composer-add') as HTMLElement)
    const fullMenu = await screen.findByRole('menu')
    expect(fullMenu.querySelectorAll('[data-composer-mode]')).toHaveLength(selectableComposerModes().length)
  })

  test('selectAgent(presetId) 切换智能体时把形态重置为该描述符 forms[0]（源码接线锁）', () => {
    const source = readFileSync(VIEW, 'utf8')
    const start = source.indexOf('function selectAgent(')
    expect(start, 'WorkspaceView 缺 selectAgent').toBeGreaterThan(0)
    const end = source.indexOf('\n    function ', start + 10)
    const body = source.slice(start, end > start ? end : start + 4000)
    expect(body).toContain('.forms?.[0]')
    expect(body).toContain('switchComposerMode(targetForm, { chapterLoaded: chapterLoadedRef.current })')
    // 1099 D-18 登记例外：此处是「切智能体顺带落形态」的显式例外
    expect(body).toMatch(/1099|D-18/)
    // 行为修正批：座位只能是明确预设，「清空归属」那一档（原 `presetId: ''` 分支）随之退场
    expect(body).not.toContain("presetId: ''")
    expect(body).toContain('invalidatePassThrough(')
    expect(body).toContain('seatTouchedRef.current = true')
  })
})
