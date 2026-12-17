package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * `.section-head` + `.section-title` + `.section-count` + `.link-btn` + `.eyebrow`
 * （styles.css:348-370，实测 js/screens.js:150-158 五处用法）。
 *
 * · 容器 `margin: 21px 2px 9px` / `justify-content: space-between` / `gap: 10px`。
 * · 标题行 14.5px / 20 / 700 / -0.015em，`gap: 7px`——**计数胶囊在 h2 内部**（原型写法
 *   `<h2 class="section-title">待你处理 <span class="section-count warn">3</span></h2>`），
 *   所以这里 count 与标题同排，不是右侧槽。
 * · 右侧槽两态互斥（实测）：`.link-btn`（可点，"全部 N 位" + chevron）或 `.eyebrow`（静态弱文本，
 *   "LIVE NOW" / "TEMPLATES"）。两者原型从不同时出现，故用两个可空参数而不是加一个枚举。
 * · `.section-count`：`min-width: 20px; height: 20px; padding: 0 6px`、胶囊、`--surface-3` + `--text-2`、
 *   9.5px mono/600；`.warn` 改 `--amber-soft` 底 + `--amber` 字（styles.css:364）。
 * · `.link-btn`：`padding: 6px 2px 6px 8px` / `r8` / 11.5px 500 / `--text-2` / 图标 13 /
 *   `gap: 1px` / `:active { opacity: .62 }` / `[disabled] { opacity: .4 }`——
 *   这是全仓唯一有禁用态观感的按钮（styles-pages.css:216），[linkEnabled] 落 opacity 0.4 + 不吃点击。
 *
 * @param countLabel 计数文本。原型直接输出数字；调用方若要「12 月」一类带单位的串，自己传。
 */
@Composable
fun SectionHead(
    title: String,
    modifier: Modifier = Modifier,
    count: Int? = null,
    countWarn: Boolean = false,
    linkText: String? = null,
    onLinkClick: (() -> Unit)? = null,
    linkEnabled: Boolean = true,
    eyebrow: String? = null
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val press = rememberPress(1f)

    Row(
        modifier = modifier.padding(start = 2.dp, end = 2.dp, top = 21.dp, bottom = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.weight(1f),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Text(
                text = title,
                color = colors.text,
                style = type.sectionTitle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (count != null) SectionCount(count = count, warn = countWarn)
        }
        if (linkText != null && onLinkClick != null) {
            Box(
                Modifier
                    .alpha(if (!linkEnabled) 0.4f else if (press.pressed) 0.62f else 1f)
                    .clip(shapes.link)
                    .clickable(
                        interactionSource = press.interactionSource,
                        indication = null,
                        enabled = linkEnabled,
                        onClick = onLinkClick
                    )
                    .padding(start = 8.dp, end = 2.dp, top = 6.dp, bottom = 6.dp),
                contentAlignment = Alignment.Center
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(1.dp)) {
                    Text(
                        text = linkText,
                        color = colors.text2,
                        style = type.linkBtn,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    SoforgeIcon(name = "chevron-right", size = 13.dp, tint = colors.text2)
                }
            }
        } else if (eyebrow != null) {
            Text(
                text = eyebrow,
                color = colors.text3,
                style = type.eyebrow,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

/** `.section-count`（styles.css:359-364）——只收 Int，因为原型唯一用法是插一个数字。 */
@Composable
private fun SectionCount(count: Int, warn: Boolean) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    Box(
        modifier = Modifier
            .defaultMinSize(minWidth = 20.dp)
            .height(20.dp)
            .clip(shapes.pill)
            .background(if (warn) colors.amberSoft else colors.surface3, shapes.pill)
            .padding(horizontal = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = count.toString(),
            color = if (warn) colors.amber else colors.text2,
            style = type.sectionCount,
            maxLines = 1
        )
    }
}
