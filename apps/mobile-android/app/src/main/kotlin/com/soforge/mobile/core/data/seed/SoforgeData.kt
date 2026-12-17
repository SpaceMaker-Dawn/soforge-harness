package com.soforge.mobile.core.data.seed

import com.soforge.mobile.R
import com.soforge.mobile.core.model.*

/**
 * 静态种子（§4.2 / §4.8）。**由 design/mobile 的原型数据生成**（脚本 seed-extract + gen-seed-kotlin），
 * 计数与 js 侧实测一一对应：预设 15 / 分组 3 / 档位 2
 * / 工具元信息 4 / 环境 4 / 工作区 5
 * （mobile 3 + pc 2）/ 流程 3。
 *
 * 两条口径：
 * · 这里的中文是**数据内容**（专家名、标语、建议句、环境描述），不是界面固定文案，
 *   故按 §7 RISK-03 的边界留在种子字面量里；界面 chrome 文案一律走 res/values/strings.xml
 *   （工具表的 name / desc 是唯一例外，已改 `@StringRes` 引用）。
 * · [Preset.envs] 只保留 `id + recommended`：原型 `envOptions()` 返回的是完整环境对象的拷贝，
 *   与 [ENVS] 双源（§8 D-06 同类问题），骨架以 id 外键 + [ENVS] 为准。
 */
object SoforgeData {

    val PRESETS: List<Preset> = listOf(
        Preset(
            id = "agent-character", name = "角色智能体", short = "角色",
            group = PresetGroupId.Visual, flow = FlowKind.Image, icon = "user",
            tone = Tone.Lime, tier = TierId.FullAccess, ratio = "3:4",
            topic = "角色", tagline = "从小说章节提取或从零创作角色设定，调用文生图生成角色主图，并按需生成细节设定图。",
            caps = listOf("章节提取", "角色主图", "三视图", "细节设定图"),
            output = "设定卡 + 主图 + 三视图 + 细节图",
            tools = ToolFlags.IMAGE_MODEL_FILES,
            suggestions = listOf("从第 2 章提取主角设定，出主图与三视图，先不要写回设定库。", "从零创作反派角色：给出 3 版外形方向，选定后出主图。", "按既有设定补一张服饰纹样细节图，保持脸部不变。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-scene", name = "场景智能体", short = "场景",
            group = PresetGroupId.Visual, flow = FlowKind.Image, icon = "globe",
            tone = Tone.Sky, tier = TierId.FullAccess, ratio = "16:9",
            topic = "场景", tagline = "从小说章节提取或从零创作场景设定，调用文生图生成场景主图，并按需生成细节设定图。",
            caps = listOf("世界观场景", "场景主图", "氛围光照", "细节设定图"),
            output = "场景卡 + 主图 + 氛围组图",
            tools = ToolFlags.IMAGE_MODEL_FILES,
            suggestions = listOf("为第 3 章的雨巷出一张 16:9 场景主图，末世古风光照。", "归纳世界观里的三个标志性场景，各出一张概念图。", "基于已有主图补一张建筑材质细节图。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-monster", name = "怪物智能体", short = "怪物",
            group = PresetGroupId.Visual, flow = FlowKind.Image, icon = "claw",
            tone = Tone.Violet, tier = TierId.FullAccess, ratio = "3:4",
            topic = "怪物", tagline = "从小说章节提取或从零创作怪物设定，调用文生图生成怪物主图，并按需生成细节设定图。",
            caps = listOf("生物设定", "怪物主图", "形态细节", "体型比例"),
            output = "设定卡 + 主图 + 细节图",
            tools = ToolFlags.IMAGE_MODEL_FILES,
            suggestions = listOf("按第 4 章描写出一只雾中巨兽，给主图加鳞甲细节图。", "从零设计三种首领怪形态，各出一张立绘再比较。", "保持既定风格，补一张怪物与角色的体型比例参照图。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-weapon", name = "武器智能体", short = "武器",
            group = PresetGroupId.Visual, flow = FlowKind.Image, icon = "blade",
            tone = Tone.Coral, tier = TierId.FullAccess, ratio = "4:3",
            topic = "武器", tagline = "从小说章节提取或从零创作武器设定，调用文生图生成武器主图，并按需生成细节设定图。",
            caps = listOf("器物设定", "武器主图", "结构解构", "纹样细节"),
            output = "设定卡 + 主图 + 解构图",
            tools = ToolFlags.IMAGE_MODEL_FILES,
            suggestions = listOf("给主角的佩剑出主图与结构解构图，标注三处纹样来源。", "从章节里提取所有提到兵刃，列出设定候选清单。", "按既有设定补一张剑柄缠绳特写。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-vehicle", name = "载具智能体", short = "载具",
            group = PresetGroupId.Visual, flow = FlowKind.Image, icon = "car",
            tone = Tone.Amber, tier = TierId.FullAccess, ratio = "16:9",
            topic = "载具", tagline = "从小说章节提取或从零创作载具设定，调用文生图生成载具主图，并按需生成细节设定图。",
            caps = listOf("载具设定", "三视图", "内饰细节", "磨损状态"),
            output = "设定卡 + 主图 + 三视图",
            tools = ToolFlags.IMAGE_MODEL_FILES,
            suggestions = listOf("为一艘走私艇出主图与侧/正/背三视图，赛博废土质感。", "按章节里的旧卡车设定补一张驾驶室内饰细节图。", "给同一载具出干净版与战损版两张对比图。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-ecommerce", name = "电商智能体", short = "电商",
            group = PresetGroupId.Commerce, flow = FlowKind.Image, icon = "cart",
            tone = Tone.Coral, tier = TierId.Ask, ratio = "1:1",
            topic = "商品", tagline = "按平台规范与商品类目生成详情页配图：白底主图、场景图与卖点图，无字底图、文案后期添加。",
            caps = listOf("平台规范", "白底主图", "场景图", "卖点图"),
            output = "白底主图 + 场景图 + 卖点图",
            tools = ToolFlags.IMAGE_MODEL_FILES_PUBLISH,
            suggestions = listOf("给这款保温杯出 800×800 白底主图与 3 张场景图，先不推店铺。", "按类目重拍同一商品的卖点图，留出文案位。", "读商品资料生成整套详情页配图清单，交我确认后再出图。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-food", name = "食品智能体", short = "食品",
            group = PresetGroupId.Commerce, flow = FlowKind.Image, icon = "cup",
            tone = Tone.Amber, tier = TierId.Ask, ratio = "4:3",
            topic = "餐品", tagline = "为点餐系统生成餐品配图：菜品主图、质感特写与套餐场景图，无字底图、菜名价格后期添加。",
            caps = listOf("菜品形态", "风味区", "质感特写", "套餐场景"),
            output = "菜品主图 + 质感特写 + 套餐图",
            tools = ToolFlags.IMAGE_MODEL_FILES_PUBLISH,
            suggestions = listOf("给这款冬阴功出主图与一份质感特写，突出汤面油光。", "按冬季套餐出 4 张一组的套餐场景图，留菜名文案位。", "同一菜品出堂食与外卖两种容器版本对比。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-furniture", name = "家具智能体", short = "家具",
            group = PresetGroupId.Commerce, flow = FlowKind.Image, icon = "sofa",
            tone = Tone.Green, tier = TierId.Ask, ratio = "4:3",
            topic = "家具", tagline = "为家具商品生成配图：白底主图、空间场景图、材质细节与成套系列图，尺寸与文案后期添加。",
            caps = listOf("空间场景", "材质细节", "成套系列", "白底主图"),
            output = "白底主图 + 空间图 + 材质细节",
            tools = ToolFlags.IMAGE_MODEL_FILES_PUBLISH,
            suggestions = listOf("给这款三人布艺沙发出白底主图与两张客厅场景图。", "按同一空间补一张面料材质特写与一套系列图。", "同一沙发出浅灰与赭红两个配色的场景对照图。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-script", name = "剧本统筹智能体", short = "剧本",
            group = PresetGroupId.Orchestration, flow = FlowKind.Write, icon = "scissors",
            tone = Tone.Sky, tier = TierId.Ask, ratio = "16:9",
            topic = "剧本", tagline = "拆解小说章节或既有剧本，给出爆款拆解结论、设定基线与候选清单，供可点名的子智能体接手画面；不产出图片。",
            caps = listOf("章节拆解", "设定基线", "候选清单", "口径交接"),
            output = "拆解简报 + 设定基线 + 候选清单",
            tools = ToolFlags.MODEL_FILES,
            suggestions = listOf("拆解第 3 章，给出钩子、反转与设定基线，标注可交接给谁。", "按既有剧本列出人物弧线的三处断点。", "把前两章合并成一份设定基线，冲突项单列待我裁定。"),
            envs = listOf(EnvCandidate(EnvId.Workspace, true), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-storyboard", name = "分镜统筹智能体", short = "分镜",
            group = PresetGroupId.Orchestration, flow = FlowKind.Write, icon = "clapper",
            tone = Tone.Violet, tier = TierId.Ask, ratio = "16:9",
            topic = "分镜", tagline = "按创作指令给出设定要点与分镜表，逐镜产出镜头提示词与拍摄理由，供可点名的子智能体接手成图；不产出图片。",
            caps = listOf("分镜表", "镜头提示词", "拍摄理由", "景别节奏"),
            output = "分镜表 + 逐镜提示词",
            tools = ToolFlags.MODEL_FILES,
            suggestions = listOf("把第 3 章结尾段拆成 8 个镜头，给景别与拍摄理由。", "按分镜表为每个镜头写一条可直接出图的提示词。", "对照既有分镜稿指出节奏拖沓的三处并重排。"),
            envs = listOf(EnvCandidate(EnvId.Workspace, true), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-artist", name = "原画智能体", short = "原画",
            group = PresetGroupId.Orchestration, flow = FlowKind.Image, icon = "brush",
            tone = Tone.Lime, tier = TierId.FullAccess, ratio = "1:1",
            topic = "单张成图", tagline = "先分析一句糙词给出含正向、反向提示词与成图说明的建议卡，确认后出一张能直接用的成图；有改图要求时再改图。",
            caps = listOf("提示词建议卡", "单张成图", "改图", "构图评审"),
            output = "建议卡 + 单张成图",
            tools = ToolFlags.IMAGE_MODEL,
            suggestions = listOf("「雨夜巷口，撑伞的背影」— 先给建议卡，我确认后再出图。", "把这张图的主体从站姿改坐姿，其他保持不变。", "同一句需求出两版构图，附取舍理由。"),
            envs = listOf(EnvCandidate(EnvId.Comfy, true), EnvCandidate(EnvId.Workspace, false), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-retail-ops", name = "网店运营智能体", short = "运营",
            group = PresetGroupId.Orchestration, flow = FlowKind.Ops, icon = "chart",
            tone = Tone.Green, tier = TierId.Ask, ratio = "1:1",
            topic = "运营", tagline = "读商品资料先定平台与类目，按类目换位判定由哪一员主力交付，产出成套图规范、留白位清单与运营结论；不产出图片。",
            caps = listOf("平台与类目", "换位判定", "成套图规范", "留白位清单"),
            output = "运营结论 + 素材清单 + 图规范",
            tools = ToolFlags.MODEL_FILES_PUBLISH,
            suggestions = listOf("读这份商品资料，判定主力交付智能体并列缺项清单。", "给这家店的健康餐类目出成套图规范与留白位清单。", "对照同类目竞品，给出本周上架优先级结论。"),
            envs = listOf(EnvCandidate(EnvId.Workspace, true), EnvCandidate(EnvId.Model, false), EnvCandidate(EnvId.Publish, false))
        ),
        Preset(
            id = "agent-video-blogger", name = "视频博主智能体", short = "博主",
            group = PresetGroupId.Orchestration, flow = FlowKind.Write, icon = "camera",
            tone = Tone.Coral, tier = TierId.Ask, ratio = "9:16",
            topic = "选题", tagline = "读账号现状与热点素材，给出起号路线、选题排期、开场抓手与更新节奏，并把封面口径交给可点名的子智能体；不产出图片。",
            caps = listOf("起号路线", "选题排期", "开场抓手", "封面口径"),
            output = "起号路线 + 选题排期表",
            tools = ToolFlags.MODEL_FILES,
            suggestions = listOf("按这个账号现状给 4 周选题排期，每条配开场抓手。", "把第 3 章改写成一条 60 秒口播稿并给封面口径。", "对照近期热点，指出选题表里最弱的三条。"),
            envs = listOf(EnvCandidate(EnvId.Workspace, true), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-ad-creative", name = "广告创意智能体", short = "广告",
            group = PresetGroupId.Orchestration, flow = FlowKind.Write, icon = "megaphone",
            tone = Tone.Amber, tier = TierId.Ask, ratio = "16:9",
            topic = "广告", tagline = "按广告创作指令先定创意概念与主视觉方向，给出广告脚本骨架与逐条画面口径建议，供可点名的子智能体接手成图；不产出图片。",
            caps = listOf("创意概念", "主视觉方向", "脚本骨架", "画面口径"),
            output = "创意概念 + 脚本骨架 + 画面口径",
            tools = ToolFlags.MODEL_FILES,
            suggestions = listOf("为这款保温杯定 3 个创意概念，给主视觉方向与取舍理由。", "按选定概念出 15 秒脚本骨架与逐镜画面口径。", "把广告口径改得更克制，去掉无法验证的功效表述。"),
            envs = listOf(EnvCandidate(EnvId.Workspace, true), EnvCandidate(EnvId.Model, false))
        ),
        Preset(
            id = "agent-novelist", name = "小说创作智能体", short = "小说",
            group = PresetGroupId.Orchestration, flow = FlowKind.Write, icon = "book",
            tone = Tone.Lime, tier = TierId.FullAccess, ratio = "3:4",
            topic = "章节", tagline = "按创作指令先搭世界观基调与人物弧线、故事线，给出开篇样章与设定要点清单，供可点名的子智能体接手设定图；不产出图片。",
            caps = listOf("世界观基调", "人物弧线", "逐章写作", "设定要点"),
            output = "章节正文 + 设定要点清单",
            tools = ToolFlags.MODEL_FILES,
            suggestions = listOf("续写第 3 章，保持既有视角与克制语气，不要改动已发布章节。", "先搭世界观基调与人物弧线，再给开篇样章 1,200 字。", "把第 2 章结尾改写成更紧的 600 字，附改动说明。"),
            envs = listOf(EnvCandidate(EnvId.Workspace, true), EnvCandidate(EnvId.Model, false))
        ),
    )

    /** 对应原型 PRESET_BY_ID（js/data.js）。 */
    val PRESET_BY_ID: Map<String, Preset> = PRESETS.associateBy { it.id }

    val PRESET_GROUPS: List<PresetGroup> = listOf(
        PresetGroup(PresetGroupId.Visual, "视觉设定", "角色 / 场景 / 怪物 / 武器 / 载具", "image"),
        PresetGroup(PresetGroupId.Commerce, "商业素材", "电商 / 食品 / 家具配图", "cart"),
        PresetGroup(PresetGroupId.Orchestration, "内容与统筹", "写作、分镜、创意与运营", "book"),
    )

    /** 2 档授权（§8 D-04 / §9 Q-04：设计稿闭集，**不对齐**桌面三值 AuthTierId）。 */
    val TIERS: List<TierInfo> = listOf(
        TierInfo(TierId.FullAccess, "full-access", "宿主免应答 · 每次调用仍写审计", Tone.Lime),
        TierInfo(TierId.Ask, "ask", "写盘与出图前逐次确认", Tone.Amber),
    )

    val TIER_BY_ID: Map<TierId, TierInfo> = TIERS.associateBy { it.id }

    /** 工具元信息（第 4 段「工具与权限」；文案走 `@StringRes`）。 */
    val TOOLS: List<ToolMeta> = listOf(
        ToolMeta("image", "image", R.string.tool_image, R.string.tool_image_desc),
        ToolMeta("model", "sparkles", R.string.tool_model, R.string.tool_model_desc),
        ToolMeta("files", "file", R.string.tool_files, R.string.tool_files_desc),
        ToolMeta("publish", "external", R.string.tool_publish, R.string.tool_publish_desc),
    )

    /** 4 枚运行环境；`publish` 恒 limited（§10 判据 13）。 */
    val ENVS: List<EnvProfile> = listOf(
        EnvProfile(EnvId.Comfy, "ComfyUI 引擎", "本机 127.0.0.1:8188 · 采样队列", "image", EnvStatus.Online, "在线"),
        EnvProfile(EnvId.Model, "模型网关", "已注册 2 个模型 · 1 个默认", "sparkles", EnvStatus.Online, "在线"),
        EnvProfile(EnvId.Workspace, "创作工作区", "章节与设定库 · 可写", "folder", EnvStatus.Online, "可写"),
        EnvProfile(EnvId.Publish, "发布通道", "店铺草稿箱 · 仅授权类目", "external", EnvStatus.Limited, "受限"),
    )

    val ENV_BY_ID: Map<EnvId, EnvProfile> = ENVS.associateBy { it.id }

    /**
     * 工作区池（§5.4）。实测 5 枚：mobile 3 / pc 2。
     * **端是数据的属性，不是两份列表**——过滤只在 [com.soforge.mobile.core.data.DemoRepository.workspaces] 一处发生。
     */
    val WORKSPACES: List<Workspace> = listOf(
        Workspace("dawn-forge", "「黎锻」IP 设定库", "长篇 · 12 章 · 4 位成员共享策略", "briefcase", EndKind.Mobile),
        Workspace("shancha", "山茶序 · 食品小店", "电商与菜单素材 · 38 个 SKU", "cart", EndKind.Mobile),
        Workspace("sandbox", "演示沙箱", "临时数据 · 不写真实工作区", "server", EndKind.Mobile),
        Workspace("repo-dawn", "~/projects/dawn-forge", "PC · 工程目录 · 章节 md 与设定 yaml", "folder", EndKind.Pc),
        Workspace("docs-setting", "~/docs/设定库", "PC · 文档目录 · 只读索引 2.1 万条", "book", EndKind.Pc),
    )

    val WORKSPACE_BY_ID: Map<String, Workspace> = WORKSPACES.associateBy { it.id }

    /** 3 条流程模板（[FlowTemplate.artifactTokens] = ART_BUILDERS 的键名，§4.7）。 */
    val FLOWS: List<FlowTemplate> = listOf(
        FlowTemplate(FlowKind.Image, "出图链", listOf("gallery", "setting-card", "quota")),
        FlowTemplate(FlowKind.Write, "写作链", listOf("chapter", "diff", "setting-card")),
        FlowTemplate(FlowKind.Ops, "运营链", listOf("table", "material", "brief")),
    )

    val FLOW_BY_ID: Map<FlowKind, FlowTemplate> = FLOWS.associateBy { it.id }
}
