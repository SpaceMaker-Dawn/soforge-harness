package com.soforge.mobile.core.model

/**
 * 产物（§4.7）。源 js/content.js:191-298，实测 **13 枚**。
 *
 * 与原型的**一处有意偏离**（§4.1 第 2 条 + §9 Q-01 授权）：原型的 `previewHtml` 是 innerHTML 串，
 * Kotlin 侧改成结构化的 [preview]（[ArtifactPreview]），字段名随之由 `previewHtml` 变为 `preview`。
 * 其余 14 个字段名逐字保留。[previewKind] 仍单独存在——它是筛选 chips 与标签的轴，不能从 preview 反推。
 *
 * 注：`size` 是原型 `kb()` 生成的**字符串**（如 `1.4 KB`），不是字节数（§4.7）；
 * [agent] 与所属运行的 `agent` 在种子里有一枚不一致（§8 D-18 `art-material`），展示以 `run.agent` 为准派生，
 * 本字段保留但注明可覆盖。
 */
data class Artifact(
    val id: String,
    val type: ArtifactType,
    val typeLabel: String,
    val filename: String,
    val title: String,
    /** 外键 → [Run.id]（§8 D-19：「某运行的产物列表」只由本字段反查得到）。 */
    val runId: String,
    val agent: String,
    val meta: String,
    val size: String,
    val time: String,
    val previewKind: PreviewKind,
    val preview: ArtifactPreview,
    /** 导出正文（md / csv / json / unified diff 文本）。 */
    val content: String,
    val mime: String,
    /** 相对路径，形如 `runs/<短 id>/artifacts/...`；**不出现本机绝对路径**（§3.6 产物）。 */
    val path: String,
    /**
     * 所属长任务交付单元 `key`（1130 B4）：由台账/投影的 `artifactPath` 反查得到，空串＝该产物
     * 不由长任务链路产出。有了它，「单元 ↔ 产物」在界面上直接可见，续跑时也说得清哪份产物属于哪个单元。
     */
    val unitKey: String = ""
)

/**
 * 产物预览的结构化形制（Q-01）。5 个变体与 [PreviewKind] 一一对应。
 * 原型里 `gallery` 本就是 CSS 拼图占位而非位图（design/mobile/README.md §11 自陈），
 * 因此 Compose 侧用色块网格，**不引入图像加载库**（§2.4）。
 */
sealed interface ArtifactPreview {
    data class Gallery(val items: List<GenFrame>) : ArtifactPreview
    data class Document(val title: String, val meta: List<String>, val blocks: List<DocBlock>) : ArtifactPreview
    data class Table(val caption: String, val head: List<String>, val rows: List<List<String>>) : ArtifactPreview
    data class Code(val text: String) : ArtifactPreview
    data class Diff(val files: List<DiffFile>) : ArtifactPreview
}

/** 出图占位卡（原型 genFrame 的入参）。 */
data class GenFrame(
    /** CSS 宽高比槽位（§8 D-13 的 `--r`）→ Compose 侧改 `AspectRatio` 参数。 */
    val ratio: String,
    val tone: Tone,
    val icon: String,
    val label: String,
    val sub: String
)

/** 文档正文块（原型 docPreview 的四种段落形制）。 */
sealed interface DocBlock {
    data class Paragraph(val text: String) : DocBlock
    data class SubHeading(val text: String) : DocBlock
    data class Callout(val title: String, val body: String) : DocBlock
    /** 页脚度量串（如「2,140 字 · 3 处伏笔 · 未写盘」）。 */
    data class Foot(val parts: List<String>) : DocBlock
}

/** diff 的一个文件块。 */
data class DiffFile(
    val file: String,
    val lines: List<DiffLine>
) {
    val addCount: Int get() = lines.count { it.sign == DiffSign.Add }
    val delCount: Int get() = lines.count { it.sign == DiffSign.Del }
}

/** diff 的一行（`+` / `-` / 上下文）。 */
data class DiffLine(
    val sign: DiffSign,
    val text: String
)

enum class DiffSign(val wire: String) {
    Add("+"),
    Del("-"),
    Ctx(" ");

    companion object {
        fun fromWire(value: String?): DiffSign = when (value) {
            "+" -> Add
            "-" -> Del
            else -> Ctx
        }
    }
}

/** 产物文件的系统类型标签（导出时的扩展名与 mime 由种子的 [Artifact.mime] 决定，§7 RISK-05）。 */
object ArtifactMimes {
    const val MARKDOWN: String = "text/markdown"
    const val JSON: String = "application/json"
    const val CSV: String = "text/csv"
    const val DIFF: String = "text/x-diff"
}
