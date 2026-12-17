package com.soforge.mobile.feature.sheet

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
import com.soforge.mobile.core.designsystem.icon.SoforgeIcons
import com.soforge.mobile.core.designsystem.theme.KairoMono
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme
import com.soforge.mobile.core.designsystem.theme.toneOf
import com.soforge.mobile.core.model.ArtifactPreview
import com.soforge.mobile.core.model.ArtifactType
import com.soforge.mobile.core.model.DiffFile
import com.soforge.mobile.core.model.DiffSign
import com.soforge.mobile.core.model.DocBlock
import com.soforge.mobile.core.model.GenFrame
import com.soforge.mobile.core.model.PreviewKind
import com.soforge.mobile.core.model.Tone
import com.soforge.mobile.core.state.SoforgeUiState
import com.soforge.mobile.navigation.SoforgeNav

/**
 * 产物 Sheet（§6.3 批 2「内容链」三型之一；蓝本 `design/mobile/js/sheets.js:72-93` 的
 * `artifactSheet` + `:34` 的 `toneOfType` + `:79` 的 `tall: true`，样式
 * `design/mobile/styles-pages.css:85-113 / 145-151 / 154-167 / 169-208`、
 * `design/mobile/styles-home.css:266-273 / 338-358`、`design/mobile/styles-run.css:127-137 / 144-161`）。
 *
 * 签名与批 1 四文件逐字同形（C 组工单的统一形参表），实体按 [SheetSpec.id] 在本屏内解析。
 * 本型是**批 2 的两枚 tall 之一**（实测只有 `artifact` / `preset` 给 `tall: true`，
 * `sheets.js:79` / `:101`）→ [SheetScaffold] 传 `tall = true`（`SoforgeSheetHost.kt:40-41` 的分派表要求）。
 *
 * 与蓝本的对位：
 * · `icon: typeIcon(a.type)` + `iconType: toneOfType(a.type)`（`:79`）→ [SoforgeIcons.typeIcon]
 *   按 [com.soforge.mobile.core.model.ArtifactType.wire] 取值；色族就地建表（本文件末 [toneOfType]，
 *   全仓无 Kotlin 等价物：`SoforgeIcons.typeIcon` 只给图标名，`Tone.kt` 只给 tone→三件套）。
 * · kicker `kindLabel + ' · ' + a.filename`（`:79`）；title `a.title`；`label: '产物：' + a.title`
 *   是 aria，无 Compose 槽（同批 1 的 C-5 口径）。
 * · `.artifact-info`（`:81-85`，CSS `:154-155` + `styles-home.css:266-273`）＝徽标 + mono 元信息 +
 *   `.run-chip`（`:406` 的 `margin-left: auto` → 右侧 `Box(weight 1f)` 右对齐）；
 *   芯片条件渲染：js 的 `run ? … : ''` 看的是 `state.runs[a.runId]`，与 [ArtifactType] 无关。
 * · `.artifact-preview`（`:86`，CSS `:156-163`）＝[PreviewHead] + 按 [ArtifactPreview] 五变体分流的正文，
 *   即 §9 Q-01 的结构化降级（`galleryHtml→网格占位` / `docPreview→段落块` / `tablePreview→行表` /
 *   `codeView→代码块` / `diffHtml→diff 行表`）。**不写 HTML 解析器**：seed 侧已是结构化
 *   （`core/data/seed/ArtifactSeed.kt:10` 自陈「在生成期解析」），本屏只渲染。
 * · 图片型的 `.sheet-help`（`:87`，条件 `a.type === 'image'`，不是 `previewKind`）。
 * · footer `.sheet-footer-row` 两枚（`:88-91`）＝复制路径 / 导出文件，度量 45dp + 12.5sp（CSS `:77-78`）。
 *
 * 动作口径（对 `js/app.js:73-74`）：
 * · `copy-artifact-path` → [SoforgeRepository.artifactPathOf] + [LocalClipboardManager]
 *   （js `F.copyArtifactPath` 取的是 `a.path`，`flows2.js:687-690`，与 `artifactPathOf` 同源）；
 *   js 复制成功后发 Toast「已复制文件路径」，本屏发不出（`showToast` 在 `SoforgeUiStateHolder`，
 *   工单给的是 [SoforgeUiState] 值；且 `res/values/strings.xml` 属 A 组不得改）→ 同批 1 的 C-4。
 * · `export-artifact` → **占位**：§9 Q-10 尚未拍板（「建议先占位（真接口未定），避免把演示数据
 *   导出成『看起来像功能』」），而本屏也没有 SAF 发起点。数据腿已在契约上（
 *   [SoforgeRepository.artifactExportRequest]），拍板后只需把 `enabled` 打开并接
 *   `ActivityResultContracts.CreateDocument`（回报偏差 C-15）。
 *
 * 与蓝本的落差（延续批 1 的 C 编号，本批三文件占 **C-14…C-23**，本文件占 C-14…C-19）：
 * · C-14：契约**没有**「单枚产物」订阅面（§4.9 只有 `artifacts()` / `artifactsOf(runId)`）→
 *   从 [SoforgeRepository.artifacts] 列表反查；「到数据」的判据沿用批 1 的**列表非空**代理，
 *   故 `spec.id` 为悬空引用且列表非空时，关层分支仍能命中。
 * · C-15：导出键按 Q-10 取占位（`enabled = false`）。`Btn.kt:97-99` 登记的既有缺口——全仓 CSS
 *   无 `.btn[disabled]` 观感 → **只拦点击、不改配色**，视觉上与可用档同形。
 * · C-16：BtnRow 没有 `enabled` 形参，而本屏右枚要落禁用态 → 不复用 BtnRow，改为自己铺等分两枚
 *   （复刻它的度量：Row gap 8 + `Modifier.weight(1f)` + minHeight 45 + `type.buttonSmall`），
 *   **不改 A 组文件**。D 棒若把 `enabled` 加进 BtnRow，本屏即可换回 BtnRow。
 * · C-17：`.table-preview` 的 `min-width: 330px` + `overflow-x: auto`（CSS `:194-195`）未落地——
 *   无界宽度下 `weight` 不成立，故列按视口等分、正文允许换行。
 * · C-18：diff 行取 `horizontalScroll`（CSS `:144` 的 `overflow-x: auto` + `white-space: pre`），
 *   但 Compose 的行宽只到内容宽度，`add` / `del` 的底色**不铺满视口**（CSS 的块级行会铺满）。
 * · C-19：`.sheet-help` 内的 `ic('info')` 在 CSS 侧无 `.sheet-help .ic` 覆写 → 落全局
 *   `.ic { width: 20px; display: block }`（styles.css:210-213），即**图标独占一行且比正文大近一倍**。
 *   本屏按字面移植；若要改成行内 12dp，属设计面口径变更（§8 只登记、不擅改）。
 * · 其余同批 1 共用落差：`if (!a) return ''` 与「动作前先 `closeSheet`」的时序差（C-1 / C-2），
 *   Toast 不可达（C-4），aria-label 无槽（C-5）。
 */
@Composable
fun ArtifactSheet(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiState,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val clipboard = LocalClipboardManager.current
    val artifacts by repository.artifacts().collectAsStateWithLifecycle(emptyList())
    val runs by repository.runs().collectAsStateWithLifecycle(emptyList())
    val presets by repository.presets().collectAsStateWithLifecycle(emptyList())

    // js `K.findArtifact(sheet.id)`（:73）；C-14 的列表反查
    val artifact = artifacts.firstOrNull { it.id == spec.id }
    val arrived = artifacts.isNotEmpty()
    LaunchedEffect(artifact, arrived) {
        if (arrived && artifact == null) sheets.close()
    }
    if (artifact == null) return

    // js `state.runs[a.runId]`（:75，可缺）与 `K.presetOf(a.agent)`（:76，恒有回落 PRESETS[0]）
    val run = runs.firstOrNull { it.id == artifact.runId }
    val agentIcon = (presets.firstOrNull { it.id == artifact.agent } ?: presets.firstOrNull())?.icon

    SheetScaffold(
        title = artifact.title,
        onClose = { sheets.close() },
        modifier = modifier,
        kicker = kindLabelOf(artifact.previewKind) + ArtifactCopy.SEP + artifact.filename,
        icon = SoforgeIcons.typeIcon(artifact.type.wire),
        tone = toneOfType(artifact.type),
        tall = true,
        closeDescription = stringResource(R.string.sheet_close_aria),
        footer = {
            // C-16：不用 BtnRow（它没有 enabled 形参），本屏自己铺等分两枚。
            val type = SoforgeTheme.typography
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Btn(
                    text = ArtifactCopy.COPY_PATH,
                    onClick = {
                        val path = repository.artifactPathOf(artifact.id)
                        if (path != null) clipboard.setText(AnnotatedString(path))
                    },
                    modifier = Modifier.weight(1f),
                    variant = BtnVariant.Secondary,
                    icon = ArtifactCopy.COPY_ICON,
                    minHeight = FooterBtnMinHeight,
                    textStyle = type.buttonSmall
                )
                Btn(
                    text = ArtifactCopy.EXPORT,
                    // C-15：Q-10 未拍板 → 占位。拍板后的接线点即本回调，数据腿是
                    // `repository.artifactExportRequest(artifact.id)`（filename + mime + text）。
                    onClick = { },
                    modifier = Modifier.weight(1f),
                    variant = BtnVariant.Primary,
                    icon = ArtifactCopy.EXPORT_ICON,
                    enabled = false,
                    minHeight = FooterBtnMinHeight,
                    textStyle = type.buttonSmall
                )
            }
        }
    ) {
        ArtifactInfo(
            badgeText = artifact.typeLabel,
            badgeTone = toneOfType(artifact.type),
            meta = artifact.size + ArtifactCopy.SEP + artifact.meta,
            runIcon = agentIcon,
            runTitle = run?.title,
            onOpenRun = {
                run?.let { SoforgeNav.openRun(navController, sheets, it.id) }
            }
        )
        ArtifactPreviewBox(
            name = artifact.filename,
            // js `C.previewHead(a.filename, `${a.meta} · ${a.size}`)`（:86）——注意与上面
            // `.artifact-info .meta` 的**次序相反**（那枚是 size · meta），照抄不统一。
            meta = artifact.meta + ArtifactCopy.SEP + artifact.size,
            preview = artifact.preview
        )
        if (artifact.type == ArtifactType.Image) {
            SheetHelp(ArtifactCopy.IMAGE_HELP)
        }
    }
}

/** 屏内中文文案与图标名（逐字取自 `artifactSheet`；未入 `res/values/strings.xml`，见回报 C-22 同批口径）。 */
private object ArtifactCopy {
    /** `kindLabel + ' · ' + a.filename` 与 `a.size + ' · ' + a.meta` 的连接串（`:79 / :83`）。 */
    const val SEP = " · "

    /** `.sheet-help` 正文（`:87`），其前置图标 `ic('info')`。 */
    const val IMAGE_HELP = "原型内是占位画面，导出的 JSON 是这一组图的出图清单（提示词、比例、序号）。"
    const val HELP_ICON = "info"

    /** footer 两枚（`:89-90`）。 */
    const val COPY_PATH = "复制路径"
    const val COPY_ICON = "copy"
    const val EXPORT = "导出文件"
    const val EXPORT_ICON = "download"

    /** `.diff-file` 的文件图标（data.js:55 `ic('file')`）。 */
    const val DIFF_ICON = "file"

    /** `diffHtml` 的删除计数前缀（data.js:55 的 `−` 是 **U+2212**，不是 ASCII 连字符）。 */
    const val DEL_SIGN = "−"

    /** `docPreview` 的 meta / foot 分隔符（content.js:178 / :182 的 `<i>·</i>` 与 `<span>·</span>`）。 */
    const val DOC_SEP = "·"
}

/** `.sheet-footer-row .btn { min-height: 45px }`（styles-pages.css:77）。 */
private val FooterBtnMinHeight = 45.dp

/** 圆角档位：`.artifact-type-badge` r6（home:267）/ `.gen-tile` r13（home:343）/
 *  `.artifact-preview` r16（pages:156）/ `.doc-callout` r12（pages:185）/ `.run-chip` r9（pages:146）。 */
private val BadgeShape = RoundedCornerShape(6.dp)
private val TileShape = RoundedCornerShape(13.dp)
private val PreviewShape = RoundedCornerShape(16.dp)
private val CalloutShape = RoundedCornerShape(12.dp)
private val ChipShape = RoundedCornerShape(9.dp)

/** `.artifact-info .meta`：mono 9 / text-3（pages:155）。 */
private val InfoMetaStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)

/** `.artifact-type-badge`：mono 8.5 / W500 / 0.04em（home:266-269）。 */
private val BadgeStyle = TextStyle(
    fontSize = 8.5.sp,
    fontWeight = FontWeight.W500,
    fontFamily = KairoMono,
    letterSpacing = 0.04.em
)

/** `.artifact-preview-head` mono 9（pages:157-161），`b` 是 W500 + text-2（:162）。 */
private val HeadNameStyle = TextStyle(fontSize = 9.sp, fontWeight = FontWeight.W500, fontFamily = KairoMono)
private val HeadMetaStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)

/** `.gen-tile em`：mono 8 / 0.03em / text-2（home:351-353）；figcaption 两列 10·W600 与 mono 8.5（:355-357）。 */
private val TileLabelStyle = TextStyle(fontSize = 8.sp, fontFamily = KairoMono, letterSpacing = 0.03.em)
private val CaptionTitleStyle = TextStyle(fontSize = 10.sp, fontWeight = FontWeight.W600)
private val CaptionSubStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono)

/** `.doc-meta` mono 8.5 / 0.03em（pages:170-173）；`h2` 18 / 25 / W700 / -0.025em（:176）；
 *  `h3` 12.5 / 19 / W700（:177）；`p` 11.5 / 1.72（:178）。 */
private val DocMetaStyle = TextStyle(fontSize = 8.5.sp, lineHeight = 13.sp, fontFamily = KairoMono, letterSpacing = 0.03.em)
private val DocTitleStyle = TextStyle(fontSize = 18.sp, lineHeight = 25.sp, fontWeight = FontWeight.W700, letterSpacing = (-0.025).em)
private val DocSubHeadingStyle = TextStyle(fontSize = 12.5.sp, lineHeight = 19.sp, fontWeight = FontWeight.W700)
private val DocParagraphStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 20.sp)

/** `.doc-callout` 11.5 / 1.65（:184-189）。 */
private val CalloutTitleStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 19.sp, fontWeight = FontWeight.W600)
private val CalloutBodyStyle = TextStyle(fontSize = 11.5.sp, lineHeight = 19.sp)

/** `.table-cap` mono 9（home:358）；`th` mono 8 / W500 / 0.06em / uppercase（pages:196-199）。
 *  CSS 的 `text-transform: uppercase` 对既有中文无操作，故不转换。 */
private val TableCapStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)
private val TableHeadStyle = TextStyle(
    fontSize = 8.sp,
    fontWeight = FontWeight.W500,
    fontFamily = KairoMono,
    letterSpacing = 0.06.em
)

/** `td` 10.5 / 1.5（:201-203）；首列与末列 mono 9（:206 / :208）。 */
private val TableCellStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)
private val TableMonoCellStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)

/** `.code-row` mono 9.5 / 1.8，`.ln` 8.5 / 宽 22（styles-run.css:129-135）。 */
private val CodeBodyStyle = TextStyle(fontSize = 9.5.sp, lineHeight = 17.sp, fontFamily = KairoMono)
private val CodeNumberStyle = TextStyle(fontSize = 8.5.sp, fontFamily = KairoMono)
private val CodeNumberWidth = 22.dp

/** `.diff-file` mono 9（:146-149）/ `.diff-line` mono 9.5 / 1.78（:153-157）/ `.sign` 宽 9（:158）。 */
private val DiffFileStyle = TextStyle(fontSize = 9.sp, fontFamily = KairoMono)
private val DiffLineStyle = TextStyle(fontSize = 9.5.sp, lineHeight = 17.sp, fontFamily = KairoMono)
private val DiffSignWidth = 9.dp

/** `.sheet-help`：10.5 / 1.55 / text-3（pages:113）。 */
private val HelpStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp)

/** `.run-chip`：10.5 / W500（:145-148）。 */
private val RunChipStyle = TextStyle(fontSize = 10.5.sp, fontWeight = FontWeight.W500)

/**
 * `{ gallery:'成图组', doc:'文档', table:'表格', diff:'改写差异', code:'结构化数据' }[a.previewKind] || '文件'`
 * （`:77`）。js 的 `|| '文件'` 兜底在 Kotlin 侧**不可达**：[PreviewKind] 是五值闭集、`when` 已穷尽，
 * 未知 wire 值由 `PreviewKind.fromWire` 归到 [PreviewKind.Doc] ⇒ 显示成「文档」而非「文件」
 * （与 `RuninfoSheet` 的 `flowLabelOf` 注同一口径）。
 */
private fun kindLabelOf(kind: PreviewKind): String = when (kind) {
    PreviewKind.Gallery -> "成图组"
    PreviewKind.Doc -> "文档"
    PreviewKind.Table -> "表格"
    PreviewKind.Diff -> "改写差异"
    PreviewKind.Code -> "结构化数据"
}

/**
 * `toneOfType`（`sheets.js:34`）：`image→lime / doc→sky / 其余→amber`。
 * 该映射**同时**是 `.artifact-type-badge` 的三档配色（styles-home.css:271-273 逐档吻合），
 * 故头图与徽标共用一枚函数——就地建表的理由见文件头（无 Kotlin 等价物）。
 */
private fun toneOfType(type: ArtifactType): Tone = when (type) {
    ArtifactType.Image -> Tone.Lime
    ArtifactType.Doc -> Tone.Sky
    ArtifactType.Data -> Tone.Amber
}

/**
 * `style="--r:${o.ratio}"`（data.js:36）→ [Modifier.aspectRatio]。
 * 种子实测用 `w/h` 形制（`GenFrame("3/4"…)` / `"16/9"`），CSS 的 `aspect-ratio` 也接受 `w:h`
 * → 两个分隔符都切；解析不出来按 1/1（原型 `var(--r, 1/1)` 的同值兜底，home:342）。
 */
private fun ratioOf(spec: String): Float {
    val parts = spec.split('/', ':')
    if (parts.size != 2) return 1f
    val widthValue = parts[0].trim().toFloatOrNull() ?: return 1f
    val heightValue = parts[1].trim().toFloatOrNull() ?: return 1f
    if (heightValue <= 0f) return 1f
    return widthValue / heightValue
}

/**
 * `.artifact-info`（pages:154-155）：flex + gap 7 + `margin: 0 0 11px`，`.run-chip` 取
 * `margin-left: auto`（:406）→ 这里用 `Box(weight 1f)` 右对齐。CSS 的 `flex-wrap: wrap`
 * 在窄屏会换行，本屏不换行（靠徽标不缩 + 芯片单行省略挤压）。
 */
@Composable
private fun ArtifactInfo(
    badgeText: String,
    badgeTone: Tone,
    meta: String,
    runIcon: String?,
    runTitle: String?,
    onOpenRun: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(bottom = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        TypeBadge(text = badgeText, tone = badgeTone)
        Text(text = meta, color = colors.text3, style = InfoMetaStyle, maxLines = 1)
        if (runTitle != null) {
            Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                RunChip(icon = runIcon, text = runTitle, onClick = onOpenRun)
            }
        }
    }
}

/** `.artifact-type-badge`（home:266-273）：h21 / 内距 0·7 / r6 / mono 8.5 / 三件套随档。 */
@Composable
private fun TypeBadge(text: String, tone: Tone, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val spec = colors.toneOf(tone)

    Box(
        modifier = modifier
            .height(21.dp)
            .clip(BadgeShape)
            .background(spec.container, BadgeShape)
            .border(1.dp, spec.line, BadgeShape)
            .padding(horizontal = 7.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text = text, color = spec.text, style = BadgeStyle, maxLines = 1)
    }
}

/**
 * `.run-chip`（pages:145-151）：批 1 的同名件收**非空** icon，本屏的图标要等 `presets()` 到达，
 * 故形参改成可空并条件渲染（否则 `spacedBy(5.dp)` 会留一条无内容的 5dp 缝）。
 */
@Composable
private fun RunChip(icon: String?, text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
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
        if (icon != null) {
            SoforgeIcon(name = icon, size = 12.dp, tint = colors.text3)
        }
        Text(
            text = text,
            color = colors.text2,
            style = RunChipStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

/** `.artifact-preview`（pages:156）：r16 / bg-deep 底 / 1px border（圆角裁由容器承担）。 */
@Composable
private fun ArtifactPreviewBox(
    name: String,
    meta: String,
    preview: ArtifactPreview,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(PreviewShape)
            .background(colors.bgDeep, PreviewShape)
            .border(1.dp, colors.border, PreviewShape)
    ) {
        PreviewHead(name = name, meta = meta)
        when (preview) {
            is ArtifactPreview.Gallery -> GenGallery(preview.items)
            is ArtifactPreview.Document -> DocPreview(preview.title, preview.meta, preview.blocks)
            is ArtifactPreview.Table -> TablePreview(preview.caption, preview.head, preview.rows)
            is ArtifactPreview.Code -> CodePreview(preview.text)
            is ArtifactPreview.Diff -> DiffPreview(preview.files)
        }
    }
}

/** `C.previewHead(name, meta)`（content.js:317-319）+ `.artifact-preview-head`（pages:157-163）。 */
@Composable
private fun PreviewHead(name: String, meta: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border

    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.surface2)
            .drawBehind { drawRect(color = hairline, size = Size(size.width, 1.dp.toPx())) }
            .padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            text = name,
            modifier = Modifier.weight(1f, fill = false),
            color = colors.text2,
            style = HeadNameStyle,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(text = meta, color = colors.text3, style = HeadMetaStyle, maxLines = 1)
    }
}

/**
 * `galleryHtml`（data.js:41-43）+ `.gen-gallery`（home:338）：**两列等分**网格、gap 9。
 * 用 `chunked(2)` 等价表达（列宽相等 ⇒ 奇数末位留一格空权重，不拉伸）。
 * 容器无内距（CSS 只在 `.doc-preview` / `.code-view` / `.diff-view` 上给了内距）→ 照抄。
 */
@Composable
private fun GenGallery(items: List<GenFrame>, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(9.dp)
    ) {
        items.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                row.forEach { frame ->
                    Box(modifier = Modifier.weight(1f)) { GenTile(frame = frame) }
                }
                if (row.size == 1) {
                    Box(modifier = Modifier.weight(1f)) {}
                }
            }
        }
    }
}

/**
 * `genFrame`（data.js:35-40）：`.gen-tile` 色块（宽高比槽 + 22dp 图标 opacity .85 + mono 8 标签
 * opacity .8）+ `figcaption` 两列（`align-items: baseline` → [Modifier.alignByBaseline]）。
 * `tone-*` 六档由 [toneOf] 单点给出（`Tone.kt`：lime 的字色取 `--accent-text`，与 home:341 的
 * `--tc: var(--accent-text)` 默认档一致）。
 */
@Composable
private fun GenTile(frame: GenFrame, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val spec = colors.toneOf(frame.tone)

    Column(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(ratioOf(frame.ratio))
                .clip(TileShape)
                .background(spec.container, TileShape)
                .border(1.dp, spec.line, TileShape),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterVertically)
        ) {
            SoforgeIcon(name = frame.icon, size = 22.dp, tint = spec.text.copy(alpha = 0.85f))
            Text(
                text = frame.label,
                color = colors.text2.copy(alpha = 0.8f),
                style = TileLabelStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        // baseline 落在子项 `Modifier.alignByBaseline()`：`Alignment` 上没有 `Baseline` 档。
        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = frame.label,
                modifier = Modifier.alignByBaseline().weight(1f, fill = false),
                color = colors.text2,
                style = CaptionTitleStyle,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = frame.sub,
                modifier = Modifier.alignByBaseline(),
                color = colors.text3,
                style = CaptionSubStyle,
                maxLines = 1
            )
        }
    }
}

/**
 * `docPreview(title, meta, paragraphs)`（content.js:177-184）+ `.doc-preview`（pages:169-193）。
 * 原型的 `ol`（`doc-preview ol`，:180-183）在 seed 里没有实例（[DocBlock] 只有四型）→ 不移植。
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DocPreview(
    title: String,
    meta: List<String>,
    blocks: List<DocBlock>,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.surface)
            .padding(start = 14.dp, end = 14.dp, top = 15.dp, bottom = 16.dp)
    ) {
        if (meta.isNotEmpty()) {
            FlowRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .drawBehind {
                        drawRect(
                            color = hairline,
                            topLeft = Offset.Zero.copy(y = size.height),
                            size = Size(size.width, 1.dp.toPx())
                        )
                    }
                    .padding(bottom = 9.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                meta.forEachIndexed { index, part ->
                    Text(text = part, color = colors.text3, style = DocMetaStyle, maxLines = 1)
                    if (index < meta.lastIndex) {
                        // `<i>·</i>`：`font-style: normal; opacity: .7`（:175）
                        Text(
                            text = ArtifactCopy.DOC_SEP,
                            color = colors.text3.copy(alpha = 0.7f),
                            style = DocMetaStyle,
                            maxLines = 1
                        )
                    }
                }
            }
            Box(modifier = Modifier.fillMaxWidth().height(12.dp))
        }
        Text(
            text = title,
            modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
            color = colors.text,
            style = DocTitleStyle
        )
        blocks.forEach { block -> DocBlockView(block) }
    }
}

/** 四种段落块（content.js:179-182 的三元链 ↔ [DocBlock] 四变体）。 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DocBlockView(block: DocBlock, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border

    when (block) {
        is DocBlock.Paragraph -> Text(
            text = block.text,
            modifier = modifier.fillMaxWidth().padding(bottom = 8.dp),
            color = colors.text2,
            style = DocParagraphStyle
        )

        is DocBlock.SubHeading -> Text(
            text = block.text,
            modifier = modifier.fillMaxWidth().padding(top = 15.dp, bottom = 5.dp),
            color = colors.text,
            style = DocSubHeadingStyle
        )

        is DocBlock.Callout -> {
            // `.doc-callout` 用 lime 三件套 + `--accent-text` 标题（:184-188）＝ toneOf(Lime) 的两条口径
            val spec = colors.toneOf(Tone.Lime)
            Column(
                modifier = modifier
                    .fillMaxWidth()
                    .padding(top = 13.dp)
                    .clip(CalloutShape)
                    .background(spec.container, CalloutShape)
                    .border(1.dp, spec.line, CalloutShape)
                    .padding(horizontal = 11.dp, vertical = 10.dp)
            ) {
                Text(text = block.title, color = spec.text, style = CalloutTitleStyle)
                Text(
                    text = block.body,
                    modifier = Modifier.padding(top = 3.dp),
                    color = colors.text,
                    style = CalloutBodyStyle
                )
            }
        }

        is DocBlock.Foot -> FlowRow(
            modifier = modifier
                .fillMaxWidth()
                .padding(top = 13.dp)
                .drawBehind { drawRect(color = hairline, size = Size(size.width, 1.dp.toPx())) }
                .padding(top = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(5.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            block.parts.forEachIndexed { index, part ->
                Text(text = part, color = colors.text3, style = DocMetaStyle, maxLines = 1)
                if (index < block.parts.lastIndex) {
                    Text(
                        text = ArtifactCopy.DOC_SEP,
                        color = colors.text3.copy(alpha = 0.7f),
                        style = DocMetaStyle,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

/**
 * `tablePreview(head, rows, caption)`（content.js:186-189）+ `.table-preview`（pages:194-208）。
 * C-17：CSS 的 `min-width: 330px` + `overflow-x: auto` 未落地 → 列按视口等分；
 * 首列与末列 `white-space: nowrap` → `maxLines = 1`，中间列允许换行（CSS 的 `vertical-align: top`
 * 在 Compose 是 Row 的默认顶对齐）。
 */
@Composable
private fun TablePreview(
    caption: String,
    head: List<String>,
    rows: List<List<String>>,
    modifier: Modifier = Modifier
) {
    val colors = SoforgeTheme.colors
    val hairline = colors.border

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.surface)
    ) {
        if (caption.isNotEmpty()) {
            Text(
                text = caption,
                modifier = Modifier.fillMaxWidth().padding(bottom = 7.dp),
                color = colors.text3,
                style = TableCapStyle
            )
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.surface2)
                .drawBehind { drawRect(color = hairline, size = Size(size.width, 1.dp.toPx())) }
        ) {
            head.forEach { label ->
                Text(
                    text = label,
                    modifier = Modifier.weight(1f).padding(horizontal = 10.dp, vertical = 9.dp),
                    color = colors.text3,
                    style = TableHeadStyle,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        rows.forEachIndexed { index, row ->
            val lastRow = index == rows.lastIndex
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .then(
                        if (!lastRow) {
                            Modifier.drawBehind {
                                drawRect(color = hairline, size = Size(size.width, 1.dp.toPx()))
                            }
                        } else {
                            Modifier
                        }
                    )
            ) {
                row.forEachIndexed { column, cell ->
                    val firstColumn = column == 0
                    val mono = firstColumn || column == row.lastIndex
                    Text(
                        text = cell,
                        modifier = Modifier.weight(1f).padding(horizontal = 10.dp, vertical = 9.dp),
                        color = when {
                            firstColumn -> colors.accentText
                            column == 1 -> colors.text
                            else -> colors.text2
                        },
                        style = when {
                            mono -> TableMonoCellStyle
                            column == 1 -> TableCellBoldStyle
                            else -> TableCellStyle
                        },
                        maxLines = if (mono) 1 else 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

/** `td:nth-child(2) { color: --text; font-weight: 500 }`（:207）——颜色在调用侧给，这里只给字重。 */
private val TableCellBoldStyle = TextStyle(fontSize = 10.5.sp, lineHeight = 16.sp, fontWeight = FontWeight.W500)

/**
 * `codeView(a.previewHtml)` 的 `.code-view`（data.js:9-13）在 `.artifact-preview` 内的覆写档：
 * `padding: 10px 0` / `.code-row { font-size: 9.5px }`（pages:165-166）。
 * 行号列与 `feature/run` 的同一形制；原型 `.ln` 是 8.5（run:133-135）。
 * Q-01：`.tok-*` 语法着色需要解析正文 → 丢弃，只留原文串（同 `ApprovalSheet.kt:337-340` 的取舍）。
 */
@Composable
private fun CodePreview(text: String, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(vertical = 10.dp)
    ) {
        text.split("\n").forEachIndexed { index, line ->
            Row(
                modifier = Modifier.padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = (index + 1).toString(),
                    modifier = Modifier.width(CodeNumberWidth),
                    color = colors.text3.copy(alpha = 0.75f),
                    style = CodeNumberStyle,
                    maxLines = 1,
                    textAlign = TextAlign.End
                )
                Text(text = line, color = colors.text2, style = CodeBodyStyle, maxLines = 1, softWrap = false)
            }
        }
    }
}

/**
 * `diffHtml(files)`（data.js:51-62）+ `.diff-view` / `.diff-file` / `.diff-line`
 * （styles-run.css:144-161，`.artifact-preview` 侧仅改背景，pages:164）。
 * C-18：行底色只铺到内容宽度（CSS 块级行铺满视口）。
 */
@Composable
private fun DiffPreview(files: List<DiffFile>, modifier: Modifier = Modifier) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(top = 8.dp, bottom = 6.dp)
    ) {
        files.forEach { file ->
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                SoforgeIcon(name = ArtifactCopy.DIFF_ICON, size = 12.dp, tint = colors.text3)
                Text(text = file.file, color = colors.text2, style = DiffFileStyle, maxLines = 1)
                Text(
                    text = "+" + file.addCount,
                    color = colors.green,
                    style = DiffFileStyle,
                    maxLines = 1
                )
                Text(
                    text = ArtifactCopy.DEL_SIGN + file.delCount,
                    color = colors.coral,
                    style = DiffFileStyle,
                    maxLines = 1
                )
            }
            file.lines.forEach { line ->
                val background = when (line.sign) {
                    DiffSign.Add -> colors.diffAddBg
                    DiffSign.Del -> colors.diffDelBg
                    DiffSign.Ctx -> null
                }
                val foreground = when (line.sign) {
                    DiffSign.Add -> colors.diffAddText
                    DiffSign.Del -> colors.diffDelText
                    DiffSign.Ctx -> colors.text3
                }
                Row(
                    modifier = Modifier
                        .then(
                            if (background != null) {
                                Modifier.background(background)
                            } else {
                                Modifier
                            }
                        )
                        .padding(horizontal = 12.dp, vertical = 1.dp),
                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                ) {
                    Text(
                        text = line.sign.wire,
                        modifier = Modifier.width(DiffSignWidth),
                        color = foreground,
                        style = DiffLineStyle,
                        maxLines = 1,
                        textAlign = TextAlign.Center
                    )
                    Text(
                        text = line.text,
                        color = foreground,
                        style = DiffLineStyle,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }
    }
}

/**
 * `.sheet-help`（pages:113）+ C-19：`ic('info')` 在本类下无尺寸覆写 → 全局 `.ic` 的
 * `width: 20px; display: block`（styles.css:210-213），即图标独占一行。
 */
@Composable
private fun SheetHelp(text: String) {
    val colors = SoforgeTheme.colors

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 7.dp)
    ) {
        SoforgeIcon(name = ArtifactCopy.HELP_ICON, size = 20.dp, tint = colors.text3)
        Text(text = text, color = colors.text3, style = HelpStyle)
    }
}
