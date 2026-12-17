package com.soforge.mobile.core.designsystem.theme

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * 动效 token（§3.3 / §4.7 `MotionMode`）。
 *
 * 取值全部现读 CSS，不按规格行号凑数：
 * · 变量面只有 `--dur-fast: 140ms` 一枚时长变量（`--dur` 全仓无 `var()` 引用，不移植，§8 D-13）。
 * · 其余时长是**写死在各条规则里的字面**，因此本文件按「用途」逐一落值，而不是自造三级尺度。
 * · 单位取 `Int` 毫秒而不是任何 Duration 类型：Compose 动画 API 的入参就是
 *   `tween(durationMillis = Int)`，且 `kotlin.time.Duration` 在本工程钉的 Kotlin 2.0.x
 *   仍是 experimental（需 `@OptIn(ExperimentalTime::class)`）——不可编译的环境里选零风险形制（RISK-01 同类口径）。
 *
 * 减动效（§4.7）在原型侧是**双通道**，两条都会把全部时长清零，不只是 `--dur-fast`：
 * · `html[data-motion="reduced"] *,*::before,*::after { animation-duration:.001ms!important; … }`（styles.css:514-521，应用内开关）
 * · `@media (prefers-reduced-motion: reduce) { * { … } }`（styles.css:523-530，系统开关）
 * 因此 Compose 侧不能只替换某一枚时长，必须由 [SoforgeMotion.enabled] 统一短路：
 * 组件在 `enabled == false` 时用 [durationOf] 得到 0、或直接走"不设动画"分支，
 * 而不是把 0.001ms 当特例散落到各处。CSS 那个"近似零"的字面是为了保留 `transitionend` 事件，
 * Android 侧无对应需求，语义就是"不播"。
 */
@Immutable
class SoforgeMotion(
    /** 关闭态标志：false 时所有入场/循环动画都不播（见类注释的双通道说明）。 */
    val enabled: Boolean = true,
    /** 全局缺省过渡（`--dur-fast`）：hover / active / 颜色过渡。 */
    val durFast: Int = 140,
    /** `.screen { animation: screenIn 300ms var(--ease-out) both }` — 路由切换入场。 */
    val screenEnter: Int = 300,
    /** `.sheet { animation: sheetUp 340ms var(--ease-out) both }` — Sheet 上滑。 */
    val sheetUp: Int = 340,
    /** `.backdrop { animation: fadeIn 200ms ease both }` — 遮罩淡入。 */
    val fadeIn: Int = 200,
    /** `.toast { animation: toastIn 240ms var(--ease-spring) both }` — Toast 弹入。 */
    val toastIn: Int = 240,
    /** `.toast-root { transition: bottom 260ms var(--ease-out) }` — Sheet 打开时 Toast 上移让位。 */
    val toastOffset: Int = 260,
    /** `.tl-item.is-new { animation: stepIn 380ms var(--ease-out) both }` — 时间线新增步骤。 */
    val stepIn: Int = 380,
    /** `.tl-item.flash .approval-card { animation: flashRing 900ms ease-out }` — 待审批闪烁一次。 */
    val flashRing: Int = 900,
    /** `.status-pill[data-tone="amber"] .status-dot` / `.seg-rail i.current` 的 `softPulse 1.8s ease-in-out infinite`。 */
    val pulseSlow: Int = 1800,
    /** 等待态（neutral 档）脉冲 `softPulse 1.2s`。 */
    val pulseFast: Int = 1200,
    /** `.spinner { animation: spin 0.8s linear infinite }`。 */
    val spin: Int = 800,
    /** `.thinking-dots i { animation: dotPulse 1.2s ease-in-out infinite }`。 */
    val dotPulse: Int = 1200,
    /** 思考点的错峰延迟（CSS `nth-child` 的 0.16s / 0.32s）；枚数由调用方决定，不在这里硬编码。 */
    val dotStagger: Int = 160,
    /** `.goal-card.has-error { animation: shake 300ms }`。 */
    val shake: Int = 300,
    /** `.step-meta .chev` / `.tool-head .chev` 的 `transition: transform 180ms var(--ease-out)`。 */
    val chevron: Int = 180,
    /** `.progress-fill { transition: width 500ms var(--ease-out) }`。 */
    val progressWidth: Int = 500,
    /** `.switch::after { transition: transform 200ms var(--ease-spring) }` — 开关滑块。 */
    val switchThumb: Int = 200
) {
    /** 减动效下的实际时长：调用方拿它去填 `tween(durationMillis = …)`。 */
    fun durationOf(value: Int): Int = if (enabled) value else 0
}

/** `--ease-out: cubic-bezier(0.22,1,0.36,1)` — 入场/位移主缓动。 */
val EaseOutKairo = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

/** `--ease-spring: cubic-bezier(0.3,1.25,0.6,1)` — 带轻微过冲（toast / switch / tab-fab 按压）。 */
val EaseSpringKairo = CubicBezierEasing(0.3f, 1.25f, 0.6f, 1f)

/** CSS 关键字 `ease` ≡ `cubic-bezier(0.25,0.1,0.25,1)`（backdrop 淡入用）。 */
val EaseCssDefault = CubicBezierEasing(0.25f, 0.1f, 0.25f, 1f)

/** CSS 关键字 `ease-in-out` ≡ `cubic-bezier(0.42,0,0.58,1)`（循环脉冲用）。 */
val EaseCssInOut = CubicBezierEasing(0.42f, 0f, 0.58f, 1f)

internal val SoforgeDefaultMotion = SoforgeMotion()

/**
 * 由 `Theme.kt` 的 `SoforgeTheme` 结合系统窗口动画缩放与
 * [com.soforge.mobile.core.model.MotionMode] 计算 [SoforgeMotion.enabled] 后下发。
 * 组件一律从这里取值，不得写死毫秒数（§3.3 实现口径）。
 */
val LocalSoforgeMotion = staticCompositionLocalOf { SoforgeDefaultMotion }
