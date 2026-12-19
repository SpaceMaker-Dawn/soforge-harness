package com.soforge.mobile.core.data

import com.soforge.mobile.core.model.AppNotification
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.AppSettings
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.CreateDraft
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.EnvProfile
import com.soforge.mobile.core.model.EnvTestResult
import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.ModelProfile
import com.soforge.mobile.core.model.MotionMode
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.ThemeMode
import com.soforge.mobile.core.longtask.LongTaskProjection
import com.soforge.mobile.core.longtask.ReconciliationSummary
import com.soforge.mobile.core.model.Workspace
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/**
 * 数据契约（§4.9）。**读 / 订阅返回 `Flow`，动作是 `suspend`**；[DemoRepository] 是唯一实现（§10 判据 2）。
 *
 * 分层约束（§2.7）：`feature` 包 只能经注入点拿到本接口，**不得**引用 [DemoRepository] 具体类型，
 * 也不得直接读 seed 常量。真接口接入时替换点集中在这一处（§4.10 末行）。
 */
interface SoforgeRepository {

    /* ---------------- 订阅面（13 + 1） ---------------- */

    /** 15 枚预设（`SoforgeData.PRESETS`）。 */
    fun presets(): Flow<List<Preset>>

    /** 单枚预设（对应 `PRESET_BY_ID`，js/data.js:363）。 */
    fun preset(id: String): Flow<Preset?>

    /** 运行列表，**按 runOrder 保序**（不是按 Map 遍历序）。 */
    fun runs(): Flow<List<Run>>

    fun run(id: String): Flow<Run?>

    /** 含已决策。 */
    fun approvals(): Flow<List<Approval>>

    /** 待办（js/flows2.js:716 用到的 `K.pendingApprovals()`）。 */
    fun pendingApprovals(): Flow<List<Approval>>

    /** 产物，新→旧（原型 `unshift` 保序）。 */
    fun artifacts(): Flow<List<Artifact>>

    /**
     * 某运行的产物——§8 D-19 要求的**唯一读法**：由 `Artifact.runId` 反查，
     * 不去读 `Run.artifacts`（那是 seed 溯源位，双源会串台）。
     */
    fun artifactsOf(runId: String): Flow<List<Artifact>>

    /** 含已读。 */
    fun notifications(): Flow<List<AppNotification>>

    fun unreadCount(): Flow<Int>

    /** **按端过滤**（对应 `workspacePool()`，js/core.js:88-92）。这是端语义的唯一落点（§5.4）。 */
    fun workspaces(end: EndKind): Flow<List<Workspace>>

    /** 4 枚运行环境。 */
    fun envs(): Flow<List<EnvProfile>>

    /**
     * 可选模型清单（演示 4 枚，见 [com.soforge.mobile.core.data.seed.ModelSeed]）。
     *
     * **原型无此数据源**（`design/mobile/js/data.js` 只有 `ENVS`，`model` 是其中一枚运行环境），
     * 本方法是 2026-12-18 模型接入批加的订阅腿，登记在 README §5 行 21。
     * 消费点是运行页输入框动作条上的模型选择器；**选中态只作用界面**——契约里没有「带模型发起 /
     * 改运行现场模型」的命令，骨架也不假装有一条。
     */
    fun models(): Flow<List<ModelProfile>>

    /**
     * 偏好快照（`state.settings` + `savePrefs`）。
     *
     * ⚠ 与 §4.9 表格的一处**刻意的加宽**：声明成 `StateFlow` 而非 `Flow`。
     *   理由是宿主要在**首帧**就拿到主题/动效档（`SoforgeTheme(themeMode, motionMode)`），
     *   而裸 `Flow` 在组合里必须配一个初值才能 `collectAsState(initial = …)`——那个初值只能凭空猜，
     *   猜错就多一次「先暗后亮」的闪。`StateFlow` 保证有当前值，且它仍是 `Flow` 的子类型，
     *   按 §4.9 写成 `Flow` 的消费方不受影响。已登记在 README 的偏差清单。
     */
    fun settings(): StateFlow<AppSettings>

    /* ---------------- 命令面 ---------------- */

    /** 发起运行：新建 Run、`totalSteps = 6`、插入到列表**头部**，随后按 flow 启动模拟（js/flows2.js:576-606）。 */
    suspend fun createRun(draft: CreateDraft): Run

    /** 复刻 `simulateImageRun / WriteRun / OpsRun` 的排队节奏（骨架用 `delay()`）。 */
    suspend fun startSimulation(runId: String, flow: FlowKind)

    /** 追加 prompt 步并驱动下一步（js/flows2.js:376）。 */
    suspend fun sendFollowup(runId: String, text: String)

    /** 三态决策：都要写 `status / resolvedAt / note` 并落时间线（§4.9）。 */
    suspend fun approve(id: String)

    suspend fun reject(id: String)

    suspend fun modify(id: String, note: String)

    /**
     * 暂停。**含前置校验**：非 running / waiting_approval 时不暂停并返回拒绝原因
     * （js/flows2.js:421-424 的「无法暂停」提示）。
     */
    suspend fun pauseRun(id: String): PauseOutcome

    suspend fun resumeRun(id: String)

    /** 放弃 / 停止（§1.5 动作族「运行控制」含 `stop-run`；§4.9 表格未列，此处补齐）。 */
    suspend fun stopRun(id: String)

    /**
     * 运行中新拦一道审批 + 发通知，并把运行推到 `waiting_approval`（js/flows.js:184-203 的 `createApproval`）。
     *
     * ⚠ 与 §4.9 表格的一处**命名差异**（落码时按盘面实测取值）：
     *   js 侧 `registerApproval(aprId, cfg)`（:176-182）只做「决策回调绑定」，
     *   真正的「新建审批」是同文件的 `createApproval(run, data)`（:184-203）。
     *   Kotlin 侧不需要回调注册表（`approve/reject/modify` 内部按 cfg 分支），
     *   因此契约只暴露本方法；`registerApproval` 这个名字**不保留**，差异已登记在回报里。
     */
    suspend fun createApproval(runId: String, spec: ApprovalSpec): Approval

    /** 固定 650ms 的连通性测试；三态 `testing → ok | limited` 由 `EnvProfile.status` 决定。 */
    suspend fun testEnv(envId: EnvId): EnvTestResult

    suspend fun markRead(id: String)

    suspend fun markAllRead()

    /** 按 `action.type == approval && action.targetId == approvalId` 批量置已读（js/core.js:110-112）。 */
    suspend fun markNotifForApprovalRead(approvalId: String)

    /** 复制用的文本（原型是 `navigator.clipboard.writeText(path)`，Android 侧由 ui 交 ClipboardManager）。 */
    fun artifactPathOf(id: String): String?

    /**
     * 该运行的**计时起点**（js 的 `run.timerStartedAt`，属内核运行态，不进 [Run] 数据类——§4.5 裁定 2）。
     * 未计时（暂停 / 终态）返回 null。这是 RISK-04 要求的唯一取值口：
     * 展示侧用 `core/state/RunTicker.kt` 的 `elapsedLabel(run, startedAt, now)` 现算，
     * 不得把种子里的 `createdAtLabel` / `time` 当时间戳反推。
     */
    fun timerStartedAt(runId: String): Long?

    /**
     * 导出请求（§7 RISK-05：原型的 `Blob + a[download]` 在 Android 无对应物）。
     * Repository 只给出「文件名 + mime + 正文」，SAF 由 ui 侧发起；返回 null 表示产物不存在。
     */
    fun artifactExportRequest(id: String): ArtifactExport?

    /* ---------------- 偏好与端 ---------------- */

    suspend fun setWorkspace(id: String)

    /** 切端：调用序必须照 §5.2（短路 → 设 end → 取该端池首项设 workspace → 持久化 → 刷新 + Toast）。 */
    suspend fun setEnd(end: EndKind)

    suspend fun setTheme(theme: ThemeMode)

    suspend fun setMotion(motion: MotionMode)

    suspend fun setDefaultApproval(mode: ApprovalMode)

    suspend fun setNotify(enabled: Boolean)

    suspend fun setQuotaAlert(enabled: Boolean)

    /**
     * 模型 API Key：写本机 + 落 [SettingsStore] 的第 4 枚持久化键（README §5 行 22）。
     *
     * ⚠ 密钥红线：实现方**不得**把入参写进日志 / 审计 / 任何可读串；展示侧一律走掩码
     *   （`feature/settings` 的 `apiKeyStatusOf` 只给「已设置 · 末 4 位」）。空串＝清除。
     */
    suspend fun setModelApiKey(value: String)

    /** 重置演示：清偏好 + 回种子（Android 侧**不是** `location.reload()`，§4.9 末行）。 */
    suspend fun resetDemo()

    /* ---------------- 手机本地工作区 / 长任务（2026-12-18 真实接入批） ---------------- */

    /**
     * 新建手机本地工作区（`手机作为工作区` 档）：`name` 为空时顺延 `project1` / `project2`…，
     * 传入则由用户指定名字。目录落在设备根目录 `soforge-harness/<name>`（未授权时回落应用私有目录），
     * 新建后自动切换为当前工作区。
     */
    suspend fun createPhoneWorkspace(name: String?): Workspace

    /**
     * 某次运行的长任务投影（`SessionProjection.longTask` 的等价物）。仅手机本地执行的长任务有值；
     * 未开始或种子运行返回 null。投影按 `unit` / `progress` 事件折叠，终态不回退。
     */
    fun longTask(runId: String): Flow<LongTaskProjection?>

    /**
     * 最近一次**真盘对账**的读数（1130 B1）：扫了几份归档、恢复几枚运行、产物在盘/缺失各几何、
     * 撤了几条待确认。冷启动 / 切端 / 切工作区后由实现更新，界面只读这一枚，不另立真值。
     */
    fun reconciliation(): Flow<ReconciliationSummary>
}

/** `pauseRun` 的结果（js/flows2.js:424 的分支）。 */
enum class PauseOutcome {
    /** 已置 paused。 */
    Paused,

    /** 当前状态不允许暂停（非 running / waiting_approval）。 */
    RefusedNotActive
}

/**
 * 运行期新拦审批的载荷（对应 js/flows.js:184-203 里 `data` 用到的键）。
 * 默认值逐字取自 `createApproval` 的兜底串（`:189` `'允许一次'`、`:191` 的 policy 缺省）。
 */
data class ApprovalSpec(
    val risk: String,
    val riskLabel: String,
    val icon: String,
    val title: String,
    val reason: String,
    val commands: List<String> = emptyList(),
    val paramJson: String = "",
    val confirmLabel: String = "允许一次",
    val modifyDefault: String = "",
    val impacts: List<String> = emptyList(),
    val policy: String = "写盘与外部发布前必须确认 · 来自工作区策略",
    /** 可选：新审批把状态条改成什么（js/flows.js:196 `if (data.ticker)`）。 */
    val ticker: List<com.soforge.mobile.core.model.TickerSegment> = emptyList(),
    /** 通知正文里「等待你的确认。」之外的补充串（js/flows.js:199）。 */
    val notifyBody: String = ""
)

/** 一次导出所需的三件套（SAF 侧参数）。 */
data class ArtifactExport(
    val filename: String,
    val mime: String,
    val text: String
)
