package com.soforge.mobile.core.designsystem.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.dp

/**
 * 圆角尺度（§3.6）。原型 CSS 实测 radius 有 20 余种字面值，**不存在一套命名尺度**——
 * 因此这里按「组件用途」逐一落值，而不是自造 `small/medium/large` 三级再去凑数。
 *
 * 取值来源（现读 CSS，非规格行号）：
 * · 卡片族 `.agent-card / .goal-card / .quick-card / .task-card / .settings-card` = 17px；`.file-card` = 18px。
 * · `.btn` = 14px，`.sheet-footer .btn-block` = 14px。
 * · `.icon-btn` = `.agent-badge` = 13px；`.agent-card .agent-badge` = 11px。
 * · `.tool-chip` = 10px；`.mini-seg` = 11px（容器）/ 8px（内按钮）。
 * · `.status-pill` = `.tier-pill` = `.switch` = 999px（胶囊）。
 * · `.empty-state` = 20px，`.empty-icon` = 16px，`.tab-fab` = 17px。
 * · `.sheet` = `28px 28px 0 0`（只有顶部两角）。
 */
@Immutable
class SoforgeShapes(
    val card: Shape = RoundedCornerShape(17.dp),
    val fileCard: Shape = RoundedCornerShape(18.dp),
    val button: Shape = RoundedCornerShape(14.dp),
    val iconButton: Shape = RoundedCornerShape(13.dp),
    /** `.agent-badge` = 13px（styles.css:409）。 */
    val badge: Shape = RoundedCornerShape(13.dp),
    /** `.agent-badge.sm` = 10px（styles.css:412）。与 [chip] 同值但语义不同，故独立命名。 */
    val badgeSm: Shape = RoundedCornerShape(10.dp),
    /** `.agent-badge.md` = 12px（styles.css:414）。 */
    val badgeMd: Shape = RoundedCornerShape(12.dp),
    /** `.agent-badge.lg` = 15px（styles.css:415）。 */
    val badgeLg: Shape = RoundedCornerShape(15.dp),
    /** `.agent-card .agent-badge` = 11px（styles-create.css:29）。 */
    val badgeCard: Shape = RoundedCornerShape(11.dp),
    val chip: Shape = RoundedCornerShape(10.dp),
    val segmented: Shape = RoundedCornerShape(11.dp),
    val segmentedItem: Shape = RoundedCornerShape(8.dp),
    val pill: Shape = RoundedCornerShape(percent = 50),
    val fab: Shape = RoundedCornerShape(17.dp),
    val emptyIcon: Shape = RoundedCornerShape(16.dp),
    val emptyState: Shape = RoundedCornerShape(20.dp),
    /** `.stat-strip` / `.file-card` = 18px（styles-home.css:45 / :289）。 */
    val strip: Shape = RoundedCornerShape(18.dp),
    /** `.sheet-icon` = 12px、`.file-thumb` = 12px（styles-pages.css:38 / styles-home.css:295）。 */
    val sheetIcon: Shape = RoundedCornerShape(12.dp),
    /** `.file-thumb` 内缩略区。 */
    val thumb: Shape = RoundedCornerShape(12.dp),
    /** `.avatar-btn` = 14px（styles-home.css:26）。 */
    val avatar: Shape = RoundedCornerShape(14.dp),
    /** `.sheet-close` = 11px（styles-pages.css:61）。 */
    val sheetClose: Shape = RoundedCornerShape(11.dp),
    /** `.link-btn` = 8px（styles.css:367）。 */
    val link: Shape = RoundedCornerShape(8.dp),
    /** `.toast` = 13px（styles-pages.css:11）。 */
    val toast: Shape = RoundedCornerShape(13.dp),
    /** `.tab-item` = 12px（styles.css:458）。与 [sheetIcon] 同值但语义不同。 */
    val tabItem: Shape = RoundedCornerShape(12.dp),
    /** `.brand-mark` = `.workspace-btn` = 10px（styles-home.css:10 / :18）。 */
    val brandMark: Shape = RoundedCornerShape(10.dp),
    /** Sheet 只有顶部圆角（CSS `28px 28px 0 0`）。 */
    val sheet: Shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp, bottomStart = 0.dp, bottomEnd = 0.dp)
)

internal val SoforgeDefaultShapes = SoforgeShapes()
