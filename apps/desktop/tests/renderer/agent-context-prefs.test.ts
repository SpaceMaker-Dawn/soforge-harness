import { beforeEach, describe, expect, test, vi } from 'vitest'

const fakes = vi.hoisted(() => {
  const values = new Map<string, Record<string, unknown>>()
  const writes: Array<[string, string]> = []
  return {
    writes,
    prefsService: {
      pluginValues(pluginId: string): Record<string, unknown> {
        return { ...(values.get(pluginId) ?? {}) }
      },
      readPluginValue(pluginId: string, key: string): unknown {
        return values.get(pluginId)?.[key]
      },
      writePluginValue(pluginId: string, key: string, value: unknown): void {
        writes.push([pluginId, key])
        const next = { ...(values.get(pluginId) ?? {}) }
        if (value === undefined) delete next[key]
        else next[key] = value
        values.set(pluginId, next)
      },
    },
    reset() {
      values.clear()
      writes.length = 0
    },
  }
})

vi.mock('@/services/prefs', () => ({ prefsService: fakes.prefsService }))

import {
  clearAgentContext,
  hasWorkspaceDefaultSeat,
  hydratedAgentSeat,
  pruneAgentContext,
  pruneWorkspaceDefaults,
  readAgentContext,
  readAgentSeatSource,
  readPromptOrganizeEnabled,
  readWorkspaceDefaultSeat,
  resolveEffectiveSeat,
  writeAgentContext,
  writePromptOrganizeEnabled,
  writeWorkspaceDefaultSeat,
} from '@/services/agent-context-prefs'

/**
 * 1114 D-01 形态轴退场后的记忆面：本文件只剩**归属**（`presetId` + `source`）与
 * **默认座位**（`ws.<id>.defaultSeat`）两条轴，取数入口 `resolveEffectiveSeat` /
 * `hydratedAgentSeat` 的判定对象仍是「落库形状 + 链的取数结果」，不是源码字符串。
 *
 * 失去对象、照录在此的用例（原断言不再有意义，改由本文件的「历史行零消费」锁承接残留形态）：
 * - 「1099 D-09：历史 extract 记忆不再归一，读侧落生效默认值且不改写已存值」——
 *   `expect(readAgentContext('old')).toEqual({ presetId: 'agent-a', mode: BUILTIN_DEFAULT_MODE })`
 *   与 `expect(writeAgentContext(..., { mode: 'analyze' })).toEqual({ presetId, mode: 'analyze', source: 'manual' })`；
 * - 「直调标记 free 与退役旧值不落会话记忆」——`mode: 'free' as never` / `mode: 'minimal' as never`
 *   两枚写侧拒收（写侧已不再有形态字段可校验，故整条退场）；
 * - 「1089 B6 + 1094 Q-18：mode 坏值只降级形态，不得连带丢掉记着的 presetId」——
 *   `readAgentContext('bad-2', 'ws-b6')` 的双参签名（第二个实参 = 工作区层）与
 *   `{ presetId: 'agent-a', mode: 'other' }` → `mode: 'create'` 的降级读数；
 * - 「1094 C-19 ①②③④」四条默认**形态**链（`writeWorkspaceDefaultMode` / `resolveEffectiveMode` /
 *   `defaultableComposerModes` / `agentFormOf` / `COMPOSER_MODES` 的 `defaultable` 行）整条退场，
 *   ⑤「删工作区只清自己的 ws.* 行」与前缀隔离仍然成立，改挂座位轴并移入本节；
 * - 「1094 C-20 ②」两条 `modeSource` 存储形状锁（省略 `modeSource` 的老写法落库字节不变 /
 *   座位轴改选与回自动都只透传形态来源、`modeSource: readAgentModeSource(...)`）随字段退场。
 */

const NAMESPACE = 'soforge.agentRunContext'

beforeEach(() => {
  fakes.reset()
})

describe('输入框智能体上下文的按会话记忆（只剩归属一轴）', () => {
  test('写入后按会话读回，未记忆的会话返回空', () => {
    writeAgentContext('session-1', { presetId: 'agent-a' })
    writeAgentContext('session-2', { presetId: 'agent-b', source: 'auto' })
    expect(readAgentContext('session-1')).toEqual({ presetId: 'agent-a' })
    expect(readAgentContext('session-2')).toEqual({ presetId: 'agent-b' })
    expect(readAgentContext('session-3')).toBeNull()
    expect(readAgentContext(null)).toBeNull()
    expect(readAgentContext(undefined)).toBeNull()
    expect(Object.keys(fakes.prefsService.pluginValues(NAMESPACE))).toEqual([
      'session.session-1',
      'session.session-2',
    ])
  })

  test('同值短路：改选座位或换来源才落一行', () => {
    writeAgentContext('session-1', { presetId: 'agent-a' })
    const before = fakes.writes.length
    writeAgentContext('session-1', { presetId: 'agent-a' })
    expect(fakes.writes).toHaveLength(before)
    // 同一枚座位从 manual 改记 auto 也是「一次真实变更」——来源进了短路判定，不会被静默吞掉
    writeAgentContext('session-1', { presetId: 'agent-a', source: 'auto' })
    expect(fakes.writes).toHaveLength(before + 1)
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.session-1']).toEqual({
      presetId: 'agent-a',
      source: 'auto',
    })
    writeAgentContext('session-1', { presetId: 'agent-b' })
    expect(readAgentContext('session-1')).toEqual({ presetId: 'agent-b' })
    expect(fakes.writes).toHaveLength(before + 2)
  })

  /**
   * 1114 D-01 的存储面残余：盘上历史行仍带 `mode`，本文件既不读它也不抹它。
   * 原「历史 extract 记忆不再归一」的降级断言失去对象（读侧没有第二枚字段可落），
   * 留下的是两条更硬的口径：读侧零消费 + 同值写不产生改写（不改写、不迁移）。
   */
  test('历史行的残留形态键零消费：读回只有 presetId，同值写不改写已存行', () => {
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.old', {
      presetId: 'agent-a',
      mode: 'extract',
      modeSource: 'manual',
      defaultMode: 'analyze',
    })
    expect(readAgentContext('old')).toEqual({ presetId: 'agent-a' })
    expect(readAgentSeatSource('old')).toBe('manual')
    const before = fakes.writes.length
    writeAgentContext('old', { presetId: 'agent-a' })
    expect(fakes.writes).toHaveLength(before)
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.old']).toEqual({
      presetId: 'agent-a',
      mode: 'extract',
      modeSource: 'manual',
      defaultMode: 'analyze',
    })
    // 真改选才落新形制（两枚字段），历史形态键随行覆盖消失——不存在迁移或双写
    writeAgentContext('old', { presetId: 'agent-b' })
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.old']).toEqual({
      presetId: 'agent-b',
      source: 'manual',
    })
  })

  test('缺 presetId、非串值或非对象才按「未记忆」处理', () => {
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.bad-1', { presetId: '' })
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.bad-2', { presetId: 7 })
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.bad-3', 'not-an-object')
    expect(readAgentContext('bad-1')).toBeNull()
    expect(readAgentContext('bad-2')).toBeNull()
    expect(readAgentContext('bad-3')).toBeNull()
  })

  test('删除会话只清该会话条目，空值不产生写入', () => {
    writeAgentContext('session-1', { presetId: 'agent-a' })
    writeAgentContext('session-2', { presetId: 'agent-b' })
    const before = fakes.writes.length
    clearAgentContext('session-1')
    clearAgentContext('session-1')
    expect(fakes.writes).toHaveLength(before + 1)
    expect(readAgentContext('session-1')).toBeNull()
    expect(readAgentContext('session-2')).toEqual({ presetId: 'agent-b' })
  })

  test('裁剪只保留仍存在的会话，且不动其它键', () => {
    writeAgentContext('session-keep', { presetId: 'agent-a' })
    writeAgentContext('session-gone', { presetId: 'agent-b' })
    fakes.prefsService.writePluginValue(NAMESPACE, 'last-used', { presetId: 'agent-c' })
    writePromptOrganizeEnabled(false)
    pruneAgentContext(['session-keep'])
    expect(readAgentContext('session-gone')).toBeNull()
    expect(readAgentContext('session-keep')).toEqual({ presetId: 'agent-a' })
    expect(fakes.prefsService.pluginValues(NAMESPACE)['last-used']).toEqual({ presetId: 'agent-c' })
    // 1089 Q-07：LLM 整理是全局本机偏好，会话裁剪不得带走它
    expect(readPromptOrganizeEnabled()).toBe(false)
  })
})

describe('1089 Q-07：无智能体直调链的 LLM 整理开关是全局本机偏好', () => {
  /**
   * 2026-12-13 用户反馈改判（原用例名「默认关闭，写入后可读回，重复写不产生新写入」）：
   * 未落键即开启，只有显式写 `false` 才关闭。原断言 `readPromptOrganizeEnabled()).toBe(false)`
   * 与 `writePromptOrganizeEnabled(true)` 会落一行 `true` 的期望一并作废——新语义下同值短路成立，
   * 无需落盘（关闭态才是需要显式记账的那一支）。
   */
  test('默认开启：未落键读 true，显式写 false 才关闭，同值写不产生新写入', () => {
    expect(readPromptOrganizeEnabled()).toBe(true)
    expect(fakes.prefsService.pluginValues(NAMESPACE).promptOrganize).toBeUndefined()
    const idle = fakes.writes.length
    writePromptOrganizeEnabled(true)
    expect(fakes.writes).toHaveLength(idle)
    writePromptOrganizeEnabled(false)
    expect(readPromptOrganizeEnabled()).toBe(false)
    expect(fakes.prefsService.pluginValues(NAMESPACE).promptOrganize).toBe(false)
    // 关掉后再开：此刻读侧与目标值不同，才真的落一行
    writePromptOrganizeEnabled(true)
    expect(readPromptOrganizeEnabled()).toBe(true)
    expect(fakes.prefsService.pluginValues(NAMESPACE).promptOrganize).toBe(true)
    // 非布尔脏值按「未显式关闭」读作开启（写侧只有本函数一枚，落盘恒为布尔）
    fakes.prefsService.writePluginValue(NAMESPACE, 'promptOrganize', 'no')
    expect(readPromptOrganizeEnabled()).toBe(true)
  })

  test('与会话记忆互不影响：清会话不动开关，切开关不动会话', () => {
    writeAgentContext('session-1', { presetId: 'agent-a' })
    writePromptOrganizeEnabled(true)
    clearAgentContext('session-1')
    expect(readAgentContext('session-1')).toBeNull()
    expect(readPromptOrganizeEnabled()).toBe(true)
    writeAgentContext('session-2', { presetId: 'agent-b' })
    expect(readPromptOrganizeEnabled()).toBe(true)
    expect(readAgentContext('session-2')).toEqual({ presetId: 'agent-b' })
  })
})

/**
 * 1094 Q-08 的三条**行为**断言（1095 B4 ②）。
 *
 * 改判理由：这三件事原先只由 free-mode-gate 里的源码 `toContain` 钉住——那类断言在措辞变动时
 * 假报警、在语义变动时（例如 `seatSourceOf` 的缺省方向反过来）却测不出。这里一律改成对
 * 「pref 实际落库行 + 读回值 + 写入次数」的断言，不读源码字符串。
 */
describe('1094 Q-08：座位来源的存储行为（缺省认领 / 空 presetId 分叉 / 会话键隔离）', () => {
  test('缺 source 的老记录认领 manual，完全无记录才是 auto；读侧不迁移', () => {
    expect(readAgentSeatSource('never-written')).toBe('auto')
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.legacy', {
      presetId: 'agent-a',
      mode: 'create',
    })
    expect(readAgentSeatSource('legacy')).toBe('manual')
    // 越界值（含大小写）按缺省口径归 manual，与 seatSourceOf 的「只认 auto」一致
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.junk', { presetId: 'agent-a', source: 'Auto' })
    expect(readAgentSeatSource('junk')).toBe('manual')
    const before = fakes.writes.length
    expect(readAgentSeatSource('legacy')).toBe('manual')
    expect(readAgentSeatSource('junk')).toBe('manual')
    // 读一次不改写已存值（无桥老数据永不被 UI 悄悄升级）
    expect(fakes.writes).toHaveLength(before)
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.legacy']).toEqual({
      presetId: 'agent-a',
      mode: 'create',
    })
    // 显式 auto 原样落库并读回
    writeAgentContext('session-auto', { presetId: 'agent-a', source: 'auto' })
    expect(readAgentSeatSource('session-auto')).toBe('auto')
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.session-auto']).toEqual({
      presetId: 'agent-a',
      source: 'auto',
    })
  })

  test('presetId 为空：手动纯生成留行，自动未判定清行（后者生产不可达，按登记覆盖）', () => {
    const row = () => fakes.prefsService.pluginValues(NAMESPACE)['session.seat-empty']
    writeAgentContext('seat-empty', { presetId: '', source: 'manual' })
    // 留行的意义：readAgentContext 仍返回 null（本框无归属），但来源能把「手选纯生成」
    // 与「从未判定」区分开——复原时据此决定要不要下探工作区默认座位
    expect(row()).toEqual({ presetId: '', source: 'manual' })
    expect(readAgentContext('seat-empty')).toBeNull()
    expect(readAgentSeatSource('seat-empty')).toBe('manual')
    const before = fakes.writes.length
    writeAgentContext('seat-empty', { presetId: '', source: 'manual' })
    expect(fakes.writes).toHaveLength(before)
    // 同一会话改回自动 → 走 clearAgentContext 撤行，不留 presetId:'' 的假账
    writeAgentContext('seat-empty', { presetId: '', source: 'auto' })
    expect(row()).toBeUndefined()
    expect(readAgentSeatSource('seat-empty')).toBe('auto')
    expect(fakes.writes).toHaveLength(before + 1)
    // 1095 B4 ④ 登记：`auto + 空 presetId` 在生产链路不可达（现仅由本单测覆盖，见 agent-context-prefs.ts 的说明），
    // 此断言只是把这条「不留下无意义行」的契约钉住，不代表有入口
    writeAgentContext('auto-empty-cold', { presetId: '', source: 'auto' })
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.auto-empty-cold']).toBeUndefined()
    expect(fakes.writes).toHaveLength(before + 1)
  })

  test('会话键按完整 id 精确隔离：相邻前缀、大小写、非 session.* 全局键都不得串台', () => {
    const a = '01JB0ZK3HGYZQ7VWQ0M6K2A8C4'
    const b = '01JB0ZK3HGYZQ7VWQ0M6K2A8C4A'
    writeAgentContext(a, { presetId: 'agent-a', source: 'manual' })
    writeAgentContext(b, { presetId: 'agent-b', source: 'auto' })
    fakes.prefsService.writePluginValue(NAMESPACE, 'last-used', { presetId: 'agent-c' })
    expect(readAgentContext(a)).toEqual({ presetId: 'agent-a' })
    expect(readAgentContext(b)).toEqual({ presetId: 'agent-b' })
    expect(readAgentSeatSource(a)).toBe('manual')
    expect(readAgentSeatSource(b)).toBe('auto')
    // Q-08 的返回形状锁（1114 改判：原期望 `['mode', 'presetId']`）——
    // 来源进存储但不进 readAgentContext 的返回形状，归属轴退掉形态轴后这里只剩一枚字段
    expect(Object.keys(readAgentContext(a) ?? {})).toEqual(['presetId'])
    // ULID 大小写不同即不同键（不做归一，避免与「会话不存在」混为一谈）
    expect(readAgentContext(a.toLowerCase())).toBeNull()
    clearAgentContext(a)
    expect(readAgentContext(b)).toEqual({ presetId: 'agent-b' })
    expect(readAgentSeatSource(b)).toBe('auto')
    pruneAgentContext([b])
    expect(Object.keys(fakes.prefsService.pluginValues(NAMESPACE)).sort()).toEqual([
      'last-used',
      `session.${b}`,
    ])
  })
})

/**
 * 1107 第二批 WP-DEFAULT：默认**Agent 预设（座位）**的用户层（概念原称「会话模式」）。
 * 判定对象同样是落库形状 + 链的取数结果，不是源码字符串。
 *
 * 1114 D-01 后本节的③改判：原断言两轴共用一行的合并写（`writeWorkspaceDefaultMode` +
 * `writeWorkspaceDefaultSeat` 各撤一次、`{ defaultMode, defaultSeat }`），现在形态轴不再有写侧，
 * 按字段合并这条纪律继续成立的唯一理由是**盘上历史行可能仍带 `defaultMode`**，故③改成历史行锁。
 * 内置层口径 2026-12-16 已翻正为「可落座名单首枚」（用户拍板），④⑥按此断言。
 */
describe('1107 第二批：默认 Agent 预设的用户层与取数链', () => {
  const row = (workspaceId: string): Record<string, unknown> | undefined =>
    fakes.prefsService.pluginValues(NAMESPACE)[`ws.${workspaceId}`] as Record<string, unknown> | undefined

  test('①无会话记录才下探工作区层；绑到的座位按 manual 记（auto + presetId 判定核不认领）', () => {
    expect(resolveEffectiveSeat(null, 'ws-plain')).toEqual({
      presetId: null,
      layer: 'builtin',
      seatSource: 'auto',
      stale: false,
    })
    writeWorkspaceDefaultSeat('ws-plain', 'agent-x')
    // 形状按帧 17 落盘：`ws.<id> = { defaultSeat }`，不是裸串（加字段时仍属「只增」）
    expect(row('ws-plain')).toEqual({ defaultSeat: 'agent-x' })
    expect(resolveEffectiveSeat(null, 'ws-plain')).toEqual({
      presetId: 'agent-x',
      layer: 'workspace',
      seatSource: 'manual',
      stale: false,
    })
    // 未配置的工作区照旧落内置层——「按工作区存」是真的按工作区隔离，不是伪装成全局
    expect(resolveEffectiveSeat(null, 'ws-other')).toMatchObject({ presetId: null, layer: 'builtin' })
    // 无工作区（未进区/换账号复位）= 用户层缺席，仍落内置
    expect(resolveEffectiveSeat('never', null)).toMatchObject({ presetId: null, layer: 'builtin' })
  })

  test('②会话行在场就是会话层的显式决定：手选座位与「直接生成」的空 presetId 都不下探', () => {
    writeWorkspaceDefaultSeat('ws-p', 'agent-x')
    writeAgentContext('seat-keep', { presetId: 'agent-y', source: 'manual' })
    expect(resolveEffectiveSeat('seat-keep', 'ws-p')).toEqual({
      presetId: 'agent-y',
      layer: 'session',
      seatSource: 'manual',
      stale: false,
    })
    // 手动「直接生成」：行在场、presetId 空——它显式压掉了默认座位，不能被工作区层复活
    writeAgentContext('seat-generate', { presetId: '', source: 'manual' })
    expect(resolveEffectiveSeat('seat-generate', 'ws-p')).toEqual({
      presetId: null,
      layer: 'session',
      seatSource: 'manual',
      stale: false,
    })
    // 老数据缺 source 仍按 manual 认（与原 `readAgentSeatSource` 逐字同值）
    fakes.prefsService.writePluginValue(NAMESPACE, 'session.legacy-seat', {
      presetId: 'agent-legacy',
      mode: 'create',
    })
    expect(resolveEffectiveSeat('legacy-seat', 'ws-p')).toMatchObject({
      layer: 'session',
      seatSource: 'manual',
    })
    expect(resolveEffectiveSeat('legacy-seat', 'ws-p').seatSource).toBe(readAgentSeatSource('legacy-seat'))
    // 改默认值只动 `ws.*` 那一行，会话行原样不动（帧 17「只影响之后新建的会话」的存储面证据）
    writeWorkspaceDefaultSeat('ws-p', 'agent-z')
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.seat-keep']).toEqual({
      presetId: 'agent-y',
      source: 'manual',
    })
    // 锁定语义（会话已绑定后改默认值）之后一切读侧与剪枝都零写入
    // （剪枝名单把本节铺的三行都算「仍存活」，否则这里量到的是清他行的写入，不是本行的）
    const before = fakes.writes.length
    pruneAgentContext(['seat-keep', 'seat-generate', 'legacy-seat'])
    resolveEffectiveSeat('seat-keep', 'ws-p')
    readAgentContext('seat-keep')
    expect(fakes.writes).toHaveLength(before)
    expect(resolveEffectiveSeat('seat-keep', 'ws-p')).toMatchObject({
      presetId: 'agent-y',
      layer: 'session',
      stale: false,
    })
  })

  test('③工作区行仍按字段合并：撤座位只删 defaultSeat，盘上历史 defaultMode 原样留下', () => {
    // 形态轴写侧已退场（1114 D-01），这条盘上残留只能来自旧版本或云同步回灌
    fakes.prefsService.writePluginValue(NAMESPACE, 'ws.ws-legacy', { defaultMode: 'analyze' })
    expect(hasWorkspaceDefaultSeat('ws-legacy')).toBe(false)
    writeWorkspaceDefaultSeat('ws-legacy', 'agent-x')
    expect(row('ws-legacy')).toEqual({ defaultMode: 'analyze', defaultSeat: 'agent-x' })
    expect(resolveEffectiveSeat(null, 'ws-legacy')).toMatchObject({
      presetId: 'agent-x',
      layer: 'workspace',
      stale: false,
    })
    // 恢复内置 = 撤本轴字段，不是删整行：历史形态键不得被顺带抹掉
    writeWorkspaceDefaultSeat('ws-legacy', null)
    expect(row('ws-legacy')).toEqual({ defaultMode: 'analyze' })
    expect(hasWorkspaceDefaultSeat('ws-legacy')).toBe(false)
    // 行内只剩座位字段时，撤座位才真的删键（老版本不认 ws.* 前缀，删键因此可回退）
    writeWorkspaceDefaultSeat('ws-plain2', 'agent-x')
    writeWorkspaceDefaultSeat('ws-plain2', null)
    expect(row('ws-plain2')).toBeUndefined()
  })

  test('④脏值与名单外 preset 只降级不回填；名单未到货（null）时不夹', () => {
    writeWorkspaceDefaultSeat('ws-clamp', 'agent-x')
    expect(resolveEffectiveSeat(null, 'ws-clamp', ['agent-x', 'agent-y']).presetId).toBe('agent-x')
    const gone = resolveEffectiveSeat(null, 'ws-clamp', ['agent-y'])
    // 2026-12-16 用户拍板「没设默认预设时取第一枚启用预设」：降级到内置层不再等于不落座，
    // 而是落名单首枚（原口径 `presetId: null`＝内置层＝自动分派已随关键词腿退场）
    expect(gone).toMatchObject({
      presetId: 'agent-y',
      layer: 'builtin',
      seatSource: 'auto',
      stale: true,
      staleValue: 'agent-x',
    })
    expect(resolveEffectiveSeat(null, 'ws-clamp', null).presetId).toBe('agent-x')
    // 空数组＝「名单已到货且一枚可落座的都没有」→ 不绑（调用点用 `null` 表示「还没名单」，见 ①的 ws-plain）
    expect(resolveEffectiveSeat(null, 'ws-clamp', [])).toMatchObject({ presetId: null, stale: true })
    // 非串脏值：认不出来 → 内置层 + stale，且不改写已存值
    fakes.prefsService.writePluginValue(NAMESPACE, 'ws.ws-junk', { defaultSeat: 7 })
    expect(resolveEffectiveSeat(null, 'ws-junk')).toMatchObject({
      presetId: null,
      stale: true,
      staleValue: '7',
    })
    expect(row('ws-junk')).toEqual({ defaultSeat: 7 })
    // 空串按「未配置」读（写侧不落空串，同步回来的脏值不该吵用户）
    fakes.prefsService.writePluginValue(NAMESPACE, 'ws.ws-empty', { defaultSeat: '' })
    expect(resolveEffectiveSeat(null, 'ws-empty')).toMatchObject({
      presetId: null,
      layer: 'builtin',
      stale: false,
    })
    // 全链只读：脏值分支反复取数一个字节都不写
    const before = fakes.writes.length
    for (const ws of ['ws-junk', 'ws-empty', 'ws-clamp', 'ws-missing']) resolveEffectiveSeat(null, ws)
    expect(fakes.writes).toHaveLength(before)
  })

  test('⑤写侧只认非空串、同值短路；恢复内置在未配置时零写入', () => {
    const idle = fakes.writes.length
    writeWorkspaceDefaultSeat('ws-idle', null)
    writeWorkspaceDefaultSeat('ws-idle', '')
    expect(fakes.writes).toHaveLength(idle)
    expect(hasWorkspaceDefaultSeat('ws-idle')).toBe(false)
    writeWorkspaceDefaultSeat('ws-idle', 'agent-x')
    expect(hasWorkspaceDefaultSeat('ws-idle')).toBe(true)
    expect(readWorkspaceDefaultSeat('ws-idle')).toBe('agent-x')
    const before = fakes.writes.length
    writeWorkspaceDefaultSeat('ws-idle', 'agent-x')
    expect(fakes.writes).toHaveLength(before)
    // 作用域：只写自己那一行，既不动会话层也不动他区
    writeWorkspaceDefaultSeat('ws-other', 'agent-z')
    expect(readWorkspaceDefaultSeat('ws-idle')).toBe('agent-x')
    expect(
      Object.keys(fakes.prefsService.pluginValues(NAMESPACE)).filter((key) => key.startsWith('session.')),
    ).toEqual([])
    // 会话删除/换账号的收敛仍按前缀各扫各的，默认座位行随工作区删除一起清
    pruneWorkspaceDefaults(['ws-idle'])
    expect(readWorkspaceDefaultSeat('ws-other')).toBeNull()
    expect(readWorkspaceDefaultSeat('ws-idle')).toBe('agent-x')
  })

  /**
   * 1094 C-19 ⑤ 接过来的前缀隔离锁（原用例用 `writeWorkspaceDefaultMode` 铺行，1114 后改座位轴铺行）：
   * 两族键各扫各的，全局键与裸键谁都不动。
   */
  test('⑤b `ws.*` 与 `session.*` 互不越界，全局键与无前缀键谁都不清', () => {
    writeWorkspaceDefaultSeat('ws-gone', 'agent-x')
    writeWorkspaceDefaultSeat('ws-keep', 'agent-x')
    writeAgentContext('session-1', { presetId: 'agent-a', source: 'manual' })
    // 2026-12-13 默认值翻转后必须写 `false` 才落行（`true` 与默认值同值即短路）——本例要的是「盘上有全局键」
    writePromptOrganizeEnabled(false)
    fakes.prefsService.writePluginValue(NAMESPACE, 'last-used', 'ws-gone')
    const before = fakes.writes.length
    pruneWorkspaceDefaults(['ws-keep'])
    expect(fakes.writes.length).toBeGreaterThan(before)
    expect(row('ws-gone')).toBeUndefined()
    expect(resolveEffectiveSeat(null, 'ws-keep').layer).toBe('workspace')
    // 前缀隔离：`ws.` 的清理扫不到 `session.`，也扫不到没有前缀的全局键
    expect(fakes.prefsService.pluginValues(NAMESPACE)['session.session-1']).toMatchObject({
      presetId: 'agent-a',
    })
    expect(readPromptOrganizeEnabled()).toBe(false)
    expect(fakes.prefsService.pluginValues(NAMESPACE)['last-used']).toBe('ws-gone')
    // 幂等：再剪一次（被删区已不在）不追加写入
    const after = fakes.writes.length
    pruneWorkspaceDefaults(['ws-keep'])
    expect(fakes.writes).toHaveLength(after)
    // 会话剪枝不越界到工作区层（两条前缀各扫各的）
    pruneAgentContext([])
    expect(resolveEffectiveSeat(null, 'ws-keep').layer).toBe('workspace')
    expect(fakes.prefsService.pluginValues(NAMESPACE).promptOrganize).toBe(false)
  })

  /**
   * ⑥冷重载首帧的补算面（与已退场的形态轴 `hydratedComposerMode` 的让位条件同形）：默认座位要能自己走进
   * 新会话的第一帧，但只在「工作区已到 + 没手选过 + 本会话无记忆」那一档动手，且只在值真变时返回结果。
   */
  test('⑥水合补算只在无会话记忆、未手选、工作区已到且值真不同时返回；名单到货后按名单复夹', () => {
    writeWorkspaceDefaultSeat('ws-hydrate', 'agent-x')
    expect(hydratedAgentSeat('ws-hydrate', null, null, false, ['agent-x'])).toMatchObject({
      presetId: 'agent-x',
      layer: 'workspace',
      seatSource: 'manual',
    })
    // 让位 1：工作区号还没水合（首帧）→ 不猜
    expect(hydratedAgentSeat(null, null, null, false, ['agent-x'])).toBeNull()
    // 让位 2：本视图已手选过座位 → 绝不覆写
    expect(hydratedAgentSeat('ws-hydrate', null, null, true, ['agent-x'])).toBeNull()
    // 让位 3：会话行已记账（含手选「直接生成」的空 presetId）→ 会话层优先
    writeAgentContext('session-seat', { presetId: 'agent-y', source: 'manual' })
    expect(hydratedAgentSeat('ws-hydrate', 'session-seat', null, false, ['agent-x', 'agent-y'])).toBeNull()
    writeAgentContext('session-empty-seat', { presetId: '', source: 'manual' })
    expect(
      hydratedAgentSeat('ws-hydrate', 'session-empty-seat', 'agent-x', false, ['agent-x']),
    ).toBeNull()
    // 让位 4：现值已等于链值 → 不做无谓 setState（幂等）
    expect(hydratedAgentSeat('ws-hydrate', null, 'agent-x', false, ['agent-x'])).toBeNull()
    // 名单到货复夹：配过的座位不在目录可落座名单里 → 补算结果是「回到内置层＝名单首枚」并带失效提示
    // （2026-12-16 翻正：原口径「回到内置＝presetId null」随关键词腿退场作废）
    writeWorkspaceDefaultSeat('ws-hydrate', 'agent-gone')
    expect(hydratedAgentSeat('ws-hydrate', null, 'agent-gone', false, ['agent-x'])).toMatchObject({
      presetId: 'agent-x',
      layer: 'builtin',
      seatSource: 'auto',
      stale: true,
      staleValue: 'agent-gone',
    })
    // 名单未到货（null）那一轮不夹：先按存值补算，等目录到货再复夹（上一条）
    expect(hydratedAgentSeat('ws-hydrate', null, null, false, null)).toMatchObject({
      presetId: 'agent-gone',
      stale: false,
    })
    // 反面：什么都没配 → 链落内置层＝名单首枚；现值仍为 null 时这正是要补的那一算
    writeWorkspaceDefaultSeat('ws-hydrate', null)
    expect(hydratedAgentSeat('ws-hydrate', null, null, false, ['agent-x'])).toMatchObject({
      presetId: 'agent-x',
      layer: 'builtin',
      seatSource: 'auto',
      stale: false,
    })
    // 现值已是名单首枚 → 幂等，不做无谓 setState
    expect(hydratedAgentSeat('ws-hydrate', null, 'agent-x', false, ['agent-x'])).toBeNull()
    // 名单已到货且为空（全停用）→ 链值是 null，与现值同值 → 仍无副作用
    expect(hydratedAgentSeat('ws-hydrate', null, null, false, [])).toBeNull()
  })
})
