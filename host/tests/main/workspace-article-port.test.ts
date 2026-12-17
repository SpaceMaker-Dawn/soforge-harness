import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ARTICLE_OUTPUT_DIR, MAX_ARTICLE_CONTENT_CHARS, resolveArticlePath } from '@soforge/harness-tool'
import { createWorkspaceArticlePort } from '@host/main/workspace-article'
import type { WorkspaceArticleTarget } from '@soforge/harness-runtime'

/**
 * 1114 I-09：宿主章节写盘端口的落盘面取证（真临时目录、真文件系统）。
 *
 * 本文件只证「写在哪、写不写、覆盖不覆盖」——即端口的两条不变量：
 * 1. 只在**会话绑定的**工作区 `outputs/articles` 内落笔（根来自库，不由调用方自报）；
 * 2. 同名不覆盖（追加串行序号，序号用尽即拒），绝不静默替换旧稿。
 * 审批与审计面属 `agent-article-write.test.ts`（那里从 `gateway.callTool` 进管道）。
 *
 * `stage` 与 `commit` 分两段的理由也在这里取证：`stage` 只在磁盘上**读**（挑一个不存在的名字），
 * 零字节副作用；`commit` 才是写。这样运行时可以先落放行审计再落文件。
 */

const USER = 'user-1'
const SESSION = 'session-a'
const WORKSPACE = 'ws-1'

const roots: string[] = []
function tempWorkspace(): string {
  const dir = mkdtempSync(join(tmpdir(), 'sf-article-'))
  roots.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true })
})

/** 会话↔工作区绑定的最小读面替身（端口按 `Pick` 只取这两枚方法） */
function portFor(options: {
  root: string | null
  bound?: boolean
}): { port: ReturnType<typeof createWorkspaceArticlePort>; reads: string[] } {
  const reads: string[] = []
  const port = createWorkspaceArticlePort({
    sessionWorkspaceId: (userId: string, sessionId: string) => {
      reads.push(`session:${userId}/${sessionId}`)
      return options.bound === false ? null : userId === USER && sessionId === SESSION ? WORKSPACE : null
    },
    workspacePath: (userId: string, id: string) => {
      reads.push(`workspace:${userId}/${id}`)
      return userId === USER && id === WORKSPACE ? options.root : null
    },
  })
  return { port, reads }
}

/** 归一 + 备落点 + 写盘的一步式封装（正常臂用；越界臂刻意分步断言） */
function writeChapter(port: ReturnType<typeof createWorkspaceArticlePort>, title: string, content: string): string {
  const resolved = resolveArticlePath(title)
  expect(resolved.ok, `标题归一失败：${JSON.stringify(resolved)}`).toBe(true)
  const relPath = (resolved as { relPath: string }).relPath
  const staged = port.stage(USER, { sessionId: SESSION, relPath })
  expect(staged.ok, `stage 失败：${JSON.stringify(staged)}`).toBe(true)
  const target = (staged as { target: WorkspaceArticleTarget }).target
  const committed = port.commit(USER, { sessionId: SESSION, target, content })
  expect(committed.ok, `commit 失败：${JSON.stringify(committed)}`).toBe(true)
  return target.relPath
}

const articleAbs = (root: string, relPath: string): string => join(resolve(root), ...relPath.split('/'))

describe('章节写盘端口：只在会话工作区的 articles 目录内落笔（1114 I-09）', () => {
  it('stage 只备落点不留痕：目录未建、工作区内零文件', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const staged = port.stage(USER, { sessionId: SESSION, relPath: `${ARTICLE_OUTPUT_DIR}/第1章.md` })
    expect(staged.ok).toBe(true)
    expect((staged as { target: WorkspaceArticleTarget }).target.relPath).toBe(`${ARTICLE_OUTPUT_DIR}/第1章.md`)
    expect(readdirSync(root), 'stage 之后工作区仍应是空的').toEqual([])
    expect(existsSync(resolve(root, ARTICLE_OUTPUT_DIR))).toBe(false)
  })

  it('中文与含标点的章题保留原字并补 .md，首写即建目录', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const relPath = writeChapter(port, '第1章：初见', '正文片段')
    expect(relPath).toBe(`${ARTICLE_OUTPUT_DIR}/第1章-初见.md`)
    expect(readFileSync(articleAbs(root, relPath), 'utf8')).toBe('正文片段')
  })

  it('同名不覆盖：串行序号递增、旧稿逐字不变，章数 == 文件数', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const first = writeChapter(port, '第1章 初见', '第一稿')
    const second = writeChapter(port, '第1章 初见', '第二稿')
    const third = writeChapter(port, '第1章 初见', '第三稿')
    const fourth = writeChapter(port, '第2章 长夜', '另一章')
    expect([first, second, third, fourth]).toEqual([
      `${ARTICLE_OUTPUT_DIR}/第1章 初见.md`,
      `${ARTICLE_OUTPUT_DIR}/第1章 初见-1.md`,
      `${ARTICLE_OUTPUT_DIR}/第1章 初见-2.md`,
      `${ARTICLE_OUTPUT_DIR}/第2章 长夜.md`,
    ])
    const files = readdirSync(resolve(root, ARTICLE_OUTPUT_DIR)).sort()
    expect(files, '四次写盘该有四枚文件').toHaveLength(4)
    expect(readFileSync(articleAbs(root, first), 'utf8'), '旧稿不得被后写覆盖').toBe('第一稿')
    expect(readFileSync(articleAbs(root, second), 'utf8')).toBe('第二稿')
  })

  it('分卷目录一层可用：卷名保留、正文落该卷目录下', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const relPath = writeChapter(port, `${ARTICLE_OUTPUT_DIR}/卷一/第1章`, '正文')
    expect(relPath).toBe(`${ARTICLE_OUTPUT_DIR}/卷一/第1章.md`)
    expect(readFileSync(articleAbs(root, relPath), 'utf8')).toBe('正文')
  })

  it('根按会话绑定解析：会话未绑定或工作区行缺失都拒绝且不建任何目录', () => {
    const root = tempWorkspace()
    const unbound = portFor({ root, bound: false })
    const stageRejected = unbound.port.stage(USER, { sessionId: SESSION, relPath: `${ARTICLE_OUTPUT_DIR}/第1章.md` })
    expect(stageRejected.ok).toBe(false)
    expect((stageRejected as { problem: string }).problem).toContain('没有绑定工作区')
    const missingRow = portFor({ root: null })
    const commitRejected = missingRow.port.commit(USER, {
      sessionId: SESSION,
      target: { relPath: `${ARTICLE_OUTPUT_DIR}/第1章.md` },
      content: '正文',
    })
    expect(commitRejected.ok).toBe(false)
    expect((commitRejected as { problem: string }).problem).toContain('没有绑定工作区')
    expect(readdirSync(root)).toEqual([])
  })

  it('确认载荷与实际落点必须逐字一致：未补扩展名的形制在 stage 即拒', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const staged = port.stage(USER, { sessionId: SESSION, relPath: `${ARTICLE_OUTPUT_DIR}/第9章` })
    expect(staged.ok).toBe(false)
    expect((staged as { problem: string }).problem).toContain('归一后与确认载荷不一致')
    expect(readdirSync(root)).toEqual([])
  })

  it('越界形制在 stage 即拒，工作区内不留任何痕迹', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const backslash = String.fromCharCode(92)
    const cases = [
      '../escape.md',
      'outputs/articles/../../escape.md',
      'outputs/other/第1章.md',
      `${ARTICLE_OUTPUT_DIR}/卷一/卷二/第1章.md`,
      `C:${backslash}stores${backslash}evil.md`,
      '/etc/passwd.md',
    ]
    for (const relPath of cases) {
      const staged = port.stage(USER, { sessionId: SESSION, relPath })
      expect(staged.ok, `${relPath} 该被拒`).toBe(false)
      // 问题串只说形制，不回传本机绝对路径
      expect((staged as { problem: string }).problem, relPath).not.toContain(resolve(root))
    }
    expect(readdirSync(root)).toEqual([])
  })

  it('commit 复判越界：绕过 stage 直接给越界 target 仍被拒且不落盘', () => {
    const root = tempWorkspace()
    mkdirSync(resolve(root, ARTICLE_OUTPUT_DIR), { recursive: true })
    const { port } = portFor({ root })
    const committed = port.commit(USER, {
      sessionId: SESSION,
      target: { relPath: `${ARTICLE_OUTPUT_DIR}/../evil.md` },
      content: '正文',
    })
    expect(committed.ok).toBe(false)
    expect((committed as { problem: string }).problem).toContain('越界')
    expect(readdirSync(resolve(root, ARTICLE_OUTPUT_DIR))).toEqual([])
    expect(existsSync(join(root, 'evil.md'))).toBe(false)
  })

  it('commit 拒覆盖已存在的目标：stage 之后被抢先落盘也不改写旧稿', () => {
    const root = tempWorkspace()
    mkdirSync(resolve(root, ARTICLE_OUTPUT_DIR), { recursive: true })
    const { port } = portFor({ root })
    const staged = port.stage(USER, { sessionId: SESSION, relPath: `${ARTICLE_OUTPUT_DIR}/第3章.md` })
    expect(staged.ok).toBe(true)
    const target = (staged as { target: WorkspaceArticleTarget }).target
    writeFileSync(articleAbs(root, target.relPath), '别处的旧稿', 'utf8')
    const committed = port.commit(USER, { sessionId: SESSION, target, content: '本次正文' })
    expect(committed.ok).toBe(false)
    expect((committed as { problem: string }).problem).toContain('不覆盖旧稿')
    expect(readFileSync(articleAbs(root, target.relPath), 'utf8')).toBe('别处的旧稿')
  })

  it('正文超字符上限拒写，不留空文件', () => {
    const root = tempWorkspace()
    const { port } = portFor({ root })
    const target = { relPath: `${ARTICLE_OUTPUT_DIR}/第4章.md` }
    const committed = port.commit(USER, { sessionId: SESSION, target, content: 'a'.repeat(MAX_ARTICLE_CONTENT_CHARS + 1) })
    expect(committed.ok).toBe(false)
    expect((committed as { problem: string }).problem).toContain('字符上限')
    expect(readdirSync(root)).toEqual([])
  })

  it('同名序号用尽即拒（防死循环与目录无界膨胀）', () => {
    const root = tempWorkspace()
    const dir = resolve(root, ARTICLE_OUTPUT_DIR)
    mkdirSync(dir, { recursive: true })
    const stem = '第1章'
    writeFileSync(join(dir, `${stem}.md`), '', 'utf8')
    for (let serial = 1; serial <= 200; serial += 1) writeFileSync(join(dir, `${stem}-${serial}.md`), '', 'utf8')
    const { port } = portFor({ root })
    const staged = port.stage(USER, { sessionId: SESSION, relPath: `${ARTICLE_OUTPUT_DIR}/${stem}.md` })
    expect(staged.ok).toBe(false)
    expect((staged as { problem: string }).problem).toContain('同名章节文件已达 200 枚')
    expect(readdirSync(dir)).toHaveLength(201)
  })
})
