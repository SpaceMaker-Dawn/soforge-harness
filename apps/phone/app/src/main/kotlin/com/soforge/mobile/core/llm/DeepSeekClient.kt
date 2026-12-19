package com.soforge.mobile.core.llm

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.net.HttpURLConnection
import java.net.URL

/** 一条对话消息（OpenAI 兼容形制）。 */
data class ChatMessage(val role: String, val content: String)

/**
 * 远端模型客户端（手机直接调 DeepSeek 兼容 `/chat/completions`）。
 *
 * 口径（2026-12-18 真实接入批）：
 * · 默认模型 `deepseek-flash`（DeepSeek-V4.1 Flash），与 `config/config.yaml` 的 `llm.model` 同源；
 * · 密钥只从调用方传入（来自 `SettingsStore.modelApiKey`，本类不落盘、不打日志、不拼接任何可读串）；
 * · 只用 JDK 自带的 `HttpURLConnection` + Android 自带 `org.json`，不引入 OkHttp/Retrofit/序列化库。
 */
class DeepSeekClient(
    private val apiKey: String,
    private val baseUrl: String = DEFAULT_BASE_URL,
    private val model: String = DEFAULT_MODEL,
    private val connectTimeoutMs: Int = 15_000,
    private val readTimeoutMs: Int = 180_000
) {

    /** 调用一次对话补全；失败返回 [Result.failure]（错误串不含密钥）。 */
    suspend fun complete(messages: List<ChatMessage>, maxTokens: Int = 4096): Result<String> =
        withContext(Dispatchers.IO) {
            runCatching {
                require(apiKey.isNotBlank()) { "未配置模型 API Key" }
                val endpoint = URL(baseUrl.trimEnd('/') + "/chat/completions")
                val conn = (endpoint.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = connectTimeoutMs
                    readTimeout = readTimeoutMs
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Authorization", "Bearer $apiKey")
                }
                val payload = JSONObject().apply {
                    put("model", model)
                    put("messages", JSONArray().apply {
                        messages.forEach { m ->
                            put(JSONObject().apply {
                                put("role", m.role)
                                put("content", m.content)
                            })
                        }
                    })
                    put("max_tokens", maxTokens)
                    put("stream", false)
                }.toString()
                try {
                    conn.outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val text = stream?.bufferedReader()?.use(BufferedReader::readText).orEmpty()
                    if (code !in 200..299) {
                        error("模型请求失败（HTTP $code）：${text.take(240)}")
                    }
                    val content = JSONObject(text)
                        .optJSONArray("choices")
                        ?.optJSONObject(0)
                        ?.optJSONObject("message")
                        ?.optString("content")
                        .orEmpty()
                    if (content.isBlank()) error("模型返回为空")
                    content
                } finally {
                    conn.disconnect()
                }
            }
        }

    companion object {
        const val DEFAULT_BASE_URL: String = "https://api.deepseek.com/v1"
        const val DEFAULT_MODEL: String = "deepseek-flash"
    }
}
