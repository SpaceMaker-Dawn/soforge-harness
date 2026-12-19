package com.soforge.mobile.core.longtask

import org.json.JSONArray
import org.json.JSONObject

/**
 * 手机端 Agent Long Task Spec（与桌面 `docs/DESIGN-LONG-TASK-SPEC.md` 同口径的 Kotlin 实现）。
 *
 * 口径来源（逐键对齐）：
 * · 四键策略 `AgentLongTaskPolicy`：`maxTurns`(1–500，默认 24) / `unitChars`(1–200000，默认 1200) /
 *   `readScope`(相对路径数组，任一条目非法整表作废＝不可读) / `progressMode`(off|step|unit，默认 unit)；
 *   运行期解析 fail-closed：不抛错，按字段回落默认。
 * · 事件 `unit` / `progress` 折叠进 [LongTaskProjection]：终态不回退、`done` 只计 done、
 *   乱序按 seq 折叠、同 seq 重放幂等、脏载荷不炸读路径。
 * · 台账形制 `{ version: 1, runId, sessionId, units: [{ key, title, status, artifactPath?, conclusion? }], updatedAt }`，
 *   字段闭集，未知键/重复 key/非法 artifactPath/版本不符整份拒绝。
 *
 * 1130（跨端工作区批）新增两面，都对齐桌面口径：
 * · [LongTaskPolicy.gate]——确认门只在**单元边界**拦（桌面 `LONG_TASK_GATE_BOUNDARIES` 同闭集）；
 * · [LongTaskUnit.conclusion]——单元终态结论（桌面 1127 的「`unit` 事件只增可选 `conclusion`」同形）。
 */
data class LongTaskPolicy(
    val maxTurns: Int = DEFAULT_MAX_TURNS,
    val unitChars: Int = DEFAULT_UNIT_CHARS,
    val readScope: List<String> = emptyList(),
    val progressMode: LongTaskProgressMode = LongTaskProgressMode.Unit,
    /** 写盘类动作的确认门落在哪条单元边界（1130 C1）；默认 `after-unit`。 */
    val gate: LongTaskGate = LongTaskGate.AfterUnit
) {
    companion object {
        const val DEFAULT_MAX_TURNS = 24
        const val DEFAULT_UNIT_CHARS = 1200
        const val MAX_TURNS_LIMIT = 500
        const val UNIT_CHARS_LIMIT = 200_000
        const val MAX_UNIT_TITLE_CHARS = 200
        const val MAX_UNIT_CONCLUSION_CHARS = 2_000
        val DEFAULT = LongTaskPolicy()
    }
}

/**
 * 确认门边界（1130 C1）。桌面侧同名闭集是 `packages/harness-agent/src/long-task-gates.ts` 的
 * `LONG_TASK_GATE_BOUNDARIES = ['before-unit','after-unit']`；手机端取值域与之逐字相同，
 * **不开第三条边界**（桌面规范同口径：门只落单元边界，不落单元中间）。
 */
enum class LongTaskGate(val wire: String) {
    /** 该单元首个写盘动作**之前**拦一道。 */
    BeforeUnit("before-unit"),

    /** 该单元 `report_unit(done)` **收口处**拦一道（桌面默认形态）。 */
    AfterUnit("after-unit");

    companion object {
        /** 边界闭集（供声明面/机检复用，避免第二份字面表）。 */
        val BOUNDARIES: Set<String> = entries.map { it.wire }.toSet()

        fun fromWire(value: String?): LongTaskGate? = entries.firstOrNull { it.wire == value }
    }
}

enum class LongTaskProgressMode(val wire: String) {
    Off("off"), Step("step"), Unit("unit");

    companion object {
        fun fromWire(value: String?): LongTaskProgressMode? = entries.firstOrNull { it.wire == value }
    }
}

enum class LongTaskUnitStatus(val wire: String) {
    Pending("pending"), Running("running"), Done("done"), Skipped("skipped"), Failed("failed");

    val terminal: Boolean get() = this == Done || this == Skipped || this == Failed

    companion object {
        fun fromWire(value: String?): LongTaskUnitStatus? = entries.firstOrNull { it.wire == value }
    }
}

data class LongTaskUnit(
    val key: String,
    val title: String,
    val status: LongTaskUnitStatus,
    val artifactPath: String? = null,
    /** 单元结论一句（1130 B4）：终态时由 `report_unit` 带；非终态为空。 */
    val conclusion: String? = null
)

/** 会话级长任务投影（对应桌面 `SessionProjection.longTask`）。 */
data class LongTaskProjection(
    val known: Boolean = false,
    val units: List<LongTaskUnit> = emptyList(),
    val currentKey: String? = null,
    val derivedFromSeq: Long = 0
) {
    val total: Int get() = units.size
    val done: Int get() = units.count { it.status == LongTaskUnitStatus.Done }
    val percent: Int? get() = if (total == 0) null else (done * 100 / total)

    /** 终态：已知且全部单元进入终态（done/skipped/failed）。 */
    val settled: Boolean get() = known && units.isNotEmpty() && units.all { it.status.terminal }
}

/**
 * 手机端预设的长任务策略声明（唯一声明面，与桌面 `AGENT_IDENTITY_RECORDS` 同语义）：
 * 默认四键 `24 / 1200 / [] / unit`；`agent-novelist` 对齐桌面覆写 `18 / 1200 / ['outputs/articles'] / unit`。
 */
fun longTaskPolicyOf(presetId: String): LongTaskPolicy = when (presetId) {
    "agent-novelist" -> LongTaskPolicy(
        maxTurns = 18,
        unitChars = LongTaskPolicy.DEFAULT_UNIT_CHARS,
        readScope = listOf("outputs/articles"),
        progressMode = LongTaskProgressMode.Unit
    )
    else -> LongTaskPolicy.DEFAULT
}

/** 解析策略：非法字段按字段回落默认；`readScope` 任一条目非法整表作废。 */
fun resolveLongTaskPolicy(raw: JSONObject?): LongTaskPolicy {
    if (raw == null) return LongTaskPolicy.DEFAULT
    val maxTurns = raw.optInt("maxTurns", -1).let { v ->
        if (v in 1..LongTaskPolicy.MAX_TURNS_LIMIT) v else LongTaskPolicy.DEFAULT_MAX_TURNS
    }
    val unitChars = raw.optInt("unitChars", -1).let { v ->
        if (v in 1..LongTaskPolicy.UNIT_CHARS_LIMIT) v else LongTaskPolicy.DEFAULT_UNIT_CHARS
    }
    val progressMode = LongTaskProgressMode.fromWire(raw.optString("progressMode").ifBlank { null })
        ?: LongTaskProgressMode.Unit
    val readScope = raw.optJSONArray("readScope")?.let { arr ->
        val items = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.optString(i)
            if (!isValidReadScopeEntry(item)) return@let emptyList()
            items.add(item)
        }
        items
    } ?: emptyList()
    // 1130 C1：门边界非法值（含未知字面）按字段回落默认 after-unit，不抛错、不放开门
    val gate = LongTaskGate.fromWire(raw.optString("gate").ifBlank { null }) ?: LongTaskGate.AfterUnit
    return LongTaskPolicy(maxTurns, unitChars, readScope, progressMode, gate)
}

/** 相对路径白名单条目校验：拒绝绝对路径、盘符、反斜杠、`~`、`.`/`..`、控制字符。 */
fun isValidReadScopeEntry(entry: String): Boolean {
    if (entry.isBlank() || entry.length > 240) return false
    if (entry.startsWith("/") || entry.startsWith("\\") || entry.startsWith("~")) return false
    if (entry.contains('\\') || entry.contains(':')) return false
    if (entry.any { it.code < 0x20 }) return false
    return entry.split('/').none { it.isEmpty() || it == "." || it == ".." }
}

/** 读白名单按段前缀匹配：条目是目录或精确文件。 */
fun readScopeAllows(readScope: List<String>, relativePath: String): Boolean {
    if (readScope.isEmpty()) return false
    return readScope.any { scope ->
        relativePath == scope || relativePath.startsWith("$scope/")
    }
}

/**
 * 折叠一条 `unit` 事件：终态不回退；`running` 成为 `currentKey`；
 * 报终态且该 key 是当前单元时清空 `currentKey`；同 seq 重放幂等（不重复生效）。
 */
fun foldUnitEvent(
    projection: LongTaskProjection,
    seq: Long,
    key: String,
    status: LongTaskUnitStatus,
    title: String? = null,
    artifactPath: String? = null,
    conclusion: String? = null
): LongTaskProjection {
    if (seq <= projection.derivedFromSeq) return projection
    if (key.isBlank() || key.length > 120) return projection.copy(derivedFromSeq = seq)
    val existing = projection.units.firstOrNull { it.key == key }
    if (existing != null && existing.status.terminal && !status.terminal) {
        // 终态不回退
        return projection.copy(derivedFromSeq = seq)
    }
    val merged = LongTaskUnit(
        key = key,
        title = title?.take(LongTaskPolicy.MAX_UNIT_TITLE_CHARS)?.ifBlank { null } ?: existing?.title.orEmpty(),
        status = status,
        artifactPath = artifactPath ?: existing?.artifactPath,
        // 只增不清：非终态回报不带 conclusion，保留旧值（桌面 1127 同为「只增可选」）
        conclusion = conclusion?.take(LongTaskPolicy.MAX_UNIT_CONCLUSION_CHARS)?.ifBlank { null }
            ?: existing?.conclusion
    )
    val units = if (existing == null) projection.units + merged
    else projection.units.map { if (it.key == key) merged else it }
    val currentKey = when {
        status == LongTaskUnitStatus.Running -> key
        status.terminal && projection.currentKey == key -> null
        else -> projection.currentKey
    }
    return projection.copy(known = true, units = units, currentKey = currentKey, derivedFromSeq = seq)
}

/** 折叠一条 `progress` 事件：只推进水位与当前单元，不信任自报的 done/total。 */
fun foldProgressEvent(projection: LongTaskProjection, seq: Long, currentKey: String?): LongTaskProjection {
    if (seq <= projection.derivedFromSeq) return projection
    return projection.copy(known = true, currentKey = currentKey, derivedFromSeq = seq)
}

/** 计划清单播种（对应 `exit_plan_mode` 的 `[x]`→done / `[ ]`→pending）。 */
fun seedUnits(projection: LongTaskProjection, seq: Long, items: List<Pair<String, String>>, doneKeys: Set<String> = emptySet()): LongTaskProjection {
    var next = projection
    items.forEach { (key, title) ->
        val status = if (key in doneKeys) LongTaskUnitStatus.Done else LongTaskUnitStatus.Pending
        next = next.copy(
            known = true,
            units = next.units.filterNot { it.key == key } + LongTaskUnit(key, title, status),
            derivedFromSeq = seq
        )
    }
    return next
}

/* ---------------- 台账序列化（字段闭集） ---------------- */

data class LongTaskLedger(
    val runId: String,
    val sessionId: String,
    val units: List<LongTaskUnit>,
    val updatedAt: Long,
    val version: Int = VERSION
) {
    companion object {
        const val VERSION = 1
    }
}

fun LongTaskLedger.toJson(): String = JSONObject().apply {
    put("version", version)
    put("runId", runId)
    put("sessionId", sessionId)
    put("updatedAt", updatedAt)
    put("units", JSONArray().apply {
        units.forEach { u ->
            put(JSONObject().apply {
                put("key", u.key)
                put("title", u.title)
                put("status", u.status.wire)
                u.artifactPath?.let { put("artifactPath", it) }
                u.conclusion?.let { put("conclusion", it) }
            })
        }
    })
}.toString()

/**
 * 跨运行接档候选选择（1130 B4）：**排除本次运行自身**、按 `updatedAt` 新→旧取第一枚有效台账。
 * 与桌面 `host/src/main/workspace-long-task.ts` 的「读本会话最近一次**其它**运行的有效台账」同口径。
 */
fun pickResumeLedger(candidates: List<LongTaskLedger>, excludeRunId: String): LongTaskLedger? =
    candidates.filter { it.runId != excludeRunId }.maxByOrNull { it.updatedAt }

/**
 * 手机侧「会话」口径（1130 B4）：**工作区 × 预设**。
 *
 * 桌面台账按会话命名空间隔离（`host/src/main/workspace-long-task.ts`）；手机端没有独立会话实体，
 * 若按运行自身当会话，跨运行接档永远扫不到东西（每次都是新命名空间）。取「同工作区 + 同预设」
 * 作等价命名空间：交付单元 `key` 本来就是预设自带的粒度，接档不会跨到别的垂类角色去。
 * 台账目录名仍走 `sha16`，不在路径里出现明文。
 */
fun phoneSessionId(workspaceId: String, presetId: String): String = "$workspaceId#$presetId"

/** 严格解析台账：未知键/版本不符/重复 key/非法 artifactPath 整份返回 null（调用方忽略坏文件）。 */
fun parseLongTaskLedger(text: String): LongTaskLedger? = runCatching {
    val o = JSONObject(text)
    if (o.optInt("version", -1) != LongTaskLedger.VERSION) return null
    val allowed = setOf("version", "runId", "sessionId", "updatedAt", "units")
    if (o.keys().asSequence().any { it !in allowed }) return null
    val runId = o.optString("runId")
    val sessionId = o.optString("sessionId")
    if (runId.isBlank() || sessionId.isBlank()) return null
    val arr = o.optJSONArray("units") ?: return null
    val units = ArrayList<LongTaskUnit>(arr.length())
    val seen = HashSet<String>()
    for (i in 0 until arr.length()) {
        val u = arr.optJSONObject(i) ?: return null
        val ua = setOf("key", "title", "status", "artifactPath", "conclusion")
        if (u.keys().asSequence().any { it !in ua }) return null
        val key = u.optString("key")
        val status = LongTaskUnitStatus.fromWire(u.optString("status")) ?: return null
        if (key.isBlank() || !seen.add(key)) return null
        val artifact = if (u.has("artifactPath")) u.optString("artifactPath") else null
        if (artifact != null && !isValidReadScopeEntry(artifact)) return null
        val conclusion = if (u.has("conclusion")) u.optString("conclusion").take(LongTaskPolicy.MAX_UNIT_CONCLUSION_CHARS).ifBlank { null } else null
        units.add(LongTaskUnit(key, u.optString("title"), status, artifact, conclusion))
    }
    LongTaskLedger(runId, sessionId, units, o.optLong("updatedAt", 0L))
}.getOrNull()

/** 由台账重建投影（事件面缺失时的续跑自愈）。 */
fun LongTaskLedger.toProjection(): LongTaskProjection {
    var p = LongTaskProjection(known = units.isNotEmpty(), units = units, currentKey = units.firstOrNull { it.status == LongTaskUnitStatus.Running }?.key)
    p = p.copy(derivedFromSeq = units.size.toLong())
    return p
}
