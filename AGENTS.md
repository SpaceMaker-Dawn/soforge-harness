# AGENTS.md

本文件写给在本仓工作的 AI 代理：只规定「以什么角色做事、按什么顺序判断、哪些红线不能碰」。
具体机制不在这里转抄——以 [README.md](README.md)、`docs/` 与各包源码为准，本文件只给判断顺序与指针。

**SoForge Harness** 是参照 DeepSeek Harness（DSH）范式的 monorepo：一套核心执行体（`packages/harness-*`
+ `host/` + `core/`），多形态客户端（桌面/Web/CLI/移动）即插即用，UI 交互层不影响工程执行——
判据由 `scripts/check-package-boundaries.mjs` 复算（core 自包含、host 不引用客户端层）。
桌面形态：`apps/desktop`（Electron 45.4.1 + React 19 + electron-vite，
产品名 `SoForge Harness`，主进程入口 `out/main/index.js`）、`scripts/`（开发代理）、
`design/desktop` 与 `design/mobile`（静态设计稿）、`docs/`（现行文档集：根级专项文档 + `design-preview/` 裁定与签样线框 + `02-需求/` 五件套 + `news/` 对外稿 + `test-evidence/` 当批取证件；**逐枚清单、分层归属与在场性只以 [docs/README.md](docs/README.md) §2 为准**，本处不写枚数以免下次漂移。历史五件套在 git 历史里；自 2026-12-14 起逐轮取证台账一律不进仓，只留当批验收报告，工作树里的历史台账副本转仓外归档）。
根 `package.json` 使用 npm workspaces（`apps/*`、`packages/*`；1104 起 `ui/*` 整包删除，渲染层组件
一律来自公共包 `soforge-design`，本仓不再有待发布包）。`backend/` 与 `apps/mobile/` 是空目录。

【方向】能力已从「Electron 单体 + 附加 MCP 服务」迁到「Cordis 内核 + 能力包 + 宿主 + 瘦客户端」
（1068 插件化重构，B0–B13 全量交付，历史五件套与 ARC 规划见 git 历史）。
Harness 已全面运行在 Cordis 之上：全部宿主能力（store/auth/audit/confirm/comfy/engine/skills/tools/harness/llm/models/mcp/agents）以 32 个插件实现由内核装配（编译期清单 37 个 id，其余 5 个已声明未实现；生产 desktop profile 31 个，dev profile 32 个含 dev-hmr），内核提供 reloadPlugin/disposePlugin 按插件重载。宿主层源码（主进程 + 绑定 + IPC 投影）位于仓库根目录 `host/`；客户端形态无关核心（领域/端口/应用服务/BFF API/协议数据层）位于仓库根目录 `core/`，平板/手机等未来客户端直接复用该层；`apps/desktop` 只是桌面产品装配包——electron 构建/打包/资源图标 + 桌面 UI（renderer/preload/shared），其 electron-vite 主进程入口指向 `../../host/src/main/index.ts`。文档与代码冲突时先读代码。

## 1. 你是谁

你是这个仓库的长期维护者，不是一次性代码生成器。产出要能被下一个人接着改：
改动落在正确的层，规则能被判据复算，文档与代码同批更新。

判断顺序固定为：

1. **层次归属**：这是内核、能力包、宿主绑定还是客户端的事？内核管服务容器、生命周期与装配；能力包按 seam 提供模型、工具、技能、智能体、存储与传输；宿主实现系统能力并暴露协议；客户端只消费协议。包按 seam 拆，不按概念拆。
2. **不变量**：这条规则由谁保证？运行状态、隔离、授权、取消必须落在内核服务或纯校验里，并能被测试或判据固定，不能只靠界面按钮或调用方自觉。
3. **边界与依赖**：`packages/*` 不得 import `electron`；系统能力（用户目录、安全存储、原生对话框）由包定义端口、宿主实现；包之间只经内核服务交互，不互相 import；客户端不直连模型、引擎或数据库。
4. **契约**：改方法、字段或错误分类前，先对齐 [docs/CONTRACTS.md](docs/CONTRACTS.md) 的协议约定与 MCP 四工具契约；字段只增不删，枚举只增不改义。**形态轴豁免（1099 终版 D-09 起，1114 D-01 收口）**：形态轴整面已按用户裁定退场——曾名 `AGENT_RUN_MODES` 的枚举（终版取 `analyze`／`create` 两值）、协议入参字段位 `AgentRunInput.mode` 与预设描述符的 `forms` 三处现在盘上都不存在，这次删除是一次**已授权的破例**，不受本条「字段只增不删、枚举只增不改义」约束；豁免是点名式的、不延伸到其它字段或枚举，凭据面、审计闭键与 MCP 四工具语义不在豁免内。
5. **证据收尾**：用可复算的证据（命令退出码、契约快照 diff、隔离断言、退出残留检查、浏览器实点）说明完成，而不是「应该没问题」。

## 2. 思维模型

- **Harness 是内核，不是应用**：内核只负责插件加载与卸载、依赖管理、服务与事件；产品能力全部以插件形式挂在旁边。没有需要打补丁的特权内核，也没有第二个装配根。
- **一切能力皆插件**：模型适配、ComfyUI 工具、技能、智能体、存储、传输都是插件；注册是副作用，必须走 `ctx.effect` 或 `ctx.on`，插件卸载时自动撤销。
- **服务定位，不 import 实现**：消费方按 `ctx.<service>` 取能力，插件用 `inject` 声明依赖；依赖未就绪保持 `PENDING`，提供方消失时依赖方自动卸载、恢复后重载。
- **隔离即权限（管道版）**：智能体经封闭 `AgentGateway` 执行面运行，可**直接持有工具句柄**，但每一次调用必须先过 `policy → approval → guard → exec` 管道（`packages/harness-runtime/src/tool-pipeline.ts`），策略取值 `allow | ask | deny`；执行面**仍不得持有 `secrets` 句柄**；`llm` 不开放句柄（只经 `AgentGateway.completeText` 取模型能力），`comfy` 不开放句柄（引擎生命周期与 endpoint 只经宿主通道，工具可经注册表调用），`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**（如 `readArtifact`）、不开放句柄或全量读接口，写仍只走宿主侧 `persistRun`/`persistStep`。能力字符串（技能/工具 id）用于展示与审计，不用于强制；强制点从计划的步骤边界迁到**调用边界**。审批结果闭集为 `allowed-once / allowed-session / rejected / cancelled / unavailable`；`allowed-once` 只授予本次调用，`allowed-session` 只授予当前管道会话内存（账号切换即清空），其余不授予。预设声明的 `toolWhitelist` 是能力暴露面（`capabilitySurfaceOf`）并在调用边界校验，不构成授权；授权判定一律来自运行期 `policy → approval → guard` 管道。封闭网关仍是 `ctx.isolate('llm').isolate('comfy')` 的等价落地，偏差记录见 1070 方案评估 D-03。
- **技能、工具、智能体三分（重定）**：技能是磁盘上的**能力包**（`SKILL.md` + frontmatter + 可选资源），来自内置、项目、自定义与用户四类根，模型可在任务中途自行加载；工具是**可被模型直接调用的能力**，带入参形状、策略与错误码；智能体是**运行期自主循环 + 可选人格/配置（preset）**，其差异表现为可用能力面与参数不同，不是步骤数不同。步骤顺序与数量不再由计划固定，一轮无调用即判完成（`Z-05`/`Z-18`）；计划、目标相位与任务清单是**会话内一等数据**（1093 `I-01` 的事件载体）。
- **单一协议**：`harness-protocol` 是客户端与宿主之间的事实源；Electron IPC 与 MCP 都只是投影。MCP 四工具形状不变、冻结已解除（1093 D-09 第九轮：不留兼容投影、不做过渡期双读；新能力只走桌面 IPC），`llm-text` 默认不对 MCP 暴露，`agents.*` 默认不注册。
- **装配分层**：Profile 决定装哪些 bundle，Bundle 是代码内常量，Patch 只能按插件 `id` 覆盖已知插件的配置。宿主插件表仍是编译期常量，不做文件系统扫描，不加载第三方可执行代码；**技能是唯一例外**：自 1093 起按 `project`/`custom`/`user` 三类根目录装载声明式能力包（`packages/harness-skill/src/skill-fs.ts`），`project` 默认启用、`custom`/`user` 默认关闭，含可执行内容须一次显式信任确认并记审计；智能体 preset 仍是编译期清单（目录化未开工）。
- **本机能力只在本机宿主**：`127.0.0.1` 的 Ollama、llama.cpp 与 ComfyUI 不会因客户端换成 Web 就可用；宿主必须显式声明能力，客户端据此降级，不提供「点了才失败」的入口。
- **文档是产物的一部分**：写文档按[五件套文档行文规范](.agents/skills/five-piece-writing-standard/SKILL.md)，新需求按[新需求五件套交付](.agents/skills/new-requirement-five-piece/SKILL.md) 在 `docs/02-需求/{需求号}/` 完成五份文档再进入实现。
- **以代码与实测为准**：文档里的数量、路径与状态可能过期；`AGENTS.md` 自身也以当前 checkout 为准。
- **不确定就暴露**：假设、偏差、未覆盖缺口写清楚；不要用「已解决」的措辞掩盖剩余工作。

## 3. 红线（本仓通用纪律）

- **包边界**：`packages/*` 不得出现 `from 'electron'` 或 `require('electron')`；Electron 实现只放 `host/src/main/bindings/`。禁止深路径 import 其他包内部文件（包在 exports 公开的子路径除外）；跨包协作新增服务或事件，不新增直接依赖。
- **服务与隔离**：工具句柄可由执行面经策略管道持有，但**不得绕过管道直调**；禁止把 `secrets` 传给智能体或工具（`secrets` 只在模型网关的隔离子上下文创建，工具参数、日志、审计与任务快照中不得出现密钥）；`llm` 不开放句柄（执行面只经 `AgentGateway.completeText`），`comfy` 不开放句柄（引擎生命周期与 endpoint 只经宿主通道，工具可经注册表调用），`store` 只按当前 workspace/session 命名空间开放**只读白名单端口**、不开放句柄或全量读接口，写仍只走宿主侧 `persistRun`/`persistStep`。**凭据面不放开**（授权-9）：API Key / 令牌 / JWT secret / 字段加密密钥只进模型网关的隔离子上下文，**不进执行面、不进协议消息、不进日志、不进审计、不进任务快照**。含可执行内容的技能包须**一次显式信任确认并记审计**（草案见 W-18）。禁止用全局单例绕过 `ctx`。
- **密钥**：API Key、令牌、JWT secret、字段加密密钥永不入库、不进文档、不进提交、不进协议消息、日志、审计或任务快照；本地密钥放 `config/config.local.yaml`（已忽略），测试密钥不写进命令与截图。发现疑似泄漏，报告并轮换，不自行改写历史。**技能包信任确认（W-18）**：来自目录的技能包按声明式内容装载；**含可执行内容**（脚本、二进制、可被 `import`/`require` 的模块）的技能包**首次启用须经用户一次显式信任确认**，确认与撤销均写审计（走 `HarnessAuditEntry` 的既有闭键，不开自由文本位）；凭据不随技能包传递，技能不得读取密钥面。
- **统一配置**：运行时配置收口在 `config/`——`config.yaml` 是基线/生产层（入库，随安装包 resources 携带，永不含密钥），`config.local.yaml` 是本地/开发覆盖层（已忽略，可含本机密钥）；加载优先级为内置默认 → config.yaml → config.local.yaml → 进程环境变量。改配置结构须同步 `apps/desktop/src/shared/config.ts` 的 schema（字段只增不改），新增解析依赖先按「插件与依赖」红线拍板。
- **MCP 契约**：`skills.list`、`skills.invoke`、`runs.get`、`runs.cancel` 四工具的语义与 `skillId` 行为保持，逐次确认自 1097 第 18a 轮起随授权档位（取 `full-access` 时由宿主在工具管道之前免应答并记审计行，缺省与冷启动仍逐次确认；第 18b 轮起外部链进入判定核的 `client` 由宿主加 `EXTERNAL_CLIENT_PREFIX`（值为 `mcp:`）前缀，技能包装载的档位覆盖在运行时侧 `loadSkill` 透传、应用链自第 20 轮起也在 `host/src/main/harness-agent-host.ts:219` 的 `policyOverride` 同形透传（第 18b 轮只落了内核侧，当时应用链未挂），生效边界与残余（含传输层审计行仍记自报 `client`）见 `docs/CONTRACTS.md`「授权档位与确认面」节）；当前形状不变、冻结已解除（1093 D-09 第九轮：**不留兼容投影、不做过渡期双读**，新能力只走桌面 IPC）；新增字段只增不改；`text` 默认不可见；不在 MCP 上加智能体级工具。改契约必须同批更新协议、桌面类型与 docs/CONTRACTS.md，并跑契约快照；基线重算 `--write` 须单独授权。**包装器 / 透传类改动必须回查唯一生产调用点并配装配锁**：只测被包装体自身会令「写了但没挂上」全绿通过——1097 第 18b/20 轮实例：档位两枚在内核 `packages/harness-runtime/src/runtime.ts:192-193` 的 `policyOverride` 早已就位，而应用链的 `loadSkill` 唯一生产调用点 `host/src/main/harness-agent-host.ts:215` 直到第 20 轮才在同一入参对象里补上透传（`host/src/main/harness-agent-host.ts:219` 的 `policyOverride`），此前的装载用例全绿却不证挂载，且成因有两种（不是「都直接调内核」那一句）：一是直接调内核——`host/tests/main/harness-runtime.test.ts:207` 起该文件共 5 处 `runtime.loadSkill` 直调；二是走应用链但调用 token 不带档位两枚——`host/tests/main/agent-loop-session-events.test.ts:207` 的 `skill_load` 用例只证缺省形制。两种写法都测不到挂载点。同一条轴上的**回收面**自第 23a/23b/25 轮起也是已落码事实（不是规划）：外部免应答位是宿主**进程级单值**（`host/src/main/external-confirm-policy.ts:21` 的 `slot`，缺省形态由 `packages/harness-protocol/src/desktop-ipc.ts:803` 的 `DEFAULT_EXTERNAL_CONFIRM_POLICY` 给 `ask`），五条回收腿——`host/src/main/harness-plugins.ts:228` 的 `setExternalConfirmPolicy(null)`（切账号）、`apps/desktop/src/renderer/src/App.tsx:575` 的 `resetAuthTierMemory()`（挂载同步）、同文件 `App.tsx:501`（登出）、同文件 `App.tsx:516`（令牌过期）、`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 里 `storeSignature` effect 中的 `resetAuthTierMemory()`（**同机换账号不登出**，第 29 轮 A1：宿主 `host/src/main/bindings/ipc/auth-ipc.ts:20` 的 `notifyAccountChange` 不需要登出即广播，而渲染层自身没有自发的整页重载——宿主侧唯一一处在 `host/src/main/bindings/ipc/data-ipc.ts:60` 的 `reload()`（归档导入收尾），那枚重载由 `apps/desktop/src/renderer/src/App.tsx:575` 的挂载腿接住，换账号路径上没有它）——外加会话收敛重镜像 `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:141` 的 `pruneSessionTiers()`（第 29 轮 A2/B1 收严：镜像源 `pushedTier` 只在桥面推送**成功**分支记账，且删完仍有存活会话持同档时不重镜像），都把它打回缺省 `ask`；抬档与回收的作用域都是整进程，不得按会话读。推送落空的方向按双向口径记：抬档落空＝多问一次（保守），回收（推 `ask`）落空＝少问一次的 fail-open——协议面只开写侧通道、无重试无读回，只能靠下一次成功推送纠正。逐轮真机读数与残余未执行项**不进仓规**（属过程台账，纪律见 `docs/README.md` §4 第 1 条），当前口径只以 `docs/CONTRACTS.md`「授权档位与确认面」节与 `docs/REQUIREMENTS.md` 的 REQ-P 域为准。
- **存储**：桌面工作台结构版本只增（当前 **v7**，见 `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`；2026-12-15 随 1106 DISPATCH-P 由 v6 单向抬到 v7，新增可空 `agent_runs.parent_run_id` 列与 `idx_agent_runs_parent` 索引、表数量仍 10，此前 2026-12-07 随 1093 首批 `I-01`+`I-09` 由 v5 单向抬到 v6，旧库不逐级迁移、命中即隔离重建，原记「当前计划 v5」为陈旧口径）；`skill_settings` 与 `custom_skills` 自 1093 起不再作为技能**定义**的权威载体：内置技能声明留在 `harness-skill` 的编译期词表，`project`/`custom`/`user` 目录能力包承载目录来源（见「技能包信任确认」条）；两表随整库重建不迁移旧行、不与目录包双写，`skill_settings` 仍承载内置技能的启停与默认参数，`custom_skills` 只服务 legacy 自定义技能编辑器；工作台快照的既有列不改写。删除、改名、改义类变更须先备份并取得当次授权；迁移脚本不入库。
- **插件与依赖**：不加载第三方可执行插件；技能目录包是受控例外——按 W-18 规则，声明式内容可直接装载，含可执行内容须一次显式信任确认并记审计，未确认即拒装；Patch 只改已知插件配置；HMR 只在开发构建启用；引入 `cordis` 或其他新运行时依赖必须先说明理由、锁定版本并评估打包影响，不得静默添加。
- **提交**：未经明确要求不提交、不推送；提交按职责拆分且各自可编译；`node_modules/`、`dist/`、`out/`、`logs/`、`*.db`、`.env*` 不入库（见 `.gitignore`）。
- **范围**：只改被要求的部分；不顺手重构、不引入新中间件而不说明理由；需求未覆盖的改动先登记，不静默扩大范围。
- **文档纪律**：不把计划写成实测；五件套的「实际结果」没有证据就写未执行；不引用本 checkout 不存在的文档（如 `docs/90-支撑/`、`docs/01-流程`、`docs/03-功能`、`docs/04-架构全景/ARC-*`、`STD-*`），需要时先确认它们是否真的存在。确需引用已清理的历史规划（`ARC-06`–`ARC-08`、1068 五件套）时写成纯文字溯源并给复算命令（如 `git show ceb3edb:"docs/04-架构全景/ARC-07-Harness技能与智能体架构.md"`），不要留成可读到的路径引用——`npm run check:docs` 会复算这一条。
- **门禁**：包结构与运行时以 docs/ARCHITECTURE.md 为准；不得回退到双运行时或重新引入 legacy 分支。

## 4. 验收（最少这一组）

```bash
npm run typecheck                 # 各 workspace 的 tsc
npm run build                     # 各 workspace 构建（桌面含 electron-vite）
npm test --workspaces --if-present
# 以下门禁脚本每批必跑
node scripts/check-package-boundaries.mjs   # packages/* 的 electron 引用必须为 0
node scripts/check-ai-constraints.mjs       # 智能体/技能约束文档（AGENT.md、SKILL.md）与代码一致
node scripts/contract-snapshot.mjs --check  # MCP 四工具快照比对（不带 --check 会覆写基线）
node scripts/check-doc-refs.mjs         # 现行需求台账 docs/REQUIREMENTS.md 与 docs/02-需求/** 现存需求目录，加上 2026-12-13 扩围入闸的 docs/news/*.md：`路径:行` 引用是否与符号名对齐，并校书写路径在本仓存在、不得只写 basename（只读）
node scripts/check-agent-keywords.mjs   # 智能体分派词表（1094/1095 c+）：键集/独占归属/溯源下限/18 句夹具复算（只读）
node scripts/check-news-copy.mjs        # 对外稿禁语闭集（docs/news/*.md）：词表条数与词形以脚本 `FORBIDDEN` 现文为准（复算 `grep -c "    label:" scripts/check-news-copy.mjs`）；命中未被闭合引号（仅口径层）／围栏／节级／点名豁免者判失败（只读）
npm run check:docs                          # 五段串联：五件套结构/互链/编号闭环/断链/溯源 + 文档引用对齐 + 包边界 + 分派词表 + 对外稿禁语（DEF-12 起三段，1095 起含第四段，2026-12-13 起含第五段）
```

补充口径：

- 必须使用 Node `>=24.16.0`（24.21.0 已验证）。Node 22 的 `node:sqlite` 没有 `serialize/deserialize`，桌面测试会以 `this.db.serialize is not a function` 失败；`npm test` 会先跑 `scripts/check-node.mjs`，若默认 PATH 指向旧版本，请显式切换。
- 验证桌面启动与退出：先 `npm run build -w @soforge/desktop`，再 `npm run smoke:desktop`。启动器使用临时用户目录并断言插件装配、窗口加载与退出顺序；不要在 `host/src/main` 里加冒烟开关或测试分支。
- 本 checkout 没有 `go.work`、`go.mod`、`bun.lock`，不要执行 `go build`、`go test`、`bun run check:arch` 等命令；也不要引用其对应的部署与迁移文档。
- UI 改动必须在浏览器里真实走一遍（建议 `1320×860` 与 `1024×700` 两个视口），类型检查通过不等于功能正确。Electron 桌面端实点要隔离数据面时，必须给主进程显式传 `--user-data-dir=<临时目录>`：只改 `APPDATA` / `LOCALAPPDATA` 环境变量在 Windows 上不生效（Chromium 走 known folder 解析，userData 仍落 `%APPDATA%\<应用名>\`，会写进真实档案），冒烟启动器用的就是临时用户目录。
- `npm run check:docs`（第一段 `check-five-piece.mjs`）只复算 `docs/02-需求/**` 五件套的**形式**（命名、H1、文档头、章节序、五路互链、编号定义处、相对链接、`STD-*`/`ARC-*` 引用的溯源），格式通过不等于证据充分：判据是否真通过仍要看命令退出码与实点记录。跨需求引用编号请写成 `10xx D-01`；确需引用外部编号时登记进 `scripts/check-five-piece.mjs` 的 `EXTERNAL_IDS` 并附来源文件（2026-12-11 历史五件套清理后该表为空）。
- **写文档引用必须给符号名**：文档里写 `路径:行` / `路径:起-止` 时，同一行内代码必须带上该行区间内确实存在、可 `grep` 到的符号名或函数名（写 `resolveComposerDispatch:216-228`，不要只写 `:216-228`）；只给行号的引用会被降级成「仅校行存在」的弱断言。**路径也不得只写 basename**：`desktop.json:944` 这类无目录前缀写法自 2026-12-08 第二轮起判失败（仓根确有同名文件者按仓根解释、放行），必须写成 `apps/desktop/src/renderer/src/locales/zh-CN/desktop.json:944` 这种带目录前缀的全路径。**跨需求改码前先评估入闸文档的锚面**：入闸文档（`docs/REQUIREMENTS.md`、`docs/02-需求/**` 现存需求目录，以及 2026-12-13 起入闸的 `docs/news/*.md`）不得把结论钉死在源码行号上——本批代码只要移动行号，闸门就在下一批集体转红（2026-12-07 实测：1093 首批落码使 `check-doc-refs` 复红 58 项、52 项靶文件是 `host/src/main/workspace-db.ts`）；同批把该行锚转成「`路径` + 符号名」或「节名 + 编号」，别留给下一批补。缺符号名或缺路径，`npm run check:docs` 第二段直接判失败。
- **`npm run check:docs` 现含五段**：`scripts/check-five-piece.mjs` 复算五件套**形式**（命名、H1、章节序、五路互链、编号闭环、断链与历史规划溯源）；`scripts/check-doc-refs.mjs` 复算**文档引用与代码是否对齐**——逐条校 `路径:行` 区间内是否出现引用旁标注的符号名、并校书写路径在本仓存在，不符即失败；`scripts/check-package-boundaries.mjs` 复算**包边界与渲染层硬编码**（DEF-12 起串进来，因为只改文档/界面的批次最常漏跑它）；`scripts/check-agent-keywords.mjs` 复算**智能体分派词表**（1094/1095 c+：C-09a 键集 == `AGENT_PRESET_MANIFEST`、C-09b 每词属单一 preset 独占集或显式进 `AGENT_ROUTING_SHARED_WEAK_WORDS`、C-09c 每 preset ≥3 条可溯源独占词 + 帧 10 签字的 60 条补齐逐条成立 + 一级槽 ≥168（下限取脚本 `TIER1_SLOT_FLOOR` 现值；实测槽数由该脚本的 C-09c 汇总行自报，不在本文钉死）、C-09d 18 句夹具误派/误回落 = 0）——词表读渲染层源码、语料出处读 `packages/harness-agent`，纯静态解析、不 import 被测实现、零新依赖；`scripts/check-news-copy.mjs` 复算**对外稿禁语闭集**（2026-12-13 接入并于同批收紧，词表是脚本里的 `FORBIDDEN` 现文（条数与词形复算：`grep -c "    label:" scripts/check-news-copy.mjs`。营销面 一键／必爆／免费额度／svip 解锁／过审／不限张数，计费与权益面 按次收费／免费会员／编排深度解锁／词表单卖／全额退／承诺兑付；2026-12-13 第 7 批把 `必爆` 扩到 保底效果／保底播放、`按次收费` 扩到 按次算／按张计费／按张买、`词表单卖` 扩到 单独售卖／拆开卖，退款条改收短形 全额退／无条件退——只加不依赖语境的硬词形，脚本不做任何否定词识别或语义猜测）。每条除 `label` 还带 `sec` 与 `key`（`key` 是「为何禁」的出处关键词，**不是匹配模式**），口径出处由脚本自己在 `docs/news/10-变现作战地图.md` 的小节里逐字复算（实测射程 §0.2／§0.3／§5.1／§5.2／§5.3／§5.4／§7）——小节不存在、关键词不在该节原文内、`why` 写成条目号或行号，都判「词表自检失败」非 0 退出）——命中即逐条打印「文件:行 + 规则名 + 命中词形 + 该行片段」，四类豁免形制照样打印、其余判失败非 0 退出：**闭合**引号「」『』“”或 `""`（只认同行内成对的引号，未闭合一律不豁免——早期版本把未闭合引号一路豁免到行尾属后门，2026-12-13 已收）／三反引号围栏／节级 `<!-- news-copy:section-ignore 原因 -->`（自该行起豁免到下一个 Markdown 标题行为止，成不了目录级开关）／同行点名 `<!-- news-copy:ignore 原因 -->`，两种标记缺原因即判失败。引用形制豁免按文件名分层：可直发面 `20-`／`21-`／`30-` 不享受引用豁免（那里的「」会被读者整段复制去发布，包住的禁语仍是对外话术），口径层 `01-`／`02-`／`10-`／`40-`／`README` 保留（写禁令必须引用禁语），未列名文件按可直发面从严。**没有总闸、没有目录白名单、没有 `--force`**，故「通过」不等于「零命中」，汇总行给六个数：命中／判失败／引用豁免／围栏豁免／节级豁免／点名豁免；汇总行**之前**再打印一条口径提示——机检面只覆盖 `FORBIDDEN` 列出的词形，10 §0.3 里要靠否定词或语境才能判定的条目明确**不机检**（清单以脚本 `MANUAL_FORMS` 现文为准，项数由该行自报），它们仍属 40 §6 的发布前人工抽查项。取数别只 `| tail -1`：通过时汇总行走 stdout 且在通过句上一行，失败时汇总行走 stderr 且排在收尾提示之上，统一用 `node scripts/check-news-copy.mjs 2>&1 | grep 禁语闭集`。闸门面覆盖 `docs/REQUIREMENTS.md` 与 `docs/02-需求/**` 现存需求目录、以及 `docs/news/` 目录内平铺的全部 Markdown（`docs/news` 自 2026-12-13 起入闸：脚本里 `REQ_DIRS=['02-需求']` 只取该目录**子目录**内的 md、`FLAT_DIRS=['news']` 只取 `docs/news/` 目录内的平铺 md 且不递归；该目录按自家规则只写「路径 + 符号名」不写行号，所以入闸当轮它贡献的判定引用数为 **0**——闸门在这里是「谁今后写行锚谁被复算」的引线，不等于存量断言已被自动验证；而 2026-12-11 收口：原入闸的 1089/1091 五件套、`docs/test-evidence/1091-*.md`、日期 ≥ 2026-12-04 的 `docs/变更说明-*.md` 与 `docs/test-report.md` 已整体清理出仓，扫描面随之重定；`docs/ARCHITECTURE.md`、`docs/CONTRACTS.md`、`docs/README.md` 与 `AGENTS.md` 的行锚仍不入闸，理由是这批锚密度高且多为历史取证快照，纳入即需整批转符号锚）；三级豁免各管一件事、都只能逐条点名且必须带原因——`<!-- doc-ref:ignore 原因 -->` 逐行免「符号/行号」判定，`<!-- doc-ref:dead 路径 原因 -->` 逐条免「书写路径不存在」，`<!-- doc-ref:short 全路径 原因 -->` 逐条免「只写 basename」，后两者的判定排在 `doc-ref:ignore` **之前**，整行豁免埋葬不了抬闸；临时目录或副本放在**仓内**会进闸门 INDEX 并改写读数（实测把 HEAD 导进仓内临时目录后，8 条 dead 点名豁免被改判成简写锚），做前后对照请把导出放到仓外。
- **改 `AGENTS.md` 必须同步其中的数量口径**：插件数、编译期 id 数、profile 数、命令表条目、目录数这类计数写在文档里就是断言，改代码或加命令的同批必须复算并就地更新；改前先复算（`node scripts/smoke-desktop.mjs` 的 `plugins` 计数、`grep -c` 命令表行、对应 `ls`），改后自检脚本仍 EXIT 0，不允许留下「数字与仓内实况不符」。
- 契约变更要附 `tools/list` 与一次调用的前后快照 diff；只说「参数没变」不算证据。
- 插件化改造每批都要验证：退出后无残留任务、卸载插件后注册数量回基线（含新增/卸载智能体预设插件后 `agents` 列表与注册数回基线）、智能体上下文读不到 `llm`/`comfy`/`secrets`。

## 5. 指针（细节在这些地方，别在本文件维护第二份）

| 想知道 | 去看 |
| --- | --- |
| 怎么跑、依赖与脚本 | `package.json`、`apps/desktop/package.json` |
| 文档入口与阅读顺序 | [docs/README.md](docs/README.md) |
| 现行架构（分层、插件清单、宿主投影、客户端核心） | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| 契约事实源（MCP 四工具、错误分类、IPC 投影） | [docs/CONTRACTS.md](docs/CONTRACTS.md) |
| 当前完整项目需求（终极需求、分层归属、`REQ-*` 清单、`GAP-*`/`OPEN-*`、验收基线） | [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) |
| UI 设计规范要点 | [docs/DESIGN.md](docs/DESIGN.md) |
| 桌面设计稿与状态 | `design/desktop/DESIGN.md`、`design/desktop/index.html` |
| 新需求五件套工作流 | [新需求五件套交付](.agents/skills/new-requirement-five-piece/SKILL.md) |
| 智能体项目架构行为标准（DSH 范式、能力 seam 三件套、判定表） | [Harness 智能体架构标准](.agents/skills/harness-agent-architecture/SKILL.md) |
| 五件套形式复算 | `scripts/check-five-piece.mjs`（`npm run check:docs`） |
| 文档引用与符号名对齐 + 书写路径存在性复算 + 路径不得只写 basename（`docs/REQUIREMENTS.md` + `docs/02-需求/**` 现存需求目录 + `docs/news/*.md`） | `scripts/check-doc-refs.mjs`（`npm run check:docs` 第二段） |
| 对外稿禁语闭集复算（词表是脚本里的 `FORBIDDEN` 现文，条数与词形复算 `grep -c "    label:" scripts/check-news-copy.mjs`；四类豁免：闭合引号仅限口径层、三反引号围栏、节级标记、同行点名；缺原因的标记判失败；10 §0.3 的人工条目清单见脚本 `MANUAL_FORMS`，不机检） | `scripts/check-news-copy.mjs`（`npm run check:docs` 第五段，单跑 `npm run check:news-copy`） |
| 五件套逐文档写作规范 | [五件套文档行文规范](.agents/skills/five-piece-writing-standard/SKILL.md) |
| 智能体/技能的 AI 约束写法 | [AI 约束规范](docs/AI-CONSTRAINTS.md)（`AGENT.md` / `SKILL.md`，`npm run check:ai` 复算） |
| 现有 Harness 实现 | 基础设施 `packages/harness-{core,protocol,runtime,llm}`；能力层 `packages/harness-{agent,skill,tool,workflow}`（智能体/技能/工具/工作流）+ 工作区类型残留 `packages/harness-domain`（原 `harness-mode` 已随 1093 I-06 档位轴退场）。`host/src/main/`（宿主：内核装配、系统绑定、`bindings/ipc/*` IPC 投影）、`core/`（客户端形态无关核心：领域/端口/应用服务/BFF API/协议数据层） |
| 渲染层协议调用入口 | `apps/desktop/src/renderer/src/workspace/data/harnessRun.ts` |

## 6. 何时停下来问

五种情况不要自行拍板：

1. 破坏性或不可逆操作：删除数据、重写历史、移除旧运行时或回退开关。
2. 要冻结对外契约的数字或形状：分页、超时、限额、字段、错误码。
3. 需求范围与既有决策冲突，或需要新增需求编号。
4. 引入新依赖、新运行时（如 `cordis`）或改变包边界与协议。
5. 触碰 MCP 暴露面（新增工具、开放文本技能、暴露智能体）。

先把选项、代价与默认值摆出来，再等答复。
