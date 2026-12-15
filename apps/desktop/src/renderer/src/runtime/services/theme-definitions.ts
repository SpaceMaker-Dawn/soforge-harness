import { createTheme, type SoThemeDefinition, type SoThemeName } from 'soforge-design'
import { themeModeOf, themeStyles, type ThemeStyle } from './theme'

/**
 * 1104 · soforge-design 主题注册面（`I-01`~`I-05`）。
 *
 * app 的皮肤事实源仍是 `theme.ts` 的 `themeStyles` 与 `localStorage['theme-style']`（短名），
 * 本模块只负责把短名映射成注册名并把令牌钉回仓内签样值：
 *
 * - `I-02` 自定义名必须避让包保留名 `PRESET_THEMES = ['ironcore','nexus','daylight']`，
 *   故加 `sf-` 前缀（`createTheme` 对保留名直接抛错）。
 * - `I-03` `extends` 决定包写进 `data-theme-style` 的值（`theme.js` 的
 *   `styleTheme = definition?.extends ?? currentTheme`），所以 app 五张样式表里的
 *   `[data-theme-style='ironcore'|'nexus'|'daylight']` 挂点零改动。
 * - `I-05`/D-03 `soforge-design@0.3.0` 相对仓内签样改值的令牌全部经 `tokens` 钉回。
 *   差集由迁出前的仓内包 tokens.css（`ui/react-ui`，本批已删）与 `soforge-design/dist/tokens.css`
 *   按皮肤档位合成后逐枚比对得到，并用包自己的 `getPresetVars()` 运行时读数交叉验证。
 *   只列「观感差异」，不含纯 `var(--ui-*)` → `var(--so-*)` 的前缀替换项。**取值有差但无人消费的令牌
 *   不钉**：`--so-focus-ring` 在差集内、包侧 0 消费点，1104 第五轮起摘钉（见 `nexus` 档那条）。
 *   名单的测试侧对照在 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的
 *   `EXPECTED_PIN_NAMES`（摘错一枚即红），枚数口径以该表现读为准，不写进文档当固定数。
 */
export const SF_THEME_PREFIX = 'sf-'

/** 迁出前 `ui/react-ui/src/styles/tokens.css` 的签样值；键为包令牌名。 */
const SF_TOKEN_PINS: Record<ThemeStyle, Record<string, string>> = {
  // 档位 ironcore + dark
  ironcore: {
    '--so-color-success': '#27ae60',
    '--so-color-danger': '#c0392b',
    '--so-color-on-overlay': '#fff',
    '--so-shadow-card-hover': 'inset 0 2px 8px rgb(0 0 0 / 40%), 0 0 12px rgb(240 160 48 / 15%)',
    '--so-shadow-button-hover':
      '0 4px 12px rgb(0 0 0 / 50%), inset 0 1px 0 rgb(255 255 255 / 20%), 0 0 22px rgb(240 160 48 / 30%)',
  },
  // 档位 nexus + dark
  nexus: {
    '--so-color-danger': '#ef4444',
    '--so-color-on-overlay': '#fff',
    '--so-shadow-card-hover': '0 0 15px rgb(0 240 255 / 12%)',
    '--so-shadow-button': '0 0 10px rgb(0 240 255 / 20%)',
    '--so-shadow-button-hover': '0 0 20px rgb(0 240 255 / 35%), 0 0 40px rgb(0 240 255 / 10%)',
    // `--so-focus-ring` 已摘钉（1104 第五轮）：包侧只有定义、没有消费点——`dist/tokens.css` 定义 4 处、
    // `dist/preset-tokens.js` 定义 6 处都不算消费，把该令牌的取用形制（`var(` 加令牌名）在包两张表、
    // `dist/styles.css`、app 六张样式表与 `apps/desktop/src` 全域去注释后数得 **0 命中**（复算口径：
    // `var\(\s*--so-focus-ring` 的字面命中数，包侧与 app 侧同为 0）；真机焦点环外观由包侧
    // `outline: 2px solid var(--so-color-focus)` 承担。钉一个没人读的令牌等于留一条假签样。
  },
  // 档位 daylight（包侧 daylight 恒 light，与 themeModeOf('daylight') 一致）
  daylight: {
    '--so-color-primary': '#0e7490',
    '--so-color-primary-hover': '#0b5c73',
    '--so-color-primary-active': '#084c60',
    '--so-color-focus': '#0e7490',
    '--so-color-success': '#15803d',
    '--so-color-warning': '#b45309',
    '--so-color-danger': '#dc2626',
    '--so-color-info': '#0e7490',
    '--so-shadow-button-hover': '0 6px 16px rgb(14 116 144 / 18%)',
  },
}

/** app 皮肤短名 → 包注册名（`I-04` 的旧值映射，在值进 provider 之前完成）。 */
export function soThemeNameOf(style: ThemeStyle): SoThemeName {
  return `${SF_THEME_PREFIX}${style}`
}

/** 皮肤短名 → 注册名反查（供断言与走查使用）。 */
export const SF_THEME_BY_STYLE: ReadonlyMap<ThemeStyle, SoThemeName> = new Map(
  (Object.keys(SF_TOKEN_PINS) as ThemeStyle[]).map((style) => [style, soThemeNameOf(style)]),
)

export const SF_THEME_DEFINITIONS: readonly SoThemeDefinition[] = (
  Object.keys(SF_TOKEN_PINS) as ThemeStyle[]
).map((style) =>
  createTheme({
    name: soThemeNameOf(style),
    extends: style,
    mode: themeModeOf(style),
    tokens: SF_TOKEN_PINS[style],
  }),
)

export const SF_REGISTERED_THEME_NAMES: readonly SoThemeName[] = SF_THEME_DEFINITIONS.map(
  (definition) => definition.name,
)

let themeGuardDone = false

/**
 * `Q-03`：未注册主题名在包侧是静默回落（`SoThemeName = SoTheme | (string & {})` 吃任意串，
 * `findTheme` 未命中不报错，令牌整体退回包内置值）。这里只在开发期跑一次，把静默轴变成可见失败；
 * 生产不加守卫。`E-05` 由上游补校验面后本函数与调用点一并删除。
 *
 * 形参只为让三条判据的可测性存在（默认值即生产调用面），不是给业务开注册口子。
 *
 * 三查在生产口径（不传形参）下的效力并不相同，别把它们都当护栏（第四轮现读，逐条实测）：
 * - **第一查是唯一的真护栏**：`themeStyles` 新增一枚皮肤而 `SF_TOKEN_PINS` 漏配注册名即红，
 *   静默回落包内置值正是 `E-05` 描述的失败形制。
 * - 第二查恒假：注册名一律由 `soThemeNameOf` 生成（`sf-` 前缀），`name === extends` 在默认表下
 *   不可能成立，只有注进脏表（`tests/renderer/soforge-theme-dom.test.tsx` 的 `fake({name:'nexus'})`）
 *   才咬得住——它是给「将来有人手写注册名」准备的，不守当前生产路径。
 * - 第三查恒真：默认表的 `extends` 就是 `SF_TOKEN_PINS` 的键集（表由该键集 `map` 生成），
 *   自反成立；同样只有注入表能触发。
 */
export function assertThemeSurface(
  definitions: readonly SoThemeDefinition[] = SF_THEME_DEFINITIONS,
): void {
  if (themeGuardDone) return
  themeGuardDone = true
  const registered = new Set<string>(definitions.map((definition) => definition.name))
  const missing = themeStyles
    .map((style) => style.id)
    .filter((style) => !registered.has(soThemeNameOf(style)))
  if (missing.length > 0) {
    throw new Error(
      `[soforge-design] 皮肤未在 SF_THEME_DEFINITIONS 注册，主题令牌会静默回落包内置值：${missing.join(', ')}`,
    )
  }
  for (const definition of definitions) {
    // 默认表下恒假（见函数头：`name` 由 `soThemeNameOf` 生成，必带 `sf-` 前缀）
    if (definition.name === definition.extends) {
      throw new Error(`[soforge-design] 自定义主题名与包保留名撞车：${definition.name}`)
    }
    // 默认表下恒真（注册表由 `SF_TOKEN_PINS` 的键集生成，`extends` 必在其中）
    if (!(Object.keys(SF_TOKEN_PINS) as string[]).includes(definition.extends)) {
      throw new Error(`[soforge-design] 主题 ${definition.name} 的 extends 缺少签样令牌表`)
    }
  }
}

/** 测试与走查用：重置一次性守卫。 */
export function resetThemeSurfaceGuard(): void {
  themeGuardDone = false
}
