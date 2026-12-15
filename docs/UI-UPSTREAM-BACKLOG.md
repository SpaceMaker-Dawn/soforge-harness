# soforge-design 组件类别扩展清单（本仓 1104 交付的 tier③ 输出）

| 项 | 值 |
| --- | --- |
| 面向 | `soforge-design` 通用库团队（本组织自研 UI 框架，后续要复用到更多项目） |
| 提出方 | `soforge-harness` 仓（桌面端渲染层已整包换成 npm `soforge-design@^0.3.0`，本仓不再自维护仓内包） |
| 包版本 | `soforge-design@0.3.0`（`CHANGELOG.md` 记发布日 2026-12-13） |
| 上游编号 | `U-01` ～ `U-18`（本清单自造，与 1104 的 `E-xx` 映射见 §6） |
| 写作纪律 | 每条给：缺口一句话 + 包内证据（`文件:符号` 或定义体原文）、本仓兜底与代价、建议 API 形制、为何是框架债、是否破坏现有 API 与迁移路径。**不写 `路径:行` 形制锚点**；凡枚数一律标口径与算式 |
| 入库面 | `docs/UI-UPSTREAM-BACKLOG.md`。本文件由 1104 第四轮（文档面同步轮）从取证稿定稿入库；此后包侧读数的更新只落本文档，`tmp/` 那份取证稿不再维护。**1104 第五轮（收口轮）只动本仓侧读数**：U-12／U-13 里 `SF_TOKEN_PINS` 的枚数、§8 剔除表首行的枚数，以及 §7 新增的一处更正；包侧（`node_modules/soforge-design/dist` 与其发布件）本轮未复取，因依赖版本未变 |
| 复算约定 | 文中 `<pack>` = `npm pack soforge-design@0.3.0` 解包后的包根（本仓安装副本 `node_modules/soforge-design` 与之逐文件 md5 全同，见 §0）。形如 `tmp/sfd-*` 的脚本名只标注取数方式——`tmp/` 已列入 `.gitignore`、**不入库**，包侧读数一律可对 `<pack>/dist/**` 直读复算 |

---

## 0. 事实源与取证口径（先读这一节，再读条目）

**包定义体**：本清单的每条包侧结论都来自解包件直读，不来自 1104 文档的转述。取证目录（`npm pack soforge-design@0.3.0` 的解包件，本棒当轮放在 `tmp/sfd/dist`）与本仓安装目录 `node_modules/soforge-design/dist` **逐字节等价**（本轮现跑）：`files A=155 B=155 md5Equal=155 differ=0 missingInB=0`、`version A=0.3.0 B=0.3.0`、`package.json md5` 两侧同为 `31be679813f8482cc52e17c82b204f01`。复算：

```bash
# 自证「发布件 ≡ 安装目录」（在仓根跑）；本清单的包侧读数都以该解包件为事实源
mkdir -p /tmp/sfd && (cd /tmp/sfd && npm pack soforge-design@0.3.0 >/dev/null && tar -xf soforge-design-0.3.0.tgz)
(cd /tmp/sfd/package/dist && find . -type f -exec md5sum {} + | sort) > /tmp/pack.md5      # 即下文 <pack>
(cd node_modules/soforge-design/dist && find . -type f -exec md5sum {} + | sort) > /tmp/installed.md5
diff /tmp/pack.md5 /tmp/installed.md5 && echo "dist 等价"   # 本棒实测：files A=155 B=155 md5Equal=155 differ=0
```

**本仓消费面**：`apps/desktop/src/renderer/src` 下 132 个 `.ts`/`.tsx`（不含 `locales/`）＋ `styles/` 下 6 张样式表。

**读数来源**：本清单所有 app 侧与包侧读数均由下列脚本现读（均为 1104 取证当轮的本仓作业面脚本，`tmp/` 已列入 `.gitignore`、不入库；下列脚本名只说明每个读数的取数方式）：`tmp/sfd-scan-a.mjs`（39 枚组件能力矩阵，输出已存 `tmp/sfd-scan-a.out`）、`tmp/sfd-scan-b.mjs`（使用面 / 覆写面 / 兜底注册面，输出 `tmp/sfd-scan-b.out`）、`tmp/sfd-scan-c.mjs`（令牌声明与消费普查）、`tmp/sfd-scan-d.mjs`（浮层调用点与 `onCancel` 双写计数）、`tmp/sfd-scan-e.mjs`（类名并集、产物 lucide 标记）、`tmp/sfd-scan-f.mjs`（补丁表与用例条数等收尾复核）、`tmp/sfd-verify.mjs` ～ `tmp/sfd-verify9.mjs`（交稿前逐条复算：`is-*` / reduce 段 / `label` 槽 / 令牌 / 挂点枚数 / 依赖体积 / `exports` 面 / `resolveThemeVars` 与 `getPresetVars` 函数体，并把本清单里每一段 `*"…"*` 形式的引文回查是否逐字存在于包件）、`tmp/sfd-zindex-probe.tsx` 与 `tmp/sfd-zindex-probe2.tsx`（`tsc` 编译探针，见 U-01 的 TS2322 读数）。

**上游侧复算入口**：上述脚本只是本仓的取数器具（`tmp/` 属作业面，不入库）。包侧每一条读数都可由 `npm pack soforge-design@0.3.0` 解包后对 `dist/**`、`README.md`、`CHANGELOG.md` 直读复算——本清单在每条证据处都写明了命中的符号名或原文片段与所用口径，不依赖本仓脚本存在。

**枚数口径**（同一事物在本清单里可能出现两个数，都算对，按标注取用）：

| 口径名 | 算式 |
| --- | --- |
| 字面 | `grep -o` 直接命中次数，含注释内出现 |
| 去注释 | 先 `replace(/\/\*[\s\S]*?\*\//g,'')` 再按同形制命中 |
| 唯一枚 | 去注释命中的集合大小 |
| 真机 CSSOM | `getComputedStyle` / `document.styleSheets` 读数（本清单未使用；jsdom 25.0.1 不解析 `@layer`，拿它当层叠证据必假绿） |

**术语**：tier① = 走 `classNames` / `styles` / 令牌 / props 的框架面；tier② = 项目 CSS 按包类名覆写；tier③ = 本仓自行实现或兜底、且应变成上游能力的项（= 本清单）。

---

## 1. 阻塞级（U-01 ～ U-04）

### U-01 README 承诺的浮层 props 与类型面不一致

**缺口**：文档说七枚浮层同吃 `container` / `lockScroll` / `zIndex`，实际只有两枚吃得到后两者。

**证据**（定义体直读）：

- `README.md`「Overlay mounting and stacking」原文：*"Every floating layer — `SoModal` `SoDrawer` `SoDropdown` `SoSelect` `SoDatePicker` `SoPopconfirm` `SoTooltip` — takes the same three props"*。
- `overlay.d.ts` 原文把两件事分成两个接口：`export interface SoContainerProps { container?: SoPortalContainer }` 与 `export interface SoOverlayProps extends SoContainerProps { lockScroll?: boolean; zIndex?: number }`。
- 逐枚现读 props 头部（`tmp/sfd-scan-a.mjs` 对 `dist/components/*.d.ts` 的正则枚举）：混入 `SoOverlayProps` 的是 **2 枚**（`SoModal`、`SoDrawer`）；只混入 `SoContainerProps` 的是 **5 枚**（`SoDropdown`、`SoSelect`、`SoDatePicker`、`SoPopconfirm`、`SoTooltip`）；`SoMenu` **两枚都不混**（其 submenu 的 `Portal` 调用不带 `container` 实参，README 另节已自认「Still hardcoded to `document.body`」）。
- 后果是编译期可见的（本轮真跑 `tsc`，非推断）：对五枚 popover 族逐一传 `zIndex` 全部报 **TS2322 `Property 'zIndex' does not exist`**（`SoSelect` `SoDropdown` `SoMenu` `SoDatePicker` `SoPopconfirm` 各一次），`SoMenu` 连 `container` 也报同一形制；同批 `SoModal` / `SoDrawer` 的 `zIndex` 调用**无诊断**。复算：`npx tsc --noEmit --jsx react-jsx --module esnext --moduleResolution bundler --target es2022 --skipLibCheck tmp/sfd-zindex-probe.tsx tmp/sfd-zindex-probe2.tsx` → `error TS2322` 恰 **6** 条、无其他错误类别。原因即上一行的接口拆分：`lockScroll` / `zIndex` 既不在 `HTMLAttributes` 也不在 `SoContainerProps`。照 README 写就红。

**本仓兜底与代价**：本仓只能改用选择器覆写层级 —— 现读 `body:has(.so-modal-overlay) .so-select__menu`、`body:has(.so-drawer-overlay) .so-select__menu`（均在 `apps/desktop/src/renderer/src/styles/desktop.css`）与 `body:has(.so-drawer.ws-advanced-drawer) .so-select__menu`（`workspace.css`）三处，外加 `ui-kit.css` 的 `.so-dropdown__menu` 一条。代价：层级从「prop」变成「跨族选择器特例」，包升级即失效，且 `:has()` 参与每帧样式重算。

**建议上游 API 形制**：二选一并写进 README 同一节 ——

1. 把 `SoOverlayProps` 混入全部浮层族（`zIndex` 由 `overlayStyle(step, zIndex)` 落到各层根节点行内；`lockScroll` 对 popover 族可声明为 no-op 但仍接受）；或
2. 保留两族差异，但把 README 那张三-prop 表拆成两行（「modal/drawer 族：三 prop 齐」「popover 族：只有 `container`，层级请改 `--so-z-dropdown`」），并给 `SoMenu` 补 `container`（需把容器实参 thread 进递归子菜单）。

**为何是框架债而非本仓定制**：这不是「本仓想要 zIndex」，而是**文档给出的公共契约在类型面上不存在**。任何按 README 写浮层的宿主都会遇到同一次 TS 报错或同一次静默失效；本仓只是第一个把它量出来的人。

**破坏现有 API**：否。补 prop 是加项；`SoMenu.container` 也是加项。迁移路径：0.4.0 加 prop（默认值保持现行为），README 的表随之合并；若上游选择「只改文档」，则应把 `zIndex`/`lockScroll` 在两枚不支持的接口上标注 `@deprecated`-级别的「文档外」说明，以免 codemod 之后语义漂移。

---

### U-02 浮层退场窗口的命中点在遮罩上，且抽屉族没有任何注入通道

**缺口**：`data-state='closed'` 期间包把**遮罩**的命中关掉，于是退场窗口里的点击会穿到背层；弹窗有 `overlay` part 可以自己补，抽屉连遮罩节点的 `className` 都注入不了。窗口长度＝面板最长 transition，读不到时回落 `EXIT_FALLBACK_MS`（`overlay.js` 原文 `const EXIT_FALLBACK_MS = 200; const EXIT_SETTLE_MS = 40;`），故不为 0。

**证据**：

- 包 CSS 原文（`dist/styles.css`，`@layer so-components` 内）：`.so-modal-overlay[data-state='closed'] { pointer-events: none }` 与 `.so-drawer-overlay[data-state='closed'] { pointer-events: none }`；该处包自带注释原文：*"收起态（含退场动画期间）不接受点击，避免重复触发关闭"* —— 意图是「不要重复触发关闭」，落地方式却是放开整片背层。
- `SoDrawer.js`：遮罩节点写成 `className: "so-drawer-overlay"`（字面量，无 `classNames` 合入点），面板节点写 `className: cx("so-drawer", size === "large" && "so-drawer--large", className)`、`tabIndex: -1`，其按键入口是编译后的 `onKeyDown: (event) => { onKeyDown == null ? void 0 : onKeyDown(event); if (!event.defaultPrevented) handleKeyDown(event); }`。
- `SoModal.js`：遮罩节点原文是 `className: cx("so-modal-overlay", classNames == null ? void 0 : classNames.overlay)` 与 `style: partStyle(overlayStyle(step, zIndex), styles == null ? void 0 : styles.overlay)` —— 同一诉求在弹窗上是 tier①，在抽屉上只能 tier②。
- `SoDrawer.d.ts` 导出集只有 `SoDrawerSize` / `SoDrawerProps` / `SoDrawer`，**没有 `SoDrawerPart` 联合**；`dist/components/*.d.ts` 全量枚举（`tmp/sfd-scan-a.out`）里含 `SoStyleProps<...>` 的组件 5 枚、part 键合计 50（3+9+16+14+8）。
- 退场时序由 `overlay.js` 的 `const EXIT_FALLBACK_MS = 200; const EXIT_SETTLE_MS = 40;` 与 `transitionDurationMs` 决定，窗口长度不是 0。

**本仓兜底与代价**：`apps/desktop/src/renderer/src/styles/soforge-patch.css`（现读 51 LF / 3,624 B / md5 `7ed1c043017aa3acb50b3582b9b3f607`）四条规则：抽屉两条按**包类名**压制（`.so-drawer-overlay[data-state='closed']{pointer-events:auto}` ＋ 其子 `.so-drawer{pointer-events:none}`），弹窗两条按**自有钩子类**（`.sf-modal-hit-safe[...]` 同形制）。另有 `apps/desktop/tests/renderer/soforge-drawer-patch-dom.test.tsx`（3 条）与 `soforge-modal-hit-safe-dom.test.tsx`（3 条）钉住方向。**代价点名**：补丁方向与包内置声明相反，一旦上游把该规则改掉，本仓四条同时变死规则；抽屉那两条还把自己的可访问性绑在包档名上（包改名即失联）。

**建议上游 API 形制**：

1. `SoDrawerProps` 混入 `SoStyleProps<SoDrawerPart>`，`SoDrawerPart` 与 `SoModalPart` 同键集（`overlay` `root` `header` `title` `description` `body` `footer` `close`），使两类浮层共用一张 parts 文档表；
2. 把「收起态不接受点击」从遮罩移到面板：`data-state='closed'` 时遮罩保持 `pointer-events: auto`（吸收点击而不落到背层）、面板 `pointer-events: none`。等价于把本仓补丁内置化。

**为何是框架债而非本仓定制**：穿点不是审美问题，是命中测试的正确性问题——任何用抽屉或弹窗的宿主在同一段时间窗里都会把点击漏给背层；而「同族两枚组件，一枚有 part map 一枚没有」说明这是遗漏而非取舍（弹窗那一族本仓根本没写 CSS）。

**破坏现有 API**：混入 parts 是加项。第 2 条是**行为修正**，需在 CHANGELOG 的 Breaking-ish 段落说明（0.3.0 已有一次同类先例：focus carrier 的换形），迁移路径 = 发版说明里给出「若你依赖退场窗口可点穿背层，请在遮罩上自设 `pointer-events: none`」的反向兜底写法。

---

### U-03 `onCancel` 在弹窗与抽屉上的覆盖面相反

**缺口**：同名 prop，弹窗只在 footer 取消按钮触发，抽屉在 Esc / 遮罩 / 关闭件 / 取消按钮**每一条退场路径**都触发。

**证据**：

- `SoDrawer.js` 原文：`const requestClose = () => { onCancel == null ? void 0 : onCancel(); setIsOpen(false); };`，而 `requestClose` 同时挂在 `useOverlayLifecycle(isOpen, panelRef, { closeOnEsc, onEscape: requestClose, exitProperties: ["transform"], lockScroll })`、遮罩 `onClick` 的 `if (event.target === event.currentTarget && closeOnBackdrop) requestClose()`、关闭件 `onClick` 三处 —— 三条退场路径都过 `onCancel`。
- `SoModal.js`：`const requestClose = () => setIsOpen(false);`（**不调** `onCancel`），`onCancel` 只出现在 footer 取消处理器里（同段紧随其后才 `requestClose()`）。Esc 与遮罩走 `requestClose`，因此不经过 `onCancel`。
- README「Naming the library chooses」一节把这条差异写成有意为之：*"the two components' `onCancel` mean different things: the modal's fires only from the footer button, the drawer's on every close path"*。

**本仓兜底与代价**：本仓的弹窗业务动作（关闭即回滚草稿 / 释放智能体占用）只能**双写**。现读（`tmp/sfd-scan-d.mjs`）：app 内 `<SoModal` 调用点 10 处，带 `onCancel=` 的 3 处，**这 3 处全部同时带 `onOpenChange=`**（`components/workspace/AgentLockModal.tsx`、`components/workspace/DeleteSessionModal.tsx`、`components/settings/SkillPackagesSection.tsx`），双写覆盖率 3/3；`<SoDrawer` 2 处都不写 `onCancel`。也就是说：本仓已经把「`onOpenChange` 才是全通道出口」变成一条屋规，而这条屋规是包语义逼出来的——漏写一次就是一个静默不回调的缺陷。

**建议上游 API 形制**：把「哪条路径触发」变成显式形制，而不是同名不同覆盖面。任选其一：

1. `onCancelReason?: (reason: 'footer' | 'escape' | 'backdrop' | 'close-icon') => void`（弹窗与抽屉同形制，保留 `onCancel` 为「footer 专用」别名）；或
2. `cancelScope?: 'footer' | 'all'`（弹窗默认 `'footer'` 保持既有契约，抽屉默认 `'all'`，文档里给出两行对照）；或
3. 最小成本方案：把弹窗的 `onCancel` 改名公告进 `scripts/deprecations.mjs`，改成 `onFooterCancel`，让名字自己说清覆盖面。

**为何是框架债而非本仓定制**：这是命名与语义的公共契约问题——「取消」在两类同族浮层上指不同的事件集，宿主无法靠类型系统发现，只能靠读源码；本仓 3/3 双写就是可复算的代价读数。README 已承认差异存在，说明这不是误用。

**破坏现有 API**：方案 1、2 是加项（默认行为不变）。方案 3 是改名，属 breaking，须走包自己已建立的 deprecations + codemod 通道（见 U-17：该通道目前 npm 消费者拿不到）。

---

### U-04 主题名没有校验面：未注册名静默回落缺省皮肤，且宿主挂点同时失配

**缺口**：`theme` prop 接受任意字符串，未注册的名字不报错、不警告，渲染出的是缺省皮肤；本仓靠 `data-theme-style` 挂的所有主题 CSS 也一起失配。

**证据**：

- `theme-config.d.ts`：`export type SoThemeName = SoTheme | (string & {})`，注释原文 *"Preset names keep their autocomplete; registered custom names are still accepted."*
- `theme.js` 逐字（同一 effect 内四句）：`const definition = findTheme(themes, currentTheme);` → `const styleTheme = (definition == null ? void 0 : definition.extends) ?? currentTheme;` → `const themeVars = definition ? resolveThemeVars(definition) : null;` → `root.setAttribute("data-theme-style", styleTheme);`。未注册名 ⇒ `definition` 为 `undefined`、`themeVars` 为 `null`（一行令牌都不写），而 `data-theme-style` 被写成那个**不存在于任何 CSS 选择器的值**。同一 effect 另写 `data-theme-mode` 与 `data-so-theme`（后者取未校验的 `currentTheme` 原值，可作宿主自保的挂点，但包的默认挂点是前者）。
- `tokens.css` 的主题块只有四枚属性选择器：`html[data-theme-style="nexus"]`、`html[data-theme-style="daylight"]`、`html[data-theme-style="ironcore"][data-theme-mode="light"]`、`html[data-theme-style="nexus"][data-theme-mode="light"]`；缺省皮肤挂在 `:root` 块（`:root` 与 `preset-tokens.js` 的 `"ironcore:dark"` 前四枚值逐字相同：`#f0a030` `#f5be6a` `#c07820` `#a66316`）。⇒ 未注册名匹配不到任何属性选择器块，视觉上等于 `:root`（ironcore 暗档），**没有任何信号**。
- 对比：存储回落这一侧是有守卫的（`readStoredTheme` 里 `return isTheme(value) || findTheme(themes, value) ? value : null`），说明「校验」这件事包已经会做，只是没应用到受控 `theme` prop 上。

**本仓兜底与代价**：本仓在 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 自出 `assertThemeSurface`（三判据：皮肤全注册 / `name !== extends` / `extends` 必有签样表），由 `apps/desktop/src/renderer/src/main.tsx` 以 `import.meta.env.DEV` 门控只跑一次（`resetThemeSurfaceGuard` 供测试复位），并配 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx`（第四轮 6 条，**收口轮 7 条**——新增那条是钉值名单锁）。**代价规模**：本仓六张表里 `[data-theme-style=...]` 属性选择器形制 **157 处**（口径：去注释后按 `\[data-theme-style=` 命中；同批字面口径 160 处，裸 `data-theme-style` 字面 161 处；逐表分布 theme 48 / website 57 / ui-kit 34 / desktop 14 / workspace 4 / soforge-patch 0），全部挂在这个属性的值域上——名字写错时，包令牌回落 **＋** 本仓 157 处挂点失配，两重静默。

**建议上游 API 形制**：任一即可，不必全做：

1. 导出一个运行时校验入口 `assertThemeRegistered(name: string, themes?: readonly SoThemeDefinition[]): boolean`（判据现成：命中 `PRESET_THEMES` 或 `findTheme(themes, name)`），并让 `ThemeProvider` 在 dev 构建里对越界的受控 `theme` 值 `console.warn` 一次、把命中的候选名列出来；
2. 或在 `ThemeProviderProps` 上区分两套解析：受控 `theme` 必须是「预设名 ∪ `themes` 注册名」，越界即抛（与 `createTheme` 现有抛错风格一致）；
3. 或把 `SoThemeName` 收紧成 `SoTheme | RegisteredName`（需配合 `themes` 的泛型回推），彻底让 TS 拦住。

**为何是框架债而非本仓定制**：包里已经有校验面并且在越界时**抛错**——`theme-config.js` 现读 `throw new Error` 共 **9 处**（口径：字面命中；含 `NAME_RE = /^[a-z][a-z0-9-]{1,31}$/i`、`TOKEN_RE`、`UNSAFE_VALUE_RE` 三枚守卫；**收口轮（第五轮）点名更正**：此句第四轮记作「共 **7 处**」，本轮同口径字面重扫 `tmp/sfd/dist/theme-config.js` 得 **9 处**（该文件 20／30／35／39／42／53／56／64／69 行），差 2 处——落点分别是 20 行的 `colors.${field}` 值形校验与 56 行的 `tokens["${key}"]` 值形校验，即「越界即抛」的面比原记更宽，本条「包已有校验设计取向」的结论不变。三枚守卫 `NAME_RE`／`TOKEN_RE`／`UNSAFE_VALUE_RE` 现读在该文件 9／10／11 行，逐字吻合），消息形制如 `` `createTheme: name "${name}" is reserved by a bundled preset` ``、`` `createTheme: extends "${String(input.extends)}" must be one of ${PRESET_THEMES.join(", ")}` ``、`` `createTheme: tokens key "${key}" must be a custom property name such as --so-color-primary` ``。说明「配置写错就抛」是包自己的设计取向；`theme` prop 是唯一一条写错不抛、只静默换脸的路径。任何做多皮肤（尤其把皮肤名持久化到 localStorage 或设置面）的项目都会撞到。

**破坏现有 API**：方案 1 否（纯加导出）。方案 2 是行为变更（现能静默跑通的错名会开始抛），需 dev-only 先行、生产一个版本后再抬。方案 3 是 breaking（对动态拼名的调用方）。

---

## 2. 观感级（U-05 ～ U-08）

### U-05 parts 注入面只覆盖 5/39 枚组件，其余 34 枚的定制一律落到包类名上

**缺口**：`classNames` / `styles` 是 0.3.0 引入的官方定制通道，但只有 5 枚组件接得到。

**证据**：`tmp/sfd-scan-a.out` 对 `dist/components/*.d.ts` 逐枚正则枚举（口径：源码标识符，算式 `export ... So*Part = 'a'|'b'…` 的联合成员数）——含 `SoStyleProps<TPart>` 的组件 **5 枚**：`SoButton`(3)、`SoInput`(9)、`SoSelect`(16)、`SoTable`(14)、`SoModal`(8)，键合计 **50**；其余 **34 枚** `partKeys=0`。README「Styling parts」的表与此逐字一致（原文：*"Five high-frequency components take a per-part override pair"*）。本仓实际用到的无 parts 组件（口径：`<Comp` 或 `Comp(` 在 `apps/desktop/src/renderer/src` 132 个 ts/tsx 中的出现次数 / 命中文件数，`tmp/sfd-scan-b.out`）：`SoSwitch` 16 / 9、`SoTabs` 1 / 1、`SoDrawer` 2 / 2。

**本仓兜底与代价**：六张表里按包类名覆写 **241 处 / 69 枚唯一类名**（口径：去注释后 `\.so-[a-z0-9_-]+` 命中；分布 ui-kit 113 / workspace 64 / desktop 32 / website 28 / soforge-patch 4；theme.css 0）。且这 69 枚**全部**在包 `dist/styles.css` 里真实存在（并集校验：app 引用而包内不存在的类名 0 枚）——即本仓样式表与包内部类名是逐枚硬绑的。包侧类名面为 356 枚唯一（去注释算式同前，`dist/styles.css` 内命中 798 次）。

**建议上游 API 形制**：按「本仓真实用量 + 浮层族优先」排批次，把 `SoStyleProps<TPart>` 混入其余组件；part 键沿用其 BEM 元素名（`root` `overlay` `track` `thumb` `tab` `item` `native` `menu` `label` …），并复用 `style-props.js` 的同一合并次序（库类 → `className` → `classNames[part]`；`styles[part]` 在库自带行内值之后）。建议第一批：`SoDrawer`（见 U-02）、`SoSwitch`、`SoTabs`、`SoPagination`、`SoDropdown`、`SoMenu`、`SoTextarea`、`SoMessageHost`。

**为何是框架债而非本仓定制**：50 枚键铺在 39 枚组件里 = 覆盖率 5/39。剩下 90% 的组件，宿主唯一的定制手段是按包内部档名写选择器——而包档名是它的实现细节（0.3.0 自己就做过一次 `Ui` → `So` 全量改名，本仓为此改了 66 枚类名 × 254 条规则）。把「定制通道」和「实现细节」划等号，是框架要还的债，不是宿主偏好。

**破坏现有 API**：否（新增可选 prop）。迁移路径：逐批发版、README 那张 parts 表随之加行；`partKeys=0` 的组件行为完全不变。

---

### U-06 没有全局默认注入口（Config / Defaults）

**缺口**：全局一致的视觉调整（同一组件在整站都矮一点 / 圆角不同 / 默认 variant 不同）没有框架面可表达，只能逐实例传，或写进项目 CSS。

**证据**：`dist/index.d.ts` 共 97 行、47 条具名 re-export、0 条 `export *`；provider 只有 `ThemeProvider` / `LocaleProvider` / `MessageProvider` / `SoIconProvider` 四枚，命令式注入口只有 `setClassMerger`、`setIconRegistry` 两枚，且都不是样式默认值通道。`package.json` 的 `exports` 共 **44** 条（`.`、`./styles.css`、`./tokens.css`、`./tokens`、39 条 `./components/*`、`./package.json`），没有 config / defaults / tools / layers 任何子路径。包侧全量扫（口径：Node 递归读 `dist/**` 的 `.d.ts`/`.js`，脚本 `tmp/sfd-verify8.mjs`）：`ConfigProvider` / `ComponentDefaults` / `SoConfig` 命中 **0**。本仓现读同三名在 `apps/desktop/src/renderer/src` 亦 **0 处**（复算：`grep -rn "ConfigProvider\|setComponentDefaults" apps/desktop/src/renderer/src`）。

**本仓兜底与代价**：本仓把跨页统一视觉写进 CSS 表——即 U-05 那 241 处的**根因**；唯一用到的两个官方令牌杠杆是 `--so-control-height` / `--so-control-height-small`（app 六表内声明共 **7 处 / 2 枚**：`desktop.css` 4、`ui-kit.css` 3、其余四表 0；口径为去注释后 `--so-control-height(-small):` 命中），这说明「有令牌就有出路」，反过来说明没有令牌、没有 `defaults` 的那些轴只能进 CSS。

**建议上游 API 形制**：`ThemeProvider`（或新 `ConfigProvider`）上开 `defaults?: Partial<Record<ComponentName, SoStyleProps<PartOf<ComponentName>> & { size?: …; variant?: … }>>`，与实例级 `classNames` 合并、实例级优先；或给命令式 `setComponentDefaults(map)` 与 `resetComponentDefaults()`，与既有 `setClassMerger` 同形制（这一条能让「本仓要抬到框架面」有明确落点）。补齐后本仓 `E-02` 一类需求（`Q-07` 的 23 枚观感差异里，凡属组件族基线的）就能从 241 处里分批搬走。

**为何是框架债而非本仓定制**：这是**结构性缺口**（无出口），不是取值分歧。任何「跨页统一」的视觉需求在今天的包里只有两条路：改 CSS（绑定包内部档名）或改令牌（只有部分轴有令牌）。第二条的覆盖面由包决定，宿主无法自补。

**破坏现有 API**：否。缺省 `defaults` 未设时行为逐字节不变（本仓已实测「未点名的 part 不发 `style` 属性」这一字节稳定性质，`defaults` 必须保持它，README「Styling parts」已有该承诺）。

---

### U-07 浮层避让与间距不可配，且「作用域令牌」对 portal 出去的层失效

**缺口**：六处浮层的定位中间件写死；层级令牌要设在 `document.body` 上才生效，设在触发容器上没用。

**证据**：

- 硬编码形制（口径：字面命中 `offset(6)`，`dist/components/*.js`）：`SoDatePicker.js`、`SoDropdown.js`、`SoMenu.js`、`SoPopconfirm.js`、`SoSelect.js`、`SoTooltip.js` **6 枚**同写 `[offset(6), flip(), shift({ padding: 8 })]`（四枚内联在 `middleware:` 里，`SoDropdown.js` 提成 `FLOATING_MIDDLEWARE`、`SoMenu.js` 另有一枚 `SUBMENU_MIDDLEWARE`，数组内容逐字相同）；props 面上没有任何 `offset` / `gutter` / `collisionPadding` / `middleware` 入口。
- portal 落点：上述六枚都在 `Portal` 里渲染面板（`SoMenu.js` 的子菜单连 `container` 实参都没传），而 `Portal` 缺省挂 `document.body`（`utils.d.ts` 原文：*"Portal 的挂载目标（§3 G0-4）：节点、求值函数，或空值回落 `document.body`"*）。
- 令牌消费面：`--so-z-dropdown` 在 `dist/styles.css` 只被 `.so-popover` 与 `.so-menu__popup` 两条规则读取；`.so-tooltip` 规则块内**没有 `z-index`**（该块只到 `pointer-events: none` 结束）。于是「给某个容器里的下拉单独抬层级」在 CSS 继承上根本不成立——层已经挂到 body 的子树里了。

**本仓兜底与代价**：本仓的三条层级覆写就是这条缺口的直接产物（见 U-01 的 `body:has(...)` 三处）。1104 文档里「在触发容器上设 `--so-z-dropdown: 90`」的建议在默认 `container` 下**不成立**，本批实测把它改写成 `:has()` 形态——这是一处值得上游顺手更正的连锁误导。

**建议上游 API 形制**：

1. 浮层族统一加 `offset?: number | { mainAxis?: number; crossAxis?: number }` 与 `collisionPadding?: number`，缺省即现有 `6 / 8`；
2. `--so-z-dropdown` 补一个「面板根节点行内可读」的形态（例如让 `container` 支持 `'anchor'`：面板挂到触发元的紧邻位置），或在 README 明确写「层级要设在 portal 目标（默认 body）上，设在触发容器上无效」；
3. 给 `.so-tooltip` 补 `z-index: var(--so-z-dropdown)`（或它自己的 `--so-z-tooltip`），使提示与其他层同一条层叠序。

**为何是框架债而非本仓定制**：`offset` / 避让是定位系统的公共参数，六处同形制写死意味着任何宿主都只能改 CSS；「令牌作用域」是包自己推荐的定制杠杆（README 多处用它举例），但它对包自己的 portal 行为失效——这是包内两套机制没有对齐。

**破坏现有 API**：否（加 prop，缺省值即现值；`.so-tooltip` 补 z-index 是行为修正，需在 CHANGELOG 记一行）。

---

### U-08 包发出三枚 `is-*` 状态类，但自己的样式表一处都不消费

**缺口**：状态形制没有可依赖的对外映射，宿主写状态选择器要靠解包反查。

**证据**：

- JS 侧（口径：去重后的字面枚举，`dist/components/*.js` ＋ `dist/*.js`）：`is-disabled` 出现 4 次、`is-open` 2 次、`is-invalid` 2 次，全部来自 `SoSelect.js` / `SoDatePicker.js` 一族。
- CSS 侧：`dist/styles.css` 里 `is-` 命中 **0**（口径：`grep -c "is-" <pack>/dist/styles.css`），即这三枚类是「发而不消费」。
- 其余状态一律 `data-*` / `aria-*` / BEM 修饰类（例：`.so-table__row--selected`、`.so-table__row:focus-visible`、`.so-button--secondary`、`[data-align='center']`）——同一份样式表里三种状态表达法并存。
- README 有「Naming the library chooses」讲 **prop** 词汇表，但没有**每枚组件的状态矩阵**（类 / 属性 / 修饰类三列），所以宿主无法从文档面知道「哪些状态是被消费的」。

**本仓兜底与代价**：本批在 1104 实施方案 §5 自建了一张映射表，并对包 JS 与 CSS **双向枚举**才敢写状态选择器（同一规矩已写进本仓前端对接文档 FE-07/FE-08：新代码禁写 `.is-*`，除包确实发的三枚）。代价：每个接入项目都要重做一遍这张表，而且包一升级就得重算。

**建议上游 API 形制**：二选一：

1. 出「状态矩阵」文档节（每枚组件：可见状态 × 发出物 × 是否被样式表消费），并在 `pack:check` 之类的发布自检里锁定「发而不消费 = 0」；或
2. 干脆不发无人消费的 `is-*`，把这三枚统一并进 `data-*` / BEM 修饰类，并走 deprecations 表 ＋ codemod。

**为何是框架债而非本仓定制**：状态类名是宿主的公共查询面。「包发了但包不消费」使宿主写出的规则可以完全绿却零效果——这类静默假绿只有包侧自检能挡。

**破坏现有 API**：方案 1 否。方案 2 是 breaking（若有宿主已在按 `is-*` 写规则），须 announced → codemod → 0.5 删除。

---

## 3. 无障碍级（U-09 ～ U-11）

### U-09 键盘退场通道只挂在面板节点，且即使命令它不关也照样吞掉 Esc

**缺口**：三个具体缺陷叠在一起，导致纯键盘 / 读屏用户在焦点离开面板后无路可退，宿主也拿不回 Esc。

**证据**：

- 挂点在面板：`overlay.js` 的 `useOverlay` / `useOverlayLifecycle` 返回 `handleKeyDown`，由组件贴在**面板节点**的 React `onKeyDown` 上；`SoDrawer.js` 与 `SoModal.js` 同形制，编译后可读原文为 `onKeyDown: (event) => { onKeyDown == null ? void 0 : onKeyDown(event); if (!event.defaultPrevented) handleKeyDown(event); }`。`overlay.js` 内 `addEventListener` 命中 **0 处**、`setAttribute` 命中 **0 处**（口径：`grep -c "addEventListener" tmp/sfd/dist/overlay.js` → 0；`grep -c "setAttribute" …` → 0）。面板是 `tabIndex: -1`，遮罩不是焦点载体。
- 开层确实会把焦点收进面板（`focusPanel` 读 `[data-autofocus]`，回落首个可聚焦节点；关闭时 `trigger.focus()` 归还），但**没有任何机制阻止焦点离开**：包未给背景内容加 `inert`/`aria-hidden`（`overlay.js` 里 `inert` 只在 `isFocusable` 的可见性判定中被**读取**，从不被**写入**），Tab 轮转也只由面板自己的 `handleKeyDown` 实现——焦点一旦到了 body，陷阱与 Esc 同时失效。真机上这一步几乎必然发生：脏态下 `closeOnBackdrop={false}` 点遮罩，点击被挡、层还开着、焦点已回 body。
- 无条件吞键：`overlay.js` 原文
  ```js
  if (event.key === "Escape") {
    event.stopPropagation();
    if (!closeOnEscRef.current) return;
  ```
  `stopPropagation()` 在 `closeOnEsc` 闸门**之前**执行。React 19 对 portal 容器会自行登记委托监听（`react-dom` 开发版里 fiber tag 4 的 `case 4:` 分支调用 `listenToAllSupportedEvents(workInProgress.stateNode.containerInfo)`），而浮层面板挂在 `document.body` 上，因此这一句会截断事件向 `document` 的传播。⇒ 宿主写在 `document` 上的 Esc 兜底（包括本仓的兜底）**在焦点位于面板内时收不到 Esc，即使 `closeOnEsc={false}`**。
  这一句的本仓侧证据是行为级的：本仓 `apps/desktop/tests/renderer/soforge-esc-fallback-dom.test.tsx` 用 `fireEvent.keyDown(panel, …)` 证明面板内 Esc 由包上报、用 `fireEvent.keyDown(document.body, …)` 证明焦点在 body 时包不上报。

**本仓兜底与代价**：本仓在 6 个渲染层文件里各写了一段文档级 `keydown` 兜底（口径：`addEventListener('keydown'` 字面命中，`tmp/sfd-scan-b.out`：`SettingsModelPanel.tsx`、`AuthTierChip.tsx`、`ImageLightbox.tsx`、`RailAccountCard.tsx`、`WorkspaceComposer.tsx`、`WorkspaceView.tsx` 各 1 处），并用 `soforge-esc-fallback-dom.test.tsx`（4 条，含「每处条件化遮罩关闭都要配兜底」的扫描式锁）钉住。代价：六处重复实现同一条本应由框架保证的通道；且按上一条，兜底只覆盖「焦点已出面板」这一半，「焦点在面板内 + `closeOnEsc={false}`」这一半宿主无路可走。

**建议上游 API 形制**：

1. `escapeScope?: 'panel' | 'document' | 'none'`（缺省 `'panel'` 保持现行为，`'document'` 时在捕获阶段监听并在消费后 `stopPropagation`）；
2. 把 `stopPropagation()` 移到 `closeOnEsc` 判定之后——只有真的消费了这个键才截断传播；
3. `modal` 族补 `backgroundInert?: boolean`（缺省 `true`）：开层时给浮层之外的宿主内容挂 `inert`（并记录以还原），使 Tab 逃逸与读屏背景遍历同时消失。

**为何是框架债而非本仓定制**：模态的键盘可退出性与焦点包含是**框架级不变量**，不是产品偏好。今天它需要宿主在 6 个调用点各自补一段监听才能成立；且包无条件截 Esc 这一条把「宿主补一段」也变成不彻底。本仓不是唯一读者——任何做脏态确认、向导多步、内层弹层的宿主都要重新发明。

**破坏现有 API**：三项都是加项或语义收紧。**注意第 2 项本身有兼容性影响**：有宿主可能正在依赖「Esc 不会漏给背层」这一现状，建议作为 announced 级变更进 0.4/0.5 并在 README 的可访问性节里说明。

---

### U-10 内置文案只有 `zhCN` / `enUS` 两档，缺档静默露简体中文且无探针

**缺口**：六语产品在包自绘文字处只能拿到中文，且没有任何机制能在 CI 里发现这件事。

**证据**：

- `dist/locale.js` 直读：内置只有 `const zhCN` 与 `const enUS`，各 **63 键**、键集逐字相同；缺省是 `DEFAULT_LOCALE = { locale: "zh-CN", strings: zhCN }`。
- `locale.d.ts` 原文：*"Falls back to the built-in Simplified Chinese set outside a `LocaleProvider`"*；`defineLocale` 原文注释：*"Merge a partial string set over `zhCN`"*（实现里确实是 `{ ...zhCN, ...stripUndefined(strings) }`）⇒ 自定义档漏键露的是**中文**而不是英文，也没有「缺哪几键」的运行时读数。
- `LocaleProvider({ locale = DEFAULT_LOCALE, … })` 吃的是**整枚 `SoLocale` 对象**，不是 BCP 47 键名 ⇒ 没有档位注册表、没有区域回落（`zh-TW` 不会自动接 `zh-CN`，要么整表自备要么显式落别的档）。
- 包内有两枚数组键带位置契约（`weekdays` 周一起、`months` 按 `getMonth()` 索引），补表时必须复刻——这是文档里写明的，但没有任何校验工具随包发布。

**本仓兜底与代价**：本仓在第三轮加了档位桥 `apps/desktop/src/renderer/src/runtime/services/soforge-locale.ts`，把 app 六档（`zh-CN` `zh-TW` `en-US` `ja-JP` `ko-KR` `de-DE`）映射到包内置两档，其中**四档显式落中文档**（注释原文：*"未补表：显式落中文档，不是 default 兜的"*），并在 `main.tsx` 挂 `LocaleProvider`；配 `apps/desktop/tests/renderer/soforge-locale-dom.test.tsx`（6 条，含闭集键集锁与切档跟随锁）。代价：本仓有 4 个界面档位的包自绘文字（关闭件无障碍名、空态、清空钮、日期选择器的月名/周名）是**读屏可见、像素不可见**的中文；补齐它需要自写 4×63 键表。**这条桥也顺带推翻了本仓 1104 文档里「现读 0 处挂载 `LocaleProvider`」的旧读数**（见 §7）。
  本仓另有逐点注入作为并行手段在册：`placeholder={t(` 39 处、`confirmText=` 3 处、`cancelText=` 3 处（口径：去注释字面命中，`tmp/sfd-scan-b.out`）。

**建议上游 API 形制**（按性价比排序）：

1. `missingLocaleKeys(input: Partial<SoLocaleStrings>): (keyof SoLocaleStrings)[]` ＋ `assertLocaleComplete(input)`：让宿主能在 CI 里断言「本档不缺键」；
2. `defineLocale(input, { base }: { base?: SoLocaleStrings })`：允许以 `enUS` 或其他档为基座，而不是写死 `zhCN`；
3. 内置档补到本组织实际语向（至少 `zh-TW`、`ja-JP`），并提供 `locales` 注册表 + 区域回落（`zh-TW` → `zh-CN` → `zhCN` 表）；
4. 把包自己的档位对齐判据变成对外可跑的判据——CHANGELOG（批次三 G1-8）与 `locale.d.ts` 注释都点名了这条内部检查（两处拼写不一：`src/locale-parity.test.tsx` / `src/locale-parity.test.ts`，且该源文件不在发布件内，见 U-17），其内容是「`enUS` 与 `zhCN` 键集与 `{placeholder}` 花括号逐字对齐、`weekdays` 保持周一首、`enUS` 内不含任何 CJK 字形」；以 `missingKeys()` 同形制对外发布，宿主可对自己补的表跑同一条判据。

**为何是框架债而非本仓定制**：包把「组件自绘文案」收进自己的 locale 表（这是对的设计），就同时承担了「档位可得性」与「缺档可发现性」。现在两头都只覆盖 zh/en，而缺档形态是静默回落——本仓六语只是第一个把账算出来的宿主。

**破坏现有 API**：否（1、2 为加项；3 为新增内置表；4 若走 `soforge-design/tools` 子路径导出，不影响现有入口）。

---

### U-11 reduce-motion 收敛段没有官方出口：唯一的反制手段是重排宿主全部层序

**缺口**：包的动效关停写死为 `@media (prefers-reduced-motion: reduce)` 里的分层 `!important`，宿主既无法「在产品设置里单独关/开动画」，也无法在 OS 收敛态下恢复某枚必需的 spinner。

**证据**：

- 包 CSS 原文：`@media (prefers-reduced-motion: reduce)` 块内一条共享选择器规则，**21 枚选择器** × **2 个属性**（`animation: none !important; transition: none !important;`）。口径：该块内 `\.so-[a-z0-9_:.\[\]-]+` 去重 = 21（等价算法：以逗号结尾的行 20 ＋ 末行无逗号）；块内 `!important` 命中 2、`animation:` 与 `transition:` 声明各 1。
- 全表 `!important` 只剩这 2 个属性声明（口径：`grep -n "!important" <pack>/dist/styles.css` 命中 4 行，其中 2 行是注释文字，去注释后声明 2 处）。
- README 自己把它写成契约：*"The reduced-motion collapse keeps, and has exactly one exit."* 该「唯一出口」是 `@layer lvfirst, so-tokens, so-base, so-components;` ＋ 在自己的层里写 `!important`；README 另处也记了这条出口的副作用——*层的排名在级联图第一次见到该层名时定死*，所以宿主为了反制这一段而预声明层序，会连带重排自己**所有**已用层名（README 给了 Tailwind preflight 因此压过组件样式的具体读数）。
- 本仓侧现读：`theme.css` 的「无动画模式」段 `.no-animations *, …{ animation-duration: 0.01ms !important; … }` 在 `apps/desktop/src/renderer/src` 的 ts/tsx 里 **0 处生产者**（即：目前只是 CSS 侧预留，实际靠 OS 通道），所以这条对本仓**尚未构成线上代价**——列它是因为它是结构性缺口，而非本批事故。

**建议上游 API 形制**：把「关动画」变成官方能力而不是 `!important` 对抗：`motion?: 'auto' | 'off' | 'full'`（`ThemeProvider` 级，落 `html[data-so-motion]` 与一组 `--so-motion-*` 令牌），或 `--so-motion-scale: 0` 之类可作用域设置的令牌，配合把 reduce 段的 `!important` 降级为普通声明（宿主在层外可覆写）。

**为何是框架债而非本仓定制**：动效敏感是可访问性需求，宿主需要在 OS 通道之外提供产品内开关（本仓已预留 `.no-animations`）。今天的唯一反制手段要求宿主理解 CSS 层排序规则并承担全局副作用——这是框架把自己的实现细节转嫁成了宿主的认知成本。

**破坏现有 API**：加项（`motion` prop / 新令牌）不破坏。把 `!important` 降级是行为变更，需 announced；建议顺序：先加 prop（0.4），再在 1.0 收敛 `!important`。

---

## 4. 能力缺口（U-12 ～ U-18）

### U-12 主题没有继承链：`createTheme` 只能 extends 三枚预设

**缺口**：无法基于自有皮肤派生第二套自有皮肤；所有差异必须压进一张 `tokens` 表。

**证据**：`theme-config.d.ts` 里 `SoThemeInput.extends?: SoTheme`，其自带注释把语义写成继承（原文 *"Preset whose surfaces, radii, typography and decorations the theme inherits."*），而 `SoTheme` 是 `'ironcore' | 'nexus' | 'daylight'` 三元联合（`theme.d.ts`；`PRESET_THEMES: readonly ["ironcore", "nexus", "daylight"]`）；守卫原文 `throw new Error(\`createTheme: extends "${String(input.extends)}" must be one of ${PRESET_THEMES.join(", ")}\`)`。**解析没有链**：`resolveThemeVars(input, mode)` 的函数体里，`typeof input === "string"` 直接转 `getPresetVars(input, mode)`（非预设名抛 `getPresetVars: "${String(theme)}" is not a bundled preset (…)`），否则逐字段从 `input.colors` 造 `vars`、末尾 `return { ...vars, ...input.tokens }`——既不并入父档的 `vars`，也不读 `input.extends`。父档效果完全由 `theme.js` 那一跳 `styleTheme = (definition == null ? void 0 : definition.extends) ?? currentTheme` 写进 `data-theme-style` 实现（见 U-04），**因此只能跳一次**：`A extends 'nexus'` 时挂点是真实选择器 `html[data-theme-style="nexus"]`；`B extends A` 时挂点被写成 `"A"`——一个不在任何 CSS 里的名字，第二跳既拿不到 A 的钉表、也拿不到 nexus 的预设块。

**本仓兜底与代价**：本仓三枚皮肤各自从 `createTheme` 起步，差异全部写进 `SF_TOKEN_PINS`——第四轮现读 **20 处声明 / 13 枚唯一令牌名**，**1104 收口轮（第五轮）现读 19 处 / 12 枚**（ironcore 5 / nexus 5 / daylight 9；nexus 档摘掉了 U-13 记的那枚 `--so-focus-ring` 死钉，该改动随 1104 第五轮提交入库）（口径：`theme-definitions.ts` 里 `'--so-…':` 字面命中；算式 `(td.match(/'--so-[a-z0-9-]+':/g) || []).length` ＋ 去重集合大小）。代价：同一处观感修正要在多枚皮肤各写一遍（例：`--so-shadow-button-hover` 在三枚皮肤里各写一次），而令牌轴一旦在上游改名，本仓要逐枚改。

**建议上游 API 形制**：`SoThemeInput.extends?: SoTheme | string`，解析时按 `themes` 注册表逐跳合并（限定链深，例如 ≤3，并检出环），`getPresetVars` 同步支持「注册名的完整解析表」（现在它对非预设名直接抛：`getPresetVars: "%s" is not a bundled preset …`）。

**为何是框架债而非本仓定制**：主题系统是包的核心对外面之一（三枚预设 + `createTheme` + `PRESET_TOKENS` 导出），「派生自有皮肤」是它的自然用法；把继承链缺掉，等于要求每个多皮肤项目自带一张钉表。本仓 13 枚钉就是那张表的可复算体积。

**破坏现有 API**：否（放宽类型 ＋ 新增解析；现有单层定义结果不变）。

---

### U-13 令牌面三类不自洽：声明无消费者、消费无声明、遗留令牌仍在公共类型面上

**缺口**：宿主无法从「有声明」推出「有效果」，也无法从「有效果」找到「可设的令牌名」。

**证据**（口径：`dist/tokens.css` 的 `(--so-…)\s*:` 唯一集 vs `dist/styles.css` 的 `var((--so-…))` 唯一集）：

- 声明 52 枚，消费 58 枚；**声明而从未被消费 3 枚**：`--so-color-secondary`、`--so-color-on-secondary`、`--so-focus-ring`。
- 这 3 枚都是公共 API 面：`SoThemeColors` 里有 `secondary` / `onSecondary`（可选 `string`），且 `theme-config.js` 会为它们写行内值（原文 `vars["--so-color-secondary"] = toCssColor(secondary);`）；README 承认（原文）：*"colors.secondary writes `--so-color-secondary` and `--so-color-on-secondary` the same way, but no shipped component reads them yet — they exist for application-side custom surfaces, so changing `secondary` alone will not move the preset look."* `--so-focus-ring` 同样被 README 写明已无消费者（*"no library focus rule reads it any more"*），但它仍在 `tokens.css` 里声明 **4 处**、在 `preset-tokens.js` 里出现 **6 处**（口径：字面命中次数）。⇒ 三枚的共同点是「类型面 + 解析面 + 文档面都承认，样式面不消费」，差别只在 README 有没有把话说明白：`secondary` 族说明了用途（供宿主自建面用），`--so-focus-ring` 只说了没人用、没说自己该不该继续被设。
- **消费而未声明 9 枚**：`--so-avatar-size`、`--so-badge-offset-x`、`--so-badge-offset-y`、`--so-description-span`、`--so-descriptions-columns`、`--so-overlay-step`、`--so-skeleton-size`、`--so-table-max-height`、`--so-table-min-width`。其中除 `--so-overlay-step`（由 `overlayStyle` 行内写入）外都是「宿主可直接设的活旋钮」，带行内回落（例：`grid-template-columns: repeat(var(--so-descriptions-columns, 3), minmax(0, 1fr))`）。除 `--so-overlay-step` 外，其余 **8 枚在 README 里 0 次出现**（口径：`grep -oE -- "--so-[a-z0-9-]+" tmp/sfd/README.md | sort -u` → 20 枚名字，含 `--so-overlay-step`，不含那 8 枚）。
- 本仓已因此踩坑：`theme-definitions.ts` 的 nexus 档钉了 `'--so-focus-ring'`（第四轮是 1 处声明，计入 U-12 当时的 20 处之中；**收口轮已摘**——nexus 档该枚声明 0 处，枚数见 U-12），而本仓六张表内 `var(--so-focus-ring` 命中 **0 处**——这是一枚**纯死配置**。**收口轮（第五轮）复算并追记**：包侧的「声明无消费者」面不变（本棒现读 `var(--so-focus-ring)` 在整个 dist **0 处**、camelCase `focusRing` **0 处**），所以 U-13 这条包债继续成立；变的是本仓——用户已裁定**删钉**，该枚声明行已从 nexus 档移除，`SF_TOKEN_PINS` 现为 19 条 / 12 枚，名单锁在 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的 `EXPECTED_PIN_NAMES`（摘错一枚即红），该改动已随 1104 第五轮提交入库。另登记一条复算精度：本行「定义侧」计数在 `dist/tokens.css` 用「令牌名跟 `:` 或 `=`」得 4 处，在 `dist/preset-tokens.js` 只能用**全字面**得 6 处（那里键名带引号，跟 `:` 的形制命中 0）——两数不可共用同一谓词复算。

**建议上游 API 形制**：把令牌面变成可自检的契约：

1. 发布前跑一条判据：`tokens.css` 声明集 ∩ 样式表消费集的补集 = 0（或把无消费者的名字从 `tokens.css` / `SoThemeColors` 撤下，进 deprecations 表）；
2. 随包发布 `PRESET_TOKENS` 之外的「旋钮清单」文档节（上述 9 枚里除 `--so-overlay-step` 由 JS 行内写入外，其余 **8 枚是宿主可自设的旋钮**，逐枚给默认值与落点），或给 `SoAvatarProps.size` 之类已有 prop 的确切对应关系；
3. 让 `createTheme` 在 dev 下对「写入了包内无消费者的 `--so-*` 键」发一次 `console.warn`——这一条能同时挡住 U-13 与 U-12 的钉表漂移。

**为何是框架债而非本仓定制**：令牌是包对外的公共配置面。一个被类型面承认、被 `createTheme` 认真解析、被 README 提及、却不被任何规则消费的输入，是契约缺陷；本仓那枚死钉是可复算的损失读数。

**破坏现有 API**：撤名是 breaking（须 announced ＋ codemod）；判据与 dev-warn 是加项。

---

### U-14 `SoTable` 的 `onRowClick` 有键盘语义却没有视觉钩子

**缺口**：可行点的行看起来不可行点，宿主只能自己按包档名加 cursor。

**证据**：`SoTable.d.ts` 有 `onRowClick?: (row: T, index: number) => void`；`SoTable.js` 在行节点上写 `tabIndex: onRowClick ? 0 : void 0`、`onClick`、以及 Enter/Space 的 `onKeyDown`；样式侧 `.so-table__row:focus-visible { outline: 2px solid var(--so-color-focus); outline-offset: -2px }` 在场，但 `dist/styles.css` 里 `.so-table__row` 系只有 `--selected` 一枚修饰类（算式：`new Set(css.match(/\.so-table__row[a-z_-]*/g))` → `.so-table__row`、`.so-table__row--selected`）；行上没有任何 `cursor` 声明——表内含 `cursor: pointer` 的规则块只有 `.so-table__sort` 与 `.so-table__expand` 两枚控件（口径：正则取含 `cursor: pointer` 的 `.so-table*` 块 = 2），样式表内也没有任何名字含 `click` 的 `--so-*` 令牌（命中 0）。

**本仓兜底与代价**：本仓**没有**生效中的兜底，只留下一条**死规则**：`ui-kit.css` 里的 `.so-table.is-clickable tbody tr { … }`（该形制自旧包时代在场，改名批把它刷成了「看起来像包能力」的形状，但它既无包侧生产者、app 侧也不发这个类）。
  **顺带更正**：1104 的 `E-08` 把这行写成「表格无行点击语义」，按本轮定义体直读该结论**不成立**——包有 `onRowClick` 且带完整键盘支持；真实缺口只有「没有可行点的视觉钩子」。本清单按实测口径写。

**建议上游 API 形制**：`onRowClick` 在场时自动发出修饰类（`so-table__row--clickable`）并内置 `cursor: pointer` 与 hover 反馈；或导出 `clickableRows?: boolean` 让调用方显式选择；同时在文档里把「行点击 = `onRowClick`，不要用类名复刻」写死。

**为何是框架债而非本仓定制**：prop 已经承载了键盘与焦点语义，视觉 affordance 是同一条语义的另一半；缺它使宿主必须绑定包档名（`tbody tr`），恰是包想通过 parts 通道消灭的那类耦合。

**破坏现有 API**：否（修饰类是新增；内置 cursor 属观感变更，建议随一次 minor 版本并在 CHANGELOG 记一句）。

---

### U-15 `SoSwitch.label` 是唯一被写成 `string` 的 label 槽

**缺口**：开关的标签不能带任何结构（图标、`<abbr>`、本地化里的内嵌元素），且没有尺寸轴。

**证据**：`SoSwitch.d.ts` 里 `label: string;`（必填）。对照全量枚举（`dist/components/*.d.ts` 中名为 `label` 的字段共 **17 处**，除 `SoSwitch` 外**全部**是 `ReactNode`：`SoCheckbox`、`SoCheckboxGroup`、`SoCollapse`、`SoDescriptions`、`SoDropdown`(两处)、`SoField`、`SoMenu`、`SoMobileNav`、`SoProgress`、`SoRadio`(两处)、`SoSegmented`、`SoSelect`、`SoSpin`、`SoTimeline`）。另 `SoSwitchProps` 没有 `size`（定义体全文可读：`checked` `defaultChecked` `onCheckedChange` `onChange` `disabled` `label` `onClick` 七个自有字段），而包里 `export type So*Size` 声明共 **14 枚**（口径：`dist/**/*.d.ts` 内 `export type So[A-Za-z]*Size` 命中，唯一集 14：`SoAvatarSize` `SoBadgeSize` `SoButtonSize` `SoDatePickerSize` `SoDescriptionsSize` `SoDrawerSize` `SoEmptySize` `SoInputSize` `SoModalSize` `SoSegmentedSize` `SoSelectSize` `SoTableSize` `SoTagSize` `SoTextareaSize`），带 `size?:` 属性的定义文件 **16 枚**。

**本仓兜底与代价**：本仓 16 处 `<SoSwitch` 调用点全部靠拼字符串满足标签需求，其中 `apps/desktop/src/renderer/src/components/settings/SettingsAgentsPanel.tsx` 写成模板串把「名称 + 状态词」压进同一枚 label：`` label={`${agent.name} ${enabled ? t('settings.agents.enabled') : t('settings.agents.disabled')}`} ``（即：状态色点 / 分词样式这类结构表达无处放）。另有 1 处用 `className="model-enabled-switch"`（`SettingsModelPanel.tsx`）＋ `desktop.css` 里 `.settings-row .model-enabled-switch { … }` 一条自有钩子规则调尺寸——在没有 part map 与没有 `size` 的情况下，`className` 是本仓唯一杠杆。

**建议上游 API 形制**：`label?: ReactNode`（与其余 16 处对齐，`aria-label` 仍由可见文本自动派生或显式覆盖）；补 `size?: SoSwitchSize` 走 `--so-control-height` 已有令牌族。若担心无障碍名派生，README 里已经承认 `SoBadgeSize` 等轴可以停在有限值集上。

**为何是框架债而非本仓定制**：这不是「本仓想放图标」，而是同一概念在 17 个槽里 16:1 的形制不一致，且是包自己在 README「Naming the library chooses」里承诺要收窄的那类词汇漂移的反面例子。

**破坏现有 API**：否（`string` → `ReactNode` 对调用方是放宽；必填改可选会改变 TS 契约，建议同批加 `aria-label` 必填校验而非直接放开）。

---

### U-16 图标可运行时替换，但默认实现是硬依赖，构建期摘不掉

**缺口**：`setIconRegistry` / `SoIconProvider` 给了替换面，`lucide-react` 却仍是 `dependencies`，全量替换后仍进产物。

**证据**：`package.json` 现读 `dependencies: { "@floating-ui/react": "^0.27.8", "lucide-react": "^0.468.0" }`，`peerDependencies` 只有 react/react-dom；`icon-registry.d.ts` 的 `DEFAULT_ICONS` 把 **23 枚**键逐一写成 lucide 的具体类型（原文形制：`arrowDown: import("react").ForwardRefExoticComponent<Omit<import("lucide-react").LucideProps, "ref"> & import("react").RefAttributes<SVGSVGElement>>;`）——第三方类型出现在公开定义体上。同一文件已经定义了 `export type SoIconComponent = ComponentType<SoIconProps>;`，但 `DEFAULT_ICONS` 没有用它。这与包自己在 `dist/placement.d.ts` 段首注释里记下的修正是同一类问题：该注释写明改前 `SoTooltipPlacement` 直接别名到 `@floating-ui/react` 的 `Placement`、使第三方类型出现在 props 位置上，G1-6 已把它收敛成自建 `SoPlacement` 联合（*"公开类型不再引用第三方包"*）。图标位照同一手法即可。另 `icon-registry.d.ts` 原文承认默认实现的绑定：*"lucide 仍是默认实现：这张表没被替换时，渲染结果与 G1-13 之前一字不差。"*安装面：`node_modules/lucide-react` 递归求和 **28,578,348 字节（27.3 MiB）/ 3,521 个文件**（口径：Node `readdirSync` 递归 ＋ `statSync().size` 求和；含全部图标集与类型定义，是安装体积而非产物体积）。

**本仓兜底与代价**：本仓没有替换图标实现——现读 `apps/desktop/src/renderer/src` 内 `from 'lucide-react'` 直接 import **0 处**，而构建产物 `apps/desktop/out/renderer/assets` 的 JS 里 lucide 相关标记 **25 处**（口径：产物字面命中 `createLucideIcon|"lucide|data-lucide|Lucide`；该产物时间戳 2026-12-14T23:05Z，属上一轮构建，只用作「包带进来了」的方向性证据，不用于字节结论）。即：本仓界面语言里根本不需要 lucide，但它的图标位默认表把这依赖固定进了图里。

**建议上游 API 形制**：把默认实现从主入口拆出去——`dependencies` 去掉 `lucide-react`，改 `peerDependenciesMeta: { "lucide-react": { optional: true } }` ＋ 单独子路径 `soforge-design/icons/lucide` 供需要默认表的项目显式引入；同时把 `DEFAULT_ICONS` 的公开类型收成 `SoIconComponent`（消掉 lucide 类型外泄）。本仓这类「自带图标系统」的项目即可零 lucide。

**为何是框架债而非本仓定制**：这是包的依赖形态问题，与视觉选择无关；任何自带图标体系（或严格控依赖树／许可证面）的宿主都会遇到同一颗传递依赖与同一处类型外泄。

**破坏现有 API**：否（子路径新增，默认导出可仍 re-export lucide 版本，配 README 一行「不要默认图标请显式引入 `soforge-design/icons/lucide`」）。迁移路径：0.4 新增子路径并标 optional，1.0 把 lucide 移出 `dependencies`。

---

### U-17 迁移工具（codemod / deprecations 表）没随发布件出货，README 的命令对 npm 消费者不可执行

**缺口**：0.4 要做的改名已经「备好迁移通道」，但通道里的工具在 `files` 白名单之外。

**证据**：`package.json` 现读 `files: ["dist", "CHANGELOG.md"]`；已安装目录 `node_modules/soforge-design/` 实际只有 `CHANGELOG.md`、`LICENSE`、`README.md`、`dist`、`package.json` 五项（**无 `scripts/`**）。而 README「Deprecations and codemods」给的是可执行命令：`node scripts/codemod.mjs --only=G1-3-tag-on-visible-change --write src`；CHANGELOG 0.3.0 段逐字原文：``The renames 0.4.0 will perform are shipped here as *data* (`scripts/deprecations.mjs`) plus a *tool* (`scripts/codemod.mjs`) — a breaking rename gets its migration channel before it gets its diff.`` —— shipped 的是仓库内路径，npm 装完即不存在。`dist` 内也没有任何替代入口（`grep -rln "deprecat" tmp/sfd/dist` 只命中 `components/SoTag.d.ts` 的 `@deprecated` 注释）。

**本仓兜底与代价**：本仓这一批是手工改名（旧包在 git 历史里，可用 `git show 8ce3198:ui/react-ui/src/...` 复原对照），并在 1104 实施方案 §2 留了一张 66 枚 A 组类名白名单逐枚替换 —— 因为 `ui-`→`so-` 全局替换会连本带 87 枚自有类一起改掉（本仓实测该反例，记在 FE-12）。也就是说：本仓为「上游已经算好但发不出来的那张表」重做了一遍等价工作。

**建议上游 API 形制**：把 codemod 变成可分发面 —— `bin: { "soforge-codemod": "./dist/codemod/cli.js" }`，或 `exports` 增 `"./codemod"` 子路径并把 `scripts/deprecations.mjs` 的数据并入 `dist/deprecations.json`；README 的命令随之改成 `npx soforge-codemod --only=… --write src`。

**为何是框架债而非本仓定制**：包自己规定了「一次破坏性改名必须先发数据＋工具，再发 diff」这条流程，工具发不出去 = 流程对外失效。宿主手工复刻的白名单只会造成分叉。

**破坏现有 API**：否（新增 `bin` / `exports` 子路径，`files` 白名单相应加一项）。

---

### U-18 层叠策略是承重契约，但只有叙述、没有机制面

**缺口**：宿主覆写能否生效，取决于包继续分层这件事；而这条契约没有任何代码面／构建面保障，且踩坑形态之一是「整张表静默丢弃」。

**证据**：`dist/styles.css` 与 `dist/tokens.css` 各自首行附近都带顺序声明 `@layer so-tokens, so-base, so-components;`（README 原文称该语句是 load-bearing：*"a layer's rank is fixed the first time the cascade graph meets its name"*）；本仓六张表全部不分层（`@layer` 声明 0 处；口径：去注释后按 `@layer` 块语句命中）。本仓全部 241 处覆写（U-05）**之所以能稳定生效**，靠的就是「未分层声明压过分层声明」这一条。README 还记了一个更狠的坑：*"Do not put a `@layer { … }` block above the `@import` of our stylesheet. This one loses the whole sheet, not one property."* —— 两个引擎都不报错。

**本仓兜底与代价**：本仓把「项目样式表一律不分层」写成本仓规范（1104 前端对接文档 FE-09），并在对接文档里逐条写明覆写之所以生效的成因。代价是把一个**版本相关的实现选择**固化成了本仓屋规：上游若某版为兼容性出「不分层」变体、或改变层名集合，本仓 241 处的相对优先级同时改变，而本仓测试面（jsdom）看不见这件事。

**建议上游 API 形制**：把契约做到机制面上：

1. 把层名集合对外导出（如 `soforge-design/layers` 暴露 `SO_LAYERS = ['so-tokens','so-base','so-components'] as const`），宿主可据此生成自己的顺序语句；
2. 提供一份可直接 `@import` 的 prelude（例如 `soforge-design/host-layers.css`，内含把宿主常用层名排在 `so-components` 之后的语句），避免每个宿主手写；
3. 在发布自检（包内已有 `scripts/check-package.mjs` / `check-tree-shaking.mjs`）里加一条结构断言：层语句在 `@import` 之前、每个 `@layer` 块配对、层名集合与导出常量一致——并把该断言结论写进 CHANGELOG 模板。

**为何是框架债而非本仓定制**：分层是包在 0.3.0 做出的**对外承诺**（CHANGELOG 里以 Breaking changes 段呈现），承诺只写在叙述里、没有可断言的机制面，等于把回归风险转给每一个宿主项目；且本仓的处境（用不分层作为地基）是 README 推荐的合法用法，不是变通。

**破坏现有 API**：否（导出常量、prelude 文件、自检断言都是加项）。

---

## 5. 分组计数与建议顺序

| 组 | 条数 | 编号 |
| --- | --- | --- |
| 阻塞级 | 4 | U-01 ～ U-04 |
| 观感级 | 4 | U-05 ～ U-08 |
| 无障碍级 | 3 | U-09 ～ U-11 |
| 能力缺口 | 7 | U-12 ～ U-18 |
| **合计** | **18** | — |

**上游必须先动的三件（我的取舍：先修「静默」与「无出口」，再修覆盖面）**：

1. **U-02（浮层退场窗口穿点 ＋ 抽屉族无 part map）** —— 唯一一条同时具备「用户可感错误行为」与「宿主无路可走」的项；修完本仓可整文件删 `soforge-patch.css`，是全清单里回收收益最明确的一条。
2. **U-04（主题名静默回落）** —— 影响面是令牌回落 **＋** 本仓 157 处挂点失配的双重静默，且修复成本最低（包内已有同款校验可复用），任何多皮肤项目都会撞。
3. **U-10（文案档位缺档且无探针）** —— 本仓六语里四档在包侧根本没有表，当前只能显式落中文；只要上游给出 `missingKeys()` 探针这一条，宿主就能把「静默中文」变成 CI 里的红。

---

## 6. 与 1104 `E` 系列的映射（便于回查）

| 上游编号 | 对应 1104 | 本清单相对 `E` 的增量 |
| --- | --- | --- |
| U-01 | `E-03` | 补 README 与类型面**直接矛盾**的原文对照（`E-03` 只记差异、未记文档承诺） |
| U-02 | `E-01` + `E-10` + `I-18` + `I-31` | 把「遮罩命中 vs 面板命中」写成行为缺陷本体，而不只是「缺 part map」 |
| U-03 | （新） | 本轮直读 `SoModal.js` / `SoDrawer.js` 的 `requestClose` 才发现 |
| U-04 | `E-05` | 补「未注册名写进 `data-theme-style` ⇒ 宿主挂点同批失配」这一半 |
| U-05 | `E-01` | 枚数换成可复算并集：39 枚组件 / 5 枚有 parts / 50 键 / 本仓 241 处覆写、69 枚唯一且 100% 存在于包内 |
| U-06 | `E-02` | 补「本仓已用掉的两个官方令牌杠杆」作为反证 |
| U-07 | `E-03` 延伸 | 新增：`offset(6)/shift({padding:8})` 六处硬编码 ＋ portal 使作用域令牌失效 |
| U-08 | `E-07` | 枚数换成 JS 侧 4/2/2 与 CSS 侧 0 的双向读数 |
| U-09 | `E-09` | 新增两条：`stopPropagation()` 早于 `closeOnEsc` 闸门；包从不写 `inert` |
| U-10 | `E-04` | 换成第三轮现态（本仓已挂 `LocaleProvider` ＋ 四档显式落中文） |
| U-11 | `E-06` | 补 README 自认的「exactly one exit」与其全局副作用 |
| U-12 | `Q-02` / `I-03` 衍生 | 新增（`E` 系列未记继承链缺失） |
| U-13 | `E-05` 同族的令牌面 | 新增：3 枚死令牌 / 9 枚未声明旋钮 / 本仓 nexus 一枚死钉（**收口轮已摘钉并入库**） |
| U-14 | `E-08` | **定性更正**：包确有 `onRowClick` 与键盘语义，缺口收窄为「无视觉钩子」 |
| U-15 | （新） | 本轮对 `label` 槽 17:1 枚数普查得出 |
| U-16 | `E-02` 之外的依赖面 | 新增（默认图标实现的依赖形态） |
| U-17 | （新） | `files` 白名单与 README 命令不相交 |
| U-18 | 方案评估 §2.1 | 换成「契约需机制面」的上游请求，不再只是本仓屋规 |

---

## 7. 本仓侧的三处更正（前两条 1104 第四轮 · 文档面同步轮落地，第三条第五轮收口轮落地）

1. **`E-08` 定性错误——已改写并点名更正**：1104 实施方案曾把「表格无行点击语义」列为包缺陷，按定义体直读**不成立**（`SoTable.d.ts` 的 `onRowClick`、`SoTable.js` 的 `tabIndex: onRowClick ? 0 : void 0` 与 Enter／空格分支、`dist/styles.css` 的 `.so-table__row:focus-visible` 三处逐条在场）。落点：1104 实施方案 §4 的 `E-08` 行改判为「有语义、无钩子」，方案评估 §4.3 同步点名该改判；`E` 系列条目数不变（仍十条，需求清单的条数行无需改写）。真实缺口收窄为本清单 U-14。
2. **`FE-23` / `E-04` 落点已过期——已按现读改写**：1104 前端对接文档与方案评估曾写「现读 0 处挂载 `LocaleProvider`」；现读 `apps/desktop/src/renderer/src/main.tsx` 的 `DesktopRoot` 已挂 `LocaleProvider`（套在 `ThemeProvider` 内层，全仓 1 处），档位由新增桥 `apps/desktop/src/renderer/src/runtime/services/soforge-locale.ts` 的 `useSoforgeLocale()` 供（`Record<DesktopLocale, SoLocale>` 六档闭集、无 `default` 分支，`zh-TW`／`ja-JP`／`ko-KR`／`de-DE` 四档显式落中文），用例在 `apps/desktop/tests/renderer/soforge-locale-dom.test.tsx`。该批改动已随提交 `a4ab55b` 入库（本清单初稿记为「未提交工作树改动」，此处按提交后的现态更正，不追溯抹除当时的读数）。统一口径：挂 provider 之前六档的包自绘文字全中文；挂上之后只有 `en-US` 转英文，另四档仍中文。
3. **「当时已造成假红」这句动机不成立——第五轮收口轮点名更正**：提交 `bc501d9` 的说明逐字写着「旧包类名谓词原先跑在含注释的补丁原文上，表头注释合法提到旧包路径即造成假红」，据此把谓词改成对剔注后的正文取形制。收口轮复算两点：① 该补丁表 `apps/desktop/src/renderer/src/styles/soforge-patch.css` 在 `a4ab55b`／`bc501d9`／HEAD（即 `3dfc76c`）／工作树**四处逐字节相同**（3,624 字节 / 51 个换行 / md5 `7ed1c043017aa3acb50b3582b9b3f607`），文件自那枚提交起没动过；② **旧谓词对这张干净表命中 null**（用户实测）——即从未红过。表内唯一一处旧包路径字面在该文件 21–26 行那条规则的注释里（24 行的 `ui/react-ui`），而真正的表头注释（1–19 行）里旧形制字面 **0 处**，所以连「表头注释」这个位置也不准。⇒ 定性应是**脆弱性**（谓词一旦放宽就会误报）而非**已发生的假红**；改写方向不变（窄化谓词 + 名单锁式断言）。提交说明按仓规不改历史，更正登记在此处与 1104 方案评估 §6.2c 第 1 行，并在下一枚提交说明里点名。

---

## 8. 自我审查：从本清单**剔除**的项（属本仓选择，不是框架债）

按「第二个消费方会不会撞到同一面」判定，以下五条本有资格入表，但复核后认定是本仓自己的取舍，已剔除并在此点名：

| 候选 | 剔除理由 |
| --- | --- |
| 观感差异令牌未钉回（`Q-07`；第四轮记作「23 枚」，该减法收口轮复算不成立——见 1104 方案评估 §6.2c 第 3 行） | 差异基准是**本仓旧包的签样观感**，包无义务复刻；本仓已用官方 `createTheme({tokens})` 通道钉 13 枚（第四轮读数，收口轮 12 枚），属正确使用而非缺陷 |
| `--so-control-height` 需要逐皮肤覆盖 | 这正是包推荐的令牌杠杆（本仓 **7 处**声明即走该通道——**收口轮补口径**：这是前缀口径，`--so-control-height` 精确名 5 处（`desktop.css:1322`／`3832`、`ui-kit.css:288`／`303`／`308`）＋ `--so-control-height-small` 2 处（`desktop.css:1323`／`3833`）；只算精确名则为 5 处，`ui-kit.css:293` 的 `var()` 读取不算声明），不是缺口 |
| 包自绘文字不写 `lang` | README 明确「`lang` is left to the host application」，本仓 `runtime/services/i18n.ts` 自行落 `document.documentElement.lang`，契约成立 |
| 浮层焦点管理（autofocus / Tab 陷阱 / 焦点归还） | 包已实现（`focusPanel`、`getFocusableElements`、归还 `trigger.focus()`），本仓无补；真正的问题只在挂点层级（并入 U-09） |
| 表单需要外接 react-hook-form | 包以 `useSoField` 显式声明该取舍（`use-so-field.d.ts` 整段是理由），是设计选择而非缺能力 |

**证据档位声明**：本清单全部为静态定义体＋产物字面读数；凡涉及真浏览器层叠/命中（U-02、U-09、U-18）的**行为结论**仍以本仓真机取证为最终判据，其中 U-09 的第二条（宿主 `document` 级兜底在焦点位于面板内时收不到 Esc）机制推断基于 react-dom 对 portal 容器登记委托监听这一实现事实，尚未在真机上取第二次读数——按本仓纪律登记为**未执行**，不作为绿判据使用。
