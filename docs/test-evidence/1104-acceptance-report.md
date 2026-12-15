# 1104「UI 框架全面适配为 soforge-design」独立验收报告 · 第二轮

- **验收对象（冻结代次链）**：`8ce3198`（迁移前基线）→ `e4fd217`（整包替换）→ `a4ab55b`（`I-28` 文案档位）→ `bc501d9`（第四轮卫生项）→ **`3dfc76c`（文档同步，本轮判定基准 = HEAD）**
- **判据源**：`docs/02-需求/1104-UI框架全面适配为soforge-design/1104-UI框架全面适配为soforge-design-方案验收.md` 在 `3dfc76c` 的**原文**（28 条逐条抽出到 `1104-ac-list.txt`）。AC-05 / AC-14 / AC-18 / AC-28 四条按第四轮更正后的判据判，不按第一轮那句旧文判。
- **产物代次自证**：CSS `index-BQEklZDc.css` 602,481 B / md5 `2f9c3342fee6c92ed8fbec06758759b1` / 顶层规则 3069；JS `index-VVrmyN4n.js` 2,373,008 B / md5 `a652cab7972539c33f1fcba65b8186fc`。每轮真机读数在流程首尾各取一次 md5+mtime（见 `1104-gate-artifacts.json` 与各 `1104-read-*.json` 的 `gen_before` / `gen_after`）。
- **环境**：Electron 45.4.1 / Chromium 156.0.8078.100 / app 内 node 24.22.3 / dpr 1.5；`minWidth:1024 / minHeight:700` ⇒ 请求 `1024×700` 实测视口 **1024×702**。
- **红线执行**：未 commit、未 push；除两条授权注入臂外未改任何仓内文件（两臂同棒逐字节还原，见 §四）；`docs/test-evidence/` 之外未写 `docs/**`；未删任何测试会话存档。
- **红线现读自证（报告写完后复取）**：`git status --porcelain -- apps packages scripts tests` **空输出**（注入臂还原后跟踪面与 HEAD 逐字节一致，含 `soforge-patch.css` mtime 停在 2026-12-14T23:43:37Z 的还原时刻）。仓内其余已跟踪改动共 4 处，全在 docs 面：`docs/ARCHITECTURE.md`、`docs/ARCHITECTURE.drawio`、`docs/README.md`（01:19–01:20Z）与 `docs/news/README.md`（14 日 16:27Z），另有未跟踪的 `docs/news/03-项目全新规划与需求版本迭代.md`（02:31Z，写于本报告之后）⇒ **均属并行其他批次的作业面，非本棒所写**，本棒不为其内容背书。
- **隔离自证**：每档 profile 把 `--user-data-dir` / `APPDATA` / `LOCALAPPDATA` 一并指到 `tmp/acceptance-1104/userdata/p-*/`；`D:\stores\dawn-forge` 目录 mtime 本轮现读仍为 **2026-11-21T11:26:24.917Z**（未被写过）。副作用＝沙箱态未登录/未配置，故取证只取登录门**不挡**的面（设置各段、工作台 chrome、浮层）。
- **上轮结论的存续口径**：`git diff --name-only a4ab55b..HEAD -- apps/desktop/src` 只有 `main.tsx`（+4，全注释）与 `runtime/services/theme-definitions.ts`（+16，全注释）；`…/styles` 与 `…/components` 目录 **0 文件变更**。因此上轮在样式表面与组件表面取到的静态读数按**同一文件集**存续，本轮只对（a）注释改动波及的 `theme-definitions.ts` 钉值面、（b）测试谓词面、（c）文档面、（d）产物代次重取。

---

## 一、总体结论

**28 条：通过 22 / 部分通过 6 / 失败 0 / 未执行 0。** 本轮无失败项，且第一轮点名的两条「未执行」注入臂已补成真注入并留下红证。

6 条部分通过的成因分两类，都不构成功能回归：

- **客观无样本（3 条）**：AC-13 的「无效值」半（app 从不传 `invalid` / `error`）、AC-17 的「与迁出前同格比对」半（`ui/react-ui` 已整包删除，迁出前面不可起）、AC-26 的 `I-15` 行（唯一 `SoTable` 消费点不传 `align` / `ellipsis` / `sortable`）。
- **文档与提交面欠账（3 条）**：AC-19 的 `E-07` 一格仍指方法不指符号、AC-20 的提交拆分与净减说明、AC-21 的接受理由未写进提交说明。

⇒ **是否判「范围通过」归 Leader**：按验收纪律，只要存在部分通过的必需项，我不替 Leader 签范围级放行；但本轮**没有任何一条要求改码的缺陷**。

## 二、逐条判定（28 条）

| AC | 判据要点（`3dfc76c` 现读） | 判定 | 关键读数（证据文件） |
|---|---|---|---|
| AC-01 | `@soforge/react-ui` 在 app 源面现态 0、基线非 0 | **通过** | HEAD 复扫 **0 文件 / 0 命中**（`1104-static-hold-at-head.json`）；基线 `8ce3198` 32 行 / 26 文件（上轮） |
| AC-02 | typecheck RC=0 + `from 'soforge-design'` 具名在用集 ⊇ 文档 13 枚 | **通过** | 本轮 `typecheck` RC=0（`1104-gate-rc.tsv`）；具名在用 20 枚、文档 13 枚全在场（上轮读数，组件面 0 文件变更 ⇒ 存续） |
| AC-03 | `main.tsx` 只引 `styles.css`、不含 `tokens.css`；真机单张合并表 | **通过** | `main.tsx` 自 `a4ab55b` 后只增注释（diff 已读）；真机顶层规则 3069 单表（`1104-read-legs5.json` `final_rules`） |
| AC-04 | 门禁链逐条 RC | **通过** | **11 条全 RC=0**（`1104-gate-rc.tsv`，01:41:46→01:42:33）；`test` 尾行 **137 files / 1284 passed \| 1 skipped (1285)** |
| AC-05 | 改判后两条：① 逐档主色 == 「钉回值，缺则包内置值」；② 只在钉了的枚上逐枚等字面 | **通过** | ① 三档全真：ironcore `#f0a030`、nexus `#00f0ff`（两档未钉，等于包内置）、daylight `#0e7490`（钉值）；② 1024 档 **19/20 枚逐字相等**，唯一差枚 `--so-focus-ring` 只差在 `var()` 解析（钉文写 `var(--so-color-bg-page)`/`var(--so-color-focus)`，计算值 `#0a0a14`/`#00f0ff`）（`1104-static-ac05-pinpair.json`）。**该差枚即第五轮被摘钉的 `--so-focus-ring`：摘钉后本行的「19/20」与差枚定性只对带钉态成立，未复算** |
| AC-06 | 真机 `data-theme-style` ∈ 三短名、切换后仍短名；五表挂点 179→160 | **通过** | 真机三档 `style` = `ironcore`/`nexus`/`daylight`、`data-ui-theme` 读 null（`1104-read-skins-1320.json`）；五表出现次数本轮现读 **161**（`1104-static-ac14-detail.json`） |
| AC-07 | 现数 `SF_TOKEN_PINS`；真机逐枚等签样值；未钉未接管消费点为 0 | **通过（带钉态）** | **本行读数只对带钉态 HEAD `3dfc76c` 成立**：该刻从 HEAD 重解析得 **5 / 6 / 9 = 20 条声明、13 枚唯一**，解析自证 `ok:true`（`1104-static-ac05-pinpair.json`）；1024 档真机 `inlineSo` 9 枚与 daylight 钉集逐一对应；上轮接管普查（未接管 0）存续。**第五轮按用户裁定摘掉 nexus 的 `--so-focus-ring` 死钉后，现数改为 19 条 / 12 枚（ironcore 5 / nexus 5 / daylight 9），本行的真机面未复算**（见 §十末两行） |
| AC-08 | A 组改名：现态 `ui-*` 包类名残留 0，同时 `so-*` 在场，两数并报 | **通过** | 上轮 65 唯一 / 237 选择器 / 残留 **0** / 现态 `.so-*` 69；本轮 `styles` 目录 0 文件变更（`git diff --name-only`）⇒ 读数存续 |
| AC-09 | C 组 app 自有 `ui-*` 迁移后仍 87 唯一 | **通过** | 同上存续（上轮 87 唯一 / 192 处） |
| AC-10 | 真机退场窗不穿点、面板 `pointer-events:none`、遮罩吃点击 | **通过** | 新代次复现（`1104-read-legs5.json`）：抽屉腿 patched `exitWindowHits=0` / 撤规则后 **1**；弹窗腿 **0 / 1**；撤后规则数 3069→3067、还原后 `present:[true,true]` |
| AC-11 | 新用例含退场窗 + `pointer-events` 断言；**反向注掉补丁须红** | **通过**（本轮补真注入） | 四枚规则逐条注释掉（`anchor hits` 均 1）→ `soforge-drawer-patch-dom` ①③ 与 `soforge-modal-hit-safe-dom` ②③ **4 用例 / 2 文件红**（`1104-arm-ac11.log`）；还原 md5 MATCH（`1104-static-restore-proof.json`） |
| AC-12 | 真机读 `--so-control-height` / `--so-z-*` 与迁出前同枚一致 | **通过** | 双视口真机：`--so-control-height` 34px、`--so-z-*` 60/80/100（`1104-read-skins-{1320,1024}.json`）；与基线 `--ui-*` 等值（上轮） |
| AC-13 | 限定口径 `.so-*` × `.is-*` 白名单；与包侧枚举对账；无效值 border 半 | **部分通过** | 上轮 21 选择器 / 22 处 / 6 枚唯一与文档吻合；包侧 `is-clickable` / `is-spinning` **0 命中**（死链）仍成立；**无效值半不可执行**：app 从不传 `invalid` / `error` |
| AC-14 | 改判后三条：① `data-ui-theme` app 源面与包 dist 均 0；② `data-theme-style` 逐值短名；③ 另两枚在 app 六表 0 挂点、命中只许是测试断言 | **通过** | ① 包 dist **整树 155 文件（含 51 个 sourcemap）命中 0**、app 源面（跳 `renderer/dist`）**0**（`1104-static-pkgdist-fullscan.json`）；② 六表 `data-theme-style` 出现次数 14/48/36/59/4/0 = **161**、真机短名 ✓；③ 六表 `data-so-theme` / `data-theme-mode` **全 0**，app 侧命中只在 `tests/renderer/setup.ts` 与 `soforge-theme-dom.test.tsx`（4 / 3 处）（`1104-static-ac14-detail.json`）。文档面计数句已过期，见 §九-5 |
| AC-15 | workspaces 与实际目录齐平；四条 scripts 的 `-w` 入参；无 ENOENT | **通过** | 上轮：`apps/*`+`packages/*` 展开无悬空、`-w ` 入参 0 处、四枚脚本已删；`package.json` 本批未动 ⇒ 存续 |
| AC-16 | `readFileSync` 目标集不含包路径；**取反断言须红** | **通过**（本轮补真注入） | 目标集 = `join(ROOT` / `file`，包路径命中 **0**、反向锁锚点 hits **1**（`1104-static-round2.json` `AC16`）；把 `free-mode-gate.test.ts:359` 的 `toMatch` 改成 `not.toMatch` → **B3 用例红**（`1104-arm-ac16.log`）；同用例 `:363` 有「空转下限」锁，注入不是无操作 |
| AC-17 | 三皮肤 × 7 组件 × 双视口真机读数，与迁出前同格比对 | **部分通过** | 本轮双视口 × 三皮肤全取（含 `1024×702` 顶高事实）；**迁出前同格比对不可再现**（整包已删），只到令牌/声明层等值 |
| AC-18 | 改判后：OS 减动效单臂 + 静态 `!important` 锁（第二腿作废） | **通过** | 新代次真机 `--force-prefers-reduced-motion`：`.so-drawer` / `.so-modal` / `.so-button` / 两 overlay 全部 `transition-duration: 0s`、`animation: none`（`1104-read-rm.json`）；`.so-switch__thumb` 4 枚可见读数 **0s**（`1104-read-rm3.json`）——包侧分层 `!important 0s` 胜 app 未分层 `!important 0.01ms`，层内反转实证；静态锁 **字面 31 / 去注释 28 / 减动效段内 15**（desktop 4 / theme 3 / website 4 / workspace 4）与文档逐值吻合 |
| AC-19 | §4 表 10 行 × 四列无空格；每行「包侧实测」指到具体符号 | **部分通过** | 本轮复算：表头/分隔/10 行**均 6 列**、断列 **0**（上轮 8 行已修）、空单元格 **0**；仍差 **1 行**：`E-07`（172 行）的「包侧实测」写「本轮对包 JS 与 CSS 的双向枚举（§5 即据此产出）」＝方法不是符号（`1104-static-ac19-at-head.json`） |
| AC-20 | `business` 属性选择器现态 0；提交只含样式表删除行；净减差值须在提交说明解释 | **部分通过** | 属性选择器 19→0 存续；`e4fd217` 仍是 134 文件整包替换提交、两枚 message 无 116 / 无净减说明；本轮五表净 **−109**、含新表 **−58**（`1104-static-hold-at-head.json` `AC25` 同源 numstat） |
| AC-21 | G1/G2/G4 有测试命中；G3/G7 有走查记录；G5/G6/G8 接受理由写进提交说明 | **部分通过** | 测试命中与走查（本轮 legs5 / rm / skins / ac28 系列）在；**G3/G5/G6 无实现面或无消费点**、两枚提交 message 未写接受理由 |
| AC-22 | 枚举受控输入调用点并打印枚数 | **通过（枚举面）** | 上轮 17 文件 / `useState` 111 / `value={}` 75 / `onChange={}` 67；`components` 目录 0 文件变更 ⇒ 存续。「转断言还是接受」归 Leader |
| AC-23 | 五篇文档面 `react-ui` 逐条判历史 vs 现状；现状陈述残留 0 | **通过** | 上轮现状陈述残留 0；**本轮更正**：`docs/CONTRACTS.md` 的 R3 已在 `3dfc76c` 把「`commit()` 挂在 `UiSelect`」改为 `SoSelect`（并保留「原名 `UiSelect`」的历史说明）⇒ 上轮缺陷 9 **已归零** |
| AC-24 | 先 build 再 smoke，RC=0 且日志尾 PASS | **通过** | `build` RC=0（产物名即上列两枚）、`smoke:desktop` RC=0，尾行「**PASS：启动、插件装配、界面加载与退出顺序均符合预期。**」 |
| AC-25 | 按段 `git diff --stat` 归位；区间不符须解释 | **通过** | HEAD 现读 numstat：desktop 58/58、theme 0/27、ui-kit 126/208、website 26/26、workspace 68/68、`soforge-patch.css` 51/0；补丁表已 tracked；§6.1 区间差已写明成因＝估算 |
| AC-26 | 决策表 10 行逐行给一条运行时读数 | **部分通过** | 9 行有真机读数（本轮 skins/legs/rm 复现 I-01~I-05、I-14、I-16、I-23、I-24）；**`I-15` 无运行时样本** |
| AC-27 | `<SoModal` 与 `overlay` 钩子配对数；补丁表不得压制包档名 | **通过** | HEAD 现读 **10 处 / 10 处（10-10）**；补丁表 4 条选择器：抽屉两条走包档名、弹窗两条走自有钩子 `sf-modal-hit-safe`，选择器面无 `.so-modal-overlay[data-state=`（`1104-static-hold-at-head.json` `AC27`，md5 `7ed1c043017aa3acb50b3582b9b3f607`） |
| AC-28 | 改判后只留键盘通道可用性那半：真机让焦点落 body 后按 Esc 断言抽屉关闭；另枚举条件化遮罩浮层是否都带文档级兜底 | **通过**（键盘半经可达路径复现） | 枚举面：全仓**仅 1 处**条件化遮罩关闭（`SettingsModelPanel.tsx:615 closeOnBackdrop={!dirty}`），同文件文档级 `keydown` 兜底 1 处（`1104-static-round2.json` `AC28`）。真机面（`1104-read-ac28-backdrop.json`）：A 净态点遮罩 → 关闭并卸载；B 脏态点遮罩 → **不关**且 `activeElement` 落 **BODY**（判据前置条件达成）；C 该态按 Esc → **关闭 + 卸载**（857 ms，无模态确认框阻塞）；D 对照：脏态焦点在面板内按 Esc 同样关闭。归属复算见 §五 |

## 三、与第一轮的差异项（单列）

| 项 | 第一轮（判 `a4ab55b`） | 第二轮（判 `3dfc76c`） | 差异成因 |
|---|---|---|---|
| AC-28 | **失败**（判据含「脏态确认框按既定策略出现」） | **通过**（键盘通道半）+ `Q-08` 已登记 | 判据在 `3dfc76c` 被更正、用户裁「只登记、不改码」；本轮另补上第一轮没做的「焦点落 body」真机腿 |
| AC-11 | 部分通过（反向臂未执行，红线） | **通过** | 用户授权注入臂，本轮真做：4 规则注释掉 → 4 用例红 |
| AC-16 | 部分通过（取反臂未执行，红线） | **通过** | 同上：`:359` 取反 → B3 红 |
| AC-05 | 部分通过（判据失真：「不等于包内置值」恒假） | **通过** | 判据改写为两条可执行子句；本轮按新子句逐枚对账 |
| AC-14 | 部分通过（判据字面不可满足） | **通过** | 判据拆成三条；本轮逐条复算 |
| AC-18 | 部分通过（第二腿无实现面） | **通过** | 第二腿作废；本轮补新代次真机单臂 + 静态 31/28/15 对账 |
| AC-19 | 部分通过（8 行断列 + `E-07` 无符号） | 部分通过（**断列已归零**，仅 `E-07` 差一格） | `3dfc76c` 修了裸竖杆 |
| AC-23 | 通过（列表面）+ 缺陷 9（`CONTRACTS.md` 现在时写 `UiSelect`） | 通过，**缺陷 9 已修** | `3dfc76c` 的 2 行更正 |
| 门禁 | 13 条 RC=0（`a4ab55b`） | **11 条 RC=0（`3dfc76c`）** | 本轮重跑；`test` 计数与 Leader 复跑一致（137 / 1284 \| 1） |
| 产物 | CSS `index-BQEklZDc.css` / JS `index-SmtOoHEs.js` | 同 CSS、JS 换名 **`index-VVrmyN4n.js`** | `bc501d9` 只改注释，但**未压缩**的生产 JS bundle 把注释打进产物 ⇒ 哈希名必变，非行为变更 |
| 缺陷清单 | 11 条 | **6 条存续 + 1 条不可复现 + 1 条已修 + 2 条新增** | 见 §八、§九 |

## 四、注入臂与对照臂（用户已授权，逐字节还原）

**注前基线（Node 现读，不用 MSYS 工具）**

| 靶文件 | 字节 | md5 | EOL 形制 | 注入锚点 hits |
|---|---|---|---|---|
| `apps/desktop/src/renderer/src/styles/soforge-patch.css` | 3,624 | `7ed1c043017aa3acb50b3582b9b3f607` | crlf **0** / 裸 LF **51**（LF-only） | 4 枚各 **1** |
| `apps/desktop/tests/renderer/free-mode-gate.test.ts` | 45,977 | `34d958d40a84c4ab6759d1ce7758e618` | crlf **728** / 裸 LF **0**（CRLF） | **1**（`:359`） |

- **AC-11 臂**：把四枚 `pointer-events` 声明逐条包进 `/*INJ-AC11 …*/`。结果 `Test Files 2 failed (2)`，红名单＝抽屉 ①③、弹窗 ②③，断言消息分别是 `expected '' to match /pointer-events:\s*auto/`、`expected '' to match /pointer-events:\s*none/`、`expected 'auto' to be 'none'` ×2（`1104-arm-ac11.log`）。⇒ 该锁真在咬补丁文本与运行时配对，不是恒绿。
- **AC-16 臂**：把 `:359` 的 `toMatch` 取反为 `not.toMatch`。结果 `Test Files 1 failed (1)`，红在 `B3 收口：composer 的三枚下拉都直传「用途 · 当前值」可访问名`，消息 `AssertionError: expected 'import { …' not to match /import\s*\{[^}]*\bSoSelect\b[^}]*\}\s*from\s*'soforge-design'/`（`1104-arm-ac16.log`）。同用例 `:363` 的 `expect(labels.length).toBeGreaterThan(0)`（注释自陈「组件里已不存在 `<SoSelect`，本用例空转」）是空转下限，排除「绿是因为没东西可断」。
- **还原自证**：两文件与注前备份 `equals()` 逐字节吻合、md5 相同（`1104-static-restore-proof.json`，`match:true` ×2）；`git status --porcelain` 里 `apps/**` 无改动。
- **对照臂（不改仓内文件，全在 tmp 里对注前副本 / 注后文本 / 合成残留跑新旧两版谓词）**，见 `1104-ctl-arms.json`：
  - A 组：四枚 `pointer-events` 文本锁在干净表上 `clean:true`、注入后 `injected:false` ⇒ 注入不是无操作。
  - B 组（旧包类名锁）：`old_raw_on_clean=false`、`new_stripped_on_clean=false`、正文真残留时 `new_stripped_on_body_residue=true`、`old_raw_on_body_residue=true` ⇒ 修好的谓词在残留现场仍红（有下限），未把锁修钝。
  - C 组（扫描根加宽）：旧根 50 文件 / 新根 132 文件，站点数两版都是 **10**，钩子覆盖 `hooked_new=10`，下限锁 live ⇒ 加宽只扩可见面、不改判定。
  - **点名一条不可复现的声称**：`bc501d9` 提交说明称旧谓词会在干净表上「假红」。实测 `old_raw_on_clean=false`（旧谓词在 `a4ab55b` 与 HEAD 的补丁表上都不红，两版该文件逐字节相同且 `bc501d9` 未触碰），故该「假红」叙述按现读不成立——修复本身（剔注释后再扫）方向正确、有 B 组下限证明，但**动机描述应改写**。

## 五、AC-28 归属复算（我实际跑的命令与输出）

```text
$ node tmp/acceptance-1104/ac28-attribution.cjs 8ce3198 HEAD
diff 8ce3198..HEAD -- apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx
hunks 17 纯改名对 18 注释对 0 行为对 0 长短不等 hunk 1
 不等长 hunk: @@ -155,3 +155,5 @@ export function SettingsModelPanel({ style }: SettingsModelPanelProps) { rem 3 add 5 {...}

$ git diff --numstat 8ce3198 HEAD -- apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx
23	21	apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx
```

（第三行 stdout 的 JSON 片段在本报告里省略，原件见 `1104-static-ac28-attribution.json` 的 `unequal[0]`；探针脚本入库件 `1104-static-ac28-attribution.cjs`，它跑的是 `git diff -U0`。）

- 口径：把 diff 按 hunk 拆成删除序列 / 新增序列，同长度时逐对比较；旧行先做 `@soforge/react-ui→soforge-design`、`Ui([A-Z])→So$1`、`ui-([a-z])→so-$1` 三型映射，映射后与新行逐字相等 ⇒ 纯改名；任一侧是注释 ⇒ 注释行；余下才算行为行。
- 读数：**17 个 hunk、18 对纯改名、0 对注释、0 对行为**，另有 1 个长短不等 hunk（+5/−3），其全部行以 `//` 或 ` * ` 开头 ⇒ 是注释块改写。**「非改名、非注释」增删行 = 0**，与文档句一致 ⇒ **归属成立**：脏态 Esc 直调 `closeForm()`、`closeOnBackdrop={!dirty}`、「不弹二次确认」三件都先于本批存在，不是换包引入。
- 锚点行号本轮逐号复算（`git show <rev>:<file>` 现读）：`closeOnBackdrop={!dirty}` **613→615**、`if (event.key === 'Escape') closeForm()` **161→163**、`const dirty` **390→392**、`document.addEventListener` **163→165**、注释「关闭一律直接丢弃…」 **284→286**、全文件唯一 `window.confirm` **255→257**——整体位移 +2，与文档所写映射逐字吻合。
- 结论：**同意「只登记、不改码」+ 另立 `Q-08`**。本轮补一条实测细化：脏态下**两条 Esc 路径**（焦点在面板内、焦点落 body）都会静默丢弃，不只是文档级兜底那条。

## 六、第四轮变更的真机回测（新代次 `index-VVrmyN4n.js`）

1. **补丁取胜秩 / 退场窗不穿点 / 遮罩可关 / Esc 双向**（`1104-probe-legs5-exit-window.cjs` → `1104-read-legs5.json`）：抽屉与弹窗各两腿配对。带补丁时 `atClosed.overlayPE='auto'`、`panelPE='none'`、`elementFromPoint` 命中遮罩本身、背层监听计数 **0**；CSSOM 撤掉同两条规则（`rulesAfter:3067`）后同一动作 `exitWindowHits=1`（命中背层靶），随后 `restored.rules=3069`、`present:[true,true]`。脏态遮罩被挡、净态遮罩可关两条也在新代次复现（`1104-read-ac28-backdrop.json` A/B 腿）。
2. **三皮肤 × 双视口**（`1104-probe-skins-focus-ring.cjs` → `1104-read-skins-{1320,1024}.json`）：`1320×860` 与 **`1024×702`**（请求 700 被 `minHeight` 顶高，事实已标）；三档 `soTheme` / `style` / `mode` / 20 枚钉值 / 控件高度 / z 层级全部取到；两轮的 `gen_before` 与 `gen_after` md5 逐字相同 ⇒ 读数属于同一代次。
3. **`--so-focus-ring` 消费为 0（坐实）**：CSSOM 侧 `defs=4 / uses=0`，产物侧 `var(--so-focus-ring` 使用 **0**，包 53 个 js/css 文件 `uses=0`，app 六表使用 0（`1104-static-round2.json` `focusRing`）；真机键盘聚焦态画出来的是 `outline: 2px solid rgb(主色)`（ironcore `rgb(240,160,48)` / nexus `rgb(0,240,255)` / daylight `rgb(14,116,144)`，`outline-offset 2.66667px`），胜出的规则是 `@layer so-components` 的 `.so-button:focus-visible, .so-control:focus-within, …{ outline: 2px solid var(--so-color-focus) }` 与 app 未分层的 `.sf-site :focus-visible{ 2px solid var(--cyan) }`。⇒ **钉与不钉都不影响外观**成立，`Q-09` 的取舍是纯卫生问题。附一条自指陷阱：该枚在 app 源面的唯一字面命中在 `theme-definitions.ts:41` 的**注释**里（正是宣称「0 命中」的那条注释），去注释后代码行命中 **0**（`1104-static-focus-ring-selfref.json`）。
4. **文案档位可见效果（口径已校准）**：见 §七。

## 七、条目 ④ 的确切口径（不说「5 档残留中文」）

**真机六档切换**（`1104-probe-locale-tiers.cjs` + 上轮 locale4；`1104-read-locale4.json` / `1104-read-locale5.json`）：`en-US` 转英文；`zh-CN` 本就是简中；`zh-TW` / `ja-JP` / `ko-KR` / `de-DE` 四档的 **app 词条面全部按档渲染**（zh-TW 出「關閉／生圖工作台／進階／尚未登入」，ja 假名 156 枚，ko 谚文 214 枚且汉字 0，de 拉丁 639 枚且汉字 0）。**唯一露简中的是包自绘面的关闭件无障碍名「关闭弹窗」**——四档真机都读到它，`en-US` 读到 `Close dialog`。

**残留判据换成严格繁简异形字对照**（`1104-static-strict-locale.cjs` → `1104-static-strict-locale.json`，只吃已落盘的真机字符串）：

| 档位 | 取到的可见字符串 | 严格简中形残留 | 其中包自绘 |
|---|---|---|---|
| zh-CN | 20 | 14 | 1 |
| en-US | 15 | **0** | 0 |
| zh-TW | 41 | **2**（同一枚「关闭弹窗」两轮各一次） | **2** |
| ja-JP | 20 | **1** | 1 |
| ko-KR | 21 | **1** | 1 |
| de-DE | 15 | **1** | 1 |

⇒ 非英文四档的 app 词条面**零严格简中残留**；上轮那组 `fsimp=10`（zh-TW）是 CJK 共用字形噪声，作废。

**三条静态轴并列**（`1104-static-locale-census.cjs` → `1104-static-locale-census.json`）：

- **A 键集齐平**：`workspace.json` 六档各 436 键、`desktop.json` 六档各 927 键，`missing=0` / `extra=0` 全档成立 ⇒ app 词条表没有缺项。
- **B 同值残留**：与 zh-CN 逐字同值的键数——workspace：zh-TW 46（含汉字 43）、en 3（0）、ja 14（12）、ko 3（0）、de 3（0）；desktop：zh-TW 199（96）、en 105（3）、ja 128（27）、ko 105（3）、de 104（3）。**含汉字同值 ≠ 缺陷**（CJK 共用字形，如「生成／停止／今天／VIP 及以上」），故只作口径不作失败。
- **C 包侧自绘**：`node_modules/soforge-design/dist/locale.js`（4,775 B，md5 `ac1211c8b68d5840ad02308961710ecd`）只有 `zhCN` / `enUS` 两表、126 条键行，`zh-TW`/`ja-JP`/`ko-KR`/`de-DE` 四枚档位令牌 **0 命中**；桥 `soforge-locale.ts` 的映射是 `zh-CN|zh-TW|ja-JP|ko-KR|de-DE → SF_LOCALE_ZH`、`en-US → SF_LOCALE_EN`，挂在 `main.tsx:40` / `:52`。归属闭环：「关闭弹窗」在 `apps/desktop/src` **0 命中**、在包 `dist/locale.js` **1 命中** ⇒ 属包侧，不属 app 词条面。
- **界面自陈**：设置 → 主题外观的「语言」段文案即「即时切换并保存在本机；缺失词条回退简体中文」（见 `1104-live-appearance-daylight-1024x702.png`），与本批裁定一致。

⇒ 计**已知限制**（用户裁本批不补包侧四档表），不计失败。

## 八、门禁链读数（`3dfc76c`，逐条 RC）

`check-package-boundaries` 0 · `check-ai-constraints` 0 · `check-five-piece` 0 · `check-doc-refs` 0 · `check-news-copy` 0 · `check-agent-keywords` 0 · `contract-snapshot` 0 · `typecheck` 0 · `test` 0 · `build` 0 · `smoke:desktop` 0（`1104-gate-rc.tsv` 含时间戳与尾行摘要）。

- `test` 尾行：`Test Files 137 passed (137)` / `Tests 1284 passed | 1 skipped (1285)` / `Duration 19.46s`——与 Leader 复跑逐字一致。
- `test` 日志里有一行 `[workspace-storage] Error: 本机写盘失败`，来自 `workspace-view-hydrate-send-dom.test.tsx:211` 的**故意失败分支**，不是失败用例（RC=0）。
- 确定性构建自证：链前 md5 与 `npm run build` 后 md5 **逐字相同**、mtime 前进（01:01:40.944 → 01:42:30.458）⇒ 同源码同产物，无隐藏注入。

**第五轮收口提交（`8a2bb94`／`c45b4e5`）之后的终态补读**（上行 `typecheck 0` 与 `137 文件 / 1285` 是 `3dfc76c` 时刻的历史读数，不覆写）：

- `npm run typecheck -w @soforge/desktop` **RC=0**（本批代码面全在 `apps/desktop`）；`npm run check:docs` 终态 **RC=0**。
- 仓根 `npm run typecheck` 现读 **RC=2**，唯一错误是 `packages/harness-agent/src/identity-runtime.ts(165,30)` 的 TS2352——该件在工作树是 **未跟踪**（`git status --porcelain -- packages/harness-agent` 返回 `??`，`git log --` 该文件零提交），属并发的身份面批次，**不属 1104**。本批不代改、也不据此判本批失败；复算 `npm run typecheck -w @soforge/harness-agent` 单独 RC=2。
- `npm test` 终态 `Test Files 139 passed (139)` / `Tests 1297 passed | 1 skipped (1298)`，较 `3dfc76c` 时刻多的 **2 文件 / 13 用例**来自并发批（1105 会话模式面与身份面各一枚新测试），本批用例数仍是 5 文件 / 23 条。
- 整目录口径在本批收尾时已不可用：`git status --porcelain` 现读 78 行、未跟踪 56 件，跨 1104／1105／身份面／news 批四个批次 —— 任何拿 `--porcelain` 或 `--numstat` 整目录当本批增量的判据都必须改成按路径限定后现读。

## 九、我本轮的自纠与探针缺陷（点名，免得下轮照抄）

1. **`.so-drawer__close` 死选择器**（上轮沿用）：本轮改用 `[data-sf28]` 标记 + 逐元素枚举，抽屉关闭钮在真机是 `.so-icon-button.so-drawer__close`，上轮部分腿按错形制取数。
2. **AC-28 判据原句的 Tab 路线在真机不可达**：`1104-read-ac28-tab.json` 里 Tab 连按 14 步，`activeElement` 全在面板内、第 10 步回卷到首元素（焦点陷阱）⇒「点面板内非输入元素后 Tab 到 body」永不成立。可达路径是判据自己引用的那条因果（脏态点遮罩被挡 → 焦点落 body）。**建议把 AC-28 的取数句改写为遮罩路径**，否则下轮会误判「未执行」。
3. **locale 档位口径**：上轮报「1 档转英文 + 5 档残留中文」是错的（把 zh-CN 自己算进残留、又把共用字形算成简中）。本轮按 §七 三条轴重述。
4. **JS 换名的机制**：我上轮把 `index-SmtOoHEs.js → index-VVrmyN4n.js` 当作「产物被动过」的疑点；真因是**生产 JS 未压缩、注释进 bundle**，注释提交必然换哈希名。CSS 名未变＝该文件未被触碰的旁证。
5. **`data-ui-theme` 的文档计数句已过期 + 包侧那半换了原语复算**：AC-14 行写「全仓现存 7 处都在 1104 四篇文档的叙述里」，本轮现读为 **4 文件 / 9 处**（方案验收 3、实施方案 2、方案评估 2、需求清单 2），该行自己也声明「重跑时 docs 面只会自增」，故不算失真，但数字应按现读改写。判据①的包侧半：round2 探针的 `pkgDist` 臂只枚举了 5 个文件名（`styles.css` / `tokens.css` / `theme.js` / `preset-tokens.js` / `theme-config.js`）＝**探针空洞**，不能排除 `Table.js`、`useSorting.js`、51 个 `*.map` 之类未列面（整树复扫结果：包 dist 内既无 `Table.js` 也无 `useSorting.js`，表格实现是 `dist/components/SoTable.js`，且 `sortDirection` 在 dist 全部 js 里 **0 命中**；51 个 `.map` 单列一条腿也是 0）；本轮换整树递归（`1104-static-pkgdist-fullscan.cjs` → `1104-static-pkgdist-fullscan.json`，**155 文件全覆盖**）复算得 `data-ui-theme` 包 dist **0 命中**，而判据同句里的「包 dist 32 处」经归属校验属 **`data-theme-style`**（25+4+3＝32，逐文件吻合），另两枚 11 / 5 处亦吻合。app 源面同腿：跳过 `dist` / `out` 后 **0 命中**；不跳则 10 处，全在 `apps/desktop/src/renderer/dist/index-BjRLQw8B.css`(7) 与 `index-HjhyvVLH.js`(3) 那份旧构建产物里（`.gitignore:9 dist/` 覆盖，判据明确要求跳过）。⇒ **AC-14 三条全成立**，本轮一度写下的「包 dist 32 处 `data-ui-theme` 残留、判据不成立」属我把两个属性的读数混用，已按整树复算反驳并作废该说法。
6. **探针缺陷四条（都不算应用缺陷）**：`flow2-locale3.cjs` 浏览器侧 `ReferenceError: it is not defined`；`flow2-locale4/5.cjs` 早期用 `/设置|Settings/i` 找入口，切档后按钮实名已本地化 ⇒ 三腿假失败（换六语实名后全绿）；`flow2-locale6.cjs` 在 `openSettings()` 之前抓导航列表 ⇒「语言下拉未定位」；上轮的 `localStorage + reload` 腿无效（真读源是 prefs，不是 localStorage）。
7. **焦点环读数的视口差**：`1320×860` 那轮 `:focus-visible` 判定为 `fv:false`（同元素 `outline-style:none`），`1024×702` 那轮为 `fv:true`。差异来自聚焦方式（脚本 `focus()` 与真键盘的 focus-visible 启发式不同），不是皮肤差异；本轮结论只取 `fv:true` 那轮的形制，另一轮如实登记。
8. **`--so-color-info` 的覆盖差**：`1320` 那轮脚本的读取清单没有这枚（18 键 vs 19 键），不是应用漏钉——`1024` 那轮同档读到 `#0e7490` 且出现在 `inlineSo` 列表里。
9. **本轮报告自身的三处探针缺陷（都因换原语才发现，登记以免下轮复用错形制）**：① 跳过目录的正则写成 `[\/](dist|out)[\/]` 既漏「路径末尾即 `dist`」（`renderer/dist` 没跳成，把旧产物算进 app 源面），又把字符类结尾的反斜杠写成未闭合类而直接 `SyntaxError`——改为按 `path.sep` 分段比较；② 扩展名白名单不含 `.map`，包 dist 只扫到 104 / 155 文件，补 `.map` 后 51 个 sourcemap 也入面且命中 0；③ 报告写完后我用同一谓词复扫才发现 §九-5 初稿把 `data-theme-style` 的 32 处误记给 `data-ui-theme`（见该条更正）。
10. **本报告的表格自审**：`1104-static-report-table-audit.cjs` 对本文跑「按表块比表头列数」的谓词，**表块 10、断列行 0**；谓词自证臂把写有转义竖杆的行读作 2 列（转义不分列），谓词本身先自证再判正文。

## 十、仍需用户 / Leader 拍板的残留

| 编号 | 事项 | 现状证据 | 建议 |
|---|---|---|---|
| `Q-09` | `--so-focus-ring` 死钉（nexus 档）保留还是删 | **已裁定并落码（第五轮收口轮）**：用户选「删钉并同批收口文档」；本棒复核包侧 `var(--so-focus-ring)` 在 dist 155 个文件里消费点 **0 处**（提及 10 处），摘钉前提成立。现数 19 条 / 12 枚，名单锁在 `apps/desktop/tests/renderer/soforge-theme-dom.test.tsx` 的 `EXPECTED_PIN_NAMES` | 本行留作溯源；余下未复算面见末两行 |
| `Q-08` | 脏态 Esc 静默丢弃是否补确认 | 两条路径都丢弃（`1104-read-ac28-backdrop.json` C/D 腿）；本批零行为改动（§五） | 已登记，本批不改码；若另批处理，建议同时给「遮罩被挡」与「键盘退出」一个统一策略 |
| 新增 | 焦点落 body 时，**高级抽屉**与**登录弹窗**不响应 Esc | `1104-read-legs2.json`：`drawer_esc.onBody {closed:false, stateAfter:'open'}`、`modal_esc.onBody {closed:false}`（该两腿用 `blur()` 合成焦点，属可达性较低的潜在面；两面的遮罩关闭是无条件的，用户总有退路） | 不计本批失败。若要把「文档级兜底」变成全局约定，需另批并补用例 |
| 文档 | `docs/README.md` 的计数句与 AC-14 的「7 处」 | **AC-14 已由第五轮按实测改写为「4 文件 / 9 处」**（口径：`[data-theme-style=` 的逐文件字面计数，原「7 处」是选择器口径）。`docs/README.md` 的「当前 checkout 有 N 份 md」整句与 `news/README.md` 行、1105 索引行属**并发批的同一物理行**，本批只按变更组选择性暂存，该句留在工作树未提交（§九-5） | 计数句归并到并发批收口；本批不代改 |
| 文档 | AC-19 的 `E-07` 一格仍指方法 | **第五轮已符号化**：`SoSelect.js` 的 335／371–373 与 `SoDatePicker.js` 的 440／472–474 发 `is-disabled`／`is-open`／`is-invalid`，`.is-*` 在 dist 样式表 0 处；并追记新发现 `so-date-picker__trigger` 在 CSS 里 0 处 vs `so-select__trigger` 3 处 | 已收口，无遗留动作 |
| 新增 | 摘钉后的真机面未复算（AC-05 / AC-07） | 第五轮只改本仓钉表与文档面；`1104-static-ac05-pinpair.cjs:31` 因硬断言 20 条 / 13 枚，现读 `PARSE FAIL {"decl":19,"uniq":12,...} RC=2`；按证据纪律**未覆写**已登记的 `.json` 读数 | 若要收「摘钉后仍逐枚等值」的正面证件，须另发一件新脚本＋新 JSON（不复用旧名），并补 1024／1320 两档真机复读 |
| 新增 | 本批入库面与并发批混编 | 收口轮收尾现读 `git status --porcelain -- apps/desktop` = 10 枚 `M` ＋ 4 枚未跟踪，其中 8 枚属 1105 批；`docs/ARCHITECTURE.md`／`.drawio`、`docs/news/**`、`docs/README.md` 三行属另一批 | 提交一律按路径限定；混编文件走变更组拆分（`tmp/commit-scope/split-readme.mjs`，不入库） |
| 机检 | `check-doc-refs` 不扫 docs 根级散文档、也不查表格断列与计数句 | 本轮 `pipe-audit` 与「7 处」都是人工红 | 建议加一枚 docs 根级轻闸（列数一致性 + 声明式计数句现数），归工具棒 |
| 范围 | AC-13 / AC-17 / AC-26 的三条「无样本」腿 | §一 | 要么改判据为「按实现面可达即判」，要么把它们从必需项移出；否则 1104 永远拿不到无条件放行 |

## 十一、证据清单

**分类先于计数（收口轮第五轮按现读只改本节的分类与标签，逐件字节数沿用本棒原读数、未改一字）**：本节原句写「已入包（本目录，取证件 52 件 / 726,400 B）」——**该标签不成立**。本棒收口轮现读 `git ls-files docs/test-evidence` 只有 `1098-acceptance-REPORT.md` 与 `1098-acceptance-probe.test.ts` 两枚，**名字含 `1104` 的件一枚都不在库里**（该读数属收口轮取数那一刻，本批最终入库面以下表首行为准）；下面列的 52 件（含本报告共 53 件）全是「在盘、未跟踪」，其中 4 件还被 `.gitignore` 排除，连默认 `git add` 都进不去。**「已入包」在本节一律应读作「已落盘并登记在本报告里」**——本棒未获授权 `git add`／commit，也不代任何人入库。**本报告自身的字节数不在本节写死**——在本报告里报它的体积，这句话本身就改变体积（自指：写下即过期）。下表凡涉「报告本体」的行只给判据；可稳定引用的只有**本轮 §十一 改写前**那一次读数 38,658 B（它是改前态，不随后续修订变），改后体积请在报告外用 `statSync` 现读。

| 桶 | 件数 | 字节 | 复算判据 | 处置 |
| --- | --- | --- | --- | --- |
| **已入库**（库内跟踪面） | **1 件**（本报告） | 现读 `statSync` | `git ls-files docs/test-evidence` 在本批提交后 = 1098 的 2 件 ＋ 本报告 | 依 `AGENTS.md` §3「逐轮取证台账一律不进仓，只留当批验收报告」，本批只入这一件 |
| **不入库**（逐轮取证台账，在盘未跟踪） | **48 件** | 254,734 B | `git ls-files --others --exclude-standard -- docs/test-evidence` 再去掉本报告 | **按上述纪律不入库**（非「待授权」）：逐轮台账、探针脚本与中间读数只作本报告判据的复算入口，按名索取；`1104-static-ac05-pinpair.cjs` 硬断言 20/13，摘钉后现读 `RC=2`，重发时另起新名 |
| ＋本报告本体 | 计入上行「已入库」 | 见首行；自指体积不写死 | 只有**本轮 §十一 改写前**那一次读数 38,658 B 是可稳定引用的历史值 | 改写前的合计 48 ＋ 1 ＝ **49 件 / 254,734 ＋ 38,658 ＝ 293,392 B** 是「在盘未跟踪」口径（用户那一路的读数），与「已入库」口径不同轴 |
| **仓外不可追溯**（被 `.gitignore` 排除） | **4 件**（本批口径） | 471,666 B | 逐件 `git check-ignore -v docs/test-evidence/<件名>` 均命中规则；**目录级现读是 6 件**（`git ls-files --others --ignored --exclude-standard -- docs/test-evidence`），另 2 件 PNG 属 1101a 批 | 要入库须 `git add -f` 或改 `.gitignore`，两者都越本棒授权，**不做**；原件留在本机取证目录，按名索取 |

被排除的 4 件逐件点名（件名 ／ 字节 ／ 命中的忽略规则 ／ 该规则出处）：

| 件名 | 字节 | 命中的 `.gitignore` 规则 | 规则出处（`git blame` 现读） |
| --- | --- | --- | --- |
| `1104-live-appearance-daylight-1024x702.png` | 162,629 | `docs/test-evidence/**/*.png` | 提交 `64bc711`，2026-12-10，说明即「测试取证 PNG 停止入库，已提交的 264 张退出口跟踪」 |
| `1104-live-zhTW-workspace-1320x880.png` | 220,447 | 同上 | 同上 |
| `1104-arm-ac11.log` | 7,274 | `*.log` | 提交 `57aa345`，2026-11-27 |
| `1104-arm-ac16.log` | 81,316 | 同上 | 同上 |

**四个报数的对账（字节全对，缺的是分类）**：① 本节原来的 52 件 ／ 726,400 B ＝「名字含 `1104` 的在盘 53 件」减去报告本体——**该式不含报告本体，故本报告怎么改写它都逐值不变**（收口轮两次复算均得 726,400，缺件集为空）；② 含报告本体的合计只在使用它的那一刻成立（本轮 §十一 改写前同刻为 53 件 ／ 765,058 B，765,058 − 38,658 ＝ 726,400），复算须现读，本节不写死；③ 收口轮另一路报的 **49 件 ／ 293,392 B** ＝ 可入库 48 件 ／ 254,734 B ＋ 当时报告 38,658 B（件数与「可入库 ＋ 报告」口径一致，字节是那一时刻的）；④ 用户报的「另 **6 件**被 `.gitignore` 排除／**848,074 B**」现读成立且**跨两批**：本批 4 件 ／ 471,666 B ＋ 上一批遗留 2 件 ／ 376,408 B（`1101a-live-1024x700.png` 173,381 ＋ `1101a-live-1320x860.png` 203,027），471,666 ＋ 376,408 ＝ 848,074，逐值吻合。⇒ 与「已入包 52 件」的落差全部来自「把被忽略的 4 件 ／ 471,666 B 也记成已入包」这一处**标签**，没有任何字节口径分歧。**分桶脚本口径登记（本棒自查）**：`tmp/r5-evidence2.mjs` 首版按 `git check-ignore -q` 的空 stdout 判忽略，而 `-q` 在「忽略」与「不忽略」两种情形下 stdout 都是空串（区别只在退出码 0／1），且 `check-ignore -v` 打印的行以规则出处 `.gitignore:50:` 开头、不以目录名开头——两个判据都会把 4 件读成可入库（首轮即报「排除 0 件」的假阴）。收口轮已改为按退出码判定并重跑，上表四组数即改后读数。**该脚本路径 `tmp/` 在 `.gitignore:37` 面内、不入库**，故本节的可复算性只系于上面写出的命令本身（`readdirSync` ＋ `statSync` ＋ `git check-ignore` 退出码），不系于那枚临时文件。

逐件分表（沿用本棒原五张表，件名与字节不变；桶归属看上面的分类表）：


真机截图（2 件 / 383,076 B）——**这两件属上面的「仓外不可追溯」桶，不在库内**

| 件名 | 字节 |
|---|---|
| `1104-live-appearance-daylight-1024x702.png` | 162,629 |
| `1104-live-zhTW-workspace-1320x880.png` | 220,447 |

真机读数（10 件 / 78,730 B）

| 件名 | 字节 |
|---|---|
| `1104-read-ac28-backdrop.json` | 3,508 |
| `1104-read-ac28-tab.json` | 4,836 |
| `1104-read-legs2.json` | 13,216 |
| `1104-read-legs5.json` | 5,091 |
| `1104-read-locale4.json` | 4,837 |
| `1104-read-locale5.json` | 6,262 |
| `1104-read-rm.json` | 7,939 |
| `1104-read-rm3.json` | 4,642 |
| `1104-read-skins-1024.json` | 17,196 |
| `1104-read-skins-1320.json` | 11,203 |

静态 / 机检探针与读数（24 件 / 78,633 B）

| 件名 | 字节 |
|---|---|
| `1104-static-ac05-pinpair.cjs` | 4,190 |
| `1104-static-ac05-pinpair.json` | 3,397 |
| `1104-static-ac14-detail.cjs` | 2,351 |
| `1104-static-ac14-detail.json` | 2,020 |
| `1104-static-ac19-at-head.cjs` | 2,502 |
| `1104-static-ac19-at-head.json` | 783 |
| `1104-static-ac28-attribution.cjs` | 3,146 |
| `1104-static-ac28-attribution.json` | 1,456 |
| `1104-static-focus-ring-selfref.cjs` | 2,014 |
| `1104-static-focus-ring-selfref.json` | 407 |
| `1104-static-hold-at-head.cjs` | 4,085 |
| `1104-static-hold-at-head.json` | 1,093 |
| `1104-static-locale-census.cjs` | 4,974 |
| `1104-static-locale-census.json` | 5,369 |
| `1104-static-pipe-audit.mjs` | 2,675 |
| `1104-static-pkgdist-fullscan.cjs` | 3,649 |
| `1104-static-pkgdist-fullscan.json` | 8,646 |
| `1104-static-report-table-audit.cjs` | 1,996 |
| `1104-static-restore-proof.cjs` | 1,283 |
| `1104-static-restore-proof.json` | 717 |
| `1104-static-round2.mjs` | 9,181 |
| `1104-static-round2.json` | 6,271 |
| `1104-static-strict-locale.cjs` | 2,980 |
| `1104-static-strict-locale.json` | 3,448 |

门禁与注入臂（4 件 / 92,354 B）——**两枚 `.log`（合计 88,590 B）属「仓外不可追溯」桶，另两枚 `1104-gate-artifacts.json` ／ `1104-gate-rc.tsv`（3,764 B）可入库**

| 件名 | 字节 |
|---|---|
| `1104-arm-ac11.log` | 7,274 |
| `1104-arm-ac16.log` | 81,316 |
| `1104-gate-artifacts.json` | 663 |
| `1104-gate-rc.tsv` | 3,101 |

驱动与判据抽取（12 件 / 93,607 B）

| 件名 | 字节 |
|---|---|
| `1104-ac-list.txt` | 22,072 |
| `1104-ctl-arms.mjs` | 5,008 |
| `1104-ctl-arms.json` | 1,473 |
| `1104-probe-runner.mjs` | 3,858 |
| `1104-probe-main.cjs` | 8,179 |
| `1104-probe-legs5-exit-window.cjs` | 8,368 |
| `1104-probe-ac28-tab-route.cjs` | 7,465 |
| `1104-probe-ac28-backdrop-route.cjs` | 8,721 |
| `1104-probe-skins-focus-ring.cjs` | 7,883 |
| `1104-probe-rm-overlays.cjs` | 5,075 |
| `1104-probe-rm-thumb.cjs` | 4,180 |
| `1104-probe-locale-tiers.cjs` | 11,325 |

截图说明：`1104-live-appearance-daylight-1024x702.png`＝主题外观段在 daylight 档的真机面（含「桌面端不另设开关」「缺失词条回退简体中文」两句界面自陈）；`1104-live-zhTW-workspace-1320x880.png`＝zh-TW 档工作台真机面（繁体渲染）。其余 36 枚本轮截图未引用，故不入包。**收口轮补两笔**：① 上面两张被引用的 PNG 同样在库外——截图类整体被 `.gitignore` 的 `docs/test-evidence/**/*.png` 排除，「引用与否」不是入库判据，规则本身才是；② **点名更正本系列上一轮写下的一句指导**：那句「取证截图沿用 `1101a-live-*.png` 的入库惯例」不成立——`docs/test-evidence/1101a-live-1024x700.png`（173,381 B）与 `1101a-live-1320x860.png`（203,027 B）现读同被该规则排除、`git ls-files` 里从未有它们（两件 mtime 2026-12-14T13:08，晚于 `64bc711` 那次「PNG 停止入库」），所谓惯例并不存在。

> 探针脚本内的路径常量指向执行时的作业面（`apps/desktop/out/renderer/assets` 与 `tmp/acceptance-1104/`），入库件按原样保留以便复算；重跑需先 `npm run build -w @soforge/desktop`。

**未入库（gitignored 作业面 `tmp/acceptance-1104/` 现读：顶层 396 件 / 9.72 MB，另有 `userdata/` 4,056 件 / 687.29 MB，合计 4,452 件 / 697 MB）**

- 顶层件形制计数：`.log` 183、`.json` 81、`.cjs` 56、`.png` 36、`.mjs` 17、`.txt` 4、`.css` 3、`.err` 7、`.tsv` 2、`.bak` 2、`.tsx` 2、`.md` 1、`.diff` 1。
- 未入包成因：第一轮全部取证（`static-final*.json`、`probe-*.json`、`gate-*.log`、`docs-audit.*`、`takeover.json`、`token-diff.json` 等）本轮未再引用；被本轮取代的中间探针（`flow2-locale{2,3,6}.cjs`、`flow2-legs{,2,3,4}.cjs`、`flow2-rm2.cjs`、`probe-r2legs{,2,3,4}.json`、`probe-r2locale{,2,3,6}.json`、`probe-r2rm2.json`、`probe-r2patch.json`）；注入臂的注前副本 `pre-ac11.bak` / `pre-ac16.bak`（还原证据已落 `1104-static-restore-proof.json`，副本本身不入包）；第一轮报告原文 `acceptance-report-1104.md`（28,381 B / 100 行，md5 `2f069471985a2c6e6efd22237fc9df05`，本报告即其修订版）；每轮 stdout/stderr 与 `userdata/p-*` 临时档案（体积主体，含 Chromium 缓存，明确排除）。
- 如需上述任一件原件，按名索取即可；本轮不代删（红线：不删任何测试会话存档与作业面）。

**跨节说明（收口轮加，不改写 §一／§二 的判定）**：§二 里 `AC-13`、`AC-17`、`AC-26` 三条的「部分通过」，本棒当时已各自点名起不出读数的那半（`AC-13` 的无效值半、`AC-17` 的迁出前同格比对、`AC-26` 的 `I-15` 行）。用户随后裁定把这类情形单列成第四态 **「客观不可执行」**，定义、成因与替代取证手段写在 1104 方案验收 §1.1 与 §1.1b；该态**既不计通过、也不计未执行**，更不等于「已验」。⇒ 本报告 §一 的「通过 22 ／ 部分通过 6」是旧三态下的数，请连同 §1.1b 一起读；三态到四态的**最终标签措辞归验收棒**，收口轮只动判据面。**另记一条本节自查**：§十一 原句「已入包」是**标签错**、不是计数错——五张分表的件名与字节本棒复算逐值吻合（差 0 B），故那五张表未动一字。

## 十二、终稿自审

- 表格列数自审：`1104-static-report-table-audit.cjs` 对本文跑「按表块比表头列数」谓词 ⇒ 表块 10、断列行 0；谓词自证臂 `| a \| b | c |` 读作 2 列（转义竖杆不分列）。
- 引用完整性：正文出现 55 个 `1104-*` 形态串，其中 **52 个是具体件名**（其余 3 处是通配／目录名写法：`1104-read-*`、`1104-read-skins-{1320,1024}`、文档目录名 `1104-UI…`）；这 52 个件名逐名在 `docs/test-evidence/` **命中实体文件，缺失 0**——与 §十一 清单的 52 件恰好一一对应。
- 仓面干净：`git status --porcelain -- apps packages scripts tests` 空输出；本报告与取证件均为 `docs/test-evidence/` 下的未跟踪新增，未 commit、未 push。
- 入包后复跑门禁（本棒现跑，非转述）：`npm run check:docs` **RC=0**、`npm run check:ai` **RC=0**。`check:docs` 内部读数＝五件套通过（5 目录 × 5 文档）、文档引用 **35 份文档 / 强 10 / 弱 0 / 死路径 0 / 简写锚 0**、包边界通过、对外稿禁语通过 ⇒ 与 Leader 在 `3dfc76c` 的复跑逐值一致；本目录不在 `check-doc-refs` 的扫描面内（它只扫 `docs/REQUIREMENTS.md` + `docs/02-需求/**` + `docs/news/*`），故本轮新增件不影响闸门。

