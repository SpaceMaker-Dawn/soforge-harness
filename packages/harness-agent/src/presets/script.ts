/**
 * 1098 R-01：剧本统筹智能体（agent-script 插件，预案见 DESIGN-AGENTS-SKILLS.md §5.12）。
 *
 * 1102（1099 D-19）：骨架选型与 spec 已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 吃小说章节或既有剧本，交付爆款拆解结论 + 设定基线 + 候选清单；计划里没有技能步，
 * 本角色本身不出图。1117 I-02：可调集声明位随该轴整面退场（调起执行链已先随 I-03／I-04 删除）。
 * 首步键 `analyze`（1114 D-01：形态轴退场，`analyze` 只剩步键义，不再是用户可选形态）；
 * 1133：小说文本经 `AgentRunInput.documents` 随运行输入提交，模型用 `read_document` 分页读取，
 * `chapterText` 为历史位。
 * `baseline` 八字面与既有角色预设同键，便于接手方直读。
 * 隔离红线同其它预设：只导出编译期常量，不 import 宿主能力。
 */

export { scriptPreset } from '../identity.ts'
