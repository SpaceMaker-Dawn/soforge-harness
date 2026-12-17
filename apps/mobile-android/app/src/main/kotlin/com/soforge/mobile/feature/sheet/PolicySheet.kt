package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState
import kotlinx.coroutines.launch

/**
 * 默认审批策略 Sheet（§6.3 批 3「设置链」五型之一；蓝本
 * `design/mobile/js/sheets.js:157-174` 的 `policySheet` + `js/flows2.js:630-637` 的 `selectPolicy`，
 * 样式 `design/mobile/styles-pages.css:76 / 85 / 96-103 / 115-132`、`styles-create.css:77-82 / 93-98`）。
 *
 * 签名与批 1 / 批 2 逐字同形。本型无主体 id，常规档；单选态是**活读数**
 * （js `state.settings.defaultApproval`，`:158`）→ [SoforgeRepository.settings] 的
 * [com.soforge.mobile.core.model.AppSettings.defaultApproval]。
 *
 * 与蓝本的对位：
 * · `icon: 'sliders'` / `iconCls: 'neutral'` / `kicker: 'WORKSPACE POLICY'`（`:165`）→ 图标名
 *   `sliders` + [Tone.Neutral] + 常量串；`label` 同批 1 的 C-5 口径（无 Compose 槽）。
 * · 两枚 `.sheet-option`（`:168-169`）的 value / icon / title / sub 逐字照抄；
 *   选中判定 `sel === value`（`:159`）＝枚举等值，不做 wire 串比较。
 * · `.sheet-options` gap 7（pages:115）+ `.sheet-option` 内距 11·12 / r15 / gap 10 /
 *   surface-2 底 + 1px border / `:active` scale 0.988（:116-121）→ 本文件的 [SheetOptions] +
 *   [PolicyOption]；[sheetOptionSurface] 与 `feature/create/CreateScreen.kt:379-386` 的
 *   `selectedSurface` 同法，但**未选底色取 `surface-2`**（pages:118 与 create 的 `--surface` 不同档）。
 *   150° 渐变按 RISK-07 取纵向近似（批 1 回报偏差 16 同一口径）。
 * · 动作 `select-policy`（`flows2.js:630-637`）＝校验 mode ∈ {write, auto} → 写设置 →
 *   **关层** → refresh → toast。校验一步在 Kotlin 侧由类型消除（[ApprovalMode] 是闭集），
 *   故 `onPick` 直接落 [SoforgeRepository.setDefaultApproval] + `sheets.close()`。
 *   点已选中项在两侧都**不短路**（js 也无 `if (sel === mode) return`），照抄。
 * · footer 单枚 `.btn-secondary.btn-block`（`:172`）→ `sheets.close()`。
 *
 * 与蓝本的落差（延续 C 编号；本文件占 C-26…C-28，[WorkspaceSheet] 与 [ResetSheet] 引用同族）：
 * · C-26：`.sheet-option .radio-dot` 只有 `margin-left: 2px`（pages:131），**填实心的规则在
 *   `.option-row.is-selected .radio-dot`（create:98）——选择器族不同，Sheet 内命不中**；
 *   而 pages:132 的 `.sheet-option .is-check` 在全 js 目录 0 发射者（实测 `grep -rn is-check js/` 无命中）。
 *   ⇒ 原型里选中点是「空圈 + 透明勾」，只有边框渐变在变。本文件按 create 屏的意图落实心点
 *   （[RadioDot]），否则 Compose 侧选中态只剩一处渐变，可辨性低于蓝本意图。
 *   取反口径的另一种落法（严格照原型）请 D 棒一并裁定。
 * · C-27：`iconCls: 'neutral'` 的容器在蓝本是 surface-2 / **--border-strong** / text-2
 *   （pages:44），而 [com.soforge.mobile.core.designsystem.theme.toneOf] 的 `Tone.Neutral`
 *   取 `ToneSpec(text2, surface2, border)`（`Tone.kt:36`）→ 线色低一档。本棒不改 A 组映射
 *   （改它要连带 `.status-pill[data-tone=neutral]` 的 `--border`，两处 CSS 本就不同值），
 *   受影响的有 policy / workspace / reset 三型的头部图标容器。
 * · C-28：js 在关层后还发一条 toast（`flows2.js:636`，文案「默认策略：写盘前审批」/
 *   「默认策略：自动执行（谨慎）」，图标 shield）。统一签名里没有 Toast 面（批 1 的 C-4 已确立），
 *   故丢弃；补齐需要宿主把 toast 句柄或 `SoforgeUiState` 的 toast 槽放进签名。
 * · 屏内中文文案未入 `res/values/strings.xml`（工单第 4 条），集中在 [PolicyCopy]。
 */
@Composable
fun PolicySheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val settings by repository.settings().collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()

    // js `selectPolicy`（flows2.js:630-637）：写值 → 关层；toast 面不可达（C-28）
    val onPick: (ApprovalMode) -> Unit = { mode ->
        scope.launch {
            repository.setDefaultApproval(mode)
            sheets.close()
        }
    }

    SheetScaffold(
        title = PolicyCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = PolicyCopy.KICKER,
        icon = PolicyCopy.ICON,
        tone = Tone.Neutral,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = PolicyCopy.DONE,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = BlockBtnMinHeight
            )
        }
    ) {
        SheetLead(PolicyCopy.LEAD)

        SheetOptions {
            PolicyOption(
                icon = PolicyCopy.WRITE_ICON,
                title = PolicyCopy.WRITE_TITLE,
                sub = PolicyCopy.WRITE_SUB,
                selected = settings.defaultApproval == ApprovalMode.Write,
                onClick = { onPick(ApprovalMode.Write) }
            )
            PolicyOption(
                icon = PolicyCopy.AUTO_ICON,
                title = PolicyCopy.AUTO_TITLE,
                sub = PolicyCopy.AUTO_SUB,
                selected = settings.defaultApproval == ApprovalMode.Auto,
                onClick = { onPick(ApprovalMode.Auto) }
            )
        }

        PolicyNote(PolicyCopy.NOTE)
    }
}

/** 本屏文案（工单第 4 条：不入 strings.xml）。逐字取自 `sheets.js:157-174`。 */
private object PolicyCopy {
    const val KICKER = "WORKSPACE POLICY"
    const val TITLE = "默认审批策略"
    const val ICON = "sliders"
    const val LEAD = "决定新建任务时默认的确认方式。它只影响之后的默认值，不会改变已经在运行或等待审批的会话。"

    /** `.sheet-option` 两枚（`:168-169`），图标分别是 shield / bolt。 */
    const val WRITE_ICON = "shield"
    const val WRITE_TITLE = "写盘前必须审批"
    const val WRITE_SUB = "覆盖章节、批量出图、外部发布前都会先停下等你确认。"
    const val AUTO_ICON = "bolt"
    const val AUTO_TITLE = "自动执行（谨慎）"
    const val AUTO_SUB = "低风险写入自动完成并记审计；额度与发布类操作仍会拦下。"

    /** 单选点内的勾（`:162` 的 `ic('check')`）。 */
    const val CHECK_ICON = "check"

    /** `.policy-note`（`:171`）：图标 `info`。 */
    const val NOTE_ICON = "info"
    const val NOTE = "自动执行适用于受信任的工作区；删除章节与对外发布不会被自动放行。"

    const val DONE = "完成"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（pages:76）。 */
private val BlockBtnMinHeight = 47.dp

/** `.policy-note` r12（pages:96-99）；`.sheet-option` r15（:117）。 */
private val NoteShape = RoundedCornerShape(12.dp)
private val OptionShape = RoundedCornerShape(15.dp)

/** `.sheet-option-title` 12.5 / 1.4 / 600（:128）；`.sheet-option-sub` 10.5 / 1.5（:129）。 */
private val OptionTitleStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 17.5.sp, fontWeight = FontWeight.W600)
private val OptionSubStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)

/** `.policy-note` 11 / 1.55（pages:96-98）。 */
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** `.sheet-lead`（pages:85）：12.5 / 1.68 / text-2 + 底距 12。 */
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

/** `.sheet-options`（pages:115）：纵向列 + gap 7。 */
@Composable
private fun SheetOptions(content: @Composable () -> Unit) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        content()
    }
}

/**
 * `.sheet-option`（pages:116-131）：整宽按钮，内距 11·12 / gap 10 / r15；
 * `.option-icon` 在 Sheet 内是 34×34 r11（:126 覆盖 create:77-80 的 32 r10），
 * 前景色**不随选中变化**（create:82 的选择器族是 `.option-row`，命不中 `.sheet-option`）；
 * `.sheet-option-main`（:127）吃掉余宽，末尾 [RadioDot]。
 * `:active` scale 0.988 → [rememberPress]；`is-selected` 的 `box-shadow: inset` 与 1px 边框同色，
 * 合并按 `Modifier.border` 一道表达（同 create 屏 `EnvOptionRow` 的处理）。
 */
@Composable
private fun PolicyOption(
    icon: String,
    title: String,
    sub: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shape = OptionShape
    val press = rememberPress(0.988f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .sheetOptionSurface(shape, selected)
            .border(1.dp, if (selected) colors.limeLine else colors.border, shape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 12.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        val iconShape = RoundedCornerShape(11.dp)
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(iconShape)
                .background(colors.surface2, iconShape)
                .border(1.dp, colors.border, iconShape),
            contentAlignment = Alignment.Center
        ) {
            SoforgeIcon(name = icon, size = 16.dp, tint = colors.text2)
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                color = colors.text,
                style = OptionTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = sub,
                modifier = Modifier.padding(top = 2.dp),
                color = colors.text3,
                style = OptionSubStyle
            )
        }

        RadioDot(checked = selected)
    }
}

/**
 * 选中态底色（pages:122-125）：`linear-gradient(150deg, --lime-soft, --surface 78%)`，
 * 未选是 `--surface-2`（:118）。与 `CreateScreen.kt:379-386` 的 `selectedSurface` 差在未选档
 * 与 78% 色标（此处按 RISK-07 取纵向近似、色标忽略）。
 */
@Composable
private fun Modifier.sheetOptionSurface(shape: Shape, selected: Boolean): Modifier {
    val colors = SoforgeTheme.colors
    return if (selected) {
        background(Brush.verticalGradient(listOf(colors.limeSoft, colors.surface)), shape)
    } else {
        background(colors.surface2, shape)
    }
}

/**
 * `.radio-dot`（create:93-98 + pages:131 的 `margin-left: 2px`）：18dp 空圈，未选勾透明；
 * 选中填实按 create 屏意图（Sheet 内该规则命不中，见文件头 C-26）。
 */
@Composable
private fun RadioDot(checked: Boolean, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Box(
        modifier = modifier
            .padding(start = 2.dp)
            .size(18.dp)
            .clip(CircleShape)
            .background(if (checked) colors.lime else Color.Transparent, CircleShape)
            .border(1.5.dp, if (checked) colors.lime else colors.borderStrong, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(
            name = PolicyCopy.CHECK_ICON,
            size = 11.dp,
            tint = if (checked) colors.limeInk else Color.Transparent
        )
    }
}

/** `.policy-note`（pages:96-103，无 `.warn`）：顶距 12 / 图标 14dp 下移 1.5dp / 正文 text-2。 */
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
            name = PolicyCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
