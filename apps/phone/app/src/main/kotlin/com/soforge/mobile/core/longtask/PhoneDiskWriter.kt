package com.soforge.mobile.core.longtask

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

/**
 * 手机磁盘写的**唯一串行落点**（1130 B1）。
 *
 * 立这一层的理由不是「顺手加个线程池」，而是两条红线需要一处收口：
 *
 * 1. **不把磁盘 I/O 放到主线程**：归档写在 `gate.withLock` 里触发（那时快照是稳定的），
 *    真正常规执行链跑在 Main.immediate 的协程上；同步磁盘写在低端机上就是可感卡顿，
 *    极端情况（大工作区 + 慢速 eMMC）会 ANR。
 * 2. **同键只保留最新一份载荷**（coalesce）：长任务一轮内可能连着多次 `report_unit`，
 *    逐次排队会把同一份归档写 N 遍；按 `runId` 合并后磁盘只落最后一个稳定态。
 *
 * 不变量：
 * · 载荷在**调用线程**（持锁处）序列化完成，磁盘线程只做文件写入——不跨线程读内存快照；
 * · 写失败只记计数（[stats]）不打断调用方，与「台账写失败只告警不打断事件」同口径；
 * · 队列按 key 幂等：同一 key 的旧载荷被新载荷覆盖，不存在「旧状态复活」；
 * · 单线程执行器保证同一文件的 rename 不会并发（[PhoneWorkspaceStore.writeAtomic] 非线程安全）。
 *
 * [awaitIdle] 仅供**取证/测试**线程调用（不要在 Compose 主线程调），用来断言「没有待落盘的写」。
 */
class PhoneDiskWriter(private val store: PhoneWorkspaceStore) {

    private val executor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "soforge-disk").apply { isDaemon = true }
    }

    /** key（= runId）→ 待写载荷；同一 key 后写覆盖先写。 */
    private val pending = ConcurrentHashMap<String, PendingWrite>()

    /** 0＝空闲，1＝已有排空任务在跑/排队中（CAS 保证只调度一次）。 */
    private val draining = AtomicLong(0)
    private val writeCount = AtomicLong(0)
    private val failureCount = AtomicLong(0)

    private class PendingWrite(val workspaceId: String, val runId: String, val json: String)

    /**
     * 提交一次归档写入。[json] 必须已在调用线程算好（不接受懒求值闭包，避免磁盘线程读快照）。
     * 执行器已被关闭（进程收尾）时静默丢弃——归档不是事实源。
     */
    fun submit(runId: String, workspaceId: String, json: String) {
        if (runId.isBlank() || workspaceId.isBlank()) return
        pending[runId] = PendingWrite(workspaceId, runId, json)
        scheduleDrain()
    }

    private fun scheduleDrain() {
        if (draining.getAndSet(1L) != 0L) return
        runCatching { executor.execute(this::drain) }.onFailure { draining.set(0L) }
    }

    private fun drain() {
        try {
            while (true) {
                val keys = pending.keys()
                if (!keys.hasMoreElements()) return
                keys.toList().forEach { key ->
                    val item = pending.remove(key) ?: return@forEach
                    runCatching { store.writeArchive(item.workspaceId, item.runId, item.json) }
                        .onFailure { failureCount.incrementAndGet() }
                    writeCount.incrementAndGet()
                }
            }
        } finally {
            draining.set(0L)
            // 关闸与入队之间的竞态：补一次调度，保证最后写入不丢
            if (pending.isNotEmpty()) scheduleDrain()
        }
    }

    /** 待落盘的 key 集（取证用）。 */
    fun pendingKeys(): Set<String> = pending.keys.toSet()

    /** 累计（成功+失败）写次数与失败次数——用来证明「写盘发生了」而不是「调用返回了」。 */
    fun stats(): DiskWriteStats = DiskWriteStats(writeCount.get(), failureCount.get(), pending.size)

    /** 阻塞等待落盘队列清空；仅测试/取证线程调用。 */
    fun awaitIdle(timeoutMillis: Long = 3_000L): Boolean {
        val deadline = System.currentTimeMillis() + timeoutMillis
        while (System.currentTimeMillis() < deadline) {
            if (pending.isEmpty() && draining.get() == 0L) return true
            Thread.sleep(20L)
        }
        return pending.isEmpty() && draining.get() == 0L
    }

    data class DiskWriteStats(val writes: Long, val failures: Long, val queued: Int)
}
