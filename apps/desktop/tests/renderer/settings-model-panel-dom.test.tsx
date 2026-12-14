import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fileURLToPath } from 'node:url'
import type { LlmProbeResult, ModelConnectionPublic, ModelState } from '@desktop/shared/ipc'
import type { ModelsSnapshot } from '@/services/models'
import {
  CUSTOM_PROVIDER_ID,
  baseUrlKindOf,
  matchModelPreset,
  presetsOfKind,
  providerKindOf,
} from '@desktop/shared/model-presets'

/**
 * 模型设置面板的 DOM 契约（排版与表单交互改造轮）。
 *
 * 判定对象（改造轮每条诉求各有对应断言，不是「渲染不报错」）：
 * ① 「模型连接」板块外壳确实不在（无小节标题、无 mono、无说明段），连接行与「当前生效」同卡；
 * ② 「+ 添加连接」落在 `.settings-page-head` 内，点开的是 `role="dialog"` 抽屉（Portal 到 body），
 *    页内 `.settings-card` 枚数不因开表单而 +1；脏表单禁遮罩关闭，✕/Esc 仍直接丢弃；
 * ③ 接入方式卡联动：默认远程、本地隐藏 API Key 且预填 127.0.0.1、下拉按方式过滤、切回远程 Key 回来；
 * ④ 测试/激活/编辑/删除四个动作仍打到服务层；⑤ 达 20 上限时按钮禁用并补一行 maxReached。
 *
 * 缺陷修复轮（评审 + 真机验收坐实）追加一组锁（a…h），都是上一轮**结构性漏掉**的判定：
 * a 抽屉开着时添加钮置灰；b 编辑态未改字段遮罩仍可关（脏基线随 openEdit 重置）；
 * c 编辑→关闭→新增不带上一条连接的残值（c2 另锁明文 Key 在关闭当帧即清零）；
 * d 切接入方式不覆写已填端点；e 本地方式下手改非预设本机地址仍粘本地且下拉有「自定义」；
 * h 焦点掉回 body 时 Esc 仍可关（面板侧文档级兜底——`SoDrawer` 的 Esc 通道挂在面板元素上）；
 * f/g 是 CSS 产物串锁——jsdom 不做层叠合成，方式卡被 `.sf-site button` 裸化、抽屉内下拉被
 * 遮罩压在下面这两件事在 DOM 断言里永远为真，只能读样式源。
 *
 * 绕开的面（写清楚，避免被当成真桥覆盖）：`@/services/models` 换成内存替身——jsdom 无桌面桥时
 * `ensureModelsLoaded()` 会把状态判成 `unavailable`，被测的连接行根本不渲染；`@/services/toast`
 * 同样替身化，免得断言被 toast DOM 干扰。替身化的只有取数与写盘，渲染、联动、校验与禁用口径
 * 都仍是生产代码；服务层与宿主侧的真实链路本用例不证（含 `activeId` 首条自动激活）。
 * f/g 锁的是样式源文本，**不证明**层叠真效果与可点性——那要真机（截图见 `docs/test-evidence/`）。
 *
 * 加载态三支（`loading` / `error` / `unavailable`）此前只在文字里被「绕开」，真机主实例内又不可达
 * （boot 期已 ready、失败腿无注入点、无桥腿要 `!hasDesktopBridge()`）——故这里改用替身状态位补齐
 * 可见文案与重试入口的真调用（L1…L3）。K1…K3 锁 1076 G-1：接入方式 `kind` 现在落库并回读，
 * 编辑按落库值打开、保存载荷带该位，老行（无 `kind`）仍按预设表派生。
 */

const RENDERER = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/renderer/src')
const DESKTOP_CSS = join(RENDERER, 'styles/desktop.css')
const WEBSITE_CSS = join(RENDERER, 'styles/website.css')

const fakes = vi.hoisted(() => ({
  snapshot: { status: 'idle', state: null } as { status: string; state: unknown },
}))

const probeResult: LlmProbeResult = { ok: true, latencyMs: 42, model: 'llama3.1', sample: 'pong' }

vi.mock('@/services/models', () => ({
  useModels: () => fakes.snapshot as unknown as ModelsSnapshot,
  ensureModelsLoaded: vi.fn(async () => {}),
  probeModel: vi.fn(async () => probeResult),
  setModelEnabled: vi.fn(async () => fakes.snapshot.state),
  deleteModel: vi.fn(async () => fakes.snapshot.state),
  saveModel: vi.fn(async () => fakes.snapshot.state),
}))

vi.mock('@/services/toast', () => ({ showToast: vi.fn() }))

import { deleteModel, ensureModelsLoaded, probeModel, saveModel, setModelEnabled } from '@/services/models'
import { SettingsModelPanel } from '@/components/settings/SettingsModelPanel'

function connectionOf(overrides: Partial<ModelConnectionPublic> = {}): ModelConnectionPublic {
  return {
    id: 'conn-1',
    name: '工作机 Ollama',
    protocol: 'openai-compatible',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'llama3.1',
    hasKey: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  }
}

/** 替身快照：默认两条连接（首条即当前激活），保证连接行与「非激活行」都在 */
function stateOf(connections: ModelConnectionPublic[]): ModelState {
  return {
    connections,
    activeId: connections[0]?.id ?? null,
    persisted: true,
    effective: {
      source: connections.length ? 'user' : 'none',
      model: connections[0]?.model ?? null,
      connectionId: connections[0]?.id ?? null,
      connectionName: connections[0]?.name ?? null,
    },
  }
}

function readyWith(connections: ModelConnectionPublic[]) {
  fakes.snapshot = { status: 'ready', state: stateOf(connections) }
}

/** 只换状态位、保留连接清单：真机上 `loading/error/unavailable` 都可能带着上一次取到的行 */
function statusWith(status: ModelsSnapshot['status'], connections: ModelConnectionPublic[] = []) {
  fakes.snapshot = { status, state: stateOf(connections) }
}

function pageCard(): HTMLElement {
  const cards = document.querySelectorAll<HTMLElement>('.settings-page .settings-card')
  expect(cards).toHaveLength(1)
  return cards[0]
}

/** 连接行 = 带动作区的行；「当前生效」行的来源徽章会重复连接名，故必须先按动作区筛掉 */
function connectionRows(card: HTMLElement): HTMLElement[] {
  return Array.from(card.querySelectorAll<HTMLElement>('.settings-row')).filter((node) =>
    node.querySelector('.settings-field-actions'),
  )
}

function rowOf(card: HTMLElement, name: string): HTMLElement {
  const row = connectionRows(card).find((node) => node.textContent?.includes(name))
  if (!row) throw new Error(`找不到包含「${name}」的连接行`)
  return row
}

function headActions(): HTMLElement {
  const head = document.querySelector<HTMLElement>('.settings-page-head')
  if (!head) throw new Error('标题行 .settings-page-head 不存在')
  return head
}

async function openDrawer(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(headActions()).getByRole('button', { name: '添加连接' }))
  return screen.findByRole('dialog')
}

/** 点「保存」并取回真正打给服务层的载荷（校验/联动的最终口径落在这里） */
async function saveDraftOf(user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) {
  await user.click(within(dialog).getByRole('button', { name: '保存' }))
  await waitFor(() => expect(saveModel).toHaveBeenCalledTimes(1))
  return saveModel.mock.calls[0]?.[0]
}

/** 退场动画期间 DOM 仍在（只是 aria-hidden），等它真卸载再断言下一次打开 */
async function waitDrawerGone() {
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelectorAll('.so-drawer-overlay')).toHaveLength(0)
  })
}

function clickOverlay() {
  const overlays = document.querySelectorAll<HTMLElement>('.so-drawer-overlay')
  fireEvent.click(overlays[overlays.length - 1] as HTMLElement)
}

/** 抽屉里的厂商下拉：整张抽屉只有这一枚 combobox，按角色取以免依赖 label 关联 */
function providerTrigger(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole('combobox')
}

async function optionLabels(dialog: HTMLElement): Promise<string[]> {
  fireEvent.click(providerTrigger(dialog))
  const listbox = await screen.findByRole('listbox')
  return Array.from(listbox.querySelectorAll('[role="option"]')).map(
    (node) => node.textContent ?? '',
  )
}

/** 已存在的当前值显示位（不展开菜单）：值无匹配项时 SoSelect 会退化成裸 value 或空 */
function providerValueText(dialog: HTMLElement): string {
  return (
    providerTrigger(dialog)
      .textContent?.replace(/\s+/g, ' ')
      .trim() ?? ''
  )
}

/** 剥注释后粗切规则（不做真解析：够串锁用，`@media` 里的内层规则照常成对） */
function cssRules(css: string): Array<{ selector: string; body: string }> {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const out: Array<{ selector: string; body: string }> = []
  const rule = /([^{}]+)\{([^{}]*)\}/g
  let match: RegExpExecArray | null
  while ((match = rule.exec(stripped))) {
    const selector = match[1].trim()
    if (selector.startsWith('@')) continue
    out.push({ selector, body: match[2] })
  }
  return out
}

/** 选择器里的类 token 数（伪类不计，靠源序让 `.is-active` 胜出）——特异性下限的串锁口径 */
function classTokens(selector: string): number {
  return (selector.match(/\.[\w-]+/g) ?? []).length
}

beforeEach(() => {
  readyWith([
    connectionOf(),
    connectionOf({
      id: 'conn-2',
      name: '备用 DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      hasKey: true,
    }),
  ])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

describe('模型设置面板（外壳拆除 / 抽屉表单 / 接入方式联动）', () => {
  test('① 「模型连接」外壳已删：连接行与「全局默认」同卡，开关 + 三枚动作仍在卡内', () => {
    render(<SettingsModelPanel />)
    // 全页只剩一个小节、一张卡
    expect(document.querySelectorAll('.settings-page .settings-section')).toHaveLength(1)
    const card = pageCard()
    // 外壳三件套都不再渲染
    expect(screen.queryByRole('heading', { name: '模型连接' })).toBeNull()
    expect(screen.queryByText('MODEL CONNECTIONS')).toBeNull()
    expect(card.textContent).not.toContain('支持 OpenAI')
    // 小节改口为「全局默认」（1076b 激活入口退场后，这一栏只描述没人显式选时的取数链）
    expect(screen.getByRole('heading', { name: '全局默认' })).toBeInTheDocument()
    expect(screen.getByText('GLOBAL DEFAULT')).toBeInTheDocument()
    expect(screen.queryByText('当前生效')).toBeNull()
    expect(within(card).queryByText('全局默认')).toBeNull()
    expect(within(card).getByRole('button', { name: '测试全局默认' })).toBeInTheDocument()
    // 两条连接行都并进同一张卡（行内含各自的开关与三枚动作钮）
    expect(connectionRows(card)).toHaveLength(2)
    for (const name of ['工作机 Ollama', '备用 DeepSeek']) {
      expect(rowOf(card, name), `${name} 不在同一张卡里`).toBeInTheDocument()
    }
    // 动作三枚 + 开关一枚；「激活」整枚退场
    const row = rowOf(card, '备用 DeepSeek')
    for (const label of ['测试', '编辑', '删除']) {
      expect(within(row).getByRole('button', { name: label })).toBeEnabled()
    }
    expect(within(row).queryByRole('button', { name: '激活' })).toBeNull()
    expect(within(row).getAllByRole('switch')).toHaveLength(1)
    // 「添加连接」不在卡内（已搬到标题行）
    expect(within(card).queryByRole('button', { name: '添加连接' })).toBeNull()
  })

  test('② 「+ 添加连接」在标题行内，点开是抽屉而不是页内新增表单卡', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const head = headActions()
    expect(head.classList.contains('is-split')).toBe(true)
    expect(within(head).getByRole('button', { name: '添加连接' })).toBeInTheDocument()
    expect(document.querySelectorAll('.settings-page .settings-card')).toHaveLength(1)

    const dialog = await openDrawer(user)
    // 页内卡片数不变：抽屉是浮层，不再往页面里追加一张表单卡
    expect(document.querySelectorAll('.settings-page .settings-card')).toHaveLength(1)
    expect(document.querySelector('.settings-page .so-drawer')).toBeNull()
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: '添加模型连接' })).toBeInTheDocument()
    // addHint 并入抽屉描述
    expect(
      within(dialog).getByText('最多 20 个连接；密钥只会单向写入系统加密存储。'),
    ).toBeInTheDocument()
    expect(within(dialog).getByLabelText('接口地址')).toBeInTheDocument()
  })

  test('②b 脏表单：遮罩不关，✕ 与 Esc 仍直接丢弃（不弹二次确认）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    // 未改动时遮罩可关
    await openDrawer(user)
    clickOverlay()
    await waitDrawerGone()

    // 改过一个字段后遮罩点击失效
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('名称'), 'x')
    clickOverlay()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    // ✕ 直接丢弃
    fireEvent.click(screen.getByLabelText('关闭抽屉'))
    await waitDrawerGone()
    // Esc 同样直接丢弃
    const again = await openDrawer(user)
    await user.type(within(again).getByLabelText('名称'), 'y')
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitDrawerGone()
    expect(saveModel).not.toHaveBeenCalled()
  })

  test('③ 接入方式卡：默认远程，本地隐藏 API Key 并预填 127.0.0.1，切回远程 Key 回来', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    const remoteCard = within(dialog).getByRole('button', { name: /远程 API/ })
    const localCard = within(dialog).getByRole('button', { name: /本地服务/ })
    expect(remoteCard).toHaveAttribute('aria-pressed', 'true')
    expect(localCard).toHaveAttribute('aria-pressed', 'false')
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument()

    // 切本地：Key 字段与提示整块消失，地址预填本机
    await user.click(localCard)
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    expect(within(dialog).queryByText('密钥只写入系统加密存储，不回显、不进日志。')).toBeNull()
    expect(localCard).toHaveAttribute('aria-pressed', 'true')
    const baseUrl = within(dialog).getByLabelText('接口地址') as HTMLInputElement
    expect(baseUrl.value).toContain('127.0.0.1')
    // 下拉按接入方式过滤：只剩本机四条，自定义不出现
    const localLabels = await optionLabels(dialog)
    expect(localLabels).toHaveLength(presetsOfKind('local').length)
    expect(localLabels.join('')).toContain('LM Studio')
    expect(localLabels.join('')).toContain('vLLM')
    expect(localLabels.join('')).not.toContain('自定义')
    expect(localLabels.join('')).not.toContain('DeepSeek')
    // 选 LM Studio → 地址跟着换到 1234（预设联动仍生效），菜单随之收起
    const lmStudio = screen
      .getAllByRole('option')
      .find((node) => (node.textContent ?? '').includes('LM Studio')) as HTMLElement
    await user.click(lmStudio)
    expect(baseUrl.value).toContain('127.0.0.1:1234')

    // 切回远程：Key 字段回来，远程下拉含自定义
    await user.click(remoteCard)
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument()
    const remoteLabels = await optionLabels(dialog)
    expect(remoteLabels).toHaveLength(presetsOfKind('remote').length + 1)
    expect(remoteLabels.join('')).toContain('自定义')
  })

  test('④ 三个动作打到服务层；「编辑」同样开抽屉并预填该连接', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const card = pageCard()
    const row = rowOf(card, '备用 DeepSeek')
    await user.click(within(row).getByRole('button', { name: '测试' }))
    expect(probeModel).toHaveBeenCalledWith({ id: 'conn-2' })
    // 开关翻转＝写「这一行能否被选」，与「谁是全局默认」无关（1076b）
    await user.click(within(row).getByRole('switch', { name: '备用 DeepSeek · 可选状态' }))
    expect(setModelEnabled).toHaveBeenCalledTimes(1)
    const [switchedRow, next] = vi.mocked(setModelEnabled).mock.calls[0] ?? []
    expect(next).toBe(false)
    expect(switchedRow?.id).toBe('conn-2')
    await user.click(within(row).getByRole('button', { name: '删除' }))
    expect(deleteModel).toHaveBeenCalledWith('conn-2')
    // 开关按行独立：首条连接不再因为「已是当前激活」而置灰
    expect(within(rowOf(card, '工作机 Ollama')).getByRole('switch')).toBeEnabled()

    await user.click(within(row).getByRole('button', { name: '编辑' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: '编辑模型连接' })).toBeInTheDocument()
    expect((within(dialog).getByLabelText('名称') as HTMLInputElement).value).toBe('备用 DeepSeek')
    expect((within(dialog).getByLabelText('接口地址') as HTMLInputElement).value).toBe(
      'https://api.deepseek.com/v1',
    )
    // 远程地址 → 远程方式选中、Key 字段可见且带「保留已存密钥」占位与清除勾选
    expect(within(dialog).getByRole('button', { name: /远程 API/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(dialog).getByLabelText('API Key')).toHaveAttribute(
      'placeholder',
      '留空则保留已保存的密钥',
    )
    expect(within(dialog).getByLabelText('清除已保存的密钥')).toBeInTheDocument()
  })

  test('④b 本地方式保存不提交 apiKey/clearKey（协议与校验口径未动）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('模型 ID'), 'qwen2.5-coder')
    await user.click(within(dialog).getByRole('button', { name: /本地服务/ }))
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(saveModel).toHaveBeenCalledTimes(1))
    const input = saveModel.mock.calls[0]?.[0]
    expect(input).toMatchObject({
      protocol: 'openai-compatible',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'qwen2.5-coder',
    })
    expect(input).not.toHaveProperty('apiKey')
    expect(input).not.toHaveProperty('clearKey')
  })

  test('⑤ 达 20 上限：标题行按钮禁用、给 title 并补一行 maxReached', () => {
    readyWith(
      Array.from({ length: 20 }, (_unused, index) =>
        connectionOf({ id: `conn-${index}`, name: `连接 ${index + 1}` }),
      ),
    )
    render(<SettingsModelPanel />)
    const head = headActions()
    const add = within(head).getByRole('button', { name: '添加连接' })
    expect(add).toBeDisabled()
    expect(add).toHaveAttribute('title', '最多添加 20 个模型连接')
    expect(within(head).getByText('最多添加 20 个模型连接')).toBeInTheDocument()
    // 上限提示只在标题行出现一次（卡底那一行随外壳一起搬走了）
    expect(screen.queryAllByText('最多添加 20 个模型连接')).toHaveLength(1)
  })

  test('a 抽屉开着时标题行添加钮置灰（点它会把表单值换成空草稿）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const add = within(headActions()).getByRole('button', { name: '添加连接' })
    expect(add).toBeEnabled()
    await openDrawer(user)
    expect(add).toBeDisabled()
  })

  test('b 编辑打开后没改字段：脏基线跟着重置，遮罩仍可关', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const row = rowOf(pageCard(), '备用 DeepSeek')
    await user.click(within(row).getByRole('button', { name: '编辑' }))
    await screen.findByRole('dialog')
    clickOverlay()
    await waitDrawerGone()
    expect(saveModel).not.toHaveBeenCalled()
  })

  test('c 编辑→关闭→新增：表单是空草稿，上一条连接的字段值不残留', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const row = rowOf(pageCard(), '备用 DeepSeek')
    await user.click(within(row).getByRole('button', { name: '编辑' }))
    const edit = await screen.findByRole('dialog')
    expect(within(edit).getByLabelText('接口地址')).toHaveValue('https://api.deepseek.com/v1')
    fireEvent.click(within(edit).getByLabelText('关闭抽屉'))
    await waitDrawerGone()

    const add = await openDrawer(user)
    expect(within(add).getByRole('heading', { name: '添加模型连接' })).toBeInTheDocument()
    expect(within(add).getByLabelText('名称')).toHaveValue('')
    expect(within(add).getByLabelText('接口地址')).toHaveValue('')
    expect(within(add).getByLabelText('模型 ID')).toHaveValue('')
    expect(within(add).getByLabelText('API Key')).toHaveValue('')
    // hasKey 属于上一条连接，不该带进新增表单（「清除已保存的密钥」勾选随之消失）
    expect(within(add).queryByLabelText('清除已保存的密钥')).toBeNull()
  })

  test('c2 取消当帧明文 Key 即清零，其余表单值仍留到退场结束', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('名称'), 'keep-me')
    await user.type(within(dialog).getByLabelText('API Key'), 'sk-plain-secret')
    fireEvent.click(within(dialog).getByLabelText('关闭抽屉'))
    // 退场期间抽屉仍在 DOM（遮罩带 aria-hidden，故不能用 getByRole 取）：滑出去的是 name/baseUrl/model，
    // 明文 Key 不该多活这一帧
    expect(document.querySelector('.so-drawer'), 'DOM 已提前卸载 ⇒ 本锁失效').toBe(dialog)
    expect(within(dialog).getByLabelText('API Key')).toHaveValue('')
    expect(within(dialog).getByLabelText('名称')).toHaveValue('keep-me')
    await waitDrawerGone()
    expect(saveModel).not.toHaveBeenCalled()
  })

  test('d 已填端点后切接入方式不再覆写地址（缺陷 3）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    const baseUrl = within(dialog).getByLabelText('接口地址') as HTMLInputElement
    const typed = 'https://gateway.example.com/v1'
    await user.type(baseUrl, typed)

    // 远程 → 本地：地址原样留着，厂商退回自定义，Key 字段隐藏
    await user.click(within(dialog).getByRole('button', { name: /本地服务/ }))
    expect(baseUrl.value).toBe(typed)
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    // 本地 → 远程：同样不覆写，Key 字段回来
    await user.click(within(dialog).getByRole('button', { name: /远程 API/ }))
    expect(baseUrl.value).toBe(typed)
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument()
  })

  test('e 本地方式手改非预设本机地址：方式粘住本地、Key 不弹回、下拉仍有自定义（缺陷 4）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    const localCard = within(dialog).getByRole('button', { name: /本地服务/ })
    await user.click(localCard)
    const baseUrl = within(dialog).getByLabelText('接口地址') as HTMLInputElement
    await user.clear(baseUrl)
    await user.type(baseUrl, 'http://localhost:11434/v1')

    expect(localCard).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    expect(baseUrl.value).toBe('http://localhost:11434/v1')
    // 「自定义」必须留在本地方式的下拉里，否则当前值无匹配项、显示位会空
    expect(providerValueText(dialog)).toContain('自定义')
    const labels = await optionLabels(dialog)
    expect(labels.join('')).toContain('自定义')
    expect(labels.join('')).not.toContain('DeepSeek')
  })

  test('h 焦点掉回 body 时 Esc 仍能关（缺陷 5 的面板侧兜底）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('名称'), 'x')
    clickOverlay()
    // 脏表单：遮罩被 `closeOnBackdrop` 挡下，抽屉还开着
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    // 真机上这一步是遮罩点击的副作用（jsdom 不模拟）：焦点被丢回 body，
    // `SoDrawer` 挂在面板元素上的 onKeyDown 通道随之断掉
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitDrawerGone()
    expect(saveModel).not.toHaveBeenCalled()
  })

  test('f 方式卡样式带父级限定：串锁到特异性下限，站点裸按钮 reset 未被改动', () => {
    const css = readFileSync(DESKTOP_CSS, 'utf8')
    const cardRules = cssRules(css).filter((rule) =>
      /\.model-kind-card(?![\w-])/.test(rule.selector),
    )
    expect(cardRules.length).toBeGreaterThan(0)
    // 每一条都得有 ≥2 个类 token，否则会被 website.css 的 `.sf-site button`（0,1,1）赢下层叠
    for (const rule of cardRules) {
      expect(classTokens(rule.selector), `${rule.selector} 是裸单类`).toBeGreaterThanOrEqual(2)
      expect(rule.body).not.toContain('!important')
    }
    const base = cardRules.find((rule) => rule.selector === '.model-form .model-kind-card')
    expect(base, '缺 .model-form .model-kind-card 基础规则').toBeDefined()
    expect(base?.body).toContain('border:')
    expect(base?.body).toContain('background:')
    // 未激活卡也要看得见底色：靠 border + background，不靠 :hover
    expect(base?.body).not.toMatch(/border:\s*0/)

    // 修复手法限定在面板侧：全局 reset 原样留着（真被压的是消费方，不是 reset 写错）
    const reset = cssRules(readFileSync(WEBSITE_CSS, 'utf8')).find(
      (rule) => rule.selector === '.sf-site button',
    )
    expect(reset?.body).toContain('border: 0')
  })

  test('f2 上限提示行同锁：`.settings-head-hint` 也带父级限定（压过 `.settings-page-head p`）', () => {
    const rules = cssRules(readFileSync(DESKTOP_CSS, 'utf8'))
    const hint = rules.filter((rule) => /\.settings-head-hint(?![\w-])/.test(rule.selector))
    expect(hint.length).toBeGreaterThan(0)
    for (const rule of hint) {
      expect(classTokens(rule.selector), `${rule.selector} 是裸单类`).toBeGreaterThanOrEqual(2)
      expect(rule.body).not.toContain('!important')
    }
    // 竞争方确实存在（选择器组里的一条）：裸单类会被它（0,1,1）赢下层叠，
    // 字号/颜色回落到 11.5px 段落形制
    const pressor = rules.find((rule) => /(^|,)\s*\.settings-page-head p(?![\w-])/.test(rule.selector))
    expect(pressor?.body).toContain('font-size')
  })

  test('g 层级豁免串锁：抽屉在场时选项层的 z-index 高于遮罩下限 81', () => {
    const css = readFileSync(DESKTOP_CSS, 'utf8')
    const exempt = cssRules(css).filter(
      (rule) => rule.selector.includes('.so-select__menu') && rule.selector.includes('.so-drawer'),
    )
    expect(exempt.length).toBeGreaterThan(0)
    for (const rule of exempt) {
      const z = Number((rule.body.match(/z-index:\s*(\d+)/) ?? [])[1])
      expect(Number.isFinite(z)).toBe(true)
      // 包侧遮罩层 = calc(--so-z-modal:80 + 行内 --so-overlay-step:1) = 81（`I-16` 读数），豁免必须严格高于它
      expect(z).toBeGreaterThan(81)
      // 只在抽屉在场时抬高，且不动 soforge-design 的全局 token（`Q-06` 本批仅改名）
      expect(rule.selector).toContain(':has(')
      expect(rule.body).not.toContain('!important')
    }
  })
})

/**
 * 加载态三支 + 接入方式持久化（1076 G-1 轮）。
 *
 * 这三条在真机主实例里不可达（`ensureModelsLoaded()` 对 ready/loading 早退且 boot 期已装载、
 * 失败腿无注入点、桥不可用腿要 `!hasDesktopBridge()`），故按独立验收结论改用服务替身驱动状态位。
 * 每例都断「本状态文案在、另两态文案不在、错误态才给重试入口」——只测「渲染不报错」的锁
 * 对「分支条件写错 / 三态共用一行」这类改动是钝的。
 */
describe('模型设置面板（加载态三支 / 接入方式落库）', () => {
  const LOADING = '正在读取模型连接…'
  const FAILED = '读取模型连接失败'
  const NO_BRIDGE = '网页预览不支持本机模型连接，请在桌面应用中使用。'
  const EMPTY = '尚未添加模型连接'

  test('L1 loading：只出读取中那一行，无重试入口且添加钮置灰', () => {
    statusWith('loading', [connectionOf()])
    render(<SettingsModelPanel />)
    const card = pageCard()
    expect(within(card).getByText(LOADING)).toBeInTheDocument()
    expect(within(card).queryByText(FAILED)).toBeNull()
    expect(within(card).queryByText(NO_BRIDGE)).toBeNull()
    expect(within(card).queryByRole('button', { name: '重试' })).toBeNull()
    // 未取到清单前不该允许新增（`canAdd` 只看 ready）
    expect(within(headActions()).getByRole('button', { name: '添加连接' })).toBeDisabled()
  })

  test('L2 error：给「读取模型连接失败」+ 重试钮，点击真调 ensureModelsLoaded(true)', async () => {
    const user = userEvent.setup()
    statusWith('error', [connectionOf()])
    render(<SettingsModelPanel />)
    const card = pageCard()
    expect(within(card).getByText(FAILED)).toBeInTheDocument()
    expect(within(card).queryByText(LOADING)).toBeNull()
    expect(within(card).queryByText(NO_BRIDGE)).toBeNull()
    expect(within(headActions()).getByRole('button', { name: '添加连接' })).toBeDisabled()
    // 挂载时已按默认口径取过一次，这里只数「重试」这一发
    const before = vi.mocked(ensureModelsLoaded).mock.calls.length
    await user.click(within(card).getByRole('button', { name: '重试' }))
    expect(vi.mocked(ensureModelsLoaded).mock.calls).toHaveLength(before + 1)
    // 不带 force 的重试会被 `ready/loading` 早退分支吞掉，等于没重试
    expect(ensureModelsLoaded).toHaveBeenLastCalledWith(true)
  })

  test('L3 unavailable：只出网页预览提示，不给重试也不当成空清单', () => {
    statusWith('unavailable')
    render(<SettingsModelPanel />)
    const card = pageCard()
    expect(within(card).getByText(NO_BRIDGE)).toBeInTheDocument()
    expect(within(card).queryByText(LOADING)).toBeNull()
    expect(within(card).queryByText(FAILED)).toBeNull()
    expect(within(card).queryByRole('button', { name: '重试' })).toBeNull()
    // 「无桥」与「有桥但没连接」是两件事：后者才带 emptyHint
    expect(within(card).queryByText(EMPTY)).toBeNull()
    expect(within(headActions()).getByRole('button', { name: '添加连接' })).toBeDisabled()
  })

  test('K1 编辑自带 kind 的连接：按落库方式打开，非预设地址不弹 Key 框（G-1）', async () => {
    const user = userEvent.setup()
    statusWith('ready', [
      connectionOf({
        id: 'conn-lan',
        name: '局域网 Ollama',
        baseUrl: 'http://192.168.1.5:11434/v1',
        model: 'qwen-local',
        kind: 'local',
      }),
    ])
    render(<SettingsModelPanel />)
    await user.click(within(rowOf(pageCard(), '局域网 Ollama')).getByRole('button', { name: '编辑' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'false')
    // 回落按地址反推时这里会翻成远程并弹出 Key 输入——正是 G-1 的可见症状
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    expect((within(dialog).getByLabelText('接口地址') as HTMLInputElement).value).toBe(
      'http://192.168.1.5:11434/v1',
    )
  })

  test('K2 无 kind 的老行仍按预设表派生（兼容回落未被写坏）', async () => {
    const user = userEvent.setup()
    statusWith('ready', [connectionOf()])
    render(<SettingsModelPanel />)
    await user.click(within(rowOf(pageCard(), '工作机 Ollama')).getByRole('button', { name: '编辑' }))
    const dialog = await screen.findByRole('dialog')
    // conn-1 命中 ollama 预设 → 本地；自带 kind 缺席不影响
    expect(within(dialog).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    const input = await saveDraftOf(user, dialog)
    expect(input).toMatchObject({ kind: 'local', baseUrl: 'http://127.0.0.1:11434/v1' })
  })

  test('K3 新增切到本地方式：保存载荷带 kind，让重开编辑有得读', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('模型 ID'), 'qwen2.5-coder')
    await user.click(within(dialog).getByRole('button', { name: /本地服务/ }))
    const input = await saveDraftOf(user, dialog)
    expect(input).toMatchObject({ kind: 'local', baseUrl: 'http://127.0.0.1:11434/v1' })
    expect(input).not.toHaveProperty('apiKey')
    expect(input).not.toHaveProperty('clearKey')
  })
})

/**
 * 1076b 第二轮的两组锁。
 *
 * S 组锁行内动作改形（用户原话第 4 条：测试/编辑/删除换语义 icon，激活换 switch）：判定对象是
 * 每枚钮实际用的 sprite 符号与可访问名，而不是「按钮数量还是三个」——`i-refresh` 在本面板已被
 * 「重新探测」占用，测试位若沿用它就是同一符号两种含义，故按符号断言。
 * B 组锁必修缺陷：`kind` 缺席且**没命中预设**的行，此前一律被 `providerKindOf` 的兜底翻成
 * 「远程 API」（它分不清「预设是远程」与「没有预设」）。反推只在 `baseUrlKindOf` 里做，
 * 且绝不覆盖已落库的 `kind`——两条方向相反的断言都要在，否则把判据整个删掉也能一侧绿。
 */
describe('模型设置面板（行内三枚 icon / 无 kind 行按地址反推方式）', () => {
  const ROW_ICONS: Array<[string, string]> = [
    ['测试', '#i-wifi'],
    ['编辑', '#i-pencil'],
    ['删除', '#i-trash'],
  ]

  test('S1 行内三枚各用其语义符号并带 aria-label + title，激活位整枚退场', () => {
    render(<SettingsModelPanel />)
    const row = rowOf(pageCard(), '备用 DeepSeek')
    for (const [label, symbol] of ROW_ICONS) {
      const button = within(row).getByRole('button', { name: label })
      expect(button, `${label} 钮缺 title`).toHaveAttribute('title', label)
      const uses = Array.from(button.querySelectorAll('use')).map((node) => node.getAttribute('href'))
      expect(uses, `${label} 钮的符号不是 ${symbol}`).toEqual([symbol])
    }
    // `#i-refresh` 在这里已经是「重新探测/测试」的记号，行内不得复用（工单点名）
    expect(row.querySelector('use[href="#i-refresh"]')).toBeNull()
    // 激活入口与其状态徽章一起退场
    expect(within(row).queryByRole('button', { name: '激活' })).toBeNull()
    expect(row.textContent).not.toContain('使用中')
    // 新增 sprite 符号的锁：三枚都得是面板既有 sprite 里已存在的符号（本批不新增 <symbol>）
    const sprite = readFileSync(join(dirname(RENDERER), 'index.html'), 'utf8')
    for (const [, symbol] of ROW_ICONS) {
      expect(sprite, `sprite 里没有 ${symbol}`).toContain(`id="${symbol.slice(1)}"`)
    }
  })

  test('S2 开关的三态读法：缺席与显式 true 都是开，显式 false 是关；label 带行名', () => {
    statusWith('ready', [
      connectionOf({ id: 'conn-absent', name: '未落该位', baseUrl: 'https://a.example.com/v1' }),
      connectionOf({ id: 'conn-on', name: '显式开', baseUrl: 'https://b.example.com/v1', enabled: true }),
      connectionOf({ id: 'conn-off', name: '显式关', baseUrl: 'https://c.example.com/v1', enabled: false }),
    ])
    render(<SettingsModelPanel />)
    const card = pageCard()
    expect(connectionRows(card)).toHaveLength(3)
    for (const name of ['未落该位', '显式开']) {
      expect(within(rowOf(card, name)).getByRole('switch')).toHaveAttribute('aria-checked', 'true')
    }
    const off = within(rowOf(card, '显式关')).getByRole('switch')
    expect(off).toHaveAttribute('aria-checked', 'false')
    // 整页只有一枚开关按「可选状态」命名（不借「激活」的语义位）
    expect(screen.getAllByRole('switch').map((node) => node.getAttribute('aria-label'))).toEqual([
      '未落该位 · 可选状态',
      '显式开 · 可选状态',
      '显式关 · 可选状态',
    ])
  })

  test('B1 无 kind 且未命中预设的本机/内网地址开成「本地服务」，公网地址仍开成「远程 API」', async () => {
    const user = userEvent.setup()
    statusWith('ready', [
      connectionOf({
        id: 'conn-local',
        name: '局域网 Ollama',
        baseUrl: 'http://192.168.1.40:11434/v1',
        model: 'qwen-local',
      }),
      connectionOf({
        id: 'conn-public',
        name: '自建公网',
        baseUrl: 'https://gateway.example.com/v1',
        model: 'gpt-ish',
      }),
    ])
    render(<SettingsModelPanel />)
    // 前置：两行都没落 `kind`，且地址都不在预设表里（否则本例只是 K1 的重复，测不到反推腿）
    for (const url of ['http://192.168.1.40:11434/v1', 'https://gateway.example.com/v1']) {
      expect(matchModelPreset(url), `${url} 竟命中了预设`).toBe(CUSTOM_PROVIDER_ID)
      expect(providerKindOf(CUSTOM_PROVIDER_ID)).toBe('remote')
    }
    await user.click(within(rowOf(pageCard(), '局域网 Ollama')).getByRole('button', { name: '编辑' }))
    const local = await screen.findByRole('dialog')
    expect(within(local).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'true')
    // 地址不是 127.0.0.1 而是内网，反推若退回「没预设＝远程」就会弹出 Key 框——正是 LocModel 的病文本体
    expect(within(local).queryByLabelText('API Key')).toBeNull()
    expect(within(local).getByLabelText('接口地址')).toHaveValue('http://192.168.1.40:11434/v1')
    fireEvent.click(within(local).getByLabelText('关闭抽屉'))
    await waitDrawerGone()

    await user.click(within(rowOf(pageCard(), '自建公网')).getByRole('button', { name: '编辑' }))
    const remote = await screen.findByRole('dialog')
    expect(within(remote).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(remote).getByLabelText('API Key')).toBeInTheDocument()
  })

  test('B2 已落库的 kind 不被地址反推覆盖（本机地址 + 显式 remote 照样开成远程）', async () => {
    const user = userEvent.setup()
    statusWith('ready', [
      connectionOf({
        id: 'conn-stored',
        name: '标注远程的本机口',
        baseUrl: 'http://127.0.0.1:11434/v1',
        model: 'llama3.1',
        kind: 'remote',
        hasKey: true,
      }),
    ])
    render(<SettingsModelPanel />)
    await user.click(within(rowOf(pageCard(), '标注远程的本机口')).getByRole('button', { name: '编辑' }))
    const dialog = await screen.findByRole('dialog')
    // 该地址命中 ollama 预设（local）；判据若是「地址优先」这里会翻成本地且藏掉 Key 框
    expect(within(dialog).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'false')
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument()
    const input = await saveDraftOf(user, dialog)
    // 回写仍带落库值，不被反推改写
    expect(input).toMatchObject({ id: 'conn-stored', kind: 'remote' })
  })

  test('B3 baseUrlKindOf 的地址形状口径（环回 / RFC1918 / .local 算本地，解析失败算远程）', () => {
    for (const url of [
      'http://localhost:11434/v1',
      'http://127.0.0.1:1234/v1',
      'http://[::1]:8000/v1',
      'http://0.0.0.0:8080/v1',
      'http://10.1.2.3:8000/v1',
      'http://172.16.0.9:8000/v1',
      'http://172.31.255.1:8000/v1',
      'http://192.168.1.40:11434/v1',
      'http://ollama.local:11434/v1',
    ]) {
      expect(baseUrlKindOf(url), `${url} 应判本地`).toBe('local')
    }
    for (const url of [
      'https://api.deepseek.com/v1',
      'https://172.15.0.9/v1',
      'https://172.32.0.9/v1',
      'https://192.167.1.1/v1',
      'https://notlocal.example.com/v1',
      'https://mylocal.notlocal/v1',
      '://bad url',
      '',
    ]) {
      expect(baseUrlKindOf(url), `${url} 应判远程`).toBe('remote')
    }
  })
})

/**
 * N 组锁 POOL-2（1076b 必修2）：**新建**路径的接入方式不再由草稿默认值决定。
 *
 * 上一版 `emptyDraft().kind='remote'` 加提交口无条件 `kind: current.kind`，使「没点卡」在语义上
 * 等于「选了远程」：新建局域网连接落库 `{"kind":"remote"}`，重开停在「远程 API」并弹 Key 框
 * （K1/B1 只锁了读侧的三级派生，新建腿从来没人管）。现在草稿的 `null` 是未定态，只在提交口按
 * 「命中预设 > 地址形状」现算；四条锁两两反向——N3/N4 证明点过卡与已落库的值盖不动，
 * 否则把派生判据整个删掉也能一侧绿。
 */
describe('模型设置面板（新建不点卡：方式现算，点过卡才粘住）', () => {
  test('N1 新增内网地址不点卡：载荷 kind=local，未定态界面已按地址反馈本地', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('模型 ID'), 'llama3')
    await user.type(within(dialog).getByLabelText('接口地址'), 'http://192.168.1.5:11434/v1')
    // 前置：该地址既没命中预设、也不是环回，只有「地址形状」这一级能判对
    expect(matchModelPreset('http://192.168.1.5:11434/v1'), '前置：地址竟命中了预设').toBe(CUSTOM_PROVIDER_ID)
    expect(within(dialog).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).queryByLabelText('API Key')).toBeNull()
    const input = await saveDraftOf(user, dialog)
    expect(input).toMatchObject({ kind: 'local', baseUrl: 'http://192.168.1.5:11434/v1', model: 'llama3' })
    // 本地方式免 Key：残值与清除勾选都不该出现（协议允许无 Key）
    expect(input).not.toHaveProperty('apiKey')
    expect(input).not.toHaveProperty('clearKey')
  })

  test('N2 新增命中远程预设的地址不点卡：载荷 kind=remote，厂商下拉跟着落到该预设', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.type(within(dialog).getByLabelText('模型 ID'), 'gpt-4o-mini')
    await user.type(within(dialog).getByLabelText('接口地址'), 'https://api.openai.com/v1')
    expect(matchModelPreset('https://api.openai.com/v1'), '前置：地址须命中 openai 预设').toBe('openai')
    expect(providerValueText(dialog)).toContain('OpenAI')
    expect(within(dialog).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'true')
    const input = await saveDraftOf(user, dialog)
    expect(input).toMatchObject({ kind: 'remote', baseUrl: 'https://api.openai.com/v1' })
  })

  test('N3 点过「远程 API」再输内网地址：粘住 remote（改地址不翻回本地）', async () => {
    const user = userEvent.setup()
    render(<SettingsModelPanel />)
    const dialog = await openDrawer(user)
    await user.click(within(dialog).getByRole('button', { name: /远程 API/ }))
    const baseUrl = within(dialog).getByLabelText('接口地址') as HTMLInputElement
    await user.clear(baseUrl)
    await user.type(baseUrl, 'http://192.168.1.5:11434/v1')
    // 地址形状单看是本地；用户显式选过远程，判据不能被地址盖掉
    expect(baseUrlKindOf(baseUrl.value)).toBe('local')
    expect(within(dialog).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument()
    const input = await saveDraftOf(user, dialog)
    expect(input).toMatchObject({ kind: 'remote', baseUrl: 'http://192.168.1.5:11434/v1' })
  })

  test('N4 编辑已落 kind 的行：档案值压过地址形状，改地址也不翻', async () => {
    const user = userEvent.setup()
    statusWith('ready', [
      connectionOf({
        id: 'conn-stored-remote',
        // 档案 `remote` 与地址形状（内网 → local）刻意相反：同向的夹具测不出「谁盖谁」
        name: '标注远程的内网口',
        baseUrl: 'http://192.168.1.9:11434/v1',
        model: 'llama3.1',
        kind: 'remote',
        hasKey: true,
      }),
    ])
    render(<SettingsModelPanel />)
    await user.click(within(rowOf(pageCard(), '标注远程的内网口')).getByRole('button', { name: '编辑' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'false')
    expect(within(dialog).getByLabelText('API Key')).toBeInTheDocument()
    const baseUrl = within(dialog).getByLabelText('接口地址') as HTMLInputElement
    await user.clear(baseUrl)
    await user.type(baseUrl, 'https://gateway.example.com/v1')
    expect(matchModelPreset(baseUrl.value), '前置：新地址须未命中预设').toBe(CUSTOM_PROVIDER_ID)
    const input = await saveDraftOf(user, dialog)
    expect(input).toMatchObject({ id: 'conn-stored-remote', kind: 'remote', baseUrl: 'https://gateway.example.com/v1' })
  })
})

