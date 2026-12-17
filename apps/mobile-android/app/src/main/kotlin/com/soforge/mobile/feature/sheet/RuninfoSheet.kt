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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.BtnRow
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.icon.SoforgeIcons
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.ApprovalMode
import com.soforge.mobile.core.model.FlowKind
import com.soforge.mobile.core.model.RunStatus
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState
import com.soforge.mobile.core.state.rememberElapsedLabel
import com.soforge.mobile.core.util.shortOf

/**
 * 会话信息 Sheet（§6.3 批 1「决策链」四型之一；蓝本 `design/mobile/js/sheets.js:219-246` 的
 * `runinfoSheet` + `design/mobile/js/core.js:75 / 79-85 / 422-437` 的 `shortOf` / `runStatusMeta` /
 * `copyText`，样式 `design/mobile/styles-pages.css:96-103 / 134-144`）。
 *
 * 签名与 [ApprovalSheet] 逐字同形。本型是**只读表**：唯一写动作是剪贴板复制（js 的 `copy-run-id`
 * 走 `K.copyText`，`app.js:72`），不改仓库态；[uiState] 不被消费（无 Toast，见回报偏差 C-4），
 * 保留只为 D 组按同一形参表接线。
 *
 * 与蓝本的对位：
 * · `icon: agent.icon` / `iconType: agent.tone`（`:229`）→ 预设的图标与色族，未到达时退到
 *   `shell` 自身的兜底 `ic('info')`（`sheets.js:17`）与缺省 amber（`styles-pages.css:37-40`）；
 * · `kicker: 'SESSION · ' + K.shortOf(run).toUpperCase()`（`:229`）；
 * · 十行 `.info-row`（`:231-240`）**次序与条数照抄**，值列是 mono 10px 右对齐；
 * · footer 是 `.sheet-footer-row`（`:243-245`）→ [BtnRow] 两枚等分；右枚按「首个可解析产物」在
 *   「查看产物」与「完成」之间分流（js 的三元 `first ? … : …`）。
 *
 * 与蓝本的六处实测落差（都进回报）：
 * · js `run.tier || agent.tier` / `run.flow || agent.flow` 的回落在本契约**不可达**：
 *   [com.soforge.mobile.core.model.Run.tier] / [Run.flow] 是非空字段（seed 由所属预设补齐，
 *   见 `Run.kt` 类注释第 2 条），故不写那层 `?:`（回报偏差 C-9）；
 * · js 的产物行取 `(run.artifacts || []).length`（**外键列表长度**），§8 D-19 规定 Kotlin 侧
 *   唯一读法是 `artifactsOf(runId)`（已解析、新→旧），故计数与「首个」都以解析后的列表为准——
 *   id 表里有悬空引用时两侧会差 1（回报偏差 C-10）；
 * · js 的 `TIERS` / `FLOWS` 标签表在 `core/data/seed`，§2.7 禁止 `feature` 包直读 → 本包就地建表
 *   （与 `feature/presets/PresetsViewModel.kt:83-97` 同一处理，D 组若把标签面加进契约即可删）；
 * · `copy-run-id` 只落剪贴板：js 复制成功后发 Toast「已复制会话 ID」（`app.js:72`），
 *   本棒不得改 `res/values/strings.xml`（回报偏差 C-4），且 `navigator.clipboard` 的 execCommand
 *   兜底（`core.js:424-433`）在 Android 侧没有对应物；
 * · js 的 `if (!run) return ''` 与关层时序同 [ApprovalSheet]（回报偏差 C-1 / C-2）；
 * · `.info-row` 的 `label` 是 `flex: none`（不缩），这里用「先量标签、值列 `weight(1f, fill = false)`」
 *   等价表达；标签再加 `maxLines = 1`（回报偏差 C-11）。
 */
@Composable
fun RuninfoSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val clipboard = LocalClipboardManager.current
    val runs by repository.runs().collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())
    val artifacts by remember(spec.id) { repository.artifactsOf(spec.id.orEmpty()) }
        .collectAsStateWithLifecycle(emptyList())

    val run = runs.firstOrNull { it.id == spec.id }
    val arrived = runs.isNotEmpty()
    LaunchedEffect(run, arrived) {
        if (arrived && run == null) sheets.close()
    }
    if (run == null) return

    // js `K.agentOf(run)` = `PRESET_BY_ID[run.agent] || PRESETS[0]`（core.js:74）
    val agent = presets.firstOrNull { it.id == run.agent } ?: presets.firstOrNull()
    val statusMeta = RunStatus.metaOf(run.status, run.outcome)
    val first = artifacts.firstOrNull()

    SheetScaffold(
        title = run.title,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = RuninfoCopy.KICKER_PREFIX + shortOf(run.id).uppercase(),
        icon = agent?.icon ?: RuninfoCopy.FALLBACK_ICON,
        tone = agent?.tone ?: Tone.Amber,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            BtnRow(
                leftText = RuninfoCopy.COPY,
                onLeftClick = { clipboard.setText(AnnotatedString(run.id)) },
                rightText = if (first != null) RuninfoCopy.VIEW_ARTIFACT else RuninfoCopy.DONE,
                onRightClick = {
                    if (first != null) sheets.open(SheetSpec.artifact(first.id)) else sheets.close()
                },
                leftVariant = BtnVariant.Secondary,
                rightVariant = if (first != null) BtnVariant.Primary else BtnVariant.Secondary,
                leftIcon = RuninfoCopy.COPY_ICON,
                // js 的「完成」枚不带图标（`:245`），typeIcon 只在产物枚出现
                rightIcon = if (first != null) SoforgeIcons.typeIcon(first.type.wire) else null
            )
        }
    ) {
        InfoTable(
            rows = listOf(
                RuninfoCopy.ROW_RUN_ID to run.id,
                // 预设未到达时按 `feature/run/RunScreen.kt:219` 的同一口径退成外键原串
                RuninfoCopy.ROW_AGENT to (if (agent != null) agent.name + RuninfoCopy.SEP + agent.topic else run.agent),
                RuninfoCopy.ROW_FLOW to flowLabelOf(run.flow),
                // 同 `feature/run/RunScreen.kt:220`：空标签回落 wire
                RuninfoCopy.ROW_ENV to run.envLabel.ifEmpty { run.env.wire },
                RuninfoCopy.ROW_POLICY to policyValueOf(run.approvalMode),
                RuninfoCopy.ROW_TIER to run.tier.wire,
                RuninfoCopy.ROW_STATUS to stringResource(statusMeta.labelRes),
                RuninfoCopy.ROW_ELAPSED to run.rememberElapsedLabel(repository),
                RuninfoCopy.ROW_ARTIFACTS to artifacts.size.toString() + RuninfoCopy.ARTIFACT_SUFFIX,
                RuninfoCopy.ROW_CREATED to run.createdAtLabel.ifEmpty { RuninfoCopy.TIME_FALLBACK }
            )
        )
        PolicyNote(policyNoteOf(run.approvalMode))
    }
}

/** 屏内中文文案与图标名（逐字取自 `runinfoSheet`；未入 `res/values/strings.xml`，同 [ApprovalSheet] 取舍）。 */
private object RuninfoCopy {
    /** `shell` 里 `ic(o.icon || 'info')` 的兜底（`sheets.js:17`）。 */
    const val FALLBACK_ICON = "info"

    /** `'SESSION · ' + shortOf(run).toUpperCase()`。 */
    const val KICKER_PREFIX = "SESSION · "

    /** 十行的标签列（`:231-240`），次序即渲染次序。 */
    const val ROW_RUN_ID = "会话 ID"
    const val ROW_AGENT = "预设专家"
    const val ROW_FLOW = "流程模板"
    const val ROW_ENV = "运行环境"
    const val ROW_POLICY = "审批策略"
    const val ROW_TIER = "授权档位"
    const val ROW_STATUS = "状态"
    const val ROW_ELAPSED = "已用时长"
    const val ROW_ARTIFACTS = "产物"
    const val ROW_CREATED = "创建时间"

    /** `agent.name + ' · ' + agent.topic`（`:232`）。 */
    const val SEP = " · "

    /** `${(run.artifacts || []).length} 个文件`（`:239`）的后缀。 */
    const val ARTIFACT_SUFFIX = " 个文件"

    /** `run.createdAtLabel || '刚刚'`（`:240`）。 */
    const val TIME_FALLBACK = "刚刚"

    /** `run.approvalMode === 'auto' ? … : …`（`:235`）两档；注意是**全角括号**，与设置页的「自动执行谨慎」不同串。 */
    const val POLICY_AUTO = "自动执行（谨慎）"
    const val POLICY_WRITE = "写盘前审批"

    /** `.policy-note` 两档正文（`:242`）。 */
    const val NOTE_AUTO = "该会话采用自动执行模式，写盘与出图已记录到审计日志，发布类操作仍会拦下。"
    const val NOTE_WRITE = "该会话在覆盖章节、批量出图与对外发布前都会暂停并请求一次确认。"
    const val NOTE_ICON = "shield"

    /** footer 两枚（`:244-245`）。 */
    const val COPY = "复制会话 ID"
    const val COPY_ICON = "copy"
    const val VIEW_ARTIFACT = "查看产物"
    const val DONE = "完成"
}

/** `.info-table` r15 + surface-2 + 1px border（styles-pages.css:134）；`.policy-note` r12（:96-99）。 */
private val TableShape = RoundedCornerShape(15.dp)
private val NoteShape = RoundedCornerShape(12.dp)

/** `.info-row`：11.5 / 1.5（styles-pages.css:135-138）→ 行高 17sp；值列 mono 10（:141-144）；标签 `flex: none`（:140）。 */
private val InfoLabelStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 17.sp)
private val InfoValueStyle = TextStyle(fontSize = 10.sp, lineHeight = 17.sp, fontFamily = KairoMono)

/** `.policy-note`：11 / 1.55 / text-2（:96-98）；与 `ApprovalSheet` 内的同值副本刻意重复（§6.3）。 */
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/**
 * `FLOWS[run.flow || agent.flow].label`（`:233`）+ 就地建表的理由见文件头偏差说明。
 * js 取值形如 `(FLOWS[x] || FLOWS.write).label`；[FlowKind] 是三值闭集、`when` 已穷尽，
 * 未命中回落由 `FlowKind.fromWire` 承担，不再叠一层（同 `feature/presets` 的 `flowLabelOf` 注）。
 */
private fun flowLabelOf(flow: FlowKind): String = when (flow) {
    FlowKind.Image -> "出图链"
    FlowKind.Write -> "写作链"
    FlowKind.Ops -> "运营链"
}

/** `run.approvalMode === 'auto' ? '自动执行（谨慎）' : '写盘前审批'`（`:235`）。 */
private fun policyValueOf(mode: ApprovalMode): String =
    if (mode == ApprovalMode.Auto) RuninfoCopy.POLICY_AUTO else RuninfoCopy.POLICY_WRITE

/** `.policy-note` 的正文分流（`:242`）——与 [policyValueOf] 同一判据，两轴同源。 */
private fun policyNoteOf(mode: ApprovalMode): String =
    if (mode == ApprovalMode.Auto) RuninfoCopy.NOTE_AUTO else RuninfoCopy.NOTE_WRITE

/**
 * `.info-table`（styles-pages.css:134）：r15 容器 + `overflow: hidden`（裁掉行分隔线的圆角外溢）
 * + surface-2 底 + 1px border。分隔是 `.info-row + .info-row`（:139）→ 首行不给，其余顶边 1dp。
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
 * `.info-row`（:135-144）：内距 10·12、`justify-content: space-between` + gap 14；
 * 标签 text-3 不缩（`flex: none`）、值列 mono 10 右对齐可换行（`overflow-wrap: anywhere`）。
 * 顶边线用 [drawBehind] 画在 padding **之外**（`feature/settings/SettingsRows.kt:216-218` 同一形制）。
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
 * `.policy-note`（:96-103，本型不带 `.warn`）：顶距 12 / 内距 9·11 / r12 / surface-2 + border /
 * 图标 14dp 下移 1.5dp。与 `ApprovalSheet` / `ModifySheet` 内的同名件重复属 §6.3 的每型一文件条款。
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
            name = RuninfoCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}

