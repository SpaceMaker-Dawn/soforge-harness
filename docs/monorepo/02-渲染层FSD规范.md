# 02 · 渲染层 FSD 规范（目标态）

> **状态：规范定稿；判据已落码（2026-12-30），目录迁移未执行。** `scripts/check-renderer-fsd.mjs` 已按本文规则落码，存量违规进基线（78 条）；目录仍为平铺结构，P2/P3 迁移见 [04-迁移路线与验收.md](04-迁移路线与验收.md)。
> 适用面：`apps/desktop/src/renderer/src/`。`apps/phone`（Kotlin）不适用；`core/`、`host/`、`packages/*` 的边界由既有 `scripts/check-package-boundaries.mjs` 管，不在本文范围。

## 1. 层级与秩

六层，秩从高到低；**合法导入边＝`rank(from) > rank(to)`，或同一 slice 内部**。同秩跨 slice 一律违规。

| 层 | 秩 | 职责 | 禁止 |
| --- | --- | --- | --- |
| `app/` | 6 | 入口、路由/页面组合、全局 Provider、全局样式与主题、运行时装配（`runtime/`） | 写业务规则；直接实现页面内容 |
| `pages/` | 5 | 路由级页面：组合 widgets/features，拥有页面布局 | 写可复用业务逻辑；被下层导入 |
| `widgets/` | 4 | 跨页面复用的复合 UI 块（壳宿主、布局壳、复合卡片） | 被 features/entities/shared 导入 |
| `features/` | 3 | 用户可感知的业务场景（发送消息、筛选、审批确认） | 被 entities/shared 导入 |
| `entities/` | 2 | 业务实体的 model 与最小 UI（会话、运行、账号、模型） | 被 shared 导入；含跨实体编排 |
| `shared/` | 1 | 纯 UI 基元、工具、hooks、协议访问薄封装、资源、i18n 资源 | 任何业务规则；导入任何上层 |

**同层规则**：不同 slice 之间不得互相导入（`features/workspace` 不得 import `features/settings`）。需要跨 slice 协作时，把共享部分下沉到 `entities/` 或 `shared/`，或由 `pages/`/`app/` 在上层组合。

## 2. 目录与 slice / segment

```
apps/desktop/src/renderer/src/
├── app/                      # 入口、装配、全局样式、i18n 初始化
│   ├── main.tsx
│   ├── App.tsx
│   ├── crash.ts
│   ├── layouts/              # 全局布局壳（AppLayout/SettingsLayout/WorkspaceLayout）
│   ├── runtime/              # 运行时装配（原 runtime/，保留 index.ts 公共入口）
│   ├── styles/               # 全局 reset / token / 主题（唯一允许的全局 css 位置）
│   └── i18n/                 # i18n 初始化 + locales 资源
├── pages/
│   ├── workspace/            # WorkspaceView + 专属子组件
│   ├── settings/             # SettingsScreen + settings/* 面板
│   ├── sign-in/
│   └── boot/
├── widgets/
│   ├── shell/                # ContributionHost/ShellHost/SlotHost/RenderRegion/DefaultShell
│   └── workspace/            # WorkspaceComposer/WorkspaceRail/Thread/AgentCard 等复合块
├── features/
│   ├── workspace/            # composerOwnership/promptDraft/passThrough/ruleOrganize...
│   ├── auth-tier/
│   └── plugins/
├── entities/
│   ├── session/
│   ├── run/
│   └── account/
└── shared/
    ├── ui/                   # 纯 UI 基元（Icon、ErrorBoundary 等；soforge-design 的上游薄封装）
    ├── api/                  # 协议访问薄封装（services/ 与未迁 core 的 workspace/data/）
    ├── lib/                  # 纯函数工具
    ├── hooks/
    ├── assets/
    └── i18n/                 # 词条资源（如从 app 下沉）
```

**slice 内部 segment**（与讨论原案一致，按需取用，不强制每个 slice 建全四段）：

| Segment | 职责 | 例 |
| --- | --- | --- |
| `ui/` | 组件与同名共置 `.module.css` | `OrderList.tsx` ↔ `OrderList.module.css` |
| `model/` | 状态、hooks、业务规则（纯函数优先） | `useOrderFilters.ts`、`order-list.model.ts` |
| `api/` | 数据请求（经 `@core` 薄封装） | `fetchOrders.ts` |
| `lib/` | 仅本 slice 使用的辅助函数 | `formatOrderStatus.ts` |

**页面必须是目录**，即使只有一个组件；专属子组件放该页面 `ui/` 下；第二个 slice 也需要时才提升到 `widgets/`/`features/`（提升阈值见 [01](01-方案评估与决策.md) D-07）。

## 3. 公共 API 与依赖允许面

### 3.1 公共 API

- 每个 slice 根放 `index.ts`，**只做 re-export，不写逻辑**。
- 外部（其它层或其它 slice）只能 `@/features/workspace` 这种到 slice 根为止的导入；**禁止深层路径**（`@/features/workspace/ui/PromptDraftCard` 违规）。
- 层根也可有 `index.ts`（现状 `runtime/index.ts`、`ui/index.ts`、`layouts/index.ts`、`i18n/index.ts` 即此形制）；`runtime/index.ts` 的「ui 只能从公共入口导入」约定升级为全层通用规则。
- 同 slice 内部文件之间可相对导入，跨 slice/跨层一律 `@/` 别名。

### 3.2 依赖允许面（外部白名单）

| 依赖 | 允许位置 | 说明 |
| --- | --- | --- |
| `@core`（`core/`） | 仅 `shared/api/**` 与 slice 的 `api/**` segment | **本仓红线**：数据/协议唯一来源是 `core/`，渲染层不直连 IPC、模型、引擎、数据库；迁移期存量 `@core` 导入进基线，新增按新规则 |
| `@desktop/shared`（`apps/desktop/src/shared`） | 任意层 | 主进程/preload/渲染层共用协议 re-export 与词表，位于 FSD 六层之外，视为外部依赖 |
| `soforge-design` | `shared/ui/**` 与 `app/**` | 外部 npm 设计系统，`shared/ui` 是其上游薄封装，不拷贝其组件进仓 |
| `react` / `react-dom` / 第三方库 | 任意层 | 无限制 |
| `@soforge/harness-*`（`packages/*`） | **禁止** | 渲染层只消费 `@core` 与协议投影，不直连能力包；既有判据不覆盖此条，R-FSD-06 补上 |
| `electron` / `host/*` | **禁止** | 形态层不碰宿主；既有判据已保底 |

### 3.3 合法导入矩阵

| 导入方 ↓ / 被导入 → | app | pages | widgets | features | entities | shared | 外部白名单 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| app | 同 slice | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| pages | ✗ | 同 slice | ✓ | ✓ | ✓ | ✓ | ✓ |
| widgets | ✗ | ✗ | 同 slice | ✓ | ✓ | ✓ | 仅 `@desktop/shared` |
| features | ✗ | ✗ | ✗ | 同 slice | ✓ | ✓ | 仅 `@desktop/shared` |
| entities | ✗ | ✗ | ✗ | ✗ | 同 slice | ✓ | 仅 `@desktop/shared` |
| shared | ✗ | ✗ | ✗ | ✗ | ✗ | 同 slice | `@desktop/shared`、`soforge-design`（仅 `shared/ui`） |

`✓`＝允许（且必须经目标 slice 的 `index.ts`）；`✗`＝违规（R-FSD-01）。

## 4. 命名、导出、样式、barrel

| 类别 | 规范 | 例 |
| --- | --- | --- |
| 层 / slice 目录 | kebab-case | `pages/workspace`、`features/auth-tier` |
| 组件文件 | PascalCase，与导出符号同名 | `WorkspaceComposer.tsx` → `export function WorkspaceComposer` |
| 样式文件 | 与组件同名 + `.module.css` | `WorkspaceComposer.module.css` |
| 普通 TS 模块 | kebab-case | `composer-ownership.ts`、`format-date.ts` |
| Hooks | camelCase，`use` 前缀 | `useOrderFilters.ts` |
| 公共 API 文件 | `index.ts`，仅 re-export | `features/workspace/index.ts` |

- **具名导出**，不使用匿名 `export default`（现状已合规）。
- **样式**：组件样式一律 `.module.css` 共置；全局 reset/token/主题只在 `app/styles/`；slice 内不得新增无 `.module` 后缀的 `.css` 文件（存量进基线，见 [01](01-方案评估与决策.md) D-04）。
- **barrel**：仅 slice 根与层根；页面内部不建 barrel。

## 5. 现状目录映射表（2026-12-30 现读）

> 映射是**迁移目标**，按 [04-迁移路线与验收.md](04-迁移路线与验收.md) 的 P2/P3 分批执行；每批落码前按现盘复核，不在本文钉死文件级清单。

| 现状路径 | 目标层 | 动作 / 备注 |
| --- | --- | --- |
| `main.tsx`、`App.tsx`、`crash.ts` | `app/` | 直接迁入 |
| `i18n/`、`locales/` | `app/i18n/`、`app/i18n/locales/` | 词条资源可下沉 `shared/i18n/`，由迁移批复核 |
| `styles/*.css`（7 个） | `app/styles/` | 全局样式，合法保留 |
| `runtime/`（account/adapters/services/store） | `app/runtime/` | 保留 `index.ts` 公共入口；「ui 只能从公共入口导入」升为通用规则 |
| `layouts/` | `app/layouts/` | 全局壳只被 `App.tsx` 组合 |
| `ui/`（8 个组件 + `PluginsPanel.css` + `index.ts`） | 拆：壳宿主 → `widgets/shell/`；`Icon`/`ErrorBoundary` → `shared/ui/`；`PluginsPanel` → `features/plugins/` | 拆分批执行，不整目录搬 |
| `components/WorkspaceView.tsx`、`WorkspaceComposer.tsx`、`WorkspaceRail.tsx` | `pages/workspace/` 与 `widgets/workspace/` | 页面骨架进 pages，可复用复合块进 widgets |
| `components/SettingsScreen.tsx`、`components/settings/*` | `pages/settings/`（面板进 `pages/settings/ui/` 或 `features/settings/`） | 设置面板 20 个文件，按功能场景拆 |
| `components/SignInScreen.tsx`、`BootScreen.tsx`、`SkeletonBoundary.tsx`、`LoginRequiredModal.tsx`、`MembershipNoticeModal.tsx`、`RenderFailureCard.tsx`、`WindowBar*.tsx`、`ModelBrandIcon.tsx` | `pages/sign-in/`、`pages/boot/`、`widgets/`、`shared/ui/` | 按职责逐个归位 |
| `components/workspace/*`（22 个） | `widgets/workspace/` 或 `features/workspace/ui/` | 复合卡片进 widgets；单一业务场景进 features |
| `workspace/*.ts`（纯逻辑：composerOwnership、promptDraft、passThrough、ruleOrganize、agentRouting、authTier…） | `features/workspace/model/` 或 `entities/*/model/` | 纯函数优先，按归属实体下沉 |
| `workspace/data/*`（comfyClient、config、media、outputGuard、sessionStore、skillWorkflow、workflows） | 方向：收敛到 `core/`；未迁前挂 `shared/api/` | 已有 `core/workspace/data/harnessRun.ts`、`workspaceSync.ts` 先例；逐项判定，不在迁移批硬迁 |
| `services/*`（agents、skills、models、engine、desktop…20 个） | `shared/api/` | 协议调用薄封装，保留文件名 kebab-case |
| `hooks/` | `shared/hooks/` | 直接迁入 |
| `assets/` | `shared/assets/` | 直接迁入 |
| `ui/index.ts`、`layouts/index.ts`、`runtime/index.ts`、`i18n/index.ts` | 随所属层迁为层根 `index.ts` | 只做 re-export |

## 6. 判定清单（新增/移动文件时）

1. **放哪**：只被当前 slice 用 → 当前 slice 的 `ui/`/`lib/`；同应用 2+ slice 用 → `widgets/`/`features/`/`shared/`；跨应用复用 → 另议（不默认进 `packages/`）。
2. **导入合法吗**：目标在当前层之下或同 slice？跨 slice/跨层走了 `index.ts`？数据访问是否只在 `shared/api` 或 `api/` 段？三项任一为「否」不得提交。
3. **新 slice 有公共 API 吗**：slice 根有 `index.ts` 且只 re-export？
4. **样式对吗**：`.module.css` 同名共置？没在 slice 里引入全局 `.css`？
5. **验证**：`npm run check:docs`（判据落码后含 FSD 段）＋ `npm run typecheck --workspace=@soforge/desktop`。
