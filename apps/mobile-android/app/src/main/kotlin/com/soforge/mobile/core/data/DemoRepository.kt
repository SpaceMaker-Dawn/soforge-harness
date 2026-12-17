package com.soforge.mobile.core.data

import com.soforge.mobile.core.data.seed.ApprovalSeed
import com.soforge.mobile.core.data.seed.ArtifactSeed
import com.soforge.mobile.core.data.seed.NotificationSeed
import com.soforge.mobile.core.data.seed.RunSeed
import com.soforge.mobile.core.data.seed.SoforgeData
import com.soforge.mobile.core.model.AppNotification
import com.soforge.mobile.core.model.AppSettings
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.ApprovalStatus
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.EnvProfile
import com.soforge.mobile.core.model.EnvStatus
import com.soforge.mobile.core.model.EnvTestResult
import com.soforge.mobile.core.model.EnvTestState
import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.LogLine
import com.soforge.mobile.core.model.LogTone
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
import com.soforge.mobile.core.model.TickerRole
import com.soforge.mobile.core.model.TickerSegment
import com.soforge.mobile.core.model.ThemeMode
import com.soforge.mobile.core.model.Workspace
import com.soforge.mobile.core.util.shortOf
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * 演示数据实现（§4.9 / §6.1）。
 *
 * **状态形制**：与 js 的 `state` 同构——一枚不可变 [Snapshot]（运行 / 审批 / 产物 / 通知）
 * 加一枚 [settingsState]（7 键偏好全镜像）。复合更新都在 [gate] 内完成：
 * `MutableStateFlow.update` 只保原子替换、保不住「读旧值 → 派生 → 写新值」，故用互斥锁而不是 CAS。
 * 偏好里 theme/motion/end 由 [SettingsStore] 回流进来（`settings()` 因此是**镜像**而非直读存储，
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
                    val merged = settingsState.value.copy(theme = persisted.theme, motion = persisted.motion, end = persisted.end)
                    settingsState.value = ensureWorkspaceInPool(merged)
                }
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

    /* ---------------- 订阅面（13 枚） ---------------- */

    override fun presets(): Flow<List<Preset>> = staticFlow(SoforgeData.PRESETS)

    /** 对应 `PRESET_BY_ID`（js/data.js:363）。 */
    override fun preset(id: String): Flow<Preset?> = staticFlow(SoforgeData.PRESET_BY_ID[id])

    /** 列表顺序即 `runOrder`（新发起的运行插到头部，js/flows2.js:606）。 */
    override fun runs(): Flow<List<Run>> = snapshot.map { it.runs }.distinctUntilChanged()

    override fun run(id: String): Flow<Run?> =
        snapshot.map { s -> s.runs.firstOrNull { it.id == id } }.distinctUntilChanged()

    override fun approvals(): Flow<List<Approval>> = snapshot.map { it.approvals }.distinctUntilChanged()

    /** `pendingApprovals()`（js/core.js:60）。 */
    override fun pendingApprovals(): Flow<List<Approval>> =
        snapshot.map { s -> s.approvals.filter { it.status.isPending } }.distinctUntilChanged()

    /** 新→旧（产物由 `unshift` 保序，§4.7）。 */
    override fun artifacts(): Flow<List<Artifact>> = snapshot.map { it.artifacts }.distinctUntilChanged()

    /** §8 D-19 的唯一读法：按 [Artifact.runId] 反查，不读 `Run.artifacts`。 */
    override fun artifactsOf(runId: String): Flow<List<Artifact>> =
        snapshot.map { s -> s.artifacts.filter { it.runId == runId } }.distinctUntilChanged()

    override fun notifications(): Flow<List<AppNotification>> =
        snapshot.map { it.notifications }.distinctUntilChanged()

    /** `unreadCount()`（js/core.js:62）。 */
    override fun unreadCount(): Flow<Int> =
        snapshot.map { s -> s.notifications.count { !it.read } }.distinctUntilChanged()

    /** **端过滤的唯一落点**（§5.4）；空池回落整表首枚，逐字对齐 js/core.js:88-92。 */
    override fun workspaces(end: EndKind): Flow<List<Workspace>> = staticFlow(workspacePool(end))

    override fun envs(): Flow<List<EnvProfile>> = staticFlow(SoforgeData.ENVS)

    override fun settings(): StateFlow<AppSettings> = settingsState

    private fun <T> staticFlow(value: T): Flow<T> = MutableStateFlow(value)

    private fun workspacePool(end: EndKind): List<Workspace> {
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
            // §9 Q-11 取字面 6；原式 `flow === 'ops' ? 6 : 6` 无操作（§8 D-05）
            totalSteps = 6,
            goal = goal,
            createdAtLabel = "刚刚",
            timeDivider = "今天 · 刚刚",
            ticker = tickerOf(if (flow.id == FlowKind.Image) "comfy" else "model", "启动中…"),
            quickReplies = emptyList(),
            artifacts = emptyList(),
            steps = emptyList(),
            flow = flow.id,
            tier = draft.tier,
            notifyOnFinish = draft.notify
        ).let { run ->
            run.copy(steps = run.steps + promptStep(run, goal, followup = false, at = "现在"))
        }
        gate.withLock {
            stepSeq[id] = 0
            snapshot.value = snapshot.value.copy(runs = listOf(created) + snapshot.value.runs)
            timerStartedAtMap[id] = nowMillis()
        }
        startSimulation(id, flow.id)
        return created
    }

    /**
     * 骨架期占位（类注释欠账 1）：只泵队列、不投放步骤。
     * 真移植时这里按 js 的 `simulate*Run` 逐条 `enqueueLocked(delay) { … }`。
     */
    override suspend fun startSimulation(runId: String, flow: FlowKind) {
        gate.withLock { pumpLocked(runId) }
    }

    /** `sendFollowup`（js/flows2.js:376-390）：追加 prompt 步并泵一次。 */
    override suspend fun sendFollowup(runId: String, text: String) {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return
        gate.withLock {
            mutateRun(runId) { run -> run.copy(steps = run.steps + promptStep(run, trimmed, followup = true, at = "现在")) }
            pumpLocked(runId)
        }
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
        pausedFrom[id] = run.status
        stopElapsedLocked(id)
        clearTimerLocked(id)
        mutateRun(id) { it.copy(status = RunStatus.Paused) }
        PauseOutcome.Paused
    }

    /** `resumeRun`（js/flows2.js:434-444）：回 `pausedFrom`、续计时、重新泵队列。 */
    override suspend fun resumeRun(id: String) = gate.withLock {
        val run = snapshot.value.runs.firstOrNull { it.id == id } ?: return@withLock
        if (run.status != RunStatus.Paused) return@withLock
        val next = pausedFrom.remove(id) ?: RunStatus.Running
        mutateRun(id) { it.copy(status = next) }
        if (next != RunStatus.Completed) startElapsedLocked(id)
        pumpLocked(id)
    }

    /**
     * 停止（§1.5「运行控制」动作族里的 `stop-run`）。js 侧没有同名函数——终态由 `rejectFlow`
     * 产生；本方法按 `completeRun`（js/flows.js:64-68）的形制落 `stopped` + 结算计时，
     * 并补一条系统通知。**不写总结卡**（原型的停止总是伴随总结，手动停止没有对应字面串，
     * 不臆造）。
     */
    override suspend fun stopRun(id: String) = gate.withLock {
        val run = snapshot.value.runs.firstOrNull { it.id == id } ?: return@withLock
        stopElapsedLocked(id)
        clearTimerLocked(id)
        mutateRun(id) { it.copy(status = RunStatus.Stopped, outcome = RunOutcome.Stopped) }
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

    /** `selectWorkspace`（js/flows2.js:638-645）：**只接受当前端候选池内的 id**。 */
    override suspend fun setWorkspace(id: String) = gate.withLock {
        val settings = settingsState.value
        if (workspacePool(settings.end).none { it.id == id }) return@withLock
        settingsState.value = settings.copy(workspaceId = id)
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
            scope.launch { settingsStore.setEnd(end) }
        }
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

    /** `selectPolicy`（js/flows2.js:631-637）：不持久化（§9 Q-08 只落三键）。 */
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
     * `resetDemo`（js/core.js:417-420）：Android 侧 = 清偏好 + 回种子 + 重建运行期态，
     * **不是** `location.reload()`（§4.9 末行 / RISK-05）。
     */
    override suspend fun resetDemo() {
        settingsStore.clear()
        gate.withLock {
            idSeq = 0
            snapshot.value = bootSnapshot()
            applySeedRuntime()
            settingsState.value = AppSettings()
        }
    }

    /* ---------------- 内部机制（`*Locked` 一律要求已持锁，且自身不再取锁） ---------------- */

    private fun mutateRun(id: String, block: (Run) -> Run) {
        val s = snapshot.value
        snapshot.value = s.copy(runs = s.runs.map { if (it.id == id) block(it) else it })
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

    private companion object {
        /** `approveFlow` 的收尾延迟（js/flows.js:134 `cfg.finalDelay || 900`）。 */
        const val FINAL_DELAY_MS = 900L
    }
}
