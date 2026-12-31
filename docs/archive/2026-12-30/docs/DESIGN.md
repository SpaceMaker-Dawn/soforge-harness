# UI 设计规范要点

> 本文是现行 UI 设计规范摘要（2026-12-18）；旧静态设计稿（`design/desktop`、`design/mobile*`）已归档，
> 见 [ARCHIVE-REGISTER.md](ARCHIVE-REGISTER.md)。当前产品形态只有桌面端 `apps/desktop`。

## 主题

依赖的公共包 `soforge-design` 内置**三主题**：深色（默认）、浅色、跟随系统；
app 以 `sf-` 前缀注册同名皮肤，并把令牌钉回签样值（1104 `D-02`/`D-03`，注册表在
`apps/desktop/src/renderer/src/runtime/services/theme-definitions.ts`）。
主题经 CSS 语义令牌驱动，组件不写死颜色值；令牌覆盖背景/前景/主色/状态色/圆角/间距/字体。

## 组件与宿主

- 展示组件库：公共包 `soforge-design`（`So*` 组件、overlay 与选择导航）；app 侧覆写在自有样式表与
  `styles/soforge-patch.css`（1104 `I-18`）。渲染层不得为效果复制一套组件库。
- 桌面壳：`apps/desktop/src/renderer/src/ui/` 插件贡献宿主（ShellHost/SlotHost/ContributionHost），
  业务组件挂载于 `components/`；窗口为无边框自绘标题栏（`WindowBar`），布局骨架见 `layouts/`。

## 语言与语义令牌

- 界面与协议统一 **三语**：`zh-CN`／`en-US`／`ko-KR`；词条目录仅此三份，
  协议 `AppLocale` 与 `APP_LOCALES` 同集。退场档位与旧目录已归档，不再作为回退链。
- 令牌定义与主题切换实现在 `runtime/services/theme.ts` 与 `locales/`。
- 视口验收基线：桌面 `1320×860` 与 `1024×700` 两档（UI 改动必须实点；仅 DOM 用例不得冒充实点）。

## 长任务与目录包界面（1127）

- **长任务卡**：只读 `SessionProjection.longTask`；终态展示交付摘要区（`data-testid="long-task-summary"`），
  逐单元结论 `data-testid="long-task-unit-conclusion"`，无结论不占位；非终态、`compact`、`known:false`
  或空账本按既有空态／不渲染处理，不伪造单元与进度。
- **启动前预算提示**：`WorkspaceComposer` 的 `composer-budget-hint` 仅提示（估算／上限／越界三类状态），
  不阻断输入与提交；退化时只展示策略上限，不展示假数字。
- **目录预设管理**：设置中心「Agent 预设」页下方 `PresetPackagesSection`（`preset-packages-section`）
  展示非内置目录包与 `project`/`custom`/`user` 来源根；可执行包启用前须信任确认，支持撤销；
  不可用原因原样展示；内置 7 枚预设仍在卡片网格，不进入目录管理列表。
- **座位与技能面**：座位与「Agent 预设」只列 7 枚 dedicated 预设；8 枚角色能力归「技能管理」，
  文案不得再称「子智能体／资产智能体」。

## 端侧差异

本期只交付桌面端（Electron 渲染层＋preload＋宿主 IPC）。Web 预览无桌面桥时新通道按既有桥检测降级；
不提供移动端界面。
