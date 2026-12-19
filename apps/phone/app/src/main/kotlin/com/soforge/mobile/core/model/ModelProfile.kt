package com.soforge.mobile.core.model

/**
 * 可选模型（2026-12-18 模型接入批新增；**蓝本无此实体**——`design/mobile/js/data.js` 里
 * 只有 `ENVS` 的 `model` 那一枚运行环境，没有可切换的模型清单，见 README §5 行 21）。
 *
 * 四条口径：
 * · 与 [EnvProfile] 不同轴：`EnvId.Model` 说的是「模型网关」这台**环境**在线与否，
 *   本实体是「这次由哪个模型来跑」的候选项；两者互不派生。
 * · [id] 用 kebab 形制（同 `Preset.id = "agent-character"`），只做选中态的外键，不进界面。
 * · [name] 与 [short] 都是**数据内容**（不是 chrome 文案），按 §7 RISK-03 的边界随种子落字面：
 *   [name] 给选择列表，[short] 给输入框动作条那颗紧凑选择器（宽度预算只够六字上下）。
 * · [provider] 是「跑在哪一侧」的一句话归属（本机 / 云端），演示字面，不参与任何判定。
 *
 * ⚠ 骨架期这份清单**只作用界面**：选中态既不写进 [com.soforge.mobile.core.model.CreateDraft]，
 * 也不随 `sendFollowup` 外发（契约里没有带模型的命令腿）。真实接入时再加命令，不在这里假装连通。
 */
data class ModelProfile(
    val id: String,
    val name: String,
    val provider: String,
    val short: String
)
