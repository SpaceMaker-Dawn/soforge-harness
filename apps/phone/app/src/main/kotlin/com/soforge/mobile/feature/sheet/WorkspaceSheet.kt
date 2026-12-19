package com.soforge.mobile.feature.sheet

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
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
import com.soforge.mobile.core.longtask.ReconciliationSummary
import com.soforge.mobile.core.model.EndKind
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.model.Workspace
import com.soforge.mobile.core.state.SoforgeUiState
import kotlinx.coroutines.launch

/**
 * 切换工作空间 Sheet（§6.3 批 3「设置链」五型之一；蓝本
 * `design/mobile/js/sheets.js:250-265` 的 `workspaceSheet` + `js/flows2.js:638-645` 的 `selectWorkspace`，
 * 样式 `design/mobile/styles-pages.css:76 / 85 / 115-131`、`styles-create.css:77-82 / 93-98`）。
 *
 * 签名与批 1 / 批 2 逐字同形。本型无主体 id，常规档；单选态是活读数
 * （js `state.settings.workspace`，`:251`）→ [com.soforge.mobile.core.model.AppSettings.workspaceId]。
 *
 * 与蓝本的对位：
 * · `icon: 'briefcase'` / `iconCls: 'neutral'` / `kicker: 'WORKSPACES'`（`:254`）→ 图标名 `briefcase` +
 *   [Tone.Neutral]；`label` 与 `aria-pressed`（`:257`）都无 Compose 槽（批 1 的 C-5 口径）。
 * · 池＝js `K.workspacePool()`（`:252` + `core.js:88-90` 的 `WORKSPACES.filter(end 命中)`）
 *   → [SoforgeRepository.workspaces] **已按端过滤**（§5.1），本屏不再自过滤；
 *   每次调用新建 Flow，故按 `settings.end` 记忆化订阅。
 * · lead 是**拼装串**（`:255`）：`${endLabel()}的 ${pool.length} 个工作空间。…`——端标签与条数都是现读，
 *   后半段固定（见 [WorkspaceCopy.LEAD_TAIL]）。
 * · 行结构＝[PolicySheet] 的 `.sheet-option` 同族（有 `is-selected` + `.radio-dot`），但标题
 *   **不带** `.mono-title`（`:259` vs env 的 `:193`）→ 取 12.5 / 600 档 [OptionTitleStyle]；
 *   本型**没有** `.policy-note`（`:262` 正文只有 lead + options）。
 * · 动作 `select-workspace`＝池内查无即 return / 写 `settings.workspace` / **关层** / refresh / toast。
 *   「池内查无」在 Kotlin 侧由「只渲染池内行」消除；[SoforgeRepository.setWorkspace] 之后 `sheets.close()`。
 * · footer 单枚 `.btn-secondary.btn-block`（`:263`）→ `sheets.close()`。
 *
 * 与蓝本的落差（延续 C 编号；本文件占 C-33…C-35，并沿用 [PolicySheet] 的 C-26 / C-27 / C-28）：
 * · C-33：首帧候选池未到达 → 正文只有 lead、**无一行**，且 lead 会说「手机端的 0 个工作空间」
 *   （js 的 `WORKSPACES` 是同步常量，恒 3 或 2，不存在 0 帧）。与 [AccountSheet] 的 C-25、
 *   [EnvSheet] 的 C-32 同族；收口口径应统一（宿主预热或骨架位），本棒不擅自加。
 * · C-34：[endLabelOf] 是从 `feature/home/HomeViewModel.kt:189` 的 `internal fun` **就地复刻**
 *   的第三处（设置页也有一份同源串）。同类还有本文件的 [RadioDot] / [workspaceOptionSurface]
 *   （create 屏 `CreateScreen.kt:379-386 / 565-582` 各一份）。§6.2 禁止跨 feature import，
 *   而这些原语已确定被 ≥3 个 feature 需要 → 建议 D 棒把它们上收到 `core/designsystem`，
 *   届时本文件的四份副本（[SheetLead] / [RadioDot] / 行壳 / surface 扩展）可一并删。
 * · 点已选中项在两侧都不短路（js 无 `if (cur === id) return`），照抄；切换后的 toast
 *   「已切换到 X」不可达（同 C-28）。
 * · C-35：**「本机现场」一行是蓝本没有的扩面**（1130 B1）——`sheets.js:250-265` 的正文只有
 *   lead + options，没有真盘对账反馈。加它的理由：`reconcileFromDisk()` 恢复了多少、丢了多少、
 *   几条待确认被收口，若不投出来，「重启后不丢」就只剩代码断言、用户无从判真。渲染条件是
 *   `scanned > 0`（见 [reconciliationLine]），无归档时逐字保持原形制；只投数量、不投 runId / 路径。
 * · 屏内中文文案未入 `res/values/strings.xml`（工单第 4 条），集中在 [WorkspaceCopy]。
 */
@Composable
fun WorkspaceSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val settings by repository.settings().collectAsStateWithLifecycle()
    val workspaces by remember(settings.end) { repository.workspaces(settings.end) }
        .collectAsStateWithLifecycle(emptyList())
    // 1130 B1：冷启动 / 切端 / 切工作区后由实现刷新这一枚读数，本屏只读不另算
    val reconciliation by repository.reconciliation().collectAsStateWithLifecycle(ReconciliationSummary())
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var newName by remember { mutableStateOf("") }
    val needsStorageAccess = settings.end == EndKind.Mobile && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
        !Environment.isExternalStorageManager()

    // js `selectWorkspace`（flows2.js:638-645）：写值 → 关层；toast 面不可达（C-28）
    val onPick: (String) -> Unit = { id ->
        scope.launch {
            repository.setWorkspace(id)
            sheets.close()
        }
    }

    val lead = "${endLabelOf(settings.end)}的 ${workspaces.size} ${WorkspaceCopy.LEAD_TAIL}"

    SheetScaffold(
        title = WorkspaceCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = WorkspaceCopy.KICKER,
        icon = WorkspaceCopy.ICON,
        tone = Tone.Neutral,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = WorkspaceCopy.DONE,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = BlockBtnMinHeight
            )
        }
    ) {
        SheetLead(lead)

        SheetOptions {
            workspaces.forEach { workspace ->
                WorkspaceOption(
                    workspace = workspace,
                    selected = workspace.id == settings.workspaceId,
                    onClick = { onPick(workspace.id) }
                )
            }
        }

        if (settings.end == EndKind.Mobile) {
            // 手机作为工作区：真实目录工作区（soforge-harness/projectN），支持新建与用户命名
            Text(
                text = WorkspaceCopy.PHONE_LEAD,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 14.dp, bottom = 8.dp),
                color = SoforgeTheme.colors.text2,
                style = SoforgeTheme.typography.sheetLead
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(OptionShape)
                        .background(SoforgeTheme.colors.surface2, OptionShape)
                        .border(1.dp, SoforgeTheme.colors.border, OptionShape)
                        .padding(horizontal = 12.dp, vertical = 11.dp)
                ) {
                    if (newName.isEmpty()) {
                        Text(
                            text = WorkspaceCopy.NEW_NAME_PLACEHOLDER,
                            color = SoforgeTheme.colors.text3,
                            style = OptionTitleStyle
                        )
                    }
                    BasicTextField(
                        value = newName,
                        onValueChange = { if (it.length <= 24) newName = it },
                        singleLine = true,
                        textStyle = OptionTitleStyle.copy(color = SoforgeTheme.colors.text),
                        cursorBrush = SolidColor(SoforgeTheme.colors.lime)
                    )
                }
                Btn(
                    text = WorkspaceCopy.CREATE,
                    onClick = {
                        val typed = newName.trim()
                        newName = ""
                        scope.launch { repository.createPhoneWorkspace(typed.ifEmpty { null }) }
                    },
                    variant = BtnVariant.Primary,
                    minHeight = 42.dp
                )
            }
            val reconLine = reconciliationLine(reconciliation)
            if (reconLine != null) {
                // 1130 B1：把「刚才那次真盘核对做了什么」投在换工作区这一面——恢复完不然是要让人看见的，
                // 否则「重启后不丢」只剩代码里的断言。读数只来自 [SoforgeRepository.reconciliation]，不另立真值。
                Text(
                    text = reconLine,
                    modifier = Modifier.padding(top = 8.dp),
                    color = SoforgeTheme.colors.text3,
                    style = OptionSubStyle
                )
            }
            if (needsStorageAccess) {
                Text(
                    text = WorkspaceCopy.STORAGE_HINT,
                    modifier = Modifier.padding(top = 8.dp),
                    color = SoforgeTheme.colors.text3,
                    style = OptionSubStyle
                )
                Btn(
                    text = WorkspaceCopy.GRANT_STORAGE,
                    onClick = {
                        val intent = Intent(
                            Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            Uri.parse("package:" + context.packageName)
                        )
                        runCatching { context.startActivity(intent) }
                    },
                    variant = BtnVariant.Secondary,
                    block = true,
                    minHeight = 42.dp,
                    modifier = Modifier.padding(top = 6.dp)
                )
            }
        }
    }
}

/** 本屏文案（工单第 4 条：不入 strings.xml）。逐字取自 `sheets.js:250-265`。 */
private object WorkspaceCopy {
    const val KICKER = "WORKSPACES"
    const val TITLE = "切换工作空间"
    const val ICON = "briefcase"

    /** lead 的固定后半段；前半段是「端标签 + 的 N 」拼装（`:255`）。 */
    const val LEAD_TAIL = "个工作空间。工作空间决定共享成员、默认审批策略与可写的目录范围；换端用顶栏的 PC / 手机 开关。切换只影响当前演示视图。"

    /** js `K.endLabel()`（`core.js:91`）的两枚标签。 */
    const val END_MOBILE = "手机端"
    const val END_PC = "PC 端"

    /** `.radio-dot` 内的勾（`:260`）。 */
    const val CHECK_ICON = "check"

    const val DONE = "完成"

    /** 手机作为工作区：真实目录工作区的新建文案（2026-12-18 真实接入批）。 */
    const val PHONE_LEAD = "手机本地工作区：任务内容与产出直接写入手机目录 soforge-harness/（缺省 project1、project2…，也可自己命名）。"
    const val NEW_NAME_PLACEHOLDER = "工作区名称（留空则顺延 projectN）"
    const val CREATE = "新建"
    const val STORAGE_HINT = "尚未授权「所有文件访问」：当前落盘在应用私有目录，授权后新建/写入会落到设备根目录 soforge-harness/。"
    const val GRANT_STORAGE = "授权文件写入"

    /**
     * 1130 B1 对账读数的拼装位（**不是**逐字蓝本串——`sheets.js:250-265` 没有这一段，
     * 它是本批为「重启后不丢」新增的可见反馈，登记在文件头 C-35 与 README §5）。
     * 段间统一 ` · `，与同屏 lead 的拼装法一致。
     */
    const val RECON_SEP = " · "
    const val RECON_LEAD = "本机现场：已核对 "
    const val RECON_SCANNED_SUFFIX = " 份归档"
    const val RECON_RECOVERED_SUFFIX = " 个运行回到列表"
    const val RECON_PAUSED_SUFFIX = " 个在途运行转暂停待续"
    const val RECON_ARTIFACT_KEPT_SUFFIX = " 份产物在盘"
    const val RECON_ARTIFACT_DROPPED_SUFFIX = " 份产物已不在盘（不复活）"
    const val RECON_REVOKED_SUFFIX = " 条待确认按拒绝收口"
}

/**
 * 1130 B1：把一次真盘对账出成一行现读文本；**没核对过或核对到 0 份归档时返回 null**（不渲染）。
 *
 * 判据取 `scanned > 0` 而非 `at > 0`：`at` 在「扫过目录但目录为空」时也非零，会把
 * 「本机没有现场」投成一句像已核对过的话。只报数量、不报运行 id / 文件路径——
 * 界面不投内部标识符（同 `CreateCopy.endFallbackNote` 口径）。
 */
private fun reconciliationLine(summary: ReconciliationSummary): String? {
    if (summary.scanned <= 0) return null
    val parts = buildList {
        add(WorkspaceCopy.RECON_LEAD + summary.scanned + WorkspaceCopy.RECON_SCANNED_SUFFIX)
        add(summary.recovered.toString() + WorkspaceCopy.RECON_RECOVERED_SUFFIX)
        if (summary.pausedRuns > 0) add(summary.pausedRuns.toString() + WorkspaceCopy.RECON_PAUSED_SUFFIX)
        add(summary.artifactsKept.toString() + WorkspaceCopy.RECON_ARTIFACT_KEPT_SUFFIX)
        if (summary.artifactsDropped > 0) {
            add(summary.artifactsDropped.toString() + WorkspaceCopy.RECON_ARTIFACT_DROPPED_SUFFIX)
        }
        if (summary.revokedApprovals > 0) {
            add(summary.revokedApprovals.toString() + WorkspaceCopy.RECON_REVOKED_SUFFIX)
        }
    }
    return parts.joinToString(WorkspaceCopy.RECON_SEP)
}

/** `.sheet-footer .btn-block { min-height: 47px }`（pages:76）。 */
private val BlockBtnMinHeight = 47.dp

/** `.sheet-option` r15（pages:117）；`.option-icon` 在 Sheet 内 34×34 r11（:126）。 */
private val OptionShape = RoundedCornerShape(15.dp)
private val OptionIconShape = RoundedCornerShape(11.dp)

/** `.sheet-option-title` 12.5 / 1.4 / 600（:128）；`.sheet-option-sub` 10.5 / 1.5（:129）。 */
private val OptionTitleStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 17.5.sp, fontWeight = FontWeight.W600)
private val OptionSubStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)

/**
 * 端标签（js `K.endLabel()`，`core.js:91-93`）的就地复刻——见文件头 C-34。
 * 与 `feature/home/HomeViewModel.kt:189` 逐字同值（「PC 端」/「手机端」）。
 */
private fun endLabelOf(end: EndKind): String = if (end == EndKind.Pc) WorkspaceCopy.END_PC else WorkspaceCopy.END_MOBILE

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
 * 一枚工作空间行（`:257-261`）。与 [PolicySheet] 的 `PolicyOption` 同形制，差别只在
 * 标题不带 `.mono-title`（pages:402）。池内 3 枚（手机）或 2 枚（PC），由数据决定条数。
 */
@Composable
private fun WorkspaceOption(
    workspace: Workspace,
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
            .workspaceOptionSurface(shape, selected)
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
        Box(
            modifier = Modifier
                .size(34.dp)
                .clip(OptionIconShape)
                .background(colors.surface2, OptionIconShape)
                .border(1.dp, colors.border, OptionIconShape),
            contentAlignment = Alignment.Center
        ) {
            SoforgeIcon(name = workspace.icon, size = 16.dp, tint = colors.text2)
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = workspace.name,
                color = colors.text,
                style = OptionTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = workspace.desc,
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
 * 未选 `--surface-2`（:118）。与 create 屏 `selectedSurface` 同法（RISK-07 纵向近似）。
 */
@Composable
private fun Modifier.workspaceOptionSurface(shape: Shape, selected: Boolean): Modifier {
    val colors = SoforgeTheme.colors
    return if (selected) {
        background(Brush.verticalGradient(listOf(colors.limeSoft, colors.surface)), shape)
    } else {
        background(colors.surface2, shape)
    }
}

/** `.radio-dot`（create:93-98 + pages:131）：选中填实按 create 屏意图（Sheet 内命不中，见 C-26）。 */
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
            name = WorkspaceCopy.CHECK_ICON,
            size = 11.dp,
            tint = if (checked) colors.limeInk else Color.Transparent
        )
    }
}
