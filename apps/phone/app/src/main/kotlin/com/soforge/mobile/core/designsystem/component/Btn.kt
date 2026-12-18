package com.soforge.mobile.core.designsystem.component

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.EaseOutKairo
import com.soforge.mobile.core.designsystem.theme.SoforgeInk
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * 按压反馈的**唯一实现点**（`.btn:active { transform: scale(0.97) }` 一类规则）。
 *
 * 集中一枚不是抽象偏好，而是 RISK-01/02 的单点收口：钉住的 foundation 版本不换，
 * `collectIsPressedAsState` 的包路径万一随版本漂移，**只需改这一处**
 * （前几批「本环境不可编译」的写法已随 2026-12-18 实测作废，见 README §3.1）。
 * 减动效（[com.soforge.mobile.core.designsystem.theme.SoforgeMotion.enabled] = false）下直接不缩放。
 *
 * 用法：`Box(press.modifier.clickable(interactionSource = press.interactionSource, indication = null) { … })`
 * ——`indication = null` 是因为原型没有 ripple，只有缩放与背景变化（styles.css:376-392）。
 */
@Composable
internal fun rememberPress(pressedScale: Float = 0.97f): PressState {
    val motion = SoforgeTheme.motion
    val interactionSource = remember { MutableInteractionSource() }
    val pressed by interactionSource.collectIsPressedAsState()
    val target = if (pressed && motion.enabled) pressedScale else 1f
    val scale by animateFloatAsState(
        targetValue = target,
        animationSpec = tween(durationMillis = motion.durationOf(motion.durFast), easing = EaseOutKairo),
        label = "kairoPress"
    )
    return PressState(Modifier.scale(scale), interactionSource, pressed)
}

/**
 * [rememberPress] 的返回值：缩放层 Modifier + 需回传给 `clickable` 的 interactionSource + 原始按压布尔。
 * [pressed] 单列出来是因为 `.link-btn:active` 用的是 **opacity .62**（styles.css:370）而不是缩放，
 * 一个 Modifier 满足不了两种 `:active`。
 */
internal class PressState(
    val modifier: Modifier,
    val interactionSource: MutableInteractionSource,
    val pressed: Boolean
)

/** 按钮档位，对应 CSS 的四个类（styles.css:380-384 + styles-pages.css:79-83）。 */
enum class BtnVariant {
    /** `.btn-primary`：`--lime` 底 + `--lime-ink` 字。 */
    Primary,

    /** `.btn-secondary`：`--surface-2` 底 + `--border-strong` 描边 + `--text`。 */
    Secondary,

    /** `.btn-ghost`：`--surface-2` 底 + `--border` 描边 + `--text-2`。 */
    Ghost,

    /** `.btn-ghost.danger`：`--coral-soft` 底 + `--coral-line` 描边 + `--coral` 字。 */
    GhostDanger,

    /** `.btn-danger`：`--coral` 实底 + 写死前景（暗 `#1d0705` / 亮 `#fff`，无 token，见 [SoforgeInk]）。 */
    Danger
}

/**
 * `.btn`（styles.css:372-385）。
 *
 * · `min-height: 44px` / `padding: 0 15px` / `border-radius: 14px` / `font-size: 13px; font-weight: 600; line-height: 1`
 *   / `gap: 6px` / `.btn .ic { width:16px }` / `white-space: nowrap` → Compose 侧 `maxLines = 1` + ellipsis。
 * · `.btn-block { width: 100% }` → [block] = true。
 * · Sheet 底栏复用同类但改高度：`.sheet-footer .btn-block { min-height: 47px }`、
 *   `.sheet-footer-row .btn { flex: 1; min-height: 45px; border-radius: 14px; font-size: 12.5px }`
 *   （styles-pages.css:76-78）→ 由 [minHeight] / [textStyle] 注入，缺省即 `.btn` 本体。
 * · 图标在文字**左侧**（原型 `${ic(name)}<span>文本</span>` 的次序），`gap: 6px` 只在两者同时存在时出现。
 * · 已知缺口：全仓 CSS **只有** `.link-btn[disabled] { opacity: .4 }`（styles-pages.css:216），
 *   `.btn` 没有禁用态观感——原型从不渲染禁用按钮，因此 [enabled] = false 时只拦点击、不改配色，
 *   不擅自补一个 opacity（登记在 README 的「壳的已知未定义项」）。
 */
@Composable
fun Btn(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: BtnVariant = BtnVariant.Secondary,
    icon: String? = null,
    enabled: Boolean = true,
    block: Boolean = false,
    minHeight: Dp = 44.dp,
    iconSize: Dp = 16.dp,
    textStyle: TextStyle? = null
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val type = SoforgeTheme.typography
    val press = rememberPress()
    val shape = shapes.button
    val style = textStyle ?: type.button

    val background = when (variant) {
        BtnVariant.Primary -> colors.lime
        BtnVariant.Secondary, BtnVariant.Ghost -> colors.surface2
        BtnVariant.GhostDanger -> colors.coralSoft
        BtnVariant.Danger -> colors.coral
    }
    val borderColor = when (variant) {
        BtnVariant.Secondary -> colors.borderStrong
        BtnVariant.Ghost -> colors.border
        BtnVariant.GhostDanger -> colors.coralLine
        BtnVariant.Primary, BtnVariant.Danger -> null
    }
    val foreground = when (variant) {
        BtnVariant.Primary -> colors.limeInk
        BtnVariant.Secondary -> colors.text
        BtnVariant.Ghost -> colors.text2
        BtnVariant.GhostDanger -> colors.coral
        BtnVariant.Danger -> SoforgeInk.dangerButton
    }

    Box(
        modifier = modifier
            .then(if (block) Modifier.fillMaxWidth() else Modifier)
            .then(press.modifier)
            .defaultMinSize(minHeight = minHeight)
            .clip(shape)
            .background(background, shape)
            .then(borderColor?.let { Modifier.border(1.dp, it, shape) } ?: Modifier)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick
            )
            .padding(horizontal = 15.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = if (icon != null) Arrangement.spacedBy(6.dp) else Arrangement.Start
        ) {
            if (icon != null) {
                SoforgeIcon(name = icon, size = iconSize, tint = foreground)
            }
            if (text.isNotEmpty()) {
                Text(
                    text = text,
                    color = foreground,
                    style = style,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}

/**
 * `.sheet-footer-row .btn`（两枚等分并排，gap 8，styles-pages.css:77-78）。
 * 高度 45dp、字号 12.5sp（[androidx.compose.ui.text.TextStyle] 取 `type.buttonSmall`）
 * ——与 [Btn] 的本体档不同，单独留一个入口，免得每个 Sheet 重复传三个参数。
 */
@Composable
fun BtnRow(
    leftText: String,
    onLeftClick: () -> Unit,
    rightText: String,
    onRightClick: () -> Unit,
    modifier: Modifier = Modifier,
    leftVariant: BtnVariant = BtnVariant.Ghost,
    rightVariant: BtnVariant = BtnVariant.Primary,
    leftIcon: String? = null,
    rightIcon: String? = null
) {
    val type = SoforgeTheme.typography
    Row(modifier = modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Btn(
            text = leftText,
            onClick = onLeftClick,
            modifier = Modifier.weight(1f),
            variant = leftVariant,
            icon = leftIcon,
            minHeight = 45.dp,
            textStyle = type.buttonSmall
        )
        Btn(
            text = rightText,
            onClick = onRightClick,
            modifier = Modifier.weight(1f),
            variant = rightVariant,
            icon = rightIcon,
            minHeight = 45.dp,
            textStyle = type.buttonSmall
        )
    }
}
