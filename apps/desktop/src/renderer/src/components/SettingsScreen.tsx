import type { CSSProperties } from 'react'
import { useState } from 'react'
import type { AppInfo } from '@desktop/shared/ipc'
import { useI18n } from '@/i18n'
import { SettingsLayout } from '@/layouts'
import { slotsService, useStore, type SettingsSectionContribution } from '@/runtime'
import { ContributionHost } from '@/ui'
import { PluginsPanel } from '@/ui/PluginsPanel'
import { SettingsAboutPanel } from './settings/SettingsAboutPanel'
import { SettingsAgentsPanel } from './settings/SettingsAgentsPanel'
import { SettingsAppearancePanel } from './settings/SettingsAppearancePanel'
import { SettingsConnectionPanel } from './settings/SettingsConnectionPanel'
import { SettingsGeneralPanel } from './settings/SettingsGeneralPanel'
import { SettingsModelPanel } from './settings/SettingsModelPanel'
import { SettingsProfilePanel } from './settings/SettingsProfilePanel'
import { SettingsPromptPresetsPanel } from './settings/SettingsPromptPresetsPanel'
import { SettingsRail, type SettingsRailGroup, type SettingsRailNavItem } from './settings/SettingsRail'
import { SettingsShortcutsPanel } from './settings/SettingsShortcutsPanel'
import { SettingsAgentPresetsPanel } from './settings/SettingsAgentPresetsPanel'
import { SettingsSubagentsPanel } from './settings/SettingsSubagentsPanel'
import { SettingsToolsPanel } from './settings/SettingsToolsPanel'
import { SettingsWorkflowsPanel } from './settings/SettingsWorkflowsPanel'

export type SettingsSection = string

export interface SettingsScreenProps {
  initialSection: SettingsSection
  info: AppInfo | null
  sessionCount: number
  archivedCount: number
  storageLabel: string
  onClose: () => void
  onLogout: () => void
  /** 1069：未登录态资料区的「立即登录」入口 */
  onSignIn?: () => void
  onSection: (section: SettingsSection) => void
}

function extensionSectionId(section: SettingsSectionContribution): string {
  return `ext:${section.owner}:${section.id}`
}

export function SettingsScreen({
  initialSection,
  info,
  sessionCount,
  archivedCount,
  storageLabel,
  onClose,
  onLogout,
  onSignIn,
  onSection,
}: SettingsScreenProps) {
  const { t } = useI18n()
  const extensionSections = useStore(slotsService.sectionsStore)
  const [active, setActive] = useState<SettingsSection>(initialSection)
  const [search, setSearch] = useState('')
  const version = info?.version ?? '0.1.1'

  const navGroups: SettingsRailGroup[] = [
    {
      label: t('settings.groups.harness'),
      items: [
        {
          id: 'agents',
          icon: 'i-sparkles',
          label: t('settings.nav.agents'),
          keywords:
            'agents 智能体管理 智能体 agent 角色智能体 场景 怪物 武器 载具 电商 食品 家具 视频博主 广告创意 小说创作 启用 停用',
        },
        {
          // 1105 落地、更名批：只读「Agent 预设」页（原称「会话模式」；条目由预设目录派生，不写死条数；启停仍在「智能体管理」）
          // 1117 第五腿 keywords 的裁定＝**保留历史词形**：本字段是搜索入口的别名集合而非页面称谓，
          // 同串已并存「会话模式／session modes」（更名前的旧页名）同一形制；D-19 的一级名词退场管的是
          // 显示面（标题／正文／导航名），故「子智能体／subagent」留作找回旧词习惯的别名，`settings-*` 用例
          // 把这条取舍钉成锁（词形丢失即红）。当前称谓「专项能力」已在串内。
          id: 'agent-presets',
          icon: 'i-sparkles',
          label: t('settings.nav.agentPresets'),
          keywords: 'agent presets 预设 Agent 预设 会话模式 session modes 模式 角色 专家 专项能力 会话链 形态 子智能体 subagent',
        },
        {
          // 1109：本槽导航名与词条不变（移动非复制），内容当时是「子智能体只读页」。
          // 1117 第三批起该页改列 `carrier: 'asset'` 的**资产预设**（`assetCarrierEntries`），故本行原述已过期；
          // 1117 第五腿：键名亦随轴退场（`settings.skills.asset*`），页内不再出现「子智能体」词面。
          // keywords 同上一条裁定：保留「子智能体／subagent」历史别名，并补当前称谓「资产预设／asset presets」
          // 以便按新词也检得到——检索面缺新词是真缺口，缺旧词只是取舍。
          id: 'skills',
          icon: 'i-sparkles',
          label: t('settings.nav.skills'),
          keywords: 'skills subagents 技能管理 子智能体 资产预设 asset presets 预设目录 只读',
        },
        {
          id: 'tools',
          icon: 'i-ws-gear',
          label: t('settings.nav.tools'),
          keywords:
            'tools tool 工具管理 工具 技能管理 内置技能 自定义技能 技能包 提示词 默认 prompt 默认参数 启用 停用 绑定 模板 image comfy t2i edit archive custom',
        },
        {
          id: 'workflows',
          icon: 'i-git-branch',
          label: t('settings.nav.workflows'),
          keywords: 'workflows workflow template 工作流模板 工作流 模板 绑定 无静态模板 单段模板',
        },
      ],
    },
    {
      label: t('settings.groups.account'),
      items: [
        {
          id: 'profile',
          icon: 'i-user',
          label: t('settings.nav.profile'),
          keywords: 'profile account 个人资料 邮箱 角色 登出',
        },
      ],
    },
    {
      label: t('settings.groups.preference'),
      items: [
        {
          id: 'general',
          icon: 'i-ws-sliders',
          label: t('settings.nav.general'),
          keywords: 'general 通用 启动 恢复 会话 检测 本地数据 通知 托盘 关闭窗口 notification tray',
        },
        {
          id: 'appearance',
          icon: 'i-palette',
          label: t('settings.nav.appearance'),
          keywords:
            'appearance theme font 外观 主题 字体 字号 文字大小 语言 language ironcore nexus 动效',
        },
      ],
    },
    {
      label: t('settings.groups.workspace'),
      items: [
        {
          id: 'prompts',
          icon: 'i-bookmark',
          label: t('settings.nav.prompts'),
          keywords: 'prompt presets 预设提示词 提示词 触发词 角色 服饰 风格 prompt preset',
        },
        {
          id: 'connection',
          icon: 'i-cpu',
          label: t('settings.nav.connection'),
          keywords: 'comfyui connection 连接 ComfyUI 设置 端点 引擎 地址 探活 托管 云端',
        },
        {
          id: 'model',
          icon: 'i-link',
          label: t('settings.nav.model'),
          keywords: 'model llm 模型 模型设置 连接 语言模型 api 测试 探测',
        },
        {
          id: 'shortcuts',
          icon: 'i-key',
          label: t('settings.nav.shortcuts'),
          keywords: 'shortcuts 快捷键 键盘 enter esc',
        },
      ],
    },
    {
      label: t('settings.groups.about'),
      items: [
        {
          id: 'about',
          icon: 'i-info',
          label: t('settings.nav.about'),
          keywords: 'about version 关于 版本 更新 官网 帮助',
        },
      ],
    },
    {
      label: t('settings.groups.extensions'),
      items: [
        {
          id: 'plugins',
          icon: 'i-sparkles',
          label: t('settings.nav.plugins'),
          keywords: 'plugins extensions 扩展 插件 外壳 shell',
        },
        ...extensionSections.map(
          (section): SettingsRailNavItem => ({
            id: extensionSectionId(section),
            icon: 'i-sparkles',
            label: section.title,
            keywords: `extension plugin ${section.owner} ${section.id}`,
          }),
        ),
      ],
    },
  ]

  const query = search.trim().toLowerCase()
  const filteredGroups = query
    ? navGroups
        .map((group) => ({
          ...group,
          items: group.items.filter((item) =>
            `${item.label} ${item.keywords} ${item.id}`.toLowerCase().includes(query),
          ),
        }))
        .filter((group) => group.items.length > 0)
    : navGroups
  const hasMatches = filteredGroups.some((group) => group.items.length > 0)

  function select(section: SettingsSection) {
    setActive(section)
    onSection(section)
  }

  function visibility(section: SettingsSection): CSSProperties {
    return { display: active === section ? undefined : 'none' }
  }

  return (
    <SettingsLayout
      skills={
        active === 'skills' ||
        active === 'agents' ||
        active === 'agent-presets' ||
        active === 'prompts' ||
        active === 'tools' ||
        active === 'workflows'
      }
      rail={
        <SettingsRail
          version={version}
          active={active}
          groups={filteredGroups}
          hasMatches={hasMatches}
          search={search}
          onSearchChange={setSearch}
          onSelect={select}
          onClose={onClose}
        />
      }
    >
      <SettingsProfilePanel
        sessionCount={sessionCount}
        archivedCount={archivedCount}
        storageLabel={storageLabel}
        onLogout={onLogout}
        onSignIn={onSignIn}
        style={visibility('profile')}
      />

      <SettingsGeneralPanel style={visibility('general')} />

      <SettingsAppearancePanel style={visibility('appearance')} />

      <SettingsPromptPresetsPanel style={visibility('prompts')} />

      {/* 1109（用户裁定）：技能页整页内容并入「工具管理」——`tools` 槽仍挂 `SettingsToolsPanel`，
          该组件现转挂 `SettingsSkillsPanel`；腾空后的 `skills` 槽（导航名不变）现承载资产预设只读页（1117 第三批起列 `carrier: 'asset'` 的成员）。 */}
      <SettingsSubagentsPanel style={visibility('skills')} />

      <SettingsAgentsPanel style={visibility('agents')} />

      <SettingsAgentPresetsPanel style={visibility('agent-presets')} />

      <SettingsToolsPanel style={visibility('tools')} />

      <SettingsWorkflowsPanel style={visibility('workflows')} />

      <SettingsConnectionPanel style={visibility('connection')} />

      <SettingsModelPanel style={visibility('model')} />

      <section style={visibility('plugins')} className="settings-page" aria-label={t('settings.plugins.aria')}>
        <header className="settings-page-head">
          <span className="settings-eyebrow">{t('settings.plugins.eyebrow')}</span>
          <h1 tabIndex={-1}>{t('settings.plugins.title')}</h1>
          <p>{t('settings.plugins.desc')}</p>
        </header>
        <PluginsPanel />
      </section>

      <SettingsShortcutsPanel style={visibility('shortcuts')} />

      <SettingsAboutPanel info={info} style={visibility('about')} />

      {extensionSections.map((section) => (
        <section
          key={extensionSectionId(section)}
          style={visibility(extensionSectionId(section))}
          className="settings-page"
          aria-label={section.title}
        >
          <header className="settings-page-head">
            <span className="settings-eyebrow">{t('settings.extensions.eyebrow')}</span>
            <h1 tabIndex={-1}>{section.title}</h1>
            <p>{t('settings.extensions.desc', { id: section.owner })}</p>
          </header>
          <ContributionHost owner={section.owner} render={section.render} />
        </section>
      ))}
    </SettingsLayout>
  )
}