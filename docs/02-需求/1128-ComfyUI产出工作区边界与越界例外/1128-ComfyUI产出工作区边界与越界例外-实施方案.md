# 1128 ComfyUI产出工作区边界与越界例外 — 实施方案

| 项 | 值 |
| --- | --- |
| 需求号 | 1128 |
| 状态 | **已落码已入库、第二轮独立验收＝部分验收（2026-12-18 编码批落码、随 `f78d8a2` 入库；测试面小批另经 `7499dae`）** — `I-01`…`I-09` 全部落盘（逐条实况与工单偏差见 §5 末段「落码实况」与 §7），十条裁定原样执行、无重开项；验收已两轮复算＝15 条 AC 通过 4／部分通过 9／未执行 2，剩余只是那几枚未执行臂的取证条件（在线出图 AC-01、真机两跳例外 AC-08、装机态 AC-15、文件级真符号链接臂（目录级 `junction` 已取真证据））。〔原句「已落码待收口……剩余是验收取证与装机态臂」属落码轮口径，2026-12-19 两轮复算后失效，保留供对照〕。本文件保留的工单口径（§1…§4、§5 的 I 步骤表与 §8 普查脚本）即落码批的实际执行面（Q-01…Q-10 已由用户 2026-12-18 全部裁定，终态见[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §5）。唯一的开工时点前置是排期性的：等 C 档收口棒完成收口提交后再动本批（该前置已由 `f78d8a2` 满足，此句是拍板轮排期口径而非现状），以免与在飞的 `host/src/main/audit-store.ts`、`docs/CONTRACTS.md`、`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts` 撞同文件（拍板轮现读这四件均为 `M`；本批要改的 `workspace-output.ts`／`media-protocol.ts`／`transport.ts`／`workspace-ipc.ts` 现读均为干净）。落码轮核对该前置：`host/src/main/audit-store.ts`、`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts` 三件本批一字未动，`docs/CONTRACTS.md` 只追加本批自己的条目 |
| 关联文档 | [需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) · [方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) · [方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md) · [前端对接文档](1128-ComfyUI产出工作区边界与越界例外-前端对接文档.md) |
| 决策依据 | 已裁定组合＝D-01 A／D-02 ①／D-03 ③／D-04 ②／D-05 ①／D-06 A／D-07 ①／D-08 ②（用户 2026-12-18 拍板）；目录与作用域终态另见需求清单 §5 的 Q-02／Q-04／Q-05／Q-06／Q-07／Q-08／Q-10 |

## 1. 目标与交付物

| 交付 | 关联需求 | 关联决策 | 边界（不做） |
| --- | --- | --- | --- |
| 统一的工作区包含性断言模块（含产出目录常量的唯一来源） | R-01、R-02、R-03、R-08 | D-02、D-03 | 不内核化、不改插件表与装配 |
| 产出链收口（落点 `outputs/images/<会话段>`＋段归一＋扩展名闭集＋写后复判） | R-01、R-02、R-04 | D-04；Q-02＋Q-05 已裁定 | 不迁移历史产出、不清理旧目录 |
| 稳定拒绝码与三语文案 | R-06 | D-08；Q-03=B 已裁定 | 不扩协议 DTO 字段、不动 `SaveWorkspaceOutputArgs` |
| 例外通道（宿主原生对话框＋逐次默认取消确认＋审计留痕，**仅写类**） | R-04、R-05 | D-05 ①、D-06 A；Q-07／Q-08／Q-10 已裁定 | 删除类一律不走例外；不做常驻白名单、不做可复位档位 |
| 机检与用例（作用域表须收录方案评估 §2.5 的显式豁免清单） | R-02、R-03、R-08 | D-03；Q-04 已裁定 | 不新增 npm 脚本除非接通 runner；断言只断不变量，不写死命中数 |
| 索引与红线登记 | R-01…R-08 | — | 不改他批文档正文 |

## 2. 领域与责任

| 层 | 落点 | 保证的不变量 |
| --- | --- | --- |
| 宿主 `host/src/main` | 新增 `workspace-containment.ts`（导出产出目录常量与包含性断言）；改 `workspace-output.ts` 的**两处 `'outputs'` 字面**（`directory` 的 `join` 与返回 `relPath` 的模板串） | 「产出目标解析后仍在工作区根内」由宿主唯一持有；渲染层不参与路径决定 |
| 宿主 `host/src/main/bindings` | `media-protocol.ts`（读取侧前缀改取同一常量并补 realpath）、`ipc/workspace-ipc.ts`（拒绝码透传）、`ipc/transport.ts`（structured 判定加一支） | 读写两侧共用同一产出目录常量与同一包含性判据；**三处字面同批改**，否则写出与读取分岔（AC-13） |
| 协议 `packages/harness-protocol` | 可选：例外通道通道名与 `IpcResult.error.code` 字面 | 只在契约棒同批扩；本批不动 |
| 能力层 `packages/*` | 无改动（D-07 ①） | 预设／技能根的「任意绝对路径」意图保持，登记为已分类作用域 |
| 桌面 `apps/desktop` | `WorkspaceView.tsx` 失败分派、`services/desktop.ts`、preload 桥（仅当例外通道落地） | 界面只消费协议字段，不拼路径 |
| 文档 | `docs/REQUIREMENTS.md` §4.4／§5／§6／§8、`docs/README.md` §4 | 红线与其保证者可索引 |

## 3. 用户与系统流程

```
出图完成（渲染层逐张）
  → saveWorkspaceOutput(workspaceId, sessionId, endpoint, image, name)
  → 宿主 saveComfyOutput：db.workspacePath 取根（根不存在 → 拒）
  → 归一：会话段／文件名片段经 workspaceSegment；扩展名过闭集
  → 解析：join(root, WORKSPACE_OUTPUTS_DIRNAME, 'images', 会话段, 名+扩展)   # 已裁定落点 outputs/images/<会话段>/
  → 断言①：resolve 后仍在根内（不在 → 抛 WorkspaceBoundaryError）
  → mkdir（recursive）→ 冲突递增 → 写盘
  → 断言②：目标存在时 realpath 复判仍在根内（不在 → 删除本轮新建件并抛错）
  → relPath 由同一常量派生（不另写 'outputs' 字面）→ 渲染层 workspaceFileUrl 指认 sf-media 协议
```

| 场景 | 状态变化 | 用户反馈 | 终态 |
| --- | --- | --- | --- |
| 正常 | 工作区内新增一件 | 卡片指向工作区文件 | 已落盘 |
| 越界注入（`filename`／`sessionId`／`name` 含穿越或绝对形制） | 无新增文件；已建的临时件被回收 | 拒绝文案（按 `error.code` 本地化） | 拒绝，卡片标「未保存到工作区」 |
| 引擎不可达／HTTP 非 2xx | 无新增文件 | 与拒绝区分的「引擎」文案 | 失败（现状不变） |
| 扩展名不在闭集（`.html`／`.bat`／无扩展） | 按 D-04 ② **回落 `.png`** 落盘（已定稿，本批不保留「拒绝」分支） | 明示回落 | 已落盘且标注回落 |
| 例外通道（确认框取消） | 无写盘、无审计新增 | 「已取消」 | 取消 |
| 例外通道（确认框确认） | 目标位置新增一件（**仅写类**） | 明示「已写到工作区外（自担风险）」＋一条审计（只含 `basename`＋路径哈希） | 已落盘且可追溯 |
| 删除／覆盖工作区外既有内容（含试图借例外通道提出） | 无变化 | 恒拒，复用同一拒绝码与拒绝文案（不新造第二套话术） | 拒绝——Q-07=A 定稿：例外只放开写类 |

## 4. 契约与数据

| 项 | 设计 | 说明 |
| --- | --- | --- |
| 产出目录常量（**已定稿的命名**） | `host/src/main/workspace-containment.ts` 导出：`WORKSPACE_OUTPUTS_DIRNAME`（值 `'outputs'`，读侧前缀锚）、`WORKSPACE_IMAGES_SUBDIR`（值 `'images'`）、`workspaceOutputRelDir(sessionSegment)` → `outputs/images/<会话段>` | 三个引用点必须同取它们，**不再各写字面**：`host/src/main/workspace-output.ts` 的 `directory`（现读 `join(root, 'outputs', sessionDir)`）、同文件返回值的 `relPath` 模板串（现读 `` `outputs/${sessionDir}/…` ``）、`host/src/main/bindings/media-protocol.ts` 的 `outputsRoot`（现读 `resolve(root, 'outputs')`）。落此一枚不变量判据＝方案验收 AC-13 |
| 相对落点 | **定稿** `outputs/images/<会话段>/<名>-<serial>.<ext>`（Q-02 取用户字面 `outputs/images` ＋ Q-05 保留会话分层） | 返回的 `relPath` 前缀随之变化；历史产出按存量 `relPath` 读取，不迁移、不改名；读侧前缀仍在 `<root>/outputs` 子树内，故 `media-protocol.ts` 的判定形状不变、只是取常量 |
| 错误类 | `class WorkspaceBoundaryError extends Error`，实例带 `code = 'workspace_escape'` 与 `reason`（`escape-before-write`／`escape-after-realpath`／`output-root-missing`／`extension-rejected`） | 形制对齐仓内既有宿主错误类（`WorkspaceRebuildHaltError`、`WorkbenchLicenseError`、`WorkspaceUnsealableError`） |
| 错误码 | 建议小写下划线族 `workspace_escape`（与 `permission_denied`／`forbidden` 同族；1093 的 SCREAMING 族是历史增补） | 本批的**需求**只是「存在一个稳定可分派的拒绝码」；字面与是否进 `HarnessErrorCode` 闭集由在飞契约棒定稿（`docs/CONTRACTS.md` 现读为 `M`），落码棒须同批跑 `node scripts/contract-snapshot.mjs --check`。前端按 FE-02 写等值分派，码字面变更只需改一处 |
| 信封传递 | `host/src/main/bindings/ipc/transport.ts` 的 structured 判定增一支 `\|\| error instanceof WorkspaceBoundaryError`（现读该判定只认 `HarnessToolError`／`AgentError`／`LlmError` 三类，其余统一落 `code: 'desktop_error'`） | **本批最容易漏的一步**：只新增错误类而不加判定支，渲染层永远拿不到拒绝码，而宿主单测照样全绿。方案验收 AC-14 专断此臂（注入必红） |
| 请求体 | `SaveWorkspaceOutputArgs` **不新增字段** | 保持「渲染层不回传路径」不变量（`WorkspaceEnvInfo` 注释已声明该意图） |
| 例外通道（**已定稿要做**，仅写类） | 新增宿主侧 handler：`showOpenDialog`／`showSaveDialog`（`properties: ['openFile']`）指认 → `showMessageBox` 警告确认（`type: 'warning'`、`defaultId`／`cancelId` 均指向取消、`noLink: true`）→ 写盘 → 审计，返回**成功／取消／失败三态**。通道名建议 `workspace:save-external`，桥方法建议 `workspaceSaveExternal` | 形状逐字照抄 `host/src/main/bindings/ipc/data-ipc.ts` 的 `dataImport`（选档→警告确认→默认取消→执行→三态返回）。**删除类一律不走本通道**（Q-07=A 定稿）；**不提供可复位档位**（Q-10=A），故不新增 `confirm:set-external-policy` 一类形制；协议增项由契约棒同批 |
| 审计 | 每次例外一条，必含：时间、工作区 id、判定为「用户自担风险」、目标位置指纹（`basename` ＋整路径哈希前缀）、结果（成功／写失败） | 条目键名由在飞审计棒定稿（`host/src/main/audit-store.ts` 与 `HarnessAuditEntry` 本批不动，现读均为他棒 `M` 面）；**绝对路径不入库已定稿＝Q-08=A** |
| 文案 | 宿主 `host/src/main/locale.ts` 新增 `workspace.outputOutsideDenied`／`workspace.externalConfirmTitle`／`workspace.externalConfirmBody`／`workspace.externalConfirmOk` 一类键（宿主侧经 `tNative(...)` 取用，同 `dataImport` 形制；三语目录 `HOST_LOCALES`＝zh-CN／en-US／ko-KR 各一份必须同批）；渲染层 `workspace.json` 新增拒绝与例外成功键 | 确认框正文与界面文案用**规范表述、不引用用户原话**（Q-03=B，原话含错字）；现盘只有失败合流文案 `workspace.toasts.outputSaveFailed`，不能复用为拒绝文案 |

## 5. 实施步骤

| 步骤 | 内容 | 层 | 完成判据（可观察） |
| --- | --- | --- | --- |
| I-01 | 新建 `host/src/main/workspace-containment.ts`：导出 `WORKSPACE_OUTPUTS_DIRNAME`（`'outputs'`）、`WORKSPACE_IMAGES_SUBDIR`（`'images'`）、`workspaceOutputRelDir(sessionSegment)`、`workspaceSegment`、`resolveWorkspaceWritePath`、`assertInsideWorkspace`（resolve＋`startsWith(root+sep)`＋存在时 realpath 复判）、`WorkspaceBoundaryError` | 宿主 | `host/tests/main/workspace-containment.test.ts` 覆盖：正常段、`..`、绝对路径、盘符、反斜杠、`~`、超长截断、符号链接（可建时）各臂；注入越界必红。**I-01／I-02／I-06 必须同批落，否则写出与读取分岔** |
| I-02 | `host/src/main/workspace-output.ts` 改接 helper：**两处 `'outputs'` 字面都换**（`directory` 的 `join` 与返回 `relPath` 的模板串）→ 统一取 `workspaceOutputRelDir(sessionSegment)`，定稿落点 `outputs/images/<会话段>/`；`safeSegment` 迁出到 helper；扩展名过 `MIME` 键闭集（D-04 ②，未命中回落 `.png` 并明示） | 宿主 | 出图后 `relPath` 前缀＝`outputs/images/<会话段>/`；越界输入不落盘；`mimeForPath` 与新闭集对同一集；扩展名回落可在返回值或文案上分辨（AC-04） |
| I-03 | 写后复判与失败回收：目标 realpath 出界时删本轮新建件并抛 `WorkspaceBoundaryError` | 宿主 | 用例断「拒绝时工作区外文件数不变」且「本轮临时件不残留」 |
| I-04 | 拒绝码穿过信封：定义并抛出带 `code` 的错误类；`transport.ts` structured 判定增一支 | 宿主 | IPC 返回值 `error.code === 'workspace_escape'`（非 `desktop_error`）；用例锁两种码的区分 |
| I-05 | 三语文案：宿主 `locale.ts` 三目录同步增键＋渲染层 `workspace.json` 三语增键；确认框正文用规范表述（Q-03=B） | 宿主＋桌面 | 三语键数对等；界面无未翻译键回显；`check:docs` 与包内 locale 断言绿 |
| I-06 | `host/src/main/bindings/media-protocol.ts` 的 `outputsRoot` 改取 `WORKSPACE_OUTPUTS_DIRNAME`（不再写字面），并补 realpath 复判（与写侧同判据） | 宿主 | 读侧用例：链接出界 → 404；把 `WORKSPACE_OUTPUTS_DIRNAME` 改成另一值时，读写两侧同批改名生效（AC-13 的常量同源臂） |
| I-07 | 渲染层失败分派：`WorkspaceView.tsx` 保存失败按 `error.code` 区分「边界拒绝」与「引擎故障／网络」，卡片来源标实际落盘态 | 桌面 | DOM 用例断拒绝分支文案键 ≠ 现 `outputSaveFailed`；不再出现「卡片显示远端 URL 且提示已保存」 |
| I-08 | 机检：`host/tests/main/workspace-write-scope.test.ts` 枚举生产面写/删原语调用点，按作用域表（A 产出／B 工作区内已断言／C 应用自身状态／D 用户显式指认／E 非运行期／R 只读）分类，断言**未分类命中为 0**；新增文件必须显式登记才通过。作用域表须逐条收录方案评估 §2.5 的**显式豁免清单**，且 C 组按「文件名＋根来源」登记（不按目录前缀，避免后来腿借前缀混入） | 宿主测试 | 判据只有不变量：「未分类＝0」＋「产品面除 helper 外 `'outputs'` 字面命中＝0」（后者即 AC-13 的字面臂）；**不得把普查行数写成断言常量**；漏登记新写盘腿即红 |
| I-09 | 例外通道（**已定稿要做**）：宿主原生文件对话框指认＋默认取消的**逐次**确认＋审计留痕（只 `basename`＋哈希）＋（若需）协议增项；`docs/CONTRACTS.md` 由契约棒同批；跑 `node scripts/contract-snapshot.mjs --check`。**不引入任何档位键** | 宿主＋协议＋文档 | 取消即零写零审计；确认后一条审计可数到；**删除类请求恒拒**（AC-08）；界面上不存在「允许越界写入」开关（Q-10=A） |

依赖顺序：I-01 → I-02/I-03 → I-04 → I-05/I-06/I-07 → I-08；I-09 独立。**全表无决策门控**（Q-01…Q-10 已全部裁定）；但 I-01／I-02／I-06 属**同批不可拆**——拆了就是「写到一个目录、从另一个目录读」。唯一的开工时点前置是用户裁定的排期：等 C 档收口棒完成收口提交后再动本批，以免与在飞的 `host/src/main/audit-store.ts`、`docs/CONTRACTS.md`、`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts` 撞同文件（拍板轮现读均为 `M`；本批四个改造面现读均为干净，落码棒开工前须重读一次这两组事实）；那两件定稿后，I-04 的错误码字面与 I-09 的审计条目键名可直接取用。

**落码实况（2026-12-18 编码批，逐条对盘）**：

- **I-01** 新增 `host/src/main/workspace-containment.ts`：三枚目录常量＋`workspaceSegment`／`workspaceOutputRelDir`／`workspaceOutputDir`／`isWorkspaceContained`／`isRelativePathContained`／`isWorkspaceRealContained`／`assertWorkspaceContained`／`assertWorkspaceRealContained`＋`WorkspaceBoundaryError`。符号名与判定形制同本表 I-01 行的两处偏差登记在 §7。
- **I-02／I-06 与 I-01 同批落**（拆开就是「写到一个目录、从另一个目录读」）：写侧落点与返回 `relPath` 同取 `workspaceOutputRelDir`，读侧 `media-protocol.ts` 的 `outputsRoot` 取 `WORKSPACE_OUTPUTS_DIRNAME`，并补 `realpathSync` 复判（F-2 的关闭臂）。同源实证＝AC-13 双臂：字面普查除该文件外为 0；把「常量值」与「读侧字面」脱钩注入后，读侧 3 例、写侧 3 例、机检 1 例同时红，逐字节还原后全绿。
- **I-03** 写后复判：`isWorkspaceRealContained` 判出界即回收本轮新建件再抛 `escape-after-realpath`（回收经 `recycleOwn`，必留一条只含 `basename`＋哈希的可见记录，见下一段返工批第二条定档）；用例断「拒绝时工作区外零新增、根内不留临时件」。
- **I-04** `transport.ts` 的 structured 判定增第四类 `WorkspaceBoundaryError`，码值逐字进 `IpcResult.error.code`；渲染层同批在 `core/errors.ts` 的 `DesktopErrorCode` 与 `runtime/adapters/electron/bridge.ts` 的 `KNOWN_CODES` 登记同一字面（少登记一枚，解包时就被压成 `bridge-failed`）。AC-14 的注入臂＝只加错误类不加判定支 ⇒ `ipc-transport.test.ts` 必红。
- **I-05** 宿主 `locale.ts` 三张目录各 7 键，渲染层三语 `workspace.json` 各 3 键；其中 `outputExternalSaved`／`outputExternalCanceled` 暂无消费方（见 §7 残余）。三语键对等由 `apps/desktop/tests/renderer/output-guard.test.ts` 的词条锁钉住（宿主兜底＝`zh-CN`）。
- **I-07** 新增 `apps/desktop/src/renderer/src/workspace/data/outputGuard.ts`（`WORKSPACE_ESCAPE_CODE`／`isWorkspaceBoundaryRejection`／`outputSaveOutcome`／`outputSaveToastKeys`）；`WorkspaceView.tsx` 的 `.catch(() => null)` 换成 `outputSaveOutcome(...)`，卡片 `src` 只在「已落盘」时指工作区文件，toast 由合流一条改为按码分派（拒绝在前、失败在后，同态去重）。
- **I-08** 新增 `host/tests/main/workspace-write-scope.test.ts`：作用域表逐条抄方案评估 §2.5 并按「文件名＋根来源」登记（含 §7 的三条现读更正），只断三枚不变量——未分类写／删腿＝0 且登记项不得空转、helper 之外独立 `'outputs'` 字面＝0、未登记的 `outputs/` 前缀字面＝0；普查行数不入断言。评审 P1-2 的加固（剥注释取证、C 组具名集合、三枚活探针）见下一段返工批末条。
- **I-09** 协议增 `IPC.workspaceSaveExternal`（线名 `workspace:save-external`）＋`DesktopBridge.workspaceSaveExternal`＋`WorkspaceExternalSaveResult`；handler 在 `bindings/ipc/workspace-ipc.ts`（`showSaveDialog` → 默认项为取消的 `showMessageBox` 警告 → 执行），写盘与留痕在 `workspace-output.ts` 的 `saveComfyOutputOutside`（**实际写盘点**已存在即恒拒、审计只 `basename`＋整路径哈希前缀）。例外通道**无界面入口**（§7 残余）。

**评审返工批（2026-12-19，逐条对盘；四项都是上一段读数的更正，判定档位不变）**：

- **P0-1＝恒拒判点从「对话框返回串」移到「实际写盘点」**：`saveComfyOutputOutside` 原先在算出补名后的落点之前只判 `existsSync(target)`，于是**无扩展名**的对话框返回值会补上闭集扩展名再落盘，正好绕过恒拒去覆工作区外既有文件（违反 Q-07=A）。现改为先算 `named`，再对 `target` 与 `named` **双判**——`target` 一并拒：它可能已是文件或同名目录，用户指认的位置被占用就既不覆也不写第二份，不给「换个形制就绕过」留缝；两形制共用同码同文案 `outside-overwrite-rejected`。三臂用例在 `host/tests/main/workspace-external-write.test.ts`：无扩展名且补名落点已存在 ⇒ 拒、既有件 md5 逐字节不变（基线在调用前取）、审计零增；无扩展名且落点不存在 ⇒ 正常写并补闭集名（对照臂，证明不是把通道整条关死）；带扩展名已存在 ⇒ 仍拒（回归臂）。
- **P1-1＝工作区内写失败不再留半成品**：`saveComfyOutput` 的 `writeFileSync` 原先裸调用，中途中止（`EIO`／`EACCES`）会把半截文件留在会话目录里，且后续 `uniqueWithin` 会把残件当已占用名递增。现包 `try/catch`，非 `EEXIST` 失败先回收本轮新建件（带可见记录）再原样抛。
- **回收腿的三条定档（用户 2026-12-19 裁定，逐条落码）**：`rmSync` 回收保留，但①**不静默**——回收必打一条 `[1128] recycle reason=… workspace=… name=<basename> pathHash=<整路径 sha256 前 12 位>`，绝对路径明文不落日志（同 Q-08=A 口径）；②**只删本轮自己新建的那一枚**——写侧改用 `flag: 'wx'`（内核 O_EXCL）并在写前取一次 `existsSync` 基线，撞 `EEXIST` 即证明该件非本批所建，回收分支整条不进，改抛 `outside-overwrite-rejected` 而非裸 errno；③**红线不变**——仍是「不删工作区外的他人文件」，`escape-after-realpath` 那一腿删的是本轮刚在（被换成链接的）落点上建出的自己那件，属自回收的例外、不是红线的例外。三臂用例＝「写失败不留半成品」「回收必留可见记录且记录内无根路径明文」「竞态下他人件字节与存在性不变、且无回收记录」。
- **P1-2＝作用域机检不能被注释买到豁免**：`host/tests/main/workspace-write-scope.test.ts` 的根来源 needle 改为只在**剥注释后的代码面**匹配（原按整文件文本，一句注释即判真）；C 组改为「文件＋具名根来源」清单逐条对齐，不信 `rootSource` 的自述文案、不按目录前缀放行；另加三枚活探针——注入清单外未登记的写盘文件必红、撤掉某条登记腿的写盘命中必红、根来源证据只写在注释里必判缺失。反向注入的实跑读数见编码批回报（仓外取证件，不入库，故本行不写其路径以免把闸门绿绑到本机文件）。

## 6. 发布与恢复

不涉及结构迁移与切流：不改 `SCHEMA_VERSION`、不加迁移脚本、不动 `sessions` 表字段；历史产出不搬迁。回滚＝还原 `host/src/main/workspace-output.ts`、`host/src/main/workspace-containment.ts`，**并同步还原 `host/src/main/bindings/media-protocol.ts` 的前缀取常量改动**（只回滚写侧会让读侧指向新目录、图打不开）；其余步骤是叠加式文案与用例。打包态按 Q-06=A 走同一规则：发布前需在装机态复算一次 AC-01／AC-02，且**先确证包件里真有 `app.asar`**——本轮实测 `dist/` 六枚包件（`1117-pack`／`1117-pack2`／`1117-pack3`／`1127-pack`／`1127-pack2`／`desktop`）的 `resources/` 都只有 `default_app.asar`，历史「打包成功」读数不成立（方案验收 F-7）；同批还须注意装机态预设根缺失（F-8）会让同一验证环境不可用。本批本机无可用安装包，AC-15 标未执行。

## 7. 偏差与交接边界

- **无阻塞项**：Q-01…Q-10 已由用户 2026-12-18 全部裁定，被作废的候选逐条登记在[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §5；落码棒不得重提「目录取字面错字」「删除走例外」「例外档位」这三条已作废路线。
- 与方案评估的偏差：无（D-01…D-08 全部按裁定档落地为 I 步骤；目录字面额外拆出 `WORKSPACE_IMAGES_SUBDIR` 以覆盖 Q-02＋Q-05 的组合形状）。
- 责任划分：错误码字面、`HarnessErrorCode` 是否扩集、审计条目键名，均由在飞的契约／审计棒定稿（本轮现读 `docs/CONTRACTS.md`、`host/src/main/audit-store.ts`、`packages/harness-core/src/services.ts`、`packages/harness-runtime/src/contracts.ts` 均为 `M`）；本批只在 §4 写形状与需求，未改那些文件。
- 已知残留（点名不修）：预设根是自由文本绝对路径入口（D-07 ③ 候选，本批不改行为）；`apps/phone` 按 Q-09=A 显式排除并登记；§2.2 的 C／D／E／R 级腿按方案评估 §2.5 的**显式豁免清单**过关——这是 Q-04 定稿后的要求，不再允许「读代码时自行判断豁免」，也不允许把豁免写成目录前缀匹配。

- **I-01 的符号名与判定形制偏差（不改行为）**：工单列 `resolveWorkspaceWritePath`／`assertInsideWorkspace`，实落 `workspaceOutputDir` ＋ `assertWorkspaceContained`／`assertWorkspaceRealContained`——写侧要「解析 → `mkdir` → 写 → 复判」四步分别取断言，合一签名会把 `mkdir` 前后的两次判定挤进同一枚函数。工单的判定形制含 `startsWith(root + sep)`，实落改成「两侧同过 `resolve` 再比 `relative` 的相对段」：字符串前缀在大小写盘符与尾分隔符上都会走偏，同根比较也不把「目标就是根本身」判出界。
- **`WorkspaceBoundaryError.reason` 闭集与 §4 表不同**：§4 列的 `extension-rejected` 未落（§3 场景表已按 D-04 ② 定稿「回落 `.png`、不保留拒绝分支」——§3 与 §4 自相矛盾，按定稿档取「无该分支」），改补 `outside-overwrite-rejected` 承载「实际写盘点已被占用」的恒拒（Q-07=A）——初落只覆盖例外通道，返工批把自动落盘腿的 `EEXIST` 竞态也归到同一码（不给渲染层裸 errno）。落码集合＝`output-root-missing | escape-before-write | escape-after-realpath | outside-overwrite-rejected`。
- **错误码定稿＝本批最小方案（已登记 `docs/CONTRACTS.md`）**：字面 `workspace_escape`（snake 族随宿主，不套桌面码表的 kebab 形制），只进 `DesktopErrorCode` 与 `KNOWN_CODES`；**不扩 `HarnessErrorCode` 闭集**——该枚举属内核面，而边界判定发生在宿主文件层、不经内核，扩集会动 `docs/contract-snapshot.json` 且零内核消费方。`node scripts/contract-snapshot.mjs --check` RC=0 即证 MCP 四工具面未受影响。
- **审计载体偏差**：§4 写「条目键名由在飞审计棒定稿」，但 `host/src/main/audit-store.ts` 与 `HarnessAuditEntry` 闭集本批不可动（现读均属他批面），故例外留痕另落 `userData/workspace-external-writes.jsonl`（`appendFileSync` 带 `mode 0o600`；键＝`time`／`workspaceId`／`riskAccepted`／`name`／`pathHash`／`outcome`，`outcome ∈ written | write-failed`）。该台账的读回与界面呈现未落码。
- **方案评估 §2.5 的三条根来源更正（按盘面实读，机检照实盘登记）**：`host/src/main/notifications.ts` 与 `host/src/main/tray.ts` 的根来源是宿主注入的 `prefsFile`（两文件内无 `userData` 字面）；`host/src/main/engine-config.ts` 无 `showOpenDialog`，绝对路径经 `requireAbsolute` 校验；`host/src/main/workspace-assets.ts` 的图库根由 `workspace-db.ts` 构造时注入（表内以跨文件 needle `new WorkspaceAssets(join(userDataDir, 'thumbnails')` 举证）。
- **两条 `outputs/articles` 字面登记为不同轴**：`packages/harness-tool/src/workspace/article-write.ts` 的 `ARTICLE_OUTPUT_DIR` 与 `packages/harness-agent/src/identity.ts` 的 `readScope` **不并入**图片链的常量单源（包面不得反向 import 宿主 helper），改由机检白名单 `NESTED_OUTPUTS_LEGITIMATE` 逐文件点名，新增即红。
- **`workspace-output.ts` 的例外写盘腿已入作用域表**（B 组，根来源＝destination 参数仅绝对路径放行）：§2.5 当时把它记为「未落码」，本批落码后按实盘登记；同件的产出链腿与之同文件同组，删腿不撤登记会红（机检第二臂断「登记项必有写盘命中」）。
- **返工批的偏差定性（评审 P0-1／两项 P1）**：三条都不是方案定档变了，而是落码实现与定档之间的缝——Q-07=A 从一开始就要求「覆盖类恒拒」，但恒拒判点落在了对话框返回串而非实际写盘点；「工作区外零删改」也从未允许把写失败的半成品留在工作区内。`rmSync` 自回收是 I-03 立项就写定的行为，本批按用户裁定补齐三条约束（回收必留可见记录＋`flag: 'wx'` 只删本轮自建件＋红线表述不变），**不撤销回收腿**，逐条落码见 §5「评审返工批」段。
- **残余（点名不修）：FE-03 的界面入口未落码**——通道、桥方法、服务函数 `saveWorkspaceOutputExternal()` 与两枚例外词条三语齐备，但界面上没有触发入口（零消费方）。接 UI 属另批，本批不为此造假入口，也不删那些位（协议面已入库、词条已三语，删除会让下批重写）。
- **本批造成的文档行锚副作用**（旧→新映射随取证件给出，本行不写行锚以免落进 `check-doc-refs` 的判定集）：`packages/harness-protocol/src/desktop-ipc.ts` 相对 HEAD 的净增行把 1127 方案验收里指该文件的一枚区间锚推走——这是 `npm run check:docs` 现读 RC=1 的唯一 offender，且与本批自身文档形式无关（1127 面本批禁改，转 Leader 处置）；`apps/desktop/src/renderer/src/components/WorkspaceView.tsx` 净增三行，`docs/design-preview/` 内 1076b 取证件的那枚行锚随之顺延（该目录不在门禁扫描面）；`docs/CONTRACTS.md` 里指向 `DEFAULT_EXTERNAL_CONFIRM_POLICY` 的那枚行锚已按本仓「路径＋符号名」纪律去掉行号。

## 8. 附录：可复算的普查命令

以下四条即 §2.1 的取数脚本，逐字可复算（Node 自扫，不用 `git grep`，规避未跟踪新文件漏检；needle 全部带边界判定，规避 `transform(`／`openSyncEngine` 之类粘连假命中）。

**这些数字是「本轮盘面的读数快照」，不是判据**：它们会随任何一批增删写盘点而变，落码批的机检（I-08）只断不变量——出界写/删未被归类＝0、边界外 `'outputs'` 字面＝0——不得把 317／109／23／651／91 写进断言。2026-12-18 收口轮从盘面实跑：脚本 1＝`filesScanned=317 writeDeleteCallLines=109 filesWithHits=23`；脚本 2＝`filesIncludingTests=651 naive rm(=91 bounded rm(=0 fs/promises importers=0`；脚本 3＝`workspace-output.ts startsWith=0 realpath=0`／`workspace-article.ts startsWith=2 realpath=0`／`media-protocol.ts startsWith=1 realpath=0`；脚本 4＝`outputsDirLiteralHits=3`（全在 1128 要改的三处）。两处本批自纠：脚本 2 首版在目录递归处漏传收集数组（`walk(a)` 应为 `walk(a,o)`），一遇子目录即 `TypeError`；脚本 1 首版只跳「行首 `import`」，把 7 行多行 `import` 的续行算成调用行，116 是虚高值。至于前轮记的「569 文件／55 naive 命中」，本轮查明**不是不可复算，而是两套口径拼写在一起**：569＝本脚本 2 同根限代码扩展名（含测试目录，naive 91），55＝脚本 1 的生产面（317 文件）naive 值（同面 bounded＝0）；四口径并列读数见方案评估 §2.1。另有一条同族探针缺陷：原语名按朴素子串匹配会让 `unlinkSync(temp)` 同时命中 `linkSync`，`workspace-long-task.ts` 曾被记成「linkSync 1」，边界锚定后全仓 `linkSync` 调用为 0（§2.2 该行已删）：

```bash
# 1) 生产面写/删原语调用点：文件数、命中行数、按文件与原语分布
node - <<'EOF'
const fs=require("fs"),path=require("path");
const SKIP=new Set(["node_modules","out","dist","coverage","build","release",".vite",".cache"]);
const TEST=new Set(["test","tests","__tests__"]);
const EXT=new Set(["ts","tsx","mjs","cjs","js"]);
function walk(d,o){for(const e of fs.readdirSync(d,{withFileTypes:true})){const a=path.join(d,e.name);
if(e.isDirectory()){if(!SKIP.has(e.name)&&!TEST.has(e.name))walk(a,o);}
else if(EXT.has(e.name.split(".").pop())&&!/\.test\.(ts|tsx|mjs)$/.test(e.name))o.push(a);}return o;}
let files=[];for(const r of ["host/src","packages","apps/desktop/src","scripts"])if(fs.existsSync(r))walk(r,files);
const SYNC=["writeFileSync","appendFileSync","copyFileSync","mkdirSync","mkdtempSync","rmSync","rmdirSync","unlinkSync","renameSync","linkSync","symlinkSync","truncateSync","createWriteStream"];
const RX=[/(?:^|[^.\w$])writeFile\s*\(/,/(?:^|[^.\w$])rm\s*\(/,/(?:^|[^.\w$])openSync\s*\(/];
let call=0;const per={};
for(const f of files){
  const L=fs.readFileSync(f,"utf8").split(/\r?\n/);
  let inImport=false;                                   // 关键：跳过多行 import 的续行（首版只跳行首 import，虚高 7 行）
  for(const l of L){
    if(inImport){if(/\bfrom\s+["'`]/.test(l))inImport=false;continue;}
    if(/^[ \t]*import\b/.test(l)){inImport=!/\bfrom\s+["'`]/.test(l);continue;}
    let hit=false;
    for(const p of SYNC)if(l.includes(p))hit=true;
    for(const re of RX)if(re.test(l))hit=true;
    if(hit){call++;const rel=path.relative(process.cwd(),f).split(path.sep).join("/");per[rel]=(per[rel]??0)+1;}
  }
}
console.log("filesScanned="+files.length+" writeDeleteCallLines="+call+" filesWithHits="+Object.keys(per).length);
Object.entries(per).sort((a,b)=>b[1]-a[1]).forEach(([k,v])=>console.log(v+" "+k));
EOF
```

```bash
# 2) 探针污染对照：朴素子串 vs 边界正则（期望 naive rm( > 0 且 bounded rm( == 0）
node - <<'EOF'
const fs=require("fs"),path=require("path");
const SKIP=new Set(["node_modules","out","dist","coverage","build"]);
function walk(d,o){for(const e of fs.readdirSync(d,{withFileTypes:true})){const a=path.join(d,e.name);
if(e.isDirectory()){if(!SKIP.has(e.name))walk(a,o);}else o.push(a);}return o;}
let files=[];for(const r of ["host","packages","apps/desktop","scripts","core"])if(fs.existsSync(r))walk(r,files);
let naive=0,bounded=0,prom=0;
for(const f of files){const t=fs.readFileSync(f,"utf8");
naive+=(t.match(/rm\(/g)||[]).length;
for(const l of t.split(/\r?\n/))if(/(?:^|[^.\w$])rm\s*\(/.test(l))bounded++;
if(t.includes("node:fs/promises"))prom++;}
console.log("filesIncludingTests="+files.length+" naive rm(="+naive+" bounded rm(="+bounded+" fs/promises importers="+prom);
EOF
```

```bash
# 3) 产出链断言现状（期望：workspace-output.ts 两条 grep 均 0 命中；对照 workspace-article.ts 的 safeTarget 命中 > 0）
node - <<'EOF'
const fs=require("fs");
for(const f of ["host/src/main/workspace-output.ts","host/src/main/workspace-article.ts","host/src/main/bindings/media-protocol.ts"]){
const t=fs.readFileSync(f,"utf8");
console.log(f+" startsWith="+((t.match(/startsWith/g)||[]).length)+" realpath="+((t.match(/realpathSync/g)||[]).length));}
EOF
```

```bash
# 4) 产出目录字面普查（落码后除 workspace-containment.ts 外应为 0 命中＝AC-13 的取数形制）
node - <<'EOF'
const fs=require("fs"),path=require("path");
const SKIP=new Set(["node_modules","out","dist","coverage","build","release",".vite",".cache","test","tests","__tests__"]);
const EXT=new Set(["ts","tsx"]);
function walk(d,o){for(const e of fs.readdirSync(d,{withFileTypes:true})){const a=path.join(d,e.name);
if(e.isDirectory()){if(!SKIP.has(e.name))walk(a,o);}
else if(EXT.has(e.name.split(".").pop())&&!/\.test\.(ts|tsx)$/.test(e.name))o.push(a);}return o;}
let files=[];walk("host/src/main",files);
const RE=/['"`]outputs(?=['"`]|\/)/;            // 单引号、双引号、模板串三形制都要吃进来
const IS_COMMENT=/^\s*(\/\/|\/\*|\*)/;          // 注释里的 outputs/articles 提及不是拼接点
let hits=0;
for(const f of files){const L=fs.readFileSync(f,"utf8").split(/\r?\n/);
L.forEach((l,i)=>{if(IS_COMMENT.test(l))return;
if(RE.test(l)){hits++;console.log(path.relative(process.cwd(),f).split(path.sep).join("/")+":"+(i+1)+"| "+l.trim().slice(0,90));}});}
console.log("hostMainProductionFiles="+files.length+" outputsDirLiteralHits="+hits);
EOF
```

脚本 4 本轮＝`hostMainProductionFiles=60 outputsDirLiteralHits=3`，三处逐字为 `host/src/main/workspace-output.ts` 的 `join(root, 'outputs', sessionDir)` 与 `` relPath: `outputs/${sessionDir}/…` ``、`host/src/main/bindings/media-protocol.ts` 的 `resolve(root, 'outputs')`——这就是 I-01／I-02／I-06 必须同批落、且判据要写成「边界外字面＝0」的直接原因（漏掉模板串那一处，会让写侧落新目录而返回值仍是旧前缀、读取侧 404）。
对照的仓内正例：文章链把目录收成包内常量 `packages/harness-tool/src/workspace/article-write.ts` 的 `ARTICLE_OUTPUT_DIR = 'outputs/articles'`，由 `host/src/main/workspace-article.ts` import 后在写侧与 `resolve(join(root, ARTICLE_OUTPUT_DIR))` 同用——即「读写同源常量」在本仓已有先例。本批不跟包内落点的理由：图片链的三个消费点全在 host，`packages/harness-tool` 无消费者，抬进包公开面只会扩面无必要；若落码棒确实需要包侧消费，改放包内亦可，但 AC-13 的普查边界要随之换成「该常量定义文件之外」。
另一条相关现状：长任务读白名单在生产面只有一处（`packages/harness-agent/src/identity.ts` 的 `readScope: ['outputs/articles']`），因此新目录 `outputs/images` 不在任何 Agent 可读集内——现状即如此、非本批引入，本批也不改它；要开放读图属另立需求。
