package com.soforge.mobile.core.designsystem.component

import androidx.annotation.StringRes
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.EaseOutKairo
import com.soforge.mobile.core.designsystem.theme.EaseSpringKairo
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import kotlinx.coroutines.delay

/**
 * Toast（§3.5 / §6.1；`.toast-root` + `.toast`，styles-pages.css:4-16）。
 *
 * 口径（逐条对 CSS / JS 实测，条数随修复增长故不写死）：
 * · **容器不拦点击**：CSS 侧 `pointer-events: none`（styles-pages.css:5）→ Compose 里整块只是
 *   叠在内容上的 `Box`，不设 `clickable` / `pointerInput`，天然不吞事件（容器铺满全屏后仍然成立：
 *   Compose 只把指针事件路由给声明了输入修饰符的节点）。
 * · **容器必须铺满整屏**，`bottom` 那两档位移才有意义。原实现只写 `fillMaxWidth()`，而宿主
 *   `MainActivity` 不传 modifier ⇒ 容器按内容包裹并贴在根 `Box` 的 **TopStart**，卡片实际落在
 *   屏幕**顶部**（2026-12-18 首枚真实 Toast 的真机读数：Toast 出现帧与基帧在 y0..420 差 5,926 px、
 *   在 y1700..2132 差 0 px）。此前全模块 0 处 `showToast`，该位移缺陷从未被触发；现改 `fillMaxSize()`。
 * · **没有退场动画**：js 直接 `root.innerHTML = ''`（js/core.js:103），故这里只做 `toastIn`
 *   入场（240ms / `--ease-spring`，从 `translateY(10px) scale(0.96)` 起，styles.css:503）+ 到点即消失，
 *   不臆造 fade-out。每条新 Toast 用 [key] 重建节点，入场动画自然重播
 *   （对应 CSS「节点重建即重放 animation」的行为）。
 * · **Sheet 打开时上移让位**：`.app.has-sheet .toast-root { bottom: 96px }`，否则 88px，
 *   过渡 260ms `--ease-out`（styles-pages.css:6-8）→ 由 [raised] 表达，位移走 `animateDpAsState`。
 * · **`overflow-wrap: anywhere`**（styles-pages.css:16）→ 正文不折行截断，长串自动换行，
 *   因此这里不设 `maxLines` / `overflow`。
 *
 * 2400ms 自动消失的计时器在 js 侧挂在 `toast()` 上（js/core.js:97-99：先 `clearTimeout` 再
 * `setTimeout`）。Compose 侧把它落到宿主的副作用里，[onDismiss] 由上层清态；
 * 因为 [LaunchedEffect] 以 spec 为键，**连续触发同一条 Toast 也会重置计时**，语义与 js 一致。
 *
 * 文案是 chrome，因此 [ToastSpec] 存 `@StringRes` 而非裸串（§7 RISK-03）；`args` 供
 * `%1$s` 这类占位（原型是 js 侧字符串拼接，这里改成资源格式化）。
 * 图标名走 [SoforgeIcon] 的字符串注册表，缺省 `check` 与 js/core.js:95 的兜底一致。
 *
 * ⚠ `box-shadow: 0 18px 40px -16px rgba(0,0,0,0.65)`（styles-pages.css:13）**未移植**：
 *   本工程不引入阴影（§7 RISK-07 的近似口径，与 `Card` / `SheetScaffold` 同处理）。
 * ⚠ `role="status"`（js/core.js:103）落成 `liveRegion = Polite`：读屏器语义等价，
 *   但**未做真机 TalkBack 验证**（本棒只到 APK，验证面缺口见 README §6）。
 */

/** 一条待展示的 Toast：资源 id + 占位参数 + 图标名（对应 js 的 `toast(text, iconName)`）。 */
data class ToastSpec(
    @StringRes val messageRes: Int,
    val args: List<Any> = emptyList(),
    val icon: String = "check"
)

private object ToastMetrics {
    /** `.toast-root { bottom: 88px }`（无 Sheet 时）。 */
    val bottom: Dp = 88.dp

    /** `.app.has-sheet .toast-root { bottom: 96px }`。 */
    val bottomWithSheet: Dp = 96.dp

    /** `.toast-root { padding: 0 18px }`。 */
    val rootHorizontalPadding: Dp = 18.dp

    /** `.toast { padding: 10px 13px }`。 */
    val cardVerticalPadding: Dp = 10.dp
    val cardHorizontalPadding: Dp = 13.dp

    /** `.toast { gap: 7px }`。 */
    val gap: Dp = 7.dp

    /** `.toast .ic { width / height: 15px }`。 */
    val icon: Dp = 15.dp

    /** `toastIn` 的起点位移与缩放（styles.css:503）。 */
    val enterShift: Dp = 10.dp
    val enterScale: Float = 0.96f

    /** `setTimeout(…, 2400)`（js/core.js:98）。 */
    const val DISMISS_MS = 2400L
}

/**
 * Toast 宿主。放在 `MainActivity` 根 [Box] 的最上层（z-index 380 的对应物），
 * 与 NavHost / SheetHost 平级——**不**进导航图，也不随屏卸载。
 *
 * @param spec 当前 Toast；null 表示不显示（对应 js 的 `state.toast = null`）
 * @param onDismiss [DISMISS_MS] 后回调，由上层把状态清成 null
 * @param raised Sheet 是否可见：true 时容器上移到 96dp
 */
@Composable
fun ToastHost(
    spec: ToastSpec?,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    raised: Boolean = false
) {
    val motion = SoforgeTheme.motion
    val targetBottom = if (raised) ToastMetrics.bottomWithSheet else ToastMetrics.bottom
    val bottom by animateDpAsState(
        targetValue = targetBottom,
        animationSpec = tween(motion.durationOf(motion.toastOffset), easing = EaseOutKairo)
    )
    Box(
        modifier = modifier
            .fillMaxSize()
            .padding(
                bottom = bottom,
                start = ToastMetrics.rootHorizontalPadding,
                end = ToastMetrics.rootHorizontalPadding
            ),
        contentAlignment = Alignment.BottomCenter
    ) {
        if (spec != null) {
            key(spec) {
                LaunchedEffect(spec) {
                    delay(ToastMetrics.DISMISS_MS)
                    onDismiss()
                }
                ToastCard(spec)
            }
        }
    }
}

/** 单条 Toast 卡：`.toast` 内 inline-flex + gap 7px（图标 15px + 正文）。 */
@Composable
private fun ToastCard(spec: ToastSpec) {
    val colors = SoforgeTheme.colors
    val motion = SoforgeTheme.motion
    val density = LocalDensity.current
    var entered by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { entered = true }
    val shiftPx = with(density) { ToastMetrics.enterShift.toPx() }
    val progress by animateFloatAsState(
        targetValue = if (entered) 1f else 0f,
        animationSpec = tween(motion.durationOf(motion.toastIn), easing = EaseSpringKairo)
    )
    Row(
        modifier = Modifier
            .clip(SoforgeTheme.shapes.toast)
            .background(colors.toastBg)
            .padding(
                horizontal = ToastMetrics.cardHorizontalPadding,
                vertical = ToastMetrics.cardVerticalPadding
            )
            .semantics { liveRegion = LiveRegionMode.Polite }
            .toastEnter(progress, shiftPx, ToastMetrics.enterScale),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(ToastMetrics.gap)
    ) {
        SoforgeIcon(name = spec.icon, size = ToastMetrics.icon, tint = colors.toastText)
        val message = if (spec.args.isEmpty()) {
            stringResource(spec.messageRes)
        } else {
            stringResource(spec.messageRes, *spec.args.toTypedArray())
        }
        Text(text = message, style = SoforgeTheme.typography.toast, color = colors.toastText)
    }
}

/**
 * `toastIn` 的 transform 部分：`translateY(10px) scale(0.96)` → none。
 * `--ease-spring` 的 cubic-bezier(0.3,1.25,0.6,1) 会**过冲**（progress 短暂 > 1），
 * 故 alpha 单独钳到 0..1，位移与缩放保留过冲以贴合 CSS 手感。
 */
private fun Modifier.toastEnter(progress: Float, shiftPx: Float, startScale: Float): Modifier =
    graphicsLayer {
        alpha = progress.coerceIn(0f, 1f)
        translationY = (1f - progress) * shiftPx
        val scale = startScale + (1f - startScale) * progress
        scaleX = scale
        scaleY = scale
    }
