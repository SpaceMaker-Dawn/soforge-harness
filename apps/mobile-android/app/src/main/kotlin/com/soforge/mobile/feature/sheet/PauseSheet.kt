package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import com.soforge.mobile.R
import com.soforge.mobile.core.data.PauseOutcome
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState

/**
 * 暂停确认 Sheet（§6.3 批 1「决策链」四型之一；蓝本 `design/mobile/js/sheets.js:145-155` 的
 * `pauseSheet` + `design/mobile/js/flows2.js:421-433` 的 `pauseRun` + `design/mobile/js/app.js:59`
 * 的分流，样式 `design/mobile/styles-pages.css:76 / 85 / 96-103`）。
 *
 * 签名与 [ApprovalSheet] 逐字同形。[uiState] 与 [navController] 在本型不被消费（js 的 pause 只有
 * 「改状态 + 关层」，无跳出口），保留只为 D 组按同一形参表接线。
 *
 * 与蓝本的对位：
 * · `icon: 'pause'` + `iconCls: 'sky'`（`:149`）→ 图标 `pause`、[Tone.Sky]（`.sheet-icon.sky`，
 *   `styles-pages.css:42`）；`label: '暂停运行'` 是 `aria-label`，无 Compose 槽（回报偏差 C-5）。
 * · 正文两枚：`.sheet-lead`（固定串，不随运行变）+ `.policy-note`（固定串，图标 `shield`）。
 *   本型**没有** `.sheet-section` / `.sheet-label`，故不需要那套小部件（回报偏差 C-12）。
 * · footer 两枚 `.btn-block`（`:152-153`）：主键「确认暂停」→ `F.pauseRun(id)`，
 *   次键「继续运行」→ `close-sheet`（js 复用统一的动作名，这里直接 [SoforgeSheetHolder.close]）。
 *
 * 状态闸门的落点差异（唯一一处语义取舍）：
 * js 的 `pauseRun` 在状态非 running / waiting_approval 时**发 Toast「当前状态无法暂停」并保留 Sheet**
 * （`flows2.js:424`）。本屏签名拿不到 Toast 入口（`showToast` 在 `SoforgeUiStateHolder`，工单给的是
 * [SoforgeUiState] 值），且 `res/values/strings.xml` 属 A 组不得改 → 按 `feature/run/RunScreen.kt:66-67`
 * 已确立的口径「靠 Toast 兜底的失败改由控件自身表达」，主键在非活动态取 `enabled = false`
 * （`Btn` 的已知缺口：全仓 CSS 无 `.btn[disabled]` 观感 → 只拦点击、不改配色，见 `Btn.kt` 文件头）。
 * 仓库侧的 [PauseOutcome.RefusedNotActive] 仍然判一次：状态在组合与点击之间翻转时不关层
 * （回报偏差 C-13）。
 *
 * 其余两处时序落差同 [ApprovalSheet]：`return ''` 只能渲染空正文（C-1）、
 * js 的 `if (state.sheet) K.closeSheet()` 在动作**之前**、这里在动作之后（C-2）。
 */
@Composable
fun PauseSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val runs by repository.runs().collectAsStateWithLifecycle(emptyList())
    val run = runs.firstOrNull { it.id == spec.id }
    val arrived = runs.isNotEmpty()

    // js 的 `if (!run) return ''`（:146-147）：运行被重置掉 ⇒ 到数据后关层
    LaunchedEffect(run, arrived) {
        if (arrived && run == null) sheets.close()
    }
    if (run == null) return

    /** `flows2.js:424` 的两档活动态（`run.status !== 'running' && run.status !== 'waiting_approval'` 即拒）。 */
    val pausable = run.status == RunStatus.Running || run.status == RunStatus.WaitingApproval

    SheetScaffold(
        title = PauseCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = PauseCopy.KICKER,
        icon = PauseCopy.ICON,
        tone = Tone.Sky,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = PauseCopy.CONFIRM,
                onClick = {
                    scope.launch {
                        if (repository.pauseRun(run.id) == PauseOutcome.Paused) sheets.close()
                    }
                },
                variant = BtnVariant.Primary,
                icon = PauseCopy.CONFIRM_ICON,
                enabled = pausable,
                block = true,
                minHeight = SheetBlockMinHeight
            )
            Btn(
                text = PauseCopy.RESUME,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = SheetBlockMinHeight
            )
        }
    ) {
        SheetLead(PauseCopy.LEAD)
        PolicyNote(PauseCopy.NOTE)
    }
}

/** 屏内中文文案（逐字取自 `pauseSheet`；未入 `res/values/strings.xml`，同 [ApprovalSheet] 的取舍）。 */
private object PauseCopy {
    /** `icon: 'pause'` 与 `ic('pause')`（`:149 / :152`）——头图与主键同一枚图标名。 */
    const val ICON = "pause"
    const val CONFIRM_ICON = "pause"

    /** `kicker: 'PAUSE RUN'`（`:149`）——本型是**英文** kicker，不像 runinfo 那样由 id 派生。 */
    const val KICKER = "PAUSE RUN"
    const val TITLE = "暂停这次运行？"
    const val LEAD = "暂停后会保留当前时间线、计时与队列位置。你可以随时从会话底部恢复，已生成的产物不会丢失。"
    const val NOTE = "等待审批的操作会保持待处理，不会自动执行；暂停期间专家也不会继续提交采样任务或写盘。"
    const val NOTE_ICON = "shield"
    const val CONFIRM = "确认暂停"

    /** 次键文案是「继续运行」，但动作只是关层（js 的 `data-action="close-sheet"`，`:153`）。 */
    const val RESUME = "继续运行"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（styles-pages.css:76）。 */
private val SheetBlockMinHeight = 47.dp

/** `.policy-note`（styles-pages.css:96-103）：r12 / 内距 9·11 / surface-2 + border / 11 · 1.55。 */
private val NoteShape = RoundedCornerShape(12.dp)
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** `.sheet-lead`（:85）：12.5 / 1.68 / text-2 + 底距 12。 */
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
 * `.policy-note`（:96-103，无 `.warn` 档）：顶距 12 / 图标 `shield` 14dp 下移 1.5dp / 正文 text-2。
 * 与 `ApprovalSheet` / `ModifySheet` / `RuninfoSheet` 内的同名件重复，属 §6.3「每型一个文件、互不共享」。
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
            name = PauseCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
