package com.soforge.mobile.core.model

/**
 * 跨实体枚举。规格：design/mobile-android/ARCHITECTURE.md §4（字段与取值逐字对齐原型）。
 *
 * 约定：
 * · [wire] 一律是原型 JS 里的**小写字面**（`'mobile'` / `'waiting_approval'` / `'full-access'`…），
 *   便于与原型的 data-action 名、种子数据与 localStorage 值互读；不要用 Kotlin 枚举名当协议值。
 * · 文案（label）不进模型：见 §7 RISK-03，中文串一律在 res/values/strings.xml。
 */

/** 端（§5.2）。合法值只有 `pc`，其余一律归一为 `mobile`——这是原型语义，不是宽松解析。 */
enum class EndKind(val wire: String) {
    Mobile("mobile"),
    Pc("pc");

    companion object {
        /** §5.1 第一行：`state.settings.end === 'pc' ? 'pc' : 'mobile'`——**归一**而非抛异常。 */
        fun fromWire(value: String?): EndKind = if (value == Pc.wire) Pc else Mobile
    }
}

/** 色族 tone。原型 CSS 实测两组并集：`.agent-badge[data-tone]` 六档 + `.status-pill[data-tone]` 的 done / neutral。 */
enum class Tone(val wire: String) {
    Lime("lime"),
    Sky("sky"),
    Violet("violet"),
    Coral("coral"),
    Amber("amber"),
    Green("green"),

    /** 仅 status-pill 使用：取 green 族 token（styles.css:432）。 */
    Done("done"),

    /** 仅 status-pill 使用：取 surface-2 / text-2 / border（styles.css:433），**不是**色族。 */
    Neutral("neutral");
}

/** 流程模板 id（§4.2 `flow`，源 js/data.js:344-358）。 */
enum class FlowKind(val wire: String) {
    Image("image"),
    Write("write"),
    Ops("ops");

    companion object {
        fun fromWire(value: String?): FlowKind = entries.firstOrNull { it.wire == value } ?: Image
    }
}

/** 预设分组（§4.2 `group`，源 js/data.js:293-297；实测 3 组）。 */
enum class PresetGroupId(val wire: String) {
    Visual("visual"),
    Commerce("commerce"),
    Orchestration("orchestration");

    companion object {
        fun fromWire(value: String?): PresetGroupId = entries.firstOrNull { it.wire == value } ?: Visual
    }
}

/**
 * 授权档位（§4.2 `tier`）。
 * ⚠ 设计稿只有 **2 档**，桌面渲染层是 3 值 `AuthTierId`：差异登记在 §4.10 + §8 D-04，
 *   骨架**不擅自对齐内核**（§9 Q-04 已拍板取 2 档）。
 */
enum class TierId(val wire: String) {
    FullAccess("full-access"),
    Ask("ask");

    companion object {
        fun fromWire(value: String?): TierId = entries.firstOrNull { it.wire == value } ?: Ask
    }
}

/** 审批策略（§4.5 `approvalMode`；js/data.js 的 FLOWS 侧只有 write / auto）。 */
enum class ApprovalMode(val wire: String) {
    Write("write"),
    Auto("auto");

    companion object {
        fun fromWire(value: String?): ApprovalMode = if (value == Auto.wire) Auto else Write
    }
}

/** 审批决策态。实测字面：js/flows.js:107 `'approved'`、`:138` `'rejected'`、`:152` `'modified'`，种子为 `'pending'`。 */
enum class ApprovalStatus(val wire: String) {
    Pending("pending"),
    Approved("approved"),
    Rejected("rejected"),
    Modified("modified");

    /** 只有 pending 才开审批 Sheet（§4.6，js/core.js:365-371）。 */
    val isPending: Boolean get() = this == Pending
}

/**
 * 风险档位（§4.6）。
 * ⚠ 实测事实：种子里 `risk` 字段是**复合展示串**（`'MEDIUM · 额度消耗'`，js/runs.js:11/24/37），
 *   闭集在 ` · ` 前半段；`riskLabel` 另存后半段。因此这里只建前半段的闭集，
 *   `risk` 本身在模型里保留为 String（§4.6 字段逐字），用 [Approval.riskLevel] 派生。
 */
enum class RiskLevel(val wire: String) {
    Low("LOW"),
    Medium("MEDIUM"),
    High("HIGH");

    companion object {
        /** 从复合串或纯档位串里取前半段；取不到按 MEDIUM 保守处理（宁可多问一次）。 */
        fun fromRiskText(risk: String): RiskLevel {
            val head = risk.substringBefore(" · ").trim()
            return entries.firstOrNull { it.wire.equals(head, ignoreCase = true) } ?: Medium
        }
    }
}

/** 产物类型（§4.7 `type`：图 / 文档 / 数据）。 */
enum class ArtifactType(val wire: String) {
    Image("image"),
    Doc("doc"),
    Data("data");

    companion object {
        fun fromWire(value: String?): ArtifactType = entries.firstOrNull { it.wire == value } ?: Doc
    }
}

/**
 * 预览形态（§4.7）。实测闭集 **5 值**（js/content.js 的 13 枚产物分布：gallery 5 / doc 4 / table 2 / code 1 / diff 1）。
 * 注意不是上一轮口径里的 6 值 html/md/json/csv/image（§11 已作废该结论）。
 */
enum class PreviewKind(val wire: String) {
    Gallery("gallery"),
    Doc("doc"),
    Code("code"),
    Diff("diff"),
    Table("table");

    companion object {
        fun fromWire(value: String?): PreviewKind = entries.firstOrNull { it.wire == value } ?: Doc
    }
}

/** 通知种类（§4.7 `kind`，js/content.js:300-309）。图标由 kind 映射，见 SoforgeIcons.NOTIF_ICON。 */
enum class NotifKind(val wire: String) {
    Approval("approval"),
    Live("live"),
    Done("done"),
    System("system");

    companion object {
        fun fromWire(value: String?): NotifKind = entries.firstOrNull { it.wire == value } ?: System
    }
}

/** 通知深链动作类型（§4.7 `action.type`，消费点 js/core.js:379-388）。 */
enum class NotifActionType(val wire: String) {
    Approval("approval"),
    Run("run"),
    Env("env");

    companion object {
        fun fromWire(value: String?): NotifActionType? = entries.firstOrNull { it.wire == value }
    }
}

/** 运行环境 id（§4.8，js/data.js:312-317 实测 4 枚）。 */
enum class EnvId(val wire: String) {
    Comfy("comfy"),
    Model("model"),
    Workspace("workspace"),
    Publish("publish");

    companion object {
        fun fromWire(value: String?): EnvId? = entries.firstOrNull { it.wire == value }
    }
}

/** 环境常态（§4.8 `status`）。发布通道恒 limited（§10 判据 13）。 */
enum class EnvStatus(val wire: String) {
    Online("online"),
    Limited("limited");

    companion object {
        fun fromWire(value: String?): EnvStatus = if (value == Limited.wire) Limited else Online
    }
}

/** 环境连通性测试的瞬态（§4.9 `testEnv`：testing → ok | limited，固定 650ms，js/core.js:422-464）。 */
enum class EnvTestState(val wire: String) {
    Idle("idle"),
    Testing("testing"),
    Ok("ok"),
    Limited("limited");

    companion object {
        fun fromWire(value: String?): EnvTestState = entries.firstOrNull { it.wire == value } ?: Idle
    }
}

/** 步骤进行态（§4.5 RunStep 的 `state`）。 */
enum class StepState(val wire: String) {
    Done("done"),
    Active("active");

    companion object {
        fun fromWire(value: String?): StepState = if (value == Active.wire) Active else Done
    }
}

/** 总结卡 tone（§4.5 Summary 变体，js/flows.js:92 `cfg.neutral ? 'neutral' : 'success'`）。 */
enum class SummaryTone(val wire: String) {
    Success("success"),
    Neutral("neutral");

    companion object {
        fun fromWire(value: String?): SummaryTone = if (value == Neutral.wire) Neutral else Success
    }
}

/**
 * 运行终态附注（§4.5 `outcome`）。
 * ⚠ §8 D-07：原型把终态拆成 `status` 与 `outcome` 两轴，种子里 `outcome` 对 completed 有真值 `'done'`、
 *   其余为 null，而 `runStatusMeta` 只额外读 `outcome === 'stopped'`。
 *   骨架处置：**单一权威是 [RunStatus]**，本枚举作为可空附注保留（字段不删，语义不扩）。
 */
enum class RunOutcome(val wire: String) {
    Done("done"),
    Modified("modified"),
    Stopped("stopped");

    companion object {
        fun fromWire(value: String?): RunOutcome? = entries.firstOrNull { it.wire == value }
    }
}
