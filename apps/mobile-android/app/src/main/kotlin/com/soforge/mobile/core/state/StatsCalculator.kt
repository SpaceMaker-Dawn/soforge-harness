package com.soforge.mobile.core.state

import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunOutcome
import com.soforge.mobile.core.model.RunStatus

/**
 * 首页统计条（§2.7 `core/state` 的「派生量」；§6.1 的 `StatsCalculator.kt`）。
 * 逐条对齐 js/core.js:63-72，**不新增口径**。
 *
 * ⚠ [SoforgeStats.done] 的判据不是 `status == completed`：js 的 `isRunDone` 额外排除
 *   `outcome === 'stopped'`（core.js:63）。因此「已停止」的运行**不进**已完成格子，
 *   也不进运行中格子——四格之和可以小于 total，这是原样行为，不是 bug。
 * ⚠ [pending] 取全局待办数（js 的 `pendingApprovals()`），与运行列表无关联过滤；
 *   调用方从 `SoforgeRepository.pendingApprovals()` 拿同一个列表传进来，避免两处各算一遍。
 * ⚠ 入参 [runs] 必须是**有序列表**（Repository 已按 `runOrder` 保序，§4.7）；
 *   这里只计数，不重排。
 */
data class SoforgeStats(
    val running: Int,
    val pending: Int,
    val done: Int,
    val total: Int
)

/** `isRunDone`（js/core.js:63）：完成态且**不是**「被停止」结局。 */
fun Run.isRunDone(): Boolean = status == RunStatus.Completed && outcome != RunOutcome.Stopped

/** `stats()`（js/core.js:64-72）。 */
fun statsOf(runs: List<Run>, pendingApprovals: List<Approval>): SoforgeStats = SoforgeStats(
    running = runs.count { it.status == RunStatus.Running },
    pending = pendingApprovals.size,
    done = runs.count { it.isRunDone() },
    total = runs.size
)

/** `pendingApprovalForRun`（js/core.js:61）：某运行当前待办的那一枚（无则 null）。 */
fun List<Approval>.pendingFor(runId: String): Approval? =
    firstOrNull { it.runId == runId && it.status.isPending }
