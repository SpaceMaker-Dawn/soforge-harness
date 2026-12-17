package com.soforge.mobile.feature.artifacts

import com.soforge.mobile.core.model.Artifact
import com.soforge.mobile.core.model.Preset
import com.soforge.mobile.core.model.PreviewKind

/**
 * 产物筛选的键、文案与分流（蓝本 `design/mobile/js/screens.js:287-343` 的 `buildArtifacts()`）。
 *
 * 与 `TasksViewModel.kt` 同一口径：文件名取自 §6.2 的清单，内容不是 androidx `ViewModel`，
 * 而是**无 Android 依赖的纯逻辑**；筛选态由 [ArtifactsScreen] 用 `rememberSaveable` 持有
 * （`core/state/SoforgeUiState.kt` 类注释把 `artifactFilter` 归给「各屏自己的持有者」）。
 */

/** 四枚筛选键（`screens.js:298` 的字面次序：全部 / 图 / 文档 / 数据）。 */
internal object ArtifactFilter {
    const val ALL = "all"
    const val IMAGE = "image"
    const val DOC = "doc"
    const val DATA = "data"

    val ORDER = listOf(ALL, IMAGE, DOC, DATA)
}

/** 屏内中文文案（逐字取自 `buildArtifacts()`；资源面上移的限制见回报偏差 1）。 */
internal object ArtifactsCopy {
    const val TITLE = "产物"
    const val LEAD = "预设专家交付的文件，点开即可预览、复制路径或导出。"
    const val COUNT_SUFFIX = "个文件"
    const val CHIP_GROUP_LABEL = "产物类型"
    const val LABEL_ALL = "全部"
    const val LABEL_IMAGE = "图"
    const val LABEL_DOC = "文档"
    const val LABEL_DATA = "数据"

    /** `screens.js:308` 的尾巴：正文 = `${meta} · 点开可导出清单`。 */
    const val FEATURED_TAIL = "点开可导出清单"
    const val SEPARATOR = " · "

    const val EMPTY_ICON = "box"
    const val EMPTY_TITLE = "还没有这类产物"
    const val EMPTY_BODY = "专家完成任务后，成图组、章节稿件与素材清单会出现在这里。"
    const val CREATE_TASK = "发起任务"

    /** `screens.js:329` 空态按钮的 `data-preset="novel"`。 */
    const val CREATE_PRESET_ID = "novel"

    fun labelOf(key: String): String = when (key) {
        ArtifactFilter.IMAGE -> LABEL_IMAGE
        ArtifactFilter.DOC -> LABEL_DOC
        ArtifactFilter.DATA -> LABEL_DATA
        else -> LABEL_ALL
    }
}

/**
 * 总数计数 + 类型分流 + 精选位（`screens.js:288-297`）。
 *
 * · 计数恒按**全表**（js `counts` 在过滤之前算，`:289-290`），与当前筛选无关——
 *   这点容易写反，故在这里单列 [countOf] 而不是取分流后的长度。
 * · 精选位只在 `all` / `image` 两档出现，且取**首个** `previewKind == gallery`，
 *   命中后从网格里按 id 剔除（`:294-297`）。
 * · 入参须是 `repository.artifacts()` 的原序（契约已「新→旧」，`unshift` 保序）。
 */
internal class ArtifactsView(
    val all: List<Artifact>,
    val featured: Artifact?,
    val rest: List<Artifact>
) {

    fun countOf(key: String): Int = if (key == ArtifactFilter.ALL) {
        all.size
    } else {
        all.count { it.type.wire == key }
    }

    fun listFor(key: String): List<Artifact> =
        if (key == ArtifactFilter.ALL) all else all.filter { it.type.wire == key }

    companion object {
        fun of(all: List<Artifact>, filter: String): ArtifactsView {
            val typed = if (filter == ArtifactFilter.ALL) all else all.filter { it.type.wire == filter }
            val wantsFeatured = filter == ArtifactFilter.ALL || filter == ArtifactFilter.IMAGE
            val hit = if (wantsFeatured) typed.firstOrNull { it.previewKind == PreviewKind.Gallery } else null
            return ArtifactsView(
                all = all,
                featured = hit,
                rest = if (hit != null) typed.filter { it.id != hit.id } else typed
            )
        }
    }
}

/** 复刻 `presetOf(a.agent)`（`screens.js:10`）：按外键找预设，未命中回落首项。 */
internal fun agentOf(artifact: Artifact, presets: List<Preset>): Preset? =
    presets.firstOrNull { it.id == artifact.agent } ?: presets.firstOrNull()
