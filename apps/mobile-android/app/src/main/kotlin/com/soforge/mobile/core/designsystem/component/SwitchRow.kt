package com.soforge.mobile.core.designsystem.component

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.theme.EaseSpringKairo
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * `.switch`（styles-create.css:129-138）——自绘开关，不用 Material3 `Switch`。
 *
 * 为什么自绘：§3.6 那行给的是「可先用 Material3 Switch，若要贴合观感则自绘；登记差异」，
 * 而 Material3 的槽是 52×32、knob 24，和这里 42×26 / knob 18 差出一档字号的观感，
 * 设置页三行开关 + 通知两行会整体走形，所以取「贴合观感」这一支。登记差异：
 * Material3 的无障碍语义（`role = Switch`、talkback 播报）不自绘就丢了，
 * 骨架只挂 `clickable`，`semantics` 留给 D 组（§10 手测项）。
 *
 * 逐值对照：
 * · 轨道 42×26、`padding: 3px`、胶囊、`--surface-3` 底 + `1px --border-strong`。
 * · 选中：`background: --lime`、`border-color: transparent`（**边没了**，轨道会变宽 2px——
 *   原型的 42px 含边，这里保持 42dp 外框、把边色改成轨道同色来避免跳动，差异登记在本行）。
 * · knob 18×18 圆，`checked` 时 `translateX(16px)`、背景由 `--text-2` 变 `--lime-ink`。
 *   16px = 42 − 3×2(padding) − 18(knob) − 1×2(border)... 实测 CSS 直接写死 16，照抄数字。
 * · 过渡 `transform 200ms var(--ease-spring)`（`--dur-fast` 只管背景）。
 */
@Composable
fun Switch(
    checked: Boolean,
    onCheckedChange: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val motion = SoforgeTheme.motion
    val trackShape = shapes.pill
    val shift by animateDpAsState(
        targetValue = if (checked) 16.dp else 0.dp,
        animationSpec = tween(motion.durationOf(motion.switchThumb), easing = EaseSpringKairo),
        label = "switchThumb"
    )
    val trackColor = if (checked) colors.lime else colors.surface3
    Box(
        modifier = modifier
            .size(width = 42.dp, height = 26.dp)
            .clip(trackShape)
            .background(trackColor, trackShape)
            .border(1.dp, if (checked) trackColor else colors.borderStrong, trackShape)
            .clickable(onClick = onCheckedChange)
            .padding(3.dp),
        contentAlignment = Alignment.CenterStart
    ) {
        Box(
            Modifier
                .size(18.dp)
                .offset(x = shift)
                .clip(CircleShape)
                .background(if (checked) colors.limeInk else colors.text2)
        )
    }
}

/**
 * 设置页的「一行说明 + 开关」组合（`.setting-line` + `.switch[role=switch]`）。
 * 副行可选（通知两行有副说明，端切换那行没有）。
 */
@Composable
fun SwitchRow(
    title: String,
    checked: Boolean,
    onCheckedChange: () -> Unit,
    modifier: Modifier = Modifier,
    sub: String? = null,
    divider: Boolean = false
) {
    SettingLine(
        title = title,
        modifier = modifier,
        sub = sub,
        divider = divider,
        trailing = { Switch(checked = checked, onCheckedChange = onCheckedChange) }
    )
}
