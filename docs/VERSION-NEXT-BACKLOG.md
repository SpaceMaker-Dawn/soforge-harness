# 新版本（vNext）待执行与未完成功能总表

> 本文是**新版本口径的单一归口页**：只列当前版本（2026-12-18，1127 后）仍需继续执行、尚未落码或尚未验证的事项；2026-12-19 增登桌面打包面的实测证伪与 `--dir` 档门禁决定（§2 B5a＋§3 打包两行＋§4 末条），登记时点基线为 HEAD `14213cf`；同日再登三条跨批的取证环境／门禁残留（§3 末三行 F-9／F-10／F-11＋§4 末条，来源＝1128 方案验收 §4，已入库 `07fd481`），登记时点基线为 HEAD `dbe1dd0`；同日再按 1129 A／B 批落码实况翻正 §3 的 F-9／F-10 两行并同步 §4 末条现时状态（现读五件测试面＋编码棒日志，本棒未跑测试），翻正时点基线为 HEAD `aed4e84`；同日再收该批的幽灵号——取号 1129 并定性为**测试面取证批**，登记落 `docs/REQUIREMENTS.md` §2 与 `docs/README.md` §4、不建该号五件套目录（§4 首条已补该例外条款），§3 F-9 行的残留②随此收口，收口时点基线为 HEAD `d90c0fa`。
> 已落码的 B1（插件描述符／目录包统一）、B2（长任务脊柱、结论、预算、资产→Skill、目录预设管理、父字段退场）、
> B3（三语与 schema 8）与文档清理见 [1127 方案验收](02-需求/1127-AI-Harness目标态重塑与桌面落地/1127-AI-Harness目标态重塑与桌面落地-方案验收.md)（该件逐轮现读，未执行臂不计入通过面）；
> 本文不再复述已完成项。冲突时以 `docs/REQUIREMENTS.md`、`docs/CONTRACTS.md`、`docs/DESIGN-LONG-TASK-SPEC.md`、`docs/DESIGN-PRESET-SPEC.md` 与代码为准。

## 1. 当前状态（2026-12-18）

| 项 | 事实 |
| --- | --- |
| 版本目标 | 垂类 Super Agent 的 AI Harness 软件；所有预设 Agent 支持 Agent Long Task Spec；桌面端为唯一在册形态 |
| 在册 Agent 预设 | 7 枚 dedicated（`agent-script`／`agent-storyboard`／`agent-artist`／`agent-retail-ops`／`agent-video-blogger`／`agent-ad-creative`／`agent-novelist`） |
| 在册 Skill | 3 枚内置图像技能＋8 枚角色 Skill（character／scene／monster／weapon／vehicle／ecommerce／food／furniture） |
| 插件编制 | 29 id＝24 实现＋5 空槽；desktop 23／dev 24／mcp-only 13；`ctx.plugins`／`ctx.packages`／`ctx.runs`／`ctx.checkpoints` 已落 |
| 长任务 | `report_unit.conclusion`、终态摘要、启动前预算提示、预算预检、确认门、台账、只读工作区、`ctx.runs` 调度已落 |
| 契约／存储 | `AppLocale` 三值；`SCHEMA_VERSION=8`、10 表、无 `parent_run_id`；MCP 四工具不变 |
| 文档 | 现行文档集 46 份（1127 落码前计数；新增/改写后以 `docs/README.md` 为准）；旧代文档 310 件已归档 |

## 2. 后继批次（未授权不扩围）

### B4a 空槽补齐与策略服务

| 事项 | 现状 | 目标／判据 |
| --- | --- | --- |
| `tool-llm-text` 空槽 | 声明未实现、未入 bundle | 实现文本工具并收编进 `llm` bundle；更新描述符 source／计数 |
| `skill-provider-extension` 空槽 | 声明未实现 | 与 B4b 第三方可执行插件一同评估；默认仍不加载 |
| `policy-approval`／`policy-quota`／`policy-egress` | 声明未实现 | 实现 `ctx.policy` 服务，接 `ToolExecutionPipeline` 策略／审批段与 `ctx.runs` 预算读取；仍不得绕过管道 |
| 可选 `ctx.workflows`／`ctx.modelAdapters` | 未立项 | 仅在需求成立时评估；新增服务须五件套与授权 |
| `AGENTS.md` 计数 | 当前 24／29／5／23／24 | B4a 后复算并同批更新；先五件套取号 |

### B4b 第三方可执行插件包（需单独授权）

| 事项 | 现状 | 目标／约束 |
| --- | --- | --- |
| 子进程隔离宿主／`signed-executable` 信任档 | 未实现，默认不加载 | 需用户明确授权进程模型／可能新依赖；安全契约五条：签名与轮换、能力白名单、凭据零暴露、资源与崩溃隔离、安装审计 |
| 第三方可执行技能包 | 当前只支持声明式目录包 | 未授权前不加载；不改变现有目录包信任语义 |

### B5 观测、真机与真模型验证

| 事项 | 现状 | 目标／判据 |
| --- | --- | --- |
| `ctx.telemetry`（REQ-O） | 未落码 | 评估 no-op 默认、attributes 清洗（无凭据／绝对路径）、span 生命周期；新增服务需授权 |
| LT-14 真模型长任务 E2E | **未执行**（本机无模型端点／密钥） | 用户提供桌面模型连接后跑：多章续写、`report_unit` 调用序列、`read_workspace` 白名单、截断恢复、取消／续跑与进度事件回放；证据落 1127／规范 §14 |
| 真机双视口全臂 | **未执行** | 1320×860／1024×700：长任务紧凑条／终态摘要／空态、预算提示三态、目录预设管理、座位 7 项与技能 8 项；记录几何与截图 |
| 在线 ComfyUI 出图／安装态 | **未执行** | 真实引擎像素、打包后签名／升级／资源路径（含 `resources/presets` 分发）；不以预置投影或 DOM 用例替代 |

### B5a 桌面打包门禁（`--dir` 档）——范围已由 Leader 2026-12-19 定，**未接线**

| 事项 | 现状 | 目标／约束 |
| --- | --- | --- |
| 门禁形状（**作为决定登记，不是实测**） | 仓内无任何打包门禁：本轮现读 `scripts/` 10 件脚本里 `electron-builder`／`app.asar`／`isPackaged`／`--dir` 命中 **0**，根 `package.json` 无打包类 script，`.github/workflows` 不存在；唯一入口是 `apps/desktop` 的 `build:win`＝`npm run build && electron-builder --win`（按 yml 走 NSIS 目标） | 候选门**只到 `electron-builder --dir` 一层**（取证棒实际用的形制是 `electron-builder --win --dir`），且输出目录必须在仓外。三条硬断言：① **产物存在**——`win-unpacked/` 与其主程序 exe 数得到；② **`resources/app.asar` 存在且不是 `default_app.asar`**——判据须按 `path.basename` 精确等值，`grep -c 'app\.asar$'` 会把 `default_app.asar` 一并算成命中＝假绿（现盘 `dist/` 六枚残件正是「只有 `default_app.asar`」这一形制，见 §3）；③ **主进程入口可解析**——`apps/desktop/package.json` 现读 `main`＝`out/main/index.js`（该件本轮现读在盘，属被忽略的构建产物），断言要求它能在上面那枚 `app.asar` 里被解出，而不是只在源码树里存在 |
| NSIS 安装器 | `apps/desktop/electron-builder.yml` 的 `win.target` 现读为 `nsis` x64，仓内**没有** `--dir` 专用入口 | **不纳 NSIS**（要写系统、要签名、同步告知框不可自动化）⇒ 门禁必须显式把目标压到 `--dir`，不能直接沿用 `build:win` 的字面目标；「装到机器上」的臂留在 B5 未执行面，**不得**因本门转绿而写成「安装器已验证」 |
| 纳门前置（三件，缺一不纳） | 三件全未满足 | ① 解掉仓内 `dist/**` 句柄锁或永久改仓外输出（§3 P-1 行）；② 给装机态一条**无交互登录**路径——未登录时 `skillRoots`／`skillListPackages`／`presetRoots`／`presetListPackages` 四个桥面一律回 `desktop_error`／未登录（属取证棒 2026-12-18 读数，本棒未复跑），否则门只能证明「包能打出来」证明不了「装起来能用」；③ 接到 runner——新增实体脚本（如 `scripts/check-packaging.mjs`）并串进根 `package.json` 的门禁聚合，同步 `AGENTS.md` 的门禁表与本文件（改 `AGENTS.md` 需用户当次授权） |
| 表述纪律与依赖陷阱 | 未接线中 | ③ 落码前，任何文档与回报**不得写「打包门禁已存／已接入」**——没有 runner 的闸门等于没有闸门。另记一条：断言 ③ 若直接用 `@electron/asar` 读包，本轮现读它只能作为 `electron-builder@26.18.0` 的传递依赖被解析到（3.4.1），**未在任何 `package.json` 声明**；门禁要用它必须显式声明，否则绿读数挂在别人的依赖树上 |

## 3. 既有残留（不阻塞当前版本）

| 项 | 登记 | 去向 |
| --- | --- | --- |
| 自动产物识别、跨运行共键显式映射 | 1119 遗留；当前仅 `artifactPath` 显式校验与台账对账 | 后批需求；不改台账 v1 |
| 摘要卡显示 `artifactPath` | 当前摘要只显示状态／标题／`conclusion`；`artifactPath` 未进摘要 | 若需要，先评估是否只增字段与三语词条 |
| 打包态 `resources/presets` 实装（＝取证条目的 P-2） | 管理 UI／IPC 已落；原登记「资源随包分发未验证」现可按实物改判为**「装机件已确认缺该根」**（2026-12-19 按盘复算，非推断）：`apps/desktop/electron-builder.yml` 的 `extraResources` 现读只有 `config.yaml` 与 `skills` 两条映射、**无 `presets`**；而 `host/src/main/index.ts` 里 `presetRoots` 的打包态三元式（与同文件 `skillRoots.project` 同形）取 `join(process.resourcesPath, 'presets')`；现存唯一可用解包件（仓外 `%TEMP%` 下那份）的 `resources/` 本轮现读只有 `app.asar`／`config.yaml`／`skills/` 三项，`presets` 不存在——同目录 `skills` 现读 11 枚，与源树 `packages/harness-skill/skills` 现读 11 枚同数，说明缺项是映射没写、不是拷贝失败 | 打包批二选一并同批改判据：① 补 `presets` 映射（须先定「哪一棵树随包」——内置 7 枚的单一事实源是编译期 `AGENT_IDENTITY_RECORDS`，随包目录树会成第二声明面），或 ② 改打包态根解析使预设面不依赖该目录。注意 B5a 的三条断言**覆盖不到本条**（断言查产物存在，本条是资源映射缺项），故门禁转绿也不等于装机态预设面可用；未处置前不得声称后者已通 |
| 仓内 `dist/` 六枚「打包产物」不作证据（＝取证条目的 P-4，本轮实测证伪） | 2026-12-19 我逐枚枚举 `dist/`（Node 读盘，只读、未删改任何内容）：六枚目录（`1117-pack`／`1117-pack2`／`1117-pack3`／`1127-pack`／`1127-pack2`／`desktop`）的 `app.asar` 命中全为 **0**，`default_app.asar` 每枚 **2**（`win-unpacked/resources` 与 `win-unpacked.tmp/resources` 各一枚，合计 12，与取证棒的「12/12」同数），`resources/` 下既无 `config.yaml` 也无 `skills`；未改名的 `electron.exe`（249,978,368 B）只出现在 `1117-pack{,2,3}`＝仅拷了 Electron 运行时外壳，`1127-pack{,2}` 连 exe 都没有，`desktop` 只有 builder 自己的 `builder-debug.yml` 与 `builder-effective-config.yaml` ⇒ **六枚都是中止后的残件**，且 `dist/desktop/builder-effective-config.yaml` 里 `asar: true` 与旧的 `appId`／单条 `extraResources`／`win.icon: resources/icon.ico` 并存，证明它属于改名与补映射**之前**的一次失败运行 | 凡以「`dist/` 有产物」为据的「打包成功／安装态 OK」表述一律作废（含 1117 I-13 若曾引用它们）。1127 方案验收「安装态（打包）」行现把证据本体指向 `tmp/1127-packaging.md`，而 `tmp/` 整目录被 `.gitignore` 忽略（本轮 `git check-ignore -v` RC=0）＝不入仓、随时可被清 ⇒ 打包面的事实与判据自本表起以本文件为归口，引用旧读数的文档由各自所有者按本行翻正（本棒未碰 1127／1128 面） |
| 仓内 `--dir` 输出通道被外部句柄锁死（＝取证条目的 P-1，环境项非代码缺陷） | 据取证棒 2026-12-18 现读 RC 记录：同一条 `npx --no-install electron-builder --win --dir` 输出到仓内 `dist/*` 三连败（RC=1，形制为 `EBUSY: resource busy or locked, unlink '…/win-unpacked.tmp/resources/default_app.asar'` 与 5× `directory rename failed … code=EPERM` → `falling back to copy+delete` → `Failed to move directory`），改输出到仓外即 RC=0 并产出完整解包件。**我本轮未复跑构建**（复跑会写 `apps/desktop/out` 与 `dist/`，越本棒的只读边界），只复算了旁证面且全部吻合：六枚目录 **6/6** 都留有 `win-unpacked.tmp` 中止残件、全树 0 枚 `app.asar`；我自己的进程枚举两轮采样（433／440 个进程）里 `ExecutablePath` 落在本仓内的 **0** 个、命令行提到 `dist` 的 **0** 个、名为 `electron.exe` 的 **0** 个（即「无可归因持有进程」被独立复现），另有 Windows Search 类进程 8 枚在场——与该假说同向，但**持有关系未被证明**（无管理员权限跑 `openfiles`／handle 类工具）。那份仓外件我按盘读回了实物并核对成功：`win-unpacked/` 84 件／415,779,249 B（取证的「84」是这一子树口径；整个输出根再加一枚 `builder-debug.yml` 926 B＝85 件／415,780,175 B）、顶层 `SoForge Harness.exe` 250,007,040 B（已按 `productName` 改名）、`resources/`＝`app.asar` 41,543,721 B ∪ `config.yaml` ∪ `skills/` 11 枚、**无 `default_app.asar`**——同树另有一条被本轮否掉的候选判据：`builder-debug.yml` 在成功件与中止件里都**没有** `completedTasks` 段（926 B vs 861 B，差在配置内容而非完成标记），故不能用它区分「跑完／中止」；该件在 `%TEMP%` 下、不入仓随时可清，以上字节与枚数只作当轮指纹，复算须重跑一次仓外 `--dir` | B5a 纳门前置①：先释放 `dist/**` 句柄锁，或**永久把打包输出改到仓外**（后者更便宜，且已被那份 RC=0 的读数证明管道本身健康）。反过来说，「仓内 `dist/` 里没有 `app.asar`」也不得被读成「打包脚本坏了」——它是锁的下游症状。另记 P-3 供打包批一并处置：`directories.buildResources: build` 指向不存在的 `apps/desktop/build`（本轮现读该目录不存在），当前不致命但是漂移面 |
| 旧归档件的引用清理 | `docs/README.md` 只列现存文档；旧稿不再作为现行链接目标 | 归档见 `docs/ARCHIVE-REGISTER.md` |
| 「子智能体」词形残留到文件名／符号名 | 1117 已把「子智能体」逐出一级名词，但 `apps/desktop/src/renderer/src/components/settings/SettingsSubagentsPanel.tsx` 的文件名与导出符号 `SettingsSubagentsPanel` 仍是旧词形，`SettingsScreen.tsx` 的 import／挂载与 `SettingsSkillsPanel.tsx` 的注释同面（复算＝`git grep -c ubagent -- "apps/desktop/src" "host/src" "packages/*/src"` 现读 3 件 8 处；testid 已是 `skills-panel`／`skills-signin-required`，不含旧词） | 更名批：改名须同批扫预设装载断言与夹具字面锁并移动被引 `路径:行` 锚（1127 B3 刻意不改名，免抛锚） |
| 「跨子系统告警撞宽断言」无闸防再犯 | 1114／1127 两轮都撞到同一形制：某子系统新增／改窄一条告警或提示，把另一子系统既有的宽断言（如「无告警」总数断言、`toHaveLength(1)`、按 key 前缀计数）挤红，而机检面只在被改子系统里有锁——`check:docs`／`check:ai`／`contract-snapshot --check` 都不响，只有全量 `npm test` 才暴露 | 后批评估专机检：跨面板告警计数改按「桶具名」断言＋全目录 `unexplained=0` 不变量，或加一条扫描宽断言（`toHaveLength(N)`／`length === 0`）与新增告警面的配对检查；先落 `docs/README.md` §4 的纪律条目再写脚本 |
| 全量测试的负载相关时序脆弱（＝验收条目的 F-9；**修复已随入库提交 `7499dae` 落定**） | 历史现象（1128 全量首轮）：唯一红项是既存用例「轻②：排队中的智能体运行占住会话——删除入口即给原因，确认框不弹」（`apps/desktop/tests/renderer/workspace-view-hydrate-send-dom.test.tsx`），断言读回 `expected '已加入队列（第 2 位）' to contain '仍在运行'`。2026-12-19 本棒按盘现读复核（**未跑任何测试**——验收棒正在跑全量两轮，并发负载会造出假 flake）：该件工作树 vs HEAD 限定路径 numstat 29/7；生产面 `git diff --numstat HEAD -- host/src core apps/desktop/src/renderer` 输出空＝零改动；五件 md5＋字节与 `tmp/1129-baseline.log` 记录逐字吻合（12058／7787／11764／18087／91935 B），即本棒读到的正是产出那四轮全量绿的同批件。修法本棒逐行读到、判据未弱化（`toContain('仍在运行')` 与 `.ws-delete-copy` 为 null 两条关键判据原样在位，只有 `expect(..., '会话菜单里没有删除项')` 那条的说明文案改成 `'会话菜单里没有在册的删除项'`）：① 用例开头补 `agentRunStore.set({ active: null, history: [], queue: [] })`——`agentRunStore` 是模块级单例、本文件 `afterEach` 复位不到它，前序用例留在 `active`／`queue` 里的快照会让本次提交走「入队」而不是「占槽」那一支，删除入口读到的在途集合就不属于本会话＝**主因**；② 触发删除前 `toastStore.set({ visible: false, message: '' })` 清掉共用槽（`agents.queue.enqueued` 与 `workspace.toasts.deleteRunningBlocked` 走同一条 `showToast` 槽），使残留不可能再被读成通过；③ 菜单项改在 `waitFor` 里现取、且 `el.isConnected` 才点（菜单走 portal，一次重渲染整批换新按钮，抓到的孤立项 `userEvent.click` 静默 no-op＝负载相关的那一响）；④ 两跳 `waitFor` 各带显式 `{ timeout: 4000 }`。现读该件 `waitFor(` 调用点 57 处：**仅这 2 处带显式 timeout、余 55 处仍吃默认 1000 ms**（`apps/desktop/tests/renderer/setup.ts` 未配 `asyncUtilTimeout`，实际安装的 `@testing-library/dom@10.4.2` 包内默认即 1000 ms——上一轮本表写的「56 处全无显式 timeout」是修复前读数，已按现盘翻正）。绿证（编码棒日志，本棒 ANSI 剥码逐条核过）：`tmp/1129-t-dom.log` 为 `38 passed \| 1 skipped (39)`、RC=0；全量四轮 `tmp/1129-full-r1.log`／`tmp/1129-full-r2.log`／`tmp/1129-full1.log`／`tmp/1129-full2.log` 均 `Test Files 182 passed (182)`＋`Tests 1739 passed \| 1 skipped (1740)`＋RC=0，该用例耗时 521／1147／1357／1291 ms——**后三轮已超旧默认 1 s 仍绿**，量化反证旧红来自超时上限而不是断言错。敏感性：`tmp/1129-mut-I2b.log` 在清槽之前插一条旧形制断言即逐字复现历史签名（`1 failed \| 38 skipped (39)`、RC=1）⇒ 新判据非恒真。 | **修复已随入库提交 `7499dae` 落定**（2026-12-19 现读：该提交 subject 写作 `test(1128附批)`、含本件在内 5 份测试件，本件在该提交内的 numstat 为 29/7，与此前那处工作树现读逐字吻合，且该提交已在 `origin/main`），本表只登记现状与判据。〔原句「修复已落码于工作树、待收口」属编码棒 2026-12-19 取数轮的收口前口径，其现在时于该提交入库后失效，保留供对照；本行只翻入库态，F-9 是否关闭仍按本行所写判据由验收棒读数定〕关闭判据＝验收棒独立跑的「全量两轮绿」＋收口提交（本棒按纪律未复跑，四份 `tmp/1129-full*.log` 属编码棒产物）。两处随批残留：① 该件仍有 55 个 `waitFor` 走默认 1 s，跨批陷阱原样保留——不要把这类红一律判成新批回归，也不要只凭「按名单跑绿」就定性 flake（须整件跑＋全量跑两种负载各复现一次）；② **已收口**（2026-12-19 取号登记）：1129 已定性为**测试面取证批**，登记落 `docs/REQUIREMENTS.md` §2 与 `docs/README.md` §4，按定档不建该号的五件套目录（理由见本文 §4 首条的例外条款），判据与取证归口 1128 方案验收第二轮；代码注释里的「1129 A／B 批」只是批次命名。本批在提交里的另一称法是 `test(1128附批)`（`7499dae` 的 subject），1128 方案验收第二轮则写作「1129 测试面小批」——三者同指本批，那些文本写于取号之前，按 append-only 纪律不抹。`tmp/1129-*`（注入器、基线 md5、四轮全量日志）落在被 gitignore 的 `tmp/`、随时可清，故本表是其归口 |
| 符号链接臂的本机可取性与可见分流（＝验收条目的 F-10；**目录级真链接已落码，仅文件级仍欠环内授权**） | 上一轮登的「本机符号链接臂不可取」按现盘翻正：`fs.symlinkSync` 的 `file`／`dir`／缺省三型本机实测 EPERM（Windows 未开开发者模式）仍成立，但**目录级 `junction` 本机可建**（`lstatSync().isSymbolicLink()===true`、`realpathSync` 解到根外），真链接证据不必换机器。1129 B 批据此落码四件（本棒逐件限定路径现读 numstat，与 Leader 读数逐字吻合）：① `host/tests/main/workspace-containment.test.ts` 62/5 新增**真 junction 臂**——模块加载期 `probeJunctionSupport()` 实测一次（判据「建得成且 `lstat` 认它是链接」），臂体走 `test.skipIf(!JUNCTION_OK)(...)` 可见跳过，并把 realpath 交回内核（置 `control.realRealpath`）绕开前缀替身，断「字符轴判在界内／真实落点判出界」这一对，另带同根未挂链接的对照臂与「链接确解根外」的夹具自证；② `host/tests/main/agent-workspace-read.test.ts` 19/5 的「符号链接与真实落点越界拒绝」把旧静默臂改成可见分流：文件级建不成就在同名位挂 junction、拒串改按 `/真实落点越出本会话工作区/` 断，并保留「同 `readScope` 内真文件仍可读」对照；③ `host/tests/main/workspace-long-task.test.ts` 30/12 新增具名 helper `linkOrJunction(target, link)`——先试文件级、再退 junction，**两种都建不成直接 `throw new Error('本机既建不成符号链接也建不成 junction：…')`**；④ `packages/harness-agent/test/preset-fs.test.ts` 7/3 把 junction 放在同一入口名位（`lstat` 仍报链接），建不成时由内层 `symlinkSync` 抛出＝测试红，不再静默。活代码静默 passed 残留本棒现读 **0**：全仓 `catch { return }` 字面只剩 4 处，且 4 处全在注释里（描述被删的旧写法）——按字面命中数计数会把它们误读成 4 枚活臂，判据必须分「注释／活代码」（本棒差点踩此坑）。绿证：`tmp/1129-t-host.log` 为 `Tests 22 passed (22)`、RC=0 且 **0 skipped**（containment 10／long-task 7／agent-read 5）⇒ 本机 `JUNCTION_OK` 为真、真 junction 臂属真跑而非跳过；`tmp/1129-t-preset.log` 是 `node --test` 面 `ℹ tests 6 / pass 6 / fail 0`、RC=0。 | **目录级已取真 junction 证据，文件级仍欠环内授权**（开发者模式／管理员，或换 POSIX 机器），本棒未派码。三面各自挂账：① 文件级符号链接半臂待授权；② `host/tests/main/workspace-output.test.ts`／`host/tests/main/media-protocol-workspace.test.ts`／`host/tests/main/skill-symlink-escape.test.ts` 三件现读 0 条 junction、0 条 `skipIf`，仍是可控 `realpathSync` 前缀替身 ⇒「替身腿不等于被指派腿」对这三件继续成立，要升级照 containment 的 `JUNCTION_OK`＋`test.skipIf` 形制复制即可；③ 硬链接逃逸面（本棒上一轮实测：可建、内容照读、`realpathSync` 不报根外）全仓现读 `linkSync` 调用与「硬链接」字面均 **0 命中** ⇒ **不在本轮红线代码里**，纳不纳入产出边界红线属产品决策待定、未派码。1128 的 F-2／AC-06「真链接」半臂：目录级自本条起已有真链接、文件级仍记替身层，改判由验收棒按各自判据下，本表只登记盘面事实 |
| 启动期同步模态让 CDP 真机驱动静默卡死（＝验收条目的 F-11） | 调用链本棒逐字现读 `host/src/main/index.ts`（**未起应用、未复制档案**）：生产调用点 `pickWorkspaceArchive({ userDataDir, keyProtector, ask: (options) => dialog.showMessageBoxSync(options), quit, showError })` → 它把闸门注入 `WorkspaceDb`（`(info) => confirmWorkspaceRebuild(input.ask, info)`）→ `confirmWorkspaceRebuild` 内 `if (ask(plan.options) !== plan.proceedAt) throw new WorkspaceRebuildDeclinedError(...)`。同形制的同步弹框还有 `showStartupNotice(ask, ...)`、`showFatalHostDialog` 与 `dialog.showErrorBox`；且注释写明「残留告知必须在建窗之前同步落下」⇒ **同步是刻意设计，不是疏漏**，改异步／超时得与这条建窗前顺序约束一起评估。运行时读数据报（来源＝验收棒实测，本棒未复现；复现要起正式构建并复制档案，越本棒只读边界）：带真实工作区存档的档案副本下，CDP 端口 TCP 可连（`connect` 立即成功）但 `/json/version` 与 browser 级 WebSocket 双双不应答，驱动自己的 `app.whenReady().then()` 回调与 `setTimeout` 全不执行＝主线程被模态循环占住；换成不带 `workspace.db.enc`／`workspace.key.bin` 的干净档案，同一段驱动立即可跑（对照臂成立）。起法固化在 `tmp/1128-acc-driver.cjs`——`tmp/` 整目录被忽略、随时可清，故本表是其归口 | 任何以「复制真实档案目录」为起点的真机腿都要按此规划：先用干净档案起，或给启动期对话框一条可注入／可超时路径（属产品决策，未派码）。**失败形态是超时而不是报错**——写 CDP 探针时把「端口连上但 `/json/version` 无应答」判成同步模态阻塞，别误读成 CDP 坏了或构建缺字段。1128 的 AC-08 ②③（原生对话框两跳与「拒绝以 toast 可见」）在处置前继续记未执行 |

## 4. 执行约束

- 后继批次先按 `docs/02-需求/` 五件套取号（下一个空闲号），再落码；不得把本文当需求五件套。已定档的一种例外形制＝**纯测试面取证批**（无生产面改动、判据属被服务需求的验收）可只取号并登记 `docs/REQUIREMENTS.md` 与 `docs/README.md` 两面、不建该号目录——一建目录，五件套门禁就要求恰好 5 份，纯测试批写四份属凑文档；1129 即此形制，其判据归口 1128 方案验收第二轮。（1119 也不建五件套目录，但它走 `docs/design-preview/` 设计件、与此形制不同，不构成同类先例。）
- 红线授权项（删字段、收窄枚举、schema 抬版、批量删预设身份）需用户当次明确授权；不在未授权时顺手改。
- 真实模型／在线引擎／安装态未执行前写「未执行」，不计入通过面；不把 mock、预置投影或 DOM 用例写成真模型链通过。
- 任何插件／服务新增先复算 `HARNESS_PLUGIN_IDS`／`HARNESS_PLUGIN_DESCRIPTORS`／bundle／profile／smoke 计数并同批更新 `AGENTS.md`、`docs/ARCHITECTURE.md`、`docs/README.md`。
- 打包面的任何结论只能引用**含 `resources/app.asar` 的包件**：仓内 `dist/` 六枚目录本轮现读全是中止残件（0 枚 `app.asar`、12 枚 `default_app.asar`、6/6 留有 `win-unpacked.tmp`），据其作出的「打包成功／安装态 OK」一律无效；`--dir` 档门禁（B5a）未接线前不得声称门禁已存在，也不得用「不纳 NSIS」倒推「安装器已验证」。打包输出与新档案一律落仓外，取证时不得删改 `dist/` 内容。
- 链接／时序／真机三面按「取证分档」表述，不得混写：**替身层绿**（`realpathSync` 前缀替身）不等于被指派腿真跑绿；`try { symlinkSync(...) } catch { return }` 形制的臂在未开开发者模式的 Windows 机上**一条断言都不执行却计为 passed**（非 skipped，reporter 看不见），不得据其写「逃逸面已验证」——目录级逃逸本机改 `fs.symlinkSync(..., 'junction')` 即可取真链接证据，只有文件级才需开发者模式／管理员或 POSIX 机器。负载相关的时序红（F-9 族）须「整件跑＋全量跑」两种负载各复现一次才定性为 flake，别把这类红一律判成新批回归、也别只凭单件绿就定 flake。真机腿遇到「CDP 端口 TCP 可连但 `/json/version` 与 browser 级 WebSocket 无应答」按启动期同步模态阻塞处置（F-11）：**失败形态是超时不是报错**，起点先用不含工作区存档的干净档案。2026-12-19 现时状态：目录级真 junction 已在 `host/tests/main/workspace-containment.test.ts` 落码、本机 `JUNCTION_OK` 为真（真跑非跳过）；文件级符号链接仍待环内授权；硬链接面全仓现读 0 命中，仍未派码。
