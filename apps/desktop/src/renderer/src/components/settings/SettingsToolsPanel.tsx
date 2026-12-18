import type { CSSProperties } from 'react'
import { SettingsSkillsPanel } from './SettingsSkillsPanel'

export interface SettingsToolsPanelProps {
  style?: CSSProperties
}

/**
 * 1091 I-03：设置中心「工具管理」分区入口（本文件一直是该分区的挂载点）。
 *
 * 1109（用户裁定「技能页整页内容并入工具管理」）：本页承接原「技能管理」整页内容——
 * 技能列表（内置／自定义分组＋搜索＋启停）、每技能的默认参数与阶段草稿、技能包，
 * 以及新建／导入／删除／保存与脏态确认。页面壳与全部逻辑仍在 `SettingsSkillsPanel.tsx`
 * （文件名按内容命名，槽位由本组件与 `SettingsScreen.tsx` 决定），页头词条改读 `settings.tools.*`，
 * 所以导航名「工具管理」与页面标题一致，而分区内的技能词条保持原键位——回退只需把两枚挂载换回原槽。
 *
 * 1091 I-04／OBS-1 的两组空骨架（`imageGroup`／`primitiveGroup`，当时靠「标题下暂无条目」指向
 * 编译期词表）随本批不再渲染：I-06／I-07 从未落码，页面已有真实内容后两组空标题只会误导。
 * `imageGroup` 仍被「工作流模板」页复用故键位保留；`primitiveGroup` 无渲染点，已随该批从当时的六语词条面删除（1118 收敛后词条面为三语）。
 */
export function SettingsToolsPanel({ style }: SettingsToolsPanelProps) {
  return <SettingsSkillsPanel style={style} />
}
