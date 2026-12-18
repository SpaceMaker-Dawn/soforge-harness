import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  LONG_TASK_LEDGER_DIR,
  LONG_TASK_LEDGER_VERSION,
  applyLongTaskLedgerUnit,
  createWorkspaceLongTaskPort,
  ledgerNamespaceHash,
  longTaskLedgerRelPath,
  parseLongTaskLedger,
  reconcileLongTaskLedger,
  type LongTaskLedgerRecord,
  type LongTaskLedgerUnit,
} from '@host/main/workspace-long-task'

/**
 * Agent Long Task 台账纯函数与宿主端口取证（真临时目录）：
 * - 形制闭集校验（未知键/重复 key/非法 artifactPath 整份拒）；
 * - 同 key 合并去重与终态不回退；
 * - 以产物为准对账：产物在台账未记完成 → done；台账 done 产物缺失 → pending；
 * - 端口原子落盘、按运行命名空间隔离、坏文件忽略留痕、符号链接拒绝。
 */

const USER = 'user-1'
const SESSION = 'session-a'
const WORKSPACE = 'ws-1'
const RUN = 'run-a'

const roots: string[] = []
function tempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-longtask-'))
  roots.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function portFor(root: string | null) {
  return createWorkspaceLongTaskPort({
    sessionWorkspaceId: (userId, sessionId) => (userId === USER && sessionId === SESSION && root ? WORKSPACE : null),
    workspacePath: (userId, id) => (userId === USER && id === WORKSPACE ? root : null),
  })
}

function ledgerOf(units: LongTaskLedgerUnit[], extra: Partial<LongTaskLedgerRecord> = {}): LongTaskLedgerRecord {
  return {
    version: LONG_TASK_LEDGER_VERSION,
    runId: RUN,
    sessionId: SESSION,
    units,
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...extra,
  }
}

describe('长任务台账形制与合并（纯函数）', () => {
  it('合法记录通过；未知键、重复 key、版本不符、非法 artifactPath 整份拒绝', () => {
    const ok = parseLongTaskLedger(ledgerOf([{ key: 'item-1', title: '第一章', status: 'running', artifactPath: 'outputs/articles/ch1.md' }]))
    expect(ok.ok).toBe(true)
    expect(parseLongTaskLedger({ ...ledgerOf([]), extra: 1 }).ok).toBe(false)
    expect(parseLongTaskLedger({ ...ledgerOf([]), version: 2 }).ok).toBe(false)
    expect(parseLongTaskLedger(ledgerOf([
      { key: 'item-1', title: '', status: 'done' },
      { key: 'item-1', title: '重复', status: 'pending' },
    ])).ok).toBe(false)
    expect(parseLongTaskLedger(ledgerOf([
      { key: 'item-1', title: '', status: 'done', artifactPath: '../escape.md' },
    ])).ok).toBe(false)
    expect(parseLongTaskLedger(ledgerOf([
      { key: 'item-1', title: '', status: 'done', artifactPath: 'C:/abs.md' },
    ])).ok).toBe(false)
  })

  it('同 key 合并去重：不新增重复条目，终态不回退，标题与产物路径沿用/更新', () => {
    let units = applyLongTaskLedgerUnit([], { key: 'item-1', title: '第一章', status: 'running' })
    units = applyLongTaskLedgerUnit(units, { key: 'item-1', title: '', status: 'done', artifactPath: 'outputs/articles/ch1.md' })
    expect(units).toEqual([
      { key: 'item-1', title: '第一章', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
    ])
    // 终态后再报非终态：状态不回退，但同 key 仍只一枚
    units = applyLongTaskLedgerUnit(units, { key: 'item-1', title: '第一章（修订）', status: 'running' })
    expect(units).toEqual([
      { key: 'item-1', title: '第一章（修订）', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
    ])
  })

  it('按产物对账：产物在台账未记完成 → done；台账 done 产物缺失 → pending；无 artifactPath 不推断', () => {
    const present = reconcileLongTaskLedger(
      ledgerOf([
        { key: 'item-1', title: '一', status: 'pending', artifactPath: 'outputs/articles/ch1.md' },
        { key: 'item-2', title: '二', status: 'running', artifactPath: 'outputs/articles/ch2.md' },
        { key: 'item-3', title: '三', status: 'done' },
      ]),
      (path) => path.endsWith('ch1.md'),
      '2026-12-18T01:00:00.000Z',
    )
    expect(present.ledger.units).toEqual([
      { key: 'item-1', title: '一', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
      { key: 'item-2', title: '二', status: 'running', artifactPath: 'outputs/articles/ch2.md' },
      { key: 'item-3', title: '三', status: 'done' },
    ])
    expect(present.repairs).toEqual([{ key: 'item-1', from: 'pending', to: 'done', reason: 'artifact-present' }])

    const missing = reconcileLongTaskLedger(
      ledgerOf([{ key: 'item-1', title: '一', status: 'done', artifactPath: 'outputs/articles/ch1.md' }]),
      () => false,
      '2026-12-18T01:00:00.000Z',
    )
    expect(missing.ledger.units).toEqual([{ key: 'item-1', title: '一', status: 'pending', artifactPath: 'outputs/articles/ch1.md' }])
    expect(missing.repairs).toEqual([{ key: 'item-1', from: 'done', to: 'pending', reason: 'artifact-missing' }])
  })

  it('台账路径按 id 哈希隔离（不含原始明文 id），稳定可复算', () => {
    const rel = longTaskLedgerRelPath(SESSION, RUN)
    expect(rel).toBe(`${LONG_TASK_LEDGER_DIR}/${ledgerNamespaceHash(SESSION)}/${ledgerNamespaceHash(RUN)}.json`)
    expect(rel).not.toContain(SESSION)
    expect(rel).not.toContain(RUN)
    expect(longTaskLedgerRelPath(SESSION, RUN)).toBe(rel)
  })
})

describe('长任务台账端口（真临时目录）', () => {
  it('写入/读回往返：原子替换、目录下无临时文件残留；未绑定工作区拒绝', () => {
    const root = tempWorkspace()
    const port = portFor(root)
    const record = ledgerOf([{ key: 'item-1', title: '第一章', status: 'running' }])
    expect(port.write(USER, record)).toEqual({ ok: true })
    expect(port.read(USER, { sessionId: SESSION, runId: RUN })).toEqual({ ok: true, ledger: record })
    const dir = join(root, ...LONG_TASK_LEDGER_DIR.split('/'), ledgerNamespaceHash(SESSION))
    expect(readdirSync(dir).filter((name) => name.endsWith('.tmp'))).toEqual([])
    expect(readFileSync(join(dir, `${ledgerNamespaceHash(RUN)}.json`), 'utf8')).toContain('"item-1"')

    const unbound = portFor(null)
    expect(unbound.write(USER, record).ok).toBe(false)
    expect(unbound.read(USER, { sessionId: SESSION, runId: RUN }).ok).toBe(false)
    expect(unbound.resume(USER, { sessionId: SESSION, runId: RUN }).ok).toBe(false)
  })

  it('符号链接台账/产物一律拒绝或视为不存在（本机退到真 junction）', () => {
    const root = tempWorkspace()
    const port = portFor(root)
    const record = ledgerOf([])
    port.write(USER, record)
    const dir = join(root, ...LONG_TASK_LEDGER_DIR.split('/'), ledgerNamespaceHash(SESSION))
    const file = join(dir, `${ledgerNamespaceHash(RUN)}.json`)
    const outside = tempWorkspace()
    writeFileSync(join(outside, 'target.json'), JSON.stringify(record), 'utf8')
    rmSync(file)
    /**
     * 本机 Windows 未开开发者模式：`symlinkSync` 的 `file`／`dir`／缺省三型实测 EPERM，只有目录级
     * `junction` 建得成（`lstatSync().isSymbolicLink()===true`）。旧写法 `catch { return }` 让本用例
     * 在本机一条断言都不执行却计 passed。现改成可见分流：文件级建得成走文件级，建不成就把 junction
     * 放在**同一个名字位**上——生产代码那两条 `isSymlink(...)`／realpath 复核轴照原样吃到真盘面；
     * 两种形制都建不成则直接抛错（失败即报错，不再静默通过）。
     */
    linkOrJunction(join(outside, 'target.json'), file)
    expect(port.read(USER, { sessionId: SESSION, runId: RUN }).ok).toBe(false)

    mkdirSync(join(root, 'outputs'), { recursive: true })
    writeFileSync(join(outside, 'real.md'), '正文', 'utf8')
    const artifact = join(root, 'outputs', 'link.md')
    linkOrJunction(join(outside, 'real.md'), artifact)
    expect(port.checkArtifact(USER, { sessionId: SESSION, relPath: 'outputs/link.md' })).toEqual({ ok: true, exists: false })
    expect(port.checkArtifact(USER, { sessionId: SESSION, relPath: '../escape.md' }).ok).toBe(false)
  })

  it('续跑对账：取最近一次其它运行台账，按产物修正并回写；坏文件忽略留痕，不读当前运行自身', () => {
    const root = tempWorkspace()
    const port = portFor(root)
    mkdirSync(join(root, 'outputs', 'articles'), { recursive: true })
    writeFileSync(join(root, 'outputs', 'articles', 'ch1.md'), '第一章', 'utf8')
    // 旧台账：done 但产物缺失 → pending
    port.write(USER, ledgerOf([
      { key: 'item-1', title: '第一章', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
    ], { runId: 'run-old', updatedAt: '2026-12-18T00:00:00.000Z' }))
    // 新一点的其它运行：pending 但产物已在 → done；同时有 done 但缺失 → pending
    port.write(USER, ledgerOf([
      { key: 'item-1', title: '第一章', status: 'pending', artifactPath: 'outputs/articles/ch1.md' },
      { key: 'item-2', title: '第二章', status: 'done', artifactPath: 'outputs/articles/ch2.md' },
    ], { runId: 'run-prev', updatedAt: '2026-12-18T00:05:00.000Z' }))
    // 当前运行自身写入的台账不参与续跑读取
    port.write(USER, ledgerOf([
      { key: 'item-9', title: '当前', status: 'running' },
    ], { runId: RUN, updatedAt: '2026-12-18T00:09:00.000Z' }))
    // 坏文件
    const dir = join(root, ...LONG_TASK_LEDGER_DIR.split('/'), ledgerNamespaceHash(SESSION))
    writeFileSync(join(dir, 'broken.json'), '{not json', 'utf8')

    const outcome = port.resume(USER, { sessionId: SESSION, runId: RUN })
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.ledger?.runId).toBe('run-prev')
    expect(outcome.ledger?.units).toEqual([
      { key: 'item-1', title: '第一章', status: 'done', artifactPath: 'outputs/articles/ch1.md' },
      { key: 'item-2', title: '第二章', status: 'pending', artifactPath: 'outputs/articles/ch2.md' },
    ])
    expect(outcome.repairs.map((item) => `${item.key}:${item.reason}`)).toEqual([
      'item-1:artifact-present',
      'item-2:artifact-missing',
    ])
    expect(outcome.changed).toBe(true)
    expect(outcome.problems.some((item) => item.startsWith('broken.json'))).toBe(true)
    // 回写后的台账已修正
    expect(port.read(USER, { sessionId: SESSION, runId: 'run-prev' })).toMatchObject({
      ok: true,
      ledger: { units: outcome.ledger?.units },
    })
  })
})

/**
 * 1129 B2：在 `link` 这个名字位上放一枚真链接。本机（Windows 未开开发者模式）`symlinkSync` 的
 * `file`／`dir`／缺省三型实测 EPERM，只有目录级 `junction` 建得成 ⇒ 先试文件级、再退 junction
 * （junction 只能指向目录，故取 `target` 的所在目录；链接仍占原名位，`lstatSync().isSymbolicLink()`
 * 与生产代码的 `isSymlink`／realpath 判定轴同形）。两种都建不成直接抛错——不再 `catch { return }`。
 */
function linkOrJunction(target: string, link: string): void {
  try {
    symlinkSync(target, link)
  } catch {
    try {
      symlinkSync(dirname(target), link, 'junction')
    } catch (cause) {
      throw new Error(`本机既建不成符号链接也建不成 junction：${String((cause as NodeJS.ErrnoException).code ?? cause)}`, { cause })
    }
  }
}
