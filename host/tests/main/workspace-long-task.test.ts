import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, relative, resolve } from 'node:path'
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
/**
 * 1131 R-01：本机能否建目录级真链接（模块加载期实测一次，判据＝「建得成且 `lstat` 认它是链接」）。
 * 建不成 ⇒ 下面两枚真链接臂按环境**显式 skip**（名字里写明理由），不保留「一条断言都不执行却计 passed」。
 * 形制照抄 `workspace-containment.test.ts` 里 1128／1129 批的加载期探针。
 */
function probeJunctionSupport(): boolean {
  const dir = mkdtempSync(join(tmpdir(), 'sf-1131-jn-'))
  try {
    const target = join(dir, 'target')
    const link = join(dir, 'link')
    mkdirSync(target)
    symlinkSync(target, link, 'junction')
    return lstatSync(link).isSymbolicLink()
  } catch {
    return false
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const JUNCTION_OK = probeJunctionSupport()

/** 在 `link` 名位上放一枚指向 `target` **目录**的真链接：先试 junction，再试 dir 型，两种都建不成即抛 */
function dirLinkOrThrow(target: string, link: string): void {
  try {
    symlinkSync(target, link, 'junction')
    return
  } catch {
    // 本机未开开发者模式时 junction 是能建成的那一型；建不成就退 dir 型，仍不成即抛（不静默通过）
  }
  try {
    symlinkSync(target, link, 'dir')
  } catch (cause) {
    throw new Error(`本机既建不成 junction 也建不成 dir 型链接：${String((cause as NodeJS.ErrnoException).code ?? cause)}`, { cause })
  }
}

/** 递归收集一处目录树里的文件名（用于「零写入／无 .tmp 残件」断言；跟随链接，故根外那一支也扫得到） */
function fileNames(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.isSymbolicLink()) out.push(...fileNames(join(dir, entry.name)))
    else out.push(entry.name)
  }
  return out
}
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** 会话台账目录在一个工作区根下的名字位（与生产侧 `sessionDirOf` 同款构造） */
function sessionDirFor(root: string): string {
  return join(resolve(root), ...LONG_TASK_LEDGER_DIR.split('/'), ledgerNamespaceHash(SESSION))
}

/** 台账文件在一个工作区根下的名字位（与生产侧 `ledgerFileOf` 同款构造，本件只用导出的哈希原语） */
function viaLinkFor(root: string): string {
  return join(resolve(root), ...LONG_TASK_LEDGER_DIR.split('/'), ledgerNamespaceHash(SESSION), `${ledgerNamespaceHash(RUN)}.json`)
}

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

  it.skipIf(!JUNCTION_OK)(
    '祖先链真链接（.soforge 或 .soforge/long-task 指向根外）：台账写必拒且零落盘、无 .tmp 残件',
    () => {
      const record = ledgerOf([{ key: 'item-1', title: '第一章', status: 'running' }])
      /**
       * 1131 R-01：写腿原先只有 `target.startsWith(resolve(root) + sep)`（词法）＋对**叶子**目录／文件
       * 判 `isSymlink`，祖先链不判 ⇒ 把命名空间根做成指向根外的 junction 后，`mkdirSync(recursive)`
       * 顺着链接在外面造目录、台账真落到工作区外（验收棒只读取证已量到）。两枚祖先位点同批钉：
       * `.soforge`（浅）与 `.soforge/long-task`（深），任一环节出界都要拒。
       */
      for (const escapeRel of ['.soforge', '.soforge/long-task']) {
        const root = tempWorkspace()
        const outside = tempWorkspace()
        const link = join(root, ...escapeRel.split('/'))
        mkdirSync(dirname(link), { recursive: true })
        dirLinkOrThrow(outside, link)
        expect(lstatSync(link).isSymbolicLink(), `夹具：${escapeRel} 未落成链接`).toBe(true)

        const port = portFor(root)
        const written = port.write(USER, record)
        expect(written.ok, `${escapeRel} 指向根外时台账写必须被拒`).toBe(false)
        expect((written as { problem: string }).problem, escapeRel).toContain('越出')
        // 拒因串不回传工作区绝对路径（与既有问题串口径一致）
        expect((written as { problem: string }).problem, escapeRel).not.toContain(resolve(root))
        // 零写入：根外没多出任何文件，工作区侧也没有 .tmp 残件
        expect(fileNames(outside), `${escapeRel} 臂：根外目录必须仍是空的`).toEqual([])
        expect(fileNames(root).filter((name) => name.endsWith('.tmp')), `${escapeRel} 臂：不得留 .tmp 残件`).toEqual([])
        // 1131 E 之后读腿也吃祖先链判定：出界名位上的读是**拒绝**，不再是「读不到＝null」
        expect(port.read(USER, { sessionId: SESSION, runId: RUN }).ok, `${escapeRel} 臂：出界名位上的读必须被拒`).toBe(false)
        expect((port.read(USER, { sessionId: SESSION, runId: RUN }) as { ledger?: unknown }).ledger, escapeRel).toBeUndefined()
      }

      // 对照臂：同一 record 在无链接的干净工作区照常写成功 ⇒ 拒因是祖先链判定，不是把台账写面关死
      const clean = tempWorkspace()
      const cleanPort = portFor(clean)
      expect(cleanPort.write(USER, record)).toEqual({ ok: true })
      expect(cleanPort.read(USER, { sessionId: SESSION, runId: RUN })).toMatchObject({ ok: true, ledger: record })
    },
  )


  /**
   * 1131 E（R-01 读腿）：写腿已按真实落点复判祖先链，读腿此前只做词法前缀 ＋ 叶子 `isSymlink`——
   * 于是把 `.soforge`／`.soforge/long-task` 做成指向根外的 junction 后，一枚**根外的真实台账**会经
   * 链接名位被 `readFileSync` 读回、当成"本会话台账"（越界数据喂进续跑投影）。本臂钉两件事：
   * 出界即拒，且拒发生在任何触盘之前——用「坏 JSON」那枚钉死顺序：若判定排在 `readFile` 之后，
   * 拒因串会是「不是合法 JSON」而非「越出」。判据形制照抄上面那两条写腿臂（同一夹具、同一分流）。
   */
  it.skipIf(!JUNCTION_OK)(
    '祖先链真链接：台账读在任何触盘之前即拒，不得把根外文件读回成本会话台账',
    () => {
      const record = ledgerOf([{ key: 'item-1', title: '第一章', status: 'done' }])
      for (const escapeRel of ['.soforge', '.soforge/long-task']) {
        for (const payload of [
          { name: '合法台账', text: JSON.stringify(record) },
          { name: '坏 JSON', text: '{not json' },
        ] as const) {
          const root = tempWorkspace()
          const outside = tempWorkspace()
          const link = join(root, ...escapeRel.split('/'))
          mkdirSync(dirname(link), { recursive: true })
          dirLinkOrThrow(outside, link)
          expect(lstatSync(link).isSymbolicLink(), `夹具：${escapeRel} 未落成链接`).toBe(true)
          // 经链接名位算出真实落点：台账本身是普通文件（叶子不是链接），旧的叶子判据吃不到它
          const real = join(outside, relative(link, viaLinkFor(root)))
          mkdirSync(dirname(real), { recursive: true })
          writeFileSync(real, payload.text, 'utf8')
          const target = viaLinkFor(root)
          expect(existsSync(target), `夹具：${escapeRel}/${payload.name} 经链接名位应可见`).toBe(true)
          expect(lstatSync(target).isSymbolicLink(), `夹具：${escapeRel}/${payload.name} 叶子不是链接`).toBe(false)

          const port = portFor(root)
          const read = port.read(USER, { sessionId: SESSION, runId: RUN })
          expect(read.ok, `${escapeRel}/${payload.name}：祖先链出界时台账读必须被拒`).toBe(false)
          const problem = (read as { problem: string }).problem
          expect(problem, `${escapeRel}/${payload.name}`).toContain('越出')
          // 排在触盘之后 ⇒ 读到才判失败，拒因会是下游串（本断言即顺序锁）
          expect(problem, `${escapeRel}/${payload.name}`).not.toContain('不是合法 JSON')
          expect(problem, escapeRel).not.toContain(resolve(root))
          expect(fileNames(outside), `${escapeRel}/${payload.name}：读腿只读不删`).toContain(`${ledgerNamespaceHash(RUN)}.json`)
        }
      }

      // 对照臂：同一枚台账在无链接的干净工作区照常读回 ⇒ 拒因是祖先链判定，不是把读面关死
      const clean = tempWorkspace()
      const cleanPort = portFor(clean)
      expect(cleanPort.write(USER, record)).toEqual({ ok: true })
      expect(cleanPort.read(USER, { sessionId: SESSION, runId: RUN })).toMatchObject({ ok: true, ledger: record })
    },
  )

  /**
   * 1131 E2（R-01 扫描腿）：`resume()` 此前连词法前缀判都没有，只判叶子 `isSymlink(dir)`／
   * `isSymlink(file)`——把 `.soforge` 或 `.soforge/long-task` 做成指向根外的 junction 后，
   * `readdirSync` 顺着链接列到根外、`readFileSync` 把**根外那枚台账**读回来当「本会话最近一次其它
   * 运行」，越界数据直接进续跑投影（还会触发一次对账回写）。本臂钉三件事：祖先链出界即整腿拒
   * （`ok:false`）、拒发生在任何触盘之前（「坏 JSON」那格即顺序证：判定若排在 `readdirSync`／
   * `readFileSync` 之后，回执会是 `ok:true` + 「不是合法 JSON 已忽略」而不是拒），以及根外文件
   * 不被删改。夹具与判据形制照抄上面那两条读／写腿臂（同一夹具、同一分流）。
   */
  it.skipIf(!JUNCTION_OK)(
    '祖先链真链接：续跑扫描在任何触盘之前即拒，不得把根外台账读成本会话投影',
    () => {
      const record = ledgerOf([{ key: 'item-1', title: '第一章', status: 'running' }], { runId: 'run-out' })
      for (const escapeRel of ['.soforge', '.soforge/long-task']) {
        for (const payload of [
          { name: '合法台账', text: JSON.stringify(record) },
          { name: '坏 JSON', text: '{not json' },
        ] as const) {
          const root = tempWorkspace()
          const outside = tempWorkspace()
          const link = join(root, ...escapeRel.split('/'))
          mkdirSync(dirname(link), { recursive: true })
          dirLinkOrThrow(outside, link)
          expect(lstatSync(link).isSymbolicLink(), `夹具：${escapeRel} 未落成链接`).toBe(true)
          // 根外的真实目录名位（与生产侧 `sessionDirOf` 同款构造）：目录叶子本身不是链接，旧的叶子判据吃不到
          const realDir = join(outside, relative(link, sessionDirFor(root)))
          mkdirSync(realDir, { recursive: true })
          writeFileSync(join(realDir, `${ledgerNamespaceHash(RUN)}.json`), payload.text, 'utf8')
          const dir = sessionDirFor(root)
          expect(existsSync(dir), `夹具：${escapeRel}/${payload.name} 经链接名位应可见`).toBe(true)
          expect(lstatSync(dir).isSymbolicLink(), `夹具：${escapeRel}/${payload.name} 目录叶子不是链接`).toBe(false)

          const outcome = portFor(root).resume(USER, { sessionId: SESSION, runId: RUN })
          expect(outcome.ok, `${escapeRel}/${payload.name}：祖先链出界时续跑扫描必须被拒`).toBe(false)
          if (outcome.ok) return
          expect(outcome.problem, `${escapeRel}/${payload.name}`).toContain('越出')
          // 排在触盘之后 ⇒ 扫到才判失败，回执会是「忽略坏文件」那套串（本断言即顺序锁）
          expect(outcome.problem, `${escapeRel}/${payload.name}`).not.toContain('不是合法 JSON')
          expect(outcome.problem, escapeRel).not.toContain(resolve(root))
          expect(fileNames(outside), `${escapeRel}/${payload.name}：扫描腿只读不删`).toContain(`${ledgerNamespaceHash(RUN)}.json`)
        }
      }

      // 对照臂：同一份台账落在无链接的干净工作区，扫描照常取到那枚其它运行 ⇒ 拒因是祖先链判定，不是把续跑关死
      const clean = tempWorkspace()
      const cleanPort = portFor(clean)
      expect(cleanPort.write(USER, record)).toEqual({ ok: true })
      const resumed = cleanPort.resume(USER, { sessionId: SESSION, runId: RUN })
      expect(resumed.ok, '干净工作区对照臂必须照常扫描').toBe(true)
      if (!resumed.ok) return
      expect(resumed.ledger?.runId, '对照臂取到的正是那枚其它运行的台账').toBe('run-out')
      expect(resumed.problems, '对照臂不得冒出任何忽略留痕').toEqual([])
    },
  )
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
