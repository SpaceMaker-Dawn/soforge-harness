# 1114 预设Agent对话链与章节落盘 — 方案验收

| 项 | 值 |
| --- | --- |
| 需求号 | 1114 |
| 名称 | 预设Agent对话链与章节落盘 |
| 状态 | **部分回填**（2026-12-17 取证轮）。本批落码面为 I-01／I-02／I-03／I-06／I-07／I-08／I-12，对应 AC-01／AC-02／AC-08…AC-11／AC-12 用例臂／AC-18 三臂／AC-19 两条链用例臂／AC-20…AC-22 用例臂已按命令退出码与用例读数回填；I-04／I-05／I-09／I-10 未落码，AC-06／AC-07／AC-13…AC-17 仍为未执行。**依赖真机模型应答的每一臂一律记「未执行」并给不可执行的原因**（§3 末行），本件不构成对上屏效果的验收声称。 |
| 取数时点 | 第一轮取证＝2026-12-17 01:50（本地，UTC+8）的脏工作树，`HEAD` 为 `9bc37cb`，取数后未提交，`git status --porcelain` 当时现读 134 件（修改 116／删除 8／未跟踪 10）。第二轮（I-11 现态文档面，见 §5）改写后同一命令现读 **142 件（修改 124／删除 8／未跟踪 10）**、`HEAD` 未变，差额全属本第二轮新触碰的文档面；两枚读数各自属于取数那一刻的树，不可互相沿用 |
| 关联文档 | [需求清单](1114-预设Agent对话链与章节落盘-需求清单.md) · [方案评估](1114-预设Agent对话链与章节落盘-方案评估.md) · [实施方案](1114-预设Agent对话链与章节落盘-实施方案.md) · [前端对接文档](1114-预设Agent对话链与章节落盘-前端对接文档.md) |
| 判据口径 | 每条 AC 关联一枚产品需求与一条实施批次；静态检查、单元验证、真机实点分列，**一种验证层级不得替代另一种**（行文规范 §5）。 |

## 1. 验收范围和环境

| 项 | 计划档位 |
| --- | --- |
| 代码版本 | 本批落码后的工作树；开工基线为收口时的 `HEAD`，取数时点与提交号在收口轮现读，本件不预先钉号 |
| 运行环境 | Windows 桌面正式构建（`npm run build -w @soforge/desktop` 后起 `out/main/index.js`），真机腿一律给主进程显式 `--user-data-dir=<临时目录>` 隔离数据面 |
| 视口 | 1320×860 与 1024×700 两档（窄栏需 CDP 仿真，窗口 `minWidth` 钉在 1024 压不到更窄） |
| 工作区 | 真实目录工作区绑定（章节落盘判据需要磁盘可读），文件列表以 Node 读盘为准 |
| 模型 | 至少两枚对照：一枚返回推理字段、一枚不返回，用于 AC-09 的两态读数 |
| 不覆盖 | Web／移动形态；跨重启续跑；子运行取消级联；MCP 面（本批不扩，只校零扩面）；推理原文的脱敏与导出控制 |
| 取证件 | 落仓外临时目录，不入库；本件只回填可复算的命令与读数 |

## 2. 判据映射表

| 编号 | 关联 | 场景／前置 | 操作或命令 | 预期结果 | 实际结果 | 证据方式 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AC-01 | R-01／I-01 | 协议退场后 | 检索 `packages/harness-protocol/src` 内 `AGENT_RUN_MODES`／`AgentRunInputMode`／`AgentRunInput.mode`／`forms` | 命中 0；`npm run typecheck` 退出码 0 | 四组词形在 `packages/harness-protocol/src` 现读命中 0；`npm run typecheck` 退出码 0（§3 静态层同批读数）。退场只删 D-01 点名的位：三枚 `analyze*` 提示字段与描述符 `forms`、入参 `mode` 已不在盘上（仅在 `packages/harness-protocol/src/index.ts` 的过去时注释里被点名），而 `AgentRunInput` 的 `chapterText` 与出图工具身份位按红线「字段只增不删」保留为读侧零消费的历史位 | 静态检索 + 退出码 | **通过（静态层）** |
| AC-02 | R-01／I-03 | 渲染层与六语退场后 | 复跑实施方案 §5.1 的退场检索命令，并单独检索六语 `desktop.json` 的 `agents.form`／`agents.formHint` 与 `workspace.json` 的 `composer.modeUndo` | 标识符两侧命中 0；`workspace.css` 的 `.agent-card-mode` 规则数归零；退场反证锁在场且非恒真 | 反证锁在场且非恒真：`apps/desktop/tests/renderer/free-mode-gate.test.ts` 的 `DEAD_IDENTIFIER` 扫生产源码（含 `apps/desktop/src/renderer`）与 `DEAD_KEYS` 扫六语 `desktop.json`＋`workspace.json`，两份下限断言（`LOCALE_DIRS.length * 2` 等于 12、`zh-CN/desktop.json` 字符数大于 1000）防空真空通过，该文件 24 条用例全绿；`workspace.css` 内 `agent-card-mode` 现读 0 次；六语 `desktop.json` 逐枚扁平叶子键数 991 转 973（删 20 增 2，改动值 0），`workspace.json` 390 转 381。唯一残留命中是 `apps/desktop/src/renderer/src/workspace/composerOwnership.ts` 头注释里过去时的「原 `composerModes.ts`」，非代码标识符 | 静态检索 + 用例 | **通过（静态层）**；真机边界臂 AC-03／AC-04 未执行 |
| AC-03 | R-01 边界／I-03 | 直通生成路径 | 选「不占座位」的直调形制发一次生成 | 仍走 `harness:invoke` 且出图链不回归 | 未执行——需真机出图（ComfyUI 在听但本机无模型端点，见 §3 末行）。静态侧旁证：直通腿的 `harness:invoke` 调用形制未被本批改动，`contract-snapshot.mjs --check` 退出码 0 | 真机实点 | 未执行（真机臂） |
| AC-04 | R-01 边界／I-03 | 计划门链 | 点「进入规划」并提交一份带 `# 标题` 的计划 | 计划卡与批准链行为与改前一致（`sessionShape` 未被误删） | 未执行（真机臂）——本机无模型应答。用例臂：`apps/desktop/tests/renderer/plan-card-dom.test.tsx` 7 条全绿（「规划中可编辑；删掉标题行后给出内联原因并禁用保存与提交」「保存／提交把当前正文交给宿主；投影回读后编辑框跟着换正文」等），`apps/desktop/tests/renderer/markdown-lite-dom.test.tsx` 的「`data-testid` 与 `ws-plan-md` 容器类名不变，四种既有形制逐字同形」条锁住计划卡换件后的形制；`sessionShape` 字段位在 `packages/harness-protocol/src/index.ts` 现读仍在 | 真机实点 + 既有用例 | 部分通过（用例臂）；真机臂未执行 |
| AC-05 | R-02／I-03 | 15 枚预设逐枚 | 每枚选为座位后发一句纯文本 | 每枚都拿到非空正文回复；座位枚数与目录一致 | 未执行——「非空正文」需要真机模型应答。座位枚数与目录一致的静态面由 `apps/desktop/tests/renderer/settings-agents-callable-dom.test.tsx`（12 条）按 `AGENT_PRESET_MANIFEST` 现读复算，不写死条数 | 真机走查 + 用例枚数现读复算 | 未执行（真机臂） |
| AC-06 | R-03／I-05 | 同一会话连发两轮 | 第一轮给设定、第二轮只答「按你说的写」 | 第二轮模型消息含第一轮用户原文与助手终稿（假 gateway 计数可复算） | 未执行——I-05（宿主历史重建）本批未落码，判据主体不在盘上 | 集成用例 | 未执行（判据未落码） |
| AC-07 | R-03／I-04 | 会话切换 | 发两轮 → 切走 → 切回 → 再发一轮 | 第三轮历史仍含前两轮；事件面按序追加不重复 | 未执行——I-04（轮次型会话事件）本批未落码 | 集成用例 + 真机 | 未执行（判据未落码） |
| AC-08 | R-04／I-08 | 无工具调用的纯文本轮 | 发一句闲聊 | 卡片出现正文气泡，文本等于结算步 `output.text` | 未执行（真机闲聊臂，需模型应答）。DOM 臂通过：`apps/desktop/tests/renderer/agent-answer-bubble-dom.test.tsx` 13 条全绿，其中「结算记录带正文即出气泡，且正文经共享渲染件排版（标题成结构节点）」断 `bubble.textContent` 等于结算 `text` 的词面化结果并断 `p.ws-plan-md-heading.ws-plan-md-heading-2` 与两条 `p.ws-plan-md-item`；「无正文腿的链（`agent-artist` 结算只写 suggestion）不出空气泡」断空壳缺席。反向锁：把 `agentCard.ts` 的结算优先顺序改成增量优先（注入使 `agentAnswerOf` 只看增量）→ 该文件 6 条红；只让身份判定忽略正文变化 → 恰 1 条红（`agent-card.test.ts` 的「1114 I-08：只有正文变化（状态未动）也要产出新对象，否则气泡停在上一帧」） | DOM 用例 + 真机 | 部分通过（DOM 臂）；真机臂未执行 |
| AC-09 | R-05／I-08 | 两枚模型对照 | 分别用带推理与不带推理的模型各跑一轮 | 带推理者思考区可展开且等于记录原文；不带者该区 DOM 命中 0（无空壳无占位文案） | 未执行（真机两态截图——本机无可返回推理字段的端点）。DOM 两态成对通过：「思考区默认收起，展开后按字面呈现推理原文且不解析词形」断折叠态 `.agent-card-thinking-text` 为 null、展开后逐字等于含 `**` 与换行的原文、且内部无 `strong`／`em`；「缺席／在场成对：模型未给推理时思考区命中 0，给推理时命中 1」同时断缺席（容器 null、testid null、整卡文本不含「思考过程」）与在场（1 枚）；包侧配对锁在 `packages/harness-llm/test/llm.test.ts` 的「上游不给推理字段时 reasoning 键缺席；同一假件注入推理后即在场（防空壳的配对锁）」。反向锁：把思考区改成常驻渲染 → 恰 1 条红；把推理原文改走 Markdown → 3 条红 | 真机两态截图 + DOM 读数 | 部分通过（DOM 两态）；真机臂未执行 |
| AC-10 | R-06／I-08 | 一次长回复 | 生成过程中按固定间隔采样正文节点长度 | 长度单调增且中途读数严格小于终值；结束时界面文本等于结算记录 | 未执行（真机 CDP 采样——宿主逐帧直发的节奏无法在无模型端点下复现）。DOM 等价读数通过：「长度单调增、中途严格小于终值，结算后界面文本等于记录」断首帧后 `甲乙`、二次推送后 `甲乙丙丁`、`second.length` 大于 `first.length` 且严格小于终值 `甲乙丙丁完整正文` 长度、结算重渲染后气泡逐字等于结算记录且不再带 `is-pending`；「合帧确实发生：同一窗口内多帧只发布一次读数」断窗口未到 `agentStreamOf` 为 null 且 `agentStreamPendingRuns` 为 1、落定后归 0（兼作定时器泄漏判据）；「换步即重开草稿」断上一轮中间文本不并入下一轮 | 真机 CDP 采样 | 部分通过（DOM 等价读数）；真机臂未执行 |
| AC-11 | R-06 写侧／I-07 | 一次运行 | 计数 `putAgentSteps` 调用次数与增量回调次数 | 写次数与**步数**同阶、与增量条数无关（增量不落盘） | 通过（用例计数）。`packages/harness-agent/test/loop.test.ts` 的「1114 增量腿：一轮多帧按道推送，合并正文等于结算正文，且只产生一次结算写」——多帧注入下结算写计数恒 1；`packages/harness-agent/test/free-create-chain.test.ts` 的「1114 D-13：自由创作链的分析步增量经执行器抵达网关出口，多帧只产生一次结算写」同断另一条链；`host/tests/main/agent-token-leg.test.ts` 的「宿主 onToken 实现体不落库（D-04：只推送、绝不进 persistStep）」锁宿主侧不写。反向锁：给增量回调补一次落库 → 恰 1 条红 | 用例计数断言 | **通过（用例层）** |
| AC-12 | R-07／I-07 | 回看重放 | 运行完成后刷新或重进会话 | 正文与思考原文与当时终值逐字相等；不产生重复气泡 | 未执行（真机刷新回看）。投影臂通过：`packages/harness-domain/src/types/workspace.ts` 的步档新增 `text`／`reasoning`／`incomplete` 三枚可选字段（D-05 落盘面），`apps/desktop/tests/renderer/agent-token-assembly.test.ts` 6 条全绿锁住会话文档读写两侧的 `steps` 逐条展开（`{ ...step }` 两处 map）不被白名单裁剪，`apps/desktop/tests/renderer/agent-card.test.ts` 12 条含推理读回；反向锁：把会话文档的 `steps` 映射改成字段白名单裁剪 → 恰 1 条红 | 真机 + 投影用例 | 部分通过（投影臂）；真机臂未执行 |
| AC-13 | R-08／I-10 | 小说预设连续两轮 | 认可大纲后连要两章 | 两轮分属不同章号，章边界在界面与文件两侧都可辨识 | 未执行——I-10（`agent-novelist` 预设）未落码，且 Q-04 的多章确认粒度未拍板 | 真机 + 目录列表 | 未执行（判据未落码） |
| AC-14 | R-09／I-10 | 首次给设定 | 只给主角与风格，说「开始」 | 首轮产出是大纲文本；认可前 `outputs/articles` 无新增文件 | 未执行——同 AC-13 | 真机 + 目录读数 | 未执行（判据未落码） |
| AC-15 | R-10／I-10 | 信息不足样例 | 给一句含糊诉求（无风格无长度） | 首轮回复是问句且不产生文件；答完的第二轮引用了问句里提到的项 | 未执行——同 AC-13 | 真机走查 + 假 gateway 用例 | 未执行（判据未落码） |
| AC-16 | R-11／I-09 | 正常写盘 | 让小说预设写两章 | `outputs/articles` 下新增两枚 `.md`，内容等于该章正文；界面回显相对路径；中文标题不塌成同名（章数 == 文件数） | 未执行——I-09（工作区文本写盘工具）未落码 | 磁盘读盘 + 真机 | 未执行（判据未落码） |
| AC-17 | R-11／I-09 | 越界与拒绝 | 逐臂注入：绝对路径、盘符、反斜杠、`..`、UNC、保留名、`outputs/articles` 之外的相对路径；档位「逐次确认」下点拒绝 | 全臂被拒且**不触磁盘**（目录列表前后一致）；拒绝臂给出原因 | 未执行——I-09 未落码。旁注：本仓现盘没有可复用的具名路径校验符号（`PATH_PATTERN`／`isSafePath` 检索命中 0），只有 `host/src/main/extensions.ts` 里对 `relativePath` 的前缀与隐藏段内联判定；越界臂落码时要先确认拒发生在归一层还是校验层——若 win32 绝对路径在参数归一前就被拒，注入与不注入的读数会恒等，不构成证据；抵达不了的形制按实登记，不写 `skip` | 越界用例 + 前后目录对照 | 未执行（判据未落码） |
| AC-18 | R-12／I-07 | 四臂失败 | 断流、无推理模型、写盘失败（只读位）、运行取消各造一次 | 四臂均有可见状态与恢复入口；中断时已收正文落定并标注不完整；取消态列出已写出路径 | 用例臂三臂通过、一臂未落码，真机四臂未执行。断流：`packages/harness-llm/test/llm.test.ts` 的「流未收到 [DONE] 就结束 ⇒ 半截正文照实落定并标 incomplete」与「畸形帧不污染正文：内容仍等于完好帧之和，结果标 incomplete」；无推理：同文件「上游不给推理字段时 reasoning 键缺席…」条与 `packages/harness-agent/test/loop.test.ts` 的「1114 R-05：推理原文随结算步落盘；网关未给该字段时 output 里没有 reasoning 键」；取消：`loop.test.ts` 的「1114 AC-18：取消发生在半截之后，已推送的正文随 cancelled 步骤落定并标不完整」与 `free-create-chain.test.ts` 的同名 artist 臂；界面呈现：`agent-answer-bubble-dom.test.tsx` 的「中断半截正文：气泡保留已收到的字并明示未完整（R-12）」断 `agent-answer-incomplete` 带「回复未完整」；恢复入口沿用既有取消态卡面，未新增。**写盘失败臂未执行**（I-09 未落码），取消态列已写出路径同条欠 | 真机四臂 + 用例 | 部分通过（用例三臂）；写盘臂与真机臂未执行 |
| AC-19 | R-13／I-07 | 15 枚预设逐枚、两条链分列 | 每枚选为座位发一句会触发长回复的诉求，采样正文节点长度 | 15／15 均出现中途读数严格小于终值的单调增长；`agent-artist`（自由创作链）与其余 14 枚（自主循环）**分属两条臂**，缺一臂即不通过 | **预期改判后部分回填**（改判见实施方案 §7）。两条链的用例臂都在盘上且各有挂载证明：循环链＝`packages/harness-agent/test/loop.test.ts` 的增量腿三条，且宿主侧 `host/tests/main/agent-token-leg.test.ts` 8 条锁「通道名三点一致：协议声明 → 宿主发送 → 预加载订阅」与渲染侧订阅点（`apps/desktop/tests/renderer/agent-token-assembly.test.ts` 6 条静态锁 + `agent-run-bridge.test.ts` 的行为级挂载条「token 增量腿随桥起落：在途累积、终态作废、退订后不再入箱」）；artist 链＝`free-create-chain.test.ts` 的 D-13／D-06／R-05／R-12／AC-18 四条。**中途读数**只在 DOM 层取得，真机逐枚 15／15 未执行（无模型端点）。另按现盘实物：`agent-artist` 的结算步只写 `suggestion` 不写 `output.text`，故终稿气泡面是 **14/15**，不是 15/15——该事实由 `agent-answer-bubble-dom.test.tsx` 的「无正文腿的链…」用例锁住，不写成通过 | 真机逐枚 + 两条链各一组用例 | 部分通过（两条链用例臂）；真机逐枚未执行，15/15 预期已改判 |
| AC-20 | R-14／I-12 | 九类形制样例文本 | 让模型回一段含标题／无序与任务清单／有序表／粗斜体／行内码／围栏代码块／引用／分割线／链接的正文 | 上屏为结构节点（DOM 出现既定元素类名），九类各有断言；`**`／`#`／围栏反引号不出现在可见文本里；代码块内换行保留且内部标记不被二次解析 | 用例臂通过、真机截图未执行。`apps/desktop/tests/renderer/markdown-lite-dom.test.tsx` 21 条全绿，九类各一枚独立用例（标题、无序清单、任务清单两态、有序清单、粗斜体、行内码、围栏代码块、引用块、分割线、链接另加一枚纯文本兜底），每条同时断结构节点在场与原始标记不落可见文本。两侧读数：同一文件断 `ws-plan-md*` 类名在 `apps/desktop/src/renderer/src/styles/workspace.css` 逐枚有规则且下限断类名集合不小于 14 枚；卡片侧同形判据在 `agent-answer-bubble-dom.test.tsx`，其下限为不小于 20 枚；产物层另取 `apps/desktop/out/renderer/assets/index-Dv6U0S4_.css`（md5 `47b4cc0e9b7da3ea1facf5d1127cb692`）按 `\.类名(?![A-Za-z0-9_-])` 计数：`ws-plan-md-heading` 1、`ws-plan-md-item` 1、`agent-card-answer` 2、`agent-card-answer-md` 1、`agent-card-answer-incomplete` 1、`agent-card-thinking` 1、`agent-card-thinking-toggle` 4、`agent-card-thinking-text` 1、`agent-card-thinking-chevron` 2、`agent-card-thinking-label` 1、`agent-card` 5——全部不小于 1，无「类名有、样式表零规则」 | DOM 用例 + 真机截图 | 部分通过（用例 + 两侧读数）；真机截图未执行 |
| AC-21 | R-14 边界／I-12 | 注入形制逐臂 | 正文里给原始 HTML 标签、`<script>`、`javascript:` 链接、未闭合标记、超长单行 | 全部按字面文本呈现，不产出可执行元素与外链；无 `dangerouslySetInnerHTML` 命中（复算＝检索本批新增渲染件） | **通过（用例层）**，五臂各有独立用例：「原始 HTML 标签与 script 只作字面文本，不产出元素」「javascript／data／协议相对／站内相对链接都不成锚」「未闭合的行内标记按字面留下，不产出粗体节点」「未闭合围栏收到行尾，内容仍按字面而不是被吞掉」「超长单行不截断也不产生结构节点」；静态检索条「渲染件自身不用 innerHTML／dangerouslySetInnerHTML（静态检索）」直接读 `apps/desktop/src/renderer/src/components/workspace/MarkdownLite.tsx` 源码判定 | 注入用例 + 静态检索 | **通过（用例层）** |
| AC-22 | R-14 回归／I-12 | 计划卡改用共享件 | 走一遍「进入规划 → 提交带 `# 标题` 的计划 → 批准」 | 计划卡排版与 `data-testid="plan-markdown"` 形制与改前逐字一致；既有用例未改判据即通过（改判须留原／新对比） | 用例臂通过、真机规划链未执行。`plan-card-dom.test.tsx` 在本批**未被改动**（`git status --porcelain` 该路径 0 命中）且 7 条全绿；新增的同形断言是 `markdown-lite-dom.test.tsx` 的「`data-testid` 与 `ws-plan-md` 容器类名不变，四种既有形制逐字同形」与「计划卡里的新形制同样生效，但限高滚动盒仍属计划卡」两条。本条无改判既有用例断言的情形，故不留原／新对比；改判集中在 §4 缺陷 4 所列的三条 1107 词条判据 | 既有用例 + 真机 | 部分通过（用例臂）；真机臂未执行 |

## 3. 分层结果

| 层级 | 计划执行项 | 当前结论 |
| --- | --- | --- |
| 静态检查 | `npm run typecheck`、`node scripts/check-package-boundaries.mjs`、`node scripts/check-ai-constraints.mjs`、`node scripts/contract-snapshot.mjs --check`、`node scripts/check-agent-keywords.mjs`、`node scripts/check-news-copy.mjs`、`npm run check:docs` | **退出码全 0**（2026-12-17 01:50 同一轮现读：typecheck 0／check-package-boundaries 0／check-ai-constraints 0／check-agent-keywords 0／check-news-copy 0／check-doc-refs 0／contract-snapshot --check 0／check:docs 0） |
| 单元／集成 | `npm test --workspaces --if-present`（含 `packages/harness-llm`／`packages/harness-agent`／`packages/harness-domain` 的包内 `node --test` 与 `apps/desktop` 的 vitest） | **退出码 0**：`@soforge/desktop` vitest `Test Files 152 passed (152)`、`Tests 1462 passed \| 1 skipped (1463)`；`@soforge/harness-agent` 87 tests／87 pass／0 fail；`@soforge/harness-core` 12／12／0；`@soforge/harness-llm` 40／40／0。本批点名的八份渲染层套件与一份宿主套件的现读枚数：`agent-card.test.ts` 12、`agent-answer-bubble-dom.test.tsx` 13、`agent-token-assembly.test.ts` 6、`agent-run-bridge.test.ts` 7、`free-mode-gate.test.ts` 24、`markdown-lite-dom.test.tsx` 21、`plan-card-dom.test.tsx` 7、`settings-agents-callable-dom.test.tsx` 12、`host/tests/main/agent-token-leg.test.ts` 8，合并单跑 102 条全绿。那枚 `1 skipped` 是 `apps/desktop/tests/renderer/workspace-view-hydrate-send-dom.test.tsx` 里按 `builtCss` 在场与否互斥的二择一对偶锁（同文件两枚 `test.skipIf`，取数时 `out/` 有产物故走「有产物」臂），本批未改其判据（该文件 diff 内无 `skip` 行，HEAD 已含这两枚） |
| 构建 | `npm run build`（桌面含 electron-vite 三端产物） | **退出码 0**；产物含 `apps/desktop/out/renderer/assets/index-Dv6U0S4_.css`（md5 `47b4cc0e9b7da3ea1facf5d1127cb692`，AC-20 的产物层读数取自该件） |
| 装配冒烟 | `node scripts/smoke-desktop.mjs`（插件装配数、窗口加载、退出顺序；本批不新增插件，装配数应持平） | **退出码 0**，日志行 `kernel running {"state":"running","plugins":32,"active":32,…,"issues":[]}` 与 `window did-finish-load`；装配数 32／32 与开工基线一致，本批未新增插件 |
| 真实服务联调 | 本机模型端点的 SSE 抓包样本（含 `[DONE]`、半截帧、无推理字段三形制） | **未执行**——本机没有可应答的模型端点：`127.0.0.1:11434`／`127.0.0.1:1234`／`127.0.0.1:3000` 现读均 ECONNREFUSED，仅 `8188` 在听但那是 ComfyUI；`config/config.yaml` 只声明 comfy 端点，未声明任何模型服务。三形制改由假件在包内覆盖（见 AC-18 的断流／无推理两条用例名） |
| 客户端实点 | 两视口真机走查 AC-03／AC-05／AC-07／AC-09／AC-10／AC-12／AC-13／AC-14／AC-15／AC-16／AC-18／AC-19／AC-20／AC-22 | **未执行**——同上一行的端点缺口：卡片上屏内容取决于模型应答，登录门后仍取不到正文字。已取得的替代证据只有 DOM 层（jsdom 真组件渲染）与产物层 CSS 规则计数；两视口的视觉结论**不在本件射程**，收口轮若要补须先接一枚可用模型 |
| 数据／迁移 | 无结构变更，只校 `agent_runs` 仍无 `mode` 列、历史 `input_json` 未被改写 | 静态层通过：工作台结构版本仍为 `host/src/main/workspace-db.ts` 的 `SCHEMA_VERSION`（本批未抬），`agent_runs` 表定义内无 `mode` 列；运行期数据库对照未执行（无真机运行） |
| 生产观察 | 不适用（本仓无部署面） | 不适用 |

**未执行项单列**：§2 的 AC-03／AC-05／AC-06／AC-07／AC-13／AC-14／AC-15／AC-16／AC-17 整条未执行；AC-04／AC-08…AC-12／AC-18…AC-22 的**真机臂**未执行；§3 的「真实服务联调」与「客户端实点」两层未执行，「数据／迁移」只到静态层。

**注入探针（假绿面反证）**：最终树上复跑 17 枚变异注入，逐枚只跑对应套件并取「失败恰为预期枚数」，全部按预期转红——P1 结算优先顺序拆除 6 红、P2 在途兜底拆除 5 红、P3 空正文也写键 1 红、P4 身份判定忽略正文变化 1 红（同批跑无变异对照臂 12 条全绿，证明注入本身可抵达该判据）、P5 思考区常驻 1 红、P6 推理走 Markdown 3 红、P7 换步不重开草稿 2 红、P8 取消合并窗口 1 红、P9 卡片无视在途闸门 1 红、P10 桥不订阅 1 红、P11 桥不清终态 1 红、P12 `agents.ts` 不透传回调 1 红、P13 会话文档按白名单裁剪步档 1 红、P14 思考区 CSS 规则改名 2 红、P15 丢 `white-space: pre-wrap` 1 红、P16 pending 档改名 1 红、P17 重置连订阅一起清 1 红。六枚被改文件（`agentCard.ts`／`WorkspaceAgentCard.tsx`／`agent-stream.ts`／`agent-run-bridge.ts`／`agents.ts`／`workspace.css`）注入后逐字节还原，md5 与注前副本全等。

## 4. 缺陷与复验

本轮落码与取证过程中自查出并修掉的缺陷（都给了改判原句／现句，不设「测试通过」式声称）：

**缺陷 1——装配锁的正则形制与实物不符（本批自查，已修）**。`apps/desktop/tests/renderer/agent-token-assembly.test.ts` 的 AC-12 步档透传锁首版把会话文档的 map 体写成带空格的 `( { ...step } )` 形制，而 `apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 里两处（一处取 `doc.steps`、一处取 `message.steps`）实物是 `({ ...step })`，导致该锁在**基线**即红——不是代码坏，是判据写坏。改正则后该文件 6 条全绿；反向臂由探针 P13（把 `steps` 映射改成字段白名单裁剪）给出恰 1 红，证明锁不是恒真。

**缺陷 2——`agent-run-bridge.test.ts` 的假件漏了新导出（本批自查，已修）**。该文件用 `vi.mock('@/services/agents', …)` 整体替换桥的依赖面，I-07 新增的 `bindAgentTokenEvents` 没进假件，全量 vitest 出现 5 条 `No "bindAgentTokenEvents" export is defined on the "@/services/agents" mock`。修法不是把回调 mock 成空函数（那会让「挂载点被换成空函数」这类缺陷永远绿），而是让假件把回调**原样接住**并计数，再补两条行为级用例：「token 增量腿随桥起落：在途累积、终态作废、退订后不再入箱」（双起点只绑一次、喂一帧后经合并窗口读到 `半句`、终态后读数作废且 `agentStreamPendingRuns` 归 0、退订后不再有帧入箱、`vi.getTimerCount()` 归 0）与「桥未启动时没有任何在途草稿（弹窗入口全关不攒 token）」。该文件现 7 条全绿。

**缺陷 3——新写的判据是恒真的（本批自查，已修，影响面最大）**。「重置只作废读数、不掉订阅」这条用例首版写完后，反向注入 `resetAgentStreams` 里补一句 `listeners.clear()` 仍**全绿**（无红＝判据不成立）。根因在被测件自身：`useAgentStream` 把 `subscribe` 写成内联箭头函数，每次渲染都换身份，React 19 的 `useSyncExternalStore` 于是在渲染后重新订阅——「订阅被清掉」这一失效被重新订阅悄悄自愈。修法是把订阅函数按运行稳定化（`useCallback` 依赖 `[agentRunId]`），修后同一条注入产出**恰 1 红**（探针 P17），该用例才真的有主体。这条也解释了为什么 `resetAgentStreams` 只作废读数、不动 `listeners`，注释已写在该函数体内。

**改判 4——I-03 的词条退场范围超出计划，三条 1107 判据失去对象**。六语 `desktop.json` 现读删除 20 枚键（`settings.agents.defaultMode*` 十二枚、`settings.agentPresets.metaForms`、`agents.form.*`／`agents.formHint.*` 四枚、`agents.input.chapterPlaceholder`、`agents.error.needChapter`、`agents.card.formTitle`），新增 2 枚（`agents.card.thinkingTitle`、`agents.card.answerIncomplete`），值改写 0 枚；键数因此 991 → 973，`workspace.json` 390 → 381。这与实施方案 §5.1 陷阱 2 的「只退形态轴自有词形」口径不符，偏差已在实施方案 §7 登记。连带需要改判的既有用例，逐条留原句（都在 `apps/desktop/tests/renderer/settings-agents-callable-dom.test.tsx`）：

1. `expect(ZH.defaultSeatLabel).not.toBe(ZH.defaultModeLabel)` —— 删。替代锁：`free-mode-gate.test.ts` 的 `DEAD_KEYS` 逐枚断 `"defaultModeLabel"` 在六语两份文件里 0 命中。
2. `expect(ZH.defaultSeatTitle).not.toBe(ZH.defaultModeTitle)` —— 删，同上（`"defaultModeTitle"`）。留着会退化成「与 `undefined` 比同名」的恒真断言。
3. `` expect(lower, `${locale} 失效行串到了形态轴词面`).not.toContain(String(agents.defaultModeLabel).toLowerCase()) `` —— 删。`String(undefined)` 会让该条变成对 `"undefined"` 的检索，是假绿而非缺席证明。
4. `` const mode = String(settings.agents?.defaultModeLabel ?? '').toLowerCase() `` 与其下的 `` expect(mode, `${locale} 形态轴词形串进了座位轴页名「${page}」`).not.toContain(page) `` —— 删，同理由（`?? ''` 使断言真空通过）。
5. 用例改名两处：`'六语座位轴词形与本语「Agent 预设」页名同族，形态轴不串入'` → 去掉后半句（无对象）；`'点卡上「设为默认」只写 defaultSeat：同行的 defaultMode 原样保留…'` → 「同行的**历史** defaultMode」，并把脏数据构造从 `writeWorkspaceDefaultMode` 换成夹具直埋裸对象行（写入口随 D-01 退场，要证的仍是同字段行的合并保护）。

**改判 5——AC-19 的 15／15 预期按现盘实物改判**。`agent-artist` 走 `packages/harness-agent/src/free-create-chain.ts`，其结算步只写 `output.suggestion`（分析步另带 `text`／`incomplete`／`reasoning` 只在残缺分支落键），自由创作链成功轮不产出 `output.text`，故**终稿气泡面是 14/15**；中途流式读数仍是 15/15（两条链都推增量）。该事实由 `agent-answer-bubble-dom.test.tsx` 的「无正文腿的链（`agent-artist` 结算只写 suggestion）不出空气泡」用例锁住，不是待修缺陷——除非另出裁定要求 artist 链也落 `text`。

**既存残留（非本批引入，登记以免下批误读）**：`workspace.json` 的 `settings.defaultMode`／`settings.defaultModeDirect`／`settings.customMode` 三枚是模型代理面词形（「同源代理／直连」），`git grep` 在 HEAD 的渲染层源码即零消费，与形态轴无关，不在本批退场射程；`docs/REQUIREMENTS.md` §10 里把「会话态」定义为 `composerModes.ts` 与六语 `settings.agents.defaultMode*` 的条目已随本批退场成为过期口径，归 I-11 现态文档面翻正（§5 的收口前置条件）。

**假绿面逐条结论**（对照本文件原先列的八条）：

1. 只测被包装体不测挂载点——**已覆盖**：静态锁（`agent-token-assembly.test.ts` 6 条）+ 行为级挂载（`agent-run-bridge.test.ts` 的 token 起落条）+ 宿主三点通道名一致条（`agent-token-leg.test.ts`），并有 P10／P11／P12 三枚注入各自转红。写盘工具那一半随 I-09 未落码尚未适用。
2. 恒真断言——**已覆盖并抓到一枚真缺陷**（缺陷 3）；思考区缺席锁与在场锁写在同一条用例内成对给出。
3. 条数断言不含兄弟标识符——**部分适用**：座位枚数改按 `AGENT_PRESET_MANIFEST` 现读复算（`settings-agents-callable-dom.test.tsx` 12 条），放开到 15 的真机面未执行。
4. 类名有、CSS 零规则——**已覆盖**：源码侧两侧读数（≥20 枚下限 + 逐枚正则）+ 产物侧 built-CSS 计数（§2 AC-20 列出逐枚读数），P14／P15／P16 三枚 CSS 注入转红。
5. 隐藏面板读数——**不适用**：本批不改设置面板可见性面；设置面的真机读数整面未执行。
6. 退场检索的同名词面——**已按逐命中归类处理**：唯一命中是 `composerOwnership.ts` 头注释里过去时的文件名提及，`codeOnly` 先剥注释再扫标识符，锁不因此变红；六语检索另用 `"key"` 带引号形制避免同名词面。
7. 两条链只测一枚——**已覆盖用例层**（`free-create-chain.test.ts` 的 D-13 臂与循环链臂分列）；**真机逐枚 15／15 未执行**，且该预期本身已按改判 5 更正。
8. Markdown 深形制静默漏——**已覆盖**：九类各一枚独立用例，加未闭合标记、未闭合围栏、超长单行、CRLF 分帧与「忽略 `stream:true` 的端点」等边角，另有可见文本不残留原始标记的双向断言。

## 5. 结论与限制

| 项 | 结论 |
| --- | --- |
| 本批当前结论 | **部分通过**。已落码面（I-01／I-02／I-03／I-06／I-07／I-08／I-12）在静态层、单元／集成层、构建层、装配冒烟层四层均有 2026-12-17 01:50 的退出码 0 读数，且 17 枚变异注入全部抵达预期判据；**客户端实点层与真实服务联调层整面未执行**（本机无可应答的模型端点，读数见 §3），因此「上屏是否美观」「流式是否肉眼连续」这两条用户诉求**尚未被验收**，本件不得被引用为已证实。 |
| 收口前置条件 | ① I-04／I-05 落码后回填 AC-06／AC-07；② Q-01（座位放开）与 Q-04（多章确认粒度）拿到答复、I-09／I-10 落码后回填 AC-05／AC-13…AC-18 的写盘与取消态路径臂；③ I-11 的现态文档面翻正（`docs/REQUIREMENTS.md` §10 的「会话态」定义、`docs/CONTRACTS.md` 的 `agent/token` 事件与 `agents:token-event` 通道、`docs/DESIGN-AGENTS-SKILLS.md` 与 `docs/news/01-产品定位与四角色职责.md` 的形态轴措辞、根 `AGENTS.md` 红线第 4 条的形态轴豁免句、`docs/README.md` 索引）；④ 接上任意一枚可用模型后补跑真机臂：AC-03／AC-05／AC-09 两态截图、AC-10 定间隔采样、AC-12 刷新回看、AC-19 逐枚读数、AC-20／AC-22 两视口（1320×860 与 1024×700）。 |
| I-11 现态文档面（2026-12-17 第二轮，已落） | 形态轴的「现状」句逐面翻正，共改七件：`docs/REQUIREMENTS.md` §10 第 7 条与第 9 条各加一枚现态更正段（并翻正第 11 条标题里的「代码零改动」）、§8 的 `OPEN-06` 附属项加注两枚死类型名；`docs/CONTRACTS.md` 的 `AgentRunInput` 形状句、`agent/token` 事件与 `agents:token-event` 通道、以及「新增会话态＝五处写点」那条已关闭的门；`docs/DESIGN-AGENTS-SKILLS.md` 文首形态轴退场提示 + §5.1／§5.12／§5.14（两处）／§5.16／§13.4 的六处就地加注；`docs/news/01-产品定位与四角色职责.md` 的 §4 节首加注、§7 D-04 自动闭合、§4.1 空载荷串字面、§9 复算块两条换靶；`docs/news/02-子智能体身份与调度矩阵.md` 的 §3 书写面句与 §4.4 载荷字段轴行改写；`docs/news/03-项目全新规划与需求版本迭代.md` 文档头新增一行退场口径并翻正 §6.1 两枚 RB-PROD／§7.9 IN-2／§10.3 两行／附录 A.1 一行；`docs/news/10-变现作战地图.md` 的 P-2 行换引用源（两枚文本位的结论本身不变）；`docs/ARCHITECTURE.md` 的渲染层记忆面（`readAgentContext` 只回 `{ presetId }`）。复算＝`npm run check:docs` 于本轮改写后 RC=0、`node scripts/check-ai-constraints.mjs` RC=0、`grep -c "AGENT_RUN_MODES" packages/harness-protocol/src/index.ts` 现读 0。**不改面（按当时态照录，理由点名）**：`docs/design-preview/1099-*` 与 `docs/design-preview/1076b-*` 是已签样的语义裁定件、`docs/02-需求/{1098,1100a,1101a,1105,1106,1107,1112,1113}` 的历史五件套是轮次读数，两者都不是现态断言面，改写会把裁定内容换成事后口径；`docs/news/03` §7.10 的 WP-EMPTY 施工卡同属已实施完毕的历史卡。 |
| 剩余风险 | 见方案评估 §5 的九条。本批新增两条：**合并窗口 80 ms 的节奏未经真机验证**（`AGENT_STREAM_FLUSH_MS` 只有 jsdom 假定时器读数，真实逐帧节奏下端点抖动与「整段一次性上屏」两种失败都无法在 DOM 层区分）；**推理原文落本机库后的导出面未审**（D-05 只保证不进 MCP／审计／日志／快照，归档导出与备份是否带出 `reasoning` 未测）。 |
| 发布条件 | 全量测试／构建／冒烟／七条只读闸退出码全 0（本批已达），**且** AC-16／AC-17 的磁盘对照有当批读数、AC-19 的真机逐枚读数已按改判后的口径取齐——后两条未达即不发布章节落盘能力。 |
| 本件限制 | §2 的「预期结果」列仍是计划口径，只有「实际结果」列是观测；本轮取数属于**未提交的工作树**（`HEAD` 为 `9bc37cb`），收口提交后须按最终树重跑一次只读闸与套件并把新读数写进本件，不能沿用 §3 的表格。过程台账（变异注入脚本、CDP 原始读数、临时工作树副本）按仓规不进仓。 |
