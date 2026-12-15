import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AgentPresetDescriptor, AgentRunInput } from '@soforge/harness-protocol'
import {
  AGENT_IDENTITY_PRESETS,
  AGENT_IDENTITY_RECORDS,
  agentPresetById,
  adCreativePreset,
  artistPreset,
  novelistPreset,
  storyboardPreset,
} from '../src/identity.ts'
import { validateInput } from '../src/executor.ts'
import { AGENT_RUN_MODE_SPECS } from '../src/run-modes.ts'
import { AgentError } from '../src/preset.ts'

/**
 * 1106 AUTH-2（R-07／R-08／E-07）：预设粒度 `payloadRequired` 的同源投影与执行器空载荷拦截。
 *
 * 判据对象是「描述符字段」而非角色 id 名单：1098 的 `agent-storyboard`（角色 2）与 `agent-artist`
 * （角色 3）、1107 的 `agent-ad-creative`／`agent-novelist` 四份记录声明 `payloadRequired: true`，
 * 其余 11 条缺省；执行器对声明该字段的预设
 * 在空串／纯空白输入上抛 `invalid_arguments` 并点名原因，不传描述符或未声明该字段的 `create`
 * （8 资产从零创作）行为不变；形态声明表不改。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const EXECUTOR = resolve(ROOT, 'src/executor.ts')
const IDENTITY = resolve(ROOT, 'src/identity.ts')

const REQUIRED_IDS = ['agent-storyboard', 'agent-artist', 'agent-ad-creative', 'agent-novelist'] as const

function assertInvalidArguments(input: AgentRunInput, descriptor: AgentPresetDescriptor | undefined, label: string): void {
  assert.throws(
    () => validateInput(input, descriptor),
    (error: unknown) => {
      assert.ok(error instanceof AgentError, `${label}：应抛 AgentError`)
      assert.equal(error.code, 'invalid_arguments', `${label}：错误码应为 invalid_arguments`)
      assert.match(error.message, /需要先提供输入内容/, `${label}：消息应点名原因`)
      return true
    },
  )
}

test('四员记录与描述符声明 payloadRequired === true（1098 两员 + 1107 两员），其余 11 条缺省', () => {
  const flagged = AGENT_IDENTITY_RECORDS.filter(
    (record) => (record as { payloadRequired?: boolean }).payloadRequired === true,
  ).map((record) => record.id)
  assert.deepEqual([...flagged].sort(), [...REQUIRED_IDS].sort())

  for (const [id, preset] of Object.entries(AGENT_IDENTITY_PRESETS)) {
    if ((REQUIRED_IDS as readonly string[]).includes(id)) {
      assert.equal(preset.descriptor.payloadRequired, true, `${id} 描述符应声明 payloadRequired === true`)
    } else {
      assert.equal(
        Object.prototype.hasOwnProperty.call(preset.descriptor, 'payloadRequired'),
        false,
        `${id} 描述符不应带 payloadRequired 键`,
      )
      assert.notEqual(preset.descriptor.payloadRequired, true, `${id} 描述符不应为 payloadRequired === true`)
    }
  }
})

test('1098 角色 2／3 与 1107 广告创意／小说创作：空串／纯空白 create 输入抛 invalid_arguments，非空通过', () => {
  for (const preset of [storyboardPreset, artistPreset, adCreativePreset, novelistPreset]) {
    const descriptor = preset.descriptor
    assert.equal(descriptor.payloadRequired, true)
    for (const empty of ['', '   ', '\t\n ']) {
      assertInvalidArguments({ mode: 'create', instruction: empty }, descriptor, `${descriptor.presetId} 空载荷 ${JSON.stringify(empty)}`)
      assertInvalidArguments({ mode: 'create' }, descriptor, `${descriptor.presetId} 缺 instruction`)
    }
    assert.doesNotThrow(() => validateInput({ mode: 'create', instruction: '画一张雨夜街景' }, descriptor))
    // analyze 形态的既有空值拦截先于描述符规则生效，仍为 invalid_arguments
    assert.throws(
      () => validateInput({ mode: 'analyze', chapterText: '  ' }, descriptor),
      (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
    )
  }
  // 声明位与逐枚具名导出一致（1098 两员 + 1107 两员）
  assert.equal(agentPresetById('agent-storyboard').descriptor.payloadRequired, true)
  assert.equal(agentPresetById('agent-artist').descriptor.payloadRequired, true)
  assert.equal(agentPresetById('agent-ad-creative').descriptor.payloadRequired, true)
  assert.equal(agentPresetById('agent-novelist').descriptor.payloadRequired, true)
})

test('不传描述符与未声明 payloadRequired 的 create（含 8 资产）空输入不被新规则拦', () => {
  const emptyInputs: AgentRunInput[] = [{ mode: 'create' }, { mode: 'create', instruction: '' }, { mode: 'create', instruction: '  \n' }]
  for (const input of emptyInputs) {
    assert.doesNotThrow(() => validateInput(input))
  }
  const flagged = new Set<string>(REQUIRED_IDS)
  for (const [id, preset] of Object.entries(AGENT_IDENTITY_PRESETS)) {
    if (flagged.has(id)) continue
    assert.equal(preset.descriptor.payloadRequired, undefined)
    assert.doesNotThrow(
      () => validateInput({ mode: 'create' }, preset.descriptor),
      `${id} create 空输入不应被 AUTH-2 规则拦截`,
    )
  }
  // 逐字具名一枚 8 资产预设（角色形象）为空输入直调仍通过
  assert.doesNotThrow(() => validateInput({ mode: 'create' }, agentPresetById('agent-character').descriptor))
})

test('形态声明表不改：create.requiresPayload 仍 false，analyze 仍 true', () => {
  const create = AGENT_RUN_MODE_SPECS.find((spec) => spec.mode === 'create')!
  const analyze = AGENT_RUN_MODE_SPECS.find((spec) => spec.mode === 'analyze')!
  assert.equal(create.requiresPayload, false)
  assert.equal(analyze.requiresPayload, true)
  assert.ok(analyze.emptyPayloadError)
  // 非 analyze 形态的空值拒绝来自描述符而非形态表（create 行无 emptyPayloadError）
  assert.equal(create.emptyPayloadError, undefined)
})

test('规则不依赖角色 id 字面：新 id 描述符声明 payloadRequired 同样被拦，源码无角色名单', () => {
  const synthetic: AgentPresetDescriptor = {
    ...storyboardPreset.descriptor,
    presetId: 'agent-brand-new-fixture',
  }
  assertInvalidArguments({ mode: 'create', instruction: '' }, synthetic, '合成新 id 描述符')
  assertInvalidArguments({ mode: 'create', instruction: '   ' }, synthetic, '合成新 id 描述符纯空白')
  assert.doesNotThrow(() => validateInput({ mode: 'create', instruction: '有内容' }, synthetic))

  const executor = readFileSync(EXECUTOR, 'utf8')
  const identity = readFileSync(IDENTITY, 'utf8')
  for (const id of REQUIRED_IDS) {
    assert.equal(executor.includes(id), false, `executor.ts 不应出现角色 id 字面 ${id}`)
  }
  assert.match(executor, /descriptor\?\.payloadRequired === true/)
  // 身份源里恰四份记录写 `payloadRequired: true`（另有投影处同形键，按整行形状区分）
  const declared = identity.match(/^\s+payloadRequired: true,$/gm) ?? []
  assert.equal(declared.length, 4)
  assert.match(identity, /record\.payloadRequired === true \? \{ payloadRequired: true \}/)
})
