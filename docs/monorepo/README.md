# Monorepo 与前端 React 工程实施规范（本仓优化结论）

> **来源**：2026-12-30 分享讨论《前端 React 工程实施规范（Turborepo + FSD）》（同源讨论集已落盘在 [../new-version/README.md](../new-version/README.md)）。
> **本目录定位**：该讨论原案是**通用仓库**的 pnpm + Turborepo + ESLint 方案；本目录是它**对照 SoForge Harness 现盘逐项裁定后的落地结论**（2026-12-30 落盘，同日落码可机检面）。
> **只集成工程规范，不绑定具体库**：lint 载体选 oxlint（不引入 ESLint 生态）；架构边界判据是零依赖 Node 脚本。规范本身不依赖任何 lint 库。
> **落码状态**：`scripts/check-renderer-fsd.mjs`（R-FSD-01…09）+ 基线 `scripts/renderer-fsd-baseline.json` + `.oxlintrc.json` + 根脚本 `lint`/`lint:renderer`/`check:fsd` 已落码；**目录迁移（P2/P3）未执行**，存量违规进基线（78 条，只缩不增），详见 [04-迁移路线与验收.md](04-迁移路线与验收.md) §3。
> 与代码、[../../AGENTS.md](../../AGENTS.md)、[../ARCHITECTURE.md](../ARCHITECTURE.md) 冲突时以后者为准；本目录不构成第二份仓规。

## 1. 一页结论

| 项 | 讨论原案 | 本仓裁定 | 状态 | 理由（要点） |
| --- | --- | --- | --- | --- |
| 包管理 / 任务调度 | pnpm workspaces + Turborepo | **维持 npm workspaces，不引入 Turborepo / pnpm** | 已有 | 9 个包 `exports` 直指 `src/index.ts`，无独立 build 产物可缓存；任务面只有 typecheck/test/build（[01](01-方案评估与决策.md) D-01） |
| lint 载体 | ESLint + `eslint-plugin-fsd-lint` | **oxlint 替代 ESLint**；架构边界用零依赖脚本，不绑任何 lint 库 | **已落码** | `.oxlintrc.json`（correctness=warn）+ `npm run lint`（全仓 55→87 warnings / 0 errors，不阻塞）；本仓无 ESLint 配置与依赖（[01](01-方案评估与决策.md) D-02） |
| 应用内架构 | FSD 六层 | **采纳，落到 `apps/desktop/src/renderer/src/`** | 规范定稿；目录迁移未执行 | 层级单向、slice 隔离、公共 API 三条保留；别名沿用 `@/*`（[02](02-渲染层FSD规范.md)） |
| 数据边界 | 未涉及 | **补一条本仓红线：`@core` 只经 `shared/api` 与 slice 的 `api/` 段进入** | 判据已落码 | 渲染层是形态层，数据/协议只来自 `core/`（[02](02-渲染层FSD规范.md) §3） |
| 共享 UI | `packages/ui` | **`soforge-design`（外部 npm 包）留在 FSD 之外，作为 `shared/ui` 上游** | — | 已发布 npm 包不在 workspace 内，不搬进仓（[02](02-渲染层FSD规范.md) §2） |
| 样式 | CSS Modules 共置 | **采纳，分阶段**：新代码 `.module.css`；存量随迁移批收敛 | 规范定稿 | 存量一次改完风险大于收益（[01](01-方案评估与决策.md) D-04） |
| 命名 / 导出 / barrel | 具名导出、PascalCase、slice 根 `index.ts` | **采纳；现状已基本符合**（`runtime/index.ts` 已有公共入口先例） | 规范定稿 | 无额外迁移动作（[01](01-方案评估与决策.md) D-05） |
| AI 指令文件 | 根 + 子目录 `AGENTS.md` | **不新建 `apps/desktop/AGENTS.md` 副本**；规范整理成 3 个 skill 落 `.agents/skills/` | **已落码** | 本仓仓规只放判断顺序与指针（[01](01-方案评估与决策.md) D-06） |
| npm workspace 缺失规范 | 由 Turborepo 承担 | **补齐**：任务编排、filter、包声明、缓存裁定、依赖治理 | **已落码** | 逐项对照见 [05-npm-workspace规范.md](05-npm-workspace规范.md) |
| 依赖版本 | 未涉及 | **全部升到最新**（TS 7 / Vite 8 / Vitest 5 / React 19.3 / Electron 45.8 / oxlint 1.100 / cordis rc.16 等） | **已落码并验证** | 审查表、适配改动、验证读数见 [06-依赖版本审查.md](06-依赖版本审查.md) |

## 2. 文档清单

| 文档 | 内容 |
| --- | --- |
| [01-方案评估与决策.md](01-方案评估与决策.md) | 对讨论原案逐项裁定（D-01…D-09）：采纳 / 裁剪 / 不采纳 + 触发条件 |
| [02-渲染层FSD规范.md](02-渲染层FSD规范.md) | 目标态规范：六层层级与秩、slice/segment、公共 API、依赖允许面、命名/样式/barrel、现状目录映射表 |
| [03-边界判据与门禁接入.md](03-边界判据与门禁接入.md) | 可机检规则 R-FSD-01…09、脚本实现说明、基线豁免机制、与 `check-package-boundaries.mjs` 的分工 |
| [04-迁移路线与验收.md](04-迁移路线与验收.md) | P0–P3 分阶段动作、每阶段验收判据与命令、未执行面实名 |
| [05-npm-workspace规范.md](05-npm-workspace规范.md) | 补齐 npm workspaces 缺失规范：任务编排、filter、包声明、缓存裁定、与 FSD 的关系 |
| [06-依赖版本审查.md](06-依赖版本审查.md) | 全仓依赖审查表（旧→新）、大版本适配改动、验证读数、残余风险与复算命令 |

## 3. 与现有文档的关系

- **不是第二份仓规**：[../../AGENTS.md](../../AGENTS.md) 仍是仓规唯一承载；本目录是「渲染层工程结构 + npm workspace + 依赖治理」专题的规范承载。
- **不替代既有判据**：跨层/跨包/宿主隔离/六层依赖矩阵仍由 `scripts/check-package-boundaries.mjs` 复算（`npm run check:docs` 第三段）；`scripts/check-renderer-fsd.mjs` 只管**渲染层内部**，扫描面不重叠。
- **与 `new-version/` 的分工**：`new-version/` 是「不绑定任何具体实现」的通用讨论集；本目录是「绑定本仓现盘」的结论，二者冲突时以本目录 + 代码为准。
- **skill 入口**：规范已整理成 `.agents/skills/` 下 3 个技能件（`frontend-monorepo-standards`、`renderer-fsd-standards`、`dependency-version-governance`），AI 代理按触发词加载；skill 只给判定顺序与命令，条文以本目录为准。

## 4. 复算命令（现读）

```bash
# 现盘规模（本目录写死的数字均为 2026-12-30 现读，漂移后按下面命令复算）
find apps/desktop/src/renderer/src -type f | wc -l                 # 147 源文件（不含 css）
find apps/desktop/src/renderer/src -name '*.tsx' | wc -l           # 69
find apps/desktop/src/renderer/src -name '*.css' | wc -l           # 8（7 个 styles/*.css + ui/PluginsPanel.css）
find apps/desktop/src/renderer/src -name 'index.ts' | wc -l        # 4（i18n / layouts / runtime / ui）
ls packages | wc -l                                                # 9
# 判据与工具链
node scripts/check-renderer-fsd.mjs      # 渲染层 FSD 判据（RC 0 = 基线不扩大）
npm run check:fsd                         # 同上（脚本别名）
npm run lint                              # oxlint 全仓（warnings 不阻塞，errors 阻塞）
npm run check:docs                        # 四段既有门禁
# 基线
node -e "const b=require('./scripts/renderer-fsd-baseline.json'); const m={}; for(const e of b.entries) m[e.rule]=(m[e.rule]||0)+1; console.log(m)"
# { 'R-FSD-04': 11, 'R-FSD-06': 37, 'R-FSD-08': 28, 'R-FSD-09': 2 } 合计 78 条
```
