---
name: frontend-monorepo-standards
description: >-
  本仓前端 Monorepo（npm workspaces）工程规范：任务编排、filter、workspace 包声明、
  任务缓存裁定、lint 载体（oxlint）、边界强制三条命令与 AI 指令指针。新增/修改根 package.json、
  workspace 包、根脚本、lint 配置，或判断「该不该引入 Turborepo/pnpm/ESLint」时使用。
  不用于渲染层目录结构判定（那是 renderer-fsd-standards）与具体依赖升级（那是 dependency-version-governance）。
---

# 前端 Monorepo 规范（npm workspaces）

## 0. 事实源与优先级

- 规范条文：[docs/monorepo/05-npm-workspace规范.md](../../../docs/monorepo/05-npm-workspace规范.md)（任务编排/包声明/缓存裁定）、
  [docs/monorepo/01-方案评估与决策.md](../../../docs/monorepo/01-方案评估与决策.md)（D-01 不引入 Turborepo/pnpm、D-02 oxlint 替代 ESLint）、
  [docs/monorepo/03-边界判据与门禁接入.md](../../../docs/monorepo/03-边界判据与门禁接入.md)（R-FSD 判据）。
- 优先级：根 `AGENTS.md` 红线 > 本技能 > `docs/monorepo/` 条文；代码与文档冲突时以代码为准，同批改文档。
- **只集成工程规范，不绑定具体库**：lint 用 oxlint（不引 ESLint 生态）；架构边界用零依赖脚本。

## 1. 先判定：要改哪一层

| 想做的事 | 落点 | 不要做 |
| --- | --- | --- |
| 加/改根脚本 | 根 `package.json`，只做委托（`npm run <task> --workspaces --if-present` 或转调 `scripts/*.mjs`） | 在根写具体构建逻辑 |
| 加/改 workspace 包 | `packages/<kebab>` 或 `apps/<name>`，按 §2 声明 | 把仅本应用用的共享代码塞进 `packages/`（那是 harness 能力包，不是渲染层共享库） |
| 单包跑任务 | `npm run <task> --workspace=@soforge/<name>` | 目录路径当 filter；赌 `--workspaces` 顺序 |
| 引入构建缓存/Turborepo/pnpm | 先读 D-01 翻案条件（第二个独立构建 app / 包有 dist 产物 / CI 瓶颈） | 默认引入 |
| 引入 ESLint / eslint 插件 | 不引；通用 lint 用 oxlint，架构判据用脚本 | 把 ESLint 生态拉回来 |
| 新增全仓工具依赖 | 根 `devDependencies`（现仅 `oxlint`、`yaml`） | 把 app 依赖提升到根 |

## 2. workspace 包声明硬约束（判据 `scripts/check-package-boundaries.mjs` 规则 1–8）

- `name: "@soforge/<kebab>"`；`@soforge/harness-*` 必须 `private: true`；`type: "module"`。
- 入口：`exports["."]` 指向 `./src/index.ts`（源码直引，**无 build 脚本**）；子路径必须在 `exports` 显式声明，禁止深路径引用其它包内部。
- 包间依赖：`package.json` 显式声明，版本写 `*`（npm workspaces 不支持 `workspace:*`）；禁止幽灵依赖。
- `packages/*` 零 `electron`；系统能力由包定义端口、宿主实现；跨包协作走内核服务/事件。
- 根不放 `tsconfig.json`；各包独立 `tsconfig.json`（TS 7：无 `baseUrl`，`paths` 必须相对路径，`types` 显式列 `node`）。

## 3. 三条边界/质量命令（扫描面不重叠，失败修架构不关规则）

```bash
npm run check:docs      # 第三段 check-package-boundaries.mjs：跨包/宿主/六层依赖矩阵/环
npm run check:fsd       # scripts/check-renderer-fsd.mjs：渲染层 FSD 六层（R-FSD-01…09，基线只缩不增）
npm run lint            # oxlint 全仓（correctness=warn；errors 阻塞，warnings 不得新增）
npm run lint:renderer   # oxlint 仅渲染层
```

## 4. 任务与缓存裁定（要点，全文见 05 §2–§4）

- 任务名固定 `typecheck` / `test` / `build` / `lint`；`--if-present` 跳过缺任务包。
- 不依赖 `--workspaces` 执行顺序：本仓包无独立 build 产物（源码直引），任务互相独立；确有顺序依赖显式串联或写脚本。
- 不引入任务级缓存 / Turborepo / `turbo.json`；本地产物 `out/`、`dist/`、`node_modules/` 不入库。
- `overrides` 只用于统一单实例（现 `vite: ^8.4.6`），新增必须登记在 `docs/monorepo/06-依赖版本审查.md`。
- `engines.node >= 24.16.0` 与 `scripts/check-node.mjs` 同源，改一处同批改另一处。

## 5. AI 指令文件

- 不新建 `apps/desktop/AGENTS.md` 副本；规范在 `docs/monorepo/`，技能件在 `.agents/skills/`，`AGENTS.md` 指针表指向二者。
- 禁止多文件维护同一套规则：条文只写 `docs/monorepo/`，skill 只写触发条件/判定顺序/命令。

## 6. 收口验证

```bash
npm run check:docs && npm run check:fsd && npm run lint
# 改根 package.json/包声明时另跑：
npm run typecheck --workspace=@soforge/desktop
```
