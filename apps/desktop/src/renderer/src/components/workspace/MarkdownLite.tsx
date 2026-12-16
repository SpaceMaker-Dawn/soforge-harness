import type { ReactNode } from 'react'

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
