# 1128 ComfyUI产出工作区边界与越界例外 — 前端对接文档

| 项 | 值 |
| --- | --- |
| 需求号 | 1128 |
| 状态 | **已落码已入库、第二轮独立验收＝部分验收（本文件即对接契约）** — 新增 `workspace:save-external` 通道与桥方法，`workspace:save-output` 的 DTO 只增可选位 `extensionFallback`，既有出参形状不变；Q-01…Q-10 已由用户 2026-12-18 全部裁定（终态见[需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) §5），FE-02 的拒绝分派已落码（`apps/desktop/src/renderer/src/workspace/data/outputGuard.ts` 三态＋按码分派），FE-03 的**通道**已落码但**界面入口未落码**——服务函数 `saveWorkspaceOutputExternal()` 与词条 `outputExternalSaved`／`outputExternalCanceled` 三语齐备、暂无消费方，接 UI 属另批（落码偏差统一登记在实施方案 §7）；对接方注意——本契约相关的真机臂在两轮复算后仍记未执行（在线出图 AC-01、真机两跳例外 AC-08、装机态 AC-15＝现盘无含 `app.asar` 的包件），文件级真符号链接臂待环内授权（目录级 `junction` 已取真证据），判定面见[方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md)。〔1131 批 `R-06` 的 `Q-03` 定档已把这枚可选位整面删除（写侧字段与类型声明位同批摘除）并随 `3b058bc` 入库，故本行的「只增可选位」现在时自该 commit 起失效；复算＝`git grep -n extensionFallback` 的代码面只剩退场锁用例名〕〔原句「已落码待收口」属 2026-12-18 落码轮口径，其现在时于 2026-12-19 两轮独立复算后失效，保留供对照〕 |
| 关联文档 | [需求清单](1128-ComfyUI产出工作区边界与越界例外-需求清单.md) · [方案评估](1128-ComfyUI产出工作区边界与越界例外-方案评估.md) · [实施方案](1128-ComfyUI产出工作区边界与越界例外-实施方案.md) · [方案验收](1128-ComfyUI产出工作区边界与越界例外-方案验收.md) |
| 适用消费者 | `apps/desktop` 渲染层（唯一注册客户端）；`apps/desktop/src/preload` 桥面；MCP 传输面不受影响（产出保存只走桌面 IPC） |

## 1. 适用消费者与范围

| 面 | 是否受影响 | 说明 |
| --- | --- | --- |
| 桌面渲染层出图链 | 是 | `WorkspaceView.tsx` 的保存调用与失败分派（FE-02） |
| 桌面媒体指认 | 是（间接） | `workspaceFileUrl` 拼 `sf-media://workspace/view?id=…&path=…`；产出目录字面变化必须与宿主 `WORKSPACE_OUTPUTS_DIRNAME` 同源（FE-04） |
| preload 桥 | 是（例外通道已定稿要做） | 新增一枚桥方法（建议 `workspaceSaveExternal`），形制照现有 `workspaceSaveOutput`；返回成功／取消／失败三态（FE-03） |
| 设置页 | 否 | 本批不引入「产出目录」可配置项，也**不出现**「允许越界写入」一类开关或档位（Q-10=A 定稿＝逐次确认、无可复位档位）；要改产出目录属另立需求号 |
| `apps/phone` | 否（显式排除） | Q-09=A：本批不碰该面并在此登记；移动端若将来复用产出链，需另立批并复述同一红线 |
| MCP 工具面 | 否 | 产出不属于 MCP 四工具面，无字段增删 |
| 不变项 | — | `SaveWorkspaceOutputArgs` 五字段（落码后仍未增任何位置字段）、既有 `IPC.workspaceSaveOutput` 通道名（线名 `workspace:save-output`）保持；`WorkspaceOutputSaved` 只在原有 `workspaceId`／`relPath` 上**增一枚可选位** `extensionFallback`（D-04 ② 的回落标记，未回落时字段缺席＝历史形状不变）〔1131 批 `R-06` 的 `Q-03` 定档已把这枚可选位整面删除（写侧字段与类型声明位同批摘除）并随 `3b058bc` 入库，故本行的「只增可选位」现在时自该 commit 起失效；复算＝`git grep -n extensionFallback` 的代码面只剩退场锁用例名〕 |

## 2. 用户流程与权限

| 状态 | 前置 | 可见行为 |
| --- | --- | --- |
| 未登录 | 访客态 | 不出图（登录门在前），本批不新增访客态可见面 |
| 已登录、无工作区根 | `db.workspacePath` 返回空 | 宿主抛「工作区不存在，无法保存产出」，渲染层按 FE-02 分派（不再静默） |
| 已登录、引擎不可达 | HTTP 非 2xx 或 fetch 失败 | 保持现有失败文案（与边界拒绝区分，见 FE-02） |
| 已登录、边界判定拒绝 | 注入或异常输入触发 `workspace_escape` | 专属拒绝文案（FE-02），卡片标注「未保存到工作区」 |
| 例外通道 | 用户主动指认工作区外位置 | 原生确认框（默认项＝取消）→ 成功文案明示「已写到工作区外（自担风险）」（FE-03） |

## 3. 契约表

| 编号 | 通道／入口 | 字段 | 语义与约束 |
| --- | --- | --- | --- |
| FE-01 | `workspace:save-output`（`IPC.workspaceSaveOutput`） | 请求 `workspaceId`／`sessionId`／`endpoint`／`image{filename,subfolder,type}`／`name`；成功 `{workspaceId, relPath}` | 请求体**不得**新增任何路径字段：路径一律由宿主按 `workspaceId` 解析（该不变量已在协议注释声明）。`relPath` 是相对工作区根的正斜杠路径，**前缀已定稿＝`outputs/images/<会话段>/`**（Q-02＋Q-05）；渲染层只透传、不拼装、不本地化，也不得据旧前缀写死解析逻辑（历史产出的 `outputs/<会话段>/…` 仍按记录里的相对路径原样读取） |
| FE-02 | 同一通道的失败信封 | `error = {code, message}` | 新增可依赖的稳定拒绝码（建议字面 `workspace_escape`，**最终以契约棒定稿为准**——本批不替 `HarnessErrorCode` 闭集作决定，只登记「需要一个可分派的码」这一需求）。落码前渲染层须同时兼容旧行为——宿主未结构化时仍是 `desktop_error`＋中文 message，故分派写作「`code === <拒绝码>` 走拒绝文案，否则走既有失败文案」，且码字面改动只需改这一处等值判定 |
| FE-03 | 例外通道（**已定稿要做**，仅写类） | 无请求路径字段；宿主自持原生对话框 | 桥方法建议 `workspaceSaveExternal`，通道名建议 `workspace:save-external`；返回成功／取消／失败三态，取消即零写零审计。渲染层**不接收**用户手输路径文本作为参数——绝对路径只能来自原生对话框结果（D-05 ①）。确认框**逐次弹**（Q-10=A），界面不提供「记住选择／允许越界」开关；删除或覆盖工作区外既有内容一律恒拒，不走本通道（Q-07=A） |
| FE-04 | 产出目录常量 | `WORKSPACE_OUTPUTS_DIRNAME`＋`WORKSPACE_IMAGES_SUBDIR`＋`workspaceOutputRelDir(会话段)`（宿主侧，建议落 `host/src/main/workspace-containment.ts`） | 现盘该目录名是**三处独立字面**：`host/src/main/workspace-output.ts` 里 `join` 拼目录用的 `'outputs'`、同文件返回值 `relPath` 模板串中以 `outputs/` 起头的那一枚、`host/src/main/bindings/media-protocol.ts` 里 `resolve(root, 'outputs')` 的那一枚——落码时三处必须同批改取常量（I-01／I-02／I-06 同批），判据＝AC-13。渲染层不得硬编码 `outputs`；若需在界面显示目录名，取宿主返回值（`relPath`）派生，或另立只读通道，禁止前端复刻路径规则 |

## 4. 交互反馈

| 场景 | 现盘行为 | 目标行为 | 判据 |
| --- | --- | --- | --- |
| 保存成功 | 卡片 src 切到工作区文件 URL | 不变，仅 `relPath` 前缀变化 | AC-01 |
| 保存失败（网络／引擎） | `.catch(() => null)` → 回退 `comfyViewUrl` ＋ toast `workspace.toasts.outputSaveFailed` | 保留回退，但文案限定为「引擎/网络」语义 | AC-07 |
| 边界拒绝 | 与上一行合流，用户不可分辨 | 专属文案键（按落点作用域拆句：toast 面归 `workspace`，设置面归 `desktop`），卡片来源标记与实际落盘一致；分派只按 `error.code` 等值判定（AC-14 证码真穿过信封） | AC-07、AC-14、F-4 |
| 例外确认取消 | 不存在 | 零写盘、零审计，toast 明示已取消 | AC-08 ② |
| 例外成功 | 不存在 | 明示「工作区外」＋一条审计（审计不含绝对路径明文） | AC-09 |
| 第二次同类例外写 | 不存在 | **仍然弹确认框**：无档位、无记忆（Q-10=A），界面无相关开关 | AC-08 ③ |
| 借例外通道提出删除／覆盖工作区外既有内容 | 不存在 | 恒拒，复用边界拒绝同一码与文案，不新造第二套话术（Q-07=A） | AC-08 ① |
| 重复点击／并发 | 逐张并发保存，冲突靠递增后缀 | 不变（递增面已在工作区内） | 非本批面 |

## 5. 端侧差异与验证

- **三语**：渲染层与宿主现在都只有三档（本轮现读 `apps/desktop/src/renderer/src/locales/` ＝ `en-US`／`ko-KR`／`zh-CN`，各含 `desktop.json` 与 `workspace.json`；`host/src/main/locale.ts` 的 `HOST_LOCALES` 同三值，1118 收敛、1127 起协议 `AppLocale` 同步收窄）。三份 `workspace.json` 与宿主三张目录必须同批增键；宿主件 `hostLocaleOf` 的兜底是 **`zh-CN`**（现读该函数：越界或历史档位一律归 `zh-CN`，注释亦写明「不让 `catalogs` 取到 undefined」），新增键不可只落一种语言。文案按 Q-03=B 用规范表述、不引用用户原话（原话含错字）。验收判据＝三语键对等＋界面不出现未解析键回显（I-05）。
- **可访问性**：拒绝与例外提示都走既有 toast 通道，不引入仅靠颜色区分的状态；确认框走原生对话框（焦点与键盘由系统承载）。
- **无桥／降级态**：渲染层在非 Electron（`dev:desktop:web`）下桥缺失时维持既有 `callBridge` 降级，不为边界逻辑新增前端旁路。
- **手工场景**：① 正常出图看卡片是否指向工作区文件，且 `relPath` 前缀＝`outputs/images/<会话段>/`；② 引擎返回异常文件名（可用桩件替代真机）看是否出现边界拒绝文案，并同轮读回 IPC 信封的 `error.code`（AC-14，别只看界面）；③ 工作区外预置同名文件确认其未被改动；④ 走一次例外写：确认框默认项＝取消，取消后零写零审计，确认后审计里扫不到该绝对路径明文；⑤ 连做两次例外写，第二次**仍弹框**；⑥ 借例外通道提出删除工作区外既有文件，应恒拒。①…⑥ 均属落码批验收面，本批未执行（见方案验收 §3 与 §5）。
- **端侧差异**：桌面是唯一写盘端；`apps/phone` 不调用该通道（并按 Q-09=A 显式排除在本批红线之外），MCP 客户端无产出保存面。
