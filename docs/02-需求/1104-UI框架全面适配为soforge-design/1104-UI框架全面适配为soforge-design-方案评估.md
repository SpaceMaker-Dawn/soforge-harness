# 1104 UI框架全面适配为soforge-design — 方案评估

| 项 | 值 |
| --- | --- |
| 需求号 | 1104 |
| 需求名 | UI框架全面适配为soforge-design |
| 状态 | **已收口（2026-12-15 Leader 范围放行）**：终态 28 条＝通过 25／客观不可执行腿 3／部分通过 0／失败 0／未执行 0（三条腿单列，不计入通过集、不算失败、不得读成已通过，见方案验收 §6）；`AC-20`／`AC-21` 收口文档补偿见 §6.4；§7 Q 项全部收口（`Q-01`／`Q-02`／`Q-06`／`Q-07` 按推荐默认，未另起用户拍板）；v6 仍未冻结（待用户授权改版本行）；OPEN-09 仍待授权。历史：已评估，第二轮按实施棒实测复评（结论不变：可实施，带三条硬约束；风险按 §2 静默轴 4 条、§3 行为缺口 8 条、§5 复核项 4 组分面登记。**第二轮新增**：§6.3 落码后复评、`Q-07` 令牌钉回落差、E 项由 8 条增至 10 条） |
| 关联文档 | [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md) · [实施方案](1104-UI框架全面适配为soforge-design-实施方案.md) · [方案验收](1104-UI框架全面适配为soforge-design-方案验收.md) · [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md) |
| 评估对象 | 实施方案 §3 的决策表（首轮 30 行，第二轮补 `I-31` 成 **31 行**）与 §4 的扩展清单（首轮 8 条，第二轮补 `E-09` / `E-10` 成 **10 条**） |

---

## 1. 结论摘要

方案成立，但有**三条硬约束**决定了它不能被一次做完：

1. **本仓的测试套件证明不了本批最容易错的那一类改动**。层叠名次换档后，视觉位移只能由真浏览器 CSSOM 现读接住（jsdom 不解析 `@layer`，见 §2.2）。这决定了阶段 P1~P5 的出口判据必须带一次真机读数，而不是一句 `npm test` 绿。
2. **`!important` 的反转与 `@layer` 的空转在 CI 里都是静默的**。本仓 15 张样式表零 `@layer` 声明，包两张全在层内 —— 任何"CI 绿 = 层叠没坏"的推论都不成立。
3. **框架侧缺口不由本项目修**。第二轮扩展清单是 10 条（`E-01`~`E-10`，首轮 8 条 + 本轮补的 `E-09` 遮罩 Esc 挂点、`E-10` 抽屉缺 part map）。其中只有 `E-01`、`E-02` 会实质改变 app CSS 的体量；在它们被上游补齐前，本项目的宿主覆写**必须留在未分层的宿主样式表里**，这是 tier② 存量无法归零的根因，不是实施棒偷懒。
   - 覆写体量的**原口径与现复算**：首轮写「254 条覆写」＝基线 app 五表命中包类名的规则数（66 枚唯一 / 254 处，类名字面口径）。第二轮复算：该 254 处已按 `I-09` 白名单改名为 `so-` 形制，**包类名残留 0 枚 / 0 处**，同集改名后读数 **70 枚 / 241 处**（类名字面口径）。**成因**：改名不增删规则；−13 处的差额来自 `I-15` 表格族抬成 prop 与 `I-14` `is-*` 形制合并（实施方案 §2.3 体量口径），新增的 `+4` 是补丁表 `soforge-patch.css` 的规则块。**结论未变**：覆写没有消失，只是换了前缀，tier② 存量仍受 `E-02` 阻塞。

| 评估维度 | 结论 |
| --- | --- |
| 可行性 | 成立。139 枚导出的硬缺口 0 枚；A 组 66 枚类名朴素改名 66/66 全命中（本轮实证）。第二轮复算：改名已落地且 A 组包类名残留 0 枚 |
| 规模 | CSS 面主体是「改名 + 状态形制改写」，首轮估 −178 ~ −201 行；第二轮实测五表净 **−109** 物理行、含新增补丁表六表净 **−58** 行（明细与差额成因见 §6.1）；TS 面新增主题注册模块 `theme-definitions.ts` |
| 可逆性 | 高。基线提交 `8ce3198` 可逐文件 `git show` 还原；每阶段有独立出口判据（实施方案 §6）。**第二轮现状**：批次截至本轮**尚未提交**（`ui/react-ui` 66 个文件在 `git ls-files` 里仍在册、磁盘已无），所以"可逆"目前依赖 `git show 8ce3198:<path>` 逐文件取，而不是 `git revert` 一枚提交。**收口注（2026-12-15）**：批次已提交入库（`e4fd217`／`a4ab55b`／`bc501d9`／`3dfc76c`＋收口提交 `8a2bb94` 等），回滚可按提交 `git revert` 或按基线 `8ce3198` 逐文件还原（见实施方案 §8） |
| 最大风险 | 静默轴四条（§2）全部表现为「不报错、只是长得不一样」，且都不被 `check:docs` / `typecheck` / `vitest` 拦住 |
| 对上游的依赖 | 10 条（§4），其中 `E-01` 与 `E-10` 同根（都要求抽屉出 part map，差别见 §4.3）；`E-02` 是唯一"体量级"阻塞 |

## 2. 静默轴逐条处置（任务书关键事实第 4、9、10 条）

「静默」的操作定义：**改动生效后没有任何一层现有机制会报错**——不抛异常、不红 CI、不影响类型。每条给：实测面 → 为什么静默 → 本批处置 → 残余风险。

### 2.1 第 4 条 · 层叠模型换档

| 项 | 内容 |
| --- | --- |
| 实测面 | 包两张样式表全在 `@layer so-tokens < so-base < so-components`，且每份开头都有 load-bearing 的 order 语句；app 五张表与将被删除的仓内包两张表**均未分层**（本轮现扫 `@layer` 命中 0 处，含 `ui/react-ui/src/styles`）。**第二轮落码后复扫**（本棒现跑，同一判据换到工作树）：磁盘 `.css` 13 张（`git ls-files *.css` 仍列 15 张，差值是 `ui/react-ui` 的 2 张已删未提交；另有 1 张 untracked 补丁表），`@layer` **字面命中 3 处**、全部位于 `apps/desktop/src/renderer/src/styles/soforge-patch.css` 的注释文本（文件头「取胜依据」说明句里的 2 处 + 第二段补丁注释里指 `@layer so-components` 的 1 处），**声明口径 0 处** ⇒ `I-20`「app 侧不分层」未被破坏。**探针提示**：按字面数会读出 3，按去注释数读出 0，两者都对，引用必须带口径名 |
| 为什么静默 | 未分层作者声明在任何特异性下赢过分层声明。换包后 app 的 254 条覆写从「靠 import 顺序压」变成「稳压」——原来赢不了的写法现在赢了，原来靠顺序赢的写法现在靠层级赢，**结果一样、成立条件变了**，所以看不出坏 |
| 本批处置 | ① app 样式表保持未分层（`I-20`），不去抢包的层排序；② 不再新增依赖 import 顺序的规则——把"顺序"从正确性条件里摘出去（见 §2.2）；③ `!important` 反转的实际冲突面本轮已收窄到 reduce-motion 一处（`I-19`），其余 30 处 app `!important` 经逐条判定 0 命中包类名，不动 |
| 残余风险 | 包里"靠源码在后压过同分规则"的写法（如 `so-table__header-cell--utility` 那段自述注释）在入层后依赖的是**层内顺序**；app 若日后自声明 `@layer`，会与包的三层排序冲突且 app 侧无任何机检。本批以"不声明"规避，风险转为口径条款：前端对接文档把"app 不写 `@layer`"列为硬规矩 |

### 2.2 第 9 条 · 覆写存量静默失配

| 项 | 内容 |
| --- | --- |
| 实测面 | **首轮基线**：app CSS 命中真包类名 66 枚唯一 / 254 条规则 / **1605 物理行**；app JSX 手写包类名 6 枚 / 81 处；app CSS 的 `--ui-*` 11 枚 / 53 处。分桶细节见实施方案 §2.4。**第二轮落码后复算**（方案验收 §1.2b 同判据，本棒现跑）：A 组包类名在 app CSS 现读 **0 枚 / 0 处**，同集 `so-` 形制 70 枚 / 241 处（类名字面口径）；app 自有 C 组 `.ui-*` 唯一 **87 枚不变**、处数 **200 → 192**；app 源面 `ui-*` 的 A 组手写 **0 枚**，裸 token 留档 4 枚 / 26 处，其中 2 枚命中的是文件名（`import './styles/ui-kit.css'`、`./services/ui-scale`），**真类名残留 = 2 枚 / 22 处**（`ui-control--sm` 19、`ui-modal__close` 3）；`--ui-*` 自定义属性 **11 枚 / 53 处 → 6 枚 / 26 处**（去注释口径） |
| 为什么静默 | 类名换前缀后选择器不再命中任何节点，浏览器不报错、构建不报错，只有像素变了；而像素差异在测试环境里读不出来（jsdom 拿到的是 null sheet） |
| 本批处置 | ① 按 A 组 66 枚**白名单**逐枚改名，而不是全局 `ui-`→`so-`（`I-09`）——这一步是本批最容易做过头也最容易被做坏的地方，第二轮复算证明按白名单执行：基线五表 `.ui-*` 全量唯一 152 / 处数 451 → 现态唯一 87 / 处数 192，**消失的恰为 65 枚且全部属 A 组改名集、新增 0 枚**；② C 组 app 自有 `ui-*` **禁改**（`I-10`），其中 85 枚 / 194 处（首轮 200 处口径下的子集，第二轮 −8 处全部落在 business 块、不改这个判定的方向）运行源面无生产者（含 Vue 时代遗留过渡类），全局替换会顺手造出指向不存在类的新死规则——唯一枚数第二轮不变即为该判据的正证据；③ 可达性分桶（1072 行可达 / 533 行不可达）先登记不删，删除与否待 `Q-01` 拍板（§5.1） |
| 残余风险 | 改名后"命中"不等于"效果等价"：同一条 `--ui-control-height` 换成 `--so-control-height` 会连带影响包内 8 处消费点。本轮已核 app 侧取值（ui-kit 34/28/40 与包内置逐值相同，desktop 29/27 是 app 自己的紧凑覆写）；**desktop 那两条覆写一旦改名，作用域会从 app 自绘控件扩到包控件**，属于"静默但可见"的位移，须在 P2 现读比对（AC-12、AC-13）。**第二轮状态**：改名已发生，AC-12/AC-13 的真机半**仍未执行** ⇒ 这条残余风险目前没有被任何一层证据接住，是本批验收面上最实的未决项。**收口注（2026-12-15）**：收口后 AC-12 已通过（`docs/test-evidence/1104-read-skins-1320.json`／`docs/test-evidence/1104-read-skins-1024.json` 在册）；AC-13 可达半通过、无效值半为客观不可执行腿（方案验收 §1.1b）；见方案验收 §6.2 |

### 2.3 第 10 条 · 主题名静默回落

| 项 | 内容 |
| --- | --- |
| 实测面 | `PRESET_THEMES = readonly ["ironcore","nexus","daylight"]`；`SoThemeName = SoTheme \| (string & {})` 吃任意字符串；`createTheme` 拒绝保留名；`readStoredTheme` 的谓词是 `isTheme(value) \|\| findTheme(themes, value)`；`getPresetVars` 反而**会**抛错 |
| 为什么静默 | 存量 `localStorage['theme-style']` 里的旧值 `ironcore` **满足 `isTheme`**，于是被原样带回 `currentTheme`；随后 `findTheme(themes, 'ironcore')` 在只注册 `sf-` 名的表里取不到定义 → `themeVars` 为 null → 钉回表**整体不生效**（**原口径写「43 枚钉回」，第二轮复算为 13 枚唯一 / 20 条声明**，成因见 §6.2b 与需求清单 `Q-07`；两者不改变"整体失效"的机制，只改变失效面），界面回到包内置 ironcore 值。不报错、属性值还是对的（`styleTheme = definition?.extends ?? currentTheme` 退到 `currentTheme` 仍是 `ironcore`），所以连"皮肤挂点没命中"这种可见症状都没有 |
| 本批处置 | ① `I-04` 的旧值映射必须在值进 provider **之前**完成（`ironcore`→`sf-ironcore`…），而不是在 CSS 侧兜——**第二轮已落码**：`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts` 导出 `soThemeNameOf` / `SF_THEME_BY_STYLE`；② 判据不许只读 `--so-color-primary`（内置值与钉回值可能同色），改成读 `data-so-theme` 是注册名 **且** 一枚只在钉回表里出现的令牌（例如 daylight 主色：包内置 `#155e75` vs 仓内迁出前 `#0e7490`，本棒第二轮用 `getPresetVars('daylight')` 与 `git show 8ce3198:ui/react-ui/src/styles/tokens.css` 两侧现读对撞）——**这条是本轮实测到的唯一可靠探针，且真机半未执行**（**收口注（2026-12-15）**：真机皮肤读数已由独立验收取到——`docs/test-evidence/1104-read-skins-1320.json`／`docs/test-evidence/1104-read-skins-1024.json`；摘钉后 `docs/test-evidence/1104-read-post-unpin-skins-1320.json`／`docs/test-evidence/1104-read-post-unpin-skins-1024.json`，见方案验收 §6.2 的 AC-05／AC-07）；③ 开发期加一次性断言（首轮记 `Q-03` 待拍）——**第二轮已落码**为 `assertThemeSurface`（同文件，缺表 / 撞名 / 未注册三查），静默轴因此在本仓内已转成可见失败，`Q-03` 已决 |
| 残余风险 | 上游若无 `E-05` 的校验面，任何新消费方都会重踩。已在扩展清单登记回收路径 |

### 2.4 主题属性双写（评估中新增，任务书未列）

| 项 | 内容 |
| --- | --- |
| 实测面 | app 唯一写点是 `apps/desktop/src/renderer/src/runtime/services/theme.ts` 的 `applyTheme` 末段 `root.dataset.themeStyle = styleId`；包 provider 在 `theme.js` 里写同名属性，值为 `definition.extends ?? currentTheme`。`main.tsx` 当前是 **controlled** 形态（`<ThemeProvider theme={style} mode={themeModeOf(style)} storageKey="sf-desktop-theme">`），即 app  store 出值、provider 写属性、app 也写属性——**同一属性两个写者** |
| 为什么危险 | 一旦按 D-02 把注册名改成 `sf-ironcore` 而 app store 的取值也跟着换成 `sf-*`，app 那次写入会把 `data-theme-style="sf-ironcore"` 打上去，挂点全部不命中（**基线 179 处 / 现态 160 处**，形制 = 属性选择器 `\[data-theme-style\s*=\s*["']?<皮肤名>` 任意引号；「出现次数」口径是 180 → 161，去注释口径 157；三形制净减同为 19 处，全部由 `business` 皮肤删除带走）；而 provider 写的是 `extends`（`ironcore`），两边谁赢取决于 effect 与命令式调用的先后 |
| 本批处置 | 二选一，且**只能选一**（写进 `I-04` 的落地约束）：(a) app store 继续存短名，只在传给 provider 的 `theme` prop 处做 `sf-` 映射，app 的属性写入保留且值不变；(b) 删掉 app 的 `root.dataset.themeStyle` 一行，属性由 provider 独占。推荐 (a)——改动面更小且不改 app 现有测试面。**第二轮现读：已按 (a) 落地**——`apps/desktop/src/renderer/src/main.tsx` 传 `theme={soThemeNameOf(style)}`（映射只在 prop 上），`apps/desktop/src/renderer/src/runtime/services/theme.ts` 的 `root.dataset.themeStyle = styleId` 原样保留且值为短名；app 侧无 `sf-*` 写入挂点的第二个写者 |
| 判据 | AC-06（真浏览器读三皮肤下的 `data-theme-style` 值必须仍是短名，且切换皮肤后该属性只被赋值一次语义） |

## 3. 行为契约缺口的逐条处置（任务书关键事实第 14 条，8 条）

随仓内包退场会消失 9 个测试文件，对应 8 条行为契约。逐条给处置，**不许漏条**；处置类别只有三种：转 app 断言 / 转真机读数 / 明确接受（写明为何可接受）。

| 编号 | 缺口（原仓内测试所锁的行为） | app 侧现状（本轮现读） | 本批处置 | 处置后残余 |
| --- | --- | --- | --- | --- |
| G1 | ThemeProvider 属性写入（三枚 data-* 属性 + 行内 `color-scheme`） | 首轮：无断言。本轮在 `apps/desktop/tests`、`host/tests`、`packages` 全面搜 `applyTheme` / `themeStyleStore` / `themeModeOf`，唯一文件命中是 `apps/desktop/tests/renderer/workspace-view-hydrate-send-dom.test.tsx`，且只在注释里提到 `themeStyles`，**无行为断言**。**第二轮现读**：新增 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx`（6 条用例），其中「I-03 属性握手」那条读 `data-so-theme` / `data-theme-style` / `data-theme-mode` 三枚属性 | **三枚属性半已接**；`color-scheme` 那半在本轮复扫里仍 0 断言（该文件搜 `color-scheme` 命中 0）| 任务书原写「除 ThemeStore 已有 app 侧覆盖外」——本轮复扫不成立，已点名更正（见 §6.2）。残余：`color-scheme` 半未闭环 |
| G2 | storageKey 持久化（写回存储的键名与值形制） | 首轮无断言（同 G1）。**第二轮现读**：同文件的「D-04 旧值映射在读取处完成：存储仍写短名，受控 provider 不写自己的键」一条已锁键名与值形制 | 转 app 断言：切皮肤后读 `localStorage` 两枚键；同时锁「app 传 controlled `theme`，provider 的自管读值路径不被触发」——**已落** | app 与包两套 storageKey（`sf-desktop-theme` vs `spaceforge-react-ui-theme`）并存，属既定事实，只登记不合并 |
| G3 | 跟随系统联动（`prefers-color-scheme` 变化时的响应） | 无断言；jsdom 无媒体查询事件 | 转真机读数：改 OS 明暗档读 `data-theme-mode` | 无自动化锁，属已知裸奔（第二轮不变）。**收口轮（第六轮）**：真机走查记录已由独立验收棒取到，见 `docs/test-evidence/1104-read-legs5.json`／`docs/test-evidence/1104-read-rm.json`／`docs/test-evidence/1104-read-skins-1320.json`／`docs/test-evidence/1104-read-ac28-backdrop.json` 等 legs5／rm／skins／ac28 系列（方案验收 §6）；按 `AC-21` 收口补偿 |
| G4 | 抽屉生命周期（双 rAF、`transitionDuration` / `EXIT_SETTLE`、退场窗口命中） | 首轮无断言（原锁在仓内包，三枚回归见其 `drawer-lifecycle` 测试）。**第二轮现读**：`apps/desktop/tests/renderer/soforge-drawer-patch-dom.test.tsx`（3 条：补丁表文本形制锁 / `main.tsx` 导入序 / 真 DOM 配对 `getComputedStyle(panel).pointerEvents === 'none'` + 遮罩点击不再重复报关闭）已落 | **转 app 断言**（D-01 明令同批补一枚 app 断言，落 `I-18`）——**已落** | 断言锁的是 app 补丁表的声明存在与生效，不锁包的 JS 时序；时序仍靠真机。该文件头自述「jsdom 证不了层叠名次」 |
| G5 | SSR 字节不变（未点名 part 不发 `style` 属性） | app 是 Electron 渲染层，无 SSR 消费方 | **明确接受**：本项目不锁；能力本身由上游自证 | 若将来引入 SSR，需回到 `E-02` 的账上重看（**收口轮定稿**：理由见 `AC-21` 收口补偿——app 是 Electron 渲染层，无 SSR 消费方，本批不锁） |
| G6 | 受控同值早退（`onChange` 同值不再触发） | 无断言（原锁在仓内 `ui/react-ui` 的 utils，且 `docs/CONTRACTS.md` 有对应根因位） | **明确接受并登记（收口轮定稿）**：不转 app 断言；AC-22 已枚举（17 文件／`useState` 111／`value={}` 75／`onChange={}` 67）；旧包受控同值早退是 `docs/CONTRACTS.md` R3 已登记的缺陷根因（设置页原地重选同一档不重新授权宿主位），不是需在 app 侧保留的行为契约，随旧包退场；不为每个受控调用点补断言 | Leader 判「明确接受并登记」；归 `AC-21` 收口补偿 |
| G7 | 键盘 / ARIA 契约（焦点序、`role`、`aria-*` 形制） | 首轮仅剩 `apps/desktop/tests/renderer/free-mode-gate.test.ts` 的源码形状断言，且该断言直读包内部文件（`ui/react-ui/src/components/UiSelect.tsx` 与其 `dist/components/UiSelect.d.ts`，即 `I-26` 要拆的那枚地雷）。**第二轮现读**：两条包内部读取已撤，改指 app 自有源面（同文件现读 `import { … SoSelect … } from 'soforge-design'` 的形状锁），并在注释里明写「照搬形制去指 `node_modules` 内部同样不取（包升级即失效）」 | 拆掉硬依赖后**改指 app 自有可断言物**——**已落**；契约面转真机键盘走查——**收口轮定稿**：真机键盘走查记录在册（Tab 焦点序 `docs/test-evidence/1104-read-ac28-tab.json` 14 步、文档级/面板内 Esc `docs/test-evidence/1104-read-ac28-backdrop.json`），按 `AC-21` 收口补偿 | 三枚黄档调用点（§5.3）里含容器属性透传，ARIA 落点可能随之变，须一并走查。**第二轮新增同族锁**：`soforge-esc-fallback-dom.test.tsx` 的第 ④ 条按目录扫「条件化遮罩关闭」的浮层是否都带文档级 Esc 兜底 |
| G8 | 展示件纯函数（如标签/步骤的类名派生函数） | app 无同名消费方 | **明确接受**：随包退场，不迁 | 若 app 后续要用，按前端对接文档走框架面而非自造（**收口轮定稿**：展示件纯函数 app 无同名消费方，随包退场，不迁；`AC-21` 收口补偿登记） |

> 8 条全覆盖，无「待议」。**第一轮的原话是**：本棒只写文档，上表「转 app 断言」的 4 条本棒均未落测试。**第二轮复算的现态**：该 4 条里 G1 / G2 / G4 已由并行实施棒落到 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx`（6 条）、`soforge-drawer-patch-dom.test.tsx`（3 条），G6 转为「本棒未盘、交 P3 现读」仍开放；另有两条**首轮没有的新面**落了测试：E-09 的文档级兜底（`soforge-esc-fallback-dom.test.tsx`，4 条）与 E-01/I-31 的弹窗注入（`soforge-modal-hit-safe-dom.test.tsx`，3 条）⇒ 新增用例合计 **4 文件 / 16 条**（本棒第二轮原样复跑，RC=0）。**收口轮定稿**：8 条全部闭环；G1／G2／G4 转 app 断言已落；G3／G7 真机走查记录由独立验收取到（legs5／rm／skins／ac28 系列读数件）；G5／G6／G8 明确接受（理由见各行与 `AC-21` 收口补偿）；G6 由 `AC-22` 枚举后明确接受并登记。

## 4. tier③ 与仓内实现的边界

### 4.1 哪些是临时品（框架补齐后必须回收）

| 临时品 | 落点 | 回收触发 | 回收动作 | 第二轮现态（本棒现读） |
| --- | --- | --- | --- | --- |
| 抽屉点穿补丁表 | app 侧新增的一张补丁样式表（`I-18`） | `E-01`（drawer 补 part map）或上游把 `pointer-events` 落到面板 | 整文件删除 + app 断言改指 `classNames` 注入 | **已落**：`apps/desktop/src/renderer/src/styles/soforge-patch.css`，实测 3,624 字节 / 51 个换行 / 4 条规则块 / `!important` 字面 2 处（去注释 0）/ `@layer` 字面 3 处（去注释 0）；截至本轮 untracked |
| 弹窗点穿兜底 | app 自有钩子类 `.sf-modal-hit-safe` 打在 `SoModal` 的 `classNames.overlay` 上（`I-31`） | 同 `E-01` 的上游侧等价物：包把 closed 态命中测试从遮罩挪到面板，或给出遮罩默认注入口（`E-02`） | 删两条 app 规则 + 10 处调用点的 `classNames` 注入可保留（它同时是布局钩子，不必回滚） | **已落且是 tier①**：现读 `<SoModal` 出现 10 处、带 `overlay` 钩子注入 10 处（10 / 10，宽松正则口径）；补丁表内两条弹窗规则只命中 `.sf-modal-hit-safe`，**不含** `.so-modal-overlay[data-state='closed']` 这类包档名压制 |
| 遮罩 Esc 的 app 文档级兜底 | `SettingsModelPanel.tsx` 的 `document.addEventListener('keydown', …)` | `E-09`（上游给 `escapeScope` 之类的挂点选择） | 删监听，改由包侧 scope 承担 | **已落且被锁**：`soforge-esc-fallback-dom.test.tsx` 4 条（含"每处条件化遮罩关闭的浮层都要有文档级兜底"的扫描式锁） |
| 未注册主题的 app 侧守卫 | 开发期一次性断言（首轮记 `Q-03`） | `E-05`（上游校验/告警） | 删守卫 | **已落**：`theme-definitions.ts` 的 `assertThemeSurface`（三查：皮肤未注册 / 注册名撞包保留名 / `extends` 缺签样表；一次性开关 + `resetThemeSurfaceGuard`）+ `soforge-theme-dom.test.tsx` 里「三条判据各自能变红、且整体只跑一次」那条 |
| 逐组件文案注入 + 包 locale 桥 | app 侧 locale 适配层（`I-28`） | `E-04`（补语言档位或 missing 探针） | 删注入表、删桥模块、摘掉 `LocaleProvider`，改由包 locale 出 | 六语实名见实施方案 §7 速记。**第四轮现态**：app 已挂 `LocaleProvider`（`main.tsx` 的 `DesktopRoot`，`ThemeProvider` 内层，全仓 1 处）并新增桥 `runtime/services/soforge-locale.ts`（六档闭集映射，四档显式落中文）⇒ 回收面比首轮宽；**第二轮更正**：首轮把第六语写作 `es-ES`，实测是 `de-DE`（§6.2b） |
| `is-*` 形制映射表 | 实施方案 §5（本文档不重复维护） | `E-07`（上游出状态矩阵文档） | 以上游表为准，本表归档 | 不变 |

### 4.2 哪些不是临时品（长期留在项目内，别误当债追）

| 面 | 为何长期 |
| --- | --- |
| app 自有 `--brand-*` / `--color-*` / `--logo-*` 令牌体系（`applyTheme` 逐枚 `setProperty` 铺的行内令牌） | 服务 app 自己的界面骨架，包不认也不需要认（`Q-02` 双轨并存）。**第二轮现读**：app 六表 `--brand-*` 声明唯一 42 枚、被引用唯一 18 枚 / 引用 261 处（两口径，见实施方案 §5 的 `I-05` 成因块） |
| A 组改名后留下的跨页统一覆写 | 受 `E-02` 阻塞，在框架给出全局注入口之前，未分层宿主样式是**正解**而非妥协。**第二轮现读**：包档名形制的覆写在 app 六表里 70 枚 / 241 处 |
| C 组 app 自有 `ui-*` 与自绘件 | 与包无关的 app 资产，只在 `I-10` 里受"禁改"保护（第二轮复算唯一枚数 87 不变） |
| 脏态表单的「`Esc` 直接丢弃」（1104 `Q-08`，第四轮新增） | 既不是本批欠的债、也不是换包引入：`SettingsModelPanel.tsx` 的 `closeForm()` 注释自陈「关闭一律直接丢弃…不弹二次确认」，本批对该文件 `git diff --numstat 8ce3198 HEAD` = +23/−21 且非改名/非注释行 **0 行**。它是 `E-09` 那条 app 文档级兜底的**副作用面**——兜底把键盘通道接通，也一并接通了丢弃路径。处置（补确认还是接受）另批拍板，编号见需求清单 §8.2 `Q-08`，判据面见方案验收 `AC-28` 的第四轮更正 |

### 4.3 判定口径（防止回收漏项）

一条 tier③ 记录合格，必须同时有：包侧实测（不是措辞转述）+ app 落点文件 + 建议 API 形制 + 回收动作。§4 的 10 条（第二轮补 `E-09`、`E-10`）按此标准自评：全部四项齐；其中 `E-03`、`E-06`、`E-08` 的回收动作依赖上游是否接受形制，若上游拒绝，则永久转 §4.2 的长期面——**这条转向本身要在批次收尾时显式写一次**，否则临时品会以"待回收"名义长期挂着。**第四轮更正**：`E-08` 的诉求由首轮的「表格无行点击语义」收窄为「给可点行一个可覆写的行级钩子」——包侧 `onRowClick` / `tabIndex` / Enter 与空格 / `.so-table__row:focus-visible` 逐条实测在场（证据与复算脚本见实施方案 §4 该行），原定性不成立；条目数不变，仍十条。

**`E-01` 与 `E-10` 的关系（第二轮必须点破，否则回收会漏）**：两条都指抽屉，但诉求不同轴。`E-01` 要的是**行为**——closed 态的命中测试从遮罩移到面板（包侧现读 `.so-drawer-overlay[data-state='closed']{pointer-events:none}` 挂在遮罩上）；`E-10` 要的是**能力面**——`SoDrawer` 根本没有 part map。代码级成因（本棒第二轮直读 `node_modules/soforge-design/dist/components/`）：`SoModal.js` 的遮罩节点是 `cx("so-modal-overlay", classNames?.overlay)`，所以 app 能把自有钩子类投到遮罩上（`I-31` 走 tier① 全靠这一句）；`SoDrawer.js` 的 `className` 是并进**面板**节点（`cx("so-drawer", size==='large' && …, className)`），遮罩节点只吃硬编码 `"so-drawer-overlay"`、不吃 `className` 也不吃 `classNames` ⇒ 抽屉侧除包档名压制外**没有任何注入通道**，同一条缺陷只能落 tier②。回收 `E-10` 前，`soforge-patch.css` 的抽屉两条删不掉；只回收 `E-01` 则抽屉行为修好但补丁表仍需保留到 `E-10`。

## 5. 其余静默面与需复核项（任务书关键事实 3、5、11、12、13 与签名变化）

### 5.1 已成多余的覆写（第 3 条）

包把一批原先写在行内样式里的布局搬进了样式表（select control 的 `position: relative`、clear 按钮定位、option body 的 flex column、menu 的 `max-width`、date picker 月历与时间行）。后果：**app 侧原先为压内联样式而写的那类规则可能已成多余**——这类"变多余"同样是静默的（删不删都不报错）。

| 处置 | 内容 |
| --- | --- |
| 本批 | 不主动删（与 `Q-01` 同批裁决）。理由：判"多余"需要真浏览器逐节点比对，误删的返工成本高于留着 |
| 交付 | 实施方案 `I-13` 的分桶数（不可达 533 行）里已含这批候选，按族可查 |

### 5.2 测试环境的能力边界（第 5 条）

jsdom 25.0.1 不解析 `@layer`（报 `Could not parse CSS stylesheet`、返回 null sheet），包自家套件靠"剥掉包裹行 + 结构校"绕过。⇒ **本批任何层叠结论都不允许由 `npm test` 绿来背书**。已落成方案验收 §2.0 的手段限制条款（AC-17、AC-18），并在前端对接文档写成硬规矩（`FE-09`）。

### 5.3 签名变化 9 处与 3 处黄档（第 1、2 条相关）

| 项 | 结论 |
| --- | --- |
| 签名方向 | 9 处变化（闭合接口转 HTMLAttributes 透传、必填转可选、`SoTable` 泛型放宽、`key`/`dataIndex` 至少一枚）——**均朝兼容方向**，typecheck 不会红 |
| 72 处 prop 调用 | 69 绿 / 3 黄 / 0 红。三枚黄：`workspace/ArchiveUploadModal.tsx` 与 `workspace/WorkspaceEditModal.tsx`（modal 内部手写 `ui-modal__header` 一族，落 `I-12`）、`ui/PluginsPanel.tsx`（`SoSelectProps` 现在 extends 全量 `HTMLAttributes<HTMLDivElement>`，`style` / `data-*` / 原生事件从"不透传"变"透传到根 div"） |
| 为何仍要复核 | "朝兼容方向"意味着**编译器不报错**，落点变化只能由读数发现。PluginsPanel 那处本轮判定"实际不触发（该处未传 `style`）"，但透传面扩大后，任何后续给 select 传 `style` 的写法都会改到根节点而非外层——写进前端对接文档（`FE-06`） |
| `SoModal` props | 本轮实测在场：`showFooter` / `showClose` / `closeOnEsc` / `closeOnBackdrop` / `confirmLoading` / `confirmDisabled` / `footer` / `confirmText` / `cancelText` / `onOpenChange`（无 `onClose`，包注释明说 `onOpenChange` 覆盖全部关闭通道）⇒ app 现有 modal 用法无需改写语义 |

### 5.4 依赖与边界脚本（第 12、13 条）

| 项 | 结论 | 处置（含第二轮现态） |
| --- | --- | --- |
| 版本共存 | `lucide-react` 0.468.0、`@floating-ui/react` 0.27.20、`react` 19.3.1 均落在包声明区间内 → 不引第二副本、不顶版本 | **第二轮现跑 `npm ls lucide-react @floating-ui/react`**：两枚各 1 份，且都只挂在 `soforge-design@0.3.0` 之下（app 未直连）。另核 `apps/desktop/package.json` 只声明 `soforge-design: ^0.3.0`、源面 `from 'lucide-react'` 命中 0 文件 ⇒ **无幽灵依赖** |
| 包边界脚本 | `scripts/check-package-boundaries.mjs` 的 private 判定是按 `@soforge/harness-` 前缀，**没有 `react-ui` 功能分支**，只有注释提到 | **原口径「改 3 处注释即可」，现复算为「注释 4 处 + 通过提示文本 1 句」**。成因：首轮只数了规则块里的两处与函数 docstring 一处，漏了 `checkPackage` 内那行 `// Q-01：… react-ui 是待发布组件库` 的行注释；而末节 `console.log('包边界检查通过：packages/* 与 ui/* 无 electron 引用…')` 是**输出文本不是注释**，不改就会在包删净后仍报"ui/* 已检查"的假面。**第二轮现读：5 处全部已改**，判定逻辑未动（`UI_DIR` 常量与两处遍历按 `existsSync` 守卫原样保留），改后 `grep -n react-ui` 剩 3 处、全在注释里 |
| 测试地雷 | `apps/desktop/tests/renderer/free-mode-gate.test.ts` 两处 `readFileSync` 直读仓内包文件，其一把 `.gitignore` 排除的本机产物当被测面 → **删包即 ENOENT** | `I-26`：改判据，禁止照搬形制去指 `node_modules`。**第二轮现读：已落**——两条包内部读取撤除，改指 app 自有源面，并在注释里明写「照搬形制去指 `node_modules` 内部同样不取（包升级即失效）」 |
| workspace 脚本 | 根 `package.json` 的 `dev` / `preview` / `build:playground` / `test:watch` 四条指向该包 | 删后入参悬空 → `I-29`，处置授权待 `Q-05`。**第二轮现读：四条已删**，`workspaces` 由 `["apps/*","packages/*","ui/*"]` 收成 `["apps/*","packages/*"]`（`git diff 8ce3198 -- package.json` 现读 6 删 1 改）；余下 `dev:desktop` / `build` / `test` / `typecheck` 不带该 workspace 入参，不受牵连 |

## 6. 汇总

### 6.1 预计 app CSS 行数变化（口径见实施方案 §2.3）

| 行 | 方向 | 物理行 | 备注 |
| --- | --- | --- | --- |
| `I-06` business 删除 | − | 116 | 本轮现读，唯一带硬数的减项 |
| `I-14` inert `is-*` 改写 | − | 60 ~ 75 | 含 `is-soft` 两条保留 |
| `I-15` 表格族抬成 prop | − | 14 ~ 18 | 本批样板，唯一"抬到 tier① 并删 CSS"的实例 |
| `I-18` 抽屉补丁 | + | 8 ~ 12 | 唯一新增块。**第二轮现读**：新增的是**一张表** `soforge-patch.css`，51 个换行 / 52 段，其中声明行 4（抽屉腿 2 + 弹窗腿 2，见 `I-31`），注释行 35 —— 首轮把"整文件"当"声明块"估，方向对、量级错 |
| `I-17` 弹层 z 抬成令牌（可选） | − | 12 ~ 16 | 待 `Q-06`；不拍则 ±0 |
| `I-13` 不可达覆写清理（可选） | − | 533 | 待 `Q-01`；本批默认不删 |
| 改名类（`I-08`~`I-12`） | ±0 | — | 只换前缀与形制，不增删规则 |
| **合计（默认档）** | − | **−178 ~ −201** | 不含 `Q-01` / `Q-06` 两条可选 |
| **合计（含 `Q-01` 与 `Q-06`）** | − | **−723 ~ −750** | 需先拍 `Q-01` |

> 数字纪律：本表只有 116 是本棒实测值，其余是**区间估算**。实施棒不得按本表核账，须以自己的现读 diff 为准；本表的作用是给出"这件事会动多少"的量级，避免"感觉不多"。

**第二轮实测与差额归因（原口径 −178 ~ −201 保留，不抹）**：

| 读数 | 值 | 口径 |
| --- | --- | --- |
| 五表净变化 | **−109 物理行** | `git diff --numstat 8ce3198 -- apps/desktop/src/renderer/src/styles` 里五张在册表相加（desktop 58+/58−、theme 0+/27−、ui-kit 126+/208−、website 26+/26−、workspace 68+/68−） |
| 新增补丁表 | 51 个换行 / 3,624 字节 / 4 条规则块 | `split('\n')` 口径是 52 段；该文件 untracked，numstat 取不到 |
| 六表目录净变化 | **−58 行** | 上一行按整文件新增计入 |
| 与首轮区间的差额 | 五表口径少 **69 ~ 92** 行；六表口径少 **120 ~ 143** 行 | 区间 −178~−201 减去实测 |

**差额成因（本棒判定，三条都成立）**：① `I-14` 的 `is-*` 改写首轮估 60~75 行减项，实际多为**同行形制替换**（`is-x` → `[data-state]` / `:not()`），只改字符不改行数；② `I-15` 表格族抬 prop 首轮估 14~18 行，实际抬的是**取值**而非规则删除（`I-15` 是本批唯一"抬到 tier① 并删 CSS"的样板，但删的量比估的小）；③ 首轮没给"改名类 ±0"留出 ui-kit 表内部的重排余量，实测 ui-kit 反而 −82。**结论不受影响**：本表量级用途不变，核账一律以实施棒自己的 numstat 为准（同 §6.1 数字纪律）。

### 6.2 对任务书表述的点名更正（本棒现读）

| 任务书原值 | 本棒现读 | 是否影响结论 |
| --- | --- | --- |
| `data-theme-style` 共 180 处（website.css 59） | **179 处**（website.css 58；按值分 ironcore 122 / nexus 24 / daylight 14 / business 19） | 不影响"属性名不断"的结论，只影响分母 |
| `SoSelect` 有 17 个 part 键 | **16 个** | 不影响 tier① 成立，影响"parts 总数 50"这个数 |
| npm drawer 有 13 条规则 | 按"选择器 + 声明块"解析到 **12 条**独立成块（另 2 枚 drawer 选择器并入 reduce-motion 段的 21 枚共享列表） | 不影响归级：`I-18` 的依据是 `pointer-events` 只挂遮罩、未落面板，本轮已逐字复现 |
| 除 ThemeStore 已有 app 侧覆盖外，前六条缺口 0 覆盖 | **app 侧无任何 theme 行为测试**（本轮全仓搜 `applyTheme` / `themeStyleStore` / `themeModeOf`，唯一命中文件仅在注释里提及 `themeStyles`）⇒ G1/G2/G3 覆盖同为 0 | **影响处置**：G1、G2 必须真补 app 断言，不能当作"已有覆盖"略过 |
| 仓内旧包写三枚属性（含 `data-ui-theme`） | app 五表 `data-ui-theme` 0 命中，确认无挂点（`I-07`） | 无影响，已登记死面 |
| 主题模块在 `apps/desktop/src/renderer/src/theme.ts` | 真路径是 `apps/desktop/src/renderer/src/runtime/services/theme.ts`；另有 9 行 re-export 门面 `apps/desktop/src/renderer/src/services/theme.ts` | **影响引用锚**，本批文档已全部改用真路径 |

### 6.2b 第二轮点名更正（任务书给定事实 + 本棒首轮结论 + 并行棒报告，逐条现读）

| 被更正的原值 | 第二轮现读 | 落点 |
| --- | --- | --- |
| 任务书：`SoModal.js` 遮罩上**没绑关闭** | **不成立**。`node_modules/soforge-design/dist/components/SoModal.js` 的遮罩节点是 `onClick: (event) => { if (event.target === event.currentTarget && closeOnBackdrop) requestClose(); }`，`closeOnBackdrop` 默认 `true` ⇒ 遮罩关闭通道在场。**症状因此要改名**：不是"遮罩关闭失效"，而是"**退场窗口穿点到背层**"（closed 态遮罩被包 CSS 置 `pointer-events:none`，鼠标落空穿透到背层节点） | 实施方案 `I-31` / `E-01` 叙述；方案验收 AC-10、AC-27 |
| 首轮：包侧 `pointer-events` **6 处** | **8 条规则块**（`node -e` 按「选择器+声明块」枚举 `styles.css` 内含 `pointer-events` 的块）：nexus / ironcore 各一条 `so-button--primary::after`、`so-checkbox__native`、`so-tooltip`、`so-message-host`、`so-message`、以及 closed 态的 `.so-modal-overlay` 与 `.so-drawer-overlay` 两条。**成因**：首轮按声明行粗扫，漏了按钮 `::after` 那两段主题档 | 实施方案 §7 命令 4（已写成可复跑判据）；需求清单 §9.3b |
| 首轮：`I-05` 钉回面「**43 枚**」 | **取不出 43**。两条静态口径各自复算：单档 `:root` 口径字面不等 16 枚 / 观感不等 12 枚；皮肤档合成口径字面不等 74 条 / 观感不等 63 条 / 唯一 30 枚。落码事实是 **13 枚唯一 / 20 条声明**（ironcore 5 / nexus 6 / daylight 9） | 实施方案 `I-05` 三口径行；需求清单 `Q-07`；方案验收 AC-07 |
| 首轮：六语实名含 `es-ES` | 第六语实名是 **`de-DE`**（`node -e` 读包 `locale.js` 的导出键集 + app `i18n` 表） | 实施方案 `I-28`；前端对接文档 |
| 首轮 A-03：「`ui-modal__close` 一族**半套失样式**」 | **推翻**。`ui-modal__close` 属 C 组 app 自有类（app 自己生产、自己上色），不是包档名失配；包侧关闭按钮是 `SoModalPart.close` 且包默认 `showClose = true`，app 在 **5 处 / 5 个文件**显式传 `showClose={false}` 才没有包按钮 | 需求清单 A-03 行（已按推翻改写）；方案验收 AC-13 |
| 首轮：`--brand-*` 「261 处 / **42 枚唯一**」 | 口径混用：**261 是引用处数**（六表、字面口径），被引用唯一 **18 枚**；42 枚是**声明**唯一枚数（`--brand-*\s*:`）。两数不可同报 | 实施方案 `I-05` 成因块 |
| 首轮：「app 另有 **79 条**规则直接给包组件族声明背景或文字色」 | **复算不出 79**。可复算的三条：95 条（选择器含 `.so-` 子串 + 声明块含 `color`/`background` 字样）/ **89 条**（属性名严格锚 `background\|background-color\|color`）/ 40 条（89 条里取值来自 `var(--brand-*` 或 `var(--color-status-*`） | 实施方案 `I-05` 成因块（已换成 89 口径） |
| 首轮：包「`--so-color-text` **96** 条规则」 | 96 是 `--so-color-text*` **族合计**（`-text` 36 + `-secondary` 34 + `-tertiary` 26）；单枚 36 条。同表现读：包 `styles.css` 消费去重令牌 **58 枚** | 实施方案 `I-05` 残余块 |
| 首轮：本仓「**15 张**样式表 `@layer` 命中 0 处」 | 第二轮磁盘 **13 张**（`git ls-files *.css` 仍列 15，差值是 `ui/react-ui` 2 张已删未提交；另有 1 张 untracked 补丁表）；`@layer` 字面 **3 处**、声明 **0 处**，3 处命中全在 `soforge-patch.css` 的注释句里 | 本文档 §2.1 |
| 本棒首轮自述「净变化 −178 ~ −201 行」 | 实测五表 −109 / 六表 −58，差额与成因见 §6.1 第二轮块 | 本文档 §6.1 |
| **本棒本轮自己的缺陷**：中途把挂点数改记为「161 处 / 基线复算 180，取不出 179」 | 该次改写**是本轮缺陷，已复原**：179 → 160 是属性选择器形制口径的**正确读数**（本棒第二轮原样复跑实施方案 §7 命令 3 复现 160）；180 → 161 是「出现次数」口径，去注释是 157；三形制净减同为 **19 处**。**成因**：换口径未标口径名，进而误判首轮读数失真 | 实施方案 §2.4 / `I-03` / §3.2、方案验收 §1.2b / AC-06（均已复原并写明自纠） |

### 6.2c 收口轮点名更正（第五轮 · 本棒现读）

| # | 被更正的原句（在册面与出处） | 原句说了什么 | 本棒现读 | 定性 |
| --- | --- | --- | --- | --- |
| 1 | `bc501d9` 提交说明（提交正文，按仓规不可改）里为「旧谓词锁改写」给的动机句 | 该句的原文是「旧包类名谓词原先跑在含注释的补丁原文上，表头注释合法提到旧包路径即造成假红」，据此把谓词改成对剔注后的正文取形制 | 两点本棒现读：① 补丁表 `apps/desktop/src/renderer/src/styles/soforge-patch.css` 在 `a4ab55b`／`bc501d9`／HEAD（即 `3dfc76c`）／工作树**四处逐字节相同**（3,624 字节 / 51 个换行 / md5 `7ed1c043017aa3acb50b3582b9b3f607`）⇒ 该文件自第四轮起没动过；② 表内**确有**一处旧包路径字面，位置在该文件 21–26 行那条规则的注释里（24 行的 `ui/react-ui`，注释而非选择器）——**但该文件真正的表头注释（1–19 行）里没有旧形制字面**，故提交说明点名的「表头注释」位置也不准；「谓词再放宽就会误报」这一**脆弱性**仍成立 | **「当时已造成假红」缺证据**：用户实测旧谓词对这张干净表命中 **null**，即从未红过（复算入口见方案验收 §1.2d「减动效与补丁表面」行）。故定性为脆弱性、不是已发生的假红，动机句失效；改写方向仍对（窄化谓词 + `EXPECTED_PIN_NAMES` 式名单锁）。提交说明不改，更正落本表与下一枚提交说明 |
| 2 | 方案验收 `AC-14` 的判据句（第四轮写下） | 「全仓现存 7 处都在 1104 四篇文档的叙述里，不计代码面」 | 本棒用 `git show 3dfc76c:` 复算**同一谓词**已得 **4 文件 / 9 处**（方案验收 3 / 实施方案 2 / 方案评估 2 / 需求清单 2）；含 `docs/test-evidence/` 取证件则 **12 文件 / 53 处**；代码面与包 dist 恒 **0** | **写下当时即已失真**（属第四轮本棒的自引用漂移，不是后续批次改动造成的过期）。两种口径已在 `AC-14` 行与方案验收 §1.2c 并列登记；该计数此后一律现读、不作固定数 |
| 3 | 需求清单 §8.2 `Q-07` 的「缺口 23 枚（ironcore 23 / nexus 22 / daylight 0）」 | 用「逐皮肤观感不等枚数 − 该皮肤钉回枚数」推出缺口，并把 `--so-focus-ring` 计在 nexus 已钉枚里 | 该减法与 `I-05`② 的集合关系不符：② 比的是「基线合成值 vs 包 `getPresetVars(skin)` 返回值」，本棒实测 `getPresetVars('nexus')` 的返回集里**没有** `--so-focus-ring`（基线 nexus 侧值是 `#b45309`）⇒ 差集 63 条 / 30 枚**不随摘钉变化**；且第四轮自己的数也凑不齐（nexus 观感不等 26 − 钉 6 = 20，写下的是 22） | **不改写 `Q-07` 的拍板口径**（用户未裁该条），只在需求清单 `Q-07`／`Q-09` 两行按现读标出「缺口枚数不可由该式推出、须现读」，并把 `Q-09` 收口。这是本棒对本系列文档的一处口径批评，**不是新增失败项** |

### 6.3 落码后复评（第二轮新增）

首轮这份评估是"方案能不能做"；第二轮改成"做完之后，原结论还有几条成立"。逐条给判定：

| 首轮结论 | 第二轮判定 | 证据 |
| --- | --- | --- |
| 可行性成立（硬缺口 0 枚、A 组改名 66/66 可命中） | **成立且已兑现** | A 组包类名现读残留 0 枚 / 0 处；`ui/` 目录磁盘已无、66 枚在册文件全部 ` D`（未提交） |
| 三条硬约束（测试证不了层叠 / `!important` 与 `@layer` 静默 / 框架缺口不由本项目修） | **三条都仍然成立**，且第 2 条要加一句：连"新增的补丁表自己不分层"也只能靠文本形制锁 + 真机读数，jsdom 层证不了 | 补丁表 `@layer` 字面 3 处全在注释、声明 0 处；`soforge-drawer-patch-dom.test.tsx` 文件头自述该限制 |
| 净减 −178 ~ −201 行 | **量级偏差已被实测取代**：五表 −109、六表 −58 | §6.1 第二轮块 |
| 「`E-01` 抽屉 parts 是阻塞项」 | **成立，且比首轮判断更硬**：抽屉侧不只是缺 part map，遮罩节点连 `className` 都不吃（`E-10`），所以 tier① 路线在抽屉上**根本不存在** | §4.3 的代码级成因 |
| 「弹窗侧同样只能走 tier②」 | **推翻**：`SoModalPart.overlay` 在场，弹窗侧走 tier①（`I-31`），已落 10 / 10 注入点 | §4.1 第二行；方案验收 AC-27 |
| 「静默轴 3 条」 | **4 条**（§2.4 双写面），且第二轮已复算 (a) 路线按预测落地、未出现 `sf-*` 双写 | §2.4 第二轮现读 |

**本轮新查出、首轮未登记的一面（不新增编号，归 `E-04` / `E-08` / `I-28` 账下）**：包的文案是**内置两档 + 整包替换**——`dist/locale.js` 里有 `zhCN` 与 `enUS` 两枚表（第二轮现读各 63 键、键集逐字相同），缺省 `{locale:"zh-CN", strings: zhCN}`；`LocaleProvider` 接的是整枚 locale 对象而非键名，`defineLocale` 的回落基座是 `zhCN`（自定义档漏键露中文）。**第四轮更正**：本仓 `LocaleProvider` 现读 **1 处挂载**（`apps/desktop/src/renderer/src/main.tsx` 的 `DesktopRoot`，套在 `ThemeProvider` 内层），首轮与第二轮写的「0 处挂载」已过期；locale 由新增桥 `runtime/services/soforge-locale.ts` 的 `useSoforgeLocale()` 供。`i18n.ts` 本批仍未被改动（`git diff --numstat 8ce3198 HEAD` 对该文件为空）。统一口径改成一句：**挂 provider 之前六档界面的包自绘文字全中文；挂上之后只有 `en-US` 转英文，`zh-TW` / `ja-JP` / `ko-KR` / `de-DE` 四档仍中文**（用户裁定本批不补表，四档在桥里显式落 `zhCN`，不是 `default:` 兜的）。app 现在的做法是**逐调用点传 props**（`confirmText` / `cancelText` 各 3 处、`placeholder={t(` 39 处），所以只有 app 显式传了的键跟手换语；没传的一律回落 `zhCN`。可复现实例：`<SoModal` 10 个文件里 **6 个未传 `showClose={false}`**，那 6 处的关闭按钮无障碍名走包内置 `closeModal`（「关闭弹窗」）；抽屉侧同理走 `closeDrawer`。更要紧的是 app 六语里有 **4 档**（`zh-TW`、`ja-JP`、`ko-KR`、`de-DE`）**在包侧没有对应内置档**，即便挂 provider 也得自带全表。⇒ 非中文档位下这是**读屏可见、像素不可见**的缺陷，`check:docs` / `typecheck` / `vitest` 三层全不响。**建议的处置已拍板并部分落码**：接 `LocaleProvider` 只做「先拿包内置两档」这一步（`en-US` 转英文），四档表本批不补 ⇒ 缺口从「六档全中文」收窄为「四档仍中文」，仍属**读屏可见、像素不可见**。app 六语目录本身齐备（`zh-CN`、`zh-TW`、`en-US`、`ja-JP`、`ko-KR`、`de-DE`），补表动作留给包侧 `E-04` 或新一批。**本棒自纠一条**：这段的第一版把包侧写成「只内置一枚 `zh-CN` 表」，成因是拿 `[a-z]{2}-[A-Z]{2}` 的字面正则数 locale 码（常量名是驼峰 `enUS`，不含连字符码，故漏检）；已按 `dist/locale.js` 的 `const` 表直读改写为"两档 63 键"——这条正是 `FE-18` 讲的"探针形制决定读数"。

**批次收尾时必须显式写一次的三件事**（承接 §4.3）：① `E-03` / `E-06` / `E-08` 若上游拒绝形制，要当场改判为 §4.2 长期面；② 未提交的 66 枚删除 + 4 张新测试 + 1 张补丁表要落一次提交——**第四轮已落**：`e4fd217`（整包替换，含 `ui/` 下 66 枚删除）与 `a4ab55b`（`I-28` 文案档位），可逆基线是 `8ce3198`；工作树剩 `theme-definitions.ts` 与两枚测试的注释/断言增补未提交；③ 真机半（AC-07 / AC-12 / AC-13 / AC-17 / AC-28 等）一条都没跑，验收面目前只有静态半。**收口轮（第五轮）把这三句的现态写清**：① 之后又落了 `bc501d9`（第四轮卫生项）与 `3dfc76c`（第四轮文档面），本句列的两枚提交不是全数；② 本棒 1104 侧工作树恰 **2 枚 `M`**（复算须按路径限定：`git status --porcelain -- apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts apps/desktop/tests/renderer/soforge-theme-dom.test.tsx`）——前者摘掉 `Q-09` 那枚钉，后者补 `EXPECTED_PIN_NAMES` 名单锁与新增那条「钉值名单锁」用例，两枚均已随本批第五轮提交入库（取数时点尚未提交）。**收口轮收尾再读时整目录口径已变**：`git status --porcelain -- apps/desktop` 现读 **10 枚 `M` ＋ 4 枚未跟踪**，多出的 8 枚属并发的 1105「会话模式落地」批（`apps/desktop/src/renderer/src/components/SettingsScreen.tsx` 11/0、六语 `apps/desktop/src/renderer/src/locales/<locale>/desktop.json` 各 25/0、`apps/desktop/tests/renderer/settings-modes-retired.test.tsx` 27/0；未跟踪 4 枚为 `apps/desktop/src/shared/sessionModes.ts`、`apps/desktop/src/renderer/src/components/settings/SettingsSessionModesPanel.tsx`、`apps/desktop/tests/domain/session-modes-groups.test.ts`、`apps/desktop/tests/renderer/settings-session-modes-dom.test.tsx`）⇒ 凡拿整目录 `--porcelain`／`--numstat` 当本批增量的判据都失效，须改成按路径限定后现读；③ 真机半后续已由独立验收棒起机逐条判定（读数在其报告里在册），本句记的是本棒自身边界，**不得读成整批未执行**；其中三条腿（`AC-13` 无效值半、`AC-17` 迁出前比对半、`AC-26` 的 `I-15` 行）自收口轮起标 **客观不可执行**，既不待补跑、也不已验，见方案验收 §1.1b。**收口轮定稿**：批次已收口（2026-12-15 Leader 范围放行）；除本次收口轮修改的 6 份文档（1104 五件套与 `docs/news/03-项目全新规划与需求版本迭代.md`，待入库）与未入库取证文件外，1104 代码／测试侧无未提交改动；未入库取证件含 unpin 复验第六轮 5 件（`docs/test-evidence/1104-probe-post-unpin-skins.cjs`、`docs/test-evidence/1104-read-post-unpin-skins-1320.json`、`docs/test-evidence/1104-read-post-unpin-skins-1024.json`、`docs/test-evidence/1104-static-ac07-post-unpin.cjs`、`docs/test-evidence/1104-static-ac07-post-unpin.json`）与独立验收第六轮 5 件（`docs/test-evidence/1104-closure-gate-rc.tsv`、`docs/test-evidence/1104-closure-gate-detail.json`、`docs/test-evidence/1104-closure-gate-run.cjs`、`docs/test-evidence/1104-closure-doc-verify.cjs`、`docs/test-evidence/1104-closure-doc-verify.json`），均未入库、只读不改（以盘面现读为准）；`E-01`~`E-10` 回收触发维持 §4。

### 6.4 收口轮（第六轮）补偿：AC-20 提交拆分与净减、AC-21 接受理由

> 本节为 2026-12-15 收口轮（第六轮）落盘的补偿说明，供方案验收 §6 与 `AC-20`／`AC-21` 引用；不重写已推送历史、不 force push。

**AC-20（提交拆分与净减说明）**

| 面（均 `apps/desktop/src/renderer/src/styles`） | 对基线 `8ce3198` 的 numstat | 备注 |
| --- | --- | --- |
| `desktop.css` | 58+ / 58− | 五表之一 |
| `theme.css` | 0+ / 27− | 五表之一（整文件清退） |
| `ui-kit.css` | 126+ / 208− | 五表之一 |
| `website.css` | 26+ / 26− | 五表之一 |
| `workspace.css` | 68+ / 68− | 五表之一 |
| 五表合计 | **278+ / 387−** | 净 **−109** |
| `soforge-patch.css`（新表） | 51+ / 0− | 51 行（3,624 字节、md5 `7ed1c043017aa3acb50b3582b9b3f607`、4 条规则块） |
| 六表合计 | **329+ / 387−** | 净 **−58** |

- 复算命令：`git diff --numstat 8ce3198 HEAD -- apps/desktop/src/renderer/src/styles`（读数如上）；替代口径 `git show --numstat e4fd217 -- apps/desktop/src/renderer/src/styles` = 同一组 6 文件（＋329／−387，净 −58）。
- 与本文 §6.1 区间估算（口径见实施方案 §2.3；净 −178~−201）之差为估算口径：区间估算按整包删除的体量外推，未按本批实际仅删除 `business` 整块与挂点改写后的实测记账；实测以本表为准（方案验收 `AC-25` 同数）。
- 提交拆分（实际形态）：`e4fd217`（整包替换，含五表迁移与 `business` 删除）／`a4ab55b`（文案）／`bc501d9`（卫生项）／`3dfc76c`（文档面）＋收口提交 `8a2bb94`（`Q-09` 摘钉与 `EXPECTED_PIN_NAMES` 名单锁）等；styles 面全部落在 `e4fd217`。
- 偏差登记：`P5` 原字面「单独一次提交、不与其他改动混写」未逐字成立；该拆分已推送，重写历史不成比例，**登记为已接受的提交形态偏差**（补偿随本文与方案验收 §6 写入）。
- `AC-20` 判定：**通过（收口文档补偿）**。

**AC-21（G5／G6／G8 接受理由与 G3／G7 真机走查记录引用）**

- **G5**：app 是 Electron 渲染层，无 SSR 消费方，本批不锁，明确接受。
- **G6**：`AC-22` 已枚举（17 文件／`useState` 111／`value={}` 75／`onChange={}` 67）；Leader 判「明确接受并登记」——旧包的受控同值早退是 `docs/CONTRACTS.md` R3 已登记的缺陷根因（设置页原地重选同一档不重新授权宿主位），不是需在 app 侧保留的行为契约，随旧包退场；不为每个受控调用点补断言。
- **G8**：展示件纯函数 app 无同名消费方，随包退场，不迁。
- **G3**：转真机走查；走查记录见独立验收读数（legs5／rm／skins／ac28 系列：`docs/test-evidence/1104-read-legs5.json`、`docs/test-evidence/1104-read-rm.json`、`docs/test-evidence/1104-read-rm3.json`、`docs/test-evidence/1104-read-skins-1320.json`、`docs/test-evidence/1104-read-skins-1024.json`、`docs/test-evidence/1104-read-ac28-backdrop.json`、`docs/test-evidence/1104-read-ac28-tab.json`）。
- **G7**：转真机键盘走查；走查记录见独立验收读数 `docs/test-evidence/1104-read-ac28-tab.json`（Tab 焦点序 14 步、`atBody:false`）与 `docs/test-evidence/1104-read-ac28-backdrop.json`（文档级 Esc 与面板内 Esc 关闭）。
- `AC-21` 判定：**通过（收口文档补偿）**。

## 7. 待拍板与结论

| 项 | 内容 |
| --- | --- |
| 必须由用户拍板 | **收口轮（第六轮）已全部收口，无待拍板项**。逐条去向（逐条见需求清单 §8.2 各行末注与表后结论，不删旧文）：`Q-01`（不可达 533 行删不删）、`Q-02`（令牌双轨是否合轨）、`Q-06`（三条 z-index 覆写抬不抬）、`Q-07`（观感差令牌未钉回的 23 枚）**按推荐默认收口（未另起用户拍板，如需回改另批）** —— `Q-01` 本批不删只登记（533 行不可达覆写面保留）；`Q-02` 不合轨、双轨并存；`Q-06` 本批不抬（三条 z-index 覆写保留）；`Q-07` 接受现态（app 覆写接管）＋真机闭环已由独立验收与第六轮复读完成（未接管消费点 0 存续）。`Q-03`／`Q-04` 已按默认落码（DEV 门控 `assertThemeSurface`／`^0.3.0`）；`Q-05` 已做（P7 文档面同步）；`Q-08` 用户已裁定只登记不改码；`Q-09` 用户已裁定删钉并落码（`8a2bb94`：nexus 档死钉 `--so-focus-ring` 删除，`SF_TOKEN_PINS` 现读 19 条 / 12 枚，`EXPECTED_PIN_NAMES` 同步去该枚）。另：v6 仍未冻结（待用户授权改版本行）；OPEN-09（`AGENTS.md`／`docs/CONTRACTS.md` 行号锚漂移）仍待用户授权，本次不动 `AGENTS.md` 与 `docs/CONTRACTS.md` |
| 本棒已自决 | `I-03` 的属性零改动路线（由 `extends` 实测导出，非拍板项）；§2.4 双写面取推荐 (a)（若用户改选 (b)，只需回改 `I-04` 一处）。**第二轮复算**：(a) 路线已按预测落地——挂点属性停在 160 处（属性选择器形制）且逐值等于短名，未出现 `sf-*` 双写 |
| 评估结论 | 方案可实施，首版取 P0~P4（含 `I-18` 补丁与表格族样板），P5~P7 紧随。验收面必须以真浏览器为主、机检为辅（见方案验收 §2.0） |
| 互链 | 阶梯定义与裁定见 [需求清单](1104-UI框架全面适配为soforge-design-需求清单.md)；逐行归级与扩展清单见 [实施方案](1104-UI框架全面适配为soforge-design-实施方案.md)；判据形制见 [方案验收](1104-UI框架全面适配为soforge-design-方案验收.md)；后续书写规范见 [前端对接文档](1104-UI框架全面适配为soforge-design-前端对接文档.md) |
