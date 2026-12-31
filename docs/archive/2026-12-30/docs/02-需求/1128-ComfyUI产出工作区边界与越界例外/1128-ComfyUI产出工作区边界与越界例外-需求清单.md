# 1128 ComfyUI产出工作区边界与越界例外 — 需求清单

| 项 | 值 |
| --- | --- |
| 需求号 | 1128 |
| 名称 | ComfyUI产出工作区边界与越界例外 |
| 状态 | **已落码已入库、第二轮独立验收＝部分验收**（2026-12-18 立项只交付文档面，同日编码批落码、随 `f78d8a2` 入库，测试面另经 `7499dae`；同日用户已对 §5 的 Q-01…Q-10 **全部拍板**，本批**无待决项**；`I-01`…`I-09` 全部落盘（实况见实施方案 §5 末段）；两轮独立验收后的分布＝通过 4（AC-06／AC-10／AC-11／AC-12）／部分通过 9／未执行 2（AC-01 在线出图、AC-15 装机态），另**文件级**真符号链接臂仍欠环内授权（目录级 `junction` 已取真证据）、真机两跳例外即 AC-08 的原生确认框人工指认腿未取（该条判部分通过），判定见[方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md)）。〔原句「`AC-01`…`AC-15` 除文档面两条外全部未执行」是立项与落码轮口径，2026-12-19 两轮复算后失效，保留供对照〕 |
| 关联文档 | [方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) · [实施方案](1128-ComfyUI产出工作区边界与越界例外-实施方案.md) · [方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md) · [前端对接文档](1128-ComfyUI产出工作区边界与越界例外-前端对接文档.md) |
| 上游依据 | 用户 2026-12-18 原话（§1.1）· 本需求号取自 `docs/02-需求/` 现扫最大号 1127 之后的下一号 · 红线登记面 `docs/REQUIREMENTS.md` §5 |
| 在飞冲突 | 另一棒正在改审计与契约面：`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts`、`host/src/main/audit-store.ts`、`host/src/main/harness-bindings.ts`、`host/src/main/harness-agent-host.ts`、`host/tests/main/preset-packages-host.test.ts`、`docs/CONTRACTS.md`、`docs/VERSION-NEXT-BACKLOG.md`（拍板轮 `git status --porcelain` 现读这 8 件均为 `M`）；本批**只引用其机制、不改那些文件**——例外通道的审计条目键名与 `HarnessErrorCode` 是否扩集仍由该棒定稿 |

## 1. 来源与裁定

### 1.1 用户原话（逐字，含错字）

> 「4中的ComfyUI相关的所有输出仅能输出到工作区目录中（默认工作区中 /outpts/imags目录下），禁止删改工作区目录外的任何内容。有且只有一种列外，用户明确自己一直风险，且明确指出绝对路径的文件。」

原话逐字保留（含错字）作为红线来源，不做润色改写。四项辨认已于 2026-12-18 由用户逐条拍板（见 §1.2 与 §5），本文按裁定口径叙述；确认框与界面文案**不引用原话**（Q-03=B），错字不入词条。

### 1.2 辨认与指代（已裁定）

| 原文字面 | 读法候选 | 对验收叙述的影响 | 终态 |
| --- | --- | --- | --- |
| 「4中的」 | ① 用户前文清单第 4 项（生图/出图能力）；② 1127 实施方案的步骤 4；③ 出图工作流的第 4 阶段 | 决定红线作用域是「ComfyUI 出图链」还是更大的面 | **已裁定 Q-01＝①「ComfyUI 产出链」**；候选 ②③ 作废 |
| `/outpts/imags` | 更正为 `outputs/images`，或按字面建目录 | 决定目录名与所有文案、测试夹具字面 | **已裁定 Q-02＋Q-05＝`outputs/images/<会话段>/`**；「取用户字面 `outpts/imags`」与「维持现状 `outputs/<会话段>`」两候选作废 |
| 「列外」／「一直风险」 | 「例外」／「自担风险」 | 只影响引用文案，不影响行为 | **已裁定 Q-03＝B（规范表述，不引原话）**；「引用原话并标注」候选作废 |
| 「禁止删改工作区目录外的任何内容」 | ① 仅约束 ComfyUI 相关行为；② 约束宿主进程全部写盘/删除 | ②的字面会把应用自身状态（`userData` 存档、凭据、审计日志、`%TEMP%` 探针副本）与原生「另存为」对话框一并判为违规 | **已裁定 Q-04＝产出链＋删除类全覆盖（D-01 A）**；应用自身状态**不作默认隐含**，改为显式豁免清单（见[方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) §2.5）；「宿主全写盘纳管」（D-01 B）候选作废 |

### 1.3 取号与基线

- 取号口径：`ls docs/02-需求` 现读目录集为 1114／1115／1117／1118／1126／1127／**1128**（7 个）；立项当轮的最大号是 1127、`1128` 在全 `docs/` 内 0 命中；闸门需求号形制是 `\d{4}[a-z]?`（`scripts/check-five-piece.mjs` 的 `numRow`），撇号不可用，故本批取 **1128**。下一号每次现扫，不沿用本行数。
- 基线（拍板轮现读）：HEAD 仍为 `eddd900`（其前 `25b572c`）；本批**不新增提交**，故五件套与两处索引在盘上是「已跟踪改动＋本目录未跟踪」形态。工作树同时含他棒在飞改动，枚数会随轮次涨落、本行不记数——判据只记形制：**本批 owned 面**＝`docs/REQUIREMENTS.md`／`docs/README.md` 两条已跟踪改动＋本目录 5 份未跟踪；**他棒面**＝上表「在飞冲突」列出的 8 件（`host/src/main/audit-store.ts`、`host/src/main/harness-bindings.ts`、`host/src/main/harness-agent-host.ts`、`host/tests/main/preset-packages-host.test.ts`、`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts`、`docs/CONTRACTS.md`、`docs/VERSION-NEXT-BACKLOG.md`）与 `apps/phone` 若干件。落码棒开工前须现读 `git status --porcelain` 复核这 8 件是否已收口入库，并确认本批的四个改造面（`host/src/main/workspace-output.ts`、`host/src/main/bindings/media-protocol.ts`、`host/src/main/bindings/ipc/transport.ts`、`host/src/main/bindings/ipc/workspace-ipc.ts`）拍板轮现读**均为干净**，落码时不与在飞棒撞同一文件。本批写盘只限本目录 5 份与两处索引，代码面零改动。
- 本文所有源码事实的采集口径见[方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) §2 与[实施方案](1128-ComfyUI产出工作区边界与越界例外-实施方案.md) §8（同一轮 Node 自扫，命令逐字可复算）。

## 2. 产品意图

| 维度 | 内容 |
| --- | --- |
| 参与者 | 已登录并在某工作区内出图的用户；ComfyUI 引擎（外部 HTTP 服务）；宿主主进程（唯一写盘者） |
| 触发 | 出图成功后的自动落盘（桌面渲染层逐张调用保存产出通道），以及用户主动「另存为／下载」 |
| 预期 | 自动落盘的每张产出都出现在**当前工作区目录之内**的约定子目录；用户能看到该相对路径；除唯一例外通道外，任何环节都不在工作区目录之外新建、覆盖、移动或删除内容 |
| 规则与状态 | 边界判据是**解析后的真实路径**是否落在工作区根内（含符号链接落地后），不是输入字符串看起来是否安全；工作区根只能由宿主按 `workspaceId` 解析，渲染层不回传路径（该不变量已由 `packages/harness-protocol/src/desktop-ipc.ts` 的 `WorkspaceEnvInfo` 注释声明） |
| 反馈与恢复 | 越界即**拒绝并可见**：给出稳定错误码与本地化文案，不得静默回退成「显示远端图但提示成功」；例外通道要先经原生确认框（默认项＝取消），并留一条审计记录 |
| 可观察判据 | 产品判据：出图后工作区内可数到新增文件，且工作区外无任何新增/改动。工程判据：见[方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md) AC-01／AC-02／AC-05（含注入必红臂） |

## 3. 现状基线（2026-12-18 现读）

自动落盘链共 5 跳，逐跳文件与符号：

1. `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 的 `saveWorkspaceOutput` 调用（出图完成后逐张 `Promise.all`，失败臂是 `.catch(() => null)`）。
2. `apps/desktop/src/renderer/src/services/desktop.ts` 的 `saveWorkspaceOutput` → `callBridge`。
3. `apps/desktop/src/preload/index.ts` 的 `workspaceSaveOutput` → `IPC.workspaceSaveOutput`（线名 `workspace:save-output`）。
4. `host/src/main/bindings/ipc/workspace-ipc.ts` 的 `handle(IPC.workspaceSaveOutput, …)` → `saveComfyOutput(db, currentWorkspaceUser(), args)`。
5. `host/src/main/workspace-output.ts` 的 `saveComfyOutput`：根＝`db.workspacePath(userId, args.workspaceId)`，目录＝`join(root, 'outputs', sessionDir)`，落名＝`safeSegment` 后的 `name`＋`extname(filename)`＋冲突递增后缀；返回的 `relPath` **另用模板串** `outputs/${sessionDir}/…` 独立拼前缀，不复用上面的 `directory`。

| 现状事实 | 证据（符号级，行号请现读） | 与红线的差距 |
| --- | --- | --- |
| 产出已落在工作区目录**内** | `saveComfyOutput` 用 `db.workspacePath` 取根，根只来自 `workspaces.path` 列 | 现盘目录是 `outputs/<会话段>`；已裁定为 `outputs/images/<会话段>/`（Q-02＋Q-05），属落码改动面而非现状 |
| `'outputs'` 在盘上是**三处独立字面**，不是常量 | `host/src/main/workspace-output.ts` 两处（`join(root, 'outputs', sessionDir)` 与返回值的模板串 `outputs/${sessionDir}/…`）＋ `host/src/main/bindings/media-protocol.ts` 一处（`resolve(root, 'outputs')` 后 `startsWith(outputsRoot + sep)`） | 改目录字面必须三处同批改并共取一个导出常量，否则「写出成功但界面 404 破图」；对应 I-01／I-02／I-06 同批与新增判据 AC-13 |
| 该腿零「包含性断言」 | 同文件内既无 `startsWith(root + sep)` 判定，也无所在目录/目标的 `realpathSync` 复判 | 安全性目前只靠 `safeSegment` 的字符归一（见下） |
| `safeSegment` 确实吃掉穿越 | `replace(/[^\w.-]+/g, '-')` 把分隔符与 `..` 里的点之外的字符并成 `-`，再 `replace(/^[-.]+/, '')` 剥掉开头点划，故 `..`／`../../windows`／`/etc/passwd` 都塌成单个安全段 | 但**末段扩展名**走 `extname(args.image.filename)`，来自 ComfyUI 响应，未过归一也无扩展名闭集 |
| 工作区根本身是任意绝对路径 | `host/src/main/workspace-db.ts` 的 `workspaceDir`（默认工作区落 `userData/cloud-workspace`、`workspaces`）与 `workspaceAdd` 的原生目录选择器 | 「工作区外」是有定义的：按该工作区记录的 `path` |
| 拒绝路径现在不可分辨 | 渲染层对保存失败统一 `.catch(() => null)` 后回退 `comfyViewUrl`，只在有失败时弹 `workspace.toasts.outputSaveFailed` | 越界拒绝会与「引擎离线」「磁盘满」共用一条文案，且不区分「未落盘」 |
| 仓内已有三处可复用范式 | `host/src/main/workspace-article.ts` 的 `safeTarget`（resolve＋`startsWith` 双前缀）；`host/src/main/workspace-read.ts` 的 `realpathSync` 双判；`host/src/main/workspace-long-task.ts` 的 `artifactFileExists`＋`packages/harness-tool/src/workspace/read.ts` 的 `normalizeWorkspaceRelativePath` | 未收敛为统一 helper，新腿可各写各的（R-08 要收口） |
| 「产出目录收成单一常量」已有正例 | `packages/harness-tool/src/workspace/article-write.ts` 的 `export const ARTICLE_OUTPUT_DIR = 'outputs/articles'`（经该包 `src/index.ts` 的 `export *` 进入包公开面），被 `host/src/main/workspace-article.ts` import 后同时用于写侧与 `resolve(join(root, ARTICLE_OUTPUT_DIR))` | 证明「读写同源常量」在本仓可行；本批的图片链三个消费点全在 host、包侧无消费者，故常量落 host（实施方案 §4），AC-13 的普查形制与该常量一致＝「定义文件之外字面命中 0」 |
| Agent 可读白名单不含图片目录 | 生产面的 `readScope` 目录字面只有一处：`packages/harness-agent/src/identity.ts` 的 `readScope: ['outputs/articles']`（其余命中全在测试夹具） | 新目录 `outputs/images` 落码后仍不在任何长任务读白名单内——现状即如此、非本批引入，本批也不改它；「让 Agent 读图」须另立需求 |

## 4. 需求拆解

| 编号 | 参与者／触发 | 结果 | 产品判据 | 状态 |
| --- | --- | --- | --- | --- |
| R-01 | 用户在工作区内出图 | 每张产出写入该工作区目录内的 `outputs/images/<会话段>/`（Q-02＋Q-05 已裁定，字面见实施方案 §4） | 出图后工作区内可数到新增文件，路径前缀＝`outputs/images/<会话段>/` | 已确认（目录字面已定稿） |
| R-02 | ComfyUI 响应或渲染层给出文件名／会话 id／名称 | 这些外部输入不得决定工作区根之外的任何位置：先归一，再做**解析后包含性判定**（含符号链接） | 穿越注入、绝对路径注入、盘符注入三种输入都不产生工作区外文件 | 已确认 |
| R-03 | 任意环节需要清理或覆盖既有产出 | 只允许在工作区根内操作；工作区根之外一律不删不改不移动（含同名覆盖） | 工作区外的既有文件在整轮出图后字节不变 | 已确认 |
| R-04 | 用户明确自担风险并点名的绝对路径 | 唯一例外通道**只放开写类**操作：宿主原生文件对话框指认＋默认项＝取消的警告确认＋**逐次确认、不提供可复位档位**（Q-07=A／Q-10=A 已定稿）；删除类一律不走例外 | 未经确认不写；确认后写到用户点名的位置；仓内无可拨动的「允许越界」开关档位 | 已确认（通道形态已定稿＝D-05 ①） |
| R-05 | 例外通道被使用 | 必留一条审计记录，且确认框默认项＝取消；审计按 Q-08=A **只记 `basename` ＋路径哈希**，不记绝对路径 | 每次例外都可数到一条审计；拒绝确认时审计不新增；审计件内不出现完整外部路径 | 已确认（条目键名仍由在飞审计棒定稿，该件现读为 `M`） |
| R-06 | 落盘被边界规则拒绝 | 用户看到可行动的拒绝文案（稳定错误码＋本地化），且界面不得把未落盘冒充已落盘 | 拒绝场景下界面出现区别于「引擎离线／磁盘满」的文案；卡片来源标记与实际落盘一致 | 已确认 |
| R-07 | 打包模式（安装态／解包态）运行 | 同一边界规则生效（Q-06=A 已裁定），工作区根解析差异不得成为绕过面 | 判据＝AC-15（装机态复算一轮出图与一次越界注入）；本机无可用安装包，**标未执行** | 已确认（验证臂未执行；本轮实测 `dist/` 六枚包件的 `resources/` 均只有 `default_app.asar`、无 `app.asar`，故历史「打包成功」读数不得沿用） |
| R-08 | 后续任何新增写盘腿 | 必须声明作用域（产出／工作区内已断言／应用自身状态／用户显式指认／非运行期／只读）并给出包含性断言或排除理由；应用自身状态的豁免**写成显式清单**而非默认隐含（Q-04 裁定的直接要求，清单见[方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) §2.5） | 机检：作用域未分类的写盘命中为 0（判据是「未分类＝0」这一不变量，**不写死命中数**） | 已确认 |

工程交付项（不以构建成功替代用户结果）：

| 编号 | 交付 | 关联 |
| --- | --- | --- |
| E-01 | 统一的工作区包含性断言 helper（包名／函数名见实施方案 §5 I-01） | R-02、R-03、R-08 |
| E-02 | 稳定错误码 + 三语文案（`host/src/main/locale.ts` 与渲染层 `workspace.json`） | R-06 |
| E-03 | 例外通道（宿主侧对话框＋确认＋审计）与其机检臂 | R-04、R-05 |

## 5. 裁定终态（Q-01…Q-10，2026-12-18 用户拍板）

已确认（用户原话直接支撑）：产出只能落工作区目录内；禁止删改工作区目录外的内容；唯一例外要求「用户显式自担风险」＋「显式点名绝对路径」两者同时成立。

下列 10 项**已全部拍板，本批不存在阻塞落码的待决项**。「被作废候选」列写明哪些选项不再可被重新提起，落码棒与后续批次据此执行。

| 编号 | 问题 | 终态（裁定值） | 被作废候选 | 对落码的直接要求 |
| --- | --- | --- | --- | --- |
| Q-01 | 「4」指代 | 指 **ComfyUI 产出链** | 「1127 实施方案步骤 4」「出图工作流第 4 阶段」两读法 | 红线叙述与 AC 覆盖面只按产出链展开；宿主其余写盘面按 Q-04 的豁免清单处置 |
| Q-02 | 产出子目录字面 | 用户字面成立：**`outputs/images`**，其下按 Q-05 分会话段 | 取原文错字字面 `outpts/imags`；维持现状不带 `images` 层 | 盘上三处 `'outputs'` 独立字面（本文 §3）必须共取一个导出常量；`relPath` 前缀变为 `outputs/images/…` |
| Q-03 | 确认框与界面文案是否引用用户原话 | **B 用规范表述，不引原话** | A 引用原话并标注「原文」 | 文案键落 `host/src/main/locale.ts` 三语目录与渲染层 `workspace.json` 三语；错字不入词条 |
| Q-04 | 红线作用域 | **产出链＋删除类全覆盖**（＝D-01 A）；应用自身状态（`userData` 存档／凭据／审计日志／临时探针回收／原生「另存为」）**不判违规，但豁免必须写成显式清单** | B 宿主进程全写盘／删除纳管 | 落码批同批交付豁免清单（方案评估 §2.5）与「作用域未分类命中＝0」机检（实施方案 I-08）；不得把豁免留成读代码时的现场判断 |
| Q-05 | 是否保留会话子目录 | **保留**：终态目录＝`outputs/images/<会话段>/` | 平铺 `outputs/images/`＋冲突递增；维持现状 `outputs/<会话段>` | 1127 已交付的会话分层指认面（`artifactFileExists` 消费相对路径）随新前缀同步；历史 `relPath` 不迁移、不改名 |
| Q-06 | 打包模式是否同规则 | **A 同规则**；装机态验证臂标**未执行** | B 打包态另定规则 | 见方案验收 AC-15 的复算步骤；并**禁止沿用历史「打包成功」读数**——本轮实测 `dist/` 六枚包件的 `resources/` 都只有 `default_app.asar`（方案验收 F-7），装机态预设根亦缺失（F-8） |
| Q-07 | 删除类可否走例外通道 | **一律不可**：例外只放开写类 | B 可＋二次确认；C 可且只记审计 | 删除类请求恒拒，且与写侧越界拒绝同码同文案；方案验收 AC-08 只断「删除恒拒」＋「写类确认取消即零写零审计」 |
| Q-08 | 审计是否记录绝对路径 | **A 只记 `basename` ＋整路径哈希前缀** | B 记全路径 | 条目键名仍由在飞审计棒定稿（该件现读 `M`）；落码棒不得把外部绝对路径写入审计件 |
| Q-09 | `apps/phone` 是否适用 | **A 显式排除并登记** | B 一并约束 | 本批不改 `apps/phone`（该面正被他棒修改，属在飞面、枚数不记数）；排除声明落本文 §6 与前端对接文档 §1 |
| Q-10 | 例外可否记住档位 | **A 逐次确认，不提供可复位档位** | B 仿 `confirm:set-external-policy` 增设一档 | 前端不出现「允许越界写入」开关；宿主不为该通道新增持久化档位键；既有 `externalConfirmPolicySet` 形制不被扩用到本通道 |

## 6. 范围与非目标

**包含**：ComfyUI 产出的自动落盘链边界（R-01…R-03）；拒绝路径的错误码与用户可见反馈（R-06）；例外通道的行为契约（R-04、R-05）；写盘腿作用域分类与机检判据（R-08）；三语文案口径。

**不包含**：应用自身状态存储（`userData` 下的存档、凭据、审计、窗口态）迁移进工作区；ComfyUI 引擎侧输出目录配置（属引擎配置，不在宿主边界层）；`read_workspace` 读面白名单（1127 已收口，本批只登记与写侧的口径差）；预设／技能「根路径」接受任意绝对路径这一既有意图的改造（列为 D-07 观察项，本批不改行为）；`apps/phone`；打包签名与升级路径；历史产出的搬迁与清理。

**兼容行为**：已存在的历史产出（现盘前缀 `outputs/<会话段>/…`）不迁移、不改名，指认面按记录里的相对路径读取。

## 7. 偏差与边界

- 用户字面要求 `outputs/images`，现盘写 `outputs/<会话段>`：差异已由 Q-02＋Q-05 裁定为 `outputs/images/<会话段>/`（字面与 1127 的会话分层同时成立）。本批仍未改码（边界是「只写文档」），落点见实施方案 I-02。
- 用户字面「禁止删改工作区目录外的任何内容」按裁定作用域执行（Q-04＝产出链＋删除类全覆盖）后，与仓内既有必需行为（存档轮转删除、临时探针副本回收、原生「另存为」）**不冲突**：这些腿进入**显式豁免清单**（[方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) §2.5），逐条给归属与理由，而不是默认隐含——这是 Q-04 相对上一版叙述的实质变化。
- 例外通道与「渲染层不回传路径」不变量已按 D-05 ① 定稿：例外也走宿主侧原生对话框指认，不给 IPC 请求体新增绝对路径字段——后者会把边界判据变成「信渲染层传进来的路径」，与红线本身矛盾。档位面按 Q-10=A 定稿为**逐次确认、不做可复位档位**，故仓内既有的 `confirm:set-external-policy` 形制不被扩用到本通道（候选 B／C 作废）。
- 打包态两条新实测改变了 Q-06 的**处置描述**（规则本身仍是同规则）：本轮实测 `dist/` 六枚产物目录（现扫 277 项，`dist/` 由 `.gitignore` 忽略）里，每枚的 `win-unpacked/resources/` 与同批的 `win-unpacked.tmp/resources/` 都只有 `default_app.asar`，**全树 0 枚 `app.asar`**；`1117-pack`／`1117-pack2`／`1117-pack3` 的 `win-unpacked` 只带未改名的 `electron.exe`（＝只有 Electron 运行时外壳），`1127-pack`／`1127-pack2`／`desktop` 连 exe 都没有；六枚都无 NSIS 安装包，而 `apps/desktop/electron-builder.yml` 明明声明 `asar: true`（`dist/desktop/builder-effective-config.yaml` 同读亦为 `asar: true`）⇒ 历史批次以「`dist/` 有产物」为据的「打包成功」读数不成立。同批还实测 `extraResources` 只带 `config.yaml` 与 `skills`，而 `host/src/main/index.ts` 打包态按 `join(process.resourcesPath, 'presets')` 取预设根 ⇒ 装机态预设项目根不存在。两条只登记（方案验收 F-7／F-8 与 AC-15），修复归相应批次，本批不动代码面，也不得沿用旧「已验证」口径。
- 本批未改 `docs/CONTRACTS.md`（他批在写），错误码与 IPC 通道名的契约增量登记在实施方案 §4，由落码棒同批写契约。
