package com.soforge.mobile.core.model

/**
 * 运行环境（§4.8）。源 js/data.js:312-317，实测 4 枚：`comfy` `model` `workspace` `publish`。
 *
 * [status] 是**常态**（在线 / 受限）；连通性测试的瞬态另用 [EnvTestResult]——
 * 两者不混为一枚字段，否则测试结束后无法回落常态（原型把 `state.ui.envTest` 与 `ENVS` 分开存）。
 */
data class EnvProfile(
    val id: EnvId,
    val name: String,
    val desc: String,
    val icon: String,
    val status: EnvStatus,
    val statusLabel: String
) {
    /** 发布通道恒「受限」（§10 判据 13：`js/data.js` 里 publish.status = 'limited'）。 */
    val isAlwaysLimited: Boolean get() = this.id == EnvId.Publish
}

/** 一次连通性测试的结果（§4.9 `testEnv`，固定 650ms，js/core.js:422-464）。 */
data class EnvTestResult(
    val envId: EnvId,
    val state: EnvTestState,
    /** 展示读数，如 `24ms · 队列空闲`；testing 态为空串。 */
    val reading: String
) {
    companion object {
        fun idle(envId: EnvId) = EnvTestResult(envId, EnvTestState.Idle, "")
        fun testing(envId: EnvId) = EnvTestResult(envId, EnvTestState.Testing, "")
    }
}
