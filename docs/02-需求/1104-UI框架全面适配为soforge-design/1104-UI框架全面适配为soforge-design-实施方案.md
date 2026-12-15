# 1104 UI框架全面适配为soforge-design — 实施方案

| 项 | 值 |
| --- | --- |
| 需求号 | 1104 |
| 需求名 | UI框架全面适配为soforge-design |
| 状态 | **已收口（2026-12-15 Leader 范围放行）**：P0~P7 已落码并入库（实施提交 `e4fd217`／`a4ab55b`／`bc501d9`／`3dfc76c`＋收口提交 `8a2bb94` 等）；终态 28 条＝通过 25／客观不可执行腿 3／部分通过 0／失败 0／未执行 0（见方案验收 §6）；`AC-20`／`AC-21` 收口文档补偿落盘（方案评估 §6.4），`P5` 原字面未逐字成立已登记为已接受的提交形态偏差；未执行项（真机 T6 全条件、`1101a AC-12`、GAP-07）保持未执行登记；v6 仍未冻结（待用户授权改版本行）；OPEN-09 仍待授权。历史：第二轮实施棒已完成 P0~P2 与 P4~P5 的静态可判面，P3 走「改写」分支 |
| 关联文档 | [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md) · [方案评估](1104-UI框架全面适配为soforge-design-方案评估.md) · [方案验收](1104-UI框架全面适配为soforge-design-方案验收.md) · [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md) |
| 本棒边界 | 只写文档面。§3 表里的行号、增删数都是**给实施棒的口径**，不是本棒的改动 |
| 证据来源 | 第一轮：npm 包解包件、仓内包样式表、app 五张样式表、`apps/desktop/src/renderer/src` 源面的 `node` 现读。第二轮：同面对**落码后工作树**的现读 + 基线提交 `8ce3198` 的 `git show` 对照 |
| 第二轮修订 | 实施棒已落码（`ui/` 整目录 66 文件删除，新增 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts`、`apps/desktop/src/renderer/src/styles/soforge-patch.css` 与四枚 `apps/desktop/tests/renderer/soforge-*.test.tsx`）。本棒据此回改 §2.4 分桶现态、§3 新增 `I-31` 与 `I-05`/`I-18` 口径、§4 新增 `E-09`/`E-10`、§6 阶段落点、§7 复算命令。**更正一律写成「原口径 → 现复算 → 成因」，历史读数不抹**；逐条汇总见方案评估 §6.2b（首轮那批仍在 §6.2） |

---

## 1. 实施总则

### 1.1 适配阶梯

| 档 | 名称 | 成立条件 | 落点 |
| --- | --- | --- | --- |
| ① | 框架原生扩展面 | 能用组件 parts（`classNames` / `styles`）、主题注册（`createTheme` + `themes`）、令牌（`--so-*`）、浮层 props（`container` / `lockScroll` / `zIndex`）表达，**且该 prop / part / API 在解包件类型定义里实测存在** | 改调用方 TS/JSX，不改 app CSS |
| ② | 项目内 CSS 覆盖 | ① 的四条子判据逐一不成立，且需求可由宿主样式表达（§2.2 的四种失败形态之一） | 改 app 五张样式表 |
| ③ | 记录 + app 内临时自实现 + 进扩展清单 | 框架无对应表达面，且宿主修复不可持续（依赖包内部实现），或修的是包自身缺陷 | app 内独立补丁文件 + §4 条目 |
| 死面 | 不迁移、只登记 | 迁出前后都无生产者，或该需求属产品行为（不在依赖替换射程） | 只写文档 |

归级动作**不可逆**：一旦留在 tier②，就不会有人再回去抬到 tier①；一旦写成 tier① 但那个 prop 不存在，实施会卡住而文档不会响。所以 §3 的「归级依据」列一律指向本轮实测的符号或读数，不指向 README 措辞。

### 1.2 本轮实证到的框架扩展面（决定全表归级的地基）

| 面 | 实测结论 |
| --- | --- |
| parts | **只有 5 枚组件**接受 `SoStyleProps`：`SoButton`(3 键) `SoInput`(9) `SoSelect`(16) `SoTable`(14) `SoModal`(8)，合计 50 键。`SoDrawer` `SoTabs` `SoSwitch` `SoDropdown` `SoTextarea` `SoSteps` `SoPagination` `SoMessageHost` **均无 parts** |
| 合并次序 | 库类 → `className` → `classNames[part]`；`styles[part]` 写在库自带 inline **之后**，所以行内覆写得手；未点名 part 不发 `style` 属性（SSR 字节不变） |
| 主题 | `createTheme(input: SoThemeInput)`；`SoThemeInput` 有 `name` / `extends` / `mode` / `colors` / `tokens`；`PRESET_THEMES` 是 `readonly ["ironcore","nexus","daylight"]`；`SoThemeName = SoTheme \| (string & {})`（**吃任意字符串，未注册名静默回落**） |
| 属性握手 | 包写三枚：`data-theme-style` = `definition.extends ?? themeName`、`data-theme-mode`、`data-so-theme` = 主题名；另写行内 `color-scheme` |
| 令牌合并 | `resolveThemeVars` 的次序是 `{...derivedVars, ...input.tokens}`，且由 provider 写成**行内自定义属性**，行内压过 `@layer so-tokens` |
| 层叠 | 包两张表全在 `@layer so-tokens < so-base < so-components`；本仓 15 张样式表 `@layer` 声明 **0 处** |
| 浮层 z | `--so-z-dropdown` / `--so-z-modal` / `--so-z-message` 逐值为 60 / 80 / 100，与仓内同名 `--ui-z-*` **逐值相同** |
| 全局默认 | 无 Config / Defaults 类入口；`classNames` 只能逐实例 → **全局一致的视觉调整无法走 parts**（这是本表大量 tier② 行的共同依据，记 `E-02`） |

### 1.3 状态表达形制的落差（本表最容易被漏的一列）

包样式表里 `.is-*` 选择器命中 **0 处**；包的状态一律走 `data-*` / `aria-*` 属性或 BEM 修饰类。包 JS 只在 `SoSelect` 与 `SoDatePicker` 上发三枚 `is-` 类（`is-disabled` / `is-open` / `is-invalid`，共 8 处字面，本轮现读）。因此任何照抄仓内 `is-*` 形制的覆写，换包后**静默失效**。逐枚映射见 §5。

## 2. 决策表读法

### 2.1 列定义

| 列 | 写什么 |
| --- | --- |
| 编号 | `I-xx`，同时是实施顺序编号（§6 按阶段引用） |
| 改造点 | 一句话指到「哪个面的哪件事」，不指文件行号 |
| 现状锚 | 全路径 + 符号名（源码），或选择器原文（CSS）。**本批文档一律不写 `:行` 锚**——`check-doc-refs` 的 FILE_REF 会按行号复算，行号随改动漂移，写了就是给自己埋雷 |
| 归级 | ① / ② / ③ / 死面 |
| 归级依据 | tier① 必须给「实测存在于解包类型定义/样式表的符号或规则原文」；tier② 必须点名 §2.2 的哪条失败形态；tier③ 必须给 app 落点 + 对应 `E-xx` |
| 可复算判据 | 一条能跑出数的命令，或一次真浏览器读数。本仓 `@layer` 判据只能真浏览器（jsdom 不解析），见方案验收 §2.0 |
| 预计 app CSS 净增/净减 | §2.3 口径 |

### 2.2 tier② 的四种合法失败形态

只能引用这四条之一作为「为何 tier① 不可达」：

- **F1 无 part 键**：目标组件不接 `SoStyleProps`（本轮实证：drawer / tabs / switch / dropdown / textarea / steps / pagination / message-host 全族）；
- **F2 全局一致**：需求作用于所有调用点，而 `classNames` 是逐实例注入且包无全局默认注入口（`E-02`）；
- **F3 属性非令牌驱动**：要改的属性在包内写死，改令牌无效（本轮以 `var(--so-` 命中数逐属性核）；
- **F4 包缺陷**：错在包自己的 CSS，宿主只能覆（本批仅 `I-18` 一例）。

### 2.3 净增/净减行数的口径

| 项 | 口径 |
| --- | --- |
| 计量单位 | **物理行**（含块内声明行、含注释与空行），按「选择器起 ~ 声明块闭」区间累加；不用「规则条数」替代，条数会低估多行块 |
| 计量范围 | 仅 `apps/desktop/src/renderer/src/styles` 五张表；不含测试、不含 `ui/react-ui`（那是整包删除，不是覆写） |
| 行首偏移算法 | 逐字符数 `\n` 建行首表，**不用 `split(/\r?\n/)` 后累加长度**——app 五表是 CRLF，累加长度会每行少算一字节，文件后段的区间会集体塌到末行（本棒第一版就踩了，business 一度只测出 55 行，修正后 116 行） |
| 增/减的符号 | `−N` = 本行落地后可安全删除的物理行；`+N` = 本行新增的补丁物理行；`±0` = 纯改名或纯 TS 侧改动 |
| 不许出现 | 「感觉不多」「大约几十行」。数不出来就写「未复算，实施棒现读」并给命令 |

### 2.4 存量基线（本轮现读，作为所有增删的分母）

| 桶 | 定义 | 唯一类名 | 规则 | 物理行 | 处置 | 第二轮现读（落码后） |
| --- | --- | --- | --- | --- | --- | --- |
| A 组 | app CSS 命中**真包类名**（须在仓内包样式表里存在） | 66 | 254 | 1605 | 前缀切换，`I-09` | 命中 **0**（切换完成）。同集换成 `so-` 后现态 app 六表 `.so-*` 唯一 70 枚 / 241 处（选择器字面口径） |
| ├ A 可达 | 选择器落在 app 实际会渲染的族 | — | — | 1072 | 保留并改名 | 随 A 组一起切换，未删 |
| └ A 不可达 | 族在 app 无渲染点 | 32 | 75 | 533 | `I-13`（本批默认不删，`Q-01`） | **未删**，`Q-01` 仍未拍。这批规则改名后仍以包类名出现在表内（如 `.so-table.is-clickable tbody tr`、`.so-steps.is-clickable .ui-steps__inner`），读者会误认成包能力——见 §4 `E-08` |
| B 组 | 仓内包类在 npm 消失 | 0 | 0 | 0 | 无此风险 | 仍 0 |
| C 组 | app CSS 里的 `ui-*` **不是包类** | 87 | 200 | — | `I-10`（禁改；其中 85 枚 / 194 处运行源面无生产者） | 唯一 **87 不变**、处数 **200 → 192**。差额 −8 全部由 `I-06` 删 `business` 带走：`ui-btn` 7→6、`ui-btn--primary` 11→8、`ui-btn--secondary` 6→4、`ui-table--sm` 4→2（其余 83 枚处数逐枚不变）。**不是改名波及** |
| `is-*` 混编 | A 组里带包从未发出的状态类 | — | 15 | 93 | `I-14` | 走「改写选择器」分支而非删规则分支：`ui-kit.css` 的 `.is-` 字面 54→34（去注释口径），另四表不变（336→316 处 / 全目录）。现态 `.so-*` 与 `.is-*` 同现选择器 **19 条** = 13 条包确实发的三枚形制 + 6 条包从不发的形制（2 条 `is-soft` 是 app 自有节点、`I-14` 明示保留；4 条属上面那批不可达存量） |
| JSX 手写包类 | app TSX 里手写的包类名 | 6 | 81 处 | — | `I-11` | A 组残留 **0**。源面 `ui-*` 留档 **4 枚唯一 / 26 处**（裸 token 字面口径：`ui-control--sm` 19、`ui-scale` 3、`ui-modal__close` 3、`ui-kit` 1）；**第二轮自纠：这 4 枚里有 2 枚根本不是类名**——`ui-kit` 与 `ui-scale` 命中的是文件名（`import './styles/ui-kit.css'`、`./services/ui-scale`），按「真类名残留」口径是 **2 枚 / 22 处**。同集把 `--ui-*` 自定义属性名也算进来是 **7 枚 / 31 处**（`ui-control--sm`×19、`ui-scale`×3、`ui-modal__close`×3、`ui-zoom`×3、`ui-kit`×1、`ui-color-danger`×1、`ui-color-warning`×1）——三个数都真，引用时必须带口径名（`FE-18`） |
| `--ui-*` 令牌 | app CSS 自定义属性 | 11 | 53 处 | — | `I-08` | **6 枚唯一 / 26 处**，剩余集与 `I-08` 预告的「保留 6 枚」逐枚吻合（`--ui-zoom`、`--ui-message-accent`、`--ui-message-duration`、`--ui-btn-height`、`--ui-btn-padding`、`--ui-btn-font-size`）；被改名的 5 枚带走 27 处 |
| `!important` | app CSS 全部 | 30 处 | 15 条 | — | 逐条判定 0 处命中包类名，`I-19` | 字面 30→31 处、去注释 29→**28** 处。差值构成：business 块带走 1 处真实声明，补丁表在注释里提了 2 处「不用 `!important`」。补丁表声明本体 `!important` = **0**（AC-10 的硬项） |
| `data-theme-style` | app 五表挂点 | 179 处（形制 = 属性选择器 `\[data-theme-style\s*=\s*["']?<皮肤名>`，任意引号；拆分 ironcore 122 / nexus 24 / daylight 14 / business 19，四值相加即 179） | — | — | `I-03` 令其零改动 | **160 处**（同形制，本棒第二轮复跑复现；去注释后 157）：business 那 19 处随 `I-06` 归零，其余三值 122 / 24 / 14 逐值未动 ⇒ `I-03` 的「属性面零改动」按预测形制成立。**本轮自纠**：本棒第二轮一度把该数改记为 161 / 基线 180，成因是换成了「`data-theme-style` 出现次数」口径而未标注（出现次数口径确为 180 → 161，注释内差额 4 处）；三形制（任意引号属性 179→160、出现次数 180→161、去注释 176→157）净减同为 **19 处**。**首轮读数本身无误，是本轮改写错，已按实测复原** |

**第二轮体量现读（同一目录、同一基线提交）**：五张表 `git diff --numstat 8ce3198` 为 desktop 58+/58−、theme 0+/27−、ui-kit 126+/208−、website 26+/26−、workspace 68+/68− ⇒ 五表净减 **109** 物理行；新增 `apps/desktop/src/renderer/src/styles/soforge-patch.css` 实测 3,624 字节 / **51 个换行**（`split('\n')` 口径 52 段；该表截至本轮仍是 untracked，numstat 取不到它，**原口径写的「50 行 / 目录净减 59 行」是早先代次的推导，现以换行实测替换**）；按整文件新增计入，六表目录净减 **58** 行。对照方案评估 §6.1 第一轮的默认档区间 −178 ~ −201：按五表 −109 计，比区间少 **69 ~ 92** 行；按六表 −58 计，少 **120 ~ 143** 行，成因见该节第二轮更正行。

## 3. 三级适配决策表（本批主交付）

31 行（编号 I-01 至 I-31；`I-31` 是第二轮补的弹窗遮罩行）。归级分布：**tier① 12 行 · tier② 11 行 · tier③ 4 行 · 死面/边界 4 行**；其中 I-06 记为「③→删除」、I-18 记为「② + ③ 记账」（两条都是双记，上面的分布按主档计数）。

> 第二轮口径变更：`I-05` 的钉回面从「43 枚」改成实测的 13 枚唯一 / 20 条声明；`I-18` 的 `pointer-events` 计数从 6 处更正为 8 条规则块；`I-28` 的六语实名把 `es-ES` 更正为 `de-DE`；新增 `I-31`（弹窗退场穿点，走 `SoModal` 的 `overlay` part = tier① 已接）。逐条更正登记在方案评估 §6.2b。**收口轮（第五轮）追加**：`I-05` 的 ① 口径（钉回面）随 `Q-09` 裁定落到 **12 枚唯一 / 19 条声明**（nexus 由 6 → 5）；② 口径（静态差集 74／63／30）本棒收口轮逐值复现，未变，见 §7 命令 1 注。

### 3.1 主题、令牌与皮肤（I-01 ~ I-08）

| 编号 | 改造点 | 现状锚 | 归级 | 归级依据（实测） | 可复算判据 | 预计 app CSS 净增/净减 |
| --- | --- | --- | --- | --- | --- | --- |
| I-01 | 三套皮肤改由框架主题注册表达 | `apps/desktop/src/renderer/src/runtime/services/theme.ts` 的 `applyTheme`（逐枚 `root.style.setProperty('--brand-*'…)`，末段 `root.dataset.themeStyle = styleId`）、同文件 `themeStyles` | ① | 解包件 `theme.d.ts` 的 `ThemeProviderProps.themes?: readonly SoThemeDefinition[]` 与 `theme-config.d.ts` 的 `createTheme` / `resolveThemeVars` 实测在场 | 真浏览器读 `document.documentElement.dataset.soTheme` 为 `sf-ironcore` 等注册名，且 `--so-color-primary` 等于签样值 | ±0（改 TS，不动 CSS） |
| I-02 | 自定义主题名用 `sf-` 前缀避让保留名（D-02） | `apps/desktop/src/renderer/src/runtime/services/theme.ts` 的 `ThemeStyle` 联合 | ① | `PRESET_THEMES = readonly ["ironcore","nexus","daylight"]`；`createTheme` 的 `NAME_RE` 放行 `sf-ironcore`（`^[a-z][a-z0-9-]{1,31}$/i`） | `node -e` 断言三枚注册名 ∉ 预设名集；`TOKEN_RE` / `UNSAFE_VALUE_RE` 对全部钉回键值 0 违规 | ±0 |
| I-03 | 皮肤挂点属性面零改动 | app 五表 `[data-theme-style='ironcore'\|'nexus'\|'daylight'\|'business']` 共 179 处（属性选择器任意引号形制；同集「出现次数」口径 180 → 现态 161，见 §2.4 同面值行） | ① | 包 `theme.js` 内 `const styleTheme = definition?.extends ?? currentTheme` 后 `root.setAttribute("data-theme-style", styleTheme)` —— **自定义主题下该属性承载 `extends`**，故注册 `{name:'sf-ironcore', extends:'ironcore'}` 时属性值仍是 `ironcore` | 全仓 `data-theme-style` 命中数改前改后同为 179（`business` 那 19 处随 `I-06` 归零，即 160） | **±0 —— 本行的全部价值就是让这 160 处不必改** |
| I-04 | `localStorage['theme-style']` 存量值一次性读旧值映射，不抬存储版本（D-02） | `apps/desktop/src/renderer/src/runtime/services/theme.ts` 的 `readStoredStyle`（读 `theme-style`） | ① | 包 `readStoredTheme` 谓词是 `isTheme(value) \|\| findTheme(themes, value)`：旧值 `ironcore` **会被当预设名收下**，随后 `findTheme` 取不到定义 → 令牌整体回落包内置值且全程无报错 | 对照实验：写旧值不映射时读 `--so-color-primary`（应等于包内置值 = 缺陷复现），加映射后应等于签样值 | ±0（新增 ≤6 行 TS） |
| I-05 | 包相对仓内改值的令牌钉回仓内签样值（D-03）。**原口径「43 枚」已弃用；钉回面第四轮为 13 枚唯一 / 20 条声明，收口轮（第五轮）起为 **12 枚唯一 / 19 条声明**** | `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 的 `SF_TOKEN_PINS`（落码事实）；比对基准是基线提交里的 `ui/react-ui/src/styles/tokens.css`（工作树已随 `ui/` 删除，只能 `git show 8ce3198:` 取） | ① | `SoThemeInput.tokens` 在场；`resolveThemeVars` 次序 `{...derivedVars, ...input.tokens}`；provider 写成行内自定义属性 → 行内压过 `@layer so-tokens` | 三枚口径必须分开报：**① 实施棒实际钉回**＝`SF_TOKEN_PINS` 收口轮现读 **12 枚唯一 / 19 条声明**（ironcore 5 / nexus 5 / daylight 9，`node` 数该对象的键；第四轮记的是 13 / 20 与 nexus 6，差值就是 `Q-09` 已裁定摘掉的 `--so-focus-ring`。复算命令是本表末列那枚 `'` 形制的正则，本棒收口轮原样复跑得 `19 条 / 12 枚`；**枚数的常驻对照面是 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的 `EXPECTED_PIN_NAMES`，摘错一枚即红**，本表只记当轮读数、不作固定数）；**② 本棒静态差集**（收口轮复算确认该口径**与钉表无关**：只比「基线合成值 vs 包返回值」，摘不摘钉都不改它——实测 `getPresetVars('nexus')` 的返回值里没有 `--so-focus-ring` 这一枚，而基线 nexus 侧值是 `#b45309`）＝基线 tokens.css 的 `:root` + 皮肤档合成值 vs 包 `getPresetVars(skin)` 返回值逐枚字符串比较：同名可比 49 枚/皮肤，字面不等 74 条（ironcore 32 / nexus 29 / daylight 13），剔纯前缀替换后观感不等 63 条（28 / 26 / 9）、唯一 30 枚；**③ 真机终值**＝未执行 | CSS ±0；TS 新增 `theme-definitions.ts`（HEAD `a4ab55b` 实测 118 个换行 / 5,277 字节，`wc -l` 口径；工作树第四轮现读 134 个换行 / 6,921 字节，**差值 16 行全是注释增补**、钉回表不变；**收口轮工作树现读 135 个换行 / 7,169 字节**，`git diff --numstat HEAD -- <该文件>` = 9/8——这一轮的差值是**删钉本身**（nexus 档声明行 1 行 + 注释改写），`a4ab55b` 侧的钉回表到本轮才第一次变化）。**第四轮另登记一枚**：nexus 档的 `--so-focus-ring` 按现读是**死钉**（包 dist 定义 10 处、`var()` 消费 0 处；app 六表定义 0 / 消费 0），处置待第四轮定论 → 需求清单 `Q-09`。**收口轮追记（用户已裁定删钉）**：该枚的声明行已自 nexus 档删除（该文件里 `--so-focus-ring` 字面剩 2 处、都在注释中），`EXPECTED_PIN_NAMES` 的 nexus 名单同步去掉该枚，并新增一条「钉值名单锁」用例（逐档名单确定，行内 `--so-*` 集与声明集双向相等）；该改动**已随本批第五轮提交入库**（取数时点 HEAD `3dfc76c` 侧仍是带钉的 20 / 13）|

> **`I-05` 的三枚数为什么会差**（第二轮新登记，引用本行必须连同这段一起读）：
> - **43 的来历**：任务书给定口径，本棒第一轮已在判据列标注「未逐枚复算」。第二轮本棒按两条静态口径都**取不出 43**——`ui/react-ui/src/styles/tokens.css` 与包 `dist/tokens.css` 的同名可比集是 49 枚，字面不等 16 枚，剔除纯 `--ui-`→`--so-` 前缀替换后观感不等 12 枚（单档 `:root` 口径）；把皮肤档 `html[data-theme-style=…]` 合成进来逐皮肤比是字面不等 74 条 / 观感不等 63 条 / 唯一 30 枚（ironcore 32→观感 28、nexus 29→观感 26、daylight 13→观感 9）。**43 落在两条口径之间且无法复算，本批弃用**。
> - **63 → 20 的成因**：静态观感差集中在包内置**调色板梯度**（`--so-color-bg-*`、`--so-color-text*`、`--so-color-border`、主色四级）。这些令牌在 app 屏幕上多数不由包供色：app 的六张样式表里 `var(--brand-` 引用 **261 处 / 被引用唯一 18 枚**，另有 **42 枚** `--brand-*` 是声明面唯一枚数（**第二轮自纠：首轮把这两个数写成「261 处 / 42 枚唯一」是口径混用——42 属声明面、18 属引用面，两者不可同报**）；`var(--so-` 只有 15 处 / 3 枚唯一（`--so-color-warning`、`--so-color-danger`、`--so-control-height`）。app 另有整族规则直接给包组件族声明背景或文字色：**原口径「79 条」本棒第二轮按三条判据都复算不出**，现读可复算的是 95 条（选择器含 `.so-` 子串且声明块含 `color`/`background` 字样，含 `border-color` 这类同根属性）/ 89 条（属性名严格锚 `(background|background-color|color)\s*:`）/ 40 条（89 条里取值来自 `var(--brand-*` 或 `var(--color-status-*` 的那批）。钉回表因此只取了「包组件自己消费、app 又没换色」的那 20 条。
> - **残余（未收口，第二轮时点）**：上面那句成因只在 **app 覆写面**成立。包样式表对调色板令牌的消费点是真实的（第二轮现读，口径 = 包 `dist/styles.css` 内声明块含 `var(<令牌>` 的规则块数：`--so-color-border` 47、`--so-color-text-secondary` 34、`--so-color-bg-surface` 16、`--so-color-primary` 62、`--so-color-text` 36。**自纠一条**：首轮该行写「`--so-color-text` 96 条规则」，96 实为 `--so-color-text*` **族合计**（`-text` 36 + `-text-secondary` 34 + `-text-tertiary` 26 = 96），单枚是 36 条；族合计与单枚是两个口径，不得同报。同表另有：包 `styles.css` 消费到的去重 `--so-*` 令牌 **58 枚**）——**app 那 89 条覆写（严格属性名口径）没覆盖到的包组件节点，未钉回的调色板差就是真视觉位移**。这一层静态判不了，只能按 AC-07 与 AC-17 的真机逐组件读数收口；本轮尚未执行。缺口枚数与拍板项见需求清单 `Q-07`。**收口注（2026-12-15）**：本段为第二轮时点现读（「残余（未收口）」「本轮尚未执行」均为当时状态）；收口后 AC-07 真机读数在册（`docs/test-evidence/1104-read-post-unpin-skins-1320.json`、`docs/test-evidence/1104-read-post-unpin-skins-1024.json`、`docs/test-evidence/1104-static-ac07-post-unpin.json`），AC-17 可达半通过、迁出前同格比对半为客观不可执行腿（方案验收 §1.1b），Q-07 已收口（需求清单 §8.2 Q-07 收口注与方案验收 §6.2）。
> - **存在性 / 命名轴（与实施棒的「解析终值不等 6 枚/皮肤、合计 18」吻合）**：本棒静态复算在三个皮肤档各得 包独有 3 枚（`--so-color-focus-on-accent`、`--so-space-gap`、`--so-overlay-duration`）+ 仓内独有 3 枚（`--ui-decoration`、`--ui-color-pressed-overlay`、`--ui-drawer-duration`），其中 `drawer-duration → overlay-duration` 是改名而非删除；六枚在 app 六表与源面的引用数现读**均为 0**（含 `--so-space-gap`——包侧新增但 app 未用）⇒ 这一轴不产生皮肤回退。
| I-06 | 第四套皮肤 `business` 随本批删除（D-04） | app `styles/ui-kit.css` 与 `styles/theme.css` 内 `[data-theme-style='business']` 挂点 | ③→删除 | 包侧 `business` 0 命中（本轮对解包件全表搜）；app renderer TS/TSX 0 处生产者 → 纯 app 局部资产，不在「适配框架」射程内可复用面 | 删除后全仓 `business` 主题串 0 命中；还原依据基线提交 `8ce3198` 可逐字节 `git show` | **−116**（本轮现读：18 条规则 / 116 物理行；theme 表 5 条 32 行散块 + ui-kit 表 13 条 84 行，其中一段是带注释头的连续块 L 起于该表后半） |
| I-07 | 死属性 `data-ui-theme` 不迁移 | app 五表 | 死面 | 本轮现扫 `data-ui-theme` 在 app 样式与源面 **0 命中** | 复扫保持 0 命中 | ±0 |
| I-08 | `--ui-*` 令牌：5 枚改名、6 枚保留 | app 五表 `--ui-*` 共 11 枚唯一 / 53 处 | ② | 有 `--so-*` 孪生可对接的只有 5 枚（`--ui-control-height`、`--ui-control-height-small`、`--ui-z-dropdown`、`--ui-color-warning`、`--ui-color-danger`）；另 6 枚（`--ui-zoom`、`--ui-message-accent`、`--ui-message-duration`、`--ui-btn-height`、`--ui-btn-padding`、`--ui-btn-font-size`）服务 app 自有 `.ui-btn` / `.proto-toast` 一族选择器，包侧无对应消费点（F3） | 改名后 `--ui-` 唯一枚数由 11 降到 6；剩余 6 枚的消费选择器在 app JSX 里确有对应节点 | 净 ±0（纯改名，不增删规则） |

### 3.2 覆写存量与类名切换（I-09 ~ I-15）

| 编号 | 改造点 | 现状锚 | 归级 | 归级依据（实测） | 可复算判据 | 预计 app CSS 净增/净减 |
| --- | --- | --- | --- | --- | --- | --- |
| I-09 | A 组包类名前缀切换 `ui-` → `so-` | app 五表内 66 枚唯一 / 254 条规则 / 1605 物理行 | ② | F2 全局一致：这些是跨页统一视觉，`classNames` 逐实例无法承载（`E-02`）；改名是保持既有效果的最小动作 | 本轮实证朴素改名 **66/66 全部命中**（把每枚 `ui-x` 换成 `so-x` 后在包样式表里确有该类）→ 改名可机械执行；改后 app 五表对包类名的 `ui-` 命中为 0 | **±0**（切换不增删行；行数变化只来自 `I-13`~`I-15`） |
| I-10 | 禁改：C 组 app 自有 `ui-*` 与过渡类 | app CSS 87 枚唯一 / 200 处；本轮点名 `ui-btn`、`ui-tabs__tab` 两枚「既非仓内包类、亦非 npm 类」 | 死面 | 全局 `sed` 式改名会同时命中这 200 处，把 200 条规则一起改成不存在的 `so-` 类；其中 85 枚 / 194 处在运行源面无生产者（含 Vue 时代遗留过渡类 `ui-pop-enter-from`、`ui-message-leave-to`） | 改名脚本必须按 A 组 66 枚**白名单**逐枚替换；改后 C 组枚数仍为 87（差分 = 0） | ±0（本批不删，见 `Q-01`） |
| I-11 | app JSX 手写的包类名切换 | 6 枚：`ui-control`、`ui-control__input`、`ui-control__affix`、`ui-modal__header`、`ui-modal__body`、`ui-modal__footer`（81 处） | ② | 六枚都在 A 组白名单内且朴素改名命中；app 用包类名给自绘件借样式，属「项目内覆盖」而非调用框架面 | app TSX 内 `ui-` 字面命中数由 81 降到 0；自绘件借用的 `so-*` 类在包样式表里确有规则 | ±0 |
| I-12 | 弹窗内部手写头/体/ footer 的半套风险 | app 在包 modal 内部手写三枚 modal 类：`apps/desktop/src/renderer/src/components/workspace/ArchiveUploadModal.tsx` 与 `apps/desktop/src/renderer/src/components/workspace/WorkspaceEditModal.tsx`（本轮归入 81 处）；另有 `apps/desktop/src/renderer/src/components/SignInScreen.tsx` 写 `ui-modal__close`——该枚不是包类（仓内包样式表 0 命中），由 `desktop.css` 自给，属 C 组 | ② | 换包后 modal 根节点由包渲染（类 `so-modal`），app 只改类名前缀即可对齐；**不改则出现「外 `so-` 内 `ui-`」半套**，头部与底部失去分隔线 | 真机读该弹窗 header 的 `border-bottom-width` 与 body 的 `padding`，与迁出前一致 | ±0 |
| I-13 | A 组不可达覆写（挂在 app 不渲染的族上） | app 五表 32 枚唯一 / 75 条规则 / 533 物理行 | ② | 这些族（如包有组件但 app 无调用点）对**旧包同样无效**，删除属独立清理，与本批「适配」不同因 | 本轮分桶命令可复算（§7）；若本批不删，本行只登记不产数 | 潜在 **−533**；本批默认 **±0**（待 `Q-01` 拍板） |
| I-14 | `is-*` 状态类覆写逐条改写或删 | A 组内 15 条规则 / 93 物理行带包从未发出的 `is-*`（详见 §5 映射） | ① | 包只在 `SoSelect` / `SoDatePicker` 发 `is-disabled`/`is-open`/`is-invalid`；其余状态在包侧是 `data-*` / `aria-*` / BEM 修饰类，属框架已提供的表达面 | 按 §5 映射表逐条落地后，app 五表中 `is-` 选择器只允许命中那三枚白名单类；命中集由脚本核对 | **−60 ~ −75**（`is-soft` 族两条有效，保留） |
| I-15 | 表格对齐 / 省略 / 排序激活态改用框架 props | app `styles/ui-kit.css` 的 `.ui-table th.is-left\|is-center\|is-right`、`.ui-table td.is-ellipsis`、`.ui-table__sort.is-active`（6 条） | ① | 包侧实测：`SoTable` 发 `data-align`（源自 `column.align`）、`so-table__cell--ellipsis`（源自 `column.ellipsis`）、`.so-table__sort[data-active='true']`；三条包样式表规则与 app 那 6 条同义 —— **app 是在复刻框架已有的东西** | 真机三列（左/中/右）+ 一省略列 + 一排序列的 `text-align` / `overflow` / 排序色读数与迁出前一致 | **−14 ~ −18** |

### 3.3 浮层、层叠与动效（I-16 ~ I-22、I-31）

| 编号 | 改造点 | 现状锚 | 归级 | 归级依据（实测） | 可复算判据 | 预计 app CSS 净增/净减 |
| --- | --- | --- | --- | --- | --- | --- |
| I-16 | 层叠基准对齐（无需改动） | app 五表 `--ui-z-dropdown` / `--ui-z-modal` / `--ui-z-message` | ① | 本轮读数：仓内 60 / 80 / 100，包 `--so-z-dropdown` / `--so-z-modal` / `--so-z-message` **同为 60 / 80 / 100**；且包把步进写在行内 `--so-overlay-step`，`.so-modal-overlay, .so-drawer-overlay` 用 `calc(var(--so-z-modal) + var(--so-overlay-step,0))` | 三皮肤下读弹层 / 弹窗 / 提示的 `z-index`，与迁出前逐值一致 | ±0 |
| I-17 | 把选择器弹层顶到 90 的三条覆写 | app 的三条 `body:has(...) .ui-select__menu { z-index: 90 }` | ② | 包侧 `.so-popover { z-index: var(--so-z-dropdown) }` 是唯一来源，且 `.so-select__menu` 与 `.so-popover` 落在**同一节点**（本轮读 `SoSelect.js` 的 `cx("so-popover","so-select__menu", …)`）→ 改名版仍生效；更优解是把 90 表达成 `--so-z-dropdown` 的**作用域令牌**（宿主容器上改令牌，属 tier①），但需要选定挂点容器，列 `Q-06` 待拍 | 真机在两条待触发的 `body:has(...)` 态下读弹层 `z-index === '90'` | 仅改名 **±0**（默认）；抬成令牌 **−12 ~ −16** |
| I-18 | 抽屉退场窗口点穿（D-01） | app 侧落点 `apps/desktop/src/renderer/src/styles/soforge-patch.css`；包侧被覆规则原文：`.so-drawer-overlay[data-state='closed'] { pointer-events: none }` | ② + ③ 记账 | F4 包缺陷 + F1 无 part 键（`SoDrawer.d.ts` 只导出 `SoDrawerProps` / `SoDrawerSize`，既不混 `SoStyleProps` 也无 `SoDrawerPart` ⇒ 宿主拿不到注入遮罩档名的口子，只能按包类名压，见 `E-10`）。**原口径「包 CSS 中 `pointer-events` 只出现在 6 处」，现复算 8 条规则块**（本棒在 `dist/styles.css` 与仓内解包副本两份同 md5 产物上分别数得 8，成因是首轮按声明行粗扫漏了 nexus / ironcore 两段 `so-button--primary::after`）；8 条里真正属于本缺陷的只有 modal 与 drawer 的 closed 态遮罩 2 条，其余 6 条分属按钮光泽、`so-checkbox__native` 隐藏、`so-tooltip`、`so-message-host`、`so-message`，与「遮罩吃掉命中后面板一起不可点」不同一状态轴；**无一处落在 `.so-drawer` 面板**这一条结论不变 | 已执行（静态）：补丁表 drawer 腿 2 条规则实测存在且非 `!important`；真机在退场窗口点遮罩 / 点面板各一次——第四轮记为未执行，**收口轮终态**：真机半已由独立验收执行，`AC-10` 通过（见方案验收 §6.2 与 `docs/test-evidence/1104-read-legs5.json`）。**注意命中恢复的对象写反过一次**，更正见方案验收 AC-10 | **+6 声明行**（第二轮实测：补丁表 51 个换行 / 3,624 字节，`split('\n')` 口径 52 段 = 注释行 35 + 空行 5 + 选择器行 4 + 声明行 4 + 收尾 `}` 4；抽屉腿与弹窗腿各占 2 条规则。**原口径「50 物理行 = 表头注释 19 + 4 条规则 × 3 行 + 空行与行注」是首轮推导，两处不确**：行数少 1、注释体量低估（实际整表 35 行注释，占 52 段里的 35）；第一轮估的 +8 ~ +12 是「整文件」口径，低估了注释体量、高估了声明体量） |
| I-19 | `!important` 层内反转的真实冲突面 | app 五表 `!important` 30 处 / 15 条规则 | ② | 本轮逐条判定：app 的 30 处**全部 0 命中包类名**（都是 `[hidden]`、app 无动画模式万能选择器段、手绘 checkbox、design-shell 隐藏）。包侧只剩 reduce-motion 收敛段的 2 个 `!important` 属性（`animation: none` / `transition: none`，挂在 21 枚共享选择器上）→ 分层 `!important` 压过未分层，真实冲突只剩「OS reduce-motion + app 无动画开关」同时开启时谁赢 | 真浏览器开 OS reduce-motion，读 `.so-drawer` 的 `transition-duration`（应为 `0s`）；关 OS 只开 app 开关，读同属性 | ±0（本批不改；结论写入方案评估残余风险） |
| I-20 | app 侧样式保持未分层 | 本仓 15 张样式表 `@layer` 声明 0 处（本轮现扫） | ② | 未分层作者样式在任何特异性下压过分层声明，这是换包后 app 覆写的**结构性红利**；一旦 app 自声明 `@layer`，就要与包的三层排序对打，把红利换成排序博弈 | 全仓 `@layer` 命中数改后仍为 0（除包自身产物） | ±0 |
| I-21 | 全局一致视觉无法走 parts（结构性缺口） | app 五表承载的全部跨页统一样式 | ③ | 本轮读包 `index.d.ts`：无 Config / Defaults 类入口，provider 只有 `ThemeProvider` / `LocaleProvider` / `MessageProvider` / `SoIconProvider` / `setClassMerger` / `setIconRegistry`；`classNames` 只能逐实例 | 本批判据即「未把全局需求拆成 N 份重复 `classNames`」——`git diff` 里不得出现同一份样式对象被抄到多个调用点 | 记债 → `E-02` |
| I-22 | `SoDrawer` 无 parts 导致抽屉定制只能覆写 | app 侧两枚抽屉调用点 `apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx` 与 `apps/desktop/src/renderer/src/components/workspace/ComposerAdvancedDrawer.tsx`，对侧包 `SoDrawer.d.ts` | ③ | F1：`SoDrawer.d.ts` 的 props 是 `Omit<HTMLAttributes<HTMLDivElement>,'title'>, SoRootRefProps, SoOverlayProps`，**不含 `SoStyleProps`**（对比 `SoModal.d.ts` 有 8 枚 part 键）。第二轮复算坐实并单开一条：该文件导出集只有 `SoDrawerProps` 与 `SoDrawerSize`，**既无 `SoDrawerPart` 也不混 `SoStyleProps`** ⇒ 记 `E-10`（`E-01` 是该缺口的普查面，`E-10` 是这一族的专项形制与回收动作） | 扩展清单在册；若上游补齐，`I-18` 的补丁表整文件可删（回收路径见 §4） | 记债 → `E-01`、`E-10` |
| I-31 | 弹窗遮罩退场窗口的同族点穿（第二轮补行；**原表无此行**，该缺陷只在 `E-01` 的「同形制」推测里） | 包侧规则原文：`.so-modal-overlay[data-state='closed'] { pointer-events: none }`（与抽屉同形制，包内注释同为「不接受点击，避免重复触发关闭」）；app 注入面 `apps/desktop/src/renderer/src/components/LoginRequiredModal.tsx` 等 10 处 `<SoModal` 的 `classNames={{ overlay: 'sf-modal-hit-safe' }}` | **① 已接** | 阶梯 ① 的 parts 面成立且已落地：`SoModal.d.ts` 的 `SoModalPart` 含 `overlay` 键（本棒第二轮直读该类型定义计 8 枚），所以宿主不需要按包类名压制，只需把自有钩子类注入遮罩节点。现读覆盖 **10/10**：源面 `<SoModal` 站点 10 处、`sf-modal-hit-safe` 注入 10 处（含 `apps/desktop/src/renderer/src/components/SignInScreen.tsx`、`components/workspace/ArchiveUploadModal.tsx`、`components/settings/SkillPackagesSection.tsx`）。覆写声明本体仍是补丁表末两条规则（`.sf-modal-hit-safe[data-state='closed']` 与其 `> .so-modal`）——**「走 tier①」指的是注入面，不是零 CSS** | 已执行（静态）：注入数 = 站点数 = 10；两条规则只命中自有钩子、不含 `.so-modal-overlay` 类名；真机退场窗口点穿——第四轮记为未执行，**收口轮终态**：`AC-27` 通过（方案验收 §6.2），真机退场窗读数见独立验收（`docs/test-evidence/1104-read-legs5.json`）。**定性更正**：任务书转述「`SoModal.js` 遮罩上没绑关闭」与本棒现读不符——`SoModal.js` 的遮罩节点确有 `onClick`，在 `closeOnBackdrop` 下判 `event.target === event.currentTarget` 后调 `requestClose()`（抽屉同形制）。症状因此是「closed 期遮罩 `pointer-events:none` 使该绑定不可达、面板又要到 `transitionDuration + EXIT_SETTLE_MS` 才卸载 ⇒ 穿点到背层」，**不是「遮罩关闭失效」**；本棒读盘与实施棒在补丁表头注释里的读数一致 | +6 声明行（与 `I-18` 同文件；处置差异与成因见 §4 `E-10` 行末） |

**第二轮落点速记（未单列成行的其余行的实测状态）**：`I-01`~`I-04` 落在 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts`——`SF_THEME_PREFIX` 为 `sf-`、`soThemeNameOf` 做短名→注册名映射、`SF_THEME_DEFINITIONS` 由 `createTheme` 合成三枚（`extends` = 短名、`mode` 走 `themeModeOf`；**枚数口径**：运行时 3 枚定义，源码内 `createTheme(` 字面只 1 处——它对 `SF_TOKEN_PINS` 的三枚皮肤键做 `map`，按字面数调用点会得到 1）；`I-04` 的旧值映射在值进 provider 之前完成，`main.tsx` 仍是 controlled 形态且 app 只写短名，因此 §2.4 里 `data-theme-style` 停在 160 处（属性选择器形制，去注释 157）而不是变成 `sf-*`（方案评估 §2.4 的双写面取推荐 (a) 已按预测落地）。`Q-03` 由实施棒自决落地：`assertThemeSurface` 在 `main.tsx` 里以 `import.meta.env.DEV` 门控、只跑一次（`resetThemeSurfaceGuard` 供测试复位）——本表原先写「本批只登记，见 `Q-03`」，现改记**已接**，回收路径仍挂 `E-05`。`I-23` 的样式入口实测为 `soforge-design/styles.css` 一条、未另引 `tokens.css`，补丁表排在其后（`main.tsx` 的 import 段）。`I-06` 的删除面见 §8。

### 3.4 装配、测试与工程面（I-23 ~ I-30）

| 编号 | 改造点 | 现状锚 | 归级 | 归级依据（实测） | 可复算判据 | 预计 app CSS 净增/净减 |
| --- | --- | --- | --- | --- | --- | --- |
| I-23 | 样式入口从仓内包换到 `soforge-design/styles.css` | `apps/desktop/src/renderer/src/main.tsx` 的样式 import 段 | ① | 包 `exports` 提供 `soforge-design/styles.css`，且其内部已 `@import` 令牌表 → **不得再单独引 `tokens.css`**（会双份声明、后引入者覆盖前引入者） | 真机 `document.styleSheets` 里 `so-` 表计数为 2 组而非 4 组；`--so-color-primary` 有值 | ±0 |
| I-24 | 13 枚具名符号 `Ui*` → `So*` | `apps/desktop/src/renderer/src` 下 26 文件 / 31 条 `from '@soforge/react-ui'` | ① | 仓内 139 枚导出按前缀归一后在 npm 214 枚里**全有孪生，硬缺口 0**（本轮对两张 `index.d.ts` 逐名比对） | 已执行（本棒第二轮现读）：`apps/desktop/src/renderer/src` 全部 ts/tsx 内 `@soforge/react-ui` 命中 **0**；`ui/` 目录已不存在（基线起 66 文件删除）。未执行：`npm run typecheck` 本棒未复跑（门禁读数见方案验收 §1.2 第二轮行） | ±0 |
| I-25 | 抽屉 / 弹窗 props 差异登记 | app 的浮层调用点 | ① | `zIndex` / `lockScroll` / `container` 只在 `SoModal`、`SoDrawer` 的 `SoOverlayProps` 上；`SoSelect` / `SoDropdown` / `SoTooltip` / `SoPopconfirm` / `SoDatePicker` **只有 `container`** → 同一诉求在两族里形制不同 | app 侧不得出现给 `SoSelect` 传 `zIndex` 的写法（typecheck 即红） | ±0，记债 → `E-03` |
| I-26 | 拆掉测试对包源码的硬依赖 | `apps/desktop/tests/renderer/free-mode-gate.test.ts` 的 `source()` 两处 `readFileSync` 仓内包文件 | ② | 换包后若把路径改指 `node_modules`，断言就从「测自家装配」退化成「测上游产物」，且随版本静默变红。正解是把被测面换成 app 自有可断言物 | **已执行（第二轮现读）**：该文件对基线提交差 25+/21−；`source()` 的入参集已不含任何 UI 包路径（只剩 app / host / `packages/harness-*`）；原先直读 `ui/react-ui` 的 `UiSelect` 源码与 `dist/components/UiSelect.d.ts` 两条锁，换成断 app 侧 `import { SoSelect } from 'soforge-design'` 的装配形状——**顺带躲开「`dist/` 被 gitignore、未构建即抛错」那条假绿**（该文件自己的注释已把理由写明） | 非 CSS：测试面实测 25+/21−（净 **+4** 行，第一轮估 −10 ~ −25 判错方向：拆硬依赖同时补了装配形状断言） |
| I-27 | 冒烟臂复用现成脚本，不另起替代腿 | `npm run smoke:desktop`（脚本自身即打 `plugins/active/issues` 并 grep `kernel running`） | 边界 | 本轮已验证冒烟覆盖了引擎装配与界面加载，UI 换包后的「渲染起来了」这一层无需新机制 | 重建产物后 `npm run smoke:desktop` RC=0 且日志尾部 `PASS` | ±0 |
| I-28 | 包内置文案在非中文界面露出 | app 六语 locale 目录（现读实名 `zh-CN` `zh-TW` `en-US` `ja-JP` `ko-KR` **`de-DE`**；**原口径末位写成 `es-ES` 是本棒数错，更正登记在方案评估 §6.2b**） | ② | 包 locale 内置只有 `zhCN` / `enUS` 两档（各 63 键、键集逐字相同），缺省 `{locale:"zh-CN", strings: zhCN}`；组件文案走包 locale 面而非 app i18n。**第四轮现读更正：本行原句「app 现读未挂 `LocaleProvider`（0 处）」已过期——编码棒已挂上**。`apps/desktop/src/renderer/src/main.tsx` 的 `DesktopRoot` 在 `ThemeProvider` **内层**套了 `<LocaleProvider locale={soLocale}>`（全仓挂载 1 处），`soLocale` 来自新增桥模块 `apps/desktop/src/renderer/src/runtime/services/soforge-locale.ts`：`SF_LOCALE_BY_DESKTOP` 是 `Record<DesktopLocale, SoLocale>` 的六档**闭集、无 default 分支**（漏档在 `npm run typecheck` 就红），`zh-TW` / `ja-JP` / `ko-KR` / `de-DE` 按用户裁定**本批不补表**、写成显式落中文档而不是 `default:` 兜住。统一口径改为一句：**挂 provider 之前六档界面的包自绘文字全中文；挂上之后只有 `en-US` 转英文，另四档仍中文**——四档拿的是整枚 `zhCN`，所以不是中英混排（`defineLocale` 的中文基座回落在这条路线上没被用到，走的是字面量裹 `{locale, strings}`）。逐组件注入 props 的老路子仍在场（现读 `confirmText` / `cancelText` 各 3 处、`placeholder={t(` 39 处），两条路线并存 ⇒ 「app 传了」与「包内置有档」不同源，仍归 `E-04` | **真机半（第四轮时点现读）**：切到 `ja-JP` 读 `SoSelect` 空态与清空按钮文本（本批裁定下的预期是**仍中文**，因该档显式落 `zhCN`）——第四轮记为未执行；**收口轮终态：仍属未执行登记（见方案验收 §3）**（本行不在 28 条 AC 内，不得写成通过）。**用例半（第四轮现读文件面，已落码）**：`apps/desktop/tests/renderer/soforge-locale-dom.test.tsx` 6 条——① provider 之外恒中文的前提锁、② `zh-CN` 档关闭件无障碍名取 `zhCN` 实字面、③ `en-US` 同件转英文、④ 六档映射闭集（未补表四档是表内显式落中文）、⑤ 切档位跟随（订阅 `localeStore`，非 mount 取一次）、⑥ 挂载面锁「`LocaleProvider` 在 `ThemeProvider` 内层且吃 `useSoforgeLocale()`」。**枚数改记**：原口径「TS +~15」按提交实测替换，见末列（提交 `a4ab55b` 的提交名即「包自绘文案跟随 app 档位（1104 `I-28` / `E-04`）」） | ±0 CSS；TS 实测 +52（新增 `soforge-locale.ts`，`git show --numstat a4ab55b` = +52/−0）＋用例 +122（`soforge-locale-dom.test.tsx` = +122/−0）＋`main.tsx` +7/−2；记债 → `E-04` |
| I-29 | 根 `package.json` 四条 workspace scripts 与 `ui/*` glob 收口 | 根 `package.json` 的 `workspaces` 与指向 `@soforge/react-ui` 的脚本 | ③ | 删目录后 glob 空转与脚本入参悬空是**工程侧不可由 CSS 覆写解决**的一类；处置形制待 `Q-05` 拍板 | **已执行（第二轮现读）**：根 `package.json` 对基线提交净 1+/6− —— `workspaces` 收成 `apps/*` + `packages/*`（`ui/*` glob 删），`dev` / `preview` / `build:playground` / `test:watch` 四条指向该包的脚本删除，依赖位 `"@soforge/react-ui": "*"` 换成 `"soforge-design": "^0.3.0"`（`Q-04` 按推荐落 caret）。`apps/desktop/package.json` 同步 1 行 | 非 CSS |
| I-30 | 提示 / 图标 / 表单绑定三项不接包能力 | `apps/desktop/src/renderer/src/runtime/services/notify.ts` 的 `showToast`（190 处调用 / 17 文件）；app 图标 sprite 172 处 | 边界 | 记入非目标：包 `message()` 是多条堆叠语义（与 app 单条 2.4s 自消失是**产品行为差异**）；包图标是 23 枚闭集且 app 对 `lucide-react` 直接 import 为 0；包 `use-so-field` 是新增机制 | `git diff --name-only` 不含 `notify.ts`、sprite、任何 `useSoField` 引用 | ±0 |

## 4. tier③ 通用库组件类别扩展清单

这是「全面适配」对上游客的账。每条给：现状（包侧实测）、本项目临时落点、**建议 API 形制**、上游补齐后的回收路径。回收路径必须具体到「删哪个文件/哪几行」，否则临时品会变成永久分叉。第一轮出 `E-01`~`E-08` 八条；第二轮补 `E-09`（遮罩 Esc 挂点）与 `E-10`（`SoDrawer` 无 part map）两条，现共十条。**第四轮更正**：`E-08` 的定性由「表格无行点击语义」改为「有行点击语义、缺行级可点视觉钩子」，条目数不变（仍十条），引用它的四处叙述（§2.4 的 `I-13` 行、§5 映射表「表格行可点」行、方案评估 §4.2 与 §7、方案验收 `AC-13`）已同步改判。

| 编号 | 缺口 | 包侧实测 | 本项目临时落点 | 建议框架 API 形制 | 回收路径 |
| --- | --- | --- | --- | --- | --- |
| E-01 | 组件 parts 覆盖不全：只有 Button / Input / Select / Table / Modal 接受 `SoStyleProps`，**drawer / tabs / switch / dropdown / textarea / steps / pagination / message-host 全族不接受** | 各 `.d.ts` 的 props 头部逐个核；`SoDrawer.d.ts` 无 `SoStyleProps`。第二轮在同一 md5 的产物副本上复算 part 键数：`SoButton` 3 / `SoInput` 9 / `SoSelect` 16 / `SoModal` 8 / `SoTable` 14 = 50 枚，未变。**普查面登记在此，抽屉一族的专项形制与回收动作在 `E-10`（同一条缺口的两粒度，不重复计账）** | `I-18` 的 app 补丁样式表 + 五张表内该族全部覆写；反例对照：`I-31` 的弹窗一族因为**有** part map 而走了 tier① | 把 `SoStyleProps<TPart>` 混入其余组件 props，part 键沿用其 BEM 元素名（`overlay` / `root` / `header` / `body` / `footer` / `track` / `thumb` / `tab` / `item` / `native` …），并复用同一合并次序 | 上游发版后：抽屉家族的覆写从 app 表迁入调用点 `classNames`，`I-18` 补丁表整文件删除，app 断言改指 prop 注入（`I-31` 那半已经在这个形态上） |
| E-02 | 无全局默认样式注入口：`classNames` / `styles` 只能逐实例，包无 Config / Defaults | 读包 `index.d.ts` 的导出集与 provider 集，无默认样式入口 | app 五张样式表（本批 254 条覆写之所以留在 CSS，根因在此） | 在根 provider 增 `defaults?: Partial<Record<ComponentName, SoStyleProps<…>>>`，与实例级 `classNames` 合并（实例级优先），或提供 `setComponentDefaults()` | 上游补齐后，把「全局一致」类覆写按族分批抬到 `defaults`，每抬一族就从 app 表删该族规则（`I-13` 的 533 行候选是同批清理的最佳时机） |
| E-03 | 浮层 props 形制不对称：`zIndex` / `lockScroll` 只在 `SoModal` / `SoDrawer`（`SoOverlayProps`），`SoSelect` / `SoDropdown` / `SoTooltip` / `SoPopconfirm` / `SoDatePicker` 只有 `container` | `overlay.d.ts` 的 `SoOverlayProps extends SoContainerProps`；各浮层组件 `.d.ts` 的 props 头部 | `I-17` 保留在 app CSS（或抬成作用域令牌） | 统一为 `SoOverlayProps` 混入全部浮层族，或明确文档「非 modal/drawer 的层级只能靠 `--so-z-dropdown` 令牌作用域调」 | 上游统一后，app 侧三条 `z-index` 覆写删除，改为容器上设 `--so-z-dropdown` |
| E-04 | 内置文案只有 `zhCN` / `enUS` 两档，且未注册语言静默回落 | 第二轮直读 `node_modules/soforge-design/dist/locale.js`：`const zhCN` 与 `const enUS` 各 **63 键**、键集逐字相同；`DEFAULT_LOCALE = { locale: "zh-CN", strings: zhCN }`；`defineLocale` 以 `{...zhCN, ...你的键}` 合并 ⇒ **回落基座是中文**，缺键露中文而非英文。注意 `locale.d.ts` 里没有"语言档位注册表"可查（它只声明 `SoLocaleStrings` 的键形制），所以"包支持几档"只能数 `locale.js` 的 `const` 表 | app 逐组件注入文案（`I-28`） | 补语言档位，或提供 `onMissingLocale(key)` 回调 / `missingKeys()` 探针，让消费方能在 CI 里断言「本界面不应出现回退文案」 | 上游补齐后删 app 的逐组件注入表 |
| E-05 | 主题名无校验面：`SoThemeName = SoTheme \| (string & {})` 吃任意字符串，未注册名回落 `defaultTheme` 且不报错 | 包 `theme-config.d.ts` 类型 + `readStoredTheme` 谓词（本轮已据此定出 `I-04` 的缺陷路径） | app 开发期一次性断言（原写「只登记，见 `Q-03`」）→ **第二轮已落**：`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 的 `assertThemeSurface`（三判据：皮肤全注册 / `name !== extends` / `extends` 必有签样表），由 `apps/desktop/src/renderer/src/main.tsx` 以 `import.meta.env.DEV` 门控且只跑一次（`resetThemeSurfaceGuard` 供测试复位） | 提供 `assertThemeRegistered(name, themes)` 或 dev-mode `console.warn`；或在 provider 上区分「预设名」与「注册名」两套解析 | 上游提供后删 app 侧临时断言（连同 `main.tsx` 的 DEV 调用与 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 里锁守卫行为的用例） |
| E-06 | 动效关停无官方入口：包用 `prefers-reduced-motion` 收敛段配 `!important`（21 枚共享选择器 / 2 个属性），宿主自己的「无动画」开关只能与之对打，且入层后 `!important` 反转 | 包 `styles.css` 内 `!important` 全量枚举（本轮只剩这一处） | app 保留自有无动画开关，不动包（`I-19`） | 暴露 `--so-motion-scale: 0` 之类令牌或 `motion="off"` 全局 prop，把「关动画」变成官方能力而非 `!important` 对抗 | 上游补齐后，app 的无动画开关改写成设令牌，删除相关 `!important` 段 |
| E-07 | 状态形制缺文档化映射：包样式表 `.is-*` 命中 0 处，而包 JS 在 `SoSelect` / `SoDatePicker` 上发三枚 `is-` 类（发而不消费）；其余状态一律 `data-*` / `aria-*` / BEM 修饰类 | 本轮对包 JS 与 CSS 的双向枚举（§5 即据此产出）。**收口轮点到具体符号（本棒现读 `node_modules/soforge-design/dist`）**：包 JS 发的修饰类只有三枚——`SoSelect.js` 现读 335 行与 371–373 行、`SoDatePicker.js` 现读 440 行与 472–474 行，发出的都是 `is-disabled` / `is-open` / `is-invalid`（后者与 `so-control--invalid` 同段发出）；而 `dist/styles.css` 里 `.is-disabled` / `.is-invalid` / `.is-open` / `is-loading` 各 **0 处**，`.so-control--invalid` 有 **3 处**带点选择器 ⇒ **包侧无效态的样式实际挂在 `so-control--invalid`，`is-invalid` 是发而不消费的那一枚**。无效态另有 CSS 走 `:disabled` 伪类（34 处，含 `.so-input:disabled` 1 处），不是修饰类。另新登记一枚同类缺口的具体名：`SoDatePicker.js` 现读 470 行发出元素类 `so-date-picker__trigger`，而该名字在包 `dist/styles.css` 与 `dist/tokens.css` 里**全字面 0 处**（对照 `so-select__trigger` 在 CSS 有 3 处）——即日期选择器的触发器在包侧无自有样式。这些读数是方案验收 §1.1b 第一行「发而不消费」静态推导的在册来源 | 本批由 app 按 §5 映射改写（`I-14`、`I-15`） | 在包文档里给出「每枚组件的状态矩阵」（类 / 属性 / 修饰类三列），或干脆不发无人消费的 `is-` 类 | 上游出表后，app 侧映射表（§5）与之对齐并删除自算部分 |
| E-08 | **第四轮更正定性**（原句「表格无行点击语义」不成立）：表格的**行点击语义包侧齐备，缺的是行上的可点视觉钩子**。包 `node_modules/soforge-design/dist/components/SoTable.d.ts` 有 `onRowClick` 声明（现读 83 行，签名 `(row: T, index: number) => void`）；行节点上 `node_modules/soforge-design/dist/components/SoTable.js` 的行 props 段（现读 375-381 行）写 `tabIndex`、`onClick`、`onKeyDown` 三件，`tabIndex` 取 `onRowClick ? 0 : void 0`（判据是 `event.key !== "Enter" && event.key !== " "`，空格键名是 `" "` 而非 `"Space"`——探针按 `"Space"` 扫会得 0，别据此断"无键盘支持"）；样式侧 `node_modules/soforge-design/dist/styles.css` 有 `.so-table__row:focus-visible`（现读 1441-1444 行，段体是 `outline: 2px solid var(--so-color-focus)` 加一条 `outline-offset`） ⇒ 焦点与键盘形制都在。**真实缺口**：可点行在包 CSS 里没有任何标记可覆写——`is-clickable` 字面在包两张表 **0 处**，`onRowClick` 在场也不加修饰类（行类名只有 `--selected` / `--expanded`，见同文件现读 369-370 行的两枚条件类）。**顺带更正本行原句的另一处**：「包只有 `--hover` / `--striped` / `--bordered` / `data-selected`」里 `data-selected` 只在 JS 侧写入（同文件现读 374 行），`node_modules/soforge-design/dist/styles.css` 对它 **0 消费**，选中态样式实际走 `.so-table__row--selected .so-table__cell`（同文件现读 2506-2508 行） | 包 `node_modules/soforge-design/dist/components/SoTable.js`（现读 367-382 行）与 `node_modules/soforge-design/dist/components/SoTable.d.ts` 的 `SoTablePart`（现读 12 行，14 枚键，含 `row`）、`node_modules/soforge-design/dist/styles.css` 的现读 1441-1444 与 2506-2508 两段逐处直读；复算口径（对安装件的字面命中数，本棒实测）：`node_modules/soforge-design/dist/components/SoTable.js` 内 `tabIndex: onRowClick ? 0 : void 0` = 1、`event.key !== "Enter" && event.key !== " "` = 1，`node_modules/soforge-design/dist/styles.css` 内 `is-clickable` = 0、`.so-table__row:focus-visible` = 1、`data-selected` = 0 | 本批随 `I-13` 一并登记不删（该规则对旧包同样无效）。**第二轮现读**：该条已随 A 组改名变成 `.so-table.is-clickable tbody tr`，仍无生产者——**改名把一条死规则刷成了"看起来像包能力"的形状**，`Q-01` 未拍期间读者须按本行定性。同族还有第二枚实测在场：`apps/desktop/src/renderer/src/styles/ui-kit.css` 里的 `.so-steps.is-clickable .ui-steps__inner`（前半是包档名、后半是 C 组 app 自有类，混写在一句里，故按包类名普查时它会以"命中包类名"的形态出现） | 加 `clickableRows` prop（或 `onRowClick` 在场时自动挂 `so-table__row--clickable` 并给 `cursor: pointer`），让宿主有可覆写的行级钩子；**不必再要求补键盘语义——已在** | 上游补齐后，把 app 的 cursor/hover 规则换成 prop 或该修饰类；本批 app 侧可先用 `classNames={{ row: … }}` 自投钩子（`SoTablePart` 含 `row`，此路类型合法，不构成 tier③ 阻塞） |
| E-09 | 遮罩的 Esc 收口只挂在面板节点，焦点一旦离开面板，键盘退出通道静默断（弹窗与抽屉同形制） | 包 `node_modules/soforge-design/dist/overlay.js` 的 `useOverlayLifecycle`：`handleKeyDown` 判 `event.key === "Escape"` → `stopPropagation()` → `closeOnEscRef` 放行才 `onEscapeRef.current?.()`；该函数是**作为 React `onKeyDown` 交给面板节点**的（`SoDrawer.js` 的面板 `tabIndex: -1` + `onKeyDown: (event) => { onKeyDown?.(event); if (!event.defaultPrevented) handleKeyDown(event); }`），而 `overlay.js` 内 `addEventListener` 命中 **0 处**（第二轮现读）⇒ 没有 document / 容器级兜底。开启时包会 `focusPanel(panel)`，但焦点可被调用方的后续交互移走——脏态确认弹层、焦点回 body 这类路径上都走不到面板处理器 | app 既有屋规是文档/窗口级监听兜底：`apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx` 的 `document.addEventListener('keydown', …)` 配 `event.key === 'Escape'` 调 `closeForm()`；同形制还散在 `components/workspace/AuthTierChip.tsx`、`components/WorkspaceComposer.tsx`、`components/workspace/ImageLightbox.tsx`、`components/workspace/RailAccountCard.tsx`。断言落 `apps/desktop/tests/renderer/soforge-esc-fallback-dom.test.tsx`（现读 4 条：抽屉腿焦点滞留 body 时断、面板内时通；弹窗腿同形制；脏态 + 焦点在 body 时兜底仍能关；每处「条件化遮罩关闭」的浮层都带文档级兜底） | 给浮层组件加 `escapeScope?: 'panel' \| 'document' \| 'container'`（缺省 `panel` 不改现行为），或在 overlay 容器上并挂一份 `handleKeyDown` 并在 `document.activeElement === document.body` 时接管；更彻底的做法是给「焦点逃逸自动回收面板」一个开关，让消费方不必自己补监听 | 上游补挂点后：删 app 各浮层调用点的文档级 keydown 兜底（`SettingsModelPanel.tsx` 那处 + 其余条件化遮罩的浮层），把 `soforge-esc-fallback-dom.test.tsx` 第③④条改指 prop 断言；上游若明确「只支持面板内 Esc」并写进文档，本条转 §4.2 长期面，app 兜底转正为规范（写进前端对接文档） |
| E-10 | `SoDrawer` 整族无 part map：遮罩档名与面板档名宿主都注入不了，任何「按节点分派」的抽屉定制只能按包类名覆写 | 第二轮 `node` 直读 `node_modules/soforge-design/dist/components/SoDrawer.d.ts`：导出集只有 `SoDrawerProps` 与 `SoDrawerSize`，`SoDrawerPart` 与 `SoStyleProps` 各 0 命中。对照 `SoModal.d.ts` 有 `SoModalPart` 8 枚且含 `overlay` 键 ⇒ **同一个退场穿点缺陷，弹窗侧走了 tier①（`I-31`），抽屉侧只能走 tier②（`I-18`）**——处置差异的成因就是 part map 的有无，不是需求不同 | `apps/desktop/src/renderer/src/styles/soforge-patch.css` 前两条规则按包类名 `.so-drawer-overlay` 压制（该文件表头注释已把这条成因写明，并把「上游补 part map」登记为整文件删除条件） | 给 `SoDrawerProps` 混入 `SoStyleProps<SoDrawerPart>`，`SoDrawerPart` 取与 `SoModalPart` 同键集（`root` / `overlay` / `header` / `title` / `description` / `body` / `footer` / `close`），使两族共用一张 parts 文档表；并把收起态命中从遮罩移到面板自身（`data-state='closed'` 时遮罩保持可点、面板 `pointer-events: none`），使宿主无需覆写 | 上游发版后：`soforge-patch.css` 整文件删除（抽屉两条 + 弹窗两条同批撤），`apps/desktop/tests/renderer/soforge-drawer-patch-dom.test.tsx` 的三条断言改指 `classNames={{ overlay, root }}` 注入，`I-31` 的自有钩子 `sf-modal-hit-safe` 一并退役 |

> **边界条款**：本清单只登记「组件类别的通用能力」，不登记本项目特有视觉（如 app 六语、app 自有 `--brand-*` 体系、提示单条语义）。判定标准是：**第二个消费方会不会撞到同一面**。会，才进清单。
## 5. 状态形制映射表（`I-14` / `I-15` 的执行依据）

本轮对包 JS 发出集与包 CSS 消费集双向枚举得到。左列是 app 现有覆写用到的形制，右列是包侧唯一真相。

| 状态 | app 现有形制 | 包侧实测形制 | 出处（包） | 落地 |
| --- | --- | --- | --- | --- |
| 按钮 loading | `.ui-btn.is-loading` / `.ui-button.is-loading` | 修饰类 `so-button--loading` + 属性 `aria-busy` + 节点 `so-button__spinner` | `SoButton.js` | 改选择器或删（覆写若只压 icon 间距，删之无感） |
| 下拉项危险 | `.ui-dropdown__item.is-danger` | 修饰类 `so-dropdown__item--danger` | `SoDropdown.js` | 改名即可 |
| 下拉项禁用 | `.ui-dropdown__item.is-disabled` | 属性 `aria-disabled` | `SoDropdown.js` | 改属性选择器 |
| 标签页激活 | `.ui-tabs__tab.is-active`（**枚内此形制本就无生产者，属 C 组死规则**）；app 另有 `.ui-tab.is-active` | 包是 `so-tab[aria-selected='true']`（含 `::after` 下划线与 nexus / daylight 两处皮肤变体） | `SoTabs.js` + 包 CSS | 改属性选择器；死规则随 `I-13` 处置 |
| 分页当前页 | `.ui-pagination__btn.is-active` | 修饰类 `so-pagination__item--active` + 属性 `aria-current` | `SoPagination.js` | 改名 + 改元素名（`__btn` → `__item`） |
| 文本域禁拉伸 | `.ui-textarea.is-no-resize` | 属性 `so-textarea__native[data-resize='none'\|'both']` | `SoTextarea.js` + 包 CSS | 改属性选择器，且要落到 `__native` |
| 表格对齐 | `.ui-table th.is-left / is-center / is-right` | 属性 `data-align`（源自 `column.align`），**无左列规则**（默认即左） | `SoTable.js` + 包 CSS | 删 app 三条，改由 prop（`I-15`） |
| 表格省略 | `.ui-table td.is-ellipsis` | 修饰类 `so-table__cell--ellipsis`（源自 `column.ellipsis`） | 同上 | 删，改由 prop |
| 表格排序激活 | `.ui-table__sort.is-active` | `.so-table__sort[data-active='true']` | 同上 | 改属性选择器 |
| 表格行可点 | `.ui-table.is-clickable tbody tr`（本批已改名 `.so-table.is-clickable tbody tr`，仍无生产者） | **有语义、无钩子**：`onRowClick` + `tabIndex` + Enter/空格 + `.so-table__row:focus-visible` 都在场，行上没有可覆写的可点标记 | `classNames={{ row: … }}` 自投钩子类 | `E-08` |
| 步骤态 / 可点 | `.ui-steps.is-clickable .ui-steps__inner` | `.so-step[data-status='current'\|'complete']` + `aria-current` | `SoSteps.js` | 改属性选择器；可点无对应物 |
| 提示图标旋转 | `.ui-message__icon.is-spinning` | 包 `so-message__icon` 无状态类（loading 形制不在 message 面） | `SoMessageHost.js` | 随 `I-30` 边界保留或删除 |
| 控件禁用 / 无效 / 打开 | `.ui-control.is-disabled` / `.is-invalid` / `.is-open` | **同名三枚包确实发**，但包 CSS 不消费它们（包用 `so-control--disabled` / `--invalid` 修饰类） | `SoSelect.js` / `SoDatePicker.js` | 覆写目标要换成修饰类，或保留（app 侧规则自给自足仍生效） |

**「发而不消费」是本表最容易判错的一行**：app 的 `.ui-control.is-invalid { … }` 换成 `.so-control.is-invalid` 后，节点上确有该类（包 JS 发的），所以 app 自己的声明照样生效——但它与包侧真正生效的 `so-control--invalid` 修饰类**不是同一个开关**，两处并存时谁赢取决于特异性而非属性名。方案验收把这一行单列为一条判据（AC-13）。

## 6. 分阶段实施顺序

阶段划分原则：**每阶段末尾都有一次能跑的复算判据**，且可独立回滚（回滚依据见 §8）。

| 阶段 | 范围 | 依赖 | 出口判据 |
| --- | --- | --- | --- |
| P0 依赖与入口 | 装 `soforge-design`、换样式入口与具名 import（`I-23`、`I-24`）、暂不动 CSS | 无 | typecheck RC=0；真机能起界面且皮肤色等于**包内置值**（此时允许视觉回退，这是基线锚） |
| P1 主题与令牌 | `createTheme` 注册三皮肤 + `sf-` 名 + `extends` 映射 + 旧值映射 + 令牌钉回（`I-01`~`I-05`；**原口径写「43 枚钉回」，第二轮改成实测面 13 枚唯一 / 20 条声明、收口轮起 12 枚唯一 / 19 条声明，见 `I-05` 注**）；收口轮追加核：本批未动 CSS，app 六表 `--sf-` 残留仍 **0 枚**、补丁表 md5 未变（`7ed1c043017aa3acb50b3582b9b3f607`） | P0 | 三皮肤逐枚令牌读数等于迁出前签样值；`data-theme-style` 仍等于 `ironcore`/`nexus`/`daylight` |
| P2 CSS 前缀切换 | 按 A 组 66 枚白名单改名，C 组禁改（`I-08`~`I-12`） | P1 | A 组改后 `ui-` 命中 0；C 组枚数不变（87）；**JSX 面按 A 组判，不判「`ui-` 总命中 0」**（原口径写的是「JSX `ui-` 命中 0」，与 C 组禁改自相矛盾——按原文执行会把 26 处 app 自有类一起改掉。更正见 §2.4 与方案评估 §6.2b） |
| P3 状态形制改写 | 按 §5 映射逐条落地，表格族抬成 prop（`I-14`、`I-15`） | P2 | §5 表右列形制在真机逐条命中；残留 `is-` 只剩白名单三枚 |
| P4 浮层与动效 | `I-16`~`I-20`，含抽屉补丁表 + app 断言（`I-18`） | P2 | 退场窗口点穿手测通过；层叠三值一致；app 侧 `@layer` 命中仍为 0 |
| P5 皮肤删除 | `business` 整块删除（`I-06`），**单独一次提交，不与任何其他改动混写**（D-04）；**收口轮注**：该字面未逐字成立，已登记为已接受的提交形态偏差并补偿，见「第二轮阶段落点」P5 行与 §8 | P1 | 全仓 `data-theme-style='business'` 命中 0；净减行数与本轮现读 116 吻合或说明差异 |
| P6 工程与测试 | `I-25`~`I-29`（测试硬依赖、workspace scripts、`ui/react-ui` 退场） | P0~P5 | 五道门禁 RC=0；根 `package.json` 无悬空 workspace |
| P7 文档面同步 | `AGENTS.md`、`docs/README.md` 索引行、`docs/REQUIREMENTS.md` 发布面说法（需求清单 R-15） | P6 | `npm run check:docs` RC=0 |

**第二轮阶段落点（本棒按工作树现读判定，未起浏览器）**：

| 阶段 | 现读状态 | 证据（本棒第二轮） |
| --- | --- | --- |
| P0 | 已完（静态可判面） | `ui/` 目录不存在、基线起 66 文件删除；源面 `@soforge/react-ui` 命中 0；`main.tsx` 引 `soforge-design/styles.css` 一条 |
| P1 | 已完（静态面＋摘钉后真机复读，收口轮） | `theme-definitions.ts` HEAD `a4ab55b` 现读 118 个换行 / 5,277 字节；工作树第四轮现读 134 个换行 / 6,921 字节，**差值 16 行全是注释增补**；**收口轮工作树现读 135 个换行 / 7,169 字节**，本轮差值是 `Q-09` 删钉本身而非注释（`git diff HEAD -- <该文件>` 逐行读，钉回表由 20 条 / 13 枚变成 **19 条 / 12 枚**：ironcore 5 · nexus **5** · daylight 9）。**该删除已随本批第五轮提交入库**（取数时点 HEAD `3dfc76c` 仍是带钉面）；`D-03` 的落码顺序是「文档面先收 → 删代码行 → 提交」，本棒不提交（用户未授权），只把现态写成现态/ `SF_THEME_DEFINITIONS` 合成 3 枚主题定义（源码内 `createTheme(` 字面 1 处，见 §3.2 下方速记的枚数口径）；`data-theme-style` 现读 160 处（属性选择器形制）仍是短名。**收口轮（第六轮）摘钉后真机复读**：钉回面 19 条声明 / 12 枚唯一（ironcore 5 / nexus 5 / daylight 9），与 `EXPECTED_PIN_NAMES` 逐枚一致（diff 空）；三皮肤 × 双视口主色 ironcore `#f0a030`、nexus `#00f0ff`、daylight `#0e7490`（包内置 daylight `#155e75` 被钉值覆盖，按钉值判）；钉回面逐枚等值 1320 视口 19/19、1024 视口 19/19（差 0）；`--so-focus-ring` 钉回声明 0（已摘钉，真机计算值仅记录、不参与等值断言）；复读件 `docs/test-evidence/1104-static-ac07-post-unpin.json` PASS（head `9a00ad7`），真机读数件 `docs/test-evidence/1104-read-post-unpin-skins-1320.json` 与 `docs/test-evidence/1104-read-post-unpin-skins-1024.json` |
| P2 | 已完 | app CSS A 组命中 0、C 组 87 枚 / 192 处；源面 A 组命中 0、C 组留档 4 枚 / 26 处；`--ui-*` 11→6 枚 |
| P3 | **走了改写分支，未走删规则分支** | 只有 `ui-kit.css` 的 `.is-` 字面 54→34（去注释口径），另四表 0 变化；`I-15` 表格族抬 prop 没换来 CSS 删除（`I-15` 估的 −14 ~ −18 未兑现）。现读 `.so-*` 与 `.is-*` 同现选择器 19 条（构成见 §2.4） |
| P4 | 已完（静态面＋真机半，收口轮） | 补丁表 `apps/desktop/src/renderer/src/styles/soforge-patch.css` 现读 4 条规则 / 51 个换行 / 3,624 字节 / md5 `7ed1c043017aa3acb50b3582b9b3f607`（**原口径「50 行」是早先代次**；`!important` 声明本体 0 处，字面 2 处都在注释句里）；`<SoModal` 10 站点全部注入 `sf-modal-hit-safe`（10/10）；新增断言 `apps/desktop/tests/renderer/soforge-*.test.tsx` 现读 **5 文件 / 23 条用例**（抽屉 3 + 主题 **7** + 遮罩注入 3 + Esc 兜底 4 + 文案档位 6；收口轮工作树较 HEAD 多的那一条在主题文件（6 → 7），就是 `Q-09` 配套的「钉值名单锁」用例，`git diff --numstat HEAD -- apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` = 74/1（按单文件限定；`-- apps/desktop/tests` 整目录口径在收口轮收尾时还会带出并发 1105 批的 `apps/desktop/tests/renderer/settings-modes-retired.test.tsx` 27/0）。第四轮记的是 5 文件 / 22 条，原口径「四文件 16 条」是 `I-28` 落码前。**计数口径必须点名**：本表用「行首声明式 `test(`」＝`(?<![.\w])test\(` 排除属性调用，得 **23**；同五文件按词边界 `\btest\(` 复算得 **29**（抽屉 5、主题 7、遮罩 5、Esc 6、文案 6），多出的 6 处全是源码里的 `/.../.test(` 正则方法调用 ⇒ 不带谓词的「数 `test(`」不可复算，该五文件内 `it(` 现读 0 处（无第二套用例形制）。**收口轮（第六轮）**：真机半由独立验收起机判定（退场窗补丁命中 0／未打补丁 1；Esc 遮罩路径；皮肤与 z 读数在册，见方案验收 §6 与独立验收报告）；本批 5 文件 / 23 条用例，终态仍为 5 文件 / 23 条 |
| P5 | **删除面已落；提交形态＝已接受的提交形态偏差（收口轮终稿）** | `business` 挂点 19→0、theme −27 / ui-kit −82 行。第二轮该判据不可验收（全部改动在工作树：124 文件、669+/14166−）；本批已按职责拆成 `e4fd217`（整包替换，含五表迁移与 `business` 删除）／`a4ab55b`（包自绘文案跟随 app 档位）／`bc501d9`（第四轮卫生项）／`3dfc76c`（文档面）＋收口提交 `8a2bb94` 等；`P5` 原字面「单独一次提交、不与其他改动混写」未逐字成立，已登记为**已接受的提交形态偏差**（已推送，不重写历史；补偿随方案评估 §6.4、方案验收 §6 与本说明写入）。五表 numstat（对基线 `8ce3198`）：desktop 58+/58−、theme 0+/27−、ui-kit 126+/208−、website 26+/26−、workspace 68+/68− ⇒ 合计 278+/387−、净 −109；含新表 `soforge-patch.css` 51 行 ⇒ 六表净 −58（与方案评估 §6.1 区间估算的差为估算口径，口径见 §2.3）。styles 面全部落在 `e4fd217`：复算 `git show --numstat e4fd217 -- apps/desktop/src/renderer/src/styles` = 6 文件 **＋329 / −387（净 −58）**，与方案验收 AC-25 实算的六表净 −58 逐枚吻合（方案评估 §6.1 的估算区间 −178~−201 只是估算、不成立） |
| P6 | 已完（收口轮） | 根 `package.json` 净 1+/6−（`ui/*` glob、四条 scripts、依赖位）；`free-mode-gate.test.ts` 换判据；门禁串见方案验收 §1.2 第二轮。**收口轮（第六轮）**：独立验收 11 条门禁 RC=0；desktop `npm test` 137 文件 / 1284 passed＋1 skipped（`3dfc76c`），终态复读 139 文件 / 1297 passed＋1 skipped（多出部分属并发批）；`smoke:desktop` 尾行 PASS；根 `package.json` 无悬空 workspace |
| P7 | 已做完（收口轮：含两处口径更正） | 文档面同步命中 `AGENTS.md`、`README.md`、`docs/README.md`、`docs/REQUIREMENTS.md`、`docs/ARCHITECTURE.md`、`docs/DESIGN.md`、`docs/CONTRACTS.md`、`docs/news/README.md`；`docs/ARCHITECTURE.drawio` 现读 **3 个单元改动**（3 增 3 删，任务书转述的「4 处」以 diff 为准）；`scripts/check-package-boundaries.mjs` 现读 **注释 4 处 + 一句通过提示文本**（后者是另行授权的改动，判定逻辑未动，见方案评估 §5.4）。**收口轮（第六轮）**：OPEN-09（`AGENTS.md`／`docs/CONTRACTS.md` 行号锚漂移）仍开放、待用户授权；本次不动 `AGENTS.md` 与 `docs/CONTRACTS.md` |

## 7. 复算命令（实施棒开工即取）

**第二轮更正：命令 1~3 原样已不可执行**——它们直读 `ui/react-ui/src/styles/tokens.css` 与 `…/styles.css`，而 `ui/` 整目录已随本批删除（本棒现读该路径 `existsSync` = false）。基线面只能经基线提交取，下面的形制全部改成 `git show 8ce3198:<路径>`，并已在本棒工作树逐条跑通（输出即 §2.4 与 `I-05` 的现读数）。

**第二轮收尾复跑（本棒逐条原样执行，非转述）**：命令 1 → `ironcore 49/32/28`、`nexus 49/29/26`、`daylight 49/13/9`，合计 `74/63/30`；命令 2 → 基线 A `66 枚 / 254 处`、C `87 枚 / 200 处`，现态 A 残留 `0 枚`、C `87 枚 / 192 处`，漂移恰 4 枚（`.ui-btn` 7→6、`.ui-btn--primary` 11→8、`.ui-btn--secondary` 6→4、`.ui-table--sm` 4→2），且该命令顺带读出仓内包样式表的 `.ui-*` 唯一类名 **349 枚**；命令 3 → `157 / 0 / 28 / 0`；命令 4 → `8` 条规则块（其中仅 `so-modal-overlay` / `so-drawer-overlay` 的 closed 态两条属本缺陷）；命令 5 → 首轮形制是**死探针**（双引号键名 vs 落码文件的单引号键名，恒得 0 条），已按下方自纠注改写后得 `20 条 / 13 枚`。**收口轮（第五轮）复跑**：命令 1 的三档读数 `ironcore 49/32/28`、`nexus 49/29/26`、`daylight 49/13/9` 与合计 `74/63/30` **逐值复现**（本棒 `tmp/r5-diff5.mjs`，与 `I-05`② 同口径 ⇒ 差集面不随摘钉变化）；命令 3 原样复跑得 `157 / 0 / 28 / 0` **逐值复现**（本棒第二次读数是 158，出自把注释算进去的口径，已按命令原文形制作废）；命令 4 包件仍 8 条规则块（本批未动依赖，`package.json` 里 `soforge-design` 版本未变）；命令 5 得 **`19 条 / 12 枚`**。命令 2 只依赖 `git show 8ce3198:` 的历史树，本轮未复跑（工作树无 CSS 改动）。

```bash
# 1) I-05 的 ② 口径：基线 tokens.css（:root + 皮肤档合成）vs 包 getPresetVars 逐皮肤差集
node --input-type=module -e '
import { execSync } from "node:child_process";
const mod = await import("./node_modules/soforge-design/dist/theme-config.js");
const src = execSync("git show 8ce3198:ui/react-ui/src/styles/tokens.css").toString();
const bucket = {};
for (const b of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const m = b[1].match(/data-theme-style=.?(ironcore|nexus|daylight)/);
  const s = m ? m[1] : /:root/.test(b[1]) ? "base" : null;
  if (!s) continue;
  bucket[s] = bucket[s] || {};
  for (const d of b[2].matchAll(/--ui-([\w-]+):\s*([^;]+)/g)) bucket[s][d[1]] = d[2].trim();
}
const norm = (v) => String(v).replace(/--ui-/g, "--so-").replace(/\s+/g, " ").trim();
let raw = 0, visual = 0; const uniq = new Set();
for (const skin of ["ironcore", "nexus", "daylight"]) {
  const eff = { ...bucket.base, ...bucket[skin] };
  const pv = mod.getPresetVars(skin) || {};
  const map = {}; for (const k of Object.keys(pv)) map[k.replace(/^--so-/, "")] = String(pv[k]).trim();
  const cmp = Object.keys(eff).filter((k) => k in map);
  const r = cmp.filter((k) => eff[k] !== map[k]);
  const v = r.filter((k) => norm(eff[k]) !== map[k]);
  raw += r.length; visual += v.length; v.forEach((k) => uniq.add(k));
  console.log(skin, "可比", cmp.length, "字面不等", r.length, "观感不等", v.length);
}
console.log("合计 字面", raw, "观感", visual, "唯一", uniq.size);
// 期望：49 / 32 / 28、49 / 29 / 26、49 / 13 / 9，合计 74 / 63 / 30；对照钉回面见命令 5

# 2) A / C 分桶两臂（基线数 + 现态残留 + C 组处数漂移逐枚点名）
node -e '
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const D="apps/desktop/src/renderer/src/styles";
const repo=new Set([...cp.execSync("git show 8ce3198:ui/react-ui/src/styles/styles.css").toString().matchAll(/\.ui-[A-Za-z0-9_-]+/g)].map(m=>m[0]));
const base=["desktop.css","theme.css","ui-kit.css","website.css","workspace.css"].map(f=>cp.execSync("git show 8ce3198:"+D+"/"+f).toString()).join("\n");
const cur=fs.readdirSync(D).filter(f=>f.endsWith(".css")).map(f=>fs.readFileSync(path.join(D,f),"utf8")).join("\n");
const uniq=(t)=>[...new Set(t.match(/\.ui-[A-Za-z0-9_-]+/g)||[])];
const occ=(t,c)=>{let n=0,i=0;while((i=t.indexOf(c,i))!==-1){const a=t[i+c.length];if(!a||!/[A-Za-z0-9_-]/.test(a))n++;i+=c.length}return n};
const A=uniq(base).filter(c=>repo.has(c)), C=uniq(base).filter(c=>!repo.has(c));
console.log("基线 A",A.length,"枚/",A.reduce((s,c)=>s+occ(base,c),0),"处 | C",C.length,"枚/",C.reduce((s,c)=>s+occ(base,c),0),"处");
console.log("现态 A 残留",A.filter(c=>occ(cur,c)>0).length,"枚 | C 现态",C.filter(c=>occ(cur,c)>0).length,"枚/",C.reduce((s,c)=>s+occ(cur,c),0),"处");
for(const c of C){const b=occ(base,c),a=occ(cur,c);if(b!==a)console.log("  漂移",c,b,"->",a)}
// 期望：基线 66/254 与 87/200；现态 A 残留 0、C 87/192；漂移恰 4 枚且全部属 business 块

# 3) 现态皮肤挂点 / business / !important / @layer（去注释口径）
node -e '
const fs=require("node:fs"),path=require("node:path");
const D="apps/desktop/src/renderer/src/styles";let t=0,b=0,imp=0,layer=0;
for(const f of fs.readdirSync(D).filter(x=>x.endsWith(".css"))){
  const s=fs.readFileSync(path.join(D,f),"utf8").replace(/\/\*[\s\S]*?\*\//g," ");
  t+=(s.match(/\[data-theme-style\s*=\s*.?[a-zA-Z]/g)||[]).length;b+=(s.match(/data-theme-style\s*=\s*.?business/g)||[]).length;
  imp+=(s.match(/!important/g)||[]).length;layer+=(s.match(/@layer/g)||[]).length}
console.log("data-theme-style",t,"| business",b,"| !important",imp,"| @layer 声明",layer);
// 期望：157 / 0 / 28 / 0（字面口径 data-theme-style 是 160，差 3 处在注释里；AC-17 要的是 @layer 声明为 0。收口轮按本命令原样复跑得 157 / 0 / 28 / 0 逐值复现（本棒另有一次 158 的读数是未去注释的口径，作废））

# 4) 包侧 pointer-events 全枚举（I-18 / I-31 的 8 条口径自证）
node -e '
const fs=require("node:fs");
const css=fs.readFileSync("node_modules/soforge-design/dist/styles.css","utf8");
const rules=[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m=>/pointer-events/.test(m[2]));
console.log("含 pointer-events 的规则块 =",rules.length);
for(const r of rules)console.log("  ",r[1].trim().replace(/\s+/g," ").slice(0,90));
// 期望 8 条；其中只有 so-modal-overlay / so-drawer-overlay 的 closed 态两条属本缺陷（收口轮复跑包件仍 8 条——本批未动依赖）

# 5) 实际钉回面（I-05 的 ① 口径，读落码文件而非基线）
node -e '
const fs=require("node:fs");
const s=fs.readFileSync("apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts","utf8");
const decl=s.match(/--so-[a-z0-9-]+\x27\s*:/g)||[];
console.log("钉回声明条数",decl.length,"唯一枚数",new Set(decl).size);
// 期望 **19 条 / 12 枚（ironcore 5、nexus 5、daylight 9）**——收口轮按用户裁定摘掉 nexus 档 `--so-focus-ring` 后的现读；第四轮该命令跑出的原值是 20 条 / 13 枚（nexus 6），摘钉落地前以原值作对照，摘钉后以本行为准
// 本棒第二轮自纠：该命令首轮写的是双引号形制（`"--so-…" :`），而落码文件用单引号键名——
// 首轮形制**恒得 0 条**，是死探针。`\x27` 是单引号的转义写法，为的是能整段放进 shell 的单引号里。
```

> 引用面说明：包文件路径写作 `node_modules/soforge-design/dist/…`，**装依赖之前不存在**；本批文档不把它当作仓内证据面，所有来自包的事实都在本文档正文里以「本轮实测」措辞给出，上表命令是给实施棒的复现手段而非引用锚。基线面（`ui/react-ui/**`）已不在工作树，只能按 `git show 8ce3198:<路径>` 取，且该形制**取到的是迁出前内容**，不要与 `fs.readFileSync` 的现态内容混在同一张表里比较。

## 8. 回滚与还原依据

| 面 | 依据 |
| --- | --- |
| 整批回滚 | 基线提交 `8ce3198`（`chore(baseline)`）。逐文件还原形如 `git show 8ce3198:apps/desktop/src/renderer/src/styles/ui-kit.css > 目标路径`，**不用 `git checkout --`**——工作树里可能并存其他棒的未提交 hunk |
| `business` 删除（D-04） | 单独一次提交，只含删除；还原即 revert 该提交。删除面第一轮现读 18 条规则 / 116 物理行（theme 表 5 条 32 行散块 + ui-kit 表 13 条 84 行连续块）。**第二轮实测**：`data-theme-style='business'` 挂点 19→0，`theme.css` 净 −27 行、`ui-kit.css` 净 −82 行（含 `I-14` 的改写与 `I-08` 改名，纯删除量无法从行数直接读出）；`Q-01` 未拍期间，该差值不作「删除量吻合」的判据。**收口轮终稿**：提交已按职责拆分（`e4fd217`／`a4ab55b`／`bc501d9`／`3dfc76c`＋收口提交 `8a2bb94` 等）；`P5` 原字面「单独一次提交、不与任何其他改动混写」未逐字成立，已登记为已接受的提交形态偏差（已推送，不重写历史；补偿见方案评估 §6.4 与方案验收 §6）。复原依据是基线 `8ce3198` 逐文件还原或 `git revert` 对应提交。原「本批改动仍整体留在工作树（124 文件、669+/14166−）」系第二轮历史读数，已过期 |
| 第二轮新增文件的退场形制 | `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts`（118 行）与 `apps/desktop/src/renderer/src/styles/soforge-patch.css`（第二轮实测 51 个换行 / `split('\n')` 口径 52 段）都是**本批新建**、基线提交里不存在，因此不能用 `git show` 还原，只能整体删除；四枚 `apps/desktop/tests/renderer/soforge-*.test.tsx`（16 条用例）同属新建。删除顺序：先撤 `main.tsx` 的两处引入（样式 import 与 DEV 守卫调用），再删文件，否则 `@soforge/desktop` 构建即断 |
| 皮肤不回退 | 回滚判据不是「看起来差不多」。**原口径写的是「§7 命令 1 的差集为空」，第二轮复算证明该判据永不可能成立**（静态观感差就有 63 条，见 `I-05`）。改判为两问：① 差集内每枚要么出现在 `SF_TOKEN_PINS`、要么被 app 自有令牌（`--brand-*` 一族）接管，逐枚给归属；② 剩下的那一枚都须在真机读数里证明「换包前后同节点同属性同值」——该半属**客观不可执行腿**（`ui/react-ui` 已整包删除、迁出前面不可起，方案验收 §1.1b），不得写成「未执行」；可达半由 `AC-05`／`AC-07` 逐枚等值与钉回面承接（第六轮摘钉后复读 19/19 × 2 视口，见方案验收 §1.2e 与 §6） |
| 互链 | 本文档的归级结论若与 [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md) §5 的阶梯定义冲突，以需求清单为准并回改本表；风险与缺口处置见 [方案评估](1104-UI框架全面适配为soforge-design-方案评估.md)；每条判据的可执行形制见 [方案验收](1104-UI框架全面适配为soforge-design-方案验收.md)；后续新代码怎么写见 [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md) |
