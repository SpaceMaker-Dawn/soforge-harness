import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  PRESET_FRONTMATTER_KEYS,
  PresetFsError,
  PresetPackageProvider,
  parsePresetMarkdown,
  scanPresetRoot,
  type PresetPackageAuditEntry,
} from '../src/preset-fs.ts'
import type { AgentPreset } from '../src/preset.ts'

/**
 * 预设目录包装载器（`preset-fs.ts`）取证（LT-13 四臂）：
 * - 声明面：frontmatter 闭集、重复/未知键整包无效、longTask 块/流式读取并校验；
 * - 文件面：三根扫描、目录/扁平包、内容哈希、可执行面、符号链接拒绝；
 * - 状态面：缺省仅内置启用、根/包启停、可执行信任确认与撤销、状态落盘与损坏回落；
 * - 呈现面：`unavailableReason`、启动对账日志、根不得取 `process.cwd()`。
 */

const tempRoots: string[] = []
function tempDir(prefix = 'sf-preset-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempRoots.push(dir)
  return dir
}
test.after(() => {
  for (const dir of tempRoots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const VALID_FM = `kind: agent
id: agent-custom
name: 自定义智能体
description: 测试专项预设
version: 1.2.0
sessionShape: plan
payloadRequired: true
carrier: dedicated
skills: [t2i, edit]
tools: [write_article, image.t2i]
longTask:
  maxTurns: 12
  unitChars: 900
  readScope: [outputs/articles]
  progressMode: unit`

function writePackage(root: string, dirName: string, frontmatter: string, extraFiles: Record<string, string> = {}): string {
  const dir = join(root, dirName)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'AGENT.md'), `---\n${frontmatter}\n---\n\n# ${dirName}\n`, 'utf8')
  for (const [name, content] of Object.entries(extraFiles)) writeFileSync(join(dir, name), content, 'utf8')
  return dir
}

function builtinPreset(): AgentPreset {
  return {
    descriptor: {
      presetId: 'agent-builtin',
      name: '内置预设',
      version: '1.0.0',
      capabilities: ['llm.complete'],
      available: true,
      description: '编译期内置',
    },
    steps: [],
  }
}

function providerOf(options: {
  roots: { project: string; custom: string; user: string }
  statePath?: string
  audit?: (entry: PresetPackageAuditEntry) => void
  builtins?: readonly AgentPreset[]
  now?: () => Date
}): PresetPackageProvider {
  return new PresetPackageProvider({
    roots: options.roots,
    ...(options.statePath ? { statePath: options.statePath } : {}),
    ...(options.audit ? { audit: options.audit } : {}),
    ...(options.builtins ? { builtinPresets: options.builtins } : {}),
    ...(options.now ? { now: options.now } : {}),
  })
}

test('frontmatter 闭集与 longTask 读取：块/流式写法生效；未知键/重复键/非法 longTask 整包拒', () => {
  assert.ok(PRESET_FRONTMATTER_KEYS.includes('longTask'))
  const parsed = parsePresetMarkdown(`---\n${VALID_FM}\n---\n\n正文`)
  assert.deepEqual(parsed.frontmatter.longTask, {
    maxTurns: 12,
    unitChars: 900,
    readScope: ['outputs/articles'],
    progressMode: 'unit',
  })
  assert.equal(parsed.frontmatter.id, 'agent-custom')
  assert.equal(parsed.frontmatter.sessionShape, 'plan')
  assert.equal(parsed.frontmatter.payloadRequired, true)
  assert.deepEqual(parsed.frontmatter.skills, ['t2i', 'edit'])
  assert.deepEqual(parsed.frontmatter.tools, ['write_article', 'image.t2i'])
  assert.equal(parsed.body, '正文')

  const flow = parsePresetMarkdown(
    '---\nkind: agent\nid: agent-flow\nname: 流式\ndescription: 单行 JSON\nlongTask: {"maxTurns": 6, "readScope": ["outputs/articles"]}\n---\n',
  )
  assert.deepEqual(flow.frontmatter.longTask, { maxTurns: 6, readScope: ['outputs/articles'] })

  assert.throws(() => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\nextra: 1\n---\n'), /未知 frontmatter 键 extra/)
  assert.throws(
    () => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\nname: y\ndescription: y\n---\n'),
    /frontmatter 键 name 重复/,
  )
  assert.throws(() => parsePresetMarkdown('---\nkind: skill\nid: agent-x\nname: x\ndescription: y\n---\n'), /kind 必须是 agent/)
  assert.throws(() => parsePresetMarkdown('---\nkind: agent\nid: Bad_ID\nname: x\ndescription: y\n---\n'), /id 必须匹配/)
  assert.throws(
    () => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\ncarrier: asset\n---\n'),
    /资产型角色已归入 Skill 类目/,
  )
  assert.throws(
    () => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\nlongTask:\n  maxTurns: 0\n---\n'),
    /longTask 声明不合法/,
  )
  assert.throws(
    () => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\nlongTask:\n  unknown: 1\n---\n'),
    /longTask 声明不合法.*未知键/,
  )
  assert.throws(
    () => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\nskills: [BadSkill]\n---\n'),
    /skills 条目不合法/,
  )
  // 1126：目录包不得再声明 sessionShape=free-create（休眠链无在册预设命中），整包无效
  assert.throws(
    () => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\nsessionShape: free-create\n---\n'),
    /sessionShape 必须是 plan/,
  )
  assert.throws(() => parsePresetMarkdown('---\nkind: agent\nid: agent-x\nname: x\ndescription: y\n  stray: 1\n---\n'), /不得缩进/)
})

test('三根扫描：目录包与扁平包并收；可执行包标记与内容哈希随内容变化；符号链接入口整包无效', () => {
  const root = tempDir()
  writePackage(root, 'agent-custom', VALID_FM)
  writePackage(root, 'agent-exec', 'kind: agent\nid: agent-exec\nname: 执行包\ndescription: 含脚本', { 'run.js': 'console.log(1)' })
  writeFileSync(
    join(root, 'agent-flat.md'),
    '---\nkind: agent\nid: agent-flat\nname: 扁平包\ndescription: 根级 md\n---\n',
    'utf8',
  )
  const records = scanPresetRoot('project', root)
  assert.deepEqual(records.map((record) => record.id), ['agent-custom', 'agent-exec', 'agent-flat'])
  const custom = records.find((record) => record.id === 'agent-custom')!
  const exec = records.find((record) => record.id === 'agent-exec')!
  assert.equal(custom.executable, false)
  assert.equal(exec.executable, true)
  assert.equal(custom.error, undefined)
  assert.equal(exec.resources.includes('run.js'), true)
  assert.equal(records.find((record) => record.id === 'agent-flat')?.directory, false)

  const before = custom.hash
  writeFileSync(join(root, 'agent-custom', 'AGENT.md'), readFileSync(join(root, 'agent-custom', 'AGENT.md'), 'utf8') + '\n补充\n', 'utf8')
  const after = scanPresetRoot('project', root).find((record) => record.id === 'agent-custom')!.hash
  assert.notEqual(after, before, '内容变化后包哈希必须变化（信任失效的依据）')

  // 入口符号链接整包无效。本机 Windows 未开开发者模式：`symlinkSync` 的 file／dir／缺省三型实测 EPERM，
  // 只有目录级 junction 建得成 ⇒ 旧写法 `catch { return }`（本臂在本机一条断言都不执行却计 passed）改成
  // 可见分流：文件级建得成就用文件级，建不成就把 junction 放在同一个入口名位上（`lstat` 仍报链接），
  // 两种都建不成则抛错——绝不静默通过。
  const outside = tempDir()
  writeFileSync(join(outside, 'AGENT.md'), '---\nkind: agent\nid: agent-link\nname: 链接\ndescription: 外链\n---\n', 'utf8')
  const linkDir = join(root, 'agent-link')
  mkdirSync(linkDir)
  const entry = join(linkDir, 'AGENT.md')
  try {
    symlinkSync(join(outside, 'AGENT.md'), entry)
  } catch {
    symlinkSync(outside, entry, 'junction')
  }
  const linked = scanPresetRoot('project', root).find((record) => record.id === 'agent-link')
  assert.ok(linked?.error && /符号链接/.test(linked.error))
})

test('缺省仅内置预设启用；根/包显式启用后目录包进入 presets 与描述符（含 longTask 投影）', () => {
  const base = tempDir()
  const roots = { project: join(base, 'project'), custom: join(base, 'custom'), user: join(base, 'user') }
  mkdirSync(roots.project, { recursive: true })
  writePackage(roots.project, 'agent-custom', VALID_FM)
  const provider = providerOf({ roots, builtins: [builtinPreset()] })

  assert.deepEqual(provider.roots().map((root) => root.enabled), [false, false, false])
  const initial = provider.list()
  assert.equal(initial.find((view) => view.source === 'builtin')?.enabled, true)
  const dirView = initial.find((view) => view.id === 'agent-custom')!
  assert.equal(dirView.enabled, false)
  assert.match(dirView.unavailableReason ?? '', /来源根 project 未启用/)
  assert.equal(provider.presets().some((preset) => preset.descriptor.presetId === 'agent-custom'), false)
  const catalogEntry = provider.catalogPresets().find((preset) => preset.descriptor.presetId === 'agent-custom')
  assert.equal(catalogEntry?.descriptor.available, false)
  assert.match(catalogEntry?.descriptor.unavailableReason ?? '', /来源根 project 未启用/)
  const unavailable = provider.descriptors().find((descriptor) => descriptor.presetId === 'agent-custom')!
  assert.equal(unavailable.available, false)
  assert.match(unavailable.unavailableReason ?? '', /来源根 project 未启用/)

  provider.setRootEnabled('project', true)
  assert.match(provider.list().find((view) => view.id === 'agent-custom')?.unavailableReason ?? '', /预设包未启用/)
  provider.setPackageEnabled('agent-custom', true)
  const view = provider.list().find((item) => item.id === 'agent-custom')!
  assert.equal(view.enabled, true)
  assert.equal(view.unavailableReason, undefined)
  assert.deepEqual(view.longTask, { maxTurns: 12, unitChars: 900, readScope: ['outputs/articles'], progressMode: 'unit' })

  const preset = provider.presets().find((item) => item.descriptor.presetId === 'agent-custom')
  assert.ok(preset)
  assert.deepEqual(preset?.descriptor.longTask, view.longTask)
  assert.equal(preset?.descriptor.sessionShape, 'plan')
  assert.equal(preset?.descriptor.payloadRequired, true)
  assert.deepEqual(preset?.descriptor.toolWhitelist, ['write_article', 'image.t2i'])
  assert.deepEqual(preset?.descriptor.skillScope, ['t2i', 'edit'])
  const descriptor = provider.descriptors().find((item) => item.presetId === 'agent-custom')!
  assert.equal(descriptor.available, true)
  assert.equal(descriptor.unavailableReason, undefined)
  assert.equal(provider.catalogPresets().find((item) => item.descriptor.presetId === 'agent-custom')?.descriptor.available, true)
})

test('可执行包须显式信任：未信任拒启用、哈希不符拒确认；确认/撤销写状态与审计行，重开 provider 复读', () => {
  const base = tempDir()
  const roots = { project: join(base, 'project'), custom: join(base, 'custom'), user: join(base, 'user') }
  writePackage(roots.project, 'agent-exec', 'kind: agent\nid: agent-exec\nname: 执行包\ndescription: 含脚本', { 'helper.py': 'print(1)' })
  const statePath = join(base, 'userData', 'preset-packages.json')
  const audit: PresetPackageAuditEntry[] = []
  const fixedNow = () => new Date('2026-12-18T00:00:00.000Z')
  const provider = providerOf({ roots, statePath, audit: (entry) => audit.push(entry), now: fixedNow, builtins: [builtinPreset()] })
  provider.setRootEnabled('project', true)

  const untrusted = provider.list().find((view) => view.id === 'agent-exec')!
  assert.equal(untrusted.executable, true)
  assert.equal(untrusted.trusted, false)
  assert.equal(untrusted.enabled, false)
  assert.match(untrusted.unavailableReason ?? '', /需要信任确认/)
  assert.throws(() => provider.setPackageEnabled('agent-exec', true), /信任确认/)
  assert.throws(() => provider.confirmTrust('agent-exec', 'wrong-hash'), /内容已变化/)

  provider.confirmTrust('agent-exec', untrusted.hash)
  assert.deepEqual(audit, [{ time: '2026-12-18T00:00:00.000Z', client: 'desktop', tool: 'presets.trust', presetId: 'agent-exec', confirmation: 'allowed' }])
  const trustedView = provider.list().find((view) => view.id === 'agent-exec')!
  assert.equal(trustedView.enabled, true)
  assert.equal(trustedView.trusted, true)
  assert.equal(existsSync(statePath), true)
  const persisted = JSON.parse(readFileSync(statePath, 'utf8')) as { packages: Record<string, { trustedHash?: string }> }
  assert.equal(persisted.packages['project:agent-exec']?.trustedHash, untrusted.hash)

  // 重开 provider：状态从磁盘复读（根仍启用、包仍信任）
  const reopened = providerOf({ roots, statePath, builtins: [builtinPreset()] })
  const reopenedView = reopened.list().find((view) => view.id === 'agent-exec')!
  assert.equal(reopenedView.enabled, true)
  assert.equal(reopenedView.trusted, true)

  // 内容改动：旧信任哈希失效
  writeFileSync(join(roots.project, 'agent-exec', 'helper.py'), 'print(2)', 'utf8')
  const changed = reopened.list().find((view) => view.id === 'agent-exec')!
  assert.equal(changed.trusted, false)
  assert.equal(changed.enabled, false)

  // 撤销信任：写 denied 审计并停用
  provider.revokeTrust('agent-exec')
  assert.equal(audit[1]?.confirmation, 'denied')
  assert.equal(provider.list().find((view) => view.id === 'agent-exec')?.enabled, false)

  // 状态文件损坏：回落默认（根关闭、无信任）
  writeFileSync(statePath, '{broken', 'utf8')
  const corrupted = providerOf({ roots, statePath, builtins: [builtinPreset()] })
  assert.deepEqual(corrupted.roots().map((root) => root.enabled), [false, false, false])
  assert.equal(corrupted.list().find((view) => view.id === 'agent-exec')?.trusted, false)
})

test('坏包与非法 longTask：整包不可用、unavailableReason 呈现、启动对账日志点名；presets 不收录', () => {
  const base = tempDir()
  const roots = { project: join(base, 'project'), custom: join(base, 'custom'), user: join(base, 'user') }
  writePackage(roots.project, 'agent-bad-longtask', 'kind: agent\nid: agent-bad-longtask\nname: 坏长任务\ndescription: maxTurns 越界\nlongTask:\n  maxTurns: 0')
  writePackage(roots.project, 'agent-unknown-key', 'kind: agent\nid: agent-unknown-key\nname: 未知键\ndescription: x\nextra: 1')
  writePackage(roots.project, 'agent-bad-shape', 'kind: agent\nid: agent-bad-shape\nname: 坏会话链\ndescription: free-create 已休眠\nsessionShape: free-create')
  const provider = providerOf({ roots, builtins: [builtinPreset()] })
  provider.setRootEnabled('project', true)

  const bad = provider.list().find((view) => view.id === 'agent-bad-longtask')!
  assert.equal(bad.enabled, false)
  assert.match(bad.error ?? '', /longTask 声明不合法/)
  assert.match(bad.unavailableReason ?? '', /longTask 声明不合法/)
  const badDescriptor = provider.descriptors().find((item) => item.presetId === 'agent-bad-longtask')!
  assert.equal(badDescriptor.available, false)
  assert.match(badDescriptor.unavailableReason ?? '', /longTask 声明不合法/)
  assert.equal(provider.presets().some((preset) => preset.descriptor.presetId === 'agent-bad-longtask'), false)
  assert.throws(() => provider.setPackageEnabled('agent-bad-longtask', true), /预设包不可用/)

  const unknown = provider.descriptors().find((item) => item.presetId === 'agent-unknown-key')
  assert.ok(unknown?.unavailableReason && /未知 frontmatter 键/.test(unknown.unavailableReason))

  // 1126 负向例：目录包声明 sessionShape=free-create → 整包无效（不进在册集合）
  const badShape = provider.list().find((view) => view.id === 'agent-bad-shape')!
  assert.equal(badShape.enabled, false)
  assert.match(badShape.error ?? '', /sessionShape 必须是 plan/)
  assert.match(badShape.unavailableReason ?? '', /sessionShape 必须是 plan/)
  assert.equal(provider.presets().some((preset) => preset.descriptor.presetId === 'agent-bad-shape'), false)

  const log = provider.reconcileLog()
  assert.match(log[0] ?? '', /builtin=1/)
  assert.ok(log.some((line) => /root project=.*enabled=true packages=3/.test(line)))
  assert.ok(log.some((line) => /project:agent-bad-longtask unavailable: .*longTask 声明不合法/.test(line)))
  assert.ok(log.some((line) => /project:agent-unknown-key unavailable: .*未知 frontmatter 键/.test(line)))
  assert.ok(log.some((line) => /project:agent-bad-shape unavailable: .*sessionShape 必须是 plan/.test(line)))
})

test('根安全：根不得取 process.cwd() 或相对路径；project 根不可改；custom/user 可改绝对路径', () => {
  const base = tempDir()
  assert.throws(
    () => providerOf({ roots: { project: process.cwd(), custom: join(base, 'c'), user: join(base, 'u') } }),
    /不得取 process\.cwd\(\)/,
  )
  assert.throws(
    () => providerOf({ roots: { project: 'relative/path', custom: join(base, 'c'), user: join(base, 'u') } }),
    /必须是绝对路径/,
  )
  const provider = providerOf({ roots: { project: join(base, 'p'), custom: join(base, 'c'), user: join(base, 'u') } })
  assert.throws(() => provider.setRootPath('project', join(base, 'other')), /不可修改/)
  assert.throws(() => provider.setRootPath('user', 'rel'), /必须是绝对路径/)
  const next = join(base, 'user-next')
  const roots = provider.setRootPath('user', next)
  assert.equal(roots.find((root) => root.source === 'user')?.path, next)
  assert.equal(existsSync(next), true)
  try {
    provider.setRootPath('custom', process.cwd())
    assert.fail('custom 根取 cwd 应被拒')
  } catch (error) {
    assert.ok(error instanceof PresetFsError && error.code === 'PRESET_ROOT_INVALID')
  }
})
