package com.soforge.mobile.core.model

/**
 * 时间线步骤（§4.5）。**标签联合**，实测 5 变体，分流点在 js/screens.js:660/666/676/688/724。
 *
 * 两条来自规格的裁定：
 * · §8 D-11：原型把 UI 态 `open`（展开/收起）混在步骤数据里，Kotlin 侧**移出**——
 *   展开态归 `core/state/SoforgeUiState.expandedStepIds`，不进本类型。
 * · §9 Q-01：原型的 `bodyHtml` / `body` 是 HTML 串（由 listHtml / codeView / termHtml 生成），
 *   Compose 无 innerHTML。**不写 HTML 解析器**（§7 RISK-06），而在 seed 阶段就把这些已知形制
 *   落成结构化小表（[StepBody.LogLines] / [StepBody.ListRows] / [StepBody.CodeBlock] / [StepBody.Table]），
 *   正文文本与 tone（dim / ok / acc）逐字保留。
 */
sealed interface RunStep {
    val id: String

    /** 创作指令回显。`label` 如「任务指令 · LIN」；追加指令在运行期由 `addPromptStep` 追加（isFollowup）。 */
    data class Prompt(
        override val id: String,
        val at: String,
        val label: String,
        val text: String,
        /** 追加指令标记（js/flows.js:60-61 的 `followup`）；种子里恒 false。 */
        val isFollowup: Boolean = false
    ) : RunStep

    /** 可展开正文的思考节点。 */
    data class Thinking(
        override val id: String,
        val title: String,
        val scope: String,
        /** 耗时串，如 `1.1s`；进行中的步骤为空串。 */
        val duration: String,
        val state: StepState,
        /**
         * 正文（降级为纯文本）。实测 8 枚思考步里 **6 枚** bodyHtml 本就不含标记；
         * `cl-2` 与 `sb-2` 各含一处 `<b>…</b>` 的内联强调。骨架按 §9 Q-01 取纯文本，
         * 在**种子生成期**剥掉 `<b>` 标记（文字逐字保留，加粗丢失）——
         * 不引入运行期 HTML 解析，也不为此建富文本 span 模型。已登记在回报的已知取舍。
         */
        val body: String
    ) : RunStep

    /** 工具调用卡。 */
    data class Tool(
        override val id: String,
        /** 形如 `model · 设定归纳`。 */
        val tool: String,
        val summary: String,
        /** 右侧元信息，如 `2.4s`。 */
        val meta: String,
        val state: StepState,
        val body: StepBody
    ) : RunStep

    /**
     * 审批节点：**只有 3 个键**（§4.5），正文靠外键 [approvalId] → [Approval] 渲染
     * （js/runs.js:101/118/135 即此形制）。
     */
    data class Approval(
        override val id: String,
        val approvalId: String
    ) : RunStep

    /** 总结卡（成功 / 中性）。 */
    data class Summary(
        override val id: String,
        val tone: SummaryTone,
        /** kicker 是英文大写串（`DELIVERED` / `COMPLETED · 剧本` / `STOPPED` / `MODIFIED`），属数据内容。 */
        val kicker: String,
        val title: String,
        val desc: String,
        val metrics: List<SummaryMetric>,
        val artifactIds: List<String>
    ) : RunStep
}

/** 总结卡的度量胶囊（icon + 文本，如「3 个钩子」）。 */
data class SummaryMetric(
    val icon: String,
    val text: String
)

/**
 * 工具步骤的正文（§9 Q-01 的结构化降级，替代 HTML）。
 * 四个变体对应原型的四个生成函数：termHtml → [LogLines]、listHtml → [ListRows]、
 * codeView → [CodeBlock]、tablePreview → [Table]。
 * 实测分布（7 枚种子运行 / 35 步）：term 6 · list 3 · code 5 · table 1，其余 tool 步无正文 → [None]。
 */
sealed interface StepBody {
    /** 日志 / 终端行表（js/data.js 的 termHtml）。 */
    data class LogLines(val lines: List<LogLine>) : StepBody

    /** 带序号与落点标签的行表（js/data.js 的 listHtml）。 */
    data class ListRows(val rows: List<ListRow>) : StepBody

    /** 带行号的代码块（js/data.js 的 codeView）；等宽是**语义**需求（§3.4 最后一行）。 */
    data class CodeBlock(val startLine: Int, val lines: List<String>) : StepBody

    /**
     * 分镜表这类真表格（js/content.js 的 tablePreview，与 [ArtifactPreview.Table] 同形制）。
     * ⚠ 实测只有一枚种子用到（`storyboard-ep02` 的 `sb-3`），但它是六列表格，
     *   不能塞进 [ListRows]（后者是「序号 + 正文 + 落点」三列定形）。
     */
    data class Table(
        val caption: String,
        val head: List<String>,
        val rows: List<List<String>>
    ) : StepBody

    /** 无正文（原型部分 tool 步骤只有摘要）。 */
    data object None : StepBody
}

/** 一条终端行。[tone] 对应原型的 dim / ok / acc 三档着色；空串表示无着色。 */
data class LogLine(
    val tone: LogTone,
    val text: String
)

enum class LogTone(val wire: String) {
    Dim("dim"),
    Ok("ok"),
    Acc("acc"),
    Plain("");

    companion object {
        fun fromWire(value: String?): LogTone = entries.firstOrNull { it.wire == value } ?: Plain
    }
}

/** 行表的一行：序号 + 正文 + 落点（如「第 1、2 章」）。 */
data class ListRow(
    val index: String,
    val text: String,
    val loc: String
)
