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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.BtnRow
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState
import kotlinx.coroutines.launch

/**
 * 重置演示数据 Sheet（§6.3 批 3「设置链」五型之一，也是五型里唯一的**破坏性确认**；蓝本
 * `design/mobile/js/sheets.js:267-277` 的 `resetSheet` + `js/app.js:28` 的 `confirm-reset` +
 * `js/core.js:417-420` 的 `resetDemo`；样式 `design/mobile/styles-pages.css:76-78 / 85 / 96-103`）。
 *
 * 签名与批 1 / 批 2 逐字同形。本型无主体 id，常规档；正文最短（lead + 一枚 `.policy-note.warn`）。
 *
 * 与蓝本的对位：
 * · `icon: 'alert'` / `iconCls: 'neutral'` / `kicker: 'RESET DEMO'`（`:269`）→ 图标名 `alert` +
 *   [Tone.Neutral]（线色落差沿用 [PolicySheet] 的 C-27）；`label` 无 Compose 槽（批 1 的 C-5）。
 * · `.policy-note.warn`（`:271` + pages:102-103）＝同一件换 amber 三件套
 *   （`--amber-soft` 底 / `--amber-line` 描边 / `--amber` 字与图标），圆角与内距不变 →
 *   本文件的 [WarnNote]（**带 warn 档**，与其余四型的 `PolicyNote` 不同档）。
 * · footer 是 `.sheet-footer-row` 两枚（`:272-275`）＝A 组件 [BtnRow] 已编码的形制
 *   （gap 8 / `flex: 1` → `weight(1f)` / min-height 45 / `buttonSmall` 12.5 / r14，pages:77-78）→
 *   **本棒零新增行壳**，只把 variant 指定成左 `Secondary`（js `btn-secondary`「取消」）
 *   右 `Danger`（js `btn-danger`「确认重置」+ 前置 `refresh` 图标）。
 * · 取消 → `sheets.close()`；确认 → [SoforgeRepository.resetDemo]（`DemoRepository.kt:634-642`
 *   ＝清偏好 + 回种子快照 + 重建运行期态 + `settingsState = AppSettings()`），随后 `sheets.close()`。
 *
 * 与蓝本的落差（延续 C 编号；本文件占 C-35…C-37）：
 * · C-35：「重置后页面会重新加载」（`:271`）**在 Android 不成立**——js 的实现就是
 *   `localStorage.removeItem` + `location.reload()`（`core.js:418-419`），§4.9 末行与 RISK-05
 *   已明确「不是 reload」。后果有二：① 本文案按工单逐字照抄，成为一句**现态假话**
 *   （与批 2 的 C-23 同族），建议改「界面会立即刷新」；② js 侧 Sheet 是被重载带走的，
 *   Kotlin 侧必须自己关层，故 `onConfirm` 在 `resetDemo()` 之后补 `sheets.close()`。
 * · C-36：工单口径的「重建 Repository」属 DI 层（`DemoRepository` 是注入单例，
 *   重建需要 `SoforgeApplication` / 容器入口，feature 包拿不到也不该拿）；本屏只调
 *   `resetDemo()`，其内部已把运行期态回到种子（等价于 js 的整页重载效果）。
 *   TODO(D 棒): 若裁定要真重建实例（含清空 DataStore 之外的进程内缓存），
 *   需要宿主提供重建入口并决定是否连带收回 [navController] 的返回栈。
 * · 重置的 toast / 二次确认都无（js 亦然）；重置后 `end` / `theme` / `motion` 三枚持久化偏好
 *   随 `settingsStore.clear()` 回到默认（§5.3），**2026-12-18 模型接入批的第 4 枚键
 *   `modelApiKey` 一并被清**（`SettingsStore.clear` 是整表 clear）——密钥随重置消失是有意的
 *   安全侧行为，故 [ResetCopy.LEAD] 把它列进用户可见的清除清单。本屏不额外提示。
 * · C-37：作用域取消窗口。`rememberCoroutineScope` 随 Sheet 离开组合而取消（批 1 的
 *   `ApprovalSheet.kt:137-140` / `ModifySheet.kt:105-108` 同一形制），而 `resetDemo()` 是五型里
 *   最重的一次写（clear + 回种子 + 重建运行期态，`DemoRepository.kt:634-642`）——若用户在
 *   `settingsStore.clear()` 期间点关闭钮，写盘可能被中断。修法属宿主层（把动作作用域抬到
 *   `SoforgeSheetHost` 或应用级 scope），本棒不改共享文件，登记给 D 棒与评审。
 * · 屏内中文文案未入 `res/values/strings.xml`（工单第 4 条），集中在 [ResetCopy]。
 */
@Composable
fun ResetSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()

    // js `confirm-reset` → `K.resetDemo()`（core.js:417-420）；关层是本侧补的（C-35）
    val onConfirm: () -> Unit = {
        scope.launch {
            repository.resetDemo()
            sheets.close()
        }
    }

    SheetScaffold(
        title = ResetCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = ResetCopy.KICKER,
        icon = ResetCopy.ICON,
        tone = Tone.Neutral,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            BtnRow(
                leftText = ResetCopy.CANCEL,
                onLeftClick = { sheets.close() },
                rightText = ResetCopy.CONFIRM,
                onRightClick = onConfirm,
                leftVariant = BtnVariant.Secondary,
                rightVariant = BtnVariant.Danger,
                rightIcon = ResetCopy.CONFIRM_ICON
            )
        }
    ) {
        SheetLead(ResetCopy.LEAD)
        WarnNote(ResetCopy.WARN)
    }
}

/** 本屏文案（工单第 4 条：不入 strings.xml）。逐字取自 `sheets.js:267-277`。 */
private object ResetCopy {
    const val KICKER = "RESET DEMO"
    const val TITLE = "重置演示数据？"
    const val ICON = "alert"
    const val LEAD = "将清除你在本次原型中创建的任务、审批决定、已读通知与主题偏好，连同已配置的模型 API Key 一起恢复为初始演示数据。"

    /** `.policy-note.warn`（`:271`）：图标 `alert`，与头部图标同名但不同档（头 18dp / 注 14dp）。 */
    const val WARN_ICON = "alert"
    const val WARN = "重置后页面会重新加载，此操作无法撤销。"

    /** `.sheet-footer-row` 两枚（`:273-274`）：左无图标，右前置 `refresh`。 */
    const val CANCEL = "取消"
    const val CONFIRM = "确认重置"
    const val CONFIRM_ICON = "refresh"
}

/** `.policy-note` r12（pages:96-99）。 */
private val NoteShape = RoundedCornerShape(12.dp)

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

/**
 * `.policy-note.warn`（pages:96-103 的 warn 覆盖档）：与其余四型的 `PolicyNote` 同尺寸，
 * 三件套取 amber（`--amber-soft` / `--amber-line` / `--amber`），图标同色（:103）。
 * 本屏唯一需要带 tone 的注释件，故不复用其余文件的无档版本。
 */
@Composable
private fun WarnNote(text: String) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 12.dp)
            .clip(NoteShape)
            .background(colors.amberSoft, NoteShape)
            .border(1.dp, colors.amberLine, NoteShape)
            .padding(horizontal = 11.dp, vertical = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        SoforgeIcon(
            name = ResetCopy.WARN_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.amber
        )
        Text(text = text, color = colors.amber, style = PolicyStyle)
    }
}
