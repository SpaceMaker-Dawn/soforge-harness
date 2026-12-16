import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * 1108 I-05／I-06 的退场锁：入口删干净（不是隐藏），但被删入口**旁边**的既有通道不受牵连。
 *
 * 用源码形状断言，理由与 `free-mode-gate.test.ts` 同：这三条腿没有可点的运行期入口，
 * 「界面无输入位」这一腿另由 `composer-command-routing.test.tsx` 的「输入区只剩一枚多行输入」在挂载态证。
 * 负控三条同样必要——归档分段反向、自定义技能分段反向、提示词预设反向都仍在场（需求清单裁定：只断手填入口，
 * 预设与归档的负向字段继续消费）。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

function source(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8')
}

const COMPOSER = 'apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx'
const DRAWER = 'apps/desktop/src/renderer/src/components/workspace/ComposerAdvancedDrawer.tsx'
const SKILLS_PANEL = 'apps/desktop/src/renderer/src/components/settings/SettingsSkillsPanel.tsx'
const PRESET_PANEL = 'apps/desktop/src/renderer/src/components/settings/SettingsPromptPresetsPanel.tsx'
const RUNTIME_SKILLS = 'packages/harness-runtime/src/skills.ts'
const STYLE = 'apps/desktop/src/renderer/src/styles/workspace.css'
const LOCALE_DIRS = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'de-DE', 'ko-KR'] as const

describe('1108 I-05：高级设置按钮与抽屉整体退场', () => {
  test('抽屉文件已删除，输入区不再挂载它，样式表不再留残余规则', () => {
    expect(existsSync(join(ROOT, DRAWER)), '高级抽屉应已随本批删除').toBe(false)
    const composer = source(COMPOSER)
    expect(composer).not.toContain('ComposerAdvancedDrawer')
    expect(composer).not.toContain("t('composer.advanced')")
    const css = source(STYLE)
    expect(css).not.toContain('.ws-advanced-drawer')
    expect(css).not.toContain('.adv-sampling-grid')
    expect(css).not.toContain('composer-advanced-label')
  })

  test('退场入口的词条在六语里都不再被引用（死键不留消费面）', () => {
    const retired = [
      'composer.advanced',
      'composer.negative',
      'composer.negativePlaceholder',
      'composer.seedPlaceholder',
      'composer.generation.title',
      'composer.sampling.stepsAria',
      'composer.customParams.title',
      'composer.stagePrompts.title',
    ]
    for (const file of [COMPOSER, SKILLS_PANEL, 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx']) {
      const text = source(file)
      for (const key of retired) {
        expect(text, `${file} 仍在引用已退场词条 ${key}`).not.toContain(`t('${key}')`)
      }
    }
    for (const locale of LOCALE_DIRS) {
      const words = JSON.parse(source(`apps/desktop/src/renderer/src/locales/${locale}/workspace.json`)) as object
      for (const key of retired) {
        const path = key.split('.')
        let node: unknown = words
        for (const segment of path) {
          node = node instanceof Object ? (node as Record<string, unknown>)[segment] : undefined
        }
        expect(node, `${locale} 仍留死键 ${key}`).toBeUndefined()
      }
    }
  })
})

describe('1108 I-06：反向提示词的手填入口退场，其余负向通道不受牵连', () => {
  test('输入区与设置页都没有内置负向输入位，保存面按存量值原样回写', () => {
    const composer = source(COMPOSER)
    expect(composer).not.toContain('setNegativeText')
    expect(composer).not.toContain('composer-negative')
    const panel = source(SKILLS_PANEL)
    expect(panel).not.toContain('skillDefaultNegative')
    expect(panel).not.toContain('archive-main-negative')
    expect(panel).not.toContain('builtinNegativeDraft')
    // 保存不写空、不删列：存量值原样回写（列仍在库里在场）
    expect(panel).toContain("negativePrompt: skillSettings[entry.id]?.negativePrompt ?? ''")
  })

  test('负控三枚：归档分段反向、预设表反向仍在场，运行期只断设置页那条回落腿', () => {
    expect(source(SKILLS_PANEL)).toContain('archive-${id}-negative')
    expect(source(PRESET_PANEL)).toContain('prompt-preset-negative')
    const runtime = source(RUNTIME_SKILLS)
    // 逐次调用参数（智能体腿／MCP 腿）仍被消费，设置页存量不再进请求
    expect(runtime).toContain("const negative = optionalText(args.negativePrompt, 'negativePrompt') ?? ''")
    expect(runtime).not.toContain('setting?.negativePrompt.trim()')
  })
})
