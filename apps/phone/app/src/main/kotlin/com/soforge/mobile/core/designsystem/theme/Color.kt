package com.soforge.mobile.core.designsystem.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color

/**
 * Kairo 配色 token（§3.2 全量表，逐行落字面）。
 *
 * · 实测每主题声明 56 枚变量：53 枚颜色 + 3 枚非色（阴影 / 噪点，见 §3.3 与本文件末注）。
 * · 换算按 §3.1 口径复算：`rgba(r,g,b,a)` → `alphaByte = round(a × 255)` → `0xAARRGGBB`；
 *   生成脚本对**每一枚**做了「CSS 字面 → ARGB」重算并与表列比对（差异 0 才落本文件）。
 * · ⚠ 每枚 token 取各自字面，**不得**用 `copy(alpha = …)` 从族色派生：
 *   `*-soft` / `*-line` 常不是同族主色的 alpha 变形（§3.1 末行给了 4 个实测反例）。
 * · 最后 6 组 `Stage*` 属原型右侧展示 rail，**手机产品面不移植**（§3.2 末注）；
 *   落在这里只为让「53 枚 ×2」计数可复算，[SoforgeColors] 不引用它们。
 */

/** `--bg` — 页面底 / `background` */
internal val KairoBg = Color(0xFF080B09L)
internal val KairoBgLight = Color(0xFFF1F3EAL)

/** `--bg-deep` — 外层更深底、滚动渐变终点 */
internal val KairoBgDeep = Color(0xFF050806L)
internal val KairoBgDeepLight = Color(0xFFE9ECE1L)

/** `--surface` — 卡片面 / `surface` */
internal val KairoSurface = Color(0xFF101612L)
internal val KairoSurfaceLight = Color(0xFFFCFCF7L)

/** `--surface-2` — 次级面、嵌套卡 */
internal val KairoSurface2 = Color(0xFF151D18L)
internal val KairoSurface2Light = Color(0xFFF1F3EAL)

/** `--surface-3` — 三级面、输入框底 */
internal val KairoSurface3 = Color(0xFF1C2721L)
internal val KairoSurface3Light = Color(0xFFE5E9DDL)

/** `--surface-inverse` — 反色面（主按钮底） */
internal val KairoSurfaceInverse = Color(0xFFEEF4E7L)
internal val KairoSurfaceInverseLight = Color(0xFF111812L)

/** `--border` — 描边 1px / `outline` */
internal val KairoBorder = Color(0x16E2F0E5L)
internal val KairoBorderLight = Color(0x160F1C12L)

/** `--border-strong` — 强调描边 / `outlineVariant` 强档 */
internal val KairoBorderStrong = Color(0x2AE2F0E5L)
internal val KairoBorderStrongLight = Color(0x2B0F1C12L)

/** `--text` — 正文 / `onBackground` */
internal val KairoText = Color(0xFFF2F5EFL)
internal val KairoTextLight = Color(0xFF101711L)

/** `--text-2` — 次级文字 / `onSurfaceVariant` */
internal val KairoText2 = Color(0xFFA6B3A9L)
internal val KairoText2Light = Color(0xFF566159L)

/** `--text-3` — 三级说明、时间戳 */
internal val KairoText3 = Color(0xFF708076L)
internal val KairoText3Light = Color(0xFF7C877DL)

/** `--text-inverse` — 主按钮文字 / `onPrimary` */
internal val KairoTextInverse = Color(0xFF0C120DL)
internal val KairoTextInverseLight = Color(0xFFF4F7F0L)

/** `--lime` — 品牌主色 / `primary`、`tone=lime` */
internal val KairoLime = Color(0xFFD4F65BL)
internal val KairoLimeLight = Color(0xFFC3E94AL)

/** `--lime-strong` — 主色 hover / 渐变亮端 */
internal val KairoLimeStrong = Color(0xFFE3FF7CL)
internal val KairoLimeStrongLight = Color(0xFFB4DC36L)

/** `--lime-ink` — 落在 lime 上的墨色 */
internal val KairoLimeInk = Color(0xFF101505L)
internal val KairoLimeInkLight = Color(0xFF111705L)

/** `--lime-soft` — lime 底衬 */
internal val KairoLimeSoft = Color(0x1AD4F65BL)
internal val KairoLimeSoftLight = Color(0x217EA314L)

/** `--lime-line` — lime 描边 */
internal val KairoLimeLine = Color(0x66D4F65BL)
internal val KairoLimeLineLight = Color(0x6B688808L)

/** `--accent-text` — 强调文字（亮色明显更深，不是 `--lime`） */
internal val KairoAccentText = Color(0xFFD4F65BL)
internal val KairoAccentTextLight = Color(0xFF405900L)

/**
 * tab 栏激活态专用绿（本包自造档，原型 CSS 无对应变量）。
 * 暗色沿用 [KairoAccentText]——它本就与 `--lime` 同值 `#D4F65B`，无需新档；
 * 亮色按 2026-12-23 用户裁定走 lime 色相（`#C3E94A` 的 H≈74°）但压暗到 `#627C0E`：
 * 直接用 `--lime` 在实测亮色导航底 `#F9FAF4` 上只有 **1.33:1**，10sp 标签远不过 WCAG AA 的 4.5:1，
 * 压暗后 **4.54:1**。刻意**不复用** [KairoAccentTextLight]，是怕连带翻掉它在 12 个文件里的其余消费点。
 */
internal val KairoTabActiveTextLight = Color(0xFF627C0EL)

/** `--amber` — `tone=amber`：待审批 / 风险 */
internal val KairoAmber = Color(0xFFFFB45EL)
internal val KairoAmberLight = Color(0xFF9D5607L)

/** `--amber-soft` — amber 底衬 */
internal val KairoAmberSoft = Color(0x1CFFB45EL)
internal val KairoAmberSoftLight = Color(0x26DD8F2DL)

/** `--amber-line` — amber 描边 */
internal val KairoAmberLine = Color(0x61FFB45EL)
internal val KairoAmberLineLight = Color(0x5CAC6212L)

/** `--coral` — `tone=coral`：错误 / 危险 / 删除 */
internal val KairoCoral = Color(0xFFFF766AL)
internal val KairoCoralLight = Color(0xFFBB372EL)

/** `--coral-soft` — coral 底衬 */
internal val KairoCoralSoft = Color(0x1CFF766AL)
internal val KairoCoralSoftLight = Color(0x1FD24B3EL)

/** `--coral-line` — coral 描边、目标超限边框 */
internal val KairoCoralLine = Color(0x61FF766AL)
internal val KairoCoralLineLight = Color(0x57BB372EL)

/** `--sky` — `tone=sky`：环境 / 信息 */
internal val KairoSky = Color(0xFF78CDFFL)
internal val KairoSkyLight = Color(0xFF0B6FA5L)

/** `--sky-soft` — sky 底衬 */
internal val KairoSkySoft = Color(0x1C78CDFFL)
internal val KairoSkySoftLight = Color(0x1F1281BFL)

/** `--sky-line` — sky 描边 */
internal val KairoSkyLine = Color(0x5778CDFFL)
internal val KairoSkyLineLight = Color(0x4D0B6FA5L)

/** `--violet` — `tone=violet`：分镜 / 脚本类 */
internal val KairoViolet = Color(0xFFC7B6FFL)
internal val KairoVioletLight = Color(0xFF6C52BDL)

/** `--violet-soft` — violet 底衬 */
internal val KairoVioletSoft = Color(0x1AC7B6FFL)
internal val KairoVioletSoftLight = Color(0x1C6C52BDL)

/** `--violet-line` — violet 描边 */
internal val KairoVioletLine = Color(0x57C7B6FFL)
internal val KairoVioletLineLight = Color(0x4D6C52BDL)

/** `--green` — `tone=green`：完成 / 通过 */
internal val KairoGreen = Color(0xFF7FE0A3L)
internal val KairoGreenLight = Color(0xFF297A4CL)

/** `--green-soft` — green 底衬 */
internal val KairoGreenSoft = Color(0x1C7FE0A3L)
internal val KairoGreenSoftLight = Color(0x1F368E5CL)

/** `--green-line` — green 描边 */
internal val KairoGreenLine = Color(0x527FE0A3L)
internal val KairoGreenLineLight = Color(0x47297A4CL)

/** `--diff-add-bg` — diff 增行底 */
internal val KairoDiffAddBg = Color(0x1A6FE099L)
internal val KairoDiffAddBgLight = Color(0x1C2E8E58L)

/** `--diff-add-text` — diff 增行字 */
internal val KairoDiffAddText = Color(0xFFA9EFC0L)
internal val KairoDiffAddTextLight = Color(0xFF1C6A3DL)

/** `--diff-del-bg` — diff 删行底 */
internal val KairoDiffDelBg = Color(0x1AFF766AL)
internal val KairoDiffDelBgLight = Color(0x17C44438L)

/** `--diff-del-text` — diff 删行字 */
internal val KairoDiffDelText = Color(0xFFFFB1A9L)
internal val KairoDiffDelTextLight = Color(0xFFA33228L)

/** `--code-k` — 代码着色：关键字 */
internal val KairoCodeK = Color(0xFFC7B6FFL)
internal val KairoCodeKLight = Color(0xFF6C52BDL)

/** `--code-fn` — 代码着色：函数 */
internal val KairoCodeFn = Color(0xFF8FD8FFL)
internal val KairoCodeFnLight = Color(0xFF0B6FA5L)

/** `--code-str` — 代码着色：字符串 */
internal val KairoCodeStr = Color(0xFFDDB97BL)
internal val KairoCodeStrLight = Color(0xFF8E5A12L)

/** `--code-num` — 代码着色：数字 */
internal val KairoCodeNum = Color(0xFFFFB45EL)
internal val KairoCodeNumLight = Color(0xFFA25808L)

/** `--nav-bg` — TabBar 底（半透明 + 模糊） */
internal val KairoNavBg = Color(0xE00A0E0BL)
internal val KairoNavBgLight = Color(0xE6FAFBF5L)

/** `--toast-bg` — Toast 底（两主题反色） */
internal val KairoToastBg = Color(0xFFEEF4E8L)
internal val KairoToastBgLight = Color(0xFF121A13L)

/** `--toast-text` — Toast 字 */
internal val KairoToastText = Color(0xFF0D140EL)
internal val KairoToastTextLight = Color(0xFFF5F8F0L)

/** `--backdrop` — Sheet 遮罩 */
internal val KairoBackdrop = Color(0xA3000000L)
internal val KairoBackdropLight = Color(0x700C120DL)

/** `--hero-glow` — Home 顶部光晕 */
internal val KairoHeroGlow = Color(0x21D4F65BL)
internal val KairoHeroGlowLight = Color(0x38A4C434L)

/** `--focus-ring` — 焦点环 */
internal val KairoFocusRing = Color(0xFFD4F65BL)
internal val KairoFocusRingLight = Color(0xFF577400L)

/** `--stage-bg` — 仅桌面展示 rail，手机侧不移植 */
internal val KairoStageBg = Color(0xFF050806L)
internal val KairoStageBgLight = Color(0xFFE7EBE1L)

/** `--stage-text` — 同上 */
internal val KairoStageText = Color(0xFFEDF3E9L)
internal val KairoStageTextLight = Color(0xFF111812L)

/** `--stage-muted` — 同上 */
internal val KairoStageMuted = Color(0xFF8B998EL)
internal val KairoStageMutedLight = Color(0xFF5B675EL)

/** `--stage-line` — 同上 */
internal val KairoStageLine = Color(0x1AEDF3E9L)
internal val KairoStageLineLight = Color(0x1F111812L)

/** `--stage-panel` — 同上 */
internal val KairoStagePanel = Color(0x9E0E140FL)
internal val KairoStagePanelLight = Color(0x9EFFFFFCL)

/** `--stage-accent` — 同上 */
internal val KairoStageAccent = Color(0xFFD4F65BL)
internal val KairoStageAccentLight = Color(0xFF4E6A00L)

/*
 * 非色 token（§3.2 最后 3 行）——Compose 侧无等价物，**故意不落常量**：
 * · --shadow-card / --shadow-sheet：CSS 负 spread，Modifier.shadow() 无 spread 参数 → 用 elevation 近似（§7 RISK-07）。
 * · --grain-opacity：噪点层（暗 0.035 / 亮 0.018）→ 骨架整面不做（§7 RISK-07）。
 * 另 §3.3 的 --font-cn / --dur 两枚在全仓 CSS 内**无 var() 引用**（§8 D-13），同样不移植。
 */

/**
 * 一整套**产品面**颜色组（47 枚，`--stage-*` 6 枚除外）。
 * 由 [Theme.kt] 的 `SoforgeTheme` 按 dark/light 选组并经 CompositionLocal 下发。
 */
@Immutable
class SoforgeColors(
    val bg: Color,
    val bgDeep: Color,
    val surface: Color,
    val surface2: Color,
    val surface3: Color,
    val surfaceInverse: Color,
    val border: Color,
    val borderStrong: Color,
    val text: Color,
    val text2: Color,
    val text3: Color,
    val textInverse: Color,
    val lime: Color,
    val limeStrong: Color,
    val limeInk: Color,
    val limeSoft: Color,
    val limeLine: Color,
    val accentText: Color,
    /** tab 栏激活态绿，见 [KairoTabActiveTextLight]；暗色恰与 `accentText` 同值，亮色更深。 */
    val tabActiveText: Color,
    val amber: Color,
    val amberSoft: Color,
    val amberLine: Color,
    val coral: Color,
    val coralSoft: Color,
    val coralLine: Color,
    val sky: Color,
    val skySoft: Color,
    val skyLine: Color,
    val violet: Color,
    val violetSoft: Color,
    val violetLine: Color,
    val green: Color,
    val greenSoft: Color,
    val greenLine: Color,
    val diffAddBg: Color,
    val diffAddText: Color,
    val diffDelBg: Color,
    val diffDelText: Color,
    val codeK: Color,
    val codeFn: Color,
    val codeStr: Color,
    val codeNum: Color,
    val navBg: Color,
    val toastBg: Color,
    val toastText: Color,
    val backdrop: Color,
    val heroGlow: Color,
    val focusRing: Color,
)

internal val DarkSoforgeColors = SoforgeColors(
    bg = KairoBg,
    bgDeep = KairoBgDeep,
    surface = KairoSurface,
    surface2 = KairoSurface2,
    surface3 = KairoSurface3,
    surfaceInverse = KairoSurfaceInverse,
    border = KairoBorder,
    borderStrong = KairoBorderStrong,
    text = KairoText,
    text2 = KairoText2,
    text3 = KairoText3,
    textInverse = KairoTextInverse,
    lime = KairoLime,
    limeStrong = KairoLimeStrong,
    limeInk = KairoLimeInk,
    limeSoft = KairoLimeSoft,
    limeLine = KairoLimeLine,
    accentText = KairoAccentText,
    tabActiveText = KairoAccentText,
    amber = KairoAmber,
    amberSoft = KairoAmberSoft,
    amberLine = KairoAmberLine,
    coral = KairoCoral,
    coralSoft = KairoCoralSoft,
    coralLine = KairoCoralLine,
    sky = KairoSky,
    skySoft = KairoSkySoft,
    skyLine = KairoSkyLine,
    violet = KairoViolet,
    violetSoft = KairoVioletSoft,
    violetLine = KairoVioletLine,
    green = KairoGreen,
    greenSoft = KairoGreenSoft,
    greenLine = KairoGreenLine,
    diffAddBg = KairoDiffAddBg,
    diffAddText = KairoDiffAddText,
    diffDelBg = KairoDiffDelBg,
    diffDelText = KairoDiffDelText,
    codeK = KairoCodeK,
    codeFn = KairoCodeFn,
    codeStr = KairoCodeStr,
    codeNum = KairoCodeNum,
    navBg = KairoNavBg,
    toastBg = KairoToastBg,
    toastText = KairoToastText,
    backdrop = KairoBackdrop,
    heroGlow = KairoHeroGlow,
    focusRing = KairoFocusRing,
)

internal val LightSoforgeColors = SoforgeColors(
    bg = KairoBgLight,
    bgDeep = KairoBgDeepLight,
    surface = KairoSurfaceLight,
    surface2 = KairoSurface2Light,
    surface3 = KairoSurface3Light,
    surfaceInverse = KairoSurfaceInverseLight,
    border = KairoBorderLight,
    borderStrong = KairoBorderStrongLight,
    text = KairoTextLight,
    text2 = KairoText2Light,
    text3 = KairoText3Light,
    textInverse = KairoTextInverseLight,
    lime = KairoLimeLight,
    limeStrong = KairoLimeStrongLight,
    limeInk = KairoLimeInkLight,
    limeSoft = KairoLimeSoftLight,
    limeLine = KairoLimeLineLight,
    accentText = KairoAccentTextLight,
    tabActiveText = KairoTabActiveTextLight,
    amber = KairoAmberLight,
    amberSoft = KairoAmberSoftLight,
    amberLine = KairoAmberLineLight,
    coral = KairoCoralLight,
    coralSoft = KairoCoralSoftLight,
    coralLine = KairoCoralLineLight,
    sky = KairoSkyLight,
    skySoft = KairoSkySoftLight,
    skyLine = KairoSkyLineLight,
    violet = KairoVioletLight,
    violetSoft = KairoVioletSoftLight,
    violetLine = KairoVioletLineLight,
    green = KairoGreenLight,
    greenSoft = KairoGreenSoftLight,
    greenLine = KairoGreenLineLight,
    diffAddBg = KairoDiffAddBgLight,
    diffAddText = KairoDiffAddTextLight,
    diffDelBg = KairoDiffDelBgLight,
    diffDelText = KairoDiffDelTextLight,
    codeK = KairoCodeKLight,
    codeFn = KairoCodeFnLight,
    codeStr = KairoCodeStrLight,
    codeNum = KairoCodeNumLight,
    navBg = KairoNavBgLight,
    toastBg = KairoToastBgLight,
    toastText = KairoToastTextLight,
    backdrop = KairoBackdropLight,
    heroGlow = KairoHeroGlowLight,
    focusRing = KairoFocusRingLight,
)
