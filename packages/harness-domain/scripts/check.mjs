#!/usr/bin/env node
/**
 * 1087 I-07/I-08：分辨率词表文档的包内检查入口。
 * 校验 RESOLUTION.md 的结构化字段与代码词表一致，并对尺寸表做独立复算
 * （checker 内部按「短边定级 + 长边 8 对齐」重算，不调用 resolutionFor）。
 * 状态固定为 experimental：词表已定义、生成链路未接线，接线另立需求。
 *
 * 1138（W2.4）：硬约束登记表机检——每条必须具备归属层、强制点（文件 + 可检索符号）与
 * 可复算判据（测试文件 + 可检索用例名），`removableBySkill` 恒为 false；孤儿/挂空即红。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkResolutionDoc } from '../../../scripts/lib/ai-doc-checks.mjs'
// 1092 I-08：resolution.ts 随工作流整目录迁入 harness-workflow；本文件是文档门禁（非包运行时代码），
// 用相对源码导入避免给 domain 增加反向 package 依赖（domain → workflow 非法）。
import { RESOLUTION_RATIOS, RESOLUTION_TIERS } from '../../harness-workflow/src/resolution.ts'
import {
  HARD_CONSTRAINTS,
  HARD_CONSTRAINT_OWNER_LAYERS,
} from '../src/hard-constraints.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
let exitCode = checkResolutionDoc({ root, tiers: RESOLUTION_TIERS, ratios: RESOLUTION_RATIOS })

// ---------- 1138：硬约束登记表复算（无孤儿、强制点可检索、判据可检索） ----------
const problems = []
if (!Array.isArray(HARD_CONSTRAINTS) || HARD_CONSTRAINTS.length === 0) {
  problems.push('硬约束登记表为空')
}
const seenIds = new Set()
const idPattern = /^HC-\d{2}$/
for (const entry of HARD_CONSTRAINTS) {
  if (!entry || typeof entry !== 'object') {
    problems.push('硬约束条目不是对象')
    continue
  }
  const id = typeof entry.id === 'string' ? entry.id : '(无 id)'
  if (!idPattern.test(id)) problems.push(`${id}：id 必须形如 HC-01`)
  if (seenIds.has(id)) problems.push(`${id}：id 重复`)
  seenIds.add(id)
  if (typeof entry.statement !== 'string' || !entry.statement.trim()) {
    problems.push(`${id}：缺少 statement`)
  }
  if (!(HARD_CONSTRAINT_OWNER_LAYERS).includes(entry.ownerLayer)) {
    problems.push(`${id}：ownerLayer=${String(entry.ownerLayer)} 不在闭集 ${HARD_CONSTRAINT_OWNER_LAYERS.join('/')}`)
  }
  if (entry.removableBySkill !== false) {
    problems.push(`${id}：removableBySkill 必须为 false（Skill 不可移除硬约束）`)
  }
  const enforcement = entry.enforcement
  if (!enforcement || typeof enforcement.file !== 'string' || typeof enforcement.symbol !== 'string' || !enforcement.symbol.trim()) {
    problems.push(`${id}：缺少 enforcement.file / symbol`)
  } else {
    const file = join(root, enforcement.file)
    if (!existsSync(file)) {
      problems.push(`${id}：强制点文件不存在 ${enforcement.file}`)
    } else if (!readFileSync(file, 'utf8').includes(enforcement.symbol)) {
      problems.push(`${id}：强制点文件 ${enforcement.file} 检索不到符号 ${enforcement.symbol}`)
    }
  }
  const criterion = entry.criterion
  if (!criterion || typeof criterion.file !== 'string' || typeof criterion.testName !== 'string' || !criterion.testName.trim()) {
    problems.push(`${id}：缺少 criterion.file / testName`)
  } else {
    const testFile = join(root, criterion.file)
    if (!existsSync(testFile)) {
      problems.push(`${id}：判据测试文件不存在 ${criterion.file}`)
    } else {
      const text = readFileSync(testFile, 'utf8')
      if (!text.includes(criterion.testName)) {
        problems.push(`${id}：判据测试文件 ${criterion.file} 检索不到用例名 ${criterion.testName}`)
      }
    }
  }
}

if (problems.length) {
  console.error(`硬约束登记检查失败（${problems.length} 项）：`)
  for (const problem of problems) console.error('  - ' + problem)
  exitCode = 1
} else {
  console.log(`硬约束登记通过：${HARD_CONSTRAINTS.length} 条（每条归属层/强制点/判据齐全，removableBySkill 全为 false）`)
  for (const entry of HARD_CONSTRAINTS) {
    console.log(
      `  ${entry.id} owner=${entry.ownerLayer} enforcement=${entry.enforcement.file}#${entry.enforcement.symbol}`
      + ` criterion=${entry.criterion.file}::${entry.criterion.testName}`,
    )
  }
}
process.exitCode = exitCode
