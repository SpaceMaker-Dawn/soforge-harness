package com.soforge.mobile.core.state

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.util.fmtDur
import com.soforge.mobile.core.util.liveElapsed
import kotlinx.coroutines.delay

/**
 * 运行时长 tick（§2.7 的「运行时长 tick」；§6.1 的 `RunTicker.kt`）。
 *
 * 蓝本是 `initCore` 里那段 1 秒定时器（js/flows2.js:745-750）：
 * `setInterval(() => document.querySelectorAll('[data-elapsed]') … el.textContent = K.fmtDur(K.getElapsed(run)), 1000)`。
 * js 是**直接改 DOM 文本**，Compose 侧改成「共享一枚每秒前进的墙钟读数」：所有在跑的计时节点
 * 订阅同一个 tick，读数前进即重组（§7 RISK-01 口径：只用 `LaunchedEffect` + `delay`，
 * 不引协程 Flow 包装，也不碰任何 Duration 类型）。
 *
 * 真值链（RISK-04）：`Run.elapsedSec`（已结算秒）+ `Repository.timerStartedAt(runId)`（计时起点，
 * 未计时为 null）+ 本 tick 的 `now` → [liveElapsed] → [fmtDur]。
 * 种子数据里的 `createdAtLabel` / `time` 是展示串，**不参与**这条链。
 *
 * ⚠ tick 挂在组合上：屏不可见（离开组合）即停表，回到前台从 `nowMillis()` 续算——
 *   与 js 的标签页节流无关，也不产生跨进程语义（骨架期无后台计时需求，见 README 的未执行面）。
 */
private const val TICK_MILLIS = 1000L

/** 每秒前进一次的墙钟毫秒（首帧立即取真值，不空 1 秒）。 */
@Composable
fun rememberTickerNowMillis(): Long {
    var now by remember { mutableStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(TICK_MILLIS)
            now = System.currentTimeMillis()
        }
    }
    return now
}

/**
 * 已用时展示串（js 的 `fmtDur(getElapsed(run))`）。
 * [startedAtMillis] 传 `null` 表示未计时（暂停 / 终态）→ 恒等于 `fmtDur(run.elapsedSec)`。
 */
fun elapsedLabel(run: Run, startedAtMillis: Long?, nowMillis: Long): String =
    fmtDur(liveElapsed(run.elapsedSec, startedAtMillis, nowMillis))

/** 订阅面的组合：取 tick + 该运行的计时起点，现算串（feature 只调这一枚，不碰 Repository 内部态）。 */
@Composable
fun Run.rememberElapsedLabel(repository: SoforgeRepository): String {
    val now = rememberTickerNowMillis()
    return elapsedLabel(this, repository.timerStartedAt(id), now)
}
