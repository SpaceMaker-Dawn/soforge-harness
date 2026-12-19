package com.soforge.mobile.core.longtask

import com.soforge.mobile.core.llm.ChatMessage
import com.soforge.mobile.core.llm.DeepSeekClient
import org.json.JSONArray
import org.json.JSONObject

/** 运行期回调（由 Repository 转成 Run 步骤 / 会话事件 / 投影 / 归档 / 确认门）。 */
data class RunnerCallbacks(
    val onTurn: (turn: Int, maxTurns: Int, text: String) -> Unit = { _, _, _ -> },
    val onTool: (tool: String, summary: String, body: String) -> Unit = { _, _, _ -> },
    val onProjection: (LongTaskProjection) -> Unit = {},
    /**
     * 里程碑（1130 B1）：台账写成功后同步触发，Repository 在这里把运行归档镜像到
     * `.soforge/runs/`。**不异步、不吞异常**——归档失败由 [PhoneDiskWriter] 自己计数告警。
     */
    val onMilestone: (done: Int) -> Unit = {},
    /**
     * 单元边界确认门（1130 C1/C2）：挂起等用户三态决策，由 Repository 注入**真实审批链**。
     *
     * ⚠ 默认实现是 **fail-closed 拒绝**（不是放行）：没接审批链的调用方拿不到写盘能力，
     *   避免「测试假件里放行、真链路没门」这种只绿在假件上的情况。
     */
    val onGate: suspend (GateRequest) -> GateOutcome = {
        GateOutcome(LongTaskGateDecision.Deny, "宿主未注入确认门，写盘与交付计入已拒绝")
    }
)

/** 一次确认门的请求：只在单元边界发起，正文与审批卡一一对应。 */
data class GateRequest(
    val unitKey: String,
    val unitTitle: String,
    /** `before-unit` / `after-unit`，取值域见 [LongTaskGate]。 */
    val boundary: String,
    /** 被拦的动作描述（写盘 / 计入已交付）。 */
    val action: String,
    /** 相关产物相对路径（可空串＝该边界无产物路径）。 */
    val path: String
)

/** 确认门三态决策（对齐 `Approval.Decision` 的 Approve / Modify / Reject）。 */
enum class LongTaskGateDecision { Allow, Modify, Deny }

/** 门的回执：[note] 是「修改指令」或拒绝原因，会被写回模型上下文。 */
data class GateOutcome(val decision: LongTaskGateDecision, val note: String = "")

/**
 * 门审批的**策略串**（写进 [com.soforge.mobile.core.model.Approval.policy]）。
 *
 * 一词两用：既是审批卡上「来源策略」的可读正文，也是三态收尾的分流识别位——
 * `approve / reject / modify` 按它把门审批与演示种子审批分开（1130 C2）。
 * 种子审批的 policy 串各枚不同（`SoforgeData` 里逐枚写死），不会撞车。
 */
const val LONG_TASK_GATE_APPROVAL_POLICY = "手机本地工作区 · 单元边界确认门"

data class RunnerResult(
    val ok: Boolean,
    val summary: String,
    val projection: LongTaskProjection,
    val turns: Int,
    val artifacts: List<String>
)

/**
 * 手机端长任务执行循环（Agent Long Task Spec 的 Kotlin 落地，执行在手机侧）。
 *
 * 与桌面 `runAgentLoop` 同口径的要点：
 * · 进入循环前只解析一次 [LongTaskPolicy]（fail-closed），循环上界与超限文案读同一个值；
 * · 每轮一个 JSON 调用信封 `{"calls":[{"tool":"…","args":{…}}]}`，0 调用（或纯文本）即完成；
 * · 交付单元必须有稳定 `key`；`plan` 播种前预检 `单元数 ≤ maxTurns`，超限在写任何事件前拒绝；
 * · `report_unit` 的 `done/total` 回执读折叠投影，不信任模型自报；终态不回退；
 * · 进度台账落手机工作区 `.soforge/long-task/<sha256(sessionId)[:16]>/<sha256(runId)[:16]>.json`，
 *   同 key 续跑、产物缺失校验（done 带 artifactPath 必须真实存在）。
 *
 * 手机端不集成 ComfyUI：图像类工具调用返回明确拒绝，引导模型把提示词/工作流说明写成工作区文件。
 */
class PhoneLongTaskRunner(
    private val client: DeepSeekClient,
    private val store: PhoneWorkspaceStore,
    private val workspaceId: String,
    private val sessionId: String,
    private val runId: String,
    private val presetId: String,
    private val presetName: String,
    private val presetTagline: String,
    private val policy: LongTaskPolicy,
    private val goal: String,
    /** 档位是否为「需要确认」（`TierId.Ask`）：`full-access` 档由宿主传 false＝豁免确认门。 */
    private val gateEnabled: Boolean = true,
    private val nowMillis: () -> Long = System::currentTimeMillis
) {

    suspend fun run(callbacks: RunnerCallbacks = RunnerCallbacks()): RunnerResult {
        val ownLedger = store.readLedger(workspaceId, sessionId, runId)
        // 1130 B4 跨运行接档：本次运行还没有台账时，读本会话（工作区 × 预设）最近一次**其它**运行的有效台账
        val resumeLedger = if (ownLedger == null) store.latestOtherLedger(workspaceId, sessionId, runId) else null
        var projection = when {
            ownLedger != null -> ownLedger.toProjection()
            resumeLedger != null -> resumeLedger.toProjection().let { p ->
                // 上一运行留下的 running 单元在新运行里没人接着跑，退回 pending
                p.copy(units = p.units.map { if (it.status == LongTaskUnitStatus.Running) it.copy(status = LongTaskUnitStatus.Pending) else it }, currentKey = null)
            }
            else -> LongTaskProjection()
        }
        if (projection.known) callbacks.onProjection(projection)

        val messages = ArrayList<ChatMessage>()
        messages.add(ChatMessage("system", systemPrompt()))
        messages.add(ChatMessage("user", buildUserPrompt(projection, resumeLedger?.runId)))
        val artifacts = LinkedHashSet<String>()
        var finalSummary: String? = null
        var ok = false
        var turns = 0
        var seq = projection.derivedFromSeq

        // 已过的门（unitKey|boundary）：同一单元同一边界最多一次，对齐桌面声明面「>1 即非法」
        val gated = HashSet<String>()

        fun persist() {
            store.writeLedgerFor(
                workspaceId,
                LongTaskLedger(
                    runId = runId,
                    sessionId = sessionId,
                    units = projection.units,
                    updatedAt = nowMillis()
                )
            )
            // 台账镜像之后才是运行归档镜像：两者同属「盘上现场」，顺序固定便于取证
            callbacks.onMilestone(projection.done)
        }

        /** 当前可归属的单元：优先 running，其次首个未终态单元；无计划时为空串。 */
        fun activeUnitKey(): String = projection.currentKey
            ?: projection.units.firstOrNull { !it.status.terminal }?.key
            ?: ""

        /**
         * 门是否在此边界拦一道（1130 C1）。返回 null＝不拦（未启用 / progressMode=off /
         * 边界不匹配 / 无单元可归属 / 该单元该边界已过）。**只在单元边界**，不在单元中间。
         */
        suspend fun askGate(unitKey: String, boundary: String, action: String, path: String): GateOutcome? {
            if (!gateEnabled || policy.progressMode == LongTaskProgressMode.Off) return null
            if (policy.gate.wire != boundary) return null
            if (unitKey.isBlank()) return null
            if (!gated.add("$unitKey|$boundary")) return null
            val title = projection.units.firstOrNull { it.key == unitKey }?.title.orEmpty()
            return callbacks.onGate(GateRequest(unitKey, title, boundary, action, path))
        }

        for (turn in 1..policy.maxTurns) {
            turns = turn
            val reply = client.complete(messages)
            val text = reply.getOrElse { error ->
                persist()
                return RunnerResult(false, "模型调用失败：${error.message ?: "未知错误"}", projection, turns, artifacts.toList())
            }
            callbacks.onTurn(turn, policy.maxTurns, text)
            val calls = extractCalls(text)
            if (calls == null || calls.length() == 0) {
                finalSummary = text.trim().ifEmpty { "（模型返回空文本）" }
                ok = true
                break
            }
            messages.add(ChatMessage("assistant", text))
            val results = ArrayList<String>()
            var finished = false
            for (i in 0 until calls.length()) {
                val call = calls.optJSONObject(i) ?: continue
                val tool = call.optString("tool").ifBlank { call.optString("name") }
                val args = call.optJSONObject("args") ?: JSONObject()
                when (tool) {
                    "plan" -> {
                        val units = args.optJSONArray("units") ?: JSONArray()
                        val items = ArrayList<Pair<String, String>>()
                        for (u in 0 until units.length()) {
                            val item = units.optJSONObject(u) ?: continue
                            val key = item.optString("key")
                            if (key.isBlank() || key.length > 120) continue
                            items.add(key to item.optString("title").take(200))
                        }
                        if (items.isEmpty()) {
                            results.add("plan 被拒：未提供合法 units（需要 [{key,title}]）")
                        } else if (items.size > policy.maxTurns) {
                            val msg = "预算不足：${items.size} 个交付单元超过回合上限 ${policy.maxTurns}（unitChars=${policy.unitChars}），请缩小范围或调大预算；本次未写入任何计划"
                            results.add(msg)
                            callbacks.onTool("plan", "预算预检拒绝", msg)
                        } else {
                            seq += 1
                            projection = seedUnits(projection, seq, items)
                            persist()
                            callbacks.onProjection(projection)
                            callbacks.onTool("plan", "计划已播种 ${items.size} 个单元", items.joinToString("\n") { "${it.first} · ${it.second}" })
                            results.add("计划已写入：${items.size} 个交付单元（${items.joinToString(", ") { it.first }}）")
                        }
                    }

                    "report_unit" -> {
                        val key = args.optString("key")
                        val status = LongTaskUnitStatus.fromWire(args.optString("status"))
                        val title = args.optString("title").take(LongTaskPolicy.MAX_UNIT_TITLE_CHARS)
                        val artifactPath = if (args.has("artifactPath")) args.optString("artifactPath").ifBlank { null } else null
                        val conclusion = if (args.has("conclusion")) args.optString("conclusion").ifBlank { null } else null
                        if (key.isBlank() || key.length > 120 || status == null) {
                            results.add("report_unit 被拒：key 必填（≤120 字符）、status 只能是 pending/running/done/skipped/failed")
                        } else if (status == LongTaskUnitStatus.Done && artifactPath != null &&
                            !store.exists(workspaceId, artifactPath)
                        ) {
                            results.add("report_unit 被拒：artifactPath 指向的产物不存在（$artifactPath）；先写文件再回报 done")
                        } else {
                            // 1130 C1：after-unit 门落在该单元「计入完成」的收口处，一个单元最多一次
                            val gate = if (status == LongTaskUnitStatus.Done)
                                askGate(key, LongTaskGate.AfterUnit.wire, "把交付单元计入已完成", artifactPath ?: "")
                            else null
                            when (gate?.decision) {
                                LongTaskGateDecision.Modify -> {
                                    val note = gate.note.ifBlank { "请补充或修正该单元的产物" }
                                    seq += 1
                                    projection = foldUnitEvent(projection, seq, key, LongTaskUnitStatus.Running, title, artifactPath)
                                    persist()
                                    callbacks.onProjection(projection)
                                    val msg = "交付单元 $key 退回进行中（用户修改指令：$note），请改完再回报 done"
                                    callbacks.onTool("report_unit", "单元 $key · 按修改退回进行中", msg)
                                    results.add(msg)
                                }

                                LongTaskGateDecision.Deny -> {
                                    seq += 1
                                    projection = foldUnitEvent(
                                        projection, seq, key, LongTaskUnitStatus.Skipped, title, null,
                                        gate.note.ifBlank { "用户在确认门拒绝把该单元计入交付" }
                                    )
                                    persist()
                                    callbacks.onProjection(projection)
                                    val msg = "交付单元 $key 已按你的决定跳过（未写盘）：${projection.done}/${projection.total}"
                                    callbacks.onTool("report_unit", "单元 $key · 用户拒绝跳过", msg)
                                    results.add(msg)
                                }

                                else -> {
                                    seq += 1
                                    projection = foldUnitEvent(projection, seq, key, status, title, artifactPath, conclusion)
                                    persist()
                                    callbacks.onProjection(projection)
                                    val msg = "已回报交付单元 $key（${status.wire}）：${projection.done}/${projection.total}"
                                    callbacks.onTool("report_unit", "交付单元 $key · ${status.wire}", msg)
                                    results.add(msg)
                                }
                            }
                        }
                    }

                    "write_article", "write_file" -> {
                        val path = args.optString("path")
                        val content = args.optString("content")
                        val unitKey = activeUnitKey()
                        val needsBoundaryUnit = gateEnabled && policy.progressMode != LongTaskProgressMode.Off &&
                            policy.gate == LongTaskGate.BeforeUnit
                        if (needsBoundaryUnit && unitKey.isBlank()) {
                            // 门只落单元边界：没有可归属单元就是「单元中间」，桌面同口径以 invalid_arguments 拒
                            val msg = "写盘被拒：确认门只在交付单元边界生效，请先 plan + report_unit(key,\"running\") 声明当前单元再写"
                            callbacks.onTool("write_article", "无单元边界", msg)
                            results.add(msg)
                        } else {
                            val gate = askGate(unitKey, LongTaskGate.BeforeUnit.wire, "向手机工作区写文件", path)
                            when (gate?.decision) {
                                LongTaskGateDecision.Modify -> {
                                    val note = gate.note.ifBlank { "请调整该产物的内容或路径" }
                                    val msg = "写盘已按你的修改指令拦下（$path 未写入）：$note"
                                    callbacks.onTool("write_article", "按修改拦下", msg)
                                    results.add(msg)
                                }

                                LongTaskGateDecision.Deny -> {
                                    if (unitKey.isNotBlank()) {
                                        seq += 1
                                        projection = foldUnitEvent(
                                            projection, seq, unitKey, LongTaskUnitStatus.Skipped, null, null,
                                            gate.note.ifBlank { "用户在确认门拒绝该写盘动作" }
                                        )
                                        persist()
                                        callbacks.onProjection(projection)
                                    }
                                    val msg = "写盘被拒（用户拒绝）：$path 未写入；该单元按 skipped 收口，请继续下一单元"
                                    callbacks.onTool("write_article", "用户拒绝写盘", msg)
                                    results.add(msg)
                                }

                                else -> {
                                    val written = store.writeText(workspaceId, path, content)
                                    if (written.isSuccess) {
                                        artifacts.add(path)
                                        val msg = "已写入 $path（${content.length} 字）"
                                        callbacks.onTool("write_article", "写盘 $path", msg)
                                        results.add(msg)
                                    } else {
                                        val msg = "写盘失败：${written.exceptionOrNull()?.message ?: "未知错误"}"
                                        callbacks.onTool("write_article", "写盘失败", msg)
                                        results.add(msg)
                                    }
                                }
                            }
                        }
                    }

                    "read_workspace" -> {
                        val path = args.optString("path")
                        if (!readScopeAllows(policy.readScope, path)) {
                            results.add("read_workspace 被拒：$path 不在 readScope 白名单内（允许：${policy.readScope.ifEmpty { listOf("（空，不可读）") }.joinToString(", ")}）")
                        } else {
                            val read = store.readText(workspaceId, path)
                            val content = read.getOrNull()
                            if (content == null) {
                                results.add("读取失败：${read.exceptionOrNull()?.message ?: "未知错误"}")
                            } else {
                                val clipped = if (content.length > 8000) content.take(8000) + "\n…（已截断）" else content
                                results.add("读取 $path 成功：\n$clipped")
                            }
                        }
                    }

                    "finish" -> {
                        // 1130 C2：被确认门拒掉的单元不能让 finish 的总结卡冒充已交付
                        val held = projection.units.filter { it.status == LongTaskUnitStatus.Skipped || it.status == LongTaskUnitStatus.Failed }
                        val base = args.optString("summary").trim().ifEmpty { "任务完成" }
                        val summary = if (held.isEmpty()) base else
                            base + "\n（未交付单元：${held.joinToString("、") { it.key }}——按你在确认门的决定跳过或失败，无对应产物）"
                        finalSummary = summary
                        ok = true
                        finished = true
                        callbacks.onTool(
                            "finish",
                            if (held.isEmpty()) "收口" else "收口（${held.size} 个单元未交付）",
                            summary
                        )
                    }

                    else -> {
                        val msg = "手机端不执行工具 $tool（不集成 ComfyUI）：请把提示词/工作流说明写成工作区文件，并在交付清单里注明需在 PC 端 ComfyUI 执行"
                        callbacks.onTool(tool.ifBlank { "unknown" }, "未支持的工具", msg)
                        results.add(msg)
                    }
                }
            }
            if (finished) break
            messages.add(ChatMessage("user", "工具结果：\n" + results.joinToString("\n")))
        }

        persist()
        if (!ok) {
            return RunnerResult(
                ok = false,
                summary = "自主循环超过最大轮次（${policy.maxTurns}）",
                projection = projection,
                turns = turns,
                artifacts = artifacts.toList()
            )
        }
        return RunnerResult(
            ok = true,
            summary = finalSummary ?: "任务完成",
            projection = projection,
            turns = turns,
            artifacts = artifacts.toList()
        )
    }

    private fun systemPrompt(): String = buildString {
        appendLine("你是 SoForge 的「$presetName」预设专家（$presetId）。")
        if (presetTagline.isNotBlank()) appendLine("职责：$presetTagline")
        appendLine()
        appendLine("你在手机本地工作区执行长任务（Agent Long Task Spec）。必须遵守：")
        appendLine("1. 把任务拆成稳定交付单元，key 用简短稳定的英文标识（续跑不换 key）；单单元目标约 ${policy.unitChars} 字，回合上限 ${policy.maxTurns}。")
        appendLine("2. 每一轮只返回一个 JSON 对象，形如：{\"calls\":[{\"tool\":\"…\",\"args\":{…}}]}；若任务已交付，直接返回纯文本交付清单（不带 calls 即视为完成）。")
        appendLine("3. 可用工具：")
        appendLine("   - plan {\"units\":[{\"key\":\"…\",\"title\":\"…\"}]} 先播种计划清单（单元数超过回合上限会被拒绝）")
        appendLine("   - report_unit {\"key\":\"…\",\"status\":\"pending|running|done|skipped|failed\",\"title\":\"…\",\"artifactPath\":\"相对路径\",\"conclusion\":\"一句结论\"} 每个单元开始/完成/跳过/失败都必须调用；done 带 artifactPath 时文件必须已存在")
        appendLine("   - write_article {\"path\":\"相对路径.md\",\"content\":\"正文\"} 写产物到手机工作区（路径必须相对，不得含 .. 或盘符）")
        if (policy.readScope.isEmpty()) {
            appendLine("   - read_workspace 当前不可用（readScope 为空）")
        } else {
            appendLine("   - read_workspace {\"path\":\"相对路径\"} 只读白名单：${policy.readScope.joinToString(", ")}")
        }
        appendLine("   - finish {\"summary\":\"交付清单\"} 提前收口")
        if (gateEnabled && policy.progressMode != LongTaskProgressMode.Off) {
            appendLine("4. 一轮只推进一个单元：先 report_unit(running)，再写产物，最后 report_unit(done, artifactPath=同一路径, conclusion=一句结论)。")
            appendLine(
                "   本档位需要确认：${if (policy.gate == LongTaskGate.BeforeUnit) "向工作区写文件之前" else "把单元计入已完成之时"}" +
                    "会在**单元边界**请你确认（同一单元同一边界最多一次）。被拒绝的单元按 skipped 收口、" +
                    "被要求修改的单元退回 running；请按说明继续，不要在同一单元重复尝试同一动作。"
            )
        } else {
            appendLine("4. 一轮只推进一个单元：先 report_unit(running)，再写产物，最后 report_unit(done, artifactPath=同一路径, conclusion=一句结论)。")
        }
        appendLine("5. 手机端不集成 ComfyUI：需要出图/出视频时，把可直接使用的正向/反向提示词或工作流说明写成工作区文件，并在交付清单注明「需在 PC 端 ComfyUI 执行」，不要声称已经出图。")
        appendLine("6. 最终回复必须是交付清单：列出每个单元 key、状态（done/skipped/failed）与一句结论；不得中途截断已开始的单元。")
        if (policy.progressMode == LongTaskProgressMode.Off) {
            appendLine("7. 本预设 progressMode=off：可不逐单元回报，但产物仍须落盘。")
        }
    }

    private fun buildUserPrompt(projection: LongTaskProjection, resumeFromRunId: String?): String = buildString {
        appendLine("任务目标：$goal")
        if (projection.known && projection.units.isNotEmpty()) {
            appendLine(
                if (resumeFromRunId != null) "接档现场（读自本会话上一次运行 $resumeFromRunId 的台账，按工作区产物对账）："
                else "续跑现场（已有台账）："
            )
            projection.units.forEach { u ->
                val artifact = u.artifactPath?.let { " · $it" } ?: ""
                val note = u.conclusion?.let { " · 结论：$it" } ?: ""
                appendLine("- ${u.key} · ${u.status.wire} · ${u.title}$artifact$note")
            }
            appendLine("已 done/skipped/failed 的单元不要重做，继续未完成单元。")
            if (resumeFromRunId != null) {
                appendLine("若某单元标记 done 但上面没列出产物路径，说明产物已不在盘上，该单元需要重做。")
            }
        }
        val files = store.listFiles(workspaceId)
        if (files.isNotEmpty()) {
            appendLine("工作区已有文件：" + files.take(30).joinToString(", "))
        }
        appendLine("现在开始：先返回计划或直接开始第一个单元。")
    }

    companion object {
        /**
         * 从模型回复中提取 `{"calls":[...]}` 信封；纯文本（无 calls 键）返回 null（＝完成信号）。
         * 支持 ```json 代码围栏与正文夹带 JSON 的情况。
         */
        fun extractCalls(text: String): JSONArray? {
            val trimmed = text.trim()
            val fenced = Regex("```(?:json)?\\s*([\\s\\S]*?)```").findAll(trimmed).map { it.groupValues[1] }.toList()
            val candidates = fenced + trimmed
            for (candidate in candidates) {
                var index = candidate.indexOf('{')
                while (index >= 0) {
                    val end = matchingBrace(candidate, index)
                    if (end > index) {
                        val obj = runCatching { JSONObject(candidate.substring(index, end + 1)) }.getOrNull()
                        if (obj != null && obj.has("calls")) {
                            return obj.optJSONArray("calls") ?: JSONArray()
                        }
                    }
                    index = candidate.indexOf('{', index + 1)
                }
            }
            return null
        }

        private fun matchingBrace(s: String, start: Int): Int {
            var depth = 0
            var inString = false
            var escape = false
            for (i in start until s.length) {
                val ch = s[i]
                if (inString) {
                    when {
                        escape -> escape = false
                        ch == '\\' -> escape = true
                        ch == '"' -> inString = false
                    }
                } else {
                    when (ch) {
                        '"' -> inString = true
                        '{' -> depth++
                        '}' -> {
                            depth--
                            if (depth == 0) return i
                        }
                    }
                }
            }
            return -1
        }
    }
}
