package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.Tone

/**
 * Sheet 的骨架（`.sheet` / `.sheet-grip` / `.sheet-head` / `.sheet-scroll` / `.sheet-footer`，
 * styles-pages.css:26-78）。**只管版式，不管弹出**——弹出、遮罩、返回栈由
 * `feature/sheet/SoforgeSheetHost` 的 `ModalBottomSheet` 负责（§2.5 决策：Sheet 不进 NavHost）。
 *
 * 逐值对照：
 * · grip `38×4`、`margin: 9px auto 1px`、胶囊、`--border-strong`。
 * · head `padding: 8px 18px 10px`、`gap: 10px`；`.sheet-head-left` 同 gap 且 `flex: 1; min-width: 0`。
 * · `.sheet-icon` 38×38 / **r12** / 18px 图标 / tone 三件套（默认 amber；
 *   `.sheet-icon.lime` 的字色同样是 `--accent-text`，见 `Tone.kt`）。
 * · kicker 8.5px mono / 500 / 0.08em（原型 `text-transform: uppercase`，数据串已是大写，见 [com.soforge.mobile.core.designsystem.theme.SoforgeTypography.sheetKicker] 注）。
 * · title 16px / 21 / 700 / -0.015em、单行省略（CSS `white-space: nowrap; text-overflow: ellipsis`）。
 * · scroll 区 `padding: 2px 18px 16px`；footer `padding: 10px 18px 24px` + `border-top: 1px --border` + `--surface` 底 + gap 8。
 *
 * 高度（RISK-09 的落点）：CSS 是 `max-height: 91%`（`.sheet-tall` 为 `height/max-height: 92%`），
 * Compose 没有同值参数，因此这里按 `LocalConfiguration.screenHeightDp` 折算：
 * · 常规档 [tall] = false → `fillMaxHeight(0.91f)` 作**上限**（内容少时随内容收缩）。
 * · tall 档 [tall] = true → 直接 `fillMaxHeight(0.92f)`（原型给了确定 height，不只是上限）。
 * `ModalBottomSheet` 侧须配 `rememberModalBottomSheetState(skipPartiallyExpanded = true)`，
 * 否则这里的高度会被半展开档位吃掉——两半都在 A 组，缺一半就白设。
 * 用 `LocalConfiguration` 而非窗口实测是「无真机腿」期的取巧（编译器侧 2026-12-18 已跑通，README §3.1），
 * AS 侧仍要复核小屏与折叠屏不裁切（§10 / RISK-09）。
 */
@Composable
fun SheetScaffold(
    title: String,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    kicker: String? = null,
    icon: String? = null,
    tone: Tone = Tone.Amber,
    tall: Boolean = false,
    closeDescription: String? = null,
    footer: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val spec = colors.toneOf(tone)
    val screenHeight = LocalConfiguration.current.screenHeightDp.dp

    Column(
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (tall) Modifier.fillMaxHeight(0.92f)
                else Modifier.heightIn(max = screenHeight * 0.91f)
            )
            .background(colors.surface, shapes.sheet)
            .border(width = 1.dp, color = colors.borderStrong, shape = shapes.sheet)
    ) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Box(
                Modifier
                    .padding(top = 9.dp, bottom = 1.dp)
                    .size(width = 38.dp, height = 4.dp)
                    .clip(shapes.pill)
                    .background(colors.borderStrong, shapes.pill)
            )
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 18.dp, end = 18.dp, top = 8.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                if (icon != null) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(shapes.sheetIcon)
                            .background(spec.container, shapes.sheetIcon)
                            .border(1.dp, spec.line, shapes.sheetIcon),
                        contentAlignment = Alignment.Center
                    ) {
                        SoforgeIcon(name = icon, size = 18.dp, tint = spec.text)
                    }
                }
                Column(Modifier.fillMaxWidth()) {
                    if (kicker != null) {
                        Text(
                            text = kicker,
                            color = colors.text3,
                            style = type.sheetKicker,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(bottom = 2.dp)
                        )
                    }
                    Text(
                        text = title,
                        color = colors.text,
                        style = type.sheetTitle,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            IconBtn(
                onClick = onClose,
                icon = "x",
                contentDescription = closeDescription,
                variant = IconBtnVariant.SheetClose
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f, fill = false)
                .verticalScroll(rememberScrollState())
                .padding(start = 18.dp, end = 18.dp, top = 2.dp, bottom = 16.dp),
            content = content
        )

        if (footer != null) {
            val hairline = colors.border
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(colors.surface)
                    .drawBehind { drawRect(color = hairline, size = Size(size.width, 1.dp.toPx())) }
                    .padding(start = 18.dp, end = 18.dp, top = 10.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                content = footer
            )
        }
    }
}
