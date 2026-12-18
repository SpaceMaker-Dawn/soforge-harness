#!/usr/bin/env node
/**
 * 智能体分派词表防漂移门禁（C-09a–e；1102 迁到身份记录）。
 *
 * 口径来源：`docs/DESIGN-LONG-TASK-SPEC.md` §2／§11（唯一 Agent 类目与 Skill 归类、词表门禁）、
 * `docs/DESIGN-PRESET-SPEC.md` §18 与 1117 需求清单；词表规则以本脚本现文为准。1102（1099 D-19）起词面的唯一声明点是
 * `packages/harness-agent/src/identity.ts` 的 `AGENT_IDENTITY_RECORDS`，描述符经
 * `routingKeywords` 投影到渲染层；本脚本静态解析记录与投影快照，
 * **不 import 被测实现、不跨层引用、零新依赖**（与 `check-ai-constraints.mjs` 的 A-05 同一条规矩）。
 *
 * 检查项（任一不通过即 EXIT 1）：
 * - **C-09a** 键集：身份记录的 id 集必须与 `AGENT_PRESET_MANIFEST` 的装配面一致
 *   （清单必须由 `AGENT_IDENTITY_RECORDS.map(...)` 派生，不得手抄 `pluginId` 字面量；
 *   新增/下线 preset 必须同批改记录与投影快照，否则新智能体永远进不了分派）。
 * - **C-09b** 归属：表内每词要么属**单一 preset 的独占集**，要么显式登记进
 *   `AGENT_ROUTING_SHARED_WEAK_WORDS`；反向也校（登记为二级却只命中 1 份语料 = 无据降档；
 *   登记了却不在表里 = 死词条）。帧 10 删掉的 7 条属性类词（`AGENT_ROUTING_FORBIDDEN_WORDS`）不得回表。
 * - **C-09c** 溯源下限：每 preset ≥3 条「在自家语料出现且在其它语料都不出现」的独占词；
 *   1127（1119 B2）资产 8 枚塌为角色技能后，帧 10 签字的 60 条候选全部随资产侧退场（现读 0）；
 *   一级词条槽 ≥42（7 枚专项预设 × 6 条独占词；原下限 168 随资产词表退场重定为 42）。
 *   例外登记：某词只命中 1 份语料、但命中的不是声明方（帧 10 把这类记为声明方的口语别名），
 *   本闸**只点数不判红**，交词表维护轮 Q-12 复核。
 * - **C-09d** 实测：4 句夹具（`packages/harness-agent/test/fixtures/agent-routing.json`，单一事实源）
 *   经本脚本自己实现的 R-a/R-b/R-c + 两级判据复算，必须 **误派 = 0、误回落 = 0、正确命中 = 2**，
 *   且逐句结论与夹具登记的 `expect` 四元组一致；正例句逐条唯一一级命中（条数 == 身份记录条数）。
 * - **C-09e** 投影：夹具里的 `projection` 必须与身份记录的 `routingKeywords` 逐词/逐序深等；
 *   协议描述符保留 `sessionShape`／`routingKeywords` 两枚可选投影字段（`forms` 随 1114 形态轴退场），
 *   渲染层从描述符取词面且不得再持有本地 `AGENT_ROUTING_KEYWORDS`。
 *
 * 语料合并面（帧 10 复算口径，1102 迁移）：
 * `packages/harness-agent/agents/<id>/AGENT.md` + `src/presets/<id>.ts`（薄转发与出处注释）
 * + `identity.ts` 该记录的 spec/身份块（**剔除 `routingKeywords` 及其出处注释**，避免自证）
 * + `src/presets/data/<id>/**`（data 目录当前只有 ecommerce/food/furniture）。
 *
 * 取数面（1117 I-01 起）＝「代码记录 ∪ 预设目录包」并集，两个出处分别报枚数并在每次运行首行打印。
 * 目录化的后续步骤（I-06 搬迁、I-26 删记录）会逐步把预设的声明点从 `identity.ts` 移到目录包，
 * 只按代码字面切片会在「声明已删、谓词未改」或反之的那一刻取到空集合——那时脚本要么红在无关的
 * 下游判定上，要么以空表通过。并集让「取到 0 条」只剩一种成因（两个出处同时失效），并按运行错误退出。
 *
 * 已知局限：C-09d 复算的是本脚本内的规则镜像，不是 `resolveAgentRouting` 本体——
 * 只改实现不改规则镜像时本闸不会红，那一层由 `tests/renderer/agentRouting.test.ts` 兜。
 *
 * 退出码：0 通过；1 存在违规；2 运行错误（文件缺失/取数面为 0 条）。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const IDENTITY_SRC = join(ROOT, 'packages/harness-agent/src/identity.ts')
const PROTOCOL_SRC = join(ROOT, 'packages/harness-protocol/src/index.ts')
const ROUTING_SRC = join(ROOT, 'apps/desktop/src/renderer/src/workspace/agentRouting.ts')
const MANIFEST_SRC = join(ROOT, 'packages/harness-agent/src/presets/index.ts')
const FIXTURE_SRC = join(ROOT, 'packages/harness-agent/test/fixtures/agent-routing.json')
const AGENT_DOC_DIR = join(ROOT, 'packages/harness-agent/agents')
const PRESET_SRC_DIR = join(ROOT, 'packages/harness-agent/src/presets')
const DATA_SRC_DIR = join(PRESET_SRC_DIR, 'data')

/** 1127 重签后的夹具汇总指标（4 句：2 命中 + 2 回落；原帧 10 读数 12/0/0 随资产侧退场） */
const EXPECTED = { correct: 2, misroute: 0, misfall: 0 }
/** C-09c 的下限（每枚留守预设 ≥3 条可溯源独占词；7 枚 × 6 条 = 42 槽） */
const TRACEABLE_FLOOR_PER_PRESET = 3
/**
 * 1127（1119 B2）：资产 8 枚（原占 158 词位，含全部 14 条弱词）随记录退场；现盘只有 7 枚专项预设，
 * 每枚 3 object + 3 context = 6 条独占词，表内词位 42，弱词 0 ⇒ 一级槽 42。
 * 原下限 168 数学上不可能再满足，按现盘重定为 42（>0，可由 7×6 复算；判定强度下降已登记 E-14）。
 */
const TIER1_SLOT_FLOOR = 42
/**
 * 帧 10 签字的 **60 条品类补齐独占词**（原 8 个资产 id 各 4～18 条）。1127 随资产 8 枚退场，
 * 签字候选清零；常量保留为空表，让 C-09c 的逐条校验机制与 `!== 0` 断言仍可复算。
 */
const SIGNED_CANDIDATES = {}

const violations = []
/** C-09c 的例外登记（只命中别家语料 1 份的口语别名），打印但不判红 */
const advisories = []
const fail = (location, code, message) => violations.push(`${location} [${code}] ${message}`)
const shortName = (path) => path.slice(ROOT.length + 1).replace(/\\/g, '/')

function read(path) {
  if (!existsSync(path)) {
    console.error(`词表门禁运行错误：缺少 ${shortName(path)}`)
    process.exit(2)
  }
  return readFileSync(path, 'utf8')
}

/** 去注释但保留行位（注释里出现的引号、括号不得影响解析）。 */
function stripComments(source) {
  let out = ''
  let i = 0
  const n = source.length
  while (i < n) {
    const ch = source[i]
    const next = source[i + 1]
    if (ch === '/' && next === '/') {
      while (i < n && source[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && next === '*') {
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n'
        i += 1
      }
      i += 2
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch
      out += ch
      i += 1
      while (i < n) {
        if (source[i] === '\\') {
          out += source[i] + (source[i + 1] ?? '')
          i += 2
          continue
        }
        if (source[i] === '\n') out += '\n'
        out += source[i]
        if (source[i] === quote) {
          i += 1
          break
        }
        i += 1
      }
      continue
    }
    out += ch
    i += 1
  }
  return out
}

function parseStringArray(body) {
  return [...body.matchAll(/'([^']+)'|`([^`]+)`|"([^"]+)"/g)].map((m) => m[1] ?? m[2] ?? m[3])
}

function sliceBetween(code, anchor, until, file) {
  const start = code.indexOf(anchor)
  if (start < 0) {
    console.error(`词表门禁运行错误：${shortName(file)} 里找不到 ${anchor}`)
    process.exit(2)
  }
  const end = code.indexOf(until, start + anchor.length)
  if (end < 0) {
    console.error(`词表门禁运行错误：${shortName(file)} 里找不到 ${anchor} 的结束锚 ${until}`)
    process.exit(2)
  }
  return { text: code.slice(start, end), offset: start }
}

/** 取 `const NAME: T[] = [...]` 的数组体（从 `= [` 起，避开类型标注里的 `[]`） */
function arrayLiteral(code, declAnchor, file) {
  const decl = code.indexOf(declAnchor)
  if (decl < 0) {
    console.error(`词表门禁运行错误：${shortName(file)} 里找不到 ${declAnchor}`)
    process.exit(2)
  }
  const open = code.indexOf('=', decl) + 1
  const start = code.indexOf('[', open)
  const end = code.indexOf(']', start)
  if (start < 0 || end < 0) {
    console.error(`${declAnchor} 的数组体解析失败`)
    process.exit(2)
  }
  return code.slice(start, end + 1)
}

// ---------------------------------------------------------------- 身份记录解析

const identityRaw = read(IDENTITY_SRC)
const identityCode = stripComments(identityRaw)
const recordsSlice = sliceBetween(
  identityCode,
  'export const AGENT_IDENTITY_RECORDS = [',
  '] as const satisfies readonly AgentIdentityRecord[]',
  IDENTITY_SRC,
)
const recordStarts = [...recordsSlice.text.matchAll(/^\s{4}id: '(agent-[a-z-]+)',$/gm)]

/** 预设目录包的入口文件形制（与 `packages/harness-skill/src/skill-fs.ts :: scanSkillRoot` 同源：目录包看清单文件） */
const PACKAGE_ENTRY_NAMES = ['AGENT.md', 'SKILL.md']
/**
 * 仓内的预设目录包根。运行期三根由宿主按应用路径解析（见 `host/src/main/index.ts` 的装配处），
 * 本闸只读仓库面：`packages/harness-agent/agents/<short>/` 是预设的目录包镜像面。
 */
const PRESET_PACKAGE_ROOTS = [AGENT_DOC_DIR]

/** 目录包在册的 preset id -> 包目录（相对路径）；缺根计 0 枚，由并集的取数告警腿兜住 */
function discoverPackagePresets() {
  const found = new Map()
  for (const root of PRESET_PACKAGE_ROOTS) {
    if (!existsSync(root)) continue
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const manifest = PACKAGE_ENTRY_NAMES.find((name) => existsSync(join(root, entry.name, name)))
      if (manifest) found.set(`agent-${entry.name}`, `${shortName(join(root, entry.name))}/${manifest}`)
    }
  }
  return found
}

const codePresetIds = recordStarts.map((match) => match[1])
const packagePresets = discoverPackagePresets()
const fetchedPresetIds = [...new Set([...codePresetIds, ...packagePresets.keys()])]
if (fetchedPresetIds.length === 0) {
  console.error(
    `词表门禁运行错误：取数面为 0 条（代码记录 ${codePresetIds.length} 条 / 预设目录包 ${packagePresets.size} 枚）`
      + '—— 切片锚与目录包根同时失效，拒绝按空集合报绿',
  )
  process.exit(2)
}
/** 只在目录包在册、代码里已无记录：词表须随记录迁到包声明面（1117 I-27 重签），在此之前判违规而非取空 */
const packageOnlyIds = fetchedPresetIds.filter((id) => !codePresetIds.includes(id))
console.log(
  `词表门禁取数面：代码记录 ${codePresetIds.length} 条 ＋ 预设目录包 ${packagePresets.size} 枚 ⇒ 并集 ${fetchedPresetIds.length} 条`
    + `（只在目录包在册 ${packageOnlyIds.length} 条${packageOnlyIds.length ? `：${packageOnlyIds.join('/')}` : ''}）`,
)


/** presetId -> { object, context, sessionShape }（1117 I-02：family/banFamilies 两轴退场，解析位同删） */
const table = new Map()
for (const [index, match] of recordStarts.entries()) {
  const presetId = match[1]
  if (table.has(presetId)) fail(shortName(IDENTITY_SRC), 'C-09a', `记录 id 重复：${presetId}`)
  const blockStart = match.index
  const blockEnd = recordStarts[index + 1]?.index ?? recordsSlice.text.length
  const block = recordsSlice.text.slice(blockStart, blockEnd)
  const routing = block.match(
    /routingKeywords:\s*\{\s*object:\s*\[([^\]]*)\],\s*context:\s*\[([^\]]*)\],?\s*\}/,
  )
  const sessionShape = block.match(/sessionShape:\s*'([a-z-]+)'/)
  if (!routing) {
    fail(shortName(IDENTITY_SRC), 'C-09a', `${presetId} 缺 routingKeywords.object/context`)
    continue
  }
  if (!sessionShape) {
    fail(shortName(IDENTITY_SRC), 'C-09a', `${presetId} 缺 sessionShape`)
    continue
  }
  const object = parseStringArray(routing[1])
  const context = parseStringArray(routing[2])
  if (!object.length || !context.length) {
    fail(shortName(IDENTITY_SRC), 'C-09a', `${presetId} 的 routingKeywords 有空表`)
  }
  table.set(presetId, {
    object,
    context,
    sessionShape: sessionShape[1],
  })
}

for (const id of packageOnlyIds) {
  fail(
    shortName(IDENTITY_SRC),
    'C-09a',
    `${id} 只在预设目录包在册（${packagePresets.get(id)}）而无代码记录 ⇒ 词表无出处，须按 1117 I-27 重签取数口径`,
  )
}

// ---------------------------------------------------------------- 渲染层规则面

const routingRaw = read(ROUTING_SRC)
const routingCode = stripComments(routingRaw)
const routingRel = shortName(ROUTING_SRC)
const weakArray = arrayLiteral(
  routingCode,
  'export const AGENT_ROUTING_SHARED_WEAK_WORDS',
  ROUTING_SRC,
)
const weakWords = new Set(parseStringArray(weakArray).map((word) => word.toLowerCase()))

const forbiddenArray = arrayLiteral(
  routingCode,
  'export const AGENT_ROUTING_FORBIDDEN_WORDS',
  ROUTING_SRC,
)
const forbiddenWords = new Set(parseStringArray(forbiddenArray))

/** 表内出现（word -> 声明它的 preset 列表 + 首声明方） */
const declared = new Map()
let weakSlots = 0
for (const [presetId, entry] of table) {
  for (const kind of ['object', 'context']) {
    for (const raw of entry[kind]) {
      const word = raw.toLowerCase()
      if (weakWords.has(word)) weakSlots += 1
      const hit = declared.get(word) ?? { presets: [], raw, owner: presetId }
      hit.presets.push(presetId)
      declared.set(word, hit)
    }
  }
}
const slotTotal = [...declared.values()].reduce((sum, info) => sum + info.presets.length, 0)

// ---------------------------------------------------------------- 语料面

function walkFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walkFiles(full))
    else if (/\.(ts|tsx|md|json)$/.test(name)) out.push(full)
  }
  return out
}

/**
 * 1102：记录的 spec/身份块（剔除 `routingKeywords` 与其出处注释）是每条 preset 的自家语料。
 * 若不剔词表，任何词都会在自己的声明里自证，C-09c 就失去意义。
 * 字段词表常量（`CHARACTER_FIELDS` 等）从记录里搬到了 identity.ts 顶部，
 * 按本记录 spec 实际引用的常量名补回，保持与原 `presets/<short>.ts` 同等的语料面。
 */
function constDeclaration(name) {
  const pattern = new RegExp(`export const ${name}(?::[^=]+)? = \\[[\\s\\S]*?\\n\\]`)
  const match = identityCode.match(pattern)
  return match ? match[0] : ''
}

function recordCorpus(block) {
  const routingAt = block.indexOf('routingKeywords:')
  let head = routingAt >= 0 ? block.slice(0, routingAt) : block
  const commentAt = head.lastIndexOf('/**')
  if (commentAt >= 0) head = head.slice(0, commentAt)
  const referenced = [...head.matchAll(/(?:fields|infoFields):\s*([A-Z][A-Z0-9_]+)/g)].map((m) => m[1])
  return [head, ...referenced.map(constDeclaration)].filter(Boolean).join('\n')
}

const rawRecordStarts = [...identityRaw.matchAll(/^\s{4}id: '(agent-[a-z-]+)',$/gm)]
const recordCorpora = new Map()
for (const [index, match] of rawRecordStarts.entries()) {
  const start = match.index
  const end = rawRecordStarts[index + 1]?.index ?? identityRaw.length
  recordCorpora.set(match[1], recordCorpus(identityRaw.slice(start, end)))
}

/** presetId -> 合并语料（小写）；缺失即运行错误（C-09 的证据面必须齐备） */
const corpora = new Map()
for (const presetId of table.keys()) {
  const id = presetId.replace(/^agent-/, '')
  const pieces = []
  const doc = join(AGENT_DOC_DIR, id, 'AGENT.md')
  const preset = join(PRESET_SRC_DIR, `${id}.ts`)
  for (const path of [doc, preset]) {
    if (!existsSync(path)) {
      console.error(`词表门禁运行错误：${presetId} 的语料出处缺失 ${shortName(path)}`)
      process.exit(2)
    }
    pieces.push(read(path).toLowerCase())
  }
  const ownRecord = recordCorpora.get(presetId)
  if (!ownRecord) {
    console.error(`词表门禁运行错误：${presetId} 在 identity.ts 里找不到记录块`)
    process.exit(2)
  }
  pieces.push(ownRecord.toLowerCase())
  if (existsSync(join(DATA_SRC_DIR, id))) {
    for (const path of walkFiles(join(DATA_SRC_DIR, id))) pieces.push(read(path).toLowerCase())
  }
  corpora.set(presetId, pieces.join('\n'))
}
const ownersOf = (word) => [...corpora].filter(([, text]) => text.includes(word)).map(([id]) => id)

// ---------------------------------------------------------------- C-09a

const manifestText = read(MANIFEST_SRC)
if (!/AGENT_IDENTITY_RECORDS\.map\(/.test(manifestText)) {
  fail(shortName(MANIFEST_SRC), 'C-09a', '清单必须由 AGENT_IDENTITY_RECORDS 派生')
}
if (/pluginId:\s*'(agent-[a-z-]+)'/.test(manifestText)) {
  fail(shortName(MANIFEST_SRC), 'C-09a', '清单不得再手抄 pluginId 字面量（应从身份记录派生）')
}
const manifestIds = [...table.keys()]
if (!manifestIds.length) {
  fail(
    shortName(IDENTITY_SRC),
    'C-09a',
    `词表表体为空而取数面并集有 ${fetchedPresetIds.length} 条 —— 代码记录已退场而包声明面尚未接管（1117 I-27 重签取数口径）`,
  )
}
if (new Set(manifestIds).size !== manifestIds.length) {
  fail(shortName(IDENTITY_SRC), 'C-09a', '身份记录 id 不唯一')
}

// ---------------------------------------------------------------- C-09b

for (const [word, info] of declared) {
  const owners = ownersOf(word)
  const isWeak = weakWords.has(word)
  if (info.presets.length > 1 && !isWeak) {
    fail(
      shortName(IDENTITY_SRC),
      'C-09b',
      `「${info.raw}」被 ${info.presets.length} 个 preset 同时声明（${info.presets.join('/')}）却未登记进 AGENT_ROUTING_SHARED_WEAK_WORDS`,
    )
  }
  if (!isWeak && owners.length > 1) {
    fail(
      shortName(IDENTITY_SRC),
      'C-09b',
      `「${info.raw}」是跨职责词（命中 ${owners.length} 份语料：${owners.join('/')}），必须降二级并登记进 AGENT_ROUTING_SHARED_WEAK_WORDS`,
    )
  }
  if (!isWeak && owners.length === 1 && owners[0] !== info.owner) {
    advisories.push(`「${info.raw}」挂在 ${info.owner}，语料只在 ${owners[0]}`)
  }
}
for (const word of weakWords) {
  const owners = ownersOf(word)
  const info = declared.get(word)
  if (!info) {
    fail(shortName(ROUTING_SRC), 'C-09b', `二级词「${word}」在词表里已无声明（死词条）`)
    continue
  }
  if (owners.length < 2) {
    fail(shortName(IDENTITY_SRC), 'C-09b', `二级词「${word}」实测只命中 ${owners.length} 份语料，无跨职责证据，应升回一级独占`)
  }
}
for (const word of forbiddenWords) {
  const info = declared.get(word.toLowerCase())
  if (info) fail(shortName(IDENTITY_SRC), 'C-09b', `退役属性类词「${word}」回表（帧 10 c+ 已删）`)
}

// ---------------------------------------------------------------- C-09c

const traceableByPreset = new Map()
const ownCorpusByPreset = new Map()
for (const [presetId, entry] of table) {
  let traceable = 0
  let ownCorpus = 0
  for (const kind of ['object', 'context']) {
    for (const raw of entry[kind]) {
      const word = raw.toLowerCase()
      if (weakWords.has(word)) continue
      const owners = ownersOf(word)
      if (owners.includes(presetId)) ownCorpus += 1
      if (owners.length === 1 && owners[0] === presetId) traceable += 1
    }
  }
  traceableByPreset.set(presetId, traceable)
  ownCorpusByPreset.set(presetId, ownCorpus)
  if (traceable < TRACEABLE_FLOOR_PER_PRESET) {
    fail(
      shortName(IDENTITY_SRC),
      'C-09c',
      `${presetId} 只有 ${traceable} 条可溯源独占词（下限 ${TRACEABLE_FLOOR_PER_PRESET}）——补不出出处就删词，别留口语别名`,
    )
  }
}
const traceableTotal = [...traceableByPreset.values()].reduce((a, b) => a + b, 0)
const ownCorpusTotal = [...ownCorpusByPreset.values()].reduce((a, b) => a + b, 0)
let signedCandidates = 0
for (const [presetId, list] of Object.entries(SIGNED_CANDIDATES)) {
  for (const word of list.split(',')) {
    signedCandidates += 1
    const key = word.toLowerCase()
    const info = declared.get(key)
    if (!info || !info.presets.includes(presetId)) {
      fail(shortName(IDENTITY_SRC), 'C-09c', `帧 10 签字的补齐词「${word}」没挂在 ${presetId} 的表里（漏入库或被删）`)
      continue
    }
    if (weakWords.has(key)) {
      fail(shortName(IDENTITY_SRC), 'C-09c', `签字补齐词「${word}」被降进了二级，一级不再参与定胜`)
      continue
    }
    const owners = ownersOf(key)
    if (owners.length !== 1 || owners[0] !== presetId) {
      fail(shortName(IDENTITY_SRC), 'C-09c', `签字补齐词「${word}」出处不再成立：命中语料 ${owners.join('/') || '（无）'}`)
    }
  }
}
if (signedCandidates !== 0) {
  fail(shortName(IDENTITY_SRC), 'C-09c', `签字补齐清单本身读到 ${signedCandidates} 条，应为 0 条（资产 8 枚已退场）`)
}
if (slotTotal - weakSlots < TIER1_SLOT_FLOOR) {
  fail(
    shortName(IDENTITY_SRC),
    'C-09c',
    `一级词条槽 ${slotTotal - weakSlots} 条 < 复算下限 ${TIER1_SLOT_FLOOR} 条（表内非共享词被削减）`,
  )
}

// ---------------------------------------------------------------- C-09e（词面投影 + 协议/渲染层断言）

let fixture
try {
  fixture = JSON.parse(read(FIXTURE_SRC))
} catch (error) {
  console.error(`词表门禁运行错误：${shortName(FIXTURE_SRC)} 不是合法 JSON（${error instanceof Error ? error.message : error}）`)
  process.exit(2)
}
const recordProjection = Object.fromEntries(
  [...table].map(([presetId, entry]) => [presetId, { object: entry.object, context: entry.context }]),
)
if (JSON.stringify(fixture.projection) !== JSON.stringify(recordProjection)) {
  const fixtureIds = fixture.projection ? Object.keys(fixture.projection) : []
  const missing = manifestIds.filter((id) => !fixtureIds.includes(id))
  const extra = fixtureIds.filter((id) => !manifestIds.includes(id))
  fail(
    shortName(FIXTURE_SRC),
    'C-09e',
    `投影快照与身份记录不相等：缺 ${missing.join('/') || '-'}，多 ${extra.join('/') || '-'}，或词面/顺序漂移`,
  )
}
const protocolSource = read(PROTOCOL_SRC)
for (const field of [
  'sessionShape?: AgentPresetSessionShape',
  'routingKeywords?: AgentPresetRoutingKeywords',
]) {
  if (!protocolSource.includes(field)) {
    fail(shortName(PROTOCOL_SRC), 'C-09e', `AgentPresetDescriptor 缺投影字段：${field}`)
  }
}
if (!/routingKeywords:\s*record\.routingKeywords/.test(identityRaw)) {
  fail(shortName(IDENTITY_SRC), 'C-09e', '描述符装配未直取记录的 routingKeywords')
}
if (/export const AGENT_ROUTING_KEYWORDS/.test(routingCode)) {
  fail(routingRel, 'C-09e', '渲染层仍持有本地 AGENT_ROUTING_KEYWORDS（词面唯一来源应是描述符投影）')
}
if (!/descriptor\.routingKeywords/.test(routingCode)) {
  fail(routingRel, 'C-09e', '渲染层投影构造未从 descriptor.routingKeywords 取词面')
}

// ---------------------------------------------------------------- C-09d

const WEIGHTS = { object: 2, context: 1 }
/** 规则镜像：按 c+ 拆两级、R-b 最长优先扣词、R-c 唯一胜者 */
const GROUPS = { 1: [], 2: [] }
for (const [presetId, entry] of table) {
  for (const kind of ['object', 'context']) {
    for (const raw of entry[kind]) {
      const word = raw.toLowerCase()
      const tier = weakWords.has(word) ? 2 : 1
      const groups = GROUPS[tier]
      const existing = groups.find((g) => g.word === word && g.weight === WEIGHTS[kind])
      if (existing) {
        if (!existing.presetIds.includes(presetId)) existing.presetIds.push(presetId)
      } else {
        groups.push({ word, weight: WEIGHTS[kind], presetIds: [presetId] })
      }
    }
  }
}
for (const tier of [1, 2]) GROUPS[tier].sort((a, b) => b.word.length - a.word.length)

function resolveMirror(text) {
  const rest = String(text ?? '').trim().toLowerCase()
  if (!rest) return { state: 'miss', presetId: null, tier: 0, score: 0 }
  for (const tier of [1, 2]) {
    const scores = new Map()
    let buffer = rest
    for (const group of GROUPS[tier]) {
      const hits = buffer.split(group.word).length - 1
      if (hits <= 0) continue
      for (const presetId of group.presetIds) scores.set(presetId, (scores.get(presetId) ?? 0) + group.weight * hits)
      buffer = buffer.split(group.word).join('')
    }
    if (scores.size === 0) continue
    const max = Math.max(...scores.values())
    const winners = [...scores].filter(([, score]) => score === max).map(([id]) => id)
    if (winners.length === 1) return { state: 'hit', presetId: winners[0], tier, score: max }
    return { state: 'ambiguous', presetId: null, tier, score: max }
  }
  return { state: 'miss', presetId: null, tier: 0, score: 0 }
}

const fixtures = Array.isArray(fixture.fixtures) ? fixture.fixtures : []
if (fixtures.length !== 4) {
  fail(shortName(FIXTURE_SRC), 'C-09d', `夹具解析到 ${fixtures.length} 句，应为 4 句（1127 重签：2 命中 + 2 回落）`)
}
let correct = 0
let misroute = 0
let misfall = 0
let tier1 = 0
let tier2 = 0
for (const item of fixtures) {
  if (!item || typeof item.text !== 'string' || !item.expect) {
    fail(shortName(FIXTURE_SRC), 'C-09d', `夹具 ${item?.id ?? '?'} 缺 text/expect`)
    continue
  }
  const result = resolveMirror(item.text)
  const shouldHit = item.want && item.want !== 'miss' && item.want !== 'tie'
  if (result.state === 'hit') {
    if (result.tier === 1) tier1 += 1
    else tier2 += 1
  }
  if (shouldHit && result.state === 'miss') {
    misfall += 1
    fail(shortName(FIXTURE_SRC), 'C-09d', `${item.id}「${item.text}」误回落：期望 ${item.want}，词表复算两级皆零`)
  }
  if (shouldHit && result.state === 'hit' && result.presetId === item.want) correct += 1
  if (shouldHit && result.state === 'hit' && result.presetId !== item.want) {
    misroute += 1
    fail(shortName(FIXTURE_SRC), 'C-09d', `${item.id}「${item.text}」误派：期望 ${item.want}，词表复算得 ${result.presetId}（${result.score} 分）`)
  }
  if (
    result.state !== item.expect.state
    || result.presetId !== item.expect.presetId
    || result.tier !== item.expect.tier
    || result.score !== item.expect.score
  ) {
    fail(
      shortName(FIXTURE_SRC),
      'C-09d',
      `${item.id}「${item.text}」与夹具登记不符：复算 ${result.state}/${result.presetId}/tier${result.tier}/${result.score} 分，`
      + `夹具写 ${item.expect.state}/${item.expect.presetId}/tier${item.expect.tier}/${item.expect.score} 分`,
    )
  }
}
if (misroute !== EXPECTED.misroute) fail(shortName(IDENTITY_SRC), 'C-09d', `误派 ${misroute} ≠ ${EXPECTED.misroute}`)
if (misfall !== EXPECTED.misfall) fail(shortName(IDENTITY_SRC), 'C-09d', `误回落 ${misfall} ≠ ${EXPECTED.misfall}（有句子两级皆零，检查是否把独占词误降成二级或删漏）`)
if (correct !== EXPECTED.correct) fail(shortName(IDENTITY_SRC), 'C-09d', `正确命中 ${correct} ≠ ${EXPECTED.correct}（一级 ${tier1} / 二级 ${tier2}）`)

const positive = fixture.positive && typeof fixture.positive === 'object' ? fixture.positive : {}
if (JSON.stringify(Object.keys(positive)) !== JSON.stringify(manifestIds)) {
  fail(shortName(FIXTURE_SRC), 'C-09d', '正例句键序与身份记录顺序不一致（每个 preset 各需一句）')
}
for (const [presetId, text] of Object.entries(positive)) {
  const result = resolveMirror(text)
  if (result.state !== 'hit' || result.presetId !== presetId || result.tier !== 1) {
    fail(
      shortName(FIXTURE_SRC),
      'C-09d',
      `${presetId} 的正例句「${text}」未唯一一级命中：复算 ${result.state}/${result.presetId}/tier${result.tier}`,
    )
  }
}

// ---------------------------------------------------------------- 输出

if (violations.length > 0) {
  console.error(`智能体词表门禁失败（${violations.length} 项）：`)
  for (const item of violations) console.error(`  - ${item}`)
  console.error('\n判据出处：docs/DESIGN-LONG-TASK-SPEC.md §2／§11、docs/DESIGN-PRESET-SPEC.md §18 与 1117 需求清单（C-09a–e；词表规则以本脚本现文为准）。')
  process.exit(1)
}

console.log(
  `智能体词表门禁通过：C-09a 身份记录 ${table.size} 条 / 预设目录包 ${packagePresets.size} 枚 ⇒ 清单派生；`
    + `C-09b 词条槽 ${slotTotal}（一级 ${slotTotal - weakSlots} + 二级 ${weakSlots}，弱词登记 ${weakWords.size} 条），黑名单 ${forbiddenWords.size} 条未回表；`
    + `C-09c 签字补齐 ${signedCandidates}/0 条（资产 8 枚退场）；一级词条槽 ${slotTotal - weakSlots}（下限 ${TIER1_SLOT_FLOOR}）；`
    + `严格可溯源独占 ${traceableTotal} 条 / 自家语料命中 ${ownCorpusTotal} 条（${[...traceableByPreset].map(([id, n]) => `${id.replace(/^agent-/, '')} ${n}`).join(' / ')}）；`
    + `C-09d ${fixtures.length} 句夹具正确命中 ${correct}（一级 ${tier1} / 二级 ${tier2}）、误派 ${misroute}、误回落 ${misfall}；${Object.keys(positive).length} 条正例唯一一级命中；`
    + 'C-09e 投影快照 == 身份记录（逐词/逐序），协议两枚投影字段在位、渲染层无本地词表。',
)
if (advisories.length > 0) {
  console.log(`  待观察（不计违规）：${advisories.length} 条词只命中别家语料 1 份 —— ${advisories.join('；')}`)
}
