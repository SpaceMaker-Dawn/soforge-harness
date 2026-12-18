import type { CSSProperties, ReactNode } from 'react'

/**
 * 1114 I-12：助手正文与计划卡共用的极简 Markdown 渲染腿（由 `SessionPlanCard.tsx` 的 `PlanMarkdown` 抽成）。
 *
 * 纯文本 → ReactNode，零运行时依赖、不解析原始 HTML、不引第三方库：模型正文里出现的
 * `<script>` 或 `javascript:` 链接只会成为字面文本，不会成为可执行元素。
 *
 * 类名沿用计划卡那套 `ws-plan-md-*` 词表（1114 AC-22 要求计划卡形制逐字不变），
 * 它是「这套排版词表」的历史名，不是「只给计划卡用」的作用域名；容器盒型由消费方自己的
 * 根类名决定——`.ws-plan-md` 那条规则带滚动上限，正文气泡因此不能挂它。
 */

export interface MarkdownLiteProps {
  body: string
  /** 容器类名：计划卡传 `ws-plan-md`（限高滚动盒），会话正文传自己的气泡内层类名 */
  className?: string
  testId?: string
}

const HEADING_RE = /^(#{1,3})\s+(.+)$/
const CHECK_RE = /^\s*[-*]\s+\[([ xX])\]\s+(.*)$/
const BULLET_RE = /^\s*[-*]\s+(.+)$/
const ORDERED_RE = /^\s*(\d{1,3})[.)]\s+(.+)$/
const QUOTE_RE = /^\s*>\s?(.*)$/
const RULE_RE = /^\s*(?:[-*_][ \t]*){3,}$/
const FENCE_RE = /^\s*(?:```|~~~)\s*([A-Za-z0-9+#._-]*)$/
/** 只认 http(s)／mailto 三种协议；其余（含 `javascript:`、协议相对、站内相对路径）一律退回字面文本 */
const SAFE_LINK_RE = /^(?:https?:\/\/|mailto:)/i
/** 表格分隔行：`|---|:--:|---:|`，每列至少一个连字符，冒号管对齐 */
const TABLE_DELIM_RE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/

/**
 * 行内词形：粗体优先，其次斜体、行内码、链接；嵌套只放开一层（`**a *b* c**`）。
 * 存源码而不是带 `g` 的字面量——递归调用会共用同一枚正则的 `lastIndex`，把外层的扫描位置带走。
 */
const INLINE_SOURCE =
  "\\*\\*(?!\\s)(.+?)(?<!\\s)\\*\\*|\\*(?!\\s)([^*\\n]+?)(?<!\\s)\\*|`([^`\\n]+)`|\\[([^\\]]*)\\]\\(([^)\\s]+)\\)"

function inlineNodes(text: string, strongAllowed: boolean): ReactNode[] {
  const nodes: ReactNode[] = []
  const scanner = new RegExp(INLINE_SOURCE, 'g')
  let cursor = 0
  let match = scanner.exec(text)
  while (match) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index))
    const raw = match[0]
    // 未参与的分组运行期是 undefined（`RegExpExecArray` 的类型不反映这一点），逐枚显式标出
    const bold = match[1] as string | undefined
    const italic = match[2] as string | undefined
    const code = match[3] as string | undefined
    const label = match[4] as string | undefined
    const href = match[5] as string | undefined
    if (bold !== undefined && strongAllowed) {
      const inner = inlineNodes(bold, false)
      nodes.push(
        <strong key={`${match.index}-b`} className="ws-plan-md-strong">
          {inner.length === 1 ? inner[0] : inner}
        </strong>,
      )
    } else if (italic !== undefined) {
      nodes.push(
        <em key={`${match.index}-i`} className="ws-plan-md-em">
          {italic}
        </em>,
      )
    } else if (code !== undefined) {
      nodes.push(
        <code key={`${match.index}-c`} className="ws-plan-md-code-inline">
          {code}
        </code>,
      )
    } else if (label !== undefined && href !== undefined && SAFE_LINK_RE.test(href)) {
      nodes.push(
        <a
          key={`${match.index}-a`}
          className="ws-plan-md-link"
          href={href}
          target="_blank"
          rel="noreferrer noopener"
        >
          {label.length ? label : href}
        </a>,
      )
    } else {
      nodes.push(raw)
    }
    cursor = match.index + raw.length
    match = scanner.exec(text)
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return nodes
}

/** 无词形命中时返回原串，计划卡的纯文本行因此与抽取前逐字同形 */
function inlineText(text: string): ReactNode {
  const nodes = inlineNodes(text, true)
  return nodes.length === 1 ? nodes[0] : nodes
}

/**
 * 管道表格（GFM）：只在「表头行含 `|` 且紧随其后的分隔行成立」时按表格收，否则两行都退回普通段落——
 * 模型正文里的表格是交付物的一部分，摊成 `|---|---|` 字面串等于没排版。
 */
type CellAlign = 'left' | 'center' | 'right'

/** 拆一格：去掉首尾竖线，`\|` 当字面竖线而不是列分隔 */
function splitCells(line: string): string[] {
  let text = line.trim()
  if (text.startsWith('|')) text = text.slice(1)
  if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1)
  const cells: string[] = []
  let buffer = ''
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '\\' && text[index + 1] === '|') {
      buffer += '|'
      index += 1
      continue
    }
    if (char === '|') {
      cells.push(buffer.trim())
      buffer = ''
      continue
    }
    buffer += char
  }
  cells.push(buffer.trim())
  return cells
}

/** 返回 `null` 表示这不成表；列数少于 2 同样不算表，`---` 那条分割线留给 `RULE_RE` */
function tableAlignsOf(
  headerLine: string,
  delimLine: string | undefined,
): (CellAlign | undefined)[] | null {
  const text = (delimLine ?? '').trim()
  if (!headerLine.includes('|') || !text.includes('|')) return null
  if (!TABLE_DELIM_RE.test(text)) return null
  const cells = splitCells(text)
  if (cells.length < 2) return null
  return cells.map((cell) => {
    const left = cell.startsWith(':')
    const right = cell.endsWith(':')
    if (left && right) return 'center'
    if (left) return 'left'
    if (right) return 'right'
    return undefined
  })
}

function alignStyle(align: CellAlign | undefined): CSSProperties | undefined {
  return align ? { textAlign: align } : undefined
}

function tableNode(
  header: string[],
  body: string[][],
  aligns: (CellAlign | undefined)[],
  key: number,
): ReactNode {
  // 列数取表头与分隔行的较大值：GFM 允许表头少写一格，缺的补空、多的丢掉，不让行错位
  const width = Math.max(header.length, aligns.length)
  const shape = (cells: string[]): string[] => Array.from({ length: width }, (_, i) => cells[i] ?? '')
  return (
    <div key={`t${key}`} className="ws-plan-md-table-wrap">
      <table className="ws-plan-md-table">
        <thead>
          <tr>
            {shape(header).map((cell, i) => (
              <th key={i} className="ws-plan-md-th" style={alignStyle(aligns[i])} scope="col">
                {inlineText(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((cells, rowIndex) => (
            <tr key={rowIndex}>
              {shape(cells).map((cell, i) => (
                <td key={i} className="ws-plan-md-td" style={alignStyle(aligns[i])}>
                  {inlineText(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function MarkdownLite({ body, className, testId }: MarkdownLiteProps) {
  const rows: ReactNode[] = []
  const lines = body.split(/\r?\n/)
  let index = 0
  while (index < lines.length) {
    const line = lines[index] ?? ''
    const fence = FENCE_RE.exec(line)
    if (fence) {
      const collected: string[] = []
      index += 1
      // 未闭合围栏按字面收到行尾——不静默丢段，也不把内部标记二次解析
      while (index < lines.length && !FENCE_RE.test(lines[index] ?? '')) {
        collected.push(lines[index] ?? '')
        index += 1
      }
      if (index < lines.length) index += 1
      rows.push(
        <pre key={`f${index}`} className="ws-plan-md-code" data-lang={fence[1] || undefined}>
          <code>{collected.join('\n')}</code>
        </pre>,
      )
      continue
    }
    const trimmed = line.trimEnd()
    const aligns = tableAlignsOf(trimmed, lines[index + 1])
    if (aligns) {
      const header = splitCells(trimmed)
      const body: string[][] = []
      let cursor = index + 2
      // 收到第一个不含竖线的行为止（空行同样终止），不吞掉表格后面的正文
      while (cursor < lines.length && (lines[cursor] ?? '').includes('|')) {
        body.push(splitCells(lines[cursor] ?? ''))
        cursor += 1
      }
      rows.push(tableNode(header, body, aligns, index))
      index = cursor
      continue
    }
    if (trimmed.trim()) {
      const heading = HEADING_RE.exec(trimmed.trim())
      if (heading) {
        const level = heading[1]!.length
        rows.push(
          // 标签沿用计划卡的 `<p>`（AC-22 要求形制不变），标题语义靠 ARIA 补：这样 `getByRole('heading')` 拿得到
          <p
            key={index}
            className={`ws-plan-md-heading ws-plan-md-heading-${level}`}
            role="heading"
            aria-level={level}
          >
            {inlineText(heading[2]!)}
          </p>,
        )
      } else if (RULE_RE.test(trimmed)) {
        rows.push(<hr key={index} className="ws-plan-md-rule" />)
      } else {
        const check = CHECK_RE.exec(trimmed)
        if (check) {
          const done = check[1]!.toLowerCase() === 'x'
          rows.push(
            <div key={index} className={`ws-plan-md-check${done ? ' is-done' : ''}`}>
              <span className="ws-plan-md-box" aria-hidden="true">{done ? '✓' : ''}</span>
              <span>{check[2]}</span>
            </div>,
          )
        } else {
          const quote = QUOTE_RE.exec(trimmed)
          const bullet = BULLET_RE.exec(trimmed)
          const ordered = ORDERED_RE.exec(trimmed)
          if (quote) {
            rows.push(
              <p key={index} className="ws-plan-md-quote">
                {inlineText(quote[1]!)}
              </p>,
            )
          } else if (bullet) {
            rows.push(
              <p key={index} className="ws-plan-md-item">
                {'· '}
                {inlineText(bullet[1]!)}
              </p>,
            )
          } else if (ordered) {
            rows.push(
              <p key={index} className="ws-plan-md-item ws-plan-md-item-ordered">
                {`${ordered[1]}. `}
                {inlineText(ordered[2]!)}
              </p>,
            )
          } else {
            rows.push(
              <p key={index} className="ws-plan-md-line">
                {inlineText(trimmed)}
              </p>,
            )
          }
        }
      }
    }
    index += 1
  }
  return (
    <div className={className} data-testid={testId}>
      {rows}
    </div>
  )
}
