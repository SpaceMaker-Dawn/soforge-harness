# 1104 UI框架全面适配为soforge-design — 方案验收

| 项 | 值 |
| --- | --- |
| 需求号 | 1104 |
| 需求名 | UI框架全面适配为soforge-design |
| 状态 | **已收口（2026-12-15 Leader 范围放行）**：终态 28 条＝**通过 25／客观不可执行腿 3／部分通过 0／失败 0／未执行 0**（三条腿单列、不计入通过集、不算失败、不拖整批判定、不得读成已通过，见 §1.1b 与 §6）；第六轮摘钉后复读见 §1.2e；收口验收结论见 §6。已执行项仍限只读读数与一次定向用例复跑（见 §3 边界，第三列为收口轮补的终态）。未执行登记：真机 T6 全条件（条件缺失）、`1101a AC-12`、GAP-07；v6 仍未冻结（待用户授权改版本行）；OPEN-09 仍待授权。历史：判据已按第二轮实测更正（§1.2b），静态半多条转「已执行」；真机半全部待执行。本棒未执行任何改码 |
| 关联文档 | [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md) · [实施方案](1104-UI框架全面适配为soforge-design-实施方案.md) · [方案评估](1104-UI框架全面适配为soforge-design-方案评估.md) · [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md) |

---

## 1. 判据规则

### 1.1 四态标注（收口轮加第四态）

每条判据必须落在下表四态之一，**不许写成"应当…"的计划句**：

| 标注 | 含义 |
| --- | --- |
| 未执行 | 本棒（需求分析）没有跑过，命令是给实施棒的。本文件绝大多数条目属此类 |
| 已执行（基线） | 本棒在干净树上跑过，数值即迁移前基线锚，实施后须与之比较 |
| 不适用 | 该判据要等某个前置阶段完成后才存在（写明前置阶段号） |
| 客观不可执行（收口轮＝第五轮新增） | 判据要求的**前置样本或历史面在本 checkout 已不存在**，任何执行臂都给不出读数。它既不记通过、也不记「未执行」，更不记「已验」；本文件只有三条腿属此类，逐条见 §1.1b |

### 1.1b 客观不可执行三条腿（收口轮按用户裁定改判）

| 腿 | 成因（为什么跑不出来） | 替代取证手段（本批实际用的） | 落点 |
| --- | --- | --- | --- |
| `AC-13` 的「无效值」半 | app 从不向 `SoSelect` ／ `SoDatePicker` 传 `invalid` ／ `error` 一类入参（本棒现扫 `apps/desktop/src/renderer/src` 里 `invalid={` 与 `error={` 的 JSX 写入 **0 处**）⇒ 包侧发该类的那条分支在调用面上不可达，真机点不出样本 | **静态推导**：包 `node_modules/soforge-design/dist/components/SoSelect.js` 现读 335／371／372／373 行的 `disabled && "is-disabled"`、`open && "is-open"`、`hasError && "is-invalid so-control--invalid"`，`node_modules/soforge-design/dist/components/SoDatePicker.js` 现读 440／472／473／474 行同四条形制；再加包 `node_modules/soforge-design/dist/styles.css` 与 `node_modules/soforge-design/dist/tokens.css` 里 `.is-` 各 **0 处**。这只证「包发了没人消费」，**不证** app 传错值时 `.so-control` 的边框表现 | `AC-13` 行 |
| `AC-17` 的「与迁出前同格比对」半 | 迁出前的对照面是 `ui/react-ui`，该目录已随 `e4fd217` 整包删除、磁盘上无 `ui/`（本棒现读：仓根 `ui` 目录 No such file or directory，`git log --oneline -1 -- ui` 停在删除它的那枚提交）⇒「同一格 × 旧包」的真机读数起不出来，且不可能再起 | **历史提交对比**：`git show 8ce3198:ui/react-ui/src/styles/tokens.css` 取迁出前签样值，与安装件 `node_modules/soforge-design/dist/tokens.css` 及包自己的 `getPresetVars()` 逐枚比（差集即 `D-03` 的钉回集）；观感结论由 `AC-05`（逐枚等值）与 `AC-07`（钉回面）承接，本腿不另出结论 | `AC-17` 行 |
| `AC-26` 的 `I-15` 行 | 全仓唯一的 `SoTable` 注入点 `apps/desktop/src/renderer/src/components/settings/SettingsWorkflowsPanel.tsx` 现读 74 行只传 `columns` 与 `data`，其列定义（现读 46-52 行）只写 `key`／`title` ⇒ 不传 `align`／`ellipsis`／`sortable`，没有能让 `data-align` 落地的运行时样本 | **静态推导**：包 `node_modules/soforge-design/dist/components/SoTable.js` 现读 247 与 446 行的 `"data-align": column.align`、现读 442 行的 `column.ellipsis && "so-table__cell--ellipsis"`、现读 128／239 行的 `column.sortable` 分支——只证「形制在场」，**不证**本批树上跑通过 | `AC-26` 行 |

**这三条腿的标注纪律（收口轮写死，不接受合并读法）**：「客观不可执行」≠「未执行」——后者是「该跑而本棒没跑」，责任在未执行方、后续轮次要补跑；前者是「跑不出来」，补跑多少轮都拿不到读数。它也 ≠「已验／已通过」——**后来者不得把这三条读成已通过**：既不得据此把 `AC-13`／`AC-17`／`AC-26` 计入通过集，也不得让它们继续挂在「部分通过」里拖整批判定（三条腿的**可达半**读数已在 §1.2c／§1.2d 与独立验收报告里逐值在册）。判定标签的最终措辞归验收棒，本文件只改判据。

### 1.2 本棒已执行的基线读数

| 命令 | 结果 | 用途 |
| --- | --- | --- |
| `npm run typecheck` | RC=0（末段 `@soforge/react-ui@0.1.0 typecheck` → `tsc --noEmit`） | 迁移后须仍为 0，且末段不再出现该包名 |
| `npm test` | RC=0（`@soforge/desktop` 132 文件 / 1262 passed + 1 skipped；`@soforge/react-ui` 9 文件 / 76 passed） | 迁移后 desktop 侧不得减少通过数；react-ui 侧整块消失属预期 |
| `npm run check:docs` | RC=0（五段串联） | 本批文档自身的硬闸门 |
| `npm run check:ai` | RC=0（3 个包内检查入口） | 包边界脚本改注释后须仍 0 |
| `npm run build -w @soforge/desktop` + `npm run smoke:desktop` | RC=0，冒烟尾部 `PASS：启动、插件装配、界面加载与退出顺序均符合预期` | 终态判据（见 AC-24） |
| `node -e` 数 app 五表 `data-theme-style` | **179 处**（ironcore 122 / nexus 24 / daylight 14 / business 19） | AC-06 的分母 |
| `node -e` 数 app 五表 `@layer` | **0 处** | AC-17 前提 |
| `node -e` 数 app 五表 `!important` | **30 处 / 15 条规则，命中包类名 0 处** | AC-18 前提 |
| `node -e` 数 A 组包类名 | 66 唯一 / 254 规则 / 1605 物理行；朴素改名 66/66 命中 | AC-08、AC-25 |
| `node -e` 数 C 组非包类 `ui-*` | 87 唯一 / 200 处 | AC-09 |
| `node -e` 数 business 挂点物理行 | 18 规则 / 116 行 | AC-20 |

> **本表是首轮基线，不抹。** 本棒第二轮原样复跑其中可复算的行：`data-theme-style` 的 179 处与按皮肤拆分（122 / 24 / 14 / 19）**已复现**（形制 = 属性选择器任意引号；同集的「出现次数」口径是 180）；C 组 87 枚 / 200 处、A 组 66 枚 / 254 处亦逐值复现，但 A 组 66 枚里有 1 枚（`.ui-popover`）只活在注释里、去注释口径是 65 枚。C 组现态处数已变 192。逐条更正见 §1.2b 与对应 AC 行。

### 1.2b 第二轮现读（实施棒落码后，本棒在同一条命令上复跑）

写面纪律同 §1.2：以下都是本棒本轮 `node` 直读工作树所得，**不含任何真机读数**；基线面一律经 `git show 8ce3198:` 取（命令形制见实施方案 §7）。

| 面 | 第一轮（基线） | 第二轮（现态） | 口径与判读 |
| --- | --- | --- | --- |
| app CSS 命中 A 组包类名 | 66 枚 / 254 处 | **0 枚 / 0 处** | 类名字面口径；同集朴素改名的 `so-` 形制现读 70 枚 / 241 处 |
| app CSS 的 C 组非包类 `ui-*` | 87 枚 / 200 处 | **87 枚 / 192 处** | 唯一枚数不变 ⇒ `I-10` 未被波及；−8 处全部由 business 块带走（`ui-btn`、`ui-btn--primary`、`ui-btn--secondary`、`ui-table--sm` 四枚），见实施方案 §2.4 |
| app 源面 `ui-*` 字面 | 6 枚 / 81 处（A 组手写包类） | **A 组 0**；裸 token 留档 4 枚 / 26 处，含 `--ui-*` 属性名口径 7 枚 / 31 处 | 三口径都真，引用必带口径名（`FE-18`）。**第二轮自纠**：4 枚里有 2 枚（`ui-kit`、`ui-scale`）命中的是文件名（`import './styles/ui-kit.css'` / `./services/ui-scale`），**真类名残留 = 2 枚 / 22 处**（`ui-control--sm` 19、`ui-modal__close` 3）。**原 P2 判据「JSX `ui-` 命中 0」作废**，按本行的 A 组判定 |
| `--ui-*` 自定义属性 | 11 枚 / 53 处 | **6 枚 / 26 处** | 去注释口径；剩余集与 `I-08` 预告逐枚吻合 |
| `[data-theme-style=…]` 挂点 | **179 处**（形制 = 属性选择器 `\[data-theme-style\s*=\s*["']?<皮肤名>`，任意引号；拆分 ironcore 122 / nexus 24 / daylight 14 / business 19，相加即 179） | **160 处**（同形制复现）；去注释 157 | 首轮读数**本棒第二轮复跑复现**，未失真：business 19 处归零、其余三值 122 / 24 / 14 逐值不动 ⇒ AC-06 静态半已接住。**自纠一条**：本棒在本轮中途曾把该数改记为「161 处（字面）/ 基线复算 180，取不出 179」，成因是换成「`data-theme-style` 出现次数」口径却未标注口径名——出现次数口径确为 180 → 161；三形制净减同为 19 处。**该次改写是本轮缺陷，已复原** |
| `@layer` 声明（app 六表） | 0 处 | **0 处** | 去注释口径。补丁表在注释里提到 `@layer` 3 次，字面口径会读成 3——**必须用去注释口径判 AC-17**，否则新表自造假红 |
| `!important`（app 六表） | 字面 30 / 去注释 29 | **字面 31 / 去注释 28** | 补丁表声明本体 0 处（AC-10 硬项）；字面 +1 来自补丁表注释里的两处提及减去 business 带走的一处声明 |
| 令牌钉回面 | 任务书口径 43 枚（未复算） | **13 枚唯一 / 20 条声明**（ironcore 5 / nexus 6 / daylight 9） | 读 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 的 `SF_TOKEN_PINS`；静态差集另报 63 条 / 30 枚（实施方案 `I-05` 的②口径）——**43 两条口径都取不出，已弃用** |
| 补丁表与新增件 | 不存在 | `apps/desktop/src/renderer/src/styles/soforge-patch.css` 50 行（**第二轮复算：实测 3,624 字节 / 51 个换行，`split('\n')` 口径 52 行；原口径按早先代次的行数推导，现以换行实测替换**）/ 4 条规则；`theme-definitions.ts` 118 行；`apps/desktop/tests/renderer/` 下四枚 `soforge-*.test.tsx` 共 16 条用例 | `wc -l` 口径行数；规则数按「选择器 + 声明块」解析。**16 条用例是本棒第二轮自跑读数**：`npx vitest run --project dom` 指定四枚文件 → 4 files / 16 tests passed，RC=0（2.11s）；全量 `npm test` 未复跑 |
| 遮罩钩子注入覆盖 | 不适用 | `<SoModal` 站点 10 处 / `sf-modal-hit-safe` 注入 10 处 | 源面字面口径，10/10 ⇒ AC-27 的静态半成立 |
| `@soforge/react-ui` 引用 | 26 文件 / 31 条 import | 源面 **0 命中**；`ui/` 目录不存在（66 文件删除） | AC-01 达成（本棒未拿 `git grep` 当全仓结论，扫的是 `apps/desktop/src/renderer/src` 的 ts/tsx 全集） |

### 1.2c 第三/四轮现读（文档面同步轮，本棒 `node` 直读工作树 + `node_modules` 产物）

> 起因是用户四项新裁定与编码棒并发落码后，本文档若干判据与现实冲突（`AC-05` / `AC-14` / `AC-18` / `AC-28` 四行已就地更正）。本表是那些更正的公共读数面；口径一律写进表内，不沿用第二轮数字。

| 面 | 现读 | 口径 / 复算命令 | 落在哪条判据 |
| --- | --- | --- | --- |
| 主题属性普查 | `data-theme-style`：repo 23 文件 / 622 处，`apps/desktop` 9 文件 / 172 处，app 五表 161 处，包 dist 32 处；`data-ui-theme`：**收口轮更正**——入闸文档面 4 文件 / 9 处（原写 7 处）、含取证件面 12 文件 / 53 处，且**全在文档叙述里**（代码 0、包 0；两种口径见 `AC-14` 行与 §1.2d）；`data-so-theme`：包 dist 11 处 / app 测试 4 处；`data-theme-mode`：包 dist 5 处 / app 测试 3 处 | 复算口径：逐文件按 `split` 属性名累加出现次数；除 `node_modules/soforge-design/dist/`（包面单列）外，跳过各级 `dist` / `out` / `tmp` / `.vite`——不跳 `dist` 会把 `apps/desktop/src/renderer/dist` 的旧打包件算进来（本棒首轮即被它灌出 387 KB 噪声） | `AC-14` |
| 包内置主色 | `ironcore:dark` `#f0a030`、`nexus:dark` `#00f0ff`、`daylight:light` `#155e75`（六档键集齐：`ironcore:dark` 与 `ironcore:light`、`nexus:dark` 与 `nexus:light`、`daylight:dark` 与 `daylight:light`） | 复算口径：在 `node_modules/soforge-design/dist/preset-tokens.js` 里按档位键名（形如 `"ironcore:dark"`）起点切 1,400 字符窗，取窗内 `--so-color-primary` 的字面 | `AC-05` |
| app 钉回面 | 20 条声明 / 13 枚唯一（ironcore 5 / nexus 6 / daylight 9），主色族只在 daylight（`#0e7490` / `#0b5c73` / `#084c60`） | 读 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 的 `SF_TOKEN_PINS`，正则形如 `'--so-[a-z0-9-]+':`（**单引号键名**，双引号口径恒得 0） | `AC-05`、`AC-07` |
| `--so-focus-ring` 消费面 | 包侧**只有定义、无消费**：`node_modules/soforge-design/dist/tokens.css` 定义 4 处、`node_modules/soforge-design/dist/preset-tokens.js` 定义 6 处，`var(--so-focus-ring)` 在整个包件 **0 处**（camelCase `focusRing` 亦 0）；app 六表定义 0 / 消费 0，app 侧唯一写入是 nexus 档那枚钉回 | 复算口径：定义侧对 `node_modules/soforge-design/dist/tokens.css` 与 `node_modules/soforge-design/dist/preset-tokens.js` 数 `--so-focus-ring` 跟 `:`／`=` 的命中，消费侧对整个包件与 app 六表数 `var(--so-focus-ring` 前缀命中（两侧分列，不合并报数） | 需求清单 `Q-09`（待第四轮定论） |
| 减动效面 | 包 `node_modules/soforge-design/dist/styles.css` 一枚 `@media (prefers-reduced-motion: reduce)` 段（现读 3573-3598 行，26 行 / 515 字符）：**21 枚选择器**共用 `animation: none !important` 与 `transition: none !important` 两条声明，选择器含 `.so-modal-overlay` / `.so-modal` / `.so-drawer-overlay` / `.so-drawer` / `.so-switch__thumb`；app **五表各有**同形制段（`apps/desktop/src/renderer/src/styles/desktop.css` 现读 4450 行起、`apps/desktop/src/renderer/src/styles/theme.css` 632 行起、`apps/desktop/src/renderer/src/styles/website.css` 9125 行起、`apps/desktop/src/renderer/src/styles/workspace.css` 3862 行起、`apps/desktop/src/renderer/src/styles/ui-kit.css` 1598 行起；逐表恰一枚同形制段，无第二枚），把时长压到 `0.01ms` / `0.001ms`，段内 `!important` 合计 **15 处**（desktop 4 / theme 3 / website 4 / workspace 4，`ui-kit.css` 段内 0 处）；`no-animations` 在 `apps/desktop/src`（跳各级 `dist`）**0 个写入点** | 复算口径：对上列五表各自的 `@media (prefers-reduced-motion: reduce)` 块（块起点即那五个行号）做花括号配平，块内数 `!important` 字面与选择器枚数 | `AC-18` |
| 包自绘文案档位 | `LocaleProvider` 挂载 **1 处**（`apps/desktop/src/renderer/src/main.tsx` 里 `DesktopRoot` 的 `<LocaleProvider locale={soLocale}>`，套在 `ThemeProvider` 内层），数据源是新增桥模块 `apps/desktop/src/renderer/src/runtime/services/soforge-locale.ts`（`SF_LOCALE_BY_DESKTOP` 是 `Record<DesktopLocale, SoLocale>` 六档闭集、**无 default 分支**，`zh-TW` / `ja-JP` / `ko-KR` / `de-DE` 显式落中文档） | 读 `apps/desktop/src/renderer/src/main.tsx` 与 `apps/desktop/src/renderer/src/runtime/services/soforge-locale.ts`；用例 `apps/desktop/tests/renderer/soforge-locale-dom.test.tsx` 6 条 | `AC-05` 相邻面、实施方案 `I-28`、`E-04` |
| 新增件体量 | `apps/desktop/tests/renderer/soforge-*.test.tsx` = **5 文件 / 22 条用例**（抽屉 3 + 主题 6 + 遮罩注入 3 + Esc 兜底 4 + 文案档位 6）；`soforge-locale.ts` 2,959 字节 / 52 换行；`soforge-patch.css` 3,624 字节 / 51 换行 / 4 条规则 / md5 `7ed1c043017aa3acb50b3582b9b3f607`（`!important` 字面 2 处，均在注释里，声明本体 0 处）；`theme-definitions.ts` HEAD `a4ab55b` 5,277 字节 / 118 换行 → 工作树 6,921 字节 / 134 换行（`git diff HEAD` 该文件 +16 行**全是注释**，钉回表 20 条声明 / 13 枚唯一不变） | `node -e` 直读工作树 + `md5sum`；用例数 = 行首 `it(` / `test(` 字面计数 | §1.2b 各行、`AC-10`、`AC-24` |
| 未提交面 | 工作树在 `a4ab55b` 之上另有 `theme-definitions.ts`、`soforge-drawer-patch-dom.test.tsx`、`soforge-modal-hit-safe-dom.test.tsx` 三处改动与一枚未跟踪探针 `tests/renderer/__probe-old-drawer-patch.test.tsx`——**编码棒本轮并发持有**，本棒只读不改。**收口轮更正该行两处**：① 该行点名的未跟踪探针 `apps/desktop/tests/renderer/__probe-old-drawer-patch.test.tsx` 磁盘**已无此件**（随 `bc501d9` 清理），复算 `ls` 该路径报 No such file；② 该行说的「三处改动」已提交，本棒 1104 侧工作树恰 2 枚 `M`——`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts`（摘 `Q-09` 那枚钉）与 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx`（补 `EXPECTED_PIN_NAMES` 名单锁，两枚随后随本批第五轮提交入库）；**判据必须按路径限定**：收口轮收尾再读，整目录 `git status --porcelain -- apps/desktop` 已是 **10 枚 `M` ＋ 4 枚未跟踪**，多出的 8 枚属并发 1105 批（见下行与本目录 方案评估 §7 现态句），不属本批 | `git status --porcelain -- apps/desktop` | 一切以换行/字节/用例数为读数的判据都须按提交时点复算 |

### 1.2d 收口轮（第五轮）现读

| 面 | 现读 | 口径 / 复算命令 | 落在哪条判据 |
| --- | --- | --- | --- |
| 令牌钉回面（摘钉后） | **12 枚唯一 / 19 条声明**（ironcore 5 / nexus 5 / daylight 9）——较第四轮的 13 / 20 恰少一枚，差值就是 nexus 档的 `--so-focus-ring`（`Q-09` 已裁定删钉） | `node` 解析 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 里 `const SF_TOKEN_PINS` 的键集（逐档数以 '--so-' 起始的键名字面）。**枚数的常驻对照面是该测试文件的 `EXPECTED_PIN_NAMES`（摘错一枚即红）**，本表只记当轮读数、不作固定数 | `AC-07`；需求清单 `D-03`／`Q-09` |
| 摘钉落码态 | 工作树现读 nexus 档内以 '--so-focus-ring' 为键的声明行 **0 处**（该文件 7,169 字节 / 135 换行，余 2 处令牌字面全在注释里）；该改动随本批第五轮提交入库（取数时点 HEAD `3dfc76c` 侧仍是带钉的 6,921 字节 / 134 换行；第四轮基线口径是 `a4ab55b` 的 5,277 字节 / 118 换行） | `node` 直读工作树 + `git diff --numstat HEAD -- <逐文件>` = 9/8（`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts`）与 74/1（`apps/desktop/tests/renderer/soforge-theme-dom.test.tsx`）——**这两组数是摘钉改动入库前的读数，入库后同命令归零，复算须改读第五轮那条提交**；**不要跑整目录口径**——收口轮收尾时 `-- apps/desktop` 已含并发 1105 批的 10 行，其中与本批无关的有 8 行 | `D-03` 的收口顺序：文档面先收（本行）→ 删代码行（已落工作树）→ 提交（随本批第五轮落地） |
| 用例面 | 5 文件 / **23 条**用例（抽屉 3 + 主题 **7** + 遮罩注入 3 + Esc 兜底 4 + 文案档位 6）——主题文件由 6 增至 7，新增那条是「钉值名单锁：逐档名单确定，行内 `--so-*` 集与声明集双向相等」 | 行首可选空白 + `test`／`it` + 可选后缀 + 左括号 的字面计数。**别用裸 `test(` 词边界口径**：它会把源码里的 `/.test(/` 正则调用算进来（本棒第四轮即因此误记 28 条，真值 22） | `AC-06`、`AC-07`、`AC-11`、`AC-16`、`AC-24` |
| 减动效与补丁表面（存续核） | `soforge-patch.css` 未动：3,624 字节 / 51 换行 / md5 `7ed1c043017aa3acb50b3582b9b3f607`，且 `a4ab55b`／`bc501d9`／HEAD（即 `3dfc76c`）／工作树四处取值**逐字节相同**——这是 `bc501d9` 提交说明里那句「表头注释合法提到旧包路径即造成假红」失效的复算入口（逐字引文见方案评估 §6.2c 第 1 行）（点名更正见方案评估 §6.2c） | `git show <rev>:apps/desktop/src/renderer/src/styles/soforge-patch.css` 逐枚 md5；旧谓词对含注释原文命中 **0** | `AC-11`、`AC-16`、`AC-18` |

### 1.2e 收口轮（第六轮）现读：摘钉后复验（head `9a00ad7`）

| 面 | 现读 | 口径 / 复算命令 | 落在哪条判据 |
| --- | --- | --- | --- |
| 令牌钉回面（摘钉后） | **19 条声明 / 12 枚唯一**（ironcore 5 / nexus 5 / daylight 9），与 `EXPECTED_PIN_NAMES` 逐枚一致（diff 空）；解析自证 decl 19 / uniq 12 | 解析 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 的 `SF_TOKEN_PINS`；名单对照面 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的 `EXPECTED_PIN_NAMES`；复读件 `docs/test-evidence/1104-static-ac07-post-unpin.json`（head `9a00ad7`，overall PASS） | `AC-07` |
| `--so-focus-ring`（摘钉后） | 钉回面声明 **0 条**、`unpinned=true`；真机计算值仍存在（包侧主题定义给出，三皮肤两视口读数在册），**仅记录、不参与等值断言** | 同上静态件 `focusRing` 段；`--so-focus-ring` 三皮肤真机 computed 值见读证件 | `AC-07`、需求清单 `Q-09` |
| 三皮肤 × 双视口（子句① 主色） | **6 / 6** 通过：ironcore `#f0a030`、nexus `#00f0ff`、daylight `#0e7490`（包内置 daylight `#155e75` 被钉值覆盖，`expectedSource=pin`，按钉值判）；注册名 `sf-ironcore` / `sf-nexus` / `sf-daylight`，短名 `ironcore` / `nexus` / `daylight`，mode `dark` / `dark` / `light`；切换 3 / 3；行内 `--so-*` 写集与钉回集双向相等 3 / 3、`inlineHasRing` 三皮肤皆 false | 真机探针 `docs/test-evidence/1104-probe-post-unpin-skins.cjs`；读数件 `docs/test-evidence/1104-read-post-unpin-skins-1320.json`、`docs/test-evidence/1104-read-post-unpin-skins-1024.json`；视口 1320×860 dpr 1.5、1024×702（请求 1024×700 被 minHeight 顶高）dpr 1.5；Electron 45.4.1 / Chromium 156.0.8078.100；`errors` 空 | `AC-05`、`AC-07` |
| 钉回面逐枚等值（子句②） | 1320 视口 **19 / 19** 等值、差 0（5 / 5 / 5 / 5 / 9 / 9）；1024 视口 **19 / 19** 等值、差 0 | 同上两枚读证件 `rows[].pins`／`eq`／`ne` 与 `summary.clause2` | `AC-05`、`AC-07` |
| 构建代次 | main `index.js` 1,109,042 B md5 `71a6a8488b873f5d6818ada25ce6d68b`；preload `index.js` 19,573 B md5 `4b5529030216cd110ba2038e56dcb79e`；renderer `index.html` 9,182 B md5 `712de0354f7a5b0ddf818e1afdce21fa`；`index-B6CKWOcs.js` 2,395,211 B md5 `facff93430f22c1d5c2c7eac6515232f`；`index-BQEklZDc.css` 602,481 B md5 `2f9c3342fee6c92ed8fbec06758759b1` | `docs/test-evidence/1104-static-ac07-post-unpin.json` `buildGen` 段；两视口 `gen_before` / `gen_after` 一致且 matchesBuildNow | `AC-24` 相邻面、全表取数一致性 |
| 结论 | `AC-05`／`AC-07` 经摘钉后复读确认**通过**；第六轮新增取证 5 文件（`docs/test-evidence/1104-probe-post-unpin-skins.cjs`、`docs/test-evidence/1104-read-post-unpin-skins-1320.json`、`docs/test-evidence/1104-read-post-unpin-skins-1024.json`、`docs/test-evidence/1104-static-ac07-post-unpin.cjs`、`docs/test-evidence/1104-static-ac07-post-unpin.json`）只读、未入库、未改；独立验收第六轮另有 5 件，见 §6.5 | 静态件 `verdict.overall = PASS` | `AC-05`、`AC-07` |

> 读法：§2 各行「本棒状态」列保留当轮（需求分析棒）自身边界读数、不抹；终态以 §6 收口验收结论为准。

## 2. 验收判据

### 2.0 手段限制条款（写死，不接受变通）

| 项 | 条款 |
| --- | --- |
| 触发范围 | 凡判据涉及**层叠名次、特异性胜负、`!important` 归属、令牌继承链**，一律走真浏览器 CSSOM 现读（`getComputedStyle` / `document.styleSheets`） |
| 原因 | 本仓测试环境的 jsdom 不解析 `@layer`：它会报 `Could not parse CSS stylesheet` 并返回 null sheet。于是 jsdom 里"读不到样式"与"样式正确"两种情况长得一模一样——套件只会**静默绿** |
| 禁止形制 | 用 `npm test` 通过来背书任何层叠类判据；用 jsdom 的 `getComputedStyle` 结果当作视觉等价证据；把包样式表按文本正则读出的"声明存在"当作"声明生效" |
| 允许形制 | jsdom 只用于结构/属性断言（类名、`data-*`、DOM 层级）；文本级判据只能用于"枚数普查"类结论，且必须同时报**口径名**（源码标识符 / 样式表选择器 / 产物 CSSOM），三个口径数值不同属正常 |
| 复现要求 | 真机读数的命令模板与预期 RC 见本文正文各条判据列；读数须同一轮取基线与现值，跨轮比对要写明基线来自 §1.2 的哪一行 |


### 2.1 装配与静态门禁

| 编号 | 判据 | 复算方式 | 本棒状态 |
| --- | --- | --- | --- |
| AC-01 | 渲染源面不再引用仓内 UI 包 | `grep -rn "@soforge/react-ui" apps/desktop/src \| wc -l` 输出 `0`；同命令先在迁移前跑一遍，应非 0（自证搜索口径能命中，再判 0） | 已执行（基线，非 0） |
| AC-02 | 新包符号全部可解析且 13 枚在用具名符号落到位 | `npm run typecheck` RC=0；再 `node -e` 枚举 `from 'soforge-design'` 的具名符号集，应 ⊇ `{Button,Select,Switch,Modal,Drawer,Table,Tabs,…}` 实际在用集（在用集由 `grep` import 行现取并打印，不硬编码） | 未执行 |
| AC-03 | 样式入口只有一处且只引主表 | `grep -n "soforge-design" apps/desktop/src/renderer/src/main.tsx` 应见 `soforge-design/styles.css` 一条且**不含** `tokens.css`；真机 `document.styleSheets` 中 `so-` 相关表为 2 组而非 4 组 | 未执行 |
| AC-04 | 五道门禁终态串全绿 | `npm run typecheck && npm run build && npm test && npm run check:docs && node scripts/check-ai-constraints.mjs`，逐条打 RC；`check:docs` 里 `check-five-piece` 与 `check-doc-refs` 两段须同时 0 | 未执行 |

### 2.2 主题、令牌与皮肤

| 编号 | 判据 | 复算方式 | 本棒状态 |
| --- | --- | --- | --- |
| AC-05 | 三套皮肤经框架主题面注册 | 真浏览器逐皮肤读：`document.documentElement.dataset.soTheme` 等于注册名（`sf-` 前缀集），`getComputedStyle(root).getPropertyValue('--so-color-primary')` **非空**；`mode` 维度 `data-theme-mode` 与 `themeModeOf` 结果一致。**判据更正（本棒第四轮现读，原句「且不等于包内置值」恒假）**：`node -e` 直读 `node_modules/soforge-design/dist/preset-tokens.js` 得包内置主色 `ironcore:dark` = `#f0a030`、`nexus:dark` = `#00f0ff`、`daylight:light` = `#155e75`；而 `SF_TOKEN_PINS` 只在 `daylight` 档钉了主色（`--so-color-primary` = `#0e7490`，另有 `-hover` / `-active` 两枚），`ironcore` / `nexus` **没有钉主色**——这两档「皮肤不回退」的定义就是**等于**包内置值，原句在这两档上必然读红。真回退判据改成两条：① 逐档读 `getPropertyValue('--so-color-primary')` 等于「该档钉回值，缺则包内置档位值」；② 只在**包改了值且 app 钉了回**的枚上断等号（`--so-color-success`、`--so-color-danger`、`--so-color-on-overlay`、`--so-shadow-card-hover`、`--so-shadow-button`、`--so-shadow-button-hover`，加 daylight 档另 3 枚调色板令牌），逐枚等于 `SF_TOKEN_PINS` 字面 | 未执行（真机半）。**静态半已执行（本棒第二轮自跑）**：`soforge-theme-dom.test.tsx` 6 条用例含「注册表三枚齐备」「`data-so-theme` 是注册名 / `data-theme-style` 是短名」「app 皮肤 store 直连 provider」，jsdom 绿；jsdom 读不出层叠名次，故不替代真机半；**收口轮（第六轮）**：摘钉后两视口三皮肤复读通过（§1.2e）⇒ 转通过 |
| AC-06 | 属性面不断：`data-theme-style` 仍承载短名且无双写打架 | 真浏览器读 `data-theme-style` ∈ `{ironcore,nexus,daylight}`（**不得是 `sf-*`**）；切换一次皮肤后该属性仍为短名；app 五表挂点命中数：基线 **179 处 → 现态 160 处**（形制 = 属性选择器 `\[data-theme-style\s*=\s*["']?<皮肤名>`，任意引号；本棒第二轮原样复跑实施方案 §7 命令 3 复现 160，去注释口径 157；按「出现次数」口径是 180 → 161）。**三形制净减同为 19 处**，与 `business` 那 19 处逐一对上；其余三值 122 / 24 / 14 逐值不动 ⇒ 减项只有皮肤删除这一族（`I-03` 的零改动预测成立） | 未执行（真机半）；静态半已执行（本棒第二轮复算，见 §1.2b 与本行判据） |
| AC-07 | 改值令牌钉回仓内签样值（皮肤不回退）。**原口径「43 枚」已弃用** | 实施方案 §7 命令 5 读 `SF_TOKEN_PINS` 现数钉回面（本棒第二轮：13 枚唯一 / 20 条声明；**该命令首轮写的是双引号键名形制，落码文件用单引号 ⇒ 恒得 0 条的死探针，第二轮已改写为 `\x27` 形制并复跑复现 20 / 13**）；真机三皮肤逐枚 `getComputedStyle(root).getPropertyValue('--so-…')` 等于迁出前签样值。**差集不为空不是失败**——失败定义改成两条：① 实施方案 §7 命令 1 的静态观感差（63 条）内每枚都有归属（在钉回表里，或被 app 自有 `--brand-*` 覆写接管）；② 未钉回且未被 app 接管的节点，真机换包前后同属性同值 | 未执行（真机半）；静态半已执行，见 §1.2b；**收口轮（第六轮）**：摘钉后 19 条 / 12 枚（与 `EXPECTED_PIN_NAMES` 一致）、两视口钉回面 19/19 等值差 0、`--so-focus-ring` 声明 0（真机计算值仅记录）⇒ 转通过 |
| AC-20 | `business` 皮肤整块删除且不残留 | `grep -rn "data-theme-style='business'" apps/desktop/src/renderer/src/styles \| wc -l` 输出 `0`（先在迁移前跑，应 19）；本次提交 `git show --stat` 只含样式表删除行，**不含任何其他改动**；净减物理行数与基线现读 116 的差值须在提交说明里解释 | **已执行（基线 19 处 / 116 行 + 第二轮现读 0）**：本棒第二轮现扫六表 `business` 命中 **0 行**（逐文件 `grep -c` 全 0）；净减实测 theme.css `0+/27−`。**「本次提交只含样式表删除行」这一判据在第二轮不可执行**——本批全部改动截至本轮仍在工作树未提交，且工作树混有源码、测试、`package.json` 等面（`I-30` 的收口与拆分口径见实施方案 §6 第二轮阶段落点 P5 行）；**收口轮（第六轮）**：判通过（收口文档补偿）——提交拆分与净减说明见方案评估 §6.4 与本文 §6；`P5` 原字面「单独一次提交、不与其他改动混写」未逐字成立，已登记为已接受的提交形态偏差（不重写历史、不 force push） |

### 2.3 覆写切换（类名、令牌、JSX）

| 编号 | 判据 | 复算方式 | 本棒状态 |
| --- | --- | --- | --- |
| AC-08 | A 组 66 枚包类名完成改名，且只改 A 组 | `node -e` 复算：app 五表中命中「仓内包类名集」的 `ui-*` 枚数应为 0；同时 `so-*` 命中数应为 66 枚（同集朴素改名）。两个数一起报，缺一即不可信 | **已执行（基线 66 枚 + 第二轮现态）**：A 组残留 0；改名后 66 枚在现态表内**全部在场、缺席 0**；现态 `.so-*` 唯一 70 枚 = 66 + 4 枚本批新写的包类引用（`.so-textarea__native`、`.so-dropdown__trigger`、`.so-dropdown__item--danger`、`.so-checkbox--disabled`，都是 `I-14` 把 `is-*` 换成包形制时引入的）。**枚数口径须写附**：66 枚是基线「字面」集，其中 `.ui-popover` 在基线与现态都只活在一句注释里（现态该枚为 `.so-popover`，非选择器）；按「去注释」口径基线 A 组是 65 枚，本棒第二轮已两侧对齐复算 |
| AC-09 | C 组 app 自有 `ui-*` 未被波及 | `node -e` 复算 C 组唯一枚数（实施方案 §7 命令 3），迁移后应仍为 **87**；若变小，说明有规则被删；若变 0，说明做了全局替换（缺陷） | **已执行（基线 87 + 第二轮现态）**：现态 `.ui-*` 唯一 **87 枚不变**、处数 **200 → 192**。本棒第二轮另取两条配对读数坐实"只动了 A 组"：基线五表 `.ui-*` 全量唯一 152 / 处数 451，现态唯一 87 / 处数 192；**基线有而现态无的恰为 65 枚（全部属 A 组改名集），现态新增 0 枚** |
| AC-12 | 令牌改名不改变皮肤读数 | 真浏览器三皮肤下读 `--so-control-height`、`--so-z-dropdown`、`--so-color-danger`、`--so-color-warning`，与迁出前 `--ui-*` 同枚读数一致；**特别核 desktop 的紧凑覆写**：该两处作用域内包控件高度变化须单独记录并判定是否接受（本轮现读 desktop 侧把高度压到 29 / 27 量级，包内置是 34 / 40 量级） | 未执行 |
| AC-13 | `is-*` 形制改写无残留（含"发而不消费"陷阱） | `node -e` 扫 app 五表：`is-` 选择器命中包节点形制（选择器同含 `.so-` 与 `.is-`）只允许命中白名单三枚（`is-disabled` / `is-open` / `is-invalid`）；命中集与实施方案 §5 映射表逐条对账，差集须为空或写明保留理由。另真机核一条：给 `SoSelect` 传无效值时读 `.so-control` 的 `border-color`，确认生效的是修饰类还是 app 的 `is-invalid` 声明 | 未执行（真机半）。**判据本棒第二轮已按实测更正**：原口径写「app 五表 `is-` 选择器只允许命中白名单三枚」不可执行——本棒现扫 app 六表 `is-*` 共 **316 处 / 100 唯一（去注释口径）**，绝大多数是 app 自有状态形制（C 组），与包无关。限定到「同选择器含 `.so-`」后为 **22 处 / 6 唯一**（全在 `ui-kit.css` 与 `workspace.css`）：白名单三枚占 15 处（`is-open` 8 / `is-disabled` 4 / `is-invalid` 3），余 **3 枚 7 处**——`is-soft` 3 处挂在 app 自有包裹层（`.composer-seat-select.is-soft .so-select__trigger`）属合法；`is-clickable` 2 处、`is-spinning` 2 处**是否真由包发出**正是本条「发而不消费」陷阱面，静态读不出（`E-08` 已记 `.so-table.is-clickable tbody tr` 的半边改名风险）。**收口轮改判**：其中「给 `SoSelect` 传无效值读 `.so-control` 边框」那一半，自本批起标 **客观不可执行**（成因＝app 从不传 `invalid`／`error`，无消费样本；替代取证＝§1.1b 第一行的静态推导）——该半不计通过也不计未执行，本条其余半仍是「未执行（真机半）」，**整条不得被读成已通过**；**收口轮（第六轮）终态**：客观不可执行腿 1（无效值半）；可达半通过、在册；不计入通过集、不算失败、不拖整批判定 |
| AC-14 | 主题属性面全仓普查一致 | `node -e` 全仓扫属性字符串（跳 `node_modules`、各级 `dist`、`out`、`tmp`、`.vite`；**必须跳 `apps/desktop/src/renderer/dist/`**——那里躺着一份旧构建产物，朴素 `grep -r` 会把它算进 app 面），逐枚报命中文件数与处数。**判据更正（本棒第四轮现读，原句两处失真）**：原句「`data-ui-theme` 应为 0，其余两枚应只在包侧定义体出现」——(1) `data-theme-style` 本就是 app 五表的挂点属性，本批按 `I-03` 的零改动路线**故意不动**，现读 `apps/desktop` 9 文件 / 172 处、app 五表 5 文件 / 161 处（出现次数口径；属性选择器口径 160、去注释 157），包 dist 32 处（`styles.css` 25 / `tokens.css` 4 / `theme.js` 3）；(2) `data-so-theme` / `data-theme-mode` 除包 dist（11 处 / 5 处）外 app 侧也有 4 处 / 3 处，全部在 `apps/desktop/tests/renderer/setup.ts` 与 `soforge-theme-dom.test.tsx` 的断言里。改判成三条：① `data-ui-theme` 在 app 源面与包 dist 均 **0 命中**（**收口轮现读，两种数并列**：入闸文档面 **4 文件 / 9 处**——方案验收 3、实施方案 2、方案评估 2、需求清单 2、前端对接 0；若把 `docs/test-evidence/` 的取证件（探针 `.cjs`／读数 `.json`／报告本体）一并计入则 **12 文件 / 53 处**。两数都**含文档自引用**，重跑只增不减；代码面与包 dist 恒 **0**，不计代码面。原句「全仓现存 7 处」在写下当时即已失真——本棒用 `git show HEAD:` 复算 `3dfc76c`（第四轮定稿）那棵树，同一谓词已读得 9 处，属本棒第四轮的自引用漂移而非后续批次改动，见 §1.2d）；② `data-theme-style` 逐值 ∈ 三枚皮肤短名、无 `sf-` 前缀双写；③ `data-so-theme` / `data-theme-mode` 在 app **六张样式表** 0 挂点，app 侧命中只允许是测试断言 | 普查半**已执行（本棒第四轮）**，读数即上（口径 = 逐文件 `split(属性名)` 的出现次数；除 `node_modules/soforge-design/dist/` 单列外，跳过各级 `dist` / `out` / `tmp`）。**该口径含文档面自引用**：全仓 622 处 = `apps/desktop` 172 + `design/` 走查稿 404 + `docs` 46，本行文字自身又写进若干处，重跑时 `docs` 面只会自增，不是回归 |
| AC-25 | 净增/净减行数与决策表口径可对账 | 按阶段提交，每段提交后跑 `git diff --stat 8ce3198 -- apps/desktop/src/renderer/src/styles`，把各段增删行按方案评估 §6.1 的表逐行归位；**允许区间不符，不允许无解释**：差值须写明是区间估算还是判据未落地 | **部分执行（第二轮现读，未提交态下改判）**：`git diff --stat 8ce3198` 在工作树未提交时读的是「基线 → 现态」全量，本棒第二轮实测五表 numstat = `desktop 58+/58−`、`theme 0+/27−`、`ui-kit 126+/208−`、`website 26+/26−`、`workspace 68+/68−` ⇒ 合计 **278+/387−，净 −109**；`soforge-patch.css` 是 untracked 新表（实测 3,624 字节 / 51 个换行，`split('\n')` 口径 52 行，md5 `7ed1c043017aa3acb50b3582b9b3f607`），按整文件新增计入则六表净 **−58**。**原口径「按阶段提交、每段跑 `git diff --stat`」在第二轮不可执行**（本批未分段提交）；方案评估 §6.1（口径见实施方案 §2.3）的估算区间（−178~−201）与此不符，成因见该表第二轮注。**第五轮收口补充**：本批已按职责拆成 `e4fd217`／`a4ab55b`／`bc501d9`／`3dfc76c` 四次提交＋第五轮收口，原「本批未分段提交 ⇒ 原口径不可执行」的前提已消失；styles 面全部落在 `e4fd217`，复算 `git show --numstat e4fd217 -- apps/desktop/src/renderer/src/styles` = 6 文件 ＋329 / −387（净 **−58**），与本行实算的六表净 −58 逐枚吻合 ⇒ 判据现在可复算，估算区间 −178~−201 不成立。**收口轮（第六轮）终态**：判通过（见 §6） |

### 2.4 抽屉点穿与归级实证

| 编号 | 判据 | 复算方式 | 本棒状态 |
| --- | --- | --- | --- |
| AC-10 | 退场窗口不再点穿（D-01 的 app 补丁生效） | 真浏览器：开抽屉 → 关抽屉 → 在动画期间点遮罩外侧与面板各一次，断言 (a) 背层元素未收到点击（在背层挂 `pointerdown` 计数器，读数应为 0）、(b) 窗口内的点击被遮罩吃掉而非落到背层。**原口径把 (b) 与属性读数写反了**：原句写「面板自身在窗口内仍可点」且「`getComputedStyle(panel).pointerEvents` 应为 `auto`」，第二轮按落码现读更正为——补丁表把**遮罩**置 `pointer-events: auto`、把**面板**置 `pointer-events: none`，故面板在该窗口 `pointerEvents` 应为 `none`，可点的是遮罩（继续吃点击、不放行给页面）。**成因**：首轮我按「点穿=遮罩关掉命中」直接推面板应恢复可交互，未区分「吃点击」与「放行点击」两种修法；落码选的是前者，与迁出前仓内包该节已验证的非 `!important` 形制一致。补丁表不得使用 `!important`：本棒第二轮复算该文件 **字面命中 2 处、去注释命中 0 处**（两处在表头注释「不靠 `!important`」「已验证的非 `!important` 形制」里）——原口径「`grep` 命中 0」按字面跑必假红，**判据须换去注释口径** | 未执行（真机半）；补丁形制半已执行（本棒第二轮现读：4 条 `pointer-events` 规则，抽屉两条 + 弹窗两条同形制，弹窗侧走自有钩子类 `.sf-modal-hit-safe`） |
| AC-11 | app 侧新增一枚抽屉断言并进套件 | `npm test` 通过且新增用例文件里含「退场窗口 + `pointer-events`」的断言；反向验证：临时把补丁表声明注释掉，该用例必须**变红**（若仍绿，说明断言没锁到东西） | **已执行（用例面 + 本棒第二轮自跑）**：`apps/desktop/tests/renderer/soforge-drawer-patch-dom.test.tsx` 在册，3 条用例（① 补丁文本形制锁、② `main.tsx` 导入序锁、③ 真 DOM 配对：`panel.matches(guard.selector)` 与 `getComputedStyle(panel).pointerEvents === 'none'`）。本棒只跑该四枚 `soforge-*-dom` 文件：`--project dom` 下 **4 files / 16 tests 全绿，RC=0**（jsdom 环境，本棒自跑非转述）。**反向注入未做**（本棒写面禁改 CSS）：从形制推断注释掉声明行后 ① 的 body 正则与 ③ 的计算值都会断，属静态推断不作绿证 |
| AC-26 | 每个 tier① 行的框架面在真树里复证 | 决策表 `I-01`~`I-05`、`I-14`、`I-15`、`I-16`、`I-23`、`I-24` 逐行给一条运行时读数：例如 `I-15` 读 `data-align` 属性确由 `column.align` 落到 `th`/`td`；`I-05` 读行内 `--so-*` 确认 provider 真的写了令牌；`I-16` 读三枚 `z-index`。**静态判定不算过**（本批已两轮发现静态与运行读数不一致的形制） | 未执行（真机半）。第二轮已落一半：`soforge-theme-dom.test.tsx` 在 jsdom 真树里读到 `I-05` 的行内 `--so-*` 确由 provider 写到 `:root`、`I-04` 的属性握手（`data-so-theme` 注册名 / `data-theme-style` 短名）；**层叠名次与计算值仍须真浏览器**——该文件表头自陈「本仓 jsdom 25.0.1 不解析 `@layer`，包样式表无法同文档注入」。**收口轮改判**：`I-15` 那一行按用户裁定标 **客观不可执行**（成因＝唯一 `SoTable` 注入点不传 `align`／`ellipsis`／`sortable`，无运行时样本；替代取证＝§1.1b 第三行的静态推导）——该行不计通过也不计未执行；其余九行的真机读数后续由独立验收棒取到，但**本条整体不得被读成「十行都已验」**；**收口轮（第六轮）终态**：客观不可执行腿 1（`I-15` 行）；可达半通过、在册；不计入通过集、不算失败、不拖整批判定 |
| AC-27 | 弹窗退场穿点走 tier①（`I-31` 的注入面成立，不是零 CSS） | `node -e` 扫 app 源码里 `<SoModal` 出现处与 `classNames` 内 `overlay` 键的配对数（分母含多行 JSX，用 AST 式或宽松正则，写清口径）；再核兜底只命中自有钩子类（补丁表内**不得**出现 `.so-modal-overlay[data-state='closed']` 这类包档名压制）。两项一起报 | **已执行（第二轮新增本条）**：本棒第二轮复算 `<SoModal` 出现 10 处、带钩子注入 10 处（**10 / 10**，宽松正则口径）；补丁表内两条弹窗规则只命中 `.sf-modal-hit-safe`。用例在册 `apps/desktop/tests/renderer/soforge-modal-hit-safe-dom.test.tsx` 3 条（注入面 / 规则形制与位置 / 运行时配对） |
| AC-28 | Esc 退出通道在「焦点滞留 body」时仍可用（`E-09` 的 app 兜底生效） | 真浏览器（**收口轮改写前置路径**）：打开表单抽屉并置脏 → **点一次遮罩**（`closeOnBackdrop={!dirty}` 把关闭拦下、抽屉不关）→ 浏览器把焦点送回 `document.body`（读 `document.activeElement === document.body`）→ 按 `Esc`，断言抽屉关闭。**原句「点一次面板内非输入元素后 `Tab` 到 body」在真机不可达**：独立验收棒连按 `Tab` 14 步，`activeElement` 始终落在面板内、第 10 步回卷到首元素（包侧焦点陷阱），该前置永不成立 ⇒ 照原句取数会把一条本来可达的键盘通道误判成「未执行」（读数见其报告 §九-2 与 `1104-read-ac28-tab.json`／`1104-read-ac28-backdrop.json`）；遮罩路径才是判据自己引用的那条因果；另 `node -e` 枚举 app 内「条件化 `closeOnBackdrop`」的浮层，逐处确认有文档级 `keydown` 兜底。**套件绿不替代本条**（jsdom 不加载包样式，焦点路径也不真实）。**判据更正（本棒第四轮现读；用户裁定「只登记、不改码」）**：原句要求「断言抽屉关闭且**脏态确认框按既定策略出现**」——该面板既无确认框、也无既定策略。归属证据（`apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx`）：`closeForm()` 与其上一行注释（基线 `8ce3198` 的 284 行、工作树现读 286-287 行）逐字写着「关闭一律直接丢弃（与改造前的「取消」一致），不弹二次确认」，全文件唯一的 `window.confirm` 属于删除连接那条路径（1111 拆掉「全局默认」一层后该文件行位整体位移，按符号 `window.confirm` 定位；本条取证时点的行号属基线 `8ce3198`，已不作现读锚）。本批对该文件**没有行为改动**：`git diff --numstat 8ce3198 HEAD` = +23/−21，逐行分类后「非改名、非注释」的增删行 **0 行**（分类口径：增删行先剔除「仅 `ui-`→`so-` 改名」与「注释」两类，余下的才是行为行）；五条锚点在两版里逐字相同、只整体位移 0~2 行——`closeOnBackdrop={!dirty}` `:613→:615`、`if (event.key === 'Escape') closeForm()` `:161→:163`、`const dirty = …` `:390→:392`、`document.addEventListener` `:163→:165`。⇒「脏态下 Esc 直接丢弃、只有遮罩被挡」是先于本批存在的 app 侧行为，与本批改包无因果，已另立 1104 `Q-08`（需求清单 §8.2）登记，**不进本批判据**。本条只留键盘通道可用性那半。**收口轮加记潜在面（不计本批失败）**：焦点落在 `document.body` 时，**高级抽屉**与**登录弹窗**不响应 `Esc`（独立验收棒读数 `drawer_esc.onBody {closed:false, stateAfter:'open'}` 与 `modal_esc.onBody {closed:false}`；该两腿用 `blur()` 合成焦点，属可达性较低的潜在面，且两面的遮罩关闭是无条件的、用户总有退路）——要把「文档级 `keydown` 兜底」升成全局约定须另批并补用例，本批只在 `Q-08` 名下登记、不改码（`Q-08` 的只登记口径本轮不变，见需求清单 §8.2）。**收口轮现态**：真机半已由独立验收棒按遮罩路径执行（净态点遮罩关闭并卸载、脏态点遮罩不关且焦点落 body、该态按 `Esc` 关闭并卸载、脏态焦点在面板内按 `Esc` 同样关闭）；本行状态列的「未执行（真机半）」记的是本棒自身边界，不得当成整批未执行 | 未执行（真机半）。用例半已执行：`apps/desktop/tests/renderer/soforge-esc-fallback-dom.test.tsx` 4 条（抽屉腿 / 弹窗腿 / 兜底生效 / 兜底注册面），本棒第二轮自跑绿；枚举面由该用例 ④ 锁「每处条件化遮罩关闭都带文档级 Esc」 |

### 2.5 工程与文档收口

| 编号 | 判据 | 复算方式 | 本棒状态 |
| --- | --- | --- | --- |
| AC-15 | workspace 收口无悬空 | `node -e` 读根 `package.json`：`workspaces` 集与实际目录逐一 `existsSync`；四条 scripts（`dev`/`preview`/`build:playground`/`test:watch`）的 `-w` 入参指向仍存在的工作区，或该脚本已删；`npm test --workspaces` 无 ENOENT | 未执行 |
| AC-16 | 测试不再直读包内部文件 | `grep -n "readFileSync" apps/desktop/tests/renderer/free-mode-gate.test.ts` 的目标集不含任何 UI 包路径（`react-ui` / `soforge-design` 皆不可）；`npm test` RC=0；反向验证：把断言谓词取反须变红 | 未执行 |
| AC-19 | tier③ 清单在册且每条四项齐 | 人读实施方案 §4 表：**10 行**（`E-01`~`E-10`）× 四列（包侧实测 / app 落点 / 建议 API / 回收路径）无空格；每行「包侧实测」列须指到具体符号或规则形制，不接受"框架不支持"这类措辞 | **已执行（第二轮由 8 行扩到 10 行）**：原口径 8 行，第二轮补 `E-09`（遮罩 Esc 监听挂点）与 `E-10`（`SoDrawer` 无 part map）成 10 行；两条新行的「包侧实测」列分别指到 `useOverlayLifecycle` 返回的 `handleKeyDown` 绑在面板节点 `onKeyDown`（`overlay.js` 内 `addEventListener` 命中 0）与 `SoDrawer.d.ts` 的导出集（只 `SoDrawerProps` / `SoDrawerSize`）；**收口轮（第六轮）**：第五轮已在实施方案 §4 的 `E-07` 格补符号形制，收口复核通过（不另改内容）⇒ 判通过 |
| AC-23 | 现行文档面同步 | `grep -rn "react-ui" AGENTS.md docs/README.md docs/REQUIREMENTS.md docs/ARCHITECTURE.md docs/DESIGN.md` 逐条判定是"历史溯源"（可留）还是"现状陈述"（须改）；现状陈述残留数应为 0。`npm run check:docs` RC=0 只证机检面，**不替代本条人工判定** | 未执行 |
| AC-24 | 真机冒烟终态 | 先 `npm run build -w @soforge/desktop`（防旧 bundle 假绿），再 `npm run smoke:desktop`，RC=0 且日志尾部 `PASS`；判据取日志尾行而非中间态 | 未执行（基线已取，见 §1.2） |

### 2.6 层叠与行为契约（真机组）

| 编号 | 判据 | 复算方式 | 本棒状态 |
| --- | --- | --- | --- |
| AC-17 | 层叠名次换档未改变结果 | 真浏览器逐皮肤 × 7 枚在用组件 × 双视口（`1320×860`、`1024×700`）读关键属性（高度、圆角、边框宽、主色、弹层 `z-index`），与迁出前同格读数比对；差异逐格判定"接受 / 修回"。**禁止用 `npm test` 绿替代本条**（§3 手段限制） | 未执行（真机半）。**收口轮改判**：其中「与迁出前同格比对」半标 **客观不可执行**（成因＝`ui/react-ui` 已整包删除、迁出前面不可起；替代取证＝§1.1b 第二行的历史提交对比）——该半不计通过也不计未执行。双视口 × 三皮肤的本代次读数后续由独立验收棒补齐，但**那组读数不证与迁出前相等**，本条不得被读成已通过；**收口轮（第六轮）终态**：客观不可执行腿 1（与迁出前同格比对半）；可达半通过、在册；不计入通过集、不算失败、不拖整批判定 |
| AC-18 | `!important` 反转无实伤 | 真浏览器开 OS `prefers-reduced-motion: reduce`，读 `.so-drawer`、`.so-modal`、`.so-switch__thumb` 的 `transition-duration`，与包 `node_modules/soforge-design/dist/styles.css` 那条减动效段（现读 3573-3598 行）（`.so-button … .so-card` 一起 `animation: none !important` + `transition: none !important`）的落层结果比对。**判据更正（本棒第四轮现读，第二腿作废）**：原句第二腿「再叠加 app『无动画模式』开关读同属性」**没有实现面**——`apps/desktop/src`（跳各级 `dist`）扫 `no-animations` 写入点 **0 处**（`classList` / `className` / `dataset` 全无），app 也不存在该开关：`apps/desktop/src/renderer/src/components/settings/SettingsAppearancePanel.tsx:161-164` 的 `motionValue` 是一行只读展示，六语文案自己写明「桌面端不另设开关」（`settings.appearance.motionValue` = 「跟随系统」）。同时「应为 `0s`」这个期望值也按实测改掉：包侧写 `transition: none`，app 四表在各自的 `@media (prefers-reduced-motion: reduce)` 段里把时长压到 `0.01ms` / `0.001ms` 并加 `!important`，两侧读出的字面本就不同形制。补一条静态锁：app 六表 `!important` 字面 31 处 / 去注释 28 处，其中 **15 处**落在减动效段内（desktop 4 / theme 3 / website 4 / workspace 4） | 未执行（真机半）；普查半已执行（本棒第四轮，读数即上；两轮 `!important` 口径见 §1.2b 对应行） |
| AC-21 | 8 条行为缺口逐条有处置落地 | 对照方案评估 §3 的表：G1、G2、G4 三处「转 app 断言」必须各有测试文件命中（`grep` 断言关键字）；G3、G7 转真机走查须有走查记录；G5、G6、G8 若选"明确接受"，须在提交说明里写明接受理由 | 未执行（收口轮前）；**收口轮（第六轮）**：判通过（收口文档补偿）——G5／G6／G8 接受理由与 G3／G7 真机走查记录引用见方案评估 §3／§6.4 与本文 §6 |
| AC-22 | 缺口 G6 的受控同值路径已盘 | `node -e` 枚举 app 内 `useState` + 受控 `value`/`onChange` 的输入调用点清单并打印枚数；本棒未做该枚举（见 §3），实施棒须现读后判定"转断言"还是"接受" | 未执行（收口轮前）；**收口轮（第六轮）**：枚举已做（17 文件／`useState` 111／`value={}` 75／`onChange={}` 67）；Leader 判「明确接受并登记」（方案评估 §3 G6）⇒ 判通过 |

## 3. 本棒未执行清单

「未执行」不是留白，是**责任边界**。本棒（需求分析）依任务书只写文档面，以下各项一律未做，实施棒不得从本文档里读出"已经有人验过"。第二轮的边界相同，本轮新增的读数全部来自只读命令（含只跑 4 枚渲染层用例文件的 `vitest run`）。

| 未执行项 | 说明 | 收口轮终态 |
| --- | --- | --- |
| 任何改码 / 改 CSS / 删包 / 改 `package.json` / `npm install` / commit | 任务书明令边界（两轮同） | 不适用（需求分析棒边界）：落码与入库由实施棒／编码棒完成（`e4fd217` 等），收口文档不改码 |
| 未钉回令牌的逐枚真机差集 | **原口径写的是「43 枚令牌的逐枚差集」，第二轮该枚数已弃用**（两条静态口径都取不出 43，见实施方案 `I-05`）。现读口径改成：钉回面 13 枚唯一 / 20 条声明，静态观感差 63 条；本棒未做的是「未钉回且未被 app 自有 `--brand-*` 接管的包消费点」的逐枚真机读数（`AC-07` 的失败定义②） | 已执行（独立验收＋第六轮复读承接）：摘钉后 19 条 / 12 枚、两视口钉回面 19/19 等值差 0（`docs/test-evidence/1104-static-ac07-post-unpin.json` PASS）；未接管消费点 0 存续 |
| 三皮肤 × 组件的真机读数 | 未起浏览器，AC-05、AC-06、AC-12、AC-13、AC-17、AC-18、AC-26、AC-28 的真机半在本棒一侧全为待执行（独立验收棒后续已起真机并逐条判定，读数在其报告里在册）。**其中三条腿不属本表**：`AC-13` 的「无效值」半、`AC-17` 的「与迁出前同格比对」半、`AC-26` 的 `I-15` 行自收口轮起标 **客观不可执行**（§1.1b）——既不待执行、也不已验，后续轮次不必再为它们补跑 | 已执行（独立验收起机判定；读数见 1104-read 系列与第六轮两视口读证件）；其中三条腿仍属客观不可执行（§1.1b） |
| 断言的反向红证 | AC-11「注释掉补丁声明须变红」、AC-16「断言谓词取反须变红」本棒都未注入（改 CSS / 改测试越界）。第二轮只静态读过用例形制，推断可红，**推断不作绿证** | 已执行（独立验收报告承接：`docs/test-evidence/1104-arm-ac11.log`、`docs/test-evidence/1104-arm-ac16.log`；逐字节还原 `docs/test-evidence/1104-static-restore-proof.json`） |
| 全量门禁与真机冒烟 | 本棒第二轮只自跑了 4 枚 `soforge-*-dom` 文件（4 files / 16 tests 绿，RC=0）；**第四轮现读**该目录已增至 5 枚 `soforge-*.test.tsx` / 22 条用例（新增 `soforge-locale-dom.test.tsx` 6 条，落 `I-28`），本棒未复跑套件，该读数是 `node -e` 数行首 `it(` / `test(` 字面所得；`npm test` 全量、`typecheck`、`build`、`smoke:desktop` 未复跑，其读数归属实现棒或后续验收轮（AC-24） | 已执行（独立验收承接：11 条门禁 RC=0，`docs/test-evidence/1104-gate-rc.tsv`；desktop `npm test` 137 文件 / 1284 passed＋1 skipped 于 `3dfc76c`，后续终端 139 / 1297＋1；build＋`smoke:desktop` 尾行 PASS；第五轮后 `typecheck -w @soforge/desktop` 与 `check:docs` RC=0） |
| 分段提交与提交说明 | `D-04` 的"一阶段一提交"未成立：本批全部改动截至第二轮仍在工作树（现读 `git diff --shortstat 8ce3198` 排除 `docs/` 为 117 files / 655+/14146−，另有 8 项 untracked 含新表与 4 枚用例文件、以及本五件套自身） | 已执行（有已接受偏差）：按职责拆 `e4fd217`／`a4ab55b`／`bc501d9`／`3dfc76c`＋收口提交 `8a2bb94` 等；`P5` 字面未逐字成立，登记为已接受的提交形态偏差（方案评估 §6.4、本文 §6） |
| 决策表各行的行数实测 | **原口径全是区间估算，第二轮已取到表级实测**（五表净 −109 + 新表 51 行 ⇒ 六表净 −58，见 AC-25）；仍未做的是把增删逐行归位到 `I-xx` 行 | 已执行（表级实测）：五表 278+/387− 净 −109、含补丁表 51 行六表净 −58（`AC-25`）；逐行归位 `I-xx` 未做，不阻塞收口 |
| 受控同值路径的枚数枚举 | 见 AC-22 | 已执行（`AC-22`）：17 文件／`useState` 111／`value={}` 75／`onChange={}` 67；Leader 判「明确接受并登记」 |
| 框架自身仓的任何改动 | 任务书明令不得改动；`E-01`~`E-10` 只是清单，未提交上游 | 未执行（边界不变）：`E-01`~`E-10` 仍是清单，未提交上游 |

> **收口轮注（2026-12-15）**：上表「说明」列是第二轮本棒边界原文、不抹；第三列是收口轮按独立验收与第六轮复读给出的终态。

## 4. 判据覆盖矩阵

| 需求项 | 判据 | 主手段 |
| --- | --- | --- |
| R-01 | AC-01、AC-02 | 机检 |
| R-02 | AC-03 | 机检 + 真机 |
| R-03 | AC-05、AC-06 | 真机 |
| R-04 | AC-07 | 真机 |
| R-05 | AC-08、AC-09 | 机检（枚数普查） |
| R-06 | AC-10、AC-11、AC-27 | 真机 + 套件（+ 机检枚数） |
| R-07 | AC-12、AC-13 | 真机（`AC-13` 的无效值半客观不可执行，见 §1.1b） |
| R-08 | AC-06、AC-14 | 真机 + 机检 |
| R-09 | AC-15 | 机检 |
| R-10 | AC-16 | 套件 + 反向红证 |
| R-11 | AC-17、AC-18 | 真机（受 §2.0 条款约束；`AC-17` 的迁出前比对半客观不可执行，见 §1.1b） |
| R-12 | AC-19 | 人工读表 |
| R-13 | AC-20 | 机检 + 提交面 |
| R-14 | AC-21、AC-22 | 套件 + 真机 |
| R-15 | AC-23 | 机检 + 人工判定 |
| R-16 | AC-04、AC-24 | 门禁串 |
| R-17 | AC-25 | diff 对账 |
| R-18 | 不单设判据（由需求清单 §2.3 边界条款承载） | — |
| D-05（归级纪律） | AC-26 | 真机复证（`I-15` 行客观不可执行，见 §1.1b） |
| `E-09` / `E-10` 的 app 兜底（第二轮新增，缺口本身归 R-12 的清单面） | AC-28 | 套件 + 真机 |

> 无空行：需求清单 §3 的 18 条需求项加 1 条裁定纪律（D-05）全部有归属。唯一"无判据"的 R-18 是边界声明，其约束由需求清单 §2.3 的文字与本表末列的说明共同承担。

## 5. 与其他四份的关系

| 关系 | 内容 |
| --- | --- |
| 上游 | 阶梯定义与需求项出自 [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md)；判据不重新定义需求，只把需求翻译成能跑出数的命令 |
| 平行 | 每条判据指回实施方案的 `I-xx` 行；行内归级若被真机读数推翻，按 [方案评估](1104-UI框架全面适配为soforge-design-方案评估.md) §6.2 的更正流程回改文档，而不是静默调整实现 |
| 下游 | 交付后的书写规范与"别再往 CSS 里塞"的守则见 [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md)；风险与接受项见方案评估 |

---

## 6. 收口验收结论（收口轮＝第六轮 · 2026-12-15）

### 6.1 Leader 范围放行与终态计数

- **范围放行**：Leader 判「范围通过」（2026-12-15）。
- **终态计数**：28 条判据＝**通过 25／客观不可执行腿 3／部分通过 0／失败 0／未执行 0**。
- **通过集（25 条）**：原 22 条通过（含 `AC-05`／`AC-07` 经第六轮摘钉后复读确认）＋ `AC-19`／`AC-20`／`AC-21` 收口补偿后转通过。
- **客观不可执行腿（3 条）**：`AC-13` 的无效值半、`AC-17` 的迁出前同格比对半、`AC-26` 的 `I-15` 行；三条腿各自所属 AC 的可达半在册并通过。**不计入通过集、不算失败、不拖整批判定；不得读成已通过**（§1.1b 标注纪律）。
- **旧读数声明**：独立验收报告 §一 自述 28 条＝22／6／0／0 属旧三态时点读数，**被本收口终态取代**（报告本体不改）。
- **硬边界**：真机 T6 全条件、`1101a AC-12`、GAP-07 保持未执行登记，不写成通过；不写「端到端通过」。
- **未冻结项**：v6 仍未冻结（待用户授权改 `docs/REQUIREMENTS.md` 版本行）；OPEN-09（`AGENTS.md`／`docs/CONTRACTS.md` 行号锚漂移）仍待用户授权。

### 6.2 28 条判据收口终态表

| 编号 | 收口终态 | 依据 / 证据文件名 |
| --- | --- | --- |
| AC-01 | 通过 | `docs/test-evidence/1104-static-hold-at-head.json` |
| AC-02 | 通过 | `docs/test-evidence/1104-gate-rc.tsv` |
| AC-03 | 通过 | `docs/test-evidence/1104-read-legs5.json`（`final_rules` 3069 单表、`main.tsx` 只引 `styles.css`） |
| AC-04 | 通过 | `docs/test-evidence/1104-gate-rc.tsv`；desktop `npm test` 137 文件 / 1284 passed＋1 skipped 于 `3dfc76c`，后续终端 139 / 1297＋1；第五轮后 `typecheck -w @soforge/desktop` 与 `check:docs` RC=0 |
| AC-05 | 通过（第六轮摘钉后复读确认） | `docs/test-evidence/1104-read-post-unpin-skins-1320.json`、`docs/test-evidence/1104-read-post-unpin-skins-1024.json`、`docs/test-evidence/1104-static-ac07-post-unpin.json`（子句① 6/6、子句② 19/19 × 2 差 0）；带钉旧读数 `docs/test-evidence/1104-static-ac05-pinpair.json` |
| AC-06 | 通过 | `docs/test-evidence/1104-read-skins-1320.json`、`docs/test-evidence/1104-static-ac14-detail.json`（出现次数 161 / 去注释 157 / 属性选择器 160） |
| AC-07 | 通过（第六轮摘钉后复读确认） | `docs/test-evidence/1104-static-ac07-post-unpin.json`（19 条 / 12 枚、`EXPECTED_PIN_NAMES` 一致、两视口 19/19、`--so-focus-ring` 声明 0） |
| AC-08 | 通过 | 验收报告 §二；styles 0 变更；`docs/test-evidence/1104-static-hold-at-head.json` |
| AC-09 | 通过 | 同上；C 组 87 枚 / 192 处存续 |
| AC-10 | 通过 | `docs/test-evidence/1104-read-legs5.json`（patched 0 / unpatched 1；弹窗 0 / 1） |
| AC-11 | 通过 | `docs/test-evidence/1104-arm-ac11.log`；逐字节还原 `docs/test-evidence/1104-static-restore-proof.json` |
| AC-12 | 通过 | `docs/test-evidence/1104-read-skins-1320.json`、`docs/test-evidence/1104-read-skins-1024.json`（`--so-control-height` 34px、`z-index` 60 / 80 / 100） |
| AC-13 | **客观不可执行腿 1**（无效值半） | 可达半通过、在册；不计入通过集、不算失败；静态推导见 §1.1b |
| AC-14 | 通过 | `docs/test-evidence/1104-static-pkgdist-fullscan.json`（155 文件 0 命中）、`docs/test-evidence/1104-static-ac14-detail.json`（161 处；`data-so-theme` / `data-theme-mode` 六表 0） |
| AC-15 | 通过 | 验收报告 §二；`package.json` 未动、`workspaces` 无悬空 |
| AC-16 | 通过 | `docs/test-evidence/1104-arm-ac16.log`、`docs/test-evidence/1104-static-round2.json` |
| AC-17 | **客观不可执行腿 1**（迁出前同格比对半） | 双视口 × 三皮肤本代次读数在册、不证与迁出前相等；可达半通过；静态推导见 §1.1b |
| AC-18 | 通过 | `docs/test-evidence/1104-read-rm.json`、`docs/test-evidence/1104-read-rm3.json`（transition-duration 0s、animation none；静态 31 / 28 / 15） |
| AC-19 | 通过（收口补偿） | 第五轮实施方案 §4 `E-07` 补符号形制、复核通过不另改内容；`docs/test-evidence/1104-static-ac19-at-head.json` |
| AC-20 | 通过（收口文档补偿） | 方案评估 §6.4（五表 278+/387− 净 −109；含 `soforge-patch.css` 51 行六表净 −58；提交拆分；偏差登记）；`docs/test-evidence/1104-static-hold-at-head.json` |
| AC-21 | 通过（收口文档补偿） | 方案评估 §3／§6.4（G5／G6／G8 接受理由与 G3／G7 走查记录引用）；legs5／rm／skins／ac28 系列；`AC-22` 枚举 |
| AC-22 | 通过 | Leader 判「明确接受并登记」：17 文件／`useState` 111／`value={}` 75／`onChange={}` 67 |
| AC-23 | 通过 | `docs/CONTRACTS.md` R3 已修（`3dfc76c`）；`npm run check:docs` RC=0 |
| AC-24 | 通过 | build RC=0 ＋ `smoke:desktop` 尾行 PASS |
| AC-25 | 通过 | 五表 −109、六表 −58；`docs/test-evidence/1104-static-hold-at-head.json`；`git show --numstat e4fd217 -- apps/desktop/src/renderer/src/styles` = 6 文件 ＋329 / −387 |
| AC-26 | **客观不可执行腿 1**（`I-15` 行） | 其余九行真机读数由独立验收取到，但本条整体不读成「十行都已验」；可达半通过、在册 |
| AC-27 | 通过 | `docs/test-evidence/1104-static-hold-at-head.json`（10 / 10）；补丁表 md5 `7ed1c043017aa3acb50b3582b9b3f607` |
| AC-28 | 通过 | `docs/test-evidence/1104-read-ac28-backdrop.json`（A/B/C/D 腿）、`docs/test-evidence/1104-static-round2.json`（仅 1 处条件化遮罩关闭）、`docs/test-evidence/1104-read-ac28-tab.json`（Tab 不可达） |

### 6.3 收口补偿摘记

- **`AC-20`（提交拆分与净减说明）**：五表（均 `apps/desktop/src/renderer/src/styles`）对基线 `8ce3198`：`desktop.css` 58+/58−、`theme.css` 0+/27−、`ui-kit.css` 126+/208−、`website.css` 26+/26−、`workspace.css` 68+/68− ⇒ 合计 278+/387−、净 −109；含新表 `soforge-patch.css` 51 行（3,624 字节、md5 `7ed1c043017aa3acb50b3582b9b3f607`、4 条规则块）⇒ 六表 329+/387−、净 −58；与方案评估 §6.1（口径见实施方案 §2.3）区间估算（−178~−201）差为估算口径。实际提交按职责拆为 `e4fd217`（整包替换，含五表迁移与 `business` 删除）／`a4ab55b`（文案）／`bc501d9`（卫生项）／`3dfc76c`（文档面）＋收口提交 `8a2bb94` 等；`P5` 原字面「单独一次提交、不与其他改动混写」未逐字成立，已登记为**已接受的提交形态偏差**（已推送，不重写历史、不 force push）。完整补偿见方案评估 §6.4。
- **`AC-21`**：G5／G6／G8 接受理由与 G3／G7 真机走查记录引用见方案评估 §3 与 §6.4。
- **`AC-19`**：第五轮已在实施方案 §4 的 `E-07` 格补符号形制，收口复核通过、不另改内容。
- **`AC-22`**：枚举已做（17 文件／`useState` 111／`value={}` 75／`onChange={}` 67），Leader 判「明确接受并登记」。

### 6.4 未执行项与客观不可执行腿终态

- **真机 T6 全条件（ComfyUI 8188 在线、登录账号、模型）：未执行＋条件缺失**。替代臂边界：Electron 两视口 CSSOM 真机探针只证 UI 面结构 / 层叠 / 令牌，**不证 LLM／ComfyUI 端到端**。
- **`1101a AC-12`、GAP-07**：保持未执行登记，不写成通过。
- **三条客观不可执行腿**：见 §1.1b；不计入通过集、不算失败、不拖整批判定、不得读成已通过。
- **`AC-20` 偏差**：`P5` 原字面未逐字成立，已登记为已接受的提交形态偏差（方案评估 §6.4）。
- **未冻结项**：v6 仍未冻结（待用户授权改版本行）；OPEN-09 仍待用户授权。
- 不写「端到端通过」。

### 6.5 第六轮新增取证文件（两组各 5 件；未入库、只读不改）

- **unpin 复验组（5 件）**：`docs/test-evidence/1104-probe-post-unpin-skins.cjs`、`docs/test-evidence/1104-read-post-unpin-skins-1320.json`、`docs/test-evidence/1104-read-post-unpin-skins-1024.json`、`docs/test-evidence/1104-static-ac07-post-unpin.cjs`、`docs/test-evidence/1104-static-ac07-post-unpin.json`。
- **独立验收组（5 件）**：`docs/test-evidence/1104-closure-gate-rc.tsv`、`docs/test-evidence/1104-closure-gate-detail.json`、`docs/test-evidence/1104-closure-gate-run.cjs`、`docs/test-evidence/1104-closure-doc-verify.cjs`、`docs/test-evidence/1104-closure-doc-verify.json`——其门禁读数 13/13 RC=0、desktop 全量 144 files／1324 passed＋1 skipped 为该轮时点读数（与已有 137/1284、139/1297 等带时点／提交限定的读数并存、不冲突）。

上列两组共 10 件均未入库、只读、不删不改（以盘面现读为准）。
