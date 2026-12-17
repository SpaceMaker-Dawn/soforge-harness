# 1114 预设Agent对话链与章节落盘 — 需求清单

| 项 | 值 |
| --- | --- |
| 需求号 | 1114 |
| 名称 | 预设Agent对话链与章节落盘 |
| 状态 | **五件套已建、采用面部分落码**（2026-12-16 按用户「先五件套再进代码」放行，顺序按 `.agents/skills/new-requirement-five-piece/SKILL.md` 的阶段门执行；2026-12-17 现读更新）。R-01（形态轴退场）／R-04…R-07（对话呈现、推理可见、流式、写侧不放大）／R-12（残缺落定）／R-13（两条执行链覆盖）／R-14（正文 Markdown 排版）已落码并回填用例读数；R-02 的界面半边与座位放开**均已落**（`OPEN-11` 由用户 2026-12-17 答复「放开到全部 15 枚」，落点＝I-13，判据改判的原句见方案验收 §4 改判 7），放开后的真机下拉条目走查未执行；R-03（多轮接住）自 2026-12-17 第三轮起有**用例臂与注入臂**读数，真机两问两答臂未执行；R-08…R-11（章节落盘、大纲规划、追问、按章写文件）随 I-09／I-10 于 2026-12-17 第四轮落码——写盘的磁盘对照与越界/拒绝臂有**用例层**读数（方案验收 AC-16／AC-17），依赖模型应答的真机臂未执行，且 R-10 的「首轮回复是问句」与落码词形（缺项标注「待用户确认」的清单）存在**口径差**，登记在实施方案 §7 而未静默改判据。E-01…E-15 是工程交付项；§3 全部是**改前盘口**的对照事实，不随落码改写。本件不声称任何验收已通过，逐条读数与未执行面见[方案验收](1114-预设Agent对话链与章节落盘-方案验收.md) §2／§3。 |
| 关联文档 | [方案评估](1114-预设Agent对话链与章节落盘-方案评估.md) · [实施方案](1114-预设Agent对话链与章节落盘-实施方案.md) · [方案验收](1114-预设Agent对话链与章节落盘-方案验收.md) · [前端对接文档](1114-预设Agent对话链与章节落盘-前端对接文档.md) |
| 上游依据 | [REQUIREMENTS](../../REQUIREMENTS.md) §1 的 N1／N4 与 §5.2 的 `REQ-G-*` 域 · [CONTRACTS](../../CONTRACTS.md)「形态轴」与「方法与事件」两节 · [DESIGN-AGENTS-SKILLS](../../DESIGN-AGENTS-SKILLS.md) §11 判定表与 §12 缺口清单 · [1107 需求清单](../1107-会话模式角色扩展/1107-会话模式角色扩展-需求清单.md)（15 枚预设与可调集判据的上一批） · 行文规范 `.agents/skills/five-piece-writing-standard/SKILL.md` |
| 索引 | 已登记：`docs/README.md` §2 的逐文档表在册本需求五件套行；`docs/REQUIREMENTS.md` §1 现态表新增本批行。两处的行数与总份数随每批变化，本件不钉数字（复算 `find docs -name '*.md' \| wc -l`）。 |

## 1. 来源与裁定

### 1.1 用户原话（逐字）

> 「所有的预设智能体，都必须具备基础的AI对话能力，并且系统回复时期望展示思考内容，并且流式输出内容，小说模式需要能按照章节输出内容，并且输出内容到当前工作区的 outpu/articles 中，包含根据用户输入的内容规划大纲，需求不明确时追问用户。会话态不再有创作模式和分析模式，这些都是之前的理解误差做出来的东西，正确的需求一直都是需要预设Agent功能。」

随请求附 1 张桌面会话区截图（约 1672×1254，画面里是「小说创作智能体」会话：一枚「未命名计划／已批准」卡带「缺少标题：计划正文首行必须是「# 标题」」的告警、用户消息「主角：陈传青。风格：末世文…」、一张**只有头部与「轮次 第 1 轮／已完成 26.7s」而正文空白**的智能体卡片、输入框工具位显示「完全访问」「进入规划」与「DeepSeek-V4.1 Flash」）。截图属过程证据、**不入仓**（纪律见 `docs/README.md` §4）。

原话里的 `outpu/articles` 按笔误处理，实际口径为工作区内的 articles 产出目录，目录形制由用户在同批拍板里定为 `outputs/articles`（见 §1.2 末行）。

### 1.2 本批拍板（由本棒提问、用户逐项选择，2026-12-16）

| 问题 | 用户选择 | 落到本件的口径 |
| --- | --- | --- |
| 「会话态不再有创作模式和分析模式」退到哪一层？ | **「全退场（协议+界面+用例）」**：删协议形态轴元组与 `AgentRunInput.mode`、删执行器规格表、删渲染层形态菜单与卡片 badge、删描述符 `forms` 投影、删六语形态词条，58 件相关用例跟改，同批更新 `AGENTS.md` 红线与 `docs/CONTRACTS.md` | R-01，D-01 |
| 「展示思考内容 + 流式输出」做到多深？ | **「流式 + 模型推理原文（全链）」**：模型适配层加 SSE 解析与推理字段透传、网关加增量回调、协议加 token 级事件、新推送腿、渲染层增量渲染与折叠式思考区 | R-05／R-06，D-04／D-05／D-06 |
| 章节内容怎么落到当前工作区？ | **「工具写 + `outputs/articles`」**：新增工作区写文件工具、走 `policy → approval → guard → exec`、目录与生图产出同根统一为复数 | R-11，D-07／D-08 |
| 这批怎么切号、按什么顺序交付？ | **「1114 单号四包 + 先五件套」**：四件事并一个需求号，先交付五件套再进代码 | §8 第 1 条 |

### 1.3 原话拆解与释义

| 原话片段 | 释义 | 落点 |
| --- | --- | --- |
| 「所有的预设智能体，都必须具备基础的AI对话能力」 | 任一预设被选为座位后，用户可以直接与它对话并看到它的回答——不是只能跑一条固定链 | R-02／R-04 |
| 「基础的AI对话能力」的隐含前提 | 对话是多轮的：模型必须看得见同一会话里前几轮说过什么。**现盘做不到**（§3「轮次上下文」行） | R-03，D-02／D-03 |
| 「系统回复时期望展示思考内容」 | 回复要能展开模型的推理原文，而不只是终稿 | R-05 |
| 「并且流式输出内容」 | 正文边生成边上屏，不是憋完整段再出 | R-06 |
| 「小说模式需要能按照章节输出内容」 | 小说预设的产出单位是「章」，逐章成文 | R-08 |
| 「并且输出内容到当前工作区的 outpu/articles 中」 | 章节正文要落成当前工作区目录里的文件，而不是只活在会话卡片里 | R-11 |
| 「包含根据用户输入的内容规划大纲」 | 从用户给的主角／风格／世界观先产出一份大纲，再按大纲写章 | R-09 |
| 「需求不明确时追问用户」 | 信息不足时先问、不硬编；下一轮要接得上（依赖 R-03） | R-10 |
| 「会话态不再有创作模式和分析模式」 | 形态轴是理解误差的产物，要从会话态里拿掉 | R-01 |
| 「正确的需求一直都是需要预设Agent功能」 | 唯一真相载体是预设 Agent：能力差异表达为预设自带的可调集／工具面／提示词，而不是界面上一枚形态选择器 | R-01／R-02，D-10／D-11 |

### 1.4 取号现扫（**建件时点**读数，2026-12-16 本棒 Node 读盘实测；写下后命中数即变化，只作当时取号依据）

| 现扫项 | 命令 | 读数 |
| --- | --- | --- |
| `docs/02-需求/` 在册目录号 | `ls docs/02-需求/` | 最大号 1113，**1114 目录不存在**（本批新建）；1108／1109／1110／1111／1112／1113 各已由对应批次占号 |
| 「1114」是否已被用作需求号 | 对 `docs/` 与 `README.md`／`AGENTS.md` 扫 `1114` | 仅命中 `docs/design-preview/1110-…-设计预览.html` 与 `1111-…-设计预览.html` 第 10 行的 CSS 色值 `#0f1115` 一类子串，**无一处是需求号** |
| 代码面占号 | 对 `apps/desktop/src` 与 `apps/desktop/tests` 扫 `1114` | 0 命中 ⇒ 本批取号与落码同号 |

## 2. 产品意图与业务规则

| 字段 | 内容 |
| --- | --- |
| 参与者 | 已启动桌面端、已选定工作区、在会话里与预设智能体协作的用户（含访客态——访客态能进输入面但取不到出图与写盘链，见 §5.2） |
| 操作 | 选一枚预设智能体 → 用自然语言说出诉求 → 读它的回答（含可展开的思考过程）→ 信息不足时回答它的追问 → 对小说预设说「开始写」→ 在需要时确认写盘 |
| 预期结果 | 会话区里出现**可读的助手回复正文**，边生成边上屏；「思考」区可展开模型的推理原文；换任何一枚预设都是同一套对话体验，差异只在它能调谁、能写什么；小说预设先给大纲、逐章成文，并把每章正文写成当前工作区 `outputs/articles/` 下的文件，界面上给出可点开的相对路径 |
| 规则与状态 | ① **会话态不再有形态轴**：用户不能选「创作／分析」，卡片不再显示形态 badge；一次运行是「和这枚预设说话」，差异全部来自预设声明。② **一轮问答是会话事实**：用户提交与助手终稿各追加一条会话事件，模型请求的历史由宿主按会话标识从事件面重建——客户端不再上送历史，也不另有第二份对话真相。③ **增量不是事实**：token 级流只用于渲染，运行结算时那一步的正文与推理原文才是可回看、可重放的内容；刷新或重进会话后仍能读到终稿与思考，但不重放逐字过程。④ **写文件是受管调用**：章节落盘经调用边界判定，档位为「逐次确认」时每次写盘都要用户点头，「自动放行／完全访问」按既有档位语义免应答并记审计。⑤ **追问不是失败**：模型只回一句问话、不调任何工具，本轮即正常完成，会话停在等待用户输入的状态 |
| 反馈与恢复 | 模型不支持推理字段时「思考」区整块缺席（不显示空壳、不显示假文案）；流式连接中断时正文按已收到的部分落定并显式标注中断，用户可重跑该轮；写盘被拒（用户拒绝／越界路径／磁盘失败）时界面给出被拒原因与目标相对路径，已生成正文仍在会话里不丢；取消运行沿用既有取消语义，已写出的文件不回滚（登记为残余，见 §5.2） |
| 可观察判据 | 会话卡片内出现助手正文节点且随生成逐字增长；「思考」区可折叠展开；同一会话连发两轮后模型请求里含第一轮内容；`outputs/articles/` 下新增 `.md` 文件且界面回显其相对路径；界面与协议两侧均扫不到形态轴词面（`analyze`／`create` 的形态语义）；档位为「逐次确认」时写盘前弹出确认 |

**业务规则（本批新增的两条）**：

1. **会话真相只有一处，模型看得见的必须留痕**。多轮上下文不能靠客户端每次上送一份历史副本，也不能只活在渲染层内存里——那样重进会话、重跑、审计三条链各拿各的上下文。规则定为：一轮问答先落会话事件，宿主再据此组历史，于是「模型可见」与「已记录」天然等价。
2. **能看见回复，就必须能看见它是谁生成的、写了什么到盘上**。正文渲染、思考展示、写盘回显三件事共用同一份运行结算事实，不为流式另开一条「界面上有、盘上没有」的展示腿。

## 3. 现状基线（采集时间 2026-12-16，采集方式＝Node 读盘 + 全源检索 + 正式构建真机截图对照；本节描述**改前**盘面，保留作对照）

| 面 | 改前事实 | 采集方式 |
| --- | --- | --- |
| 回复正文渲染 | 模型每轮文本写进步骤快照的 `output`（`packages/harness-agent/src/loop.ts` 的 `completionOutputOf`），但 `apps/desktop/src/renderer/src/workspace/agentCard.ts` 的 `stepDocsOf` 只映射 `key/kind/title/status/durationMs/error/turnIndex/callIndex`，**`output` 整块丢弃**；`apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx` 全文 `output` 命中 **0** 条。唯一渲染文字的会话气泡 `WorkspaceUserMessage.tsx` 显示的是**用户**输入 | 读盘 + `grep -c output` 于视图件 |
| 轮次上下文 | `packages/harness-agent/src/loop.ts` 的 `runAgentLoop` 每次从 `[system, 运行输入]` 两条消息起步，循环内只追加本轮 assistant 与工具结果；`AgentRunInput`（`packages/harness-protocol/src/index.ts`）无历史字段。**一次运行看不见上一次运行** | 读 `runAgentLoop` 消息初始化段 |
| 会话事件词表 | `packages/harness-domain/src/session-projection.ts` 的 `SESSION_EVENT_KINDS` 现 10 枚（`plan/set`／`plan/step`／`plan/mode`／`goal/set`／`todo/write`／`tool/call`／`tool/result`／`system/trim`／`skill/load`／`agent/select`），**无用户轮次、无助手轮次**；`session_events` 表按 `(session_id, seq)` 追加 | 读该常量 + `host/src/main/workspace-db.ts` 建表段 |
| 流式与推理 | `packages/harness-llm/src/openai.ts` 从不发 `stream: true`、只 `await response.json()` 并读 `choices[0].message.content`；`packages/harness-llm/src/contracts.ts` 的 `LlmResult` 为 `{text, model, usage}`。对 `reasoning`／`thinking`／`streamText`／`stream: true` 全源检索：命中 **0**（唯一 `stream: true` 在 `host/src/main/index.ts` 的协议注册 privileges，与模型无关） | 全源检索 + 读适配层 |
| 事件面 | `packages/harness-protocol/src/index.ts` 的 `HarnessEvent` 联合为 `run/updated`｜`skills/changed`｜`host/status`｜`agent/step` 四枚，全是**整步快照**；同一 `stepId` 在一轮内被推三次（running→settled），每次整体替换 | 读该联合与 `emitAndPersist` |
| 推送腿骨架 | 已有一枚按步骤粒度的推送：`host/src/main/harness-agent-host.ts` 的 `broadcastAgentStep` → `IPC.agentStepEvent` → `apps/desktop/src/preload/index.ts` → `apps/desktop/src/renderer/src/services/agents.ts` 的 `bindAgentStepEvents`／`applyAgentStep`（按 `stepId` 替换）。**骨架可复用，粒度不是 token** | 逐件读盘 |
| 步骤持久化 | `host/src/main/workspace-db.ts` 的 `putAgentSteps` 对该运行的全部步骤 **先 DELETE 再逐条 INSERT**，整表按 `step_json` blob 存 SQLite——每步一次全量重写。token 级事件若走这条写侧即为平方级放大 | 读该函数 |
| 工作区写文件 | 唯一先例 `host/src/main/workspace-output.ts` 的 `saveComfyOutput`：从 ComfyUI `/view` 拉字节、写到 `<root>/outputs/<sessionId>/<name>.<ext>`，MIME 表只列 png/jpg/jpeg/webp/gif/avif，入参 `SaveWorkspaceOutputArgs` 强制 `endpoint` + `image`。**没有面向文本的工作区写通道** | 读该文件全文 |
| 文件名清洗 | 同文件的 `safeSegment` 用 `/[^\w.-]+/g` 清洗，JS 的 `\w` 不含 CJK ⇒ 实测 `safeSegment('第一章 雪夜','fallback')` 与 `safeSegment('陈传青','fallback')` 都返回 `'fallback'`，`'novel-ch-01 雪夜'` 返回 `'novel-ch-01-'`。**直接复用会把中文标题全抹成同名回退** | Node 实跑该函数 |
| 工具面 | `packages/harness-tool/src/tools.ts` 的 `IMAGE_TOOLS` 四枚 + `packages/harness-agent/src/tools/dispatch-tools.ts` 的调度工具 + 规划两枚 + `skill_load`；`capabilitySurfaceOf` 按 `toolWhitelist` 从注册表取。**没有任何写文件工具进入能力面** | 读两文件与 `capabilitySurfaceOf` |
| 小说预设 | `packages/harness-agent/src/identity.ts` 的 `agent-novelist` 记录走 `createOrchestrationPreset` 骨架，步骤 `outline(llm) → confirm(gate) → sample(llm) → archive(persist)`，`toolWhitelist` 为空；`packages/harness-agent/src/free-create-chain.ts` 的 `archive` 支只置 `status='succeeded'` 与 `{summary}`，**不落任何文件**。`packages/harness-agent/agents/novelist/AGENT.md` 的 frontmatter 为 `skills: []`／`tools: []` | 读两文件 |
| 形态轴在场面 | 协议 `AGENT_RUN_MODES = ['analyze','create']` 与 `AgentRunInput.mode`、`AgentInputHints` 的三枚 `analyze*` 字段、`AgentPresetDescriptor.forms`；`packages/harness-agent/src/run-modes.ts` 的 `AGENT_RUN_MODE_SPECS`（`analyze.requiresPayload=true`／`create.requiresPayload=false`）；`packages/harness-domain/src/types/workspace.ts` 的 `WorkspaceAgentMessageDoc.mode` 硬编码第三份拷贝；`apps/desktop/src/renderer/src/workspace/composerModes.ts` 与 `composerMode.ts` 两文件；`host/src/main/bindings/ipc/agent-ipc.ts` 的 `VALID_MODES` 入参校验；六语 `desktop.json` 的 `agents.form.*`／`agents.formHint.*` 与六语 `workspace.json` 的 `composer.modeUndo.*`（**分属两份词条文件**，2026-12-16 检索：`modeUndo` 在 `desktop.json` 命中 0） | 两路普查 + 逐件读盘 |
| 形态轴的连带面 | 按标识符字面检索（命令见实施方案 §5.1）命中 **13 件用例文件、共 183 条用例声明**，其中用例块内含形态轴标识符字面 **28 条**、放宽到含 `'analyze'`／`'create'` 字符串与 `mode:` 键 **73 条**；按「测试树全目录 + `sessionShape` 一并检索」的用例**文件**并集 **57 件**（标识符面 23 ∪ 字面量面 51，交 17）。件数口径不同结论不同，故本批逐件名单在落码轮现读，不预钉单一数字 | 定向检索计数（Node 按用例声明切块） |
| 数据面 | `host/src/main/workspace-db.ts` 的 `agent_runs` 表**没有 `mode` 列**（形态只在 `input_json` blob 里），`sessions`／`session_events` 亦无。⇒ 形态轴退场不需要抬 `SCHEMA_VERSION`、不需要迁移；历史 `input_json` 里残留的 `mode` 按「不改写盘上值」照旧 | 读建表段 |
| MCP 面 | `gates/mcp-tools.snapshot.json` 只有 `skills.list`／`skills.invoke`／`runs.get`／`runs.cancel` 四工具，`agents.*` 默认不注册 ⇒ 本批协议扩面**不触 MCP 形状** | 读快照与 `docs/CONTRACTS.md` |
| 计划卡告警 | 截图里「缺少标题：计划正文首行必须是「# 标题」」来自 `apps/desktop/src/renderer/src/locales/zh-CN/workspace.json` 的 `plan.titleMissing`，消费点在 `apps/desktop/src/renderer/src/components/workspace/SessionPlanCard.tsx` 与 `PlanReviewModal.tsx`。**本批不改这条校验**，但 R-09 的大纲链与它同屏，需在实施方案里说明不冲突 | 检索词条与消费点 |

## 4. 需求拆解

### 4.1 产品需求

| 编号 | 参与者／条件 | 行为与结果 | 产品判据 |
| --- | --- | --- | --- |
| R-01 | 任何进入会话的用户 | 界面上**不存在**「创作模式／分析模式」的选择入口，会话卡片与历史卡片不再显示形态 badge；换预设即换能力，不需要先选形态 | 渲染层与协议两侧检索形态词面（作形态语义者）命中 0；`settings.agentPresets` 卡面元信息不含形态轴；旧卡片行读不到历史形态值时按「未记忆」正常渲染 |
| R-02 | 选任一预设智能体作为座位的用户 | 15 枚预设都能被选为座位并直接对话；预设差异表现为「它能调谁／它能写什么」，不表现为「它能不能说话」 | 座位名单枚数与预设目录一致（现读 15）；每枚座位发一句纯文本都能拿到正文回复 |
| R-03 | 在同一会话里连发两轮的用户 | 第二轮模型看得见第一轮说了什么；对追问的回答能被接住，不要求用户重述 | 宿主组装的模型消息里含第一轮的用户原文与助手终稿；重进同一会话再发一轮，历史仍在 |
| R-04 | 等待回复的用户 | 会话区出现助手回复正文气泡，内容是模型这轮的最终文本（不是步骤标题、不是空白卡） | 卡片内正文节点非空且等于结算步 `output.text`；无工具调用的纯文本轮同样有正文 |
| R-05 | 使用支持推理的模型（如截图里的 DeepSeek-V4.1 Flash）的用户 | 回复上方有可折叠的「思考」区，展开是模型推理原文；不支持推理的模型该区整块不出现 | 推理在场时该区可展开且文本等于结算步记录的推理原文；关掉推理档后该区 DOM 命中 0（不留空壳与占位文案） |
| R-06 | 观察生成过程的用户 | 正文与思考都边生成边上屏，肉眼可见逐字增长；不需要等整轮完成 | 同一轮内正文节点文本长度随时间单调增且中途读数严格小于终值；结束时界面文本等于结算记录文本 |
| R-07 | 刷新或切走再切回会话的用户 | 已完成的轮次仍能看到正文与思考原文，与当时看到的一致 | 从会话事件与步骤记录重建的读数与运行中终值逐字相等；重放不产生重复气泡 |
| R-08 | 用小说预设要长篇的用户 | 产出单位是「章」：模型按大纲逐章成文，每章是独立一段完整正文 | 连续两轮产出分属不同章号；章边界在界面与文件两侧都可辨识 |
| R-09 | 给出主角／风格／世界观的用户 | 小说预设先回一份大纲（卷／章／走向），用户认可后才开始写正文 | 首轮产出是大纲文本；未认可前不产生章节文件 |
| R-10 | 诉求信息不足的用户 | 预设先用一句话追问缺失项而不是硬编；用户答完，下一轮直接接着做 | 信息不足样例下首轮回复是问句且本轮不产生文件；答完后的第二轮能引用问句里提到的项 |
| R-11 | 让小说预设写章的用户 | 章节正文落成当前工作区 `outputs/articles/` 下的 Markdown 文件，界面回显相对路径；档位为「逐次确认」时每次写盘先问一次 | 工作区目录下确有该文件且内容等于该章正文；写盘前确认弹层出现且拒绝后界面给出被拒原因；`outputs/articles` 之外的路径一律被拒 |
| R-12 | 遇到失败、中断或取消的用户 | 流式中断、模型不支持推理、写盘失败、运行取消四类都在界面上有明确说法，不静默停在半截 | 四臂各有可见状态与恢复入口（重跑／改写／继续对话）；中断时已收到的正文落定并标注不完整 |
| R-13 | 任何选为座位的预设的用户（2026-12-16 第二轮确认） | 15 枚预设**每一枚**的回复都是流式上屏，不只自主循环那 14 枚：`agent-artist` 的自由创作链（`sessionShape: 'free'`，走 `packages/harness-agent/src/free-create-chain.ts` 而非 `runAgentLoop`）的文本腿同样逐字增长 | 逐枚走查 15／15 命中流式读数（中途长度严格小于终值）；两条链各有用例，一条链绿不证另一条 |
| R-14 | 阅读长回复的用户 | 助手正文按 Markdown 排版呈现（标题／清单／有序表／粗斜体／行内码／代码块／引用／分割线／纯文本链接），与计划卡同源观感；不是一段挤在一起的纯文本，也不把原文的 `#` 号直接暴露给用户 | 含这九类形制的样例文本上屏后，标题与列表在 DOM 里是结构节点而非字面 `#`／`-`；正文无 `dangerouslySetInnerHTML`、无 HTML 注入面 |

### 4.2 工程交付项

| 编号 | 交付内容 | 关联 |
| --- | --- | --- |
| E-01 协议形态轴退场 | `packages/harness-protocol/src/index.ts` 删 `AGENT_RUN_MODES`／`AgentRunInputMode`／`AgentRunInput.mode`／`AgentPresetDescriptor.forms` 与 `AgentInputHints` 的三枚 `analyze*` 字段；`AgentInputHints` 保留 `createLabel`／`instructionPlaceholder` 两枚按新语义改名 | R-01；见实施方案 I-01 |
| E-02 执行器规格表退场 | 删 `packages/harness-agent/src/run-modes.ts` 整件；入参必填判定改由 `packages/harness-agent/src/identity.ts` 的 `payloadRequired` 单源承担；`packages/harness-agent/src/executor.ts` 的 `validateInput` 与 `packages/harness-agent/src/identity-runtime.ts` 的形态成员校验同批改 | R-01；见 I-01／I-02 |
| E-03 渲染层形态面退场 | 删 `apps/desktop/src/renderer/src/workspace/composerModes.ts` 的协议形态行与 `apps/desktop/src/renderer/src/workspace/composerMode.ts` 的形态标签／占位／空错链；`free` 直调路由标记保留并迁出形态表（见 D-10）；`WorkspaceView.tsx` 与 `WorkspaceComposer.tsx` 的形态芯片、形态菜单、形态撤销 toast、`modeTouchedRef` 一并摘除 | R-01；见 I-03 |
| E-04 六语词条退场 | 六语 `desktop.json` 删 `agents.form.*`／`agents.formHint.*`／`settings.agentPresets.metaForms`，六语 `workspace.json` 删 `composer.modeUndo.*`；新增本批正文／思考／写盘词条（`settings.agents.defaultMode*` 虽同名不同源、且零消费者，按 §8 第 5 条不在本批删） | R-01／R-04／R-05／R-11；见 I-03／I-07／I-09 |
| E-05 轮次会话事件 | `packages/harness-domain/src/session-projection.ts` 的 `SESSION_EVENT_KINDS` 只增两枚轮次事件（用户轮与助手轮），并接进 `foldSessionEvents` 投影 | R-03／R-07；见 I-04 |
| E-06 宿主历史装配 | `host/src/main/harness-agent-host.ts` 在派发运行前按 `sessionId` 从事件面重建最近若干轮，作为消息前缀交给循环；`packages/harness-agent/src/loop.ts` 接一份可选的历史入参 | R-03；见 I-05 |
| E-07 模型层流式与推理 | `packages/harness-llm/src/openai.ts` 发 `stream: true` 并解析 SSE 的 `delta.content`／`delta.reasoning_content`；`packages/harness-llm/src/contracts.ts` 的 `LlmResult` 只增 `reasoning`，`LlmService` 只增带增量回调的完成方法 | R-05／R-06；见 I-06 |
| E-08 网关增量回调 | `packages/harness-agent/src/preset.ts` 的 `AgentGateway` 完成方法增加可选增量回调（正文道与推理道分开），`packages/harness-agent/src/executor.ts` 与 `packages/harness-agent/src/free-create-chain.ts` 透传 | R-06；见 I-06／I-07 |
| E-09 增量事件与推送腿 | `packages/harness-protocol` 增加 token 级事件形状，宿主侧新增一枚推送通道（复用 `broadcastAgentStep` 的广播骨架），**不进 `persistStep`**；结算步 `output` 承载终稿正文与推理原文 | R-06／R-07；见 I-07 |
| E-10 对话呈现 | `apps/desktop/src/renderer/src/workspace/agentCard.ts` 的 `stepDocsOf` 带上正文与推理原文，`apps/desktop/src/renderer/src/components/workspace/WorkspaceAgentCard.tsx` 新增正文气泡与可折叠思考区，`apps/desktop/src/renderer/src/services/agents.ts` 绑定增量事件并按节流合并 | R-04／R-05／R-06／R-12；见 I-08 |
| E-11 工作区写文件工具 | `packages/harness-tool/src/tools.ts` 新增一枚文本写入工具（带 schema／策略／错误码），宿主在 `host/src/main/harness-agent-host.ts` 的 `callTool` 增分支落到 `host/src/main/workspace-output.ts` 的文本写函数；路径限定在当前工作区根内且只允许 `outputs/articles/` 前缀 | R-11；见 I-09 |
| E-12 小说预设改造 | `packages/harness-agent/src/identity.ts` 的 `agent-novelist` 记录与 `packages/harness-agent/agents/novelist/AGENT.md` 改为「大纲 → 追问 → 逐章成文 → 写盘」，并把写盘工具并入其 `toolWhitelist` | R-08／R-09／R-10／R-11；见 I-10 |
| E-13 用例与门禁面 | 形态轴连带用例面逐件跟改（删锁或改判，逐件点名；件数口径见实施方案 §5.1，不预钉单一数字）；新增轮次上下文、流式增量、推理透传、写盘越界四组用例；`AGENTS.md` 红线第 4 条的形态轴例外句与 `docs/CONTRACTS.md` 形态轴节同批翻正 | R-01…R-12；见 I-11 与方案验收 §2 |
| E-14 自由创作链增量腿 | `packages/harness-agent/src/free-create-chain.ts` 的 `gateway.completeText` 调用点带上同一枚增量回调，使 R-13 覆盖 `agent-artist`；结算读数仍按既有 `{status, images, content}` 形状给出 | R-13；见 I-07 |
| E-15 共享 Markdown 渲染腿 | 把 `apps/desktop/src/renderer/src/components/workspace/SessionPlanCard.tsx` 的 `PlanMarkdown`（现只支持 `#`～`###`／`- [ ]`／`-`／纯行）抽成共用件并按 R-14 加宽九类形制，计划卡与助手正文气泡同用一枚；**零新增运行时依赖**，纯文本→ReactNode 变换，不走 `dangerouslySetInnerHTML` | R-14；见 I-12 与 D-12 |

## 5. 已确认口径与待确认口径

### 5.1 已确认（来源＝用户逐项选择或既有批次成规）

| 口径 | 来源 | 承载 |
| --- | --- | --- |
| 形态轴全退场（协议+界面+用例），不留兼容投影 | 用户 2026-12-16 选择 | D-01 |
| 思考内容取模型推理原文，流式做全链 | 用户 2026-12-16 选择 | D-04／D-05／D-06 |
| 章节落盘由工具写、目录与生图产出同根为 `outputs/articles` | 用户 2026-12-16 选择 | D-07／D-08 |
| 四件事并一个需求号 1114，先五件套再落码 | 用户 2026-12-16 选择 | §8 第 1 条 |
| 会话真相在事件面，客户端不上送历史副本 | 沿用 `AGENTS.md`「会话日志事实源」与架构标准第 6／8 条 | D-02／D-03 |
| 不扩 MCP 四工具形状，新能力只走桌面 IPC | 沿用 `REQ-K-03`／`REQ-K-05` 与既有裁定 | 实施方案 §4 |
| 「所有预设」的回复都流式，且正文要像其他 Harness 应用那样有 Markdown 排版 | 用户 2026-12-16 第二轮确认（原话「确认是否所有预设智能体在会话时是否系统回答都以流式输出的方式回答，并且与其他harness应用一样又美观的markdown排版方便阅读」） | R-13／R-14，D-12／D-13 |
| 排版不引入第三方 Markdown 库，扩本仓既有 `PlanMarkdown` 为共享件 | 沿用 `AGENTS.md`「插件与依赖」红线（新运行时依赖须先说明理由并评估打包影响）与 `SessionPlanCard.tsx` 里「不引入渲染库，避免把用户计划当 HTML 注入」的既有取向 | E-15／D-12 |

### 5.2 待确认（本批按「非冻结假设」推进，逐条已在[方案评估](1114-预设Agent对话链与章节落盘-方案评估.md) §6 登记代价；**2026-12-17 现读**：Q-01／Q-03／Q-04／Q-05 已在各行括注里答复并落码或部分落码，真正仍未答复的只剩 Q-02 与 Q-06）

| 编号 | 问题 | 选项与影响 | 本批采用 |
| --- | --- | --- | --- |
| Q-01 | 座位名单是否从「可调集非空」的 7 枚放开到全部 15 枚？现判据 `isRolePresetDescriptor` 把 8 枚资产子智能体挡在座位外 | 放开＝用户能直接跟出图专用预设说话（符合 R-02 的字面），但资产预设的提示词是为被调起写的；不放开＝R-02 只在 7 枚角色预设上成立 | **放开到 15 枚**（按 R-02 字面），并把该判据的改动登记为跨批影响面，见方案评估 §5 第 1 条。**［2026-12-17 用户答复并落码］**取值域改为 `selectableAgentEntries`（启用且 `available` 的目录内全部预设），座位下拉、设置页默认座位与视图侧默认链三处同源；`isRolePresetDescriptor` 仍在盘上但只服务设置页分组（复算见 `apps/desktop/tests/renderer/agent-palette.test.ts` 的头注）；「7 枚」是本轮改前的现状读数，真机下拉行集未取（记 AC-05 未执行臂） |
| Q-02 | 注入的历史轮数与截断策略（超长会话、单轮超长正文） | 全量注入会撞模型上下文窗口并推高成本；截断太狠会让「接住追问」失效 | 先按**最近 N 轮 + 单轮字符上限**推进，N 与上限进插件配置而非硬编码，见方案评估 §6 第 3 条 |
| Q-03 | 章节文件命名与分卷层级（`第NN章-标题.md` vs `NN.md` vs 按卷分目录） | 影响用户在工作区里翻文件的体验与重跑时的同名处置 | 按 `outputs/articles/<作品名>/<章号>-<章题>.md` 推进，同名不覆盖、追加序号（与 `saveComfyOutput` 同名串行同形）。**［2026-12-17 第四轮落码现态］**实际落点形制是 `outputs/articles/<章题>.md`，`articles` 之下**最多再一层**目录可选、无强制 `<作品名>` 层也无 `<章号>-` 前缀；同名串行与 200 枚上限已落。该偏差登记在实施方案 §7，需要作品名层须先裁定「作品名从哪来」 |
| Q-04 | 写盘是否受「逐次确认」档位管辖，以及一次写多章要不要合并成一次确认 | 每章一问会打断长篇；合并确认会让一次应答授予多文件写权 | 按**每文件一次确认**推进（与既有「`allowed-once` 只授予本次调用」一致），多章合并登记为待拍板。**［2026-12-17 用户答复并落码］**取「每枚文件一次」，落点＝写盘工具描述符的 `policy: 'ask'`（`packages/harness-tool/src/workspace/article-write.ts`），多章合并不做；确认弹窗与拒绝臂为用例层读数，真机逐章应答未取 |
| Q-05 | 运行取消后已写出的章节文件是否回滚 | 回滚＝用户可能丢已认可的正文；不回滚＝取消只停运行、盘上留痕 | **不回滚**，界面在取消态列出已写出的路径，登记为残余。**［2026-12-17 第四轮落码现态］**「不回滚」成立（取消只落 `cancelled` 步骤，不删文件），「取消态列出已写出路径」的呈现位**未落码**——卡面不枚举本运行新增文件，该半句连同 AC-18 记欠账，见实施方案 §7 |
| Q-06 | 访客态（未登录）能否走通本批链路 | 现盘登录门不挡输入面但取不到会话落盘与写盘 | 本批按「登录后可用」验收，访客态只验正文渲染与思考区缺席 |

## 6. 范围与非目标

**包含**：形态轴在协议／执行器／渲染层／六语／用例五面的退场；轮次会话事件与宿主历史装配；模型层流式与推理透传；网关增量回调；token 级事件与推送腿；正文气泡与思考区；工作区文本写入工具与越界拒止；小说预设的大纲—追问—逐章—写盘改造；`AGENTS.md` 与 `docs/CONTRACTS.md` 的同批翻正。

**不包含**：

- 不改 `sessionShape`（`plan | free-create`）这条**会话链形态**——它管的是「走计划门链还是自由创作链」，与用户要撤的「创作／分析」不是同一轴；混改会把规划流一并拆掉。判定与界线见方案评估 §2。
- 不改授权三档的语义、`policyOverride` 产物与 `AUTH_TIER_IDS` 注册表；写盘工具只是**新增一枚受管工具**，不新增档位。
- 不扩 MCP 四工具形状、不把新事件或新工具暴露给 MCP；`gates/mcp-tools.snapshot.json` 应保持零扩面。
- 不做跨重启续跑、不做子运行取消级联（既有缺口，另批处置）。
- 不改「进入规划」的计划标题校验（截图里那条告警属既存规则，本批只说明不冲突，不放宽也不收紧）。
- 不做移动端／Web 形态适配；不为推理原文引入第二份存储（终稿落事件、过程不落）。
- 不重跑工作区结构版本、不写迁移脚本（形态轴本就只在 `input_json` blob 里）。

## 7. 偏差与边界

| 项 | 原话与本件范围的差异 | 理由 |
| --- | --- | --- |
| 原话未提「多轮上下文」，本件新增 R-03 | 「基础的AI对话能力」与「需求不明确时追问用户」在现盘结构下**不可能成立**：每次运行的消息从两条起步，模型看不见上一轮 | 这是前置条件而不是新愿望；不补这条，R-10 写出来就是假需求 |
| 原话未提「历史回看」，本件新增 R-07 | 流式与推理一旦落码，最容易造出「界面上有、盘上没有」的展示腿 | 架构标准第 8 条「模型可见 ⟺ 已记录」要求先定事实源 |
| 原话写 `outpu/articles`，本件写 `outputs/articles` | 笔误修正 + 与既有生图产出目录同根（复数） | 用户在拍板里选了「与生图产出同根统一为复数」 |
| 原话说「小说模式」，本件写成「小说预设」 | 会话态不再有「模式」，只有 `agent-novelist` 这枚预设 | 与 R-01 自洽；沿用同一批词面避免把刚撤掉的概念又搬回来 |
| 原话未限定写盘工具的作用域 | 若把写文件工具并入所有预设的能力面，等于给每枚预设一个工作区写入口 | 本件把它只挂到小说预设的 `toolWhitelist`（见 D-09），其余预设要写盘另批按同形申报 |
| 「所有预设都能对话」被解释为座位名单放开 | 字面可读成「能力面」也可读成「可选面」 | 取字面较宽的一种（Q-01），并把代价写在方案评估 §5 |
| 原话「所有的预设智能体……流式输出」被解释为覆盖两条执行链 | 现盘 14 枚走 `runAgentLoop`、`agent-artist` 走 `free-create-chain.ts`，只改前者会让一枚预设静默不流式 | 拆成 R-13 并给它独立的用例臂与验收判据（AC-19），避免「链绿了但没挂上」 |
| 原话「与其他 harness 应用一样美观的 markdown 排版」被落为九类形制的闭集 | 「美观」不可判据化；外来应用的具体渲染器本仓不可依赖 | 取可复算的形制清单（R-14 与 AC-20），观感档位见前端对接 FE-09 |

## 8. 阶段门与登记

1. **本批走完整阶段门**：五件套达到可评审状态后才进入代码，与 1112／1113 的「先落码后补件」顺序相反。四包（形态轴退场／多轮上下文／对话呈现与流式／章节落盘）并号施工，收口按[实施方案](1114-预设Agent对话链与章节落盘-实施方案.md) §5 的分批顺序，每批各自可编译、各自有判据。
2. **规模预警**：本批同时动协议事实源、模型适配层、宿主推送、渲染层与形态轴连带用例面（件数口径见 §3「形态轴的连带面」行），是本仓迄今单号最宽的一批。若施工中发现某一包把共享文件（`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx`、六语 `desktop.json`、`docs/REQUIREMENTS.md`）的改动推到其他在飞批次脸上，按 `AGENTS.md`「范围」红线**先登记再停**，不静默扩大。
3. **取证件不入库**：真机截图、CDP 读数、SSE 抓包样本、写盘目录列表一律落仓外临时目录；本件与方案验收只回填可复算的命令与读数（纪律见 `docs/README.md` §4 第 1 条）。
4. **`AGENTS.md` 计数与红线面**：本批要就地改掉红线第 4 条里那句形态轴例外表述（它描述的是协议两值枚举，退场后该句为假话）。改前先复算受影响条目，改后 `npm run check:ai` 与 `npm run check:docs` 仍需退出码 0。
5. **两件与本批相邻但不在本批处置的既存事实**（2026-12-16 现读登记，只登记不处置）：六语 `desktop.json` 的 `settings.agents.defaultMode*` 十二枚键在渲染层零消费者，属上一批更名留下的死键；同文件 `settings.model.formAddTitle`／`formEditTitle` 是模型表单文案，与形态轴同名不同义。两者的删除面都不属于 R-01，若本批顺手删除即越界。
