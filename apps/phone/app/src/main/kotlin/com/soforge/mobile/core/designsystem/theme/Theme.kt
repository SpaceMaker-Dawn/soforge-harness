package com.soforge.mobile.core.designsystem.theme

import android.provider.Settings
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import com.soforge.mobile.core.model.MotionMode
import com.soforge.mobile.core.model.ThemeMode

/**
 * 主题装配（§3 / §5.3 / §7 RISK-12）。
 *
 * · 四组 token 经 CompositionLocal 下发；token 文件本身只放数据（Color.kt 由脚本按 §3.2 生成），
 *   所以 `Local*` 集中在这里声明，避免生成物被手改。
 * · **主题来源是状态**，不是 `isSystemInDarkTheme()`：原型 `html[data-theme]` 是显式二态（无「跟随系统」），
 *   首帧的初值才由 `Configuration.uiMode` 决定（发生在 SettingsStore/仓库侧，不在本函数里）。
 *   切换主题只改 `state.settings.theme` → 重组即生效（RISK-12 的验证点是 TabBar / Sheet / Toast 三处）。
 * · 同时下发一套 Material3 `colorScheme`：**只为我们确实要用到的 Material3 组件**
 *   （`ModalBottomSheet` / `Scaffold` / `AlertDialog`）供色，避免 Material 默认紫混进画面；
 *   产品面组件一律读 [SoforgeTheme] 的四个 local，不读 colorScheme。
 */
val LocalSoforgeColors = staticCompositionLocalOf { DarkSoforgeColors }
val LocalSoforgeShapes = staticCompositionLocalOf { SoforgeDefaultShapes }
val LocalSoforgeTypography = staticCompositionLocalOf { SoforgeDefaultTypography }

/** 当前是否暗色档：给「CSS 里按 `html[data-theme=light]` 单独改写、却没有对应 token」的少数取值用（见 [SoforgeInk]）。 */
val LocalSoforgeIsDark = staticCompositionLocalOf { true }

/**
 * CSS 里没有 token、但被规则直接写死的少量字面色。
 * 逐枚注明出处，集中在这里是为了「Color.kt 之外不再出现散落的 `Color(0x…)`」。
 *
 * · `#1d0705` = `html[data-theme=dark] .btn-danger` 的 `color`（styles-pages.css:80，light 侧 :83 是 `#fff`）。
 * · `#1b1104` = `.badge-count` 的 `color`（styles.css:402），两主题同值。
 * 说明：`--text-inverse`（dark `#0c120d` / light `#f4f7f0`）与 `#1d0705` 不同，
 * 故危险按钮前景**不能**复用 `textInverse`——这是实测差异，不是取值近似。
 */
internal val KairoDangerInk = Color(0xFF1D0705L)
internal val KairoDangerInkLight = Color(0xFFFFFFFFL)
internal val KairoBadgeCountInk = Color(0xFF1B1104L)

/** 供组件取用的「非 token 字面色」只读入口（见上一段 KDoc 的出处）。 */
object SoforgeInk {
    /** `.btn-danger` 前景：暗 `#1d0705` / 亮 `#fff`（同一条规则在 light 主题被改写）。 */
    val dangerButton: Color
        @Composable @ReadOnlyComposable get() =
        if (LocalSoforgeIsDark.current) KairoDangerInk else KairoDangerInkLight
    /** `.badge-count`（未读气泡）前景，两主题同值。 */
    val badgeCount: Color get() = KairoBadgeCountInk
}

/**
 * 减动效的第二通道（系统侧）：`Settings.Global.ANIMATOR_DURATION_SCALE == 0`。
 * 原型对应 `@media (prefers-reduced-motion: reduce)`（styles.css:523-530）。
 * 读失败按「有动效」处理——与 CSS 默认值一致，不因取不到值而静默关掉动画。
 */
@Composable
private fun rememberMotionEnabled(motionMode: MotionMode): Boolean {
    if (motionMode == MotionMode.Reduced) return false
    val context = LocalContext.current
    return remember(context) {
        runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        }.getOrDefault(1f) > 0f
    }
}

@Composable
fun SoforgeTheme(
    /** 来自 `AppSettings.theme`。默认暗色＝原型 `html[data-theme="dark"]`；首帧初值由仓库侧按 `Configuration.uiMode` 定（§5.3），不在本函数里。 */
    themeMode: ThemeMode = ThemeMode.Dark,
    /** 来自 `AppSettings.motion`（§5.3 表里的三枚持久化偏好之一；第 4 枚是本批新增的 `modelApiKey`，与主题无关）。 */
    motionMode: MotionMode = MotionMode.Full,
    content: @Composable () -> Unit
) {
    val dark = themeMode == ThemeMode.Dark
    val colors = if (dark) DarkSoforgeColors else LightSoforgeColors
    val motion = if (rememberMotionEnabled(motionMode)) SoforgeDefaultMotion else SoforgeMotion(enabled = false)

    val scheme = if (dark) {
        darkColorScheme(
            primary = colors.lime,
            onPrimary = colors.limeInk,
            background = colors.bg,
            onBackground = colors.text,
            surface = colors.surface,
            onSurface = colors.text,
            surfaceVariant = colors.surface2,
            onSurfaceVariant = colors.text2,
            outline = colors.borderStrong,
            outlineVariant = colors.border,
            error = colors.coral,
            onError = KairoDangerInk
        )
    } else {
        lightColorScheme(
            primary = colors.lime,
            onPrimary = colors.limeInk,
            background = colors.bg,
            onBackground = colors.text,
            surface = colors.surface,
            onSurface = colors.text,
            surfaceVariant = colors.surface2,
            onSurfaceVariant = colors.text2,
            outline = colors.borderStrong,
            outlineVariant = colors.border,
            error = colors.coral,
            onError = KairoDangerInkLight
        )
    }

    CompositionLocalProvider(
        LocalSoforgeColors provides colors,
        LocalSoforgeIsDark provides dark,
        LocalSoforgeShapes provides SoforgeDefaultShapes,
        LocalSoforgeTypography provides SoforgeDefaultTypography,
        LocalSoforgeMotion provides motion
    ) {
        MaterialTheme(colorScheme = scheme, content = content)
    }
}

/** `SoforgeTheme.colors.toneOf(tone)` / `.motion.screenEnter` —— 组件唯一的 token 入口。 */
object SoforgeTheme {
    val colors: SoforgeColors
        @Composable @ReadOnlyComposable get() = LocalSoforgeColors.current
    val shapes: SoforgeShapes
        @Composable @ReadOnlyComposable get() = LocalSoforgeShapes.current
    val typography: SoforgeTypography
        @Composable @ReadOnlyComposable get() = LocalSoforgeTypography.current
    val motion: SoforgeMotion
        @Composable @ReadOnlyComposable get() = LocalSoforgeMotion.current
}
