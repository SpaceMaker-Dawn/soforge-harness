# 1104 UI框架全面适配为soforge-design — 前端对接文档

| 项 | 值 |
| --- | --- |
| 需求号 | 1104 |
| 需求名 | UI框架全面适配为soforge-design |
| 状态 | 生效（本批交付后适用；第二轮已按实施棒落码事实与包侧直读复评，条目随上游补齐滚动更新，回收触发见实施方案 §4）。**1104 已收口（2026-12-15 Leader 范围放行；终态 28 条＝通过 25／客观不可执行腿 3／部分通过 0／失败 0／未执行 0）**，本文 `FE-xx` 规则继续生效、条目不变；v6 仍未冻结（待用户授权改版本行） |
| 关联文档 | [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md) · [实施方案](1104-UI框架全面适配为soforge-design-实施方案.md) · [方案评估](1104-UI框架全面适配为soforge-design-方案评估.md) · [方案验收](1104-UI框架全面适配为soforge-design-方案验收.md) |
| 读者 | 在本项目写渲染层的人（含后续接入 `soforge-design` 的其他项目作者） |

---

## 1. 本文管什么

本批把渲染层 UI 依赖换成 npm 包 `soforge-design`。换完之后，**"怎么给这个项目的界面加样式"这件事的规则变了**。本文给出变完之后的操作规范：遇到一个视觉需求，按什么顺序找解、写在哪、怎么验。

一条统领原则：**能在框架面上表达的需求，不要落到项目 CSS 里**。落到 CSS 里的那一类会随框架升级静默失效（不换包也会，因为包的选择器与状态形制是它的实现细节），而落在 `classNames` / 令牌 / props 上的那一类不会。归级错误比改动本身贵，理由见需求清单 §1。

## 2. 决策顺序（遇到视觉需求照这个走）

```
需求 → 是全局一致还是单点差异？
  ├─ 单点差异 → 该组件在 5 枚带 parts 的组件里吗？
  │     ├─ 是（Button/Input/Select/Table/Modal）→ 用 classNames[part] / styles[part]   【tier①】
  │     └─ 否 → 只改一个 CSS 属性能到位吗？能 → 项目 CSS 精确覆写                     【tier②】
  │                                                  不能 → 记账 + app 内自实现 + 进扩展清单 【tier③】
  └─ 全局一致 → 是令牌能表达的吗（尺寸/圆角/颜色/层级/动效）？
        ├─ 是 → createTheme 的 tokens 或容器上的作用域令牌                              【tier①】
        └─ 否 → 项目 CSS 覆写，并在实施方案 §4 对应条目上补一行                        【tier②/③】
```

## 3. 书写规范

### 3.1 组件与 props

| 编号 | 规矩 | 依据 |
| --- | --- | --- |
| FE-01 | 只有 5 枚组件、**50 枚 part 键**接受 `classNames` / `styles`：`SoButton`(3：root/content/spinner)、`SoInput`(9)、`SoSelect`(16)、`SoTable`(14)、`SoModal`(8：overlay/root/header/title/description/body/footer/close)——3+9+16+14+8=50。对**其他组件**写 parts 属性不会报错但也不会生效（TS 不报错的形态见 `E-05` 同类问题）。**抽屉是能力面缺口，不是"你没写对"**：`SoDrawer.d.ts` 只导出 `SoDrawerProps` / `SoDrawerSize`，没有 part map；它的 `className` 并进**面板**节点，遮罩节点连 `className` 都不吃（记 `E-10`） | 第二轮逐枚现读 `node_modules/soforge-design/dist/components/*.d.ts` 的 `So*Part` 联合；`SoDrawer.js` / `SoModal.js` 的节点构造行 |
| FE-01b | 正例（本批已落，10 / 10 处）：`<SoModal classNames={{ overlay: 'sf-modal-hit-safe' }} …>` ——把自有钩子类投到遮罩上，再在 app CSS 里只针对该钩子类写规则，这就是 tier① 的标准形制。**反例**：给 `SoDrawer` 写同形态的 `classNames` 是无效写法，只能落 `soforge-patch.css` 的包档名压制（tier②，见 `E-01` / `E-10`） | `apps/desktop/src/renderer/src/components/**` 现读 10 处注入；实施方案 `I-31` |
| FE-02 | 合并次序记牢：库类 → `className` → `classNames[part]`；`styles[part]` 写在库自带行内值**之后**，所以行内覆写是可靠手段。要"加"就用 `classNames`，要"改值"就用 `styles` | 包 `style-props.js` 的 `partStyle` 与组件调用点 |
| FE-03 | 未点名的 part 不会被注入；组件在没有任何样式注入时不发 `style` 属性。**别为了"以防万一"给全部 part 填空对象**——那会让产物多出空 `style` 并破坏字节稳定这一性质 | 同上 |
| FE-04 | 浮层定位/滚动锁/层级：`SoModal`、`SoDrawer` 有 `container` / `lockScroll` / `zIndex`；`SoSelect`、`SoDropdown`、`SoTooltip`、`SoPopconfirm`、`SoDatePicker` **只有 `container`**。给后者传 `zIndex` 无效，层级请改容器上的 `--so-z-dropdown` 作用域令牌 | `overlay.d.ts` 的 `SoOverlayProps` 与组件 props 差集（已记 `E-03`） |
| FE-05 | 表格的对齐、省略、排序态、贴头、空态一律走 props：`column.align`、`column.ellipsis`、`stickyHeader`、`emptyText`。**不要在 CSS 里用选择器复刻它们** | 包 CSS 已按 `data-align` / `so-table__cell--ellipsis` / `[data-active]` 实现（本批样板行 `I-15`） |
| FE-06 | `SoSelect` 一类组件现在把容器属性透传到根 div（`style` / `data-*` / 原生事件）。传 `style` 时**落点是根节点，不是外层容器**，需要外层样式请自己包一层 | 本轮签名复核的三处黄档之一（方案评估 §5.3） |

### 3.2 状态形制

| 编号 | 规矩 | 依据 |
| --- | --- | --- |
| FE-07 | 写状态选择器只用包的形制：`data-*` / `aria-*` / BEM 修饰类（`so-control--invalid`、`so-button--loading`、`so-pagination__item--active`、`so-dropdown__item--danger`、`so-textarea__native[data-resize]`）。**新代码禁止再写 `.is-*`**，除 `is-disabled` / `is-open` / `is-invalid` 三枚（包确实发，但包样式表不消费，写了只代表你自己的规则） | 本轮对包 JS 与 CSS 双向枚举（实施方案 §5 映射表） |
| FE-08 | 拿不准状态形制时，先解包核对再写：读 `node_modules/soforge-design/dist/components/<组件>.js` 里的类名与属性字面，再读 `dist/styles.css` 里该状态是否被消费。**两处都核**，只核一处会写出"发而不消费"的假规则 | 同 AC-13 的复核手段 |

### 3.3 样式表与层叠

| 编号 | 规矩 | 依据 |
| --- | --- | --- |
| FE-09 | **项目样式表一律不分层**：不写 `@layer`，也不引入需要与包 `so-tokens` / `so-base` / `so-components` 排序的机制。未分层声明在任何特异性下压过分层声明，这是本项目覆写能稳定生效的地基 | 第二轮现扫：磁盘 13 张 `.css`，`@layer` 字面 3 处（全在 `soforge-patch.css` 的注释句里）、**声明 0 处**；原口径「15 张表命中 0」是首轮含 `ui/react-ui` 两张的磁盘面。方案评估 §2.1 |
| FE-10 | **不新增 `!important`**。包里 `!important` 只剩 reduce-motion 收敛段的 2 个属性；分层 `!important` 压过未分层 `!important`，加 `!important` 赢不了包，只会把冲突留给下一个人。历史 30 处已逐条判定不涉包类名，保持现状即可。**新落地的补丁表按此规矩自证**：`soforge-patch.css` 的 `!important` 字面 2 处、**去注释 0 处**（那 2 处是注释里在讲这条规矩） | 方案评估 §2.1 代价一；AC-18；方案验收 §1.2b |
| FE-11 | 项目内覆写按表分职责：设计系统级（皮肤挂点、令牌、组件族基线）放 `apps/desktop/src/renderer/src/styles/ui-kit.css` 与 `theme.css`；页面/工作区专属放 `desktop.css`、`workspace.css`、`website.css`。**跨页统一的组件视觉不许写进页面级表**——那是本批覆写里最难清理那批的来源。**唯一例外是 `soforge-patch.css`**：它只装"等上游补齐即整文件删除"的 tier②/③ 兜底，别往里塞常规需求 | 本批分桶结果（实施方案 §2.4）；`I-18` / `I-31` |
| FE-12 | 改包类名相关的 CSS 时，**按类名白名单逐枚替换**，禁止 `ui-`→`so-` 全局替换：项目自有 87 枚 `ui-*`（含 `ui-btn`、`ui-tabs__tab`、Vue 时代过渡类）不是包类，全局替换会把它们改成不存在的新死规则。**第二轮实证**：改名后 C 组唯一枚数仍是 87、处数 200 → **192**（−8 全部由 business 块带走，不是误删） | AC-09；实施方案 `I-10` |

### 3.4 皮肤与令牌

| 编号 | 规矩 | 依据 |
| --- | --- | --- |
| FE-13 | 自定义皮肤三件套：`createTheme({ name: 'sf-<短名>', extends: '<预设名>', mode, tokens })` + 注册进 `ThemeProvider` 的 `themes` + 保持 `theme` prop 受控。`extends` 决定 `data-theme-style` 的值，皮肤挂点因此零改动 | 包 `theme.js` 的 `styleTheme = definition?.extends ?? currentTheme`；`I-03` |
| FE-14 | 皮肤短名（`ironcore` / `nexus` / `daylight`）是**包保留名**，不可用作自定义主题 `name`（`createTheme` 会拒）。项目侧存储继续存短名，只在传给 provider 时映射成 `sf-*`；**同一属性不要两个写者**（方案评估 §2.4） | `PRESET_THEMES`；AC-06 |
| FE-15 | 令牌取值优先走 `createTheme` 的 `tokens`，不要在 app CSS 里手写 `--so-*` 常量。需要"只在某个容器内不同"时，在该容器上设作用域令牌（例：把弹层从 60 抬到 90 应写成容器上的 `--so-z-dropdown: 90`，而不是给弹层节点写 `z-index`） | `I-16`、`I-17`；FE-04 |
| FE-16 | 项目自有令牌（`--brand-*` / `--color-*` / `--logo-*` / `--card-*`，由 `apps/desktop/src/renderer/src/runtime/services/theme.ts` 的 `applyTheme` 铺）与包令牌**双轨并存**，不做合轨。桥接只允许"项目令牌引用包令牌"单向，禁止反向 | 需求清单 `Q-02` |

### 3.5 验证与登记

| 编号 | 规矩 | 依据 |
| --- | --- | --- |
| FE-17 | 层叠/特异性/`!important` 归属类结论**只能真浏览器现读**（`getComputedStyle`、`document.styleSheets`）。jsdom 不解析 `@layer`，会同时给出"读不到样式"和"样式没问题"两种假绿 | 方案验收 §2.0 |
| FE-18 | 枚数普查类结论必须带口径名：源码标识符 / 样式表选择器 / 产物 CSSOM 三个口径数值不同属正常（本批实测出现过 470↔470 与 349→356 两组"都对"的数）。**第二轮又添三组，都是同一毛病**：`data-theme-style` 挂点 179 → 160（属性选择器形制）/ 180 → 161（出现次数）/ 157（去注释），净减同为 19；`--brand-*` 引用 261 处 / 被引用唯一 **18** 枚 / 声明唯一 **42** 枚；包侧 `--so-color-text` 单枚 **36** 条规则 vs `--so-color-text*` 族合计 **96** 条 | 方案评估 §6.2b 更正记录 |
| FE-19 | 给覆写或补丁加测试时，必须交**反向红证**：把该声明注释掉，断言应变红。锁不住的红不了，等于没锁 | AC-11、AC-16 |
| FE-20 | 撞上新 tier③ 时，同批在实施方案 §4 追加一行（含建议 API 形制与回收路径）。判定标准只有一条：**第二个消费方会不会撞到同一面** | 方案评估 §4.3 |
| FE-21 | **遮罩类浮层的 Esc 不能只信包**。包的 Esc 通道挂在**面板节点**的 React `onKeyDown`（面板 `tabIndex: -1`；`dist/overlay.js` 的 `useOverlay` 内 `addEventListener` 命中 0），焦点一旦离开面板（脏态下点遮罩、焦点落回 body），键盘退出通道就断。写"条件化遮罩关闭"（如 `closeOnBackdrop={!dirty}`）的浮层，**必须自带文档级 `keydown` 兜底**；包侧处理过的 Esc 会 `stopPropagation`，不会重复关闭 | 实施方案 `E-09`；`apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx` 的兜底监听；用例 `apps/desktop/tests/renderer/soforge-esc-fallback-dom.test.tsx`（4 条，含扫描式锁）。**第四轮补一条反面提醒**：这条兜底自身在脏态下也是**无条件关闭**——`SettingsModelPanel.tsx` 的监听体是 `if (event.key === 'Escape') closeForm()`，而 `closeForm()` 直接丢弃改动、不弹确认（登记为 1104 `Q-08`，见需求清单 §8.2 与方案验收 `AC-28` 的第四轮更正）。新写兜底时把「脏态要不要确认」显式判出来，别照抄现有形制 |
| FE-22 | **退场穿点的写法分两半**：弹窗走 tier①（`classNames.overlay` 投自有钩子类 + 补丁表只命中该钩子类），抽屉走 tier②（补丁表按包档名 `.so-drawer-overlay[data-state='closed']` 压制）。原因是抽屉遮罩节点没有任何注入通道（`FE-01`）。**方向别写反**：补丁是把**遮罩**置 `pointer-events: auto`（吸收点击）、把**面板**置 `none`，不是相反；写反等于给背层再开一条通道 | 实施方案 `I-18`、`I-31`；方案验收 AC-10、AC-27；`apps/desktop/src/renderer/src/styles/soforge-patch.css` |
| FE-23 | **包自绘文字默认是中文，且不随 app 档位换语**。包 `dist/locale.js` 内置 **2 档**表：`zhCN` 与 `enUS`（第二轮现读各 **63 键**、键集逐字相同），缺省是 `{locale:"zh-CN", strings: zhCN}`。`LocaleProvider` 吃的是**整枚 locale 对象**（不是键名查表），`defineLocale` 的回落基座是 **`zhCN`**——自定义档漏填的键露中文而不是英文。**第四轮现读更正**：本仓 `LocaleProvider` 挂载 **1 处**（`main.tsx` 的 `DesktopRoot`，在 `ThemeProvider` 内层），档位由桥模块 `runtime/services/soforge-locale.ts` 的 `useSoforgeLocale()` 供——它是 `Record<DesktopLocale, SoLocale>` 的六档**闭集、无 default 分支**（漏档 `typecheck` 即红）；`i18n.ts` 本批未被改动。app 六语里有 **4 档**（`zh-TW`、`ja-JP`、`ko-KR`、`de-DE`）在包侧根本没有内置表，本批按裁定**不补表**、在桥里**显式**落中文档 ⇒ 现状是「挂 provider 前六档全中文；挂上后只有 `en-US` 转英文，另四档仍中文」，关闭件无障碍名、placeholder 回落、日期选择器的月名 / 周名等包自绘文字在这四档仍整片中文。要再往前走只有两条正路：**自带该档全 63 键并交给 `LocaleProvider`**（注意别用 `defineLocale` 半补，漏键会静默露中文），或在调用点显式传 props（本批实例：`confirmText` / `cancelText` 各 3 处、`placeholder={t(` 39 处）。否则就是"读屏可见、像素不可见"的缺陷 | 实施方案 `E-04`、`E-08`、`I-28`；方案评估 §6.3 |

## 4. 反例对照（本批真实出现过的写法）

| 写法 | 为什么错 | 正确形制 |
| --- | --- | --- |
| `body:has(.x) .so-select__menu { z-index: 90 }`（沿用旧三条改名版） | 能生效，但把层级写成了选择器特例，包升级即失效 | 在触发容器上设 `--so-z-dropdown: 90`（FE-15） |
| `.so-table td.is-ellipsis { … }` | 包发的是修饰类 `so-table__cell--ellipsis`，且由 `column.ellipsis` 驱动；`is-*` 一个都不发 | 删规则，改传 prop（FE-05） |
| 全局把 `ui-` 替换成 `so-` | 连带改掉 87 枚项目自有类（首轮 200 处 / 现态 192 处），造出等量新死规则 | 按 A 组 66 枚白名单逐枚替换（FE-12） |
| 给 `SoDrawer` 传 `classNames={{ body: … }}` | 该组件不接 `SoStyleProps`，静默无效（TS 未必报错） | 走项目 CSS，并在 `E-01` 下补一行（FE-01、FE-20）。同一诉求换到弹窗上就是正解：`SoModalPart.overlay` 在场（FE-01b） |
| 把穿点补丁写成"遮罩 `none` + 面板 `auto`" | 与包内置的 closed 态声明同向（包已经把遮罩置 `none`），等于没修，退场窗口照样漏点到背层 | 遮罩 `auto` 吸收点击、面板 `none`（FE-22）；判据见 AC-10 |
| 只给浮层配 `closeOnBackdrop={!dirty}` 就以为键盘也能退场 | 脏态下遮罩不关、焦点留在 body，包的面板级 `onKeyDown` 收不到 Esc，键盘通道断（读屏/纯键盘用户无路可退） | 同批加文档级 `keydown` 兜底（FE-21），并让扫描式用例锁住"每处条件化遮罩关闭都要有兜底" |
| 在 app 表里写 `--so-color-primary: #xxx` 调皮肤 | 绕开主题注册面，与 provider 行内令牌打架（行内优先，写了不生效） | `createTheme` 的 `tokens`（FE-13、FE-15） |
| 新组件自造 `ui-foo` 类名并借包样式 | 与包类名前缀撞车，下一轮改名又要连坐 | 用 `sf-` 前缀或包提供的 part（`E-02` 补齐后优先 `defaults`） |

## 5. 交接

| 项 | 内容 |
| --- | --- |
| 实施顺序 | 见实施方案 §6 的 P0~P7；每阶段出口判据在方案验收 §2。**第二轮现态**：P0~P1 与大部分 CSS/TS 面已落码（未提交），真机半 0 条执行。**收口轮（第六轮）定稿**：P0~P7 全部落码并入库（`e4fd217`／`a4ab55b`／`bc501d9`／`3dfc76c`＋收口提交 `8a2bb94` 等）；终态 25／3／0／0／0（方案验收 §6）；静态 / 门禁与 Electron 真机探针已执行；未执行项（真机 T6 全条件、`1101a AC-12`、GAP-07）保持未执行登记；v6 仍未冻结（待用户授权改版本行） |
| 待拍板 | **第二轮收敛后**：`Q-01`（不可达 533 行删不删）、`Q-02`（令牌双轨合不合）、`Q-07`（观感差令牌未钉回的缺口）。`Q-03`、`Q-04` 已落码，`Q-05` 已做，`Q-06` 记「本批不抬」。逐条推荐默认见需求清单 §8.2。**收口轮（第五轮）追记**：第四轮新登记的 `Q-09`（nexus 档死钉 `--so-focus-ring` 的处置）已由用户裁定**删钉**，故不在上列三条之内；该裁定只动主题令牌面，**本表的 `FE-xx` 对接面没有任何变化**。**收口轮（第六轮）结论**：全部 Q 项收口——`Q-01`／`Q-02`／`Q-06`／`Q-07` 按推荐默认收口（未另起用户拍板，如需回改另批）；`Q-03`／`Q-04` 已按默认落码；`Q-05` 已做；`Q-08` 用户裁定只登记不改码；`Q-09` 用户裁定删钉并落码（`8a2bb94`）；逐条见需求清单 §8.2；`FE-xx` 没有任何变化 |
| 上游跟进 | 实施方案 §4 的 `E-01`~`E-10`（第二轮补 `E-09` 遮罩 Esc 挂点、`E-10` 抽屉无 part map），含回收路径 |
| 本批删除的入口 | 根 `package.json` 的 `dev` / `preview` / `build:playground` / `test:watch` 四条随包退场删除，`workspaces` 去掉 `ui/*`。**桌面入口不受影响**：`dev:desktop`、`dev:desktop:web`、`build`、`test`、`pretest`、`typecheck`、`smoke:desktop`、`check:docs`、`check:ai`、`check:news-copy` 仍在册（第二轮现读：根 `scripts` 现存 10 枚，恰为原 14 枚减掉那 4 枚）。要跑 playground 请回基线提交 `8ce3198` |
| 规范生效边界 | 本文只约束**新增**写法。存量覆写（首轮 254 条 / 第二轮改名为 `so-` 形制后现读 241 处）的处置是实施方案的 `I-09`~`I-15`，不在"立即改正"范围，避免把适配批变成清理批 |
