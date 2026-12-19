package com.soforge.mobile.core.data

import android.content.Context
import android.content.res.Configuration
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.soforge.mobile.core.model.AppSettings
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.MotionMode
import com.soforge.mobile.core.model.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

/** 存储名沿用原型 localStorage 键名，便于「一一对得上」的评审（非格式兼容）。 */
private const val STORE_NAME = "soforge-mobile-prefs"

/**
 * 单例数据源（官方形制：**顶层**扩展属性 + `preferencesDataStore` 委托）。
 * 委托要求宿主是 Context 扩展，且必须全应用唯一——放 companion object 里会破坏这一惯例。
 */
private val Context.soforgePrefs: DataStore<Preferences> by preferencesDataStore(name = STORE_NAME)

/**
 * 偏好持久化（§4.8 / §9 Q-08）。
 *
 * **原型只持久化三键**：`theme` / `motion` / `end`——逐字对齐原型 `localStorage` 里
 * `soforge-mobile-prefs` 的键集（js/core.js 的 `savePrefs` 只写这三枚）。
 * 其余偏好（默认审批档、通知开关、额度提醒）**不落盘**，
 * 这是「照抄原型」而非遗漏（§9 Q-08 拍板：接受原型的不完整，不在骨架期扩面）。
 *
 * 2026-12-19 跨端工作区批（1130 B1）加了**第 5 枚键** `workspaceId`：手机端「当前工作区＝手机目录」
 * 必须是重启后仍在的事实，否则冷启动会落到池首枚、把上次的现场读成另一个目录（见 [setWorkspace]）。
 *
 * 2026-12-18 模型接入批在本存储加了**第 4 枚键** `modelApiKey`（登记在 README §5 行 22）：
 * 用户手填的本机配置，冷启动回空串＝每次重填，故与三键同处落盘。三条口径：
 * · 值**原样存本机** DataStore（应用私有目录），不加密、不外发——骨架没有可加密的传输面，
 *   也不引入 EncryptedSharedPreferences（那属真实接入批，见工单「只存本地 SettingsStore」）；
 * · 本文件的任何方法**都不读它去写日志**：本模块不导入日志类、全模块现扫无日志调用
 *   （口径见 README §5 行 22），密钥链路只有
 *   「DataStore ↔ [com.soforge.mobile.core.model.AppSettings] ↔ 设置页掩码输入」这一段；
 * · 展示侧永不明文回显，见 `feature/settings` 的 `apiKeyStatusOf`（只给「已设置 · 末 4 位」）。
 *
 * 未知值一律经 `fromWire` 回落（`end` 缺省 `mobile`、`theme` 缺省 `dark`、`motion` 缺省 `normal`——
 * 三枚 wire 字面与原型逐字相同，见 [com.soforge.mobile.core.model.MotionMode] 的注），
 * 与原型读取时的宽松解析一致，不因脏值崩溃。**未持久化**的 `theme` 例外：按构造期传入的
 * [fallbackTheme] 取值（§5.3 的「首次进入按 `Configuration.uiMode` 定初值」）。
 */
class SettingsStore(
    private val dataStore: DataStore<Preferences>,
    /** 首启主题（§5.3「主题初值」）。缺省 dark＝原型 `html[data-theme="dark"]`。
     *  公开给 [DemoRepository] 作镜像初值，避免亮色设备上首帧闪一下暗底。 */
    val fallbackTheme: ThemeMode = ThemeMode.Dark
) {

    /** 观察偏好；无存储时回 [AppSettings] 默认值 + [fallbackTheme]。 */
    val settings: Flow<AppSettings> = dataStore.data.map { prefs ->
        AppSettings(
            theme = prefs[KEY_THEME]?.let { ThemeMode.fromWire(it) } ?: fallbackTheme,
            motion = MotionMode.fromWire(prefs[KEY_MOTION]),
            end = EndKind.fromWire(prefs[KEY_END]),
            // 第 4 枚键：缺省空串＝未设置。这里**不打日志**，也不把它拼进任何可读串。
            modelApiKey = prefs[KEY_MODEL_API_KEY].orEmpty(),
            // 第 5 枚键（1130 B1）：缺省空串＝没存过，由 DemoRepository 落该端池首枚
            workspaceId = prefs[KEY_WORKSPACE].orEmpty()
        )
    }

    suspend fun setTheme(theme: ThemeMode) {
        dataStore.edit { it[KEY_THEME] = theme.wire }
    }

    suspend fun setMotion(motion: MotionMode) {
        dataStore.edit { it[KEY_MOTION] = motion.wire }
    }

    /** 切端持久化（§5.2 调用序的第 4 步）。 */
    suspend fun setEnd(end: EndKind) {
        dataStore.edit { it[KEY_END] = end.wire }
    }

    /**
     * 当前工作区落盘（1130 B1 的第 5 枚键，原型无）。
     * 手机档存的是目录映射 id（`phone:<目录名>`），PC 档存候选池 id；
     * 读回来越池时由 `DemoRepository.ensureWorkspaceInPool` 归位，本层不做池校验（它看不到池）。
     */
    suspend fun setWorkspace(id: String) {
        dataStore.edit { it[KEY_WORKSPACE] = id }
    }

    /**
     * 模型 API Key 落盘（2026-12-18 模型接入批）。空串即**写入空值**＝清除，
     * 与 [clear] 的区别是它只动这一枚键。方法体不打印入参、不拼日志串（密钥红线）。
     */
    suspend fun setModelApiKey(value: String) {
        dataStore.edit { it[KEY_MODEL_API_KEY] = value }
    }

    /** 重置演示：清全部键回默认，**含模型 API Key**（对应原型的 `localStorage.removeItem(PREFS_KEY)`）。 */
    suspend fun clear() {
        dataStore.edit { it.clear() }
    }

    companion object {
        private val KEY_THEME = stringPreferencesKey("theme")
        private val KEY_MOTION = stringPreferencesKey("motion")
        private val KEY_END = stringPreferencesKey("end")

        /** 第 4 枚键（原型无）。键名与 [com.soforge.mobile.core.model.AppSettings.modelApiKey] 同名同形制。 */
        private val KEY_MODEL_API_KEY = stringPreferencesKey("modelApiKey")

        /** 第 5 枚键（1130 B1，原型无）：当前工作区 id，键名同 `AppSettings.workspaceId`。 */
        private val KEY_WORKSPACE = stringPreferencesKey("workspaceId")

        /** 对外的工厂：Application 侧只建一次（与原型单例 `PREFS` 同形）。 */
        fun from(context: Context): SettingsStore {
            val app = context.applicationContext
            return SettingsStore(app.soforgePrefs, fallbackTheme = initialThemeOf(app))
        }

        /**
         * 首启主题的推导（§5.3「主题初值」行：亮色系统 → light，暗色 / 未指定 → dark）。
         * **读一次即固化**：原型是显式二态、无「跟随系统」档，故系统后续切换不回填。
         * 口径差别要说明白：原型首启**不读系统**，缺省就是 dark（`js/core.js:23`
         * `theme: prefs.theme === 'light' ? 'light' : 'dark'`）；按 §5.3 表「主题初值」行改成
         * 「首启取 `uiMode`、之后显式」，这是**规格裁定**而非照抄 js（已登记在 README 偏差 3）。
         */
        private fun initialThemeOf(context: Context): ThemeMode {
            val night = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
            return if (night == Configuration.UI_MODE_NIGHT_NO) ThemeMode.Light else ThemeMode.Dark
        }
    }
}
