package com.soforge.mobile.feature.settings

import androidx.compose.ui.graphics.Color
import com.soforge.mobile.core.model.AppSettings
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.EnvStatus
import com.soforge.mobile.core.model.MotionMode
import com.soforge.mobile.core.model.ThemeMode
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.model.Workspace

/**
 * 设置页的文案、分流与纯派生逻辑（蓝本 `design/mobile/js/screens.js:346-453` 的 `buildSettings`
 * + `design/mobile/js/app.js:64-67 / 20-27 / 32 / 38` 的动作分流 +
 * `design/mobile/js/flows2.js:619-630` 的三条开关 + `design/mobile/js/core.js:88-93 / 407-413` 的
 * 工作区选取与主题写入）。
 *
 * 文件名沿用 `ARCHITECTURE.md` §6.2 的 `SettingsViewModel.kt`，但**内容不是 androidx `ViewModel`**
 * （与 presets / create / run 等包同一口径，回报偏差 8）。本文件只放常量与纯函数；
 * 订阅与动作在 [SettingsScreen]，屏专用部件在 `SettingsRows.kt`。
 *
 * 持久化键在本页的落点（原型三键 + 本批新增一枚，见 README §5 行 22）：
 * · `theme` → [com.soforge.mobile.core.data.SoforgeRepository.setTheme]（js `K.setTheme` 同值直接 return，
 *   Kotlin 侧该短路在 `DemoRepository` 里，本屏不做二次判等）；
 * · `motion` → `setMotion`（js `F.toggleMotion` 是**翻转**，不是设值，见 [motionFlipped]）；
 * · `modelApiKey` → `setModelApiKey`（本批新增：只存本机、输入侧掩码、行值只给末 4 位掩码）；
 * · `end` → 本屏**不写**：原型把端切换放在首页顶栏（`screens.js:127-128` 的 `select-end`），
 *   设置页没有那枚控件，故 [com.soforge.mobile.core.data.SoforgeRepository.setEnd] 由
 *   `feature/home` 调（回报偏差 27）。
 * 其余偏好（`defaultApproval` / `notify` / `quotaAlert` / `workspaceId`）按 §9 Q-08 不落盘，
 * 由 `SettingsStore` 的键集界定，本屏只是把它们写回同一份 `AppSettings`。
 */

/** 屏内中文文案与图标名（逐字取自 `buildSettings`；`res/values/strings.xml` 属 A 组，本批不得改）。 */
internal object SettingsCopy {
    /** `.page-heading`（`:365`）——本页**没有** `.heading-count` 盒（与 presets / tasks 页不同）。 */
    const val TITLE = "设置"
    const val LEAD = "偏好、审批策略与运行环境。"

    /** 五组标题与右侧 mono 注脚（`:372 / :382 / :412 / :416 / :436`）。 */
    const val GROUP_APPEARANCE = "外观"
    const val KICKER_APPEARANCE = "APPEARANCE"
    const val GROUP_POLICY = "审批与通知"
    const val KICKER_POLICY = "POLICY"
    const val GROUP_ENVS = "运行环境"

    /** 运行环境组的注脚是 `${ENVS.length} ENVS`，后缀单独取（`:412`）。 */
    const val KICKER_ENVS_SUFFIX = " ENVS"
    const val KICKER_SCOPE = "SCOPE"
    const val GROUP_SCOPE = "工作区与专家"
    const val GROUP_GENERAL = "数据与关于"
    const val KICKER_GENERAL = "GENERAL"

    /** `.theme-seg` 两枚（`:374`）。 */
    const val THEME_DARK_TITLE = "深色"
    const val THEME_DARK_SUB = "低光 · 默认"
    const val THEME_LIGHT_TITLE = "浅色"
    const val THEME_LIGHT_SUB = "日光 · 高对比"
    const val THEME_CHECK_ICON = "check"

    /** `.setting-line` 减少动效（`:375-377`）。 */
    const val MOTION_TITLE = "减少动效"
    const val MOTION_SUB = "关闭入场、脉冲与过渡动画"

    /** `.srow` 各行标题与副行（`:384-446`）。 */
    const val POLICY_TITLE = "默认审批策略"
    const val POLICY_SUB = "新任务在写盘、批量出图或对外发布前的确认方式"
    const val POLICY_ICON = "shield"
    const val POLICY_AUTO = "自动执行谨慎"
    const val POLICY_WRITE = "写盘前审批"
    const val QUOTA_TITLE = "额度消耗提醒"
    const val QUOTA_SUB = "单次任务预计用量超过 30% 时先问我"
    const val QUOTA_ICON = "bolt"
    const val NOTIFY_TITLE = "任务完成通知"
    const val NOTIFY_SUB = "完成后推送结果与产物链接"
    const val NOTIFY_ICON = "sparkles"
    const val NOTIFICATIONS_TITLE = "通知中心"
    const val NOTIFICATIONS_SUB = "审批、运行与环境消息"
    const val NOTIFICATIONS_ICON = "bell"

    /** 未读数两档（`:402`）。 */
    const val NOTIFICATIONS_UNREAD_SUFFIX = " 条未读"
    const val NOTIFICATIONS_ALL_READ = "全部已读"
    const val INBOX_TITLE = "待办收件箱"
    const val INBOX_SUB = "审批请求与决策记录"
    const val INBOX_ICON = "inbox"
    const val INBOX_SUFFIX = " 项待处理"

    /** 环境行的胶囊图标按 `status` 二档（`:359`），行图标取 `env.icon`。 */
    const val ENV_ONLINE_ICON = "check"
    const val ENV_LIMITED_ICON = "shield"
    const val WORKSPACE_TITLE = "当前工作区"
    const val WORKSPACE_SUB = "章节与设定库、成员共享策略"
    const val WORKSPACE_ICON = "briefcase"
    const val PRESETS_TITLE = "预设专家库"
    const val PRESETS_SUB = "按领域分组的内置预设与默认档位"
    const val PRESETS_ICON = "grid"
    const val PRESETS_SUFFIX = " 位"
    const val ACCOUNT_TITLE = "账号与会员"
    const val ACCOUNT_SUB = "登录门在本原型内为示意，出图额度按套餐计"
    const val ACCOUNT_ICON = "medal"
    const val ACCOUNT_VALUE = "个人版"
    const val RESET_TITLE = "重置演示数据"
    const val RESET_SUB = "恢复到初始任务、审批与设置"
    const val RESET_ICON = "refresh"
    const val ABOUT_TITLE = "关于 Soforge"
    const val ABOUT_SUB = "预设 Agent 专家 · 移动端设计原型"
    const val ABOUT_ICON = "info"
    const val ABOUT_VALUE = "v0.9.4"
    const val CHEVRON = "chevron-right"

    /** `.profile-card`（`:366-370`）：姓名与套餐徽标是原型常量，工作区名是数据。 */
    const val PROFILE_NAME = "Lin"
    const val PROFILE_AVATAR = "L"
    const val PROFILE_TAG = "TEAM"
    const val PROFILE_QUOTA_PREFIX = "个人版 · 出图额度 26 / 60 · "

    /**
     * 「模型接入」组（2026-12-18 模型接入批；蓝本 `buildSettings` **无此组**，登记在 README §5 行 22）。
     * 图标取注册表里已在册的 `lock`（§3.5 列它为「原型无 `'name'` 字面引用」的 5 枚之一，正适合首次消费），
     * 不新增 sprite——新增要动 `design/`，越出本批边界。
     */
    const val GROUP_MODEL = "模型接入"
    const val KICKER_MODEL = "MODEL"
    const val API_KEY_ICON = "lock"
    const val API_KEY_TITLE = "模型 API Key"
    const val API_KEY_SUB = "只存本机 · 手机端长任务直连 DeepSeek-V4.1 Flash"

    /** 行值的两档。**永不明文回显**：已设置态只给「已设置 · ••••+ 末 4 位」，见 [apiKeyStatusOf]。 */
    const val API_KEY_UNSET = "未设置"
    const val API_KEY_SET = "已设置"
    const val API_KEY_SET_PREFIX = "已设置 · "
    const val API_KEY_MASK = "••••"

    /** 尾号披露的两条阈值：短于 [API_KEY_TAIL_MIN] 位的 Key 不给尾号（否则会披露过大比例）。 */
    const val API_KEY_TAIL_CHARS = 4
    const val API_KEY_TAIL_MIN = 8

    /** 输入行：占位串与两颗动作。占位串**不**提示"已存值"，因为输入框永不预填已存的 Key。 */
    const val API_KEY_PLACEHOLDER = "粘贴新的 Key"
    const val API_KEY_PLACEHOLDER_REPLACE = "输入将覆盖已存的 Key"
    const val API_KEY_SAVE = "保存"
    const val API_KEY_CLEAR = "清除"

    /** `.settings-version`（`:449`）。 */
    const val VERSION = "soforge · 预设 AGENT 专家 · MOBILE PROTOTYPE · 0.9.4"

    /** js 的 `aria-label` 与 Toast 串（`flows2.js:623 / :629`）在本骨架**不落**：
     *  前者无 semantics 槽（同回报偏差 7），后者无 strings.xml 所有权（回报偏差 1）。 */
}

/**
 * `.theme-swatch.dark` / `.theme-swatch.light` 的三档色值（`styles-pages.css:370-375`）。
 * CSS 里这六个色是**硬编码字面**、不随主题变（色板本身就是「主题的样子」），
 * 故在此原样落常量而不是取 token——回报偏差 28 说明它与「token 优先」的取舍。
 */
internal data class ThemeSwatchSpec(
    val background: Color,
    val topBar: Color,
    val bottomBar: Color
)

internal fun themeSwatchOf(mode: ThemeMode): ThemeSwatchSpec = when (mode) {
    ThemeMode.Dark -> ThemeSwatchSpec(Color(0xFF0C120E), Color(0xFFEEF4E7), Color(0xFFD4F65B))
    ThemeMode.Light -> ThemeSwatchSpec(Color(0xFFF1F3EA), Color(0xFF101711), Color(0xFFC3E94A))
}

/** `.theme-option` 的一档（`:351-354`：swatch + 标题 + 副行；`aria-pressed` 无等价语义，回报偏差 7）。 */
internal data class ThemeOptionSpec(
    val mode: ThemeMode,
    val title: String,
    val sub: String
)

/** 两档的顺序照抄 `themeOpt('dark', …)` 在前（`:374`）。 */
internal val THEME_OPTIONS: List<ThemeOptionSpec> = listOf(
    ThemeOptionSpec(ThemeMode.Dark, SettingsCopy.THEME_DARK_TITLE, SettingsCopy.THEME_DARK_SUB),
    ThemeOptionSpec(ThemeMode.Light, SettingsCopy.THEME_LIGHT_TITLE, SettingsCopy.THEME_LIGHT_SUB)
)

/**
 * `.row-icon` 的三档（`:330-336`）：缺省 surface-2 / `.danger` coral / `.info` sky。
 * 用枚举而非两个布尔：`reset` 行只有 danger、`about` 行只有 info，调用点各传一枚档位，
 * `.srow.is-danger .row-title`（`:345`）的连带变色在 [SettingsRow] 内部按同一档位落地。
 */
internal enum class RowIconTone { Default, Danger, Info }

/** `s.defaultApproval === 'auto' ? '自动执行谨慎' : '写盘前审批'`（`:387`）。 */
internal fun policyValueOf(mode: ApprovalMode): String =
    if (mode == ApprovalMode.Auto) SettingsCopy.POLICY_AUTO else SettingsCopy.POLICY_WRITE

/** `unread > 0 ? unread + ' 条未读' : '全部已读'`（`:402`）。 */
internal fun notificationsValueOf(unread: Int): String =
    if (unread > 0) unread.toString() + SettingsCopy.NOTIFICATIONS_UNREAD_SUFFIX
    else SettingsCopy.NOTIFICATIONS_ALL_READ

/** `${pending} 项待处理`（`:407`）——**无** 0 档特例，0 也照写。 */
internal fun inboxValueOf(pending: Int): String = pending.toString() + SettingsCopy.INBOX_SUFFIX

/** `${PRESETS.length} 位`（`:426`）。 */
internal fun presetsValueOf(count: Int): String = count.toString() + SettingsCopy.PRESETS_SUFFIX

/** `${ENVS.length} ENVS`（`:412`）。 */
internal fun envsKickerOf(count: Int): String = count.toString() + SettingsCopy.KICKER_ENVS_SUFFIX

/** 环境行的胶囊档位：`env.status === 'online' ? 'done' : 'amber'` + 同判据的图标（`:359`）。 */
internal fun envToneOf(status: EnvStatus): Tone =
    if (status == EnvStatus.Online) Tone.Done else Tone.Amber

internal fun envIconOf(status: EnvStatus): String =
    if (status == EnvStatus.Online) SettingsCopy.ENV_ONLINE_ICON else SettingsCopy.ENV_LIMITED_ICON

/** `.profile-sub`：「个人版 · 出图额度 26 / 60 · {ws.name}」（`:368`）。 */
internal fun profileSubOf(workspaceName: String): String =
    SettingsCopy.PROFILE_QUOTA_PREFIX + workspaceName

/**
 * `aria-checked="${s.motion === 'reduced'}"`（`:377`）——胶囊的**显示态**判据。
 * 点击侧不是设值而是翻转（`flows2.js:620` 的三目），故另给 [motionFlipped]。
 */
internal fun isMotionReduced(motion: MotionMode): Boolean = motion == MotionMode.Reduced

/** js `state.settings.motion = state.settings.motion === 'reduced' ? 'normal' : 'reduced'`（`flows2.js:620`）。 */
internal fun motionFlipped(motion: MotionMode): MotionMode =
    if (motion == MotionMode.Reduced) MotionMode.Full else MotionMode.Reduced

/**
 * 复刻 `K.currentWorkspace()` = `pool.find(w => w.id === state.settings.workspace) || pool[0]`
 * （`core.js:93`）。池本身由 `repository.workspaces(settings.end)` 给出，
 * 空池回落整表首枚已在 `DemoRepository.workspacePool` 里做过（§5.4），本屏不再兜一层。
 * 列表未到达时返 null（与各屏 `Flow` 首帧口径一致）；调用侧要自己给占位，见 [SettingsScreen]。
 */
internal fun currentWorkspaceOf(settings: AppSettings, workspaces: List<Workspace>): Workspace? =
    workspaces.firstOrNull { it.id == settings.workspaceId } ?: workspaces.firstOrNull()

/**
 * 模型 API Key 的行值（README §5 行 22 的密钥红线落地件之一）。返回值**只能是三档之一**：
 * · 空 / 全空白 → [SettingsCopy.API_KEY_UNSET]；
 * · 长度 < [SettingsCopy.API_KEY_TAIL_MIN] → [SettingsCopy.API_KEY_SET]（短 Key 不披露尾号：
 *   4 位对一把 8 位以内的 Key 已是过半披露，掩码就失去意义）；
 * · 其余 → [SettingsCopy.API_KEY_SET_PREFIX] + [SettingsCopy.API_KEY_MASK] + 末
 *   [SettingsCopy.API_KEY_TAIL_CHARS] 位。
 *
 * 本函数不写日志、不进 Toast、不参与任何判定；调用点只有设置页那一行（全仓现扫 `grep` 可查）。
 */
internal fun apiKeyStatusOf(value: String): String {
    val key = value.trim()
    return when {
        key.isEmpty() -> SettingsCopy.API_KEY_UNSET
        key.length < SettingsCopy.API_KEY_TAIL_MIN -> SettingsCopy.API_KEY_SET
        else -> SettingsCopy.API_KEY_SET_PREFIX + SettingsCopy.API_KEY_MASK +
            key.takeLast(SettingsCopy.API_KEY_TAIL_CHARS)
    }
}

/** 「保存」可否点：输入去掉空白后非空（与运行页发送键 `draft.isNotBlank()` 同一判据）。 */
internal fun canSaveApiKey(input: String): Boolean = input.isNotBlank()
