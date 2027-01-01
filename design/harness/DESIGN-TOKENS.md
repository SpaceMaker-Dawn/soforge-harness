# SoForge Harness 桌面端 · 视觉方向与令牌规范（Phase 1 交付）

> 读者：体验设计（Phase 2）、前端落地（Phase 3）、以及后续改 `apps/desktop/src/renderer/src/styles/*` 的开发者。
> 配套实现文件：`design/harness/assets/tokens.css`（可直接被设计稿引用；也是桌面端改 `theme.css` 时的取值清单）。
> 取证来源：`tmp/shots/current-01.png`、`styles/theme.css`、`styles/workspace.css`、`styles/desktop.css`、`node_modules/soforge-design/dist/{tokens,index}.css(.d.ts)`、`components/workspace/*`。

---

## 0. 一句话方向

**延续铁核的灵魂，去掉铁核的噪点。**
保留「暖炭黑 + 琥珀金 + 锻钢青」这一眼就能认出是同一个产品的色相，以及等宽技术眉标的工程气质；砍掉装饰层（警示条纹、扫描线、CONFIDENTIAL 水印、铆钉、角括、渐变字）、砍掉 6.5–9.5px 的微小字号、砍掉无差别发光，把省下的对比度和垂直空间全部还给**任务与输入**。

现状不是「不好看」，是**好看的东西用在了不承载信息的地方**：`current-01.png` 里最亮的三处是品牌字、渐变标题、输入框上方的琥珀色悬浮 chip——而用户真正要做的两件事（选 Agent 预设、看长任务进度）一处也没有被强调。

---

## 1. 视觉定位与气质判定

### 1.1 与现有 ironcore 的关系：延续色相，收敛装饰

| 维度 | 现状 | 本轮判决 | 理由 |
| --- | --- | --- | --- |
| 暗色暖炭基底 `#1a1a1a` 家族 | 有 | **延续**（细化为四级明度台阶） | 这是产品的识别色温，换成冷黑就不是同一个产品了 |
| 琥珀金 `#f0a030` 强调 | 有 | **延续**，但缩小涂抹面积 | 保留品牌识别；从「渐变填充 + 外发光 + 2px 粗边」退到「1px 描边 + 纯色填充 + 单层 12% 柔光」 |
| 锻钢青 `#4ecdc4` 副色 | 有 | **延续**，定位收窄为「结构化信息色」（key、参数、链接、图表） | 现状同时被当主色/副色/状态色用，语义糊了 |
| 等宽技术眉标（eyebrow） | 大量（7.5px / 0.18em） | **收敛为一种规格**：11px / 0.08em / text-tertiary，且每屏最多 1 处 | 现状把眉标当装饰铺满，字号小到不可读还占垂直空间 |
| 警示条纹 / 扫描线 / CONFIDENTIAL 水印 / 铆钉 / 角括 | 有（部分主题） | **删除**（保留在 C 端站点 `.sf-site`） | 桌面是长时高频工作界面，装饰每帧都在消耗注意力，且与内容抢 Z 轴 |
| 到处发光（hover 也发光） | 有 | **删除 hover 发光**，光晕只留给焦点环与「运行中」 | 发光是「状态最强信号」的稀缺资源，用满就失去表意能力 |
| 2px 描边（ironcore 控件/卡片） | 有 | **改为 1px**，2px 只用于选中指示条与运行中卡左缘 | 1320/1024 两档下 2px 描边把行高压死，且视觉密度显著高于内容密度 |

**判定：暗色主题是默认与主推，亮色是 daylight 可用的第二皮肤；不新增第四套配色。** 任何新需求先问「能不能用层级（明度台阶）+ 描边 + 字重」解决，不能才谈新色。

### 1.2 Since 色相不变，为什么还要改？——三条硬取证

1. **字号已经崩到不可读**：`workspace.css` 中 `font-size` 小于 10px 的有 **61 处**（7.5px × 15、8px × 33、8.5px × 5、9px × 7、7px × 1），正文档位 14px 只有 **1 处**；`desktop.css` 再叠 **95 处**（最小 6.5px）。两份样式表合计 **156 处 < 10px**。`current-01.png` 里「暂无可落座的智能体」「未配置」「本地」的小灰字就是这个原因。
2. **字族声明与实际分发不一致**：`theme.css` 的 `--font-display` 是 `'Orbitron','Rajdhani',monospace`、`--font-mono` 是 `'Share Tech Mono',...`，但 `assets/fonts/` 只分发 `HarmonyOS_Sans_SC_{Regular,Medium,Bold}.woff2` 三档——**这三个字体并不存在**，运行时静默落到系统偶然字体，字宽随机器变。设计稿不再引用未分发字体。
3. **明度台阶压平**：公共包里 `--so-color-bg-surface` 与 `--so-color-bg-elevated` 在 ironcore **同值 `#2a2a2a`**，`bg-page #1a1a1a` 与 `input #333030` 之间没有中间级——卡片、输入框、浮层只能靠 2px 描边和发光互相区分，这就是「界面到处是框」的根源。

---

## 2. 设计原则（5 条，冲突时按序）

1. **内容先于容器。** 任何装饰元素必须能回答「它承载了什么状态」。答不上来的，删（警示条纹、扫描线、水印、铆钉、角括、渐变字、常驻占位小字）。
2. **一屏一个主 CTA，一屏一个最强信号。** 光晕、紫色、粗体、强调色都是预算：焦点环 + 「运行中/待审批」状态最多两处同时发光；其余交互只准变描边深浅。
3. **层级用明度台阶讲，不用描边堆。** 四级面（bg → surface → elevated → overlay）差值 ≥ 6 个亮度点；描边一律 1px，且优先用 `border-soft` 分隔而不是画框。
4. **可读性是硬指标。** 最小字号 11px（仅 mono eyebrow / key / 时间戳），正文 14px，行高 1.6；任何文字对比度 ≥ 4.5:1；**禁止用 `opacity` 调弱文字**（改用 text-tertiary 令牌）。
5. **状态词来自闭集，视觉随状态走。** 待办 / 进行中 / 已完成 / 已跳过 / 失败；未开始 / 进行中 / 待审批 / 已完成 / 已中止。集合外的词不进界面，颜色不临时发明。

---

## 3. 色彩系统

### 3.1 语义令牌表（组件只准用 `--sf-color-*`）

| 语义令牌 | ironcore（默认 · 暗） | nexus（暗） | daylight（亮） |
| --- | --- | --- | --- |
| `--sf-color-bg` | `#171614` | `#0d0d18` | `#f2f5f9` |
| `--sf-color-surface` | `#1f1e1c` | `#141422` | `#ffffff` |
| `--sf-color-elevated` | `#262422` | `#1a1a2c` | `#fdfefe` |
| `--sf-color-overlay` | `#2d2a27` | `#20203a` | `#ffffff` |
| `--sf-color-input` | `#1b1a18` | `#141426` | `#ffffff` |
| `--sf-color-scrim` | `rgb(8 8 7 / 66%)` | `rgb(4 4 12 / 68%)` | `rgb(23 32 43 / 40%)` |
| `--sf-color-border` | `#444040` | `#2f2f60` | `#bfcbd9` |
| `--sf-color-border-soft` | `rgb(236 232 222 / 10%)` | `rgb(190 190 255 / 12%)` | `rgb(23 32 43 / 10%)` |
| `--sf-color-border-strong` | `#5a544c` | `#414178` | `#a3b2c3` |
| `--sf-color-border-accent` | `rgb(240 160 48 / 55%)` | `rgb(0 240 255 / 55%)` | `rgb(21 94 117 / 45%)` |
| `--sf-color-text` | `#ece8de` | `#e8e8ff` | `#17202b` |
| `--sf-color-text-secondary` | `#b8b0a1` | `#a9aada` | `#4d5d71` |
| `--sf-color-text-tertiary` | `#948c7e` | `#8f8fc6` | `#5f6e82` |
| `--sf-color-text-disabled` | `#6b6459` | `#66669a` | `#93a0b0` |
| `--sf-color-accent` | `#f0a030` | `#00f0ff` | `#155e75` |
| `--sf-color-accent-hover` | `#f5be6a` | `#66f7ff` | `#114e62` |
| `--sf-color-accent-press` | `#c07820` | `#00b8c5` | `#0e4153` |
| `--sf-color-accent-soft` | `rgb(240 160 48 / 12%)` | `rgb(0 240 255 / 12%)` | `rgb(21 94 117 / 10%)` |
| `--sf-color-on-accent` | `#191204` | `#05181a` | `#ffffff` |
| `--sf-color-secondary` | `#4ecdc4` | `#ff4fa3` | `#c2186a` |
| `--sf-color-success` | `#7cc47f` | `#3ddc84` | `#166534` |
| `--sf-color-warning` | `#e5a33c` | `#f5b942` | `#92400e` |
| `--sf-color-danger` | `#f2706a` | `#ff7a7a` | `#b3261e` |
| `--sf-color-hover` | `rgb(236 232 222 / 6%)` | `rgb(200 200 255 / 7%)` | `rgb(23 32 43 / 5%)` |
| `--sf-color-active` | `rgb(236 232 222 / 10%)` | `rgb(200 200 255 / 12%)` | `rgb(23 32 43 / 9%)` |
| `--sf-color-selected` | `rgb(240 160 48 / 12%)` | `rgb(0 240 255 / 12%)` | `rgb(21 94 117 / 10%)` |
| `--sf-color-focus` | `#f0a030` | `#00f0ff` | `#155e75` |
| `--sf-color-focus-ring-base` | `--sf-color-bg` | `--sf-color-bg` | `--sf-color-surface` |

状态色一律配一对 `-soft`（12–14% 底），用于「提示行 / chip / 卡左缘」的浅底，**不用状态色做大面积填充**（例外：主按钮用 `accent` 填充，`full-access` 档位确认按钮用 `danger` 填充）。

### 3.2 实测对比度（WCAG 2.1，`bg` / `surface` / `elevated` 三底）

| 令牌 | ironcore | nexus | daylight | 判定 |
| --- | --- | --- | --- | --- |
| text | 14.8 / 13.6 / 12.6 | 16.0 / 15.1 / 14.2 | 15.0 / 16.4 / 16.3 | ✅ |
| text-secondary | 8.4 / 7.7 / 7.2 | 8.7 / 8.2 / 7.7 | 6.2 / 6.7 / 6.7 | ✅ |
| text-tertiary | 5.4 / 5.0 / 4.65 | 6.4 / 6.0 / 5.6 | 4.8 / 5.2 / 5.2 | ✅（短标签 ≥11px 可用；说明句 ≥12px；禁叠 `-soft` 底，见 §3.3） |
| accent | 8.4 / 7.8 / 7.2 | 13.7 / 12.9 / 12.1 | 6.6 / 7.3 / 7.2 | ✅ |
| danger | 6.3 / 5.8 / 5.4 | 7.7 / 7.2 / 6.8 | 6.0 / 6.5 / 6.5 | ✅ |
| on-accent / accent | 8.7 | 13.2 | 7.3 | ✅ |
| border / bg | 1.8 | 1.9 | 1.5 | 仅装饰描边（交互边界靠 `border-strong` + 面台阶） |

> 对照现状：ironcore `--muted-2 #7a7264` 在 `#1a1a1a` 上只有 **3.66:1**，却大量用在 7.5–9px 的标签上。这是「小灰字看不清」的量化原因。本规范删除 muted-2 这一级，改为 `text-tertiary`（≥4.65:1）+ 最小 11px。

### 3.3 使用规则

- **禁止硬编码**：TSX / CSS / 设计稿内联样式一律不写 `#xxxxxx`、`rgb()`、`rgba()`；颜色只允许 `var(--sf-color-*)`。需要半透明底时用现成的 `-soft` / `hover` / `active` 令牌，不要在组件里现调 `rgba`。
- **一个视图里的强调色面积 ≤ 3%**：主按钮 × 1、当前选中项指示 × 1、运行中状态 × 1。
- 文字不允许 `opacity < 1`；弱化只能用 `text-secondary` / `text-tertiary`。
- **`text-tertiary` 的适用边界**（口径确认，对应 UXA-19）：
  - **可以**用于非正文短标签——分组标题（11/500）、单元 `key`（11 mono）、时间戳、徽标计数，单行 ≤16 字，字重 ≥500；
  - **说明句 / 正文一律 ≥12px，且优先 `text-secondary`**；
  - 文字只允许落在 `bg / surface / elevated / overlay` 四个面上。**禁止**把 `text-tertiary` 叠在 `accent-soft / success-soft / warning-soft / danger-soft` 上：实测 ironcore 3.82–4.08、daylight 4.41–4.46（只有 nexus 4.55–4.86 过线）；这些底上改用 `text-secondary` 或对应的 `-on-soft` 色（`danger-on-soft` 等）。
  - 依据：三主题下 `text-tertiary` 对 `bg` 为 5.4 / 6.4 / 4.8，11px 仍过 AA 正文线（4.5），限制它的是「字太小且低对比」的体感，而不是硬指标——所以允许 11px，但只允许短标签，且不允许落到语义浅底上。
- 面层级不要跳级：`bg` 上放 `surface`（侧栏），`surface` 上放 `elevated`（卡片），浮层（菜单/弹窗/气泡）才用 `overlay`。**卡片里不再套卡片**（现状长任务卡里套单元列表又套 chip，三层框）。
- 主题切换只换令牌，不换组件类名；三个主题下 `data-testid` 一致。

---

## 4. 字体与排印

### 4.1 字族

| 令牌 | 值 | 说明 |
| --- | --- | --- |
| `--sf-font-body` | `'HarmonyOS Sans SC', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif` | 复用随包分发的三档 woff2（400/500/700） |
| `--sf-font-display` | 同 body（不换字族） | **删除 Orbitron / Rajdhani 依赖**（未随包分发） |
| `--sf-font-mono` | `ui-monospace, 'SF Mono', 'Cascadia Mono', 'JetBrains Mono', Menlo, Consolas, monospace` | **删除 Share Tech Mono**（未随包分发） |

### 4.2 字号阶梯（7 级，全部走令牌；最小 11px）

| 令牌 | 字号 | 行高 | 字重 | 用途（唯一） |
| --- | --- | --- | --- | --- |
| `--sf-fs-28` | 28px | 1.3 | 700 | 空态英雄标题（每屏最多 1 处） |
| `--sf-fs-20` | 20px | 1.4 | 500 | 设置页标题、大弹窗标题 |
| `--sf-fs-16` | 16px | 1.5 | 500 | 区块标题、弹窗标题、对话里的 Agent 回合抬头 |
| `--sf-fs-14` | 14px | 1.6 | 400 | **正文默认**：消息正文、输入区文本、欢迎副文 |
| `--sf-fs-13` | 13px | 1.55 | 400/500 | 控件标签、列表项、表格单元、卡片描述 |
| `--sf-fs-12` | 12px | 1.45 | 400 | 辅助：chip 文本、时间戳、状态词、卡片注脚、按钮小号 |
| `--sf-fs-11` | 11px | 1.45 | 500 | 极小：mono eyebrow、交付单元 key、路径片段——**字号下限** |

- `--sf-font-scale`（0.9 / 1 / 1.1）对应现有「界面字号 小/中/大」，所有字号已写成 `calc(Npx * var(--sf-font-scale))`，**不写死 px 的地方一律用令牌**。
- 字重只用 400 / 500 / 700；**700 只出现在 20/28 号标题与关键数字**，不再给 13px 的会话标题打 700。
- 中文 `letter-spacing: 0`；等宽眉标 `0.08em`（现状 `0.18em` 把 7.5px 中文/英文挤成噪点）。
- 数字、进度计数、行内代码、`key` 一律 `font-variant-numeric: tabular-nums`（并建议 `font-feature-settings: 'tnum'`），避免 `12 / 20` 跳动。
- 删除规范：**禁止切换大写字（`text-transform: uppercase`）作用在中文/中英混排上**（现状 `WORKSPACE / NEW SESSION` 这类 crumb 整行 7.5px 大写，既小又占一层标题）。

---

## 5. 间距、圆角、描边、阴影、动效

### 5.1 间距阶梯（4 的倍数）
`2 / 4 / 6 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48` → `--sf-space-0-5 … --sf-space-12`。
约定：行内图标与文字 6；chip 内边距 `0 8`；卡片内边距 `14 16`（设置页卡片 `16 20`）；消息之间 24（矮窗 16）；区块之间 32。**禁止出现 3/5/7/9/11 这类散值。**

### 5.2 圆角
| 令牌 | ironcore | nexus | daylight | 用途 |
| --- | --- | --- | --- | --- |
| `--sf-radius-xs` | 3 | 3 | 4 | 极小的键帽 kbd、小 chip |
| `--sf-radius-sm` / `--sf-radius-control` | 5 | 6 | 6 | 按钮、输入框、chip、列表项 |
| `--sf-radius-md` / `--sf-radius-card` | 8 | 8 | 8 | 卡片、消息气泡、单元项 |
| `--sf-radius-lg` / `--sf-radius-panel` / `--sf-radius-dialog` | 12 | 12 | 12 | 输入区容器、侧栏外框、弹窗 |

用户消息气泡用「12 12 4 12」（右下收口）；不再出现 999px 圆角的胶囊按钮堆（现有 `自动审批` 是 20px 高胶囊，新稿统一为 28px 高 `radius-sm` chip）。

### 5.3 描边
- 统一 1px（`--sf-border-w`）。2px 只允许出现在两处：选中会话项左侧指示条（`border-left: 2px solid var(--sf-color-accent)`）、运行中任务卡左缘。
- 分隔线一律 `1px solid var(--sf-color-border-soft)`。
- **不做「描边 + 阴影 + 发光」三件套**；任一面只用其中两种，且阴影只给真正浮起的层（菜单、弹窗、toast）。

### 5.4 阴影与光晕
| 令牌 | ironcore | daylight | 用在哪 |
| --- | --- | --- | --- |
| `--sf-shadow-sm` | `0 1px 2px rgb(0 0 0/40%)` | `0 1px 2px rgb(15 23 42/6%)` | 卡片 hover、sticky 顶栏 |
| `--sf-shadow-md` | `0 4px 14px rgb(0 0 0/42%)` | `0 4px 14px rgb(15 23 42/8%)` | 下拉菜单、popover |
| `--sf-shadow-lg` | `0 16px 40px rgb(0 0 0/52%)` | `0 16px 40px rgb(15 23 42/12%)` | 弹窗、lightbox |
| `--sf-glow-running` | `0 0 0 1px border-accent, 0 0 12px rgb(240 160 48/18%)` | 仅 1px 描边（亮底不发光） | 长任务运行中 / 待审批状态条 |
| `--sf-focus-ring` | `0 0 0 2px bg, 0 0 0 4px accent` | `0 0 0 2px surface, 0 0 0 4px accent` | 所有 `:focus-visible` |

**光晕预算：同屏最多 2 处**（焦点环 + 运行中态）。hover **不发光**，只把描边从 `border` 提到 `border-strong` 或叠一层 `--sf-color-hover`。删除 `--color-glow-primary/secondary`、`--btn-hover-glow-shadow`、`progress-glow`、`avatar-ring` 在桌面端的使用。

### 5.5 动效
| 令牌 | 值 | 用在哪 |
| --- | --- | --- |
| `--sf-dur-1` | 90ms | 描边/底色变化（hover、press） |
| `--sf-dur-2` | 140ms | 菜单/弹层出现、折叠展开（高度）、chip 出现 |
| `--sf-dur-3` | 200ms | 弹窗进出、侧栏折叠、主题切换 |
| `--sf-dur-slow` | 320ms | 仅「运行中」脉冲的一个周期 |
| `--sf-ease-standard` | `cubic-bezier(0.2, 0, 0.2, 1)` | 默认 |
| `--sf-ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | 进入（弹窗、菜单） |
| `--sf-ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | 退出 |

- 运行中状态：**不用三点动画**（现状 `WorkspaceRail` 的三点），改为 6px 实心点 + `--sf-dur-slow` 呼吸（`opacity 1 → 0.45`），并且**必须同时有文字/进度**（`进行中 12/20`），不允许只靠动画表意。
- `prefers-reduced-motion: reduce`：`--sf-motion-scale: 0`，时长归 1ms，关闭脉冲与滚动平滑；**状态信息不得随之消失**（进度条照旧、状态词照旧）。设计稿必须实现这条降级，验收时手动打开系统「减弱动态效果」检查一次。
- 不做位移型 hover 抖动（删除 `transform: translateY(-1px)` 那类按钮上浮），只改描边/底色。

---

## 6. 布局栅格（两档视口是验收红线）

### 6.1 两档尺寸表

| 区域 | 1320×860 | 1024×700 | 说明 |
| --- | --- | --- | --- |
| 窗口栏 `--sf-windowbar-h` | 36 | 36 | 现 38px；去掉 2px 装饰底纹（`window-bar::after` 斜纹） |
| 窗口控件命中区 | 44×36 | 44×36 | 三枚：最小化 / 最大化 / 关闭，关闭 hover 用 `danger-soft` |
| 左栏宽 `--sf-rail-w` | 268（可拖 232–400） | 232（可折叠到 0） | 现默认 292 / 上限 460；折叠后舞台头左侧出现 28×28「展开侧栏」按钮 |
| 舞台头 `--sf-stage-head-h` | 44 | 44 | 单行上下文条（现 40px 装了两行：7.5px crumb + 13px h1） |
| 舞台内容最大宽 `--sf-stage-max` | 860 | 860（实际撑满 752） | 现 1000px；中文 14px 一行 60+ 字不便读 |
| 舞台左右留白 `--sf-stage-pad-x` | 32 | 20 | 现 `clamp(16px, 3.4vw, 48px)`，最宽处浪费 |
| 输入区最大宽 | 860（与舞台同轴） | 同 | 输入区与消息列对齐，视觉上一条中轴 |
| 输入区高度 | 文本域 66→240（超过内部滚）；**常驻基线 ≈ 120**（无附件/预算行），带上下文行 ≈ 150 | 同，文本域最小 60；基线 ≈ 114、带上下文行 ≈ 144 | 折叠高级选项后底条只有一行 36px。**主理人裁决（2027-01-01 Q-01）**：常驻上限 132px，上下文行（附件/预算/上下文占用）按需出现，出现时允许到 150px |
| 设置页 rail | 232 | 232 | 现 248 / 窄屏 224 |
| 设置内容宽 | max 720 | max 680 | 现约 800，卡片内控件右对齐后过宽 |
| 消息列宽 | 860；单个气泡 max 78% | 同 | |

### 6.2 垂直预算（客户端高度 860 的账面）
`36（窗口栏）+ 44（上下文条）+ 44（消息区上下留白均值）+ 120（输入区常驻）+ 12×2（安全边距）= 268`，**留给消息流 592px**（约 4.4 条 Agent 回合）。
现状同样账面是 `38 + 40 + 30（composer-wrap 上方的渐变垫） + 132（输入区含悬浮座位 chip 与 context 行）+ 装饰 = 240`，但因为舞台头装两行/输入区有一层悬浮 chip，**实际可读区比账面少约 60px**。设计稿必须守住「输入区常驻高度 ≤ 132px；带附件/预算/上下文行时 ≤ 150px（上下文行按需出现，空态不挂）」。

### 6.3 栅格与对齐
- 全窗单一 4px 基线；左右基准线：左栏 `10`，舞台 `32`（窄档 20），设置 `28`。
- 消息列、输入区、空态、任务卡共用同一条中轴（`margin inline auto` + 同一 `max-width`）。
- 1024 档下必须检查：① 舞台头标题 ellipsis 后仍有状态 chip；② 任务卡单元行不折成两行（`min-width: 0` + `text-overflow: ellipsis`）；③ 审批弹窗 440px 宽仍在窗内；④ 设置 rail + 内容不产生横向滚动。

---

## 7. 关键组件视觉规范

> 所有组件只消费 `--sf-*` 令牌；下列 px 值即令牌值，落代码时替换为 `var()`。状态覆盖统一：
> **默认 → hover（底色叠 `--sf-color-hover` 或描边提到 `border-strong`）→ active（叠 `--sf-color-active`）→ disabled（`text-disabled` + 底色 `surface`，不加 `opacity`）→ focus-visible（`--sf-focus-ring`，必须可见）→ error（`danger` 描边 + `danger-soft` 底 + 12px 说明）。**

### 7.1 窗口栏（36px）
- 结构：`[Logo 20×20] [SOFORGE HARNESS 13/700 tracking .04em] …空隙… [引擎状态] [窗口控件]`。
- **删除面包屑**（`工作台 · <会话名>`）：当前在哪由左栏选中项 + 舞台头标题表达，三处重复是本轮最明显的层级噪音。
- 引擎状态：`8px 点 + 12px 文字`，`在线/离线/待机` 三态（绿/灰/黄），**只在窗口栏出现一次**（删除输入区左下「本地」小字）。
- 建议增补一个 32×32 的「命令面板」入口（⌘K），承载全局搜索，替换左栏顶部的搜索框位置。

### 7.2 左栏（surface 底）
- 顶部 12px 内边距：搜索输入 34px 高（`radius-sm`，`input` 底，`1px border-soft`，聚焦时 `border-accent` + 焦点环内缩），其下 **主按钮「新会话」全宽 36px**（`accent` 填充、`on-accent` 文字、12/500）。
- 工作区选择器：**单行 32px** 的 select 样控件（工作区名 13/500 + 会话数 12/tertiary + 右侧 chevron）。新增工作区的入口收进这个下拉的末行「＋ 添加工作区」，**不再用虚线小按钮占左栏一大块（现状 NO WORKSPACE + 虚线按钮吃掉 100px）**。
- 分组标题：11px / 500 / `text-tertiary` / `tracking .08em`（今天 / 近 7 天 / 更早）。
- 会话项：高 32，内边距 `0 10`，`radius-sm`，13px/400，标题单行 ellipsis，右侧可放 12px 的相对时间（仅 hover 显，避免每行都挂时间戳）。
  - hover：`--sf-color-hover`；选中：`--sf-color-selected` 底 + 左侧 2px `accent` 指示条 + 文字 500；
  - **运行中**：右侧 6px `accent` 圆点（`--sf-dur-slow` 呼吸，reduced-motion 时静止实心），行底再叠 4% `accent-soft`；不用三点动画。
  - 待审批：圆点换 `warning` 色 + 文字「待审批」（12px），因为它需要用户动作。
- 账号卡（底部，56px）：未登录 → **整卡是一枚按钮**，24px 头像占位 +「登录以同步会话」13/500 + 右侧 chevron；已登录 → 24px 头像 + 名称 13/500 + 邮箱 11/tertiary + 右侧 28×28「设置」图标按钮。
  - **删除登录卡下方两枚无文字图标按钮（ins / 主题）**：主题与语言收进「设置 → 外观」；搜索框位置已被顶层搜索替代。

### 7.3 舞台头 = 单行上下文条（44px）
- 左组：`28×28 折叠/展开侧栏按钮` + `会话标题 15/500`（ellipsis，`min-width: 0`）+ `状态 chip`。
- 右组：`计划` 收成一枚 segmented 或 chip（三态：`未开始` / `规划中` / `已确认`，`已确认` 用 `success` 色）+ 4px 迷你进度条（`width: 56px`，只在有长任务时出现）+ 溢出菜单（查看计划 / 退出规划 / 重新规划）。
- **删除** `WORKSPACE / NEW SESSION` 形式的大写 mono crumb 行；工作区名不再重复出现（左栏工作区选择器已表达）。
- 状态 chip 规格：高 22，内边距 `0 8`，`radius-sm`，12/500，图标 12px，底色 = 对应 `-soft`，文字 = 对应语义色；不用描边。

### 7.4 欢迎空态
- 结构（由上到下，全部走同一中轴）：
  1. 48×48 图标（`elevated` 底 + `1px border` + `radius-lg`，图标 20px `accent`）——**去掉外圈轨道装饰与渐变**；
  2. 标题 28/700 单色（`text`），不用渐变字。文案方向：**「选一个 Agent 预设，交给它一件长任务」**；
  3. 副文 14/400 `text-secondary`，max-width 560（1–2 行，讲清楚「长任务会按单元推进、完成时给交付清单」）；
  4. **唯一主 CTA**：`新建会话`（accent 填充，高 36）。
     - 无工作区时：唯一 CTA 变 `添加工作区`（accent 填充），`新建会话` 降为 disabled 并给出理由（12px「先添加工作区」），**不允许点了才 toast 报错**；
  5. 次级一行链接：`查看 Agent 预设`（13/500，`accent` 文字，无底色）；
  6. 底部 3 枚示例任务 chip（最大 320px，12px 文本，点击填入输入区）：给「不确定怎么开口」的用户一条路径。
- **删除**：`SOFORGE HARNESS // COMFYUI WORKSPACE` 眉标、`三个工作流直连 ComfyUI（127.0.0.1:8188）` 提示行、`智能体创作` 并列按钮（概念上它属于「Agent 预设」，从设置/预设管理进入）。

### 7.5 消息流
- **用户消息**：右对齐，气泡 `elevated` 底 + `1px border-soft`，`radius 12 12 4 12`，内边距 `10 14`，14/1.6，max-width 78%；气泡右上/下方不加 accent 描边。hover 显右上角 24×24 更多菜单。
- **Agent 回合**：左对齐、**无气泡**（直接落在 `bg` 上），宽 100%，正文 14/1.6，最大行宽同舞台。
  - 抬头一行（12px `text-tertiary`）：`Agent 预设名 13/500 text` · `相对时间` · 右侧 28×28 更多菜单（复制 / 重试 / 查看事件）。
  - 段落间距 12；列表项 4；行内代码 `mono 12.5` + `input` 底 + `radius-xs`。
- **产物卡（交付单元 / 生成结果）**：`elevated` 底，`radius-md`，`1px border-soft`，左缘 2px `accent`（终态换 `success`）；内边距 `12 14`；头行 `单元标题 13/500` + 状态 chip（右）+ 2 枚 ghost 图标按钮（打开目录/预览）；脚行放 `key`（11px mono `text-tertiary`）；图片占位用 `media` 底 16:9、`radius-sm`。
  - hover 只提描边，不发光、不位移。
- **日期/时间分隔**：12px `text-tertiary`，两侧 1px `border-soft`，上下留白 24（矮窗 16）。**禁止 7.5px mono 大写**（现状 `thread-date`）。
- **未知态**：会话没有长任务投影时**不渲染任务卡**（现状 `if (!longTask.known) return null` 是对的）；若需要占位说明，用一行 12px「本会话未记录任务进度」，不给 `0%`、不给空进度条。

### 7.6 统一任务进度卡（`SessionTaskCard`，融合计划/待办/长任务/交付清单）
> 这是本轮视觉收敛的核心：四套卡片语言（`SessionPlanCard` / `SessionTodoCard` / `SessionLongTaskCard` / 交付清单）合成一套，一套状态词、一套按钮位置。

- 容器：`elevated` 底，`radius-lg`，`1px border`，内边距 `14 16`，卡内块间距 12；运行中叠加 `--sf-glow-running`，终态去掉发光换成 `success` 左缘 2px。
- **头行**：`状态点 6px` + `长任务 13/500` + `12 / 20`（14/500 tabular）右对齐 + `chevron 28×28`（可折叠，默认展开）。
- **进度条**：高 4，轨道 `border-soft`，填充 `accent`（终态 `success`），`radius-pill`，`width` 由 `done/total` 决定；`role="progressbar"` 与 `aria-valuenow` 保持现有实现。**未知态不显示 0%**。
- **当前单元行**（运行中才出现）：`进行中` chip（`accent-soft` + `accent` 文字）+ 单元标题 13/400 ellipsis。
- **单元清单**：每行高 30，`radius-sm`；结构 `[16px 状态图标] [标题 13] … [key 11 mono tertiary]`；运行中行叠 `accent-soft`（12%）并加 2px 左指示（`inset` box-shadow，实测 `rgb(240 160 48) 2px 0 0 inset`）；完成 = `success` 对勾；跳过 = `text-tertiary` 横线；失败 = `danger` 叹号 + 该行 `danger-soft` 底。
  - 终态时在标题下方显示 `conclusion`（12/1.45，`text-secondary`，缩进 24，最多 2 行省略）；**只对终态单元显示**（对齐现有 `showSummary` 判定，`data-testid="long-task-unit-conclusion"` 保留）。
- **汇总底行**（终态才出现）：`交付清单 · 20 项` 14/500 + 状态 chip（全部完成＝`已全部完成` success；含失败＝卡头 1 枚 danger chip「N 项失败」+ 此行文字注「含 N 项未通过」；含跳过无失败＝`已完成` success + 此行文字注「N 项跳过」`text-tertiary`，**不另起第二枚成功色 chip**）；预算提示三态用 12px + 4% 语义底：`估算 ≈ N` / `已越界，仅提示不阻断`（warning）/ `能力退化提示`（warning）。
- 状态词闭集：`待办 / 进行中 / 已完成 / 已跳过 / 失败`；卡级状态：`未开始 / 进行中 / 待审批 / 已完成 / 已中止`。
- 所有操作（重试 / 中止 / 查看计划 / 重新规划）统一放在**头行右侧溢出菜单**，不在卡内散落按钮。
- 保留 `data-testid`：`long-task-card`、`long-task-count`、`long-task-bar`、`long-task-current`、`long-task-finished`、`long-task-unit`（含 `data-unit-key` / `data-unit-status`）、`long-task-summary`、`long-task-unit-conclusion`。

### 7.7 输入区（composer）
- 结构自上而下三行，容器 `radius-lg` + `1px border-soft` + `surface` 底；`:focus-within` → `border-accent` + 焦点环内缩 1px（不再用外发光）。
  1. **上下文行（条件显示）**：只在有内容时出现——附件 chip（可删）、预算提示（三态）、上下文占用（**≥70% 才出现**，4px 迷你条 + 12px 百分比）。**删除常驻「本地」与常驻「0%」**。
  2. **文本域**：14/1.6，最小 66px（3 行），最大 240px 后内部滚动；placeholder = 「描述要交给 Agent 的任务；Enter 发送，Shift+Enter 换行」。
  3. **底部工具条（36px，只有 4 个可交互物）**：
     - 左：`28×28 ＋` 图标按钮 → 菜单（附件 / 图片 / 导入章节）；
     - 中左：**Agent 预设 chip**（唯一的「谁来做」入口）。空态不是灰字提示，而是一枚 accent 描边的 ghost chip「选择 Agent 预设」，点击开选择器；已选则显示预设名 13/500 + 16px 图标。**删除输入框上方悬浮的「暂无可落座的智能体」chip**；
     - 中左：**授权档位 chip**（三档闭集，h 28）：`每次询问`（默认，`border-soft`）/ `自动审批`（`warning-soft` 底 + 文字）/ `完全访问`（`danger-soft` + `danger` 文字，切换需二次确认弹窗）；点击展开三选一菜单；
     - 右：**模型 chip**（未配置时显示 accent ghost「配置模型」，点击直达设置；已配置显示模型名 13 + chevron）→ 再右 `32×32 发送按钮`（accent 填充，`radius-sm`，图标 16；运行中变「停止」，`surface` 底 + `danger` 描边）。
  - **收纳进「更多」溢出菜单**（或高级选项折叠区）：生成张数步进器、规划模式开关、打开工作区目录、刷新分支。默认不可见——现状这些和发送按钮争同一条 36px。
- 禁用态：无工作区 → 文本域仍可输入，但发送按钮 disabled（`text-disabled` 图标，无 hover），上方常显 12px 一行「先添加工作区」+ 文字按钮「添加工作区」。
- 错误态：超长/预算越界用 `composer-budget-hint` 与 `composer-budget-problem`（保留 testid），12px + `warning-soft` 底，不阻断发送。
- 播报行（`auth-tier-announce`，`role="status"`）：切换授权档位后一行 12px `text-tertiary`（实测 5.01:1 on surface，合格）。**必须放在 `.composer` 之外**——`.composer-dock` 内、composer 之上，与 `composer-budget-hint` 同一位置；**不得在 `.composer` 内新增一行**：实测会在 150 之上再 +21px 到 171，越过 §6.1 的 150 上限，也会让文本域每次切换档位都上下抖动。若一定要留在框内，必须与上下文行合并进同一个 26px 行。

### 7.8 审批弹窗（`ToolApprovalDialog`）
- 尺寸：宽 480（1024 档 440），`radius-lg`，`overlay` 底，`--sf-shadow-lg`，内边距 20，卡片间距 12。
- 结构：
  1. 标题 `需要你确认` 16/500 + 右侧 28×28 关闭（关闭 = `cancelled`）；
  2. 一行事实：`工具名` 13/500 + `参数摘要`（mono 12，`input` 底，最多 4 行，超出折叠「展开全部」）；
  3. 影响面一行：`作用域：工作区内 / 工作区外（越界）`，越界用 `danger` 文字 + `danger-soft` 底 4%；
  4. 风险提示（仅删除/覆盖/越界）：`danger-soft` 底 8%，左侧 2px `danger`，12/1.45；
  5. **动作区（闭集三选一，纵向排列，全宽）**：
     - 常规变体：主 `允许一次`（accent 填充）/ 次 `本会话内允许`（`surface` 底 + `1px border`）/ 取消 `拒绝`（ghost，`text-secondary`，hover 时 `danger` 文字）。
     - **危险变体（删除 / 覆盖 / 工作区外 / `full-access` 确认）权重互换**——已定口径，对应 UXA-10：
       - `拒绝` **升为主按钮**：`accent` 填充 + `on-accent` 文字（hover 用 `--sf-color-accent-hover`），视觉重心与默认焦点同向；
       - `允许一次` **降为次按钮**：`surface` 底 + `1px border-strong` + `text` 文字，未 armed 前**不填充、不发光**；armed 后（第一次点击）才变「再次点击确认」+ `danger` 描边 + `danger` 文字，**不得改成 accent 填充**（品牌主色不用于推销不可撤销动作，语义仍由 `danger` 承担）；
       - `本会话内允许` 维持 `surface` 底 + `1px border`（不抢重心）。
     - 判定：一个「不可撤销：递归删除 41 个文件」下方如果是 accent 实心大按钮，误触概率由**按钮权重**决定、不由焦点决定。**常规变体照旧（§7.8 原权重），危险变体必须交换**；违反按「需修」处理。
  6. 脚注 11/tertiary：`按 Esc 结束本次调用`。
- **默认焦点规则**：只读/工作区内写入 → 默认焦点在 `允许一次`；**删除、覆盖、越界、或 `full-access` 档位确认 → 默认焦点必须在 `拒绝`**，且 `允许一次` 需二次点击（第一次点击后按钮文案变「再次点击确认」并加 `danger` 描边）。**禁止默认聚焦危险动作，禁止 Esc 与主按钮同义。**
- 会话内不强弹模态：可以在消息流中显示一条 44px 的「等待你批准：写入 `outputs/images/…`」状态条（`--sf-glow-running` + `warning` 点），三枚按钮内联；用户点「查看详情」才展开上面的弹窗。长任务不因等待而失焦。

### 7.9 设置页
- 左 rail 232px：顶部「← 返回工作区」27px 行 + 搜索框 34px；分组按**用户意图**而非系统模块：
  1. **开始用**：Agent 预设 · 技能 · 提示词预设
  2. **怎么跑**：模型配置 · 连接 · 授权与安全（合并原「工具管理」的授权部分）
  3. **看与感**：外观（主题/字号/密度）· 通用
  4. **扩展**：插件 · 扩展槽
  5. **关于**：关于 · 个人资料
  - 分组标题 11/500 `text-tertiary` `tracking .08em`；项行高 32，`radius-sm`，13px；选中 = `--sf-color-selected` 底 + 1px 左侧指示；项右侧放 12px 状态点（如「未配置模型」挂 warning 点在「模型配置」项上，是最有效的引导）。
- 内容区：max-width 720，左右留白 28。页标题 20/500 + 描述 13 `text-secondary`。卡片：`elevated` 底，`1px border-soft`，`radius-md`，内边距 `16 20`，卡间距 16；卡标题 16/500，卡描述 13/1.55 `text-secondary`；设置项行高 ≥ 44（左：标签 13/500 + 说明 12/tertiary；右：控件右对齐）。
- 控件：`SoSwitch` 尺寸 36×20；`SoSelect` 高 32、宽 ≥ 200；输入框高 32；每张卡最多 1 个主操作。
- 危险操作（清空数据、断开连接、完全访问）单独成卡，`danger` 描边 + `danger` 文字按钮，且需二次确认。

---

## 8. 明确禁止项（评审时逐条对照）

1. **不新增配色**：三套主题外无第四色。禁止在组件里写 `#hex` / `rgb()` / 色名；半透明底必须用现成 `-soft` / `hover` / `active` 令牌。
2. **不用渐变糊脸**：禁止 `linear-gradient` 文字（现状 `.welcome h1 .grad`）、禁止卡面大渐变、禁止按钮渐变填充（ironcore 主按钮现为 `linear-gradient(180deg, light, primary)`，改纯色 `accent`）。允许的渐变只有两处：`scrim` 遮罩、滚动区边缘 24px 的渐隐。
3. **焦点环必须可见**：任何交互元素不写 `outline: none` 而不补 `box-shadow: var(--sf-focus-ring)`；禁止只在 hover 有样式而 focus-visible 没有；`full-access` 与危险按钮的 focus-visible 也必须在。
4. **危险操作默认焦点在「取消/拒绝」**；主按钮不得默认聚焦删除/覆盖/越界动作；Esc 语义 = 取消，不得等于确认。
5. **不做装饰性动效**：无扫描线、无平移抖动、无 hover 上浮、无呼吸式无限发光（除「运行中」一个点）。所有动效必须能被 `prefers-reduced-motion` 归零而不丢状态。
6. **字号不得小于 11px**；不得用 `opacity` 弱化文字；中文不做 uppercase。
7. **不做两层以上嵌套描边**（卡 > 卡 > 卡）；卡内列表项用底色或分隔线，不再给每行加 border。
8. **不用图标当文案**：任何图标按钮必须有 `aria-label` 与 tooltip；现状账号卡下两枚无文字图标按钮属反例，删除。
9. **常驻占位不常显**：上下文占比、预算、链路状态、座位空态都改为条件显示；不允许出现「0%」「未配置」这类无动作的死灰字，要么给引导，要么隐藏。
10. **不得出现概念禁词**：界面文案不得出现「子智能体」「调起另一个 Agent」；能力单位是「Agent 预设」（7 枚）与「技能」（8 枚）；不沿用「铸造 / 调用模式 / ComfyUI 控制台」旧叙事。
11. **不得改公共包组件内部样式**（`soforge-design` 内的类名不进桌面样式）；需要调整时改 `--so-*` 令牌值（本文件每主题末尾已给出对齐块）。

---

## 9. 与 `soforge-design` 的映射（保证设计稿可落地）

`tokens.css` 每个主题块末尾都提供了 `--so-*` 对齐值，语义对应关系如下（落代码时把这一组写进桌面 `theme.css`，即可让公共组件与新壳同底色、同描边、同焦点环）：

| 桌面令牌 | 公共包令牌 | 备注 |
| --- | --- | --- |
| `--sf-color-bg` | `--so-color-bg-page` | 唯一页面底 |
| `--sf-color-surface` | `--so-color-bg-surface` | 侧栏 / 设置 rail |
| `--sf-color-elevated` | `--so-color-bg-elevated` | 卡片（补上包内与 surface 同值的缺陷） |
| `--sf-color-overlay` | `--so-color-bg-popover` | 菜单 / 弹窗 / tooltip |
| `--sf-color-input` | `--so-color-bg-input` | 输入框 |
| `--sf-color-accent` | `--so-color-primary` | 包内 `primary` 即强调 |
| `--sf-color-on-accent` | `--so-color-on-primary` | |
| `--sf-color-text(-secondary/-tertiary)` | `--so-color-text(-secondary/-tertiary)` | |
| `--sf-color-border` | `--so-color-border` | 统一 1px（包内 ironcore 为 2px，需覆盖） |
| `--sf-color-danger/success/warning` | `--so-color-danger/success/warning` | |
| `--sf-focus-ring` | `--so-focus-ring` | 两个令牌同值，各处焦点表现一致 |
| `--sf-radius-control/card/dialog` | `--so-radius-control/card/dialog` | |
| `--sf-shadow-sm/md/lg` | `--so-shadow-card / card-hover / popover` | 光晕量级同步降级 |
| `--sf-font-body/display` | `--so-font-body/display` | 删除未分发字体 |
| `--sf-control-h-sm/md/lg` | `--so-control-height-small/default/large` | 28 / 32 / 36 |

组件复用清单（设计稿里直接用同名组件思路画，落地时对应公共包）：`SoButton`、`SoInput`、`SoTextarea`、`SoChatComposer`、`SoAttachmentCard`、`SoSelect`、`SoSwitch`、`SoSegmented`、`SoTag`、`SoBadge`、`SoMenu`、`SoDropdown`、`SoModal`、`SoDrawer`、`SoCard`、`SoProgress`、`SoSessionStatus`、`SoEmpty`、`SoAlert`、`SoTooltip`、`SoAvatar`、`SoDivider`、`SoBreadcrumb`、`SoCollapse`、`SoSpin`、`SoSkeleton`。
**建议优先用 `SoChatComposer` 承载 7.7 的结构（附件 + 工具条 + 主按钮），`SoSessionStatus` 承载 7.6 的卡级状态，`SoProgress` 承载进度条**——这样三主题与焦点环行为自动一致，桌面端只补「Agent 预设 chip / 授权档位 chip / 模型 chip」三个 slot。

---

## 10. 交给 Phase 2 / Phase 3 的注意点

**Phase 2（体验规范）必须接住的三件事**
1. 三处「我在哪」合并为两处后，**左栏工作区选择器 + 舞台头标题**是一组唯一的层级表达，流程里所有跳转都要回到这两个锚点。
2. 空态的唯一 CTA 依赖「有无工作区」判定，必须在信息架构里把「添加工作区」抽成前置条件（现有 `toasts.needWorkspace` 是事后报错，要改成事前引导）。
3. 长任务/计划/待办/交付清单合并成一张卡后，**事件到卡片字段的映射要写清楚**：`longTask.known:false` 走「本会话未记录」支（不显示 0%）；预算提示三态只提示不阻断；审批闭集五个值（`allowed-once / allowed-session / rejected / cancelled / unavailable`）与三枚按钮的对应必须一一列出，`unavailable` 走「该工具不可用」提示而非弹窗。

**Phase 3（设计稿）必须踩中的验收点**
1. `index.html` 里 `<link rel="stylesheet" href="assets/tokens.css">`；**注意字体的 `url()` 写在 tokens.css 内，相对 CSS 文件解析，所以是 `../../../apps/...`（不是 index.html 里的 `../../`）**；如果字体声明内联进 HTML，改回 `../../`。
2. 主题切换只加/删 `data-theme="ironcore|nexus|daylight"`（或元素级 `data-sf-theme`），不要改类名；三主题下截图对照检查对比度与焦点环。
3. 视口切换用 `data-sf-viewport="1320x860|1024x700"` 设画框尺寸（**不要把整页缩放到小屏**：设计稿要按真实 px 渲染才能暴露溢出）。同时设 `--sf-rail-w` 在 1024 档为 232。
4. 关键交互必须能点：切主题、切场景、切视口、开/关审批弹窗（含二次确认路径）、折叠左栏、折叠任务卡、三态预算提示切换、上下文占用 ≥70% 态。
5. 焦点可见性自检：把审批弹窗打开后按 Tab 走一圈，确认焦点环在 `overlay` 底上清晰，且危险操作默认落在「拒绝」。
6. `prefers-reduced-motion` 降级：至少给「运行中脉冲」和「折叠展开」写媒体查询版本（`--sf-motion-scale: 0`），并保证状态词仍在。
7. 文本溢出：1024 档下逐个检查标题 ellipsis、任务单元行不折行、设置卡片控件不挤出卡片。
8. 不要引入任何外部 CDN/字体/图标库；图标用内联 SVG（可复用 `apps/desktop` 现有 sprite 的语义：sparkles / plus / clock / check / refresh / folder）。

---

## 11. 令牌自检记录（本轮实测，供 Phase 3 复现）

用无头 Chrome 对 `assets/tokens.css` 做过三项冒烟（探针页在 `tmp/harness-design/`，截图在 `tmp/shots/`）：

| 检查 | 方法 | 结果 |
| --- | --- | --- |
| 令牌是否解析 | `tmp/harness-design/tokens-smoke.html` | 四级面色、accent/状态色、圆角、焦点环全部生效 |
| 字体路径是否正确 | `tmp/harness-design/font-probe.html` 调 `document.fonts.load()` | 三个字重 `400/500/700` 均 `loaded`，`document.fonts.check('400 14px "HarmonyOS Sans SC"') === true` |
| 主题作用域是否可嵌套 | `tmp/harness-design/theme-scope-probe.html` | `html[data-theme]` 与元素级 `[data-sf-theme]` 都取到对应主题值（nexus bg `#0d0d18` / daylight bg `#f2f5f9`），且 `--so-color-bg-page` 同步跟随 |

**字体路径结论（重要，易错）**：`tokens.css` 在 `design/harness/assets/`，所以 CSS 内 `url()` 必须写 `../../../apps/desktop/src/renderer/src/assets/fonts/xxx.woff2`（实测已加载成功）。`../../apps/...` 只有在 **index.html 内联 `<style>`** 时才对。两种写法不要混用。

---

*定稿：Phase 1 视觉方向（frontend-design-architect）。令牌如有改动，先改 `assets/tokens.css` 再同步本表，避免两份取值不一致。*
