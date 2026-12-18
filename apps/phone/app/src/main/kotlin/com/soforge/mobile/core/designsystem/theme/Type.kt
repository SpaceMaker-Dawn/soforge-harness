package com.soforge.mobile.core.designsystem.theme

import androidx.compose.runtime.Immutable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/**
 * 字阶（§3.4 / §3.6）。原型 CSS 有 20 余种 `font-size` 字面（7.5px–45px，含大量半点值），
 * 同样**没有命名尺度**，因此按角色落一组，角色名取自 CSS 类名，便于逐条对账。
 *
 * 三条口径：
 * · **px→sp 按 1:1**（原型视口 390×844，Android 侧按 dp/sp 同数值近似）；字体缺失时字宽会漂（§3.4 已知缺口），
 *   验收按真机折行复核，不与设计稿逐像素对齐（Q-09）。
 * · 等宽角色（`mono*` / `tierPill` / `kicker` / `sheetSub`）**必须**用 [FontFamily.Monospace]——
 *   列对齐是语义需求（§3.4 第 5 行），不得退化为比例字体。
 * · 不打包字体（Q-07 拍板）：家族名集中在本文件顶部两枚常量，日后替换只改这里。
 *   原型声明 3 枚家族，但 `--font-cn` 全仓无 `var()` 引用（§8 D-13）→ **不移植**，故只剩两枚。
 */
internal val KairoSans = FontFamily.Default
internal val KairoMono = FontFamily.Monospace

@Immutable
class SoforgeTypography(
    /** `.topbar-title h1` 14.5px / 600 / -0.01em。 */
    val topbarTitle: TextStyle = TextStyle(fontSize = 14.5.sp, lineHeight = 19.sp, fontWeight = FontWeight.W600, letterSpacing = (-0.01).em),
    /** `.topbar-title p` 9.5px mono / text-3。 */
    val topbarSub: TextStyle = TextStyle(fontSize = 9.5.sp, fontFamily = KairoMono),
    /** `.sheet-title` 16px / 700 / -0.015em。 */
    val sheetTitle: TextStyle = TextStyle(fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.015).em),
    /** `.agent-card h3` 13.5px / 700 / -0.01em（卡内主标题）。 */
    val cardTitle: TextStyle = TextStyle(fontSize = 13.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.01).em),
    /** `.empty-state h3` 14px / 600。 */
    val emptyTitle: TextStyle = TextStyle(fontSize = 14.sp, fontWeight = FontWeight.W600),
    /** `.quick-card h4` / `.task-card-title` 12.5–13.5px / 600。 */
    val cardStrong: TextStyle = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.W600),
    /** `.goal-card textarea` 13px / 1.65（正文输入与正文同档）。 */
    val body: TextStyle = TextStyle(fontSize = 13.sp, lineHeight = 21.sp),
    /** `.btn` 13px / 600。 */
    val button: TextStyle = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.W600, letterSpacing = 0.em),
    /** `.sheet-footer-row .btn` 12.5px / 600。 */
    val buttonSmall: TextStyle = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.W600),
    /** `.task-card-obj` 11px / 1.5（次级说明）。 */
    val body2: TextStyle = TextStyle(fontSize = 11.sp, lineHeight = 16.sp),
    /** `.empty-state p` 11.5px / 1.6。 */
    val emptyBody: TextStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 18.sp),
    /** `.tool-chip` 11px / 500。 */
    val chip: TextStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.W500),
    /** `.mini-seg button` 10.5px / 500。 */
    val segmented: TextStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500),
    /** `.status-pill` 10.5px / 600 / 0.01em。 */
    val pill: TextStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W600, letterSpacing = 0.01.em),
    /** `.toast` 11.5px / 600 / line-height 1.45（styles-pages.css:9-14；行高 16.7 → 取 17）。 */
    val toast: TextStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 17.sp, fontWeight = FontWeight.W600),
    /** `.tab-item` 10px / 500 / 0.01em。 */
    val tabLabel: TextStyle = TextStyle(fontSize = 10.sp, fontWeight = FontWeight.W500, letterSpacing = 0.01.em),
    /** `.tab-fab-label` 9.5px / 600。 */
    val fabLabel: TextStyle = TextStyle(fontSize = 9.5.sp, fontWeight = FontWeight.W600, lineHeight = 12.sp),
    /** `.agent-card p` 10px / 1.45（卡内弱说明）。 */
    val cardMeta: TextStyle = TextStyle(fontSize = 10.sp, lineHeight = 15.sp),
    /** `.task-card-meta` 9px mono / text-3（点分隔元信息行）。 */
    val metaRow: TextStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono),
    /** `.run-hero-kicker` 9px mono / 500 / 0.08em / uppercase（KICKER 串属数据内容，大小写不转换）。 */
    val kicker: TextStyle = TextStyle(fontSize = 9.sp, fontWeight = FontWeight.W500, fontFamily = KairoMono, letterSpacing = 0.08.em),
    /** `.tier-pill` 8.5px mono。 */
    val tierPill: TextStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono),
    /** 代码块 / 参数 JSON / diff：12px mono / 1.7（行高来自 `.code-row` 的实测密度）。 */
    val code: TextStyle = TextStyle(fontSize = 12.sp, lineHeight = 20.sp, fontFamily = KairoMono),
    /** `.section-title` 14.5px / 20 / 700 / -0.015em（`.section-head` 内的 h2）。 */
    val sectionTitle: TextStyle = TextStyle(fontSize = 14.5.sp, lineHeight = 20.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.015).em),
    /** `.eyebrow` 9.5px mono / 500 / 0.1em（CSS 侧 text-transform: uppercase，数据串已是大写，见 [kicker] 注）。 */
    val eyebrow: TextStyle = TextStyle(fontSize = 9.5.sp, fontWeight = FontWeight.W500, fontFamily = KairoMono, letterSpacing = 0.1.em),
    /** `.section-count` 9.5px mono / 600（计数胶囊内）。 */
    val sectionCount: TextStyle = TextStyle(fontSize = 9.5.sp, fontWeight = FontWeight.W600, fontFamily = KairoMono),
    /** `.link-btn` 11.5px / 500（分区右侧「全部 N 位」弱链）。 */
    val linkBtn: TextStyle = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.W500),
    /** `.brand-name` 21px / 700 / -0.04em。 */
    val brandName: TextStyle = TextStyle(fontSize = 21.sp, lineHeight = 21.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.04).em),
    /** `.greeting h1` 28px / 34 / 700 / -0.035em。 */
    val greetingTitle: TextStyle = TextStyle(fontSize = 28.sp, lineHeight = 34.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.035).em),
    /** `.greeting p` 12.5px / 1.55。 */
    val greetingSub: TextStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 19.sp),
    /** `.stat-val` 21px / 24 / 700 / -0.03em + `tabular-nums`（数字等宽是版式语义，不是装饰）。 */
    val statValue: TextStyle = TextStyle(fontSize = 21.sp, lineHeight = 24.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.03).em, fontFeatureSettings = "tnum"),
    /** `.stat-val small` 10px / 500（数字后缀，如「/ 60」）。 */
    val statSuffix: TextStyle = TextStyle(fontSize = 10.sp, fontWeight = FontWeight.W500),
    /** `.stat-label` 10.5px / text-2。 */
    val statLabel: TextStyle = TextStyle(fontSize = 10.5.sp),
    /** `.avatar-btn` 13px / 700（首字母头像的内容）。 */
    val avatar: TextStyle = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.W700),
    /** `.badge-count` 9px mono / 700 / line-height 1（未读气泡）。 */
    val badgeCount: TextStyle = TextStyle(fontSize = 9.sp, lineHeight = 9.sp, fontWeight = FontWeight.W700, fontFamily = KairoMono),
    /** `.setting-line-title` 12.5px / 500（注意与 [cardStrong] 同为 12.5 但字重不同）。 */
    val settingTitle: TextStyle = TextStyle(fontSize = 12.5.sp, fontWeight = FontWeight.W500),
    /** `.setting-line-sub` 10.5px / 1.45 / text-3。 */
    val settingSub: TextStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 15.sp),
    /** `.sheet-kicker` 8.5px mono / 500 / 0.08em / uppercase / text-3。 */
    val sheetKicker: TextStyle = TextStyle(fontSize = 8.5.sp, fontWeight = FontWeight.W500, fontFamily = KairoMono, letterSpacing = 0.08.em),
    /** `.sheet-lead` 12.5px / 1.68 / text-2（styles-pages.css:85）。 */
    val sheetLead: TextStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 21.sp),
    /** `.sheet-label` 9px mono / 500 / 0.09em / uppercase / text-3（styles-pages.css:87-91）。 */
    val sheetLabel: TextStyle = TextStyle(fontSize = 9.sp, fontWeight = FontWeight.W500, fontFamily = KairoMono, letterSpacing = 0.09.em),
    /** `.page-heading h1` 27px / 33 / 700 / -0.035em（任务 / 预设库 / 产物 / 设置四页的大标题）。 */
    val pageHeading: TextStyle = TextStyle(fontSize = 27.sp, lineHeight = 33.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.035).em),
    /** `.workspace-btn` 10.5px / 500（greeting 行的工作区切换按钮文本）。 */
    val workspaceBtn: TextStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500),
    /** `.page-heading p` 12px / 1.55（styles-home.css:189；字色 `--text-2` 由调用方给）。 */
    val pageHeadingSub: TextStyle = TextStyle(fontSize = 12.sp, lineHeight = 19.sp)
)

internal val SoforgeDefaultTypography = SoforgeTypography()
