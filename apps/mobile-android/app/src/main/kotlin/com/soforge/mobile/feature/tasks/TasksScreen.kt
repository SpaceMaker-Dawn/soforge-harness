package com.soforge.mobile.feature.tasks

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.AppScaffold
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.ScrollRoot
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.state.SoforgeUiStateHolder
import com.soforge.mobile.feature.sheet.SoforgeSheetHolder
import com.soforge.mobile.navigation.SoforgeNav
import com.soforge.mobile.navigation.TabRoot
import com.soforge.mobile.navigation.SoforgeTabBar

/**
 * 任务屏（§6.2 的 `feature/tasks`，蓝本 `design/mobile/js/screens.js:166-212`）。
 *
 * 骨架级口径三条：
 * 1. **数据只走契约**：`repository.runs()` / `presets()`（§2.7 不引用 `DemoRepository`、不读 seed）。
 *    `runs()` 已按 `runOrder` 保序，本屏**不重排**——js 的 `all` 就是那个序。
 * 2. **筛选态在屏内**：`rememberSaveable` 而非 ViewModel（理由见 [TasksViewModel] 文件头）；
 *    js 把它挂在全局 `state.taskFilter`（`:175`），Compose 侧跨屏不需要，故收窄到屏内。
 * 3. **不写 Sheet 本体**：本屏没有任何 `SheetSpec` 出口——js 的任务卡只有 `open-run` 一个动作
 *    （`:188`），运行页内的审批卡才开 Sheet（属 D/E 组）。
 */
@Composable
fun TasksScreen(
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val runs by repository.runs().collectAsStateWithLifecycle(initialValue = emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(initialValue = emptyList())
    var filter by rememberSaveable { mutableStateOf(TaskFilter.ALL) }
    val buckets = remember(runs) { TasksBuckets.of(runs) }
    val list = buckets.listFor(filter)

    AppScaffold(
        modifier = modifier,
        tabBar = {
            // 4 枚 tab 根 + 中央 FAB（js 的 tabbar('tasks')，见 navigation/TabRoots.kt）
            SoforgeTabBar(
                active = TabRoot.Tasks,
                onSelect = { SoforgeNav.setTab(navController, sheets, it) },
                onCreate = { SoforgeNav.openCreate(navController, sheets) }
            )
        }
    ) {
        ScrollRoot(modifier = Modifier.weight(1f)) {
            TasksPageHeading(total = buckets.all.size)
            TasksSegControl(
                selectedKey = filter,
                buckets = buckets,
                onSelect = { filter = it }
            )
            if (list.isEmpty()) {
                EmptyState(
                    icon = TasksCopy.EMPTY_ICON,
                    title = TasksCopy.EMPTY_TITLE,
                    text = TasksCopy.EMPTY_BODY,
                    // 不再另加上间距：EmptyState 内部已落 CSS 的 margin-top: 12px（EmptyState.kt:55）
                    action = {
                        Btn(
                            text = TasksCopy.CREATE_TASK,
                            onClick = {
                                SoforgeNav.openCreate(
                                    navController,
                                    sheets,
                                    TasksCopy.CREATE_PRESET_ID
                                )
                            },
                            variant = BtnVariant.Primary,
                            icon = "plus"
                        )
                    }
                )
            } else {
                // `.task-card { margin-top: 9px }` + `:first-of-type { margin-top: 12px }`
                // → 列间距 9dp，列首补 3dp（Compose 无相邻兄弟选择器，同 MiniSegment 的 divider 口径）
                Column(
                    modifier = Modifier.padding(top = 3.dp),
                    verticalArrangement = Arrangement.spacedBy(9.dp)
                ) {
                    list.forEach { run ->
                        TaskRunCard(
                            run = run,
                            agent = agentOf(run, presets),
                            onClick = { SoforgeNav.openRun(navController, sheets, run.id) }
                        )
                    }
                }
            }
        }
    }
}

/**
 * `.page-heading` + `.heading-count`（styles-home.css:185-195）。
 *
 * · `align-items: flex-end` → [Alignment.Bottom]；标题列权重 1，计数胶囊 `flex: none`。
 * · 纵向留白按 CSS 叠合：`.page-pad { padding-top: 6px }` + `.page-heading { padding: 4px 2px 0 }`
 *   = 10dp 顶、2dp 左右（`AppScaffold` 的内容列已给 2dp 顶，此处取余量）。
 * · 计数用 `type.sectionCount`（9.5 / 600 / mono）——CSS 是 mono 9.5px，
 *   数字段 `b` 取 `--text` 600、后缀段取 `--text-2`，故后缀把重量降回 600 之外的**正常**：
 *   这里用 `FontWeight.Normal` 显式表达 CSS 未声明 `font-weight` 的事实。
 */
@Composable
private fun TasksPageHeading(total: Int, modifier: Modifier = Modifier) {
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
                text = TasksCopy.TITLE,
                color = colors.text,
                style = type.pageHeading,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = TasksCopy.LEAD,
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
            Text(
                text = total.toString(),
                color = colors.text,
                style = type.sectionCount
            )
            Text(
                text = TasksCopy.COUNT_SUFFIX,
                color = colors.text2,
                style = type.sectionCount.copy(fontWeight = FontWeight.Normal),
                maxLines = 1
            )
        }
    }
}

/**
 * `.seg-control` / `.seg-btn`（styles-home.css:197-207）——带计数徽数的四等分筛选条。
 *
 * ⚠ **不复用共享件 [com.soforge.mobile.core.designsystem.component.MiniSegment]**：
 *   那是 `.mini-seg`（容器 `--bg-deep`/r11/pad 3、项 28dp/r8/10.5sp、**无计数段**），
 *   与本类的 `--surface`/r14/pad 4、项 min-h 34/r10/11sp、带 `b` 计数是两套形制。
 *   把它做成共享件需要改 `core/designsystem`（越界），故按裁定落包内（回报偏差 4）。
 * · CSS 的 `box-shadow: inset 0 0 0 1px var(--border)` 用 1dp `border` 近似（居中而非内阴影，差 0.5px 量级）。
 * · `role="tablist"` / `aria-selected` 的语义接线留给 D 组（§10 有手测项），此处只留 [label] 文档位。
 */
@Composable
private fun TasksSegControl(
    selectedKey: String,
    buckets: TasksBuckets,
    onSelect: (String) -> Unit,
    label: String = TasksCopy.SEG_LABEL,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val type = SoforgeTheme.typography
    val container = RoundedCornerShape(14.dp)
    val item = RoundedCornerShape(10.dp)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 15.dp)
            .clip(container)
            .background(colors.surface, container)
            .border(1.dp, colors.border, container)
            .padding(4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(3.dp)
    ) {
        TaskFilter.ORDER.forEach { key ->
            val active = key == selectedKey
            val fg = if (active) colors.text else colors.text3
            Row(
                modifier = Modifier
                    .weight(1f)
                    .defaultMinSize(minHeight = 34.dp)
                    .clip(item)
                    .background(if (active) colors.surface3 else Color.Transparent, item)
                    .then(if (active) Modifier.border(1.dp, colors.border, item) else Modifier)
                    .clickable { onSelect(key) }
                    .padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)
            ) {
                Text(
                    text = TasksCopy.labelOf(key),
                    color = fg,
                    style = type.chip.copy(
                        fontWeight = if (active) FontWeight.W600 else FontWeight.W500
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                // `.seg-btn b`：mono 9 / 500 / opacity .72（继承按钮前景色）
                Text(
                    text = buckets.countOf(key).toString(),
                    modifier = Modifier.alpha(0.72f),
                    color = fg,
                    style = type.metaRow,
                    maxLines = 1
                )
            }
        }
    }
}
