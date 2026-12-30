#!/usr/bin/env node
/**
 * MCP 契约快照（1068 I-01/I-02；1087 I-03 扩展返回体形状）。
 *
 * 直接从源码提取两类冻结面，生成可 diff 的 JSON 快照：
 * 1. `tools/list`：`packages/harness-runtime/src/mcp.ts` 的 `toolDefinitions()` 四工具定义；
 * 2. `skills.list` 返回体字段集：`packages/harness-protocol/src/index.ts` 的
 *    `HARNESS_SKILL_DESCRIPTOR_FIELDS`（与 `HarnessSkillDescriptor` 由类型级断言绑定）。
 *
 * 它证明的是「源码中的契约形状没变」，不是运行时行为；运行时行为仍需真实调用样本与单测。
 * 四工具段保留独立 `toolsSha256`，便于沿用 1068 基线的 sha 复算。
 *
 * 用法：
 *   node scripts/contract-snapshot.mjs --write   写入基线
 *   node scripts/contract-snapshot.mjs --check   与基线比较，不一致时退出 1
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'

const ROOT = process.cwd()
const SOURCE = join(ROOT, 'packages/harness-runtime/src/mcp.ts')
const PROTOCOL_INDEX = join(ROOT, 'packages/harness-protocol/src/index.ts')
const SNAPSHOT = join(ROOT, 'gates/mcp-tools.snapshot.json')

function fail(message) {
  console.error(message)
  process.exit(2)
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex')
}

if (!existsSync(SOURCE)) fail(`未找到源文件：${SOURCE}`)
if (!existsSync(PROTOCOL_INDEX)) fail(`未找到源文件：${PROTOCOL_INDEX}`)

/**
 * 从 `start`（指向开引号/开括号）起找匹配的闭括号，跳过字符串与注释。
 * TS 7 移除了旧编译器 API（`ts.createSourceFile` 等），契约快照改用纯文本括号扫描提取源形状。
 */
function findMatching(source, start, openChar, closeChar) {
  let depth = 0
  let quote = null
  for (let i = start; i < source.length; i += 1) {
    const char = source[i]
    if (quote) {
      if (char === '\\') {
        i += 1
        continue
      }
      if (char === quote) quote = null
      continue
    }
    if (char === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i)
      i = end === -1 ? source.length : end
      continue
    }
    if (char === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end === -1 ? source.length : end + 1
      continue
    }
    if (char === '\'' || char === '"' || char === '`') {
      quote = char
      continue
    }
    if (char === openChar) depth += 1
    else if (char === closeChar) {
      depth -= 1
      if (depth === 0) return i
    }
  }
  fail(`源码括号未闭合：${start}`)
}

/** 从 TS 源码中取 `export const NAME = [ ... ]` 的字面量字符串数组（不执行产品代码）。 */
function extractStringArray(file, name) {
  const sourceText = readFileSync(file, 'utf8')
  const declaration = new RegExp(`(?:export\\s+)?const\\s+${name}\\s*=\\s*\\[`).exec(sourceText)
  if (!declaration) fail(`未找到 ${name} 的字符串数组定义：${file}`)
  const open = declaration.index + declaration[0].length - 1
  const close = findMatching(sourceText, open, '[', ']')
  const body = sourceText.slice(open + 1, close)
  const elements = body.split(',').map((part) => part.trim()).filter(Boolean)
  if (elements.length === 0) fail(`${name} 的字符串数组为空：${file}`)
  const values = elements.map((element) => {
    const match = /^(['"])([\s\S]*)\1$/.exec(element)
    if (!match) fail(`${name} 含非字符串字面量元素`)
    return match[2]
  })
  return values
}

const sourceText = readFileSync(SOURCE, 'utf8')
const fnMatch = /function\s+toolDefinitions\s*\(/.exec(sourceText)
if (!fnMatch) fail('未找到 toolDefinitions() 函数')
const returnMatch = /return\s*\[/.exec(sourceText.slice(fnMatch.index))
if (!returnMatch) fail('未找到 toolDefinitions() 的返回数组')
const arrayOpen = fnMatch.index + returnMatch.index + returnMatch[0].length - 1
const arrayClose = findMatching(sourceText, arrayOpen, '[', ']')
const inner = `return ${sourceText.slice(arrayOpen, arrayClose + 1)}`

let tools
try {
  tools = new Function(inner)()
} catch (error) {
  fail(`无法求值 toolDefinitions()：${error instanceof Error ? error.message : String(error)}`)
}

if (!Array.isArray(tools)) fail('toolDefinitions() 未返回数组')

const toolSnapshot = {
  source: 'packages/harness-runtime/src/mcp.ts',
  toolCount: tools.length,
  tools: tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
  })),
}
// 与 1068 基线同一序列化方式，保证原四工具 sha 可继续复算
const toolsSha256 = sha256(`${JSON.stringify(toolSnapshot, null, 2)}\n`)

const skillDescriptorFields = extractStringArray(PROTOCOL_INDEX, 'HARNESS_SKILL_DESCRIPTOR_FIELDS')
const skillsListSnapshot = {
  source: 'packages/harness-protocol/src/index.ts',
  interface: 'HarnessSkillDescriptor',
  fields: skillDescriptorFields,
  sha256: sha256(`${JSON.stringify(skillDescriptorFields)}\n`),
}

const snapshot = {
  source: toolSnapshot.source,
  toolCount: toolSnapshot.toolCount,
  tools: toolSnapshot.tools,
  toolsSha256,
  skillsList: skillsListSnapshot,
}

const digest = sha256(`${JSON.stringify(snapshot, null, 2)}\n`)
const payload = `${JSON.stringify({ ...snapshot, sha256: digest }, null, 2)}\n`

// 默认比对（B13）：覆写基线必须显式 --write，避免门禁误触发改基线。
const mode = process.argv.includes('--write') ? 'write' : 'check'

if (mode === 'check') {
  if (!existsSync(SNAPSHOT)) fail(`基线不存在：${SNAPSHOT}`)
  const current = readFileSync(SNAPSHOT, 'utf8')
  if (current !== payload) {
    console.error('MCP 契约快照不一致：工具定义或 skills.list 描述符字段集发生变化。')
    console.error(`基线：${SNAPSHOT}`)
    process.exit(1)
  }
  console.log(
    `MCP 契约快照一致（${snapshot.toolCount} 个工具，tools sha256 ${toolsSha256.slice(0, 12)}…；`
    + `skills.list 字段 ${skillDescriptorFields.length} 个，sha256 ${skillsListSnapshot.sha256.slice(0, 12)}…）。`,
  )
} else {
  mkdirSync(dirname(SNAPSHOT), { recursive: true })
  writeFileSync(SNAPSHOT, payload, 'utf8')
  console.log(
    `已写入 ${SNAPSHOT}（${snapshot.toolCount} 个工具，tools sha256 ${toolsSha256.slice(0, 12)}…；`
    + `skills.list 字段 ${skillDescriptorFields.length} 个）。`,
  )
}
