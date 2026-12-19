package com.soforge.mobile.core.model

/**
 * 预设专家（§4.2）。源 js/data.js:92-288，**15 枚**，每枚都完整含下表 15 个键（§0.4 逐键计数实测 = 15），
 * 且 `caps` 恒 4 项、`suggestions` 恒 3 项。
 *
 * 与 §8 D-01 相关的两点已按建议处置落码：
 * · [output] 是**字符串**（原型 js/data.js:98 即为串），不是数组；「可调用工具 N 类」改由
 *   [tools] 的 `enabledCount` 出数——见 [ToolFlags.enabledCount]，不要退回按 `output.length` 取字符数。
 * · [envs] 是**派生**字段（js/data.js:330-333 按 flow 运行时赋值），因此这里只存 id + 推荐位，
 *   展示名与环境表 [EnvProfile] 单点取，避免同名串在三处各存一份。
 */
data class Preset(
    val id: String,
    val name: String,
    val short: String,
    val group: PresetGroupId,
    val flow: FlowKind,
    val icon: String,
    val tone: Tone,
    val tier: TierId,
    /** 出图比例，实测取值集合 `3:4 / 16:9 / 4:3 / 1:1 / 9:16`（逐预设不同，勿写死 3:4）。 */
    val ratio: String,
    val topic: String,
    val tagline: String,
    /** 能力标签，恒 4 项。 */
    val caps: List<String>,
    /** 产物概述串（见类注释 D-01）。 */
    val output: String,
    val tools: ToolFlags,
    /** 发起页建议，恒 3 项。 */
    val suggestions: List<String>,
    val envs: List<EnvCandidate>
) {
    /**
     * 是否需要调用 ComfyUI 能力（手机端「手机作为工作区」档的锁定判据）：
     * 预设候选环境含 `comfy`、或流程是出图链、或工具开关开了文生图，任一命中即算。
     */
    val requiresComfy: Boolean
        get() = envs.any { it.id == EnvId.Comfy } || flow == FlowKind.Image || tools.image
}

/** 预设的环境候选（派生自 flow，首枚 recommended）。 */
data class EnvCandidate(
    val id: EnvId,
    val recommended: Boolean
)

/** 预设分组（§4.2 `group` 的显示表；实测 3 组，js/data.js:293-297）。 */
data class PresetGroup(
    val id: PresetGroupId,
    val name: String,
    val desc: String,
    val icon: String
) {
    companion object {
        /** 「全部」不是数据里的第 4 组，而是 UI 侧筛选项——因此计数在 ui 侧现算（§3.2 原型的分组条数）。 */
        const val ALL_KEY: String = "all"
    }
}

/** 授权档位元信息（§4.10 D-04：设计稿 2 档；js/data.js:299-303）。 */
data class TierInfo(
    val id: TierId,
    val label: String,
    val desc: String,
    val tone: Tone
)

/**
 * 流程模板（§4.2 `flow` 的显示表；实测 3 条，js/data.js:344-358）。
 * [artifactTokens] 是 `ART_BUILDERS` 的键名表（§4.7：`createRunArtifacts` 按 flow 逐个 build 并 unshift）。
 */
data class FlowTemplate(
    val id: FlowKind,
    val label: String,
    val artifactTokens: List<String>
)
