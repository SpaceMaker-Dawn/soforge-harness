package com.soforge.mobile.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.Tone

/**
 * `.agent-badge` 的尺寸档（styles.css:407-415 + styles-create.css:29）。
 * 每档三个值都是 CSS 字面，不是等比缩放：
 * · [Default] 38 / r13 / 图标 20
 * · [Sm] 30 / r10 / 图标 15
 * · [Md] 36 / r12 / 图标 20（CSS 未覆写 `.md .ic`，继承 `.agent-badge .ic`）
 * · [Lg] 44 / r15 / 图标 20（同上）
 * · [Card] 34 / r11 / 图标 20 —— 来自 `.agent-card .agent-badge` 的**上下文覆写**，
 *   原型没有 `.card` 类名，因此档位名叫 Card 并在此注明出处；预设卡片网格里用的是这一档。
 */
enum class BadgeSize(internal val box: Dp, internal val icon: Dp) {
    Default(38.dp, 20.dp),
    Sm(30.dp, 15.dp),
    Md(36.dp, 20.dp),
    Lg(44.dp, 20.dp),
    Card(34.dp, 20.dp);

}

/**
 * 智能体徽标（`.agent-badge[data-tone]`，styles.css:416-421）。
 *
 * · 三件套同 [StatusPill] 的形制（`background = --X-soft`、`border-color = --X-line`、
 *   `color` 在 lime 档取 `--accent-text`）→ 一律走 [toneOf]，**不许**在组件里写 `colors.lime`。
 * · 默认 CSS `border: 1px solid transparent`：即使 tone 未命中也有 1px 占位，
 *   所以这里始终画边（[Tone.Neutral] 之外都有实色描边）。
 * · `aria-hidden="true"`（js/screens.js:13 `badge()`）→ [contentDescription] 默认 null。
 */
@Composable
fun AgentBadge(
    icon: String?,
    tone: Tone,
    modifier: Modifier = Modifier,
    size: BadgeSize = BadgeSize.Default
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val shape = when (size) {
        BadgeSize.Default -> shapes.badge
        BadgeSize.Sm -> shapes.badgeSm
        BadgeSize.Md -> shapes.badgeMd
        BadgeSize.Lg -> shapes.badgeLg
        BadgeSize.Card -> shapes.badgeCard
    }
    val spec = colors.toneOf(tone)
    Box(
        modifier = modifier
            .size(size.box)
            .clip(shape)
            .background(spec.container, shape)
            .border(1.dp, spec.line, shape),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(name = icon, size = size.icon, tint = spec.text)
    }
}
