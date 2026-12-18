import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as identityModule from '../src/identity.ts'
import * as presetModule from '../src/preset.ts'
import {
  AGENT_IDENTITY_PRESETS,
  AGENT_IDENTITY_RECORDS,
  type AgentIdentityRecord,
} from '../src/identity.ts'
import { AGENT_PRESET_MANIFEST } from '../src/presets/index.ts'

/**
 * 1102（1099 D-19）：身份单源记录的结构判据。
 *
 * 记录同时承载清单条目、骨架/spec、分派词与描述符投影；1117 I-02 把「族别 + 可调集」
 * 三个声明位（`family`／`banFamilies`／`callableOverride`）与协议侧 `callablePresets`
 * 整面拔掉，记录不再有「谁可以调起谁」的表达位。
 * 这里钉住「条数＝ORDER 长度、顺序、七个用户面模式的链形态、投影字段直取」四条，
 * 词面溯源与投影快照的权威对账仍在 `scripts/check-agent-keywords.mjs`（C-09a–e）。
 */

const ORDER = [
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
  // 1107：三枚新增用户面模式角色追加在尾序，前 12 条逐字不动。
  'agent-video-blogger',
  'agent-ad-creative',
  'agent-novelist',
]

test('身份记录条数＝ORDER 长度，顺序＝清单顺序＝界面顺序（用户面模式角色在尾序）', () => {
  assert.equal(AGENT_IDENTITY_RECORDS.length, ORDER.length)
  assert.deepEqual(AGENT_IDENTITY_RECORDS.map((record) => record.id), ORDER)
  assert.deepEqual(AGENT_PRESET_MANIFEST.map((entry) => entry.pluginId), ORDER)
})

test('每条记录字段齐备：骨架只能是六份工厂之一，spec/docAnchor/词表非空', () => {
  const skeletons = new Set([
    'createVisualPreset',
    'createCommercePreset',
    'createMenuPreset',
    'createFurniturePreset',
    'createOrchestrationPreset',
    'createArtistPreset',
  ])
  for (const record of AGENT_IDENTITY_RECORDS) {
    assert.equal(typeof record.name, 'string', record.id)
    assert.ok(record.name.length > 1, record.id)
    assert.ok(record.description.length > 20, record.id)
    // 1114 D-01：原「`record.forms.length > 0`」断言随形态轴退场删除——记录上不再有该字段。
    assert.ok(record.spec && typeof record.spec === 'object', `${record.id} 缺 spec`)
    assert.ok(record.docAnchor.endsWith(`${record.id.replace(/^agent-/, '')}/AGENT.md`), record.id)
    assert.equal(skeletons.has(record.skeleton), true, `${record.id} 的骨架不在六份工厂内`)
    assert.ok(record.routingKeywords.object.length > 0, `${record.id} 缺 object 词`)
    assert.ok(record.routingKeywords.context.length > 0, `${record.id} 缺 context 词`)
    // 1117 I-02：原「`callableOverride` 是数组或 null」断言无处可取，记录已无该声明位。
    for (const key of ['family', 'banFamilies', 'callableOverride']) {
      assert.equal(key in record, false, `${record.id} 记录不应再带 ${key} 声明位`)
    }
  }
})

/**
 * 1114 D-01：原句「七个用户面模式 forms 首项即默认；sessionShape 仅 agent-artist 为 free-create」
 * 里的那半枚形态轴断言（逐枚 `forms` 首项）已无处可取——记录与描述符都不再声明形态。
 * 1126：`agent-artist` 并链改走 `runAgentLoop`，15 枚 `sessionShape` 全为 `plan`，且 15 枚全部声明 `longTask`。
 */
test('会话链 15 枚全为 plan（1126 artist 并链）；15 枚均声明 longTask；1107 两员载荷必填、视频博主缺省', () => {
  const shapeOf = (id: string) => AGENT_IDENTITY_RECORDS.find((record) => record.id === id)!.sessionShape
  // `payloadRequired` 只在声明它的记录上出现（缺省即不写键），先按记录基型收窄再读可选位。
  const recordOf = (id: string): AgentIdentityRecord => AGENT_IDENTITY_RECORDS.find((record) => record.id === id)!
  const payloadFlagOf = (id: string) => recordOf(id).payloadRequired
  assert.equal(payloadFlagOf('agent-ad-creative'), true)
  assert.equal(payloadFlagOf('agent-novelist'), true)
  assert.equal(payloadFlagOf('agent-video-blogger'), undefined)
  for (const record of AGENT_IDENTITY_RECORDS) {
    assert.equal(record.sessionShape, 'plan', record.id)
    assert.notEqual(record.longTask, undefined, `${record.id} 未声明 longTask`)
  }
  assert.equal(shapeOf('agent-artist'), 'plan')
  assert.deepEqual(recordOf('agent-artist').longTask, {})
  assert.deepEqual(recordOf('agent-novelist').longTask, {
    maxTurns: 18,
    unitChars: 1200,
    readScope: ['outputs/articles'],
    progressMode: 'unit',
  })
})

test('描述符投影直取记录（sessionShape / routingKeywords 逐项相等，形态与可调集位已退场）', () => {
  for (const record of AGENT_IDENTITY_RECORDS) {
    const descriptor = AGENT_IDENTITY_PRESETS[record.id].descriptor
    assert.equal('forms' in descriptor, false, `${record.id} 描述符不应再带 forms 键`)
    assert.equal('callablePresets' in descriptor, false, `${record.id} 描述符不应再带 callablePresets 键`)
    assert.equal(descriptor.sessionShape, record.sessionShape, record.id)
    assert.deepEqual(descriptor.routingKeywords, record.routingKeywords, record.id)
    assert.equal(descriptor.presetId, record.id)
  }
})

/**
 * 1117 第三批：承载形态分区字段（设置中心两页分区的唯一真值源）。
 *
 * 钉四件事：记录逐枚声明且属两值闭集；描述符投影直取记录；两桶皆非空且互斥、并集＝记录全量；
 * 资产桶恰落在四份资产侧骨架工厂上（本批现读的对齐不变量）。
 * 条数一律由记录数组现算——「维持 7/8」是当前读数，不是断言常量。
 */
test('承载形态字段：记录必填且属闭集、投影直取、两桶互斥并集全覆盖', () => {
  const CARRIERS = new Set(['dedicated', 'asset'])
  const ASSET_SKELETONS = new Set([
    'createVisualPreset',
    'createCommercePreset',
    'createMenuPreset',
    'createFurniturePreset',
  ])
  const buckets: { dedicated: string[]; asset: string[] } = { dedicated: [], asset: [] }
  for (const record of AGENT_IDENTITY_RECORDS) {
    assert.equal('carrier' in record, true, `${record.id} 记录缺 carrier 声明位`)
    assert.equal(CARRIERS.has(record.carrier), true, `${record.id} 的 carrier 不在两值闭集内: ${String(record.carrier)}`)
    buckets[record.carrier].push(record.id)
    assert.equal(
      record.carrier === 'asset',
      ASSET_SKELETONS.has(record.skeleton),
      `${record.id} 的承载形态与骨架侧别不对齐（分错页）`,
    )
    const descriptor = AGENT_IDENTITY_PRESETS[record.id].descriptor
    assert.equal(descriptor.carrier, record.carrier, `${record.id} 描述符未直取记录 carrier`)
  }
  assert.ok(buckets.dedicated.length > 0, '专项桶为空——分区前提不成立')
  assert.ok(buckets.asset.length > 0, '资产桶为空——分区前提不成立')
  assert.equal(
    buckets.dedicated.length + buckets.asset.length,
    AGENT_IDENTITY_RECORDS.length,
    '两桶之和不等于记录条数',
  )
  assert.equal(
    new Set([...buckets.dedicated, ...buckets.asset]).size,
    AGENT_IDENTITY_RECORDS.length,
    '两桶出现同一枚 id（不互斥）',
  )
})

/**
 * 1117 I-02 退场锁（替换原「族别禁集由 banFamilies 派生」用例）。
 *
 * 原用例钉的是「禁集表键集＝声明了非空族别禁集的 6 枚角色」与「派生禁集成员必属被禁族」；
 * 表（`CALLABLE_PRESET_BANS`／`VISUAL_FAMILY_PRESET_IDS`）与派生腿（`callablePresetProblem`）
 * 都已整面删除，正向断言无处可取，故改成三处出口的反向锁：
 * 回加记录字段 ⇒ 上面的记录级断言红；回加描述符字段 ⇒ 投影用例红；回加包出口符号 ⇒ 本用例红。
 */
test('可调集／族别轴退场：记录、描述符与包出口三处都取不到退场位', () => {
  assert.equal('CALLABLE_PRESET_BANS' in identityModule, false, '族别派生禁集表应已从包出口删除')
  assert.equal('VISUAL_FAMILY_PRESET_IDS' in identityModule, false, '视觉族成员表应已从包出口删除')
  assert.equal('callablePresetProblem' in presetModule, false, '可调集校验函数应已从 preset 出口删除')
  // 描述符键集是闭集：协议侧字段删掉后，投影出的描述符不应再出现可调集位。
  for (const record of AGENT_IDENTITY_RECORDS) {
    const descriptor = AGENT_IDENTITY_PRESETS[record.id].descriptor
    assert.equal('callablePresets' in descriptor, false, `${record.id} 描述符不应再带 callablePresets 键`)
  }
})

/**
 * 1117 第六腿（D-19 词形轴的最后一层）：教义与身份正文不再把「可点名的子智能体」当成存在的执行维度。
 *
 * 两层判据：
 * - **负锁**：运行期文本（记录 `description` ＋ `spec` 内全部字符串，含发给模型的 system／instruction）
 *   与各成员 `AGENT.md` 正文都不得出现退场词形（含同族 subagent／sub-agent／资产子智能体）。
 *   豁免只有一种形制：用「」括起的逐字引述——与 D-19 文档面判据（方案验收 AC-34 ①）同规，
 *   目的是让「说明旧词已退场」的句子本身能留在文件里而不被判红。
 * - **正锁**：改写后的承接句必须留住原意「只是建议顺序，不构成执行步骤」，且正文里点到的
 *   `` `agent-*` `` 记号必须真在本文件在册（防改写时凭空写出一枚不存在的技能／预设名）。
 *
 * 条数一律由记录数组现算；本用例不读 `routingKeywords`（那是词表闸 C-09a–e 的射程）。
 */
test('D-19 词形轴：身份正文与 AGENT.md 不再出现「子智能体」，承接句仍只作建议顺序', () => {
  const quoted = /「[^」]*」/g
  const retired = /子智能体|sub[\s_-]?agent/i
  const ids = new Set<string>(AGENT_IDENTITY_RECORDS.map((record) => record.id))
  const texts: Array<{ where: string; value: string; runtime: boolean }> = []
  const walk = (where: string, node: unknown): void => {
    if (typeof node === 'string') {
      texts.push({ where, value: node, runtime: true })
      return
    }
    if (typeof node !== 'object' || node === null) return
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(`${where}[${index}]`, item))
      return
    }
    for (const [key, value] of Object.entries(node)) walk(`${where}.${key}`, value)
  }
  for (const record of AGENT_IDENTITY_RECORDS) {
    texts.push({ where: `${record.id}.description`, value: record.description, runtime: true })
    walk(`${record.id}.spec`, record.spec)
    // AGENT.md 整件入面（含 §8 镜像块与正文）：docAnchor 是仓根相对路径，剥掉 `packages/harness-agent/`
    // 前缀按包内相对位取件；EOL 以 Node 读盘为准，先归一再扫。
    assert.ok(record.docAnchor.startsWith('packages/harness-agent/'), `${record.id} docAnchor 不在包内`)
    const docRel = record.docAnchor.split('/').slice(2).join('/')
    const doc = readFileSync(new URL(`../${docRel}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
    texts.push({ where: `${record.id}.AGENT.md`, value: doc, runtime: false })
  }
  assert.ok(texts.length > 100, `运行文本面取样过少（${texts.length}）——切分或遍历失效，本用例不可信`)
  for (const face of texts) {
    const scannable = face.value.replace(quoted, '')
    assert.equal(retired.test(scannable), false, `${face.where} 又回流退场词形`)
  }
  // 正锁一：承接面没有改没（第五腿前的措辞是「供可点名的子智能体接手…」，本批只换指代名词）。
  const handoff = texts.filter((face) => face.value.replace(quoted, '').includes('资产智能体'))
  assert.ok(handoff.length >= 5, `承接面只剩 ${handoff.length} 处——改写把指代对象删没了`)
  // 正锁二：运行期承接句里「只是建议顺序／不构成执行步骤」两半须在位（原意不许漂）。
  // 只扫运行文本单值：整篇 AGENT.md 是多句拼面，按句判定会误判，故文档侧不参与此锁。
  let guarded = 0
  for (const face of texts) {
    if (!face.runtime) continue
    if (!face.value.includes('资产智能体') || !face.value.includes('点名')) continue
    guarded += 1
    assert.ok(
      face.value.includes('只是建议顺序') || face.value.includes('顺序只是建议'),
      `${face.where} 的承接句丢了「只是建议顺序」`,
    )
    assert.ok(
      face.value.includes('不构成执行步骤') || face.value.includes('不是执行步骤'),
      `${face.where} 的承接句丢了「不构成执行步骤」`,
    )
  }
  assert.ok(guarded >= 3, `带原意的运行期承接句只剩 ${guarded} 处——三条指令位被改没了`)
  // 正锁三：正文点到的 `agent-*` 记号必须真在本文件在册（不存在的名字＝假指代）。
  for (const face of texts) {
    for (const m of face.value.matchAll(/`(agent-[a-z-]+)`/g)) {
      assert.equal(ids.has(m[1]), true, `${face.where} 点到不在册的 ${m[1]}`)
    }
  }
})
