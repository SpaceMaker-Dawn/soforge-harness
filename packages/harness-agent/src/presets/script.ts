/**
 * 1098 R-01：剧本统筹智能体（agent-script 插件，预案见 DESIGN-AGENTS-SKILLS.md §5.12）。
 *
 * 1102（1099 D-19）：骨架选型、spec 与可调集已迁 `src/identity.ts` 的记录；
 * 本文件只保留语料出处注释与薄转发，不再持有第二份可漂移的语义。
 *
 * 吃小说章节或既有剧本，交付爆款拆解结论 + 设定基线 + 候选清单；计划里没有技能步，
 * 画面交给可点名的子智能体。`callablePresets` 说明「能点名调起谁」，
 * 调起路径与越集拒止已随 1098 I-06…I-10 落码（宿主调度支，异步不等子运行终态）。
 * 首步键 `analyze`、载荷位 `chapterText`（1114 D-01：形态轴退场，`analyze` 只剩步键义，不再是用户可选形态）；
 * `baseline` 八字面与既有角色预设同键，便于接手方直读。
 * 隔离红线同其它预设：只导出编译期常量，不 import 宿主能力。
 */

export { scriptPreset } from '../identity.ts'
