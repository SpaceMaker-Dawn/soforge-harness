import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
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
import { payloadTextOf, validateInput } from '../src/executor.ts'
import { AgentError } from '../src/preset.ts'

/**
 * 1106 AUTH-2（R-07／R-08／E-07）：预设粒度 `payloadRequired` 的同源投影与执行器空载荷拦截。
 *
 * 判据对象是「描述符字段」而非角色 id 名单：1098 的 `agent-storyboard`（角色 2）与 `agent-artist`
 * （角色 3）、1107 的 `agent-ad-creative`／`agent-novelist` 四份记录声明 `payloadRequired: true`，
 * 其余 3 条缺省；执行器对声明该字段的预设
 * 在空串／纯空白输入上抛 `invalid_arguments` 并点名原因，不传描述符或未声明该字段的预设
 * （8 资产从零创作）行为不变。1114 D-01 起形态声明表已随形态轴整件退场，判空只看两枚载荷位
 * （`instruction` 优先、`chapterText` 兜底），本文件末尾的符号锁即钉这一条。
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

test('四员记录与描述符声明 payloadRequired === true（1098 两员 + 1107 两员），其余 3 条缺省', () => {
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

test('1098 角色 2／3 与 1107 广告创意／小说创作：空串／纯空白输入抛 invalid_arguments，非空通过', () => {
  for (const preset of [storyboardPreset, artistPreset, adCreativePreset, novelistPreset]) {
    const descriptor = preset.descriptor
    assert.equal(descriptor.payloadRequired, true)
    for (const empty of ['', '   ', '\t\n ']) {
      assertInvalidArguments({ instruction: empty }, descriptor, `${descriptor.presetId} 空载荷 ${JSON.stringify(empty)}`)
      assertInvalidArguments({}, descriptor, `${descriptor.presetId} 缺 instruction`)
    }
    assert.doesNotThrow(() => validateInput({ instruction: '画一张雨夜街景' }, descriptor))
    // 1114 D-01：`chapterText` 是历史位，纯空白同样算无载荷（原「analyze 形态先拦」的分支随轴退场）
    assert.throws(
      () => validateInput({ chapterText: '  ' }, descriptor),
      (error: unknown) => error instanceof AgentError && error.code === 'invalid_arguments',
    )
  }
  // 声明位与逐枚具名导出一致（1098 两员 + 1107 两员）
  assert.equal(agentPresetById('agent-storyboard').descriptor.payloadRequired, true)
  assert.equal(agentPresetById('agent-artist').descriptor.payloadRequired, true)
  assert.equal(agentPresetById('agent-ad-creative').descriptor.payloadRequired, true)
  assert.equal(agentPresetById('agent-novelist').descriptor.payloadRequired, true)
})

test('不传描述符与未声明 payloadRequired 的预设（7 枚专项预设）空输入不被新规则拦', () => {
  const emptyInputs: AgentRunInput[] = [{}, { instruction: '' }, { instruction: '  \n' }]
  for (const input of emptyInputs) {
    assert.doesNotThrow(() => validateInput(input))
  }
  const flagged = new Set<string>(REQUIRED_IDS)
  for (const [id, preset] of Object.entries(AGENT_IDENTITY_PRESETS)) {
    if (flagged.has(id)) continue
    assert.equal(preset.descriptor.payloadRequired, undefined)
    assert.doesNotThrow(
      () => validateInput({}, preset.descriptor),
      `${id} create 空输入不应被 AUTH-2 规则拦截`,
    )
  }
  // 逐字具名一枚未声明 payloadRequired 的预设为空输入直调仍通过
  assert.doesNotThrow(() => validateInput({}, agentPresetById('agent-script').descriptor))
})

test('1114 D-01：形态轴退场——包内无声明表符号，载荷位判据只认 instruction 优先、chapterText 兜底', () => {
  assert.equal(payloadTextOf({ instruction: '  画一只猫  ' }), '画一只猫')
  assert.equal(payloadTextOf({ chapterText: '商品资料正文' }), '商品资料正文')
  // 指令位优先：两枚都有值时以 instruction 为准（历史位不参与判空的第二顺位）
  assert.equal(payloadTextOf({ instruction: '指令', chapterText: '资料' }), '指令')
  assert.equal(payloadTextOf({}), '')

  // 退场反证：声明表整件、协议元组与逐形态校验都不应再出现在包源码里
  const srcDir = resolve(ROOT, 'src')
  const offenders: string[] = []
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.ts')) continue
    const text = readFileSync(join(srcDir, entry.name), 'utf8')
    if (/agentRunModeSpecOf|AGENT_RUN_MODE_SPECS|agentRunModeTableProblem|input\.mode|AGENT_RUN_MODES/.test(text)) {
      offenders.push(entry.name)
    }
  }
  assert.deepEqual(offenders, [], `包 src 根仍引用形态轴符号: ${offenders.join('/')}`)
  assert.equal(existsSync(join(srcDir, 'run-modes.ts')), false, 'run-modes.ts 应随形态轴整件退场')
})

test('规则不依赖角色 id 字面：新 id 描述符声明 payloadRequired 同样被拦，源码无角色名单', () => {
  const synthetic: AgentPresetDescriptor = {
    ...storyboardPreset.descriptor,
    presetId: 'agent-brand-new-fixture',
  }
  assertInvalidArguments({ instruction: '' }, synthetic, '合成新 id 描述符')
  assertInvalidArguments({ instruction: '   ' }, synthetic, '合成新 id 描述符纯空白')
  assert.doesNotThrow(() => validateInput({ instruction: '有内容' }, synthetic))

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
