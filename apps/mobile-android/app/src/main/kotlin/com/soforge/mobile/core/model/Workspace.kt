package com.soforge.mobile.core.model

/**
 * 工作区（§4.8）。源 js/data.js:319-325，实测 **5 枚** = `dawn-forge`(mobile) `shancha`(mobile)
 * `sandbox`(mobile) `repo-dawn`(pc) `docs-setting`(pc)。
 *
 * [end] 是**唯一的端归属字段**：候选池 = `WORKSPACES.filter { it.end == current }`（§5.1）。
 * 除候选池外，端不参与任何过滤（§5.4「明确不做」）。
 *
 * 注：[name] / [desc] 是**数据内容**（演示数据里的专名与路径串，如 `~/projects/dawn-forge`），
 * 不是 UI 文案，因此保留在模型里而不进 strings.xml（§7 RISK-03 针对的是界面固定措辞）。
 */
data class Workspace(
    val id: String,
    val name: String,
    val desc: String,
    val icon: String,
    val end: EndKind
)
