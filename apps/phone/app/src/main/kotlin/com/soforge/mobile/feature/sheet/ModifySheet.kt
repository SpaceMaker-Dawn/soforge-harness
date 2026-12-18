package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState

/**
 * 修改指令 Sheet（§6.3 批 1「决策链」四型之一；蓝本 `design/mobile/js/sheets.js:58-70` 的 `modifySheet`
 * + `design/mobile/js/flows2.js:463-492` 的 `needHandler` / `modifyApproval` +
 * `design/mobile/js/core.js:337-349` 的草稿预填与复位，样式 `design/mobile/styles-pages.css:85 / 96-103 / 105-113`）。
 *
 * 签名与 [ApprovalSheet] 逐字同形（工单的统一形参表，便于 D 棒单形制分派）。
 * [uiState] 与 [navController] 在本型**不被消费**：js 的 modify 没有跳出口，Toast 也不落（见下），
 * 参数保留只为 D 组按同一形参表接线（与 `feature/inbox` / `feature/notifications` 同口径）。
 *
 * 与蓝本的对位：
 * · `iconCls: 'sky'`（`:62`）→ [Tone.Sky]（`.sheet-icon.sky`，`styles-pages.css:42 / 46`）；
 * · `icon: 'edit'`、`kicker: '修改审批指令'`、`title: '告诉专家怎么改'` 三枚是 js 写死的字面，
 *   不随审批变（同型的 `label: '修改审批指令'` 是 `aria-label`，无 Compose 槽 → 回报偏差 C-5）；
 * · `<textarea maxlength="160">`（`:64`）→ [BasicTextField] + 键入侧 160 字符硬截断；
 * · footer 两枚 `.btn-block`（`:67-68`）：主键「按修改执行」带 `check` 图标，次键「取消」无图标，
 *   **上下两块**（与 [ApprovalSheet] 的 `.sheet-footer-row` 左右等分不同）。
 *
 * 草稿归属（`SheetSpec.kt:23-25` 已把 `state.sheetDraft` 划给本屏）：
 * · 初值 = `approval.modifyDefault`——js 在 `openSheet` 里预填（`core.js:339-341`），Kotlin 侧
 *   宿主不做预填，故由本屏 `remember(approval.id)` 承担；
 * · 复位：js 的 `closeSheet` 把 `sheetDraft` 清成 `''`（`core.js:347`），Compose 侧随本屏组合销毁
 *   天然清空，不需要额外复位；
 * · 送值：`app.js:57` 恒传 `state.sheetDraft`；trim 后空串回落 `modifyDefault`（`flows2.js:488`
 *   的 `|| ctx.apr.modifyDefault` 属 UI 侧，`DemoRepository.modify` 不带该兜底）。
 *
 * 与蓝本的三处实测落差（都进回报）：
 * · 原型 textarea 是「定高 + 内部滚动」，这里给 `heightIn(min = 98dp)` 随内容长高，
 *   上限由 160 字符硬截断天然约束（回报偏差 C-7）；
 * · `if (!apr || apr.status !== 'pending') return ''` 的「整层不渲染」与关层时序同
 *   [ApprovalSheet]（回报偏差 C-1 / C-2）；
 * · js 送值后发 Toast「已按你的修改执行」（`flows2.js:490`）→ `res/values/strings.xml` 属 A 组、
 *   本棒不得改，不发（回报偏差 C-4 同族）。
 */
@Composable
fun ModifySheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val approvals by repository.approvals().collectAsStateWithLifecycle(emptyList())
    val approval = approvals.firstOrNull { it.id == spec.id }?.takeIf { it.status.isPending }
    val arrived = approvals.isNotEmpty()

    // js 侧这条非 pending 时 `needHandler` 只 `return null`（flows2.js:465），层被撤掉是渲染期事实：
    // `renderSheet` 拿到 `''`（core.js:350-354）。Compose 侧没有那条渲染腿，故到数据后显式关层。
    LaunchedEffect(approval, arrived) {
        if (arrived && approval == null) sheets.close()
    }
    if (approval == null) return

    var draft by remember(approval.id) { mutableStateOf(approval.modifyDefault) }

    /** `F.modifyApproval(id, state.sheetDraft)`（app.js:57）：trim → 空串回落 `modifyDefault`。 */
    val submit: () -> Unit = {
        val text = draft.trim().ifEmpty { approval.modifyDefault }
        scope.launch {
            repository.modify(approval.id, text)
            sheets.close()
        }
    }

    SheetScaffold(
        title = ModifyCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = ModifyCopy.KICKER,
        icon = ModifyCopy.ICON,
        tone = Tone.Sky,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = ModifyCopy.CONFIRM,
                onClick = submit,
                variant = BtnVariant.Primary,
                icon = ModifyCopy.CONFIRM_ICON,
                block = true,
                minHeight = SheetBlockMinHeight
            )
            Btn(
                text = ModifyCopy.CANCEL,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = SheetBlockMinHeight
            )
        }
    ) {
        SheetLead(ModifyCopy.LEAD)
        SheetTextarea(
            value = draft,
            placeholder = ModifyCopy.PLACEHOLDER,
            onValueChange = { draft = clampModifyDraft(it) }
        )
        SheetHelp(ModifyCopy.HELP)
        // 原操作行（:66）：`原操作：${apr.title}<br>${commands.join('  ·  ')}` —— 两行同一 <span>
        PolicyNote(
            ModifyCopy.ORIGIN_PREFIX + approval.title +
                "\n" + approval.commands.joinToString(ModifyCopy.CMD_JOIN)
        )
    }
}

/** 屏内中文文案（逐字取自 `modifySheet`；未入 `res/values/strings.xml`，同 [ApprovalSheet] 的取舍）。 */
private object ModifyCopy {
    const val ICON = "edit"
    const val KICKER = "修改审批指令"
    const val TITLE = "告诉专家怎么改"
    const val LEAD = "不用直接拒绝。用一句话写清你要的调整，专家会按你的说明继续执行可做的部分，被撤掉的步骤不会执行。"
    const val PLACEHOLDER = "例如：只出三视图 3 张，细节图等我看完主图再说。"
    const val HELP = "修改只影响这一次操作，不会改变工作区的默认审批策略。"

    /** `原操作：${apr.title}` 的前缀（`:66`）。 */
    const val ORIGIN_PREFIX = "原操作："

    /** `.policy-note` 的行首图标（`:66` 的 `ic('shield')`）。 */
    const val NOTE_ICON = "shield"
    const val CONFIRM = "按修改执行"
    const val CONFIRM_ICON = "check"
    const val CANCEL = "取消"

    /** `${apr.commands.join('  ·  ')}`（`:66`）——两空格夹一个中点。 */
    const val CMD_JOIN = "  ·  "

    /** `<textarea maxlength="160">`（`:64`）。 */
    const val MAX_LENGTH = 160
}

/** `.sheet-footer .btn-block { min-height: 47px }`（styles-pages.css:76）。 */
private val SheetBlockMinHeight = 47.dp

/** `.sheet-textarea` r14（styles-pages.css:105-110）/ `.policy-note` r12（:96-99）。 */
private val TextareaRadius = 14.dp
private val TextareaShape = RoundedCornerShape(TextareaRadius)
private val NoteShape = RoundedCornerShape(12.dp)

/** `.sheet-textarea`：12.5 / 1.65 / `--text`（styles-pages.css:111-116）→ 行高 21sp。 */
private val TextareaStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 21.sp)

/** `.sheet-help`：10.5 / 1.55 / `--text-3`（:113）。 */
private val HelpStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)

/** `.policy-note`：11 / 1.55 / `--text-2`（:96-98）；与 `ApprovalSheet` 内的同值副本刻意重复（§6.3）。 */
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** js 的 `maxlength="160"`：HTML 属性是硬截断，键入侧同值裁剪（不补计数器，见回报偏差 C-8）。 */
private fun clampModifyDraft(value: String): String =
    if (value.length > ModifyCopy.MAX_LENGTH) value.substring(0, ModifyCopy.MAX_LENGTH) else value

/** `.sheet-lead`（styles-pages.css:85）：12.5 / 1.68 / text-2 + 底距 12。 */
@Composable
private fun SheetLead(text: String) {
    Text(
        text = text,
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 12.dp),
        color = SoforgeTheme.colors.text2,
        style = SoforgeTheme.typography.sheetLead
    )
}

/**
 * `.sheet-textarea`（:105-112，`:focus` 在 :112）：`min-height: 98px` / 内距 11·12 / r14 / `--bg-deep` 底 /
 * `--border-strong` 描边；`:focus` 换 `--lime-line` 并加 `box-shadow: 0 0 0 3px --lime-soft` →
 * [drawBehind] 的 3dp 描边（与 `feature/create/GoalField.kt:99-119` 同一落地形制）。
 */
@Composable
private fun SheetTextarea(
    value: String,
    placeholder: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    var focused by remember { mutableStateOf(false) }
    val ring = if (focused) {
        Modifier.drawBehind {
            drawRoundRect(
                color = colors.limeSoft,
                size = Size(size.width, size.height),
                topLeft = Offset.Zero,
                cornerRadius = CornerRadius(TextareaRadius.toPx()),
                style = Stroke(width = 3.dp.toPx())
            )
        }
    } else {
        Modifier
    }

    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier
            .fillMaxWidth()
            .heightIn(min = 98.dp)
            .clip(TextareaShape)
            .background(colors.bgDeep, TextareaShape)
            .border(1.dp, if (focused) colors.limeLine else colors.borderStrong, TextareaShape)
            .then(ring)
            .onFocusEvent { focused = it.isFocused }
            .padding(horizontal = 12.dp, vertical = 11.dp),
        textStyle = TextareaStyle.copy(color = colors.text),
        cursorBrush = SolidColor(colors.lime),
        decorationBox = { inner ->
            if (value.isEmpty()) {
                Text(
                    text = placeholder,
                    color = colors.text3,
                    style = TextareaStyle,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            inner()
        }
    )
}

/** `.sheet-help`（:118）：`margin-top: 7px` + text-3。 */
@Composable
private fun SheetHelp(text: String) {
    Text(
        text = text,
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 7.dp),
        color = SoforgeTheme.colors.text3,
        style = HelpStyle
    )
}

/**
 * `.policy-note`（:96-103，本型不带 `.warn`）：顶距 12 / 内距 9·11 / r12 / surface-2 + border /
 * 图标 14dp 下移 1.5dp。串内的 `\n` 就是 js 的 `<br>`，交给 [Text] 自然换行。
 */
@Composable
private fun PolicyNote(text: String) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 12.dp)
            .clip(NoteShape)
            .background(colors.surface2, NoteShape)
            .border(1.dp, colors.border, NoteShape)
            .padding(horizontal = 11.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        SoforgeIcon(
            name = ModifyCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
