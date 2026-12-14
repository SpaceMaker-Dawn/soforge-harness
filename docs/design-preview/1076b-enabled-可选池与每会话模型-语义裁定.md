# 1076b 「enabled 可选池 + 每会话模型选择」语义裁定

阶段：需求分析（裁定页）。产物只有本文件；不落码、不改契约、不动测试。
流程档位（用户 2026-12-14 指定）：先落本页 → Leader 复核 → 才进 impl。
行位、计数、原句一律本轮现读自**工作树**（不是 `HEAD`）：`git status` 现有 40+ 并行改动文件，含本页引用的
`desktop-models.ts`、`model-connection-store.ts`、`SettingsModelPanel.tsx`、`docs/CONTRACTS.md`——impl 复核以当时盘上现文为准。

## 0. 用户原话（逐字，不改写）

1. 「会话区域中的模型选择操作，只作用于当前会话。模型设置中的 switch 开关则是全局所有地方关闭该模型可选状态。原有的模型激活已经不在需要。」
2. 「模型状态有两个 enabled disabled。模型列表中只有处于 enable 状态的模型才可以出现在会话区域的模型选择中。」
3. 「列表有多少个添加过的模型，会话区域可选的模型数量应该就有多少个」＋「模型列表中的第一行（测试当前模型这里的逻辑需要完全重构）」
4. 每行按钮：测试 / 编辑 / 删除三枚换成对应语义 icon，激活换成 switch。
5. 流程档位：先落这一页裁定，Leader 复核后才落码。

第 3 条的第二句有两种读法，本文按「面板第一块＝当前生效卡及其测试逻辑要重写」处理（见 R5 与 B-7）；
另一种读法（列表首行 = 默认选中项）需 Leader 判定，两者对 impl 的改动面不同。

## 1. 现读事实（impl 与复核都以这些为准）

| # | 事实（现读） | 出处 | 对本轮的意义 |
| - | - | - | - |
| F1 | `enabled` 今天不存在（Input/Public/落库三处只有 `kind?: 'remote'\|'local'`）；而 `kind` 有现成宽松口径可读：`null` 与缺省同义、词表外抛中文消息、落库缺位时字段缺席且不抬 `STORE_VERSION` | `packages/harness-protocol/src/desktop-models.ts:31-43`、`:45-56`、`:113-117`；`host/src/main/model-connection-store.ts:20-31`、`:63-68`、`:83` | R1 是「再加一枚可选位」，形状与宽松度都有先例 |
| F2 | 保存时未送 `kind` 则留原值（`const kind = normalized.kind ?? existing?.kind`，条件展开写入） | `model-connection-store.ts:192`、`:199-200` | R1 的真值陷阱：布尔位不能用同一个 truthy 展开形制 |
| F3 | 全局激活面三处咬合：`ModelState.activeId` / 服务 `activate()` / store 首条自动置位、删除即清空 | `desktop-models.ts:69`；`host/src/main/model-connection-service.ts:99-102`；`model-connection-store.ts:207`、`:217`、`:221-228` | R2 的退役面：能停 UI 入口，不能顺手删字段 |
| F4 | 生效解析是三级链：激活连接 → 统一配置 `baseUrl+model` → none，每次调用新建适配器；`probe()` 空请求体**不是错误**，直落 `return this.adapter().testConnection(signal)` 即「探测当前生效链」 | `model-connection-service.ts:63-87`、`:50-52`（原句含子句「激活连接优先，其次统一配置三元组」）、`:112-126`、`:129-134`、`:136-155`（兜底行 `:154`） | 「全局默认」已有兜底腿；R5 的 `probeModel({})` 语义完全由 R2 结论决定 |
| F5 | `LlmRequest` 只有 `model?: string`（只覆盖模型名，不带端点/密钥），`LlmService` 无会话或连接引用位 | `packages/harness-llm/src/contracts.ts:8-15`、`:58-64` | R4 的硬约束：每会话解析必须扩协议 |
| F6 | 槽位解析只认 `'user.active'`，其余就地失败；注释明写不静默换模型；D-06 只交引用名 | `host/src/main/harness-agent-host.ts:83-91`、`:92-98` | R4 的失败口径已有明文先例（禁静默替换） |
| F7 | 运行选项已带 `sessionId?: string`，`planReadOnly` 已在读 `options.sessionId` 并投影会话 | `harness-agent-host.ts:307-314`（`:308`）、`:118-124`；会话投影 `host/src/main/workspace-db.ts:2585` | 会话 id 在宿主侧可得，缺的只是「会话→连接」的映射 |
| F8 | 每会话偏好的成熟落库先例：`sessionTiers` 内存图 + 镜像到既有 prefs 通道（命名空间 `soforge.authRunTier`，键 `session.<id>`，行带 `owner`），原句「零 DB 迁移、零新表、零新 IPC 频道」 | `apps/desktop/src/renderer/src/services/auth-tier-prefs.ts:20`、`:36-37`、`:234-235`、`:272`；通道 `apps/desktop/src/renderer/src/runtime/services/prefs.ts:50`；内层键自由 `core/domain/prefs.ts:5` | R3 的推荐落点：同一条通道，绕开「本批禁迁移」 |
| F9 | 无会话 id 的外部链用**进程级单值镜像**兜底，注释自陈「宿主位是进程级单值，无会话作用域」 | `auth-tier-prefs.ts:83`、`:151`、`:141`（prune 面） | R4 的反面选项：并发会话会互冲，不作主路径 |
| F10 | 会话作用域值随运行载荷下宿主的先例：`startAgentRun` 里 `...authTierRunPolicy(sessionId)` 拼进 `agents:run` | `apps/desktop/src/renderer/src/services/agents.ts:133`、`:144`；载荷侧可选位先例 `packages/harness-protocol/src/index.ts:630-642` | R4 推荐的传递路径（按运行送引用名，非进程级镜像） |
| F11 | 会话区模型控件今天**只出一个真选项**（`configuredModel` 或 `MODEL_UNSET_VALUE` + 一条「模型设置…」），`onModelSelect` 除设置项外全部丢弃；承载它的原注释是完整一句「只读展示当前生效模型；换模型走设置页，不在本控件切换」 | `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx:540-570`、`:572-574`、`:165-166`、`:532` | 本轮要推翻的既有裁定就在 `:532`；落码时该句必须同步删改，否则代码与注释互斥 |
| F12 | 设置面板每行仍是四枚**文字**按钮（测试 / 激活 / 编辑 / 删除），激活判据 `snapshot.state.activeId === connection.id` | `apps/desktop/src/renderer/src/components/settings/SettingsModelPanel.tsx:520-552`（`:525`、`:533`、`:541`、`:549`）、`:487` | 用户第 4 条尚未落码；本轮同时改形制与语义 |
| F13 | 「当前生效卡」在面板第一块，测试按钮走 `probeEffective()` → `probeModel({})`；行内测试走 `testConnection(connection.id)` | `SettingsModelPanel.tsx:391-395`、`:416-426`、`:191-200`（`:195`）、`:521-528` | R5 的两个抓手：卡片与按钮各自的引用面 |
| F14 | 图标精灵共 63 枚 `id="i-…"`，含 `i-pencil i-trash i-refresh i-play i-wifi i-cloud`，**无** `i-zap`/`i-plug`；`UiSwitch.tsx` 已存在于组件库 | `apps/desktop/src/renderer/index.html`（`grep -c 'id="i-'` = 63）；`ui/react-ui/src/components/UiSwitch.tsx` | 激活→switch 是复用；「测试」若要专用字形需新增 symbol（B-6） |
| F15 | 文案落点分家：`settings.model.*` 在 `desktop.json`，`composer.model.*` 在 `workspace.json`（label/active/unset/unsetShort/unsetHint/settings/settingsHint） | `apps/desktop/src/renderer/src/locales/zh-CN/desktop.json`、`.../workspace.json:200-208` | `workspace.json` 属并行会话文件 → B-4 协调项 |
| F16 | 契约现文（完整字面）：「- 1076 模型连接投影：`models:list`、`models:save`、`models:delete`、`models:activate`、`models:probe`」、「`models:activate` 传 `null` 表示取消激活（回落统一配置）。」；需求行 REQ-L-02「模型目录、手动添加与持久化；品牌图标与友好名称」标「已实现」并引 `models:*` 通道组 | `docs/CONTRACTS.md:192`、`:196`；`kind` 段 `:197-203`；密钥单向 `:332-334`；`docs/REQUIREMENTS.md:164` | R2 落地必改契约两行 + 需求一行；`CONTRACTS.md` 正被并行会话编辑 → B-5 |

### 1.1 对上游 brief 锚点的点名更正

- `WorkspaceComposer.tsx`：被推翻的注释在 `:532`（brief 写 `:533`）；选项构造 `:540-570`（brief 写 `:540-568`）；`onModelSelect` `:572-574`（brief 写 `:574-576`）。
- `prompt-organize.ts`：宿主侧 `llm.complete` 调用在 `:235`（brief 写 `:215`，该行是 `llm: LlmService` 形参声明）。
- `desktop-models.ts`：`MODEL_CONNECTION_LIMITS` `:23-29`、Input `:31-43`、Public `:45-56`、`ModelProbeRequest` `:75-78`（brief 行位早于已落码的 `kind`，整体后移）。
- `model-connection-store.ts`：`activeId` 复核段 `:100-103`（brief 写 `:100-104`）；`active()` 边界是 `:169-173`（brief 写 `:171-172`，落在体内不是边界）。
- 会话态落盘口径别引错文件：`AuthTierChip.tsx:25` 那句「会话作用域：本批改不落盘，档位只按会话记在本机内存里」已被同链条第 33 轮落盘作废（`auth-tier-prefs.ts:27` 自陈作废、`:272` 实际写盘）；以 `:20`、`:272` 为准。

## 2. 裁定

### R1 `enabled` 的字段形状与出现面

**推荐**：`enabled?: boolean` 一枚可选位，三处同形（`ModelConnectionInput` / `ModelConnectionPublic` /
`StoredModelConnection`），语义＝「是否在可选池里」。**缺位 = enabled**：老 `models.bin` 不抬 `STORE_VERSION`、
不写迁移、不回填（照 F1 的 `kind` 口径），升级后老用户一打开就是「加了几条、会话区就能选几条」，满足第 2、3 条。
写侧只在客户端显式送了这枚位时才落盘：判据用 `!== undefined`，**不能**沿用 F2 的 truthy 条件展开（`model-connection-store.ts:200`
那种 `...(kind ? { kind } : {})` 形制会把 `false` 吃掉，停用永远写不进去）。开关翻转复用 `models:save` 整行回写
（渲染层已持 `baseUrl`/`model`，不送 `apiKey` 即留原密钥，见 `model-connection-store.ts:187-191`），本批不新增
`models:set-enabled` 频道。读侧宽松度：`null` / `''` / 缺省 → 未提供；非布尔 → 抛「模型启用状态不合法」，
与 `desktop-models.ts:113-117` 对 `kind` 的三分形制同构。

**备选**：(a) 三态串 `'enabled' | 'disabled' | undefined`——多一次本地化与 switch 映射，只换来「未提供」可与
「显式启用」区分，本轮无此需求；(b) 缺位 = disabled——上线即清空老池，直接违反第 3 条。

**被它锁死的后续改动面**：缺位=enabled 定了之后，`disabled` 只能来自「用户显式关过」这一个来源，任何「按来源分组的池」（预设池、内置池）必须自带缺省方向、不能再全局翻转默认值；且 `models.bin` 读侧对词表外布尔写法永久宽松（收紧要另抬版本，代价见 R2 的迁移禁令）。

### R2 `activeId` / `models:activate` 的退役路径与「全局默认」来源

**推荐**：**退役「激活」这个用户动作，保留 `activeId` 作为「全局默认」的内部承载**。
1. UI 面全撤：去掉「激活」按钮（`SettingsModelPanel.tsx:529-536`）与行首 active 徽标（`:487`），换 switch；
   渲染层不再调用 `activateModel`（`services/models.ts:88`）。
2. 协议/存储面一律不动：`ModelState.activeId`、`models:activate` 频道、store `:221-228` 留着且继续接受调用
   （只增不删的仓规）。i18n 删 key 会破六语对齐闸，故 `settings.model.activate` / `activated` / `activateFailed`
   （`locales/zh-CN/desktop.json:662`、`:676`、`:677`）登记为待清理项而非删除。
3. 全局默认的确定性来自已有两条腿，无需新代码：首条保存自动置位（`model-connection-store.ts:207`）+ 统一配置
   三元组兜底（`model-connection-service.ts:63-87`）——「谁先加谁就是默认」，用户不需要懂激活。
4. **`enabled` 必须作用到这条链上**：`activeId` 指向的行若被置 disabled，全局默认解析要跳过它、按三级链落到
   统一配置/none——否则用户在全局面关掉一个模型，非会话调用面（网关、整理、技能生成）还在用它，
   直接违反原话「全局所有地方关闭该模型可选状态」。
5. 读侧对已存在的 `activeId`：**原样读、不写回、不清空**（写迁移脚本是本批硬禁；`parseStoredState:100-103`
   已有「指向不存在的行就归 null」的收口，够用）。

**备选**：(a) switch 兼任「启用 + 激活」双义——被否：一控件双语义与第 1 条冲突，且会话区无法解释「选中的没激活」；
(b) 本批直接删 `activeId` 与频道——被否：非会话调用面立刻失去确定性来源（F5 的 `ctx.llm` 只有全局链），
且协议删字段是破坏性变更、契约 `:192`/`:196` 要重写，代价大于收益。

**被它锁死的后续改动面**：`activeId` 成为「只有首条自动置位与历史档案能写」的隐式位后，任何「多默认 / 按角色默认 / 按工作区默认」都不能再复用这一枚（它已是单值且语义为兜底），必须新起映射；「全局默认」从此与「会话选择」是两条独立链，后续改动要同时给出两条链各自的失败文案，不得互相回退成静默替换（见 R4）。

### R3 每会话选择的存储层与生命周期

**推荐**：落在**渲染层既有插件偏好通道**，新命名空间（如 `soforge.modelSession`），键形 `session.<sessionId> = { connectionId, owner }`
——即 F8 那条已验证可复用的路子（`auth-tier-prefs.ts:234-235`、`:272`，通道入口 `runtime/services/prefs.ts:50`，
内层键自由透传 `core/domain/prefs.ts:5`）。选它的决定性理由：**零 DB 迁移、零新表、零新 IPC 频道**，
直接满足「本批禁迁移」；且 `owner` 过滤与既有回收面现成（同文件 `:32` 复位四条腿＝挂载同步 / 登出 / 令牌过期 / 同机换账号，`:33` 「回收面五条腿一条没减」）。
生命周期口径：
- 新建会话 / 切换会话：无记录 = 未选（不是「选第一条」）→ 解析走 R2 的全局默认链；这保证「没动过开关的用户行为零变化」。
- 会话删除 / 工作区删除：随 prune 收盘（对齐 `pruneSessionTiers`，`auth-tier-prefs.ts:141`），不留孤儿行。
- 选中的连接被删除：记录作废、回退全局默认，不当错误弹层；连接 id 是 UUID 不复用，故无需 stale 提示。
- 选中的连接被置 disabled：**该位保留但不生效**——池里没有它、解析按未选处理并回退全局默认，
  会话区选择器显示回退后的那条并在行内标出「已停用」（只提示、不回填，同 F8 的 `stale` 口径）。

**备选**：(a) 写进 `models.bin`（宿主侧 `sessionId → connectionId`）——被否：把会话态塞进凭据加密文件，且
**没人做回收**（删会话不碰 `models.bin`），`persisted=false` 的机型上会话选择会连同密钥一起失效；
(b) workspace-db 会话投影（F7 的 `projectSession`）——被否：要新事件类型＝迁移，属本批禁面；
(c) 只活渲染层内存——被否：重启即失忆，第 1 条要的是「作用域」不是「易失」。

**被它锁死的后续改动面**：选 prefs 通道即把「每会话选择」定性为**本机（设备/账号）偏好**——跨机同步、团队共享会话、「会话选择进审计/任务快照」都要另起一层（宿主读不到 prefs 明细，只能收引用名，见 R4）；后续任何会话级偏好都应复用这一命名空间形制，别再为每轴各建一套回收。

### R4 `ctx.llm` 从「全局激活」改成「按会话解析」的落点

**硬约束**：`ctx.llm` 是 `createModelRouter(service)`（`model-connection-service.ts:159-171`）产出的 `LlmService`，
其 `complete(request)` 收到的 `LlmRequest` 只有 `model?: string`（F5）——**今天没有一位能承载「哪个会话/哪条连接」**，
所以每会话解析不是改几行 UI 就能落地的，必须扩一层引用位。

**推荐落点（按调用链，一律只传引用名，守住 F6 的 D-06）**：
1. `packages/harness-llm/src/contracts.ts:8-15`：`LlmRequest` 增可选 `connectionId?: string`（**不带端点与密钥**）。
2. `host/src/main/model-connection-service.ts`：`resolved()` `:112-126` 与 `adapter()` `:129-134` 各收一个可选引用位，
   解析顺序＝「送了引用名 → 只认这条（disabled / 不存在 / 无密钥一律就地抛中文错误）」；
   路由器 `:159-171` 的 `complete` 改为按请求里的引用位新建适配器（保持「每次调用现解析」的既有形制）。
   关键口径：**带引用名时不得回退到全局链**（回退＝静默换模型，违反 F6 的「不静默换个模型继续跑」）。
3. `host/src/main/harness-agent-host.ts`：`'user.active'` 槽位（`:92-98`）的解析从「全局激活」改成「本运行的选择」，
   值来自运行载荷——`InvokeRuntimeOptions`（`:307-314`）已有 `sessionId`，再加一枚同级引用位，`completeText`（`:129-132`）透传。
4. 传递路径按 F10 的先例：渲染层在 `services/agents.ts:133-144` 组装 `agents:run` 时把本会话选择解析成**引用名**
   拼进载荷（协议侧可选位同形先例 `packages/harness-protocol/src/index.ts:630-642`）。不采用 F9 的进程级单值镜像
   （注释自陈「宿主位是进程级单值，无会话作用域」，并发会话会互冲）。
5. 非会话调用面（`prompt-ipc.ts:8` → `prompt-organize.ts:235`、技能生成）继续吃 R2 的全局默认链，本批不给它们
   塞会话作用域（整理要按会话选模型需改并行文件 `prompt-organize.ts`，见 B-3）。

**备选**：把引用名塞进现有 `LlmRequest.model`（形如 `conn:<uuid>`）——被否：把标识符编码进业务值，
`effective.model` 的展示与品牌匹配（`WorkspaceComposer.tsx:534-536`）会被污染，且不可回退。

**被它锁死的后续改动面**：`ctx.llm` 的解析单位一旦变成「调用方送引用名」，`ModelSlot`（`index.ts:230`）这套按名取数的抽象就永久只能当**入口语法糖**、不能再长成带端点的配置载体；且 disabled 的就地失败语义会被所有非交互调用面继承（技能生成、整理、外部链各自要备「模型不可用」文案）。

### R5 「当前生效卡」与「测试当前模型」的归宿

**判定 1（`probeModel({})` 还有没有语义）**：有，但换了名。空请求体现在落 `model-connection-service.ts:154`
的「探测当前生效链」（F4）；R2 之后那条链叫**全局默认**（首条自动置位 → 统一配置 → none），不再叫「激活」。
所以卡片留一枚测试按钮是自洽的，它测的是「本会话没选时用哪条」，不是用户已取消的「当前激活」。
**判定 2（`ModelProbeRequest.id` 要不要收紧必填）**：**不收**。必填化会让「统一配置三元组」这条来源
（`effective.source === 'config'`，无 id 可送）失去探测面，而它是 R2 之后仍在的兜底腿。正当替代是收口径而非收类型：
渲染层对**用户连接**一律送 `{ id }`，只有 `source === 'config'` 才允许空体，并把这句写进契约同段（`:192` 段）。

**推荐的新卡片形状**（面板第一块，即第 3 条第二句要「完全重构」的那一行）：
- 标题从「当前生效」（`locales/zh-CN/desktop.json:640`）改成**全局默认**口径；徽标继续显示来源三层
  （`SettingsModelPanel.tsx:184-189` 的 `sourceLabel` 复用不动）。
- 说明文案必改：`desktop.json:645` 现文是完整一句「激活的连接优先于 config.yaml 与环境变量中的模型配置；
  未激活时回落到统一配置。」→ 改成「会话区选择只作用本会话；此处为未选择时的默认；开关关闭的模型任何地方都不可选」。
- 保留一枚「测试」（仍 `probeModel({})`，测的就是全局默认链）、去掉「激活」按钮（R2 第 1 条）；
  卡片不再充当池入口——计数与开关都在列表行上（第 2、4 条）。

**备选**：整块删掉当前生效卡，只留列表行内测试——被否：统一配置来源是**列表里没有的行**，删卡后
`source === 'config'` 这条状态在 UI 上无处解释，且非会话调用面的失败会显得无来由。

**被它锁死的后续改动面**：卡片语义绑「全局默认」后，将来引入「按工作区默认」必须新开作用域文案与徽标、不能复用这张卡；「测试当前模型」一旦定义为测全局默认，后续「批量测试整个可选池」必须是独立动作（绕不开逐行密钥），不能再靠空请求体表达。

### R6 会话区空池（全 disabled / 一条都没加）的行为

**现状（必须一起推翻）**：选择器的值直接是**生效模型名**（`WorkspaceComposer.tsx:1279`
`value={configuredModel || MODEL_UNSET_VALUE}`，展示名 `:1284`），选项只有一条真项 + 一条「模型设置…」（`:540-570`），
提交路径从不按模型门控（`:859` 的 `onSubmit` 无条件）。即：今天不存在「可选池」，只存在「当前生效的那条」。

**推荐**：池 = `connections.filter(enabled)`，**顺序与列表一致、条数与列表一致**——第 2、3 条的可验证形式是
「会话区可选项数 == 设置面板里 enabled 的行数」。四条口径：
- `MODEL_UNSET_VALUE` 收窄为「本会话没显式选」（→ 按 R3 回退全局默认），文案复用 `composer.model.unset` /
  `unsetShort`（`locales/zh-CN/workspace.json:203-204`）。
- 池为空（全 disabled 或一条没加）：选择器只出「未配置模型」+「模型设置…」两枚（`:205` 的 `unsetHint` 指路），
  **不新造第三种空态**。
- **发送不被阻断**：沿用「按运行就地失败」（F6 的禁静默替换；同类用户可见文案见 `workspace.json:377`）。
  本批不加提交闸门，避免把「未配置」从可见失败退化成静默禁用输入框。
- 选中项显示改成**行名 + 品牌图标**（口径照 `SettingsModelPanel.tsx:494-498` 的
  `matchModelBrand(connection.model, connection.baseUrl)` + `connection.name`），不再显示 `effective.model`。

**备选**：空池时禁用发送——被否：与「未配置」现有可见失败口径不一致，且断裂「先写提示词后配模型」的习惯；
空池时自动重新启用首条——被否：直接违反第 1 条的全局关闭语义。

**被它锁死的后续改动面**：「提交不门控」定为本批口径后，日后要做「模型不可用时禁用运行」必须连提示词整理、技能生成三条链一起改（各有各的失败文案），不能只改会话区；选择器值域从「模型名」改成「连接引用」后，所有按名字匹配品牌的逻辑都要改成按行取（`WorkspaceComposer.tsx:534-536` 这组派生随之重写）。

### R7 brief 既有面的影响判定（`maxConnections` / `persisted` / `kind`）

| 面 | 本轮是否受影响 | 依据与口径 |
| - | - | - |
| `maxConnections: 20` | **不受影响**，但计数对象要说清 | 上限统计的是「添加过的连接」（`MODEL_CONNECTION_LIMITS` `desktop-models.ts:23-29`，读侧钳制 `model-connection-store.ts:96`），disabled 行照样占位——否则关一个就得重加一个，违反「开关是关闭可选状态」而非「删除」。 |
| `persisted` | **不受影响，但覆盖面要写明** | 它只讲 `models.bin` 能否落盘（`desktop-models.ts:71`、`SettingsModelPanel.tsx:557-562` 的行内提示）。R3 选了 prefs 通道 ⇒ **会话选择不受 `persisted=false` 牵连**；反之开关状态在 `persisted=false` 时只本次运行有效。这条不对称必须写进契约，别让人以为两者同生共死。 |
| `kind` | **不受影响，但禁止与 `enabled` 混用** | `kind` 只驱动抽屉表单联动、不参与宿主取数（`desktop-models.ts:12-16`、CONTRACTS.md `:203` 原句含子句「`kind` 只驱动表单联动」）；`enabled` 是池成员资格。local 连接同样可被停用，两枚位正交。 |
| `activeId` / `models:activate` | 受 R2 影响：入口退役、承载保留 | 见 R2 第 1-3 条；契约 `:192`、`:196` 两行需改写（B-5）。 |
| 图标与 switch | 受用户第 4 条影响 | `UiSwitch.tsx` 现成（F14）；精灵无 `i-zap`/`i-plug`（F14），故「测试」推荐复用已在此面板用过的 `i-refresh`（`SettingsModelPanel.tsx:423`、`:601`）或 `i-play`，编辑 `i-pencil`、删除 `i-trash`。新增字形是设计决策，走 B-6。 |
| 并行文件冲突 | 有 | `WorkspaceView.tsx`（挂 composer 处）、`locales/*/workspace.json`、`docs/CONTRACTS.md`、`host/src/main/prompt-organize.ts` 都在并行会话面上 ⇒ B-2 / B-3 / B-4 / B-5。 |

## 3. 阻塞项与需 Leader 拍板

| 编号 | 事项 | 为什么在我这里定不了 | 推荐默认（若 Leader 只回「按推荐」） |
| - | - | - | - |
| B-1 | 扩 `packages/harness-llm` 的 `LlmRequest`（增可选 `connectionId`） | 跨包契约面，且 `contract-snapshot` 要重生成；本文禁跑 `--write` | 收可选引用位，不收端点/密钥；老调用方零改动 |
| B-2 | 运行载荷新增可选位 + 在 `WorkspaceView.tsx:3748-3750` 给 composer 传会话 id | 该文件与 `workspace.css` 正被并行会话编辑；且属协议字段新增 | 复用 `authTierSessionId` 的同一条挂载线，新 props 只加不改名 |
| B-3 | 提示词整理是否按会话选模型 | 要改并行文件 `host/src/main/prompt-organize.ts`（现按全局链取模型，`prompt-ipc.ts:8`） | 本批不做，整理继续走全局默认，失败文案已存在（`workspace.json:377`） |
| B-4 | 六语 `locales/*/workspace.json` 的 `composer.model.*` 改写/新增 | 并行会话独占该文件；改一处就动六份 | 只在 `desktop.json` 落新 key，会话区文案改动等并行棒合流后另批 |
| B-5 | `docs/CONTRACTS.md` §1076 段改写（`:192`、`:196`，并补 `enabled` 与「空体探测＝全局默认链」口径） | 该文件并行编辑中；契约改动要过 `contract-snapshot --check` | 只增句、不删既有行位（该段行锚被引用闸锁定） |
| B-6 | 「测试」行的字形：复用 `i-refresh` / `i-play` 还是新增 `i-zap` | 设计决策，且新增 symbol 要动 `index.html` 精灵表 | 复用 `i-refresh`（本面板已在用两处），不新增字形 |
| B-7 | 用户第 3 条第二句「模型列表中的第一行」的两读法 | 读法决定 R5 是「改卡片」还是「改列表首行默认选中」 | 按改卡片处理；**不**引入「首行自动选中」（会静默决定用户用哪条模型） |
| B-8 | 会话选择在 `persisted=false` 机型上的可见性 | 依赖 R3 选型后的产品口径：会话选择仍落 prefs、开关状态只本次有效 | 面板保留现有 `persistedOff` 行（`:557-562`），文案补一句「会话选择不受影响」 |

## 4. 给 impl 的可执行清单（按文件，每行一句）

分两档落：**M1 = R1+R2 的池与开关（不依赖 B-1/B-2，可独立验收）**；**M2 = R3+R4 的每会话选择（等 B-1/B-2 放行）**。
每行一句、不贴代码；`auth-tier-prefs.ts:221` 有言「上面 1–219 行的行位被文档引用闸锁定，插一行就漂一片锚」，故新 helper 一律追加文件尾。

| 层 | 文件 | 改动（一句话） |
| - | - | - |
| 协议 | `packages/harness-protocol/src/desktop-models.ts` | Input/Public 各增可选 `enabled`，`normalizeModelConnectionInput` 按 `kind` 的三分形制校验并新增中文消息，`ModelProbeRequest` 与 `activeId` 类型面不动。 |
| 存储 | `host/src/main/model-connection-store.ts` | `StoredModelConnection` 增可选位、读侧缺位视为 enabled、保存未送则留原值（`!== undefined` 判定），不抬 `STORE_VERSION`、不写迁移、不回填。 |
| 服务 | `host/src/main/model-connection-service.ts` | `state()` / `resolved()` / `adapter()` 接受可选连接引用并跳过 disabled；带引用名时解析失败即抛、不回退全局链；`probe()` 空体继续代表全局默认链。 |
| LLM 契约（B-1） | `packages/harness-llm/src/contracts.ts` | `LlmRequest` 增可选 `connectionId`，只承载引用名；`LlmService` 签名不变。 |
| 网关 | `host/src/main/harness-agent-host.ts` | `'user.active'` 槽位改按「本运行的选择」解析，`InvokeRuntimeOptions` 增同级引用位并在 `completeText` 透传，保留 D-06 与就地失败。 |
| IPC / 载荷（B-2） | `packages/harness-protocol/src/desktop-ipc.ts`、`index.ts`、`host/src/main/bindings/ipc/models-ipc.ts` | `models:*` 五通道一字不改（开关走 `models:save`）；只在运行入参加可选引用位，`agents:run` 现有形状只增不减。 |
| 渲染层服务 | `apps/desktop/src/renderer/src/services/models.ts` + 新增 `model-session-prefs.ts` | 前者暴露 enabled 池选择器与开关写入，后者照 `auth-tier-prefs.ts` 的命名空间形制存 `session.<id>`（载盘、prune、`owner` 过滤三样都照它接齐）。 |
| 设置面板 | `SettingsModelPanel.tsx` | 「激活」按钮（`:529-536`）与 active 徽标（`:487`）换成 `UiSwitch`，行内三枚文字按钮换 `i-refresh` / `i-pencil` / `i-trash`，生效卡改标题并改写 `desktop.json:645` 那句说明。 |
| 会话区 | `WorkspaceComposer.tsx` | 选项源改成 enabled 池（`:540-570` 重写）、`onModelSelect`（`:572-574`）接真写入、删掉 `:532` 那句已作废的注释、显示改行名 + 品牌图标。 |
| i18n | `locales/<六语>/desktop.json` | 只在本文件加开关与新文案 key 并保证六语键集对齐；`workspace.json` 的 `composer.model.*` 改动等 B-4 放行。 |
| 契约 / 需求 | `docs/CONTRACTS.md`、`docs/REQUIREMENTS.md` | §1076 段（`:192`、`:196`）改写激活措辞并补 enabled 与「空体探测＝全局默认链」口径（`:332-334` 不动）；`REQUIREMENTS.md:164` REQ-L-02 行同步。 |
| 回归锁 | `host` / `apps/desktop` 测试 | 四条断言：老 `models.bin` 无 enabled 位仍入池；开关写 `false` 不被 truthy 吞掉；会话区可选项数 == enabled 行数；送不存在的引用名就地失败且不换模型。 |
