package com.soforge.mobile.feature.artifacts

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.component.screenBleed
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.feature.sheet.SheetSpec
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.SoforgeTabBar
import com.soforge.mobile.navigation.TabRoot

/**
 * 产物屏（§6.2 的 `feature/artifacts`，蓝本 `design/mobile/js/screens.js:287-343`）。
 *
 * Sheet 出口：本屏两处点击（精选卡与文件卡）都是 js 的 `open-artifact` →
 * 只发 [SheetSpec]` .artifact(id)`，**卡片本体属 C 组**（`feature/sheet/ArtifactSheet.kt`）。
 * 另外 js 的「复制路径 / 导出」两个动作在 Sheet 内部（`open-artifact` 之后），本屏不直发。
 */
@Composable
fun ArtifactsScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val artifacts by repository.artifacts().collectAsStateWithLifecycle(initialValue = emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(initialValue = emptyList())
    var filter by rememberSaveable { mutableStateOf(ArtifactFilter.ALL) }
    val view = remember(artifacts, filter) { ArtifactsView.of(artifacts, filter) }

    AppScaffold(
        modifier = modifier,
        tabBar = {
            SoforgeTabBar(
                active = TabRoot.Artifacts,
                onSelect = { SoforgeNav.setTab(navController, sheets, it) },
                onCreate = { SoforgeNav.openCreate(navController, sheets) }
            )
        }
    ) {
        ScrollRoot(modifier = Modifier.weight(1f)) {
            ArtifactsPageHeading(total = artifacts.size)
            ArtifactFilterChips(
                selectedKey = filter,
                view = view,
                onSelect = { filter = it }
            )
            val openArtifact: (String) -> Unit = { id -> sheets.open(SheetSpec.artifact(id)) }
            if (view.featured != null) {
                // 取局部量：可空属性的智能转换在下面的 onClick lambda 里不可靠
                val featured = view.featured
                FeaturedArtifactCard(
                    artifact = featured,
                    agentName = agentOf(featured, presets)?.name ?: featured.agent,
                    onClick = { openArtifact(featured.id) },
                    modifier = Modifier.padding(top = 13.dp)
                )
            }
            if (view.rest.isEmpty()) {
                // js:329 —— 只有「精选位也没有」时才渲染空态
                if (view.featured == null) {
                    EmptyState(
                        icon = ArtifactsCopy.EMPTY_ICON,
                        title = ArtifactsCopy.EMPTY_TITLE,
                        text = ArtifactsCopy.EMPTY_BODY,
                        // 不再另加上间距：EmptyState 内部已落 CSS 的 margin-top: 12px（EmptyState.kt:55）
                        action = {
                            Btn(
                                text = ArtifactsCopy.CREATE_TASK,
                                onClick = {
                                    SoforgeNav.openCreate(
                                        navController,
                                        sheets,
                                        ArtifactsCopy.CREATE_PRESET_ID
                                    )
                                },
                                variant = BtnVariant.Primary,
                                icon = "plus"
                            )
                        }
                    )
                }
            } else {
                // `.file-grid` 是 2 列等分网格（gap 10px）。Compose 侧按两两成行铺开：
                // 种子只有 13 枚产物，行数上界 7，不需要 LazyVerticalGrid；
                // 换真接口后若条目不受限，改懒加载容器（登记在回报「未验证面」）。
                FileGridRows(
                    items = view.rest,
                    presets = presets,
                    onOpen = openArtifact,
                    // `.file-grid { margin-top: 10px }`，无精选位时 `.first { margin-top: 13px }`
                    topPadding = if (view.featured == null) 13.dp else 10.dp
                )
            }
        }
    }
}

/** 两两成行的文件网格（对应 `.file-grid` 的 `repeat(2, minmax(0,1fr))`）。 */
@Composable
private fun FileGridRows(
    items: List<Artifact>,
    presets: List<Preset>,
    onOpen: (String) -> Unit,
    topPadding: Dp
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = topPadding),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        items.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { artifact ->
                    FileGridCard(
                        artifact = artifact,
                        agentName = agentOf(artifact, presets)?.name ?: artifact.agent,
                        onClick = { onOpen(artifact.id) },
                        modifier = Modifier.weight(1f)
                    )
                }
                // 奇数末行补一个等宽空位，避免最后一张被拉伸成整行（CSS 网格里它是半宽）
                if (row.size == 1) Box(modifier = Modifier.weight(1f))
            }
        }
    }
}

/**
 * `.filter-chips` / `.filter-chip`（styles-home.css:242-253）——横向滚动的类型筛选条。
 *
 * · CSS 的 `margin: 14px -18px 0` + `padding: 0 18px 2px` 是「出血再回正」：
 *   `AppScaffold` 的内容列已给左右 18dp，这里先 `-18dp` 抵消、再在滚动容器上补 18dp，
 *   于是首尾 chip 与页面正文对齐、滚动时能贴到屏幕边（同 js 观感）。
 * · 选中态 `--surface-inverse` 底 + `--text-inverse` 字 + **去描边**（`border-color: transparent`），
 *   计数段 `b` 仍 mono 9，选中时降到 `opacity .6`。
 * · 这里**不**复用 [com.soforge.mobile.core.designsystem.component.ToolChip]：那是发起页的
 *   `.tool-chip`（r11、带勾选态、无计数），形制不同；也不复用 MiniSegment（见 tasks 包同类说明）。
 */
@Composable
private fun ArtifactFilterChips(
    selectedKey: String,
    view: ArtifactsView,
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
        ArtifactFilter.ORDER.forEach { key ->
            val active = key == selectedKey
            val fg = if (active) colors.textInverse else colors.text2
            Row(
                modifier = Modifier
                    .defaultMinSize(minHeight = 34.dp)
                    .clip(pill)
                    .background(if (active) colors.surfaceInverse else colors.surface, pill)
                    .then(
                        if (active) Modifier else Modifier.border(1.dp, colors.border, pill)
                    )
                    .clickable { onSelect(key) }
                    .padding(horizontal = 13.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = ArtifactsCopy.labelOf(key),
                    color = fg,
                    style = type.linkBtn,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = view.countOf(key).toString(),
                    modifier = Modifier.alpha(if (active) 0.6f else 1f),
                    color = if (active) colors.textInverse else colors.text3,
                    style = type.metaRow,
                    maxLines = 1
                )
            }
        }
    }
}

/** `.page-heading` + `.heading-count`（styles-home.css:185-195）——与 tasks 包同一形制，见回报偏差 4。 */
@Composable
private fun ArtifactsPageHeading(total: Int, modifier: Modifier = Modifier) {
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
                text = ArtifactsCopy.TITLE,
                color = colors.text,
                style = type.pageHeading,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = ArtifactsCopy.LEAD,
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
                text = ArtifactsCopy.COUNT_SUFFIX,
                color = colors.text2,
                style = type.sectionCount.copy(fontWeight = FontWeight.Normal),
                maxLines = 1
            )
        }
    }
}
