import { EXTERNAL_CONFIRM_POLICIES, type ExternalConfirmPolicy } from '@desktop/shared/ipc'
import { desktopBridge } from '@/runtime/adapters/electron/bridge'; import { prefsService, readLastWorkspace } from '@/services/prefs'; import { authStore } from '@/services/auth'
import {
  AUTH_TIER_IDS,
  BUILTIN_DEFAULT_TIER,
  authTierOf,
  authTierPolicyOverride,
  authTierSelectableId,
  defaultableAuthTiers,
  firstAuthTier,
  type AuthTierId,
  type AuthTierPolicyProduct,
} from '@/workspace/authTier'

/**
 * 1097 授权档位 L1-7 / L2-② / 第 33 轮落盘：接线批那句「落库面（prefs 键）仍未授权」自本批起作废——
 * 用户 2026-12-10 签字「排批落盘、兑现按工作区存」，两层都接进既有 prefs 通道（键布局见文末第 33 轮段）。
 *
 * 复用 `agent-context-prefs.ts` 同一条通道（`prefsService.readPluginValue / writePluginValue`，命名空间独立为
 * `soforge.authRunTier`）⇒ **零 DB 迁移、零新表、零新 IPC 频道**：`PluginPrefs.values` 的内层键是自由
 * `Record<string, unknown>`（`core/domain/prefs.ts` 原样透传），新命名空间属「命名空间内键布局」变更，
 * 老版本读到 `ws.*` / `session.*` 只当普通键透传，可回退。读链形状与降级口径一字未改（会话层 > 用户层 >
 * 内置层 > 注册表首项；坏值只让本层不生效、带 `stale` 提示、绝不回填），只是用户层从裸变量改成带作用域。
 *
 * 与模式轴的另一处刻意差异：档位是**授权**。L2-②（已授权 2026-12-09）后**读侧**接线已打通——
 * 生效档经 `authTierRunPolicy()` 解析成策略覆盖随运行启动载荷送宿主（`services/agents.ts` 的
 * `startAgentRun` → `agents:run`）；接线批原话「**写侧仍不落盘**」（prefs 键 `ws.<id>.defaultAuthTier` 属未授权
 * 的存储形状变更）已在第 33 轮改成写侧落盘（`ws.<id>.defaultAuthTier` + `session.<id>.tier`，各带一枚 `owner`），界面上的「未落盘」说明随之改成已存本机口径。
 *
 * 1097 第 18a 轮新增一条**运行期镜像**（不是落库）：写侧把档位解析出的策略值经
 * `confirm:set-external-policy` 推给宿主的进程内位，供没有会话 id 的外部技能链取档
 * （见下方 `pushExternalConfirmPolicy()`）。宿主位本身仍不落盘、不进 DB——本批落的是渲染层偏好，重启后由 `resetAuthTierMemory()` 的四条腿（挂载同步 / 登出 / 令牌过期 / 同机换账号）按当下作用域先载盘再重镜像，
 * `pruneSessionTiers()` 自己也会，宿主位不会停在刷新前的 `allow`。回收面五条腿一条没减：盘上行的可见性由 `owner` 过滤（登出后 uid 塌成空串 ⇒ 任何归属都配不上 ⇒ 生效链落回内置层 ⇒ 推 `ask`），删会话 / 删工作区由两条 prune 收盘。
 */

/** 会话层工作集：`sessionId → 档位`；第 33 轮起每次写都镜像到盘上 `session.<id>.tier`（文末落盘段），载盘点是 `hydrateAuthTierMemory()` */
const sessionTiers = new Map<string, AuthTierId>()
/** 无工作区作用域时的用户层退路（非桌面环境 / 未开任何工作区）；有作用域时这一层由盘上 `ws.<id>.defaultAuthTier` 承担，本标量不参与 */
let runtimeDefaultTier: AuthTierId | null = null; let pushedTier: AuthTierId | null = null // 最近一次推给宿主的档位：`pruneSessionTiers()` 据此判「被删掉的会话是否正是当前镜像值」，不做第二套判定

/** 生效默认值的落点层（`registry` 只在注册表把内置项删光时才走得到，与模式轴同一条四层链；`draft` 是 1113 加的第零层，只在没有会话时存在） */
export type EffectiveTierSource = 'draft' | 'session' | 'workspace' | 'builtin' | 'registry'

export interface EffectiveTierResolution {
  tier: AuthTierId
  /** 命中的层——设置页的「当前生效」徽章与芯片的说明都读这一枚 */
  source: EffectiveTierSource
  /** 存着的值被降级读过（`=true` 时 `staleValue` 有原始串）：只提示，不回填 */
  stale: boolean
  staleValue?: string
}

/** 会话层读侧：非可选档位（含表外串）按「本层没配」读 */
export function readSessionTier(sessionId: string | null | undefined): AuthTierId | null {
  if (!sessionId) return null
  return authTierSelectableId(sessionTiers.get(sessionId))
}

/** 会话层是否显式配过（未配过时「恢复默认」无意义，按钮置灰） */
export function hasSessionTier(sessionId: string | null | undefined): boolean {
  return Boolean(sessionId && sessionTiers.has(sessionId))
}

/**
 * 1097 第 18a 轮：把档位写侧的结果镜像给宿主的**外部技能链**位（MCP 等非应用内来源）。
 *
 * 为什么必须在这里推、而不是等运行载荷带过去：外部链的调用面没有会话 id
 * （`packages/harness-runtime/src/mcp.ts` 的请求上下文只有 `client / protocolVersion / signal`），
 * 生效链解析出的策略覆盖无处随载荷进宿主；且按 client 自报名分档被明文禁掉（自报名可伪造）。
 *
 * 三条口径：
 * ① **只推策略值，不推档位名**：值经 `authTierPolicyOverride()` 现算（注册表仍是唯一事实源，
 *    本函数不 switch 档名），协议面出现档名 = 词表越界，由 `protocol-auth-tier-terms` 串锁拦；
 * ② **只 `allow` 有意义**：非 `allow` 一律推 `ask`（= 逐次确认 = 现状），宿主位在 `ask` 时不注入
 *    任何覆盖值，判定核原链一字不动——`auto-approve` 那枚内置默认档因此**不会**静默外部框；
 * ③ **推送失败不记账**（第 29 轮 A2；原句「失败不改变本模块状态」在 `pushedTier` 上并不成立）：桥面缺失
 *    （非桌面环境、单测）在函数开头早退，IPC 落空则赋值不执行 ⇒ prune 按最后一次**成功**推送判镜像源。失败方向分两头（第 30 轮精确化）：**抬档**落空＝多问一次（保守，可被下一次成功推送自纠）；**回收**（推 `ask`）落空＝少问一次的 fail-open——宿主还停在 `allow`，而本模块内存与界面已回默认档；1106 AUTH-1 起协议面开了只读读回通道（`IPC.externalConfirmPolicyGet`，主进程 `app-ipc.ts` 的只读 handler 返回宿主位快照），复位/切账号重推路径（`verify = true`）在读成功结算后读回对账，失配或读回异常时只重推 `ask` 一次并清 `pushedTier`，不再只靠下一次成功推送纠正。
 *
 * 收在写侧而不在组件里推（芯片 / 设置页两处各写一次会造出第二真相源）。设置页那层也推：
 * `full-access` 的六语文案写的是「外部 AI 技能调用同样免应答」，而运行期默认层对**未单独选档的
 * 既有会话**同样生效（生效链会话层未命中即下探）——只认芯片当场会把那句文案写成假话。
 */
/** 1106 AUTH-1：读回与期望策略值对账；一致返回 `null`，否则返回非空说明串（只供判定与日志，不充作界面文案） */
export function policyMismatchOf(pushed: ExternalConfirmPolicy, readback: ExternalConfirmPolicy): string | null {
  if (pushed.policyOverride !== readback.policyOverride) {
    return `policyOverride 不一致：期望 ${pushed.policyOverride}，读回 ${readback.policyOverride}`
  }
  const expectedReason = pushed.policyReason ?? ''
  const actualReason = readback.policyReason ?? ''
  if (expectedReason !== actualReason) {
    return `policyReason 不一致：期望 ${expectedReason || '(空)'}，读回 ${actualReason || '(空)'}`
  }
  return null
}

/** 读回信封归一化：仅 `ok === true` 且 `policyOverride` 在既有值集内才算合法读回，其余一律按读回失败处理 */
function readbackPolicyOf(result: unknown): ExternalConfirmPolicy | null {
  if (!result || typeof result !== 'object') return null
  const envelope = result as { ok?: unknown; data?: unknown }
  if (envelope.ok !== true || !envelope.data || typeof envelope.data !== 'object' || Array.isArray(envelope.data)) {
    return null
  }
  const raw = envelope.data as { policyOverride?: unknown; policyReason?: unknown }
  if (
    typeof raw.policyOverride !== 'string' ||
    !(EXTERNAL_CONFIRM_POLICIES as readonly string[]).includes(raw.policyOverride)
  ) {
    return null
  }
  if (raw.policyReason !== undefined && typeof raw.policyReason !== 'string') return null
  const policyOverride = raw.policyOverride as ExternalConfirmPolicy['policyOverride']
  return raw.policyReason === undefined
    ? { policyOverride }
    : { policyOverride, policyReason: raw.policyReason }
}

function pushExternalConfirmPolicy(tier: AuthTierId, verify = false): void {
  const bridge = desktopBridge()
  if (!bridge) return
  const product = authTierPolicyOverride(tier)
  const value: ExternalConfirmPolicy =
    product.policyOverride === 'allow'
      ? { policyOverride: 'allow', ...(product.policyReason ? { policyReason: product.policyReason } : {}) }
      : { policyOverride: 'ask' }
  // 1097 第 29 轮 A2：记账搬进成功分支——落空的那次推送不得冒充「宿主已经是这一档」，否则 prune 的镜像源判定会比出不等、把永久免应答留在宿主里
  void bridge.setExternalConfirmPolicy(value).then(
    async () => {
      pushedTier = tier
      // 1106 AUTH-1：仅复位/切账号重推路径做读回对账；旧桥桩缺读方法时直接跳过，不额外重推
      if (!verify || typeof bridge.getExternalConfirmPolicy !== 'function') return
      let mismatch: string | null
      try {
        const readback = readbackPolicyOf(await bridge.getExternalConfirmPolicy())
        mismatch = readback ? policyMismatchOf(value, readback) : '读回值形状非法'
      } catch (error) {
        mismatch = `读回失败：${error instanceof Error ? error.message : String(error)}`
      }
      if (mismatch === null) return
      pushedTier = null
      console.warn(`[auth-tier] 外部确认策略读回对账失败，已重推逐次确认：${mismatch}`)
      // 只重推 `ask` 一次，不递归读回（避免循环重推）
      void bridge.setExternalConfirmPolicy({ policyOverride: 'ask' }).catch(() => undefined)
    },
    () => undefined,
  )
}

/** 传 null = 「恢复默认」：删键而非写 `null`，读侧与「从未改过」一致；同值重写**照旧镜像宿主**（理由见函数体内 R-1 那条） */
export function writeSessionTier(sessionId: string | null | undefined, tier: AuthTierId | null): void {
  if (!sessionId) return
  if (tier === null) {
    sessionTiers.delete(sessionId); dropStoredSessionTier(sessionId)
  } else {
    if (!authTierSelectableId(tier)) return
    // 1097 R-1（第 25 轮修）：这里曾有 `if (sessionTiers.get(sessionId) === tier) return` 的同值早退，已撤。宿主位是进程级单值、会被登出 / 换账号 / 删会话三条腿打回逐次确认，而本模块的会话内存与它同进程存活（只有刷新才清空）——早退把「宿主位已是该值」与「宿主位已被回收」混为一谈，令芯片上「重选同一档」这个唯一的重新授权入口不再推送：界面显示完全访问、外部技能链照旧逐次问（真机读数：判据 5(c) 的 `REPICK_SAME` 仍 ASKED，靠两跳抬档才回到 SILENT）。撤掉后同值写照旧走末尾推送：`Map.set` 本身幂等，省一次写入换不来正确性。写侧校验一字未松——表外值仍在上一行被拒收、不推。第 33 轮起会话档同时落盘（`session.<id>.tier`，见文末落盘段），但这条「同值写照旧推」的理由一字未变——盘上行只解决「刷新后还在不在」，宿主位照旧会被回收，重选同档仍是唯一的重新授权入口。
    sessionTiers.set(sessionId, tier); storeSessionTier(sessionId, tier)
  }
  pushExternalConfirmPolicy(resolveEffectiveTier(sessionId).tier)
}

/**
 * 1113 草稿层：还没 mint 出会话时（「新会话」草稿态）芯片读写这一枚。只活在本进程内存——不落盘、
 * 不进 `sessionTiers`，会话在 `WorkspaceView.tsx` 的 `ensureActiveSession()` 里诞生时由
 * `promoteDraftTierTo()` 原样转成那枚会话的会话档，之后按会话档走既有链。
 *
 * 立项理由：1097 把芯片闸在 `authTierSessionId` 之后（`WorkspaceComposer.tsx` 的 `{authTierSessionId ? (`），
 * 草稿态整枚不渲染 ⇒ 用户在「即将开始的这次运行」面前找不到三档入口；而把草稿直接写进工作区默认层
 * 会让输入框变成第二个「设置 › 通用」写点（一次选档改到后续所有会话），故取「随会话带走」。
 */
let draftTier: AuthTierId | null = null

/** 草稿层读侧：表外值按「没配」读，与会话层同一条口径 */
export function readDraftTier(): AuthTierId | null {
  return authTierSelectableId(draftTier)
}

/** 草稿层生效链：草稿档 > 既有四层（走到这条时会话层必然没有值） */
export function resolveDraftTier(): EffectiveTierResolution {
  const tier = readDraftTier()
  if (tier) return { tier, source: 'draft', stale: false }
  return resolveEffectiveTier(null)
}

/**
 * 草稿层写侧：校验与 `writeSessionTier` 同形（表外值拒收、不推镜像），写完照旧推宿主位——
 * 芯片显示什么，外部技能链就按什么应答，不留「界面已抬、判定核没抬」的中间态。
 */
export function writeDraftTier(tier: AuthTierId): void {
  const next = authTierSelectableId(tier)
  if (!next) return
  draftTier = next
  pushExternalConfirmPolicy(resolveDraftTier().tier)
}

/** 会话诞生时转交草稿档：没有草稿档就是纯 no-op（不写会话层、不推镜像），转交后清空以免下一枚会话继承上一枚的授权 */
export function promoteDraftTierTo(sessionId: string): void {
  const tier = readDraftTier()
  if (!tier) return
  draftTier = null
  writeSessionTier(sessionId, tier)
}

/** 原始会话层值（未过注册表）：生效链据此区分「没存」与「存了但认不出来」 */
function rawSessionTier(sessionId: string | null | undefined): unknown {
  return sessionId ? sessionTiers.get(sessionId) : undefined
}

function rawRuntimeDefault(): unknown {
  return tierScopeId() ? rawWorkspaceTier() : runtimeDefaultTier // 作用域（`readLastWorkspace(currentUserId())`）解析得到就读盘上行，解析不到就读进程内标量
}

/** 用户层读侧（第 33 轮起＝工作区盘上行优先）：非可选/不可作默认的档位按「未配置」读，盘上行与标量共用这一条校验 */
export function readWorkspaceDefaultTier(): AuthTierId | null {
  const tier = authTierSelectableId(rawRuntimeDefault())
  if (!tier) return null
  return authTierOf(tier)?.defaultable ? tier : null
}

/** 用户层是否显式配过（设置页「恢复内置默认」的置灰判据）；盘上的坏值也算「配过」，否则那枚坏行没有清除入口 */
export function hasWorkspaceDefaultTier(): boolean {
  const raw = rawRuntimeDefault(); return raw !== undefined && raw !== null
}

/** 传 null = 「恢复内置默认」：删盘上键而非写 `null`（与 `writeWorkspaceDefaultMode` 同形），作用域取不到才退回复位标量 */
export function writeWorkspaceDefaultTier(tier: AuthTierId | null): void {
  if (tier === null) {
    runtimeDefaultTier = null; dropStoredWorkspaceTier()
  } else {
    const next = authTierSelectableId(tier)
    if (!next || !authTierOf(next)?.defaultable) return
    if (tierScopeId()) storeWorkspaceTier(next); else runtimeDefaultTier = next // 有作用域就只认盘上行、标量不留影子——否则切到没配过的工作区会读到上一个工作区的档；无作用域（非桌面 / 未开窗）才退回进程内标量
  }
  pushExternalConfirmPolicy(resolveEffectiveTier(null).tier)
}

/** 会话删除 / 换账号后收敛（与 `pruneAgentContext` 同一条诚实口径：靠 prune，不靠「ULID 不相撞」搪塞）。第 23b 轮补一条：宿主位是**进程级单值**，若被删掉的会话正是当前镜像那一档，删完必须重镜像生效链默认层——否则唯一选了 `full-access` 的会话被删后，外部链会一直免应答下去。第 29 轮 B1 把这条例收严成「删完仍有存活会话持同一档就不重镜像」，B2/A2 之后镜像源按最后一次**成功**推送认定。第 33 轮落盘后同一条循环扫的是「内存键 ∪ 盘上键」；第 34 轮给它加两条闸：M-1 只删 `owner` 命中当下账号的盘上行（别账号的行不是本轮的对象），S-2 名单为空且盘上有行时整轮跳过（那是「名单取不到」不是「会话删光」）。 */
export function pruneSessionTiers(validSessionIds: Iterable<string>): void {
  const valid = new Set(validSessionIds) // 1097 第 34 轮 S-2：空名单不再读成「会话全被删光」——`WorkspaceView.tsx` 里 `applySessionDocs()` 体内那行 `pruneSessionTiers` 在无桥 / 工作区同步失败时传进来的就是 `[]`，照删会把盘上会话行抹光
  let droppedMirror = false; const storedIds = storedSessionTierIds(); if (!valid.size && storedIds.length) return // 名单为空 + 盘上有行 ⇒ 判「名单取不到」，整轮跳过（内存与盘都不动），等下一次拿到非空名单再收敛
  for (const sessionId of [...new Set([...sessionTiers.keys(), ...storedIds])]) if (!valid.has(sessionId)) { if (sessionTiers.get(sessionId) === pushedTier) droppedMirror = true; sessionTiers.delete(sessionId); dropOwnedSessionTier(sessionId) } // 1097 第 34 轮 M-1：内存键照删（本就是当下账号的工作集），盘上行只收 `owner === 当下 uid` 的那批——第 33 轮那句「盘上行的归属只是载盘过滤条件，不作为保留理由」是越界删别账号授权行的理由，已作废
  if (droppedMirror && ![...sessionTiers.values()].some((survivor) => survivor === pushedTier)) pushExternalConfirmPolicy(resolveEffectiveTier(null).tier) // 1097 第 29 轮 B1：删掉的那会话之外若仍有存活会话正持同一档，宿主位就不是被删空的，此时重镜像会把存活会话的档位冲掉（界面显示完全访问、外部链照旧逐次问）
}

/** 清空气味：登出/切账号与单测复位用（运行期层一并清掉；第 33 轮起这里还是**载盘点**——`hydrateAuthTierMemory()` 按当下 uid 把盘上行读回内存，uid 为空时什么都不载，于是登出腿仍然只剩「清空 + 重镜像」这一种效果） */
export function resetAuthTierMemory(): void {
  sessionTiers.clear()
  draftTier = null // 1113：草稿档与会话档同为「登出/换账号即回收」的运行期授权，不清会把上一个账号的选档带进新账号的草稿态芯片
  runtimeDefaultTier = null; hydrateAuthTierMemory() // 顺序要紧：先清内存、再载盘（只认当下归属），最后才按**默认链**推镜像——工作区默认档落盘后重启会照原样抬宿主位，而只配了会话档的框不会自动抬（宿主位是进程级单值，无会话作用域），那条档走运行载荷 `authTierRunPolicy(sessionId)`
  pushExternalConfirmPolicy(resolveEffectiveTier(null).tier, true)
}

/** 内存态规模（只在单测与取证里读，不参与判定） */
export function authTierMemorySize(): number {
  return sessionTiers.size
}

/**
 * 生效档位的唯一取数入口（会话层 > 工作区用户层 > 内置层 > 注册表首项）。
 * 纯读、无副作用；芯片、菜单、设置页与后续接线批一律经它，不各自拼链。
 *
 * `stale` 的口径与模式轴同一条（1089 B6）：「**存着值但这一层认不出来**」才提示，
 * 命中即降级到下一层，绝不改写内存里的原值。
 */
export function resolveEffectiveTier(sessionId: string | null | undefined): EffectiveTierResolution {
  const sessionRaw = rawSessionTier(sessionId)
  if (typeof sessionRaw === 'string' && sessionRaw) {
    const tier = authTierSelectableId(sessionRaw)
    if (tier) return { tier, source: 'session', stale: false }
    return { ...lowerTierLayers(), stale: true, staleValue: sessionRaw }
  }
  return lowerTierLayers()
}

/** 会话层以下三层（工作区用户层（盘上） > 内置层 > 注册表首项） */
function lowerTierLayers(): EffectiveTierResolution {
  const runtimeRaw = rawRuntimeDefault()
  if (typeof runtimeRaw === 'string' && runtimeRaw) {
    const tier = authTierSelectableId(runtimeRaw)
    if (tier && authTierOf(tier)?.defaultable) return { tier, source: 'workspace', stale: false }
    return { ...builtinTierLayer(), stale: true, staleValue: runtimeRaw }
  }
  return builtinTierLayer()
}

function builtinTierLayer(): EffectiveTierResolution {
  const builtin = authTierSelectableId(BUILTIN_DEFAULT_TIER)
  if (builtin && authTierOf(builtin)?.defaultable) return { tier: builtin, source: 'builtin', stale: false }
  const first = firstAuthTier()
  if (first) return { tier: first, source: 'registry', stale: false }
  return { tier: BUILTIN_DEFAULT_TIER, source: 'builtin', stale: true }
}

/** 设置页下拉的选项源（注册表 `defaultable` 项，加一行注册表 = 这里自动多一项） */
export function tierDefaultOptions(): AuthTierId[] {
  return defaultableAuthTiers().map((row) => row.id)
}

/**
 * 表外值的记账口径（单测与取证用）：`AUTH_TIER_IDS` 是本批的 id 全集，
 * 内存里出现集合外的值只可能是改表后的残值——读侧降级，写侧拒收（见 `writeSessionTier`）。
 */
export function isKnownAuthTier(value: unknown): boolean {
  return typeof value === 'string' && (AUTH_TIER_IDS as readonly string[]).includes(value)
}

/**
 * 1097 L2-②（已授权）：运行启动载荷用的边界产品——**会话生效档 → 策略覆盖**。
 *
 * 只出策略值与机器码 reason，档位名不出本文件、更不进协议（协议包出现档名 = 越界，串锁用例拦）。
 * 内置默认档 `auto-approve` 无覆盖值 ⇒ 产物是空对象 ⇒ 载荷零字段 ⇒ 判定核原链一字不动，
 * 这正是「未选档 = 行为与接线前完全一致」的反证依据。
 * 规划态的 `deny` 不从这里来：宿主 `planReadOnly()` 每调用现取规划态，R-07 优先级压过任何档位。
 */
export function authTierRunPolicy(sessionId: string | null | undefined): AuthTierPolicyProduct {
  return authTierPolicyOverride(resolveEffectiveTier(sessionId).tier)
}

/* ── 1097 第 33 轮 · 落盘层（本批新增，一律后置：上面 1–219 行的行位被文档引用闸锁定，插一行就漂一片锚） ──
 *
 * 键布局与参照轴 `agent-context-prefs.ts` 同形、命名空间独立：`soforge.authRunTier` 下
 * `session.<sessionId> = { tier, owner }`、`ws.<workspaceId> = { defaultAuthTier, owner }`。三条口径：
 * ① **只走既有 prefs 读写通道**（`prefsService.readPluginValue / writePluginValue`）⇒ 零 DB 迁移、零新表、
 *    零新 IPC 频道，属「命名空间内键布局」变更，老版本读到这些键只当普通键透传，可回退；
 * ② **写侧校验一字未松**：只有过了 `authTierSelectableId`（用户层再加 `defaultable`）的值才走到这里，
 *    表外值既不写内存也不写盘（见 `writeSessionTier` / `writeWorkspaceDefaultTier` 的上一行）；
 * ③ **回收靠归属与 prune，不靠「ULID 不相撞」搪塞**：行里带 `owner`，`hydrateAuthTierMemory()` 只认
 *    `owner === 当下 uid` 的行，登出后 uid 塌成空串 ⇒ 上一账号的行当场整体不可见 ⇒ 生效链落回内置层
 *    ⇒ 宿主位被打回逐次确认；删会话 / 删工作区再由两条 prune 把盘上孤儿行收走（第 34 轮 M-1：两条 prune 都只收当下归属的行，S-2：名单取不到时整轮跳过）。
 * 坏值（表外串、非对象行）一律按「本层没配」读，**绝不回填、绝不改写盘上原值**——与模式轴 1089 B6 同一条。
 */
const NAMESPACE = 'soforge.authRunTier'
const SESSION_PREFIX = 'session.'
const WS_PREFIX = 'ws.'
const TIER_FIELD = 'tier'
const DEFAULT_TIER_FIELD = 'defaultAuthTier'
const OWNER_FIELD = 'owner'

/** 与 `services/agents.ts:282` 同一条取法；不经 `agents.ts` 导入是为了避开「agents → 档位 → agents」的环 */
function currentUid(): string {
  return authStore.get().session?.user.id ?? ''
}

/** 用户层作用域指针：仍取 `apps/desktop/src/renderer/src/runtime/services/prefs.ts` 的 `readLastWorkspace`（1112 起本段挂在「通用」页，指针来源与被参照的模式轴设置节同日退场），取不到即「无作用域」 */
function tierScopeId(): string | null {
  return readLastWorkspace(currentUid())
}

function rowOf(key: string): Record<string, unknown> | null {
  const value = prefsService.readPluginValue(NAMESPACE, key)
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

/** 盘上行的归属判定：与当下 uid 同值才算本层配过（无登录态时两侧都是空串，与旧「进程级单变量」等价） */
function ownedRow(key: string): Record<string, unknown> | null {
  const row = rowOf(key)
  return row && row[OWNER_FIELD] === currentUid() ? row : null
}

/** 盘上出现过的会话 id（**含别的账号留下的行**）——`pruneSessionTiers` 据此连盘上键一起扫；第 34 轮 M-1 起扫描面不变、删除面收严：只删 `ownedRow()` 命中的行 */
function storedSessionTierIds(): string[] {
  return Object.keys(prefsService.pluginValues(NAMESPACE))
    .filter((key) => key.startsWith(SESSION_PREFIX))
    .map((key) => key.slice(SESSION_PREFIX.length))
    .filter(Boolean)
}

/** 会话档落盘（写侧已校验过）：`owner` 记当下 uid，未登录时记空串——那种行载不回来，只会被 prune 收走 */
function storeSessionTier(sessionId: string, tier: AuthTierId): void {
  prefsService.writePluginValue(NAMESPACE, SESSION_PREFIX + sessionId, {
    [TIER_FIELD]: tier,
    [OWNER_FIELD]: currentUid(),
  })
}

function dropStoredKey(key: string): void {
  if (prefsService.readPluginValue(NAMESPACE, key) === undefined) return
  prefsService.writePluginValue(NAMESPACE, key, undefined)
}

/** 恢复内置 = 删键而非写 `null`（与模式轴 `writeWorkspaceDefaultMode` 同形）：老版本读到该键缺失就是「未配置」 */
function dropStoredWorkspaceTier(): void {
  const scope = tierScopeId()
  if (scope) dropStoredKey(WS_PREFIX + scope)
}

/** 工作区默认档的盘上原值（未过注册表）：无作用域或归属不匹配都读成「本层没配」 */
function rawWorkspaceTier(): unknown {
  const scope = tierScopeId()
  if (!scope) return undefined
  return ownedRow(WS_PREFIX + scope)?.[DEFAULT_TIER_FIELD]
}

function storeWorkspaceTier(tier: AuthTierId): void {
  const scope = tierScopeId()
  if (!scope) return
  prefsService.writePluginValue(NAMESPACE, WS_PREFIX + scope, {
    [DEFAULT_TIER_FIELD]: tier,
    [OWNER_FIELD]: currentUid(),
  })
}

/** 会话行的删除入口（`writeSessionTier(null)` 与 `pruneSessionTiers` 共用）：同样只写 `undefined`，不留 `{}` 空行 */
function dropStoredSessionTier(sessionId: string): void {
  dropStoredKey(SESSION_PREFIX + sessionId)
}

/**
 * 载盘（`resetAuthTierMemory()` 的持久面）：把属于当下账号的会话行读回内存工作集。
 * 无登录态**不载盘**——登出腿 / 令牌过期腿要的就是「清空」，不是「清空后又把同一批行读回来」。
 * 表外串按「本层没配」跳过，盘上原值一字不动；坏行不会把宿主位抬起来，因为它进不了生效链。
 */
function hydrateAuthTierMemory(): void {
  const uid = currentUid()
  if (!uid) return
  for (const [key, value] of Object.entries(prefsService.pluginValues(NAMESPACE))) {
    if (!key.startsWith(SESSION_PREFIX)) continue
    const sessionId = key.slice(SESSION_PREFIX.length)
    const row = value && typeof value === 'object' ? (value as Record<string, unknown>) : null
    if (!sessionId || !row || row[OWNER_FIELD] !== uid) continue
    const tier = authTierSelectableId(row[TIER_FIELD])
    if (!tier) continue
    sessionTiers.set(sessionId, tier)
  }
}

/**
 * 第 33 轮 · 工作区默认档的回收面（与模式轴 `pruneWorkspaceDefaults` 同一条诚实口径，各扫各前缀、互不越界）。第 34 轮 M-1 把它改成**只收当下归属**的行：别账号的工作区默认档既载不进内存也进不了生效链，留着等它自己的账号回来收，本轮无权抹掉——第 33 轮那句「宁可丢一次设置，也不给换走的账号留一枚免应答默认档」不是口径，是越界删别人授权行的理由，已作废。
 * 同批再加两条闸：S-2 名单为空且盘上有行时整轮跳过（那是「名单取不到」不是「工作区删光」）；M-2 被删的那枚若正是当下作用域，默认层当场塌掉，收尾必须按新生效链重镜像一次宿主位。调用点是 `WorkspaceView.tsx` 里那两处工作区名单收敛。
 */
export function pruneWorkspaceTierDefaults(validWorkspaceIds: Iterable<string>): void {
  const valid = new Set(validWorkspaceIds)
  const owned = Object.keys(prefsService.pluginValues(NAMESPACE)).filter((key) => key.startsWith(WS_PREFIX) && ownedRow(key)) // M-1 的归属闸（`ownedRow` 与读侧同源：非对象行、空 uid 不同步的行都落不进来）
  if (!valid.size && owned.length) return // S-2 护栏：见 `pruneSessionTiers` 同一条
  let droppedScope = false
  for (const key of owned) {
    const workspaceId = key.slice(WS_PREFIX.length); if (!workspaceId || valid.has(workspaceId)) continue
    prefsService.writePluginValue(NAMESPACE, key, undefined); if (key === WS_PREFIX + (tierScopeId() ?? '')) droppedScope = true // M-2：命中当下作用域就记一笔
  } if (droppedScope) pushExternalConfirmPolicy(resolveEffectiveTier(null).tier) // 删完再推，顺序要紧：`resolveEffectiveTier` 得看到「盘上这行已经没了」才会落回内置层
}

/** 第 34 轮 M-1 · 带归属闸的会话行回收（只给 prune 用）：`owner` 不是当下 uid 的行留在盘上——它们载不进内存、进不了生效链，也不归本轮回收面对象 */
function dropOwnedSessionTier(sessionId: string): void {
  if (ownedRow(SESSION_PREFIX + sessionId)) dropStoredSessionTier(sessionId)
}

/** 第 34 轮 S-1 · 「当下有没有工作区作用域」的界面前置判据：无作用域时用户层只活在本进程（`runtimeDefaultTier`），设置页那句「按工作区存本机」不成立 ⇒ 界面必须分叉（见 `SettingsAuthTierSection`） */
export function hasTierScope(): boolean {
  return Boolean(tierScopeId())
}

/**
 * 第 34 轮 M-2 · 作用域指针动过之后重镜像默认层（回收面缺的那条触发腿）。
 *
 * 生效默认层自第 33 轮起随 `tierScopeId()` 变（`:113` 的读侧、`:247` 的作用域解析），但镜像的触发面原本只有
 * 四处：`:104` 芯片写、`:137` 设置页写、`:145` 会话 prune 重镜像、`:152` 复位。**工作区指针是第五个能改变
 * 生效链的输入**却没挂重镜像——`WorkspaceView.tsx` 的 `selectWorkspace()`（体内那枚工作区指针写点）与
 * 同文件「活动工作区不可见时自动切到首枚可见区」那条 effect 都不复位、不重推 ⇒ 从配了 `full-access` 的工作区切到未配的工作区，芯片与设置页都说
 * 「逐次确认」，宿主位仍停在上一工作区推上去的 `{ policyOverride: 'allow' }`，外部技能链继续免应答（fail-open）。
 *
 * 形制照模式轴同源做法（`WorkspaceView.tsx` 的 `clearThreadState()` 在换线程态时重取 `defaultComposerMode(activeWorkspaceIdRef.current)`）：
 * 谁动指针谁就地重取生效层。调用点是等行扩写，装配线源码锁见 `tests/renderer/auth-tier-storage.test.ts` 的 ⑤ 组（describe `:328`「落盘 ⑤」，七枚 needle 在 `:377` 那例；⑥ 组是效力层）。
 */
export function syncAuthTierMirror(): void {
  pushExternalConfirmPolicy(resolveEffectiveTier(null).tier)
}

