import type { CSSProperties } from 'react'
import { useI18n } from '@/i18n'
import { authStore, useStore } from '@/runtime'
import { SkillPackagesSection } from './SkillPackagesSection'

export interface SettingsSubagentsPanelProps {
  style?: CSSProperties
}

/**
 * 1127：「技能管理」分区承载目录技能包（含 8 枚由资产角色塌缩而来的角色技能）。
 *
 * 1117 FE-04／FE-05：目录包段从「工具管理」页整段搬入本页（移动非复制）。
 * 数据源＝`skill:list-packages`／`skill:roots`（`SkillPackagesSection`），不再按
 * `carrier: 'asset'` 列旧资产预设；旧 `subagents-*` testid 随数据源退场。
 * 访客态沿用原挂载行的 `auth.session?.user.id` 条件：未登录只提示，不渲染取包段。
 */
export function SettingsSubagentsPanel({ style }: SettingsSubagentsPanelProps) {
  const { t } = useI18n()
  const auth = useStore(authStore)
  const userId = auth.session?.user.id

  return (
    <section
      className="settings-page"
      aria-label={t('settings.skills.aria')}
      data-testid="skills-panel"
      style={style}
    >
      <header className="settings-page-head">
        <span className="settings-eyebrow">{t('settings.skills.eyebrow')}</span>
        <h1 tabIndex={-1}>{t('settings.skills.title')}</h1>
        <p>{t('settings.skills.desc')}</p>
      </header>

      {userId ? (
        <SkillPackagesSection userId={userId} query="" />
      ) : (
        <p className="settings-agents-empty" data-testid="skills-signin-required">
          {t('settings.skills.signInRequired')}
        </p>
      )}
    </section>
  )
}
