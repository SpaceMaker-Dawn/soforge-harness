package com.soforge.mobile.core.model

import androidx.annotation.StringRes

/**
 * 工具开关（§4.4）。源 js/data.js:305-310 的 TOOLS 表：4 枚布尔，显示名 / 图标 / 说明在 [ToolMeta]。
 *
 * ⚠ §4.10：内核侧是 `ToolPolicy = allow|ask|deny`，与这里的「四枚布尔」**不同层**——
 *   布尔是预设的**能力暴露面**，不是授权判定；映射表由 B 组或接入真接口时另放，本骨架不做统一。
 */
data class ToolFlags(
    val image: Boolean,
    val model: Boolean,
    val files: Boolean,
    val publish: Boolean
) {
    /** 已启用的工具数：发起页摘要行「N/4 个工具」的分子（§8 D-01 的正确口径）。 */
    val enabledCount: Int get() = listOf(image, model, files, publish).count { it }

    companion object {
        /** 实测 5 种形制之一：`image+model+files`（§4.3）。 */
        val IMAGE_MODEL_FILES = ToolFlags(image = true, model = true, files = true, publish = false)

        /** `image+model+files+publish`（电商 / 食品 / 家具）。 */
        val IMAGE_MODEL_FILES_PUBLISH = ToolFlags(image = true, model = true, files = true, publish = true)

        /** `model+files`（写作类，image:false）。 */
        val MODEL_FILES = ToolFlags(image = false, model = true, files = true, publish = false)

        /** `model+files+publish`（运营，image:false）。 */
        val MODEL_FILES_PUBLISH = ToolFlags(image = false, model = true, files = true, publish = true)

        /** `image+model`（agent-artist，files:false）。 */
        val IMAGE_MODEL = ToolFlags(image = true, model = true, files = false, publish = false)

        val ALL_OFF = ToolFlags(image = false, model = false, files = false, publish = false)
    }
}

/**
 * TOOLS 表的静态元信息（源 js/data.js:305-310）。
 *
 * 文案一律用 `@StringRes`（§7 RISK-03：中文串只进 res/values/strings.xml，不写在 Composable 或模型字面量里）。
 * 模型层因此只依赖 `androidx.annotation`（经 core-ktx 传递可得），不依赖 UI。
 */
data class ToolMeta(
    val key: String,
    val icon: String,
    @StringRes val nameRes: Int,
    @StringRes val descRes: Int
)
