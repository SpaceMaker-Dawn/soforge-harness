import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import {
  CHAIN_COMPOSER_OWNERSHIPS,
  FREE_COMPOSER_OWNERSHIP,
  FREE_SKILL_IDS,
  composeFreeNegative,
  composeFreePrompt,
  composerOwnershipOf,
  isDirectDispatchOwnership,
  isFreeSkillId,
  resolveComposerDispatch,
  type ComposerDispatchPlan,
} from '@/workspace/composerOwnership'
import { PromptDraftStore, draftGenerationRequest } from '@/workspace/promptDraft'
import type { GenerationRequest } from '@/workspace/types'

/**
 * 1114 D-01：本文件取代 `composer-mode.test.ts`（形态轴门面随轴删除）。
 *
 * 门面只剩两件事可校：**归属轴**的取值域与派生，以及**直调链**的工具面/草稿组装。
 * 被删掉的原判据逐条登记在下面各节的注释里（原句照录，便于下一轮对照「为什么不再校」）：
 * 1093 I-06 节 9 条用例（`COMPOSER_INPUT_FORMS` 与注册表复算、`defaultComposerMode` 恒取内置层、
 * `normalizeInputForm` 七臂归一、`planComposerMode` 转移表、`agentModeAfterPick`、
 * `composerModeLabelKey`/`HintKey`/`Name` 词条轴、`agentFormOf`/`directDispatchMode`/`composerDirectModeId`、
 * `composerModePlaceholder`/`EmptyError` 三级回落、Q-05 工具面、Q-06 组装与草稿链）
 * 与 1094 C-17 节 3 条（表自检零问题、逐行按表复算 payloadField/词条键/wireMode、链值域＝表派生）。
 * 归属轴自身的值域与 fail-closed 半边在 `free-mode-gate.test.ts` 的 T2 节，本文件不重复钉。
 */

/** 1089 第三批（B1）：草稿链必填——按提交面口径显式构造「未确认」链 */
function unconfirmedChain(req: GenerationRequest): ComposerDispatchPlan {
  return resolveComposerDispatch({
    ownership: FREE_COMPOSER_OWNERSHIP,
    agentId: null,
    skillId: req.mode,
    confirmed: false,
  })
}

function request(overrides: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    mode: 't2i',
    prompt: '少年握刀站在雪中',
    count: 1,
    ratio: '1:1',
    negative: '模糊',
    seed: '',
    steps: '',
    cfg: '',
    invocation: 'skill',
    endpoint: '',
    skillConfig: {},
    customParams: {},
    ...overrides,
  } as unknown as GenerationRequest
}

describe('1114 D-01 归属门面：派生自座位、工具面与草稿组装', () => {
  test('归属由「有没有座位」派生，直调标记只标不进智能体', () => {
    expect(composerOwnershipOf(true)).toBe('agent')
    expect(composerOwnershipOf(false)).toBe(FREE_COMPOSER_OWNERSHIP)
    expect(CHAIN_COMPOSER_OWNERSHIPS).toContain(FREE_COMPOSER_OWNERSHIP)
    // 原判词 `expect(directDispatchMode()).toBe(COMPOSER_MODES.find((row) => !row.runsAgent)?.id)`
    // 与 `composerDirectModeId()` 两枚同源比对失去对象：注册表已删，直调标记就是 'free' 这一枚常量。
    expect(isDirectDispatchOwnership(FREE_COMPOSER_OWNERSHIP)).toBe(true)
    expect(isDirectDispatchOwnership('agent')).toBe(false)
    expect(isDirectDispatchOwnership('minimal')).toBe(false)
    expect(isDirectDispatchOwnership(undefined)).toBe(false)
  })

  test('Q-05：直调工具面只有 t2i / edit，不含归档与自定义技能', () => {
    expect(FREE_SKILL_IDS).toEqual(['t2i', 'edit'])
    expect(isFreeSkillId('t2i')).toBe(true)
    expect(isFreeSkillId('edit')).toBe(true)
    expect(isFreeSkillId('archive')).toBe(false)
    expect(isFreeSkillId('custom.skill')).toBe(false)
  })

  test('Q-06：直调态的草稿由用户原文与现成预设直接成型（无模型也可 ready）', () => {
    expect(composeFreePrompt('少年握刀', '硬朗画风')).toBe('少年握刀\n\n硬朗画风')
    expect(composeFreePrompt('少年握刀', '')).toBe('少年握刀')
    expect(composeFreePrompt('   ', '硬朗画风')).toBe('硬朗画风')
    expect(composeFreeNegative('模糊', '水印')).toBe('模糊，水印')
    expect(composeFreeNegative('模糊', '')).toBe('模糊')
    expect(composeFreeNegative('', ' 水印 ')).toBe('水印')

    // 模型不可用（model 空）也要停在确认卡上：begin 后直接 succeed 成 ready
    const store = new PromptDraftStore()
    const draft = store.begin('session-1', request(), unconfirmedChain(request()))
    expect(draft.status).toBe('organizing')
    expect(store.succeed('session-1', draft.seq, { prompt: draft.source, negative: draft.negative, model: '' })).toBe(true)
    const ready = store.get('session-1')
    expect(ready?.status).toBe('ready')
    expect(ready?.model).toBe('')
    expect(ready?.intent).toBeUndefined()
    // 确认走整理结果，来源支（重放）保留用户原文
    expect(draftGenerationRequest(ready!, 'organized').prompt).toBe('少年握刀站在雪中')
    expect(draftGenerationRequest(ready!, 'source').prompt).toBe('少年握刀站在雪中')
    // 过期/重复响应不能把已就绪的草稿改回整理中
    expect(store.succeed('session-1', draft.seq, { prompt: 'x', model: 'm' })).toBe(false)
  })

  /**
   * 1094 C-17「链值域＝表派生」的继承者：值域从四行表收成两枚归属，坏值仍须 fail closed。
   * 退役的形态名（`analyze` / `create` / `extract` / `minimal`）现在都是**表外值**，
   * 与历史脏值走同一条拒收腿——这正是「历史偏好里残留的档名不会被静默当成某种归属」。
   */
  test('链值域只剩归属两值，退役形态名与陌生值一律 fail closed', () => {
    const store = new PromptDraftStore()
    const chainOwnershipOf = (ownership: string) =>
      resolveComposerDispatch({
        ownership: ownership as never,
        agentId: null,
        skillId: 't2i',
        confirmed: false,
      })
    for (const ownership of CHAIN_COMPOSER_OWNERSHIPS) {
      expect(() => store.begin('s-1', request(), chainOwnershipOf(ownership))).not.toThrow()
    }
    for (const retired of ['analyze', 'create', 'extract', 'minimal', 'nope']) {
      expect(() => store.begin('s-2', request(), chainOwnershipOf(retired)), `${retired} 仍被当成合法归属`).toThrow(
        '决策链不完整',
      )
    }
  })
})

describe('1106 AUTH-2：提交前读描述符 payloadRequired（同源字段、不写角色名单）', () => {
  const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
  const sourceOf = (name: string) =>
    readFileSync(resolve(ROOT, `../../packages/harness-ui/src/components/${name}`), 'utf8')

  test('WorkspaceComposer 智能体分支与 WorkspaceView.startAgentFromComposer 均读 payloadRequired 并入空值判据', () => {
    const composer = sourceOf('WorkspaceComposer.tsx')
    // 智能体分支：描述符字段读取与既有空文本拦截（shakeComposer + toast）并列保留
    expect(composer).toContain('activeAgent.payloadRequired === true')
    // 1133：带文档附件时允许只发文档，payloadRequired 仍只在无文字且无文档时拦住
    expect(composer).toContain('if ((!agentText && documents.length === 0) || (activeAgent.payloadRequired === true && !agentText && documents.length === 0))')
    expect(composer).toContain('shakeComposer()')
    /**
     * 1114 D-01 改判：原判词
     * `expect(composer).toContain('composerModeEmptyError(agentFormOf(agentMode), activeAgent.inputHints, t)')`
     * 的三级回落链（预设覆盖 → 形态位词条 → 通用词条）随形态轴退场，空值提示只剩指令位这一条来源。
     */
    expect(composer).toContain("showToast(t('agents.error.needInstruction'))")
    expect(composer).not.toContain('composerModeEmptyError')
    // `inputHints.instructionPlaceholder` 不属形态轴（1114 只删 `analyze*` 两枚），占位链继续读它，
    // 故本文件只锁「不再有空值文案的按表取键」，不锁 inputHints 在场与否。

    const view = sourceOf('WorkspaceView.tsx')
    expect(view).toContain('descriptor.payloadRequired === true')
    // 1133：带文档附件时允许只发文档，payloadRequired 仍只在无文字且无文档时直接返回
    expect(view).toContain('if ((!input && attachedDocuments.length === 0) || (descriptor.payloadRequired === true && !input && attachedDocuments.length === 0)) return')
    // 既有空文本直接返回仍在（不放松非范围智能体的空文本拦截）
    expect(view).toContain('const input = text.trim()')
  })

  /**
   * 原判据后半段的 `COMPOSER_MODES.find(...).requiresPayload` 两枚断言失去对象（注册表已删）；
   * 「需要正文」这件事的唯一载体回到描述符字段本身，包内侧锁见
   * `apps/desktop/tests/domain/agent-preset-manifest.test.ts` 与 `packages/harness-agent` 的用例。
   */
  test('两组件不出现角色 id 白名单（判据只读描述符字段）', () => {
    for (const name of ['WorkspaceComposer.tsx', 'WorkspaceView.tsx']) {
      const source = sourceOf(name)
      for (const id of ['agent-storyboard', 'agent-artist']) {
        expect(source.includes(id), `${name} 不应写角色 id 白名单 ${id}`).toBe(false)
      }
    }
  })
})
