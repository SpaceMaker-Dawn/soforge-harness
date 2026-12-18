package com.soforge.mobile.feature.presets

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.IconBtn
import com.soforge.mobile.core.designsystem.component.IconBtnVariant
import com.soforge.mobile.core.designsystem.component.TopBar
import com.soforge.mobile.core.designsystem.component.screenBleed
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.PresetGroup
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.SoforgeNav

/**
 * 预设专家库（§6.2 的 `feature/presets`，蓝本 `design/mobile/js/screens.js:239-267`）。
 *
 * 三条与骨架级相关的口径：
 * · 点卡片**只发** [SheetSpec]`.preset(id)`，卡本体属 C 组（`feature/sheet/PresetSheet.kt`）。
 * · 筛选栏与搜索词是**单屏内输入态**，`core/state/SoforgeUiState` 明确不接管（见其类注释的
 *   「刻意不放在这里」清单），故用 [rememberSaveable] 持在本屏——进程重建后能回读，
 *   与 js 的 `state.presetGroup` / `state.presetQuery` 同语义。
 * · js 的 `paintPresetResults()`（`flows2.js:659-677`）是「原地改 DOM 以保住输入框焦点」，
 *   Compose 侧按状态驱动重组，天然不需要这条分支；但它**只翻 chip 的 `is-active`、不重算 chip
 *   的计数**，所以 [groupCounts] 取全集条数（见 PresetsViewModel 的同名注释）。
 *
 * TODO(C 组 / chrome)：本屏**没有** Toast（`open-preset` / `open-preset-group` /
 *   `clear-preset-query` 三条动作在 js 里都不发提示），故 [uiState] 参数当前未被消费——
 *   保留是为了 D 组接线时九屏同形参（`SoforgeNavHost` 统一传 repository / uiState / sheets / nav）。
 */
@Composable
fun PresetsScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val presets by repository.presets().collectAsStateWithLifecycle(initialValue = emptyList())
    var query by rememberSaveable { mutableStateOf("") }
    var group by rememberSaveable { mutableStateOf(PresetGroup.ALL_KEY) }
    // 顶栏副行是**全集**条数（screens.js:252 用 PRESETS.length），heading-count 才是筛选后条数（:259）
    val results = rememberResults(presets, group, query)
    val counts = rememberCounts(presets)

    AppScaffold(
        modifier = modifier,
        header = {
            TopBar(
                title = PresetsCopy.TITLE,
                sub = presets.size.toString() + PresetsCopy.SUB_SUFFIX,
                leading = {
                    IconBtn(
                        onClick = { SoforgeNav.goBack(navController, sheets) },
                        icon = PresetsCopy.BACK_ICON,
                        contentDescription = PresetsCopy.BACK_DESC,
                        variant = IconBtnVariant.Back
                    )
                }
            )
        }
    ) {
        PresetsPageHeading(total = results.size)
        PresetSearchField(
            query = query,
            onQueryChange = { query = it },
            onClear = { query = "" }
        )
        PresetGroupChips(
            selectedKey = group,
            counts = counts,
            onSelect = { group = it }
        )
        if (results.isEmpty()) {
            // screens.js:235 —— 空态替整个 .preset-grid
            EmptyState(
                icon = PresetsCopy.EMPTY_ICON,
                title = PresetsCopy.EMPTY_TITLE,
                text = PresetsCopy.EMPTY_BODY,
                modifier = Modifier.padding(top = 12.dp)
            )
        } else {
            // `.preset-grid` 是 2 列等分（styles-home.css:383）。用 LazyVerticalGrid 而非
            // 「两两成行」：本页是九屏里唯一可能长到一屏放不下的卡片墙（15 枚 + 搜索后仍全量），
            // 且 RISK-08 要求「列表屏直接在自己的容器上做」→ 标题/搜索/chip 固定、只有网格滚动，
            // 避免把 TextField 塞进懒加载项（回收会丢焦点，与 js 原地更新的目的相反）。
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                contentPadding = PaddingValues(top = 12.dp, bottom = 10.dp)
            ) {
                items(items = results, key = { it.id }) { preset ->
                    PresetCard(
                        preset = preset,
                        onClick = { sheets.open(SheetSpec.preset(preset.id)) }
                    )
                }
            }
        }
    }
}

/** `remember(presets, group, query)` 的包装：把纯筛选与重组作用域绑在一处，屏侧只读结果。 */
@Composable
private fun rememberResults(presets: List<Preset>, group: String, query: String): List<Preset> =
    remember(presets, group, query) { filterPresets(presets, group, query) }

@Composable
private fun rememberCounts(presets: List<Preset>): Map<String, Int> =
    remember(presets) { groupCounts(presets) }

/** `.search-field`（styles-home.css:369-382）：40dp 高、r14、search 图标 15dp、清空钮 20dp 圆形。 */
@Composable
private fun PresetSearchField(
    query: String,
    onQueryChange: (String) -> Unit,
    onClear: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val shape = RoundedCornerShape(14.dp)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 12.dp)
            .height(40.dp)
            .clip(shape)
            .background(colors.surface, shape)
            .border(1.dp, colors.border, shape)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SoforgeIcon(name = PresetsCopy.SEARCH_ICON, size = 15.dp, tint = colors.text3)
        // 原生单行输入：CSS 侧 `font: inherit; font-size: 13px` → 用 body 档（13sp / 21 行高）
        BasicTextField(
            value = query,
            onValueChange = onQueryChange,
            modifier = Modifier
                .weight(1f)
                .defaultMinSize(minHeight = 20.dp),
            textStyle = type.body.copy(color = colors.text),
            maxLines = 1,
            cursorBrush = SolidColor(colors.lime),
            decorationBox = { inner ->
                if (query.isEmpty()) {
                    Text(
                        text = PresetsCopy.SEARCH_PLACEHOLDER,
                        color = colors.text3,
                        style = type.body,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                inner()
            }
        )
        if (query.isNotEmpty()) {
            // js 的 `hidden` 属性态（:261）→ 这里直接不渲染，语义同值
            Box(
                modifier = Modifier
                    .size(20.dp)
                    .clip(CircleShape)
                    .background(colors.surface2, CircleShape)
                    .clickable(onClick = onClear),
                contentAlignment = Alignment.Center
            ) {
                SoforgeIcon(
                    name = PresetsCopy.CLEAR_ICON,
                    size = 12.dp,
                    tint = colors.text3,
                    contentDescription = PresetsCopy.CLEAR_DESC
                )
            }
        }
    }
}

/**
 * `.filter-chips` / `.filter-chip`（styles-home.css:242-253）——与产物页同一套 CSS 类，
 * 但 js 的两条 `data-action` 分属两屏，故各屏自持一份（同 `ArtifactsScreen.kt` 的说明，回报偏差 3）。
 *
 * · `margin: 14px -18px 0` + `padding: 0 18px 2px` 的「出血再回正」：先用 [screenBleed] 抵消
 *   [AppScaffold] 内容列的左右 18dp（Compose 的 `padding` 不接受负值），再在滚动容器上补 18dp。
 * · 选中档 `--surface-inverse` 底 + `--text-inverse` 字 + 去描边，计数 `b` 降到 `opacity .6`。
 * · `role="group" aria-label="专家分组"` 与每枚 chip 的 `aria-pressed` 在 Compose 侧**没有**
 *   直接等价物（容器角色要用 `semantics { collectionInfo }`，选中态要用 `Modifier.selectable`）。
 *   与 `feature/artifacts` 的筛选条同取舍：只给 `clickable`，整行与单枚都不加
 *   额外语义——读屏仍能念出「标签 + 计数」，但听不到「已选中」。差异登记在回报偏差 7，
 *   统一由 D 组接无障碍验收时一次性补齐（补齐时两屏应同改，勿只改本页）。
 */
@Composable
private fun PresetGroupChips(
    selectedKey: String,
    counts: Map<String, Int>,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val pill = RoundedCornerShape(999.dp)

    Row(
        modifier = modifier
            .padding(top = 14.dp)
            .screenBleed(18.dp)
            .horizontalScroll(rememberScrollState())
            .padding(start = 18.dp, end = 18.dp, bottom = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        groupOptions().forEach { option ->
            val active = option.key == selectedKey
            val fg = if (active) colors.textInverse else colors.text2
            Row(
                modifier = Modifier
                    .defaultMinSize(minHeight = 34.dp)
                    .clip(pill)
                    .background(if (active) colors.surfaceInverse else colors.surface, pill)
                    .then(if (active) Modifier else Modifier.border(1.dp, colors.border, pill))
                    .clickable { onSelect(option.key) }
                    .padding(horizontal = 13.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = option.label,
                    color = fg,
                    style = type.linkBtn,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = (counts[option.key] ?: 0).toString(),
                    modifier = Modifier.alpha(if (active) 0.6f else 1f),
                    color = if (active) colors.textInverse else colors.text3,
                    style = type.metaRow,
                    maxLines = 1
                )
            }
        }
    }
}

/** `.page-heading` + `.heading-count`（styles-home.css:185-195）——同 tasks / artifacts 包的形制。 */
@Composable
private fun PresetsPageHeading(total: Int, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val countShape = RoundedCornerShape(10.dp)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 10.dp, start = 2.dp, end = 2.dp),
        verticalAlignment = Alignment.Bottom,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = PresetsCopy.HEADING,
                color = colors.text,
                style = type.pageHeading,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = PresetsCopy.LEAD,
                modifier = Modifier.padding(top = 6.dp),
                color = colors.text2,
                style = type.pageHeadingSub
            )
        }
        Row(
            modifier = Modifier
                .padding(bottom = 3.dp)
                .defaultMinSize(minHeight = 28.dp)
                .clip(countShape)
                .background(colors.surface, countShape)
                .border(1.dp, colors.border, countShape)
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Text(text = total.toString(), color = colors.text, style = type.sectionCount)
            Text(
                text = PresetsCopy.COUNT_SUFFIX,
                color = colors.text2,
                style = type.sectionCount.copy(fontWeight = FontWeight.Normal),
                maxLines = 1
            )
        }
    }
}
