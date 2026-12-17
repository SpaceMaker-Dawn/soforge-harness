package com.soforge.mobile.core.data.seed

import com.soforge.mobile.core.model.*

/**
 * 种子产物（§4.7）。实测 13 枚（js/content.js 的 ARTIFACTS_INIT）。
 * 预览形态分布：{`gallery`:5,`doc`:4,`code`:1,`diff`:1,`table`:2}
 *
 * `doc` / `table` 两型在原型里是 docPreview / tablePreview 产出的 **HTML 串**（实测 4 + 2 枚）。
 * 本文件在生成期把它们解析成 [ArtifactPreview.Document] / [ArtifactPreview.Table]，
 * 并用与原型模板逐字相同的序列化做**回环比对**（不一致即生成失败），因此运行期无 HTML 解析（§7 RISK-06）。
 */
object ArtifactSeed {

    /** 新→旧（原型 ARTIFACTS 经 `unshift` 累积后的展示序）。 */
    val ARTIFACTS: List<Artifact> = listOf(
        Artifact(
            id = "art-char-lead", type = ArtifactType.Image, typeLabel = "图",
            filename = "char-lead-沈砚.set.json", title = "角色主图 + 三视图 · 沈砚", runId = "char-lead",
            agent = "agent-character", meta = "4 帧 · 3:4 · 1080×1440", size = "1.4 KB", time = "6 分钟前",
            previewKind = PreviewKind.Gallery,
            preview = ArtifactPreview.Gallery(listOf(GenFrame("3/4", Tone.Lime, "user", "角色主图", "3:4 · 1080×1440"), GenFrame("3/4", Tone.Sky, "user", "正面", "三视图 · 纯色背景"), GenFrame("3/4", Tone.Violet, "user", "侧面", "三视图 · 轮廓"), GenFrame("3/4", Tone.Amber, "user", "背面", "三视图 · 外套结构"))),
            content = "{\n  \"set\": \"沈砚 · 主图与三视图\",\n  \"frames\": [\n    \"角色主图\",\n    \"正面\",\n    \"侧面\",\n    \"背面\"\n  ],\n  \"ratio\": \"3:4\"\n}",
            mime = "application/json", path = "assets/characters/沈砚/lead.set.json"
        ),
        Artifact(
            id = "art-char-detail", type = ArtifactType.Image, typeLabel = "图",
            filename = "char-detail-沈砚.set.json", title = "服饰纹样细节图 ×3", runId = "char-lead",
            agent = "agent-character", meta = "3 帧 · 局部细化", size = "1.1 KB", time = "6 分钟前",
            previewKind = PreviewKind.Gallery,
            preview = ArtifactPreview.Gallery(listOf(GenFrame("1/1", Tone.Lime, "user", "面部特写", "五官 · 下颌线"), GenFrame("4/3", Tone.Coral, "brush", "袖口磨损", "材质与缝线"), GenFrame("1/1", Tone.Amber, "blade", "铜牌", "道具 · 编号尾勾"))),
            content = "{\n  \"set\": \"沈砚 · 细节设定图\",\n  \"frames\": [\n    \"面部特写\",\n    \"袖口磨损\",\n    \"铜牌\"\n  ]\n}",
            mime = "application/json", path = "assets/characters/沈砚/detail.set.json"
        ),
        Artifact(
            id = "art-char-card", type = ArtifactType.Doc, typeLabel = "文档",
            filename = "沈砚.md", title = "角色设定卡 · 沈砚", runId = "char-lead",
            agent = "agent-character", meta = "Markdown · 5 节", size = "0.8 KB", time = "7 分钟前",
            previewKind = PreviewKind.Doc,
            preview = ArtifactPreview.Document("角色设定卡 · 沈砚", listOf("第 1–3 章提取", "待确认", "角色智能体"), listOf(DocBlock.Paragraph("走私船调度，自称「跑腿的」。说话短句、报口令，不解释也不道歉。"), DocBlock.SubHeading("外形"), DocBlock.Paragraph("短发，鬓角先白；深灰防水外套，袖口磨损，内袋缝了一层油布。站姿偏侧，重心在后脚。"), DocBlock.SubHeading("标识物"), DocBlock.Paragraph("半枚铜牌、伞、被磨掉编号的船票。"), DocBlock.Callout("出图口径", "3:4 纯色背景，概念设计光影；细节图在主图上做局部强化。"), DocBlock.Foot(listOf("3 章提取", "5 节", "置信度 高")))),
            content = "# 角色设定卡 · 沈砚\n\n由「角色智能体」从第 1–3 章提取 · 待确认\n\n## 基本\n- 姓名：沈砚（走私船调度，自称「跑腿的」）\n- 年龄：三十一 · 身高：184 · 惯用手：左\n- 标识物：半枚铜牌、伞、被磨掉编号的船票\n\n## 外形\n- 短发，鬓角先白；下颌线硬，说话时不看人看出口\n- 深灰防水外套，袖口磨损，内袋缝了一层油布\n- 站姿偏侧，重心在后脚——随时能走\n\n## 性格与口吻\n克制、报口令式，句子短；不解释，不道歉。紧张时会去摸伞柄。\n\n## 关系\n- 林渡：互不信任，暂成同盟（第 3 章起）\n- 「老七」：未露面，铜牌的另一半在他手上\n\n---\n出图口径：3:4 · 纯色背景 · 概念设计光影",
            mime = "text/markdown", path = "settings/characters/沈砚.md"
        ),
        Artifact(
            id = "art-quota", type = ArtifactType.Data, typeLabel = "数据",
            filename = "quota-1217.json", title = "出图额度用量", runId = "char-lead",
            agent = "agent-character", meta = "JSON · 今日 26 / 60", size = "0.3 KB", time = "7 分钟前",
            previewKind = PreviewKind.Code,
            preview = ArtifactPreview.Code("{\n  \"day\": \"2026-12-17\",\n  \"used\": 26,\n  \"limit\": 60,\n  \"remaining\": 34,\n  \"pendingRequest\": {\n    \"count\": 12,\n    \"workflow\": \"soforge_visual_xl\",\n    \"ratio\": \"3:4\"\n  },\n  \"breakdown\": {\n    \"agent-character\": 14,\n    \"agent-ecommerce\": 8,\n    \"agent-food\": 4\n  },\n  \"retryCounted\": true\n}"),
            content = "{\n  \"day\": \"2026-12-17\",\n  \"used\": 26,\n  \"limit\": 60,\n  \"remaining\": 34,\n  \"pendingRequest\": {\n    \"count\": 12,\n    \"workflow\": \"soforge_visual_xl\",\n    \"ratio\": \"3:4\"\n  },\n  \"breakdown\": {\n    \"agent-character\": 14,\n    \"agent-ecommerce\": 8,\n    \"agent-food\": 4\n  },\n  \"retryCounted\": true\n}",
            mime = "application/json", path = "runs/char-lead/artifacts/quota-1217.json"
        ),
        Artifact(
            id = "art-ch3", type = ArtifactType.Doc, typeLabel = "文档",
            filename = "ch03-雨夜来客.md", title = "第 3 章 · 雨夜来客", runId = "novel-ch3",
            agent = "agent-novelist", meta = "2,140 字 · 视角 林渡", size = "0.7 KB", time = "3 分钟前",
            previewKind = PreviewKind.Doc,
            preview = ArtifactPreview.Document("第 3 章 · 雨夜来客", listOf("2,140 字", "视角 林渡", "小说创作智能体"), listOf(DocBlock.Paragraph("雨是从铜牌递过来那一刻开始下的。"), DocBlock.Paragraph("沈砚把牌塞进她掌心，指节冰凉，像刚从水里捞出来。牌面上刻的编号被磨掉了一半，只剩一个尾勾。"), DocBlock.Paragraph("「明天七点。」他说，「船不等人的。」林渡没有问船去哪——上一回她追问，他用整整一章的沉默回答她。"), DocBlock.SubHeading("本章伏笔"), DocBlock.Paragraph("半枚铜牌 · 七点的船 · 二楼熄灯"), DocBlock.Foot(listOf("2,140 字", "3 处伏笔", "未写盘")))),
            content = "# 第 3 章 · 雨夜来客\n\n第 3 章 · 2,140 字 · 视角 林渡 · 时态 过去\n\n雨是从铜牌递过来那一刻开始下的。\n\n沈砚把牌塞进她掌心，指节冰凉，像刚从水里捞出来。牌面上刻的编号被磨掉了一半，只剩一个尾勾，像谁随手划的一道伤口。\n\n「明天七点。」他说，「船不等人的。」\n\n林渡没有问船去哪。她知道问了也是白问——上一回她追问，他用整整一章的沉默回答她。\n\n巷口的灯坏了两盏，剩下的那盏忽明忽暗，把两个人的影子拉得很长，长到能在青砖上叠在一起。\n\n## 本章伏笔\n1. 半枚铜牌 · 编号尾勾\n2. 七点的船 · 未说目的地\n3. 二楼熄灯 · 有人先走了",
            mime = "text/markdown", path = "chapters/ch03-雨夜来客.md"
        ),
        Artifact(
            id = "art-ch3-diff", type = ArtifactType.Doc, typeLabel = "文档",
            filename = "ch03-ending.patch", title = "第 3 章结尾段改写 · 待写盘", runId = "novel-ch3",
            agent = "agent-novelist", meta = "2 个文件 · +5 −3", size = "0.9 KB", time = "2 分钟前",
            previewKind = PreviewKind.Diff,
            preview = ArtifactPreview.Diff(listOf(DiffFile("chapters/ch03-雨夜来客.md", listOf(DiffLine(DiffSign.Ctx, "## 结尾段"), DiffLine(DiffSign.Del, "沈砚把伞放在门边，转身走了。雨声盖过了一切，谁也没有再开口。"), DiffLine(DiffSign.Del, "他走出巷口时回头看了一眼，二楼的灯已经熄了。"), DiffLine(DiffSign.Add, "沈砚把伞放在门边，伞尖在青砖上磕出一声轻响。"), DiffLine(DiffSign.Add, "「明天的船，七点。」他背对着她报时间，像报一句口令。"), DiffLine(DiffSign.Add, "林渡没有应声。她听见雨重新压下来，把那三个字压进了潮湿里。"), DiffLine(DiffSign.Ctx, ""), DiffLine(DiffSign.Ctx, "（本章伏笔：铜牌 · 七点的船 · 二楼熄灯）"))), DiffFile("settings/characters/沈砚.md", listOf(DiffLine(DiffSign.Del, "出场章节: 1, 2"), DiffLine(DiffSign.Add, "出场章节: 1, 2, 3"), DiffLine(DiffSign.Add, "本章新增细节: 伞、报口令式的说话方式"), DiffLine(DiffSign.Ctx, "关系: 与林渡互不信任，暂成同盟"))))),
            content = "diff --git a/chapters/ch03-雨夜来客.md b/chapters/ch03-雨夜来客.md\n--- a/chapters/ch03-雨夜来客.md\n+++ b/chapters/ch03-雨夜来客.md\n@@ -1,6 +1,8 @@\n ## 结尾段\n-沈砚把伞放在门边，转身走了。雨声盖过了一切，谁也没有再开口。\n-他走出巷口时回头看了一眼，二楼的灯已经熄了。\n+沈砚把伞放在门边，伞尖在青砖上磕出一声轻响。\n+「明天的船，七点。」他背对着她报时间，像报一句口令。\n+林渡没有应声。她听见雨重新压下来，把那三个字压进了潮湿里。\n \n （本章伏笔：铜牌 · 七点的船 · 二楼熄灯）\ndiff --git a/settings/characters/沈砚.md b/settings/characters/沈砚.md\n--- a/settings/characters/沈砚.md\n+++ b/settings/characters/沈砚.md\n@@ -1,6 +1,8 @@\n-出场章节: 1, 2\n+出场章节: 1, 2, 3\n+本章新增细节: 伞、报口令式的说话方式\n 关系: 与林渡互不信任，暂成同盟",
            mime = "text/x-diff", path = "chapters/ch03-雨夜来客.md"
        ),
        Artifact(
            id = "art-sb-table", type = ArtifactType.Data, typeLabel = "数据",
            filename = "storyboard-ep02.csv", title = "第 2 集分镜表 · 8 镜", runId = "storyboard-ep02",
            agent = "agent-storyboard", meta = "CSV · 8 镜 · 6 列", size = "1.8 KB", time = "9 分钟前",
            previewKind = PreviewKind.Table,
            preview = ArtifactPreview.Table("第 2 集 · 雨夜来客", listOf("镜", "画面", "景别 / 机位", "镜头", "拍摄理由", "时长"), listOf(listOf("01", "雨巷远景", "林渡立于檐下", "50mm / 全景", "铜牌反光作视觉钩", "4.5s"), listOf("02", "伞尖磕砖", "特写 · 手部", "85mm / 特写", "以声代情，压住台词", "1.8s"), listOf("03", "沈砚背身报时间", "中景 · 过肩", "35mm / 中景", "保留出口在画面内", "3.2s"), listOf("04", "半枚铜牌", "微距", "100mm / 微距", "磨掉的编号只给尾勾", "2.4s"), listOf("05", "灯坏两盏", "空镜", "24mm / 远景", "忽明忽暗作节奏切割", "2.0s"), listOf("06", "影子叠合", "低机位", "35mm / 全景", "情感唯一一次外露", "5.0s"), listOf("07", "二楼熄灯", "仰拍", "50mm / 中景", "第三方视角暗示有人在等", "2.6s"), listOf("08", "雨重新压下来", "收束空镜", "85mm / 特写", "用环境音收尾", "3.5s"))),
            content = "镜号,画面,景别与机位,镜头,拍摄理由,时长\n01,雨巷远景,林渡立于檐下,50mm / 全景,铜牌反光作视觉钩,4.5s\n02,伞尖磕砖,特写 · 手部,85mm / 特写,以声代情，压住台词,1.8s\n03,沈砚背身报时间,中景 · 过肩,35mm / 中景,保留出口在画面内,3.2s\n04,半枚铜牌,微距,100mm / 微距,磨掉的编号只给尾勾,2.4s\n05,灯坏两盏,空镜,24mm / 远景,忽明忽暗作节奏切割,2.0s\n06,影子叠合,低机位,35mm / 全景,情感唯一一次外露,5.0s\n07,二楼熄灯,仰拍,50mm / 中景,第三方视角暗示有人在等,2.6s\n08,雨重新压下来,收束空镜,85mm / 特写,用环境音收尾,3.5s",
            mime = "text/csv", path = "runs/storyboard-ep02/artifacts/storyboard-ep02.csv"
        ),
        Artifact(
            id = "art-sb-prompt", type = ArtifactType.Doc, typeLabel = "文档",
            filename = "shot-prompts-ep02.md", title = "逐镜提示词与拍摄理由", runId = "storyboard-ep02",
            agent = "agent-storyboard", meta = "8 镜 · 含交接建议", size = "0.8 KB", time = "9 分钟前",
            previewKind = PreviewKind.Doc,
            preview = ArtifactPreview.Document("第 2 集 · 逐镜提示词", listOf("8 镜", "不产出图片", "分镜统筹智能体"), listOf(DocBlock.SubHeading("02 · 伞尖磕砖"), DocBlock.Paragraph("提示词：湿青砖地面特写，伞尖金属触砖瞬间，水花微溅，冷灰主调，侧逆光。理由：以声代情。"), DocBlock.SubHeading("03 · 沈砚背身报时间"), DocBlock.Paragraph("提示词：深灰防水外套背影，窄巷纵深，坏灯忽明忽暗，右侧留出出口。理由：维持「随时能走」。"), DocBlock.Callout("交接", "镜头 02 / 04 / 06 建议交「原画智能体」接手成图，本智能体不出图。"), DocBlock.Foot(listOf("8 镜", "3 处待交接")))),
            content = "# 第 2 集 · 逐镜提示词与拍摄理由\n\n由「分镜统筹智能体」产出 · 8 镜 · 不产出图片\n\n## 02 · 伞尖磕砖\n- 提示词：湿青砖地面特写，伞尖金属触砖瞬间，水花微溅，冷灰主调，侧逆光\n- 反向：文字、水印、多余手部\n- 拍摄理由：以声代情，避免让角色把情绪说出口\n\n## 03 · 沈砚背身报时间\n- 提示词：深灰防水外套背影，窄巷纵深，坏灯忽明忽暗，画面右侧留出出口\n- 拍摄理由：出口常驻画面，维持「随时能走」的人物设定\n\n## 06 · 影子叠合\n- 提示词：低机位长影，两道人影在青砖上交叠，雨丝逆光，冷暖分界在中线\n- 拍摄理由：全章唯一一次情感外露，用影子代替动作\n\n---\n交接：镜头 02 / 04 / 06 建议交「原画智能体」接手成图",
            mime = "text/markdown", path = "runs/storyboard-ep02/artifacts/shot-prompts-ep02.md"
        ),
        Artifact(
            id = "art-ecom-set", type = ArtifactType.Image, typeLabel = "图",
            filename = "sku1102-详情页.set.json", title = "保温杯详情页配图 ×8", runId = "ecom-detail",
            agent = "agent-ecommerce", meta = "8 帧 · 无字底图", size = "1.9 KB", time = "4 分钟前",
            previewKind = PreviewKind.Gallery,
            preview = ArtifactPreview.Gallery(listOf(GenFrame("1/1", Tone.Coral, "cart", "白底主图", "800×800 · 正面"), GenFrame("3/4", Tone.Amber, "image", "手持场景", "750×1000 · 通勤"), GenFrame("3/4", Tone.Green, "image", "桌面场景", "750×1000 · 办公桌"), GenFrame("3/4", Tone.Sky, "external", "卖点底图", "文案位留白 · 右上"))),
            content = "{\n  \"set\": \"SKU-1102 详情页配图\",\n  \"frames\": [\n    \"白底主图 800×800 · 正面\",\n    \"手持场景 750×1000 · 通勤\",\n    \"桌面场景 750×1000 · 办公桌\",\n    \"卖点底图 文案位留白 · 右上\"\n  ],\n  \"textFree\": true\n}",
            mime = "application/json", path = "assets/sku/SKU-1102/detail.set.json"
        ),
        Artifact(
            id = "art-material", type = ArtifactType.Data, typeLabel = "数据",
            filename = "material-checklist.csv", title = "素材清单与留白位", runId = "ecom-detail",
            agent = "agent-retail-ops", meta = "CSV · 5 条 · 3 处留白", size = "1.2 KB", time = "4 分钟前",
            previewKind = PreviewKind.Table,
            preview = ArtifactPreview.Table("缺主图 6 个 · 已按类目排序", listOf("SKU", "商品", "素材", "尺寸", "状态", "主力智能体"), listOf(listOf("SKU-1102", "保温杯 480ml", "白底主图", "800×800", "缺", "agent-ecommerce"), listOf("SKU-1102", "保温杯 480ml", "使用场景图", "750×1000", "待补", "agent-ecommerce"), listOf("SKU-1102", "保温杯 480ml", "卖点图（留文案位）", "750×1000", "缺", "agent-ecommerce"), listOf("SKU-2044", "焖烧罐 350ml", "白底主图", "800×800", "已备", "agent-ecommerce"), listOf("SKU-2044", "焖烧罐 350ml", "尺寸对照图", "750×750", "缺", "agent-furniture"))),
            content = "SKU,商品,素材,尺寸,状态,主力智能体\nSKU-1102,保温杯 480ml,白底主图,800×800,缺,agent-ecommerce\nSKU-1102,保温杯 480ml,使用场景图,750×1000,待补,agent-ecommerce\nSKU-1102,保温杯 480ml,卖点图（留文案位）,750×1000,缺,agent-ecommerce\nSKU-2044,焖烧罐 350ml,白底主图,800×800,已备,agent-ecommerce\nSKU-2044,焖烧罐 350ml,尺寸对照图,750×750,缺,agent-furniture",
            mime = "text/csv", path = "runs/ecom-detail/artifacts/material-checklist.csv"
        ),
        Artifact(
            id = "art-frame-ep02", type = ArtifactType.Image, typeLabel = "图",
            filename = "ep02-frames.set.json", title = "第 2 集分镜画面 · 3 帧", runId = "art-frame-ep02",
            agent = "agent-artist", meta = "3 帧 · 已完成 · 可直接用", size = "0.7 KB", time = "26 分钟前",
            previewKind = PreviewKind.Gallery,
            preview = ArtifactPreview.Gallery(listOf(GenFrame("16/9", Tone.Sky, "clapper", "EP02-S01", "50mm · 全景"), GenFrame("16/9", Tone.Violet, "clapper", "EP02-S02", "85mm · 特写"), GenFrame("16/9", Tone.Lime, "clapper", "EP02-S03", "35mm · 过肩"))),
            content = "{\n  \"set\": \"第 2 集 · 分镜画面\",\n  \"producer\": \"agent-artist\",\n  \"workflow\": \"soforge_artist_single_v2\",\n  \"frames\": [\n    {\n      \"id\": \"EP02-S02\",\n      \"title\": \"伞尖磕砖\",\n      \"ratio\": \"16:9\",\n      \"steps\": 48,\n      \"seed\": 771204,\n      \"out\": \"ep02-s02.png\"\n    },\n    {\n      \"id\": \"EP02-S04\",\n      \"title\": \"半枚铜牌\",\n      \"ratio\": \"1:1\",\n      \"steps\": 48,\n      \"seed\": 771231,\n      \"out\": \"ep02-s04.png\"\n    },\n    {\n      \"id\": \"EP02-S06\",\n      \"title\": \"影子叠合\",\n      \"ratio\": \"16:9\",\n      \"steps\": 40,\n      \"seed\": 771288,\n      \"out\": \"ep02-s06.png\"\n    }\n  ],\n  \"note\": \"原型内为占位画面，导出的是出图清单而非位图\"\n}",
            mime = "application/json", path = "assets/storyboard/EP02/frames.set.json"
        ),
        Artifact(
            id = "art-break", type = ArtifactType.Doc, typeLabel = "文档",
            filename = "ch03-breakdown.md", title = "第 3 章爆款拆解结论", runId = "script-break",
            agent = "agent-script", meta = "3 个钩子 · 设定基线", size = "0.9 KB", time = "48 分钟前",
            previewKind = PreviewKind.Doc,
            preview = ArtifactPreview.Document("第 3 章 · 爆款拆解结论", listOf("剧本统筹智能体", "设定基线 + 候选清单"), listOf(DocBlock.SubHeading("三个钩子"), DocBlock.Paragraph("半枚铜牌（信息缺口）· 七点的船（可执行悬念）· 二楼熄灯（三角压力）"), DocBlock.SubHeading("设定基线"), DocBlock.Paragraph("视角锁定林渡；沈砚口吻为短句报口令；雨贯穿第 2–4 章，不可中途放晴。"), DocBlock.Callout("风险提示", "第 3 章改写了结尾段，与第 4 章开篇衔接需复核。"), DocBlock.Foot(listOf("3 个钩子", "4 条基线", "3 处交接")))),
            content = "# 第 3 章 · 爆款拆解结论\n\n由「剧本统筹智能体」产出 · 设定基线 + 候选清单\n\n## 三个钩子\n1. **半枚铜牌**：信息缺口在第一段就建立，读者必须往下走才知道另一半在谁手上。\n2. **七点的船**：给了时间不給地点，制造可执行的悬念——下一章必须兑现。\n3. **二楼熄灯**：第三方在场，把二人对峙升级为三角压力。\n\n## 设定基线\n- 视角锁定林渡，全章不得出现沈砚内心描写\n- 沈砚口吻：短句、报口令、不解释\n- 天气持续，不可在中途放晴（贯穿第 2–4 章）\n\n## 候选清单（可点名的子智能体）\n- 场景：雨巷 · 二楼窗口 → 场景智能体\n- 道具：半枚铜牌 → 武器智能体（器物口径复用）\n- 人物：沈砚新增细节（伞、油布内袋）→ 角色智能体\n\n> 风险提示：第 3 章改写了结尾段，与第 4 章开篇衔接需复核。",
            mime = "text/markdown", path = "runs/script-break/artifacts/ch03-breakdown.md"
        ),
        Artifact(
            id = "art-food-set", type = ArtifactType.Image, typeLabel = "图",
            filename = "winter-set.set.json", title = "冬阴功图组 · 4 帧", runId = "food-set",
            agent = "agent-food", meta = "4 帧 · 菜名价格后期添加", size = "1.5 KB", time = "刚刚",
            previewKind = PreviewKind.Gallery,
            preview = ArtifactPreview.Gallery(listOf(GenFrame("4/3", Tone.Amber, "cup", "菜品主图", "4:3 · 俯视 45°"), GenFrame("1/1", Tone.Coral, "cup", "汤面特写", "油光与香草"), GenFrame("16/9", Tone.Green, "cup", "套餐场景", "堂食桌面"), GenFrame("1/1", Tone.Sky, "cup", "外卖容器", "同菜品对照"))),
            content = "{\n  \"set\": \"冬季套餐 · 冬阴功\",\n  \"frames\": [\n    \"菜品主图\",\n    \"汤面特写\",\n    \"套餐场景\",\n    \"外卖容器\"\n  ],\n  \"textFree\": true\n}",
            mime = "application/json", path = "assets/menu/winter/冬阴功.set.json"
        ),
    )

    val ARTIFACT_BY_ID: Map<String, Artifact> = ARTIFACTS.associateBy { it.id }
}
