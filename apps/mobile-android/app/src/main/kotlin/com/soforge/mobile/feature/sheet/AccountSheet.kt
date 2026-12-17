package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.AppSettings
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.model.Workspace
import com.soforge.mobile.core.state.SoforgeUiState

/**
 * 账号 Sheet（§6.3 批 3「设置链」五型之一；蓝本 `design/mobile/js/sheets.js:123-143` 的
 * `accountSheet`，样式 `design/mobile/styles-pages.css:76 / 85 / 86-92 / 96-103 / 134-144`、
 * `design/mobile/styles-home.css:86-93`）。
 *
 * 签名与批 1 / 批 2 逐字同形。本型无主体 id（`spec.id` 恒 null），常规档（js 的 `shell` 不带 `tall`）。
 *
 * 与蓝本的对位：
 * · `icon: 'medal'` / `iconCls: 'lime'` / `kicker: 'ACCOUNT'` / `title`（`:127`）→ 图标名 `medal`
 *   （[com.soforge.mobile.core.designsystem.icon.SoforgeIcons] 已注册）+ [Tone.Lime] + 常量串；
 *   `label: '账号与会员'` 是 aria 串，[SheetScaffold] 无对应槽（沿用批 1 的 C-5 口径）。
 * · 正文四段次序照抄（`:128-140`）：`.sheet-lead` → `.sheet-section`(bolt 今日出图额度 +
 *   `.progress-track` + `.progress-meta`) → `.info-table` **五行** → `.policy-note`(info)。
 *   [SheetLead] / [SheetSection] / [InfoTable] / [InfoRow] / [PolicyNote] 是 §6.3「每型一个文件」
 *   要求下的本文件私有副本（批 1 `ApprovalSheet` / `RuninfoSheet`、批 2 三件同因）。
 * · 进度条两件套复刻自 `feature/home/HomeSections.kt:596-630` 的 `HeroProgress`（§6.2 禁止跨
 *   feature import）。js 侧宽度是写死的内联 `style="width:43%"`（`:130`）——**没有起点**，
 *   故这里不接宽度动画（动效无对象），见 [QuotaBar]。
 * · `ws.name`＝js `K.currentWorkspace().name`（`:124` + `core.js:76`）→ 本文件私有的
 *   [currentWorkspaceOf]（原型 `internal`，跨 feature 不可见）；
 *   `D.PRESETS.length + ' 位内置'`（`:138`）＝[SoforgeRepository.presets] 的条数 + 后缀串，
 *   前者是数据不是文案，故现读而非硬编码 15。
 * · footer 单枚 `.btn-secondary.btn-block`（`:141`）→ `sheets.close()`。
 *
 * 与蓝本的落差（延续 C 编号；本文件占 C-24…C-25）：
 * · C-24：标题、邮箱、套餐、席位、额度比与两条额度读数在蓝本里都是**写死的自述串**
 *   （`sheets.js:127-138` 无一处取数），契约面也没有 quota / seat / plan 字段（实测
 *   [AppSettings] 只有 theme / motion / end / defaultApproval / notify / quotaAlert / workspaceId）。
 *   本文件按蓝本逐字硬编码在 [AccountCopy]，只有工作区名与预设条数是活读数——
 *   「额度与席位均为本地模拟值」这句 lead 正是蓝本对此的自我声明。
 * · C-25：首帧落差。js 的 `WORKSPACES` 是同步常量，`K.currentWorkspace()` 恒返回对象；
 *   Kotlin 侧候选池来自 `Flow`，未到达那一帧 [Workspace] 列表为空 → 该行渲染空串
 *   （[currentWorkspaceOf] 的 `?: workspaces.firstOrNull()` 也落空）。
 *   与 [PolicySheet] / [WorkspaceSheet] 的「池空即无行」同族，收口给 D 棒：
 *   若要不空窗，需要宿主层预热或在 [SheetScaffold] 上加骨架位（本棒不擅自加）。
 * · 屏内中文文案未入 `res/values/strings.xml`（工单第 4 条与 §7 RISK-03 冲突，按工单取值），
 *   集中在 [AccountCopy]。
 */
@Composable
fun AccountSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val settings by repository.settings().collectAsStateWithLifecycle()
    // repository.workspaces(end) 每次调用新建 Flow（DemoRepository.kt:600 附近），故按 end 记忆化
    val workspaces by remember(settings.end) { repository.workspaces(settings.end) }
        .collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())
    val workspace = currentWorkspaceOf(settings, workspaces)

    SheetScaffold(
        title = AccountCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = AccountCopy.KICKER,
        icon = AccountCopy.ICON,
        tone = Tone.Lime,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = AccountCopy.DONE,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = BlockBtnMinHeight
            )
        }
    ) {
        SheetLead(AccountCopy.LEAD)

        SheetSection(icon = AccountCopy.QUOTA_ICON, label = AccountCopy.QUOTA_LABEL) {
            QuotaBar(ratio = AccountCopy.QUOTA_RATIO)
            QuotaMeta(left = AccountCopy.QUOTA_LEFT, right = AccountCopy.QUOTA_RIGHT)
        }

        InfoTable(
            rows = listOf(
                AccountCopy.ROW_ACCOUNT to AccountCopy.VALUE_ACCOUNT,
                AccountCopy.ROW_PLAN to AccountCopy.VALUE_PLAN,
                AccountCopy.ROW_WORKSPACE to (workspace?.name.orEmpty()),
                AccountCopy.ROW_SEATS to AccountCopy.VALUE_SEATS,
                AccountCopy.ROW_PRESETS to presets.size.toString() + AccountCopy.PRESET_SUFFIX
            )
        )

        PolicyNote(AccountCopy.NOTE)
    }
}

/**
 * 本屏文案（工单第 4 条：不入 strings.xml）。逐字取自 `sheets.js:123-143`。
 * 硬编码读数（额度 43% / 26·60 / 席位 / 邮箱 / 套餐 / 标题）＝蓝本自身即写死串，见 C-24。
 */
private object AccountCopy {
    const val KICKER = "ACCOUNT"
    const val TITLE = "Lin · 个人版"
    const val ICON = "medal"
    const val LEAD = "真实产品有登录门与会员套餐；本原型只做入口示意，额度与席位均为本地模拟值。"

    /** `.sheet-label`（`:129`）；图标 `bolt`（同 policySheet 的「自动执行」行图标）。 */
    const val QUOTA_ICON = "bolt"
    const val QUOTA_LABEL = "今日出图额度"

    /** js 的内联 `style="width:43%"`（`:130`），与 [QUOTA_LEFT] 同一模拟值的两种呈现。 */
    const val QUOTA_RATIO = 0.43f
    const val QUOTA_LEFT = "26 / 60 张"
    const val QUOTA_RIGHT = "批量任务需审批"

    /** `.info-table` 五行（`:134-138`）；第 3、5 行的值来自数据，故不在这里。 */
    const val ROW_ACCOUNT = "账号"
    const val VALUE_ACCOUNT = "lin@soforge.dev"
    const val ROW_PLAN = "套餐"
    const val VALUE_PLAN = "个人版 · 可邀请成员"
    const val ROW_WORKSPACE = "当前工作区"
    const val ROW_SEATS = "成员与席位"
    const val VALUE_SEATS = "4 位成员 · 2 个空闲席位"
    const val ROW_PRESETS = "预设专家"
    const val PRESET_SUFFIX = " 位内置"

    /** `.policy-note`（`:140`）：图标是 `info`。 */
    const val NOTE_ICON = "info"
    const val NOTE = "升级、计费与席位管理在桌面端「设置中心」完成，移动端只保留入口。"

    /** footer 单枚（`:141`），不带图标。 */
    const val DONE = "完成"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（pages:76）。 */
private val BlockBtnMinHeight = 47.dp

/** `.info-table` r15 / `.policy-note` r12（pages:134 / :96-99）。 */
private val TableShape = RoundedCornerShape(15.dp)
private val NoteShape = RoundedCornerShape(12.dp)

/** `.info-row` 11.5 / 1.5，值列 mono 10（pages:135-144）；`.policy-note` 11 / 1.55（:96-98）。 */
private val InfoLabelStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 17.sp)
private val InfoValueStyle = TextStyle(fontSize = 10.sp, lineHeight = 17.sp, fontFamily = KairoMono)
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** `.progress-track { height: 4px; border-radius: 999px }`（home:86）——r999 即 `shapes.pill`。 */
private val TrackHeight = 4.dp

/**
 * 当前工作区（js `K.currentWorkspace()`，`core.js:76-79`）的**就地复刻**：
 * 原语在 `feature/settings/SettingsViewModel.kt` 是 `internal`，§6.2 不允许跨 feature import。
 * 语义与蓝本一致：先按 id 命中，命中不到回落池首项（两端都**不**回落 `DEFAULT_WORKSPACE_ID`）。
 */
private fun currentWorkspaceOf(settings: AppSettings, workspaces: List<Workspace>): Workspace? =
    workspaces.firstOrNull { it.id == settings.workspaceId } ?: workspaces.firstOrNull()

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
 * `.sheet-section`（pages:86）+ `.sheet-label`（:87-92）：顶距 14、label 行 gap 5 / 底距 7 /
 * mono 9 / W500 / 0.09em / text-3，label 内图标 12dp。与批 1 / 批 2 的同名件重复属 §6.3。
 */
@Composable
private fun SheetSection(icon: String, label: String, content: @Composable () -> Unit) {
    val colors = SoforgeTheme.colors

    Column(modifier = Modifier.fillMaxWidth().padding(top = 14.dp)) {
        Row(
            modifier = Modifier.padding(bottom = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            SoforgeIcon(name = icon, size = 12.dp, tint = colors.text3)
            Text(text = label, color = colors.text3, style = SoforgeTheme.typography.sheetLabel)
        }
        content()
    }
}

/**
 * `.progress-track` + `.progress-fill`（home:86-87）：4dp 胶囊 + 无描边 lime 实心段。
 * js 的宽度是内联写死值（`sheets.js:130`），不存在「从 0 涨到 43%」的过渡对象，
 * 因此本件不接 `animateFloatAsState`（与首页 `HeroProgress` 的唯一差异，那里有真进度）。
 */
@Composable
private fun QuotaBar(ratio: Float, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val pill = SoforgeTheme.shapes.pill

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(TrackHeight)
            .clip(pill)
            .background(colors.surface3, pill)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth(ratio)
                .height(TrackHeight)
                .clip(pill)
                .background(colors.lime, pill)
        )
    }
}

/** `.progress-meta`（home:90-93）：`space-between` + 顶距 7 + mono 9.5 / 0.01em / text-3。 */
@Composable
private fun QuotaMeta(left: String, right: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val metaStyle = SoforgeTheme.typography.metaRow.copy(fontSize = 9.5.sp, letterSpacing = 0.01.em)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 7.dp),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(text = left, color = colors.text3, style = metaStyle)
        Text(text = right, color = colors.text3, style = metaStyle)
    }
}

/**
 * `.info-table`（pages:134）：r15 容器 + surface-2 底 + 1px border；分隔线是 `.info-row + .info-row`
 * （:139）→ 首行不给顶边线。与批 1 / 批 2 的同名件重复属 §6.3。
 */
@Composable
private fun InfoTable(rows: List<Pair<String, String>>, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(TableShape)
            .background(colors.surface2, TableShape)
            .border(1.dp, colors.border, TableShape)
    ) {
        rows.forEachIndexed { index, row ->
            InfoRow(label = row.first, value = row.second, divider = index > 0)
        }
    }
}

/**
 * `.info-row`（:135-144）：内距 10·12、gap 14；标签 `flex: none` 不缩（值列用
 * `weight(1f, fill = false)` 等价表达）+ 单行；值列 mono 10 右对齐可换行。
 * 顶边线用 `drawBehind` 画在 padding 之外（同 `AboutSheet.kt` 的形制）。
 */
@Composable
private fun InfoRow(label: String, value: String, divider: Boolean, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (divider) {
                    Modifier.drawBehind {
                        drawRect(color = colors.border, size = Size(size.width, 1.dp.toPx()))
                    }
                } else {
                    Modifier
                }
            )
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.Top,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = label,
            color = colors.text3,
            style = InfoLabelStyle,
            maxLines = 1
        )
        Text(
            text = value,
            modifier = Modifier.weight(1f, fill = false),
            color = colors.text,
            style = InfoValueStyle,
            textAlign = TextAlign.End
        )
    }
}

/** `.policy-note`（pages:96-103，本型不带 `.warn`）：顶距 12 / 图标 14dp 下移 1.5dp / 正文 text-2。 */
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
            name = AccountCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
