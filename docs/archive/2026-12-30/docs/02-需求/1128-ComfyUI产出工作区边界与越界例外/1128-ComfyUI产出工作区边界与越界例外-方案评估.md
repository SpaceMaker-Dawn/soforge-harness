# 1128 ComfyUI产出工作区边界与越界例外 — 方案评估

| 项 | 值 |
| --- | --- |
| 需求号 | 1128 |
| 状态 | **评估已定稿、裁定已清**（D-01…D-08 全部由用户 2026-12-18 拍板选定，终态与被作废候选见[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §5；本批**无阻塞落码的待决项**） |
| 关联文档 | [需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) · [实施方案](1128-ComfyUI产出工作区边界与越界例外-实施方案.md) · [方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md) · [前端对接文档](1128-ComfyUI产出工作区边界与越界例外-前端对接文档.md) |
| 采集 | 2026-12-18 单轮 Node 自扫（无 `git grep`、无 `--include`、无 bash 单引号正则），命令与覆盖面见 §2.1 与实施方案 §8；拍板轮把三条脚本逐字复算一遍，生产面读数 317／116／23 吻合，脚本 2 首版的递归缺陷已修（方案验收 F-6）并据此翻正本表的对照口径读数 |

## 1. 要解决的问题

关联 R-01／R-02／R-03／R-04／R-06／R-08（[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §4）。问题是三件：

1. 产出落盘的边界目前由**输入字符归一**保证（`safeSegment`），而不是由**解析后包含性判定**保证——两者在符号链接、扩展名透传、日后新增参数面时不等价。
2. 落点目录与用户要求的目录字面不一致，且落点被读取侧硬约束（§2.3）——改目录不是改一个字符串。
3. 例外通道目前不存在，但仓内已有两种「用户显式指认路径」的成熟先例（原生对话框 + 默认取消的警告确认框），可以直接复用其形状，而不必新造一个能接收绝对路径的 IPC 字段。

## 2. 现状与约束

### 2.1 可执行面普查口径

| 口径 | 取值 | 说明 |
| --- | --- | --- |
| 扫描根 | `host/src`、`packages`、`apps/desktop/src`、`scripts` | 只生产源面 |
| 排除 | `node_modules`／`out`／`dist`／`coverage`／`build`／`release`／`.vite`／`.cache` 目录，以及 `test`／`tests`／`__tests__` 目录与 `*.test.ts(x)`／`*.test.mjs` | 测试面另计（对照口径见下） |
| 文件扩展 | `.ts`／`.tsx`／`.mjs`／`.cjs`／`.js` | — |
| 扫描文件数 | **317** | 覆盖面自证：脚本打印该数 |
| 写/删原语**调用行**命中 | **109** 行，落在 **23** 个文件 | 「调用行」＝该行含目标原语，且既不是单行 `import` 语句、也不是多行 `import` 的续行。上一版记 116 是把 7 行续行也算了进来（见下表探针污染），本轮起以 109 为准 |
| 写/删原语 `import` 行命中 | 单行 `import` **20** 行（20 个文件）；另有**多行 `import` 的续行 7 行**（`host/src/main/workspace-long-task.ts` 4 行、`packages/harness-agent/src/preset-fs.ts` 3 行） | 两类都单独计数，不并入调用行 |
| 路径构造原语命中 | `resolve(` 50／`join(` 177，分布在 47 个文件 | 二者本身不构成越界，只用于定位「根来源」，不逐行分级 |
| 对照口径（含测试面） | 同一根集（`host`／`packages`／`apps/desktop`／`scripts`／`core`，排除 `node_modules`／`out`／`dist`／`coverage`／`build`）下四枚可复算口径：任意扩展名 **651** 文件（naive `rm(` 91）／限代码扩展名 **569**（naive 91）／限代码扩展名且跳测试目录 **367**（naive 58）／跳测试目录不限扩展名 448（naive 58）。`bounded rm(` 在四口径下均为 **0**，`node:fs/promises` 使用者四口径均为 **0** | 本格前轮记的「569 文件／55 naive 命中」并非不可复现，而是**两套口径拼在一格**：569 属于「同根限代码扩展名（含测试目录）」，55 属于「生产面 317 文件」的 naive 计数（同面 bounded＝0）。本轮按四口径并列给出，落码批引用时必须连口径一起写 (实施方案 §8) |

探针污染实测（写进判据的理由）：

| needle 写法 | 命中 | 真相 |
| --- | --- | --- |
| 朴素子串 `rm(` | 生产面（317 文件）55／含测试面（651 文件）91 | 边界正则 `(?:^\|[^.\w$])rm\s*\(` 在两口径下均命中 **0**——上述命中全是 `transform(`／`confirm(`／`format(` 之类粘连 |
| 朴素子串 `openSync` | 生产面 7／含测试面 8 | 边界正则的调用点仅 **2**（两口径同为 2），且逐字读都是 `descriptor = openSync(file, 'r')` 只读；其余是 `openSyncEngine()` 一类同名前缀 |
| `node:fs/promises` 导入 | 0 | 全仓（含测试）0 使用者 ⇒ **异步 fs API 不是隐藏写面**，同步原语清单即完整面 |
| 只跳「行首 `import`」、不跳多行 `import` 的续行 | 7 行假命中（`packages/harness-agent/src/preset-fs.ts` 与 `host/src/main/workspace-long-task.ts` 里逐行的裸名列，如 `mkdirSync,`／`renameSync,`） | 修后调用行 **116 → 109**，逐文件续行数分别 3／4。两文件分级不变（B／D），但调用行与原语构成两列按 4／6 读 |
| 原语名按朴素子串匹配（`linkSync` 未加边界） | `unlinkSync(temp)` 这类行同时命中 `unlinkSync` 与 `linkSync`，`workspace-long-task.ts` 曾被记成「linkSync 1」 | 边界锚定 `(?<![A-Za-z0-9_$.])linkSync\s*\(` 在该文件与 `preset-fs.ts` 内均 **0 命中** ⇒ 全仓无 `linkSync` 调用；行级去重使调用行总数不受影响（仍 109），受影响的是原语构成列——§2.2 该行已按实测删去 `linkSync` |

`rmdirSync`／`truncateSync`／`symlinkSync`／`createWriteStream`／`appendFile()` 在生产面均 0 命中，故不列入分级表。

### 2.2 写/删腿分级清单（23 个文件）

分级：A＝产出链且无包含性断言（本批靶面）；B＝工作区根内且已有包含性断言；C＝应用自身状态且根由宿主常量拼接（不接收外部路径段）；D＝接收渲染层／用户可指定的绝对路径并建目录（越界写面的既有意图）；E＝非运行期（脚本）；R＝只读命中。

| 文件 | 调用行 | 原语构成 | 根来源 | 级 |
| --- | --- | --- | --- | --- |
| `host/src/main/workspace-output.ts` | 2 | mkdirSync 1／writeFileSync 1 | `db.workspacePath` | **A** |
| `host/src/main/workspace-long-task.ts` | 4 | mkdirSync 1／writeFileSync 1／renameSync 1／unlinkSync 1（另有 4 行属多行 `import` 续行，不计调用行） | `db.workspacePath` | B |
| `host/src/main/workspace-article.ts` | 2 | mkdirSync 1／writeFileSync 1 | `db.workspacePath` | B |
| `host/src/main/workspace-db.ts` | 31 | rmSync 17／renameSync 6／mkdirSync 4／copyFileSync 3／mkdtempSync 1 | 构造入参 `userDataDir`、`workspaceDir`、`tmpdir` | C |
| `host/src/main/workspace-snapshot.ts` | 8 | rmSync 3／mkdirSync 2／writeFileSync 1／renameSync 2 | `userDataDir` | C |
| `host/src/main/workspace-assets.ts` | 8 | rmSync 3／writeFileSync 2／renameSync 2／mkdirSync 1 | `new WorkspaceAssets(join(userDataDir, 'thumbnails'))` | C |
| `host/src/main/auth-store.ts` | 6 | rmSync 3／mkdirSync 1／writeFileSync 1／renameSync 1 | `userDataDir` | C |
| `host/src/main/model-connection-store.ts` | 4 | mkdirSync 1／writeFileSync 2／renameSync 1 | `userDataDir` | C |
| `host/src/main/workbench-license.ts` | 4 | rmSync 2／mkdirSync 1／writeFileSync 1 | `userDataDir` | C |
| `host/src/main/mcp-transport-store.ts` | 3 | mkdirSync 1／writeFileSync 1／renameSync 1 | `userDataPath` | C |
| `host/src/main/audit-store.ts` | 2 | mkdirSync 1／appendFileSync 1 | `userDataPath` | C |
| `host/src/main/confirm-prefs.ts` | 1 | writeFileSync 1 | `app.getPath('userData')` | C |
| `host/src/main/index.ts` | 1 | writeFileSync 1 | `app.getPath('userData')`（窗口态件） | C |
| `host/src/main/notifications.ts` | 1 | writeFileSync 1 | 注入的 `prefsFile`（同一 userData 件） | C |
| `host/src/main/tray.ts` | 1 | writeFileSync 1 | `prefsFile` | C |
| `host/src/main/bindings/ipc/plugins-ipc.ts` | 1 | mkdirSync 1 | `pluginsRoot(app.getPath('userData'))` | C |
| `host/src/main/engine-config.ts` | 7 | mkdirSync 3／writeFileSync 3／renameSync 1 | `userDataDir` ＋ 对话框选定的引擎目录 | C／D |
| `packages/harness-agent/src/preset-fs.ts` | 6 | mkdirSync 3／renameSync 1／writeFileSync 1／openSync 1（另有 3 行属多行 `import` 续行） | `setRootPath`（渲染层自由文本输入的绝对路径） | **D** |
| `packages/harness-skill/src/skill-provider.ts` | 5 | mkdirSync 3／writeFileSync 1／renameSync 1 | `setRootPath`（对话框选定后回传） | **D** |
| `host/src/main/files.ts` | 2 | writeFileSync 2 | `showSaveDialog`／`showOpenDialog` 结果 | **D**（形状即例外通道） |
| `packages/harness-skill/src/skill-fs.ts` | 1 | openSync 1（`'r'` 旗标） | 根内扫描 | R |
| `scripts/smoke-desktop.mjs` | 7 | mkdtempSync 1／mkdirSync 3／writeFileSync 2／rmSync 1 | 临时档案目录 | E |
| `scripts/contract-snapshot.mjs` | 2 | mkdirSync 1／writeFileSync 1 | 仓内快照件 | E |

删除类（`rmSync`／`unlinkSync` 调用行共 **30** 行＝`rmSync` 29／`unlinkSync` 1；上表原语构成列里 `workspace-db.ts` 的 rmSync 17 占大头）逐腿归属：`workspace-db.ts` 存档轮转与临时探针回收、`workspace-snapshot.ts` 封装备份、`workspace-assets.ts` 缩略图删除、`auth-store.ts` 凭据件轮换、`workbench-license.ts` 许可件、`workspace-long-task.ts` 原子写临时件、`scripts/smoke-desktop.mjs` 脚本自清。**其中没有任何一腿删除工作区目录外的用户内容**。对照说明（B 档已作废，此处只留作当初取 A 的理由）：若按已作废的「宿主全写盘／删除纳管」字面判定，这七条腿会一起被判违规，而它们删的对象要么是应用自身状态、要么是工作区根内的临时件。按裁定，这些腿不再靠该推断隐含过关：`workspace-db.ts`／`workspace-snapshot.ts`／`workspace-assets.ts`／`auth-store.ts`／`workbench-license.ts`／`scripts/smoke-desktop.mjs` 六条逐条落进 §2.5 的显式豁免清单（C 组与被测脚本）并被 I-08 机检引用；`workspace-long-task.ts` 的 `unlinkSync` 删的是工作区根内的原子写临时件，属 §2.2 的 **B 级**（工作区内且已有包含性断言），**不需要豁免**。表内 23 行的调用行之和＝109，与 §2.1 同口径。

### 2.3 读取侧对目录的硬约束（容易被忽略的既有不变量）

`host/src/main/bindings/media-protocol.ts` 的 `workspace/view` 分支把可服务范围硬约束在 `<root>/outputs` 子树内：先 `resolve(root, 'outputs')` 得到 `outputsRoot`，再要求目标 `startsWith(outputsRoot + sep)`，否则 404。推论有两条：

- 产出目录**必须**留在 `<工作区根>/outputs/` 之下，否则图片能写出来但界面取不到（破图）。这直接否掉「把目录名取用户字面 `outpts/imags`」这一选项，除非同批改该分支。
- 该分支只做 `resolve` + `startsWith`，**无 `realpathSync` 复判**：`outputs/` 内的一枚符号链接可把读面指到工作区外。写侧收口时应与读侧共用同一 helper（D-03）。

### 2.4 既有约束

- 分层：写盘只发生在宿主主进程；`packages/*` 零 electron（`check-package-boundaries`）；渲染层经 `apps/desktop/src/preload/index.ts` 的固定桥面。
- 协议：`SaveWorkspaceOutputArgs` 只有 `workspaceId`／`sessionId`／`endpoint`／`image`／`name` 五字段，**没有路径字段**；`WorkspaceOutputSaved` 只有 `workspaceId`／`relPath`。错误信封是 `IpcResult.error = { code, message }`，非结构化错误统一落 `code: 'desktop_error'`（`host/src/main/bindings/ipc/transport.ts` 的 structured 判定只认 `HarnessToolError`／`AgentError`／`LlmError`）。
- 契约面：`docs/CONTRACTS.md` 的「错误分类」声明 `HarnessErrorCode` 为 27 类闭集且「新增错误码只增不改义」；本批不动该文件，错误码扩充由落码棒同批写契约并跑 `node scripts/contract-snapshot.mjs --check`。
- 在飞：审计条目与 `docs/CONTRACTS.md` 由另一棒持有；例外通道的审计字段名以该棒定稿为准。

### 2.5 显式豁免清单（Q-04 裁定的直接落地要求）

用户裁定作用域＝「产出链＋删除类全覆盖」，同时明确**应用自身状态不算违规**，但要求把豁免写成显式清单而非默认隐含。下表即落码批要照抄进机检作用域表（实施方案 I-08）的清单，按「文件＋根来源」登记，**不按目录前缀**登记（否则后来的越界腿可以借前缀名混进豁免）。

| 组 | 覆盖腿 | 豁免理由 | 机检作用域代号 |
| --- | --- | --- | --- |
| 应用自身状态 | `host/src/main/workspace-db.ts`、`workspace-snapshot.ts`、`workspace-assets.ts`、`auth-store.ts`、`model-connection-store.ts`、`workbench-license.ts`、`mcp-transport-store.ts`、`audit-store.ts`、`confirm-prefs.ts`、`index.ts`、`notifications.ts`、`tray.ts`、`bindings/ipc/plugins-ipc.ts`（13 腿） | 根来源一律是 `userDataDir`／`app.getPath('userData')`／宿主注入的 prefsFile（§2.2「根来源」列逐行可对），**不接收**渲染层或引擎响应里的路径段；工作区根本身也记录在 userData 下，这些写删都发生在「应用自身状态」容器内 | C |
| 引擎目录（用户选定的外部目录） | `host/src/main/engine-config.ts` | 根＝`userDataDir` ＋原生对话框选定的引擎目录；「选目录」动作本身即用户显式指认，形状与例外通道一致（D-05 ①） | C／D |
| 预设／技能包根 | `packages/harness-agent/src/preset-fs.ts`、`packages/harness-skill/src/skill-provider.ts` | 「把预设／技能包放在任意目录」是既有产品意图（`assertPresetRootSafe` 只拒 `process.cwd()`），本批按 D-07 ① 保留行为并登记；两腿根来源都是 `setRootPath` | D |
| 原生「另存为／打开」 | `host/src/main/files.ts` | 目标路径只来自 `showSaveDialog`／`showOpenDialog` 的结果，且不属于 ComfyUI 产出链；该形状正是例外通道的模板 | D |
| 非运行期脚本 | `scripts/smoke-desktop.mjs`、`scripts/contract-snapshot.mjs` | 测试／快照自清，不在产品运行期路径上 | E |
| 只读命中 | `packages/harness-skill/src/skill-fs.ts`（另 `preset-fs.ts` 内一枚） | 两处 `openSync` 逐字读都是 `openSync(file, 'r')`，无写删语义 | R |

〔2026-12-18 落码批按盘面复算本表：作用域表逐条照抄本清单后（C 组＝首行 13 枚＋下面「引擎目录」那一枚，共 14 枚；B 组 3 枚＝`workspace-output.ts`／`workspace-long-task.ts`／`workspace-article.ts`；D 组 3 枚；R 组 1 枚；E 组 2 枚），`host/tests/main/workspace-write-scope.test.ts` 与 §2.2 的文件数对号成立。**两条根来源措辞按实盘更正**（落码批的机检 needle 取实盘形制）：① 「引擎目录」腿的绝对路径**不来自** `host/src/main/engine-config.ts` 内的对话框——该文件 `dialog` 字面 0 命中，引擎目录由设置页指认后写进配置，同文件的 `requireAbsolute` 现读现拒（`isAbsolute` 不过即抛），`userDataDir` 那 16 处只管宿主自有件；② `host/src/main/workspace-assets.ts` 的图库根不在该文件内自取 `userData`，而是 `workspace-db.ts` 构造时注入（机检用跨文件 needle `new WorkspaceAssets(join(userDataDir, 'thumbnails')` 举证）。另按实盘补一句：C 组里的 `notifications.ts`／`tray.ts` 根来源＝宿主注入的 `prefsFile`（即首行「／宿主注入的 prefsFile」那一形制，两文件内无 `userData` 字面）——登记到「文件＋根来源」而非目录前缀，正是本清单要求机检能吃掉的原因。本批新落的例外写盘腿并入 `workspace-output.ts` 那一枚 B 组登记（同文件同组，不另立文件），其根来源＝宿主 `dialog.showSaveDialog` 返回值且只放行绝对路径。〕

清单纪律：新增腿必须先归类才绿，判据是「未分类命中＝0」这一不变量（不写死行数）；删除类**不因本清单获得例外通道**——Q-07=A 已定稿删除一律不走例外，本清单只说明「应用自身状态内的删除不属违规」，两者不是同一轴。

### 2.6 打包态的两条实测残留（改写 Q-06 的处置描述）

- `dist/` 下六枚包件目录（`1117-pack`／`1117-pack2`／`1117-pack3`／`1127-pack`／`1127-pack2`／`desktop`）逐枚读盘（整树扫 277 项，判据取 `path.basename` 精确等值而非子串匹配——`grep -c 'app\.asar$'` 会把 `default_app.asar` 算成命中）：`win-unpacked/resources` 与 `win-unpacked.tmp/resources` 的内容都只有 `default_app.asar`，`app.asar` 枚数**逐枚为 0**，全树 `.asar` 也只有 `default_app.asar` 一种形制。`.exe` 共 3 枚且全是未改名的 `electron.exe`（只在三枚 `1117-pack*` 里），`1127-pack`／`1127-pack2`／`desktop` 的 `win-unpacked` 连 exe 都没有；六枚都无 NSIS 安装包。而 `apps/desktop/electron-builder.yml` 与 `dist/desktop/builder-effective-config.yaml` 都声明 `asar: true` ⇒ 这些目录是「只有 Electron 运行时外壳、应用负载从未打进去」的半成品，**历史批次「打包成功」的读数属假绿**，本批与落码批一律不得沿用。每枚还残留同代的 `win-unpacked.tmp/`（顶层仅 `resources` 一项）。
- `apps/desktop/electron-builder.yml` 的 `extraResources` 只带 `config.yaml` 与 `skills`（另有 `asar: true`、win target `nsis`），而 `host/src/main/index.ts` 打包态把运行期两根分别取 `join(process.resourcesPath, 'skills')` 与 `join(process.resourcesPath, 'presets')` ⇒ **装机态预设项目根目录不存在**（属 1117／1127 面，非本批引入；登记为方案验收 F-8）。
- 仓外 `--dir` 出包可成功（84 文件／`app.asar` 41,543,721 B／`resources/skills` 11 枚）系 Leader 本轮报数；本棒在可达路径（仓内 `dist/` 与历史验收批遗留的两处仓外临时包件目录；后者是本机绝对路径，按跟踪面纪律不写入本档）未命中任何 `app.asar`，**该读数未复核**，故方案验收 AC-15 仍标未执行并附复算步骤。
- 对红线的含义：Q-06=A 的「同规则」目前**没有实测支撑**——装机态工作区根仍来自 `db.workspacePath`（落在 userData 内），规则文本不变，但任何「装机态已通过」的声称必须同时给出 `app.asar` 存在与 `resources/presets` 存在两项证明。

## 3. 候选方案

| 编号 | 决策 | 候选 | 比较要点 | 终态（用户裁定／评估选定） |
| --- | --- | --- | --- | --- |
| D-01 | 红线作用域 | A 产出链全覆盖＋删除类全禁越界；B 宿主进程全部写盘／删除 | B 会把 §2.2 里 14 枚 C 级腿（纯 C 13 ＋ `engine-config.ts` 的 C／D 兼级，均为应用自身状态）判违规，需再造豁免面，且与 `files.ts` 的「另存为」正面冲突 | **已裁定 A**；C 级腿按 §2.5 的**显式豁免清单**登记作用域与理由，不改行为（不作默认隐含） |
| D-02 | 断言落点 | ① 宿主新模块 `host/src/main/workspace-containment.ts`；② 扩 `packages/harness-tool/src/workspace/read.ts`；③ 内核 service | ② 该包只服务 `read_workspace` 工具且不得引 electron 侧根解析；③ 产出链是宿主直调、不经内核 ctx，强行内核化要动装配与插件表 | **已选 ①**，并把 `packages/harness-tool/src/workspace/read.ts` 的 `normalizeWorkspaceRelativePath` 作为相对段归一来源复用（跨层只走纯函数） |
| D-03 | 判据强度 | ① 归一即可；② `resolve` + `startsWith(root + sep)`；③ ②＋对已存在目标的 `realpathSync` 双判 | ① 是现状，符号链接与扩展名面不设防；② 挡不住 `outputs/` 内预先放好的链接；③ 与 `workspace-read.ts` 已有的双判同形，成本是多一次系统调用 | **已选 ③**（写侧对目标父目录判，读侧对目标判） |
| D-04 | 扩展名面 | ① 保持 `extname(filename)` 透传；② 取 `MIME` 表键闭集，未命中回落 `.png` | ① 允许任意后缀写出（`.html`／`.bat`）；② 与本文件的 `mimeForPath` 天然同集，回落可观察 | **已选 ②**，回落在返回值或文案明示 |
| D-05 | 例外通道形状 | ① 宿主侧原生对话框（用户指认文件／目录）＋默认取消的警告确认框；② 渲染层新增绝对路径字段 + 一次性确认；③ 常驻白名单配置 | ② 与「渲染层不回传路径」不变量冲突，且把判据建立在不可信输入上；③ 等于取消红线；① 已在 `host/src/main/bindings/ipc/data-ipc.ts` 的 `dataImport`（选档→警告确认→默认取消→三态返回）与 `host/src/main/files.ts` 的保存链里成型 | **已定稿 ①**（候选 ②③ 作废；且按 Q-10=A 不引入任何档位，故 ③ 不是「延后」而是「不做」） |
| D-06 | 删除类可否走例外 | A 一律不可；B 可＋二次确认；C 可＋只记审计 | 用户原话把例外限定在「输出」与「指出绝对路径的文件」；删除不可逆，且现盘没有任何需要越界删除的必需行为（§2.2 删除类逐腿归属） | **已裁定 A（定稿）**：删除一律不走例外通道；**候选 B／C 作废**，落码与后续批不得重提 |
| D-07 | 预设／技能根（D 级腿）处置 | ① 本批只登记作用域分类；② 一并收进 helper 并限制到工作区内；③ 把预设根的文本输入改成与技能根同形的原生目录选择器 | ② 会破坏「把预设包放在任意目录」的既有意图（`assertPresetRootSafe` 只拒 `process.cwd()`）；③ 是 UX 收敛、不改变可达边界，但涉及设置页与三语词条 | **已选 ①**，③ 作为后续批候选登记（现状不对称：技能根走原生对话框，预设根走自由文本）；本批不改行为 |
| D-08 | 拒绝如何穿过 IPC 信封 | ① 只靠 message 前缀匹配；② 新增宿主错误类并在 `transport.ts` 的 structured 判定里加一支；③ 复用 `HarnessToolError` 并扩 `HarnessErrorCode` | ① 渲染层要匹配中文串，三语一改即碎；③ 触碰协议闭集与契约快照，且产出链不是工具调用，语义不贴；② 改动局限在宿主两处、错误码稳定 | **已选 ②**；错误码字面与是否入 `HarnessErrorCode` 闭集仍由在飞契约棒定稿（该件现读 `M`，属实现依赖而非待拍板） |

## 4. 裁定组合与代价

用户 2026-12-18 拍板组合＝D-01 A ＋ D-02 ① ＋ D-03 ③ ＋ D-04 ② ＋ D-05 ① ＋ D-06 A ＋ D-07 ① ＋ D-08 ②，与本文推荐档逐条一致；目录与作用域面的终态另见[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §5。

放弃项与代价：

- 放弃「全宿主写盘纳管」（D-01 B，候选已作废）：换来 §2.5 C 组的 13 枚应用自身状态腿（另加 `host/src/main/engine-config.ts` 这枚 C／D 混合腿）不必改造；代价是红线不再是「宿主进程级」，因此作用域与豁免已在 `docs/REQUIREMENTS.md` §5 与本文 §2.5 写明，避免被读成全量保证。
- 放弃内核化（D-02 ③）：helper 不能自动约束未来包内写盘；代价由 R-08 的机检面（作用域未分类命中为 0）兜住。
- 放弃常驻白名单（D-05 ③）**并明确为「不做」**（Q-10=A 已定，不提供可复位档位）：每次例外都要一次确认，批量外部写会退化为多次点框——这是有意的摩擦；仓内既有的 `confirm:set-external-policy` 形制不被扩用到本通道。
- 放弃「删除走例外」（D-06 B／C，两候选已作废）：换来删除面零歧义；代价是将来若真出现「必须清理工作区外旧产物」的需求，得另立需求号重开这条裁定，而不是在本批加开关。
- 推迟 D-07 ③：预设根仍是自由文本绝对路径入口，本批接受该残留并点名（§2.5 的 D 组）。

## 5. 风险与缓解

| 触发条件 | 影响 | 检测方式 | 缓解／恢复 |
| --- | --- | --- | --- |
| 改目录字面（已定稿 `outputs/images/<会话段>`）时漏改 `host/src/main/bindings/media-protocol.ts` 的 `outputs` 前缀，或只改 `host/src/main/workspace-output.ts` 两处字面之一 | 图片写出但渲染 404、界面回退远端 URL，看起来「图会过期」；只改一处字面则是「写到一个目录、从另一个目录读」 | 真机出图后看卡片来源标记；机检断「产品面除 helper 外不再出现 `'outputs'` 字面」＋一条「常量与读取前缀同源」用例（方案验收 AC-13） | helper 导出单一产出目录常量，`workspace-output.ts` 的两处字面（`directory` 与返回 `relPath` 的模板串）与读侧一处都取它——I-01／I-02／I-06 必须同批 |
| 只加 `startsWith` 不加 `realpath` | `outputs/` 内符号链接可穿越 | 夹具里预置链接后注入 | D-03 ③：父目录与目标各做一次 `realpathSync`（不存在时只判 resolve） |
| Windows 盘符大小写／短名（8.3）差异 | 前缀比较假阴或假阳 | 用例覆盖大小写盘符 | 比较前对两侧同做 `resolve`；断言写作「目标段的 `path.relative` 不含 `..`」更稳（helper 内定一种并写用例） |
| 拒绝码被渲染层 `.catch(() => null)` 吞掉 | 用户以为已保存 | DOM 用例断拒绝分支的文案键 | FE-02：按 `error.code` 分派，拒绝与网络失败不同文案 |
| 例外通道被当成通用「保存到别处」入口 | 红线名存实亡 | 机检：新增能接收绝对路径的 IPC 字段数为 0（结构性判据） | D-05 ①＋D-06 A；确认框默认项＝取消，参照 `dataImport` |
| 例外审计记录绝对路径 | 泄露用户目录结构（审计件在工作区外、可被导出） | 审计件抽样 | Q-08=A 已裁定：只记 `basename` ＋整路径哈希前缀；`app:startup-notice` 已有「不回传绝对路径」先例（关闭判据＝方案验收 AC-09 的「审计件内扫不到该绝对路径明文」） |
| 与在飞批次撞面（`transport.ts`、协议错误码、审计件、`docs/CONTRACTS.md`） | 同文件并发写冲突 | 开工前 `git status --porcelain` 现读＋逐件 md5 | 落码棒按路径认领；契约增量同批跑 `contract-snapshot --check` |
| 打包态路径差异（`--sf-config`、只读 `resources`） | 安装态出现开发态测不出的越界或写失败 | AC-15：装机态一轮出图＋一次越界注入，且先证明包件里真有 `app.asar` | Q-06=A 同规则；开发态读数不得顶替 |
| **装机态验证自身的假绿**：`dist/` 六枚包件均无 `app.asar`，`extraResources` 又不带 `presets`（§2.6） | 拿这些目录当「打包态已验证」＝AC-15 恒绿却什么都没测；装机态预设根缺失还会把出图链之外的面一起带偏 | 逐枚读盘核 `app.asar` 枚数与 `resources/presets` 是否存在（方案验收 F-7／F-8） | 落码批须先产出一个含 `app.asar` 的包件（输出到仓外 `--dir`）再谈装机态臂；本批标未执行 |

## 6. 裁定后的残留（无阻塞项）

- **拍板项已清零**：Q-01…Q-10 全部由用户 2026-12-18 裁定，终态与被作废候选逐行见[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §5；本批落码路径上不再挂「待拍板」或「待授权」。
- 仍存在的**实现依赖**（是依赖，不是决策缺口）：① 例外通道的审计条目键名由在飞审计棒定稿（本轮 `git status --porcelain` 现读 `host/src/main/audit-store.ts`、`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts` 均为 `M`）；② 错误码字面与是否进 `HarnessErrorCode` 闭集由在飞契约棒定稿，`docs/CONTRACTS.md` 同批并跑 `contract-snapshot --check`。本批只登记需求与形状，不替它裁定。
- **排期前置（用户已定）**：等 C 档收口棒回来并完成收口提交后再派落码棒——目的是让上面两项实现依赖先定稿，避免 `transport.ts`、审计件与契约文档的同文件撞车。该前置不改本批任何判据，只影响开工时点。
- 本评估不声称任何代码、测试、真机或装机态验证已通过（本批只交付文档面）；装机态的历史「打包成功」读数已按 §2.6 判为假绿，不得沿用。
