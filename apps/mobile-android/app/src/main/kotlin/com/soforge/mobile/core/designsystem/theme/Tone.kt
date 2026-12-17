package com.soforge.mobile.core.designsystem.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import com.soforge.mobile.core.model.Tone

/**
 * 色族（tone）→ 三件套的映射（§3.2 末注 / §4.2 `Tone`）。
 *
 * 原型侧 `.agent-badge[data-tone]`（styles.css）/ `.status-pill[data-tone]`（同文件）/
 * `.sheet-icon[data-tone]`（styles-pages.css）/ `.tier-pill[data-tone]`（styles-home.css）
 * **四组规则同形制**：`background = var(--X-soft)`、`border-color = var(--X-line)`，
 * 而 `color` 有一条**分岔**：`lime` 取 `var(--accent-text)`，其余色族取族色本身。
 * 亮色下 `--accent-text` = `#405900` 明显深于 `--lime`（§3.2 该行已标），
 * 所以「lime 档直接用 `lime` 当前景色」是错的——本文件是唯一映射点（§8 D-12）。
 *
 * 另外两档只出现在 status-pill：
 * · `done` 取 **green 族**三件套（`.status-pill[data-tone="done"]` 实测如此）。
 * · `neutral` 不是色族：`text-2 / surface-2 / border`。
 */
@Immutable
data class ToneSpec(
    val text: Color,
    val container: Color,
    val line: Color
)

fun SoforgeColors.toneOf(tone: Tone): ToneSpec = when (tone) {
    Tone.Lime -> ToneSpec(accentText, limeSoft, limeLine)
    Tone.Sky -> ToneSpec(sky, skySoft, skyLine)
    Tone.Violet -> ToneSpec(violet, violetSoft, violetLine)
    Tone.Coral -> ToneSpec(coral, coralSoft, coralLine)
    Tone.Amber -> ToneSpec(amber, amberSoft, amberLine)
    Tone.Green -> ToneSpec(green, greenSoft, greenLine)
    Tone.Done -> ToneSpec(green, greenSoft, greenLine)
    Tone.Neutral -> ToneSpec(text2, surface2, border)
}

/** 纯「族色」用途（图标着色、进度条、状态点），不做 lime 的分岔。 */
fun SoforgeColors.toneMain(tone: Tone): Color = when (tone) {
    Tone.Lime -> lime
    Tone.Sky -> sky
    Tone.Violet -> violet
    Tone.Coral -> coral
    Tone.Amber -> amber
    Tone.Green, Tone.Done -> green
    Tone.Neutral -> text3
}

/** `.stat-dot.lime` 用 `--accent-text` 而非 `--lime`（styles-home.css），单独留一个入口。 */
val SoforgeColors.statDotLime: Color get() = accentText
