package com.soforge.mobile.core.model

/**
 * 待办 / 已决策审批（§4.6）。源 js/runs.js:8-48，实测 **3 枚**：`apr-quota` `apr-overwrite` `apr-publish`。
 * 字段名逐字对齐 js 对象键（§4.1 第 1 条）。
 *
 * 三条实测注记：
 * · [risk] 是**复合展示串**（`'MEDIUM · 额度消耗'`），闭集只在 ` · ` 前半段；档位取 [riskLevel] 派生，
 *   中文标签另由 [riskLabel] 提供——不要拿整串比 `MEDIUM`。
 * · [paramJson] 保留原文（审批 Sheet 的 ParamJsonView 直接显示它）；§8 D-10 建议的结构化落法是
 *   在 **seed 阶段**把它解析成 [params] 键值对，而不是运行期塞 6 个可空字段、也不引入 JSON 库。
 * · 只有 `status == pending` 才开审批 Sheet，已决策的跳运行页并定位 [stepId]（js/core.js:365-371）。
 */
data class Approval(
    val id: String,
    /** 外键 → [Run.id]。 */
    val runId: String,
    /** 外键 → [RunStep.id]（时间线上定位用）。 */
    val stepId: String,
    val status: ApprovalStatus,
    /** 决策时间**展示串**（原型写死 `'刚刚'`，js/flows.js:74）；未决策为空串。 */
    val resolvedAt: String,
    /** 「修改指令」的说明；未决策为空串。 */
    val note: String,
    val risk: String,
    val riskLabel: String,
    val icon: String,
    val title: String,
    val reason: String,
    /** 下发命令列表（`commands[]`）。 */
    val commands: List<String>,
    /** 下发参数 JSON 原文（展示用）。 */
    val paramJson: String,
    /** 结构化参数（§8 D-10 的落法）。 */
    val params: List<ParamEntry>,
    /** 主按钮文案，按场景改写：允许出图 / 允许写盘 / 允许推送。 */
    val confirmLabel: String,
    /** 「修改」Sheet 打开时预填进草稿（js/core.js:339-342）。 */
    val modifyDefault: String,
    /** 影响范围列表。 */
    val impacts: List<String>,
    /** 来源策略说明串。 */
    val policy: String,
    /** 提出时间展示串（如 `14:06`）。 */
    val createdAt: String
) {
    val riskLevel: RiskLevel get() = RiskLevel.fromRiskText(risk)

    /** 三态动作在内核无对应值（§9 Q-05：`Modify` 是**原型扩展**，非内核协议 `ToolApprovalDecision`）。 */
    enum class Decision { Approve, Modify, Reject }
}

/** 审批参数键值对（来自 [Approval.paramJson] 的顶层键）。 */
data class ParamEntry(
    val key: String,
    /** 统一转成展示串（数字 / 布尔也按原 JSON 字面存文本）。 */
    val value: String
)
