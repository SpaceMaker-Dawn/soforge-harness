package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState

/**
 * 关于 Sheet（§6.3 批 2「内容链」三型之一；蓝本 `design/mobile/js/sheets.js:202-217` 的
 * `aboutSheet`，样式 `design/mobile/styles-pages.css:76 / 85 / 96-103 / 134-144`）。
 *
 * 本型是**纯静态**：js 的 `aboutSheet` 不读 `state`、不绑动作（footer 只 `close-sheet`，`:215`）
 * → [repository] / [uiState] / [navController] 三个形参都不消费，保留只为 D 棒按 C 组统一
 * 形参表单形制分派（同批 1 的 `PauseSheet` 对 [SoforgeUiState] / [navController] 的处理）。
 * 也因此**常规档**：js 只在 `artifact` / `preset` 两型给 `tall: true`（`sheets.js:79` / `:101`），
 * 本型的 `shell({...})` 没有 `tall` 键 → [SheetScaffold] 取默认 `tall = false`。
 *
 * 与蓝本的对位：
 * · `icon: 'mark'` + `iconCls: 'lime'`（`:205`）→ 图标 `mark`、[Tone.Lime]（`.sheet-icon.lime`
 *   的字色按 `Tone.kt` 走 `--accent-text`，与 styles-pages.css:37-40 的分岔一致）。
 * · `kicker: 'ABOUT soforge'` / `title: 'Soforge — 预设 Agent 专家'`（`:205`）；
 *   `label: '关于 Soforge'` 是 aria，无 Compose 槽（同批 1 的 C-5 口径）。
 * · 正文三段（`:206-214`）：`.sheet-lead` 固定串 → `.info-table` **五行** → `.policy-note`。
 *   本型的 `.policy-note` 图标是 **`info`**（`:214`），不是审批/暂停型的 `shield`——同一容器、
 *   不同 glyph，照抄不统一（[AboutCopy.NOTE_ICON]）。
 * · footer 单枚 `.btn-secondary.btn-block`（`:215`，min-height 47px，pages:76）＝「关闭」→
 *   [SoforgeSheetHolder.close]（js 的 `data-action="close-sheet"`）。
 * · `.info-table` / `.info-row` / `.policy-note` / `.sheet-lead` 四件在本文件再落一份私有的：
 *   §6.3「每型一个文件、互不共享」，且 `core/designsystem` 里没有对应公共件（A 组只给了
 *   [SheetScaffold] 一层骨架），故不去改 A 组来消除重复。
 *
 * 本文件占 **C-23**（批 2 共用编号见 `ArtifactSheet.kt` 文件头）：
 * · C-23：正文五枚 `info-row` 与 lead / policy-note 都是**原型的自述串**（`v0.9.4 · prototype`、
 *   `390 × 844 · 移动端`、`Space Grotesk / Noto Sans SC / JetBrains Mono`、`刷新即回到初始数据`），
 *   本棒按「蓝本逐字」照抄、不动态化。其中三处在 Android 侧已非现态：视口由设备给（不是 390×844）、
 *   字体未打包（§9 Q-07，落系统族 + Monospace 兜底）、「刷新」没有对应物（重置演示是
 *   `repository.resetDemo()`，§4.9 末行）。改不改属**文案口径**决定 → 留给 D 棒 / Leader 拍板，
 *   两种改法都要连带动 `res/values/strings.xml`（本棒不得改）。
 */
@Composable
fun AboutSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    SheetScaffold(
        title = AboutCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = AboutCopy.KICKER,
        icon = AboutCopy.ICON,
        tone = Tone.Lime,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = AboutCopy.CLOSE,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = BlockBtnMinHeight
            )
        }
    ) {
        SheetLead(AboutCopy.LEAD)
        InfoTable(
            rows = listOf(
                AboutCopy.ROW_VERSION to AboutCopy.VALUE_VERSION,
                AboutCopy.ROW_VIEWPORT to AboutCopy.VALUE_VIEWPORT,
                AboutCopy.ROW_FONT to AboutCopy.VALUE_FONT,
                AboutCopy.ROW_THEME to AboutCopy.VALUE_THEME,
                AboutCopy.ROW_DATA to AboutCopy.VALUE_DATA
            )
        )
        PolicyNote(AboutCopy.NOTE)
    }
}

/** 屏内中文文案与图标名（逐字取自 `aboutSheet`；未入 strings.xml 的口径见文件头 C-23 与批 2 回报）。 */
private object AboutCopy {
    /** `icon: 'mark'`（`:205`）——A 组图标注册表键（`SoforgeIcons.byName`）。 */
    const val ICON = "mark"

    /** `kicker: 'ABOUT soforge'`（`:205`）：**英文** kicker，大小写原样，不做 uppercase 转换。 */
    const val KICKER = "ABOUT soforge"
    const val TITLE = "Soforge — 预设 Agent 专家"

    /** `.sheet-lead`（`:206`）。 */
    const val LEAD =
        "Soforge 把 15 位垂类预设专家装进一个手机工作台：发起任务、观察每一步出图与写盘、在覆盖与发布前审批，并把产物留成可直接复用的文件。"

    /** 五行标签（`:208-212`），次序即渲染次序；值列逐字照抄（现态落差见 C-23）。 */
    const val ROW_VERSION = "版本"
    const val VALUE_VERSION = "v0.9.4 · prototype"
    const val ROW_VIEWPORT = "视口"
    const val VALUE_VIEWPORT = "390 × 844 · 移动端"
    const val ROW_FONT = "字体"
    const val VALUE_FONT = "Space Grotesk / Noto Sans SC / JetBrains Mono"
    const val ROW_THEME = "主题"
    const val VALUE_THEME = "Dark / Light · 本地记忆"
    const val ROW_DATA = "数据"
    const val VALUE_DATA = "本地模拟 · 零网络请求"

    /** `.policy-note`（`:214`）：图标是 `info`（**不是** shield）。 */
    const val NOTE_ICON = "info"
    const val NOTE = "这是一个高保真交互原型：运行、审批与通知都在前端计时器里模拟，刷新即回到初始数据。"

    /** footer 单枚（`:215`），不带图标。 */
    const val CLOSE = "关闭"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（styles-pages.css:76）。 */
private val BlockBtnMinHeight = 47.dp

/** `.info-table` r15 / `.policy-note` r12（pages:134 / :96-99）。 */
private val TableShape = RoundedCornerShape(15.dp)
private val NoteShape = RoundedCornerShape(12.dp)

/** `.info-row` 11.5 / 1.5，值列 mono 10（pages:135-144）；`.policy-note` 11 / 1.55（:96-98）。 */
private val InfoLabelStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 17.sp)
private val InfoValueStyle = TextStyle(fontSize = 10.sp, lineHeight = 17.sp, fontFamily = KairoMono)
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
 * `.info-table`（:134）：r15 容器 + surface-2 底 + 1px border；分隔线是 `.info-row + .info-row`
 * （:139）→ 首行不给顶边线。与 `RuninfoSheet` / `PresetSheet` 的同名件重复属 §6.3。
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
 * `.info-row`（:135-144）：内距 10·12、`justify-content: space-between` + gap 14；标签 text-3
 * 不缩（`flex: none` → 值列 `weight(1f, fill = false)` 等价），值列 mono 10 右对齐可换行。
 * 本型的值都不算长（最长是字体行 40 余字），仍按蓝本允许换行。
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

/**
 * `.policy-note`（:96-103，无 `.warn` 档）：顶距 12 / 内距 9·11 / r12 / surface-2 + border /
 * 图标 14dp 下移 1.5dp / 正文 text-2。图标名与本型特殊：`info`（见 [AboutCopy.NOTE_ICON]）。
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
            name = AboutCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
