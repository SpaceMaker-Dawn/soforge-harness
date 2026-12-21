# SoForge Harness

SoForge Harness 是一套垂类 Super Agent 的 AI Harness 软件（参照 DeepSeek Harness（DSH）架构范式），
所有预设 Agent 都支持 Agent Long Task Spec。**在册客户端两枚：桌面端 `apps/desktop`（唯一已全面落地并可验证的形态）与移动端 `apps/phone`（2026-12-19 经用户授权在册，真机臂与单元层未执行）**：
桌面形态＝一个 Cordis 内核＋可插拔能力包＋宿主层＋瘦客户端；手机形态＝同一 Agent Long Task Spec 口径下的独立 Kotlin/Compose 实现（不复用 TS `core/`，见 `apps/phone/README.md`）；Web／CLI 不在本版本路线内
（`design/*` 旧移动端设计稿与旧桌面设计稿已归档，见 [docs/ARCHIVE-REGISTER.md](docs/ARCHIVE-REGISTER.md)；`apps/phone` 不属该批，判定收口见 `docs/VERSION-NEXT-BACKLOG.md` 的 `NX-08`）。

## 架构总览

```
┌─────────────────────── 形态层：在册客户端两枚（桌面＋移动） ───────────────────────┐
│  apps/desktop    Electron UI（renderer/preload/shared）+ 产品装配与打包            │
│  apps/phone     Android UI（Kotlin/Compose）＋工作区现场持久化（在册／验收未收口） │
│  soforge-design（npm）  展示组件库（So* 组件 + 多主题），只被形态层引用             │
├───────────────────────── 客户端核心（形态无关）────────────────────────────────────┤
│  core/   领域（domain）/ 端口（ports）/ 应用服务（application）/                    │
│          BFF 客户端（api/）/ 协议数据层（harnessRun、workspaceSync）/ 词表           │
│          纯 TS，零 DOM/Electron，零 @desktop 依赖                                   │
├───────────────────────── 宿主层（系统能力绑定）────────────────────────────────────┤
│  host/src/main/  内核装配（harness-kernel-host/plugins/bindings）+ 系统绑定 +       │
│                  bindings/ipc/* IPC 投影（transport-ipc 承载）                      │
├───────────────────────── 协议栈（一切能力的唯一来源）──────────────────────────────┤
│  packages/harness-agent     能力层·Agent：注册表、调度执行与 7 枚编译期预设         │
│  packages/harness-skill     能力层·Skill：3 枚内置图像技能 + 8 枚角色 Skill 包       │
│  packages/harness-tool      能力层·工具：可调用能力、工具目录与 id 词表             │
│  packages/harness-workflow  能力层·工作流：ComfyUI 工作流唯一编译入口               │
│  packages/harness-domain    工作区类型、会话投影（含 longTask）                     │
│  packages/harness-core      Cordis 内核：插件描述符/装配/重载/级联（24 实现/29 id） │
│  packages/harness-protocol  契约唯一定义源（线上契约 + 桌面 IPC DTO）               │
│  packages/harness-runtime   执行引擎、技能注册表与 MCP 传输                         │
│  packages/harness-llm       模型网关与 OpenAI 兼容适配器                            │
└────────────────────────────────────────────────────────────────────────────────────┘
```

## DSH 式分层契约（机械判据）

依赖单向：**形态层 → core → 协议栈；宿主 ↔ 形态层只经协议交互**（这条链的口径＝桌面形态；`apps/phone` 是独立 Kotlin/Compose 工程，不复用 TS `core/`，也不在这根闸门的扫描面内）。
以下判据由 `node scripts/check-package-boundaries.mjs` 复算，任何违规都会让门禁变红：

1. `packages/*` 零 electron 引用；包之间只经入口导入，无深路径；
2. `core/` 零 `@desktop/*`、零 `apps/*`、零 `host/*` 引用（自包含）；
3. `host/src` 零 core、零渲染层引用（宿主与客户端只经协议交互）；
4. `apps/desktop` 的 electron 代码只在产品装配与 `host/`；
5. 密钥不进协议消息、日志、审计与任务快照；本地密钥走 `config/config.local.yaml`（已忽略）。

运行时配置统一收口在 `config/`：`config.yaml` 为基线/生产层（入库，随安装包 resources 携带，永不含密钥），
`config.local.yaml` 为本地/开发覆盖层（已忽略，可含本机密钥），加载优先级为
内置默认 → config.yaml → config.local.yaml → 进程环境变量；模板见 `config/config.local.example.yaml`。

## 本期范围（2026-12-18 目标态）

| 面 | 现状 |
| --- | --- |
| 桌面端 | `apps/desktop`（Electron 45.4.1 + React 19 + electron-vite）；三语 zh-CN／en-US／ko-KR |
| Agent 预设 | 7 枚 dedicated 预设（`agent-artist`、`agent-novelist` 等）；全部声明 `longTask` 并走 `runAgentLoop` |
| Skill | 3 枚内置图像技能（`t2i`／`edit`／`archive`）＋ 8 枚角色 Skill（character／scene／monster／weapon／vehicle／ecommerce／food／furniture） |
| 长任务 | `ctx.runs` 调度、`ctx.checkpoints` 台账、逐单元 `conclusion` 与终态摘要、启动前预算提示、`read_workspace` 白名单、单元边界确认门 |
| 插件与目录包 | `ctx.plugins` 描述符目录（29 id／24 实现／5 空槽）；`ctx.packages` 统一技能＋预设目录包；`preset:*` 六条管理通道 |
| 不在本版本 | Web／CLI 形态、跨端同步通道与桌面侧现场镜像（手机侧现场已落码，桌面腿只登记）、B4a 策略空槽、B4b 第三方可执行插件、B5 遥测与真机全臂（含手机真机臂，见 [docs/VERSION-NEXT-BACKLOG.md](docs/VERSION-NEXT-BACKLOG.md)） |

## 工程命令

```bash
npm run typecheck            # 全 workspace 类型检查
npm test                     # 桌面套件（含 host/tests 与 core/tests）+ 各 workspace 测试
npm run build                # 各 workspace 构建（桌面含 electron-vite）
npm run smoke:desktop        # 桌面冒烟：装配/窗口/退出顺序 + 插件数断言
npm run check:docs           # 四段文档与边界门禁
npm run check:ai             # AGENT.md/SKILL.md 与预设长任务声明门禁
node scripts/check-package-boundaries.mjs   # 分层门禁（见上）
node scripts/contract-snapshot.mjs --check  # MCP 四工具契约快照比对
npm run dist                     # 发布包：按范式改名＋形制核验＋记账（collect 轨，不重打包）
npm run dist:client              # 只出 client 轨（apps/phone 的 debug APK）
npm run dist:desktop             # 只出 desktop 轨（NSIS 安装包）
```

要求 Node `>=24.16.0`（24.21.0 已验证）。开发调试：`npm run dev:desktop`
（Electron）与 `npm run dev:desktop:web`（浏览器设计态核对，端口 5199）。

手机形态（`apps/phone`）是独立 Gradle 工程：不在 npm workspaces 里，也不在
`check-package-boundaries.mjs` 的扫描面内，判定只有编译臂＋真机（该工程现读无测试源集）。
在 `apps/phone` 目录下执行：

```bash
./gradlew --offline :app:compileDebugKotlin --no-build-cache --rerun-tasks  # 严格编译臂（不带后两旗可能命中缓存＝跳过非编译）
./gradlew --offline :app:assembleDebug                                     # 出 debug APK
```

需要本机 `JAVA_HOME`（Android Studio 自带 JBR 可用）与 Android SDK（`ANDROID_HOME` 或
`apps/phone/local.properties` 的 `sdk.dir`，后者属机器本地文件、已忽略）。读数与未执行臂见
`apps/phone/README.md` §3 与 §13。

## 文档

- [docs/README.md](docs/README.md) — 现行文档索引（当前盘面逐枚清单）
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 现行架构（分层、插件、宿主、客户端核心、门禁）
- [docs/CONTRACTS.md](docs/CONTRACTS.md) — 契约事实源（MCP 四工具、错误分类、IPC 投影）
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — 需求台账
- [docs/DESIGN-LONG-TASK-SPEC.md](docs/DESIGN-LONG-TASK-SPEC.md) — Agent Long Task Spec 唯一规范
- [docs/DESIGN-PRESET-SPEC.md](docs/DESIGN-PRESET-SPEC.md) — Agent 预设规范
- [docs/ARCHIVE-REGISTER.md](docs/ARCHIVE-REGISTER.md) — 2026-12-18 旧稿归档登记（`apps/phone` 不在该批出仓结果里）
- [.agents/skills/release-packaging/SKILL.md](.agents/skills/release-packaging/SKILL.md) — 本仓发布包口径（在册档位、实测读数、未执行臂与偏离表）；descriptor 在 `config/packaging.yml`，命名骨架与闭合表固化在 `scripts/release-pack.cjs`
- [apps/phone/README.md](apps/phone/README.md) — 手机形态工程现状、构建臂与未执行臂登记
- [AGENTS.md](AGENTS.md) — AI 代理协作约定
