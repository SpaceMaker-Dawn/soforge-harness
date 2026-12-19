package com.soforge.mobile.core.longtask

import android.content.Context
import android.os.Build
import android.os.Environment
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.Workspace
import java.io.File
import java.security.MessageDigest

/**
 * 手机本地工作区仓库（"手机作为工作区"档的落盘面）。
 *
 * 目录形制（用户口径）：设备根目录下 `soforge-harness/`，每个工作区是其中一个子目录；
 * 新建时缺省名 `project1` / `project2` / …（也可由用户指定名字）；未获「所有文件访问」授权时
 * 回落到应用外部私有目录 `<externalFilesDir>/soforge-harness`，保证功能可跑、不崩。
 *
 * 安全边界：所有读写都经 [resolveInside] 归一并做规范路径包含校验，拒绝绝对路径与 `..` 逃逸；
 * 读文件上限 [MAX_READ_BYTES]（64 KiB），非 UTF-8 / 非普通文件拒绝。
 */
class PhoneWorkspaceStore(private val context: Context) {

    private val root: File by lazy { resolveRoot() }

    /** 当前实际根目录（绝对路径只用于界面提示，不写进产物正文）。 */
    fun rootPath(): String = root.absolutePath

    /** 是否落在设备根目录（false＝已回落到应用私有目录）。 */
    fun usesDeviceRoot(): Boolean = root.parentFile?.name != context.packageName

    private fun resolveRoot(): File {
        val primary = File(Environment.getExternalStorageDirectory(), ROOT_DIR_NAME)
        if (canUseDeviceRoot() && ensureDir(primary)) return primary
        val fallbackBase = context.getExternalFilesDir(null) ?: context.filesDir
        val fallback = File(fallbackBase, ROOT_DIR_NAME)
        ensureDir(fallback)
        return fallback
    }

    private fun canUseDeviceRoot(): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager()
        else true

    private fun ensureDir(dir: File): Boolean = runCatching {
        if (!dir.exists()) dir.mkdirs()
        dir.isDirectory && dir.canWrite()
    }.getOrDefault(false)

    /** 列出工作区目录（按名排序）；为空时自动建 `project1`。 */
    fun listWorkspaces(): List<Workspace> {
        val dirs = root.listFiles()?.filter { it.isDirectory && !it.name.startsWith(".") }
            ?.sortedBy { it.name }.orEmpty()
        val all = if (dirs.isEmpty()) listOf(ensureDefaultDir()) else dirs
        return all.map { toWorkspace(it) }
    }

    private fun ensureDefaultDir(): File {
        val dir = File(root, "${DEFAULT_PREFIX}1")
        ensureDir(dir)
        return dir
    }

    private fun toWorkspace(dir: File): Workspace = Workspace(
        id = "phone:" + dir.name,
        name = dir.name,
        desc = rootLabel() + "/" + dir.name,
        icon = "folder",
        end = EndKind.Mobile
    )

    private fun rootLabel(): String = if (usesDeviceRoot()) ROOT_DIR_NAME else "应用目录/$ROOT_DIR_NAME"

    /** 新建工作区：name 为空则顺延 `projectN`；非法字符剔除，重名追加序号。 */
    fun createWorkspace(name: String?): Workspace {
        val cleaned = sanitizeName(name)
        val dirName = if (cleaned != null) uniqueName(cleaned) else nextDefaultName()
        val dir = File(root, dirName)
        ensureDir(dir)
        return toWorkspace(dir)
    }

    private fun nextDefaultName(): String {
        var n = 1
        while (true) {
            val candidate = "$DEFAULT_PREFIX$n"
            if (!File(root, candidate).exists()) return candidate
            n++
        }
    }

    private fun uniqueName(base: String): String {
        if (!File(root, base).exists()) return base
        var n = 2
        while (File(root, "$base-$n").exists()) n++
        return "$base-$n"
    }

    private fun sanitizeName(raw: String?): String? {
        val s = raw?.trim().orEmpty()
        if (s.isEmpty()) return null
        val safe = s.map { ch ->
            if (ch.isLetterOrDigit() || ch == '-' || ch == '_' || ch == '.' || ch == ' ' || ch.code > 127) ch else '_'
        }.joinToString("").trim().trim('.').take(48)
        return safe.ifEmpty { null }
    }

    fun dirOf(workspaceId: String): File {
        val name = workspaceId.removePrefix("phone:")
        val dir = File(root, name)
        if (!dir.exists()) ensureDir(dir)
        return dir
    }

    /* ---------------- 文件读写（工作区包含校验） ---------------- */

    /** 解析工作区内相对路径；越界/绝对路径/空串返回 null。 */
    private fun resolveInside(base: File, relativePath: String): File? {
        if (relativePath.isBlank()) return null
        val normalized = relativePath.replace('\\', '/').trimStart('/')
        if (normalized.contains(':') || normalized.startsWith("~")) return null
        val segments = normalized.split('/')
        if (segments.any { it.isEmpty() || it == "." || it == ".." }) return null
        val baseCanonical = runCatching { base.canonicalFile }.getOrNull() ?: return null
        val target = runCatching { File(baseCanonical, normalized).canonicalFile }.getOrNull() ?: return null
        val basePath = baseCanonical.path + File.separator
        if (target.path != baseCanonical.path && !target.path.startsWith(basePath)) return null
        return target
    }

    /** 写入文本文件（自动建父目录、临时文件 + rename 原子替换）。返回工作区相对路径。 */
    fun writeText(workspaceId: String, relativePath: String, content: String): Result<String> = runCatching {
        val base = dirOf(workspaceId)
        val target = resolveInside(base, relativePath) ?: error("非法工作区路径：$relativePath")
        val parent = target.parentFile ?: error("路径无父目录：$relativePath")
        if (!parent.exists() && !parent.mkdirs()) error("无法创建工作目录")
        val tmp = File(parent, "." + target.name + ".tmp")
        tmp.writeText(content, Charsets.UTF_8)
        if (!tmp.renameTo(target)) {
            target.writeText(content, Charsets.UTF_8)
            tmp.delete()
        }
        relativePath
    }

    /** 读取工作区文本文件（上限 64 KiB，拒绝符号链接与非普通文件）。 */
    fun readText(workspaceId: String, relativePath: String): Result<String> = runCatching {
        val base = dirOf(workspaceId)
        val target = resolveInside(base, relativePath) ?: error("非法工作区路径：$relativePath")
        if (!target.exists()) error("文件不存在：$relativePath")
        if (target.isDirectory) error("不是普通文件：$relativePath")
        if (runCatching { java.nio.file.Files.isSymbolicLink(target.toPath()) }.getOrDefault(false)) {
            error("拒绝符号链接：$relativePath")
        }
        if (target.length() > MAX_READ_BYTES) error("文件超过 64 KiB 上限：$relativePath")
        val bytes = target.readBytes()
        val text = runCatching { String(bytes, Charsets.UTF_8) }.getOrElse { error("非 UTF-8 文本：$relativePath") }
        text
    }

    /** 工作区内相对路径是否为已存在的普通文件（越界/符号链接一律 false）。 */
    fun exists(workspaceId: String, relativePath: String): Boolean {
        val base = dirOf(workspaceId)
        val target = resolveInside(base, relativePath) ?: return false
        if (!target.isFile) return false
        return !runCatching { java.nio.file.Files.isSymbolicLink(target.toPath()) }.getOrDefault(false)
    }

    /** 工作区下所有相对路径文件（排除 `.soforge` 内部台账目录）。 */
    fun listFiles(workspaceId: String): List<String> {
        val base = dirOf(workspaceId)
        val baseCanonical = runCatching { base.canonicalFile }.getOrNull() ?: return emptyList()
        return baseCanonical.walkTopDown()
            .filter { it.isFile && !it.path.contains("${File.separator}.soforge${File.separator}") }
            .map { it.relativeTo(baseCanonical).path.replace('\\', '/') }
            .sorted()
            .toList()
    }

    /* ---------------- 长任务进度台账 ---------------- */

    /** 台账路径：`.soforge/long-task/<sha256(sessionId)[:16]>/<sha256(runId)[:16]>.json`。 */
    fun ledgerFile(workspaceId: String, sessionId: String, runId: String): File {
        val base = dirOf(workspaceId)
        val dir = File(base, ".soforge${File.separator}long-task${File.separator}${sha16(sessionId)}")
        if (!dir.exists()) dir.mkdirs()
        return File(dir, sha16(runId) + ".json")
    }

    fun readLedger(workspaceId: String, sessionId: String, runId: String): LongTaskLedger? {
        val file = ledgerFile(workspaceId, sessionId, runId)
        if (!file.isFile) return null
        return runCatching { parseLongTaskLedger(file.readText(Charsets.UTF_8)) }.getOrNull()
    }

    /** 指定工作区写台账（临时文件 + rename 原子替换，单份上限 256 KiB）。 */
    fun writeLedgerFor(workspaceId: String, ledger: LongTaskLedger): Result<Unit> = runCatching {
        val json = ledger.toJson()
        require(json.toByteArray(Charsets.UTF_8).size <= MAX_LEDGER_BYTES) { "台账超过 256 KiB 上限" }
        writeAtomic(ledgerFile(workspaceId, ledger.sessionId, ledger.runId), json)
    }

    private fun writeAtomic(file: File, text: String) {
        val parent = file.parentFile ?: return
        if (!parent.exists()) parent.mkdirs()
        val tmp = File(parent, file.name + ".tmp")
        tmp.writeText(text, Charsets.UTF_8)
        if (!tmp.renameTo(file)) {
            file.writeText(text, Charsets.UTF_8)
            tmp.delete()
        }
    }

    fun sha16(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return digest.take(8).joinToString("") { "%02x".format(it) }
    }

    /* ---------------- 运行归档与接档扫描（1130 B1 / B4） ---------------- */

    /**
     * 已存在的工作区目录；不存在返回 **null**（不像 [dirOf] 那样顺手建目录）。
     * 归档/扫描是「读已有现场」的链路，不能把被用户删掉的目录悄悄复活。
     */
    private fun existingDir(workspaceId: String): File? {
        val name = workspaceId.removePrefix("phone:")
        if (name.isBlank() || name == "." || name == ".." || name.contains('/') || name.contains('\\')) return null
        val dir = File(root, name)
        return if (dir.isDirectory) dir else null
    }

    /**
     * 工作区目录当前是否可读写（1130 C3-② 的 `workspace` 环境面读点）。
     * 只做真实探测：目录在场 + `canWrite`，**不写探针文件**（不为「测一下」在用户目录里造垃圾）。
     */
    fun isWorkspaceWritable(workspaceId: String): Boolean {
        val base = existingDir(workspaceId) ?: return false
        return base.canWrite()
    }

    private fun runsDir(base: File, create: Boolean): File? {
        val dir = File(base, ".soforge${File.separator}runs")
        if (!dir.exists() && create && !dir.mkdirs()) return null
        return if (dir.isDirectory) dir else null
    }

    /** 归档落点 `.soforge/runs/<sha16(runId)>.json`（文件名不含明文 id，与台账同一套法）；不可写返回 null。 */
    fun archiveFile(workspaceId: String, runId: String): File? {
        val base = existingDir(workspaceId) ?: return null
        val dir = runsDir(base, create = true) ?: return null
        return File(dir, sha16(runId) + ".json")
    }

    /** 原子写一份运行归档；超 [PHONE_RUN_ARCHIVE_MAX_BYTES] 整份拒写（宁可不归档，不写半份炸读路径）。 */
    fun writeArchive(workspaceId: String, runId: String, json: String): Result<Unit> = runCatching {
        require(json.toByteArray(Charsets.UTF_8).size <= PHONE_RUN_ARCHIVE_MAX_BYTES) { "运行归档超过 1 MiB 上限" }
        val file = archiveFile(workspaceId, runId) ?: error("工作区目录不存在，跳过归档：$workspaceId")
        writeAtomic(file, json)
    }

    /** 该工作区的运行归档正文（按文件时间新→旧，最多 [ARCHIVE_SCAN_MAX] 份）；坏文件跳过不整批失败。 */
    fun listArchives(workspaceId: String): List<String> {
        val base = existingDir(workspaceId) ?: return emptyList()
        val dir = runsDir(base, create = false) ?: return emptyList()
        val files = dir.listFiles()?.filter { it.isFile && it.name.endsWith(".json") }.orEmpty()
        return files.sortedByDescending { it.lastModified() }
            .take(ARCHIVE_SCAN_MAX)
            .mapNotNull { runCatching { it.readText(Charsets.UTF_8) }.getOrNull() }
    }

    /**
     * 跨运行接档（1130 B4）：本会话目录下**除本次运行外**最近一次有效台账。
     * 台账缺失/损坏只让接档落空（返回 null），不影响本次运行——与桌面
     * `createWorkspaceLongTaskPort` 的「读本会话最近一次其它运行的有效台账」同口径。
     */
    fun latestOtherLedger(workspaceId: String, sessionId: String, excludeRunId: String): LongTaskLedger? {
        val base = existingDir(workspaceId) ?: return null
        val dir = File(base, ".soforge${File.separator}long-task${File.separator}${sha16(sessionId)}")
        if (!dir.isDirectory) return null
        val files = dir.listFiles()?.filter { it.isFile && it.name.endsWith(".json") }.orEmpty()
        val ledgers = files.mapNotNull { f -> runCatching { parseLongTaskLedger(f.readText(Charsets.UTF_8)) }.getOrNull() }
        return pickResumeLedger(ledgers, excludeRunId)
    }

    companion object {
        const val ROOT_DIR_NAME = "soforge-harness"
        const val DEFAULT_PREFIX = "project"
        const val MAX_READ_BYTES = 64L * 1024L
        const val MAX_LEDGER_BYTES = 256L * 1024L

        /** 单次对账最多扫多少份归档（磁盘扫描要有上界，工作区文件成千时不致卡住）。 */
        const val ARCHIVE_SCAN_MAX = 50
    }
}
