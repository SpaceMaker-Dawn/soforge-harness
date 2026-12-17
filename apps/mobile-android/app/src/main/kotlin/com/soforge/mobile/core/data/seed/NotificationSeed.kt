package com.soforge.mobile.core.data.seed

import com.soforge.mobile.core.model.*

/**
 * 种子通知（§4.7）。实测 8 枚，未读 5 枚（js/content.js 的 NOTIFICATIONS_INIT）。
 * 原型 `action` 的键名是 `id`，Kotlin 侧改 [NotifAction.targetId] 以明确「深链目标」；
 * `env` 类型那枚（n7）在 §9 Q-12 拍板后要**真用于高亮**，不得再当死字段（§8 D-08）。
 */
object NotificationSeed {

    val NOTIFICATIONS: List<AppNotification> = listOf(
        AppNotification(
            id = "n1", kind = NotifKind.Approval,
            title = "需要你审批：推送 8 张配图到店铺草稿箱", body = "「保温杯详情页配图」已通过尺寸与留白位校验，属于外部写入。",
            time = "14:07", read = false,
            action = NotifAction(NotifActionType.Approval, "apr-publish")
        ),
        AppNotification(
            id = "n2", kind = NotifKind.Approval,
            title = "需要你审批：批量出图 12 张", body = "「沈砚定妆与三视图」主图已定稿，下一步消耗约今日额度 40%。",
            time = "14:06", read = false,
            action = NotifAction(NotifActionType.Approval, "apr-quota")
        ),
        AppNotification(
            id = "n3", kind = NotifKind.Approval,
            title = "需要你审批：覆盖第 3 章结尾段", body = "「第 2 集分镜与镜头口径」请求写盘，旧段落会先备份到 archive。",
            time = "14:04", read = false,
            action = NotifAction(NotifActionType.Approval, "apr-overwrite")
        ),
        AppNotification(
            id = "n4", kind = NotifKind.Live,
            title = "小说创作智能体正在写第 3 章", body = "已产出 2,140 字，正在回收「七点的船」这条伏笔，未改动已发布章节。",
            time = "14:03", read = false,
            action = NotifAction(NotifActionType.Run, "novel-ch3")
        ),
        AppNotification(
            id = "n5", kind = NotifKind.Live,
            title = "食品智能体出图中 · 6 / 12 张", body = "ComfyUI 队列 step 28/48，套餐场景图与外卖容器版本排在队尾。",
            time = "14:01", read = false,
            action = NotifAction(NotifActionType.Run, "food-set")
        ),
        AppNotification(
            id = "n6", kind = NotifKind.Done,
            title = "第 2 集分镜画面已交付", body = "原画智能体按分镜表出图 3 帧，ep02-frames 可直接用于动态样片。",
            time = "13:52", read = true,
            action = NotifAction(NotifActionType.Run, "art-frame-ep02")
        ),
        AppNotification(
            id = "n7", kind = NotifKind.System,
            title = "运行环境已就绪", body = "ComfyUI 引擎、模型网关与创作工作区通过健康检查；发布通道处于受限模式。",
            time = "13:30", read = true,
            action = NotifAction(NotifActionType.Env, "comfy")
        ),
        AppNotification(
            id = "n8", kind = NotifKind.Done,
            title = "第 3 章拆解结论已生成", body = "剧本统筹智能体收敛出 3 个钩子与 4 条设定基线，ch03-breakdown.md 已交付。",
            time = "13:16", read = true,
            action = NotifAction(NotifActionType.Run, "script-break")
        ),
    )
}
