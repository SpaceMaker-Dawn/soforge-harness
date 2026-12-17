package com.soforge.mobile.core.data.seed

import com.soforge.mobile.core.model.*

/**
 * 种子运行与时间线（§4.5）。实测 7 枚运行 / 35 步
 * （prompt 7 / thinking 8 / tool 15 / approval 3 / summary 2）。
 *
 * 三条实测注记：
 * · [totalSteps] **不恒为 6**（种子分布 3 / 4 / 5 / 6 / 8）；
 *   §9 Q-11 的「6」是**新发起**运行的分母，不是种子的。
 * · [Run.flow] / [Run.tier] 由 `agent` 外键派生自预设（原型 `run.flow ?: preset.flow`），此处显式落值，避免运行期两处推导。
 * · 原型步骤上的 `open`（展开态）不进模型（§8 D-11），改用 [DEFAULT_EXPANDED_STEP_IDS] 表达「种子默认展开的步」。
 */
object RunSeed {

    /** 列表序（对应 `RUN_ORDER_INIT`，非 Map 遍历序）。 */
    val RUN_ORDER: List<String> = listOf("novel-ch3", "char-lead", "storyboard-ep02", "ecom-detail", "food-set", "art-frame-ep02", "script-break")

    val RUNS: List<Run> = listOf(
        Run(
            id = "novel-ch3", title = "续写第 3 章 · 雨夜来客", agent = "agent-novelist",
            env = EnvId.Workspace, envLabel = "「黎锻」IP 设定库",
            approvalMode = ApprovalMode.Write, status = RunStatus.Running,
            outcome = null,
            elapsedSec = 96, doneSteps = 3, totalSteps = 6,
            goal = "续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。",
            createdAtLabel = "今天 14:03", timeDivider = "今天 · 14:03",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Mid, "write"), TickerSegment(TickerRole.Cmd, "第 3 章 2,140 字 · 回收伏笔中…")),
            quickReplies = listOf("把结尾再收紧 200 字", "不要改动第 2 章的任何一句"),
            artifacts = listOf("art-ch3", "art-ch3-diff"),
            flow = FlowKind.Write, tier = TierId.FullAccess,
            steps = listOf(RunStep.Prompt("nc-1", "14:03", "创作指令", "续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。"), RunStep.Thinking("nc-2", "读取上下文", "已发布章节 × 设定基线", "1.1s", StepState.Done, "先读取第 1–2 章与设定基线，锁定视角为林渡、时态为过去；沈砚的台词一律短句、不解释。本章必须回收「铜牌」并埋下「七点的船」。"), RunStep.Tool("nc-3", "model · 设定归纳", "model·人物与伏笔归纳 12 条", "2.4s", StepState.Done, StepBody.ListRows(listOf(ListRow("1", "沈砚：报口令式说话，重心在后脚", "第 1、2 章"), ListRow("2", "铜牌：编号被磨掉，只剩尾勾", "第 1 章埋 · 本章须回收"), ListRow("3", "老七：未露面，持另一半铜牌", "待引入"), ListRow("4", "雨：贯穿第 2–4 章，不可中途放晴", "基线约束")))), RunStep.Tool("nc-4", "write · 章节", "write·第 3 章 2,140 字", "18.6s", StepState.Done, StepBody.CodeBlock(1, listOf("# 第 3 章 · 雨夜来客", "", "第 3 章 · 2,140 字 · 视角 林渡 · 时态 过去", "", "雨是从铜牌递过来那一刻开始下的。", "", "沈砚把牌塞进她掌心，指节冰凉，像刚从水里捞出来。牌面上刻的编号被磨掉了一半，只剩一个尾勾，像谁随手划的一道伤口。", "", "「明天七点。」他说，「船不等人的。」", "", "林渡没有问船去哪。她知道问了也是白问——上一回她追问，他用整整一章的沉默回答她。", "", "巷口的灯坏了两盏，剩下的那盏忽明忽暗，把两个人的影子拉得很长，长到能在青砖上叠在一起。", ""))), RunStep.Thinking("nc-5", "收敛结尾段", "正在重写最后三段", "", StepState.Active, "结尾段目前把情绪说破了。改用「伞尖磕砖」的声响收束，把「七点的船」留在最后一句台词里，段数从 6 段压到 3 段。"), RunStep.Tool("nc-6", "model · 自检", "口吻与伏笔自检 · 4 / 4 通过", "1.3s", StepState.Done, StepBody.LogLines(listOf(LogLine(LogTone.Dim, "\$ check --chapter 3 --against settings/baseline.yaml"), LogLine(LogTone.Ok, "✓ 视角一致（全程林渡）"), LogLine(LogTone.Ok, "✓ 沈砚台词 7 句，均为短句且无解释"), LogLine(LogTone.Ok, "✓ 铜牌 / 七点的船 / 二楼熄灯 三处伏笔已落"), LogLine(LogTone.Acc, "! 结尾段与已写版本差异 14 行 · 需确认后写盘")))))
        ),
        Run(
            id = "char-lead", title = "沈砚定妆 · 主图与三视图", agent = "agent-character",
            env = EnvId.Comfy, envLabel = "ComfyUI · soforge_visual_xl",
            approvalMode = ApprovalMode.Write, status = RunStatus.WaitingApproval,
            outcome = null,
            elapsedSec = 168, doneSteps = 4, totalSteps = 8,
            goal = "从第 2 章提取主角设定，出角色主图与三视图，先不要写回设定库。",
            createdAtLabel = "今天 14:02", timeDivider = "今天 · 14:02",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Mid, "comfy"), TickerSegment(TickerRole.Cmd, "等待确认 · 批量 12 张")),
            quickReplies = listOf("先只出三视图", "把外套改成深灰，其他别动"),
            artifacts = listOf("art-char-card", "art-quota"),
            flow = FlowKind.Image, tier = TierId.FullAccess,
            steps = listOf(RunStep.Prompt("cl-1", "14:02", "创作指令", "从第 2 章提取主角设定，出角色主图与三视图，先不要写回设定库。"), RunStep.Thinking("cl-2", "分析需求", "主体 × 构图 × 风格 × 光线", "1.6s", StepState.Done, "先读第 2 章里关于沈砚的全部描写，判定主体为「完整人物形象」，构图用全身正面，风格锁定概念设计光影、纯色背景。按契约先给建议卡，确认后才回填 ComfyUI 起图。"), RunStep.Tool("cl-3", "model · 建议卡", "正向 3 组 / 反向 1 组 / 成图说明 1 条", "2.1s", StepState.Done, StepBody.CodeBlock(1, listOf("正向 1  完整人物形象，深灰防水外套，袖口磨损，短发鬓角先白", "正向 2  侧身站姿，重心在后脚，左手握伞，纯色背景", "正向 3  概念设计光影，体积光，人物立绘，3:4", "反向    文字, 水印, 多余手指, 面部变形, 复杂背景", "说明    主图定气质，三视图只换角度不换服饰与光线"))), RunStep.Tool("cl-4", "comfy · 主图", "comfy 出图·主图 2/2 张", "31.4s", StepState.Done, StepBody.LogLines(listOf(LogLine(LogTone.Dim, "\$ comfy queue --workflow soforge_visual_xl --batch 2"), LogLine(LogTone.Plain, "  12% |##             | step 6/48   eta 00:14"), LogLine(LogTone.Plain, "  58% |######8        | step 28/48  eta 00:06"), LogLine(LogTone.Acc, " 100% |##############| step 48/48"), LogLine(LogTone.Ok, "✓ saved 00021-lead.png  (1080×1440)")))), RunStep.Tool("cl-5", "write · 设定卡", "settings/characters/沈砚.md · 5 节", "0.9s", StepState.Done, StepBody.CodeBlock(1, listOf("# 角色设定卡 · 沈砚", "", "由「角色智能体」从第 1–3 章提取 · 待确认", "", "## 基本", "- 姓名：沈砚（走私船调度，自称「跑腿的」）", "- 年龄：三十一 · 身高：184 · 惯用手：左", "- 标识物：半枚铜牌、伞、被磨掉编号的船票", "", "## 外形", "- 短发，鬓角先白；下颌线硬，说话时不看人看出口", "- 深灰防水外套，袖口磨损，内袋缝了一层油布"))), RunStep.Approval("cl-6", "apr-quota"))
        ),
        Run(
            id = "storyboard-ep02", title = "第 2 集分镜与镜头口径", agent = "agent-storyboard",
            env = EnvId.Workspace, envLabel = "「黎锻」IP 设定库",
            approvalMode = ApprovalMode.Write, status = RunStatus.WaitingApproval,
            outcome = null,
            elapsedSec = 214, doneSteps = 3, totalSteps = 6,
            goal = "把第 3 章结尾段拆成 8 个镜头，给出景别、提示词与拍摄理由。",
            createdAtLabel = "今天 13:58", timeDivider = "今天 · 13:58",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Mid, "write"), TickerSegment(TickerRole.Cmd, "等待确认 · 覆盖结尾段")),
            quickReplies = listOf("镜 06 再短一点", "先别写盘，只给我分镜表"),
            artifacts = listOf("art-sb-table", "art-sb-prompt"),
            flow = FlowKind.Write, tier = TierId.Ask,
            steps = listOf(RunStep.Prompt("sb-1", "13:58", "创作指令", "把第 3 章结尾段拆成 8 个镜头，给出景别、提示词与拍摄理由。"), RunStep.Thinking("sb-2", "按叙事节拍切分", "8 镜 · 总时长 25s", "1.8s", StepState.Done, "以「递牌—报时—离场」三个节拍切镜，保留两处空镜作节奏切割；本智能体不产出图片，画面口径交给可点名的子智能体。"), RunStep.Tool("sb-3", "model · 分镜表", "分镜表 8 镜 · 6 列", "3.2s", StepState.Done, StepBody.Table("第 2 集 · 雨夜来客", listOf("镜", "画面", "景别 / 机位", "镜头", "拍摄理由", "时长"), listOf(listOf("01", "雨巷远景", "林渡立于檐下", "50mm / 全景", "铜牌反光作视觉钩", "4.5s"), listOf("02", "伞尖磕砖", "特写 · 手部", "85mm / 特写", "以声代情，压住台词", "1.8s"), listOf("03", "沈砚背身报时间", "中景 · 过肩", "35mm / 中景", "保留出口在画面内", "3.2s"), listOf("04", "半枚铜牌", "微距", "100mm / 微距", "磨掉的编号只给尾勾", "2.4s"), listOf("05", "灯坏两盏", "空镜", "24mm / 远景", "忽明忽暗作节奏切割", "2.0s"), listOf("06", "影子叠合", "低机位", "35mm / 全景", "情感唯一一次外露", "5.0s"), listOf("07", "二楼熄灯", "仰拍", "50mm / 中景", "第三方视角暗示有人在等", "2.6s"), listOf("08", "雨重新压下来", "收束空镜", "85mm / 特写", "用环境音收尾", "3.5s")))), RunStep.Tool("sb-4", "write · 提示词", "shot-prompts-ep02.md · 8 条", "1.1s", StepState.Done, StepBody.CodeBlock(1, listOf("# 第 2 集 · 逐镜提示词与拍摄理由", "", "由「分镜统筹智能体」产出 · 8 镜 · 不产出图片", "", "## 02 · 伞尖磕砖", "- 提示词：湿青砖地面特写，伞尖金属触砖瞬间，水花微溅，冷灰主调，侧逆光", "- 反向：文字、水印、多余手部", "- 拍摄理由：以声代情，避免让角色把情绪说出口", "", "## 03 · 沈砚背身报时间"))), RunStep.Approval("sb-5", "apr-overwrite"))
        ),
        Run(
            id = "ecom-detail", title = "保温杯详情页配图", agent = "agent-ecommerce",
            env = EnvId.Comfy, envLabel = "ComfyUI · 电商白底模板",
            approvalMode = ApprovalMode.Write, status = RunStatus.WaitingApproval,
            outcome = null,
            elapsedSec = 74, doneSteps = 3, totalSteps = 6,
            goal = "给 SKU-1102 出 800×800 白底主图与三张场景图，先不推店铺。",
            createdAtLabel = "今天 14:01", timeDivider = "今天 · 14:01",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Mid, "publish"), TickerSegment(TickerRole.Cmd, "等待确认 · 8 张入草稿箱")),
            quickReplies = listOf("先只推白底主图", "场景图换成办公桌环境"),
            artifacts = listOf("art-ecom-set", "art-material"),
            flow = FlowKind.Image, tier = TierId.Ask,
            steps = listOf(RunStep.Prompt("ec-1", "14:01", "创作指令", "给 SKU-1102 出 800×800 白底主图与三张场景图，先不推店铺。"), RunStep.Thinking("ec-2", "定平台与类目", "平台规范 × 留白位", "1.5s", StepState.Done, "按保温杯类目确定主图规范：白底、主体占画面 78%、无文字。场景图统一留出右上文案位，尺寸 750×1000。"), RunStep.Tool("ec-3", "comfy · 白底主图", "comfy 出图·白底主图 3/3 张", "22.8s", StepState.Done, StepBody.LogLines(listOf(LogLine(LogTone.Dim, "\$ comfy queue --workflow soforge_ecom_white --batch 3"), LogLine(LogTone.Plain, "  12% |##             | step 6/48   eta 00:14"), LogLine(LogTone.Plain, "  58% |######8        | step 28/48  eta 00:06"), LogLine(LogTone.Acc, " 100% |##############| step 48/48"), LogLine(LogTone.Ok, "✓ saved sku1102-main-01.png  (800×800)")))), RunStep.Tool("ec-4", "comfy · 场景图", "comfy 出图·场景与卖点 5/5 张", "40.2s", StepState.Done, StepBody.LogLines(listOf(LogLine(LogTone.Dim, "\$ comfy queue --workflow soforge_ecom_scene --batch 5"), LogLine(LogTone.Plain, "  12% |##             | step 6/48   eta 00:14"), LogLine(LogTone.Plain, "  58% |######8        | step 28/48  eta 00:06"), LogLine(LogTone.Acc, " 100% |##############| step 48/48"), LogLine(LogTone.Ok, "✓ saved sku1102-scene-05.png  (750×1000)")))), RunStep.Approval("ec-5", "apr-publish"))
        ),
        Run(
            id = "food-set", title = "冬季套餐 · 菜品配图", agent = "agent-food",
            env = EnvId.Comfy, envLabel = "ComfyUI · 餐品质感模板",
            approvalMode = ApprovalMode.Write, status = RunStatus.Running,
            outcome = null,
            elapsedSec = 58, doneSteps = 2, totalSteps = 5,
            goal = "给这款冬阴功出主图与质感特写，再补一组套餐场景，菜名价格后期添加。",
            createdAtLabel = "今天 14:01", timeDivider = "今天 · 14:01",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Mid, "comfy"), TickerSegment(TickerRole.Cmd, "step 28/48 · 6 / 12 张")),
            quickReplies = listOf("汤面油光再强一档", "外卖容器版本用纸质"),
            artifacts = listOf("art-food-set"),
            flow = FlowKind.Image, tier = TierId.Ask,
            steps = listOf(RunStep.Prompt("fs-1", "14:01", "创作指令", "给这款冬阴功出主图与质感特写，再补一组套餐场景，菜名价格后期添加。"), RunStep.Thinking("fs-2", "定风味区与容器", "泰式 · 堂食 + 外卖", "1.3s", StepState.Done, "先按菜品形态确定俯视 45° 主视角，质感特写走汤面油光与香草；套餐场景保留桌面负空间给菜名文案位。"), RunStep.Tool("fs-3", "comfy · 菜品主图", "comfy 出图·主图与特写 4/4 张", "26.5s", StepState.Done, StepBody.LogLines(listOf(LogLine(LogTone.Dim, "\$ comfy queue --workflow soforge_food_texture --batch 4"), LogLine(LogTone.Plain, "  12% |##             | step 6/48   eta 00:14"), LogLine(LogTone.Plain, "  58% |######8        | step 28/48  eta 00:06"), LogLine(LogTone.Acc, " 100% |##############| step 48/48"), LogLine(LogTone.Ok, "✓ saved winter-冬阴功-main.png  (1200×900)")))), RunStep.Thinking("fs-4", "补套餐与外卖版本", "正在出图 8 张", "", StepState.Active, "同一菜品分堂食与外卖两套容器出图，保证口味一致；外卖版本使用纸质容器并在画面右侧留价格位。"))
        ),
        Run(
            id = "art-frame-ep02", title = "第 2 集分镜画面成图", agent = "agent-artist",
            env = EnvId.Comfy, envLabel = "ComfyUI · 单张成图",
            approvalMode = ApprovalMode.Write, status = RunStatus.Completed,
            outcome = RunOutcome.Done,
            elapsedSec = 244, doneSteps = 4, totalSteps = 4,
            goal = "按分镜表接手镜头 02 / 04 / 06，出三张能直接用的画面。",
            createdAtLabel = "26 分钟前", timeDivider = "今天 · 13:46",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Cmd, "ep02-frames"), TickerSegment(TickerRole.Ok, "✓ 3 帧已交付")),
            quickReplies = listOf("镜 04 换成更近的景别", "把三帧的色温统一"),
            artifacts = listOf("art-frame-ep02"),
            flow = FlowKind.Image, tier = TierId.FullAccess,
            steps = listOf(RunStep.Prompt("af-1", "13:46", "创作指令", "按分镜表接手镜头 02 / 04 / 06，出三张能直接用的画面。"), RunStep.Thinking("af-2", "读分镜口径", "3 镜 · 景别与理由", "1.2s", StepState.Done, "逐镜读取拍摄理由，把「以声代情」「维持随时能走」翻译成画面约束；建议卡只补反向词与画幅，不改主体。"), RunStep.Tool("af-3", "comfy · 单张成图", "comfy 出图·3 帧 / 0 重跑", "52.1s", StepState.Done, StepBody.LogLines(listOf(LogLine(LogTone.Dim, "\$ comfy queue --workflow soforge_artist_single_v2 --batch 3"), LogLine(LogTone.Plain, "  12% |##             | step 6/48   eta 00:14"), LogLine(LogTone.Plain, "  58% |######8        | step 28/48  eta 00:06"), LogLine(LogTone.Acc, " 100% |##############| step 48/48"), LogLine(LogTone.Ok, "✓ saved ep02-s02 / s04 / s06")))), RunStep.Tool("af-4", "read · 一致性", "与角色主图比对 · 服饰一致", "1.4s", StepState.Done, StepBody.ListRows(listOf(ListRow("1", "外套色值与主图差 ΔE 1.8", "通过"), ListRow("2", "伞与铜牌形制对齐人物卡", "通过"), ListRow("3", "镜 06 影子方向与光源不符", "已修正")))), RunStep.Summary("af-5", SummaryTone.Success, "COMPLETED · 原画", "分镜画面已交付", "按分镜表出图 3 帧，色温与角色主图统一，可直接用于动态样片。出图清单已保存为 ep02-frames.set.json。", listOf(SummaryMetric("image", "3 帧"), SummaryMetric("check", "一致性通过"), SummaryMetric("clock", "4 分 04 秒")), listOf("art-frame-ep02")))
        ),
        Run(
            id = "script-break", title = "第 3 章爆款拆解", agent = "agent-script",
            env = EnvId.Workspace, envLabel = "「黎锻」IP 设定库",
            approvalMode = ApprovalMode.Write, status = RunStatus.Completed,
            outcome = RunOutcome.Done,
            elapsedSec = 182, doneSteps = 3, totalSteps = 3,
            goal = "拆解第 3 章，给出钩子、设定基线与可交接的候选清单。",
            createdAtLabel = "48 分钟前", timeDivider = "今天 · 13:16",
            ticker = listOf(TickerSegment(TickerRole.Prompt, ">"), TickerSegment(TickerRole.Cmd, "ch03-breakdown.md"), TickerSegment(TickerRole.Ok, "✓ 已交付")),
            quickReplies = listOf("把钩子压成一页提纲", "补一条与第 4 章的衔接检查"),
            artifacts = listOf("art-break"),
            flow = FlowKind.Write, tier = TierId.Ask,
            steps = listOf(RunStep.Prompt("sc-1", "13:16", "创作指令", "拆解第 3 章，给出钩子、设定基线与可交接的候选清单。"), RunStep.Tool("sc-2", "read · 章节", "读取 3 章 · 8,420 字", "1.7s", StepState.Done, StepBody.ListRows(listOf(ListRow("1", "第 1 章 · 铜牌首次出现", "埋点"), ListRow("2", "第 2 章 · 沈砚口吻定型", "基线"), ListRow("3", "第 3 章 · 结尾段改写未写盘", "风险")))), RunStep.Tool("sc-3", "model · 拆解", "收敛 3 个钩子 · 4 条基线", "3.8s", StepState.Done, StepBody.CodeBlock(1, listOf("# 第 3 章 · 爆款拆解结论", "", "由「剧本统筹智能体」产出 · 设定基线 + 候选清单", "", "## 三个钩子", "1. **半枚铜牌**：信息缺口在第一段就建立，读者必须往下走才知道另一半在谁手上。", "2. **七点的船**：给了时间不給地点，制造可执行的悬念——下一章必须兑现。", "3. **二楼熄灯**：第三方在场，把二人对峙升级为三角压力。", "", "## 设定基线", "- 视角锁定林渡，全章不得出现沈砚内心描写", "- 沈砚口吻：短句、报口令、不解释"))), RunStep.Summary("sc-4", SummaryTone.Success, "COMPLETED · 剧本", "拆解结论已生成", "已给出 3 个钩子、4 条设定基线与 3 处可交接清单，并标出第 3 章结尾段与第 4 章的衔接风险。", listOf(SummaryMetric("scissors", "3 个钩子"), SummaryMetric("shield", "1 处风险"), SummaryMetric("clock", "3 分 02 秒")), listOf("art-break")))
        ),
    )

    val RUN_BY_ID: Map<String, Run> = RUNS.associateBy { it.id }

    /** 原型默认展开的时间线步骤（实测 7 枚，取自各步 `open: true`）。 */
    val DEFAULT_EXPANDED_STEP_IDS: List<String> = listOf("nc-4", "nc-5", "cl-3", "sb-3", "ec-4", "fs-3", "fs-4")
}
