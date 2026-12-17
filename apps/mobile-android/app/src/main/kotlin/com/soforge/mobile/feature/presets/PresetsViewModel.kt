package com.soforge.mobile.feature.presets

import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.PresetGroup
import com.soforge.mobile.core.model.PresetGroupId
import com.soforge.mobile.core.model.TierId
import com.soforge.mobile.core.model.Tone

/**
 * 预设专家库的文案、查表与筛选纯逻辑（蓝本 `design/mobile/js/screens.js:214-267` 的
 * `presetMatches()` / `presetList()` / `presetResults()` / `buildPresets()`，
 * 交互侧 `design/mobile/js/flows2.js:658-686` 的 `paintPresetResults()` /
 * `setPresetGroup()` / `setPresetQuery()`）。
 *
 * 文件名沿用 `ARCHITECTURE.md` §6.2 的 `PresetsViewModel.kt`，但**内容不是 androidx `ViewModel`**
 * （A 组没落 ViewModel 装配基座，`MainActivity` 只做手写 DI）——本文件只承载无 Android 依赖的
 * 纯逻辑，订阅与筛选态由 [PresetsScreen] 用 `remember` / `rememberSaveable` 持有。
 * 同一口径也用在 tasks / artifacts / home 三包（§6.2 的命名落差已在 B1 回报登记）。
 */

/**
 * 屏内中文文案（逐字取自 `buildPresets()` 与 `presetResults()`）。
 *
 * ⚠ 本该进 `res/values/strings.xml`（§7 RISK-03），但那一文件是 A 组产物、本棒被禁止改动，
 *   故先落包内常量，D 组收口时整体上移到资源面（回报偏差 1）。
 * · [EMPTY_BODY] 里的「15 位」是原型**写死**的字面（`screens.js:235`），不是 `PRESETS.length`；
 *   同一屏其余条数（顶栏副行、`heading-count`、分组 chip 的 `b`）都是现读数——两口径并存是原型事实，
 *   照抄并登记（回报偏差 5）。
 */
internal object PresetsCopy {
    /** `.topbar-title`（`:252`）：h1「预设专家库」+ p「${PRESETS.length} 位内置垂类专家」。 */
    const val TITLE = "预设专家库"
    const val SUB_SUFFIX = " 位内置垂类专家"
    const val BACK_DESC = "返回"
    const val BACK_ICON = "chevron-left"

    /** `.page-heading`（`:258`）。 */
    const val HEADING = "挑一位专家"
    const val LEAD = "每位专家锁定自己的产出物与工具集，写盘、批量出图与外部发布都会先找你确认。"
    const val COUNT_SUFFIX = " 位"

    /** `.search-field`（`:261`）：图标 search、占位串、清空按钮 aria-label 与图标。 */
    const val SEARCH_ICON = "search"
    const val SEARCH_PLACEHOLDER = "搜名字、领域或能力"
    const val CLEAR_DESC = "清空搜索"
    const val CLEAR_ICON = "x"

    /** `.filter-chips`（`:262`）：`role="group"` 的组名 + 首枚「全部」。 */
    const val GROUP_LABEL = "专家分组"
    const val LABEL_ALL = "全部"

    /** 空态（`:235`）。 */
    const val EMPTY_ICON = "search"
    const val EMPTY_TITLE = "没有匹配的专家"
    const val EMPTY_BODY = "换个关键词，或切回「全部」看看这 15 位内置预设。"

    /** `.preset-domain` 的段分隔（`:228` 的 ` · `）与 `.preset-foot` 右侧 chevron。 */
    const val ROW_SEP = " · "
    const val FOOT_ICON = "chevron-right"

    /** `.tier-pill` 的图标（`screens.js:41` 恒 `shield`）。 */
    const val TIER_ICON = "shield"
}

/**
 * 分组标签表（`design/mobile/js/data.js:293-297` 的 `PRESET_GROUPS` 名称列）。
 *
 * ⚠ 为什么在本包复刻：契约 `SoforgeRepository` 只有 `presets()` / `preset(id)`，**没有**
 *   `presetGroups()` 订阅面（实测接口 13 个读面里没有分组轴），而 §2.7 又禁止 `feature/*`
 *   直接读 `core/data/seed/SoforgeData.PRESET_GROUPS`。这些串是**渲染必需的标签**，
 *   缺了整条筛选栏就没有文字，故按 `PresetGroupId` 闭集（3 值）就地建表。
 *   D 组收口时若把 `presetGroups()` 加进契约，本表应随之删除（回报偏差 2）。
 * · [PRESET_GROUP_ORDER] 的次序 = js 数组字面次序，不按 id 或计数排（`data.js:294-296`）。
 */
internal val PRESET_GROUP_ORDER: List<PresetGroupId> =
    listOf(PresetGroupId.Visual, PresetGroupId.Commerce, PresetGroupId.Orchestration)

internal fun groupLabelOf(group: PresetGroupId): String = when (group) {
    PresetGroupId.Visual -> "视觉设定"
    PresetGroupId.Commerce -> "商业素材"
    PresetGroupId.Orchestration -> "内容与统筹"
}

/**
 * 流程标签表（`data.js:345-358` 的 `FLOWS[*].label`），同 [groupLabelOf] 的复刻理由。
 * js 取值形如 `(FLOWS[p.flow] || FLOWS.write).label`（`screens.js:228`）——未命中回落**写作链**；
 * Kotlin 侧 [FlowKind] 是三值闭集、`when` 已穷尽，回落语义由 `FlowKind.fromWire` 承担，不再叠一层。
 */
internal fun flowLabelOf(flow: FlowKind): String = when (flow) {
    FlowKind.Image -> "出图链"
    FlowKind.Write -> "写作链"
    FlowKind.Ops -> "运营链"
}

/**
 * 档位标签与色族（`data.js:300-303` 的 `TIERS`）。
 * · label 与 `TierId.wire` **同串**（原型就用 `full-access` / `ask` 当显示名，
 *   `screens.js:533-534` 的 mini-seg 也是这两枚字面），故不另建常量。
 * · tone 是色族名，落 [Tone]（`full-access` → lime、`ask` → amber，缺省 ask 同 `TIERS.ask`）。
 */
internal fun tierToneOf(tier: TierId): Tone = if (tier == TierId.FullAccess) Tone.Lime else Tone.Amber

/**
 * `sumOf()`（`screens.js:35-38`）：取 tagline 第一个「；」段的首句，超 30 字截断加省略号。
 * 与 `feature/home` 的同名函数**逐字重复**——§6.2 的并行安全结论要求各屏包互不 import，
 * 抽到 `core/util` 又要动 A 组文件，故两包各留一份（回报偏差 3）。
 */
internal fun summaryOf(preset: Preset): String {
    val first = preset.tagline.split('；').first().split('。').first()
    return if (first.length > 30) first.take(30) + "…" else first
}

/**
 * `presetList()` + `presetMatches()`（`screens.js:218-222`）：分组按 wire 值命中、「全部」放行，
 * 查询串先 `trim().toLowerCase()` 再对 `name / topic / tagline / output / caps.join(' ')`
 * 拼成的 haystack 做 `indexOf` 子串匹配；**空查询返回全集**（js 的 `!q ||`）。
 * 入参次序即 `presets()` 的原序，本函数不重排。
 */
internal fun filterPresets(presets: List<Preset>, groupKey: String, query: String): List<Preset> {
    val normalized = normalizeQuery(query)
    val group = if (groupKey.isBlank()) PresetGroup.ALL_KEY else groupKey
    return presets.filter { preset ->
        (group == PresetGroup.ALL_KEY || preset.group.wire == group) &&
            (normalized.isEmpty() || haystackOf(preset).contains(normalized))
    }
}

/** js `String(state.presetQuery || '').trim().toLowerCase()`。 */
internal fun normalizeQuery(query: String): String = query.trim().lowercase()

/** js 的被匹配面：五个字段拼一串（`caps` 用空格连接）后整体小写。 */
private fun haystackOf(preset: Preset): String = listOf(
    preset.name,
    preset.topic,
    preset.tagline,
    preset.output,
    preset.caps.joinToString(" ")
).joinToString(" ").lowercase()

/**
 * 筛选栏的计数表（`screens.js:241-242`）：`all` = 全集条数，其余取各组**总量**。
 * ⚠ 这些数字**不随查询变**——`paintPresetResults()`（`flows2.js:667-671`）只翻 `is-active`
 *   与 `aria-pressed`，不重算 `b`，故这里也不接 query 参数。
 */
internal fun groupCounts(presets: List<Preset>): Map<String, Int> {
    val map = HashMap<String, Int>(PRESET_GROUP_ORDER.size + 1)
    map[PresetGroup.ALL_KEY] = presets.size
    PRESET_GROUP_ORDER.forEach { group ->
        map[group.wire] = presets.count { it.group == group }
    }
    return map
}

/**
 * `.preset-domain`（`screens.js:228`）：`topic · flowLabel · ratio`。
 * ratio 是原型的数据串（如 `3:4`、`16:9`），原样拼接、不做归一。
 */
internal fun domainLineOf(preset: Preset): String =
    preset.topic + PresetsCopy.ROW_SEP + flowLabelOf(preset.flow) + PresetsCopy.ROW_SEP + preset.ratio

/** 筛选栏的一项（key 用 wire 值 / `PresetGroup.ALL_KEY`，与 js 的 `data-group` 同形制）。 */
internal data class GroupOption(val key: String, val label: String)

/**
 * 「全部」+ 三组，次序即 js 拼串次序（`screens.js:244` 的 `[['all','全部']].concat(PRESET_GROUPS…)`）。
 */
internal fun groupOptions(): List<GroupOption> =
    listOf(GroupOption(PresetGroup.ALL_KEY, PresetsCopy.LABEL_ALL)) +
        PRESET_GROUP_ORDER.map { GroupOption(it.wire, groupLabelOf(it)) }
