#!/usr/bin/env node
/**
 * 1138（W2.4 AC-07）：硬约束用例集复算，脚本化「移除全部 Skill 目录后仍全绿」。
 *
 * 步骤：把 `packages/harness-skill/skills` 临时改名为备份目录（`try/finally` 无条件还原）→
 * 运行 domain / skill / agent 的 node:test 硬约束用例与宿主 vitest 硬约束用例 → 汇报退出码。
 * Skill 只能声明软约束；硬约束的强制点在代码/管道，不依赖任何 Skill 目录（也不读取它们）。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, renameSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SKILLS_DIR = join(ROOT, 'packages/harness-skill/skills')
const BACKUP_DIR = join(ROOT, 'packages/harness-skill/.skills-hard-constraint-bak')
const VITEST = join(ROOT, 'node_modules/vitest/vitest.mjs')

const steps = [
  ['domain 硬约束用例', process.execPath, ['--test', 'packages/harness-domain/test/hard-constraints.test.ts']],
  ['skill 版本/越权用例', process.execPath, ['--test', 'packages/harness-skill/test/skill-compat.test.ts']],
  ['agent 硬约束用例', process.execPath, ['--test', 'packages/harness-agent/test/hard-constraints.test.ts']],
  ['宿主管道/边界用例', process.execPath, [VITEST, 'run', '--config', 'apps/desktop/vitest.config.ts', 'host/tests/main/hard-constraints.test.ts']],
]

let renamed = false
try {
  if (existsSync(SKILLS_DIR)) {
    rmSync(BACKUP_DIR, { recursive: true, force: true })
    renameSync(SKILLS_DIR, BACKUP_DIR)
    renamed = true
    console.log('[check-hard-constraints] 已临时移除全部 Skill 目录（packages/harness-skill/skills）')
  } else {
    console.log('[check-hard-constraints] Skill 目录不在场，直接运行')
  }
  let failed = 0
  for (const [label, command, args] of steps) {
    console.log(`\n[check-hard-constraints] ${label}: ${command} ${args.join(' ')}`)
    const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' })
    if (result.status !== 0) {
      failed += 1
      console.error(`[check-hard-constraints] 失败：${label}（退出码 ${result.status}）`)
    }
  }
  if (failed > 0) {
    process.exitCode = 1
  } else {
    console.log('\n[check-hard-constraints] PASS：移除全部 Skill 目录后硬约束用例集全绿。')
  }
} finally {
  if (renamed && existsSync(BACKUP_DIR) && !existsSync(SKILLS_DIR)) {
    renameSync(BACKUP_DIR, SKILLS_DIR)
  }
}
