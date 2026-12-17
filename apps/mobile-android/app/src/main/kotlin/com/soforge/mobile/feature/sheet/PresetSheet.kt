package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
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
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.PresetGroupId
import com.soforge.mobile.core.model.TierId
import com.soforge.mobile.core.model.ToolFlags
import com.soforge.mobile.core.state.SoforgeUiState
import com.soforge.mobile.navigation.Routes
import com.soforge.mobile.navigation.SoforgeNav

/**
 * 预设专家 Sheet（§6.3 批 2「内容链」三型之一；蓝本 `design/mobile/js/sheets.js:95-121` 的
 * `presetSheet` + `:35` 的 `toolNames`，样式 `design/mobile/styles-pages.css:76 / 85-113 / 134-144`、
 * `design/mobile/styles-home.css:397-402`、`design/mobile/styles-create.css:60-68`）。
 *
 * 签名与批 1 四文件逐字同形。**批 2 的另一枚 tall**（`sheets.js:101` 的 `tall: true`）→
 * 传给 [SheetScaffold]（`SoforgeSheetHost.kt:40-41` 的分派表按实测只此两型给 tall）。
 *
 * 与蓝本的对位：
 * · `icon: p.icon` / `iconType: p.tone`（`:101`）＝[com.soforge.mobile.core.model.Preset.icon] /
 *   [com.soforge.mobile.core.model.Preset.tone]，无需再建映射；kicker `'预设专家 · ' + p.topic`；
 *   `label: '预设专家：' + p.name` 是 aria，无 Compose 槽（同批 1 的 C-5 口径）。
 * · 正文五段次序照抄（`:102-117`）：`.sheet-lead` → `.sheet-section`(sparkles 能力) + `.preset-caps.in-sheet`
 *   → `.info-table` **六行** → `.sheet-section`(flask 可以这样开场) + `.goal-suggestions` → `.policy-note`(shield)。
 *   本文件因此自带 [SheetLead] / [SheetSection] / [InfoTable] / [PolicyNote] 的四份私有的件——
 *   §6.3「每型一个文件、互不共享」，批 1 的 `ApprovalSheet` / `RuninfoSheet` 已确立同一形制。
 * · `.preset-caps i`（home:399-402）＝bg-deep + border + mono 无关的 9px 胶囊；
 *   `.suggestion-chip`（create:62-68）＝**虚线**描边，Compose 无 dashed border 重载 → 与
 *   `feature/create/GoalField.kt:270-281` 同一落地手法（`drawBehind` + `dashPathEffect`，段长 4/4）。
 * · footer 两枚 `.btn-block`（`:118-119`，min-height 47px，pages:76）：主键 →
 *   [SoforgeNav.openCreate]（js `F.createFromPreset(id)`，`flows2.js:515-520`＝建草稿并跳发起页），
 *   次键 → [SoforgeNav.push] 到 `Routes.PRESETS`（js `K.navigate('presets')`，`app.js:32`；
 *   `presets` 是 plain 路由、不在 [com.soforge.mobile.navigation.TabRoot] 的四枚 tab 内，故用 push 不用 setTab）。
 *
 * 与蓝本的落差（延续批 1 的 C 编号；本文件占 C-20…C-22）：
 * · C-20：js 的 `presetSheet` **没有** `if (!p) return ''` 分支（`K.presetOf` 自带
 *   `PRESET_BY_ID[id] || PRESETS[0]` 回落，`core.js:74`）⇒ 本屏只回落、**不关层**，
 *   代价是 `presets()` 未到达那一帧渲染空正文（与批 1 的 `run == null → sheets.close()` 分流不同）。
 *   `spec.id` 悬空时两侧都落「首枚预设」，行为一致。
 * · C-21：`.suggestion-chip` 的动作 `preset-suggestion`（js `F.pickSuggestion(text, id)`，
 *   `flows2.js:561-569`）＝跳发起页 **+ 预填 goal 文本 + 聚焦输入框**。路由只带 `presetId`
 *   （`Routes.CREATE_PATTERN`，A 组），goal 属屏内草稿态（§2.6 明确**不**进 `SoforgeUiState`）
 *   → 本屏只跳页、**丢弃建议正文**，并在 [GoalSuggestions] 处留 TODO。
 *   补齐需要 D 棒/Leader 二选一：给 create 路由加 `goal` 参数，或让发起页按 `presetId` 自取首条建议。
 * · C-22：分组 / 流程 / 档位三张标签表**就地复刻**——契约无 `presetGroups()` / `flows()` / `tiers()`
 *   订阅面（实测 13 个读面里没有这三根轴），而 §2.7 禁止 feature 包直读 `core/data/seed`，
 *   §6.2 又要求跨 feature 不互 import（`feature/create/CreateViewModel.kt:185-187` 同因）。
 *   D 组若把标签面加进契约，本文件的三张表应随之删除。
 * · 屏内中文文案未入 `res/values/strings.xml`（工单第 4 条与 §7 RISK-03 的冲突，按工单取值），
 *   见 [PresetCopy]；工具授权名例外地走既有键 `R.string.tool_*`（不新增键）。
 */
@Composable
fun PresetSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())
    // js `K.presetOf(sheet.id)`（:96）——回落 PRESETS[0]，不关层（C-20）
    val preset = presets.firstOrNull { it.id == spec.id } ?: presets.firstOrNull()
    if (preset == null) return

    val tools = preset.tools
    val toolNames = toolNamesOf(tools)

    SheetScaffold(
        title = preset.name,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = PresetCopy.KICKER_PREFIX + preset.topic,
        icon = preset.icon,
        tone = preset.tone,
        tall = true,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = PresetCopy.CREATE,
                onClick = { SoforgeNav.openCreate(navController, sheets, preset.id) },
                variant = BtnVariant.Primary,
                icon = PresetCopy.CREATE_ICON,
                block = true,
                minHeight = BlockBtnMinHeight
            )
            Btn(
                text = PresetCopy.BROWSE,
                onClick = { SoforgeNav.push(navController, sheets, Routes.PRESETS) },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = BlockBtnMinHeight
            )
        }
    ) {
        SheetLead(preset.tagline)

        SheetSection(icon = PresetCopy.CAPS_ICON, label = PresetCopy.CAPS_LABEL) {
            CapChips(preset.caps)
        }

        InfoTable(
            rows = listOf(
                PresetCopy.ROW_GROUP to groupLabelOf(preset.group),
                PresetCopy.ROW_FLOW to flowLabelOf(preset.flow),
                PresetCopy.ROW_OUTPUT to preset.output,
                // js 直接落 `p.ratio` 原串（`:110`），不做 `3:4 → 3/4` 的换算
                PresetCopy.ROW_RATIO to preset.ratio,
                PresetCopy.ROW_TIER to preset.tier.wire + PresetCopy.SEP + tierDescOf(preset.tier),
                // `toolNames(p).join(' / ') || '仅模型推理'`（`:112`）
                PresetCopy.ROW_TOOLS to toolNames.joinToString(PresetCopy.TOOL_SEP)
                    .ifEmpty { PresetCopy.TOOLS_NONE }
            )
        )

        SheetSection(icon = PresetCopy.OPEN_ICON, label = PresetCopy.OPEN_LABEL) {
            GoalSuggestions(suggestions = preset.suggestions) {
                // C-21：TODO(D 棒) —— js 还带 `data-text`（`flows2.js:561-569` 的 `goal` 预填），
                // 本契约的 create 路由只有 `presetId` 槽，正文在此丢弃。
                SoforgeNav.openCreate(navController, sheets, preset.id)
            }
        }

        PolicyNote(
            text = PresetCopy.NOTE_PREFIX + if (tools.image) PresetCopy.NOTE_IMAGE else PresetCopy.NOTE_TEXT_ONLY
        )
    }
}

/** 屏内中文文案与图标名（逐字取自 `presetSheet`；未入 strings.xml 的口径见文件头 C-22 尾注）。 */
private object PresetCopy {
    /** `'预设专家 · ' + p.topic`（`:101`）。 */
    const val KICKER_PREFIX = "预设专家 · "
    const val SEP = " · "

    /** 两枚 `.sheet-label` 的图标与正文（`:103` / `:114`）。 */
    const val CAPS_ICON = "sparkles"
    const val CAPS_LABEL = "能力"
    const val OPEN_ICON = "flask"
    const val OPEN_LABEL = "可以这样开场"

    /** `.suggestion-chip` 的图标（`:115` 与「能力」标签同一枚 sparkles，各自建常量便于对账）。 */
    const val SUGGESTION_ICON = "sparkles"

    /** `.info-table` 六行标签（`:107-112`），次序即渲染次序。 */
    const val ROW_GROUP = "分组"
    const val ROW_FLOW = "流程模板"
    const val ROW_OUTPUT = "默认产出"
    const val ROW_RATIO = "出图比例"
    const val ROW_TIER = "默认档位"
    const val ROW_TOOLS = "工具授权"

    /** `toolNames(p).join(' / ') || '仅模型推理'`（`:112`）。 */
    const val TOOL_SEP = " / "
    const val TOOLS_NONE = "仅模型推理"

    /** `.policy-note`（`:117`）：`ic('shield')` + 固定前缀 + 按 `tools.image` 分流的后半句。 */
    const val NOTE_ICON = "shield"
    const val NOTE_PREFIX = "提示词与写盘路径都在会话时间线里可见；"
    const val NOTE_IMAGE = "批量出图与外部发布会先请求审批。"
    const val NOTE_TEXT_ONLY = "这位专家不产出图片，交付物是稿件与表格。"

    /** footer 两枚（`:118-119`）；次键**不带图标**。 */
    const val CREATE = "用这位发起任务"
    const val CREATE_ICON = "plus"
    const val BROWSE = "继续浏览专家库"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（styles-pages.css:76）。 */
private val BlockBtnMinHeight = 47.dp

/** 圆角档位：`.info-table` r15（pages:134）/ `.policy-note` r12（:96-99）/
 *  `.preset-caps i` 999px（home:400）/ `.suggestion-chip` r10（create:62-63）。 */
private val TableShape = RoundedCornerShape(15.dp)
private val NoteShape = RoundedCornerShape(12.dp)
private val CapShape = RoundedCornerShape(999.dp)
private val ChipShape = RoundedCornerShape(10.dp)

/** `.info-row` 11.5 / 1.5，值列 mono 10（pages:135-144）；`.policy-note` 11 / 1.55（:96-98）。 */
private val InfoLabelStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 17.sp)
private val InfoValueStyle = TextStyle(fontSize = 10.sp, lineHeight = 17.sp, fontFamily = KairoMono)
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** `.sheet-lead` 12.5 / 1.68（:85）由 `type.sheetLead` 承载，本文件只补下面两档。 */
private val CapStyle = TextStyle(fontSize = 9.sp, lineHeight = 9.sp)
private val ChipTextStyle = TextStyle(fontSize = 11.sp, lineHeight = 15.sp)

/**
 * `D.PRESET_GROUPS.find(g => g.id === p.group).name || p.group`（`:107`）+ 就地建表（C-22）。
 * 串与 `feature/presets/PresetsViewModel.kt:79-83` 逐字相同（§6.2 的重复条款）；
 * js 的 `|| p.group` 兜底在 Kotlin 侧不可达（[PresetGroupId] 三值闭集、`when` 已穷尽）。
 */
private fun groupLabelOf(group: PresetGroupId): String = when (group) {
    PresetGroupId.Visual -> "视觉设定"
    PresetGroupId.Commerce -> "商业素材"
    PresetGroupId.Orchestration -> "内容与统筹"
}

/** `FLOWS[p.flow].label`（`:108`）——同 `feature/create/CreateViewModel.kt:187-191` 的三值表。 */
private fun flowLabelOf(flow: FlowKind): String = when (flow) {
    FlowKind.Image -> "出图链"
    FlowKind.Write -> "写作链"
    FlowKind.Ops -> "运营链"
}

/**
 * `TIERS[p.tier].desc`（`:111`）。label 半边**不另建表**：原型的 `TIERS[*].label` 与
 * [TierId.wire] 同串（`data.js:300-303` 就用 `full-access` / `ask` 当显示名），故直接取 wire。
 * js 的 `|| TIERS.ask` 回落由 `TierId.fromWire` 承担（未知值归 ask），不再叠一层。
 */
private fun tierDescOf(tier: TierId): String = when (tier) {
    TierId.FullAccess -> "宿主免应答 · 每次调用仍写审计"
    TierId.Ask -> "写盘与出图前逐次确认"
}

/**
 * `toolNames(p)`（`sheets.js:35`）：`Object.keys(p.tools)` 的插入序即
 * image / model / files / publish（`data.js:305-310`），按 [ToolFlags] 的声明序等价。
 * 名称取 A 组既有键 `R.string.tool_*`（§4.4 的 [com.soforge.mobile.core.model.ToolMeta] 同源），
 * **不新增** strings。空集返回空表，`/ ` 连接与「仅模型推理」兜底在调用侧。
 */
@Composable
private fun toolNamesOf(tools: ToolFlags): List<String> {
    val flags = listOf(
        tools.image to R.string.tool_image,
        tools.model to R.string.tool_model,
        tools.files to R.string.tool_files,
        tools.publish to R.string.tool_publish
    )
    return flags.filter { it.first }.map { stringResource(it.second) }
}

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
 * mono 9 / W500 / 0.09em / text-3，label 内图标 12dp。与批 1 的同名件重复属 §6.3。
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

/** `.preset-caps.in-sheet`（home:397-398）：`margin-top: 0`（嵌在 `.sheet-section` 内）+ gap 4。 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CapChips(caps: List<String>) {
    if (caps.isEmpty()) return

    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        caps.forEach { text -> CapChip(text) }
    }
}

/** `.preset-caps i`（home:399-402）：9px / line-height 1 / 内距 4·6 / 胶囊 / bg-deep + border / text-3。 */
@Composable
private fun CapChip(text: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Text(
        text = text,
        modifier = modifier
            .clip(CapShape)
            .background(colors.bgDeep, CapShape)
            .border(1.dp, colors.border, CapShape)
            .padding(horizontal = 6.dp, vertical = 4.dp),
        color = colors.text3,
        style = CapStyle,
        maxLines = 1
    )
}

/**
 * `.goal-suggestions`（create:60-68）：**流式排布 + gap 6 + 顶距 8**。
 * 与 `feature/create/GoalField.kt:231-251` 同形制（§6.2 不允许复用，故本文件留一份）。
 * 点击行为见文件头 C-21：只跳发起页，建议正文在本契约的路由面上无处安放。
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun GoalSuggestions(
    suggestions: List<String>,
    onPick: (String) -> Unit
) {
    if (suggestions.isEmpty()) return

    FlowRow(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        suggestions.forEach { text ->
            SuggestionChip(text = text, onPick = { onPick(text) })
        }
    }
}

/**
 * `.suggestion-chip`（create:62-68）：min-height 32 / 内距 4·10 / r10 / 11px / **虚线**描边
 * （`border: 1px dashed var(--border-strong)`，Compose 无对应重载 → `drawBehind` + `dashPathEffect`，
 * 段长 4/4 与 `GoalField.kt:278` 一致）；`:active` 换底 surface-2 + 字色 text（取 [rememberPress] 布尔）。
 */
@Composable
private fun SuggestionChip(text: String, onPick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val radius = 10.dp
    val shape = ChipShape
    val press = rememberPress(pressedScale = 1f)
    val foreground = if (press.pressed) colors.text else colors.text2
    val cardBackground = if (press.pressed) colors.surface2 else colors.surface
    val lineColor = colors.borderStrong

    Row(
        modifier = modifier
            .then(press.modifier)
            .defaultMinSize(minHeight = 32.dp)
            .clip(shape)
            .background(cardBackground, shape)
            .drawBehind {
                drawRoundRect(
                    color = lineColor,
                    size = Size(size.width, size.height),
                    cornerRadius = CornerRadius(radius.toPx()),
                    style = Stroke(
                        width = 1.dp.toPx(),
                        pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx()))
                    )
                )
            }
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onPick
            )
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        SoforgeIcon(name = PresetCopy.SUGGESTION_ICON, size = 12.dp, tint = colors.text3)
        Text(
            text = text,
            color = foreground,
            style = ChipTextStyle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/**
 * `.info-table`（pages:134）：r15 + surface-2 底 + 1px border，行分隔是 `.info-row + .info-row`
 * （:139）→ 首行不给顶边线。与 `RuninfoSheet` 的同名件重复属 §6.3 的每型一文件条款。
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
 * `.info-row`（:135-144）：内距 10·12、gap 14；标签 text-3 不缩（`flex: none` → 这里靠值列
 * `weight(1f, fill = false)` 等价表达）+ 单行；值列 mono 10 右对齐可换行（`overflow-wrap: anywhere`）。
 * 顶边线用 `drawBehind` 画在 padding 之外（同 `RuninfoSheet.kt:252-268` 的形制）。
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

/** `.policy-note`（:96-103，本型不带 `.warn`）：顶距 12 / 图标 14dp 下移 1.5dp / 正文 text-2。 */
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
            name = PresetCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
