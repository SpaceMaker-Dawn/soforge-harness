import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { WorkspaceView } from '@/components/WorkspaceView'
import { agentCatalogStore, agentCatalogStatusStore } from '@/services/agents'
import type { WorkspaceSessionStore } from '@/workspace/data/sessionStore'
import type { WorkspaceSessionDoc } from '@desktop/shared/workspace'

/**
 * 1095 D-01 / D-07 的**挂载态**判据：本文件是全仓第一个真挂载 `WorkspaceView` 的用例
 * （改前 `grep -rln "render(<WorkspaceView" apps/desktop/tests` = 0 命中）。
 *
 * 为什么必须挂到这一层：D-01 是「欢迎态 `agentRunStarting === activeSessionId` 两侧同为 `null`
 * → 恒真 → 首帧即锁座」，它跨 `WorkspaceView`（判锁）与 `WorkspaceComposer`（按锁渲染）两个组件，
 * 只在 composer 一层挂载永远看不到 `seatLocked` 的真实取值；而源码串断言（`free-mode-gate` 旧写法）
 * 恰恰把那条错误表达式原样锁死过一轮。
 *
 * 桥替身：`desktopBridge() → null` 是本仓既有的降级口径（组件内 15 处 `hasDesktopBridge()` 守卫），
 * 于是挂载即落在「无会话、无在途运行」的欢迎态——正是 D-01 的靶态；判锁、座位、投影条全是真代码。
 *
 * 1114 D-01 形态轴退场后，本文件失去对象的两条挂载态用例照录在此——
 * - 「D-04：欢迎态点「+ → 会话态」切档，输入框占位随之改口且无残留徽章」：靶子是
 *   `[data-composer-mode][aria-current="true"]` 行集与「挑一枚文案与当前项不同的行」的切档动作，
 *   菜单行与 `defaultMode` 链一起退场后没有可点的第二档；
 * - 「N1：资料位回切保留正文，撤销对称回到切前形态与正文（原缺陷是清空）」：
 *   `selectableComposerModes().find((row) => row.payloadField === 'chapterText')`、
 *   `composerInstructionMode()`、`composer-mode-undo` 撤销条与「改用创作指令」菜单项（六语该词面已同步清零）。
 * 两条的退场由下面「挂载态零形态控件与零撤销条」那条合并反证锁承接——它在真视图里断
 * `[data-composer-mode]` 行集为 0、撤销条与芯片为 0，而不是只在 composer 组件层断。
 */

vi.mock('@/runtime/adapters/electron/bridge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/runtime/adapters/electron/bridge')>()
  return { ...actual, desktopBridge: () => null }
})

// jsdom 没有 scrollTo：滚动同步是真代码，替身只补这个缺失的宿主 API，不改判定路径
Element.prototype.scrollTo = () => {}

/** 空存储：`list()` 返回零会话，等价于新用户首帧 */
function emptyStore(): WorkspaceSessionStore {
  return {
    persistent: true,
    userId: 'user-1',
    list: async () => [] as WorkspaceSessionDoc[],
    listAll: async () => [] as WorkspaceSessionDoc[],
    put: async () => {},
    remove: async () => {},
    listWorkspaces: async () => [],
    putWorkspace: async () => {},
    close: () => {},
  }
}

/**
 * 座位名单夹具：两枚可落座预设，用来验「敲入命中词不改座位」需要目录里确有第二枚候选。
 * 1114 Q-01：座位取值域＝启用且 `available` 的全部预设，`callablePresets` 只作设置页分组与
 * 调起面，不再决定能否落座——这里保留该字段是为了贴近真目录形制，不是落座前提。
 * 1114 D-01：夹具不再有 `forms`——形态声明随轴退场，座位只认归属。
 */
const AGENT_CHARACTER = {
  presetId: 'agent-character',
  name: '角色设计',
  version: '1',
  capabilities: ['image'],
  available: true,
  callablePresets: ['agent-asset-probe'],
}
const AGENT_ECOMMERCE = {
  presetId: 'agent-ecommerce',
  name: '电商主图',
  version: '1',
  capabilities: ['image'],
  available: true,
  callablePresets: ['agent-asset-probe'],
}
/** 1114 Q-01 的放开面对象：与真目录里 8 枚资产预设同形制——缺省 `callablePresets`，但仍可落座 */
const AGENT_ASSET_ONLY = {
  presetId: 'agent-monster',
  name: '怪物设定',
  version: '1',
  capabilities: ['image'],
  available: true,
}

function mountView() {
  return render(
    <WorkspaceView
      store={emptyStore()}
      userId="user-1"
      memberActive
      onOpenSettings={vi.fn()}
      onLogout={vi.fn()}
      onTitle={vi.fn()}
      onStats={vi.fn()}
      onMembershipRequired={vi.fn()}
      onLoginRequired={vi.fn()}
      onSignIn={vi.fn()}
    />,
  )
}

afterEach(() => {
  vi.clearAllMocks()
  // 目录是模块级 store，本文件内会跨用例存活：播种过的那两枚预设必须清掉，
  // 否则后面的「无桥→空名单」用例会被上一条污染。
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
})

test('D-01：欢迎态（无消息、无在途运行）座位不得判锁——智能体下拉可选、无锁定标记', async () => {
  mountView()
  // 恒真 bug 的症状就是「首帧只有 agent-seat-locked」，所以先断可选项在场
  const seat = await screen.findByTestId('agent-seat')
  expect(screen.queryByTestId('agent-seat-locked')).toBeNull()
  expect(seat.querySelector('button')).not.toBeNull()
  expect(seat.querySelector('button')!.hasAttribute('disabled')).toBe(false)
})

/**
 * 1114 Q-01（用户 2026-12-17 拍板「放开到全部 15 枚」）：可调集为空的资产预设也是座位。
 * 原形制（行为修正批）：这枚行被 `selectableAgentEntries` 挡在名单外，未配默认座位时兜到名单里
 * 的下一枚；现形制：它排在目录首位，座位就落它，下拉也列得出它——分组只作用设置页的卡网格。
 */
test('Q-01：无可调集的资产预设排在首位时照样落座、并在下拉里列行', async () => {
  agentCatalogStore.set([AGENT_ASSET_ONLY, AGENT_CHARACTER] as never)
  agentCatalogStatusStore.set('ready')
  mountView()
  const seat = await screen.findByTestId('agent-seat')
  const combobox = seat.querySelector('button') as HTMLButtonElement
  await waitFor(() => expect(combobox.textContent ?? '').toContain('怪物设定'))
  await userEvent.click(combobox)
  const options = await waitFor(() => {
    const found = Array.from(document.querySelectorAll('[role="option"]'))
    expect(found.length).toBeGreaterThan(0)
    return found
  })
  expect(options.map((node) => node.textContent ?? '').join('')).toContain('角色设计')
  await userEvent.keyboard('{Escape}')
})

/**
 * 行为修正批（用户 2026-12-16 拍板）翻正：原「敲入命中词后自动分派投影行出现」这条判据随关键词腿
 * 整体退场——座位只显示明确预设，敲入文本不得改座位、也不得再长出任何分派面。
 * 词表算法与 `check-agent-keywords` 仍在位（`agentRouting.test.ts` 覆盖），但视图侧已无消费者。
 */
test('D-01/D-04：座位恒为名单首枚预设，敲入命中词不再产生自动分派面', async () => {
  agentCatalogStore.set([AGENT_CHARACTER, AGENT_ECOMMERCE] as never)
  agentCatalogStatusStore.set('ready')
  mountView()
  const seat = await screen.findByTestId('agent-seat')
  expect(screen.queryByTestId('agent-seat-locked')).toBeNull()
  const combobox = seat.querySelector('button') as HTMLButtonElement
  // 没配过默认座位 → 落名单首枚（不是「自动」，也不是空占位）
  await waitFor(() => expect(combobox.textContent ?? '').toContain('角色设计'))
  const before = combobox.textContent
  const box = await screen.findByRole('textbox')
  // 「少女」是 character 一级独占词（旧算法在此处会把本轮判给角色设计并显投影条）
  await userEvent.type(box, '画一个赛博少女')
  await waitFor(() => expect(box.value).toContain('赛博少女'))
  expect(screen.queryByTestId('composer-routing')).toBeNull()
  expect(document.querySelector('.composer-seat-badge')).toBeNull()
  expect(combobox.textContent).toBe(before)
})

/**
 * 1114 D-01 的挂载态退场锁（合并原 D-04 与 N1 两条的可观察面）：真视图打开「+」菜单后，
 * 菜单里既没有形态行、也没有切档留下的撤销条与芯片——这两件事原先分别由
 * 「点完菜单除了 aria-current 什么都不变」与「撤销条六语无条件播报『正文仍保留』」两条用例钉住。
 * 正文不被任何切档动作销毁：本例输入长文本后开菜单、点「指定智能体」以外的常规项，正文须原样在场。
 */
test('挂载态零形态控件：「+」菜单无形态行、无撤销条、切座不碰正文', async () => {
  agentCatalogStore.set([AGENT_CHARACTER, AGENT_ECOMMERCE] as never)
  agentCatalogStatusStore.set('ready')
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await userEvent.type(box, '第一章 暮色下的废弃工厂，看台空无一人')
  const typed = box.value
  await userEvent.click(document.querySelector('.composer-add') as HTMLElement)
  const menu = await screen.findByRole('menu')
  expect(menu.querySelectorAll('[data-composer-mode]')).toHaveLength(0)
  expect(document.querySelectorAll('[data-testid="composer-mode-undo"]')).toHaveLength(0)
  expect(document.querySelectorAll('[data-testid="composer-form-chip"]')).toHaveLength(0)
  // 菜单仍是有内容的真菜单（章节导入在场），不是「整面空掉」造成的假绿
  expect(menu.querySelectorAll('[data-testid="composer-chapter-import"]')).toHaveLength(1)
  await userEvent.keyboard('{Escape}')
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(typed)
})
