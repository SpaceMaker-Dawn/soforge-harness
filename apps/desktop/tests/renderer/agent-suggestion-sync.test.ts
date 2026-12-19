import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import type { GenerationRequest } from '@desktop/shared/workspace'
import { resolveComposerDispatch, type ComposerDispatchPlan } from '@/workspace/composerOwnership'
import { PromptDraftStore } from '@/workspace/promptDraft'

/**
 * 1131 E（评审 J2）：「无生产者的消费面」退场锁。
 *
 * 本件原形是 1101a I-04 建议卡回填的纯函数用例（gate 步 mapper 规范化 + 草稿库的运行号关联位）
 * 加三条真挂载用例。R-06 退掉 free-create 链后只剩纯函数面；本轮 J2 把剩下的两条腿
 * （确认门文案读取腿、建议卡规范化腿）与草稿↔运行号整轴删掉，夹具随之全部失效——
 * 故本件改按「生产者闭集 + 消费面形状」两侧钉住退场，防两类回归：
 *   1. 有人重新接上一条 gate 消费腿 → 形状锁红；
 *   2. 运行期步骤 kinds 被扩大，使「消费面无生产者」这个前提不再成立 → 生产者锁红。
 *
 * 判据取源码形状（`git grep` 的等价物）。被禁字面一律写成**调用／声明形制**（带 `(`、`const `、
 * `interface ` 前缀），这样说明文字里提到同名符号不会把锁吃成恒真；每条 `not.toContain` 都配一条
 * 同文件的正向在场断言，防「文件没读到 → 空串 → 全绿」这种假阳。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const CARD = 'apps/desktop/src/renderer/src/workspace/agentCard.ts'
const VIEW = 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx'
const DRAFT = 'apps/desktop/src/renderer/src/workspace/promptDraft.ts'

function readSource(rel: string): string {
  const text = readFileSync(join(ROOT, rel), 'utf8')
  expect(text.length, `源码面读不到：${rel}`).toBeGreaterThan(200)
  return text
}

/** 取 `recordOf(...)` 各调用位第二实参的字面量；`calls` 与 `kinds` 不等即说明有间接传参（本锁吃不到）。 */
function recordOfKinds(src: string): { calls: number; kinds: string[] } {
  const body = src.replace('function recordOf(', 'function defRecordOf(')
  const kinds: string[] = []
  const scanner = /recordOf\(\s*[^,\n]+,\s*'([a-z-]+)'/g
  let match = scanner.exec(body)
  while (match) {
    kinds.push(match[1]!)
    match = scanner.exec(body)
  }
  return { calls: body.split('recordOf(').length - 1, kinds }
}

describe('1131 E：运行期步骤 kind 的生产者闭集（J2 判死的前提）', () => {
  test('loop.ts 的 recordOf 只产出 llm／skill，且每枚调用位都取得到字面量', () => {
    const { calls, kinds } = recordOfKinds(readSource('packages/harness-agent/src/loop.ts'))
    expect(calls, 'recordOf 调用位数 ≠ 取到的字面量数：有第二参走变量/常量的调用位，闭集判据已失效').toBe(kinds.length)
    expect([...new Set(kinds)].sort()).toEqual(['llm', 'skill'])
  })

  test('提取器对照：同形状喂一枚 gate 必须抓得出来（否则上面那条锁是恒假绿）', () => {
    expect(recordOfKinds("const s = recordOf(`k-1`, 'gate', '确认', 0)").kinds).toEqual(['gate'])
    const indirect = recordOfKinds('const s = recordOf(`k-1`, kind, `t`, 0)')
    expect(indirect.calls, '间接传参也得算进调用位数').toBe(1)
    expect(indirect.kinds, '第二参是变量 ⇒ 取不到字面量，靠 calls≠kinds 变红').toEqual([])
  })

  test('播种位与并入位不新增步骤 kind 字面量', () => {
    for (const rel of [
      'packages/harness-agent/src/run-scheduler.ts',
      'packages/harness-agent/src/preset-fs.ts',
      'packages/harness-agent/src/executor.ts',
    ]) {
      expect(readSource(rel), `${rel} 出现步骤 kind 字面量：生产者闭集被扩大`).not.toMatch(
        /kind:\s*'(gate|persist|llm|skill)'/,
      )
    }
    // 正向在场：这三枚文件确实在播种／并入步骤表，匹配落空不是因为读错了层
    expect(readSource('packages/harness-agent/src/run-scheduler.ts')).toContain('steps: []')
    expect(readSource('packages/harness-agent/src/preset-fs.ts')).toContain('steps: []')
    expect(readSource('packages/harness-agent/src/executor.ts')).toContain('.steps.push(')
  })
})

describe('1131 E：卡片／草稿侧死面形状', () => {
  test('agentCard.ts 的两条 gate 腿与其类型、意图键闭集都不在原位', () => {
    const src = readSource(CARD)
    expect(src, '正向在场：幸存映射面还在').toContain('function stepDocsOf')
    expect(src).toContain('export function agentAnswerOf')
    for (const dead of [
      'agentGateHintOf(',
      'agentGateSuggestionOf(',
      'const gateHint',
      '{ gateHint',
      'GATE_SUGGESTION_INTENT_KEYS',
      'interface AgentGateSuggestion',
      'PromptIntent',
    ]) {
      expect(src, `agentCard.ts 仍含死面形制 ${dead}`).not.toContain(dead)
    }
  })

  test('WorkspaceView 不再读运行期 gate 步、不再给草稿写／读运行号、不再调宿主确认门放行', () => {
    const src = readSource(VIEW)
    // 1131 R-06 原锁保留（写入点回归即红），并补三参提交面在场
    expect(src, '正向在场：草稿只在提交面按三参起草').toContain('draftsRef.current.begin(session.id, request, chain)')
    expect(/\.begin\([^)]*\bsnapshot\.agentRunId\b/.test(src), '草稿仍在提交时关联运行号').toBe(false)
    for (const dead of [
      'confirmAgentRun',
      'syncDraftFromAgentSnapshot',
      "step.kind === 'gate'",
      'refreshAgentRun(',
      'draft.agentRunId',
      '.gateHint',
      'findByAgentRunId',
      'detachAgentRun',
    ]) {
      expect(src, `WorkspaceView.tsx 仍含死面形制 ${dead}`).not.toContain(dead)
    }
  })

  test('promptDraft.ts 的关联轴（字段、反查、脱钩）整轴退场，尺寸与成型面未被误伤', () => {
    const src = readSource(DRAFT)
    expect(src, '正向在场：同文件的幸存面仍在').toContain('export function draftGenerationRequest')
    for (const dead of ['agentRunId', 'findByAgentRunId', 'detachAgentRun']) {
      expect(src, `promptDraft.ts 仍含死面字面 ${dead}`).not.toContain(dead)
    }
  })

  test('begin 收为三参后草稿对象不带运行号键，AI 整理成型链照旧走通', () => {
    const request: GenerationRequest = {
      mode: 't2i',
      prompt: '帮我画一张女剑士立绘',
      count: 1,
      ratio: { ratio: '3:4', aspect: '3 / 4', css: '3 / 4', res: '832x1216' },
      negative: '',
      seed: '',
      steps: '',
      cfg: '',
      invocation: 'local',
      endpoint: '',
    }
    const chain: ComposerDispatchPlan = resolveComposerDispatch({
      ownership: 'free',
      agentId: null,
      skillId: request.mode,
      confirmed: false,
    })
    const store = new PromptDraftStore()
    const draft = store.begin('s-1131e', request, chain)
    expect(draft.status).toBe('organizing')
    expect(draft).not.toHaveProperty('agentRunId')
    expect(store.succeed('s-1131e', draft.seq, { prompt: '银发女剑士', summary: '已整理', model: 'm-1', origin: 'llm' })).toBe(true)
    expect(store.get('s-1131e')).toMatchObject({ status: 'ready', prompt: '银发女剑士' })
  })
})

describe('1131 E：幸存链未被误伤（生图契约靠这条链，删错即违约）', () => {
  test('composer→AI 整理→建议卡回填的两侧接点都在', () => {
    expect(readSource('apps/desktop/src/renderer/src/services/desktop.ts')).toContain(
      'export async function organizePromptDraft',
    )
    const src = readSource(VIEW)
    expect(src).toContain('await organizePromptDraft({')
    expect(src).toContain('function organizeIntoDraft')
  })

  test('草稿卡整理中态的界面与三语词条齐备', () => {
    const card = readSource('apps/desktop/src/renderer/src/components/workspace/WorkspacePromptDraftCard.tsx')
    expect(card).toContain("t('workspace.draft.organizing')")
    expect(card).toContain("t('workspace.draft.organizingHint')")
    for (const locale of ['zh-CN', 'en-US', 'ko-KR']) {
      const src = readSource(`apps/desktop/src/renderer/src/locales/${locale}/workspace.json`)
      for (const key of ['"organizing"', '"organizingHint"', '"organizingBlocked"']) {
        expect(src, `${locale} 缺整理中词条 ${key}`).toContain(key)
      }
    }
  })
})
