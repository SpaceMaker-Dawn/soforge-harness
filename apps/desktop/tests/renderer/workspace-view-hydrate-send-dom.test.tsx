import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { projectSession } from '@soforge/harness-domain'
import { authStore } from '@/services/auth'
import { agentCatalogStatusStore, agentCatalogStore, agentRunStore } from '@/services/agents'
import { toastStore } from '@/services/toast'
import { fallbackModelState } from '@/services/models'
import { writePromptOrganizeEnabled, writeWorkspaceDefaultSeat } from '@/services/agent-context-prefs'
// 1107 收口第二轮 G1/G2：回落腿是否真跑、换账号是否真重载，都要一枚不被座位读数污染的对照面——工作区指针正是那两条腿自己写的
import { readLastWorkspace, writeLastWorkspace } from '@/services/prefs'
// 2026-12-14 项 2：用量替身只加计数读不到「写进 map 的读数」，NaN 污染必须看 `sessionContextUsage`
import { clearAllUsage, sessionContextUsage } from '@/workspace/contextUsage'
import { WorkspaceView } from '@/components/WorkspaceView'
import type { WorkspaceSessionStore } from '@/workspace/data/sessionStore'
import type { WorkspaceSessionDoc } from '@desktop/shared/workspace'

/**
 * 1096 第 3 轮 N3-01 / N3-02 / N3-03 / N3-05 / D-06 与第 5 轮 V4-01 / V4-02 / V4-03 / 轻② 的**挂载态**判据
 * （与 `workspace-view-seat-dom.test.tsx` 同族，但那一支把桥替身成 `null`：工作区永远水合不出来、也发不起
 * 运行，N3-01 的触发条件（水合到位）与 N3-03 的症状（同 tick 双发）在它里面根本不存在，故另开本文件）。
 *
 * 替身只补宿主能力、不替判定：把一枚 Proxy 挂到 `window.soforgeDesktop`（桥接唯一取值点），
 * 于是 `desktopBridge()` / `requireDesktopBridge()` / `callBridge()` 与 `platformService.available`
 * 全走真代码，视图里 15 处 `hasDesktopBridge()` 守卫自然为真。判定路径（初值锁、补算让位面、
 * 在途占领、四层链）没有任何一行被替身接管。
 * 存储取 `persistent: false`：既躲开同步引擎真去拉远端，也不改判锁与归属的读法。
 *
 * 1114 D-01 形态轴退场后本文件失去的对象（逐字登记；N3-01 两条的坐位面见下面 X1 三条，
 * V4-02 两条的改判就地写在各自用例上方）——
 * - 两条 `N3-01`：原用例把「工作区默认**形态**在水合到位后落进首帧输入框」与它的让位面挂在
 *   `[data-composer-mode][aria-current="true"]` 这枚可见代理上，纯函数半边则是四句
 *   `hydratedComposerMode(…)`：`(WS_ID, null, plainRow.id, true)`／`(null, null, plainRow.id, false)`
 *   两枚让位、`writeAgentContext('session-memo', { presetId: '', mode: plainRow.id, source: 'auto', modeSource: 'manual' })`
 *   铺一条会话记忆行再断第三枚让位、末句 `(WS_ID, null, plainRow.id, false)` 取反证明补算真的会动；
 *   铺行与取数都靠注册表 `selectableComposerModes().find(row => row.payloadField === 'chapterText')`，
 *   测试不点名形态字面量——注册表整体删除后这两条没有可断的界面，故随轴删；
 * - `V4-02` 的形态半边：改前断「提交前 `[data-testid="composer-form-chip"]` 数量 > 0、锁定后芯片归零并
 *   出 `[data-testid="composer-form-readonly"]` 且文案以「模式」结尾、在途到完成两侧读数一致」，
 *   以及 `V4-02 运行失败` 的 `formsBefore` 计数复原比对——芯片与只读标签都不再渲染，只留座位那半边；
 * - 夹具里两枚 `forms:`（`seatRow` 的 `['create']`、`mountReadyToRun` 目录项的 `['analyze', 'create']`）。
 */

const WS_ID = 'ws-user-1'
const USER_ID = 'user-1'
const AGENT_ID = 'agent-character'
/** 1096 第 3 轮 N3-02：夹具故意喂一枚**可辨认的绝对路径**，好让「路径不得进 DOM」这条判据真的可证伪 */
const ENV_PATH = '/Users/soforge/private/ws-1'
const RECORD_PATH = '/tmp/ws-1'

const stub = vi.hoisted(() => ({
  agentsRun: null as null | ((...args: unknown[]) => unknown),
  agents: [] as unknown[],
  /** 1096 第 5 轮 V4-03：宿主回给渲染层的目录名（默认工作区之外的合法值，改前它会抢在记录名前） */
  envName: null as string | null,
  /** 1096 第 5 轮 V4-03：非默认工作区才会把宿主目录名带进 hero 名（默认那枚早被排除，测不到优先级） */
  recordIsDefault: true,
  /** 1096 第 5 轮轻②：让本机存储的删除真的失败，验「失败不得被静默吞掉」 */
  removeThrows: false,
  /** 2026-12-13 评审 S2：按用例覆写整理回包；缺省走下面 `ORGANIZED_PAYLOAD` 那枚合协议形状的成型结果 */
  organize: null as null | (() => unknown),
  /** 2026-12-13 D 节：本轮真的打了几次宿主整理面（规则整理与取消都必须是不打的那一支） */
  organizeCalls: 0,
  /**
   * 2026-12-14 必修 5：水合期喂进来的会话文档（重放链唯一的 DOM 入口是「已落库的生成卡片 → 重新生成」，
   * 而 `regenerate` 只认 `requestsRef`——那张登记表由 `hydrateMessages` 在读取 `doc.request` 时填充）。
   * 缺省空数组：其余用例的水合面与本改动前逐字同形。
   */
  docs: [] as unknown[],
  /**
   * 1107 第二批收口 X2：把宿主投影里的会话锁值钉成一枚 preset（`agent/select` 事件的读法）。
   * 缺省 null = 沿用 `projectSession([])` 的「未绑定」投影，其余用例的锁面与本改动前逐字同形。
   */
  lock: null as string | null,
  /**
   * 1107 收口第二轮 G1：按用例覆写宿主登记的工作区记录（缺省 null = 单枚默认区，其余用例的记录面与本改动前逐字同形）。
   * 「删空默认区后自动回落」那条腿要有第二枚可见工作区才走得动。
   */
  records: null as null | unknown[],
}))

/**
 * 2026-12-13 D.5（用量记账只认真模型）：`recordAiUsage` 是模块级状态，用例里既要读「规则轮次没记」，
 * 也要读「模型轮次记了一次」。替身按透传包裹真实现（只加计数，不改行为、不改返回值），
 * 于是判据落在「调用点」而不是「存储读数」——降级路径少调一次才看得见。
 */
const usageProbe = vi.hoisted(() => ({ calls: [] as string[], usage: [] as unknown[] }))
vi.mock('@/workspace/contextUsage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/workspace/contextUsage')>()
  return {
    ...actual,
    recordAiUsage: (...args: Parameters<typeof actual.recordAiUsage>) => {
      usageProbe.calls.push(args[0])
      // 2026-12-14 项 2：第三枚是 `usage`——「非数值枚不进记账」只能在这条入参上看，读数面看污染
      usageProbe.usage.push(args[2])
      return actual.recordAiUsage(...args)
    },
  }
})

/**
 * 宿主整理成功回包的夹具值。断言直接引用它，钉的才是「载荷字段 → 确认卡」这条接线，
 * 而不是把同一段字面量抄进两处自证（2026-12-13 评审 B1：`summary` 此前没有任何测试经过
 * `organizeIntoDraft` 的组装，删掉那一行套件仍全绿）。
 */
const ORGANIZED_PAYLOAD = {
  prompt: '整理后的正向提示词',
  negative: '低质量',
  summary: '本轮按 10 头身与纯色背景补齐，保留汉服设定',
  model: 'fake-organizer',
}

/** 桥里没点名的那些方法：订阅类键同步回一枚退订函数，其余按 IpcResult 信封回空数据 */
const bridgeCache = new Map<string, unknown>()
const bridgeNamed = new Proxy<Record<string, unknown>>(
  {
    agentsRun: (...args: unknown[]) => stub.agentsRun?.(...args),
    agentsList: async () => ({ ok: true, data: { agents: stub.agents } }),
    workspaceList: async () => ({ ok: true, data: (stub.records as unknown[]) ?? [makeRecord()] }),
    workspaceEnsureDefault: async () => ({ ok: true, data: makeRecord() }),
    workspaceEnv: async () => ({ ok: true, data: { id: 'local', name: stub.envName ?? '本机', path: ENV_PATH } }),
    info: async () => ({ ok: true, data: { version: '0', platform: 'win32', isPackaged: false } }),
    modelsList: async () => ({ ok: true, data: fallbackModelState() }),
    // 空投影走 domain 真工厂（`plan.known === false`），替身不复制一遍投影形状
    sessionProjection: async () => ({ ok: true, data: projectSession(stub.lock ? [lockEvent(stub.lock)] : []) }),
    sessionPlanSet: async () => ({ ok: true, data: projectSession([]) }),
    /**
     * 2026-12-13：LLM 整理改默认开启后，直调链提交真的会打 `llmPromptOrganize`。
     * 上面那条通用兜底回的是 `data: []`，`organizeIntoDraft` 会把它当整理成功、
     * 连带把 `model: undefined` 送进 `recordAiUsage`（其内 `model.trim()` 抛未处理拒绝）。
     * 本文件的判据在气泡数与确认卡数，不在整理面，故按协议形状给一枚成型结果；
     * 同文件的两条 2026-12-13 用例经 `stub.organize` 覆写它（装配锁 + 畸形载荷）。
     */
    llmPromptOrganize: async () => {
      stub.organizeCalls += 1
      return stub.organize?.() ?? { ok: true, data: ORGANIZED_PAYLOAD }
    },
  },
  {
    get(target, key: string) {
      if (key in target) return target[key]
      if (!bridgeCache.has(key)) {
        bridgeCache.set(key, String(key).startsWith('on') ? () => () => {} : async () => ({ ok: true, data: [] }))
      }
      return bridgeCache.get(key)
    },
  },
)

Object.defineProperty(window, 'soforgeDesktop', { value: bridgeNamed, configurable: true })

Element.prototype.scrollTo = () => {}

function makeRecord() {
  const now = Date.now()
  return {
    id: WS_ID,
    remoteId: WS_ID,
    name: '工作区一',
    path: RECORD_PATH,
    icon: 'i-folder',
    color: '#38bdf8',
    pinned: false,
    archived: false,
    isDefault: stub.recordIsDefault,
    createdAt: now,
    updatedAt: now,
    revision: 1,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
    lastOpenedAt: now,
  }
}

/**
 * 2026-12-14 必修 5：一枚**已落库**的会话文档，带一条 done 的生成消息与其 `request` 快照——
 * 这是让「重新生成」在挂载态可达的最短真路径：`regenerate` 只认 `requestsRef`，而那张登记表
 * 由 `hydrateMessages` 读 `doc.request` 时填充（`WorkspaceView.tsx` 水合段）。
 * 形状按 `WorkspaceGenerationMessageDoc` / `WorkspaceRequestDoc` 给全必填位，`as unknown[]` 只为
 * 绕开测试不参与 `tsconfig.web.json` 类型检查这一点，不做断言替代。
 */
function makeReplayDoc(prompt: string) {
  const now = Date.now()
  const ratio = { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' }
  const request = { mode: 't2i', prompt, count: 1, ratio, negative: '水印', seed: '', steps: '28', cfg: '7' }
  return {
    schemaVersion: 1,
    id: 'sess-replay',
    userId: USER_ID,
    workspaceId: WS_ID,
    skill: 't2i',
    title: '重放会话',
    cover: null,
    imageCount: 0,
    messages: [
      { kind: 'user', id: 'msg-user-1', text: '庭院逆光', time: '20:00' },
      {
        kind: 'generation',
        id: 'msg-gen-1',
        batch: 'batch-1',
        mode: 't2i',
        prompt,
        status: 'done',
        time: '20:01',
        duration: '12s',
        count: 1,
        ratio: '3:4',
        ratioCss: '3 / 4',
        resolution: '832x1216',
        seed: '自动',
        steps: 28,
        cfg: '7',
        images: [],
        request,
      },
    ],
    createdAt: now,
    updatedAt: now,
    revision: 1,
    deletedAt: null,
    sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
  }
}

/**
 * 1107 第二批收口 X2：会话锁的唯一真入口是 `agent/select` 事件，故夹具交一枚真事件给 domain 的折叠函数，
 * 不手写 `selection` 形状（`known` / `derivedFromSeq` 的语义由被冒充层自己算）。
 */
function lockEvent(agentPresetId: string) {
  return {
    seq: 1,
    kind: 'agent/select',
    payload: { agentPresetId },
    createdAt: new Date().toISOString(),
  }
}

/** 视图里 `loadSessions` 用 `storeRef.current` 自比收敛陈旧响应：夹具必须复用同一枚 store 引用 */
const STORE: WorkspaceSessionStore = {
  persistent: false,
  userId: USER_ID,
  list: async () => stub.docs as WorkspaceSessionDoc[],
  listAll: async () => [] as WorkspaceSessionDoc[],
  put: async () => {},
  remove: async () => {
    if (stub.removeThrows) throw new Error('本机写盘失败')
  },
  listWorkspaces: async () => [],
  putWorkspace: async () => {},
  close: () => {},
}

/**
 * 1107 收口第二轮 G2：视图元素的构造从 `mountView` 里拆出来，使同一条用例能以**不同 userId 重挂同一实例**
 * （`rerender` 不换组件实例、也不换 ref）——宿主侧 `App.tsx` 没给 `WorkspaceView` 挂 key，换账号的真实形制就是这一支。
 * 缺省入参与拆前逐字同形，其余用例的挂载面不变。
 */
function viewElement(props?: { store?: WorkspaceSessionStore; userId?: string }) {
  return (
    <WorkspaceView
      store={props?.store ?? STORE}
      userId={props?.userId ?? USER_ID}
      memberActive
      onOpenSettings={vi.fn()}
      onLogout={vi.fn()}
      onTitle={vi.fn()}
      onStats={vi.fn()}
      onMembershipRequired={vi.fn()}
      onLoginRequired={vi.fn()}
      onSignIn={vi.fn()}
    />
  )
}

/** 挂载视图：`viewElement` 的默认形制；其余用例沿用无参调用，与本改动前逐字同形 */
function mountView(props?: { store?: WorkspaceSessionStore; userId?: string }) {
  return render(viewElement(props))
}

const userBubbles = () => document.querySelectorAll('.msg-user').length
const heroComboboxes = () =>
  Array.from(document.querySelectorAll('.composer-hero-end [role="combobox"], .composer-hero [role="combobox"]')).length
/** 直注 Enter：`userEvent.type(box, '{Enter}')` 会把两次按键拆进不同任务，同 tick 重入根本测不到 */
const pressEnter = (box: Element) =>
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }))
/** 直调链确认卡的可见代理：`draftsRef` 按会话占槽，一个会话一枚 ⇒ 与气泡数不同源 */
const draftCards = () => document.querySelectorAll('.msg-draft').length
/**
 * 形态面的可见代理（1114 D-01 退场反证）：未锁定芯片与锁定只读标签。
 * 这两枚原本在提交前／在途／失败退回三个状态下各有读数，轴退场后任何状态下都该是 0。
 */
const formSurface = () =>
  document.querySelectorAll('[data-testid="composer-form-chip"], [data-testid="composer-form-readonly"]').length
const nextTick = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms))

async function signIn() {
  authStore.set({ session: { user: { id: USER_ID, role: 'user' }, token: 't-1' } as never })
}

beforeEach(() => {
  // 1102 修正轮：目录 store 是模块级状态；用例在挂载前复位为 idle，使每次新挂载都走真实水合
  agentCatalogStore.set([])
  agentCatalogStatusStore.set('idle')
})

afterEach(() => {
  window.localStorage.clear()
  /**
   * `PrefsService` 是**内存态单例**（构造时从 localStorage 水合一次，此后写侧同步改内存），
   * 所以清 localStorage 复位不了它。D.1 关闭整理若不显式打开，后续用例的
   * `readPromptOrganizeEnabled()` 仍是 false（实测：D.1 之后 D.2/D.3/D.5 的宿主整理调用数变 0，
   * 降级与取消两条路根本不会被走到）。读侧口径是 `!== false`，写 `true` 与"未落键"同解。
   */
  writePromptOrganizeEnabled(true)
  authStore.set({ session: null })
  toastStore.set({ visible: false, message: '' })
  stub.agents = []
  stub.agentsRun = null
  stub.envName = null
  stub.recordIsDefault = true
  stub.removeThrows = false
  stub.organize = null
  stub.organizeCalls = 0
  stub.docs = []
  /**
   * 1107 第二批收口 X1：`PrefsService` 是内存态单例，`localStorage.clear()` 复位不了它——
   * 默认座位写进 `ws.<id>.defaultSeat` 若不清，后面的直调链用例会水合出一枚真归属，
   * 「锁定 + 未分派」那些判据（`.composer-seat-label` 文案、`heroComboboxes`）会串成假红/假绿。
   */
  writeWorkspaceDefaultSeat(WS_ID, null)
  // 1107 收口第二轮 G1/G2：本轮夹具新增的三面（第二枚记录、第二枚区的默认座位、工作区指针）同批复位。
  // 指针复位对本文件其余用例是惰性的：单枚记录夹具里 `visibleRecords.find(id === stored)` 落空后取 `visibleRecords[0]`，仍是 WS_ID。
  writeWorkspaceDefaultSeat(WS2_ID, null)
  stub.records = null
  writeLastWorkspace(USER_ID, null)
  stub.lock = null
  usageProbe.calls = []
  usageProbe.usage = []
  bridgeCache.clear()
})

/**
 * 1107 第二批收口 X1（验收 S0）：默认座位此前只有纯函数层（`agent-context-prefs.test.ts`）与设置页层
 * （`settings-agents-callable-dom.test.tsx`）的证据——「工作区默认座位在水合到位后落到用户脸上」这条
 * 用户可见结论在挂载态一次没跑过，删掉视图里那段补算 effect 全仓不红。下面三条沿用形态轴 N3-01
 * （已随 1114 D-01 退场，形制见文件头登记）的取数方式：真挂载、真异步、只读 DOM 现值，不点名判定的中间态与 preset 字面量以外的链。
 */
const DEFAULT_SEAT = 'agent-ws-seat'
const HAND_SEAT = 'agent-hand'
const LOCK_SEAT = 'agent-locked'
// 1107 收口第二轮 G1：回落腿的目标工作区与它配的默认座位；G2：同机换账号用的第二枚账号 id
const WS2_ID = 'ws-user-2'
const WS2_SEAT = 'agent-ws2-seat'
const OTHER_USER = 'user-2'

/** 第二枚登记记录：非默认（隐藏规则只作用在默认那枚上），故删空默认区后它接得住回落 */
function makeSecondRecord() {
  const now = Date.now()
  return {
    ...makeRecord(),
    id: WS2_ID,
    remoteId: WS2_ID,
    name: '工作区二',
    path: '/tmp/ws-2',
    isDefault: false,
    lastOpenedAt: now - 1000,
  }
}

/** 座位夹具：只给「能进下拉」必需的位（`available` + 档名 + 描述符说明），其余按描述符缺省读；1117 I-02 后可调集声明位已删除 */
function seatRow(presetId: string, name: string) {
  return {
    presetId,
    name,
    version: '1',
    capabilities: ['image'],
    available: true,
    skillScope: [],
    toolWhitelist: [],
    description: `${name}的描述符说明`,
  }
}

/** 未锁定那支的当前座位（下拉触发位文本＝现座位名，名单为空时是「暂无可落座的智能体」） */
const seatTriggerText = () => document.querySelector('[data-testid="agent-seat"]')?.textContent ?? ''
/** 已锁定那支的当前座位（FE-15 后座位只出只读标签，`agent-seat` 整枚退场） */
const seatLabelText = () => document.querySelector('.composer-seat-label')?.textContent ?? ''

/**
 * 目录重新到货 = 水合 effect 的依赖变化（`[activeWorkspaceId, agentCatalog, agentSettings]`）。
 * 宿主面同步更新，否则后续任何一次再取目录会把旧名单回灌进来，触发就不再是「同一条」。
 */
function bumpCatalog(list: unknown[]) {
  stub.agents = list
  act(() => agentCatalogStore.set(list as never))
}

/**
 * X1 三条的共同前置：目录两员、工作区配过默认座位、挂载到位（座位控件在场）。
 *
 * 行为修正批（2026-12-16）把「未配默认时取名单首枚」同时落进了 composer 的 `resolveAgentSeat`，
 * 于是名单顺序成了判据的一部分：**默认那枚必须排在第二位**，否则「视图那段补算被删」与
 * 「composer 首枚兜底」会给出同一个名字，X1① 就退化成空转锁。
 */
async function mountSeatFixture() {
  stub.agents = [seatRow(HAND_SEAT, '手选员'), seatRow(DEFAULT_SEAT, '工作区默认员')]
  await signIn()
  writeWorkspaceDefaultSeat(WS_ID, DEFAULT_SEAT)
  mountView()
  await screen.findByTestId('agent-seat')
}

test('X1①：工作区默认座位在水合到位后落进座位下拉（删掉视图那段补算即红在名单首枚）', async () => {
  await mountSeatFixture()
  await waitFor(() => expect(seatTriggerText()).toContain('工作区默认员'))
})

/**
 * X1②：座位轴的让位面（与被删的形态轴 N3-01 让位面是同一条判据，见文件头登记）。触发与下面那条对照臂**完全同一条**
 * （`bumpCatalog` 换数组引用 ⇒ deps 变），夹具差别只在「本视图有没有手选过座位」——
 * 于是「仍停在手选那枚」只能由 `seatTouchedRef` 解释：注掉 `selectAgent` 里的置位，本条当场红、对照臂仍绿。
 *
 * 行为修正批（用户 2026-12-16 拍板）翻正夹具：降级腿不再回到「自动（按需求）」，而是取名单首枚，
 * 所以 bump 后的名单必须让「首枚」与「手选那枚」不是同一员（旁观员排第一、手选员排第二），
 * 两条才仍能互相区分——否则让位面与对照臂读到同一个名字，注掉置位也不会红。
 */
test('X1② 让位面：手选过座位后，目录重算不得把工作区默认补算回去', async () => {
  await mountSeatFixture()
  await waitFor(() => expect(seatTriggerText()).toContain('工作区默认员'))
  const seat = await screen.findByTestId('agent-seat')
  await userEvent.click(seat.querySelector('[role="combobox"]') as HTMLElement)
  const listbox = await screen.findByRole('listbox')
  const option = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]')).find((el) =>
    (el.textContent ?? '').includes('手选员'),
  )
  expect(option, '座位下拉里没有目录项').toBeTruthy()
  await userEvent.click(option as HTMLElement)
  await waitFor(() => expect(seatTriggerText()).toContain('手选员'))
  // 默认那枚从目录里消失（停用／退役）且名单首枚换人 ⇒ 未手选会被补算成首枚，手选过则原样保留
  bumpCatalog([seatRow('agent-bystander', '旁观员'), seatRow(HAND_SEAT, '手选员')])
  await nextTick()
  expect(seatTriggerText(), '水合把用户手选的座位覆写成了名单首枚').toContain('手选员')
})

/**
 * X1② 对照臂：同一夹具、同一触发，只是不手选——座位确实跟着重算走。改前的读数是「回到自动分派」，
 * 现按 2026-12-16 口径落名单首枚（旁观员），与让位面的「手选员」正相反；
 * 本条若绿而 X1② 也绿，说明触发根本没走到水合腿，让位面那条红证是假红；故两条必须成对读。
 */
test('X1② 对照臂：未手选过时同一条触发确会重算座位', async () => {
  await mountSeatFixture()
  await waitFor(() => expect(seatTriggerText()).toContain('工作区默认员'))
  bumpCatalog([seatRow('agent-bystander', '旁观员'), seatRow(HAND_SEAT, '手选员')])
  await nextTick()
  expect(seatTriggerText(), '对照臂没动 = 触发没走到水合腿，让位面的判据无从谈起').not.toContain('工作区默认员')
  expect(seatTriggerText()).toContain('旁观员')
})

/**
 * 1107 第二批收口 X2（评审 S3）：`syncLockedAgent` 此前不置 `seatTouchedRef`，于是存在一个可复现窗口——
 * 会话锁在场但 `session.<id>` 行不在（该函数只在 `ownsMode` 时写盘，本夹具正是「无行」那一支：
 * `already` 为假、`readAgentContext` 读不到 presetId）⇒ 水合腿只认链的 `session` 层，目录再到货那一次
 * 会把锁值换成工作区默认（水合腿体内只改归属与来源、不写盘），并令下一次真用户动作的记账按错的那枚
 * 落（V3-01 的错误归因）。夹具沿用必修 5 的重放文档：它自带一条 user
 * 消息，于是 `seatLocked` 为真、座位出只读标签——锁定态才是这条缺陷的作用面。
 */
test('X2 回归：锁态 + 该会话无记账行 + 目录再到货，座位仍为投影锁值', async () => {
  stub.docs = [makeReplayDoc('庭院逆光下的银发少女，高质量')]
  stub.lock = LOCK_SEAT
  stub.agents = [seatRow(LOCK_SEAT, '锁值员'), seatRow(DEFAULT_SEAT, '工作区默认员')]
  await signIn()
  writeWorkspaceDefaultSeat(WS_ID, DEFAULT_SEAT)
  mountView()
  const sessionRow = await waitFor(() => {
    const row = document.querySelector('.ws-session')
    expect(row, '水合没把带 user 消息的会话列出来，锁定态无从谈起').toBeTruthy()
    return row as HTMLElement
  })
  await userEvent.click(sessionRow)
  // 投影到货：锁值钉回座位，`agent-seat` 退场、只读标签在场
  await waitFor(() => expect(seatLabelText()).toContain('锁值员'))
  expect(document.querySelector('[data-testid="agent-seat-locked"]'), '锁定态没出只读标签').toBeTruthy()
  // 与 X1② 两条臂同一条触发：默认那枚从名单里退场，链会降级到内置层——唯一拦住补算的是锁值处的置位
  bumpCatalog([seatRow(LOCK_SEAT, '锁值员')])
  await nextTick()
  expect(seatLabelText(), '锁值被工作区默认覆写 = 下一次记账还会按错的那枚落').toContain('锁值员')
})

/**
 * 1107 收口第二轮 G1（评审 F-1）：「活动工作区因默认空工作区隐藏而自动回落」那条腿换了 `activeWorkspaceId`
 * 却不写座位，座位纠偏只剩水合补算那一支；而补算让位给「本视图动过座位」那枚标记——选中带锁会话时
 * `syncLockedAgent` 已把标记置上（1107 第二批收口 X2），于是删掉该会话、落到配了默认座位的另一枚工作区后，
 * 界面一直显上一个会话的锁值，要到点「新会话」或选中某会话才被纠正。夹具走真序列：两枚登记记录（默认区带
 * 一枚已锁会话 + 非默认区配了自己的默认座位）→ 选中会话让投影落锁值 → 真删除入口删掉它 → 断回落与落座。
 * 上面那条工作区指针读数只用来钉「回落腿真跑了」，与座位断言不同源，注掉复位时它仍绿。
 */
test('G1 回归：删空默认区致工作区自动回落，新工作区的默认座位当场落位', async () => {
  stub.docs = [makeReplayDoc('庭院逆光下的银发少女，高质量')]
  stub.lock = LOCK_SEAT
  stub.records = [makeRecord(), makeSecondRecord()]
  stub.agents = [
    seatRow(LOCK_SEAT, '锁值员'),
    seatRow(DEFAULT_SEAT, '工作区一默认员'),
    seatRow(WS2_SEAT, '工作区二默认员'),
  ]
  await signIn()
  writeWorkspaceDefaultSeat(WS_ID, DEFAULT_SEAT)
  writeWorkspaceDefaultSeat(WS2_ID, WS2_SEAT)
  writeLastWorkspace(USER_ID, WS_ID)
  mountView()
  const sessionRow = await waitFor(() => {
    const row = document.querySelector('.ws-session')
    expect(row, '水合没把带 user 消息的会话列出来，锁定态无从谈起').toBeTruthy()
    return row as HTMLElement
  })
  await userEvent.click(sessionRow)
  // 投影到货：锁值钉回座位（只读标签那支），并把「本视图动过座位」交上去——本例的起点
  await waitFor(() => expect(seatLabelText()).toContain('锁值员'))
  await userEvent.click(document.querySelector('.session-more') as HTMLElement)
  await screen.findByRole('menu')
  const item = Array.from(document.querySelectorAll('.ws-session-menu-item')).find((el) =>
    (el.textContent ?? '').includes('删除'),
  )
  expect(item, '会话菜单里没有删除项').toBeTruthy()
  await userEvent.click(item as HTMLElement)
  const copy = await waitFor(() => {
    const node = document.querySelector('.ws-delete-copy')
    expect(node, '无在途运行时确认框该弹').toBeTruthy()
    return node as Element
  })
  expect(copy.textContent).toContain('重放会话')
  await userEvent.click(screen.getByRole('button', { name: '删除' }))
  // 前置：会话真从列表里没了（否则隐藏规则不会触发，下面的落座断言无从谈起）
  await waitFor(() => expect(document.querySelectorAll('.ws-session')).toHaveLength(0))
  await waitFor(() => expect(readLastWorkspace(USER_ID), '删空默认区后没回落到另一枚工作区 = 回落腿根本没跑').toBe(WS2_ID))
  await waitFor(() =>
    expect(
      seatTriggerText(),
      '回落后的默认座位没落位 = 上一会话留下的「动过座位」标记闸住了水合补算',
    ).toContain('工作区二默认员'),
  )
})

/**
 * 1107 收口第二轮 G2（评审 F-2）：宿主侧没给 `WorkspaceView` 挂 key ⇒ 同机换账号不重挂视图，而
 * `resetWorkspaceState()` 把座位与形态都清零了却不清「本视图动过座位」那枚标记 ⇒ 新账号工作区配的默认座位
 * 补不回来（要点一次「新会话」才被纠正）。夹具用 `rerender` 换 `userId`：同一组件实例、
 * 同一枚 ref，正是 `storeSignature` 那条腿的真实形制。
 * 名单顺序同 X1 夹具的理由：行为修正批起 composer 会自行兜到名单首枚，故把手选员排在首枚，
 * 让「标记没复位 ⇒ 落首枚手选员」与「标记复位 ⇒ 补算成工作区默认员」读得出差别。
 * 口径说明：工作区默认座位按 `ws.<id>.defaultSeat` 存、不按账号分（本机偏好），故换账号后读到的仍是同一枚
 * 配置——本例钉的是标记复位，不是账号隔离。
 */
test('G2 回归：同机换账号（视图不重挂）后工作区默认座位重新落位', async () => {
  stub.agents = [seatRow(HAND_SEAT, '手选员'), seatRow(DEFAULT_SEAT, '工作区默认员')]
  await signIn()
  writeWorkspaceDefaultSeat(WS_ID, DEFAULT_SEAT)
  const { rerender } = mountView()
  await waitFor(() => expect(seatTriggerText()).toContain('工作区默认员'))
  // 真手选入口（不是投影锁值）置位，与 selectAgent 那两处手选同一条：本例只要求标记为真
  const seat = await screen.findByTestId('agent-seat')
  await userEvent.click(seat.querySelector('[role="combobox"]') as HTMLElement)
  const listbox = await screen.findByRole('listbox')
  const option = Array.from(listbox.querySelectorAll<HTMLElement>('[role="option"]')).find((el) =>
    (el.textContent ?? '').includes('手选员'),
  )
  expect(option, '座位下拉里没有手选项').toBeTruthy()
  await userEvent.click(option as HTMLElement)
  await waitFor(() => expect(seatTriggerText()).toContain('手选员'))
  // 换账号：authStore 与 userId prop 一起换，实例不动 ⇒ loadSessions 从头重载（座位被清零、工作区重新水合）
  authStore.set({ session: { user: { id: OTHER_USER, role: 'user' }, token: 't-2' } as never })
  writeLastWorkspace(OTHER_USER, WS_ID)
  rerender(viewElement({ userId: OTHER_USER }))
  await waitFor(() => expect(document.querySelectorAll('.ws-session')).toHaveLength(0))
  await waitFor(() =>
    expect(
      seatTriggerText(),
      '换账号后默认座位没落回来 = 上一账号留下的置位闸住了水合补算',
    ).toContain('工作区默认员'),
  )
})

/** 登录 + 目录里一枚可落座预设（角色设计）+ 可数且**故意慢半拍**的 `agents:run`：在途窗口得真实存在，否则测不到守卫 */
async function mountReadyToRun() {
  await signIn()
  stub.agents = [
    {
      presetId: AGENT_ID,
      name: '角色设计',
      version: '1',
      capabilities: ['image'],
      available: true,
      skillScope: [],
      toolWhitelist: [],
      // 1102：词面随描述符投影。行为修正批（2026-12-16）起它不再参与座位判定——算法与 C-09 闸门
      // 仍在位但渲染层已无消费者；保留词面只为让「敲命中句也不产生分派面」这句有真实的命中前提。
      routingKeywords: { object: ['角色', '定妆图'], context: ['五官'] },
    },
  ]
  let runCalls = 0
  stub.agentsRun = async () => {
    runCalls += 1
    await new Promise((resolve) => setTimeout(resolve, 60))
    return { ok: true, data: { agentRunId: 'ar-1', presetId: AGENT_ID, status: 'running', steps: [] } }
  }
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await userEvent.type(box, '给这位角色画一张定妆图，五官清冷')
  /**
   * 就绪代理改判：原先等 `composer-routing` 出现（= 关键词命中的可见证据），那枚提示条已随自动腿退场。
   * 换成「目录到货 ⇒ 座位落上名单首枚」——同样是等异步水合真完成，且这次等的是被守的那件事本身。
   */
  await waitFor(() => expect(seatTriggerText()).toContain('角色设计'))
  expect(document.querySelector('[data-testid="composer-routing"]')).toBeNull()
  expect(document.querySelector('.composer-seat-badge')).toBeNull()
  return { box, runCalls: () => runCalls }
}

/**
 * 1096 第 5 轮 V4-01：直调链就绪夹具——目录留空 ⇒ 座位判不出「走智能体」⇒ Enter 落 `handleSubmit` →
 * `beginPromptDraft`（`WorkspaceView.tsx` 里 `void beginPromptDraft(request, organizePrompt, chain)` 那一层）。
 * 第 4 轮验收量到的「同 tick 双气泡 + 双双落盘」
 * 正是这一支，`mountReadyToRun` 走的是智能体支、碰不到它。
 */
async function mountReadyToDraft(text = '把这段文案排成一张竖版海报，人物靠左') {
  await signIn()
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await userEvent.type(box, text)
  return box
}

test('N3-03 同 tick：一次 act 里连打两次 Enter 只落一条气泡、只发起一次运行', async () => {
  const { box, runCalls } = await mountReadyToRun()
  // 两次 keydown 塞进同一次 `act`，中间不给 React 任何 flush 机会——此刻 `agents:run` 还没回来、
  // 快照也没进 `agentRunStore`，`checkRunStart` 看不见在途运行，只有首个 await 之前置位的标记拦得住。
  act(() => {
    pressEnter(box)
    pressEnter(box)
  })
  await waitFor(() => expect(userBubbles()).toBe(1))
  expect(runCalls()).toBe(1)
})

/**
 * 1096 第 3 轮 N-6 + 第 5 轮 V4-02 改道：挂载态里「锁定 + 无归属」的合法入口是**直调链**（目录为空 ⇒
 * 座位落不到任何预设 ⇒ 本轮无归属）。此前这一态是走「自动分派 + 在途窗口」测到的，而那是 V4-02 的缺陷投影——
 * 在途期 `activeAgentId` 还没落，座位被读成锁定 + 空归属。修后在途窗口与运行完成同形，
 * 故本用例改由真直调入口进入该态。
 *
 * 行为修正批（用户 2026-12-16 拍板）翻正两条读数：① 空目录下的座位文案不再是「直接生成（不归属智能体）」
 * 那枚哨兵，而是 `composer.agentSeat.none`（暂无可落座的智能体）；② hero 行的工具位下拉整枚退场，
 * 锁定态的可写回下拉与按钮一起归零——「工具位在场」不再是判据。
 */
test('D-06 合并态（锁定 + 无归属）：直调链落气泡后座位转只读标签、hero 零可写回件、档位可写回', async () => {
  await signIn()
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await userEvent.type(box, '把这段文案排成一张竖版海报，人物靠左')
  // 锁前：座位是可访问下拉，可访问名按帧 9 收成「用途 · 当前值」两段（第三段来源徽章随自动腿退场）
  const seat = await screen.findByTestId('agent-seat')
  expect(seat.querySelector('[role="combobox"]')?.getAttribute('aria-label')).toMatch(/^智能体座位 · .+$/)
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('[data-testid="agent-seat-locked"], .agent-seat-locked')).toBeTruthy())
  expect(document.querySelectorAll('[data-testid="agent-seat"]')).toHaveLength(0)
  expect(document.querySelectorAll('[data-testid="agent-seat-locked"]')).toHaveLength(1)
  // 只读标签交出可见文本（AC-40：锁定态无可点控件）；标签支的 `aria-label` 实测读数为 `null`——
  // 它靠可见文本与 `title` 表意，本轮不把它抬成契约。
  expect(document.querySelector('.composer-seat-label')?.textContent).toBe('暂无可落座的智能体')
  expect(document.querySelectorAll('.composer-tool-slot')).toHaveLength(0)
  expect(heroComboboxes()).toBe(0)
  expect(document.querySelector('.composer-seat-badge')).toBeNull()
  await waitFor(() => expect(userBubbles()).toBe(1))
  expect(document.querySelectorAll('.agent-card')).toHaveLength(0)
  expect(draftCards()).toBe(1)
})

/**
 * 1096 第 3 轮 N-6 的另一半：挂载态里「锁定 + 已归属」要经真入口点手选归属才可达（自动分派只活在
 * `resolveAgentRouting` 的预测里、不写回 `activeAgentId`）。此前设计预览与台账那句「会话中锁定且已命中
 * = 0」只在 `composer-plan-toggle.test.tsx` 的组件级夹具（手选 props）里证过，挂载态没跑过一次——
 * 本用例把它在真 `WorkspaceView` 上补成实测读数（手选支走 `resolveAgentSeat` 的 manual 分支，
 * 「auto + presetId + locked」那一支的 `showToolSlot` 由 `tests/renderer/agentRouting.test.ts` 的
 * `锁定态不再读输入框` 用例钉住）。
 */
test('D-06 合并态（锁定 + 命中）：手选归属后开跑，hero 行零可写回下拉、零按钮', async () => {
  await mountReadyToRun()
  const seat = await screen.findByTestId('agent-seat')
  await userEvent.click(seat.querySelector('[role="combobox"]') as HTMLElement)
  const listbox = await screen.findByRole('listbox')
  const option = Array.from(listbox.querySelectorAll('[role="option"]')).find((el) =>
    (el.textContent ?? '').includes('角色设计'),
  )
  expect(option, '座位下拉里没有目录项').toBeTruthy()
  await userEvent.click(option as HTMLElement)
  await waitFor(() => expect(seat.textContent).toContain('角色设计'))
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  fireEvent.keyDown(box, { key: 'Enter', code: 'Enter' })
  await waitFor(() => expect(document.querySelector('[data-testid="agent-seat-locked"]')).toBeTruthy())
  expect(document.querySelector('.composer-seat-label')?.textContent).toBe('角色设计')
  // 帧 6 值域表：锁定 + 已命中 ⇒ `showToolSlot=false`，hero 行既无下拉也无按钮
  expect(heroComboboxes()).toBe(0)
  expect(document.querySelectorAll('.composer-tool-slot')).toHaveLength(0)
  expect(document.querySelector('.composer-hero')?.querySelectorAll('button, [role="combobox"]')).toHaveLength(0)
  await waitFor(() => expect(userBubbles()).toBe(1))
})

/**
 * 1096 第 3 轮 N3-02（P3）：本机绝对路径不得进 DOM（协议/审计/日志/快照同红线，DOM 属性可被采集）。
 * 夹具把 `workspaceEnv.path` 与工作区记录的 `path` 都喂成可辨认串，覆盖 hero 名、上下文芯片、
 * 编辑弹窗触发位——改前 hero 芯片的 `title` 会插值 `environment.path`，本判据即红。
 */
test('N3-02：挂载到位后整棵 DOM 里查不到本机绝对路径', async () => {
  await signIn()
  mountView()
  await screen.findByTestId('agent-seat')
  await waitFor(() => expect(document.body.innerHTML.includes('工作区一')).toBe(true))
  expect(document.body.innerHTML).not.toContain(ENV_PATH)
  expect(document.body.innerHTML).not.toContain(RECORD_PATH)
})

/**
 * 1133 R-01：导入章节改为文档附件卡，不再覆写框里草稿——菜单提示要说明不改输入框内容，
 * 导入后草稿原样保留、附件区出现文件卡，并有已附加播报。
 */
test('N3-05：草稿在场时导入章节——不覆盖草稿、挂上文件卡并播报', async () => {
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await userEvent.type(box, '还没发的草稿')
  await userEvent.click(document.querySelector('.composer-add') as HTMLElement)
  await screen.findByRole('menu')
  const row = Array.from(document.querySelectorAll('[role="menuitem"]')).find((el) =>
    (el.textContent ?? '').includes('导入章节'),
  )
  expect(row, '「+」菜单里没有导入章节项').toBeTruthy()
  expect(row.textContent).toContain('不改输入框内容')
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  const text = '第一章 暮色下的废弃工厂'
  const bytes = new TextEncoder().encode(text)
  const file = new File([text], 'chapter.txt', { type: 'text/plain' })
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer.slice(0), configurable: true })
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => {
    fireEvent.change(input)
  })
  await waitFor(() => expect(document.querySelector('[data-testid="attach-document-row"]')).toBeTruthy())
  expect(box.value).toBe('还没发的草稿')
  const documentRow = document.querySelector('[data-testid="attach-document-row"]')!
  expect(documentRow.textContent).toContain('DOCUMENT 1')
  expect(documentRow.textContent).toContain('chapter.txt')
  expect(toastStore.get().message).toContain('已附加文档 chapter.txt')
})

/**
 * 1096 第 5 轮 V4-01（P2）：门闸盖的是「气泡 append 本身」（`WorkspaceView.tsx` 的 `beginPromptDraft`
 * 里 `draftSubmitRef.current = session.id` 那枚裸 ref），
 * 不是只盖 run 启动。改前同 tick 连打两次 Enter：`canStartDraftGeneration` 只看 live run，而 live run
 * 要等同一支里的 `void queueSave(session.id)` 之后才存在，该支的 `await createReferences(referenceFiles)`
 * 又排在 `thread.push({ kind: 'user', … })` 之前
 * 就先让出 ⇒ 第二次提交整条走完，第二条气泡既进 DOM 也落盘（验收实测 msg-user=2 三次全中）。
 * 判据取两处不同源：气泡数（thread push）与确认卡数（`draftsRef` 按会话占槽）。
 */
test('V4-01 直调链同 tick：一次 act 里连打两次 Enter 只 append 一条气泡', async () => {
  const box = await mountReadyToDraft()
  act(() => {
    pressEnter(box)
    pressEnter(box)
  })
  await waitFor(() => expect(userBubbles()).toBe(1))
  expect(draftCards()).toBe(1)
  // 让出宏任务后再读一次：门闸若在 finally 里同步释放，第二次提交的 `await` 续体此刻会补上第二条气泡
  await nextTick()
  expect(userBubbles()).toBe(1)
  expect(draftCards()).toBe(1)
})

/**
 * V4-01 的反面判据（验收明确要求保留）：门闸只管同 tick，不得把「真实键距的下一条」一起堵掉。
 * 第二次提交落在新任务里（微任务释放已过），且带新文本 ⇒ 两条气泡、仍一枚确认卡（同会话槽位替换）。
 */
test('V4-01 反证：30ms 键距的第二次提交照常放行', async () => {
  const box = await mountReadyToDraft('第一句：把这段文案排成竖版海报')
  pressEnter(box)
  await waitFor(() => expect(userBubbles()).toBe(1))
  await nextTick(30)
  await userEvent.type(box, '第二句：换成三格分镜')
  pressEnter(box)
  await waitFor(() => expect(userBubbles()).toBe(2))
  expect(draftCards()).toBe(1)
})

/**
 * 1096 第 5 轮 V4-02（P2）：在途窗口的座位投影必须带上本轮归属。改前 `agentRunStarting` 已锁座而
 * `activeAgentId` 要等运行成功才落 ⇒ 挂载态读到「锁定 + 空归属」：形态位整块消失、顶上来冒充档位的
 * 是出图工具位（实测 2/2 复现，约 1 分钟后随投影自愈）。夹具的 `agents:run` 慢 60ms，窗口真实存在。
 * 1101a I-01：`composer-mode-badge` 已撤，多形态座位的形态位改为未锁定芯片 / 锁定只读标签。
 * 行为修正批（2026-12-16）：工具位下拉退场，「不冒充档位」这条从此由「hero 行没有工具位」直接守住。
 * 1114 D-01：形态轴整体退场，本条原本的「提交前芯片 > 0 / 锁定后芯片归零并出只读形态名 / 在途到完成
 * 形态读数一致」三段改成三处 `formSurface()` 恒为 0 的退场反证——锁态与在途原本是形态面唯一会出现的
 * 两个窗口，删掉组件里那两行渲染在这里仍能红。
 */
test('V4-02 在途窗口：座位读「锁定 + 命中」、无工具位可冒充档位、形态面零在场', async () => {
  const { box } = await mountReadyToRun()
  expect(formSurface(), '改前基线：提交前的形态面本应在场，1114 后须整体退场').toBe(0)
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('[data-testid="agent-seat-locked"]')).toBeTruthy())
  expect(document.querySelector('.composer-seat-label')?.textContent).toBe('角色设计')
  expect(document.querySelectorAll('.composer-tool-slot')).toHaveLength(0)
  expect(formSurface()).toBe(0)
  // 运行回来（投影从乐观值换成快照值）不该换座位：同一批断言再读一次，钉住「在途 ⇒ 完成」无跳变
  await waitFor(() => expect(document.querySelectorAll('.agent-card')).toHaveLength(1))
  expect(document.querySelector('.composer-seat-label')?.textContent).toBe('角色设计')
  expect(document.querySelectorAll('.composer-tool-slot')).toHaveLength(0)
  expect(formSurface()).toBe(0)
})

/**
 * V4-02 的失败半边：乐观投影只在真跑起来时才算数。`agents:run` 抛错 ⇒ 退回提交前的归属与来源，
 * 座位回到可写回下拉，不给会话留一枚没跑起来的假归属（1095 B1「记账移到运行成功之后」同一口径）。
 * 1114 D-01：原「形态位回到未提交形态」那半枚判据是 `formsBefore` 与退回后的芯片／只读标签计数相等——
 * 轴退场后两侧恒为 0，等式无从证伪，故改判为「退回后形态面仍不在场」。
 */
test('V4-02 运行失败：投影退回提交前的座位，形态面与工具位一律不在场', async () => {
  const { box } = await mountReadyToRun()
  const slotsBefore = document.querySelectorAll('.composer-tool-slot').length
  stub.agentsRun = async () => ({ ok: false, error: { code: 'execution_failed', message: '宿主拒绝启动' } })
  pressEnter(box)
  await waitFor(() => expect(toastStore.get().message).toContain('宿主拒绝启动'))
  expect(document.querySelectorAll('[data-testid="agent-seat-locked"]')).toHaveLength(0)
  expect(document.querySelectorAll('[data-testid="agent-seat"]')).toHaveLength(1)
  expect(formSurface()).toBe(0)
  expect(document.querySelectorAll('.composer-tool-slot')).toHaveLength(slotsBefore)
  expect(userBubbles()).toBe(0)
})

/**
 * 1096 第 5 轮 V4-03（P3）：工作区名显**记录名**，不再把 36 位账号 UUID 目录名当可见名。
 * 夹具同时注入「宿主回的目录名 = UUID 形」与「记录名正常」，且把记录设成非默认（默认那枚早被排除，
 * 测不到优先级）——改前优先级是目录名在前，本判据即红。
 * hero 行的工作区芯片已按界面调整去重删除，工作区名只在底部 `.composer-context` 出现一次。
 */
test('V4-03 工作区名标记：目录名是 36 位 UUID 时显工作区记录名', async () => {
  const UUID_DIR = '9f2c1e7a-4b6d-4c8e-9a11-7d3e5f6a8b0c'
  await signIn()
  stub.envName = UUID_DIR
  stub.recordIsDefault = false
  mountView()
  await screen.findByTestId('agent-seat')
  await waitFor(() => expect(document.querySelector('.composer-context')?.textContent).toContain('工作区一'))
  expect(document.querySelector('.composer-wrap')?.textContent).not.toContain(UUID_DIR)
})

/**
 * 1096 第 5 轮轻②（P3）：有排队运行时删除会话是静默 no-op——`queueDelete` 的链上异常只落 console.warn，
 * 界面照报「会话已删除」，刷新后记录又活过来。改法两处：排队运行（含 `queued` 快照）在**入口**就给原因、
 * 不白弹确认框；真删链路的失败改由调用方 toast。本用例钉前半：确认框不得弹出、必须有原因播报。
 */
test('轻②：排队中的智能体运行占住会话——删除入口即给原因，确认框不弹', async () => {
  await signIn()
  /**
   * 1129 A 批（时序脆弱修因，判据一字未弱）：
   * ① `agentRunStore` 是模块级单例，本文件的 `afterEach` 复位不到它（只有 `authService.onSessionChange`
   *    会整表清）。上一用例留在 `active`／`queue` 里的快照会让本次提交走 `runAgent` 的另一支
   *    （入队而非占槽），删除入口读到的在途集合就可能不属于本会话——红与绿随前序用例的收尾时机漂移。
   */
  agentRunStore.set({ active: null, history: [], queue: [] })
  stub.agents = [
    {
      presetId: AGENT_ID,
      name: '角色设计',
      version: '1',
      capabilities: ['image'],
      available: true,
      skillScope: [],
      toolWhitelist: [],
      // 词面自行为修正批起不再参与座位判定，留着只为让夹具句仍是「真会命中」的那句
      routingKeywords: { object: ['角色', '定妆图'], context: ['五官'] },
    },
  ]
  stub.agentsRun = async () => ({
    ok: true,
    data: { agentRunId: 'ar-queued', presetId: AGENT_ID, status: 'queued', queuePosition: 2, steps: [] },
  })
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await userEvent.type(box, '给这位角色画一张定妆图，五官清冷')
  // 就绪代理改判（行为修正批）：等座位落到名单首枚，不再等已退场的路由提示条
  await waitFor(() => expect(seatTriggerText()).toContain('角色设计'))
  pressEnter(box)
  await waitFor(() => expect(document.querySelectorAll('.agent-card')).toHaveLength(1))
  await userEvent.click(document.querySelector('.session-more') as HTMLElement)
  await screen.findByRole('menu')
  /**
   * ② `agents.queue.enqueued` 与 `workspace.toasts.deleteRunningBlocked` 共用同一条 `showToast` 槽
   *    （`notify.ts` 的 `toastStore` 是模块级单例，隐藏定时器只翻 `visible`、把最后一条文案留在 `message`
   *    上，`afterEach` 的清槽又发生在用例之间）⇒ 触发删除前先把槽清成空串：判据只能由删除这一跳自己写满，
   *    读到残留不再可能被当成通过。实测本跳的播报与点击同 tick（点完立即读数即「当前会话仍在运行，结束后才能删除」，
   *    且 `.ws-delete-copy` 为 null），所以旧红项 `expected '已加入队列（第 2 位）' to contain '仍在运行'`
   *    只能是「处理器压根没被触发」或「在途集合不属于本会话」，而不是删除跳慢了。
   * ③ 菜单走 portal 渲染，一次重渲染会把按钮整批换新：`querySelectorAll` 抓到的那枚可能在下一次
   *    await 之前脱离文档，`userEvent.click` 打在孤立项上静默 no-op（负载相关的那一响即此）。
   *    ⇒ 在册（`isConnected`）才点，并给两跳显式超时，不再让默认 1000 ms 当判官。
   */
  toastStore.set({ visible: false, message: '' })
  const item = await waitFor(() => {
    const live = Array.from(document.querySelectorAll('.ws-session-menu-item')).find(
      (el) => (el.textContent ?? '').includes('删除') && el.isConnected,
    )
    expect(live, '会话菜单里没有在册的删除项').toBeTruthy()
    return live as HTMLElement
  }, { timeout: 4000 })
  await userEvent.click(item)
  await waitFor(() => expect(toastStore.get().message).toContain('仍在运行'), { timeout: 4000 })
  expect(document.querySelector('.ws-delete-copy'), '静默 no-op 的源头：确认框不该白弹一次').toBeNull()
})

/**
 * 1096 第 5 轮轻② 的后半边：无在途运行、真去删而本机存储失败时不得谎报「会话已删除」。
 * 旧写法 `queueDelete` 把链上异常只交给 `warnStorageFailure`（一次挂载只播一次）后吞掉，调用方无从得知
 * ⇒ 界面报「会话已删除」、刷新后记录又活过来（验收量到的静默 no-op）。改后 `queueDelete` 把真实结果
 * 交给调用方，`onConfirm` 兜住 rejection 并播报真因，确认框停在原地不假装成功。
 */
test('轻②：本机写盘失败——播报真因、不谎报已删除、确认框与记录都留在原地', async () => {
  const box = await mountReadyToDraft()
  pressEnter(box)
  await waitFor(() => expect(userBubbles()).toBe(1))
  stub.removeThrows = true
  expect(document.querySelectorAll('.session-more')).toHaveLength(1)
  await userEvent.click(document.querySelector('.session-more') as HTMLElement)
  await screen.findByRole('menu')
  const item = Array.from(document.querySelectorAll('.ws-session-menu-item')).find((el) =>
    (el.textContent ?? '').includes('删除'),
  )
  await userEvent.click(item as HTMLElement)
  const copy = await waitFor(() => {
    const node = document.querySelector('.ws-delete-copy')
    expect(node, '无在途运行时确认框该弹').toBeTruthy()
    return node as Element
  })
  expect(copy.textContent).toContain('把这段文案排成一张竖版海报')
  await userEvent.click(screen.getByRole('button', { name: '删除' }))
  await waitFor(() => expect(toastStore.get().message).toContain('本机写盘失败'))
  expect(toastStore.get().message).not.toContain('会话已删除')
  expect(document.querySelector('.ws-delete-copy'), '没删成就不该把确认框收掉').toBeTruthy()
  expect(document.querySelectorAll('.session-more')).toHaveLength(1)
})

/**
 * 2026-12-13 评审 B1（阻塞项）：`summary` 从宿主回包进确认卡**只有一处生产接线**——
 * `organizeIntoDraft` 里那行 `...(result.data.summary ? { summary: result.data.summary } : {})`。
 * `draft-summary-card-dom.test.tsx` 是 `store.succeed` 直接喂进卡片的，绕过这处组装，摘掉那行也全绿。
 * 本用例从真入口点回车，走完整 `WorkspaceView` 路径把三块内容都钉回同一枚回包，是这条接线的装配锁。
 */
test('B1 装配锁：宿主回包里的 summary 经 organizeIntoDraft 组装，落到确认卡的总结块', async () => {
  const box = await mountReadyToDraft()
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  // 三块文本都取宿主载荷（不是把字面量抄两处自证）：正向 / 反向 / 总结同源于同一枚回包
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe(ORGANIZED_PAYLOAD.prompt)
  expect(card.querySelector('[data-draft-negative]')?.textContent).toBe(ORGANIZED_PAYLOAD.negative)
  const summary = card.querySelector('[data-draft-summary]')
  expect(summary, '总结块缺失：WorkspaceView 的 summary 透传接线被摘掉').toBeTruthy()
  expect(summary?.textContent).toBe(ORGANIZED_PAYLOAD.summary)
  // 用户口径的顺序：正向 → 反向 → 总结，且总结复用既有 draft-body 视觉
  const labels = [...card.querySelectorAll('.draft-body')].map((body) => body.querySelector('.draft-label')?.textContent)
  expect(labels).toEqual(['正向提示词', '反向提示词', '总结'])
})

/**
 * 2026-12-13 评审 S2 + 本轮 D.2 改判（原/新对比见回报 ③）：
 * 原用例断「落 `.msg-draft.is-failed`、失败态两条出路照常可达」；本轮用户口径把「任何整理失败」
 * 都改成自动降级成规则卡，于是**失败态**不再是畸形载荷的落点。判据跟着换成「不落 is-failed、
 * 不永停 is-organizing、卡片成型且成因写进总结」——原用例真正要防的症状（永停「整理中」）一字未退。
 */
test('S2 畸形整理载荷：ok:true 但缺 model ⇒ 降级成规则卡，不永停「整理中」', async () => {
  const SOURCE = '把这段文案排成一张竖版海报，人物靠左'
  const box = await mountReadyToDraft(SOURCE)
  stub.organize = () => ({ ok: true, data: { prompt: ORGANIZED_PAYLOAD.prompt, negative: ORGANIZED_PAYLOAD.negative } })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(document.querySelector('.msg-draft.is-organizing'), '还停在整理中 = 卡死路径').toBeNull()
  expect(document.querySelector('.msg-draft.is-failed'), '畸形载荷不该再落死胡同失败卡').toBeNull()
  // 载荷缺 model ⇒ 整枚回包不可信：正向取的是原文规则组合，不是回包里的 prompt
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toContain(SOURCE)
  expect(card.querySelector('[data-draft-prompt]')?.textContent).not.toBe(ORGANIZED_PAYLOAD.prompt)
  expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
  expect(card.querySelector('[data-draft-summary]')?.textContent).toContain('模型整理未成功')
  expect(usageProbe.calls, '未走模型的轮次不得计 AI 用量').toHaveLength(0)
  const actions = [...card.querySelectorAll('.result-actions button')].map((button) => button.textContent)
  expect(actions).toContain('重试整理')
  // 1101a I-04/I-05：旧判据断言 ready 卡带「直接生成（原始提示词）」（onDirect）；该出路已撤除，
  // 改为紧邻「开始生成」的「引用」入口（回填输入框并布防直通）。
  expect(actions).not.toContain('直接生成（原始提示词）')
  expect(actions).toContain('引用')
  expect(actions).toContain('开始生成')
})

/**
 * 2026-12-13 D.1（用户口径「即便关闭 LLM 也要给模拟回答」）：提交面关闭整理不再「原文直发」，
 * 改落一张规则整理确认卡。判据走真入口点（输入框 + Enter）与真 `WorkspaceView`——
 * `draft-summary-card-dom.test.tsx` 那种 `store.succeed` 直喂绕过了 `beginPromptDraft` 的分支选择，
 * 把 `else seedDraftByRule(draft)` 改回 `seedDraftFromSource` 它也照绿（上一棒已抵过这个绕过）。
 */
test('D.1 关闭整理：零模型调用落规则卡——正向含原文、反向含缺陷词、总结明写未走模型', async () => {
  const SOURCE = '我需要生成一个性感身材的古风女性角色'
  writePromptOrganizeEnabled(false)
  const box = await mountReadyToDraft(SOURCE)
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  // 不打宿主整理面（不是「打了但内容像规则」），也不计用量
  expect(stub.organizeCalls).toBe(0)
  expect(usageProbe.calls).toHaveLength(0)
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toContain(SOURCE)
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toContain('高质量')
  expect(card.querySelector('[data-draft-negative]')?.textContent).toContain('多余肢体')
  expect(card.querySelector('[data-draft-summary]')?.textContent).toBe(
    '未走模型：正向按原文追加通用画质与结构词，反向追加通用缺陷词',
  )
  // 标识占模型行的位：规则卡没有模型可报，不得再显「模型 X」
  expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
  expect(card.querySelector('.draft-model[title]'), '规则卡显出了模型行 = origin 没落到 rule').toBeNull()
  // 规不得假装理解：意图七字段留空即整块隐藏
  expect(card.querySelector('.draft-intent')).toBeNull()
  const actions = [...card.querySelectorAll('.result-actions button')].map((button) => button.textContent)
  expect(actions).toContain('开始生成')
  expect(actions).toContain('复制正向')
  expect(actions, '用户主动关闭整理不该给「重试整理」入口').not.toContain('重试整理')
  // 1101a I-05 改判（新旧对照）：旧断言要求关闭态规则卡保留「直接生成（原始提示词）」出路；
  // 该出路随 `onDirect` 撤除，改由「引用」回填输入框并布防直通（可手改后再发送）。
  expect(actions, '关闭态规则卡仍留「按原文直通」的引用入口').toContain('引用')
  expect(actions, '「直接生成（原始提示词）」已撤除').not.toContain('直接生成（原始提示词）')
})

/**
 * 2026-12-13 D.2：整理失败自动降级。取 `not_configured` 这一枚验「降级把出路留在原地」——
 * 既给成型卡（可确认、可复制），又保住「去哪里配置」的指引与「再试一次」的入口。
 */
test('D.2 not_configured：不落死胡同失败卡，降级成 ready 规则卡且重试入口在场', async () => {
  const SOURCE = '庭院逆光下的银发少女，汉服'
  const box = await mountReadyToDraft(SOURCE)
  stub.organize = () => ({ ok: false, error: { code: 'not_configured', message: '尚未配置文本模型' } })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(document.querySelector('.msg-draft.is-failed'), '失败卡 = 把用户关在死胡同').toBeNull()
  expect(document.querySelector('.gen-error'), '降级卡不再是一枚错误块').toBeNull()
  expect(stub.organizeCalls).toBe(1)
  expect(usageProbe.calls, '模型没跑成就不该计用量').toHaveLength(0)
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toContain(SOURCE)
  expect(card.querySelector('[data-draft-summary]')?.textContent).toContain('模型整理未成功（尚未配置文本模型）')
  expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
  expect(card.querySelector('.draft-note')?.textContent).toContain('请在「模型」设置中完成配置后重试整理')
  const actions = [...card.querySelectorAll('.result-actions button')].map((button) => button.textContent)
  expect(actions).toContain('重试整理')
  // 1101a I-05 改判（新旧对照）：旧断言要求降级卡保留「直接生成（原始提示词）」；该出路已随
  // `onDirect` 撤除，改由「引用」入口承接（引用回填输入框并布防直通）。
  expect(actions, '「直接生成（原始提示词）」已撤除').not.toContain('直接生成（原始提示词）')
  expect(actions).toContain('引用')
  expect(actions).toContain('开始生成')
})

/** 2026-12-13 D.3：`aborted` 的语义是「这轮被取消」——不落卡，也不造一张规则卡冒充本轮内容 */
test('D.3 aborted：不落确认卡，走既有取消路径', async () => {
  const box = await mountReadyToDraft('把这张图的水印去掉，保留人物')
  stub.organize = () => ({ ok: false, error: { code: 'aborted', message: '渲染进程已销毁' } })
  pressEnter(box)
  await waitFor(() => expect(userBubbles()).toBe(1))
  await nextTick()
  expect(draftCards(), '取消的一轮不该留下卡片').toBe(0)
  expect(document.querySelector('.msg-draft.is-ready')).toBeNull()
  expect(document.querySelector('.msg-draft.is-failed')).toBeNull()
})

/**
 * 2026-12-13 D.5 的反向半边：真走过模型的轮次照旧记一次用量、且**不**显规则标识。
 * 降级改动若把记账整段挪走（或把 `origin: 'llm'` 漏掉），本用例即红。
 */
test('D.5 模型整理成功：记一次用量、无规则标识、总结取回包', async () => {
  const box = await mountReadyToDraft()
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(stub.organizeCalls).toBe(1)
  expect(usageProbe.calls).toHaveLength(1)
  expect(card.querySelector('[data-draft-rule]')).toBeNull()
  // 2026-12-14 项 1：真走过模型的一轮不得沾警示档（生效集合＝`downgraded`，与徽章同判据）
  expect(card.classList.contains('is-degraded'), '成功轮上了 is-degraded = 集合越界').toBe(false)
  expect(card.querySelector('.draft-model[title]')?.textContent).toContain(ORGANIZED_PAYLOAD.model)
  expect(card.querySelector('[data-draft-summary]')?.textContent).toBe(ORGANIZED_PAYLOAD.summary)
  const actions = [...card.querySelectorAll('.result-actions button')].map((button) => button.textContent)
  expect(actions, '本轮模型整理成功，没有「重试」的因').not.toContain('重试整理')
  // 1101a I-05 改判：`直接生成（原始提示词）` 已随 `onDirect` 撤除；ready 卡通用入口为 开始生成/引用。
  expect(actions, '「直接生成（原始提示词）」已撤除').not.toContain('直接生成（原始提示词）')
  expect(actions).toContain('引用')
})

/**
 * 2026-12-14 必修 2：`organizeIntoDraft` 的形制校验此前只校 `prompt` / `model` 两枚必填串，而
 * `negative` / `summary` / `intent` 会被下游 `?.trim()`——truthy 非串在 try 之外抛 TypeError，
 * `beginPromptDraft` 里又是 `void organizeIntoDraft(draft)`，没人接这个 rejection。
 * 撤掉校验后的**实测**症状：抛点落在 `succeed()` 体内，`status` / `prompt` 已写、`origin` 未落，
 * 于是渲染出一张没有成因标识也没有用量记账的半成品 ready 卡（时序稍偏则停在「整理中」）——
 * 三条判据（无 is-organizing + 规则标识在场 + `is-degraded` 钩子位在场）合起来才把这几种失真都钉住。
 * 本组现钉 `summary` / `negative` / `prompt` 三支：`intent` 支自 2026-12-14 项 2 起不再拒整包，
 * 改走逐键投影（判定按短路顺序排布，`negative` 命中即返回，所以每支都要单独喂合法前半）。
 */
async function expectDowngradedNotStuck(data: Record<string, unknown>) {
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({ ok: true, data })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(document.querySelector('.msg-draft.is-organizing'), '还停在整理中 = 卡死路径').toBeNull()
  expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
  // 2026-12-14 项 1：警示档与徽章同批在场（`.is-failed` 已无生产入路，头部是这一轮唯一的视觉成因）；
  // `is-ready` 必须仍在装配里——钩子位是**加**出来的，不是把 status 档换掉。
  expect(card.classList.contains('is-degraded'), '降级卡没上 is-degraded 钩子位').toBe(true)
  expect(card.classList.contains('is-ready'), '钩子位替换掉了 status 档 = 下游样式与用例全断').toBe(true)
  // 整枚回包按不可信处置：正向取规则组合（原文 + 通用词），不是回包里那枚
  expect(card.querySelector('[data-draft-prompt]')?.textContent).not.toBe(ORGANIZED_PAYLOAD.prompt)
  expect(usageProbe.calls, '被判畸形的回包不得计 AI 用量').toHaveLength(0)
  return card
}

test('S2b 回包 summary 非串：走降级卡，不永停「整理中」', async () => {
  const card = await expectDowngradedNotStuck({ ...ORGANIZED_PAYLOAD, summary: 123 })
  // 必修 6：`invalid_response` 的原因句有独立词条，不再复用 `failedDefault` 自我复述
  expect(card.querySelector('[data-draft-summary]')?.textContent).toContain(
    '模型整理未成功（模型返回的整理结果格式不正确）',
  )
})

test('S2c 回包 negative 非串：走降级卡，不永停「整理中」', async () => {
  await expectDowngradedNotStuck({ ...ORGANIZED_PAYLOAD, negative: 456 })
})

// S2d（原断言：`intent` 字段值非串 ⇒ 整枚回包按 `invalid_response` 走降级卡）在 2026-12-14 项 2 改判为
// 「剥字段不拒包」，用例搬到文末「项 2 intent 单枚非串…」——原断言原文、改因与新断言都在那条的 docblock 里。

/**
 * 2026-12-14 任务 1：`prompt` 的空白串同样是畸形回包。正向块（`WorkspacePromptDraftCard` 的
 * `[data-draft-prompt]`）对 `draft.prompt` 没有 `trim()` 守卫，放行会得到一张**空正向 ready 卡**：
 * 「开始生成」被 `runStartBlocker` 的 `!request.prompt.trim()` 拦住且卡不消失，空正向卡无法直接出图 ⇒ 只剩取消。
 * 撤掉 `!data.prompt.trim()` 后本用例即红
 * （实测红形：`expected undefined to be '规则整理（未走模型）'`——回包被放行成 `origin:'llm'` 的 ready 卡，
 * 规则标识缺席，正向块渲染出来的就是那三个空格）。
 */
test('S2e 回包 prompt 全空白：走降级卡给规则正向，不留空正向卡', async () => {
  const card = await expectDowngradedNotStuck({ ...ORGANIZED_PAYLOAD, prompt: '   ' })
  const rendered = card.querySelector('[data-draft-prompt]')?.textContent ?? ''
  expect(rendered.trim(), '空白正向落卡 = 开始生成被拦死，只剩取消').not.toBe('')
})

/**
 * 2026-12-14 任务 1 的反向半边：`model` 的空串**照旧放行**，不能并进 `prompt` 的判空——
 * `recordAiUsage` 按 `model.trim() || 现值 || null` 吞（`contextUsage.ts:86`），且规则路径本身
 * 就交 `model: ''`。空 model 只让那枚模型徽标缺席（`draft.model` falsy 分支），不成型失真。
 * 把两枚合成一条 `|| !data.model.trim()` 会让本用例红在 `[data-draft-rule]` 与用量两处。
 */
test('S2f 回包 model 空串：仍按成功成卡，不被判成降级', async () => {
  const box = await mountReadyToDraft('海边黄昏下的少年，侧光')
  stub.organize = () => ({ ok: true, data: { ...ORGANIZED_PAYLOAD, model: '' } })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(document.querySelector('.msg-draft.is-organizing'), '还停在整理中 = 卡死路径').toBeNull()
  expect(card.querySelector('[data-draft-rule]'), '空 model 不该把成功回包判成规则兑底').toBeNull()
  expect(card.querySelector('.draft-model[title]'), '没有模型可报时徽标缺席，不是新造视觉').toBeNull()
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe(ORGANIZED_PAYLOAD.prompt)
  expect(card.querySelector('[data-draft-summary]')?.textContent).toBe(ORGANIZED_PAYLOAD.summary)
  expect(usageProbe.calls, '空 model 也是走过模型的一轮，用量照记').toHaveLength(1)
})

/**
 * 2026-12-14 必修 5：重放链「逐字复刻上一轮实际提交的那份提示词」此前只有 `functionBody` 源码文本锁
 * （`composer-dispatch` 与 `free-mode-gate` 里那两条 `beginReplayDraft` 正向锁；行号会随注释漂移，故只点名不写数），改文本即绕过。本用例从真入口点走到卡：
 * 水合一枚已落库的生成消息（`doc.request` 填 `requestsRef`）⇒ 点「重新生成」⇒ 重放卡。
 * 夹具的正向串里 `高质量` 恰好出现一次——重放若被接到 `seedDraftByRule` 上，通用词会再追加一枚变成两次；
 * 总结块 / 规则标识 / 模型行三处缺席同向钉住「重放既不认领本轮整理、也不认领本轮规则兑底」。
 */
test('重放卡 DOM 锁：复刻上一轮提交内容，通用词不重复追加、无总结块、无规则标识、不计用量', async () => {
  const SUBMITTED = '庭院逆光下的银发少女，高质量，汉服'
  stub.docs = [makeReplayDoc(SUBMITTED)]
  stub.organize = () => ({ ok: true, data: ORGANIZED_PAYLOAD })
  await signIn()
  mountView()
  const sessionRow = await waitFor(() => {
    const row = document.querySelector('.ws-session')
    expect(row, '水合没把带生成消息的会话列出来').toBeTruthy()
    return row as HTMLElement
  })
  await userEvent.click(sessionRow)
  const regen = await screen.findByLabelText('按相同参数再生成')
  await userEvent.click(regen)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  const prompt = card.querySelector('[data-draft-prompt]')?.textContent ?? ''
  expect(prompt).toBe(SUBMITTED)
  expect(prompt.split(/[，,]/).filter((term) => term.trim() === '高质量')).toHaveLength(1)
  expect(card.querySelector('[data-draft-summary]'), '重放卡不该有总结块').toBeNull()
  expect(card.querySelector('[data-draft-rule]'), '重放卡认领了规则整理 = 接到了兑底支路').toBeNull()
  expect(card.querySelector('.draft-model[title]'), '重放卡没有模型可报').toBeNull()
  expect(stub.organizeCalls, '重放不得打宿主整理面').toBe(0)
  expect(usageProbe.calls, '重放落卡本身不计 AI 用量').toHaveLength(0)
})

/**
 * 2026-12-14 项 2（**原/新对比**，本组六条用例的共同改因）：
 * 原用例 = `test('S2d 回包 intent 字段值非串：走降级卡，不永停「整理中」', …)`，体只有一行
 *   `await expectDowngradedNotStuck({ ...ORGANIZED_PAYLOAD, intent: { subject: 789 } })`
 * 改因 = `intent` 的异形只影响**展示块**：宿主 `host/src/main/prompt-organize.ts` 的 `projectIntentValue`
 *   明写接受字符串数组并同序 join、`projectPromptIntent` 逐键投影后不合即缺省，渲染层此前却把整枚回包
 *   判成 `invalid_response` 降级——用户已经拿到的正向 / 反向 / 总结被一起换成规则组合，既比宿主严，
 *   也把「这一枚显示不出来」当成了「整轮整理失败」。现改为**剥字段不拒包**。
 * 锁位口径（2026-12-14 必修 S3 更正，旧文案写的是「四条用例各钉一支投影分支」，不实）：本组六条钉的都是
 *   **终态**（卡上有没有分析块、剩几行、用量记成什么），只有两支有独立分支红证——把数组 join 落空只红
 *   「字符串数组」那条、把 `projectOrganizeUsage` 改成永不缺省只红「整枚缺省走估算」那条。另两枚守卫
 *   （`Array.isArray(value)` 与 `Object.keys(intent).length ? intent : undefined`）与逐键丢弃**同解**：
 *   可观测面只有确认卡，而卡片自带 `intentEntries.length` 守卫（`WorkspacePromptDraftCard.tsx:56-59`），
 *   `undefined` 与 `{}` 不可区分，实测删掉守卫仍全绿。守卫按宿主 `host/src/main/prompt-organize.ts:85-93`
 *   的逐字形制**保留**（对齐比锁位值钱），但它不由本组用例背书。
 */
test('项 2 intent 单枚非串：丢那一枚键、其余照常上卡，回包按成功处理', async () => {
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({
    ok: true,
    data: { ...ORGANIZED_PAYLOAD, intent: { subject: 789, style: '胶片颗粒' } },
  })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(card.querySelector('[data-draft-rule]'), '单枚 intent 异形不该把整轮回包降级').toBeNull()
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe(ORGANIZED_PAYLOAD.prompt)
  expect(card.querySelector('[data-draft-summary]')?.textContent).toBe(ORGANIZED_PAYLOAD.summary)
  const rows = [...card.querySelectorAll('.draft-intent-row')]
  expect(rows, '不合形制的那枚键没被丢掉').toHaveLength(1)
  expect(rows[0].querySelector('dd')?.textContent).toBe('胶片颗粒')
  expect(usageProbe.calls, '成功轮次仍计一次用量').toHaveLength(1)
})

test('项 2 intent 是字符串数组：按宿主口径同序 join 成一枚串后上卡', async () => {
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({
    ok: true,
    data: { ...ORGANIZED_PAYLOAD, intent: { subject: ['银发少女', '红围巾'], style: ['胶片颗粒', 42] } },
  })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  const values = [...card.querySelectorAll('.draft-intent-row dd')].map((dd) => dd.textContent)
  expect(values, '数组没被同序 join').toContain('银发少女，红围巾')
  expect(values, '数组里的非串元素没被滤掉').toContain('胶片颗粒')
  expect(card.querySelector('[data-draft-rule]'), '数组 intent 是宿主合法形制，不该降级').toBeNull()
})

test('项 2 intent 每一枚都不合：分析块整体缺席，正向/反向/总结照常上卡', async () => {
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({
    ok: true,
    data: { ...ORGANIZED_PAYLOAD, intent: { subject: 789, style: {}, composition: [] } },
  })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(card.querySelector('.draft-intent'), '全部不合形制仍渲染了分析块').toBeNull()
  expect(card.querySelector('[data-draft-rule]'), '展示面缺位不等于整理失败').toBeNull()
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe(ORGANIZED_PAYLOAD.prompt)
})

test('项 2 intent 整个不是对象（数组形制）：同宿主剥掉，回包仍按成功', async () => {
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({ ok: true, data: { ...ORGANIZED_PAYLOAD, intent: ['银发少女'] } })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(card.querySelector('.draft-intent'), '非对象 intent 没被剥掉').toBeNull()
  expect(card.querySelector('[data-draft-rule]'), '非对象 intent 曾触发整包拒收（本轮改判）').toBeNull()
  expect(card.querySelector('[data-draft-prompt]')?.textContent).toBe(ORGANIZED_PAYLOAD.prompt)
})

test('项 2 usage 含非数值键：坏键不进记账、好键照常，读数不被 NaN 污染', async () => {
  clearAllUsage()
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({
    ok: true,
    data: { ...ORGANIZED_PAYLOAD, usage: { promptTokens: 'abc', completionTokens: 12 } },
  })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(card.querySelector('[data-draft-rule]'), '坏 usage 枚不该把回包判成降级').toBeNull()
  expect(usageProbe.usage[0], '非数值枚没被剥掉').toEqual({ completionTokens: 12 })
  const read = sessionContextUsage(usageProbe.calls[0], null)
  expect(read.usedTokens, '供应商数值枚被坏键带成 NaN 或非零估算 = 剥字段没生效').toBe(12)
  expect(Number.isFinite(read.usedTokens), 'NaN 一旦写进 sessionUsage 就永久污染该会话').toBe(true)
})

test('项 2 usage 每一枚都非数值：整枚缺省走消费方估算（协议里等价于未返回）', async () => {
  clearAllUsage()
  const box = await mountReadyToDraft('雪地里围红围巾的少年，逆光')
  stub.organize = () => ({
    ok: true,
    data: { ...ORGANIZED_PAYLOAD, usage: { promptTokens: 'abc', completionTokens: null } },
  })
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(card.querySelector('[data-draft-rule]'), '坏 usage 不该把回包判成降级').toBeNull()
  expect(usageProbe.usage[0], '整枚不合形制仍被送进记账').toBeUndefined()
  expect(usageProbe.calls, '走过模型的一轮仍要记一次用量').toHaveLength(1)
  const read = sessionContextUsage(usageProbe.calls[0], null)
  expect(Number.isFinite(read.usedTokens), 'NaN 污染').toBe(true)
  expect(read.usedTokens, '缺 usage 时消费方必须估算，不是记零').toBeGreaterThan(0)
  expect(read.estimated).toBe(true)
})

/**
 * 2026-12-14 项 1 的反向半边：`ruleCause === 'off'` 是**用户主动关闭**，不是故障，不得上警示色。
 * 把生效集合从 `downgraded` 换成 `ruleSeeded`（即含 `off`）本用例即红；正向半边由 `expectDowngradedNotStuck`
 * 那两条类名断言（S2b / S2c / S2e / D.2 共用）与 D.5 的成功态断言钉住。
 */
test('项 1 反向：用户主动关闭整理（off）的规则卡不上 is-degraded 警示档', async () => {
  writePromptOrganizeEnabled(false)
  const box = await mountReadyToDraft('庭院逆光下的银发少女，汉服')
  pressEnter(box)
  await waitFor(() => expect(document.querySelector('.msg-draft.is-ready')).toBeTruthy())
  const card = document.querySelector('.msg-draft') as Element
  expect(card.classList.contains('is-ready'), '关闭态仍走规则兑底，status 档该是 ready').toBe(true)
  expect(card.querySelector('[data-draft-rule]')?.textContent).toBe('规则整理（未走模型）')
  expect(card.classList.contains('is-degraded'), '用户自己关的整理被染成故障色').toBe(false)
})

/**
 * 2026-12-14 项 1 的**产物层**判据（尾巴 1 改判 + 本轮 M1/M2/S2 补锁）。jsdom 不保证加载外部样式表，
 * 类名在位不等于规则真的落盘，所以读 `npm run build -w @soforge/desktop` 的 `out/renderer/assets/*.css`。
 * 旧判据是「产物 mtime 新于 `workspace.css` 才读」——那等于把锁交给构建顺序：日常门禁不跑 build，任何人
 * 碰一次样式源（包括把规则名改错）这条就静默 skip 成绿。现在改成**源 ↔ 产物配对**，三态分开：
 * ① `样式源锁`（完全不读产物，任何态都在场）：源里必须有 `.is-degraded` 的两条头部规则，且
 *    · 每条规则体都取 `var(--ws-warning)`、不含十六进制实色（S2：改硬编码且不重建时旧锁全绿），
 *    · `.forge-id span` 那枚带**不依赖色相**的形状通道（M2：默认回落皮肤 ironcore 把 `--cyan` 定成
 *      `#f0a030`、`--color-status-warning` 覆写成 `#f39c12`，实测 Δh 1.8°，只有色相就等于没做），
 *    · `--ws-warning` 转引 `--color-status-warning`（不得新造实色），
 *    · `READY_ID_RULE` 的偏移必须小于 `DEGRADED_ID_RULE`（M1：源码注释自陈「换序即被 cyan 盖掉」这条
 *      不变量此前无人校，评审只改源不改产物 ⇒ rc=0 假绿已复现；产物面的次序在 ③ 里校）；
 * ② `未构建读数`（只在 `out/` 里根本没有 `.css` 时在场）：把「规则断没跑」写进用例名，并按必修 S1 在体
 *    首行 `console.info` 一行——默认 dot 报告不打用例名（两种 reporter 的实测见回报），日志尾才是它
 *    稳定的可见面；
 * ③ `构建 CSS 配对`（产物在场就跑，不再看 mtime）：从源抽出的每条规则必须在产物文本里逐字命中（空白
 *    归一），另验 `--ws-warning` 解到 `theme.css` 的 `:root` 默认档 `#f59e0b`（运行时由
 *    `runtime/services/theme.ts` 按当前主题行内覆写）、装配位 `.is-ready` 与本轮明令不删的 `.is-failed`
 *    仍在场、且产物里 `DEGRADED_ID_RULE` 排在 `READY_ID_RULE` 之后（同特异性，换序就被 cyan 盖掉）。
 * 套件里不跑构建（不把 build 塞成单测前置）。路径按 `fileURLToPath(import.meta.url)` 现算：写成
 * `new URL('../../out/…', import.meta.url)` 会被 Vite 静态改写成 dev-server 的 http URL，Windows 上
 * `fileURLToPath` 当场抛 `ERR_INVALID_URL_SCHEME`。
 */
const HERE = dirname(fileURLToPath(import.meta.url))
const DESKTOP = resolve(HERE, '../..')
const BUILD_ASSETS = join(DESKTOP, 'out/renderer/assets')
const WORKSPACE_CSS = join(DESKTOP, '../../packages/harness-ui/src/styles/workspace.css')
/** 两枚同特异性的 label 规则：产物与源码都必须保持 ready 在前、degraded 在后（后者靠换序胜出） */
const READY_ID_RULE = '.ws-page .msg-draft.is-ready .forge-id span'
const DEGRADED_ID_RULE = '.ws-page .msg-draft.is-degraded .forge-id span'
/** 构建器保留换行与缩进，仍先按空白归一再配对：重排缩进不该红，改选择器 / 改色值 / 产物落后必须红 */
const squash = (text: string) => text.replace(/\s+/g, ' ')
const workspaceCss = readFileSync(WORKSPACE_CSS, 'utf8')
const degradedRules = (workspaceCss.match(/\.ws-page \.msg-draft\.is-degraded \.(?:forge-avatar|forge-id span)\s*\{[^}]*\}/g) ?? []).map(squash)
const warningDecls = (workspaceCss.match(/--ws-warning:[^;]+/g) ?? []).map(squash)
/** 只有「产物整件缺失」（从没跑过 build）才返回 null；在场就一律读，不再拿 mtime 当免检理由 */
/**
 * 1115 起 `out/renderer/assets/` 里有**两张**表：`index.html` 挂的主表层与 `crash.html` 挂的后备页层
 * （同源样式，见 `src/styles/crash.css`）。拼接读数会让 `lastIndexOf(READY)` 落在后一张、
 * `indexOf(DEGRADED)` 落在前一张——跨块取偏移是假红，不是样式回归。故主表判据只吃 `index.html`
 * 真正 `<link>` 的那些块，后备页另立一条同序断。
 */
const entryCssNames = (() => {
  try {
    const html = readFileSync(join(DESKTOP, 'out/renderer/index.html'), 'utf8')
    return [...html.matchAll(/assets\/([A-Za-z0-9_-]+\.css)/g)].map((m) => m[1]!)
  } catch {
    return []
  }
})()
const builtCss = (() => {
  let names: string[]
  try {
    names = readdirSync(BUILD_ASSETS).filter((name) => name.endsWith('.css'))
  } catch {
    return null
  }
  if (!names.length) return null
  const linked = names.filter((name) => entryCssNames.includes(name))
  return squash((linked.length ? linked : names).map((name) => readFileSync(join(BUILD_ASSETS, name), 'utf8')).join('\n'))
})()
const crashCssNames = (() => {
  try {
    const html = readFileSync(join(DESKTOP, 'out/renderer/crash.html'), 'utf8')
    return [...html.matchAll(/assets\/([A-Za-z0-9_-]+\.css)/g)]
      .map((m) => m[1]!)
      .filter((name) => existsSync(join(BUILD_ASSETS, name)))
  } catch {
    return []
  }
})()
const crashCss = crashCssNames.length
  ? squash(crashCssNames.map((name) => readFileSync(join(BUILD_ASSETS, name), 'utf8')).join('\n'))
  : null

test('项 1 样式源锁：workspace.css 声明 is-degraded 两条头部规则与 --ws-warning 转引（不依赖构建）', () => {
  expect(degradedRules.length, '源里 .msg-draft.is-degraded 的 .forge-avatar / .forge-id span 少于两枚 = 被改名或误删').toBeGreaterThanOrEqual(2)
  expect(degradedRules.some((rule) => rule.includes('.forge-avatar')), '源里少了 .forge-avatar 那枚规则').toBe(true)
  expect(degradedRules.some((rule) => rule.includes('.forge-id span')), '源里少了 .forge-id span 那枚规则').toBe(true)
  // 必修 S2：只校选择器时「把令牌换成硬编码实色、不重建」旧锁全绿 ⇒ 规则体本身要咬
  expect(degradedRules.every((rule) => rule.includes('var(--ws-warning)')), 'is-degraded 规则体没取 --ws-warning 令牌').toBe(true)
  expect(degradedRules.every((rule) => !/#[0-9a-fA-F]{3,8}\b/.test(rule)), 'is-degraded 规则体里出现十六进制实色 = 违反「不新增实色常数」').toBe(true)
  // 必修 M2：默认回落皮肤（ironcore）把 --cyan 定成 #f0a030、警示档覆写成 #f39c12（实测 Δh 1.8°），
  // 只靠色相在那一皮下不可分 ⇒ 必须存在不依赖色相的形状通道，摘掉本条即红。
  // 评审 S-1：旧形制 /text-decoration|dashed/ 连 `text-decoration: none` 也算命中（注入 none 后旧锁绿、
  // 形状通道已被清空＝无操作锁），故只认**真形状声明**：下划 / 删除线形制的 text-decoration（含 longhand
  // 的 text-decoration-line），或 dashed 形制的 outline。`text-decoration-style` 单独在场不认（无描线）；
  // 换成 underline solid 仍是真形状⇒不红，改成 none / 删行 / 换成 border 都红。
  expect(
    degradedRules.some(
      (rule) =>
        rule.includes('.forge-id span') &&
        /text-decoration(?:-line)?:\s*(?:underline|line-through)\b|outline:[^;]*\bdashed\b/.test(rule),
    ),
    '降级 label 只剩色相差异 = 在 ironcore（themeStyles[0] 默认回落）下与真成功卡同形，警示失效',
  ).toBe(true)
  expect(warningDecls.length, '源里 --ws-warning 的转引声明不在').toBeGreaterThanOrEqual(1)
  expect(warningDecls.some((decl) => /var\(--color-status-warning\)/.test(decl)), '--ws-warning 没转引 theme.css 的令牌（新造实色）').toBe(true)
  // 必修 M1：源码注释自陈的「换序即被 cyan 盖掉」不变量此前无人校——只改源不重建时产物面查不出
  const srcReady = workspaceCss.indexOf(READY_ID_RULE)
  expect(srcReady, '源里找不到 ready 那枚 label 规则 = 下面的次序断会假过').toBeGreaterThanOrEqual(0)
  expect(srcReady, '源里 is-degraded 排在 is-ready 之前 = 同特异性被 cyan 盖掉，警示档失效').toBeLessThan(
    workspaceCss.indexOf(DEGRADED_ID_RULE),
  )
})

test.skipIf(builtCss !== null)(
  '项 1 未构建读数：out/renderer/assets 里没有 CSS 产物 ⇒ 规则配对断未执行（跑过一次 build 才会咬）',
  () => {
    console.info('[项 1 产物锁] out/renderer/assets 里没有 CSS 产物 ⇒ 「构建 CSS 配对」那条已跳过，本轮样式规则落盘未被校验')
    expect(builtCss, '产物已在场却仍走「未构建」这条 = 缺件判据本身失真').toBeNull()
  },
)

test.skipIf(builtCss === null)(
  '项 1 构建 CSS 配对：源声明的规则逐条落盘、--ws-warning 解到警示档、is-degraded 排在 is-ready 之后',
  () => {
    const css = builtCss as string
    for (const rule of degradedRules) {
      expect(css, `workspace.css 声明的规则没在构建 CSS 里（多半是改过样式源没重建，或规则被改名/误删）：${rule.slice(0, 58)}`).toContain(rule)
    }
    for (const decl of warningDecls) expect(css, '--ws-warning 的转引没落进构建 CSS').toContain(decl)
    expect(css, 'theme.css 的 :root 默认警示档没进产物 = 令牌链断了').toMatch(/:root\s*\{[^}]*--color-status-warning:\s*#f59e0b/)
    expect(css, '装配位 is-ready 被顶掉 = `is-${draft.status}` 形制变了').toContain(READY_ID_RULE)
    expect(css, '本轮明令不删 .is-failed 样式').toContain('.ws-page .msg-draft.is-failed .forge-avatar')
    expect(
      css.lastIndexOf(READY_ID_RULE),
      'is-degraded 排在 is-ready 之前 = 同特异性被 cyan 盖掉，警示档失效',
    ).toBeLessThan(css.indexOf(DEGRADED_ID_RULE))
  },
)

/**
 * 1131 E2（item 3）：`WorkspaceAgentMessageDoc.gateHint` 的字段声明已删，但历史归档里仍可能带这枚残值
 * （桌面存档是整篇 JSON，宿主不按列重建）。本臂拿一枚**带残值**的存档跑真水合，钉住「不回读」：
 * 残字面既不进卡片也不进界面任何一处。两枚正向在场断言（智能体名、步骤标题）是本臂的非空锁——
 * 没有它们，「读不到残值」会因为「整张卡根本没渲染」而空转成假绿。
 */
const RESIDUE_GATE_HINT = '残值确认门文案-历史归档'
const RESIDUE_STEP_TITLE = '残值卡步骤标题'

test('1131 E2：历史存档里的确认门残值不回读，卡片其余字段照旧成型', async () => {
  stub.docs = [
    {
      schemaVersion: 1,
      id: 'sess-residue',
      userId: USER_ID,
      workspaceId: WS_ID,
      skill: 't2i',
      title: '残值会话',
      cover: null,
      imageCount: 0,
      messages: [
        {
          kind: 'agent',
          id: 'msg-agent-residue',
          time: '20:02',
          agentRunId: 'run-residue',
          presetId: AGENT_ID,
          agentName: '残值员',
          input: '写一章',
          status: 'succeeded',
          steps: [{ key: 'k-1', kind: 'llm', title: RESIDUE_STEP_TITLE, status: 'succeeded' }],
          images: [],
          // 盘上历史残值：类型声明已删，旧归档仍可能带它
          gateHint: RESIDUE_GATE_HINT,
        },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      revision: 1,
      deletedAt: null,
      sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
    },
  ]
  await signIn()
  mountView()
  const sessionRow = await waitFor(() => {
    const node = document.querySelector('.ws-session')
    expect(node, '水合没列出带 agent 消息的会话，残值判据无从谈起').toBeTruthy()
    return node as HTMLElement
  })
  await userEvent.click(sessionRow)
  const card = await waitFor(() => {
    const node = document.querySelector<HTMLElement>('.agent-card')
    expect(node, '水合没出智能体卡片 = 存档读取腿没跑到，本臂退化为空转').toBeTruthy()
    return node
  })
  // 正向在场：同一条 doc 里的串确实会走进 DOM，缺席断言才有意义
  expect(card.textContent, '卡片没出智能体名 = 水合只出了空壳').toContain('残值员')
  expect(card.textContent).toContain(RESIDUE_STEP_TITLE)
  // 退场断言：字段声明删除后，盘上残值既不渲染也不留在界面别处
  expect(card.textContent, '卡片把已退场的确认门残值又渲染出来了').not.toContain(RESIDUE_GATE_HINT)
  expect(document.body.textContent, '残值字面出现在界面某处 = 水合仍在回读该键').not.toContain(RESIDUE_GATE_HINT)
})

/**
 * 1133：带文档附件发送与历史水合的文件卡判据。
 *
 * - 带文档发送：用户气泡始终以输入文字为主体，文档以 `#i-file` 文件卡呈现且不泄漏正文；
 *   运行输入携带归一化后的 `documents`；发送后附件清空。
 * - 仅文档无文字也可发送：气泡不出空段落，文件卡仍在。
 * - 水合：历史 `kind:'file'` 引用无图源也能还原文件卡；缺省 `kind` 的旧图片引用仍按图片渲染。
 */
const GBK_NOVEL = Uint8Array.from([
  0xd6, 0xd0, 0xce, 0xc4, 0xd0, 0xa1, 0xcb, 0xb5, 0xb5, 0xda, 0xd2, 0xbb, 0xd5, 0xc2,
])

function documentFile(name: string, bytes: Uint8Array): File {
  const file = new File([bytes], name, { type: 'text/plain' })
  const copy = new Uint8Array(bytes)
  Object.defineProperty(file, 'arrayBuffer', { value: async () => Promise.resolve(copy.buffer) })
  return file
}

async function mountDocFixture() {
  await signIn()
  stub.agents = [
    {
      presetId: AGENT_ID,
      name: '角色设计',
      version: '1',
      capabilities: ['image'],
      available: true,
      skillScope: [],
      toolWhitelist: [],
    },
  ]
  const runCalls: Record<string, unknown>[] = []
  stub.agentsRun = async (params: unknown) => {
    runCalls.push(params as Record<string, unknown>)
    return { ok: true, data: { agentRunId: 'ar-doc', presetId: AGENT_ID, status: 'running', steps: [] } }
  }
  mountView()
  const box = (await screen.findByRole('textbox')) as HTMLTextAreaElement
  await waitFor(() => expect(seatTriggerText()).toContain('角色设计'))
  return { box, runCalls }
}

async function attachDocument(file: File) {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  await act(async () => {
    fireEvent.change(input)
    await Promise.resolve()
  })
  const row = await waitFor(() => {
    const node = document.querySelector<HTMLElement>('[data-testid="attach-document-row"]')
    expect(node, '文档卡未挂上').toBeTruthy()
    return node!
  })
  return row
}

test('1133 带文档发送：气泡保留关键文字并挂 DOCUMENT 文件卡，运行输入带 documents 且不覆写输入框', async () => {
  const { box, runCalls } = await mountDocFixture()
  await userEvent.type(box, '请拆解这份小说')

  const row = await attachDocument(documentFile('novel.txt', GBK_NOVEL))
  expect(row.textContent).toContain('DOCUMENT 1')
  expect(row.textContent).toContain('novel.txt')
  expect(box.value).toBe('请拆解这份小说')

  act(() => {
    pressEnter(box)
  })
  await waitFor(() => expect(runCalls).toHaveLength(1))
  expect(runCalls[0]).toMatchObject({
    presetId: AGENT_ID,
    input: {
      instruction: '请拆解这份小说',
      documents: [{ name: 'novel.txt', text: '中文小说第一章' }],
    },
  })

  const bubble = await waitFor(() => {
    const node = document.querySelector<HTMLElement>('.msg-user .msg-bubble')
    expect(node, '发送后未出现用户气泡').toBeTruthy()
    return node!
  })
  expect(bubble.querySelector('p')?.textContent).toBe('请拆解这份小说')
  expect(bubble.textContent).not.toContain('中文小说第一章')
  const thumb = bubble.querySelector('.msg-ref-thumb-file')
  expect(thumb, '用户气泡未渲染文件缩略卡').toBeTruthy()
  expect(thumb?.querySelector('use')?.getAttribute('href')).toBe('#i-file')
  expect(thumb?.querySelector('img')).toBeNull()
  expect(bubble.querySelector('.msg-ref-copy b')?.textContent).toBe('DOCUMENT 1')
  expect(bubble.querySelector('.msg-ref-copy small')?.textContent).toBe('novel.txt')

  await waitFor(() => expect(document.querySelector('[data-testid="attach-document-row"]')).toBeNull())
  expect(box.value).toBe('')
})

test('1133 仅文档无文字可发送：气泡不出空段落，文件卡在场，运行输入 instruction 为空', async () => {
  const { box, runCalls } = await mountDocFixture()
  await attachDocument(documentFile('novel.txt', GBK_NOVEL))

  act(() => {
    pressEnter(box)
  })
  await waitFor(() => expect(runCalls).toHaveLength(1))
  expect(runCalls[0]).toMatchObject({
    presetId: AGENT_ID,
    input: {
      instruction: '',
      documents: [{ name: 'novel.txt', text: '中文小说第一章' }],
    },
  })

  const bubble = await waitFor(() => {
    const node = document.querySelector<HTMLElement>('.msg-user .msg-bubble')
    expect(node, '仅文档发送后未出现用户气泡').toBeTruthy()
    return node!
  })
  expect(bubble.querySelector('p')).toBeNull()
  expect(bubble.querySelector('.msg-ref-thumb-file use')?.getAttribute('href')).toBe('#i-file')
  expect(bubble.querySelector('.msg-ref-copy small')?.textContent).toBe('novel.txt')
})

test('1133 水合：历史 kind:file 引用无图源也还原文件卡，缺省 kind 的旧图片引用仍按图片渲染', async () => {
  const now = Date.now()
  stub.docs = [
    {
      schemaVersion: 1,
      id: 'sess-doc-hydrate',
      userId: USER_ID,
      workspaceId: WS_ID,
      skill: 't2i',
      title: '文档水合会话',
      cover: null,
      imageCount: 0,
      messages: [
        {
          kind: 'user',
          id: 'msg-user-doc',
          text: '请拆解这份小说',
          time: '20:00',
          reference: { kind: 'file', alt: '参考图', label: 'DOCUMENT 1', note: 'novel.txt' },
        },
        {
          kind: 'user',
          id: 'msg-user-img',
          text: '参考这张图',
          time: '20:01',
          reference: {
            alt: '参考图 1',
            label: 'REFERENCE 1',
            note: '旧图.png',
            thumbDataUrl: 'data:image/png;base64,AAAA',
          },
        },
      ],
      createdAt: now,
      updatedAt: now,
      revision: 1,
      deletedAt: null,
      sync: { state: 'local', lastSyncedAt: null, remoteRevision: null },
    },
  ]
  await signIn()
  mountView()
  const sessionRow = await waitFor(() => {
    const node = document.querySelector('.ws-session')
    expect(node, '水合没列出带用户消息的会话').toBeTruthy()
    return node as HTMLElement
  })
  await userEvent.click(sessionRow)
  await waitFor(() => expect(document.querySelectorAll('.msg-user')).toHaveLength(2))

  const bubbles = Array.from(document.querySelectorAll<HTMLElement>('.msg-user .msg-bubble'))
  const docBubble = bubbles.find((node) => node.querySelector('p')?.textContent === '请拆解这份小说')
  const imgBubble = bubbles.find((node) => node.querySelector('p')?.textContent === '参考这张图')
  expect(docBubble, '文档消息气泡未水合').toBeTruthy()
  expect(imgBubble, '旧图片消息气泡未水合').toBeTruthy()

  const fileThumb = docBubble!.querySelector('.msg-ref-thumb-file')
  expect(fileThumb, '历史 kind:file 引用因缺 src 被跳过 = 水合没还原文件卡').toBeTruthy()
  expect(fileThumb?.querySelector('use')?.getAttribute('href')).toBe('#i-file')
  expect(fileThumb?.querySelector('img')).toBeNull()
  expect(docBubble!.querySelector('.msg-ref-copy b')?.textContent).toBe('DOCUMENT 1')
  expect(docBubble!.querySelector('.msg-ref-copy small')?.textContent).toBe('novel.txt')

  const oldImage = imgBubble!.querySelector('.msg-ref-thumb img')
  expect(oldImage, '缺省 kind 的旧图片引用应按图片渲染').toBeTruthy()
  expect(oldImage?.getAttribute('src')).toBe('data:image/png;base64,AAAA')
  expect(imgBubble!.querySelector('.msg-ref-thumb-file')).toBeNull()
})
