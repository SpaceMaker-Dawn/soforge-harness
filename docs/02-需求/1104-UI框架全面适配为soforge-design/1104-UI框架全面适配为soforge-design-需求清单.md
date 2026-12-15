# 1104 UI框架全面适配为soforge-design — 需求清单

| 项 | 值 |
| --- | --- |
| 需求号 | 1104 |
| 需求名 | UI框架全面适配为soforge-design |
| 状态 | 已落码、待真机验收（需求已澄清，四项裁定由用户已拍；第二轮按实施棒实测更正见 §2.1b 与 §9.3b，余下待拍板项见 §8，其中 `Q-07` 是第二轮新增。**收口轮（第五轮）现状**：`Q-09` 已由用户裁定删钉并落码入库；三条拿不到样本的判据腿改判为「客观不可执行」（方案验收 §1.1b，改判由用户拍板）；真机半后续已由独立验收棒起机逐条判定） |
| 关联文档 | [实施方案](1104-UI框架全面适配为soforge-design-实施方案.md)（三级适配决策表在此）· [方案评估](1104-UI框架全面适配为soforge-design-方案评估.md) · [方案验收](1104-UI框架全面适配为soforge-design-方案验收.md) · [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md) |
| 批次基线 | commit `8ce3198`（chore(baseline)），本轮开工时工作树干净；五道门禁 RC=0（读数见 §7） |
| 取号依据 | 本轮现扫，见 §9 |
| 本棒边界 | 只写文档面：不改源码、不改 CSS、不删 `ui/react-ui`、不动 `package.json` 与 lock、不 `npm install`、不 commit、不改框架自身仓 |

---

## 1. 一句话需求与批次定位

**把本项目的渲染层从「仓内自维护的 `@soforge/react-ui`」整体迁到 npm 包 `soforge-design@0.3.0`，并且不是等价替换，而是让本项目去全面适配这个框架。**

定位由用户原话钉住：`soforge-design` 是**自研 UI 框架**，后续要应用到更多项目。因此本批的真正产出物有两个，第二个比第一个更值钱：

1. 本项目成为该框架的**第一个外部消费方**，把「一个真实应用在框架上怎么落样式、落主题、落浮层」这条路走通；
2. 一份**框架侧可跟进的通用能力缺口清单**（见实施方案的 tier③ 段），把本项目撞到的框架覆盖不到的地方逐枚登记成组件类别的扩展项。

由此推出本批的判价序：**归级错误比改动本身代价高**。一条本可走框架 `classNames` 或走令牌（token）的定制，若被留在 app CSS 的类名选择器里，框架升级时会静默失效且无人追责；反过来，一条框架根本没有对应物的需求，若被硬塞进 tier① 的措辞里，五件套就会对上游撒谎。所以实施方案的主交付是一张**三级适配决策表**，逐行给归级与归级依据，且凡声称 tier① 的行都必须先证明那个 prop / part / API 在包的类型定义里真的存在。

| 项 | 内容 |
| --- | --- |
| 阶梯 ① | 走框架自己提供的扩展面：组件 parts（`classNames` / `styles`）、主题注册（`createTheme` + `themes`）、令牌（`--so-*`）、浮层注入口（`container` / `lockScroll` / `zIndex`）、层叠模型（`@layer so-tokens < so-base < so-components`） |
| 阶梯 ② | 框架覆盖不到，在项目内写 CSS 覆盖（宿主样式表在未分层轴上稳压分层声明，见 §5.4） |
| 阶梯 ③ | 实在不适配：记录下来 + 项目内先自行实现 + 输出通用库组件类别扩展清单给框架维护方跟进 |

## 2. 输入、产出与本批边界

### 2.1 输入（本轮已现读的事实基座）

本清单的多数数字是本轮 `node` 现读（覆写分桶、皮肤挂点、令牌枚数、parts 键数、`@layer` 与 `!important` 普查、门禁读数）；消费面规模中的「72 处 JSX 调用点」「签名变化 9 处」沿用起点分析件口径，本棒只**抽验**了 import 面（26 文件 / 31 条具名导入行、实际被 import 的具名符号 13 枚）与包侧导出对齐，未逐枚复数 JSX 调用点。两份只读分析件是仓外工作副本，**不是仓内证据面**，结论已全部收进本文档本体。本轮复算共发现 6 处需点名之处（第一轮口径，指该轮的 6 处）：数字类登在 §9.3，锚点与覆盖面类（主题模块真路径、app 侧 theme 行为测试实为 0 覆盖）登在方案评估 §6.2，其中两处会影响实施棒的引用锚。**落码后本棒第二轮又点名一批更正，一律另登 §9.3b，不与首轮合并计数**；四条输入事实的现读见 §2.1b。

| 输入面 | 现读结论 |
| --- | --- |
| 导出面 | 仓内 `ui/react-ui/src/index.ts` 的 139 枚导出，按 `Ui*→So*` 归一后在 npm 的 214 枚里**全有孪生，硬缺口 0 枚**；npm 独有 75 枚 |
| 消费面 | `apps/desktop/src/renderer/src` 下 26 枚文件 / 31 条 `from '@soforge/react-ui'` 具名导入（实际被 import 的具名符号 13 枚）+ 1 条 CSS 副作用 import；JSX 调用点 72 处 |
| 框架自带扩展面 | **恰好 5 枚组件**接受 part 级 `classNames` / `styles`：`SoButton`(3) `SoInput`(9) `SoSelect`(16) `SoTable`(14) `SoModal`(8)，合计 50 枚 part 键；`SoDrawer` **无 part map** |
| 层叠模型 | 包两张样式表全在 `@layer` 内，每份开头都有 load-bearing 的 order 语句；**本仓 15 张样式表 `@layer` 声明 0 处**（本轮现扫） |
| 主题握手属性 | app 五张样式表里 `[data-theme-style=…]` 选择器 **179 处**、`data-ui-theme` **0 处**；npm 同时写 `data-theme-style` + `data-theme-mode` + `data-so-theme` |
| app 覆写存量 | app CSS 命中包类名：66 枚唯一 / 254 条规则 / 1605 物理行；app JSX 手写包类名：6 枚唯一 / 81 处；app CSS 的 `--ui-*`：11 枚唯一 / 53 处 |

### 2.1b 第二轮现读（实施棒落码后，本棒在同一条只读命令上复跑）

上表是**首轮输入基线，不抹**。第二轮按任务书点名的四处输入事实复算如下（更正一律写成「原口径 → 现复算 → 成因」；完整读数与命令见实施方案 §2.4 与 §7）：

| 输入面 | 首轮口径（上表） | 第二轮现读 | 口径与影响 |
| --- | --- | --- | --- |
| app CSS 命中包类名（A 组） | 66 枚 / 254 条规则 / 1605 物理行 | **命中 0**；同集改成的 `so-` 形制现读 70 枚唯一 / 241 处 | 66 是基线「字面」集，其中 `.ui-popover` 只活在注释里（去注释口径 65 枚）；现态 70 = 66 + 4 枚本批新写的包类引用 |
| app CSS 的 C 组非包类 `ui-*` | 87 枚 / 200 处 | **87 枚不变 / 192 处** | 枚数不变 ⇒ `I-10` 未被波及；−8 处全部由 business 块带走（`.ui-btn` 7→6、`.ui-btn--primary` 11→8、`.ui-btn--secondary` 6→4、`.ui-table--sm` 4→2） |
| app JSX 手写包类名 | 6 枚 / 81 处 | **A 组残留 0**；裸 token 留档 4 枚 / 26 处，把 `--ui-*` 属性名也算进来是 7 枚 / 31 处 | 两口径都真。**第二轮自纠**：4 枚里 `ui-kit` / `ui-scale` 命中的是文件名而非类名 ⇒ **真类名残留 2 枚 / 22 处**（`ui-control--sm` 19、`ui-modal__close` 3）。**原「JSX 面 `ui-` 命中 0」的判据作废**——它与 C 组禁改自相矛盾，改按 A 组判定（实施方案 §6 第二轮 P2 行） |
| app CSS 的 `--ui-*` | 11 枚 / 53 处 | **6 枚 / 26 处**（去注释口径） | 剩余集与 `I-08` 预告的「保留 6 枚」逐枚吻合 |
| 主题握手属性挂点 | `[data-theme-style=…]` 179 处 | **160 处**（同形制）/ 157 处（去注释） | 净减 19 处 = business 那一段；其余三值 122 / 24 / 14 逐值不动 ⇒ `I-03` 的零改动预测成立 |
| 令牌钉回面 | 任务书口径 43 枚（本棒首轮标注「未逐枚复算」） | 第四轮现读 **13 枚唯一 / 20 条声明**（ironcore 5 / nexus 6 / daylight 9）；**收口轮（第五轮）现读 12 枚唯一 / 19 条声明**（ironcore 5 / nexus **5** / daylight 9）——差值是 `Q-09` 已裁定摘掉的 nexus `--so-focus-ring`，该改动已入库 | **43 在两条静态口径下都取不出，已弃用**；静态观感差另报 63 条 / 30 枚且**不随摘钉变化**（`I-05`② 只比基线合成值与包 `getPresetVars()`，实测该返回集里没有 `--so-focus-ring`），未钉回部分只能由真机读数闭环（`AC-07`）。**枚数的常驻对照面是 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的 `EXPECTED_PIN_NAMES`，本行只记当轮读数** |
| 框架自带扩展面 | 5 枚组件 50 枚 part 键；`SoDrawer` 无 part map | 50 键不变；新增三条实测：包侧 `.so-modal-overlay[data-state='closed']{pointer-events:none}` 与抽屉同形制（弹窗侧已走 tier①，记 `I-31`）、`SoDrawer.d.ts` 导出集只有 `SoDrawerProps` / `SoDrawerSize`（记 `E-10`）、遮罩族 Esc 绑在面板节点 `onKeyDown`（`overlay.js` 内 `addEventListener` 命中 0，记 `E-09`） | tier③ 清单因此从 8 条增至 10 条 |
| 套件面 | app 侧 theme 行为测试 0 覆盖（§6.2 点名） | `apps/desktop/tests/renderer/` 下四枚 `soforge-*.test.tsx` 共 16 条用例；本棒第二轮 `vitest run --project dom` 自跑 4 files / 16 tests 绿，RC=0 | 覆盖 G1/G2 与 `E-09` 兜底面；全量 `npm test`、`typecheck`、真机读数仍归后续轮 |

### 2.2 产出

1. 三级适配决策表（实施方案 §2，本批主交付）；
2. tier③ 通用库组件类别扩展清单（实施方案 §4）；
3. 分阶段实施 checklist 与回滚依据（实施方案 §3、§6）；
4. 可复算判据集与手段限制条款（方案验收）；
5. 残余风险与行为契约缺口的逐条处置（方案评估）；
6. 后续新增 UI 代码的书写规范（前端对接文档）——**这才是「全面适配」的长期收益面**。

### 2.3 本批明确不做（非目标）

| 非目标 | 理由 |
| --- | --- |
| 改动框架自身仓 `soforge-design` | 用户明令本批不得改动；tier③ 只输出清单，不代上游发版 |
| 把 app 提示系统换成包的多条堆叠 `message()` | app 现有 `apps/desktop/src/renderer/src/runtime/services/notify.ts` 的 `showToast` 是单条 2.4s 自消失，调用面 190 处 / 17 文件；换它是**产品行为变更**，不属依赖替换 |
| 把 app 内联 SVG sprite 图标接到包的图标注册表 | app 对 `lucide-react` 的直接 import 为 **0 处**，包内图标是 23 枚闭集且只服务包自己那 23 个图标位，与 app 的 172 处 sprite 无交集；接它属独立需求 |
| 为包的 63 键文案闭集补齐四门语言 | 包的内置语言只有 `zhCN` 与 `enUS`；补齐是新的翻译资产，另立需求。本批只登记包内自带文案在非中文界面露出的缺口 |
| 接包的表单绑定面 | app 表单是受控自持，引入 field binding 属改造，与依赖替换不同批 |
| 新建表格行选择 / 展开能力 | app 唯一表格是只读表，无消费方 |
| 删除 `ui/react-ui` 之外的任何 workspace | 范围纪律 |

## 3. 需求项

写作口径：每条需求项都可被方案验收里的一条或多条 `AC-xx` 判据接住；无判据的需求项在本表「判据」列直接写未覆盖并说明。

| 编号 | 需求项 | 判据 |
| --- | --- | --- |
| R-01 | 渲染层 UI 依赖从仓内 workspace 包 `@soforge/react-ui` 切换为 npm 包 `soforge-design@0.3.0`，26 个消费文件的具名导入与 13 枚符号全部落到新包 | AC-01、AC-02 |
| R-02 | 样式入口从 `@soforge/react-ui/styles.css` 换到 `soforge-design/styles.css`，且 app 不再额外引 `tokens.css`（包的 styles.css 自带 `@import` 令牌） | AC-03 |
| R-03 | 三套皮肤改由框架的主题注册面表达（`createTheme` + `ThemeProvider` 的 `themes`），不再靠 app 逐枚 `setProperty` 铺包令牌 | AC-05、AC-06 |
| R-04 | npm 相对仓内已改值的令牌全部钉回仓内签样值，判据是**皮肤不回退**，不是「值看起来差不多」（**枚数口径第二轮改记**：原句写的「43 枚」在两条静态口径下都取不出，现读集是观感差 30 枚、已钉回 13 枚，落差点 `Q-07`） | AC-07 |
| R-05 | app 侧对包类名的覆写面按三级阶梯逐行归级：能走令牌或 parts 的一律从 CSS 里抬上来，抬不上的留在宿主 CSS 并写明为什么抬不上 | AC-08、AC-09 |
| R-06 | 抽屉退场窗口的点穿缺陷在 app 侧本地补丁修掉，并同批补一枚 app 断言，不等上游发版 | AC-10、AC-11 |
| R-07 | app CSS 与 JSX 里引用包类名的部分完成前缀切换，且**不得把 app 自有的 `ui-*` 类名与 `--ui-*` 令牌一并误改** | AC-12、AC-13 |
| R-08 | 死掉的主题属性 `data-ui-theme` 不迁移；`data-theme-style` 的挂点（首轮基线 179 处 / 现读同形制 160 处，减项全属 `R-13` 删掉的 `business` 档）在新包下继续命中 | AC-06、AC-14 |
| R-09 | 根 `package.json` 指向 `@soforge/react-ui` 的四条 workspace scripts 与 `ui/*` workspace 一并收口，不留悬空入参 | AC-15 |
| R-10 | 测试对包文件的硬依赖拆除（`apps/desktop/tests/renderer/free-mode-gate.test.ts` 的 `source()` 两读），且**不得照搬原形制改指 `node_modules`** | AC-16 |
| R-11 | 层叠名次翻转造成的视觉位移必须在真浏览器里逐皮肤接住，不得用仓内测试套件冒充 | AC-17、AC-18 |
| R-12 | tier③ 的框架能力缺口逐枚登记成「通用库组件类别扩展清单」，每条给建议 API 形制与回收路径 | AC-19 |
| R-13 | 第四套皮肤 `business` 随本批删除，删除行数与选择器枚数由实施棒现读，还原依据是基线提交 | AC-20 |
| R-14 | 随包消失的 9 个测试文件对应 8 条行为缺口，逐条给处置（补断言 / 转真机 / 明确接受裸奔），不许漏条 | AC-21、AC-22 |
| R-15 | 现行文档面（`AGENTS.md`、`docs/README.md`、`docs/REQUIREMENTS.md`、`docs/ARCHITECTURE.md`、`docs/DESIGN.md`）与包边界脚本注释同步，不留「唯一待发布包」旧口径 | AC-23 |
| R-16 | 全部门禁在终态复跑并保持 RC=0，且 `smoke:desktop` 前必须重建产物防旧 bundle 假绿 | AC-04、AC-24 |
| R-17 | 决策表每行的「预计 app CSS 净增/净减行数」给出口径与现读数，使清理量可被复核而不是靠感觉删 | AC-25 |
| R-18 | 本批只登记框架侧缺口，不代框架发版、不向上游提交改动 | 由 §2.3 边界条款与本条措辞本身保证，不单设判据 |

## 4. 已确认裁定（用户已拍，方向不得改写）

| 编号 | 裁定 | 落地位置 |
| --- | --- | --- |
| D-01 | **抽屉点穿**：本批在 app 侧新增本地补丁样式表（遮罩级 `pointer-events` 覆盖 + 兜底落到面板自身节点，沿用仓内非 `!important` 的选择器形制）+ 同批补一枚 app 断言，不等上游发版。按新阶梯它是 tier② 样板；tier③ 同时记「`SoDrawer` 缺 part map」 | 实施方案 `I-18`（补丁）、`I-22`（记账）；扩展清单 `E-01`；判据 AC-10、AC-11 |
| D-02 | **主题**：自定义皮肤用 `sf-` 前缀经 `createTheme()` + `ThemeProvider` 的 `themes` 注册，避开三枚保留名；`localStorage['theme-style']` 存量值做一次性读旧值映射，**不抬存储版本** | 实施方案 `I-01`–`I-04`；判据 AC-05、AC-06 |
| D-03 | **令牌**：npm 改值的令牌**全部**用 `createTheme` 的 tokens 钉回仓内签样值，判据是皮肤不回退（裁定方向不变。**枚数「43 枚」是任务书口径，第二轮按两条静态口径都复算不出，本条改记为「观感差 30 枚」这一可复算集**；落码现读：第四轮 13 枚唯一 / 20 条声明，**收口轮 12 枚唯一 / 19 条声明**（ironcore 5 / nexus 5 / daylight 9，摘掉 `Q-09` 那枚死钉，该改动已入库）；**差口枚数不可由「差集 − 钉数」推出**（两集合实测不相交：钉回取的是「包消费而 app 未换色」那批，观感差取的是「值不等」那批），待 `Q-07` 拍板的是处置口径而非枚数，见方案评估 §6.2c 第 3 行） | 实施方案 `I-05`；判据 AC-07 |
| D-04 | **`business` 皮肤**：app CSS 有第四套皮肤 `business` 但 UI 选不出来、npm 包内 0 命中（纯 app 局部）——本批顺手删除。删除行数与选择器枚数由实施棒现读，还原依据是基线提交 `8ce3198`（可逐字节 `git show` 还原），**不与其他改动混写** | 实施方案 `I-06`；判据 AC-20 |
| D-05 | 归级口径：凡声称 tier① 的行，必须先确认那个 prop / part / API 在包的类型定义里真的存在，不得凭 README 措辞或直觉归级 | 实施方案 §2 表头纪律；判据 AC-26 |

> 上表 D-01…D-04 是用户原话的四项裁定；D-05 是把用户在任务书里对归级纪律的要求落成可复核条目，不新增决策。

## 5. 三级适配阶梯的判据定义

决策表的归级列必须能被复算，不能是形容词。本节把阶梯切成可判定的条件。

### 5.1 tier① 的成立条件（三者取一，且必须实证）

1. **令牌面**：app 想要的效果可以只写 `--so-*` 自定义属性达成，不改任何选择器的属性。成立条件：该属性在包的样式表里确实由 `var(--so-…)` 驱动。
2. **parts 面**：目标节点是 5 枚带 parts 组件的某个 part 键，且定制是**调用点级**的（`classNames` / `styles` 是逐实例注入，框架没有全局默认注入口）。
3. **props / API 面**：框架有同名同义的 prop 或公共函数能表达该需求（如 `size`、`stickyHeader`、`emptyText`、`zIndex`、`container`、`createTheme`）。

实证要求：三条都要在包解包的 `.d.ts` 里点到符号，且要点到该属性在包的样式表或渲染函数里确实被消费。只命中 README 措辞不算。

### 5.2 tier② 的成立条件

tier① 三条逐一被否，且需求可由宿主的未分层样式表达成。此时**必须写明为什么 tier① 不可达**，理由只能是下列四种之一：

- 目标节点没有 part 键（典型：`SoDrawer` 全家族、`SoSwitch`、`SoTabs`、`SoDropdown`，本轮实证这些组件不接 `SoStyleProps`）；
- 需求是**全局一致**的（同一组件在所有页面长一样），而 `classNames` 是逐实例的——包没有全局默认注入口，改用 `classNames` 要把同一份值抄到 20 个调用点；
- 需要改的属性在包内不是令牌驱动的（写令牌无效）；
- 修的是包自身的 CSS 缺陷（本批只有一例，即 `I-18`）。

### 5.3 tier③ 的成立条件

框架既没有对应的 part / prop / 令牌，宿主 CSS 也修不出正确语义；或宿主能修但**修复面本身依赖包内部实现**、随升级不可持续。此时三件事都要做：记录 + app 内临时自实现（写明落点文件）+ 进扩展清单（写明建议 API 形制与回收路径）。

### 5.4 本批最关键的一条判据依据：层叠名次

包的两张样式表全在 `@layer` 内（`so-tokens < so-base < so-components`），而 app 的五张样式表**均未分层**（本轮现扫 15 张样式表 `@layer` 命中 0 处，含将被删除的 `ui/react-ui/src/styles` 两张）。CSS 层叠规则下**未分层的作者声明在任何特异性下赢过分层声明**，因此：

- 换包后 app 的 254 条包类名覆写从「靠 `main.tsx` 里 import 顺序压」变成「稳压」，app 不再需要拼特异性；
- 代价一：`!important` 在层内反转——分层的 `!important` 压过未分层的 `!important`。包里只剩两枚 `!important` 声明（`prefers-reduced-motion` 收敛段的 `animation: none` / `transition: none`，本轮现读 21 枚选择器 / 2 个属性）。app CSS 现有 30 处 `!important`，本轮逐条判定**全部 0 处命中包类名**，所以这条反转对 app 的直接伤害面很小，唯一真实的冲突是 app 的「无动画模式」开关与包的收敛段在 OS 同时开启 reduce-motion 时的胜负（见 `I-19`、`E-06`）；
- 代价二：本仓一旦自声明 `@layer`，就开始与包三层排序，把「稳压」这个红利换掉。所以本批的默认策略是**app 保持未分层**（执行落点见实施方案 `I-20`）。

## 6. 需求项的验收口径摘要

| 口径 | 内容 |
| --- | --- |
| 手段限制 | 仓内测试套件看不见层叠回归（jsdom 不解析 `@layer`），凡层叠类判据一律走真浏览器 CSSOM 现读。这条写成硬条款见方案验收 §2.0 |
| 门禁串 | `npm run typecheck` → `npm run build` → `npm test` → `npm run check:docs` → `node scripts/check-ai-constraints.mjs` → `npm run build -w @soforge/desktop` → `npm run smoke:desktop` |
| 视觉判据 | 双视口 `1320×860` 与 `1024×700` × 三套皮肤 × 7 枚在用组件，逐格现读；抽屉退场窗口手测「点遮罩会不会打到背层」 |
| 归级复核 | 决策表里每个 tier① 行的框架面，由实施棒在换包后用真读数复证（不能只信本轮的静态判定） |

## 7. 门禁基线读数（本轮从盘上现读，非计划值）

| 门禁 | 结果 | 读数 |
| --- | --- | --- |
| `npm run typecheck` | RC=0 | 末段是 `@soforge/react-ui@0.1.0 typecheck` → `tsc --noEmit` |
| `npm test` | RC=0 | `@soforge/desktop` 132 个测试文件 passed / 1262 passed + 1 skipped；`@soforge/react-ui` 9 文件 / 76 断言 passed / 2.70s |
| `npm run check:docs` | RC=0 | 五段串联全绿 |
| `npm run check:ai` | RC=0 | 3 个包内检查入口通过；`AGENT_PRESET_MANIFEST` 12 条 |
| `npm run smoke:desktop` | RC=0 | 日志尾部 `quit: disposing engine → done`，末行 `PASS：启动、插件装配、界面加载与退出顺序均符合预期` |

> 包内测试的两个数字是**不同口径**：76 是首轮那次 vitest 汇总的**断言数**，69 是包内 `it()` / `test()` **块数**（本棒第二轮自纠：首轮把 69 写成「分析棒现数」的转述，未给可复算路径）。两者都真，引用时必须带口径名，否则会被读成矛盾。**可复算路径（本棒第二轮现跑通）**：包内测试不在 `ui/react-ui/tests/`，而在 `git show 8ce3198:ui/react-ui/src/` 下的 **9 枚 `*.test.tsx`**（工作树里 `ui/` 已删，只能取基线提交）；按「行首 `it(` 或 `test(` 紧跟引号（单引号、双引号或反引号皆可）」逐枚数是 display-primitives 8、display 12、drawer-lifecycle 8、interactions 16、overlay-navigation 10、selection-navigation 6、ssr 2、theme 4、utils 3 = **69 块**，与该口径逐值吻合。断言数 76 那一侧本棒**无法复算**（首轮日志不在仓内），故它只作为"首轮读数已登记"存在，后续引用请改用 69 这条可复算形制，或按方案验收 §3 的「全量门禁」项现跑现记。

## 8. 假设与未决

### 8.1 假设（本轮无法在不越权的前提下证实）

| 编号 | 假设 | 若为假的后果 | 谁来证 |
| --- | --- | --- | --- |
| A-01 | 所用镜像已同步 `soforge-design@0.3.0`（根 lock 里的 URL 指向 npmmirror 域，本机 npmrc 指回官方源） | `npm install` 直接失败，R-01 无从开始 | 实施棒装依赖前 `npm view soforge-design versions` |
| A-02 | 删掉 `ui/react-ui` 后根 `workspaces` 里的 `ui/*` glob 空转不报错（`ui/` 整目录一起删即可） | `npm install` / `npm test --workspaces` 行为异常 | 实施棒，见方案验收 AC-15 |
| A-03 | app 在包 modal 内部手写 `ui-modal__header` 一族的两个调用点，换包后表现为「外 `so-` 内 `ui-`」的半套状态 | 两个弹窗的头部/底部失去样式 | 真机 CSSOM，见 `I-12`。**第二轮已把该假设收成实测**：残留枚不是 `__header` 而是 **`ui-modal__close`，3 处**（`SignInScreen.tsx`、`ArchiveUploadModal.tsx`、`WorkspaceEditModal.tsx`）；同三处的 `so-modal__header` / `__body` / `__footer` 已改包形制。**且「半套即失样式」这一后果被复算推翻**：`ui-modal__close` 是 C 组自有类——仓内包样式表基线 0 命中，app 表自给 2 条规则（`.sf-site .ui-modal__close` 与其 `:hover`），换包不影响其生效。**残余风险换成另一条**：包默认 `showClose = true`（本棒直读 `dist/components/SoModal.js`），app 自绘关闭钮时若不显式关掉包内置钮就会双钮——现读 app 侧 `showClose={false}` 共 **5 处 / 5 文件**（另含 `ComposerAdvancedDrawer.tsx`、`PlanReviewModal.tsx`），全部手写点均已关 ⇒ 静态面无缺陷，双钮只在真机复核（并入 `AC-26`） |
| A-04 | 包的 `daylight` 预设 mode 只有 `light`（本轮现读 `PRESET_MODES`），与 app 的 `themeModeOf` 结果一致 | `createTheme` 钉 `mode` 后皮肤档位错 | AC-05 |

### 8.2 未决（**实施前必须由用户拍板**，本轮已给推荐默认）

| 编号 | 待拍板 | 推荐默认 | 不拍的后果 |
| --- | --- | --- | --- |
| Q-01 | app CSS 的不可达覆写面（本轮现读 32 枚唯一类名 / 75 条规则 / 533 物理行落在 app 根本不渲染的组件族上）**本批删还是不删** | **本批不删，只登记**。这些规则对旧包同样无效，删它是独立清理，与「适配框架」不同因不同账；混在一起会让本批的 diff 无法按适配理由复核 | 若不拍，实施棒要么顺手删掉 533 行（污染归级账），要么留着（下次又没人记得为什么留） |
| Q-02 | app 自有 `--brand-*` 令牌体系（42 枚）与包 `--so-*` 令牌体系**是否在本批合轨** | **不合轨，双轨并存**。包令牌经 `createTheme` 表达，app 令牌继续服务 app 自己的 5 张表；合轨是视觉系统重构，不是依赖替换 | 若拍合轨，本批规模至少翻倍且失去回滚点 |
| Q-03 | 包的 `SoThemeName` 吃任意字符串、未注册主题名静默回落，**本批是否加 app 侧运行期守卫** | **加开发期一次性断言，不加生产守卫**。守卫本身要靠 `themes` 表反查，属新增机制 | 若不拍，皮肤塌成默认值时无任何信号（本轮已实证该路径全程不报错）。**第二轮：已按推荐默认落地**——`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 导出 `assertThemeSurface`，在 `main.tsx` 以 `import.meta.env.DEV` 门控且只跑一次（`resetThemeSurfaceGuard` 供测试复位）；本条从「待拍板」改记**已决已落**，回收路径仍挂 `E-05` |
| Q-04 | 依赖版本形制：`"soforge-design": "^0.3.0"`（与本仓 caret 惯例一致）还是精确钉 `"0.3.0"` | **`^0.3.0`**。收敛由入库 lock 负责；精确钉与本仓惯例不同 | 若不拍，实施棒按 §3.1 分析默认写 caret，发布面可复现性口径不一致。**第二轮：已按推荐落地**——版本形制落在 `apps/desktop/package.json`（现读 `^0.3.0`），根 `package.json` 不含该依赖；本条改记**已决已落** |
| Q-05 | 五件套之外的**现行文档面同步**（`AGENTS.md`、`docs/README.md` §2 索引、`docs/REQUIREMENTS.md` 的发布面说法）由谁做 | **由实施棒同批做**（本任务书明令本棒「五份写完即停」，故本棒未动这些文件，登记为 R-15 的射程） | 若不做，`docs/README.md` 的本需求行缺登记、`AGENTS.md` 继续称 `ui/react-ui` 为「唯一待发布包」。**第二轮：已做**——本棒现读同步面 `AGENTS.md 5+/4−`、`docs/REQUIREMENTS.md 5/5`、`docs/ARCHITECTURE.md 4/4`、`docs/DESIGN.md 6/3`、`docs/README.md 3/3`、`docs/news/README.md 3/2`、`docs/ARCHITECTURE.drawio 3/3`；六面残留 `react-ui` 仅 2 处，且都是「1104 起仓内 `ui/react-ui` 已整包删除」式溯源陈述 |
| Q-06 | 实施方案 `I-17`：把选择器弹层顶到 90 的三条 app 覆写，是否抬成包令牌（`--so-z-dropdown` 调档或组件级 `zIndex` 注入口）——**首轮本行缺登记，只在方案评估 §6.1 与前端对接文档里被引用，第二轮补上（本棒自陈引用悬空）** | **本批不抬，三条覆写原样保留**。包的 `zIndex` 注入口只在 `SoModal` / `SoDrawer`（`E-03` 已记该不对称），抬档要等上游给全局注入口 | 若不拍，`I-17` 在决策表里悬着；方案评估 §6.1 的两档合计（−178 ~ −201 / −723 ~ −750）都把它算作可选减项 |
| Q-07 | **第二轮新增（由 `D-03` 的实测落差引出）**：观感差令牌里未钉回的 23 枚，是接受"由 app CSS 覆写接管"，还是补齐钉回 | **接受现态（app 接管），但必须真机闭环**。理由：这 23 枚全是调色板族（`color-bg-*` / `color-text*` / `color-border` / `color-primary*`），app 六表已用自有 `--brand-*` 对包组件族重刷了 79 条规则；再改 `createTheme` 反而与 `Q-02` 的双轨裁定打架 | 若不拍，`D-03` 的「全部钉回」在实测口径下闭不了账：钉回面 13 枚唯一 / 20 条声明，观感差集 30 枚，**缺口 23 枚（ironcore 23 / nexus 22 / daylight 0）是第四轮凑的减法，本棒收口轮复算不成立**——它假设钉回枚全在观感差集内，实测两集合**不相交**（差集逐档 28／26／9、钉回逐档 5／6／9，交集 0），且 nexus 那一档按该式也算不出 22（26 − 6 = 20）。本行**拍板口径不变**（接受 app 覆写接管 + 必须真机闭环），只把枚数改成须现读：观感差 63 条 / 30 枚（第四轮与本棒两轮复算逐值一致），钉回面收口轮 19 条 / 12 枚；「未被 app 接管的消费点」只能由真机读数排除（`AC-07` 失败定义②） |
| Q-08 | **第四轮新增（由 `AC-28` 改判引出）**：`SettingsModelPanel.tsx` 的抽屉在脏态下**只有点遮罩被挡**（`closeOnBackdrop={!dirty}`），键盘 `Esc` 走 app 自加的文档级监听 `if (event.key === 'Escape') closeForm()`，而 `closeForm()` 的注释明写「关闭一律直接丢弃…不弹二次确认」⇒ 脏态按 `Esc` 静默丢弃未保存改动。是否要给这条补确认或补守卫 | **本批不改码（用户已裁定「只登记、不改码」），也不并入 `AC-28`**——本批对该文件零行为改动（`git diff --numstat 8ce3198 HEAD` = +23/−21，非改名/非注释行 0 行），把它算作换包回归是错误归因。落码与否另批拍板；本棒只登记编号、复算命令与判据面（见方案验收 `AC-28` 第四轮更正） | 若不登记，下轮读到「脏态遮罩被挡」会以为键盘路径同样安全；`E-09` 的文档级兜底正是把键盘通道接通的那只手，接通后**丢弃也一起接通**，这层耦合不留字面就没人记得 |
| Q-09 | **第四轮新增（由 `D-03` 差集里唯一未坐实消费面的一枚引出）**：`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 的 nexus 档钉了 `'--so-focus-ring'`，现读包侧**只有定义、无消费**（`node_modules/soforge-design/dist/tokens.css` 定义 4 处、`node_modules/soforge-design/dist/preset-tokens.js` 6 处，`var(--so-focus-ring)` 在整个包件 **0 处**，camelCase `focusRing` 亦 0），app 六表定义 0 / 消费 0 ⇒ 这枚钉回按静态口径是死钉。删钉、还是按「观感回归比死钉难看」保守保留 | **收口轮（第五轮）已裁定：删钉**（用户拍板）。落码现读：`theme-definitions.ts` 的 nexus 档内以 `'--so-focus-ring'` 为键的声明行 **0 处**（同文件该令牌字面剩 2 处、都在注释里），`SF_TOKEN_PINS` 由 20 条 / 13 枚变 **19 条 / 12 枚**（ironcore 5 / nexus **5** / daylight 9），`apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的 `EXPECTED_PIN_NAMES` 同步去掉该枚并新增一条「钉值名单锁」用例（行内 `--so-*` 集与声明集双向相等，摘错一枚即红）；**该改动已随本批第五轮提交入库**（取数时点 HEAD `3dfc76c` 仍是带钉面）。本文档原先钉住的两件事保持在册：① 该枚属 `D-03` 的差集清单，回收顺序是先由 `docs/02-需求/1104-UI框架全面适配为soforge-design/` 这一目录的文档面收口、再删代码行、再提交——**本批已走完前两步**；② 判据是「有无消费点」而非「有没有值差异」，坐实口径 = 对包件分列两形制计数：定义侧 `--so-focus-ring` 跟 `:` 或 `=` 的命中（`node_modules/soforge-design/dist/tokens.css` 4 处、`node_modules/soforge-design/dist/preset-tokens.js` 6 处），消费侧 `var(--so-focus-ring)` 的命中（整个包件 0 处）。落码侧已把同一条读数写进 `apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 里 `SF_TOKEN_PINS` 的 nexus 档上方注释（不写行锚：该文件本轮仍在增补注释，行号会漂移），两侧口径须逐字一致。**收口轮补一句口径精度**：该行的「定义侧跟 `:` 或 `=` 的命中」只对 `dist/tokens.css` 成立（现读 4 处，与本文档一致）；`dist/preset-tokens.js` 里那 6 处是**全字面**计数（键名带引号，`:`/`=` 形制命中 0），两数不可混用同一谓词复算。消费侧本棒全 dist 遍历复现：`var(--so-focus-ring)` **0 处**、camelCase `focusRing` **0 处**、app 六表字面 **0 处**——死钉定性成立 | 若不登记，`Q-07` 的「缺口 23 枚」里混着一枚**根本不参与观感**的令牌，`D-03` 的「全部钉回」在实测口径下闭不了账；而真机读数（`AC-07` 失败定义②）看不见死钉——没有消费点就没有差异 |

## 9. 取号与现扫依据

### 9.1 现扫结果

- `docs/02-需求/` 现存目录号：`1098`、`1100a`、`1101a`、`1102`；
- `docs/design-preview/` 文件名号：`1076b`、`1094`、`1097`、`1099`、`1101`、`1103`；
- `docs/test-evidence/`、`docs/news/` 目录名内无号段；
- 合并去重：`1076b 1094 1097 1098 1099 1100a 1101 1101a 1102 1103`。

复算命令（本轮实际使用）：

```bash
ls -1 docs/02-需求/ docs/design-preview/ | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log([...new Set([...s.matchAll(/^(\d{4}[a-z]?)/gm)].map(m=>m[1]))].sort().join(' ')))"
```

门禁只收 `\d{4}[a-z]?` 形制（`scripts/check-five-piece.mjs` 里 `^\|\s*需求号\s*\|\s*(\d{4}[a-z]?)` 与文件名解析同形），撇号不被接受。

### 9.2 1104 未被占用的证据

全仓（跳过 `node_modules` / `out` / `dist` / `tmp`）搜 `\b110[4-9]\b`：只有 **1 处** `1104`，出现在 `docs/02-需求/1101a-四身份交互与会话链/1101a-四身份交互与会话链-方案评估.md` 的备选方案列，原句把它作为**被否决的候选号**记录（「改叫 1104（丢失与预览页的对应）」）。它不是一次取号，故 1104 可用。`1105`–`1109` 全仓 0 命中。

### 9.3 本轮对分析件的两处点名更正

| 更正 | 简报/分析件原值 | 本轮现读 | 口径 |
| --- | --- | --- | --- |
| app CSS 的 `[data-theme-style=…]` 选择器总数 | 简报写 180 处（website.css 59） | **179 处**（website.css 58；分布 theme 54 / website 58 / ui-kit 49 / desktop 14 / workspace 4；按值 ironcore 122 / nexus 24 / daylight 14 / business 19 = 179） | 正则 `\[data-theme-style\s*=\s*["']?[a-zA-Z]` 逐文件数，含同一条选择器里的多次出现 |
| `SoSelect` 的 part 键数 | 简报写 17 个 | **16 个**（`root control trigger value caret clear error menu search searchInput option optionBody optionLabel optionDescription optionCheck empty`） | 直读 dist/components 的 `SoSelectPart` 类型定义并逐项计数 |

> 另有一条与任务书表述不同但不冲突：任务书说 npm drawer 有 13 条规则。本轮按「选择器 + 声明块」解析到 12 条独立成块的 drawer 规则（另有 reduce-motion 段里 2 枚 drawer 选择器被并入 21 枚共享选择器列表，不独立成块）。**归级依据不依赖这个数**，依赖的是「`pointer-events` 只挂在遮罩自身、没有落到面板」这一条，本轮已逐字复现（见实施方案 `I-18`）。

### 9.3b 第二轮点名更正（落码后复算，**不并入首轮 6 处的计数**）

| 更正面 | 原口径 | 第二轮现读 | 成因 |
| --- | --- | --- | --- |
| 令牌钉回枚数 | 任务书 43 枚，首轮照抄并标「未逐枚复算」 | **13 枚唯一 / 20 条声明**（ironcore 5 / nexus 6 / daylight 9）；静态观感差集 **30 枚**（第四轮口径）；**收口轮现读钉回面 12 枚唯一 / 19 条声明（nexus 5），差集 63 条 / 30 枚不变**；「其中 23 枚未钉回」那一减法本棒复算不成立（两集合不相交，见方案评估 §6.2c 第 3 行） | 43 在两条静态口径（`:root` 单档 49/16/12、逐皮肤 49/74/63/30）下都取不出；改记为可复算集，落差点 `Q-07` |
| 包侧 `pointer-events` 计数 | 6 处 | **8 条规则块**（本棒原样复跑实施方案 §7 命令 4 复现） | 首轮按声明行粗扫，漏了 nexus / ironcore 两段 `so-button--primary::after` |
| 六语实名 | 末位写 `es-ES` | `zh-CN` `zh-TW` `en-US` `ja-JP` `ko-KR` **`de-DE`** | 本棒数错，非包/仓差异 |
| JSX 源面留档 | 「4 枚 / 26 处」称纯类名 | **真类名残留 2 枚 / 22 处**（`ui-control--sm` 19、`ui-modal__close` 3） | `ui-kit` / `ui-scale` 两枚命中的是文件名（import 路径），不是类名 |
| A 组枚数 | 66 枚 | 66 枚（字面集）/ **65 枚（去注释）** | `.ui-popover` 在基线与现态都只活在一句注释里；现态镜像为 `.so-popover` |
| P2 出口判据 | 「JSX 面 `ui-` 命中 0」 | **作废**，改按 A 组命中 0 判定 | 原句与 C 组禁改（`I-10`）自相矛盾，永不可绿 |
| 抽屉补丁的属性方向 | 「面板自身仍可点」「`panel.pointerEvents` 应为 `auto`」 | **写反**：落码是遮罩 `auto`、面板 `none` | 首轮未区分「吃掉点击」与「放行点击」两种修法，落码选前者（与迁出前仓内包该节形制一致）；更正见方案验收 AC-10 |
| 补丁表 `!important` 判据 | 「`grep` 该文件命中 0」 | 字面 **2** 处 / 去注释 **0** 处 | 两处都在表头注释（「不靠 `!important`」「非 `!important` 形制」）里；按字面跑必假红。套件里那一枚锁本就是剥注释后逐条判，故本批未假红 |
| 弹窗遮罩的缺陷定性 | 任务书转述「`SoModal.js` 遮罩上没绑关闭」 | 与本棒现读不符：遮罩节点确有 `onClick`，在 `closeOnBackdrop` 下判 `event.target === event.currentTarget` 后调 `requestClose()`（抽屉同形制） | 症状因此不是「遮罩关闭失效」，而是**退场窗口穿点**；据此把 `I-31` 记为 tier① 已接 |
| SoModal 行归级 | 「未处置」 | **tier① 已接**（`I-31`：10 / 10 站点注入 `classNames.overlay`） | 与抽屉处置差异的成因就是 **part map 的有无**（`SoModalPart` 8 枚含 `overlay`；`SoDrawer` 无 part map → 记 `E-10`） |
| 净减行数量级 | 区间 −178 ~ −201 | 五表实测 **−109**（278+/387−）；六表含新表 **−58** | 估算按「整表删除 + 重写」假设，实现走的是就地改写 |
| 补丁表体量 | 50 行 | **51 个换行** / 3,624 字节 / md5 `7ed1c043017aa3acb50b3582b9b3f607`（`split('\n')` 口径 52 段） | 首轮记的是早先代次的推导；本批该文件被并行实现棒改写过两轮，代次只能靠 md5＋mtime 认 |
| `data-theme-style` 挂点 | 首轮 179 → 160（属性选择器任意引号形制） | **同数复现**；另「出现次数」口径是 180 → 161 | 本棒在本轮一度把 160 误改成 161 并称 179 取不出——那是换口径未标注口径名，**属本轮缺陷，已复原**（教训见记忆面「Measured numbers need their formula」） |
| 复算命令 5 | `/"(--[a-z0-9-]+)"\s*:/g` | 该形制**恒得 0 条**；改写 `\x27` 后 20 条 / 13 枚 | 落码文件用单引号键名，首轮命令是死探针 |
| `ui/*` workspaces 假设（A-02） | 假设 glob 空转不报错 | 实测根 `package.json` **删掉了 `"ui/*"` 条目**并删 4 条引用 `@soforge/react-ui` 的 scripts（`dev` / `preview` / `build:playground` / `test:watch`），diff 1+/6− | 实施棒选择删净而非留空 glob；副作用是根 `npm run dev` 入口本身消失（已登前端对接文档） |
| E 项条数 | 8 条（`E-01`~`E-08`） | **10 条**（补 `E-09` 遮罩 Esc 监听挂点、`E-10` `SoDrawer` 无 part map） | 落码时暴露的两个包侧缺口，均带建议 API 形制与回收路径 |
| A-03 的定性 | 「`ui-modal__close` 一族**半套失样式**」 | **推翻**：该枚属 C 组 app 自有类（app 自己生产、自己上色），不是包档名失配。包侧关闭件是 `SoModalPart.close`，且包默认 `showClose = true`，是 app 在 5 处 / 5 个文件显式传 `showClose={false}` 才没有包按钮（第二轮现读：10 个含 `<SoModal` 的文件里 4 个传了、6 个没传） | 首轮把"看到 app 自绘关闭件"误读成"包的关闭件掉了样式" |
| `--brand-*` 枚数 | 「引用 261 处 / **42 枚唯一**」 | **口径混用**：261 是引用处数（六表、字面口径）；被引用唯一 **18 枚**；42 枚是 `--brand-*\s*:` 的**声明**唯一枚数（含未被引用的余量） | 同一次普查里把两个面的数拼进一句 |
| app 给包组件族上色的规则数 | 「另有 **79 条**」 | **按三条判据都复算不出 79**。可复算读数：95 条（选择器含 `.so-` 子串 + 声明块含 `color`/`background` 字样，含 `border-color`）/ **89 条**（属性名严格锚 `background\|background-color\|color`）/ 40 条（89 条里取值来自 `var(--brand-*` 或 `var(--color-status-*`） | 首轮那条命令的选择器与属性边界都没钉死，留下的数无法重跑复现；实施方案已改用 89 口径 |
| 包侧调色板消费点 | 「`--so-color-text` **96** 条规则」 | 96 是 `--so-color-text*` **族合计**（`-text` 36 + `-secondary` 34 + `-tertiary` 26）；单枚 36 条。同表另现读：`--so-color-primary` 62、`--so-color-border` 47、`--so-color-bg-surface` 16，包 `styles.css` 消费的去重 `--so-*` 令牌 58 枚 | 令牌名按前缀匹配、未加边界，族内成员被并入首枚 |
| `@layer` 普查面 | 「本仓 **15** 张样式表命中 0 处」 | 第二轮磁盘 **13** 张；`@layer` 字面 **3 处**、**声明 0 处**，3 处全在 `soforge-patch.css` 的注释句里 | 首轮把已删未提交的 `ui/react-ui` 两张计入分母；且字面口径会把注释算进去 |
| 包边界脚本改动量 | 「改 **3 处**注释即可」 | 实际需改 **注释 4 处 + 通过提示文本 1 句**；第二轮现读 5 处均已改，判定逻辑与 `UI_DIR` 遍历原样保留（`existsSync` 守卫） | 首轮漏数 `checkPackage` 内的行注释；末句 `console.log('包边界检查通过：packages/* 与 ui/* …')` 是输出文本不是注释，不改会在包删净后仍声称检查过 `ui/*` |
| 包内置文案档位 | 首轮只记「`E-04` 补语言档位或 missing 探针」 | **新登记一面**：包 `dist/locale.js` 内置 **两档**表 `zhCN` / `enUS`（各 63 键、键集逐字相同），缺省 `{locale:"zh-CN", strings: zhCN}`；`LocaleProvider` 接整枚 locale 对象、`defineLocale` 以 `zhCN` 为回落基座。本仓现读 **0 处挂载** `LocaleProvider`、`i18n.ts` 本批未被改动；app 六语里 `zh-TW`、`ja-JP`、`ko-KR`、`de-DE` **四档在包侧没有内置表**。可复现实例：`<SoModal` 10 个文件中 6 个未传 `showClose={false}`，其关闭件无障碍名走包内置 `closeModal`（「关闭弹窗」） | 包按"两档内置 + 整包替换"设计，app 走的是逐调用点传 props，两条路线中间留了缝；后果是**读屏可见、像素不可见**，三层门禁都不响。规矩已落前端对接文档 `FE-23`。**本棒自纠**：本行第一版写成「只内置 `zh-CN` 一档」，成因是用 `[a-z]{2}-[A-Z]{2}` 数连字符 locale 码，而包内常量名是驼峰 `enUS`（不含连字符码）⇒ 探针形制漏检，已按 `const` 表直读改写 |

> **本棒自陈一处方法缺陷**：本表「`data-theme-style` 挂点」一行记录的是本文档作者在第二轮改写自己正确读数造成的偏差，更正走「就地加注、不抹历史」——首轮 §9.3 的两处更正与首轮基线表原样保留。
