package com.soforge.mobile.core.longtask

import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.ApprovalStatus
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.ArtifactPreview
import com.soforge.mobile.core.model.ArtifactType
import com.soforge.mobile.core.model.DocBlock
import com.soforge.mobile.core.model.LogLine
import com.soforge.mobile.core.model.LogTone
import com.soforge.mobile.core.model.PreviewKind
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.RunStep
import com.soforge.mobile.core.model.SummaryMetric
import com.soforge.mobile.core.model.SummaryTone
import com.soforge.mobile.core.model.TickerRole
import com.soforge.mobile.core.model.TickerSegment
import com.soforge.mobile.core.model.StepBody
import com.soforge.mobile.core.model.StepState
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * 手机端运行归档与真盘对账（1130 B1 的实现面）。
 *
 * 为什么需要它：手机侧的运行 / 产物 / 审批 / 通知过去**只**活在 [DemoRepository] 的内存快照里，
 * 而工作区文件与长任务台账落在磁盘上——进程被杀后「盘上有产物、界面无运行」，
 * 与「产物为准、台账只是镜像」的桌面口径不对称。本文件补上中间那一面：
 *
 * · **运行归档** `.soforge/runs/<sha16(runId)>.json`：里程碑粒度（首次持久化 / 计划播种 /
 *   每次 `report_unit` / 终态）镜像当前运行的标量字段 + 时间线 + 产物引用 + 审批；
 * · **对账** [reconcileArchive]：以真盘为准修正——产物按盘取舍、在途运行不冒充运行中
 *   （置 `paused` + `nextAction`，对齐桌面 `artifact-missing` 的「终态不回退但不谎报」）、
 *   重启后失效的待确认审批按拒绝收口（D-03）、台账终态与 `artifactPath` 存在性出
 *   `artifact-present` / `artifact-missing` 两组证据。
 *
 * 归档**不是**事实源：台账（[LongTaskLedger]）与工作区文件优先，归档只是「运行这一条记录」的镜像；
 * 两者冲突时按台账重建投影。字段形制与桌面 `SCHEMA_VERSION` 一样带版本位、未知键整份拒收，
 * 免得将来加字段把老档案读成脏数据。
 *
 * ⚠ 凭据红线：归档正文里没有 `modelApiKey`、没有绝对路径（产物只存工作区相对路径），
 *   序列化面（[phoneRunArchiveJson]）的键集是闭集，新增键必须同批改 [ARCHIVE_RUN_KEYS]。
 */

/* ---------------- 归档形制（字段闭集） ---------------- */

const val PHONE_RUN_ARCHIVE_VERSION = 1

/** 单份运行归档上限（1 MiB）：超限整份拒写，宁可不归档也不写半份炸读路径。 */
const val PHONE_RUN_ARCHIVE_MAX_BYTES = 1024L * 1024L

private val ARCHIVE_RUN_KEYS = setOf(
    "id", "title", "agent", "env", "envLabel", "approvalMode", "status", "outcome",
    "elapsedSec", "doneSteps", "totalSteps", "goal", "createdAtLabel", "timeDivider",
    "ticker", "quickReplies", "artifacts", "steps", "flow", "tier", "notify",
    "workspaceId", "presetId", "startedAt", "nextAction"
)

private val ARCHIVE_TOP_KEYS = setOf("version", "updatedAt", "run", "artifactRefs", "approvals", "units")

/** 归档里的产物引用：正文与预览一律从盘重建（产物为准，不在归档里复制正文）。 */
data class ArchivedArtifactRef(
    val id: String,
    val path: String,
    val unitKey: String
)

/** 一份运行归档的内存形制。 */
data class PhoneRunArchive(
    val run: Run,
    val artifactRefs: List<ArchivedArtifactRef>,
    val approvals: List<Approval>,
    /** 归档那一刻的台账单元快照（台账缺失/损坏时的重建依据）。 */
    val units: List<LongTaskUnit>
)

fun phoneRunArchiveJson(
    run: Run,
    artifactRefs: List<ArchivedArtifactRef>,
    approvals: List<Approval>,
    units: List<LongTaskUnit>,
    updatedAt: Long
): String = JSONObject().apply {
    put("version", PHONE_RUN_ARCHIVE_VERSION)
    put("updatedAt", updatedAt)
    put("run", runJson(run))
    put("artifactRefs", JSONArray().apply {
        artifactRefs.forEach { put(JSONObject().apply {
            put("id", it.id)
            put("path", it.path)
            put("unitKey", it.unitKey)
        }) }
    })
    put("approvals", JSONArray().apply { approvals.forEach { put(approvalJson(it)) } })
    put("units", unitsJson(units))
}.toString()

/** 严格解析归档：版本不符 / 未知顶层键 / 缺运行主体 → 整份返回 null（调用方忽略坏文件）。 */
fun parsePhoneRunArchive(text: String): PhoneRunArchive? = runCatching {
    val o = JSONObject(text)
    if (o.optInt("version", -1) != PHONE_RUN_ARCHIVE_VERSION) return null
    if (o.keys().asSequence().any { it !in ARCHIVE_TOP_KEYS }) return null
    val runObj = o.optJSONObject("run") ?: return null
    if (runObj.keys().asSequence().any { it !in ARCHIVE_RUN_KEYS }) return null
    val id = runObj.optString("id")
    if (id.isBlank()) return null
    val run = runFromJson(runObj) ?: return null
    val refs = o.optJSONArray("artifactRefs").let { arr ->
        if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { i ->
            val r = arr.optJSONObject(i) ?: return@mapNotNull null
            val path = r.optString("path")
            if (path.isBlank()) return@mapNotNull null
            ArchivedArtifactRef(r.optString("id").ifBlank { "art-$id-${i + 1}" }, path, r.optString("unitKey"))
        }
    }
    val approvals = o.optJSONArray("approvals").let { arr ->
        if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { i -> approvalFromJson(arr.optJSONObject(i) ?: return@mapNotNull null) }
    }
    val units = unitsFromJson(o.optJSONArray("units"))
    PhoneRunArchive(run, refs, approvals, units)
}.getOrNull()

/* ---------------- 逐字段序列化（只动本批新增位，其余照字段名落） ---------------- */

private fun runJson(run: Run): JSONObject = JSONObject().apply {
    put("id", run.id)
    put("title", run.title)
    put("agent", run.agent)
    put("env", run.env.wire)
    put("envLabel", run.envLabel)
    put("approvalMode", run.approvalMode.wire)
    put("status", run.status.wire)
    run.outcome?.let { put("outcome", it.wire) }
    put("elapsedSec", run.elapsedSec)
    put("doneSteps", run.doneSteps)
    put("totalSteps", run.totalSteps)
    put("goal", run.goal)
    put("createdAtLabel", run.createdAtLabel)
    put("timeDivider", run.timeDivider)
    put("ticker", JSONArray().apply { run.ticker.forEach { put(JSONObject().apply { put("r", it.role.wire); put("t", it.text) }) } })
    put("quickReplies", JSONArray().apply { run.quickReplies.forEach { put(it) } })
    put("artifacts", JSONArray().apply { run.artifacts.forEach { put(it) } })
    put("steps", stepsJson(run.steps))
    put("flow", run.flow.wire)
    put("tier", run.tier.wire)
    put("notify", run.notifyOnFinish)
    put("workspaceId", run.workspaceId)
    put("presetId", run.presetId)
    put("startedAt", run.startedAt)
    run.nextAction?.let { put("nextAction", it) }
}

private fun runFromJson(o: JSONObject): Run? {
    val id = o.optString("id")
    if (id.isBlank()) return null
    val outcome = if (o.has("outcome")) com.soforge.mobile.core.model.RunOutcome.fromWire(o.optString("outcome")) else null
    return Run(
        id = id,
        title = o.optString("title"),
        agent = o.optString("agent"),
        // EnvId.fromWire 可空（枚举无兜底档，§4.8）：手机本地运行恒属工作区环境，按此回落
        env = com.soforge.mobile.core.model.EnvId.fromWire(o.optString("env")) ?: com.soforge.mobile.core.model.EnvId.Workspace,
        envLabel = o.optString("envLabel"),
        approvalMode = com.soforge.mobile.core.model.ApprovalMode.fromWire(o.optString("approvalMode")),
        status = RunStatus.fromWire(o.optString("status")),
        outcome = outcome,
        elapsedSec = o.optInt("elapsedSec", 0),
        doneSteps = o.optInt("doneSteps", 0),
        totalSteps = o.optInt("totalSteps", 6),
        goal = o.optString("goal"),
        createdAtLabel = o.optString("createdAtLabel", "刚刚"),
        timeDivider = o.optString("timeDivider", "今天 · 刚刚"),
        ticker = o.optJSONArray("ticker").let { arr ->
            if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { i ->
                val s = arr.optJSONObject(i) ?: return@mapNotNull null
                TickerSegment(TickerRole.fromWire(s.optString("r")), s.optString("t"))
            }
        },
        quickReplies = o.optJSONArray("quickReplies").stringList(),
        // 产物 id 以盘为真重算（见 reconcileArchive），归档里的这份只作兜底
        artifacts = o.optJSONArray("artifacts").stringList(),
        steps = stepsFromJson(o.optJSONArray("steps"), id),
        flow = com.soforge.mobile.core.model.FlowKind.fromWire(o.optString("flow")),
        tier = com.soforge.mobile.core.model.TierId.fromWire(o.optString("tier")),
        notifyOnFinish = o.optBoolean("notify", true),
        workspaceId = o.optString("workspaceId"),
        presetId = o.optString("presetId"),
        startedAt = o.optLong("startedAt", 0L),
        nextAction = if (o.has("nextAction")) o.optString("nextAction").ifBlank { null } else null
    )
}

/**
 * 时间线序列化：**只覆盖手机本地长任务真实产出的四种步骤形制**（prompt / tool(LogLines) / approval / summary）。
 * 未知类型或未知正文一律丢该步（读路径不炸、不臆造正文），其余字段按名落。
 */
private fun stepsJson(steps: List<RunStep>): JSONArray = JSONArray().apply {
    steps.forEach { s ->
        when (s) {
            is RunStep.Prompt -> put(JSONObject().apply {
                put("t", "prompt"); put("id", s.id); put("at", s.at); put("label", s.label)
                put("text", s.text); put("fu", s.isFollowup)
            })
            is RunStep.Tool -> put(JSONObject().apply {
                put("t", "tool"); put("id", s.id); put("tool", s.tool); put("summary", s.summary)
                put("meta", s.meta); put("state", s.state.wire)
                val lines = (s.body as? StepBody.LogLines)?.lines
                if (lines != null) {
                    put("body", "log")
                    put("lines", JSONArray().apply { lines.forEach { put(JSONObject().apply { put("k", it.tone.wire); put("x", it.text) }) } })
                } else put("body", "none")
            })
            is RunStep.Approval -> put(JSONObject().apply { put("t", "approval"); put("id", s.id); put("apr", s.approvalId) })
            is RunStep.Summary -> put(JSONObject().apply {
                put("t", "summary"); put("id", s.id); put("tone", s.tone.wire); put("kicker", s.kicker)
                put("title", s.title); put("desc", s.desc)
                put("metrics", JSONArray().apply { s.metrics.forEach { put(JSONObject().apply { put("i", it.icon); put("x", it.text) }) } })
                put("artifacts", JSONArray().apply { s.artifactIds.forEach { put(it) } })
            })
            // RunStep.Changes / Image 等形制不由手机本地链路产出：整步丢弃，不做半份还原
            else -> Unit
        }
    }
}

private fun stepsFromJson(arr: JSONArray?, runId: String): List<RunStep> {
    if (arr == null) return emptyList()
    val out = ArrayList<RunStep>(arr.length())
    for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        val stepId = o.optString("id").ifBlank { "$runId-sr$i" }
        when (o.optString("t")) {
            "prompt" -> out.add(RunStep.Prompt(stepId, o.optString("at", "现在"), o.optString("label"), o.optString("text"), o.optBoolean("fu", false)))
            "tool" -> out.add(
                RunStep.Tool(
                    id = stepId,
                    tool = o.optString("tool"),
                    summary = o.optString("summary"),
                    meta = o.optString("meta"),
                    state = StepState.fromWire(o.optString("state")),
                    body = if (o.optString("body") == "log") {
                        val lines = o.optJSONArray("lines")
                        StepBody.LogLines(if (lines == null) emptyList() else (0 until lines.length()).mapNotNull { j ->
                            val l = lines.optJSONObject(j) ?: return@mapNotNull null
                            LogLine(LogTone.fromWire(l.optString("k")), l.optString("x"))
                        })
                    } else StepBody.None
                )
            )
            "approval" -> {
                val apr = o.optString("apr")
                if (apr.isNotBlank()) out.add(RunStep.Approval(stepId, apr))
            }
            "summary" -> out.add(
                RunStep.Summary(
                    id = stepId,
                    tone = SummaryTone.fromWire(o.optString("tone")),
                    kicker = o.optString("kicker"),
                    title = o.optString("title"),
                    desc = o.optString("desc"),
                    metrics = o.optJSONArray("metrics").let { m ->
                        if (m == null) emptyList() else (0 until m.length()).mapNotNull { j ->
                            val e = m.optJSONObject(j) ?: return@mapNotNull null
                            SummaryMetric(e.optString("i"), e.optString("x"))
                        }
                    },
                    artifactIds = o.optJSONArray("artifacts").stringList()
                )
            )
            else -> Unit
        }
    }
    return out
}

private fun approvalJson(a: Approval): JSONObject = JSONObject().apply {
    put("id", a.id); put("runId", a.runId); put("stepId", a.stepId)
    put("status", a.status.wire); put("resolvedAt", a.resolvedAt); put("note", a.note)
    put("risk", a.risk); put("riskLabel", a.riskLabel); put("icon", a.icon)
    put("title", a.title); put("reason", a.reason); put("paramJson", a.paramJson)
    put("confirmLabel", a.confirmLabel); put("policy", a.policy); put("createdAt", a.createdAt)
    put("impacts", JSONArray().apply { a.impacts.forEach { put(it) } })
}

/**
 * 审批状态闭集回落：模型侧 `ApprovalStatus` 没有 `fromWire`（§4.9 的枚举只带 `isPending`），
 * 归档读路径自带一份。**未知值取 Pending** 而不是猜一个终态——
 * [reconcileArchive] 的第 3 步会把随归档复活的 pending 一律按拒绝收口（D-03），
 * 所以脏值最坏结果是「多一条已拒绝记录」，不会被读成「已放行」。
 */
private fun approvalStatusFromWire(value: String?): ApprovalStatus = when (value) {
    "approved" -> ApprovalStatus.Approved
    "rejected" -> ApprovalStatus.Rejected
    "modified" -> ApprovalStatus.Modified
    else -> ApprovalStatus.Pending
}

private val APPROVAL_KEYS = setOf(
    "id", "runId", "stepId", "status", "resolvedAt", "note", "risk", "riskLabel", "icon",
    "title", "reason", "paramJson", "confirmLabel", "policy", "createdAt", "impacts"
)

private fun approvalFromJson(o: JSONObject): Approval? {
    val id = o.optString("id")
    val runId = o.optString("runId")
    if (id.isBlank() || runId.isBlank()) return null
    if (o.keys().asSequence().any { it !in APPROVAL_KEYS }) return null
    return Approval(
        id = id,
        runId = runId,
        stepId = o.optString("stepId"),
        status = approvalStatusFromWire(o.optString("status")),
        resolvedAt = o.optString("resolvedAt"),
        note = o.optString("note"),
        risk = o.optString("risk"),
        riskLabel = o.optString("riskLabel"),
        icon = o.optString("icon"),
        title = o.optString("title"),
        reason = o.optString("reason"),
        commands = emptyList(),
        paramJson = o.optString("paramJson"),
        params = emptyList(),
        confirmLabel = o.optString("confirmLabel"),
        modifyDefault = "",
        impacts = o.optJSONArray("impacts").stringList(),
        policy = o.optString("policy"),
        createdAt = o.optString("createdAt")
    )
}

private fun unitsJson(units: List<LongTaskUnit>): JSONArray = JSONArray().apply {
    units.forEach { u ->
        put(JSONObject().apply {
            put("key", u.key); put("title", u.title); put("status", u.status.wire)
            u.artifactPath?.let { put("artifactPath", it) }
            u.conclusion?.let { put("conclusion", it) }
        })
    }
}

private fun unitsFromJson(arr: JSONArray?): List<LongTaskUnit> {
    if (arr == null) return emptyList()
    val out = ArrayList<LongTaskUnit>(arr.length())
    val seen = HashSet<String>()
    for (i in 0 until arr.length()) {
        val o = arr.optJSONObject(i) ?: continue
        val key = o.optString("key")
        val status = LongTaskUnitStatus.fromWire(o.optString("status")) ?: continue
        if (key.isBlank() || key.length > 120 || !seen.add(key)) continue
        val artifact = if (o.has("artifactPath")) o.optString("artifactPath").ifBlank { null } else null
        if (artifact != null && !isValidReadScopeEntry(artifact)) continue
        val conclusion = if (o.has("conclusion")) o.optString("conclusion").ifBlank { null } else null
        out.add(LongTaskUnit(key, o.optString("title"), status, artifact, conclusion))
    }
    return out
}

private fun JSONArray?.stringList(): List<String> =
    if (this == null) emptyList() else (0 until length()).map { optString(it) }.filter { it.isNotEmpty() }

/* ---------------- 对账（产物为准） ---------------- */

/** 一次对账的读数（写进运行恢复卡与 [com.soforge.mobile.core.data.SoforgeRepository.reconciliation]）。 */
data class ReconciliationSummary(
    val workspaceId: String = "",
    val scanned: Int = 0,
    val recovered: Int = 0,
    val pausedRuns: Int = 0,
    val artifactsKept: Int = 0,
    val artifactsDropped: Int = 0,
    val artifactPresent: Int = 0,
    val artifactMissing: Int = 0,
    val revokedApprovals: Int = 0,
    val at: Long = 0L
)

/** 单个运行的对账结果。 */
data class ReconciledRun(
    val run: Run,
    val artifacts: List<Artifact>,
    val approvals: List<Approval>,
    val projection: LongTaskProjection,
    /** 台账 done 且产物仍在盘（`artifact-present`）。 */
    val present: List<String>,
    /** 台账 done 但产物已不在盘（`artifact-missing`）。 */
    val missing: List<String>,
    val droppedArtifacts: Int,
    val revokedApprovals: Int,
    val paused: Boolean
)

/**
 * 按真盘修正一份归档。
 *
 * 三条硬口径：
 * 1. **产物为准**：归档登记的产物必须仍在工作区里、且能读出正文，否则该卡片不重建（`droppedArtifacts` 计数）；
 * 2. **不冒充在跑**：进程重启后没有 runner，`running` / `waiting_approval` 一律落 `paused` 并写 `nextAction`，
 *    时间线补一张中性的「现场核对」总结卡说明发生了什么；
 * 3. **确认门不跨进程复活**（D-03）：`pending` 审批按 `rejected` 收口（`note` 记失效原因），
 *    不自动放行——运行已不在跑，「会话内记住」的授权面也就随之失效。
 *
 * @param filesOnDisk 工作区当前文件相对路径集（`PhoneWorkspaceStore.listFiles`，已排除 `.soforge`）
 * @param ledgerUnits 台账单元（有效台账优先；null/空 → 用归档快照重建）
 */
fun reconcileArchive(
    archive: PhoneRunArchive,
    filesOnDisk: Set<String>,
    ledgerUnits: List<LongTaskUnit>?,
    readContent: (String) -> String?,
    presetName: String,
    now: Long
): ReconciledRun {
    val run0 = archive.run
    val units = ledgerUnits?.takeIf { it.isNotEmpty() } ?: archive.units
    val (createdLabel, divider) = runTimeLabels(run0.startedAt, now)

    // 1) 产物只认还在盘上、且能读出正文的：文件被删 → 卡片不重建（计数进现场核对卡）
    val artifacts = ArrayList<Artifact>(archive.artifactRefs.size)
    var dropped = 0
    archive.artifactRefs.forEachIndexed { index, ref ->
        val content = if (ref.path in filesOnDisk) readContent(ref.path) else null
        if (content == null) {
            dropped++
        } else {
            artifacts.add(
                phoneDocArtifact(
                    artifactId = ref.id.ifBlank { "art-${run0.id}-${index + 1}" },
                    runId = run0.id,
                    agent = run0.agent,
                    path = ref.path,
                    content = content,
                    presetName = presetName,
                    time = createdLabel,
                    unitKey = ref.unitKey
                )
            )
        }
    }
    val survivingIds = artifacts.map { it.id }

    // 2) 台账对账证据：done 单元的 artifactPath 在盘 / 不在盘（1130 B4 的 artifact-present / artifact-missing）
    val donePaths = units.filter { it.status == LongTaskUnitStatus.Done }.mapNotNull { it.artifactPath }
    val present = donePaths.filter { it in filesOnDisk }
    val missing = donePaths.filterNot { it in filesOnDisk }

    // 3) 审批（D-03）：pending 一律按拒绝收口，绝不自动放行；已决策的原样保留
    var revoked = 0
    val approvals = archive.approvals.map { a ->
        if (a.status != ApprovalStatus.Pending) a else {
            revoked++
            a.copy(
                status = ApprovalStatus.Rejected,
                resolvedAt = createdLabel,
                note = "进程已重启，现场确认失效：该动作未执行"
            )
        }
    }
    val keptApprovalIds = approvals.map { it.id }.toSet()

    // 4) 在途不冒充在跑：没有 runner 就落 paused + nextAction
    val wasInFlight = run0.status == RunStatus.Running || run0.status == RunStatus.WaitingApproval

    var next = run0.copy(
        status = if (wasInFlight) RunStatus.Paused else run0.status,
        artifacts = survivingIds,
        // 孤儿审批步（对应审批未随归档落盘）一并丢掉，免得时间线点开空白卡
        steps = run0.steps.filterNot { it is RunStep.Approval && it.approvalId !in keptApprovalIds },
        createdAtLabel = createdLabel,
        timeDivider = divider,
        nextAction = when {
            wasInFlight -> "继续或重新发起即可；已交付单元不会重做"
            missing.isNotEmpty() || dropped > 0 -> "有产物已不在盘上，可重新发起该单元"
            else -> run0.nextAction
        },
        ticker = if (wasInFlight) recoveryTicker() else run0.ticker
    )

    // 5) 现场核对卡：只在真出现不一致时补一张，全盘对得上就不制造噪音
    val needsCard = wasInFlight || missing.isNotEmpty() || dropped > 0 || revoked > 0
    if (needsCard) {
        val parts = ArrayList<String>(4)
        if (wasInFlight) parts.add("上次进程被终止，已交付现场从盘上恢复")
        if (missing.isNotEmpty()) parts.add("${missing.size} 项台账标记完成的产物已不在盘上（${missing.joinToString("、").take(120)}）")
        if (dropped > 0) parts.add("$dropped 条产物登记已随文件删除失效")
        if (revoked > 0) parts.add("$revoked 条待确认已按拒绝收口")
        val metrics = ArrayList<SummaryMetric>(3)
        if (wasInFlight) metrics.add(SummaryMetric("pause", "已暂停"))
        metrics.add(SummaryMetric("file", "产物 ${artifacts.size} 份在盘"))
        if (missing.isNotEmpty()) metrics.add(SummaryMetric("warn", "台账缺失 ${missing.size} 项"))
        next = next.copy(
            steps = next.steps + RunStep.Summary(
                id = "${next.id}-rec",
                tone = SummaryTone.Neutral,
                kicker = "RECOVERED · 现场核对",
                title = if (wasInFlight) "现场已恢复，等你继续" else "现场已按真盘核对",
                desc = parts.joinToString("；") + "。",
                metrics = metrics,
                artifactIds = survivingIds
            )
        )
    }

    // 6) 投影重建：running 单元回 pending（没人接着跑），currentKey 清空
    val normalized = units.map { if (it.status == LongTaskUnitStatus.Running) it.copy(status = LongTaskUnitStatus.Pending) else it }
    val projection = LongTaskProjection(
        known = normalized.isNotEmpty(),
        units = normalized,
        currentKey = null,
        derivedFromSeq = normalized.size.toLong()
    )

    return ReconciledRun(
        run = next,
        artifacts = artifacts,
        approvals = approvals,
        projection = projection,
        present = present,
        missing = missing,
        droppedArtifacts = dropped,
        revokedApprovals = revoked,
        paused = wasInFlight
    )
}

/** 恢复态的状态条（数据串，形制对齐 `DemoRepository.tickerOf`）。 */
private fun recoveryTicker(): List<TickerSegment> = listOf(
    TickerSegment(TickerRole.Prompt, ">"),
    TickerSegment(TickerRole.Mid, "recover"),
    TickerSegment(TickerRole.Cmd, "现场已从工作区恢复")
)

/**
 * 手机工作区文档产物的**唯一**构造口（1130 B1）：
 * 实时链路（`launchPhoneRun` 收尾）与对账链路（[reconcileArchive]）共用，避免两处各写一份预览派生。
 */
fun phoneDocArtifact(
    artifactId: String,
    runId: String,
    agent: String,
    path: String,
    content: String,
    presetName: String,
    time: String,
    unitKey: String = ""
): Artifact {
    val filename = path.substringAfterLast('/')
    return Artifact(
        id = artifactId,
        type = ArtifactType.Doc,
        typeLabel = "文档",
        filename = filename,
        title = path,
        runId = runId,
        agent = agent,
        meta = "手机工作区 · ${content.length} 字",
        size = "%.1f KB".format(content.toByteArray(Charsets.UTF_8).size / 1024.0),
        time = time,
        previewKind = PreviewKind.Doc,
        preview = ArtifactPreview.Document(
            title = path,
            meta = listOf("手机工作区", presetName),
            blocks = content.lines().filter { it.isNotBlank() }.take(6)
                .map { DocBlock.Paragraph(it.take(160)) }
        ),
        content = content,
        mime = if (filename.endsWith(".json")) "application/json" else "text/markdown",
        path = path,
        unitKey = unitKey
    )
}

/** 进程重启后的相对时间串（数据串，与 seed 的 `createdAtLabel` 同形态，不进 UI 词条面）。 */
fun relativeTimeLabel(at: Long, now: Long): String {
    if (at <= 0L) return "刚刚"
    val delta = (now - at).coerceAtLeast(0L)
    val minutes = delta / 60_000L
    val hours = delta / 3_600_000L
    val days = delta / 86_400_000L
    return when {
        minutes < 1L -> "刚刚"
        minutes < 60L -> "${minutes} 分钟前"
        hours < 24L -> "${hours} 小时前"
        else -> "${days} 天前"
    }
}

/** 归档时间戳 → 运行卡的两枚展示串（`createdAtLabel` / `timeDivider`）。 */
fun runTimeLabels(at: Long, now: Long): Pair<String, String> {
    val label = relativeTimeLabel(at, now)
    val clock = if (at > 0L) SimpleDateFormat("HH:mm", Locale.US).format(Date(at)) else "--:--"
    val sameDay = at > 0L && (now - at) < 86_400_000L
    return label to if (sameDay) "今天 · $clock" else label
}
