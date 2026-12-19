package com.soforge.mobile.feature.run

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.onFocusEvent
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.soforge.mobile.core.designsystem.component.ToolChip
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.model.ModelProfile
import com.soforge.mobile.core.model.Run
import com.soforge.mobile.core.model.RunStatus

/**
 * 运行页底部动作区（蓝本 `design/mobile/js/screens.js:785-795`，样式
 * `design/mobile/styles-run.css:277-322`）。两枚部件都在本文件：
 * [PausedBanner] 对应 `.paused-banner`（在 `.scroll-root` **之后**、`.composer-dock` 之前），
 * [ComposerDock] 对应 `.composer-dock`——两枚一起进
 * [com.soforge.mobile.core.designsystem.component.AppScaffold] 的 `footer` 槽（A 组该槽的注释
 * 就写着「对应运行页的 `.composer-dock`」）。
 *
 * · `backdrop-filter: blur(18px) saturate(1.3)`（:280）不移植（§7 RISK-07）：`--nav-bg` 自带透明度。
 * · `.quick-replies` 的 `margin: 0 -2px` 出血（:282）在 Compose 需负 padding，2dp 量级不值得 →
 *   只保 `padding: 0 2px` 的等效内距（回报偏差 13 同族的取整差）。
 * · 发送侧的**空串 / 暂停**两条：js 仍可点，靠 Toast 提示（`flows2.js:380-381`）。骨架不发 Toast——
 *   Toast 文案属 `res/values/strings.xml`（A 组所有，本批不得改），故把「不可用」落到控件本身：
 *   `enabled = false` + 置灰（回报偏差 1）。
 *
 * 2026-12-18 UI 重构批（工单第 3 / 4 条，README §5 行 20）改了**排版归属**、没改语义：
 * · `.composer-btn`（暂停 / 恢复 / 查看产物那颗）从「输入框**外侧**左列」移进输入卡**内侧**的底部动作条
 *   左位——三态与图标仍全部出自 [composerMainOf]，44×44 / r14 / 图标 18dp 一个数都没动。
 * · 输入卡由「单行 44dp」换成**卡内两段**：上面是可滚动的多行文本区，下面是「主按钮 · 弹性空隙 ·
 *   发送键」一行。这个「文本区在上 + 卡内底部内联动作条 + 发送键在右」的骨架取自桌面端
 *   `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的
 *   `.composer > textarea[rows=2] + .composer-bar`（`:991-1048` 与 `:1094-1290`），**只借排版结构**：
 *   色 / 圆角 / 字阶 / 按压缩放一律沿用本工程的 `SoforgeTheme` 与 CSS 原值，未新增任何视觉档位。
 * · 卡的最小总高 = 原 44dp ×3 = [InputCardMinHeight]，上限 = 可用高 × [INPUT_MAX_FRACTION]
 *   （[androidx.compose.foundation.layout.BoxWithConstraints] 现读，见 [ComposerDock] 内注释）——
 *   可用高在 AppScaffold 的列里是「整屏 − 顶栏 − 状态条 − 键盘」。键盘这条腿 2026-12-18 真机腿修正过：
 *   `enableEdgeToEdge()` 下窗口**不会**被 `adjustResize` 压缩（键盘是叠画的），上浮由 `RunScreen`
 *   footer 外壳的 `imePadding()` 给出，它同时把分给 footer 的可用高压掉一段 ⇒ 比例读数是**活的**。
 *   IME 动作键仍是 `ImeAction.Send`（原型 `:791` 的表单提交语义
 *   ＝回车即发送），所以软键盘上没有换行键：多出来的是**可视行**（长指令折行可读），不是多行编辑。
 *
 * 2026-12-18 模型接入批（工单第 1 条，README §5 行 21）在其**之上**叠加一件，同样不改语义：
 * · 底部动作条的「弹性空隙」与 [SendButton] 之间插一颗紧凑选择器 [ModelSelector]（当前模型短名 +
 *   chevron）；点击后在文本区**下方、动作条上方**展开 [ModelPickerRow]（横向滚动的 [ToolChip] 行）单选。
 *   蓝本无此件——`design/mobile` 里没有可切换的模型清单（`ENVS` 的 `model` 是四种**运行环境**之一，
 *   不同轴），故数据源是本批新增的 [com.soforge.mobile.core.model.ModelProfile] + `ModelSeed`。
 * · **无推理后端**：选中只作用界面（那颗短名的显示 + 展开行的勾选态），既不写 `CreateDraft`、
 *   也不随 `sendFollowup` 外发、更不发起任何真实调用；[com.soforge.mobile.core.data.SoforgeRepository]
 *   上没有模型命令面，只有只读的 `models()`。
 * · 选内联展开而非 `DropdownMenu` / Sheet：本工程刻意不引 Material 弹层控件（唯一的 M3 弹层是
 *   `feature/sheet` 的 `ModalBottomSheet`），且工单要「紧邻 SendButton」；行壳复用 [ToolChip]
 *   的 32dp 档 ⇒ 展开行的实占由 [ModelPickerRowHeight] 记账，文本区最小高同步让位（见该常量注），
 *   避免上一轮修掉的「动作条被挤出卡外」复发。
 * · 图标全取**已在册**件：`sparkles`（注册表 `TOOL_ICONS["model"]` 的映射值）+ `chevron-down`
 *   转 180°（无 `chevron-up`，与 `RunConfigBar` 同一处理）。新增 drawable 要动 `design/`，越界。
 */

/** `.composer-dock` 的 r14 / r11（:292 / :310）与 `.quick-reply` 的 r999（:285）。 */
private val DockBtnShape = RoundedCornerShape(14.dp)
private val FormShape = RoundedCornerShape(14.dp)
private val SendShape = RoundedCornerShape(11.dp)
private val QuickShape = RoundedCornerShape(999.dp)
private val BannerActionShape = RoundedCornerShape(8.dp)

/** `.composer-form input`：12px / text（:304-308）。 */
private val ComposerInputStyle = TextStyle(fontSize = 12.sp)

/** `.quick-reply`：10.5 / W500 / nowrap（:284-287）。 */
private val QuickReplyStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500)

/** 动作条上那颗模型选择器的短名，取与 [QuickReplyStyle] 同一字阶（10.5 / W500）——胶囊级文字不新档。 */
private val ModelChipStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500)

/** `.paused-banner`：11px / text-2（:316-318）；其内按钮 11 / W600 accent-text（:322）。 */
private val BannerStyle = TextStyle(fontSize = 11.sp)
private val BannerActionStyle = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.W600)

/**
 * 输入卡最小总高＝CSS `.composer-form` 的 `height: 44px` ×3（工单第 3 条，硬下限）。
 * 卡内纵向实占＝上下内距 8 + 6、底部动作条 44（`.composer-btn` 原值）+ 其 `top` 内距 6
 * ⇒ 文本区的最小高 = 132 − 14 − 50 = **68dp**（[TextAreaMinHeight]，12sp 下约 3 行有余）。
 *
 * 2026-12-18 真机腿读数（AVD `Medium_Phone_API_37.0`／984×2132／density 420）：文本区原先挂
 * `weight(1f, fill = false)`，Column 只按**自然高**排它 ⇒ 132dp 下限由卡自身顶开、余量全落在动作条
 * **下方**。实测卡 y1685..2031（346px＝131.8dp ✓ 下限生效）、动作条 y1770..1880、其下空带
 * 1880..2013 ＝ **133px ≈ 50dp 死白**。改成给文本区自身 [heightIn] 下限后，最小态由
 * 「文本区 68 + 动作条 50 + 内距 14」恰好铺满 132dp，空带消失；上限仍走 [INPUT_MAX_FRACTION]
 * （文本区自己的上限＝卡额度 − [CardChromeHeight]，见该常量注）。
 */
private val InputCardMinHeight = 132.dp

/** 文本区最小高＝卡最小高 132 − 上下内距（8 + 6）− 动作条（44 + 6）＝ **68dp**。 */
private val TextAreaMinHeight = 68.dp

/**
 * 卡内**除文本区以外**的纵向实占＝上内距 8 + 下内距 6 + 动作条 `top` 内距 6 + 动作条 44 = **64dp**。
 * 文本区的上限要从 [INPUT_MAX_FRACTION] 折出的卡高里把这一段**减掉**：2026-12-18 真机腿第十跑实测，
 * 只给卡设上限、文本区只挂 `heightIn(min=…)` 时，长草稿（1,443 字）让文本区自然高吃满整张卡的额度
 * （节点 y1453..2079＝626px＝238.5dp），动作条被推到卡额度之外——截图 `shots/b-90-c3.png` 里
 * **暂停键与发送键整条落到屏幕外**（卡描边一直画到 y≈2100），用户无法发送。
 * 842 字（文本区 481px）时动作条底边 y2066 尚在屏内，故故障阈值在 0.8k～1.4k 字之间。
 */
private val CardChromeHeight = 64.dp

/**
 * 模型选择行展开时**新增**的纵向实占＝行 `top` 内距 6 + [com.soforge.mobile.core.designsystem.component.ToolChip]
 * 的 32dp 档 = **38dp**（2026-12-18 模型接入批，README §5 行 21）。
 *
 * 文本区的最小高同步让出这一段（[TextAreaMinHeight] 68 − 38 = [TextAreaMinHeightPicking] 30），
 * 于是两态都满足同一条不变式：「文本区最小 + 卡内其余实占 = [InputCardMinHeight]」= 132dp。
 * 这条不变式是动作条不被裁的**充要**保障——小屏 / 键盘弹起时 [INPUT_MAX_FRACTION] 折出的卡额度
 * 会掉到最小档，此时若文本区仍按 68dp 硬下限，卡内容就是 170dp > 132dp 额度，
 * 卡的 `clip(FormShape)` 会把最后一排（动作条）整条切掉，即 [CardChromeHeight] 注里那条真机缺陷复发。
 */
private val ModelPickerRowHeight = 38.dp

/** 展开模型选择时的文本区最小高＝68 − 38 = **30dp**（12sp 约 1.7 行，仍可滚动）。 */
private val TextAreaMinHeightPicking = 30.dp

/** 动作条上那颗模型选择器的宽度上限（屏宽 320dp 时卡内容宽约 279dp，留得下主键 + 发送键）。 */
private val ModelChipMaxWidth = 118.dp

/** 输入卡上限＝footer 可用高 × 此系数（工单原话「约四成屏高」；可用高读数见 [ComposerDock]）。 */
private const val INPUT_MAX_FRACTION = 0.40f

/**
 * `.composer-dock`（:278-295）：快捷回复 + **一张输入卡**（卡内＝文本区在上、动作条在下）。
 * [run] 只读其 `status` 与 `quickReplies`（占位串与主按钮分流都走 [composerPlaceholder] /
 * [composerMainOf]，与 js `buildRun` 的三目链逐字对应）。
 *
 * 卡的高度上限在这里**现读**：[BoxWithConstraints] 拿到的 `maxHeight` 是外壳列分给 footer 的可用高
 * （整屏 − 顶栏 − 运行状态条，`AppScaffold` 的 `weight(1f)` 内容列不参与第一遍测量），
 * 按 [INPUT_MAX_FRACTION] 折算就是工单第 3 条要的「不超四成屏高」。可用高不足 330dp 时
 * `coerceAtLeast` 让卡停在最小高 [InputCardMinHeight]——宁可挤内容区，也不给比 3×44dp 更矮的输入面。
 *
 * [models] / [selectedModelId] / [onModelSelect] 是模型选择器三件套（本批新增，README §5 行 21）：
 * 清单出自 `repository.models()`（只读，见 [com.soforge.mobile.core.data.SoforgeRepository.models]），
 * 选中 id 的**宿主在屏侧**（`RunScreen` 按 `run.id` 记忆），本件只在回调里上抛——
 * dock 不持选中态，与 [draft] 同一条「受控」口径；`null`＝未选过，由 [selectedModelOf] 回落清单首项。
 * 清单为空（首帧未到）时选择器整件不渲染，动作条回到重构批的原排版。
 */
@Composable
internal fun ComposerDock(
    run: Run,
    draft: String,
    onDraftChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onMain: () -> Unit,
    onQuickReply: (String) -> Unit,
    models: List<ModelProfile>,
    selectedModelId: String?,
    onModelSelect: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border
    val paused = run.status == RunStatus.Paused
    val quickReplies = if (paused) emptyList() else run.quickReplies

    BoxWithConstraints(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(color = colors.navBg)
                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
            }
            .navigationBarsPadding()
            .padding(start = 12.dp, top = 9.dp, end = 12.dp, bottom = 14.dp)
    ) {
        val cardMax = (maxHeight * INPUT_MAX_FRACTION).coerceAtLeast(InputCardMinHeight)
        Column {
            if (quickReplies.isNotEmpty()) {
                QuickReplies(replies = quickReplies, onPick = onQuickReply)
            }
            // 主按钮（原「输入框外侧左列」）自本批改由 ComposerForm 在卡内承位（文件头第 2 条）
            ComposerForm(
                run = run,
                draft = draft,
                paused = paused,
                placeholder = composerPlaceholder(run.status),
                onDraftChange = onDraftChange,
                onSubmit = onSubmit,
                onMain = onMain,
                models = models,
                selectedModelId = selectedModelId,
                onModelSelect = onModelSelect,
                cardMaxHeight = cardMax,
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

/**
 * `.composer-btn`（:291-298）：44×44 r14，暂停档换成 lime 实底（`is-play`），图标 18dp。
 * 主按钮语义（`flows2.js:446-455`）由屏侧决定：running / waiting_approval → 开 `pause` Sheet，
 * paused → `resumeRun`，终态 → 首个产物的 Sheet 或跳产物 tab。
 */
@Composable
private fun ComposerMainButton(run: Run, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val spec = composerMainOf(run.status)
    val play = spec.play
    val press = rememberPress(pressedScale = 0.94f)
    val background = if (play) colors.lime else colors.surface2
    // `.composer-btn.is-play { border-color: transparent }`（:298）：边框仍在盒内，只换透色
    val line = if (play) Color.Transparent else colors.borderStrong
    val tint = if (play) colors.limeInk else colors.text

    Box(
        modifier = modifier
            .then(press.modifier)
            .size(44.dp)
            .background(background, DockBtnShape)
            .border(1.dp, line, DockBtnShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(name = spec.icon, size = 18.dp, tint = tint)
    }
}

/** `.quick-replies`（:282-289）：横向滚动的胶囊行，高 29、图标 12dp text-3。 */
@Composable
private fun QuickReplies(replies: List<String>, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(start = 2.dp, end = 2.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        replies.forEach { text ->
            QuickReplyChip(text = text, onClick = { onPick(text) })
        }
    }
}

/** 单枚 `.quick-reply`（js `quick-reply` → `F.sendFollowup(id, data-text)`，app.js:60）。 */
@Composable
private fun QuickReplyChip(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 1f)
    val background = if (press.pressed) colors.surface3 else colors.surface
    val foreground = if (press.pressed) colors.text else colors.text2

    Row(
        modifier = modifier
            .then(press.modifier)
            .height(29.dp)
            .clip(QuickShape)
            .background(background, QuickShape)
            .border(1.dp, colors.border, QuickShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                onClick = onClick
            )
            .padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SoforgeIcon(name = RunCopy.QUICK_REPLY_ICON, size = 12.dp, tint = colors.text3)
        Text(text = text, color = foreground, style = QuickReplyStyle, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * `.composer-form`（:299-308）：r14、左 13 / 右 4 内距、`:focus-within` 把描边换 `--lime-line`（:303）
 * → 用 [onFocusEvent] 的焦点布尔落地（只有文本区可聚焦，故等价）。[placeholder] 由屏侧按
 * [composerPlaceholder] 取值；暂停态输入禁用（js `input${paused ? ' disabled' : ''}`，:791
 * → [BasicTextField] 的 `enabled`）。
 *
 * CSS 原值是 `height: 44px` 的单行盒，本批按工单第 3 / 4 条换成**卡内两段**：
 * · 文本区 [heightIn]`(min = [TextAreaMinHeight], max = [cardMaxHeight] − [CardChromeHeight])` +
 *   [verticalScroll]：自然高随内容长，最小 68dp 与
 *   动作条 50dp、内距 14dp 一起把卡顶到最小高 [InputCardMinHeight]，最大由 [cardMaxHeight] 兜住
 *   ——超出部分在框内滚动，不再撑高 dock（`weight(fill = false)` 会把余量留在动作条下方，见该常量注；
 *   文本区自身不设 max 则反向咬人：动作条被挤出屏外，见 [CardChromeHeight] 注）。
 *   占位串由 `maxLines = 1` 放宽到 2 行（框既然高 3 倍，占位不该还只给一行）。
 * · 底部动作条＝[ComposerMainButton]（卡内左位，尺寸/图标/三态全取原值）+ 弹性空隙 +
 *   [ModelSelector]（本批新增，紧邻发送键左侧）+ [SendButton]（右下），即桌面端 `.composer-bar`
 *   的槽位次序（文件头第 2 条）——桌面端收尾组 `.composer-send` 里模型选择件
 *   （`SoSelect.composer-model-select`，`WorkspaceComposer.tsx:1246`）也排在发送键
 *   （`.send-btn`，同文件 `:1265 / :1277`）**之前**，本件只借这一相对次序、控件形制仍是本工程的。
 * · 文本区与动作条之间可插入 [ModelPickerRow]（[pickerModel] 非 null 时），其行高记入 [ModelPickerRowHeight]：
 *   **卡内实占随展开态变化，文本区的最小高同步让位**，使「文本区最小 + 其余实占」在两态都恰好
 *   = [InputCardMinHeight]（68+64 = 30+102 = 132）⇒ 卡永不比额度高，动作条永不落到裁剪外
 *   （[CardChromeHeight] 注里那条真机缺陷的防复发条款）。
 */
@Composable
private fun ComposerForm(
    run: Run,
    draft: String,
    paused: Boolean,
    placeholder: String,
    onDraftChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onMain: () -> Unit,
    models: List<ModelProfile>,
    selectedModelId: String?,
    onModelSelect: (String) -> Unit,
    cardMaxHeight: Dp,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    var focused by remember { mutableStateOf(false) }
    /** 模型选择行是否展开：随 `run.id` 记忆，切运行不复用上一场的展开态（同 [draft] 的宿主口径）。 */
    var picking by remember(run.id) { mutableStateOf(false) }
    val model = selectedModelOf(models, selectedModelId)
    /**
     * 选择行的**唯一**渲染判据（高度记账与正文条件必须同源，否则会出现「记了 38dp 却没画行」或反之）：
     * 非 null＝该画这一行。取 `model` 是因为空清单（首帧）没有可展示的选中项；`!paused` 是因为那颗
     * 触发键在暂停态禁用——留着展开行等于绕过禁用改选中态。
     */
    val pickerModel: ModelProfile? = if (picking && !paused) model else null
    // 展开态下，卡内除文本区以外的实占多出选择行（[ModelPickerRowHeight]）
    val chromeHeight = CardChromeHeight + if (pickerModel != null) ModelPickerRowHeight else 0.dp
    // 文本区的最小高档位随展开态降 38dp，保持「最小内容 = 卡最小高」这条不变式
    val areaMinHeight = if (pickerModel != null) TextAreaMinHeightPicking else TextAreaMinHeight
    // 文本区的上限要从卡高额度里扣掉卡内其余纵向实占（[CardChromeHeight]），否则长草稿会把
    // 动作条挤出卡外——真机腿第十跑实测缺陷，见该常量注。
    val areaMaxHeight = (cardMaxHeight - chromeHeight).coerceAtLeast(areaMinHeight)

    Column(
        modifier = modifier
            .heightIn(min = InputCardMinHeight, max = cardMaxHeight)
            .clip(FormShape)
            .background(colors.surface, FormShape)
            .border(1.dp, if (focused) colors.limeLine else colors.borderStrong, FormShape)
            .padding(start = 13.dp, top = 8.dp, end = 4.dp, bottom = 6.dp)
    ) {
        BasicTextField(
            value = draft,
            onValueChange = onDraftChange,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = areaMinHeight, max = areaMaxHeight)
                .verticalScroll(rememberScrollState())
                .onFocusEvent { focused = it.isFocused },
            enabled = !paused,
            textStyle = ComposerInputStyle.copy(color = if (paused) colors.text3 else colors.text),
            cursorBrush = SolidColor(colors.lime),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { onSubmit() }),
            decorationBox = { inner ->
                if (draft.isEmpty()) {
                    Text(
                        text = placeholder,
                        color = colors.text3,
                        style = ComposerInputStyle,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                inner()
            }
        )
        // 展开的模型单选行（本批新增）：文本区下方、动作条上方——贴着触发它的那颗选择器
        if (pickerModel != null) {
            ModelPickerRow(
                models = models,
                selectedId = pickerModel.id,
                onPick = { id ->
                    onModelSelect(id)
                    picking = false
                }
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            ComposerMainButton(run = run, onClick = onMain)
            Spacer(modifier = Modifier.weight(1f))
            // 清单未到值（首帧）时整件不渲染，动作条即重构批的原排版；暂停态输入链禁用，本件同档
            if (model != null) {
                ModelSelector(
                    model = model,
                    expanded = picking,
                    enabled = !paused,
                    onClick = { picking = !picking }
                )
            }
            // js 的 `.send-btn.is-ready` 只看 `draft.trim()`（:792）；暂停态整条输入链禁用（见文件头偏差 1）
            SendButton(ready = draft.isNotBlank(), paused = paused, onClick = onSubmit)
        }
    }
}

/**
 * 动作条上那颗紧凑模型选择器（2026-12-18 模型接入批；蓝本**无此件**，README §5 行 21）。
 *
 * 形制全部取本文件已有的档位，不新增视觉体系：高 34dp＝[SendButton] 同档（行高由 44dp 的
 * [ComposerMainButton] 决定，故本件不抬高动作条）、圆角 [SendShape]（= `--send-btn` 的 r11）、
 * 底 surface-2 / 描边 border（展开态升 surface-3 / border-strong，即 `.tool-chip.is-on` 的三处变化）、
 * 文字 [ModelChipStyle]（= `.quick-reply` 的 10.5 / W500）、按压缩放 0.96（与 `ToolChip` 同值）。
 * 宽度上限 [ModelChipMaxWidth] + 短名 `Ellipsis`：模型名是数据，长名不得把发送键挤出屏外。
 *
 * [enabled] 只有一条为假的来源——运行暂停。暂停态整条输入链禁用（见文件头偏差 1），
 * 本件同档：置灰 + 不可点，**不隐藏**（隐藏会让「当前模型」这一显示信息在恢复后凭空换值）。
 */
@Composable
private fun ModelSelector(
    model: ModelProfile,
    expanded: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 0.96f)
    val foreground = when {
        !enabled -> colors.text3
        expanded -> colors.text
        else -> colors.text2
    }

    Row(
        modifier = modifier
            .then(press.modifier)
            .height(34.dp)
            .widthIn(max = ModelChipMaxWidth)
            .clip(SendShape)
            .background(if (expanded) colors.surface3 else colors.surface2, SendShape)
            .border(1.dp, if (expanded) colors.borderStrong else colors.border, SendShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick
            )
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SoforgeIcon(name = RunCopy.MODEL_ICON, size = 13.dp, tint = foreground)
        Text(
            text = model.short,
            color = foreground,
            style = ModelChipStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        // 注册表没有 chevron-up，靠 180° 旋转表达两态（与 `RunConfigBar` 那颗 chevron 同一处理）
        SoforgeIcon(
            name = RunCopy.MODEL_CHEVRON,
            modifier = Modifier.rotate(if (expanded) 180f else 0f),
            size = 11.dp,
            tint = colors.text3,
            contentDescription = if (expanded) RunCopy.MODEL_COLLAPSE_DESC else RunCopy.MODEL_EXPAND_DESC
        )
    }
}

/**
 * 展开态的模型单选行：横向滚动的 [ToolChip] 序列（`design/mobile` 的 `.tool-chip` 已由
 * A 组件编码，此处零新增行壳）。行 `top` 内距 6 与 [ModelPickerRowHeight] 的记账值同源。
 *
 * 单选语义：点任意一枚即上抛 [onModelSelect] 并收起（与 `RunConfigBar` 的环境行同一交互），
 * 故 [ModelPickerRow] 不自己持选中态——选中 id 的唯一真相在屏侧（[ComposerForm] 的 `selectedModelId`）。
 * 卡片右内距只有 4dp，故行右给 9dp 内距，使滚动到底时末枚胶囊与卡边的视觉间距≈左侧的 13dp。
 */
@Composable
private fun ModelPickerRow(
    models: List<ModelProfile>,
    selectedId: String,
    onPick: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(top = 6.dp, end = 9.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        models.forEach { model ->
            ToolChip(
                label = model.name,
                icon = RunCopy.MODEL_ICON,
                selected = model.id == selectedId,
                onClick = { onPick(model.id) }
            )
        }
    }
}

/** `.send-btn`（:309-315）：34×34 r11，空串禁用（同 [isReady] 的 `draft.trim()` 判据），有内容换 lime。 */
@Composable
private fun SendButton(ready: Boolean, paused: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val press = rememberPress(pressedScale = 0.92f)
    val enabled = ready && !paused
    val background = if (enabled) colors.lime else colors.surface3
    val tint = if (enabled) colors.limeInk else colors.text3

    Box(
        modifier = modifier
            .then(press.modifier)
            .size(34.dp)
            .clip(SendShape)
            .background(background, SendShape)
            .clickable(
                interactionSource = press.interactionSource,
                indication = null,
                enabled = enabled,
                onClick = onClick
            ),
        contentAlignment = Alignment.Center
    ) {
        SoforgeIcon(name = RunCopy.COMPOSER_SEND_ICON, size = 17.dp, tint = tint)
    }
}

/**
 * `.paused-banner`（:316-322）：surface-2 底 + border-strong 顶边、15dp sky 图标、
 * 尾部「恢复运行」走 `composer-main`（js `:785` 的 `data-action="composer-main"`）。
 *
 * js 的正文恒是那句静态串；[note] 非空时改用它（1130 B1 的恢复指引），
 * 这是对原型的**有意扩面**而非照抄偏差，登记在 README §5。
 */
@Composable
internal fun PausedBanner(
    onResume: () -> Unit,
    /**
     * 1130 B1：进程重启后从归档恢复的运行带「下一步做什么」（`Run.nextAction`，数据串由
     * [com.soforge.mobile.core.longtask.reconcileArchive] 生成）。非空时顶掉静态文案；
     * 形制与 `RunStep.Summary.desc` 同类（数据串走模型，chrome 串仍归 `RunCopy`）。
     */
    note: String? = null,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.borderStrong
    val press = rememberPress(pressedScale = 1f)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
            }
            .background(colors.surface2)
            .padding(horizontal = 18.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SoforgeIcon(name = RunCopy.PAUSED_ICON, size = 15.dp, tint = colors.sky)
        Text(
            text = note?.takeIf { it.isNotBlank() } ?: RunCopy.PAUSED_BODY,
            modifier = Modifier.weight(1f),
            color = colors.text2,
            style = BannerStyle,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = RunCopy.PAUSED_ACTION,
            modifier = Modifier
                .then(press.modifier)
                .clip(BannerActionShape)
                .clickable(
                    interactionSource = press.interactionSource,
                    indication = null,
                    onClick = onResume
                )
                .padding(horizontal = 2.dp, vertical = 5.dp),
            color = colors.accentText,
            style = BannerActionStyle,
            maxLines = 1
        )
    }
}
