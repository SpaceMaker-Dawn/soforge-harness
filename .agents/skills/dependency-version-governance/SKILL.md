---
name: dependency-version-governance
description: >-
  本仓依赖版本治理：审查并升级 npm 依赖到最新版本（TS、React/UI 框架、Vite/Vitest、Electron、cordis 等），
  处理大版本兼容适配（tsconfig、枚举类型变化、双实例 overrides、Electron 二进制）、跑全量验证并登记残余风险。
  新增依赖、升级版本、排查升级回归、或回答「某库现在什么版本/能不能升」时使用。
  不用于新增功能能力选型（先走新需求五件套）与 Android Gradle 依赖（apps/phone 不属 npm 审查面）。
---

# 依赖版本治理

## 0. 事实源与优先级

- 审查台账与适配记录：[docs/monorepo/06-依赖版本审查.md](../../../docs/monorepo/06-依赖版本审查.md)。
- 规范条文：[docs/monorepo/05-npm-workspace规范.md](../../../docs/monorepo/05-npm-workspace规范.md) §6–§7（包声明、根 package.json、overrides 登记）。
- 优先级：根 `AGENTS.md` 红线 > 本技能 > `docs/monorepo/06` 台账；代码与文档冲突以代码为准，同批改文档。
- 策略：**一律最新**（用户 2026-12-30 要求），但 major/rc 升级必须做兼容适配并记录，不允许「改了版本号就跑」。

## 1. 升级流程（固定顺序）

1. **审查**：`npm outdated --workspaces --include-workspace-root` + 逐包 `npm view <pkg> version`（确认「最新」而非「wanted」；`npm outdated` 的 Latest 列才是目标）。
2. **改 `package.json`**：保持既有风格——`electron`/`electron-vite`/`electron-builder`/`cordis`/`yaml` 精确锁定，其余 `^`；包间依赖写 `*`（npm workspaces 不支持 `workspace:*`）。
3. **安装与去重**：`npm install` → `npm ls <pkg>` 查双实例（peer 提升常见）→ 有双实例加根 `overrides` 并 `npm dedupe`；overrides 必须登记理由。
4. **兼容适配**（见 §2 已知坑）：改代码/配置，不要降级版本绕过。
5. **全量验证**（§3）：任何一项红 → 修到绿或回退该包并在台账登记原因，不允许「未验证通过」入库。
6. **登记**：major/rc 适配写进 `docs/monorepo/06-依赖版本审查.md` §3；残余风险写 §5；同步 `AGENTS.md` 与 `docs/ULTIMATE.md` §21 的 cordis 版本号等计数口径。

## 2. 已知兼容坑（踩过，别重踩）

| 坑 | 表现 | 处置 |
| --- | --- | --- |
| TS 7 移除 `baseUrl` | `TS5102 Option 'baseUrl' has been removed`、`TS5090 Non-relative paths` | 去 `baseUrl`，`paths` 全部 `./` 相对；`types` 显式加 `node`（否则 core/packages 源码 `node:fs`/`Buffer` 报 TS2591） |
| cordis rc 升级 | `FiberState` 数值→字符串枚举、新增 `VALIDATING`/`UPDATING` | 改 `packages/harness-core/src/kernel.ts` 的 `FIBER_STATE` 镜像与 `FIBER_STATE_NAME`（新状态投影到既有闭集，不扩 `PluginFiberStateView`）、`settle()` 等待 `VALIDATING`/`UPDATING`、`states()`/`reloadPlugin()` 返回 `string`；host 比较与测试断言同步 |
| Vite 双实例 | `npm ls vite` 出现两份（根 6.x + 嵌套 8.x），`electron.vite.config.ts` 报 `Plugin<any>` 类型不兼容 | 根 `overrides: { "vite": "^8.4.6" }` + `npm dedupe`，确认单一实例 |
| Electron 二进制 | `Electron failed to install correctly` | `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js` |
| Node 版本 | 默认 PATH 可能是 node 22，`engines >=24.16.0`；Node 22 下 `node:sqlite` 缺 `serialize` 导致测试批量失败 | 用 Node 24 跑测试/构建（本机 `C:\Program Files\nodejs\node.exe` v24.21.0） |
| 生产/开发审计分离 | `npm audit` 报的 9 条全在 `electron-builder` 传递依赖 | `npm audit --omit=dev` 必须 0；dev 传递风险登记待上游，不强行 overrides 硬升 |

## 3. 验证命令（缺一不可）

```bash
npm run typecheck --workspace=@soforge/desktop
npx vitest run --config apps/desktop/vitest.config.ts    # 90 文件 / 761 用例，需 Node 24
node --test packages/harness-core/test/*.test.ts         # cordis 相关 18 用例
npm run build --workspace=@soforge/desktop
npm run check:docs && npm run check:fsd && npm run lint
npm audit --omit=dev
npm ls <升级的包>                                         # 确认无重复实例
```

## 4. 边界与不做

- 不改 `apps/phone` 的 Gradle 依赖（Kotlin 工程，不属 npm 审查面；其依赖面受 `AGENTS.md` 约束）。
- 不引入新库除非规范需要（当前新增仅 `oxlint`）；不加 ESLint 生态。
- 不为了「最新」改本仓 workspace 包版本协议（`@soforge/*` 恒 `*`）。
- 不把 `@types/*` 当运行时依赖；不在 `overrides` 里硬升 dev 传递包来「清审计」（会破打包链）。
