package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import kotlinx.coroutines.launch
import com.soforge.mobile.R
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.designsystem.component.Btn
import com.soforge.mobile.core.designsystem.component.BtnRow
import com.soforge.mobile.core.designsystem.component.BtnVariant
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.Approval
import com.soforge.mobile.core.state.SoforgeUiState
import com.soforge.mobile.navigation.SoforgeNav

/**
 * 审批 Sheet（§6.3 批 1「决策链」四型之一；蓝本 `design/mobile/js/sheets.js:37-56` 的 `approvalSheet`
 * + `:9-29` 的 `shell` + `:30-32` 的 `cmdBlock`，样式 `design/mobile/styles-pages.css:85-103 / 145-151`
 * 与 `design/mobile/styles-run.css:127-137 / 199-208`）。
 *
 * 签名逐字按 C 组工单的统一形参表，便于 D 棒在 `SoforgeSheetBodies.kt` 里单形制分派
 * （`body: @Composable (SheetSpec) -> Unit` 只给 spec，其余依赖由分派函数闭合）。
 * 实体在**本屏内**按 [SheetSpec.id] 从 repository 解析，不从调用方传实体——
 * 与原型同一口径（js 也是 `state.approvals[sheet.id]` 现取）。
 *
 * 三段对位（[SheetScaffold] 的 title/kicker/icon/tone + content + footer 就是 `.sheet-head`
 * / `.sheet-scroll` / `.sheet-footer`）：
 * · kicker `'需要审批 · ' + apr.risk`（`:43`）。[com.soforge.mobile.core.model.Approval.risk] 是
 *   复合串（`'MEDIUM · 额度消耗'`），整串照抄——档位轴只在 ` · ` 前半段，本屏不做拆分。
 * · icon `apr.icon || 'shield'`（`:43`）。
 * · tone 缺省：js 的 approval 分支既不给 `iconCls` 也不给 `iconType` ⇒ `.sheet-icon` 落 CSS 默认
 *   amber（`styles-pages.css:37-40`），即 [SheetScaffold] 的默认档，故这里**不传** `tone`。
 * · tall 缺省 false：js 只有 `artifact` / `preset` 两型给 `tall: true`（`:79` / `:101`）。
 *
 * 动作口径（逐条对 `js/app.js:54-56` + `js/flows2.js:463-492`）：
 * · `approval-approve` / `approval-reject` 是**直连调用**（无二级确认），落
 *   [SoforgeRepository.approve] / [SoforgeRepository.reject]；
 * · `approval-modify` 只换 Sheet（`sheets.open(SheetSpec.modify(id))`），不在本屏写数据；
 * · 三条 `.btn-block` / `.sheet-footer-row .btn` 的度量由 [Btn] / [BtnRow] 承载，本屏只补
 *   `.sheet-footer .btn-block { min-height: 47px }`（`styles-pages.css:76`）那一档高度。
 *
 * 与蓝本的落差（编号 C-1…C-13 跨批 1 四文件共用，本文件占 C-1…C-6）：
 * · `if (!apr || apr.status !== 'pending') return ''` 在 js 是「整层不渲染（含遮罩）」；
 *   Compose 侧遮罩与面板容器属宿主（`SoforgeSheetHost`，本棒只读），屏内只能**不画正文 + 到数据后关层**，
 *   故实体消失那一帧仍可能有空面板残影（回报偏差 C-1）。
 * · js 的 `needHandler` 在跑动作**之前**就 `closeSheet()`（`flows2.js:468`）；这里改成动作之后关——
 *   `rememberCoroutineScope` 随组合销毁，先关层会把在途的 `repository.approve` 连带取消（回报偏差 C-2）。
 * · js 决策后走 `afterDecision` → 若正在该运行页则 `refresh({ scroll: 'bottom' })`（`flows2.js:458-462`）。
 *   时间线在 `feature/run`，§6.2 的并行安全条款不允许跨 feature 取它的 `LazyListState` → **本屏不贴底**，
 *   跟随滚动需要 D 棒在屏侧订阅（回报偏差 C-3）。
 * · js 的三条动作各配一条 Toast（`flows2.js:475 / :482 / :490`）；`res/values/strings.xml` 属 A 组、
 *   本棒不得改 → 不发，反馈由「面板自己关闭 + 审批卡转成已决策态」承载（回报偏差 C-4）。
 * · `shell` 的 `aria-label="审批：" + title`（`:43`）在 [SheetScaffold] 没有槽位；关闭钮的
 *   `aria-label="关闭"` 复用 A 组既有键 `R.string.sheet_close_aria`（回报偏差 C-5）。
 * · `.cmd-line .sig` 在本型恒 `$`（`cmdBlock` 写死，`:31`）——`feature/run` 的审批卡对
 *   `paramJson` 分支改用空格行首（`RunViewModel.kt` 的 `CMD_SIG_JSON`），两轴不同源，本屏照蓝本
 *   取 `$`（回报偏差 C-6）。
 */
@Composable
fun ApprovalSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    val approvals by repository.approvals().collectAsStateWithLifecycle(emptyList())
    val runs by repository.runs().collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())

    /** js `state.approvals[sheet.id]` + 同屏的 `status !== 'pending'` 短路（`:38-39`）。 */
    val approval = approvals.firstOrNull { it.id == spec.id }?.takeIf { it.status.isPending }
    /**
     * 空表＝Flow 首帧未到值（种子恒 3 枚审批），不能拿它当「实体已消失」——
     * 与 `feature/run/RunScreen.kt:88` 的「空表才是未到达」同一口径（回报偏差 24 同族）。
     */
    val arrived = approvals.isNotEmpty()

    // js 侧这条实体不存在时 `needHandler` 只 `return null`（flows2.js:465），层被撤掉是渲染期事实：
    // `renderSheet` 拿到 `''`（core.js:350-354）。Compose 侧没有那条渲染腿，故到数据后显式关层。
    LaunchedEffect(approval, arrived) {
        if (arrived && approval == null) sheets.close()
    }
    if (approval == null) return

    val run = runs.firstOrNull { it.id == approval.runId }
    // js `run ? K.agentOf(run) : K.presetOf(null)`，两条都回落 PRESETS[0]（core.js:74 + screens.js:10）；
    // 预设列表未到达时取不到值 ⇒ chip 随 run 一起不画（同 js 的 `run ? … : ''` 分支形制）
    val agent = run?.let { item -> presets.firstOrNull { it.id == item.agent } ?: presets.firstOrNull() }

    SheetScaffold(
        title = approval.title,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = ApprovalCopy.KICKER_PREFIX + approval.risk,
        icon = approval.icon.ifEmpty { ApprovalCopy.DEFAULT_ICON },
        // aria 复用 A 组既有键（`strings.xml` 的 `sheet_close_aria` = 「关闭」，对应 `sheets.js:23`）。
        // js 另有 `aria-label="审批：" + title`（`:43` 的 label，落在 `shell` 的 `:11`）在 [SheetScaffold] 没有槽位 → 回报偏差 C-5。
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = approval.confirmLabel.ifEmpty { ApprovalCopy.CONFIRM_FALLBACK },
                onClick = {
                    scope.launch {
                        repository.approve(approval.id)
                        sheets.close()
                    }
                },
                variant = BtnVariant.Primary,
                icon = ApprovalCopy.APPROVE_ICON,
                block = true,
                minHeight = SheetBlockMinHeight
            )
            // `.sheet-footer-row`（styles-pages.css:77-78）：两枚等分，js 次序是 拒绝 → 修改指令
            BtnRow(
                leftText = ApprovalCopy.REJECT,
                onLeftClick = {
                    scope.launch {
                        repository.reject(approval.id)
                        sheets.close()
                    }
                },
                rightText = ApprovalCopy.MODIFY,
                onRightClick = { sheets.open(SheetSpec.modify(approval.id)) },
                leftVariant = BtnVariant.GhostDanger,
                rightVariant = BtnVariant.Secondary,
                leftIcon = ApprovalCopy.REJECT_ICON,
                rightIcon = ApprovalCopy.MODIFY_ICON
            )
        }
    ) {
        SheetLead(approval.reason)

        // 将执行 N 条命令（:45）：`apr.commands.length` 在 Kotlin 即 List.size，无 0 档特例
        SheetSection(icon = ApprovalChipIcon.TERMINAL, label = ApprovalCopy.CMD_PREFIX + approval.commands.size + ApprovalCopy.CMD_SUFFIX) {
            SheetCmdBlock(approval.commands)
        }

        // 下发参数（:46）：`apr.paramJson ? … : ''` —— 空串整段不出现
        if (approval.paramJson.isNotEmpty()) {
            SheetSection(icon = ApprovalChipIcon.BRACES, label = ApprovalCopy.PARAM_LABEL) {
                SheetCodeView(approval.paramJson)
            }
        }

        SheetSection(icon = ApprovalChipIcon.ALERT, label = ApprovalCopy.IMPACT_LABEL) {
            ImpactList(approval.impacts)
        }

        // `.policy-note`（:48）：`esc(apr.policy)` + 固定尾句，同一 <span> 内相连（无空格、无换行）
        PolicyNote(approval.policy + ApprovalCopy.POLICY_TAIL)

        // 来自会话（:49）：label 恒出，chip 随 run 的存在性出现
        SheetSection(icon = ApprovalChipIcon.PULSE, label = ApprovalCopy.FROM_RUN_LABEL) {
            if (run != null && agent != null) {
                RunChip(
                    icon = agent.icon,
                    text = agent.name + ApprovalCopy.RUN_SEP + run.title,
                    onClick = { SoforgeNav.openRun(navController, sheets, run.id) }
                )
            }
        }
    }
}

/**
 * 屏内中文文案与图标名（逐字取自 `approvalSheet` / `shell`）。
 * **未入 `res/values/strings.xml`**：该文件属 A 组、本棒不得改（§6.3「每型一个文件、互不共享」同口径，
 * 与 B 组各包自持 Copy 同一形制）。
 */
private object ApprovalCopy {
    /** `'需要审批 · ' + apr.risk`（`:43`）。 */
    const val KICKER_PREFIX = "需要审批 · "

    /** `apr.icon || 'shield'` 的兜底；`shell` 自身的兜底是 `'info'`（`:17`），但审批恒有 icon，取 `:43` 那一档。 */
    const val DEFAULT_ICON = "shield"

    /** `${apr.commands.length} 条命令` 的前后缀（`:45`「将执行 N 条命令」）。 */
    const val CMD_PREFIX = "将执行 "
    const val CMD_SUFFIX = " 条命令"

    const val PARAM_LABEL = "下发参数"
    const val IMPACT_LABEL = "影响范围"
    const val FROM_RUN_LABEL = "来自会话"

    /** `esc(apr.policy) + '。批准只对这一次操作生效，后续写盘与出图会再次请求确认。'`（`:48`）。 */
    const val POLICY_TAIL = "。批准只对这一次操作生效，后续写盘与出图会再次请求确认。"

    /** `apr.confirmLabel || '允许一次'`（`:50`）。 */
    const val CONFIRM_FALLBACK = "允许一次"
    const val APPROVE_ICON = "check"

    /** `.sheet-footer-row` 两枚（`:52-53`）。 */
    const val REJECT = "拒绝"
    const val REJECT_ICON = "x"
    const val MODIFY = "修改指令"
    const val MODIFY_ICON = "edit"

    /** `.run-chip` 里的 `agent.name · run.title` 连接串（`:49`）。 */
    const val RUN_SEP = " · "

    /** `cmdBlock` 的行首符号（`:31` 写死 `$`，与 `feature/run` 的 paramJson 分支**不同**，见回报偏差 C-6）。 */
    const val CMD_SIG = "$"

    /** 影响范围行的图标（`:47` 的 `ic('check-circle')`）。 */
    const val IMPACT_ICON = "check-circle"
}

/** `.sheet-label` 行首的图标名（`:45` terminal / `:46` braces / `:47` alert / `:49` pulse），都是 `SoforgeIcons.byName` 的已注册键。 */
private object ApprovalChipIcon {
    const val TERMINAL = "terminal"
    const val BRACES = "braces"
    const val ALERT = "alert"
    const val PULSE = "pulse"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（styles-pages.css:76）；[BtnRow] 自带 45dp 档。 */
private val SheetBlockMinHeight = 47.dp

/** `.cmd-block` r11（styles-run.css:199-202）/ `.impact-list` 无容器 / `.policy-note` r12（:96-99）/ `.run-chip` r9（:145-149）。 */
private val CmdShape = RoundedCornerShape(11.dp)
private val NoteShape = RoundedCornerShape(12.dp)
private val ChipShape = RoundedCornerShape(9.dp)

/** `.cmd-line`：mono 9 / 1.8 / nowrap（styles-run.css:204-206）。 */
private val CmdLineStyle = TextStyle(fontSize = 9.sp, lineHeight = 16.sp, fontFamily = KairoMono)

/** `.code-row`：mono 9.5 / 1.8（styles-run.css:129-132）；`.ln` 是 8.5（:133-135）。 */
private val CodeBodyStyle = TextStyle(fontSize = 9.5.sp, lineHeight = 17.sp, fontFamily = KairoMono)
private val CodeNumberStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono)

/** `.impact-list li`：11.5 / 1.55（styles-pages.css:94）；`.policy-note`：11 / 1.55（:96-98）。 */
private val ImpactStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 18.sp)
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/** `.run-chip`：10.5 / W500（:145-148）。 */
private val RunChipStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500)

/** `.sheet-lead`：12.5 / 1.68 / text-2，`margin: 0 0 12px`（styles-pages.css:85）。 */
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
 * `.sheet-section`（:86）+ `.sheet-label`（:87-92）：顶距 14、label 行 gap 5 / 底距 7 /
 * mono 9 / W500 / 0.09em / text-3，label 内图标 12dp。
 * CSS 的 `text-transform: uppercase` 对中文与既有大写串无操作，故不额外转换。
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
 * `cmdBlock()`（sheets.js:30-32）：`.cmd-block` 容器 + 每行 `$` + `code`。
 * `overflow-x: auto` + `white-space: nowrap` → [Modifier.horizontalScroll] + `softWrap = false`
 * （行宽不被压缩，等价 `max-content`；同 `feature/run/ApprovalCard.kt:218` 的取舍）。
 */
@Composable
private fun SheetCmdBlock(commands: List<String>) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(CmdShape)
            .background(colors.bgDeep, CmdShape)
            .border(1.dp, colors.border, CmdShape)
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 10.dp, vertical = 8.dp)
    ) {
        commands.forEach { line ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(7.dp)
            ) {
                Text(text = ApprovalCopy.CMD_SIG, color = colors.amber, style = CmdLineStyle, maxLines = 1, softWrap = false)
                Text(text = line, color = colors.text2, style = CmdLineStyle, maxLines = 1, softWrap = false)
            }
        }
    }
}

/**
 * `codeView(apr.paramJson, 1)`（`js/data.js:9-13`）：按 `\n` 切行、行号从 1 起。
 * 原型的语法着色（`.tok-*`）需要解析 JSON，§9 Q-01 已把正文降级为原文串 → 只做行号列。
 */
@Composable
private fun SheetCodeView(text: String) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(vertical = 9.dp)
    ) {
        text.split("\n").forEachIndexed { index, line ->
            Row(
                modifier = Modifier.padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = (index + 1).toString(),
                    modifier = Modifier.width(22.dp),
                    color = colors.text3.copy(alpha = 0.75f),
                    style = CodeNumberStyle,
                    maxLines = 1
                )
                Text(text = line, color = colors.text2, style = CodeBodyStyle, maxLines = 1, softWrap = false)
            }
        }
    }
}

/** `.impact-list`（:93-95）：列 gap 7；每行图标 14dp 顶对齐 + 下移 2dp，正文 text-2。 */
@Composable
private fun ImpactList(impacts: List<String>) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        impacts.forEach { text ->
            Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                SoforgeIcon(
                    name = ApprovalCopy.IMPACT_ICON,
                    modifier = Modifier.padding(top = 2.dp),
                    size = 14.dp,
                    tint = colors.text3
                )
                Text(text = text, color = colors.text2, style = ImpactStyle)
            }
        }
    }
}

/** `.policy-note`（:96-103）：顶距 12、内距 9/11、r12、surface-2 + 1px border、图标 14dp 下移 1.5dp。 */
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
            name = ApprovalCopy.DEFAULT_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}

/**
 * `.run-chip`（:145-151 + `:404`）：单行省略的会话入口。
 * `:active { background: --surface-3 }` 用 [rememberPress] 的按压布尔落地（不缩放，故 `pressedScale = 1f`）。
 */
@Composable
private fun RunChip(icon: String, text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)
    val background = if (press.pressed) colors.surface3 else colors.surface2

    Row(
        modifier = modifier
            .then(press.modifier)
            .defaultMinSize(minHeight = 26.dp)
            .clip(ChipShape)
            .background(background, ChipShape)
            .border(1.dp, colors.border, ChipShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        SoforgeIcon(name = icon, size = 12.dp, tint = colors.text3)
        Text(
            text = text,
            color = colors.text2,
            style = RunChipStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
