package com.soforge.mobile.core.designsystem.component

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.res.stringResource
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.EaseCssInOut
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf

/**
 * `.status-pill`（styles.css:423-436）：高 24 / padding 0 9 / gap 5 / 胶囊 / 10.5sp 600 / letter-spacing 0.01em。
 *
 * · 三件套（字色 / 底 / 描边）走 [ToneSpec]，与 `.agent-badge` / `.tier-pill` / `.sheet-icon` **同形制**，
 *   差别只在 `lime` 档的字色是 `--accent-text`（不是 `--lime`）——映射点唯一在 `Tone.kt`（§8 D-12）。
 * · leading 两态由原型决定（js/screens.js:17）：`lime` / `amber` 用 **6px 脉冲点**，其余用 **12px 图标**。
 *   脉冲是 `softPulse 1.8s ease-in-out infinite`（opacity 1 → 0.36 → 1，styles.css:505），
 *   减动效下不播（§3.3 双通道）。
 * · `white-space: nowrap` → 单行 + ellipsis；宽度由内容决定（`flex: none`），不撑满。
 *
 * @param dot  与 [icon] 二选一；两者都不给时只出文字（原型没有这种组合，留空是纯文本档的兜底）。
 */
@Composable
fun StatusPill(
    label: String,
    tone: Tone,
    modifier: Modifier = Modifier,
    icon: String? = null,
    dot: Boolean = false
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val motion = SoforgeTheme.motion
    val spec = colors.toneOf(tone)

    val pulseAlpha: Float = if (dot && motion.enabled) {
        val transition = rememberInfiniteTransition(label = "statusDot")
        val alpha by transition.animateFloat(
            initialValue = 1f,
            targetValue = 0.36f,
            animationSpec = infiniteRepeatable(
                animation = tween(motion.durationOf(motion.pulseSlow), easing = EaseCssInOut),
                repeatMode = RepeatMode.Reverse
            ),
            label = "statusDotAlpha"
        )
        alpha
    } else {
        1f
    }

    Row(
        modifier = modifier
            .height(24.dp)
            .clip(shapes.pill)
            .background(spec.container, shapes.pill)
            .border(1.dp, spec.line, shapes.pill)
            .padding(horizontal = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        if (dot) {
            Box(
                Modifier
                    .size(6.dp)
                    .clip(CircleShape)
                    .background(spec.text.copy(alpha = pulseAlpha))
            )
        } else if (icon != null) {
            SoforgeIcon(name = icon, size = 12.dp, tint = spec.text)
        }
        Text(
            text = label,
            color = spec.text,
            style = type.pill,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * 便捷档：直接吃 [RunStatus]（§3.6 建议的签名 `StatusPill(status: RunStatus)`）。
 * label 从 `RunStatus.labelRes` 取，中文串在 strings.xml（RISK-03）。
 */
@Composable
fun StatusPill(
    status: RunStatus,
    modifier: Modifier = Modifier
) {
    StatusPill(
        label = stringResource(status.labelRes),
        tone = status.tone,
        modifier = modifier,
        icon = if (status.useDot) null else status.icon,
        dot = status.useDot
    )
}
