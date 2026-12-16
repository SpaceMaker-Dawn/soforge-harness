import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { ModelConnectionInput, ModelState } from '@desktop/shared/ipc'
import { WorkspaceComposer } from '@/components/WorkspaceComposer'
import type { ComposerEnvironment } from '@/components/WorkspaceComposer'
import { SettingsModelPanel } from '@/components/settings/SettingsModelPanel'
import { modelDisplayName } from '@desktop/shared/model-brand'
import {
  modelsStore,
  promoteDraftModelTo,
  readDraftModel,
  settleDraftModelPromotion,
  writeDraftModel,
} from '@/services/models'
import { toastStore } from '@/services/toast'

/**
 * 1076b「可选池 → 会话区选择」的贯通锁。
 *
 * 与 `settings-model-panel-dom.test.tsx` 的分工：那一份把 `@/services/models` 整体替身化，
 * 只能断「面板把什么参数交给服务层」；本份**只替身化桌面桥**（`@/services/desktop`），
 * 服务层 `setModelEnabled` / `selectSessionModel`、store 与两个组件都是生产代码，于是能断到
 * 桥载荷与会话区可见项的真联动——反向注入 ①（`enabled` 的条件展开退回真值判据、`false` 被吞）
 * 与 ⑥（可选池把停用行也数进去）只在这条腿上才会红。
 *
 * 判定对象：
 * MP1 行内开关整行回写的载荷形状（`enabled` 显式落位、`kind` 随行保留、不送 apiKey/clearKey），
 *     且开关按写盘回读翻面（组件不做乐观翻转）；
 * MP2 会话区可选数＝面板此刻 `aria-checked=true` 的开关枚数、行序＝列表行序（乱序夹具），
 *     关掉一行后两侧同时减一（用户原话第 2、3 条）；
 * MP3 会话选择走同一条 `models:activate` 的会话腿、只作用本会话（`activeId` 不动），
 *     落值后触发器显示改成本行名称，退回「当前模型」清记录；
 * MP4 草稿态（无会话标识）照样列可选池：选中只写内存草稿层、不碰桥，副行改说「随第一条消息带走」，
 *     设置入口仍可点（1111 收口批改判——旧口径是整段藏掉池选项，用户看不见自己添加过的连接）；
 * MP5 空池但有统一配置兜底（`source='config'`）：首档与芯片都报实际在用的模型名，不谎称未配置；
 * MP6 写入被宿主拒绝时显原话并重读，不留假选中值；
 * MP7 池空且无兜底（`source='none'`）才配「未配置模型」+ 既有提示，不新造文案（1076b 必修3 的三条腿）；
 * MP8 POOL-2 闭环：面板新建内网连接不点卡 → 桥替身档案里真落 `kind='local'` → 重开编辑停在本地且无 Key 框
 *     （服务层、store、两个组件都是生产代码，只有桌面桥是替身）；
 * MP9 草稿选行的转交腿：`promoteDraftModelTo()` 写的是那枚新会话的会话选择、转交后清空、可等待落账，
 *     且无草稿时是纯 no-op（不改全局默认）；
 * MP10 转交被拒也不阻断发送：草稿已清、`settleDraftModelPromotion()` 仍 resolve，首轮回落生效链；
 * MP11 自动取名的行（行名＝型号原串，或宿主批量补的 `<型号基座> · <型号>`）在芯片、菜单、设置列表三处
 *     都按友好名显示，副行/开关可及名跟着走，用户自己填过的行名不被盖掉。
 *
 * 桥替身刻意复刻宿主的三条规则（字段缺席≠false、停用行不再充当全局默认、无记录＝未选择）：
 * 它一旦简化，MP2/MP3 就会跟着简化版走。宿主自身的解析真行为由
 * `host/tests/main/model-connections.test.ts` 锁，本文件不证宿主解析与真实 IPC。
 */

const CONFIG_MODEL = 'config-fallback-model'
const SESSION = 'sess-7'

/**
 * 装配锁的读面：渲染层源码目录 + 「只剔整行注释」的代码面口径（同 `auth-tier-composer-dom.test.tsx`
 * 的 V5-05 三枚锁）。草稿层的接线点没有可跑的入口——`WorkspaceView` 要登录门与整套宿主替身，
 * 服务层单测只能证被包装体自身，证不了「挂上了」，故按 AGENTS.md 的透传红线改走源码面。
 */
const RENDERER = resolve(dirname(fileURLToPath(import.meta.url)), '../../src/renderer/src')

function codeFace(relPath: string): string {
  return readFileSync(join(RENDERER, relPath), 'utf8')
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('//'))
    .join('\n')
}

/** 可变夹具（工厂在 import 期求值，故状态挂在这里而不是模块顶层常量） */
const bridge = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  activeId: null as string | null,
  sessionModels: {} as Record<string, string>,
  // 统一配置兜底位（字面量须与下面的 `CONFIG_MODEL` 同值：`vi.hoisted` 早于模块顶层常量求值）；
  // `null`＝宿主那边也没配（`effective.source==='none'`），是必修3 那条真话的对照腿
  fallbackModel: 'config-fallback-model' as string | null,
}))

vi.mock('@/services/desktop', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/desktop')>()

  function project(): ModelState {
    // 每次投影都新造行对象与数组：宿主经 IPC 结构化克隆返回，替身不得复用引用（否则把
    // 「就地改数组」这种错误写法伪装成正常更新，MP2 的行序/枚数断言就会跟着失真）
    const connections = bridge.rows.map((row) => ({ ...row })) as unknown as ModelState['connections']
    const active = connections.find((item) => item.id === bridge.activeId)
    // 停用行不能继续充当全局默认（与宿主 `enabledActive()` 同判据）
    const usable = active && active.enabled !== false ? active : null
    return {
      connections,
      activeId: bridge.activeId,
      sessionModels: { ...bridge.sessionModels },
      persisted: true,
      effective: usable
        ? {
            source: 'user',
            model: usable.model,
            connectionId: usable.id,
            connectionName: usable.name,
          }
        : bridge.fallbackModel
          ? { source: 'config', model: bridge.fallbackModel, connectionId: null, connectionName: null }
          : { source: 'none', model: null, connectionId: null, connectionName: null },
    }
  }

  return {
    ...actual,
    hasDesktopBridge: () => true,
    listModelConnections: vi.fn(async () => project()),
    saveModelConnection: vi.fn(async (input: ModelConnectionInput) => {
      const row = bridge.rows.find((item) => item.id === input.id)
      if (!row) {
        bridge.rows.push({ ...input, hasKey: false, createdAt: 0, updatedAt: 0 })
        return project()
      }
      for (const key of ['name', 'baseUrl', 'model'] as const) {
        if (input[key] !== undefined) row[key] = input[key]
      }
      if (input.kind !== undefined) row.kind = input.kind
      // 宿主口径：显式布尔才落位，缺席不改（真值判据会把 `false` 当成「没送」）
      if (input.enabled !== undefined) row.enabled = input.enabled
      return project()
    }),
    deleteModelConnection: vi.fn(async () => project()),
    probeModelConnection: vi.fn(async () => ({ ok: true, latencyMs: 8, model: 'probed' })),
    activateModelConnection: vi.fn(
      async (id: string | null, sessionId?: string | null): Promise<ModelState> => {
        const session = typeof sessionId === 'string' ? sessionId.trim() : ''
        if (session) {
          if (id === null) delete bridge.sessionModels[session]
          else bridge.sessionModels[session] = id
        } else {
          bridge.activeId = id
        }
        return project()
      },
    ),
  }
})

const contextUsage = { percent: 0, usedTokens: 0, windowTokens: 0, model: null, estimated: false }
const environment: ComposerEnvironment = { name: null, path: null, branch: null }

function composerProps(overrides: Record<string, unknown> = {}) {
  return {
    value: '把主角改成短发',
    mode: 'create' as never,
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
    onCancel: vi.fn(),
    onOpenFolder: vi.fn(),
    onRefreshBranch: vi.fn(),
    onOpenModelSettings: vi.fn(),
    planPhase: null,
    planBusy: false,
    onTogglePlan: vi.fn(),
    authTierSessionId: SESSION,
    ...overrides,
  }
}

/**
 * 乱序夹具：按名字或模型 id 排序都会得到另一种顺序，故「行序随列表」这条断言有牙。
 * ZED 不带 `enabled`（缺席＝启用），MID 显式停用，ALPHA 显式启用——三种写法同框。
 */
const ZED = {
  id: 'row-zed',
  name: 'zzz 局域网',
  protocol: 'openai-compatible',
  baseUrl: 'http://192.168.1.9:11434/v1',
  model: 'zed-model',
  kind: 'local',
}
const MID = {
  id: 'row-mid',
  name: 'mmm 中转',
  protocol: 'openai-compatible',
  baseUrl: 'http://10.0.0.8:8000/v1',
  model: 'mid-model',
  kind: 'local',
  enabled: false,
}
const ALPHA = {
  id: 'row-alpha',
  name: 'aaa 云端',
  protocol: 'openai-compatible',
  baseUrl: 'https://api.example.com/v1',
  model: 'alpha-model',
  kind: 'remote',
  enabled: true,
}

type RowFixture = typeof ZED

function resetBridge(
  rows: RowFixture[],
  activeId: string | null = rows[0]?.id ?? null,
  fallbackModel: string | null = CONFIG_MODEL,
) {
  bridge.rows = rows.map((row) => ({ ...row, hasKey: false, createdAt: 0, updatedAt: 0 }))
  bridge.activeId = activeId
  bridge.sessionModels = {}
  bridge.fallbackModel = fallbackModel
  const active = bridge.rows.find((row) => row.id === activeId)
  const usable = active && active.enabled !== false ? active : null
  modelsStore.set({
    state: {
      connections: bridge.rows.map((row) => ({ ...row })) as unknown as ModelState['connections'],
      activeId,
      sessionModels: {},
      persisted: true,
      effective: usable
        ? {
            source: 'user',
            model: usable.model as string,
            connectionId: usable.id as string,
            connectionName: usable.name as string,
          }
        : fallbackModel
          ? { source: 'config', model: fallbackModel, connectionId: null, connectionName: null }
          : { source: 'none', model: null, connectionId: null, connectionName: null },
    },
    status: 'ready',
  })
  toastStore.set({ visible: false, message: '' })
}

function switchOf(name: string): HTMLElement {
  return screen.getByRole('switch', { name: `${name} · 可选状态` })
}

async function openModelOptions(
  root: HTMLElement,
): Promise<Array<{ label: string; description: string }>> {
  const trigger = root.querySelector('.composer-model-select [role="combobox"]') as HTMLElement
  expect(trigger, '会话区模型下拉不存在').toBeInTheDocument()
  await userEvent.click(trigger)
  const listbox = (await waitFor(() =>
    within(document.body).getByRole('listbox'),
  )) as unknown as HTMLElement
  return Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]')).map((node) => ({
    label: (node.querySelector('.so-option__label')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    description: (node.querySelector('.so-option__description')?.textContent ?? '').trim(),
  }))
}

function optionNodeByText(text: string): HTMLElement {
  const listbox = document.querySelector('[role="listbox"]') as HTMLElement
  const node = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]')).find((item) =>
    (item.textContent ?? '').includes(text),
  )
  if (!node) throw new Error(`下拉里没有包含「${text}」的选项`)
  return node
}

beforeEach(() => {
  // 夹具字面量与模块常量必须同值：`vi.hoisted` 早于顶层 const 求值，只能各写一份，漂移即假绿
  expect(CONFIG_MODEL, '兜底模型名与 hoisted 夹具字面量漂移').toBe('config-fallback-model')
  writeDraftModel(null) // 草稿层是模块级 store，不清会把上一例的选行带进下一例
  resetBridge([ZED, MID, ALPHA])
})

describe('1076b 可选池 ↔ 会话区选择（真服务层 + 桥替身）', () => {
  test('MP1 开关整行回写：enabled 显式落位、kind 随行、不送密钥，且写盘后按回读翻面', async () => {
    const { saveModelConnection } = await import('@/services/desktop')
    render(<SettingsModelPanel />)
    await waitFor(() => expect(switchOf('zzz 局域网')).toBeInTheDocument())

    // 缺席（ZED 无 enabled）与显式 true 都渲染成开；显式 false 渲染成关
    expect(switchOf('zzz 局域网')).toHaveAttribute('aria-checked', 'true')
    expect(switchOf('aaa 云端')).toHaveAttribute('aria-checked', 'true')
    expect(switchOf('mmm 中转')).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(switchOf('mmm 中转'))
    await waitFor(() => expect(saveModelConnection).toHaveBeenCalledTimes(1))
    const onPayload = vi.mocked(saveModelConnection).mock.calls[0]?.[0]
    expect(onPayload).toMatchObject({
      id: 'row-mid',
      name: 'mmm 中转',
      protocol: 'openai-compatible',
      baseUrl: 'http://10.0.0.8:8000/v1',
      model: 'mid-model',
      enabled: true,
      kind: 'local',
    })
    expect(onPayload).not.toHaveProperty('apiKey')
    expect(onPayload).not.toHaveProperty('clearKey')
    // 组件不乐观翻转：显示值来自写盘回读
    await waitFor(() => expect(switchOf('mmm 中转')).toHaveAttribute('aria-checked', 'true'))

    // 关是显式载荷，不是「没送」——真值判据会在这里把 false 吞掉（注入 ①）
    await userEvent.click(switchOf('zzz 局域网'))
    await waitFor(() => expect(saveModelConnection).toHaveBeenCalledTimes(2))
    expect(vi.mocked(saveModelConnection).mock.calls[1]?.[0]).toMatchObject({
      id: 'row-zed',
      enabled: false,
      kind: 'local',
    })
    await waitFor(() => expect(switchOf('zzz 局域网')).toHaveAttribute('aria-checked', 'false'))
  })

  test('MP2 会话区可选数＝面板开启枚数，行序随列表；关掉一行两侧同时减一', async () => {
    const { container } = render(
      <>
        <SettingsModelPanel />
        <div data-testid="composer">
          <WorkspaceComposer {...composerProps()} />
        </div>
      </>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() => expect(switchOf('zzz 局域网')).toBeInTheDocument())

    const enabledSwitchCount = () =>
      screen.getAllByRole('switch').filter((node) => node.getAttribute('aria-checked') === 'true')
        .length

    const options = await openModelOptions(composer)
    const pool = options.slice(1, -1).map((option) => option.label)
    // 首档＝当前模型（展示位），末档＝模型设置…，中间就是可选池
    expect(options[0]?.label).toBe('当前模型')
    expect(options[options.length - 1]?.label).toContain('模型设置')
    expect(pool).toEqual(['zzz 局域网', 'aaa 云端'])
    // 停用行不进池，但仍在设置列表里占一行（第 1 条诉求：设置面看得见）
    expect(screen.getAllByRole('switch')).toHaveLength(3)
    // 「列表里有多少个启用模型，会话区可选数就有多少个」——两侧现读相等，且不是空集自证
    expect(pool).toHaveLength(enabledSwitchCount())
    expect(pool.length).toBeGreaterThan(1)

    await userEvent.click(switchOf('zzz 局域网'))
    await waitFor(() => expect(switchOf('zzz 局域网')).toHaveAttribute('aria-checked', 'false'))
    const after = (await openModelOptions(composer)).slice(1, -1).map((option) => option.label)
    expect(after).toEqual(['aaa 云端'])
    expect(after).toHaveLength(enabledSwitchCount())
    expect(screen.getAllByRole('switch')).toHaveLength(3)
  })

  test('MP3 会话选择走同一通道的会话腿：只动本会话，activeId 与全局默认不变', async () => {
    const { activateModelConnection } = await import('@/services/desktop')
    const { container } = render(
      <div data-testid="composer">
        <WorkspaceComposer {...composerProps()} />
      </div>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() =>
      expect(container.querySelector('.composer-model-select')).toBeInTheDocument(),
    )
    expect(bridge.activeId).toBe('row-zed')

    await openModelOptions(composer)
    await userEvent.click(optionNodeByText('aaa 云端'))

    await waitFor(() => expect(activateModelConnection).toHaveBeenCalledTimes(1))
    expect(vi.mocked(activateModelConnection).mock.calls[0]).toEqual(['row-alpha', SESSION])
    expect(bridge.activeId).toBe('row-zed')
    expect(bridge.sessionModels).toEqual({ [SESSION]: 'row-alpha' })
    // 落值可见：触发器从「生效模型名」改成本会话选的那一行名
    await waitFor(() =>
      expect(composer.querySelector('.composer-model-select b')?.textContent).toBe('aaa 云端'),
    )

    await openModelOptions(composer)
    await userEvent.click(optionNodeByText('当前模型'))
    await waitFor(() => expect(activateModelConnection).toHaveBeenCalledTimes(2))
    expect(vi.mocked(activateModelConnection).mock.calls[1]).toEqual([null, SESSION])
    await waitFor(() =>
      expect(composer.querySelector('.composer-model-select b')?.textContent).toBe(
        modelDisplayName('zed-model'),
      ),
    )
  })

  test('MP4 草稿态照样列可选池：选中只写内存草稿层，不碰桥，副行改说「随第一条消息带走」', async () => {
    const onOpenModelSettings = vi.fn()
    const { activateModelConnection } = await import('@/services/desktop')
    const { container } = render(
      <div data-testid="composer">
        <WorkspaceComposer {...composerProps({ authTierSessionId: null, onOpenModelSettings })} />
      </div>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() => expect(container.querySelector('.composer-model-select')).toBeInTheDocument())

    // 旧口径是「没有会话标识就把池整段藏掉，只留展示位 + 设置入口」——用户添加过的连接在草稿态一律看不见（症状）
    const options = await openModelOptions(composer)
    expect(options.map((option) => option.label)).toEqual([
      '当前模型',
      'zzz 局域网',
      'aaa 云端',
      '模型设置…',
    ])
    expect(options[0]?.description).toBe(
      '会话还没开始：这里选的模型随第一条消息带进新会话，在那之前不写本机',
    )

    await userEvent.click(optionNodeByText('aaa 云端'))
    // 草稿写侧只落内存：一次桥调用都不发，也不动全局默认
    expect(activateModelConnection).not.toHaveBeenCalled()
    expect(bridge.sessionModels).toEqual({})
    expect(bridge.activeId).toBe('row-zed')
    expect(readDraftModel()).toBe('row-alpha')
    // 选完立刻在芯片上看见（这一条正是当初用 store 而不是裸模块变量的原因）
    await waitFor(() =>
      expect(composer.querySelector('.composer-model-select b')?.textContent).toBe('aaa 云端'),
    )

    // 首档＝退回默认链：草稿清空，芯片回到生效那一枚
    await openModelOptions(composer)
    await userEvent.click(optionNodeByText('当前模型'))
    expect(readDraftModel()).toBeNull()
    await waitFor(() =>
      expect(composer.querySelector('.composer-model-select b')?.textContent).toBe(
        modelDisplayName('zed-model'),
      ),
    )

    await openModelOptions(composer)
    await userEvent.click(optionNodeByText('模型设置'))
    await waitFor(() => expect(onOpenModelSettings).toHaveBeenCalledTimes(1))
  })

  test('MP9 会话诞生时转交草稿选行：写的是那枚新会话的会话选择，转交后清空且可等待落账', async () => {
    const { activateModelConnection } = await import('@/services/desktop')
    writeDraftModel('row-alpha')
    await expect(settleDraftModelPromotion()).resolves.toBeUndefined() // 没有转交在途时立即返回

    await promoteDraftModelTo('sess-mint')
    expect(readDraftModel(), '转交后必须清空，否则下一枚会话继承上一枚的选择').toBeNull()
    await settleDraftModelPromotion()
    expect(vi.mocked(activateModelConnection).mock.calls).toEqual([['row-alpha', 'sess-mint']])
    expect(bridge.sessionModels).toEqual({ 'sess-mint': 'row-alpha' })
    expect(bridge.activeId, '草稿选行不得改写全局默认').toBe('row-zed')

    // 没有草稿选行＝纯 no-op（不给新会话凭空写一条）
    await promoteDraftModelTo('sess-empty')
    await settleDraftModelPromotion()
    expect(activateModelConnection).toHaveBeenCalledTimes(1)
    expect(bridge.sessionModels).toEqual({ 'sess-mint': 'row-alpha' })
  })

  test('MP10 转交被宿主拒绝不阻断发送：草稿照样清空，回落生效链', async () => {
    const { activateModelConnection } = await import('@/services/desktop')
    vi.mocked(activateModelConnection).mockRejectedValueOnce(new Error('该模型已停用'))
    writeDraftModel('row-alpha')
    await promoteDraftModelTo('sess-mint')
    await expect(settleDraftModelPromotion()).resolves.toBeUndefined()
    expect(readDraftModel()).toBeNull()
    expect(bridge.sessionModels).toEqual({})
  })

  test('MP11 留空自动取名的行按友好名显示，用户自己填过的行名照原样（只改展示层）', async () => {
    // 缺陷现场（真机读数）：留空名称批量勾两枚后，档案里的行名是宿主补的 `deepseek-chat · deepseek-chat` /
    // `deepseek-chat · deepseek-reasoner`，芯片与菜单于是只报 `deepseek-chat`，认不出哪枚是 v4.1 flash / pro
    resetBridge([
      { ...ALPHA, id: 'row-ds1', name: 'deepseek-chat · deepseek-chat', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1' },
      { ...ZED, id: 'row-ds2', name: 'deepseek-chat · deepseek-reasoner', model: 'deepseek-reasoner', baseUrl: 'https://api.deepseek.com/v1' },
      { ...MID, id: 'row-named', name: '我的备用', model: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1', enabled: true },
    ])
    const { container } = render(
      <>
        <SettingsModelPanel />
        <div data-testid="composer">
          <WorkspaceComposer {...composerProps()} />
        </div>
      </>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() => expect(container.querySelector('.composer-model-select')).toBeInTheDocument())

    const options = await openModelOptions(composer)
    expect(options.map((option) => option.label)).toEqual([
      '当前模型',
      'DeepSeek-V4.1 Flash',
      'DeepSeek-V4 Pro',
      '我的备用',
      '模型设置…',
    ])
    // 副行保留原始 id：友好名不吞掉可直接发给模型的串
    expect(options.slice(1, -1).map((option) => option.description)).toEqual([
      'deepseek-chat',
      'deepseek-reasoner',
      'deepseek-chat',
    ])
    expect(composer.querySelector('.composer-model-select b')?.textContent).toBe(
      'DeepSeek-V4.1 Flash',
    )

    // 同一枚行在设置列表里也说同一句话（主行友好名、副行原始 id）；开关的可及名跟着可见名走
    await waitFor(() => expect(switchOf('我的备用')).toBeInTheDocument())
    const first = switchOf('DeepSeek-V4.1 Flash').closest('.settings-row') as HTMLElement
    expect(first.querySelector('.model-inline > span:last-child')?.textContent).toBe(
      'DeepSeek-V4.1 Flash',
    )
    expect(first.textContent, '副行仍要点名原始型号 id').toContain('deepseek-chat')
    expect(
      switchOf('DeepSeek-V4 Pro').closest('.settings-row')?.textContent,
    ).toContain('DeepSeek-V4 Pro')
  })

  test('MP5 空池但走统一配置兜底：首档报出实际在用的模型名，不再谎称「未配置模型」', async () => {
    resetBridge([
      { ...ZED, enabled: false },
      { ...MID, enabled: false },
      { ...ALPHA, enabled: false },
    ])
    const { container } = render(
      <div data-testid="composer">
        <WorkspaceComposer {...composerProps()} />
      </div>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() => expect(container.querySelector('.composer-model-select')).toBeInTheDocument())

    const options = await openModelOptions(composer)
    // 1076b 必修3：判据是 `effective.source`，不是「池子空不空」——这里 source='config'
    expect(options.map((option) => option.label)).toEqual([
      modelDisplayName(CONFIG_MODEL),
      '模型设置…',
    ])
    expect(options[0]?.description).toBe('当前模型')
    // 芯片与下拉首档必须说同一句话（老写法芯片报模型、下拉写「未配置」，自相矛盾）
    expect(composer.querySelector('.composer-model-select b')?.textContent).toBe(
      modelDisplayName(CONFIG_MODEL),
    )
  })

  test('MP7 三条腿的最后一腿：池空且无统一配置（source=none）才配「未配置模型」+ 既有提示', async () => {
    resetBridge(
      [
        { ...ZED, enabled: false },
        { ...ALPHA, enabled: false },
      ],
      'row-zed',
      null,
    )
    const { container } = render(
      <div data-testid="composer">
        <WorkspaceComposer {...composerProps()} />
      </div>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() => expect(container.querySelector('.composer-model-select')).toBeInTheDocument())

    const options = await openModelOptions(composer)
    expect(options.map((option) => option.label)).toEqual(['未配置模型', '模型设置…'])
    expect(options[0]?.description).toBe('在「设置 → 模型设置」中配置模型')
    expect(composer.querySelector('.composer-model-select b')?.textContent).toBe('未配置')
  })

  test('MP6 写入被宿主拒绝：显原话、重读清单，选择器不留假选中值', async () => {
    const { activateModelConnection, listModelConnections } = await import('@/services/desktop')
    vi.mocked(activateModelConnection).mockRejectedValueOnce(
      new Error('该模型已停用，无法在会话中选择'),
    )
    const listsBefore = vi.mocked(listModelConnections).mock.calls.length

    const { container } = render(
      <div data-testid="composer">
        <WorkspaceComposer {...composerProps()} />
      </div>,
    )
    const composer = container.querySelector('[data-testid="composer"]') as HTMLElement
    await waitFor(() => expect(container.querySelector('.composer-model-select')).toBeInTheDocument())

    await openModelOptions(composer)
    await userEvent.click(optionNodeByText('aaa 云端'))

    await waitFor(() => expect(toastStore.get().message).toContain('该模型已停用'))
    // 被拒之后必须重读，否则界面一直拿着已经过期的池
    await waitFor(() =>
      expect(vi.mocked(listModelConnections).mock.calls.length).toBeGreaterThan(listsBefore),
    )
    expect(bridge.sessionModels).toEqual({})
    expect(composer.querySelector('.composer-model-select b')?.textContent).toBe(
      modelDisplayName('zed-model'),
    )
  })

  test('MP8 POOL-2 闭环（真服务层 + 桥替身真落库）：新建内网连接不点卡 → 档案 local → 重开停在本地且无 Key 框', async () => {
    resetBridge([ALPHA])
    render(<SettingsModelPanel />)
    await waitFor(() => expect(switchOf('aaa 云端')).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: '添加连接' }))
    const dialog = await screen.findByRole('dialog')
    // 1111：新增态的标签是「模型 ID（可手填）」，按前缀取以免绑死文案
    await userEvent.type(within(dialog).getByLabelText(/模型 ID/), 'llama3')
    await userEvent.type(within(dialog).getByLabelText('接口地址'), 'http://192.168.1.5:11434/v1')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    await waitFor(() =>
      expect(bridge.rows.some((row) => row.baseUrl === 'http://192.168.1.5:11434/v1')).toBe(true),
    )
    // 症状的根在档案里那一格：必须是 `local`，而不是「重开时再按地址反推一次碰对」
    expect(bridge.rows.find((row) => row.baseUrl === 'http://192.168.1.5:11434/v1')?.kind).toBe('local')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    const row = Array.from(document.querySelectorAll<HTMLElement>('.settings-row')).find(
      (node) => node.textContent?.includes('llama3'),
    ) as HTMLElement
    expect(row, '新落库的连接没出现在列表里').toBeInTheDocument()
    await userEvent.click(within(row).getByRole('button', { name: '编辑' }))
    const again = await screen.findByRole('dialog')
    expect(within(again).getByRole('button', { name: /本地服务/ })).toHaveAttribute('aria-pressed', 'true')
    expect(within(again).getByRole('button', { name: /远程 API/ })).toHaveAttribute('aria-pressed', 'false')
    expect(within(again).queryByLabelText('API Key')).toBeNull()
  })

  test('MP12 装配锁：草稿转交唯一落在会话诞生点，发送链交给宿主前先等落账', () => {
    const workspaceView = codeFace('components/WorkspaceView.tsx')
    const composer = codeFace('components/WorkspaceComposer.tsx')
    const agentsService = codeFace('services/agents.ts')
    // ① 转交恰好一处，且挂在 `ensureActiveSession()` 的 mint 分支里（命中现有会话即原样返回那条腿不得再转交）
    expect(
      workspaceView.match(/void promoteDraftModelTo\(session\.id\)/g),
      '草稿模型转交必须恰好一处（多一处就有第二枚会话 id 冒充提交载荷）',
    ).toHaveLength(1)
    const mint = workspaceView.indexOf('function ensureActiveSession')
    expect(mint, 'WorkspaceView 里找不到 ensureActiveSession()').toBeGreaterThan(-1)
    const handoff = workspaceView.indexOf('void promoteDraftModelTo(session.id)', mint)
    const born = workspaceView.indexOf('setActiveSessionId(session.id)', mint)
    expect(born, 'mint 分支里找不到会话诞生点').toBeGreaterThan(-1)
    expect(handoff, '转交要落在会话诞生之后').toBeGreaterThan(born)
    expect(
      workspaceView.indexOf('return session', handoff),
      '转交要落在会话返回之前，别挂在返回之后的尾巴上',
    ).toBeGreaterThan(handoff)
    // ② 唯一发送腿在把请求交给宿主之前等落账；写成「agentsRun 之后再等」等于没等（宿主按会话 id 现读）
    const settle = agentsService.indexOf('await settleDraftModelPromotion()')
    const run = agentsService.indexOf('await b.agentsRun(')
    expect(settle, '发送链没等草稿落账').toBeGreaterThan(-1)
    expect(run, '发送链的宿主调用点改名了，这条锁要跟着换').toBeGreaterThan(-1)
    expect(settle).toBeLessThan(run)
    // ③ 菜单列了就得写得进去：草稿写侧挂在 composer 的无会话标识分支上，且草稿值真被读回界面
    expect(composer).toContain('writeDraftModel(id)')
    expect(
      composer.match(/useDraftModel\(\)/g),
      '草稿层没被订阅则选完看不见（MP4 的芯片断言随之失效）',
    ).toHaveLength(1)
  })
})
