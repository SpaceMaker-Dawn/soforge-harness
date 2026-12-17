package com.soforge.mobile.core.data.seed

import com.soforge.mobile.core.model.*

/**
 * 种子审批（§4.6）。实测 3 枚，全部 pending（js/runs.js 的 APPROVALS_INIT）。
 * [Approval.params] 由 [Approval.paramJson] 在**生成期**解析（§8 D-10：不引入运行期 JSON 库）；
 * 非标量值按紧凑 JSON 字面存文本，展示与原型 ParamJsonView 一致。
 */
object ApprovalSeed {

    val APPROVALS: List<Approval> = listOf(
        Approval(
            id = "apr-quota", runId = "char-lead", stepId = "cl-6",
            status = ApprovalStatus.Pending, resolvedAt = "", note = "",
            risk = "MEDIUM · 额度消耗", riskLabel = "额度消耗", icon = "bolt",
            title = "批量出图 12 张（三视图 + 细节图）", reason = "主图已定稿。下一步会按同一组提示词批量提交 12 张采样任务，约占今日出图额度 40%，失败重试同样计入额度。",
            commands = listOf("comfy queue --workflow soforge_visual_xl --batch 12 --ratio 3:4"),
            paramJson = "{\n  \"workflow\": \"soforge_visual_xl\",\n  \"batch\": 12,\n  \"steps\": 48,\n  \"cfg\": 6.5,\n  \"ratio\": \"3:4\",\n  \"seed\": \"fixed:771204\",\n  \"negative\": \"文字, 水印, 多余手指\"\n}",
            params = listOf(ParamEntry("workflow", "soforge_visual_xl"), ParamEntry("batch", "12"), ParamEntry("steps", "48"), ParamEntry("cfg", "6.5"), ParamEntry("ratio", "3:4"), ParamEntry("seed", "fixed:771204"), ParamEntry("negative", "文字, 水印, 多余手指")),
            confirmLabel = "允许出图", modifyDefault = "先出三视图 3 张，细节图等我看完主图再说。",
            impacts = listOf("向本机 ComfyUI 提交 12 个采样任务", "写入 quota-1217.json 的用量记录", "产物写入素材目录，不影响已归档设定卡"),
            policy = "额度消耗前必须确认 · 来自工作区策略", createdAt = "14:06"
        ),
        Approval(
            id = "apr-overwrite", runId = "storyboard-ep02", stepId = "sb-5",
            status = ApprovalStatus.Pending, resolvedAt = "", note = "",
            risk = "MEDIUM · 覆盖写入", riskLabel = "覆盖写入", icon = "file",
            title = "覆盖第 3 章结尾段", reason = "分镜重排后，第 3 章结尾段的叙述与新镜序不一致。写盘会覆盖既有段落，旧版本先备份到 archive/。",
            commands = listOf("write chapters/ch03-雨夜来客.md --section ending --backup archive/ch03-2026-12-17.md"),
            paramJson = "{\n  \"target\": \"chapters/ch03-雨夜来客.md\",\n  \"section\": \"结尾段\",\n  \"lines\": \"48-61\",\n  \"backup\": \"archive/ch03-2026-12-17.md\",\n  \"keepChapterNo\": true\n}",
            params = listOf(ParamEntry("target", "chapters/ch03-雨夜来客.md"), ParamEntry("section", "结尾段"), ParamEntry("lines", "48-61"), ParamEntry("backup", "archive/ch03-2026-12-17.md"), ParamEntry("keepChapterNo", "true")),
            confirmLabel = "允许写盘", modifyDefault = "另存为第 3 章备选稿，不要覆盖正文。",
            impacts = listOf("覆盖结尾段共 14 行正文", "旧段落备份到 archive/ 目录", "同步更新人物卡中的本章引用"),
            policy = "覆盖既有章节前必须确认 · 来自工作区策略", createdAt = "14:04"
        ),
        Approval(
            id = "apr-publish", runId = "ecom-detail", stepId = "ec-5",
            status = ApprovalStatus.Pending, resolvedAt = "", note = "",
            risk = "HIGH · 外部发布", riskLabel = "外部发布", icon = "external",
            title = "推送 8 张配图到店铺草稿箱", reason = "配图与文案留白位已校验。写入草稿箱后商家侧可见，撤回需要平台侧手工处理，因此按外部发布对待。",
            commands = listOf("publish push --shop shancha --sku SKU-1102 --set detail-8 --draft-only"),
            paramJson = "{\n  \"shop\": \"shancha\",\n  \"sku\": \"SKU-1102\",\n  \"assets\": 8,\n  \"target\": \"草稿箱\",\n  \"autoOnline\": false,\n  \"sizes\": [\n    \"800×800\",\n    \"750×1000\"\n  ]\n}",
            params = listOf(ParamEntry("shop", "shancha"), ParamEntry("sku", "SKU-1102"), ParamEntry("assets", "8"), ParamEntry("target", "草稿箱"), ParamEntry("autoOnline", "false"), ParamEntry("sizes", "[\"800×800\",\"750×1000\"]")),
            confirmLabel = "允许推送", modifyDefault = "只推送 3 张白底主图，场景图先留在本地。",
            impacts = listOf("向店铺草稿箱写入 8 个素材条目", "不会直接上架，需商家二次确认", "推送记录写入审计日志"),
            policy = "外部发布前必须确认 · 来自发布通道策略", createdAt = "14:07"
        ),
    )

    val APPROVAL_BY_ID: Map<String, Approval> = APPROVALS.associateBy { it.id }
}
