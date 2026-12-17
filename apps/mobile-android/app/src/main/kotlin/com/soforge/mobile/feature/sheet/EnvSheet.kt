package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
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
import com.soforge.mobile.core.designsystem.component.rememberPress
import com.soforge.mobile.core.designsystem.icon.SoforgeIcon
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.EnvId
import com.soforge.mobile.core.model.EnvProfile
import com.soforge.mobile.core.model.EnvStatus
import com.soforge.mobile.core.model.EnvTestResult
import com.soforge.mobile.core.model.EnvTestState
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState
import kotlinx.coroutines.launch

/**
 * 运行环境 Sheet（§6.3 批 3「设置链」五型之一；蓝本
 * `design/mobile/js/sheets.js:176-200` 的 `envSheet` + `endHtml`，动作
 * `js/core.js:454-466` 的 `testEnv`；样式 `design/mobile/styles-pages.css:76 / 85 / 96-103 / 115-132 / 402 / 407-408`、
 * `styles-create.css:77-82`、`styles-run.css:96-98`、`styles.css:423-433 / 437-440`）。
 *
 * 签名与批 1 / 批 2 逐字同形。本型是 12 型里**唯一带 `spec.focus`** 的（[SheetSpec.env] 的
 * `focusEnvId`，`SheetSpec.kt:77`），常规档。
 *
 * 与蓝本的对位：
 * · `icon: 'server'` / `iconCls: 'sky'` / `kicker: 'ENVIRONMENTS'`（`:188`）→ 图标名 `server` +
 *   [Tone.Sky]；`label` 无 Compose 槽（批 1 的 C-5）。
 * · 四枚 `.sheet-option` 来自 `ENVS.map`（`:191-195`）→ [SoforgeRepository.envs]；
 *   本型**没有** `is-selected`、也**没有** `.radio-dot`（与 [PolicySheet] / [WorkspaceSheet] 的唯一结构差），
 *   末尾槽放 `.sheet-option-end`（`flex: none` + gap 4，pages:130）内的状态件。
 * · `.sheet-option-title.mono-title`（`:193` + pages:402）＝等宽 11.5 / -0.01em，字重仍取
 *   `.sheet-option-title` 的 600（:128）→ [MonoTitleStyle]。
 * · `endHtml`（`:178-186`）的三态**优先于**常态，且判定键是 `test.id === env.id`（同屏只有一枚在测）
 *   → 本文件的 [envPillTone] / [envPillLabel]；`EnvTestState.Idle` 与「无测试」同路（js 的
 *   三条 `if` 都不命中即落常态），故两处 `else` 都吃 [EnvProfile.statusLabel] 与 `status` 档。
 * · 常态 tone：`online` → `data-tone="done"` + check，其余 → `amber` + shield（`:184-185`），
 *   与设置页 `internal fun envToneOf` 同值——本文件按 §6.2 就地复刻（见 [envPillTone]）。
 * · 动作 `test-env`（`core.js:454-466`）＝环境缺失 return / **testing 中忽略点击** / 置 testing /
 *   650ms / 置 ok｜limited / toast。前一步由 [EnvId] 闭集消除；单飞闸门在 [onTest]；
 *   650ms 与 ok/limited 判定都在 [SoforgeRepository.testEnv] 内（`DemoRepository.kt:519-533`），
 *   本屏不再自计时。
 * · footer 单枚 `.btn-secondary.btn-block`（`:198`）→ `sheets.close()`。
 * · `spec.focus` 非空 → 该行的**高亮环**（`EnvOptionRow` 的 `focused` 参数），按 §9 Q-12 的推荐档「打开并高亮该项」
 *   落地；`EnvId.fromWire` 对未知串返回 null，即不高亮（与 js 的 `focus` 无人消费同样不崩）。
 *
 * 与蓝本的落差（延续 C 编号；本文件占 C-29…C-32）：
 * · C-29：紧凑状态胶囊**就地复刻**（[EnvStatusPill]）。A 组件 [com.soforge.mobile.core.designsystem.component.StatusPill]
 *   把 `height(24.dp)` / 内距 9 / 图标 12 / `type.pill` 10.5 全写死且无尺寸形参，
 *   而 pages:407-408 在 `.sheet-option-end` 下要 22 / 7 / 11 / 9.5 四档——modifier 改不动字号与内距。
 *   ⇒ 请 D 棒给 `StatusPill` 加 `compact` 档（或四个尺寸形参），本文件的复刻件即可删。
 * · C-30：`focus` 只做高亮、**不做滚动定位**。蓝本同样没有滚动（`buildSheet` 调 `envSheet(keep)` 时
 *   丢弃 `focus`，见 §8 D-08），但 §9 Q-12 的推荐档写了「滚动/高亮」；Compose 侧要真滚动需要
 *   `SheetScaffold` 暴露内容区的 `ScrollState`（`SheetScaffold.kt:149` 的
 *   `verticalScroll(rememberScrollState())` 是内联的）→ 本棒不改 A 组，
 *   并留 TODO；另外 CSS `outline` 画在框外，Compose [border] 画在框内，高亮环与 1px 边框重叠。
 * · C-31：`testEnv` 的 `reading`（`24ms · 队列空闲` / `11ms · 模型可用` / 受限提示）**被丢弃**——
 *   js 只把它送进 toast（`core.js:463-465`），Sheet 正文从不显示；Toast 面在统一签名里不可达
 *   （批 1 的 C-4）。同理 `envTest` 的复位靠组合生命周期（Sheet 关闭即整棵子树离开组合，
 *   等价于 `openSheet`/`closeSheet` 清 `state.ui.envTest`，`core.js:343/347`），
 *   且进行中的测试会随作用域取消——**比 js 更严**（js 的定时器在关层后仍会写完 state.ui.envTest）。
 * · C-32：首帧 [EnvProfile] 列表未到 → 正文只有 lead 与 note、无环境行；js 的 `ENVS` 是同步常量。
 *   与 [AccountSheet] 的 C-25 同族。
 * · 屏内中文文案未入 `res/values/strings.xml`（工单第 4 条），集中在 [EnvCopy]。
 */
@Composable
fun EnvSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val envs by repository.envs().collectAsStateWithLifecycle(emptyList())
    val scope = rememberCoroutineScope()
    // state.ui.envTest（core.js:454-466）——自持态，随组合销毁复位（C-31）
    var envTest by remember { mutableStateOf<EnvTestResult?>(null) }
    val focusedEnvId = EnvId.fromWire(spec.focus)

    val onTest: (EnvId) -> Unit = { id ->
        // js: if (envTest && envTest.status === 'testing') return —— 全局单飞，不区分点了哪枚
        // 读点放在闸门里（而非组合期快照），否则连点会拿旧值放行第二个 650ms
        if (envTest?.state != EnvTestState.Testing) {
            scope.launch {
                envTest = EnvTestResult.testing(id)
                envTest = repository.testEnv(id)
            }
        }
    }

    SheetScaffold(
        title = EnvCopy.TITLE,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = EnvCopy.KICKER,
        icon = EnvCopy.ICON,
        tone = Tone.Sky,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            Btn(
                text = EnvCopy.DONE,
                onClick = { sheets.close() },
                variant = BtnVariant.Secondary,
                block = true,
                minHeight = BlockBtnMinHeight
            )
        }
    ) {
        SheetLead(EnvCopy.LEAD)

        SheetOptions {
            envs.forEach { env ->
                EnvOptionRow(
                    env = env,
                    testState = envTest?.state?.takeIf { envTest?.envId == env.id },
                    focused = focusedEnvId != null && env.id == focusedEnvId,
                    onClick = { onTest(env.id) }
                )
            }
        }

        PolicyNote(EnvCopy.NOTE)
    }
}

/** 本屏文案（工单第 4 条：不入 strings.xml）。逐字取自 `sheets.js:176-200`。 */
private object EnvCopy {
    const val KICKER = "ENVIRONMENTS"
    const val TITLE = "运行环境"
    const val ICON = "server"
    const val LEAD = "点击任意环境即可测试连通性与鉴权。发布通道处于受限模式，只允许已授权类目写入草稿箱。"

    /** testing 臂（`:180`）：`.step-meta` 内的文字，spinner 在前。 */
    const val TESTING_LABEL = "连接中"

    /** ok / limited 臂（`:181-182`）的标签——测试态不显示 `statusLabel`。 */
    const val OK_LABEL = "正常"
    const val LIMITED_LABEL = "受限"

    /** 两档胶囊的图标（`:181-185`）。 */
    const val OK_ICON = "check"
    const val LIMITED_ICON = "shield"

    /** `.policy-note`（`:197`）：图标是 `shield`（本型不是 info）。 */
    const val NOTE_ICON = "shield"
    const val NOTE = "测试只检查连通性与鉴权，不会提交采样任务，也不会写入任何文件。"

    const val DONE = "完成"
}

/** `.sheet-footer .btn-block { min-height: 47px }`（pages:76）；`button:focus-visible` 环 2px（styles.css 根面）。 */
private val BlockBtnMinHeight = 47.dp
private val FocusRingWidth = 2.dp

/** `.sheet-option` r15 / `.policy-note` r12（pages:117 / :96-99）；`.option-icon` 在 Sheet 内 r11（:126）。 */
private val NoteShape = RoundedCornerShape(12.dp)
private val OptionShape = RoundedCornerShape(15.dp)
private val OptionIconShape = RoundedCornerShape(11.dp)

/** `.sheet-option-title` 12.5 / 1.4 / 600（:128）+ `.mono-title` 11.5 / -0.01em（:402）；`.sheet-option-sub` 10.5 / 1.5（:129）。 */
private val MonoTitleStyle = TextStyle(
    fontSize = 11.5.sp,
    lineHeight = 17.5.sp,
    fontWeight = FontWeight.W600,
    fontFamily = KairoMono,
    letterSpacing = (-0.01).em
)
private val OptionSubStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)

/** `.step-meta`（run:96-98）：mono 9 / text-3；`.status-pill` 在 Sheet 内 9.5 / 0.01em（:407）。 */
private val StepMetaStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)
private val CompactPillStyle = TextStyle(fontSize = 9.5.sp, fontWeight = FontWeight.W600, letterSpacing = 0.01.em)

/** `.policy-note` 11 / 1.55（pages:96-98）。 */
private val PolicyStyle = TextStyle(fontSize = 11.sp, lineHeight = 17.sp)

/**
 * 测试态覆盖常态（js `endHtml` 的 `:179-186`）：ok → done、limited → amber，
 * 其余（无测试 / idle）按 [EnvProfile.status]。设置页 `internal fun envToneOf(status)`
 * 同值，§6.2 不允许跨 feature import，故本文件留一份。
 */
private fun envPillTone(status: EnvStatus, testState: EnvTestState?): Tone = when (testState) {
    EnvTestState.Ok -> Tone.Done
    EnvTestState.Limited -> Tone.Amber
    else -> if (status == EnvStatus.Online) Tone.Done else Tone.Amber
}

/** 测试态换短标签（「正常」/「受限」），常态用数据里的 `statusLabel`（`:184-185`）。 */
private fun envPillLabel(statusLabel: String, testState: EnvTestState?): String = when (testState) {
    EnvTestState.Ok -> EnvCopy.OK_LABEL
    EnvTestState.Limited -> EnvCopy.LIMITED_LABEL
    else -> statusLabel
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
 * 一枚环境行（`:191-195`）。结构与 `PolicySheet.kt` 的 `PolicyOption` 同族但**无选中态、无 radio-dot**：
 * `is-selected` 的 border/渐变都不参与，故底色恒取 `.sheet-option` 的 `--surface-2`（pages:118），
 * `:active` scale 0.988 仍生效（:121）。
 *
 * [focused]＝§9 Q-12 的高亮腿（`sheet.open({type:'env', focus})`，`core.js:386`）；
 * 只加 2dp [Modifier.border] 环，**不滚动**（见文件头 C-30）。
 * TODO(D 棒): `SheetScaffold` 暴露内容区 `ScrollState` 后，用 `animateScrollTo` 定位到本行。
 */
@Composable
private fun EnvOptionRow(
    env: EnvProfile,
    testState: EnvTestState?,
    focused: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val shape = OptionShape
    val press = rememberPress(0.988f)
    val tone = envPillTone(env.status, testState)

    Row(
        modifier = modifier
            .fillMaxWidth()
            .then(press.modifier)
            .clip(shape)
            .background(colors.surface2, shape)
            .border(1.dp, colors.border, shape)
            .then(
                if (focused) Modifier.border(FocusRingWidth, colors.focusRing, shape) else Modifier
            )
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
            SoforgeIcon(name = env.icon, size = 16.dp, tint = colors.text2)
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = env.name,
                color = colors.text,
                style = MonoTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = env.desc,
                modifier = Modifier.padding(top = 2.dp),
                color = colors.text3,
                style = OptionSubStyle
            )
        }

        // `.sheet-option-end`（pages:130）：flex none + gap 4
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (testState == EnvTestState.Testing) {
                StepSpinner()
                Text(text = EnvCopy.TESTING_LABEL, color = colors.text3, style = StepMetaStyle)
            } else {
                EnvStatusPill(
                    label = envPillLabel(env.statusLabel, testState),
                    tone = tone,
                    icon = if (tone == Tone.Done) EnvCopy.OK_ICON else EnvCopy.LIMITED_ICON
                )
            }
        }
    }
}

/**
 * 紧凑状态胶囊（pages:407-408 覆盖 styles.css:423-428：22dp / 内距 7 / 图标 11 / 9.5px）。
 * A 组件 `StatusPill` 无尺寸形参 → 本文件复刻，见文件头 C-29。三件套仍走 [toneOf]，与 A 组同源。
 */
@Composable
private fun EnvStatusPill(label: String, tone: Tone, icon: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val shapes = SoforgeTheme.shapes
    val spec = colors.toneOf(tone)
    val pill = shapes.pill

    Row(
        modifier = modifier
            .height(22.dp)
            .clip(pill)
            .background(spec.container, pill)
            .border(1.dp, spec.line, pill)
            .padding(horizontal = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        SoforgeIcon(name = icon, size = 11.dp, tint = spec.text)
        Text(text = label, color = spec.text, style = CompactPillStyle, maxLines = 1)
    }
}

/**
 * `.spinner`（styles.css:437-440）：12dp 环 / 1.7 描边 / 缺角取 `--accent-text`。
 * 与 `feature/run/StepItem.kt:140-152` 同形制（§6.2 就地复刻），`animation: spin 0.8s` 的旋转
 * 沿用同一口径**未移植**——本屏它在 650ms 后整枚消失，旋转缺席不影响判定。
 */
@Composable
private fun StepSpinner(modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Canvas(modifier = modifier.size(12.dp)) {
        val stroke = Stroke(width = 1.7.dp.toPx())
        drawArc(color = colors.borderStrong, startAngle = 0f, sweepAngle = 260f, useCenter = false, style = stroke)
        drawArc(color = colors.accentText, startAngle = -80f, sweepAngle = 100f, useCenter = false, style = stroke)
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
            name = EnvCopy.NOTE_ICON,
            modifier = Modifier.padding(top = 1.5.dp),
            size = 14.dp,
            tint = colors.text3
        )
        Text(text = text, color = colors.text2, style = PolicyStyle)
    }
}
