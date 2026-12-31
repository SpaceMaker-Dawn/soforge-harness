# 1114 预设Agent对话链与章节落盘 — 前端对接文档

| 项 | 值 |
| --- | --- |
| 需求号 | 1114 |
| 名称 | 预设Agent对话链与章节落盘 |
| 状态 | **计划契约，采用面部分落码**（2026-12-17 现读）。已落：FE-01（`agents:run` 入参去形态字段）、FE-02（token 级推送通道 `agents:token-event` 与协议事件 `agent/token`）、FE-03（结算步 `output` 带正文与推理原文）、FE-04（正文气泡 + 条件渲染思考区）、FE-09（正文与计划卡共用极简渲染件）、FE-08 的删除半边——**删除面比本件原列更宽**，除 `agents.form.*`／`agents.formHint.*`／`settings.agentPresets.metaForms` 外还含六语 `settings.agents.defaultMode*` 十二枚等，逐枚清单与代价见方案验收 §4 改判 4。未落：FE-06 的**界面回显半边**与 FE-07 的**取消列已写路径半边**——写盘自 2026-12-17 第四轮起在宿主侧已交付（`WORKSPACE_WRITE_TOOL` 的 `policy: 'ask'`、相对路径与字节数进工具结果文本、同名串行序号），但渲染层没有任何消费步骤 `content` 的呈现位（复算与后果见方案验收 §4 残余 9），故这两条仍按未落码记；FE-05（轮次投影）已随第三轮 I-04／I-05 落码（kind、幂等键与只读腿见实施方案 §5 的 I-04／I-05 行与 `docs/CONTRACTS.md` 的 1114 段）。渲染层现盘行为以[需求清单](1114-预设Agent对话链与章节落盘-需求清单.md) §3 的现状基线为准。 |
| 关联文档 | [需求清单](1114-预设Agent对话链与章节落盘-需求清单.md) · [方案评估](1114-预设Agent对话链与章节落盘-方案评估.md) · [实施方案](1114-预设Agent对话链与章节落盘-实施方案.md) · [方案验收](1114-预设Agent对话链与章节落盘-方案验收.md) |
| 判据口径 | 每条 FE 只写消费方完成业务所需可见行为，不抄后端内部结构；对应验收判据在「关联」列点名。 |

## 1. 适用消费者与范围

| 消费者 | 是否受影响 | 说明 |
| --- | --- | --- |
| `apps/desktop` 渲染层 | 是 | 本批唯一必须改的消费方：座位选择、卡片呈现、增量合并、写盘回显、六语词条 |
| `core/` 形态无关核心（BFF／协议数据层） | 是（被动） | 随 `packages/harness-protocol` 的字段增删重算类型，不新增调用链 |
| MCP 外部客户端 | 否 | 四工具（`skills.list`／`skills.invoke`／`runs.get`／`runs.cancel`）形状不变；`node scripts/contract-snapshot.mjs --check` 应零扩面 |
| Web／移动形态 | 不适用 | 本 checkout 的 `apps/` 下只有 `desktop` 一枚（2026-12-16 `ls apps` 现读），本批不产出其他形态入口，也不为它们预留降级代码 |

**不变项**：授权三档语义（`ask-every-time`／`auto-approve`／`full-access`）与档位芯片常驻位（1113）、计划门与「进入规划」、`AgentPresetSessionShape` 这枚会话形状轴、出图链（`harness:invoke`）、「不占座位」的直调路由半边。这些与形态轴同名不同轴，退场时**不得连带删除**；判据见方案验收 AC-03／AC-04。

## 2. 用户流程与权限

| 步骤 | 用户看到／做出 | 权限前提 |
| --- | --- | --- |
| 选座位 | 输入框工具位选一枚预设——**Q-01 已答复并落码（2026-12-17）**：取值域＝`selectableAgentEntries`（启用且 `available` 的目录内全部预设），行集由该函数复算、本文不钉枚数；停用与不可用两行仍不列（见 `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `seatAgents`） | 无额外授权；选座位不是授权动作 |
| 发问 | 一句纯文本，无形态可选（形态芯片与菜单行退场） | 无 |
| 应答中 | 正文逐字增长；模型给出推理原文时思考区可展开 | 无 |
| 被追问 | 预设判定信息不足 → 回复是一句问话（同一条正文气泡，无专门「追问屏」） | 无 |
| 大纲认可 | 认可后才进入逐章（**Q-04 已答复并落码（2026-12-17）**：大纲认可沿用既有计划门 `apps/desktop/src/renderer/src/components/workspace/PlanReviewModal.tsx` 的 `workspace.plan.approve`，本批不开第二道闸；逐章的写盘确认粒度＝每写一枚文件一次，落点＝`WORKSPACE_WRITE_TOOL` 的 `policy: 'ask'`） | 无 |
| 章节写盘 | 卡片内回显 `outputs/articles/…` 相对路径——**2026-12-17 第四轮现态**：路径与字节数只在宿主给的工具结果文本里，卡片没有消费步骤 `content` 的呈现位，故本行是目标态而非现状（见 FE-06 与方案验收 §4 残余 9） | 写盘工具经 `policy → approval → guard → exec`；档位为「逐次确认」时弹确认，拒绝即不写文件 |

## 3. 契约表

| 编号 | 面 | 目标形状 | 消费方处置 | 关联 |
| --- | --- | --- | --- | --- |
| FE-01 | `agents:run` 入参 | 去形态字段；`AgentRunInput` 不再含 `mode`，描述符不再投影 `forms`，`AgentInputHints` 去三枚 `analyze*` 字段 | 调用点删该实参；**不留兼容投影、不做过渡期双读**；历史 `input_json` 里残留的 `mode` 读侧零消费 | AC-01／AC-02 |
| FE-02 | 增量推送通道 | 桌面 IPC 新增一枚 token 级推送，含 `channel`（正文道／推理道）与增量片段，带节流间隔（数值进插件配置，待 Q-02 冻结）；**两条执行链共用同一形状**——14 枚预设经 `packages/harness-agent/src/executor.ts` 的 `runAgentLoop`、`agent-artist` 经 `packages/harness-agent/src/free-create-chain.ts`，消费方不需分辨 | `apps/desktop/src/preload/index.ts` 暴露、`apps/desktop/src/renderer/src/services/agents.ts` 绑定；按 `runId`／`stepId` 归并到当前气泡；拿不到推送的链按 FE-03 结算终值兜底，不得出现「某枚预设永久停在首帧前」 | AC-10／AC-11／AC-19 |
| FE-03 | 结算事件 | `agent/step` 仍为整步快照，其 `output` 带正文与推理原文两枚 | 卡片以结算记录为终值**校平**增量拼接结果，不显示「比记录多一段」的乐观尾巴 | AC-08／AC-12 |
| FE-04 | 卡片呈现 | 新增正文气泡（必需）与可折叠思考区（条件渲染）；正文经 FE-09 的共享渲染件排版，思考区按字面呈现不做排版 | 思考区在模型未给推理时**整块不出现**：不留空壳、不放占位文案；折叠态默认收起 | AC-08／AC-09 |
| FE-05 | 会话轮次投影 | 轮次成为 `session_events` 一等事实，投影给出等长的用户轮／助手轮序列 | 切走再切回时以投影重放，不按内存缓存拼装；重复气泡即缺陷 | AC-07／AC-12 |
| FE-06 | 写盘回显 | 工具成功结果给工作区相对路径（形如 `outputs/articles/<名>.md`），同名时为追加串行序号后的实际路径 | 界面只显示宿主给的相对路径，**不自行拼绝对路径**、不回显半截被拒路径 | AC-16／AC-17；**2026-12-17 第四轮现态**＝宿主侧已落（相对路径与字节数在工具结果文本内），**渲染层没有消费位**，本行按消费方视角仍是待办项，不得据以声称「已回显」——见方案验收 §4 残余 9 |
| FE-07 | 失败与取消 | 断流→不完整正文加标注；取消→取消态列出已写出的相对路径；写盘失败→拒绝原因；四臂均有重跑入口 | 状态文案取新增词条，不硬编码中文（`node scripts/check-package-boundaries.mjs` 校渲染层硬编码） | AC-18；**2026-12-17 第四轮现态**＝断流标注（`WorkspaceAgentCard.tsx` 的 `answerIncomplete`）与写盘失败原因（`step.error` 的 `code`＋`message`，截 500 字符）已落；**「取消态列出已写出的相对路径」半边未落码**——取消只走 `settleStep` 的 `cancelled`（该分支不写 `error`），卡片也无步骤 `content` 呈现位，见方案验收 §4 残余 9 |
| FE-08 | 词条面 | 六语 `desktop.json` 删 `agents.form.*`／`agents.formHint.*`／`settings.agentPresets.metaForms`，六语 `workspace.json` 删 `composer.modeUndo.*`；新增正文／思考／写盘三族词条 | 判据按**每语现文是否仍为真**而非六语机械同改；删键后跑词条数锁，防某语漏删 | AC-02 |
| FE-09 | Markdown 排版面 | 助手正文与计划卡共用同一枚极简渲染件（由 `apps/desktop/src/renderer/src/components/workspace/SessionPlanCard.tsx` 的 `PlanMarkdown` 抽成共享件、暂名 `MarkdownLite`），支持九类形制：`#`～`###` 标题／无序清单／任务清单／有序表／粗斜体／行内码／围栏代码块／引用块／分割线／仅 `http(s)` 与 `mailto` 的链接；**零新增运行时依赖**，纯文本→ReactNode，不解析原始 HTML | 消费方不得对该件输出再套 `dangerouslySetInnerHTML` 或引入第三方 Markdown 库；表格与语法高亮**不支持**，模型给出时按字面文本呈现（不是缺陷）；新类名两侧读数（JSX 字面 + `apps/desktop/src/renderer/src/styles/workspace.css` 确有规则）；计划卡的 `data-testid="plan-markdown"` 与 `ws-plan-md*` 类名保持不变 | AC-20／AC-21／AC-22 |

## 4. 交互反馈

| 情形 | 界面反馈 | 恢复入口 |
| --- | --- | --- |
| 加载中（首帧前） | 卡片既有 running 态；正文区尚未出现即不占位 | 无 |
| 流式中 | 正文逐字增长；思考区随推理道增长可边生成边展开；15 枚预设**逐枚**都要有此表现（含走自由创作链的那枚），不能只有 14 枚 | 无 |
| 空态（本轮无正文） | 显示步骤列表，不凭空造一条空气泡 | 无 |
| 成功 | 正文等于结算记录、思考区等于记录原文；写盘轮次额外给路径——**末句为计划态**：卡片只取 `step.error.message`（`apps/desktop/src/renderer/src/workspace/agentCard.ts` 的映射），工具结果的相对路径无呈现位 | 无 |
| 拒绝（档位逐次确认） | 卡片内显示被拒原因与目标相对路径，明确「未写文件」——**现态只有原因半边**：管道抛 `TOOL_APPROVAL_REJECTED`、消息形如「用户拒绝执行工具 write_article」（含工具名、不含目标路径），`agentCard.ts` 投影后卡片步骤行显示该 `message` | 改指令或抬档后重跑该轮 |
| 越界被守卫拒 | 显示「越界」类原因，不显示被截断的路径——原因文案与上一行同源（`settleStep` 写 `step.error`，卡片显 `message`）；守卫段 `port.stage` 抛错会落 `tool/result` failed，不静默 | 改指令 |
| 超时／断流 | 已收正文落定为不完整并标注中断——**已落码**：`WorkspaceAgentCard.tsx` 的 `agent-answer-incomplete` 位 | 重跑该轮 |
| 运行取消 | 停推送；取消态列出已写出路径（已写文件不回滚）——**后半句未落码**：取消分支 `settleStep(…, 'cancelled', …, aborted)` 不写 `error`，卡片也没有已写路径的呈现位（方案验收 §4 残余 9） | 继续对话或手工删文件 |
| 重复提交 | 同账号执行器串行，排队不并发起第二条链 | 无 |
| 会话失效／切账号 | 档位记忆与座位态按既有回收腿复位；本批不新增跨账号持有 | 重登 |

## 5. 端侧差异与验证

| 项 | 说明 |
| --- | --- |
| 形态差异 | token 推送腿是宿主进程内广播，只有桌面形态拿得到；无该通道的消费方降级为「整段应答」，即 FE-03 单独成立也不报错 |
| 无障碍 | 思考区折叠须可键盘到达并暴露展开态；正文为流式文本容器，不得把逐字更新写成每次重置焦点 |
| 视口 | 1320×860 与 1024×700 两档真机走查；窄栏下正文气泡与思考区不得撑破卡片容器（超容器高时是子项被压扁，判据取 `getBoundingClientRect` 而非「看起来被裁」） |
| 手工场景 | 方案验收 §2 的 AC-03／AC-05／AC-07／AC-09／AC-10／AC-12／AC-13／AC-14／AC-15／AC-16／AC-18／AC-19／AC-20／AC-22 均需真机读数，静态层与单元层不替代；AC-19 要求 15 枚逐枚各取一次「中途长度 < 终值」的采样，不能以两枚代表全部 |
| 已知陷阱 | 新类名必须两侧读数（JSX 字面 + 样式表确有规则），本仓已出现过「类名有、CSS 零规则」导致零间距连排的缺陷；设置面为全挂载 + `display: none`，可见性判据须先 `scrollIntoView` 再取 `getClientRects` |

## 6. 本件限制

本件写于落码前，§3 的字段名与通道名是**计划名**，最终以落码后的 `packages/harness-protocol/src/index.ts`、`packages/harness-protocol/src/desktop-ipc.ts` 与 `docs/CONTRACTS.md` 为准；两者不一致时以实现为准并同批改本件。Q-01（座位放开）与 Q-04（多章确认粒度）已由用户在 2026-12-16／17 答复为「放开到目录内全部预设」与「每枚文件一次确认」，两枚均已落码，口径出处见[需求清单](1114-预设Agent对话链与章节落盘-需求清单.md) §5 与[实施方案](1114-预设Agent对话链与章节落盘-实施方案.md) §6——**FE-06 与 FE-07 的界面半边例外**：写盘路径回显与取消态已写路径清单在渲染层没有落点，本件相应行已就地标注为计划态，不得据以声称「已回显」；复算与后果见[方案验收](1114-预设Agent对话链与章节落盘-方案验收.md) §4 残余 9。本件的现状描述转引[方案验收](1114-预设Agent对话链与章节落盘-方案验收.md) 的用例层读数，本件自身未运行测试、未构建、未真机走查。
