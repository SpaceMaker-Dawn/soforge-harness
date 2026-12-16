/**
 * 1110 连带 · 包侧间距补回锁（缺陷形制：类名/结构在包侧齐全，宿主里却读不到间距）。
 *
 * 真机取证件（2026-12-16，仓外探针，daylight／ironcore 两档同形）：`styles/theme.css` 的
 * `* { margin: 0; padding: 0 }` 是**未分层**声明，压过 `soforge-design` 全表的分层规则
 * （该表首行 `@layer so-tokens, so-base, so-components`）⇒ 包侧 `.so-popover{padding:5px}` 与
 * `.so-option{padding:6px 8px}` 在本仓 computed 值恒为 `0px`，档名贴面板左边、✓ 贴右边、
 * 两行说明的第二行贴面板下沿、选中档底纹整块铺到边。修复＝在同一张未分层的 `desktop.css` 末尾按包侧
 * 原值补回：下拉两处内衬＋行距＋✓ 位、可搜索位外边距（`margin: 6px` 被压掉而 `width: calc(100% - 12px)`
 * 仍在，输入框贴左上、右侧空 12px）、「连接」页 tab 状态胶囊内衬（真机 `.so-tab__badge` 四边 computed 0）。
 *
 * 判据分三层，缺任一层都不算修好（对应 1109 `.settings-agents-callable*` 那条「类名有、规则 0」教训）：
 * ① 选择器有规则；② 规则里有该属性；③ 值为非零 px（「保留规则但把内衬清零」必须红）。
 * 另加一条取胜前提锁：本仓自有样式表不得改用 `@layer` 包裹，否则未分层 reset 又能稳压回来。
 */

import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const CSS = join(ROOT, 'apps/desktop/src/renderer/src/styles/desktop.css')
const THEME_CSS = join(ROOT, 'apps/desktop/src/renderer/src/styles/theme.css')
const MAIN_TSX = join(ROOT, 'apps/desktop/src/renderer/src/main.tsx')

function css(): string {
  return readFileSync(CSS, 'utf8')
}

/** 取「整行以该选择器开头」的规则体；写成行首匹配是为了不把注释里的同名字符串当规则。 */
function ruleBody(source: string, selector: string): string {
  const needle = `\n${selector} {`
  const at = source.indexOf(needle)
  if (at < 0) throw new Error(`desktop.css 没有以 ${selector} 开头的规则行`)
  const close = source.indexOf('\n}', at)
  if (close < at) throw new Error(`${selector} 规则未闭合`)
  return source.slice(at + needle.length, close)
}

function declaredPx(source: string, selector: string, prop: string): number[] {
  const body = ruleBody(source, selector)
  const re = new RegExp(`(^|;|\\n)\\s*${prop.replace(/-/g, '\\-')}\\s*:\\s*([^;\\n]+)`, 'm')
  const hit = body.match(re)
  if (!hit) throw new Error(`${selector} 规则里没有 ${prop} 声明`)
  return [...hit[2].matchAll(/(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
}

describe('1110 连带：包侧间距已按原值补回', () => {
  test('四条选择器各有规则，且内衬为非零 px（下限锁住包侧原值）', () => {
    const source = css()
    expect(declaredPx(source, '.so-select__menu', 'padding')).toEqual([5])
    const option = declaredPx(source, '.so-select__menu .so-option', 'padding')
    expect(option.length).toBeGreaterThanOrEqual(2)
    expect(Math.min(...option)).toBeGreaterThanOrEqual(6)
    expect(Math.max(...option)).toBeGreaterThanOrEqual(8)
    expect(declaredPx(source, '.so-select__menu .so-option__body', 'row-gap')).toEqual([1])
  })

  test('✓ 位钉成不参与收缩（包侧对 `.so-option__check` 零规则）', () => {
    const body = ruleBody(css(), '.so-select__menu .so-option__check')
    expect(/(^|;|\n)\s*flex\s*:\s*none/.test(body), '缺少 flex: none').toBe(true)
  })

  test('可搜索位与 tab 胶囊的内衬/外边距同为非零 px', () => {
    const source = css()
    expect(declaredPx(source, '.so-select__menu .so-select__search', 'margin')).toEqual([6])
    const badge = declaredPx(source, '.so-tab__badge', 'padding')
    expect(badge.length).toBeGreaterThanOrEqual(2)
    expect(Math.min(...badge)).toBeGreaterThanOrEqual(1)
  })

  test('取胜前提：本仓自有样式表未改用 @layer 包裹，补丁仍压得住包侧', () => {
    // 未分层的作者声明在任何特异性上都压过分层声明；一旦 app 侧也进 @layer，`* { padding: 0 }` 一族
    // 与包侧的层内规则谁赢就只取决于层序，本批修复会静默失效。
    expect(css()).not.toMatch(/^\s*@layer\s/m)
    expect(readFileSync(THEME_CSS, 'utf8')).toMatch(/\*\s*\{[^}]*padding:\s*0/)
  })

  test('装载前提：desktop.css 在渲染层入口被引入（补丁靠它进产物）', () => {
    const imports = readFileSync(MAIN_TSX, 'utf8').split('\n').filter((l) => l.includes('styles/'))
    expect(imports.some((l) => l.includes('styles/desktop.css')), 'main.tsx 未引入 desktop.css').toBe(true)
  })
})
