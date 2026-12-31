#!/usr/bin/env node
/**
 * 1093 I-03：内置技能包的包内检查入口。
 * 1127（1119 B2-T5／1117 I-06）：`skills/` 根同时承载 3 枚内置图像技能与 8 枚角色技能。
 * 内置图像技能仍须与 `BUILTIN_SKILL_SPECS` 互为全集；角色技能（`kind: skill`、无 `tool` 键）
 * 由原 8 枚资产智能体塌缩而来，只做正文/字段对账，不走图像技能的六节与 tool 判据。
 *
 * 判据（与门禁同批；根脚本只聚合，不 import 本包）：
 * 1. 内置声明 `BUILTIN_SKILL_SPECS`（3）与磁盘扫描（11 = 3 内置 + 8 角色）的并集 = 技能列表；
 * 2. 两侧各自无重复 id；扫描集 ⊇ 内置、⊆ 内置 ∪ 角色；
 * 3. 每个 `SKILL.md` 的 frontmatter 键落在 `SKILL_FRONTMATTER_KEYS` 闭集内；
 * 4. `archive` 的 `agentCallable` 归属收口：只能是 false，且 `image.archive` 只属于它；
 * 5. 角色技能：id 与目录名同名、`kind: skill`、**不得声明 `tool`**、正文「字段清单」与
 *    `packages/harness-agent/src/identity.ts` 的对应 `*_FIELDS` 常量**同键同数**（AC-09 对账锁）。
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkSkillDocs } from '../../../scripts/lib/ai-doc-checks.mjs'
import {
  BUILTIN_SKILL_SPECS,
  SKILL_FRONTMATTER_KEYS,
  findSkillOverreachClaims,
  readSkillBody,
  scanSkillRoot,
} from '../src/index.ts'
import { IMAGE_TOOL_IDS } from '@soforge/harness-tool'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const skillsDirRel = 'packages/harness-skill/skills'
const problems = []

/** 8 枚角色技能：id＝目录名＝原资产 short id；各自对账的字段常量。 */
const ROLE_SKILLS = {
  character: 'CHARACTER_FIELDS',
  scene: 'SCENE_FIELDS',
  monster: 'MONSTER_FIELDS',
  weapon: 'WEAPON_FIELDS',
  vehicle: 'VEHICLE_FIELDS',
  ecommerce: 'ECOMMERCE_INFO_FIELDS',
  food: 'FOOD_INFO_FIELDS',
  furniture: 'FURNITURE_INFO_FIELDS',
}
const roleIds = Object.keys(ROLE_SKILLS)

const specIds = new Set()
for (const spec of BUILTIN_SKILL_SPECS) {
  if (specIds.has(spec.skillId)) problems.push(`内置声明重复 id：${spec.skillId}`)
  specIds.add(spec.skillId)
}

const scanned = scanSkillRoot('project', join(root, skillsDirRel))
const scannedIds = new Set()
let overreachHits = 0
for (const record of scanned) {
  if (scannedIds.has(record.id)) problems.push(`扫描结果重复 id：${record.id}`)
  scannedIds.add(record.id)
  if (record.error) {
    problems.push(`${record.entryPath}：${record.error}`)
    continue
  }
  // 1138（W2.4）：Skill 只能声明软约束——正文越权声明（调起另一 Agent/绕过审批等）机检即红。
  const claims = findSkillOverreachClaims(readSkillBody(record))
  overreachHits += claims.length
  for (const claim of claims) {
    problems.push(`技能 ${record.id} 正文含越权声明（${claim.id}）：${claim.excerpt}`)
  }
}

for (const id of specIds) {
  if (!scannedIds.has(id)) problems.push(`内置技能 ${id} 缺少磁盘 SKILL.md`)
}
for (const id of scannedIds) {
  if (!specIds.has(id) && !roleIds.includes(id)) problems.push(`磁盘技能 ${id} 未登记到内置词表或角色技能清单`)
}
for (const id of roleIds) {
  if (!scannedIds.has(id)) problems.push(`角色技能 ${id} 缺少磁盘 SKILL.md`)
}

const union = new Set([...specIds, ...scannedIds])
if (union.size !== specIds.size + roleIds.length || union.size !== scannedIds.size) {
  problems.push(`扫描 ∪ 内置未收敛：内置 ${specIds.size}、角色 ${roleIds.length}、扫描 ${scannedIds.size}、并集 ${union.size}`)
}

const archive = BUILTIN_SKILL_SPECS.find((spec) => spec.skillId === 'archive')
if (!archive) problems.push('内置声明缺少 archive')
else if (archive.agentCallable !== false) {
  problems.push('archive 只属于工作台直连链路，agentCallable 必须为 false')
}
const archiveOwners = BUILTIN_SKILL_SPECS
  .filter((spec) => spec.toolId === IMAGE_TOOL_IDS.archive)
  .map((spec) => spec.skillId)
if (archiveOwners.join(',') !== 'archive') {
  problems.push(`image.archive 只允许绑定 archive，当前绑定：${archiveOwners.join(', ') || '无'}`)
}

// ---------- 角色技能：无 tool + 字段清单对账（AC-08／AC-09） ----------
const identitySrc = readFileSync(join(root, 'packages', 'harness-agent', 'src', 'identity.ts'), 'utf8')
const fieldKeysOf = (constName) => {
  const match = identitySrc.match(new RegExp(`export const ${constName}: readonly FieldSpec\\[\\] = \\[([\\s\\S]*?)\\n\\]`))
  if (!match) return undefined
  return [...match[1].matchAll(/^\s*\[\s*'([^']+)',/gm)].map((item) => item[1])
}
for (const [id, constName] of Object.entries(ROLE_SKILLS)) {
  const record = scanned.find((item) => item.id === id)
  if (!record) continue
  const fm = record.frontmatter
  if (fm.kind !== 'skill') problems.push(`角色技能 ${id}：kind 必须是 skill`)
  if (fm.tool !== undefined) problems.push(`角色技能 ${id}：不得声明 tool（无工具绑定，也不得冒充出图能力）`)
  if (fm.id !== id) problems.push(`角色技能 ${id}：frontmatter id 与目录名不一致（${String(fm.id)}）`)
  if (!fm.name || !fm.description) problems.push(`角色技能 ${id}：缺 name／description`)
  const expected = fieldKeysOf(constName)
  if (!expected || expected.length === 0) {
    problems.push(`角色技能 ${id}：identity.ts 取不到字段常量 ${constName}`)
    continue
  }
  const section = /^## 2\. 字段清单[^\n]*\n([\s\S]*?)(?=\n## )/m.exec(readSkillBody(record))
  if (!section) {
    problems.push(`角色技能 ${id}：缺「## 2. 字段清单」节`)
    continue
  }
  const actual = [...section[1].matchAll(/^- `([^`]+)`/gm)].map((item) => item[1])
  if (actual.length !== expected.length) {
    problems.push(`角色技能 ${id}：字段清单 ${actual.length} 条 ≠ ${constName} ${expected.length} 条`)
  }
  if (actual.join('\u0000') !== expected.join('\u0000')) {
    problems.push(`角色技能 ${id}：字段清单键集/顺序与 ${constName} 不一致（${actual.join('/')} ≠ ${expected.join('/')}）`)
  }
}

if (problems.length) {
  console.error(`内置技能检查失败（${problems.length} 项）：`)
  for (const problem of problems) console.error('  - ' + problem)
  process.exit(1)
}

console.log(
  `内置技能扫描通过：扫描 ${scannedIds.size} = 内置 ${specIds.size} ∪ 角色 ${roleIds.length}（${[...union].join('/')}），无重复 id；archive agentCallable=false；角色技能 8 枚无 tool、字段清单对账通过；越权声明扫描 ${scanned.length} 枚 ${overreachHits} 命中。`,
)
process.exitCode = checkSkillDocs({
  root,
  skillsDir: skillsDirRel,
  specs: BUILTIN_SKILL_SPECS,
  toolIds: Object.values(IMAGE_TOOL_IDS),
  frontmatterKeys: SKILL_FRONTMATTER_KEYS,
  skipDirs: roleIds,
})
