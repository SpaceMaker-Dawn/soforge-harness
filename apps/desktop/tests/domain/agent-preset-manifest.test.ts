import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import {
  planSummaries,
  skillBindingsOf,
  skillScopeOf,
  suggestedCallsFromSteps,
  toolWhitelistOf,
} from '@soforge/harness-agent'
import { BUILTIN_SKILL_SPECS, skillToolId } from '@soforge/harness-skill'
import { WORKSPACE_WRITE_TOOL_ID } from '@soforge/harness-tool'
import { AGENT_PRESET_MANIFEST } from '@soforge/harness-agent/presets'

/**
 * 1093 I-06：内置智能体清单的**单计划 + 能力面派生**判据。
 *
 * 档位轴退场后每个 preset 只有一份计划（`AgentPreset.steps`），展示面/作用域/白名单/绑定/
 * 建议调用全部由 `composePreset` 从计划派生。本文件复算 `packages/harness-agent/scripts/check.mjs`
 * 的数据不变量：契约漂移时 `npm run check:ai` 与 `npm test` 都会转红。
 * 旧的「三档计划 × 档位表等式」断言随档位轴一并删除（B-19 的键轴判据不再适用）。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

function source(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8')
}

/** 剥掉块注释与行注释：判「代码里到底写了什么」，别把文档口径当成命中 */
function codeOnly(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}

const kindCount = (steps: readonly { kind: string }[], kind: string) => steps.filter((step) => step.kind === kind).length
const knownSkills = new Set(BUILTIN_SKILL_SPECS.map((spec) => spec.skillId))

describe('1093 I-06 内置智能体清单：单计划', () => {
  test('清单恰 15 条，表键与 descriptor.presetId 同值同序（Q-11=A + 1098 R-11 + 1107 尾序）', () => {
    // 1098 R-11（DESIGN §5.17 唯一裁定）与 1107：新预设追加在尾部，既有 12 员位置逐字不动。
    expect(AGENT_PRESET_MANIFEST).toHaveLength(15)
    expect(AGENT_PRESET_MANIFEST.map((entry) => entry.pluginId)).toEqual([
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-ecommerce',
      'agent-food',
      'agent-furniture',
      'agent-script',
      'agent-storyboard',
      'agent-artist',
      'agent-retail-ops',
      'agent-video-blogger',
      'agent-ad-creative',
      'agent-novelist',
    ])
    for (const entry of AGENT_PRESET_MANIFEST) {
      expect(entry.preset.descriptor.presetId).toBe(entry.pluginId)
    }
    expect(new Set(AGENT_PRESET_MANIFEST.map((entry) => entry.pluginId)).size).toBe(15)
  })

  test('每条预设的计划非空且步骤键唯一——控制流唯一真值是一份 steps', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      expect(preset.steps.length, `${pluginId} 的计划为空`).toBeGreaterThan(0)
      const keys = preset.steps.map((step) => step.key)
      expect(new Set(keys).size, `${pluginId} 计划步骤键重复：${keys.join('/')}`).toBe(keys.length)
    }
  })

  test('每条计划恰含 1 个确认门（approve/reject 仍是唯一门动作）', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      expect(kindCount(preset.steps, 'gate'), `${pluginId} 确认门数`).toBe(1)
    }
  })

  test('每个技能步都在内置技能表内且能映射到能力工具（派生面不静默漏项）', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      for (const step of preset.steps) {
        if (step.kind !== 'skill') continue
        expect(knownSkills.has(step.skillId), `${pluginId}/${step.key} 使用了未声明的技能 ${step.skillId}`).toBe(true)
        expect(skillToolId(step.skillId), `${pluginId}/${step.key} 的技能 ${step.skillId} 无能力工具映射`).toBeTruthy()
      }
    }
  })
})

describe('1093 I-06 能力面由 composePreset 派生（不手写第二份）', () => {
  test('descriptor.plan 与 planSummaries(steps) 同序同形', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      expect(preset.descriptor.plan, `${pluginId} 的展示面计划不是派生量`).toEqual(planSummaries(preset.steps))
    }
  })

  test('skillScope / toolWhitelist / skillBindings 全部是计划派生集', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      const descriptor = preset.descriptor
      expect(descriptor.skillScope, `${pluginId} 的作用域不是技能步并集`).toEqual(skillScopeOf(preset.steps))
      expect(descriptor.toolWhitelist, `${pluginId} 的白名单不是计划派生集`).toEqual(toolWhitelistOf(preset.steps))
      expect(descriptor.skillBindings, `${pluginId} 的技能绑定与派生结果不一致`).toEqual(skillBindingsOf(preset.steps))
      // 原断言（1095 口径，8 员全带技能步）：技能面恒等值 ['t2i','edit'] / ['image.t2i','image.edit']。
      // 1098 R-02 后该形制只对**有技能步**的预设成立——角色 1／2／4 的计划是 llm+gate+persist，
      // 派生面按 DESIGN §5.11 共同前提第 3 条恒为空集。分流后两侧仍是精确等值，不是放宽成子集判断。
      if (kindCount(preset.steps, 'skill') > 0) {
        expect(descriptor.skillScope, `${pluginId} 的技能作用域`).toEqual(['t2i', 'edit'])
        expect(descriptor.toolWhitelist, `${pluginId} 的工具白名单`).toEqual(['image.t2i', 'image.edit'])
      } else {
        expect(descriptor.skillScope, `${pluginId} 无技能步却有作用域`).toEqual([])
        // 原断言（1098 口径）：无技能步 ⇒ 白名单恒空集。1114 I-10 开了「llm 步声明 tools」这条
        // 第二来源，小说员的 `sample` 步声明 `write_article`，于是白名单按员分叉而非整体放宽。
        expect(
          descriptor.toolWhitelist,
          `${pluginId} 无技能步却有白名单`,
        ).toEqual(pluginId === 'agent-novelist' ? [WORKSPACE_WRITE_TOOL_ID] : [])
        expect(descriptor.skillBindings, `${pluginId} 无技能步却有绑定`).toEqual([])
        expect(preset.suggestedCalls, `${pluginId} 无技能步却有建议调用`).toEqual([])
      }
    }
  })

  test('技能步分布按 1098／1107 裁定收口：9 员有技能步、6 员编排型无技能步', () => {
    // 推导：既有 8 员全带 t2i+edit（1078／1084／1085／1086）+ 原画角色走五步骨架也带两枚技能步 = 9；
    // 剧本统筹（分析／创作）与网店运营三员是编排型（DESIGN §5.12／§5.13／§5.15 均写「4 步，无技能步」），
    // 1107 的三员（视频博主／广告创意／小说创作）同取 `createOrchestrationPreset` 四步骨架、零技能步
    // ⇒ 无技能步侧 3 → 6（`host/tests/main/harness-agent-catalog.test.ts` 的 PLAN_LENGTH 同批改钉为 4／4／4）。
    const withSkills = AGENT_PRESET_MANIFEST.filter((entry) => kindCount(entry.preset.steps, 'skill') > 0)
    expect(withSkills.map((entry) => entry.pluginId)).toEqual([
      'agent-character',
      'agent-scene',
      'agent-monster',
      'agent-weapon',
      'agent-vehicle',
      'agent-ecommerce',
      'agent-food',
      'agent-furniture',
      'agent-artist',
    ])
    expect(AGENT_PRESET_MANIFEST.length - withSkills.length).toBe(6)
  })

  test('suggestedCalls 只由技能步派生（进提示词，不构成控制流）', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      expect(preset.suggestedCalls, `${pluginId} 的建议调用不是派生物`).toEqual(suggestedCallsFromSteps(preset.steps))
    }
  })
})

describe('1093 I-06 档位轴退场：预设不再声明档位计划表（形态白名单按 1095 A1 方案 ② 一并退场）', () => {
  test('全部预设都没有 stepsByMode，也不再声明 inputModes（1095 A1 方案 ②）；preset.ts 不再引用档位类型', () => {
    for (const { pluginId, preset } of AGENT_PRESET_MANIFEST) {
      expect('stepsByMode' in preset, `${pluginId} 仍携带档位计划表`).toBe(false)
      expect('inputModes' in preset.descriptor, `${pluginId} 仍声明已退场的形态白名单`).toBe(false)
    }
    const contract = codeOnly(source('packages/harness-agent/src/preset.ts'))
    expect(contract).not.toMatch(/stepsByMode|AgentStepsByMode|ProductModeId|PRODUCT_MODES|MODE_AGENT_IDS/)
  })

  test('六套预设骨架只经 composePreset 组装，不再有三档组装器与极简短计划', () => {
    const kits = [
      'packages/harness-agent/src/preset-kit.ts',
      'packages/harness-agent/src/commerce-preset-kit.ts',
      'packages/harness-agent/src/menu-preset-kit.ts',
      'packages/harness-agent/src/furniture-preset-kit.ts',
      // 1098 R-02／R-03：编排型（角色 1／2／4）与原画型（角色 3）各一套新骨架
      'packages/harness-agent/src/orchestration-preset-kit.ts',
      'packages/harness-agent/src/artist-preset-kit.ts',
    ]
    for (const kit of kits) {
      const code = codeOnly(source(kit))
      expect(code, `${kit} 未装配单计划`).toContain('composePreset({')
      expect(code, `${kit} 仍有三档组装器或形态白名单`).not.toMatch(/composeTieredPreset|createMinimalPlan|inputModes/)
      expect(code.match(/export function create[A-Za-z]+Preset\(/g), `${kit} 预设工厂数`).toHaveLength(1)
    }
  })

  test('宿主内置表由清单展开：手写八行已撤，agent-runtime 表键保留', () => {
    const host = source('host/src/main/harness-agent-host.ts')
    expect(host.match(/\['agent-/g) ?? []).toHaveLength(0)
    expect(codeOnly(host)).toContain('AGENT_PRESET_MANIFEST')
    expect(codeOnly(host)).toContain("for (const { pluginId, preset } of AGENT_PRESET_MANIFEST)")
    expect(codeOnly(host)).toContain("'agent-runtime'")
    expect(host).toContain('@soforge/harness-agent/presets')
    for (const entry of AGENT_PRESET_MANIFEST) expect(host).not.toContain(entry.pluginId)
  })
})
