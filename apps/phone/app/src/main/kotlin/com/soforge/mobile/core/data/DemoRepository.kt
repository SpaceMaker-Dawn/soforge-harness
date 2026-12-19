package com.soforge.mobile.core.data

import com.soforge.mobile.core.data.seed.ApprovalSeed
import com.soforge.mobile.core.data.seed.ArtifactSeed
import com.soforge.mobile.core.data.seed.ModelSeed
import com.soforge.mobile.core.data.seed.NotificationSeed
import com.soforge.mobile.core.data.seed.RunSeed
import com.soforge.mobile.core.data.seed.SoforgeData
import com.soforge.mobile.core.llm.DeepSeekClient
import com.soforge.mobile.core.longtask.ArchivedArtifactRef
import com.soforge.mobile.core.longtask.GateOutcome
import com.soforge.mobile.core.longtask.GateRequest
import com.soforge.mobile.core.longtask.LONG_TASK_GATE_APPROVAL_POLICY
import com.soforge.mobile.core.longtask.LongTaskGate
import com.soforge.mobile.core.longtask.LongTaskGateDecision
import com.soforge.mobile.core.longtask.LongTaskPolicy
import com.soforge.mobile.core.longtask.LongTaskProjection
import com.soforge.mobile.core.longtask.PhoneDiskWriter
import com.soforge.mobile.core.longtask.PhoneLongTaskRunner
import com.soforge.mobile.core.longtask.PhoneWorkspaceStore
import com.soforge.mobile.core.longtask.ReconciledRun
import com.soforge.mobile.core.longtask.ReconciliationSummary
import com.soforge.mobile.core.longtask.RunnerCallbacks
import com.soforge.mobile.core.longtask.longTaskPolicyOf
import com.soforge.mobile.core.longtask.parsePhoneRunArchive
import com.soforge.mobile.core.longtask.phoneDocArtifact
import com.soforge.mobile.core.longtask.phoneRunArchiveJson
import com.soforge.mobile.core.longtask.phoneSessionId
import com.soforge.mobile.core.longtask.reconcileArchive
import com.soforge.mobile.core.model.AppNotification
import com.soforge.mobile.core.model.AppSettings
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.ApprovalStatus
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.ArtifactPreview
import com.soforge.mobile.core.model.ArtifactType
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.model.DocBlock
import com.soforge.mobile.core.model.PreviewKind
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.EnvProfile
import com.soforge.mobile.core.model.EnvStatus
import com.soforge.mobile.core.model.EnvTestResult
import com.soforge.mobile.core.model.EnvTestState
import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.LogLine
import com.soforge.mobile.core.model.LogTone
import com.soforge.mobile.core.model.ModelProfile
import com.soforge.mobile.core.model.MotionMode
import com.soforge.mobile.core.model.NotifAction
import com.soforge.mobile.core.model.NotifActionType
import com.soforge.mobile.core.model.NotifKind
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunOutcome
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.RunStep
import com.soforge.mobile.core.model.StepBody
import com.soforge.mobile.core.model.StepState
import com.soforge.mobile.core.model.SummaryMetric
import com.soforge.mobile.core.model.SummaryTone
import com.soforge.mobile.core.model.TierId
import com.soforge.mobile.core.model.TickerRole
import com.soforge.mobile.core.model.TickerSegment
import com.soforge.mobile.core.model.ThemeMode
import com.soforge.mobile.core.model.Workspace
import com.soforge.mobile.core.util.shortOf
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap

/**
 * 演示数据实现（§4.9 / §6.1）。
 *
 * **状态形制**：与 js 的 `state` 同构——一枚不可变 [Snapshot]（运行 / 审批 / 产物 / 通知）
 * 加一枚 [settingsState]（8 键偏好全镜像，其中 4 键由存储回流）。复合更新都在 [gate] 内完成：
 * `MutableStateFlow.update` 只保原子替换、保不住「读旧值 → 派生 → 写新值」，故用互斥锁而不是 CAS。
 * 偏好里 theme/motion/end/modelApiKey 由 [SettingsStore] 回流进来（`settings()` 因此是**镜像**而非直读存储，
 * 首帧取 [AppSettings] 默认值 = 原型首启的 dark / full / mobile）。
 *
 * **运行期态不进数据类**（§4.5 裁定 2）：
 * · [queues] / [pumpJobs] ↔ `run.queue` + `run._timer`（js/flows.js:20-49）
 * · [stepSeq] ↔ `run.seq`（js/flows2.js:739 在初始化时把它设成 **100**，种子步骤 id 另有其名）
 * · [timerStartedAtMap] ↔ `run.timerStartedAt`；「当前已用时」由
 *   [com.soforge.mobile.core.state.elapsedLabel] 现算（js/core.js:53-59 的 `getElapsed`）
 * · [pausedFrom] ↔ `run.pausedFrom`（js/flows2.js:426）
 * · [idSeq] ↔ `state.ui.seq`（js/core.js:41，审批与通知 id 的自增段）
 *
 * ⚠ 骨架期三处**有意的欠账**（README 同步登记，不在这里悄悄补成真功能）：
 * 1. **`simulateImageRun / WriteRun / OpsRun` 未移植**（js/flows2.js:15-360 的逐步文案表）。
 *    [startSimulation] 因此只泵队列、不投放步骤：新发起的运行停在「任务指令」那一步，**不会假装推进**。
 * 2. **`SEED_CFG` 逐枚文案表未移植**（js/flows.js:206 起）。放行后的步骤工具名与总结卡文字
 *    改由审批自身字段派生，[finishRunLocked] 取 js 的**兜底字面串**（`:143-147` / `:168-171`）。
 * 3. **`createRunArtifacts` 产物工厂未移植**（js/core.js:115-215）：`finishRun` 的 `ensureArtifacts`
 *    分支留空，运行完成**不新增产物**；产物页只读 [ArtifactSeed] 的 13 枚种子。
 *
 * @param scope 宿主（Application）级作用域，定时器都挂在它下面；取消即全停。
 * @param nowMillis 墙钟注入点——单测可替换，生产用 [System.currentTimeMillis]。
 */
class DemoRepository(
    private val settingsStore: SettingsStore,
    private val scope: CoroutineScope,
    private val phoneWorkspaceStore: PhoneWorkspaceStore,
    private val nowMillis: () -> Long = System::currentTimeMillis
) : SoforgeRepository {

    private data class Snapshot(
        val runs: List<Run>,
        val approvals: List<Approval>,
        val artifacts: List<Artifact>,
        val notifications: List<AppNotification>
    )

    private data class Queued(val delayMillis: Long, val action: suspend () -> Unit)

    private val gate = Mutex()
    private val snapshot = MutableStateFlow(bootSnapshot())
    private val settingsState = MutableStateFlow(AppSettings(theme = settingsStore.fallbackTheme))

    /** 手机本地工作区（"手机作为工作区"档）：由 [PhoneWorkspaceStore] 扫描/新建的目录映射。 */
    private val phoneWorkspacesState = MutableStateFlow(phoneWorkspaceStore.listWorkspaces())

    /** 手机侧长任务投影（runId → SessionProjection.longTask 等价物）。 */
    private val longTaskState = MutableStateFlow<Map<String, LongTaskProjection>>(emptyMap())

    /** 手机侧真实运行的协程句柄（停止运行时可取消）。 */
    private val runnerJobs = mutableMapOf<String, Job>()

    /** 真实运行追加步骤时的 id 序列（与种子运行的 stepSeq 分轴，避免撞号）。 */
    private val liveStepSeq = java.util.concurrent.atomic.AtomicInteger(500)

    /**
     * 运行归档的唯一磁盘落点（1130 B1）：单线程串行 + 同键合并，写失败只计数不打断链路。
     * 归档键是 `runId`，载荷在持锁处算好，磁盘线程不读内存快照。
     */
    private val diskWrites = PhoneDiskWriter(phoneWorkspaceStore)

    /** 最近一次对账的读数（订阅面见 [SoforgeRepository.reconciliation]）。 */
    private val reconciliationState = MutableStateFlow(ReconciliationSummary())

    /**
     * 在途确认门的等待位（approvalId → 回执）：runner 挂起在 [PhoneLongTaskRunner] 的 `onGate`，
     * 三态收尾按 id 唤醒。放 `ConcurrentHashMap` 而不是普通 Map——`stopRun` 会从别的协程批量清理，
     * 且清理与写入可能交错（[gate] 覆盖不到 `Deferred.complete` 的幂等性之外的场景）。
     */
    private val gateDecisions = ConcurrentHashMap<String, CompletableDeferred<GateOutcome>>()

    /** 对账去重位：同一「端 × 工作区」在 [RECONCILE_DEDUPE_MS] 内只扫一次盘。 */
    private var lastReconcileEnd: EndKind? = null
    private var lastReconcileWorkspace: String? = null
    private var lastReconcileAt = 0L

    private val queues = mutableMapOf<String, ArrayDeque<Queued>>()
    private val pumpJobs = mutableMapOf<String, Job>()
    private val stepSeq = mutableMapOf<String, Int>()
    private val timerStartedAtMap = mutableMapOf<String, Long>()
    private val pausedFrom = mutableMapOf<String, RunStatus>()
    private var idSeq = 0

    init {
        applySeedRuntime()
        scope.launch {
            settingsStore.settings.collect { persisted ->
                gate.withLock {
                    val merged = settingsState.value.copy(
                        theme = persisted.theme,
                        motion = persisted.motion,
                        end = persisted.end,
                        // 第 4 枚回流键：冷启动把本机存的密钥映进快照（不进任何日志串）
                        modelApiKey = persisted.modelApiKey,
                        // 第 5 枚回流键（1130 B1）：上次选中的工作区；空串或越池由 ensureWorkspaceInPool 归位
                        workspaceId = persisted.workspaceId
                    )
                    settingsState.value = ensureWorkspaceInPool(merged)
                }
                // 偏好回流后按真盘对账一次（冷启动 / 切端 / 切工作区共用这条链）
                reconcileFromDisk()
            }
        }
    }

    /**
     * `initCore`（js/flows2.js:735-742）里对每枚种子运行的三步：`run.seq = 100`、
     * 清空队列/定时器、**running / waiting_approval 且未计时则补 `timerStartedAt = now`**。
     * （同文件的 `state.ui.animatedSteps.add(s.id)` 不移植：Compose 的新步骤入场动画由
     *   节点新增本身触发，没有「首屏不重播」这个副作用面——已登记在 README。）
     */
    private fun applySeedRuntime() {
        pumpJobs.values.forEach { it.cancel() }
        pumpJobs.clear()
        queues.clear()
        timerStartedAtMap.clear()
        pausedFrom.clear()
        stepSeq.clear()
        snapshot.value.runs.forEach { run ->
            stepSeq[run.id] = 100
            if (run.status == RunStatus.Running || run.status == RunStatus.WaitingApproval) {
                timerStartedAtMap[run.id] = nowMillis()
            }
        }
    }

    private fun bootSnapshot(): Snapshot = Snapshot(
        runs = RunSeed.RUN_ORDER.mapNotNull { RunSeed.RUN_BY_ID[it] },
        approvals = ApprovalSeed.APPROVALS,
        artifacts = ArtifactSeed.ARTIFACTS,
        notifications = NotificationSeed.NOTIFICATIONS
    )

    /* ---------------- 订阅面（14 枚） ---------------- */

    /**
     * 预设订阅：**按端锁定**（2026-12-18 真实接入批；锁定方向在 1130 C3-① 按用户裁定翻正）。
     * · 手机作为工作区（`EndKind.Mobile`）：**排除**需要 ComfyUI 的预设（[Preset.requiresComfy]）——
     *   手机不集成 ComfyUI，留在面上就是一张「点了必失败」的入口，违反「不提供点了才失败的入口」红线；
     *   写作 / 数据 / 运营类预设仍可用，其中带图像工具的预设由执行面明确拒调用并引导落文件（§12 已实测）。
     * · PC 作为工作区（`EndKind.Pc`）：手机是遥控端，预设面 = PC 会话可用面；真实 PC 桥接未落码，
     *   因此本档暂不过滤（登记见 1130 方案评估 D-06 与 `docs/VERSION-NEXT-BACKLOG.md`）。
     */
    override fun presets(): Flow<List<Preset>> =
        settingsState.map { s -> presetsFor(s.end) }.distinctUntilChanged()

    /** 对应 `PRESET_BY_ID`（js/data.js:363），同样受端锁定约束。 */
    override fun preset(id: String): Flow<Preset?> =
        settingsState.map { s -> presetsFor(s.end).firstOrNull { it.id == id } }.distinctUntilChanged()

    /** 1130 C3-①：手机档取「不需要 ComfyUI」的预设（上一批是 `filter { it.requiresComfy }`，方向相反）。 */
    private fun presetsFor(end: EndKind): List<Preset> =
        if (end == EndKind.Mobile) SoforgeData.PRESETS.filterNot { it.requiresComfy } else SoforgeData.PRESETS

    /**
     * 列表顺序即 `runOrder`（新发起的运行插到头部，js/flows2.js:606）。
     * 1130 B1：按「端 × 当前工作区」过滤——[Run.workspaceId] 为空的是种子 / PC 档运行、恒可见，
     * 手机本地运行只在所属工作区可见（切工作区不再互相穿插）。
     */
    override fun runs(): Flow<List<Run>> =
        combine(snapshot, settingsState) { s, st -> s.runs.filter { visibleInContext(it, st) } }.distinctUntilChanged()

    /** 按 id 直取**不过滤**上下文：路由跳转与确认门处置都要能命中在途/别档的运行。 */
    override fun run(id: String): Flow<Run?> =
        snapshot.map { s -> s.runs.firstOrNull { it.id == id } }.distinctUntilChanged()

    /**
     * 待办面**不按工作区过滤**（1130 裁定）：确认门卡跨上下文必须可处置，
     * 否则用户切到 PC 档时手机侧在途的门会永远挂着（运行停在 waiting_approval 无人应答）。
     */
    override fun approvals(): Flow<List<Approval>> = snapshot.map { it.approvals }.distinctUntilChanged()

    /** `pendingApprovals()`（js/core.js:60）。 */
    override fun pendingApprovals(): Flow<List<Approval>> =
        snapshot.map { s -> s.approvals.filter { it.status.isPending } }.distinctUntilChanged()

    /**
     * 新→旧（产物由 `unshift` 保序，§4.7）。
     * 1130 B1：产物随所属运行一起受「端 × 工作区」过滤——对账时已按盘取舍，这里不再放开别的目录。
     */
    override fun artifacts(): Flow<List<Artifact>> =
        combine(snapshot, settingsState) { s, st ->
            s.artifacts.filter { a ->
                a.runId.isEmpty() || s.runs.any { it.id == a.runId && visibleInContext(it, st) }
            }
        }.distinctUntilChanged()

    /** §8 D-19 的唯一读法：按 [Artifact.runId] 反查，不读 `Run.artifacts`。 */
    override fun artifactsOf(runId: String): Flow<List<Artifact>> =
        snapshot.map { s -> s.artifacts.filter { it.runId == runId } }.distinctUntilChanged()

    override fun notifications(): Flow<List<AppNotification>> =
        snapshot.map { it.notifications }.distinctUntilChanged()

    /** `unreadCount()`（js/core.js:62）。 */
    override fun unreadCount(): Flow<Int> =
        snapshot.map { s -> s.notifications.count { !it.read } }.distinctUntilChanged()

    /**
     * **端过滤的唯一落点**（§5.4）：
     * · 手机端＝手机本地工作区目录（真实目录映射，`soforge-harness/projectN`）；
     * · PC 端＝PC 工作区（遥控端候选池，种子数据；真实同步待 PC 桥接批）。
     */
    override fun workspaces(end: EndKind): Flow<List<Workspace>> =
        if (end == EndKind.Mobile) phoneWorkspacesState
        else staticFlow(workspacePool(end))

    /**
     * 环境面按端取真值（1130 C3-②），不再回静态种子：
     * · `comfy`——手机不集成 ComfyUI（`AGENTS.md` 红线：本机能力只在本机宿主），恒 `limited`；
     * · `model`——看本机是否已填 API Key（只读**布尔**，密钥本身不经订阅面外流）；
     * · `workspace`——手机档看目录真实可写，PC 档看候选池非空（桥接未落码，登记在案）；
     * · `publish`——远端发布不在本批手机侧范围，沿用种子口径（恒 limited，§10 判据 13）。
     *
     * `EnvStatus` 闭集只有 online / limited（§4.9），故「不可用」落 `limited` 而不新增枚举值。
     */
    override fun envs(): Flow<List<EnvProfile>> =
        combine(settingsState, phoneWorkspacesState) { s, pool -> envsFor(s, pool) }.distinctUntilChanged()

    private fun envsFor(settings: AppSettings, phonePool: List<Workspace>): List<EnvProfile> =
        SoforgeData.ENVS.map { env ->
            val next = when (env.id) {
                EnvId.Comfy -> EnvStatus.Limited to
                    if (settings.end == EndKind.Pc) "PC 端 ComfyUI · 同步通道未落码" else "手机不集成 · 出图请在 PC 端"
                EnvId.Model -> if (settings.modelApiKey.isBlank()) EnvStatus.Limited to "未配置 API Key" else EnvStatus.Online to "DeepSeek · 手机直连"
                EnvId.Workspace -> if (workspaceReachable(settings, phonePool)) EnvStatus.Online to "工作区可读写" else EnvStatus.Limited to "存储授权受限"
                EnvId.Publish -> env.status to env.statusLabel
            }
            env.copy(status = next.first, statusLabel = next.second)
        }

    /** 当前端的工作区是否真的可用：手机档要目录在场且可写，PC 档要候选池非空。 */
    private fun workspaceReachable(settings: AppSettings, phonePool: List<Workspace>): Boolean =
        if (settings.end == EndKind.Mobile) {
            phonePool.any { it.id == settings.workspaceId } && phoneWorkspaceStore.isWorkspaceWritable(settings.workspaceId)
        } else {
            SoforgeData.WORKSPACES.any { it.end == settings.end }
        }

    /** 演示模型清单（4 枚，另档建 seed，不属 `SoforgeData` 的生成面）。 */
    override fun models(): Flow<List<ModelProfile>> = staticFlow(ModelSeed.MODELS)

    override fun settings(): StateFlow<AppSettings> = settingsState

    private fun <T> staticFlow(value: T): Flow<T> = MutableStateFlow(value)

    private fun workspacePool(end: EndKind): List<Workspace> {
        if (end == EndKind.Mobile) return phoneWorkspacesState.value.ifEmpty { phoneWorkspaceStore.listWorkspaces() }
        val pool = SoforgeData.WORKSPACES.filter { it.end == end }
        return pool.ifEmpty { SoforgeData.WORKSPACES.take(1) }
    }

    /** js/core.js:45：当前工作区不属于该端候选池时落到该端首枚。 */
    private fun ensureWorkspaceInPool(settings: AppSettings): AppSettings {
        val pool = workspacePool(settings.end)
        return if (pool.any { it.id == settings.workspaceId }) settings else settings.copy(workspaceId = pool.first().id)
    }

    /* ---------------- 发起与模拟 ---------------- */

    /**
     * 对应 `launchCreate`（js/flows2.js:576-616）。空目标在原型是**界面错误态**
     * （`state.ui.createError` + 焦点回填 + Toast），不该沉到数据层，故这里直接抛：
     * 发起页必须先挡住空目标（§10 判据 9）。长度按 js 的 `clip(goal, 240)` **截断**而非拒绝
     * （输入框自己限长，§9 Q-03），空白折叠同 `replace(/\s+/g, ' ')`。
     */
    override suspend fun createRun(draft: CreateDraft): Run {
        val goal = draft.goal.replace(Regex("\\s+"), " ").trim().take(CreateDraft.GOAL_MAX_CHARS)
        require(goal.isNotEmpty()) { "createRun 需要非空目标（空目标是发起页错误态）" }
        val preset = SoforgeData.PRESET_BY_ID[draft.presetId] ?: SoforgeData.PRESETS.first()
        // CreateDraft 无 flow 字段（原型的 d.flow 恒由预设带出），故直接取 preset.flow。
        val flow = SoforgeData.FLOW_BY_ID[preset.flow] ?: SoforgeData.FLOWS.first()
        val env = SoforgeData.ENV_BY_ID[draft.envId] ?: SoforgeData.ENVS.first()
        val phoneMode = settingsState.value.end == EndKind.Mobile
        val policy = longTaskPolicyOf(preset.id)
        val id = "run-" + nowMillis().toString(36) + (10..99).random()
        val created = Run(
            id = id,
            title = titleFrom(goal),
            agent = preset.id,
            env = env.id,
            envLabel = env.name,
            approvalMode = draft.approvalMode,
            status = RunStatus.Running,
            outcome = null,
            elapsedSec = 0,
            doneSteps = 0,
            // 手机本地长任务：分母＝该预设的回合预算 maxTurns（进度条随真实回合推进）；其余沿用字面 6
            totalSteps = if (phoneMode) policy.maxTurns else 6,
            goal = goal,
            createdAtLabel = "刚刚",
            timeDivider = "今天 · 刚刚",
            ticker = tickerOf(if (flow.id == FlowKind.Image) "comfy" else "model", "启动中…"),
            quickReplies = emptyList(),
            artifacts = emptyList(),
            steps = emptyList(),
            flow = flow.id,
            tier = draft.tier,
            notifyOnFinish = draft.notify,
            // 1130 B1：只有手机档运行绑定手机本地工作区；PC 档留空串＝不归档、不被「端 × 工作区」过滤隐藏。
            workspaceId = if (phoneMode) settingsState.value.workspaceId else "",
            // 归档重建要靠它取预设名与长任务策略声明（`agent` 同值，但语义是「展示外键」）。
            presetId = preset.id,
            startedAt = nowMillis()
        ).let { run ->
            run.copy(steps = run.steps + promptStep(run, goal, followup = false, at = "现在"))
        }
        gate.withLock {
            stepSeq[id] = 0
            snapshot.value = snapshot.value.copy(runs = listOf(created) + snapshot.value.runs)
            timerStartedAtMap[id] = nowMillis()
        }
        if (phoneMode) {
            // 手机作为工作区：手机直接调远端模型（deepseek-flash）执行 Agent Long Task Spec 长任务
            launchPhoneRun(created, preset, policy)
        } else {
            startSimulation(id, flow.id)
        }
        return created
    }

    /**
     * 骨架期占位（类注释欠账 1）：只泵队列、不投放步骤。
     * 真移植时这里按 js 的 `simulate*Run` 逐条 `enqueueLocked(delay) { … }`。
     */
    override suspend fun startSimulation(runId: String, flow: FlowKind) {
        gate.withLock { pumpLocked(runId) }
    }

    /**
     * `sendFollowup`（js/flows2.js:376-390）：追加 prompt 步并泵一次。
     *
     * 1130 B1/B4 分流：手机本地运行若**已无活跃 runner**（进程重启后从归档恢复的 `paused`、
     * 或被停掉的），追加指令就是「接着跑」——按同一 `runId` 重新拉起执行面，
     * 它会读本运行自己的台账接档（已 `done` 的单元不重做）。种子 / PC 档沿用模拟队列泵。
     */
    override suspend fun sendFollowup(runId: String, text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        val resume = gate.withLock {
            mutateRun(runId) { run -> run.copy(steps = run.steps + promptStep(run, trimmed, followup = true, at = "现在")) }
            val run = snapshot.value.runs.firstOrNull { it.id == runId } ?: return@withLock null
            if (isPhoneRun(run) && runnerJobs[runId]?.isActive != true) {
                val goal = (run.goal + " ／ 追加指令：" + trimmed).take(CreateDraft.GOAL_MAX_CHARS)
                mutateRun(runId) {
                    it.copy(
                        goal = goal,
                        status = RunStatus.Running,
                        outcome = null,
                        nextAction = null,
                        ticker = tickerOf("model", "从台账接档继续")
                    )
                }
                snapshot.value.runs.first { it.id == runId }
            } else {
                pumpLocked(runId)
                null
            }
        }
        if (resume == null) return
        val preset = SoforgeData.PRESET_BY_ID[resume.presetId.ifBlank { resume.agent }] ?: return
        launchPhoneRun(resume, preset, longTaskPolicyOf(preset.id))
    }

    /* ---------------- 审批三态 ---------------- */

    /**
     * 放行（`approveFlow`，js/flows.js:106-135）。延迟档位逐字取 js：**420 / 1500 / 900**
     * （`cfg.step2` 的 1200 那档属于双工具链的定制流程，随欠账 2 一并延后）。
     * 步骤正文由审批的 `commands` / `paramJson` 派生（[approvalBody]），不新造内容。
     */
    override suspend fun approve(id: String) {
        val plan = gate.withLock {
            val apr = snapshot.value.approvals.firstOrNull { it.id == id } ?: return
            if (!apr.status.isPending) return
            val run = snapshot.value.runs.firstOrNull { it.id == apr.runId } ?: return
            // 1130 C1：单元边界确认门不走模拟执行链，直接把裁决交回挂起的执行面。
            if (apr.policy == LONG_TASK_GATE_APPROVAL_POLICY) {
                resolveGateLocked(apr, LongTaskGateDecision.Allow, null)
                return
            }
            beginResolutionLocked(id, ApprovalStatus.Approved, note = null)
            // approveFlow:109 显式把运行拉回 running，否则 pump 的前置判据不成立。
            mutateRun(run.id) { it.copy(status = RunStatus.Running) }
            apr to run.id
        }
        val apr = plan.first
        val runId = plan.second
        val toolLabel = "${apr.riskLabel} · ${apr.title}"
        val body = approvalBody(apr)
        gate.withLock {
            enqueueLocked(runId, 420L) {
                gate.withLock {
                    mutateRun(runId) { run ->
                        run.copy(steps = run.steps + activeTool(run, toolLabel, "已按确认执行", body))
                    }
                }
            }
            enqueueLocked(runId, 1500L) {
                gate.withLock {
                    mutateRun(runId) { run ->
                        run.copy(
                            steps = closeActiveTool(run.steps, "0.9s", "执行完成"),
                            doneSteps = (run.doneSteps + 1).coerceAtMost(run.totalSteps)
                        )
                    }
                }
            }
            enqueueLocked(runId, FINAL_DELAY_MS) {
                gate.withLock {
                    finishRunLocked(
                        runId,
                        outcome = RunOutcome.Done,
                        neutral = false,
                        kicker = "DELIVERED",
                        title = "已按确认完成",
                        desc = "审批放行的操作已执行，产物与现场都已落定。",
                        metrics = listOf(SummaryMetric("shield", "已放行"), SummaryMetric("folder", apr.riskLabel))
                    )
                }
            }
            pumpLocked(runId)
        }
    }

    /** 拒绝（`rejectFlow`，js/flows.js:137-149）：不落新步骤，直接进停止终态。 */
    override suspend fun reject(id: String) {
        val runId = gate.withLock {
            val apr = snapshot.value.approvals.firstOrNull { it.id == id } ?: return
            if (!apr.status.isPending) return
            val run = snapshot.value.runs.firstOrNull { it.id == apr.runId } ?: return
            // 1130 C1：确认门拒绝只裁掉这一步（单元计 skipped），不把整条运行强推进停止终态。
            if (apr.policy == LONG_TASK_GATE_APPROVAL_POLICY) {
                resolveGateLocked(apr, LongTaskGateDecision.Deny, null)
                return
            }
            beginResolutionLocked(id, ApprovalStatus.Rejected, note = null)
            run.id
        }
        gate.withLock {
            finishRunLocked(
                runId,
                outcome = RunOutcome.Stopped,
                neutral = true,
                kicker = "STOPPED",
                title = "已按你的决定停下",
                // flows.js:144 的兜底串逐字
                desc = "没有执行这一步，已生成的产物与现场都保留着。",
                metrics = listOf(SummaryMetric("shield", "未执行"), SummaryMetric("folder", "工作区")),
                quickReplies = listOf("调整目标后重试", "查看已有产物")
            )
        }
    }

    /** 修改后执行（`modifyFlow`，js/flows.js:151-174）：延迟 **520 / 1250**。 */
    override suspend fun modify(id: String, note: String) {
        val runId = gate.withLock {
            val apr = snapshot.value.approvals.firstOrNull { it.id == id } ?: return
            if (!apr.status.isPending) return
            val run = snapshot.value.runs.firstOrNull { it.id == apr.runId } ?: return
            // 1130 C1：「改后再来」＝本单元这一步不写盘，执行面收回到 running 等下一轮指令。
            if (apr.policy == LONG_TASK_GATE_APPROVAL_POLICY) {
                resolveGateLocked(apr, LongTaskGateDecision.Modify, note)
                return
            }
            beginResolutionLocked(id, ApprovalStatus.Modified, note = note)
            mutateRun(run.id) { it.copy(status = RunStatus.Running) }
            // flows.js:156：把修改说明作为追加指令回显在时间线上
            mutateRun(run.id) { r -> r.copy(steps = r.steps + promptStep(r, "按你的修改执行：$note", followup = true, at = "现在")) }
            run.id
        }
        gate.withLock {
            enqueueLocked(runId, 520L) {
                gate.withLock {
                    mutateRun(runId) { run ->
                        run.copy(steps = run.steps + activeTool(
                            run, "按说明调整", "按说明调整：$note",
                            StepBody.LogLines(listOf(
                                LogLine(LogTone.Dim, "\$ soforge run"),
                                LogLine(LogTone.Ok, "✓ 已按修改说明调整执行范围")
                            ))
                        ))
                    }
                }
            }
            enqueueLocked(runId, 1250L) {
                gate.withLock {
                    mutateRun(runId) { run ->
                        run.copy(
                            steps = closeActiveTool(run.steps, "0.8s", "已按修改执行"),
                            doneSteps = (run.doneSteps + 1).coerceAtMost(run.totalSteps)
                        )
                    }
                    finishRunLocked(
                        runId,
                        outcome = RunOutcome.Modified,
                        neutral = false,
                        kicker = "MODIFIED",
                        title = "已按修改完成",
                        // flows.js:169 的原式是「按照你的说明：note。」+ mv.desc/cfg.desc，此处只落前句（欠账 2）
                        desc = "按照你的说明：$note。",
                        metrics = emptyList(),
                        quickReplies = listOf("查看产物", "继续原计划")
                    )
                }
            }
            pumpLocked(runId)
        }
    }

    /**
     * 决策落库的公共前置（`beginResolution`，js/flows.js:70-80）：
     * 写 `status / resolvedAt / note` → 关联审批通知置已读 → 「暂停中则回 running 并续计时，
     * 否则只在**未计时**时补一次 startElapsed」。
     */
    private fun beginResolutionLocked(id: String, status: ApprovalStatus, note: String?) {
        val apr = snapshot.value.approvals.first { it.id == id }
        val runId = apr.runId
        snapshot.value = snapshot.value.copy(
            approvals = snapshot.value.approvals.map {
                if (it.id != id) it else it.copy(status = status, resolvedAt = "刚刚", note = note ?: it.note)
            }
        )
        markNotifForApprovalReadLocked(id)
        val run = snapshot.value.runs.first { it.id == runId }
        if (run.status == RunStatus.Paused) {
            mutateRun(runId) { it.copy(status = pausedFrom.remove(runId) ?: RunStatus.Running) }
            startElapsedLocked(runId)
        } else if (timerStartedAtMap[runId] == null) {
            startElapsedLocked(runId)
        }
    }

    /**
     * 运行期新拦审批（`createApproval`，js/flows.js:184-203）。
     * ⚠ 与 §4.9 表格的命名差异（js 另有 `registerApproval` 只做回调绑定）已登记在
     *   [SoforgeRepository.createApproval] 的注释里，本实现不保留那个名字。
     */
    override suspend fun createApproval(runId: String, spec: ApprovalSpec): Approval = gate.withLock {
        val run = snapshot.value.runs.firstOrNull { it.id == runId }
            ?: error("createApproval 找不到运行 $runId")
        val stepId = nextStepIdLocked(run)
        val apr = Approval(
            id = "apr-" + shortOf(runId) + "-" + nextIdSeq(),
            runId = runId,
            stepId = stepId,
            status = ApprovalStatus.Pending,
            resolvedAt = "",
            note = "",
            risk = spec.risk,
            riskLabel = spec.riskLabel,
            icon = spec.icon,
            title = spec.title,
            reason = spec.reason,
            commands = spec.commands,
            paramJson = spec.paramJson,
            params = emptyList(),
            confirmLabel = spec.confirmLabel,
            modifyDefault = spec.modifyDefault,
            impacts = spec.impacts,
            policy = spec.policy,
            createdAt = "刚刚"
        )
        snapshot.value = snapshot.value.copy(approvals = snapshot.value.approvals + apr)
        mutateRun(runId) { r ->
            r.copy(
                status = RunStatus.WaitingApproval,
                steps = r.steps + RunStep.Approval(id = stepId, approvalId = apr.id),
                ticker = if (spec.ticker.isEmpty()) r.ticker else spec.ticker
            )
        }
        // flows.js:199 的正文形制：「「运行标题」+ 补充句」，缺省「等待你的确认。」
        addNotificationLocked(
            kind = NotifKind.Approval,
            title = "需要你审批：${spec.title}",
            body = "「${run.title}」" + spec.notifyBody.ifEmpty { "等待你的确认。" },
            action = NotifAction(NotifActionType.Approval, apr.id)
        )
        apr
    }

    /* ---------------- 运行控制 ---------------- */

    /** `pauseRun`（js/flows2.js:421-432）：非 running / waiting_approval 拒停；记 `pausedFrom`、结算计时、清定时器。 */
    override suspend fun pauseRun(id: String): PauseOutcome = gate.withLock {
        val run = snapshot.value.runs.firstOrNull { it.id == id } ?: return@withLock PauseOutcome.RefusedNotActive
        if (run.status != RunStatus.Running && run.status != RunStatus.WaitingApproval) {
            return@withLock PauseOutcome.RefusedNotActive
        }
        // 1130 B1：手机本地运行的「暂停」要真的停住执行面——不然状态条写着已暂停，runner 还在往盘里写
        if (isPhoneRun(run)) runnerJobs.remove(id)?.cancel()
        pausedFrom[id] = run.status
        stopElapsedLocked(id)
        clearTimerLocked(id)
        releaseGatesLocked(id, "运行已暂停，未裁决的确认门按拒绝收口")
        mutateRun(id) {
            it.copy(
                status = RunStatus.Paused,
                nextAction = if (isPhoneRun(it)) "点继续即可从台账接档，已交付单元不会重做" else it.nextAction
            )
        }
        PauseOutcome.Paused
    }

    /**
     * `resumeRun`（js/flows2.js:434-444）：回 `pausedFrom`、续计时、重新泵队列。
     * 1130 B1/B4：手机本地运行没有模拟队列可泵——重挂执行面，由它读本运行台账接档续跑。
     */
    override suspend fun resumeRun(id: String) {
        val relaunch = gate.withLock {
            val run = snapshot.value.runs.firstOrNull { it.id == id } ?: return@withLock null
            if (run.status != RunStatus.Paused) return@withLock null
            val next = pausedFrom.remove(id) ?: RunStatus.Running
            if (next != RunStatus.Completed) startElapsedLocked(id)
            mutateRun(id) { it.copy(status = next, nextAction = null) }
            if (isPhoneRun(run) && runnerJobs[id]?.isActive != true) run else {
                pumpLocked(id)
                null
            }
        }
        if (relaunch == null) return
        val preset = SoforgeData.PRESET_BY_ID[relaunch.presetId.ifBlank { relaunch.agent }] ?: return
        launchPhoneRun(relaunch, preset, longTaskPolicyOf(preset.id))
    }

    /**
     * 停止（§1.5「运行控制」动作族里的 `stop-run`）。js 侧没有同名函数——终态由 `rejectFlow`
     * 产生；本方法按 `completeRun`（js/flows.js:64-68）的形制落 `stopped` + 结算计时，
     * 并补一条系统通知。**不写总结卡**（原型的停止总是伴随总结，手动停止没有对应字面串，
     * 不臆造）。
     */
    override suspend fun stopRun(id: String) = gate.withLock {
        runnerJobs.remove(id)?.cancel()
        val run = snapshot.value.runs.firstOrNull { it.id == id } ?: return@withLock
        stopElapsedLocked(id)
        clearTimerLocked(id)
        mutateRun(id) {
            it.copy(
                status = RunStatus.Stopped,
                outcome = RunOutcome.Stopped,
                // 1130 B1：手动停掉的手机本地运行给恢复指引——盘上产物与台账都留着
                nextAction = if (isPhoneRun(it)) "重新发起即可，已交付单元会从台账接档；产物仍在手机工作区" else it.nextAction
            )
        }
        // 1130 C1 / D-03：停在门上的确认门按拒绝收口，不留挂起的执行面
        releaseGatesLocked(id, "运行已停止，未裁决的确认门按拒绝收口")
        addNotificationLocked(
            kind = NotifKind.System,
            title = "已停止：${run.title}",
            body = "「${run.title}」已停止，现场与已生成产物保留。",
            action = NotifAction(NotifActionType.Run, id)
        )
    }

    /* ---------------- 环境与通知 ---------------- */

    /** `testEnv`（js/core.js:451-464）：固定 **650ms**；`status == online` 判 ok / limited。 */
    override suspend fun testEnv(envId: EnvId): EnvTestResult {
        val env = SoforgeData.ENV_BY_ID[envId] ?: return EnvTestResult.idle(envId)
        delay(650L)
        val ok = env.status == EnvStatus.Online
        return EnvTestResult(
            envId = envId,
            state = if (ok) EnvTestState.Ok else EnvTestState.Limited,
            // core.js:461-462 的读数串（Toast 正文由 ui 侧拼，见类注释与 README）
            reading = if (ok) {
                if (envId == EnvId.Comfy) "24ms · 队列空闲" else "11ms · 模型可用"
            } else {
                "仅允许已授权类目推送"
            }
        )
    }

    override suspend fun markRead(id: String) = gate.withLock {
        snapshot.value = snapshot.value.copy(
            notifications = snapshot.value.notifications.map { if (it.id == id) it.copy(read = true) else it }
        )
    }

    /** `markAllRead()`（js/core.js:113）。 */
    override suspend fun markAllRead() = gate.withLock {
        snapshot.value = snapshot.value.copy(
            notifications = snapshot.value.notifications.map { it.copy(read = true) }
        )
    }

    override suspend fun markNotifForApprovalRead(approvalId: String) = gate.withLock {
        markNotifForApprovalReadLocked(approvalId)
    }

    /** js/core.js:110-112：按 `action.type === 'approval' && action.id === aprId` 批量置已读。 */
    private fun markNotifForApprovalReadLocked(approvalId: String) {
        snapshot.value = snapshot.value.copy(
            notifications = snapshot.value.notifications.map {
                val a = it.action
                if (a != null && a.type == NotifActionType.Approval && a.targetId == approvalId) it.copy(read = true) else it
            }
        )
    }

    /* ---------------- 产物 ---------------- */

    override fun artifactPathOf(id: String): String? =
        snapshot.value.artifacts.firstOrNull { it.id == id }?.path

    override fun artifactExportRequest(id: String): ArtifactExport? {
        val a = snapshot.value.artifacts.firstOrNull { it.id == id } ?: return null
        return ArtifactExport(filename = a.filename, mime = a.mime, text = a.content)
    }

    /* ---------------- 偏好与端 ---------------- */

    /**
     * `selectWorkspace`（js/flows2.js:638-645）：**只接受当前端候选池内的 id**。
     * 1130 B1：手机档换目录＝换现场，故①持久化（重启后仍在这条现场）、②按真盘对新目录对账一次。
     */
    override suspend fun setWorkspace(id: String) {
        val changed = gate.withLock {
            val settings = settingsState.value
            if (workspacePool(settings.end).none { it.id == id }) return@withLock false
            if (settings.workspaceId == id) return@withLock false
            settingsState.value = settings.copy(workspaceId = id)
            true
        }
        if (!changed) return
        scope.launch { settingsStore.setWorkspace(id) }
        reconcileFromDisk()
    }

    /**
     * 切端（`selectEnd`，js/flows2.js:646-657）——§5.2 调用序逐条落地：
     * ① 同端短路 → ② 设 end → ③ 取该端池首枚设 workspace → ④ 持久化 → ⑤ 刷新 + Toast。
     * 第 ⑤ 步在 Kotlin 侧拆开：**刷新由 [settingsState] 的订阅自然发生**，
     * Toast 的文案是 chrome（须走 `@StringRes`），故由 ui 侧在调用后发——顺序语义不变。
     */
    override suspend fun setEnd(end: EndKind) {
        gate.withLock {
            if (settingsState.value.end == end) return@withLock
            val first = workspacePool(end).first().id
            settingsState.value = settingsState.value.copy(end = end, workspaceId = first)
            // 第 ④ 步「持久化」：存储写挂在宿主作用域里，避免在锁内等 DataStore/SharedPreferences 提交
            // 1130 B1：端切换把当前工作区一起落盘（手机档重启后要回到同一目录的现场）
            scope.launch {
                settingsStore.setEnd(end)
                settingsStore.setWorkspace(first)
            }
        }
        // ⑤ 刷新：切到手机档就按该目录真盘对账一次（切到 PC 档在 reconcileFromDisk 内短路）
        reconcileFromDisk()
    }

    /** `setTheme`（js/core.js:407-412）：非法值在 [ThemeMode.fromWire] 已归一，这里只管短路 + 落盘。 */
    override suspend fun setTheme(theme: ThemeMode) {
        val changed = gate.withLock {
            if (settingsState.value.theme == theme) false
            else { settingsState.value = settingsState.value.copy(theme = theme); true }
        }
        if (changed) settingsStore.setTheme(theme)
    }

    /** `toggleMotion`（js/flows2.js:619-624）的设定形态：full ↔ reduced。 */
    override suspend fun setMotion(motion: MotionMode) {
        val changed = gate.withLock {
            if (settingsState.value.motion == motion) false
            else { settingsState.value = settingsState.value.copy(motion = motion); true }
        }
        if (changed) settingsStore.setMotion(motion)
    }

    /** `selectPolicy`（js/flows2.js:631-637）：不持久化（不在 `SettingsStore` 的 5 枚键集里）。 */
    override suspend fun setDefaultApproval(mode: ApprovalMode) = gate.withLock {
        settingsState.value = settingsState.value.copy(defaultApproval = mode)
    }

    /** `toggleSetting('notify')`（js/flows2.js:625-630）。 */
    override suspend fun setNotify(enabled: Boolean) = gate.withLock {
        settingsState.value = settingsState.value.copy(notify = enabled)
    }

    /** `toggleSetting('quotaAlert')`（js/flows2.js:625-630）。 */
    override suspend fun setQuotaAlert(enabled: Boolean) = gate.withLock {
        settingsState.value = settingsState.value.copy(quotaAlert = enabled)
    }

    /**
     * 模型 API Key（2026-12-18 模型接入批）：镜像 + 落盘，与 [setTheme] 同一条链
     * （写盘在锁外，避免持锁等 DataStore 提交）。空串＝清除，同值短路不落盘。
     *
     * ⚠ 密钥红线：方法体**不打印、不拼接**入参，也不把它写进任何 `LogLine` / 通知正文——
     * 本模块不导入日志类、无日志调用（现扫口径见 README §5 行 22），本方法是唯一的密钥写入路径。
     */
    override suspend fun setModelApiKey(value: String) {
        val changed = gate.withLock {
            if (settingsState.value.modelApiKey == value) false
            else { settingsState.value = settingsState.value.copy(modelApiKey = value); true }
        }
        if (changed) settingsStore.setModelApiKey(value)
    }

    /**
     * `resetDemo`（js/core.js:417-420）：Android 侧 = 清偏好 + 回种子 + 重建运行期态，
     * **不是** `location.reload()`（§4.9 末行 / RISK-05）。
     *
     * 1130 B1 三条口径：
     * · **不删用户磁盘现场**——工作区文件、台账、运行归档都留着（产物为准，重置只是清内存演示）；
     * · 待确认门与对账读数一并清空（`gateDecisions` 里挂起的执行面按拒绝释放，D-03 同形制）；
     * · 重置后仍按「端 × 工作池首枚」归位当前工作区，随后偏好回流会再对账一次——
     *   **手机本地运行会重新从归档里回来**，这是有意的：现场即真值，重置演示不等于抹掉用户的工作。
     */
    override suspend fun resetDemo() {
        settingsStore.clear()
        gate.withLock {
            idSeq = 0
            runnerJobs.values.forEach { it.cancel() }
            runnerJobs.clear()
            longTaskState.value = emptyMap()
            releaseAllGatesLocked("演示已重置，挂起的单元确认按拒绝收口")
            snapshot.value = bootSnapshot()
            applySeedRuntime()
            settingsState.value = ensureWorkspaceInPool(AppSettings())
            reconciliationState.value = ReconciliationSummary(workspaceId = settingsState.value.workspaceId)
            phoneWorkspacesState.value = phoneWorkspaceStore.listWorkspaces()
        }
    }

    /* ---------------- 手机本地工作区与长任务（2026-12-18 真实接入批） ---------------- */

    override suspend fun createPhoneWorkspace(name: String?): Workspace {
        val ws = phoneWorkspaceStore.createWorkspace(name)
        gate.withLock {
            phoneWorkspacesState.value = phoneWorkspaceStore.listWorkspaces()
            settingsState.value = settingsState.value.copy(end = EndKind.Mobile, workspaceId = ws.id)
        }
        // 1130 B1：新建即切到该目录，端 + 工作区两枚持久化键一起落，冷启动才回到同一现场
        scope.launch {
            settingsStore.setEnd(EndKind.Mobile)
            settingsStore.setWorkspace(ws.id)
        }
        // 新目录必然空现场；仍跑一次对账，让读数与「切目录」这条链同源（不靠调用方自觉）
        reconcileFromDisk()
        return ws
    }

    override fun longTask(runId: String): Flow<LongTaskProjection?> =
        longTaskState.map { it[runId] }.distinctUntilChanged()

    /**
     * 手机作为工作区时的真实执行：
     * 手机直接拿 `modelApiKey` 调 `deepseek-flash`（不经过 PC 宿主），在手机工作区目录里跑
     * Agent Long Task Spec 长任务；模型轮次 / 工具调用 / 交付单元回报逐条落成时间线步骤，
     * `unit`/`progress` 折叠进 [longTaskState]，产物写入工作区并登记为产物。
     *
     * 1130 三处收口：
     * · **工作区取运行自己绑定的目录**（`run.workspaceId`），不回读「当前」工作区——中途切目录
     *   会把上一段的现场写进别的目录；
     * · **台账命名空间＝工作区 × 预设**（[phoneSessionId]），否则每次运行都是新命名空间，
     *   跨运行接档永远扫不到东西（B4 的死路）；
     * · **确认门接宿主审批面**（[requestUnitGate]），`tier == full-access` 时按豁免不拦。
     */
    private fun launchPhoneRun(run: Run, preset: Preset, policy: LongTaskPolicy) {
        val settings = settingsState.value
        val workspaceId = run.workspaceId.ifBlank { settings.workspaceId }
        val apiKey = settings.modelApiKey
        if (apiKey.isBlank()) {
            scope.launch {
                gate.withLock {
                    finishRunLocked(
                        run.id,
                        outcome = RunOutcome.Stopped,
                        neutral = true,
                        kicker = "STOPPED",
                        title = "未配置模型 API Key",
                        desc = "请先在「我的 → 模型接入」填入 DeepSeek API Key，再重新发起。",
                        metrics = emptyList()
                    )
                    // 1130 B1：失败也要给行动指引（重启后这条读回来还在）
                    mutateRun(run.id) { it.copy(nextAction = "填好 API Key 后重新发起即可，工作区目录没有留下半成品") }
                }
            }
            return
        }
        val model = ModelSeed.DEFAULT_MODEL_ID
        val client = DeepSeekClient(apiKey = apiKey, model = model)
        val runner = PhoneLongTaskRunner(
            client = client,
            store = phoneWorkspaceStore,
            workspaceId = workspaceId,
            // 手机端无独立会话实体：以「工作区 × 预设」为等价命名空间（1130 B4 口径）
            sessionId = phoneSessionId(workspaceId, preset.id),
            runId = run.id,
            presetId = preset.id,
            presetName = preset.name,
            presetTagline = preset.tagline,
            policy = policy,
            goal = run.goal,
            // 1130 C1：full-access 是豁免档（桌面 policyOverride=allow 同语义），其余在单元边界拦
            gateEnabled = run.tier != TierId.FullAccess,
            nowMillis = nowMillis
        )
        val job = scope.launch {
            val callbacks = RunnerCallbacks(
                onTurn = { turn, maxTurns, text ->
                    appendLiveStep(
                        run.id,
                        RunStep.Tool(
                            id = nextLiveStepId(run.id),
                            tool = "model · 第 $turn/$maxTurns 轮",
                            summary = "DeepSeek-V4.1 Flash 回复（${text.length} 字）",
                            meta = "",
                            state = StepState.Done,
                            body = StepBody.LogLines(
                                text.trim().take(320).ifEmpty { "（空回复）" }.lines().map { LogLine(LogTone.Dim, it) }
                            )
                        )
                    )
                    snapshot.update { s ->
                        s.copy(runs = s.runs.map {
                            if (it.id == run.id) it.copy(doneSteps = turn.coerceAtMost(it.totalSteps)) else it
                        })
                    }
                },
                onTool = { tool, summary, body ->
                    appendLiveStep(
                        run.id,
                        RunStep.Tool(
                            id = nextLiveStepId(run.id),
                            tool = tool,
                            summary = summary,
                            meta = "",
                            state = StepState.Done,
                            body = StepBody.LogLines(body.lines().take(12).map { LogLine(LogTone.Plain, it) })
                        )
                    )
                },
                onProjection = { proj -> longTaskState.update { it + (run.id to proj) } },
                // 1130 B1：每次 `report_unit` 落台账后镜像一份归档（同 runId 合并，只留最新载荷）
                onMilestone = { archivePhoneRunSoon(run.id) },
                // 1130 C1：单元边界的写盘确认走真实审批面，挂起直到用户裁决 / 运行被取消
                onGate = { req -> requestUnitGate(run, req) }
            )
            val result = runner.run(callbacks)
            longTaskState.update { it + (run.id to result.projection) }
            gate.withLock {
                // 产物 → 单元 key 反查：归档引用要能指回台账里的交付单元（1130 B1）
                val unitKeyByPath = result.projection.units.mapNotNull { u -> u.artifactPath?.let { it to u.key } }.toMap()
                val newArtifacts = result.artifacts.mapIndexedNotNull { index, path ->
                    val content = phoneWorkspaceStore.readText(workspaceId, path).getOrNull() ?: return@mapIndexedNotNull null
                    phoneDocArtifact(
                        artifactId = "art-${run.id}-${index + 1}",
                        runId = run.id,
                        agent = run.agent,
                        path = path,
                        content = content,
                        presetName = preset.name,
                        time = "刚刚",
                        unitKey = unitKeyByPath[path] ?: ""
                    )
                }
                if (newArtifacts.isNotEmpty()) {
                    snapshot.value = snapshot.value.copy(artifacts = newArtifacts + snapshot.value.artifacts)
                }
                val ids = newArtifacts.map { it.id }
                if (ids.isNotEmpty()) mutateRun(run.id) { it.copy(artifacts = (ids + it.artifacts).distinct()) }
                val proj = result.projection
                if (result.ok) {
                    finishRunLocked(
                        run.id,
                        outcome = RunOutcome.Done,
                        neutral = false,
                        kicker = "DELIVERED",
                        title = "长任务已完成",
                        desc = result.summary.take(600),
                        metrics = listOf(
                            SummaryMetric("check", "交付单元 ${proj.done}/${proj.total}"),
                            SummaryMetric("sparkles", "DeepSeek-V4.1 Flash · ${result.turns} 轮")
                        )
                    )
                } else {
                    appendLiveStep(
                        run.id,
                        RunStep.Summary(
                            id = nextLiveStepId(run.id),
                            tone = SummaryTone.Neutral,
                            kicker = "STOPPED",
                            title = "任务未完成",
                            desc = result.summary.take(600),
                            metrics = listOf(SummaryMetric("alert", "已用 ${result.turns} 轮")),
                            artifactIds = run.artifacts
                        )
                    )
                    mutateRun(run.id) {
                        it.copy(
                            status = RunStatus.Stopped,
                            outcome = RunOutcome.Stopped,
                            ticker = tickerOf("model", "执行失败"),
                            // 1130 B1：失败态也要给行动指引（接档不重做已交付单元）
                            nextAction = "重新发起即可；已交付单元会从台账接档，不会重做"
                        )
                    }
                    stopElapsedLocked(run.id)
                    clearTimerLocked(run.id)
                    addNotificationLocked(
                        kind = NotifKind.System,
                        title = "任务未完成：${run.title}",
                        body = "「${run.title}」${result.summary.take(120)}",
                        action = NotifAction(NotifActionType.Run, run.id)
                    )
                }
                // 1130 D-03：运行收口后仍未裁决的确认门按拒绝释放，不留挂起的执行面
                releaseGatesLocked(run.id, "运行已收口，未裁决的确认门按拒绝处理")
                archivePhoneRunLocked(run.id)
            }
        }
        runnerJobs[run.id] = job
    }

    private fun nextLiveStepId(runId: String): String = "$runId-live${liveStepSeq.incrementAndGet()}"

    private fun appendLiveStep(runId: String, step: RunStep) {
        snapshot.update { s ->
            s.copy(runs = s.runs.map { if (it.id == runId) it.copy(steps = it.steps + step) else it })
        }
    }

    /* ---------------- 内部机制（`*Locked` 一律要求已持锁，且自身不再取锁） ---------------- */

    private fun mutateRun(id: String, block: (Run) -> Run) {
        val s = snapshot.value
        snapshot.value = s.copy(runs = s.runs.map { if (it.id == id) block(it) else it })
        // 1130 B1：手机本地运行的状态变更顺带镜像归档（内部对非手机运行短路；同 runId 只留最新载荷，
        // 磁盘写串行在 PhoneDiskWriter 线程，不在这里做 I/O）。
        archivePhoneRunLocked(id)
    }

    private fun nextIdSeq(): Int = ++idSeq

    /** `nextStepId`（js/flows.js:51-54）：`run.id + '-s' + ++run.seq`。 */
    private fun nextStepIdLocked(run: Run): String {
        val next = (stepSeq[run.id] ?: 0) + 1
        stepSeq[run.id] = next
        return "${run.id}-s$next"
    }

    private fun promptStep(run: Run, text: String, followup: Boolean, at: String): RunStep.Prompt =
        RunStep.Prompt(
            id = nextStepIdLocked(run),
            at = at,
            label = if (followup) "追加指令 · LIN" else "任务指令 · LIN",
            text = text,
            isFollowup = followup
        )

    /** 新工具步的进行态形制（js 的 `state:'active', open:false`；`open` 不进模型，§8 D-11）。 */
    private fun activeTool(run: Run, tool: String, summary: String, body: StepBody): RunStep.Tool =
        RunStep.Tool(id = nextStepIdLocked(run), tool = tool, summary = summary, meta = "", state = StepState.Active, body = body)

    /** 把当前唯一在跑的工具步收尾（js 用闭包引用 s1/s2，这里按状态找，语义等价）。 */
    private fun closeActiveTool(steps: List<RunStep>, meta: String, summary: String): List<RunStep> {
        val index = steps.indexOfLast { it is RunStep.Tool && it.state == StepState.Active }
        if (index < 0) return steps
        return steps.toMutableList().also { list ->
            val old = list[index] as RunStep.Tool
            list[index] = old.copy(state = StepState.Done, meta = meta, summary = summary)
        }
    }

    /**
     * 审批放行后落到时间线的工具步正文（类注释欠账 2 的替代派生）：
     * 有 [Approval.commands] 就按终端行形制出（`$ cmd` + 收尾 `✓`，对齐 js/content.js:117 的 termHtml），
     * 否则有 [Approval.paramJson] 就按带行号代码块出（同 `codeView` 形制），再退到无正文。
     */
    private fun approvalBody(apr: Approval): StepBody = when {
        apr.commands.isNotEmpty() -> StepBody.LogLines(
            apr.commands.map { LogLine(LogTone.Dim, "\$ $it") } + LogLine(LogTone.Ok, "✓ 已按确认执行")
        )

        apr.paramJson.isNotEmpty() -> StepBody.CodeBlock(startLine = 1, apr.paramJson.lineSequence().filter { it.isNotBlank() }.toList())
        else -> StepBody.None
    }

    /** `tk(mid, txt)`（js/flows2.js:11）：prompt「>」+ mid + cmd 三段。 */
    private fun tickerOf(mid: String, text: String): List<TickerSegment> = listOf(
        TickerSegment(TickerRole.Prompt, ">"),
        TickerSegment(TickerRole.Mid, mid),
        TickerSegment(TickerRole.Cmd, text)
    )

    private fun startElapsedLocked(id: String) {
        if (timerStartedAtMap[id] == null) timerStartedAtMap[id] = nowMillis()
    }

    private fun stopElapsedLocked(id: String) {
        val started = timerStartedAtMap.remove(id) ?: return
        val seconds = ((nowMillis() - started) / 1000L).toInt()
        mutateRun(id) { it.copy(elapsedSec = (it.elapsedSec + seconds).coerceAtLeast(0)) }
    }

    /** §4.5 裁定 2：计时起点是内核运行态，不进 [Run]；界面经 [com.soforge.mobile.core.state.elapsedLabel] 取用。 */
    override fun timerStartedAt(runId: String): Long? = timerStartedAtMap[runId]

    private fun clearTimerLocked(id: String) {
        pumpJobs.remove(id)?.cancel()
    }

    /**
     * 队列泵（`pump`，js/flows.js:35-49）。三条前置判据逐字照抄：**status === running** +
     * **无在跑定时器** + **队列非空**。到点时若非 running 则把该项**退回队首**再退出
     * （js 的 `return` 发生在 `splice` 之前，所以项不丢，等 `resumeRun` 再泵）。
     * 退出时不清 [pumpJobs]：下一次 [pumpLocked] 用 `isActive` 判活，残留条目会被覆盖。
     */
    private fun pumpLocked(runId: String) {
        if (pumpJobs[runId]?.isActive == true) return
        if (snapshot.value.runs.firstOrNull { it.id == runId }?.status != RunStatus.Running) return
        if (queues[runId]?.isEmpty() != false) return
        val job = scope.launch {
            while (isActive) {
                val item = gate.withLock { queues[runId]?.removeFirstOrNull() } ?: break
                delay(item.delayMillis)
                val running = gate.withLock {
                    val alive = snapshot.value.runs.firstOrNull { it.id == runId }?.status == RunStatus.Running
                    if (!alive) queues.getOrPut(runId) { ArrayDeque() }.addFirst(item)
                    alive
                }
                if (!running) break
                item.action()
            }
        }
        pumpJobs[runId] = job
    }

    /** `enqueue`（js/flows.js:20-26）：入队后立刻泵一次。 */
    private fun enqueueLocked(runId: String, delayMillis: Long, action: suspend () -> Unit) {
        queues.getOrPut(runId) { ArrayDeque() }.addLast(Queued(delayMillis, action))
    }

    /** `finishRun`（js/flows.js:87-103）：doneSteps 拉满 + 总结卡 + 完成通知。 */
    private fun finishRunLocked(
        runId: String,
        outcome: RunOutcome,
        neutral: Boolean,
        kicker: String,
        title: String,
        desc: String,
        metrics: List<SummaryMetric>,
        quickReplies: List<String> = emptyList()
    ) {
        val run = snapshot.value.runs.firstOrNull { it.id == runId } ?: return
        val status = if (outcome == RunOutcome.Stopped) RunStatus.Stopped else RunStatus.Completed
        mutateRun(runId) {
            it.copy(
                doneSteps = it.totalSteps,
                status = status,
                outcome = outcome,
                quickReplies = if (quickReplies.isEmpty()) it.quickReplies else quickReplies,
                // ensureArtifacts 未移植（欠账 3）：artifactIds 沿用运行现值
                steps = it.steps + RunStep.Summary(
                    id = nextStepIdLocked(it),
                    tone = if (neutral) SummaryTone.Neutral else SummaryTone.Success,
                    kicker = kicker,
                    title = title,
                    desc = desc,
                    metrics = metrics,
                    artifactIds = it.artifacts
                )
            )
        }
        stopElapsedLocked(runId)
        clearTimerLocked(runId)
        // js/flows.js:96 的门是 `run.notify !== false`（全局 notify 开关不参与），此处照抄。
        if (run.notifyOnFinish) {
            addNotificationLocked(
                kind = if (neutral) NotifKind.System else NotifKind.Done,
                title = if (neutral) "已停止：${run.title}" else "任务完成：${run.title}",
                body = if (neutral) {
                    "「${run.title}」按你的决定停止在审批前，未执行该操作。"
                } else {
                    "「${run.title}」已完成并交付产物。"
                },
                action = NotifAction(NotifActionType.Run, runId)
            )
        }
    }

    /** `addNotification`（js/core.js:105-109）：`unshift` 到队首，time 恒「刚刚」。 */
    private fun addNotificationLocked(kind: NotifKind, title: String, body: String, action: NotifAction?) {
        val item = AppNotification(
            id = "n-" + nowMillis().toString(36) + "-" + nextIdSeq(),
            kind = kind,
            title = title,
            body = body,
            time = "刚刚",
            read = false,
            action = action
        )
        snapshot.value = snapshot.value.copy(notifications = listOf(item) + snapshot.value.notifications)
    }

    /** `launchCreate` 的标题派生（js/flows2.js:592-593）：去尾部标点/空白，>16 字截断加省略号。 */
    private fun titleFrom(goal: String): String {
        val clean = goal.trimEnd { it.isWhitespace() || it in "。.!!？?；;，,、" }
        return when {
            clean.isEmpty() -> "新任务"
            clean.length > 16 -> clean.take(16) + "…"
            else -> clean
        }
    }

    /* ---------------- 手机工作区：归档 / 对账 / 单元确认门（1130 B1 B4 C1） ---------------- */

    /** 手机本地运行的判据：绑定了手机目录（空串＝种子 / PC 档，既不归档也不被过滤隐藏）。 */
    private fun isPhoneRun(run: Run): Boolean = run.workspaceId.isNotEmpty()

    /**
     * 「端 × 工作区」可见性判据（[runs] / [artifacts] 的唯一读点）：
     * · 种子与 PC 档运行恒可见——它们不属于任何手机目录，切目录不该把它们藏掉；
     * · 手机本地运行只在「手机档 + 同一目录」可见：换工作区就是换现场，与真盘一致。
     */
    private fun visibleInContext(run: Run, settings: AppSettings): Boolean =
        if (!isPhoneRun(run)) true
        else settings.end == EndKind.Mobile && run.workspaceId == settings.workspaceId

    /** [mutateRun] / runner 回调用的非挂起入口：持锁算载荷，磁盘写由漏斗串行。 */
    private fun archivePhoneRunSoon(runId: String) {
        scope.launch { gate.withLock { archivePhoneRunLocked(runId) } }
    }

    /**
     * 持锁镜像一份运行归档（**载荷在持锁线程算完**，磁盘线程不读内存快照）。
     * 单元取内存投影；读回时台账优先（[reconcileArchive]），所以这里写的是镜像不是事实源。
     */
    private fun archivePhoneRunLocked(runId: String) {
        val run = snapshot.value.runs.firstOrNull { it.id == runId } ?: return
        if (!isPhoneRun(run)) return
        val refs = snapshot.value.artifacts.filter { it.runId == runId }
            .map { ArchivedArtifactRef(it.id, it.path, it.unitKey) }
        val units = longTaskState.value[runId]?.units ?: emptyList()
        val approvals = snapshot.value.approvals.filter { it.runId == runId }
        diskWrites.submit(runId, run.workspaceId, phoneRunArchiveJson(run, refs, approvals, units, nowMillis()))
    }

    /**
     * 冷启动 / 切端 / 切工作区后的**真盘对账**（1130 B1）：读 `.soforge/runs/` 归档，
     * 按工作区文件与台账修正后回填快照——盘上没有的产物不复活，在途运行落 `paused` + `nextAction`。
     *
     * 三条纪律：
     * · 目录扫描走 IO 线程，回填在 [gate] 内（不在锁里做 I/O，避免与 runner 的持锁回调互等）；
     * · 同「端 × 工作区」在 [RECONCILE_DEDUPE_MS] 内只扫一次（偏好回流与用户动作会连着触发）；
     * · 有活跃 runner 的运行**不被归档盖掉**——内存现场比磁盘镜像更新。
     */
    private fun reconcileFromDisk() {
        val settings = settingsState.value
        val workspaceId = settings.workspaceId
        if (settings.end != EndKind.Mobile || workspaceId.isEmpty()) return
        val now = nowMillis()
        if (lastReconcileEnd == settings.end && lastReconcileWorkspace == workspaceId &&
            now - lastReconcileAt < RECONCILE_DEDUPE_MS
        ) {
            return
        }
        lastReconcileEnd = settings.end
        lastReconcileWorkspace = workspaceId
        lastReconcileAt = now
        scope.launch {
            val results = withContext(Dispatchers.IO) { scanArchives(workspaceId) }
            gate.withLock { applyReconcileLocked(workspaceId, results) }
        }
    }

    /** IO 线程执行：扫归档 → 读真盘文件集 → 逐份按盘对账（坏档案跳过，不整批失败）。 */
    private fun scanArchives(workspaceId: String): List<ReconciledRun> {
        val files = phoneWorkspaceStore.listFiles(workspaceId).toSet()
        val now = nowMillis()
        return phoneWorkspaceStore.listArchives(workspaceId).mapNotNull { raw ->
            val archive = parsePhoneRunArchive(raw) ?: return@mapNotNull null
            // 归档里的目录必须仍是本次扫描的目录，否则是切目录前的残留现场
            if (archive.run.workspaceId != workspaceId) return@mapNotNull null
            val presetId = archive.run.presetId.ifBlank { archive.run.agent }
            // 台账命名空间与工作区/预设一致（1130 B4 口径）；取不到台账就退回归档快照
            val ledgerUnits = phoneWorkspaceStore
                .readLedger(workspaceId, phoneSessionId(workspaceId, presetId), archive.run.id)?.units
            val presetName = SoforgeData.PRESET_BY_ID[presetId]?.name ?: "手机预设"
            reconcileArchive(
                archive = archive,
                filesOnDisk = files,
                ledgerUnits = ledgerUnits,
                readContent = { path -> phoneWorkspaceStore.readText(workspaceId, path).getOrNull() },
                presetName = presetName,
                now = now
            )
        }
    }

    /** 持锁回填：运行记录按对账结果替换/补入，产物与审批以盘上为准重建（归档里的旧副本一并顶掉）。 */
    private fun applyReconcileLocked(workspaceId: String, results: List<ReconciledRun>) {
        var s = snapshot.value
        var recovered = 0
        var pausedRuns = 0
        var kept = 0
        var dropped = 0
        var present = 0
        var missing = 0
        var revoked = 0
        val prepend = ArrayList<Run>(results.size)
        val longTasks = longTaskState.value.toMutableMap()
        results.forEach { r ->
            if (runnerJobs[r.run.id]?.isActive == true) return@forEach
            val inMemory = s.runs.any { it.id == r.run.id }
            s = s.copy(
                runs = if (inMemory) s.runs.map { if (it.id == r.run.id) r.run else it } else s.runs,
                // 顺序：本工作区恢复出来的产物排在最前（产物页是 unshift 新→旧）
                artifacts = r.artifacts + s.artifacts.filterNot { it.runId == r.run.id },
                approvals = r.approvals + s.approvals.filterNot { it.runId == r.run.id }
            )
            longTasks[r.run.id] = r.projection
            stepSeq[r.run.id] = maxOf(stepSeq[r.run.id] ?: 0, 100)
            recovered++
            if (r.paused) pausedRuns++
            kept += r.artifacts.size
            dropped += r.droppedArtifacts
            present += r.present.size
            missing += r.missing.size
            revoked += r.revokedApprovals
            if (!inMemory) prepend.add(r.run)
        }
        if (prepend.isNotEmpty()) {
            // 手机本地现场排在最前：冷启动时这才是「当前目录的真实状态」，种子只是演示
            s = s.copy(runs = prepend + s.runs)
        }
        snapshot.value = s
        longTaskState.value = longTasks
        reconciliationState.value = ReconciliationSummary(
            workspaceId = workspaceId,
            scanned = results.size,
            recovered = recovered,
            pausedRuns = pausedRuns,
            artifactsKept = kept,
            artifactsDropped = dropped,
            artifactPresent = present,
            artifactMissing = missing,
            revokedApprovals = revoked,
            at = nowMillis()
        )
    }

    /** 对账读数订阅面（取证与「现场核对」卡都读这一枚，不另立真值）。 */
    override fun reconciliation(): Flow<ReconciliationSummary> = reconciliationState

    /**
     * 单元边界确认门（1130 C1）：把执行面的请求转成一条**真实审批**并挂起等裁决。
     * 审批卡沿用 [createApproval] 的入站形制（时间线卡 + 通知 + `waiting_approval`），
     * 三态收尾因此自然走界面既有的 [approve] / [reject] / [modify]——那里按
     * [LONG_TASK_GATE_APPROVAL_POLICY] 分流到 [resolveGateLocked]。
     *
     * 两条兜底都按拒绝收口（D-03 同口径：宁可不写，不自动放行）：审批建不出来（运行已被清场）
     * 与协程被取消（`finally` 里清等待位）。
     */
    private suspend fun requestUnitGate(run: Run, req: GateRequest): GateOutcome {
        val spec = phoneUnitGateSpec(req)
        val apr = runCatching { createApproval(run.id, spec) }.getOrElse {
            return GateOutcome(LongTaskGateDecision.Deny, "确认门面不可用：${it.message ?: it.javaClass.simpleName}")
        }
        val deferred = CompletableDeferred<GateOutcome>()
        gateDecisions[apr.id] = deferred
        return try {
            runCatching { deferred.await() }.getOrElse {
                GateOutcome(LongTaskGateDecision.Deny, "确认等待已取消：该动作未执行")
            }
        } finally {
            gateDecisions.remove(apr.id)
        }
    }

    /** 门审批卡的文案（数据串，三语化仍挂在 README 的欠账面）。 */
    private fun phoneUnitGateSpec(req: GateRequest): ApprovalSpec {
        val writing = req.action == "write_article" || req.action == "write_file"
        val boundary = gateBoundaryLabel(req.boundary)
        val what = if (writing) "写入 `${req.path}`" else "执行 `${req.action}`"
        return ApprovalSpec(
            risk = "workspace-write",
            riskLabel = if (writing) "写入工作区" else "长任务动作",
            icon = "folder",
            title = "$boundary · ${req.unitTitle.ifBlank { req.unitKey }}",
            reason = "单元「${req.unitKey}」准备在$boundary$what，按手机工作区策略先确认。",
            commands = if (req.path.isBlank()) emptyList() else listOf("soforge workspace write ${req.path}"),
            paramJson = "{\"unitKey\":\"${req.unitKey}\",\"boundary\":\"${req.boundary}\"," +
                "\"action\":\"${req.action}\",\"path\":\"${req.path}\"}",
            confirmLabel = "允许这一次",
            modifyDefault = "这一步先别写盘，改说明后重来",
            impacts = listOf("手机工作区目录", "长任务进度台账"),
            policy = LONG_TASK_GATE_APPROVAL_POLICY,
            ticker = tickerOf("gate", "等待单元确认"),
            notifyBody = "单元边界需要你确认后才会写盘。"
        )
    }

    /** 边界闭集的展示串（`before-unit` / `after-unit`，与桌面 `LONG_TASK_GATE_BOUNDARIES` 同取值）。 */
    private fun gateBoundaryLabel(boundary: String): String = when (boundary) {
        "before-unit" -> "单元开始前"
        "after-unit" -> "单元收口时"
        else -> boundary
    }

    /**
     * 门裁决收尾（持锁）：审批按三态落库、运行从 `waiting_approval` 拉回 `running`，
     * 再把裁决交回挂起的执行面。**不投放模拟工具步、不动 doneSteps**——真实链路的时间线由 runner 自己写。
     */
    private fun resolveGateLocked(apr: Approval, decision: LongTaskGateDecision, note: String?) {
        val status = when (decision) {
            LongTaskGateDecision.Allow -> ApprovalStatus.Approved
            LongTaskGateDecision.Modify -> ApprovalStatus.Modified
            LongTaskGateDecision.Deny -> ApprovalStatus.Rejected
        }
        beginResolutionLocked(apr.id, status, note)
        mutateRun(apr.runId) { if (it.status == RunStatus.WaitingApproval) it.copy(status = RunStatus.Running) else it }
        gateDecisions.remove(apr.id)?.complete(GateOutcome(decision, note.orEmpty()))
    }

    /** 运行被停 / 清场时释放仍未裁决的门：一律按拒绝收口，绝不留挂起的执行面，也不自动放行（D-03）。 */
    private fun releaseGatesLocked(runId: String, reason: String) {
        val pending = snapshot.value.approvals.filter {
            it.runId == runId && it.policy == LONG_TASK_GATE_APPROVAL_POLICY && it.status.isPending
        }
        pending.forEach { apr ->
            snapshot.value = snapshot.value.copy(
                approvals = snapshot.value.approvals.map {
                    if (it.id != apr.id) it else it.copy(status = ApprovalStatus.Rejected, resolvedAt = "刚刚", note = reason)
                }
            )
            markNotifForApprovalReadLocked(apr.id)
            gateDecisions.remove(apr.id)?.complete(GateOutcome(LongTaskGateDecision.Deny, reason))
        }
    }

    /** 清场形态（resetDemo / 宿主收尾）：所有在途门一并按拒绝释放，挂起的执行面不跨清场复活。 */
    private fun releaseAllGatesLocked(reason: String) {
        gateDecisions.keys.toList().forEach { id ->
            gateDecisions.remove(id)?.complete(GateOutcome(LongTaskGateDecision.Deny, reason))
        }
        snapshot.value = snapshot.value.copy(
            approvals = snapshot.value.approvals.map {
                if (it.policy == LONG_TASK_GATE_APPROVAL_POLICY && it.status.isPending) {
                    it.copy(status = ApprovalStatus.Rejected, resolvedAt = "刚刚", note = reason)
                } else it
            }
        )
    }

    /** 磁盘漏斗读数（取证用：证明「写盘发生了」而不是「调用返回了」）。 */
    internal fun diskWriteStats(): PhoneDiskWriter.DiskWriteStats = diskWrites.stats()

    /** 等落盘队列清空——**只供测试/取证线程**，不要在 Compose 主线程调。 */
    internal fun awaitDiskIdle(timeoutMillis: Long = 3_000L): Boolean = diskWrites.awaitIdle(timeoutMillis)

    private companion object {
        /** `approveFlow` 的收尾延迟（js/flows.js:134 `cfg.finalDelay || 900`）。 */
        const val FINAL_DELAY_MS = 900L

        /** 对账去重窗口：同「端 × 工作区」在此时间内只扫一次盘（回流与用户动作会连着触发）。 */
        const val RECONCILE_DEDUPE_MS = 800L
    }
}
