# SoForge Harness 现行完整需求

| 项 | 值 |
| --- | --- |
| 文档版本 | **v7.9**（2026-12-19，1131 批的**入库态收口轮**：该批代码面已入库 `3b058bc`（其父 `4ffabd9` 即前两轮文档面的取数基线），本轮把各面的「代码已在工作树落码、尚未入库」逐句翻成入库态、按验收棒现跑结果回填[1131 方案验收](02-需求/1131-长任务贯通与不兼容面退场/1131-长任务贯通与不兼容面退场-方案验收.md)的 §1／§2 判定与 §3 分层结果（终局＝**部分通过（PASS with named gaps）**；未执行臂实名见该件 §7），并把六条残留（`N-1`…`N-6`）与两处覆盖缺口登进 `docs/VERSION-NEXT-BACKLOG.md` §3；推送态本件不写（不属本棒可复算面）。上一版 v7.8＝2026-12-19，1131 批的第二轮文档面回写：该批代码面已在**工作树**落码但**仍未入库**（取数时 HEAD 与本批开工时一致，复算＝`git rev-parse --short HEAD` 与 `git status --porcelain`），故 §2 的 1131 行按「工作树内引入、待收口」与「已入库已推送」两档重写并点名唯一未落项（`R-01` 台账读腿）；`Q-01`…`Q-05` 由 Leader 拍板、全取推荐档，无遗留待决项；同轮把退场轴的假现在时按面翻正——`docs/CONTRACTS.md`（两条死通道描述、`AgentRunStatus` 的 `awaiting-confirmation`、`AgentPresetDescriptor` 的 `forms`／`sessionShape` 投影位、`progressMode` 三值闭集）、`AGENTS.md` 的 `progressMode` 条、`docs/ARCHITECTURE.md` 的占用槽句、`docs/DESIGN-LONG-TASK-SPEC.md`（确认门归属与挂起态、运行期身份扩展件、续跑通道、装载根、`step` 档位）、`docs/DESIGN-PRESET-SPEC.md` 与 `docs/AI-CONSTRAINTS.md` 的 `sessionShape`／`free-create` 门禁描述、`packages/harness-agent/agents/artist/AGENT.md` 的休眠链句、`docs/design-preview/1119-*` 两份的会话链轴；本批取证件在仓外 `tmp/1131-*`，未执行臂（装机态、真模型端到端、真机卡片可见性、文件级符号链接臂）新登 `docs/VERSION-NEXT-BACKLOG.md` §3；另把 1127 方案验收里的 20 处 `路径:行` 硬锚改成「路径＋符号名」形制，`npm run check:docs` 从红点 19 项翻回 RC=0（未加任何豁免行）。上一版 v7.7＝1131 长任务贯通与不兼容面退场批**立项轮**：只交付五件套文档面（实施基线与验收矩阵骨架落在 `docs/02-需求/1131-长任务贯通与不兼容面退场/`），〔原句「本批只落文档面、代码未动」是立项时点值，由 v7.8 取代〕；同轮复算 `docs/CONTRACTS.md` 的装配计数（该组现为 `agent-runtime` ＋ 7 枚 dedicated 预设）、把 `docs/README.md` 的文档枚数改为不变量＋复算命令、把 `AGENTS.md` 的移动端归档现在时按实测翻正，并在本件 §2 加行、§8 尾注补本批；§2 的「文档清理」行同步摘掉「移动端已归档出仓」这一与现盘不符的表述；上一版 v7.6＝1130 跨端工作区批登记：`apps/phone` 手机侧四板块落码（真盘对账／确认门接审批链／环境·预设按端真实化／续跑接档）＋「PC 作为工作区」与桌面侧只登记未落码，§2 加行、判定＝**部分验收**（编译臂 RC=0 已过；真机全臂与单元层未执行——该工程现读无测试源集），本批全程未提交；上一版 v7.5＝1128 批现态面翻正：编码与测试面均已入库（代码 `f78d8a2`、测试 `7499dae`、文档 `2e83662`／`07fd481`／`cbde05e`），第二轮独立验收判定＝**部分验收**（15 条 AC＝通过 4／部分通过 9／未执行 2）；文档头状态行、§4 的 `REQ-P-02`、§5 不变量行、§6 的 `GAP-07` 与 §8 尾注一并改口径，未执行面实名＝在线出图／真机两跳例外／装机态（现盘无含 `app.asar` 的包件）／**文件级**真符号链接臂（目录级 `junction` 已取真证据）；上一版 v7.4＝1129 测试面取证批取号登记（轻② 时序脆弱修因与符号链接真证据升级已入库 `7499dae`／`cbde05e`／`d90c0fa`，该批按定档**不建五件套目录**、判据归口 1128 方案验收第二轮，见 §2 与 §8）；再前 v7.3＝1128 落码批回写（`I-01`…`I-09` 已落盘、`REQ-P-02` 与 §5 对应行改标「已落码待收口」——该口径由本版取代，验收取证与装机态臂当时确未执行）；v7.2＝1128 十项裁定回写（Q-01…Q-10 全部拍板、无待决项）；v7.1＝1128 红线立项只落文档、v7.0＝1127 目标态重塑） |
| 状态 | 现行需求台账。当前版本实现范围＝1119 B1＋B2＋B3（1127 落码与验收见[1127 方案验收](02-需求/1127-AI-Harness目标态重塑与桌面落地/1127-AI-Harness目标态重塑与桌面落地-方案验收.md)）；1128 产出边界红线**已落码已入库、第二轮独立验收＝部分验收**（15 条 AC：通过 4／部分通过 9／未执行 2；代码 `f78d8a2`、测试面 `7499dae`、文档 `2e83662`／`07fd481`／`cbde05e`）——包含性 helper、拒绝码穿信封、三语文案、读取侧同源断言、作用域分类机检、越界例外通道均已入库；未执行面实名＝在线出图（AC-01，卡正式构建的许可态）／真机两跳例外（AC-08 真机腿）／装机态（AC-15，现盘无含 `app.asar` 的包件）／**文件级**真符号链接臂（目录级 `junction` 已取真证据）；`REQ-P-02` 与 §5 对应行同批改此口径，〔2026-12-18 原句「已落码待收口（判据取证与验收仍未执行，非待拍板）」的现在时于 2026-12-19 两轮独立验收后失效，保留供对照〕，判据见[1128 需求清单](02-需求/1128-ComfyUI产出工作区边界与越界例外/1128-ComfyUI产出工作区边界与越界例外-需求清单.md)与[1128 方案验收](02-需求/1128-ComfyUI产出工作区边界与越界例外/1128-ComfyUI产出工作区边界与越界例外-方案验收.md) |
| 关联 | [ARCHITECTURE.md](ARCHITECTURE.md) · [CONTRACTS.md](CONTRACTS.md) · [DESIGN-LONG-TASK-SPEC.md](DESIGN-LONG-TASK-SPEC.md) · [DESIGN-PRESET-SPEC.md](DESIGN-PRESET-SPEC.md) · [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) · [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md) |
| 口径 | 只写当前目标与当前要求；旧版台账 v6.9（152 KB 历史过程叙述，含已退场的 15 预设／六语／schema 7／子智能体等口径）已被本版取代，原文按 `git show bd1ab89:docs/REQUIREMENTS.md` 与仓外归档 `D:/code/_docs-archive-2026-12-18/docs/REQUIREMENTS-v6.9-bd1ab89.md` 回溯 |

## 1. 终极需求

**SoForge Harness 是「垂类 Super Agent 的 AI Harness 软件」**：以 Cordis 内核＋「一切皆插件」为装配范式，
所有预设 Agent 都支持 Agent Long Task Spec，把视觉内容创作工作台做成可落地长任务的**桌面应用**——
用户给命题或文案，预设 Agent 拆计划、按交付单元产出文本与图像、在单元边界等确认、断点可续、全程可审计。

| 编号 | 终极需求 | 当前落点 |
| --- | --- | --- |
| N1 | 垂类 Super Agent 的 AI Harness 软件，不是通用 Agent 平台 | 领域能力：小说→剧本→分镜→原画与角色／场景／怪物／武器／载具／电商／餐饮／家具视觉；内核与插件架构独立于领域 |
| N2 | **所有预设 Agent 支持 Agent Long Task Spec** | 在册 7 枚 Agent 预设均声明 `longTask`、全部走 `runAgentLoop`（1126 起 15/15 并链，1127 后 7/7）；`report_unit`／`read_workspace`／预算／确认门／台账／投影／摘要 |
| N3 | 只有 **Agent 预设**可称 Agent；其他能力一律作为 **Skill** | 7 枚 dedicated Agent 预设；3 枚内置图像技能＋8 枚角色 Skill 包；无子智能体／`dispatch_agent` 维度 |
| N4 | 桌面端是当前唯一**已全面落地并可验证**的产品形态；移动端 `apps/phone` 自 2026-12-19 经用户授权**正式在册**（在册＝路线地位，验收欠账见 §2 的 1130 行与 `NX-05`…`NX-07`） | `apps/desktop`（Electron＋React）＋`apps/phone`（Android／Compose，工程面见其 `README.md`）；`design/*` 旧设计稿已归档，`apps/phone` **不在**该批（复算＝`git ls-files design` 与 `git ls-files apps/phone`） |
| N5 | 目标态架构成立：可查询的插件描述符、统一目录包服务、长任务服务化、可管理目录预设 | `ctx.plugins`、`ctx.packages`、`ctx.runs`、`ctx.checkpoints`、6 条 `preset:*` 通道与设置页管理 |

## 2. 当前版本范围（2026-12-18）

| 范围 | 状态 | 说明 |
| --- | --- | --- |
| B1 插件描述符＋目录包统一 | 已落码（1127） | `PluginDescriptor` 目录、`ctx.plugins`、`PackageDescriptor`、`ctx.packages`、`skillPackages` 退场、`skill:*` DTO 不变 |
| B2 长任务脊柱＋资产→Skill | 已落码（1127） | `ctx.runs`／`ctx.checkpoints`、逐单元 `conclusion`＋终态摘要、启动前预算提示、8 资产→Skill、`preset:*` 管理、父字段退场（I-10，与 B3 的 schema 8 同窗落码） |
| B3 红线收口 | 已落码（1127） | `AppLocale` 三值、`SCHEMA_VERSION` 8 去父列、`AGENTS.md` 计数与文档现态 |
| 文档清理 | 已执行（1127） | 旧设计稿／旧五件套／对外营销稿／旧桌面设计稿归档出仓；现行索引与规范重建。**移动端不在其中**——`apps/phone` 未随该批出仓（实测见 §8 尾注），1130 批仍在改它 |
| 1129 测试面取证批 | 已入库（代码 `7499dae`＋文档 `cbde05e`／`d90c0fa`） | 纯测试面两件事：① 「轻②」dom 用例负载相关时序脆弱的修因四腿——`agentRunStore`／`toastStore` 是模块级单例、用例开头显式复位（残留快照会让提交走「入队」而非「占槽」那一支，为主因），菜单项改在 `waitFor` 里现取且 `el.isConnected` 才点（portal 重渲染后孤立项 `userEvent.click` 静默 no-op），两跳 `waitFor` 各带显式 `{ timeout: 4000 }`；② 符号链接逃逸面由可控 `realpathSync` 前缀替身升级到本机真 `junction`（加载期探针实测＋`test.skipIf(!JUNCTION_OK)` 可见跳过，三件旧静默 `catch { return }` 臂改可见分流、两种链接都建不成即抛错）。**生产面零改动**；文件级符号链接半臂仍待环内授权、硬链接逃逸面未派码。按定档**不建独立五件套目录**（一建目录五件套门禁就要求恰好 5 份，纯测试批写四份属凑文档），判据与取证归口[1128 方案验收](02-需求/1128-ComfyUI产出工作区边界与越界例外/1128-ComfyUI产出工作区边界与越界例外-方案验收.md) 第二轮 |
| B4a 空槽/策略服务、B4b 第三方可执行插件、B5 遥测与真机全臂 | 未实施 | 见 [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md)；未获当次授权前不扩围 |
| 1130 跨端工作区批 | 手机侧已落码并随收口提交入库、**部分验收**；PC 档与桌面侧**只登记未落码** | 用户 2026-12-19 三问三答定档：手机落码／桌面只登记／板块取 B1 对账真盘＋C1·C2 确认门与审批链＋C3 环境·预设按端真实化＋B4 续跑自愈与跨运行接档。手机侧交付＝运行归档件 `.soforge/runs/<sha16(runId)>.json`（版本位＋未知键拒收＋1 MiB 上限，**归档只是镜像、台账与工作区文件优先**）、真盘对账（产物为准／不冒充在跑／门裁决不跨进程复活）、磁盘单线程漏斗（同键合并）、第 5 枚持久化键 `workspaceId`、门接入既有审批链（三态收尾＋四处释放全按拒绝）、会话命名空间 `phoneSessionId(workspaceId, presetId)`、按端与按盘取真值的订阅面（`presetsFor` 排除需 ComfyUI 的预设——上一批方向反了已翻正、`envsFor` 读本机实况）与三处界面反馈。**未执行面实名**＝全部真机／仪器腿（装机、冷启动恢复、门卡实点、跨运行接档、预设两档条数、Key 两态、未授权回落）与单元层（`apps/phone/app/src` 现读只有 `main`、无测试依赖）；**已执行面**＝strict `compileDebugKotlin` 与 `assembleDebug` 两条 RC=0。五件套见[1130 需求清单](02-需求/1130-跨端工作区手机落码与PC登记/1130-跨端工作区手机落码与PC登记-需求清单.md)。同批登记的落差已收口：`apps/phone` 在盘上是 tracked 且持续落码的客户端，而本表 N4 与 `AGENTS.md` 曾写「桌面端唯一在册／旧移动端已归档」——2026-12-19 用户拍板「正式将移动端注册」，两处现按形态分列（判定行见 `VERSION-NEXT-BACKLOG.md` 的 `NX-08`；在册枚数不写入本表，复算＝`git ls-files apps/phone`），验收欠账另立 `NX-05`…`NX-07` |
| 1131 长任务贯通与不兼容面退场批 | **代码已入库 `3b058bc`**（复算＝`git show --stat 3b058bc` 的删除行含 `free-create-chain.ts`／`identity-runtime.ts` 与其两枚专测件，且 `git cat-file -e HEAD:packages/harness-agent/src/identity-runtime.ts` 退出码非 0）；独立验收已跑＝**部分通过（PASS with named gaps）**，逐条判定与未执行臂实名见该件 §2／§7 | 用户 2026-12-19 授权「全面落地桌面端长任务预设 Agent 专家目标态、完全不考虑向后兼容、阻碍新规范的旧面可删减」后的桌面端收口批。七条需求同批入库（〔原句写作「入库态分两档写：**工作树内引入、待收口**」，2026-12-19 随 `3b058bc` 入库失效，保留供对照，逐条内容不变〕＝`R-02` 确认门腿与 `awaiting-confirmation` 态整面退场、`R-03` `exit_plan_mode` 收口点按是否声明 `longTask` 分叉、`R-04` `agents:run-resume`/`agents:run-confirm` 两条死通道整条删、`R-05` `progressMode` 收为 `'off' \| 'unit'` 两值并在宿主调用边界让 `off` 真生效、`R-06` 运行期身份扩展件与 `free-create` 链及 `sessionShape` 轴整面除名（含协议类型与目录包键）、`R-07` 预设装载根两态落地。〔原句在此之后写作「**未落**＝`R-01` 的台账**读腿**（`readRecordFromDisk` 现读仍只做词法前缀判＋叶子 `isSymlink`，写腿与正文腿已在同批改判）」——该读数取于入库前，于 2026-12-19 失效，保留供对照〕现读复算：读腿与 `resume()` 扫描腿都已随该 commit 入库，`isWorkspaceRealContained` 在 `host/src/main/workspace-long-task.ts` 有四个调用点（写腿、读腿、`resume` 目录级、`resume` 逐文件级），命令＝`git grep -n isWorkspaceRealContained -- host/src/main/workspace-long-task.ts`；逐文件那一道的红证在本机不可达，按纵深防御挂账（见 `docs/VERSION-NEXT-BACKLOG.md` §3）。取号说明：工单原拟 1130，因该号已被跨端批占用并登记，本批顺延为 1131（见该件 §1.3）。`Q-01`…`Q-05` 五条待拍板项已由 Leader 2026-12-19 全部拍板（全取推荐档，终态见该件 §5）；本批另更正上一张工单把 `R-02` 写成「长任务停在单元门、界面无法放行」的口径——实测 `awaiting-confirmation` 在长任务主链上不可达，点名见同件 §7 第 1 条。逐卡读数与未执行面见 [1131 实施方案](02-需求/1131-长任务贯通与不兼容面退场/1131-长任务贯通与不兼容面退场-实施方案.md) §3.1、[1131 需求清单](02-需求/1131-长任务贯通与不兼容面退场/1131-长任务贯通与不兼容面退场-需求清单.md) 与 [1131 方案验收](02-需求/1131-长任务贯通与不兼容面退场/1131-长任务贯通与不兼容面退场-方案验收.md) |
| 1133 小说文件附件与长任务拆解分析批 | 已落码，**验收通过**（2026-12-22；未执行臂见验收 §6） | 桌面端输入框导入小说文件改为编码感知解码（BOM→UTF-8→GB18030）并以附件卡呈现、不再灌入文本域；图片/文件随用户消息显示缩略卡并持久化；协议只增 `AgentRunInput.documents` 与 `read_document` 分页工具；“剧本统筹智能体”改为按章节拆单元、提交计划、逐单元 `report_unit` 的长任务分析（`longTask {maxTurns:120, unitChars:4000}`）。五件套见 [1133 需求清单](02-需求/1133-小说文件附件与长任务拆解分析/1133-小说文件附件与长任务拆解分析-需求清单.md) |
| 真模型 E2E（LT-14）、在线 ComfyUI、安装态、完整真机臂 | 未执行 | 本机无模型端点／在线引擎；验收中显式标未执行，不计入通过面 |

## 3. 分层归属与不变量所有者

| 层 | 位置 | 归属与不变量 |
| --- | --- | --- |
| 内核 | `packages/harness-core` | 插件描述符目录与装配算法、`ctx.plugins` 只读投影、服务容器；不含产品能力；`packages/*` 零 electron |
| 协议 | `packages/harness-protocol` | 客户端↔宿主单一事实源：`RunLimits`、`LongTaskBudgetEstimate`、`conclusion?` 投影字段、`preset:*`／`agents:*` 线 DTO、`AppLocale` 三值；对 domain 零值导入 |
| 能力层 | `packages/harness-{agent,skill,tool,workflow,domain,runtime}` | Agent 预设/调度/长任务策略、Skill 与目录包、工具、工作流、会话投影、执行引擎；跨包只经服务 |
| 宿主 | `host/src/main` | 系统能力实现、内核装配、IPC 投影、台账端口、schema 8；`host/src` 不引用 core／渲染层 |
| 桌面 | `apps/desktop` | 只消费协议与投影；长任务摘要／预算提示／目录预设管理三块 UI；三语词条 |
| 客户端核心 | `core/` | 领域、端口、应用服务、协议数据层；零 DOM/Electron、自包含 |

**强制点**：长任务四键闭集与 fail-closed 默认（`resolveLongTaskPolicy`）；`report_unit`／`read_workspace` 能力面与调用边界校验；`exit_plan_mode` 预算预检；确认门只在单元边界；台账原子写、产物为准；界面只读 `SessionProjection.longTask`；凭据不进执行面／协议／日志／审计／快照。

## 4. 当前需求清单

### 4.1 内核与装配（REQ-A）

| 需求 | 内容 | 状态 | 落点／判据 |
| --- | --- | --- | --- |
| REQ-A-01 | 宿主插件表与 29 枚编译期 id 保持常量；24 枚实现、5 枚空槽；三类 profile（desktop 23／dev 24／mcp-only 13）；不加载第三方可执行插件 | 已实现 | `packages/harness-core/src/assembly.ts`、`host/src/main/harness-bundles.ts`；`check-package-boundaries` |
| REQ-A-02 | 每枚内置插件有 7 字段 `PluginDescriptor`（id/kind/version/capabilities/configSchema/trustTier/source）；`resolveAssembly` 消费目录、校验非法描述符与未知 config 键；`ctx.plugins` 只读投影；`KernelHostStatus.services` 含 `plugins` | 已实现（1127 B1） | `packages/harness-core/src/plugin-descriptor.ts`、`assembly.ts`、`kernel.ts`；`packages/harness-core/test/plugin-descriptor.test.ts`、`host/tests/main/plugin-descriptor.test.ts` |
| REQ-A-03 | 技能与预设目录包统一经 `ctx.packages`（`UnifiedPackagesService`）聚合、对账、启停与信任；旧 `skillPackages`／`reconcileSkillRoots` 不保留别名；两套 provider 盘格式与状态文件不变；`skill:*` DTO 12／5 键不扩面 | 已实现（1127 B1） | `packages/harness-skill/src/package-descriptor.ts`；`host/src/main/harness-plugins.ts`、`harness-agent-host.ts`；`host/tests/main/packages-service.test.ts` |
| REQ-A-04 | 目录包管理 6 条 `preset:*` 通道与 DTO（15 键包／6 键根）：列出、根、设根、启停、确认／撤销信任；确认／撤销写 `presets.trust` 审计；坏包只降级该包 | 已实现（1127 B2） | `host/src/main/bindings/ipc/preset-ipc.ts`；`apps/desktop/.../PresetPackagesSection.tsx`；`host/tests/main/preset-ipc.test.ts`、`preset-packages-dom.test.tsx` |

### 4.2 Agent、Skill 与长任务（REQ-G）

| 需求 | 内容 | 状态 | 落点／判据 |
| --- | --- | --- | --- |
| REQ-G-01 | 只有 Agent 预设称 Agent；在册 7 枚 dedicated（`agent-script`／`agent-storyboard`／`agent-artist`／`agent-retail-ops`／`agent-video-blogger`／`agent-ad-creative`／`agent-novelist`），8 枚资产角色退为 `kind: skill` 角色 Skill 包；无子智能体／`dispatch_agent` | 已实现（1127 B2） | `packages/harness-agent/src/identity.ts`、`packages/harness-skill/skills/*`；`check-agent-keywords`（7 条／42 槽／4 夹具） |
| REQ-G-02 | 所有内置预设声明 `longTask` 并走 `runAgentLoop`；`longTask` 四键闭集、默认与范围不变（24／1200／[]／unit）；`longTaskRulesOf` 仅在 `unitReporting` 时注入 `report_unit` 规则 | 已实现（1126／1127） | `identity.ts`、`long-task.ts`、`loop.ts`；`packages/harness-agent/scripts/check.mjs` 判据 12；`long-task-coverage.test.ts` |
| REQ-G-03 | `ctx.runs` 调度：账号粒度队列、占用槽（`running`；1131 `R-02` 起 `awaiting-confirmation` 随确认门腿退场，占用槽不再有两值闭集，另有出队到首帧 `running` 前的瞬态 `#starting`）、`RunLimits` 默认 1／3、范围 1–4／0–16、`maxQueuedPerAccount=0` 合法；提交校验次序、FIFO 出队、取消与账号切换／退出级联；`agents:run-limits` 只读通道 | 已实现（1127 B2）；占用槽闭集的收窄＝1131 批，已入库 `3b058bc` | `packages/harness-agent/src/run-scheduler.ts`；`host/src/main/harness-agent-host.ts`、`bindings/ipc/agent-ipc.ts`；`run-scheduler.test.ts` |
| REQ-G-04 | `ctx.checkpoints` 台账服务与网关同实例；台账 v1／256 KiB／原子写／产物为准；续跑按工作区台账对账，回填不伪造 `conclusion` | 已实现（1127 B2） | `host/src/main/workspace-long-task.ts`；`harness-agent-host.ts`；`workspace-long-task.test.ts`、`agent-long-task-ledger.test.ts` |
| REQ-G-05 | `report_unit` 只增可选 `conclusion`（≤200 字；空串／空白视为不提供，超长／非串拒且零写入）；`unit` 事件与 `SessionProjection.longTask.units[].conclusion?` 只增；终态摘要区只读投影、无结论不占位、非终态／compact 不渲染 | 已实现（1127 B2） | `tools/long-task-tools.ts`、`host/src/main/harness-agent-host.ts`、`session-projection.ts`、`SessionLongTaskCard.tsx`；`long-task-tools.test.ts`、`session-events-fold.test.ts`、`long-task-card-dom.test.tsx` |
| REQ-G-06 | 启动前预算提示：`estimateLongTaskBudget` 复用 `longTaskBudgetProblem`，退化三值（`no-long-task`／`empty-input`／`estimate-unavailable`）；`agents:budget-estimate`＋`ctx.runs.estimateBudget`＋composer 提示位；只提示不阻断，`exit_plan_mode` 预检仍为唯一强制点 | 已实现（1127 B2） | `long-task.ts`、`agent-ipc.ts`、`services/agents.ts`、`WorkspaceComposer.tsx`；`long-task.test.ts`、`composer-budget-hint-dom.test.tsx` |
| REQ-G-07 | `read_workspace` 只读白名单与宿主真实根／符号链接／普通文件／UTF-8／64 KiB 双层断言；返回不含绝对路径 | 已实现（1127 前） | `packages/harness-tool/src/workspace/read.ts`；`host/src/main/workspace-read.ts`；`agent-workspace-read.test.ts` |
| REQ-G-08 | 确认门只落 `before-unit`／`after-unit`；非产物 `ask` 在单元中间拒且不触达审批弹窗 | 已实现（1127 前） | `long-task-gates.ts`、`loop.ts`；`long-task-gates.test.ts` |

### 4.3 宿主、协议与存储（REQ-H／REQ-D）

| 需求 | 内容 | 状态 | 落点／判据 |
| --- | --- | --- | --- |
| REQ-H-01 | IPC 投影信封与既有 `skill:*`、`agents:*` 通道语义保持；新增 `agents:run-limits`、`agents:budget-estimate`、6 条 `preset:*`；长任务／目录包新能力只走桌面 IPC，不新增 MCP 工具或字段 | 已实现（1127 B2） | `host/src/main/bindings/ipc/*`、`harness-protocol/src/desktop-ipc.ts`；`contract-snapshot --check` |
| REQ-H-02 | 父字段退场：`parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 零生产面；`agent_runs.parent_run_id` 列／`idx_agent_runs_parent` 索引删除 | 已实现（1127 B2/B3） | `packages/harness-protocol/src/index.ts`、`host/src/main/workspace-db.ts`、调度/执行链 |
| REQ-D-01 | 工作台结构版本 v8；10 张表；旧库不逐级迁移、命中即隔离重建；无迁移脚本 | 已实现（1127 B3） | `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`；`workspace-db-schema.test.ts` |
| REQ-D-02 | 进度台账为工作区文件 `.soforge/long-task/...json`（v1、256 KiB、原子写、产物为准），不落 DB、不改 schema；`conclusion` 不入台账 | 已实现 | `host/src/main/workspace-long-task.ts`；`workspace-long-task.test.ts` |

### 4.4 安全、配置与界面（REQ-P／REQ-L／REQ-U）

| 需求 | 内容 | 状态 | 落点／判据 |
| --- | --- | --- | --- |
| REQ-P-01 | 凭据不进执行面／协议／日志／审计／任务快照；工具执行一律走 `policy → approval → guard → exec`；含可执行内容目录包须显式信任并写审计（`skills.trust`／`presets.trust`） | 已实现 | `harness-runtime/src/tool-pipeline.ts`、`harness-skill`、`preset-fs.ts`、`preset-ipc.ts`；安全/隔离用例 |
| REQ-P-02 | ComfyUI 产出只写当前工作区目录内的 `outputs/images/<会话段>/`；目标位置按**解析后路径**判定包含性（含符号链接复判），不靠输入字符归一；工作区目录外禁止新建／覆盖／移动／删除，唯一例外＝用户显式自担风险且经原生对话框指认绝对路径（默认取消的**逐次**确认＋审计只记 `basename` 与路径哈希），删除类一律不走例外 | **已落码已入库、第二轮独立验收＝部分验收**（1128 编码批 2026-12-18 落码、随 `f78d8a2` 入库，测试面另经 `7499dae`）：`host/src/main/workspace-containment.ts` 已建且被读写两侧共用，例外通道只接受宿主原生对话框返回的绝对路径；未执行面实名＝在线出图 AC-01／真机两跳例外 AC-08／装机态 AC-15／**文件级**真符号链接臂（目录级 `junction` 已取真证据）。〔原句「AC 取证与装机态臂未执行」是 2026-12-18 落码轮读数，两轮独立验收后收窄为上面这份实名清单，保留供对照〕 | 靶面＝`host/src/main/workspace-output.ts` 与 `host/src/main/bindings/media-protocol.ts`（两处现读各自硬编码 `'outputs'` 字面，加上返回值模板串共三处，须同批改取常量）；拟新增 `host/src/main/workspace-containment.ts`；判据见 1128 方案验收 AC-01…AC-10 与 AC-13…AC-15 |
| REQ-L-01 | 运行时配置收口 `config/`（内置默认 → `config.yaml` → `config.local.yaml` → 环境变量）；schema 字段只增不改；无新增依赖（1127 零新依赖） | 已实现 | `apps/desktop/src/shared/config.ts`、`config/` |
| REQ-U-07 | 界面与协议统一三语 `zh-CN`／`en-US`／`ko-KR`；退场档位不在词条目录；老存档越界值读时归一并启动首轮写回 | 已实现（1127 B3） | `packages/harness-protocol/src/desktop-ipc.ts` 的 `APP_LOCALES`；`apps/desktop/src/renderer/src/locales/`；`locale-surface-retired.test.ts` |
| REQ-U-14 | 长任务终态摘要区与逐单元结论（`long-task-summary`／`long-task-unit-conclusion`）；只读 `SessionProjection.longTask`；`compact`／非终态／无结论不占位 | 已实现（1127 B2） | `SessionLongTaskCard.tsx`、三语 `workspace.json`；`long-task-card-dom.test.tsx` |
| REQ-U-15 | 启动前预算提示位（`composer-budget-hint`）：估算／越界／退化三态，只提示不阻断；桥缺失或调用失败静默降级 | 已实现（1127 B2） | `WorkspaceComposer.tsx`、`services/agents.ts`；`composer-budget-hint-dom.test.tsx` |
| REQ-U-16 | 设置中心「Agent 预设」页目录预设管理（`PresetPackagesSection`）：非内置包列表、来源根启停／路径、信任确认／撤销、不可用原因；只列 7 枚 dedicated 座位；8 角色 Skill 在技能面 | 已实现（1127 B2） | `SettingsAgentPresetsPanel.tsx`、`PresetPackagesSection.tsx`；`preset-packages-dom.test.tsx`、`settings-agent-presets-dom.test.tsx` |

## 5. 红线与不变量映射

| 不变量 | 保证者／判据 |
| --- | --- |
| 插件描述符键集 ≡ `HARNESS_PLUGIN_IDS`；非法描述符 fail-closed；配置值不进入 `ctx.plugins` 投影 | `resolveAssembly`、`createPluginCatalog`；core `plugin-descriptor.test.ts` |
| 仅 Agent 预设称 Agent；在册 0 枚 `carrier:'asset'`；`agents:list` 7 枚；角色 Skill 8 枚无 `tool` | `check-agent-keywords.mjs`、`check:ai`、`agent-preset-manifest.test.ts` |
| 长任务四键与预算预检；`report_unit` 能力面仅声明 `longTask`；结论 ≤200 字且零写入边界 | `long-task.ts`、`long-task-tools.ts`、`harness-agent-host.ts`；定向用例 |
| 台账原子写／256 KiB／产物为准；回填不伪造结论 | `workspace-long-task.ts`；`workspace-long-task.test.ts`、`agent-long-task-ledger.test.ts` |
| 调度校验次序、队列默认 1／3、取消级联；`runs` 不可绕过 | `run-scheduler.ts`；`run-scheduler.test.ts` |
| 界面只读单一投影；预算提示不阻断 | `SessionLongTaskCard.tsx`、`WorkspaceComposer.tsx`；DOM 用例 |
| 目录包信任审计与坏包隔离 | `preset-fs.ts`、`skill-provider.ts`、`preset-ipc.ts`；`preset-packages-host.test.ts` |
| 凭据不进执行面／协议／日志／审计／快照；`store` 只读白名单 | `tool-pipeline.ts`、`AgentGateway` 隔离用例 |
| 契约快照与 MCP 四工具不变；无旧字段别名/双读 | `contract-snapshot --check`；`check-package-boundaries` |
| 文档现态与计数可复算；归档可追溯 | `check:docs` 四段、`ARCHIVE-REGISTER.md` |
| ComfyUI 产出解析后仍在工作区根内（读写共用同一产出目录常量）；工作区外零删改；例外＝用户指认的绝对路径且逐次确认＋审计，删除类恒拒 | **已落码已入库、第二轮独立验收＝部分验收**（1128 编码批 2026-12-18 落码、随 `f78d8a2` 入库）：由 `host/src/main/workspace-containment.ts` 保证——写侧两道断言（解析层包含性＋`realpathSync` 复判，出界即回收本轮新建件），读取侧前缀与写侧同取该模块常量并按**工作区根**复判真实落点；`'outputs'` 独立字面除该文件外为 0（同源判据＝1128 AC-13 的字面臂，常驻机检 `host/tests/main/workspace-write-scope.test.ts`）。**判定＝部分验收（两轮独立复算）**：15 条 AC＝通过 4／部分通过 9／未执行 2，未执行面实名＝在线出图 AC-01／真机两跳例外 AC-08／装机态 AC-15（现盘无含 `app.asar` 的包件）／**文件级**真符号链接臂（目录级 `junction` 已取真证据）；判据 1128 方案验收 AC-01…AC-10 与 AC-13…AC-15。〔原句「验收棒复算前不作通过结论」属立项轮口径，其现在时于 2026-12-19 两轮复算后失效，保留供对照〕 |

## 6. 缺口与未执行（现行）

| 编号 | 事项 | 状态／去向 |
| --- | --- | --- |
| GAP-01 | 5 枚编译期空槽（`tool-llm-text`、`skill-provider-extension`、`policy-approval`／`quota`／`egress`）未实现；`ctx.policy`／可选 `ctx.workflows`／`ctx.modelAdapters` 未立项 | B4a；见 [VERSION-NEXT-BACKLOG.md](VERSION-NEXT-BACKLOG.md) |
| GAP-02 | 第三方可执行插件包与子进程隔离未实现；第三档 `signed-executable` 默认不加载 | B4b；需单独授权；不在当前版本 |
| GAP-03 | `ctx.telemetry`、LT-14 真模型 E2E、完整真机臂（在途卡片／空态／终态双档视口） | B5；LT-14 本机无端点，**未执行** |
| GAP-04 | 真实 ComfyUI 在线出图、安装态（打包后签名／升级）与全量既有设置页视觉走查 | **未执行**；不把 DOM 用例或预置投影当通过 |
| GAP-05 | 打包态 `resources/presets` 目录内容随包分发未在本批验证；管理 UI 与 IPC 已落 | 后继打包批 |
| GAP-06 | 自动产物识别、跨运行共键显式映射、独立终态摘要之外的扩展（如 `artifactPath` 进摘要） | backlog；未授权 |
| GAP-07 | 1128 产出边界红线：helper、拒绝码穿信封、三语文案、读取侧同源断言、作用域分类机检、例外通道**已落码已入库、第二轮独立验收＝部分验收**（2026-12-18 编码批落码、随 `f78d8a2` 入库；宿主＋渲染层单测臂已实跑，测试面小批再把用例数由 61 抬到 62、全量两轮绿）；15 条 AC＝通过 4／部分通过 9／未执行 2，未执行面实名＝在线出图 AC-01／真机两跳例外 AC-08／装机态 AC-15／**文件级**真符号链接臂（目录级 `junction` 已取真证据）；装机态本机不可取（现盘 `dist/` 六枚产物都只有 Electron 外壳、无 `app.asar`，历史「打包成功」读数不成立） | **决策面已清空**（Q-01…Q-10 全裁定，含「删除不走例外」「无档位」两条作废候选）；编码批已按 [1128 实施方案](02-需求/1128-ComfyUI产出工作区边界与越界例外/1128-ComfyUI产出工作区边界与越界例外-实施方案.md) 派工落码，判定已两轮独立复算并回填 1128 方案验收，剩余只是左列那几枚未执行臂的取证条件（环境／授权，非落码）。〔原句「已落码待收口……剩余是 AC 取证与装机态臂（本批未执行）」属 2026-12-18 落码轮口径，2026-12-19 两轮复算后失效，保留供对照〕 |

**当前版本无阻塞性待拍板项**；1128 的 Q-01…Q-10 已于 2026-12-18 全部裁定（终态与该批文档 §5 同读），其剩余工作只是验收取证，不阻塞当前版本收口；B4a/B4b/B5 与新增依赖按用户当次授权另行取号。

## 7. 验收基线

```bash
npm run typecheck
npm test --workspaces --if-present
npm run build
npm run smoke:desktop
npm run check:docs
npm run check:ai
node scripts/contract-snapshot.mjs --check
node scripts/check-package-boundaries.mjs
```

2026-12-18 1127 的实测读数、基线 3 项红的修复、归档清单与未执行项见
[1127 方案验收](02-需求/1127-AI-Harness目标态重塑与桌面落地/1127-AI-Harness目标态重塑与桌面落地-方案验收.md)。
基线（改前）：typecheck／build／check:docs（旧五段）／check:ai／contract-snapshot 通过；`npm test` desktop 套件 3 failed（`agent-long-task-progress`、`agent-turn-leg`、`harness-plugin-history-leg`）。
真模型端到端（LT-14）、在线 ComfyUI、安装态与完整真机臂未执行，不计入通过面。

## 8. 历史与归档

- 1119 目标态蓝图／细化设计／实施方案：`docs/design-preview/1119-*`（3 份，现行目标态设计依据）。
- 近批有效五件套：1114（对话链与章节落盘）、1115（桌面骨架与崩溃兜底）、1117（子智能体维度退场与预设目录化）、1118（三语适配收敛）、1126（目标定位修订与全预设长任务对齐）、1127（目标态重塑，已入库 `25b572c`／`eddd900`）、1128（产出边界红线，**已拍板、已落码已入库、第二轮独立验收＝部分验收**：代码 `f78d8a2`、测试面 `7499dae`、文档 `2e83662`／`07fd481`／`cbde05e`；15 条 AC＝通过 4／部分通过 9／未执行 2，未执行面实名见 §6 的 `GAP-07`。〔原句「已拍板、2026-12-18 已落码待收口」属落码轮口径，其现在时于 2026-12-19 两轮独立复算后失效，保留供对照〕）、1130（跨端工作区手机落码与 PC 登记，**部分验收**＝编译臂 RC=0 与十条不变量的代码级判据已过，真机全臂与单元层未执行（该工程现读无测试源集）；本批代码与文档随 2026-12-19 的收口提交入库）。**1129 不在上列**＝测试面取证批（轻② flake 修因＋符号链接真证据升级，无生产面改动），按定档只登记本台账与 `README.md`、不建五件套目录，判据与取证归口 1128 方案验收第二轮——「有号无目录」是刻意形态而非漏建。
- 2026-12-18 清理归档：旧 design-preview 11 份、`docs/news` 10 份、旧五件套 13 目录、移动端面 202 件（归档登记把 `apps/phone` 180 ＋ `design/mobile*` 22 一并列入清单，**实际出仓的只有 `design/mobile*`**，见下条）、旧桌面设计稿 17 件、旧根级文档 4 件、退场门禁脚本 1 件；共 310 个已跟踪文件，见 [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md)。
- 旧五件套（1098–1113）、旧 `DESIGN-AGENTS-SKILLS.md`、`docs/news`、`docs/ARCHITECTURE.drawio`、`design/mobile*` 与 `design/desktop` 不再在仓（逐项实测 `git ls-files <path>` = 0）；按归档根或 `git show bd1ab89:<path>` 回溯。
- **`apps/phone` 仍在仓**：本轮实测 `git ls-tree -r HEAD --name-only apps/phone` = 184 件、目录在盘，且无任何删除它的提交（`git log --diff-filter=D -- apps/phone` 为空）；此前「`apps/phone` 已归档出仓」的表述与现盘不符，已在 1128 收口轮按实测翻正，`ARCHIVE-REGISTER.md` 的「移动端 202 件」行仍留旧读数待其所有者处理。**2026-12-19 收口**：用户拍板「正式将移动端注册」，`apps/phone` 与 `apps/desktop` 并列为在册客户端（仓规面见 `AGENTS.md` 开头段与「手机形态」段，判定行见 `VERSION-NEXT-BACKLOG.md` 的 `NX-08`）；在册只改变路线地位，手机侧真机臂与单元层仍记未执行。
- 1131 批（2026-12-19 立项轮，〔原句写作「本批只落文档面」——只对立项轮成立；同批代码面随后落码并已入库 `3b058bc`，该限定于 2026-12-19 失效，保留供对照〕）：`docs/02-需求/1131-长任务贯通与不兼容面退场/` 五件＝目标态需求与施工卡，**不是**已交付记录；该批登记的现状读数全部以 `git show HEAD:` 口径取证，同批工作树里未提交的边界修复单列为「在途」。本批同时翻正三处陈旧面（`docs/CONTRACTS.md` 的装配组数、`docs/README.md` 的文档枚数、`AGENTS.md` 的归档现在时），并把「`agents:run-resume` 通道描述」「`AI-CONSTRAINTS.md`／`DESIGN-PRESET-SPEC.md` 的 15 份枚数」等**必须随落码同批改**的面留在 `docs/VERSION-NEXT-BACKLOG.md` §3 待办，不提前写成现状。
- 1131 批收口轮（2026-12-19）：上一条挂在 §3 的「必须随落码同批改」面已按现盘逐面改完——`docs/CONTRACTS.md` 的两条死通道描述与 `AgentRunStatus` 挂起态、`AGENTS.md` 与两份规范件的 `progressMode` 档位、`sessionShape`／`free-create` 轴、`docs/DESIGN-LONG-TASK-SPEC.md` 与 `docs/DESIGN-PRESET-SPEC.md` 的步骤 `kind` 双轴口径、`packages/harness-agent/agents/*/AGENT.md` 的休眠链句，统一取「现读＝入库态 `3b058bc`」单档；被推翻的旧句按批内纪律留〔原句…于 2026-12-19 失效，保留供对照〕，不整段抹历史。独立验收判定回填在该批五件套的 `…-方案验收.md`（终局＝部分通过）；本仓不设全局测试报告页（`docs/README.md` §5 的不变量），故本批不新建 `docs/test-report.md`，取证件按纪律留在仓外 `tmp/1131-*`（`git check-ignore tmp` 退出码 0）。
