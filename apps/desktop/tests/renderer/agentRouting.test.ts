import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import {
  AGENT_ROUTING_FORBIDDEN_WORDS,
  AGENT_ROUTING_SHARED_WEAK_WORDS,
  AGENT_ROUTING_WEIGHTS,
  agentRoutingProjectionOf,
  resolveAgentRouting as resolveRouting,
  resolveAgentSeat as resolveSeatView,
  type AgentRoutingProjection,
  type AgentSeatInput,
} from '@/workspace/agentRouting'

/**
 * 1094 帧 10 / 判据 C-09、C-12、C-16：渲染层关键词分派的规则面单测。
 *
 * 这里钉三件事：**规则**（R-a 权重 / R-b 最长词优先 / R-c 同分不猜 + c+ 两级分支）、
 * **词表结构**（键集对齐 manifest、共享词登记、属性类黑名单）与
 * **帧 10 的 18 句夹具表**（逐句 `state` / 胜者 / `tier` + 汇总「误派 = 0、误回落 = 0」）。
 * 词表内容按 2026-12-08 签字口径 **c+** 定稿：删 7 条属性类共享词、14 条降二级、60 条品类补齐独占词入库。
 * 1098 R-01 增员只**追加**四枚新角色的独占词（各 6 条，一级槽 144→168、表内词位 158→182），
 * 既有 8 员的词、二级登记与 18 句夹具读数一律未动——夹具总数 18 由 `check-agent-keywords.mjs` 钉死。
 *
 * 防漂移的**权威闸面**是 `node scripts/check-agent-keywords.mjs`（`npm run check:docs` 第四段）：
 * 它复算 C-09a 投影与清单/记录一致、C-09b 每词登记、C-09c 每 preset ≥3 条可溯源独占词、
 * C-09d 本夹具表、C-09e 投影快照 == `identity.ts` 记录。本文件里的语料扫描与它同口径
 * （帧 12 的「二选一」裁决：**计数下限留在测试、逐词取证只在脚本**），
 * 换表时改记录与投影快照，规则用例应当原样通过。分数与候选均为落码后实测值。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const IDENTITY = 'packages/harness-agent/src/identity.ts'
const MANIFEST = 'packages/harness-agent/src/presets/index.ts'
const AGENT_PKG = 'packages/harness-agent'
const ROUTING_FIXTURE = join(AGENT_PKG, 'test/fixtures/agent-routing.json')

/**
 * 1102：词面随描述符投影到客户端，测试消费的是投影快照（`agent-routing.json`）。
 * 该快照由 `scripts/check-agent-keywords.mjs` 的 C-09e 与 `identity.ts` 记录逐词对账，
 * 记录仍是唯一声明点；本文件不再持有任何词表字面量。
 */
interface RoutingFixtureFile {
  projection: AgentRoutingProjection
  positive: Record<string, string>
  fixtures: Array<{
    id: string
    text: string
    want: string | 'miss' | 'tie' | null
    expect: { state: 'hit' | 'miss' | 'ambiguous'; presetId: string | null; tier: 1 | 2 | 0; score: number }
  }>
}
const FIXTURE_FILE = JSON.parse(readFileSync(join(ROOT, ROUTING_FIXTURE), 'utf8')) as RoutingFixtureFile
const PROJECTION = FIXTURE_FILE.projection
const AGENT_ROUTING_PRESET_IDS = Object.keys(PROJECTION)
const AGENT_ROUTING_KEYWORDS = PROJECTION

/** 规则用例只关心词面 + 两级规则；目录就绪由专门用例覆盖。 */
const resolveAgentRouting = (text: string) => resolveRouting(text, PROJECTION)
/** 行为修正批：座位只读「手选值 × 是否锁定 × 目录是否到货 × 可落座名单」，不再吃文本与投影。 */
const SEAT_IDS = AGENT_ROUTING_PRESET_IDS
const resolveAgentSeat = (input: Omit<AgentSeatInput, 'catalogReady' | 'selectableIds'>) =>
  resolveSeatView({ ...input, catalogReady: true, selectableIds: SEAT_IDS })

/**
 * 合并职责面语料（帧 10 口径）：`agents/<id>/AGENT.md` + `src/presets/<id>.ts` + `src/presets/data/<id>/**`
 * + 身份记录 spec 引用的字段常量（1102 起字段词表迁到 `identity.ts`，薄转发文件只剩导出；
 * 与 `check-agent-keywords.mjs` 的 `recordCorpus` 同口径，否则「剑」这类跨职责词会假性丢源）。
 */
function walk(dir: string, out: string[]): string[] {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|md)$/.test(name)) out.push(full)
  }
  return out
}

const IDENTITY_SOURCE = readFileSync(join(ROOT, IDENTITY), 'utf8')

/** 记录 spec 内 `fields`／`infoFields` 指向的本地字段常量声明（导入自 data 的常量已随 data 目录入语料）。 */
function referencedFieldSource(presetId: string): string {
  const start = IDENTITY_SOURCE.indexOf(`id: '${presetId}',`)
  if (start < 0) return ''
  const next = IDENTITY_SOURCE.indexOf("\n    id: '", start + 1)
  const block = IDENTITY_SOURCE.slice(start, next > start ? next : undefined)
  const names = [...block.matchAll(/\b(?:fields|infoFields):\s*([A-Z][A-Z0-9_]*)/g)].map((m) => m[1])
  return names
    .map((name) => {
      const declStart = IDENTITY_SOURCE.indexOf(`const ${name}:`)
      if (declStart < 0) return ''
      const declEnd = IDENTITY_SOURCE.indexOf('\n]', declStart)
      return declEnd > declStart ? IDENTITY_SOURCE.slice(declStart, declEnd + 2) : ''
    })
    .join('\n')
}

const CORPORA = new Map<string, string>(
  AGENT_ROUTING_PRESET_IDS.map((presetId) => {
    const short = presetId.replace(/^agent-/, '')
    const files = walk(join(ROOT, AGENT_PKG, 'src/presets', 'data', short), [])
    for (const one of [join(AGENT_PKG, 'agents', short, 'AGENT.md'), join(AGENT_PKG, 'src/presets', `${short}.ts`)]) {
      const abs = join(ROOT, one)
      if (existsSync(abs)) files.push(abs)
    }
    const text = files.map((f) => readFileSync(f, 'utf8')).join('\n')
    return [presetId, `${text}\n${referencedFieldSource(presetId)}`]
  }),
)

/** 某词在几份 preset 语料里出现（≥2 即跨职责共享，帧 10 的「共享词」口径） */
function corpusOwners(word: string): string[] {
  const needle = word.toLowerCase()
  return AGENT_ROUTING_PRESET_IDS.filter((presetId) => CORPORA.get(presetId)!.toLowerCase().includes(needle))
}

describe('1102 C-09a/C-09e：投影快照与身份记录/清单对齐', () => {
  const identitySource = readFileSync(join(ROOT, IDENTITY), 'utf8')
  const recordsStart = identitySource.indexOf('export const AGENT_IDENTITY_RECORDS = [')
  const recordsEnd = identitySource.indexOf('] as const satisfies readonly AgentIdentityRecord[]', recordsStart)
  const recordsSource = recordsStart >= 0 && recordsEnd > recordsStart ? identitySource.slice(recordsStart, recordsEnd) : ''
  const manifestIds = [...recordsSource.matchAll(/^\s{4}id: '(agent-[a-z-]+)',$/gm)].map((m) => m[1])

  test('快照键集与 AGENT_IDENTITY_RECORDS 的记录 id 完全相等（不多不少不改名）', () => {
    expect(Object.keys(PROJECTION)).toEqual(manifestIds)
  })

  test('清单由 AGENT_IDENTITY_RECORDS 派生，不再手抄 pluginId 字面量', () => {
    // 1102：投影与清单同源；这里复算清单接口未退回字面量。
    const manifestSource = readFileSync(join(ROOT, MANIFEST), 'utf8')
    expect(manifestSource).toMatch(/AGENT_IDENTITY_RECORDS\.map\(/)
    expect(manifestSource).not.toMatch(/pluginId:\s*'agent-[a-z-]+'/)
  })

  test('记录恰为 7 条（script/storyboard/artist/retail-ops + video-blogger/ad-creative/novelist；资产 8 枚已塌为角色技能）', () => {
    expect(manifestIds).toHaveLength(7)
    expect(manifestIds).toEqual([
      'agent-script',
      'agent-storyboard',
      'agent-artist',
      'agent-retail-ops',
      'agent-video-blogger',
      'agent-ad-creative',
      'agent-novelist',
    ])
  })

  test('投影构造器只收描述符自带的词面，未带词面的条目不入表', () => {
    const built = agentRoutingProjectionOf([
      { presetId: 'agent-one', routingKeywords: { object: ['甲'], context: ['乙'] } },
      { presetId: 'agent-two' },
    ])
    expect(built).toEqual({ 'agent-one': { object: ['甲'], context: ['乙'] } })
  })

  test('每个 preset 两类词齐备、无空表、无重复词、长度≥1 且已小写化可用', () => {
    for (const presetId of AGENT_ROUTING_PRESET_IDS) {
      const entry = AGENT_ROUTING_KEYWORDS[presetId]
      expect(entry, `${presetId} 缺词表`).toBeTruthy()
      for (const kind of ['object', 'context'] as const) {
        const words = entry![kind]
        expect(words.length, `${presetId}.${kind} 是空表`).toBeGreaterThan(0)
        expect(new Set(words).size, `${presetId}.${kind} 有重复词`).toBe(words.length)
        for (const word of words) {
          expect(word.trim(), `${presetId}.${kind} 有空串`).not.toBe('')
        }
      }
      // 两类词不得互相认领同一枚词（否则权重轴失效，R-a 变成随机 2/1）
      const overlap = entry!.object.filter((word) => entry!.context.includes(word))
      expect(overlap, `${presetId} 的 object/context 重叠`).toEqual([])
    }
  })

  test('R-a 权重固定为对象 2 / 语境 1', () => {
    expect(AGENT_ROUTING_WEIGHTS).toEqual({ object: 2, context: 1 })
  })
})

describe('1095 C-09b/C-09c：c+ 的词表登记与溯源下限', () => {
  /** 表内全部词（含二级），按词归组到声明它的 preset */
  const tableWords: Array<{ word: string; presetId: string }> = AGENT_ROUTING_PRESET_IDS.flatMap((presetId) =>
    (['object', 'context'] as const).flatMap((kind) =>
      AGENT_ROUTING_KEYWORDS[presetId]![kind].map((word) => ({ word, presetId })),
    ),
  )

  test('弱词集为空（1127：原 14 条弱词全属资产 8 枚，随其退场）', () => {
    expect(AGENT_ROUTING_SHARED_WEAK_WORDS).toEqual([])
  })

  test('C-09b：表内每词的合并语料命中数 ≤1，或已显式登记进弱词集（未登记共享词 = 0）', () => {
    const weak = new Set(AGENT_ROUTING_SHARED_WEAK_WORDS)
    const unregistered = tableWords
      .filter((item) => !weak.has(item.word) && corpusOwners(item.word).length > 1)
      .map((item) => `${item.word}(${item.presetId})`)
    expect(unregistered, `未登记的跨职责共享词：${unregistered.join(' ')}`).toEqual([])
  })

  test('C-09c：每 preset ≥3 条可溯源独占词（语料唯一命中自身），实测逐档下限', () => {
    const counts: Record<string, number> = {}
    for (const presetId of AGENT_ROUTING_PRESET_IDS) counts[presetId] = 0
    for (const { word, presetId } of tableWords) {
      const owners = corpusOwners(word)
      if (owners.length === 1 && owners[0] === presetId) counts[presetId] += 1
    }
    for (const presetId of AGENT_ROUTING_PRESET_IDS) {
      expect(counts[presetId], `${presetId} 的可溯源独占词只有 ${counts[presetId]} 条（<3）`).toBeGreaterThanOrEqual(3)
    }
    // 复算：node scripts/check-agent-keywords.mjs 会打印逐档读数
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(7 * 3)
  })

  test('c+ 黑名单：7 条属性类共享词在表内出现数 = 0（按整词等值，不按子串）', () => {
    expect(AGENT_ROUTING_FORBIDDEN_WORDS).toEqual(['人物', '环境', '氛围', '世界观', '体型', '空间', '材质'])
    const declared = new Set(tableWords.map((item) => item.word))
    for (const word of AGENT_ROUTING_FORBIDDEN_WORDS) {
      expect(declared.has(word), `${word} 回流到词表`).toBe(false)
    }
  })

  test('入库规模：7 枚专项预设 × 6 条 = 42 条一级表内词位，弱词 0（下限 42）', () => {
    expect(tableWords.length).toBe(42)
    expect(tableWords.filter((item) => AGENT_ROUTING_SHARED_WEAK_WORDS.includes(item.word)).length).toBe(0)
  })
})

describe('1094 R-a/R-b/R-c：三条匹配规则各自可测（合成词表，规则不绑死种子）', () => {
  /** 只用合成词表验规则，不依赖 7 枚在册预设的种子词。 */
  const RULE = {
    'agent-alpha': { object: ['对象词', '女性角色', '角色'], context: ['语境词'] },
    'agent-beta': { object: ['另一个', '乙'], context: [] },
  }
  const resolveRule = (value: string) => resolveRouting(value, RULE)

  test('R-a 对象词一枚顶语境词两枚（语境词单独出现也够落位）', () => {
    expect(resolveRule('语境词')).toMatchObject({ state: 'hit', presetId: 'agent-alpha', score: 1, tier: 1 })
    expect(resolveRule('对象词')).toMatchObject({ state: 'hit', presetId: 'agent-alpha', score: 2, tier: 1 })
    expect(resolveRule('另一个')).toMatchObject({ state: 'hit', presetId: 'agent-beta', score: 2, tier: 1 })
  })

  test('R-b 最长词优先，命中后扣分母：「女性角色」只计一次', () => {
    const long = resolveRule('女性角色')
    expect(long).toMatchObject({ state: 'hit', presetId: 'agent-alpha', score: 2, tier: 1 })
    expect(long.words).toEqual(['女性角色'])
    expect(resolveRule('女性角色的角色')).toMatchObject({ score: 4, words: ['女性角色', '角色'] })
  })

  test('R-b 大小写不敏感（英文词按小写比对）', () => {
    const projection = { 'agent-case': { object: ['boss'], context: [] } }
    expect(resolveRouting('BOSS', projection)).toMatchObject({
      state: 'hit',
      presetId: 'agent-case',
      score: 2,
      tier: 1,
    })
  })

  test('R-c 零分＝未命中（一级与二级皆零命中才算，帧 6）', () => {
    for (const value of ['', '   ', '帮我把这张图换个纯色背景', '帮我把底色调浅一点', '这段说明再精简些']) {
      const result = resolveAgentRouting(value)
      expect(result.state, `「${value}」不应命中`).toBe('miss')
      expect(result.presetId).toBeNull()
      expect(result.score).toBe(0)
      expect(result.tier).toBe(0)
      expect(result.candidates).toEqual([])
      expect(result.hits).toEqual([])
    }
  })

  test('R-c 同分＝待定，候选按词表声明序给出，胜者字段留空', () => {
    const tie = resolveRouting('甲和乙', {
      'agent-alpha': { object: ['甲'], context: [] },
      'agent-beta': { object: ['乙'], context: [] },
    })
    expect(tie.state).toBe('ambiguous')
    expect(tie.presetId).toBeNull()
    expect(tie.tier).toBe(1)
    expect(tie.score).toBe(2)
    expect(tie.candidates).toEqual(['agent-alpha', 'agent-beta'])
    // 待定态不产出命中词（提示条只列候选，不假装解释胜负）
    expect(tie.words).toEqual([])
  })

  test('R-c 唯一胜者带得上命中词，供提示条解释「为什么是它」', () => {
    const hit = resolveAgentRouting('把这一章做爆款拆解并给出候选清单')
    expect(hit).toMatchObject({ state: 'hit', presetId: 'agent-script', score: 4, tier: 1 })
    expect(hit.words).toEqual(['爆款拆解', '候选清单'])
  })
})

/**
 * 1127 夹具表（C-16②）：4 句 = 2 命中（各走一级独占词）+ 2 应回落（与出图/修图无关的日常句子）。
 * 原帧 10 的 18 句里 14 句 want 指向已退场的资产 8 枚，随记录一并退场；强正例另见 `positive`（7 条）。
 */
const FIXTURES = FIXTURE_FILE.fixtures

describe('1127 C-16②：4 句夹具逐句对账（2 命中 + 2 回落）', () => {
  test.each(FIXTURES)('$id「$text」', ({ text: value, expect: want }) => {
    const result = resolveAgentRouting(value)
    expect(result.state).toBe(want.state)
    expect(result.presetId).toBe(want.presetId)
    expect(result.tier).toBe(want.tier)
    expect(result.score).toBe(want.score)
  })

  test('汇总：误派 = 0、误回落 = 0、正确命中 = 2（一级 2 / 二级 0）', () => {
    let correct = 0
    let tier1 = 0
    let tier2 = 0
    let misroute = 0
    let misfall = 0
    for (const fixture of FIXTURES) {
      const result = resolveAgentRouting(fixture.text)
      const shouldHit = fixture.want !== 'miss' && fixture.want !== 'tie'
      if (result.state === 'hit') {
        if (result.tier === 1) tier1 += 1
        else tier2 += 1
      }
      if (shouldHit && result.state === 'miss') misfall += 1
      if (shouldHit && result.state === 'hit' && result.presetId === fixture.want) correct += 1
      if (shouldHit && result.state === 'hit' && result.presetId !== fixture.want) misroute += 1
    }
    expect({ correct, tier1, tier2, misroute, misfall }).toEqual({ correct: 2, tier1: 2, tier2: 0, misroute: 0, misfall: 0 })
    expect(FIXTURES).toHaveLength(4)
    expect(FIXTURES.filter((f) => f.want === 'miss').length).toBe(2)
  })
})

describe('1094 C-12：7 个专项 preset 各有正例与反例', () => {
  const POSITIVE = FIXTURE_FILE.positive

  test('正例：每个 preset 至少一句能唯一命中，且走一级独占词', () => {
    expect(Object.keys(POSITIVE)).toEqual([...AGENT_ROUTING_PRESET_IDS])
    for (const [presetId, text] of Object.entries(POSITIVE)) {
      const result = resolveAgentRouting(text)
      expect(result.state, `「${text}」应命中 ${presetId}`).toBe('hit')
      expect(result.presetId, `「${text}」命中了 ${result.presetId}`).toBe(presetId)
      expect(result.tier, `「${text}」只靠弱词命中，该档缺一级正例`).toBe(1)
      expect(result.candidates).toEqual([presetId])
    }
  })

  test('反例：任一 preset 的正例句都不会误命中其它 6 个 preset', () => {
    for (const [owner, text] of Object.entries(POSITIVE)) {
      const result = resolveAgentRouting(text)
      for (const other of AGENT_ROUTING_PRESET_IDS) {
        if (other === owner) continue
        expect(result.presetId, `「${text}」误命中 ${other}`).not.toBe(other)
      }
    }
  })

  test('空表与纯标点一律 miss（座位不看文本，此时照旧落名单首枚）', () => {
    expect(resolveAgentRouting('！！！').state).toBe('miss')
    const seat = resolveAgentSeat({ source: 'auto', presetId: null, locked: false })
    expect(seat.state).toBe('preset')
    expect(seat.presetId).toBe(SEAT_IDS[0])
    expect(seat.runsAgent).toBe(true)
  })
})

describe('行为修正批：座位视图只折三态，提交链路由 runsAgent 唯一决定', () => {
  test('未手选的新轮次兜到名单首枚，来源仍记 auto（首枚不是用户选的）', () => {
    const seat = resolveAgentSeat({ source: 'auto', presetId: null, locked: false })
    expect(seat).toEqual({
      state: 'preset',
      value: SEAT_IDS[0],
      presetId: SEAT_IDS[0],
      source: 'auto',
      locked: false,
      runsAgent: true,
      catalogReady: true,
    })
  })

  test('手选值压过名单兜底；受控值与落位值同枚', () => {
    const manual = resolveAgentSeat({ source: 'manual', presetId: 'agent-script', locked: false })
    expect(manual).toMatchObject({
      state: 'preset',
      value: 'agent-script',
      presetId: 'agent-script',
      source: 'manual',
      runsAgent: true,
    })
  })

  test('锁定态的历史无归属轮次：不落座、不回填，本框只走直调链', () => {
    const locked = resolveAgentSeat({ source: 'auto', presetId: null, locked: true })
    expect(locked).toMatchObject({
      state: 'unavailable',
      value: null,
      presetId: null,
      runsAgent: false,
      locked: true,
    })
  })

  test('名单为空（全停用／目录空）＝ unavailable，占位文案接管', () => {
    const seat = resolveSeatView({
      source: 'auto',
      presetId: null,
      locked: false,
      catalogReady: true,
      selectableIds: [],
    })
    expect(seat).toMatchObject({ state: 'unavailable', value: null, presetId: null, runsAgent: false })
  })

  test('名单外的手选 preset（切号／停用）原样出值，不被改写成名单里的另一枚', () => {
    const seat = resolveSeatView({
      source: 'manual',
      presetId: 'agent-retired',
      locked: true,
      catalogReady: true,
      selectableIds: SEAT_IDS,
    })
    expect(seat).toMatchObject({ state: 'preset', value: 'agent-retired', presetId: 'agent-retired', runsAgent: true })
  })

  test('越界 presetId 折算：空串与 undefined 都按「未手选」处理，落名单首枚', () => {
    for (const presetId of ['', undefined, null] as const) {
      const seat = resolveAgentSeat({ source: 'manual', presetId: presetId ?? null, locked: false })
      expect(seat.presetId, `presetId=${String(presetId)} 不该被当成一枚归属`).toBe(SEAT_IDS[0])
      expect(seat.state).toBe('preset')
    }
  })
})

describe('1102 水合门禁：首帧空投影不猜、不退化直调，手选等目录到货', () => {
  test('空投影：任何文本都 miss（没有词表就没有分派依据）', () => {
    expect(resolveRouting('把这一章做爆款拆解并给出候选清单', {})).toMatchObject({ state: 'miss', presetId: null, tier: 0 })
    expect(agentRoutingProjectionOf([])).toEqual({})
  })

  test('catalog 未就绪：座位停在 loading，不落座、不发 agents:run', () => {
    const seat = resolveSeatView({
      source: 'auto',
      presetId: null,
      locked: false,
      catalogReady: false,
      selectableIds: [],
    })
    expect(seat).toEqual({
      state: 'loading',
      value: null,
      presetId: null,
      source: 'auto',
      locked: false,
      runsAgent: false,
      catalogReady: false,
    })
  })

  test('手选座位在目录到货前不可发起运行；到货后恢复', () => {
    const input = { source: 'manual' as const, presetId: 'agent-script', locked: false, selectableIds: SEAT_IDS }
    expect(resolveSeatView({ ...input, catalogReady: false })).toMatchObject({ state: 'loading', runsAgent: false })
    expect(resolveSeatView({ ...input, catalogReady: true })).toMatchObject({ state: 'preset', runsAgent: true })
  })

  test('就绪后同一枚手选恢复落位，证明门禁只卡水合而非取值', () => {
    const seat = resolveSeatView({
      source: 'auto',
      presetId: 'agent-artist',
      locked: false,
      catalogReady: true,
      selectableIds: SEAT_IDS,
    })
    expect(seat).toMatchObject({ state: 'preset', presetId: 'agent-artist', runsAgent: true })
  })
})
