package com.soforge.mobile.core.util

import java.util.Locale

/**
 * 格式化（§2.6 的 `Formatters.kt`：`fmtDur` / `kb` / `shortOf`）。逐条对齐 js 实现，
 * **不做「更合理」的改写**——每条都注明源行。
 *
 * 未落码一枚：§2.6 注释里还列了「首字母缩写」。原型头像首字母是**硬编码字面 `L`**
 * （js/screens.js:133 与 js/sheets.js:367 都是 `>L<`），全仓没有派生函数，
 * 因此这里不臆造 `initials()`；真接口接入后再按用户名单列。
 */

/** js/core.js:47 的 `pad`：十进制补零到两位。 */
private fun pad(value: Int): String = if (value < 10) "0$value" else value.toString()

/**
 * 时长串（js/core.js:48-52）：`h > 0` 才出现小时段，否则 `MM:SS`。
 * 入参是**秒**（[Run.elapsedSec] 同轴），非正值一律按 0 处理（js 的 `Math.max(0, Math.floor(...))`）。
 */
fun fmtDur(sec: Int): String {
    val total = sec.coerceAtLeast(0)
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    return if (h > 0) "$h:${pad(m)}:${pad(s)}" else "${pad(m)}:${pad(s)}"
}

/**
 * 已用时（js/core.js:53-55 的 `getElapsed`）：`elapsed` 是**已结算秒数**，
 * 计时器在跑时再加当前墙钟差。`timerStartedAt` 为 null 表示未计时（暂停 / 终态）。
 *
 * ⚠ 与 RISK-04 同源：种子里的 `createdAtLabel` / `time` 是展示串，不可反推时间戳，
 *   只有本函数的两个入参轴是真值。
 */
fun liveElapsed(elapsedSec: Int, startedAtMillis: Long?, nowMillis: Long): Int {
    val base = elapsedSec.coerceAtLeast(0)
    val live = startedAtMillis?.let { (nowMillis - it) / 1000L } ?: 0L
    return (base + live).coerceAtLeast(0L).toInt()
}

/**
 * 体积串（js/data.js:7）：`new TextEncoder().encode(text).length / 1024` 保留一位小数 + `' KB'`。
 * `TextEncoder` 是 **UTF-8**，故这里同样按 UTF-8 字节数计（中文字符 3 字节，不是 1）。
 * js 的 `toFixed(1)` 是四舍五入（HALF_UP 近似），Kotlin 侧用 `String.format("%.1f")`（HALF_UP）对齐。
 */
fun kb(text: String): String {
    val bytes = text.toByteArray(Charsets.UTF_8).size
    return String.format(Locale.US, "%.1f KB", bytes / 1024.0)
}

/**
 * 运行短码（js/core.js:75-78）：去掉非字母数字后取**末 4 位**，空串回落 `'run1'`。
 * 用途是审批 id（`'apr-' + shortOf(run) + '-' + seq`）与运行页 kicker 的 `SESSION · XXXX` 段
 * （js/sheets.js:229 在那里再 `.toUpperCase()`——大写属展示，故本函数**不**转大写）。
 *
 * js 的正则是 `/[^a-z0-9]/gi`（大小写都保留），Kotlin 侧等价写法见实现。
 */
fun shortOf(runId: String): String {
    val cleaned = buildString(runId.length) {
        for (ch in runId) if (ch in 'a'..'z' || ch in 'A'..'Z' || ch in '0'..'9') append(ch)
    }
    return if (cleaned.length >= 4) cleaned.takeLast(4) else cleaned.ifEmpty { "run1" }
}
