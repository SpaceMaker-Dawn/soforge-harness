# 05 · npm workspace 规范（补齐 Turborepo 缺失面）

> 讨论原案用 Turborepo 承担的规范面（任务编排、filter、边界强制、任务级缓存），本仓用 npm workspaces + 零依赖脚本补齐。
> **状态：规范定稿；判据/脚本/配置已落码（2026-12-30），任务缓存与 pnpm 不引入（D-01 裁定）。**

## 1. 原案能力 → 本仓载体对照

| 原案（Turborepo + pnpm） | 本仓载体 | 状态 | 说明 |
| --- | --- | --- | --- |
| 任务编排（`dependsOn` 拓扑） | npm workspaces：`npm run <task> --workspaces --if-present` | 已有 | 本仓包无独立 build，任务相互独立，不依赖拓扑顺序（§2） |
| `--filter` | `npm run <task> -w <pkg>` / `--workspace=<pkg>` | 已有 | 无 `...` 依赖后缀等价物；需要跨包串联时显式写（§3） |
| 任务级内容哈希缓存 + 远程缓存 | **不引入** | 裁定 | 包 `exports` 直指 `src/index.ts`，无独立 build 产物可缓存（§4） |
| Turbo Boundaries（tags allow/deny） | `scripts/check-package-boundaries.mjs`（8 条，含六层矩阵/秩/Kahn 环） | 已有 | 比 tags 更强，不替换 |
| ESLint + `eslint-plugin-fsd-lint` | oxlint（`.oxlintrc.json`）+ `scripts/check-renderer-fsd.mjs`（R-FSD-01…09） | **已落码** | 通用 lint 归 oxlint；架构边界归零依赖脚本（§5） |
| 统一 `packages/tsconfig` 基座 | 各包独立 `tsconfig.json`（`apps/desktop` 3 份 + 9 个包各 1 份） | 已有 | 不设根 `tsconfig.json`；TS 7 起 `paths` 必须相对路径、无 `baseUrl`（[06](06-依赖版本审查.md)） |
| 依赖治理 | 本文 §6 + [06-依赖版本审查.md](06-依赖版本审查.md) + skill `dependency-version-governance` | **已落码** | 一律最新 + 兼容适配 + 验证命令 |

## 2. 任务编排规范

1. **根脚本只做委托**，不写构建逻辑。现有根脚本：`build`/`test`/`typecheck`（`--workspaces --if-present`）、`lint`（oxlint 全仓）、`lint:renderer`、`check:docs`（四段）、`check:fsd`、`check:ai`、`dev:desktop*`、`dist*`、`smoke:desktop`。
2. **任务命名固定**：`typecheck`、`test`、`build`、`lint`。包内缺某任务可省略（`--if-present` 跳过），新增任务须在本文与根脚本同步登记。
3. **不依赖执行顺序**：`npm run <task> --workspaces` 按 workspaces 声明顺序执行，不做拓扑排序。本仓包无独立 build 产物（源码直引），`typecheck`/`test` 各自独立，顺序无影响。**新增任何依赖「被依赖包先 build」的任务前，必须先翻案 D-01**（见 [01](01-方案评估与决策.md) D-01 触发条件）。
4. **跨包串联显式写**：确有顺序依赖时用 `npm run a -w pkg && npm run b -w pkg2` 或独立脚本（`scripts/*.mjs`），不靠 `--workspaces` 顺序赌。
5. **`pretest` 守卫**：`pretest` 跑 `scripts/check-node.mjs`（Node 版本闸，`engines.node >= 24.16.0`）；测试须在 Node 24 下跑（见 [06](06-依赖版本审查.md) §5）。

## 3. filter 规范

```bash
npm run typecheck --workspace=@soforge/desktop     # 单包
npm test --workspace=@soforge/harness-core         # 单包
npm run build --workspaces --if-present            # 全部包（跳过无该脚本的包）
```

- 包标识用 `@soforge/<name>`，不用目录路径（防重命名漂移）。
- 无 Turborepo `...`（含依赖）后缀等价物；需要「包 + 其依赖」时显式列出或写脚本。
- 渲染层专用 lint：`npm run lint:renderer`（等价 `oxlint apps/desktop/src/renderer/src`）。

## 4. 任务级缓存裁定：不引入

- **现状**：9 个 `packages/*` 的 `exports` 全部指向 `src/index.ts`，无 `build` 脚本、无 `dist` 产物 → 任务级缓存没有可缓存输出，Turbo 收益趋近 0。
- **不引入**：不装 Turborepo，不写 `turbo.json`，不引入远程缓存。
- **本地构建产物**：`out/`（electron-vite）、`dist/`（打包）、`node_modules/` 不入库（`.gitignore` 已覆盖）；缓存只影响本机，不跨机器共享。
- **翻案条件**：出现第二个独立构建/部署的 React app，或 `packages/*` 改为编译 `dist/` 产物，或 CI 构建时间成为可量化瓶颈且 Turbo 缓存收益 ≥ 迁移成本（同 [01](01-方案评估与决策.md) D-01）。

## 5. 边界强制（三条命令，扫描面不重叠）

| 命令 | 载体 | 扫描面 | 规则 |
| --- | --- | --- | --- |
| `npm run check:docs` 第三段 | `scripts/check-package-boundaries.mjs` | `packages/*`、`core/`、`host/src`、渲染层硬编码 | 跨包/宿主隔离/六层依赖矩阵/秩/环/模板隔离（8 条） |
| `npm run check:fsd` | `scripts/check-renderer-fsd.mjs` + `scripts/renderer-fsd-baseline.json` | `apps/desktop/src/renderer/src` | 渲染层 FSD 六层（R-FSD-01…09），基线只缩不增 |
| `npm run lint` / `lint:renderer` | oxlint + `.oxlintrc.json` | 全仓（排除 phone/docs 等）/ 渲染层 | correctness 类 96 规则；warnings 不阻塞、errors 阻塞 |

纪律：规则失败修架构，不关规则、不改基线扩面；豁免逐条点名带理由（[03](03-边界判据与门禁接入.md) §4）。

## 6. workspace 包声明规范（新增/修改包时）

| 项 | 规范 | 判据/备注 |
| --- | --- | --- |
| `name` | `@soforge/<kebab-name>` | `check-package-boundaries.mjs` 规则 3 |
| `private` | `@soforge/harness-*` 必须 `true` | 同上 |
| `type` | 必须 `"module"` | 同上 |
| 入口 | `exports["."]` 指向 `./src/index.ts`；子路径必须在 `exports` 显式声明（如 `./presets`） | 深路径引用判据只放行 `exports` 已声明子路径 |
| `main`/`types` | 与 `exports` 一致（`src/index.ts`） | — |
| 构建 | **源码直引，无 build 脚本**；新增 build 步骤 = 触发 D-01 翻案评估 | §4 |
| 包间依赖 | `package.json` 显式声明，版本写 `*`（npm workspaces 不支持 `workspace:*`）；禁止幽灵依赖 | npm 安装时软链到 workspace 包 |
| 依赖面 | `packages/*` 零 `electron`；系统能力走端口由宿主实现 | 既有判据规则 1 |
| 跨包协作 | 经内核服务/事件，不互相 import 内部文件 | 既有判据规则 2/7 |

## 7. 根 `package.json` 规范

- `private: true`；`workspaces: ["apps/*", "packages/*"]`。
- 脚本只做委托（§2）；不写具体构建逻辑。
- 根 `devDependencies` 只放**全仓工具**（现：`oxlint`、`yaml`）；不把某个 app 的依赖提升到根。
- `overrides` 只用于**统一单实例**（现：`vite: ^8.4.6`，消除 vitest/electron-vite peer 提升出的第二份 vite）；新增 overrides 必须在 [06](06-依赖版本审查.md) 登记理由。
- 根不放 `tsconfig.json`；各包 `extends` 自持或独立配置（本仓现状：独立配置，无基座包）。
- `engines.node >= 24.16.0` 与 `scripts/check-node.mjs` 一致，改一处必须同批改另一处。

## 8. 与 FSD 的关系

- `packages/*` 是 harness 能力包，**不是渲染层共享库**；渲染层跨 slice 复用止步于 `shared/` / `widgets/`（[01](01-方案评估与决策.md) D-07）。
- `soforge-design` 是外部 npm 包（非 workspace 包），在 FSD 六层之外作为 `shared/ui` 上游（[02](02-渲染层FSD规范.md) §2）。
- 渲染层与 `packages/*` 之间没有依赖边：渲染层只消费 `@core` 与 `@desktop/shared`（R-FSD-06 兜底）。
