import { afterEach, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { SaveWorkspaceOutputArgs } from '@soforge/harness-protocol'

/**
 * 1128 I-09（AC-05／AC-08①／AC-09）：越界例外通道只放开写类。
 *
 * 覆盖三件：目标已存在即恒拒（不覆盖、不删既有内容）、审计只记 `basename` ＋整路径哈希前缀、
 * 写失败也留痕且抛的是「失败」而非「越界」。对话框与确认框两跳在 `workspace-external-ipc.test.ts`。
 */
const control = vi.hoisted(() => ({
  body: 'external-write-bytes-1128',
  failWriteFor: new Set<string>(),
}))

vi.mock('electron', () => ({
  net: {
    fetch: async () => {
      const buffer = Buffer.from(control.body)
      const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)
      return { ok: true, status: 200, arrayBuffer: async () => arrayBuffer }
    },
  },
}))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  return {
    ...actual,
    writeFileSync: ((...args: Parameters<typeof actual.writeFileSync>) => {
      if (control.failWriteFor.has(String(args[0]))) throw Object.assign(new Error('EACCES'), { code: 'EACCES' })
      return actual.writeFileSync(...(args as never))
    }) as typeof actual.writeFileSync,
  }
})

import { saveComfyOutputOutside } from '@host/main/workspace-output'
import { net as electronNet } from 'electron'
import { setWorkspaceOutputFetcher } from '@host/main/workspace-output'
setWorkspaceOutputFetcher((input) => (electronNet.fetch as unknown as (url: string) => Promise<Response>)(input))

const LEDGER = 'workspace-external-writes.jsonl'
const roots: string[] = []

function tempRoot(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `sf-1128-ext-${label}-`))
  roots.push(dir)
  return dir
}

function argsFor(workspaceId = 'ws-1'): SaveWorkspaceOutputArgs {
  return {
    workspaceId,
    sessionId: 'sess-7',
    endpoint: 'http://127.0.0.1:8188',
    image: { filename: 'ComfyUI_00001_.png' },
    name: 'sf-abcd1234-01',
  }
}

function ledgerLines(auditDir: string): Record<string, unknown>[] {
  if (!existsSync(join(auditDir, LEDGER))) return []
  return readFileSync(join(auditDir, LEDGER), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>)
}

afterEach(() => {
  control.failWriteFor.clear()
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('1128 AC-09：例外写成功留一条只含指纹的审计', () => {
  test('审计件不含绝对路径明文，含 basename／整路径哈希前缀／自担风险／结果', async () => {
    const root = tempRoot('ok')
    const outside = tempRoot('ok-target')
    const audit = tempRoot('ok-audit')
    const destination = join(outside, 'chosen-name.png')
    const result = await saveComfyOutputOutside(
      { workspacePath: () => root } as never,
      'u1',
      argsFor(),
      destination,
      audit,
    )
    expect(result).toEqual({ saved: true, canceled: false, name: 'chosen-name.png', bytes: control.body.length })
    expect(existsSync(destination)).toBe(true)
    const raw = readFileSync(join(audit, LEDGER), 'utf8')
    expect(raw).not.toContain(destination)
    expect(raw).not.toContain(outside)
    expect(raw).not.toContain(root)
    // 审计件通体不含路径分隔符与盘符：Q-08=A「绝对路径不入库」的最强形制
    expect(raw).not.toContain(sep)
    expect(raw).not.toContain('/')
    expect(raw).not.toMatch(/[A-Za-z]:/)
    const lines = ledgerLines(audit)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({
      workspaceId: 'ws-1',
      riskAccepted: true,
      name: 'chosen-name.png',
      outcome: 'written',
    })
    expect(lines[0]!.pathHash).toBe(createHash('sha256').update(destination).digest('hex').slice(0, 12))
    expect(String(lines[0]!.time)).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(Object.keys(lines[0]!).sort()).toEqual(['name', 'outcome', 'pathHash', 'riskAccepted', 'time', 'workspaceId'])
  })

  test('审计目录不存在时自建（落点由调用方给出＝userData 侧）', async () => {
    const root = tempRoot('mode')
    const outside = tempRoot('mode-target')
    const audit = join(tempRoot('mode-audit'), 'nested', 'audit')
    await saveComfyOutputOutside({ workspacePath: () => root } as never, 'u1', argsFor(), join(outside, 'a.png'), audit)
    expect(existsSync(join(audit, LEDGER))).toBe(true)
    expect(readdirSync(audit)).toEqual([LEDGER])
  })
})

describe('1128 AC-08①／AC-05：覆盖与删除一律不走例外', () => {
  test('目标已存在＝恒拒（同码同文案），既有文件字节与 mtime 不变，审计不新增', async () => {
    const root = tempRoot('exists')
    const outside = tempRoot('exists-target')
    const audit = tempRoot('exists-audit')
    const destination = join(outside, 'user-keeping.png')
    writeFileSync(destination, 'user-original-bytes')
    const before = statSync(destination)
    await expect(
      saveComfyOutputOutside({ workspacePath: () => root } as never, 'u1', argsFor(), destination, audit),
    ).rejects.toMatchObject({ code: 'workspace_escape', reason: 'outside-overwrite-rejected' })
    const after = statSync(destination)
    expect(readFileSync(destination, 'utf8')).toBe('user-original-bytes')
    expect(after.mtimeMs).toBe(before.mtimeMs)
    expect(after.size).toBe(before.size)
    expect(ledgerLines(audit)).toHaveLength(0)
    expect(existsSync(join(audit, LEDGER))).toBe(false)
  })

  test('P0-1 补臂①：无扩展名目标且补名后的落点已存在＝仍恒拒，既有件 md5 逐字节不变', async () => {
    const root = tempRoot('p01-extless')
    const outside = tempRoot('p01-extless-target')
    const audit = tempRoot('p01-extless-audit')
    // 原生对话框在用户清空后缀／「保存类型＝全部文件」时会返回不含扩展名的路径（代码自身的三元分支即承认）
    const destination = join(outside, 'user-keeping')
    const landing = `${destination}.png`
    writeFileSync(landing, 'user-original-bytes')
    const baseline = createHash('md5').update(readFileSync(landing)).digest('hex')
    await expect(
      saveComfyOutputOutside({ workspacePath: () => root } as never, 'u1', argsFor(), destination, audit),
    ).rejects.toMatchObject({ code: 'workspace_escape', reason: 'outside-overwrite-rejected' })
    const after = createHash('md5').update(readFileSync(landing)).digest('hex')
    expect(after, '扩展名回落不得把既有外部文件覆掉（Q-07=A）').toBe(baseline)
    expect(readFileSync(landing, 'utf8')).toBe('user-original-bytes')
    expect(existsSync(destination)).toBe(false)
    expect(readdirSync(outside)).toEqual(['user-keeping.png'])
    expect(ledgerLines(audit)).toHaveLength(0)
    expect(existsSync(join(audit, LEDGER))).toBe(false)
  })

  test('P0-1 对照臂：无扩展名目标且补名后的落点不存在＝正常写入并补闭集扩展名', async () => {
    const root = tempRoot('p01-control')
    const outside = tempRoot('p01-control-target')
    const audit = tempRoot('p01-control-audit')
    const destination = join(outside, 'fresh-choose')
    const result = await saveComfyOutputOutside(
      { workspacePath: () => root } as never,
      'u1',
      argsFor(),
      destination,
      audit,
    )
    expect(result).toMatchObject({ saved: true, canceled: false, name: 'fresh-choose.png' })
    expect(readdirSync(outside)).toEqual(['fresh-choose.png'])
    expect(ledgerLines(audit)).toHaveLength(1)
  })

  test('例外通道自身不含删除原语（写失败也只留痕、不回收他件）', async () => {
    const source = readFileSync(fileURLToPath(new URL('../../src/main/workspace-output.ts', import.meta.url)), 'utf8')
    const body = source.slice(source.indexOf('export async function saveComfyOutputOutside'))
    expect(body.includes('rmSync(')).toBe(false)
    expect(body.includes('unlinkSync(')).toBe(false)
    expect(body.includes('renameSync(')).toBe(false)
    expect(body.includes('rmdirSync(')).toBe(false)
    expect(body.includes('writeFileSync(')).toBe(true)
  })

  test('写失败：审计记 write-failed，抛的是失败语义（无边界码）', async () => {
    const root = tempRoot('write-fail')
    const outside = tempRoot('write-fail-target')
    const audit = tempRoot('write-fail-audit')
    const destination = join(outside, 'unwritable.png')
    control.failWriteFor.add(destination)
    const error = await saveComfyOutputOutside(
      { workspacePath: () => root } as never,
      'u1',
      argsFor(),
      destination,
      audit,
    ).catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as { code?: string }).code).toBeUndefined()
    const lines = ledgerLines(audit)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ outcome: 'write-failed', name: basename(destination), riskAccepted: true })
  })
})

describe('1128 Q-10=A：无可复位档位（逐次都要走完通道）', () => {
  test('同一次进程内两次例外写都落审计、都成功（通道不记状态）', async () => {
    const root = tempRoot('twice')
    const outside = tempRoot('twice-target')
    const audit = tempRoot('twice-audit')
    const first = await saveComfyOutputOutside(
      { workspacePath: () => root } as never,
      'u1',
      argsFor('ws-a'),
      join(outside, 'first.png'),
      audit,
    )
    const second = await saveComfyOutputOutside(
      { workspacePath: () => root } as never,
      'u1',
      argsFor('ws-b'),
      join(outside, 'second.png'),
      audit,
    )
    expect([first.saved, second.saved]).toEqual([true, true])
    const lines = ledgerLines(audit)
    expect(lines).toHaveLength(2)
    expect(lines.map((line) => line.workspaceId)).toEqual(['ws-a', 'ws-b'])
    expect(lines.map((line) => line.outcome)).toEqual(['written', 'written'])
  })
})

describe('1128 FE-01：目标位置的形制约束', () => {
  test('未指认／空串目标＝失败语义而非边界码；根缺失仍是边界码', async () => {
    const root = tempRoot('target')
    const audit = tempRoot('target-audit')
    for (const destination of ['', '   ', 'relative/x.png', 'x.png', null as unknown as string]) {
      const error = await saveComfyOutputOutside(
        { workspacePath: () => root } as never,
        'u1',
        argsFor(),
        destination,
        audit,
      ).catch((e) => e)
      expect(error).toBeInstanceOf(Error)
      expect((error as { code?: string }).code).toBeUndefined()
    }
    await expect(
      saveComfyOutputOutside({ workspacePath: () => null } as never, 'u1', argsFor(), join(root, 'x.png'), audit),
    ).rejects.toMatchObject({ code: 'workspace_escape', reason: 'output-root-missing' })
    expect(ledgerLines(audit)).toHaveLength(0)
  })
})
