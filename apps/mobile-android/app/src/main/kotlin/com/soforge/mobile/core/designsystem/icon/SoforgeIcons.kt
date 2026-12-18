package com.soforge.mobile.core.designsystem.icon

import androidx.annotation.DrawableRes
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.size
import com.soforge.mobile.R

/**
 * 图标注册表（§3.5 / RISK-11）。
 *
 * · 原型 sprite `index.html:17` 起实测 **68 枚** `<symbol id="ic-*">`，已逐枚转成 `res/drawable/ic_*.xml`
 *   （`-` → `_`，因为 Android 资源名不接受连字符）。转换与取色口径见每个 xml 的头注。
 * · **键一律用原型线名（带连字符）**，如 `"check-circle"`：种子数据里的 `icon: 'check-circle'`、
 *   映射表里的 `'image'` 等都是这个形制，不要在本文件里再造一套驼峰名。
 * · 原型侧 5 枚在 JS 里**找不到任何 `'name'` 字面引用**：`arrow-right` `lock` `mail` `radar` `trash`
 *   （§3.5：其中 `lock` 的 29 处命中全是 `clock` 的子串）。它们仍保留常量与 drawable，
 *   以免 B/C 棒接某个动作面时缺图；这里显式登记，避免被当成"遗漏"复查。
 * · 另有 **2 枚 App 侧自造**（`monitor` / `smartphone`，2026-12-18 顶栏端切换改图标那批）：原型 sprite
 *   里没有显示器 / 智能手机语义件（已普查 `index.html` 的 68 个 `id`，无 monitor / phone / desktop 命中），
 *   故手绘 vector 但形制逐字对齐现有件（24dp / viewport 24 / 描边 1.8 / round cap）。⇒ 上面「68 枚」
 *   与 §3.5 的对账口径**只覆盖原型件**，本注册表实际 70 枚。
 * · 另有 7 枚只以间接形制出现（`item('home',…)`、`ic(light ? 'moon' : 'sun')`、
 *   [NOTIF_ICON] / [TOOL_ICONS] 映射表），静态扫描会漏，故把映射表本身落成常量（见下）。
 * · 这些 vector 是**单色黑**烘焙的，`currentColor` 语义由 [SoforgeIcon] 的默认 tint
 *   （`LocalContentColor`）复现——调用方不写 tint 时应当跟随父级文字色，与 CSS 一致。
 */
object SoforgeIcons {

    /** 兜底图标：`stepIcon()` 在 `TOOL_ICONS` 未命中时取 `terminal`（js/screens.js:646）。 */
    const val FALLBACK: String = "terminal"

    /**
     * 原型 `ic(name)` 的取不到图时不渲染任何东西，这里同样返回 0 并由调用方跳过。
     *
     * 值型别写 `Int` 而不是 `@DrawableRes Int`：`androidx.annotation.DrawableRes` 的 target 不含
     * type usage（编译器报 `This annotation is not applicable to target 'type usage'`），注解只能落到
     * 真正返回资源 id 的 [resId] 上。
     */
    val byName: Map<String, Int> = mapOf(
        "mark" to R.drawable.ic_mark,
        "home" to R.drawable.ic_home,
        "tasks" to R.drawable.ic_tasks,
        "plus" to R.drawable.ic_plus,
        "box" to R.drawable.ic_box,
        "user" to R.drawable.ic_user,
        "bell" to R.drawable.ic_bell,
        "chevron-right" to R.drawable.ic_chevron_right,
        "chevron-left" to R.drawable.ic_chevron_left,
        "chevron-down" to R.drawable.ic_chevron_down,
        "x" to R.drawable.ic_x,
        "arrow-up" to R.drawable.ic_arrow_up,
        "arrow-right" to R.drawable.ic_arrow_right,
        "check" to R.drawable.ic_check,
        "check-circle" to R.drawable.ic_check_circle,
        "clock" to R.drawable.ic_clock,
        "shield" to R.drawable.ic_shield,
        "terminal" to R.drawable.ic_terminal,
        "search" to R.drawable.ic_search,
        "file" to R.drawable.ic_file,
        "code" to R.drawable.ic_code,
        "data" to R.drawable.ic_data,
        "download" to R.drawable.ic_download,
        "copy" to R.drawable.ic_copy,
        "pause" to R.drawable.ic_pause,
        "play" to R.drawable.ic_play,
        "stop" to R.drawable.ic_stop,
        "sparkles" to R.drawable.ic_sparkles,
        "more" to R.drawable.ic_more,
        "refresh" to R.drawable.ic_refresh,
        "sun" to R.drawable.ic_sun,
        "moon" to R.drawable.ic_moon,
        "lock" to R.drawable.ic_lock,
        "globe" to R.drawable.ic_globe,
        "branch" to R.drawable.ic_branch,
        "server" to R.drawable.ic_server,
        "mail" to R.drawable.ic_mail,
        "bolt" to R.drawable.ic_bolt,
        "radar" to R.drawable.ic_radar,
        "folder" to R.drawable.ic_folder,
        "info" to R.drawable.ic_info,
        "trash" to R.drawable.ic_trash,
        "external" to R.drawable.ic_external,
        "edit" to R.drawable.ic_edit,
        "alert" to R.drawable.ic_alert,
        "pulse" to R.drawable.ic_pulse,
        "inbox" to R.drawable.ic_inbox,
        "sliders" to R.drawable.ic_sliders,
        "briefcase" to R.drawable.ic_briefcase,
        "send" to R.drawable.ic_send,
        "image" to R.drawable.ic_image,
        "book" to R.drawable.ic_book,
        "clapper" to R.drawable.ic_clapper,
        "brush" to R.drawable.ic_brush,
        "chart" to R.drawable.ic_chart,
        "megaphone" to R.drawable.ic_megaphone,
        "scissors" to R.drawable.ic_scissors,
        "cup" to R.drawable.ic_cup,
        "sofa" to R.drawable.ic_sofa,
        "cart" to R.drawable.ic_cart,
        "blade" to R.drawable.ic_blade,
        "car" to R.drawable.ic_car,
        "claw" to R.drawable.ic_claw,
        "camera" to R.drawable.ic_camera,
        "grid" to R.drawable.ic_grid,
        "braces" to R.drawable.ic_braces,
        "flask" to R.drawable.ic_flask,
        "medal" to R.drawable.ic_medal,
        // ↓ 两枚是 App 侧自造（顶栏端切换），不在上面那 68 枚原型件里，见头注的对账口径
        "monitor" to R.drawable.ic_monitor,
        "smartphone" to R.drawable.ic_smartphone
    )

    /** 未被原型任何 `'name'` 字面引用的 5 枚（§3.5 第二轮形制无关普查的结论）。 */
    val unreferencedInPrototype: Set<String> = setOf("arrow-right", "lock", "mail", "radar", "trash")

    /** `js/screens.js:552` 逐字：`{ approval:'shield', done:'check-circle', live:'pulse', system:'server' }`，未命中回落 `bell`。 */
    val NOTIF_ICON: Map<String, String> = mapOf(
        "approval" to "shield",
        "done" to "check-circle",
        "live" to "pulse",
        "system" to "server"
    )

    /** `js/screens.js:642` 逐字（键是工具名的首词小写），未命中回落 `terminal`。 */
    val TOOL_ICONS: Map<String, String> = mapOf(
        "comfy" to "image",
        "write" to "file",
        "model" to "sparkles",
        "read" to "search",
        "publish" to "external",
        "export" to "download"
    )

    /** `js/screens.js:23-27` 的四个 tab（FAB 用 `plus`，中间槽位不是 tab）。 */
    val TAB_ICONS: Map<String, String> = mapOf(
        "home" to "home",
        "tasks" to "tasks",
        "artifacts" to "box",
        "settings" to "sliders"
    )

    /** `js/screens.js:31` `typeIcon()`：image→image / data→data / 其余→file。 */
    fun typeIcon(type: String?): String = when (type) {
        "image" -> "image"
        "data" -> "data"
        else -> "file"
    }

    /** `js/screens.js:643-647` `stepIcon()`：显式 icon 优先，否则按工具首词查表。 */
    fun stepIcon(explicit: String?, tool: String?): String {
        if (!explicit.isNullOrEmpty() && byName.containsKey(explicit)) return explicit
        val key = (tool ?: "").trim().split(" ").firstOrNull()?.lowercase().orEmpty()
        return TOOL_ICONS[key] ?: FALLBACK
    }

    /** 取 drawable id；未知名返回 null（原型侧同样是"不渲染"，不是崩）。 */
    @DrawableRes
    fun resId(name: String?): Int? = name?.let { byName[it] }
}

/**
 * 等价于原型的 `<svg class="ic"><use href="#ic-x"/></svg>`。
 *
 * · 尺寸走 CSS 里的实测档：`.ic` 默认 20、`.btn .ic` 16、`.icon-btn .ic` 19、
 *   `.agent-badge .ic` 20、`.status-pill .ic` 12、`.link-btn .ic` 13、`.tab-item .ic` 21、
 *   `.tab-fab .ic` 24（`styles.css` / `styles-pages.css`）。调用方显式传，别指望默认。
 * · `contentDescription` 默认 null：原型图标一律 `aria-hidden="true"`（如 `badge()`），
 *   纯装饰；有语义的（返回、清空搜索）由调用方给 `R.string` 文案。
 */
@Composable
fun SoforgeIcon(
    name: String?,
    modifier: Modifier = Modifier,
    size: Dp = 20.dp,
    tint: Color = LocalContentColor.current,
    contentDescription: String? = null
) {
    val id = SoforgeIcons.resId(name) ?: return
    Image(
        painter = painterResource(id),
        contentDescription = contentDescription,
        colorFilter = ColorFilter.tint(tint),
        contentScale = ContentScale.Fit,
        modifier = modifier.size(size)
    )
}
