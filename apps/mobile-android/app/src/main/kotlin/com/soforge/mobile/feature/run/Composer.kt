package com.soforge.mobile.feature.run

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus

/**
 * 运行页底部动作区（蓝本 `design/mobile/js/screens.js:785-795`，样式
 * `design/mobile/styles-run.css:277-322`）。两枚部件都在本文件：
 * [PausedBanner] 对应 `.paused-banner`（在 `.scroll-root` **之后**、`.composer-dock` 之前），
 * [ComposerDock] 对应 `.composer-dock`——两枚一起进
 * [com.soforge.mobile.core.designsystem.component.AppScaffold] 的 `footer` 槽（A 组该槽的注释
 * 就写着「对应运行页的 `.composer-dock`」）。
 *
 * · `backdrop-filter: blur(18px) saturate(1.3)`（:280）不移植（§7 RISK-07）：`--nav-bg` 自带透明度。
 * · `.quick-replies` 的 `margin: 0 -2px` 出血（:282）在 Compose 需负 padding，2dp 量级不值得 →
 *   只保 `padding: 0 2px` 的等效内距（回报偏差 13 同族的取整差）。
 * · 发送侧的**空串 / 暂停**两条：js 仍可点，靠 Toast 提示（`flows2.js:380-381`）。骨架不发 Toast——
 *   Toast 文案属 `res/values/strings.xml`（A 组所有，本批不得改），故把「不可用」落到控件本身：
 *   `enabled = false` + 置灰（回报偏差 1）。
 */

/** `.composer-dock` 的 r14 / r11（:292 / :310）与 `.quick-reply` 的 r999（:285）。 */
private val DockBtnShape = RoundedCornerShape(14.dp)
private val FormShape = RoundedCornerShape(14.dp)
private val SendShape = RoundedCornerShape(11.dp)
private val QuickShape = RoundedCornerShape(999.dp)
private val BannerActionShape = RoundedCornerShape(8.dp)

/** `.composer-form input`：12px / text（:304-308）。 */
private val ComposerInputStyle = TextStyle(fontSize = 12.sp)

/** `.quick-reply`：10.5 / W500 / nowrap（:284-287）。 */
private val QuickReplyStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500)

/** `.paused-banner`：11px / text-2（:316-318）；其内按钮 11 / W600 accent-text（:322）。 */
private val BannerStyle = TextStyle(fontSize = 11.sp)
private val BannerActionStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.W600)

/**
 * `.composer-dock`（:278-295）：快捷回复 + 「主按钮 / 输入框 / 发送」一行。
 * [run] 只读其 `status` 与 `quickReplies`（占位串与主按钮分流都走 [composerPlaceholder] /
 * [composerMainOf]，与 js `buildRun` 的三目链逐字对应）。
 */
@Composable
internal fun ComposerDock(
    run: Run,
    draft: String,
    onDraftChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onMain: () -> Unit,
    onQuickReply: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border
    val paused = run.status == RunStatus.Paused
    val quickReplies = if (paused) emptyList() else run.quickReplies

    Column(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(color = colors.navBg)
                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
            }
            .navigationBarsPadding()
            .padding(start = 12.dp, top = 9.dp, end = 12.dp, bottom = 14.dp)
    ) {
        if (quickReplies.isNotEmpty()) {
            QuickReplies(replies = quickReplies, onPick = onQuickReply)
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ComposerMainButton(run = run, onClick = onMain)
            ComposerForm(
                draft = draft,
                paused = paused,
                placeholder = composerPlaceholder(run.status),
                onDraftChange = onDraftChange,
                onSubmit = onSubmit,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

/**
 * `.composer-btn`（:291-298）：44×44 r14，暂停档换成 lime 实底（`is-play`），图标 18dp。
 * 主按钮语义（`flows2.js:446-455`）由屏侧决定：running / waiting_approval → 开 `pause` Sheet，
 * paused → `resumeRun`，终态 → 首个产物的 Sheet 或跳产物 tab。
 */
@Composable
private fun ComposerMainButton(run: Run, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val spec = composerMainOf(run.status)
    val play = spec.play
    val press = rememberPress(pressedScale = 0.94f)
    val background = if (play) colors.lime else colors.surface2
    // `.composer-btn.is-play { border-color: transparent }`（:298）：边框仍在盒内，只换透色
    val line = if (play) Color.Transparent else colors.borderStrong
    val tint = if (play) colors.limeInk else colors.text

    Box(
        modifier = modifier
            .then(press.modifier)
            .size(44.dp)
            .background(background, DockBtnShape)
            .border(1.dp, line, DockBtnShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(name = spec.icon, size = 18.dp, tint = tint)
    }
}

/** `.quick-replies`（:282-289）：横向滚动的胶囊行，高 29、图标 12dp text-3。 */
@Composable
private fun QuickReplies(replies: List<String>, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(start = 2.dp, end = 2.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        replies.forEach { text ->
            QuickReplyChip(text = text, onClick = { onPick(text) })
        }
    }
}

/** 单枚 `.quick-reply`（js `quick-reply` → `F.sendFollowup(id, data-text)`，app.js:60）。 */
@Composable
private fun QuickReplyChip(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)
    val background = if (press.pressed) colors.surface3 else colors.surface
    val foreground = if (press.pressed) colors.text else colors.text2

    Row(
        modifier = modifier
            .then(press.modifier)
            .height(29.dp)
            .clip(QuickShape)
            .background(background, QuickShape)
            .border(1.dp, colors.border, QuickShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SoforgeIcon(name = RunCopy.QUICK_REPLY_ICON, size = 12.dp, tint = colors.text3)
        Text(text = text, color = foreground, style = QuickReplyStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * `.composer-form`（:299-308）：44dp 高、r14、`0 4px 0 13px` 内距；
 * `:focus-within` 把描边换 `--lime-line`（:303）→ 用 [onFocusEvent] 的焦点布尔落地（只有输入框可聚焦，
 * 故等价）。[placeholder] 由屏侧按 [composerPlaceholder] 取值；暂停态输入禁用
 * （js `input${paused ? ' disabled' : ''}`，:791 → [BasicTextField] 的 `enabled`）。
 */
@Composable
private fun ComposerForm(
    draft: String,
    paused: Boolean,
    placeholder: String,
    onDraftChange: (String) -> Unit,
    onSubmit: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    var focused by remember { mutableStateOf(false) }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(44.dp)
            .clip(FormShape)
            .background(colors.surface, FormShape)
            .border(1.dp, if (focused) colors.limeLine else colors.borderStrong, FormShape)
            .padding(start = 13.dp, end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        BasicTextField(
            value = draft,
            onValueChange = onDraftChange,
            modifier = Modifier
                .weight(1f)
                .onFocusEvent { focused = it.isFocused },
            enabled = !paused,
            textStyle = ComposerInputStyle.copy(color = if (paused) colors.text3 else colors.text),
            cursorBrush = SolidColor(colors.lime),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { onSubmit() }),
            decorationBox = { inner ->
                if (draft.isEmpty()) {
                    Text(
                        text = placeholder,
                        color = colors.text3,
                        style = ComposerInputStyle,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                inner()
            }
        )
        // js 的 `.send-btn.is-ready` 只看 `draft.trim()`（:792）；暂停态整条输入链禁用（见文件头偏差 1）
        SendButton(ready = draft.isNotBlank(), paused = paused, onClick = onSubmit)
    }
}

/** `.send-btn`（:309-315）：34×34 r11，空串禁用（同 [isReady] 的 `draft.trim()` 判据），有内容换 lime。 */
@Composable
private fun SendButton(ready: Boolean, paused: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 0.92f)
    val enabled = ready && !paused
    val background = if (enabled) colors.lime else colors.surface3
    val tint = if (enabled) colors.limeInk else colors.text3

    Box(
        modifier = modifier
            .then(press.modifier)
            .size(34.dp)
            .clip(SendShape)
            .background(background, SendShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(name = RunCopy.COMPOSER_SEND_ICON, size = 17.dp, tint = tint)
    }
}

/**
 * `.paused-banner`（:316-322）：surface-2 底 + border-strong 顶边、15dp sky 图标、
 * 尾部「恢复运行」走 `composer-main`（js `:785` 的 `data-action="composer-main"`）。
 */
@Composable
internal fun PausedBanner(onResume: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val hairline = colors.borderStrong
    val press = rememberPress(pressedScale = 1f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
            }
            .background(colors.surface2)
            .padding(horizontal = 18.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SoforgeIcon(name = RunCopy.PAUSED_ICON, size = 15.dp, tint = colors.sky)
        Text(
            text = RunCopy.PAUSED_BODY,
            modifier = Modifier.weight(1f),
            color = colors.text2,
            style = BannerStyle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = RunCopy.PAUSED_ACTION,
            modifier = Modifier
                .then(press.modifier)
                .clip(BannerActionShape)
                .clickable(
                    interactionSource = press.interactionSource,
                    indication = null,
                    onClick = onResume
                )
                .padding(horizontal = 2.dp, vertical = 5.dp),
            color = colors.accentText,
            style = BannerActionStyle,
            maxLines = 1
        )
    }
}
