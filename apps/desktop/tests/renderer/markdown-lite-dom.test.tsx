import { render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { MarkdownLite } from '@/components/workspace/MarkdownLite'
import { SessionPlanCard } from '@/components/workspace/SessionPlanCard'

/**
 * 1114 I-12／AC-20…AC-22：共享 Markdown 渲染件的形制、注入边界与两侧读数。
 *
 * 九类形制逐类各给样例文本与独立断言（只测标题与清单会把粗斜体／行内码／代码块的分支留在没走到的状态）；
 * 注入臂逐形制断「按字面文本呈现、不产出可执行元素」；类名两侧读数防「JSX 有类名、样式表零规则」。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const COMPONENT = join(ROOT, 'apps/desktop/src/renderer/src/components/workspace/MarkdownLite.tsx')
const CSS = join(ROOT, 'apps/desktop/src/renderer/src/styles/workspace.css')

function md(body: string): HTMLElement {
  render(<MarkdownLite body={body} testId="md" />)
  return screen.getByTestId('md')
}

describe('MarkdownLite 九类形制（1114 AC-20）', () => {
  test('`#`～`###` 成结构节点，可见文本不残留井号', () => {
    const root = md('# 一级\n## 二级\n### 三级')
    const headings = screen.getAllByRole('heading')
    expect(headings.map((node) => node.getAttribute('aria-level'))).toEqual(['1', '2', '3'])
    expect(headings.map((node) => node.className)).toEqual([
      'ws-plan-md-heading ws-plan-md-heading-1',
      'ws-plan-md-heading ws-plan-md-heading-2',
      'ws-plan-md-heading ws-plan-md-heading-3',
    ])
    expect(root.textContent).toBe('一级二级三级')
  })

  test('无序清单成条目节点，原始星号与减号不落可见文本', () => {
    const root = md('- 甲\n* 乙')
    const items = root.querySelectorAll('p.ws-plan-md-item')
    expect(items).toHaveLength(2)
    expect([...items].map((node) => node.textContent)).toEqual(['· 甲', '· 乙'])
    expect(root.textContent).not.toContain('- ')
  })

  test('任务清单两态：方框勾选态与 is-done 档，方括号标记不落可见文本', () => {
    const root = md('- [ ] 待办\n- [x] 已办\n- [X] 大写已办')
    const checks = root.querySelectorAll('div.ws-plan-md-check')
    expect(checks).toHaveLength(3)
    expect([...checks].map((node) => node.className)).toEqual([
      'ws-plan-md-check',
      'ws-plan-md-check is-done',
      'ws-plan-md-check is-done',
    ])
    const boxes = root.querySelectorAll('span.ws-plan-md-box')
    expect([...boxes].map((node) => node.textContent)).toEqual(['', '✓', '✓'])
    expect(root.textContent).not.toContain('[ ]')
    expect(root.textContent).not.toContain('[x]')
  })

  test('有序清单保留序号文本并挂 ordered 档', () => {
    const root = md('1. 第一步\n2) 第二步\n10. 第十步')
    const items = root.querySelectorAll('p.ws-plan-md-item-ordered')
    expect([...items].map((node) => node.textContent)).toEqual(['1. 第一步', '2. 第二步', '10. 第十步'])
  })

  test('粗体与斜体成行内节点，星号不落可见文本', () => {
    const root = md('这是**重点**也是*强调*结束')
    const strong = root.querySelector('strong')
    const em = root.querySelector('em')
    expect(strong?.className).toBe('ws-plan-md-strong')
    expect(strong?.textContent).toBe('重点')
    expect(em?.className).toBe('ws-plan-md-em')
    expect(em?.textContent).toBe('强调')
    expect(root.textContent).not.toContain('**')
    expect(root.textContent).not.toContain('*强')
  })

  test('行内码成 code 节点且不解析内部标记', () => {
    const root = md('跑 `npm run **check**` 即可')
    const code = root.querySelector('code.ws-plan-md-code-inline')
    expect(code?.textContent).toBe('npm run **check**')
    expect(root.querySelector('strong')).toBeNull()
    expect(root.textContent).not.toContain('`npm')
  })

  test('围栏代码块保留换行、内部标记不二次解析、外层反引号不落可见文本', () => {
    const root = md('前段\n```ts\nconst a = 1\nconst b = **x**\n```\n后段')
    const pre = root.querySelector('pre.ws-plan-md-code')
    expect(pre?.textContent).toBe('const a = 1\nconst b = **x**')
    expect(pre?.getAttribute('data-lang')).toBe('ts')
    expect(pre?.querySelector('strong')).toBeNull()
    expect(pre?.querySelector('code')).not.toBeNull()
    expect(root.textContent).not.toContain('```')
    expect(within(root).getByText('前段')).toBeInTheDocument()
    expect(within(root).getByText('后段')).toBeInTheDocument()
  })

  test('引用块成节点且尖括号不落可见文本', () => {
    const root = md('> 引用的话\n正常行')
    const quote = root.querySelector('p.ws-plan-md-quote')
    expect(quote?.textContent).toBe('引用的话')
    expect(root.textContent).not.toContain('>')
  })

  test('分割线成 hr 结构节点，星号减号不下溢成正文', () => {
    const root = md('上\n---\n下')
    const rules = root.querySelectorAll('hr.ws-plan-md-rule')
    expect(rules).toHaveLength(1)
    expect(root.textContent).toBe('上下')
  })

  test('仅放行 http(s) 与 mailto 链接，外链带 rel 收紧', () => {
    const root = md('[官网](https://example.com/a) [信](mailto:hi@example.com)')
    const links = [...root.querySelectorAll('a.ws-plan-md-link')]
    expect(links.map((node) => node.getAttribute('href'))).toEqual([
      'https://example.com/a',
      'mailto:hi@example.com',
    ])
    expect(links.map((node) => node.getAttribute('rel'))).toEqual(['noreferrer noopener', 'noreferrer noopener'])
    expect(links.map((node) => node.getAttribute('target'))).toEqual(['_blank', '_blank'])
    expect(root.textContent).not.toContain('](')
  })

  test('纯文本行兜底为 line 节点，与抽取前的计划卡形制逐字同形', () => {
    const root = md('一段普通正文')
    const lines = root.querySelectorAll('p.ws-plan-md-line')
    expect(lines).toHaveLength(1)
    expect(lines[0]?.textContent).toBe('一段普通正文')
    expect(lines[0]?.innerHTML).toBe('一段普通正文')
  })
})

describe('MarkdownLite 注入边界（1114 AC-21）', () => {
  test('原始 HTML 标签与 script 只作字面文本，不产出元素', () => {
    const root = md('<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n<b>粗</b>')
    expect(root.querySelector('script')).toBeNull()
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('b')).toBeNull()
    expect(root.textContent).toContain('<script>alert(1)</script>')
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>')
  })

  test('javascript／data／协议相对／站内相对链接都不成锚', () => {
    const root = md(
      '[a](javascript:alert(1)) [b](data:text/html,hi) [c](//evil.example/x) [d](/etc/passwd)',
    )
    expect(root.querySelectorAll('a')).toHaveLength(0)
    expect(root.textContent).toContain('[a](javascript:alert(1))')
    expect(root.textContent).toContain('[d](/etc/passwd)')
  })

  test('未闭合的行内标记按字面留下，不产出粗体节点', () => {
    const root = md('未**闭合的粗体 与未`闭合的码')
    expect(root.querySelector('strong')).toBeNull()
    expect(root.querySelector('code')).toBeNull()
    expect(root.textContent).toContain('未**闭合的粗体')
    expect(root.textContent).toContain('未`闭合的码')
  })

  test('未闭合围栏收到行尾，内容仍按字面而不是被吞掉', () => {
    const root = md('正文\n```\n第一行\n第二行 **x**')
    const pre = root.querySelector('pre.ws-plan-md-code')
    expect(pre?.textContent).toBe('第一行\n第二行 **x**')
    expect(pre?.querySelector('strong')).toBeNull()
    expect(pre?.getAttribute('data-lang')).toBeNull()
  })

  test('超长单行不截断也不产生结构节点', () => {
    const long = 'X'.repeat(4000)
    const root = md(long)
    expect(root.querySelector('p.ws-plan-md-line')?.textContent).toBe(long)
  })

  test('渲染件自身不用 innerHTML／dangerouslySetInnerHTML（静态检索）', () => {
    const source = readFileSync(COMPONENT, 'utf8')
    for (const banned of ['dangerouslySetInnerHTML', 'innerHTML', 'insertAdjacentHTML', 'document.write']) {
      expect(source, `MarkdownLite.tsx 出现 ${banned}`).not.toContain(banned)
    }
    // 下限：本件确实在产 DOM，检索面不是空文件造成的恒真
    expect(source).toContain('ws-plan-md-heading')
  })
})

/**
 * 两侧读数（1114 §4 假绿面第 4 条）：类名集合从组件源码现读复算，不写死清单；
 * 样式表里缺任一条规则即红——1106 的 `.settings-agents-callable*` 缺陷就是「类名有、CSS 零规则」。
 */
describe('MarkdownLite 类名两侧读数（1114 AC-20 附带判据）', () => {
  test('组件用到的每枚 ws-plan-md* 类名在 workspace.css 都有规则', () => {
    const source = readFileSync(COMPONENT, 'utf8')
    const css = readFileSync(CSS, 'utf8')
    /*
     * 全件扫 `ws-plan-md*` 形制，不按 `className=` 属性逐个解析：JSX 里 `className={`…${level}`}`
     * 的模板嵌了插值括号，属性级解析会漏掉 heading／check 两枚（漏报＝判据变弱）。
     * 代价是注释里提到的类名也会被要求一条 CSS 规则，那是**多加断言**、不是少加。
     */
    // `ws-plan-md-heading-${level}` 这类模板尾巴会被扫成以 `-` 结尾的残形，不是类名，剔掉
    const used = [...new Set([...source.matchAll(/ws-plan-md[a-z0-9-]*/g)].map((m) => m[0]))]
      .filter((cls) => !cls.endsWith('-'))
      .sort()
    expect(used.length, '类名集合过小意味着检索面塌了，判据不得静默空转').toBeGreaterThanOrEqual(14)
    for (const cls of ['ws-plan-md-heading', 'ws-plan-md-item', 'ws-plan-md-code', 'ws-plan-md-quote', 'ws-plan-md-rule', 'ws-plan-md-link']) {
      expect(used, `组件未再使用 ${cls}`).toContain(cls)
    }
    for (const cls of used) {
      // 带类名边界的匹配：`.{cls}` 的子串写法会被 `.ws-plan-md-ruleZZZ` 这种改名糊过去
      const pattern = new RegExp('\\.' + cls + '(?![A-Za-z0-9_-])')
      expect(css, `workspace.css 缺 .${cls} 规则`).toMatch(pattern)
    }
  })

  test('代码块与分割线各有非零排版属性，防「规则在场但形制塌了」', () => {
    const css = readFileSync(CSS, 'utf8')
    const ruleBody = (selector: string): string => {
      const at = css.indexOf(`\n${selector} {`)
      if (at < 0) throw new Error(`workspace.css 没有以 ${selector} 开头的规则行`)
      const close = css.indexOf('}', at)
      return css.slice(at + 1, close)
    }
    expect(ruleBody('.ws-plan-md-code')).toContain('white-space: pre')
    expect(ruleBody('.ws-plan-md-code')).toContain('font-family: var(--font-mono)')
    expect(ruleBody('.ws-plan-md-quote')).toContain('border-left')
    expect(ruleBody('.ws-plan-md-rule')).toContain('border-top')
    expect(ruleBody('.ws-plan-md-link')).toContain('text-decoration: underline')
  })
})

describe('计划卡改用共享件（1114 AC-22 回归）', () => {
  function renderPlan(body: string) {
    render(
      <SessionPlanCard
        plan={{
          kind: 'plan',
          id: 'plan-sess-1',
          time: '12:00',
          runId: 'run-1',
          title: '海报计划',
          planning: false,
          body,
          review: 'pending',
          phase: 'review',
          total: 0,
          done: 0,
          steps: [],
          derivedFromSeq: 5,
        }}
        watermark={5}
        onSave={() => {}}
        onSubmit={() => {}}
        onOpenReview={() => {}}
      />,
    )
    return screen.getByTestId('plan-markdown')
  }

  test('data-testid 与 ws-plan-md 容器类名不变，四种既有形制逐字同形', () => {
    const root = renderPlan('# 海报计划\n\n- [ ] 收集参考\n- [x] 定色调\n- 参考图\n一段普通正文')
    expect(root.className).toBe('ws-plan-md')
    expect(root.querySelector('p.ws-plan-md-heading.ws-plan-md-heading-1')?.textContent).toBe('海报计划')
    expect([...root.querySelectorAll('div.ws-plan-md-check')].map((n) => n.className)).toEqual([
      'ws-plan-md-check',
      'ws-plan-md-check is-done',
    ])
    const items = root.querySelectorAll('p.ws-plan-md-item')
    expect(items).toHaveLength(1)
    expect(items[0]?.textContent).toBe('· 参考图')
    const line = root.querySelector('p.ws-plan-md-line')
    expect(line?.textContent).toBe('一段普通正文')
    // 计划卡正文没有词形时，段落子节点仍是单个文本节点（抽取前即如此）
    expect(line?.innerHTML).toBe('一段普通正文')
  })

  test('计划卡里的新形制同样生效，但限高滚动盒仍属计划卡', () => {
    const root = renderPlan('# 题\n> 引\n1. 步\n---\n**粗**')
    expect(root.querySelector('p.ws-plan-md-quote')?.textContent).toBe('引')
    expect(root.querySelector('p.ws-plan-md-item-ordered')?.textContent).toBe('1. 步')
    expect(root.querySelectorAll('hr.ws-plan-md-rule')).toHaveLength(1)
    expect(root.querySelector('strong.ws-plan-md-strong')?.textContent).toBe('粗')
    const css = readFileSync(CSS, 'utf8')
    const at = css.indexOf('\n.ws-plan-md {')
    expect(css.slice(at, css.indexOf('}', at))).toContain('max-height: 210px')
  })
})
