package com.soforge.mobile.core.data.seed

import com.soforge.mobile.core.model.ModelProfile

/**
 * 手机端可选模型清单（2026-12-18 真实接入批改写）。
 *
 * 口径：全项目统一使用 **DeepSeek-V4.1 Flash**（wire id `deepseek-flash`），
 * 另一枚 `deepseek-v4-pro` 为同接口的 Pro 档；旧的演示字面（Soforge Vision / Text Pro 等）
 * 已按用户要求退场，手机端直接调远端模型，模型 id 与 `config/config.yaml` 的 `llm.model` 同源。
 *
 * 列表**首项即缺省**（`ComposerDock` 未选中时的回落）。
 */
object ModelSeed {

    const val DEFAULT_MODEL_ID: String = "deepseek-flash"
    const val DEFAULT_BASE_URL: String = "https://api.deepseek.com/v1"

    val MODELS: List<ModelProfile> = listOf(
        ModelProfile(id = DEFAULT_MODEL_ID, name = "DeepSeek-V4.1 Flash", provider = "DeepSeek 云端", short = "V4.1 Flash"),
        ModelProfile(id = "deepseek-v4-pro", name = "DeepSeek-V4 Pro", provider = "DeepSeek 云端", short = "V4 Pro")
    )
}
