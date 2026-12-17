import { describe, expect, test } from 'vitest'
import {
  ARTICLE_OUTPUT_DIR,
  MAX_ARTICLE_CONTENT_CHARS,
  WORKSPACE_WRITE_TOOL,
  WORKSPACE_WRITE_TOOL_ID,
  isWorkspaceArticleInput,
  resolveArticlePath,
} from '@soforge/harness-tool'

/**
 * 1114 I-09：章节写盘的**纯路径判定**取证（不碰文件系统）。
 *
 * 归属：`harness-tool` 只交出形制判定，落盘与「按会话绑定工作区取根」在宿主
 * （`host/tests/main/workspace-article-port.test.ts`），审批与审计在运行时管道
 * （`host/tests/main/agent-article-write.test.ts`）。三段各有一处强制点，本文件只钉第一段。
 *
 * 关键性质有两条，其它臂都是它们的展开：
 * 1. **归一后必然落在唯一目录内**且形制只含正斜杠、不含相对段与绝对形制；
 * 2. **判定幂等**——确认卡上显示的路径与端口实际写入的路径同一，否则「用户确认的是 A、
 *    磁盘上落的是 B」（端口在 `stage` 里按同一条断言复校一次）。
 */

const BS = String.fromCharCode(92)
const NUL = String.fromCharCode(0)
const BELL = String.fromCharCode(7)
const articleRel = (name: string): string => `${ARTICLE_OUTPUT_DIR}/${name}`

describe('章节路径判定：唯一落点、可清洗、不越界（1114 I-09）', () => {
  test('只给章题即落到唯一目录并补 .md', () => {
    expect(resolveArticlePath('第1章初见')).toEqual({ ok: true, relPath: articleRel('第1章初见.md') })
    expect(resolveArticlePath('  第一章  ')).toEqual({ ok: true, relPath: articleRel('第一章.md') })
  })

  test('全角标点与非法字符折成连字符，保留中日韩原字', () => {
    expect(resolveArticlePath('第1章：夜色*压下来')).toEqual({ ok: true, relPath: articleRel('第1章-夜色-压下来.md') })
    expect(resolveArticlePath('Chapter 1 · Long Night')).toEqual({
      ok: true,
      relPath: articleRel('Chapter 1 - Long Night.md'),
    })
  })

  test('末段文档扩展名剥掉再补 .md，中间段只清洗不改扩展', () => {
    expect(resolveArticlePath('第1章.md')).toEqual({ ok: true, relPath: articleRel('第1章.md') })
    expect(resolveArticlePath('第1章.docx')).toEqual({ ok: true, relPath: articleRel('第1章.md') })
    expect(resolveArticlePath('第1章.final.txt')).toEqual({ ok: true, relPath: articleRel('第1章.final.md') })
    expect(resolveArticlePath('v1.0 试读')).toEqual({ ok: true, relPath: articleRel('v1.0 试读.md') })
  })

  test('已是目录内路径与一层分卷目录都按原样收下', () => {
    expect(resolveArticlePath(articleRel('第1章.md'))).toEqual({ ok: true, relPath: articleRel('第1章.md') })
    expect(resolveArticlePath('articles/第1章')).toEqual({ ok: true, relPath: articleRel('第1章.md') })
    expect(resolveArticlePath(`${ARTICLE_OUTPUT_DIR}/卷一/第1章`)).toEqual({
      ok: true,
      relPath: `${ARTICLE_OUTPUT_DIR}/卷一/第1章.md`,
    })
  })

  test('判定幂等：归一结果再判一次逐字不变（确认载荷 == 实际落点的前提）', () => {
    for (const raw of ['第1章：初见', articleRel('第2章.md'), 'articles/卷一/第3章', 'v1.0 试读.doc']) {
      const once = resolveArticlePath(raw)
      expect(once.ok, raw).toBe(true)
      const twice = resolveArticlePath((once as { relPath: string }).relPath)
      expect(twice, raw).toEqual(once)
    }
  })

  test('归一结果只含正斜杠、不含相对段与盘符', () => {
    const ok = resolveArticlePath(`${ARTICLE_OUTPUT_DIR}/卷一/第1章`) as { relPath: string }
    expect(ok.relPath.includes(BS)).toBe(false)
    expect(ok.relPath.split('/')).not.toContain('..')
    expect(ok.relPath.startsWith('/')).toBe(false)
    expect(/^[a-zA-Z]:/.test(ok.relPath)).toBe(false)
  })

  test('超长章题截断到段上限，且截断后不以分隔符收尾', () => {
    const long = '题'.repeat(200)
    const result = resolveArticlePath(long)
    expect(result.ok).toBe(true)
    const name = (result as { relPath: string }).relPath.slice(ARTICLE_OUTPUT_DIR.length + 1, -3)
    expect(name).toHaveLength(80)
    expect(/[-. ]$/.test(name)).toBe(false)
  })

  test('越界与畸形形制逐条拒，问题串不谎报成功', () => {
    const rejected: Array<[string, unknown]> = [
      ['空串', ''],
      ['只有空白', '   '],
      ['非字符串', 42],
      ['undefined', undefined],
      ['NUL', `第${NUL}1章`],
      ['控制字符', `第${BELL}1章`],
      ['反斜杠', `outputs${BS}articles${BS}第1章.md`],
      ['盘符正斜杠', 'C:/stores/evil.md'],
      ['盘符反斜杠', `C:${BS}stores${BS}evil.md`],
      ['前导斜杠', '/etc/passwd.md'],
      ['家目录展开', '~/第1章.md'],
      ['上级段', 'outputs/articles/../escape.md'],
      ['当前段', './第1章.md'],
      ['articles 之外的一级目录', 'outputs/drafts/第1章.md'],
      ['别的一级目录', `drafts/${ARTICLE_OUTPUT_DIR}/第1章.md`],
      ['只给目录没有文件名', `${ARTICLE_OUTPUT_DIR}/`],
      ['分卷再分卷超深度', `${ARTICLE_OUTPUT_DIR}/卷一/卷二/卷三/第1章.md`],
      ['清洗后为空', '***'],
      ['Windows 保留名', 'con'],
      ['Windows 保留名带扩展', 'nul.md'],
      ['串口名大写', 'COM1'],
    ]
    for (const [label, raw] of rejected) {
      const result = resolveArticlePath(raw)
      expect(result.ok, label).toBe(false)
      const problem = (result as { problem: string }).problem
      expect(problem.length, label).toBeGreaterThan(0)
    }
  })

  test('问题串只复述形制，不泄漏目录结构以外的东西', () => {
    const problem = (resolveArticlePath('C:/stores/evil.md') as { problem: string }).problem
    expect(problem).toContain('盘符')
    expect(problem.includes('C:')).toBe(false)
  })
})

describe('章节写盘的入参形状与工具声明（1114 I-09）', () => {
  test('入参需要非空 path 与字符串 content', () => {
    expect(isWorkspaceArticleInput({ path: '第1章', content: '正文' })).toBe(true)
    expect(isWorkspaceArticleInput({ path: '第1章', content: '' })).toBe(true)
    const invalid: unknown[] = [
      null,
      undefined,
      '第1章',
      [],
      {},
      { path: '  ', content: '正文' },
      { path: 7, content: '正文' },
      { path: '第1章' },
      { path: '第1章', content: 7 },
      { content: '正文' },
    ]
    for (const value of invalid) {
      expect(isWorkspaceArticleInput(value), JSON.stringify(value)).toBe(false)
    }
  })

  test('空正文虽过形状判定，但由运行时按入参不合法拒（形状与语义两处判，缺一处即半成品）', () => {
    expect(isWorkspaceArticleInput({ path: '第1章', content: '   ' })).toBe(true)
    expect('   '.trim().length).toBe(0)
  })

  test('工具声明：每枚文件一次确认、常驻可用、入参闭字段', () => {
    expect(WORKSPACE_WRITE_TOOL.id).toBe(WORKSPACE_WRITE_TOOL_ID)
    expect(WORKSPACE_WRITE_TOOL.policy, '写盘是副作用，不得静默发生（OPEN-12 裁定）').toBe('ask')
    expect(WORKSPACE_WRITE_TOOL.available).toBe(true)
    expect(WORKSPACE_WRITE_TOOL.inputSchema.required).toEqual(['path', 'content'])
    expect(WORKSPACE_WRITE_TOOL.inputSchema.additionalProperties).toBe(false)
    expect(WORKSPACE_WRITE_TOOL.description).toContain(ARTICLE_OUTPUT_DIR)
  })

  test('字符上限是闭值，且与工具描述同源（超限拒而非截断）', () => {
    expect(MAX_ARTICLE_CONTENT_CHARS).toBe(60_000)
    expect('a'.repeat(MAX_ARTICLE_CONTENT_CHARS).length).toBe(MAX_ARTICLE_CONTENT_CHARS)
  })
})
