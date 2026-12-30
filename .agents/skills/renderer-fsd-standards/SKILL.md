---
name: renderer-fsd-standards
description: >-
  本仓桌面渲染层（apps/desktop/src/renderer/src）的 FSD 六层规范与判据：
  层级方向 app→pages→widgets→features→entities→shared、slice 隔离、公共 API 只经 index.ts、
  @core 数据进入点、样式作用域、外部白名单、现状目录映射与 P0–P3 迁移路线。
  在渲染层新建/移动文件、添加导入、提升共享代码、判断「这个文件该放哪」或运行 FSD 判据时使用。
  不用于跨包/宿主边界（那是 check-package-boundaries 与 frontend-monorepo-standards）。
---

# 渲染层 FSD 规范

## 0. 事实源与优先级

- 规范：[docs/monorepo/02-渲染层FSD规范.md](../../../docs/monorepo/02-渲染层FSD规范.md)（层级/允许矩阵/映射表/判定清单）、
  [docs/monorepo/03-边界判据与门禁接入.md](../../../docs/monorepo/03-边界判据与门禁接入.md)（R-FSD-01…09 与基线/豁免）、
  [docs/monorepo/04-迁移路线与验收.md](../../../docs/monorepo/04-迁移路线与验收.md)（P0–P3 状态与验收）。
- 优先级：根 `AGENTS.md` 红线 > 本技能 > `docs/monorepo/` 条文；与代码冲突以代码为准。
- 当前状态（2026-12-30）：判据已落码（`scripts/check-renderer-fsd.mjs` + 基线 78 条）；**目录迁移 P2/P3 未执行**，现盘仍是平铺结构（`components/`、`workspace/`、`services/`、`runtime/` 等）。

## 1. 层级与秩（合法边＝`rank(from) > rank(to)` 或同 slice 内）

`app` 6 → `pages` 5 → `widgets` 4 → `features` 3 → `entities` 2 → `shared` 1

- 同层不同 slice 禁止互引（R-FSD-02）；跨 slice/跨层只能到目标 slice 根或层根，禁深层路径（R-FSD-03）；跨层/跨 slice 禁 `../` 相对导入，必须 `@/`（R-FSD-05）。
- 渲染层顶层只允许六层目录 + 白名单文件 `main.tsx`/`App.tsx`/`crash.ts`/`env.d.ts`（R-FSD-04）。
- 数据红线：`@core` 只允许 `shared/api/**` 与 slice 的 `api/**` 段（R-FSD-06）；禁 `@soforge/harness-*`、`electron`、`host/*`。
- 外部白名单：`soforge-design` 只允许 `shared/ui/**` 与 `app/**`（R-FSD-08）；`@desktop/shared` 全层允许。
- 样式：组件样式 `.module.css` 同名共置；全局只在 `app/styles/`；slice 内不得新增非 module css（R-FSD-07）。
- slice 根 / 层根 `index.ts` 只 re-export，不写定义（R-FSD-09）。

## 2. 判定清单（新建/移动文件、加导入时按序过）

1. **放哪**：只被当前 slice 用 → 当前 slice 的 `ui/`/`lib/`；同应用 2+ slice 用 → `widgets/`/`features/`/`shared/`；跨应用复用 → 另议（**不默认进 `packages/`**）。
2. **导入合法吗**：目标在当前层之下或同 slice？走了目标 `index.ts`？`@core` 是否只在 `shared/api` 或 `api/` 段？三项任一否 → 不得提交。
3. **新 slice**：根有 `index.ts` 且只 re-export？
4. **样式**：`.module.css` 同名共置？没在 slice 里引全局 `.css`？
5. **验证**：`npm run check:fsd`（不新增违规）＋ `npm run typecheck --workspace=@soforge/desktop`。

## 3. 判据命令与豁免

```bash
npm run check:fsd                                   # RC 0 = 基线不扩大；1 = 新增违规（逐条打印 文件: 规则号 说明）
node scripts/check-renderer-fsd.mjs --verbose       # 逐条看基线豁免
node scripts/check-renderer-fsd.mjs --write-baseline # 仅迁移批允许，重写基线
```

- 基线 `scripts/renderer-fsd-baseline.json`（78 条：R-FSD-04 11 / R-FSD-06 37 / R-FSD-08 28 / R-FSD-09 2）**只缩不增**；违规已消失的条目脚本提示「可删」，迁移批同批删。
- 代码内豁免只允许单行 `// fsd-exempt: R-FSD-xx <理由>`；禁文件级/目录级豁免。
- 规则失败修架构，不改基线扩面、不关规则。

## 4. 现状 → 目标映射（迁移批按此执行，见 02 §5）

| 现状 | 目标 |
| --- | --- |
| `main.tsx`/`App.tsx`/`crash.ts`、`i18n/`、`locales/`、`styles/` | `app/`（`app/i18n`、`app/styles`） |
| `runtime/`（含 `index.ts` 公共入口） | `app/runtime/` |
| `layouts/` | `app/layouts/` |
| `ui/`（壳宿主/Icon/PluginsPanel） | 拆：`widgets/shell/`、`shared/ui/`、`features/plugins/` |
| `components/*Screen.tsx`、`components/settings/*` | `pages/workspace`、`pages/settings`、`pages/sign-in`、`pages/boot` |
| `components/workspace/*` | `widgets/workspace/` 或 `features/workspace/ui/` |
| `workspace/*.ts`（纯逻辑） | `features/workspace/model/` 或 `entities/*/model/` |
| `workspace/data/*` | 方向收敛 `core/`；未迁前 `shared/api/` |
| `services/*`、`hooks/`、`assets/` | `shared/api/`、`shared/hooks/`、`shared/assets/` |

- 迁移纪律：每批只做「移动 + 改导入 + 改别名」，不顺手改行为；每批收口跑 typecheck / vitest / check:docs / check:fsd。

## 5. 收口验证

```bash
npm run check:fsd
npm run typecheck --workspace=@soforge/desktop
npx vitest run --config apps/desktop/vitest.config.ts   # 需 Node 24
```
