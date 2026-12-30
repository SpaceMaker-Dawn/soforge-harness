# SoForge Harness 文档索引

> 本页是 2026-12-30 重建后的文档索引：只列**现存**文档。2026-12-30 之前产生的 141 件旧文档（根级专项 10、design-preview 4、需求五件套 11 目录 × 5、test-evidence 72）已全部归档至仓外 `D:/code/_docs-archive-2026-12-30/`（`MANIFEST.tsv` / `MANIFEST.sha256` / `README.md`，恢复命令见其 README），其内容已合订进 [ULTIMATE.md](ULTIMATE.md)；2026-12-18 批旧稿归档登记见 `D:/code/_docs-archive-2026-12-18/` 与 ULTIMATE §29。
> **文档与代码冲突时以代码为准**（`host/`、`packages/`、`core/`、`apps/`、`scripts/`）；本文档集是当前口径的唯一入口。
> **本地化现态只有三语**：`zh-CN` / `en-US` / `ko-KR`（`apps/desktop/src/renderer/src/locales/` 现读三个目录）。

## 1. 阅读顺序

1. [../README.md](../README.md) —— 项目入口与工程命令。
2. [../AGENTS.md](../AGENTS.md) —— 仓规、判断顺序、红线与验收口径。
3. [ULTIMATE.md](ULTIMATE.md) —— **终极合订版**：产品与需求、架构与实现事实、规范（长任务 / 预设 / AI 约束 / UI）、演进与治理、取证件结论（含旧文档全量映射）。
4. [REFACTOR-ROADMAP.md](REFACTOR-ROADMAP.md) —— **架构演进与重构路线图**：现状基线、目标态、差距矩阵、ADR、M0–M3 波次、验收矩阵、风险与待拍板。
5. [new-version/README.md](new-version/README.md) —— 垂类 AI Harness 目标态文档集（00 总览 + 01–42；需求编号与红线、M0–M3、AC 矩阵）。
6. [monorepo/README.md](monorepo/README.md) —— monorepo 与渲染层 FSD 规范（P0–P3 迁移路线与门禁接入）。
7. [soforge/README.md](soforge/README.md) —— **落地方案**（2026-12-30）：对照 `new-version/` 与本仓现状的问题清单、差距映射、M0–M3 增量设计、批次排期、验收矩阵与待拍板（见 §7）。

## 2. 现行根级文档（`docs/` 根下 3 件，含本页）

| 文档 | 内容 | 谁消费 |
| --- | --- | --- |
| [ULTIMATE.md](ULTIMATE.md) | 2026-12-30 前全部仓内文档的合订：N1–N5、REQ-*/GAP-*/R1–R3、1114–1133 轮次台账、四层架构与 Cordis 装配、17 根服务与插件编制、长任务/预设/AI 约束/UI 规范、决策时间线与 1119 蓝图、B4a–B6/NX-01…08、两批归档登记、未执行面 | 所有人；改代码或开工前先读对应节 |
| [REFACTOR-ROADMAP.md](REFACTOR-ROADMAP.md) | 以当前实现为基线的重构路线图：差距矩阵、ADR-01…14、P0–P4（M0–M3）波次切分与出口判据、AC-01…15 落地映射、风险与待拍板、首批候选批次 | 规划、开工、评审 |
| [README.md](README.md) | 本索引 | 文档入口 |

**按任务直达（ULTIMATE 节号）**：架构与分层 §8–§21 · 长任务 §15 / §22 · 预设 §13 / §23 · AI 约束 §24 · UI §25 · 协议与 IPC §19 · 存储 §16 · 工作区边界 §17 · 附件 §18 · 差距与残留 §6 · 待办 §28 · 归档 §29 · 取证/未执行面 §30。

## 3. 新版本目标态文档集（`new-version/`，2026-12-30 落盘）

分层：总览与源起（00–05）→ 核心机制最佳实践（06–09）→ 专项（10–34）→ 工程实践（35–38）→ 参考手册（39–42）。41 个前缀共 348 条 REQ、16 条跨文档红线、M0–M3 里程碑、AC-01…AC-15 验收矩阵。

| 层 | 文档 |
| --- | --- |
| 总览 | [00-总览与阅读路径.md](new-version/00-总览与阅读路径.md) · [README.md](new-version/README.md) |
| 源起与需求 | [01-概念影响分析.md](new-version/01-概念影响分析.md) · [02-策划文档.md](new-version/02-策划文档.md) · [03-技术需求文档.md](new-version/03-技术需求文档.md) · [04-Cordis集成架构.md](new-version/04-Cordis集成架构.md) · [05-需求与开发文档.md](new-version/05-需求与开发文档.md) |
| 核心机制最佳实践 | [06-最佳实践-上下文分区与压缩.md](new-version/06-最佳实践-上下文分区与压缩.md) · [07-最佳实践-终止判定与治理策略.md](new-version/07-最佳实践-终止判定与治理策略.md) · [08-最佳实践-记忆审计与可观测.md](new-version/08-最佳实践-记忆审计与可观测.md) · [09-最佳实践-落地路线切片与验收.md](new-version/09-最佳实践-落地路线切片与验收.md) |
| 专项（10–19） | [10-专项-领域规则与约束工程.md](new-version/10-专项-领域规则与约束工程.md) · [11-专项-评测验收与回归体系.md](new-version/11-专项-评测验收与回归体系.md) · [12-专项-人机协同与升级路由.md](new-version/12-专项-人机协同与升级路由.md) · [13-专项-安全威胁模型与防护.md](new-version/13-专项-安全威胁模型与防护.md) · [14-专项-成本性能与模型路由.md](new-version/14-专项-成本性能与模型路由.md) · [15-专项-领域知识与检索接入规范.md](new-version/15-专项-领域知识与检索接入规范.md) · [16-专项-多租户隔离与合规驻留.md](new-version/16-专项-多租户隔离与合规驻留.md) · [17-专项-事件模型与状态机建模规范.md](new-version/17-专项-事件模型与状态机建模规范.md) · [18-专项-技能插件生态与版本兼容治理.md](new-version/18-专项-技能插件生态与版本兼容治理.md) · [19-专项-长任务编排与子任务分治.md](new-version/19-专项-长任务编排与子任务分治.md) |
| 专项（20–29） | [20-专项-模型接入层与输出稳定性.md](new-version/20-专项-模型接入层与输出稳定性.md) · [21-专项-数据飞轮与持续改进运营.md](new-version/21-专项-数据飞轮与持续改进运营.md) · [22-专项-需求交付与验收模板.md](new-version/22-专项-需求交付与验收模板.md) · [23-专项-可观测与故障排障.md](new-version/23-专项-可观测与故障排障.md) · [24-专项-变更配置与特性开关治理.md](new-version/24-专项-变更配置与特性开关治理.md) · [25-专项-对抗样本工程与提示注入防护.md](new-version/25-专项-对抗样本工程与提示注入防护.md) · [26-专项-专家知识获取与技能化流程.md](new-version/26-专项-专家知识获取与技能化流程.md) · [27-专项-领域评测集构建方法学.md](new-version/27-专项-领域评测集构建方法学.md) · [28-专项-人机交互层需求.md](new-version/28-专项-人机交互层需求.md) · [29-专项-模型能力演进与迁移适配.md](new-version/29-专项-模型能力演进与迁移适配.md) |
| 专项（30–34） | [30-专项-成本归因与账单模型.md](new-version/30-专项-成本归因与账单模型.md) · [31-专项-数据治理与隐私工程.md](new-version/31-专项-数据治理与隐私工程.md) · [32-专项-多角色协作编排.md](new-version/32-专项-多角色协作编排.md) · [33-专项-供应商与外部依赖治理.md](new-version/33-专项-供应商与外部依赖治理.md) · [34-专项-垂类冷启动路径.md](new-version/34-专项-垂类冷启动路径.md) |
| 工程实践 | [35-工程-提示词工程规范.md](new-version/35-工程-提示词工程规范.md) · [36-工程-工具设计规范.md](new-version/36-工程-工具设计规范.md) · [37-工程-测试分层与验证实践.md](new-version/37-工程-测试分层与验证实践.md) · [38-工程-交付模板填空版.md](new-version/38-工程-交付模板填空版.md) |
| 参考手册 | [39-手册-事件与投影字段规格.md](new-version/39-手册-事件与投影字段规格.md) · [40-手册-工具错误码与提示文案规范.md](new-version/40-手册-工具错误码与提示文案规范.md) · [41-手册-配置项清单.md](new-version/41-手册-配置项清单.md) · [42-手册-观测指标字典.md](new-version/42-手册-观测指标字典.md) |

## 4. Monorepo 与前端工程规范（`monorepo/`，2026-12-30 落盘）

| 文档 | 内容 |
| --- | --- |
| [monorepo/README.md](monorepo/README.md) | 目录与阅读顺序 |
| [01-方案评估与决策.md](monorepo/01-方案评估与决策.md) | 维持 npm workspaces、不引 Turborepo/pnpm；oxlint 替代 ESLint；决策依据 |
| [02-渲染层FSD规范.md](monorepo/02-渲染层FSD规范.md) | 渲染层六层（app/pages/widgets/features/entities/shared）与 slice 规则 |
| [03-边界判据与门禁接入.md](monorepo/03-边界判据与门禁接入.md) | R-FSD-01…09 判据与门禁接入方式 |
| [04-迁移路线与验收.md](monorepo/04-迁移路线与验收.md) | P0–P3 阶段；**P1 判据已落码（基线 78 条），P2/P3 目录迁移未执行** |
| [05-npm-workspace规范.md](monorepo/05-npm-workspace规范.md) | workspace 布局、包边界、脚本约定 |
| [06-依赖版本审查.md](monorepo/06-依赖版本审查.md) | 依赖升级到 TS7 / Vite8 / Vitest5 / Electron 45.8 / cordis rc.16 |

## 5. 归档与恢复

| 批次 | 仓外归档根（纯文本路径，不在仓内） | 内容 | 清单与校验 |
| --- | --- | --- | --- |
| 2026-12-18 | `D:/code/_docs-archive-2026-12-18/` | 旧 design-preview 11、`docs/news` 10、旧五件套 13 目录×5=65、旧桌面设计稿 17、旧根级 4、退场门禁脚本 1（共 310 件）；`design/mobile*` 实际删除、`apps/phone` 未随批出仓（2026-12-19 起在册） | `MANIFEST.tsv`、`MANIFEST.sha256`、`MANIFEST.md` |
| 2026-12-30 | `D:/code/_docs-archive-2026-12-30/` | root-docs 10、design-preview 4、02-需求 55（1114–1133 十一目录）、test-evidence 72（共 **141** 件） | `MANIFEST.tsv`（relpath/group/reason/bytes/sha256/git_tracked/last_commit）、`MANIFEST.sha256`、`README.md`、`_archive.mjs` |

- 恢复：按归档根镜像相对路径拷回；已跟踪件也可 `git show HEAD:docs/<path>`；未跟踪件（1132/1133 需求目录与部分取证 PNG）仅仓外归档有副本。校验以 `MANIFEST.sha256` 为准。
- 合订：2026-12-30 批的合订文本在 [ULTIMATE.md](ULTIMATE.md)（附录 A 给出旧文件 → 章节映射）；归档登记全文见 ULTIMATE §29。
- 仓内不再保留旧稿副本；旧文档中已退场的口径（六语、形态轴、四身份、`awaiting-confirmation`、`progressMode='step'`、`parentRunId` 等）一律以 ULTIMATE 的"已退场"标注为准，不得当作现态引用。

## 6. 门禁与计数约定

- `npm run check:docs` 四段：`scripts/check-five-piece.mjs` → `scripts/check-doc-refs.mjs` → `scripts/check-package-boundaries.mjs` → `scripts/check-agent-keywords.mjs`；另有 `npm run check:ai`、`npm run check:fsd`、`npm run lint`、`node scripts/contract-snapshot.mjs --check`、`npm run smoke:desktop`。
- `check-five-piece` 只扫描 `docs/02-需求/**`（现含 1 个需求目录 `1134-M0治理底座`，固定 5 份：需求清单/方案评估/实施方案/方案验收/前端对接文档）；新建需求目录（`docs/02-需求/<4位需求号>-<名称>/`，固定 5 份）会自动纳入命名、H1、文档头、章节序、五路互链、编号闭环与断链检查；同时该脚本无条件检查 `docs/README.md` 与 `docs/REQUIREMENTS.md` 的索引断链（后者已不存在则跳过）与 `02-需求` 索引重复登记。**重建 README 时所有相对 `.md` 链接必须指向存在文件；归档件只能写纯文本路径。**
- `check-doc-refs` 扫描面为 `docs/REQUIREMENTS.md` + `docs/02-需求/**`（现含 1134 五件套）；不扫描 ULTIMATE / REFACTOR-ROADMAP / README / AGENTS.md（它们为不入闸面；但"文档引用须带符号名、不引用不存在的文档"的纪律照旧）。
- 枚数不在本页钉死：不变量是 `docs/` 根级 3 件（ULTIMATE / REFACTOR-ROADMAP / README）＋ `new-version/`（00 + 01–42 + README）＋ `monorepo/`（6 + README）＋ `soforge/`（8 件：README + 01–07）＋ `02-需求/`（每目录固定 5 份；首批 1134 已建）。现读复算：`find docs -name '*.md' | wc -l`；`ls docs/*.md`。
- 新需求开工：1134 已建；下一号每次现扫 `docs/02-需求/` 最大号再取（4 位需求号），走五件套；无目录的取证/登记批须经拍板并在验收里引用；每批同批复算计数与更新 ULTIMATE 相关节、归档/清理同批登记。
- 新 ADR：落 [REFACTOR-ROADMAP.md](REFACTOR-ROADMAP.md) §4（编号顺延，不删旧条，被取代标 Superseded 并追加新 ADR）。
- 变更红线：字段只增不删、枚举只增不改义、契约红线改动须点名授权；**已授权的点名例外仅限 1134 M0治理底座**（用户 2026-12-30 授权去兼容硬切：直接改协议字段、事件词表、审计闭键、`AgentRunSnapshot` 与 `agent_runs` 表结构，执行 `SCHEMA_VERSION` 8→9，不保留旧别名/双读/迁移壳；治理不可覆盖与安全红线不解除，其他需求批次在未获同类授权前仍按原红线）；治理不可覆盖、检查在管道、单一管道不做第二放行路径；不把计划写成实测、未执行臂实名且不计入通过。

## 7. 落地方案（`soforge/`，2026-12-30 落盘，规划文档；1134 五件套已建，代码已落码验收通过（工作树、未提交））

把 [new-version/](new-version/README.md) 目标态对照本仓现状落到代码文件的增量方案；与 [REFACTOR-ROADMAP.md](REFACTOR-ROADMAP.md) 同号引用 `REQ-*/G-*/ADR-*/W*/AC-*/Q*/P-Q*`，新增决策用 `D-*`。基线 `HEAD=2efdd65`（读盘），文中【事实】/【方案】/【未执行】/【拍板】分标。07 按用户 2026-12-30 第二轮指令修订：去兼容硬切、M0 六项合并为单一需求 1134；1134 五件套见 §7.1。

| 文档 | 内容 |
| --- | --- |
| [soforge/README.md](soforge/README.md) | 定位、分工、状态约定、三条结论、优先级速览、怎么开工 |
| [01-现状诊断与问题清单.md](soforge/01-现状诊断与问题清单.md) | 代码事实基线、可复用资产、15 条问题 P-01…P-15（证据 S0/S1/S2/后置） |
| [02-需求对比与差距映射.md](soforge/02-需求对比与差距映射.md) | 41 个 REQ 前缀 × 现状 × 目标 × 归口；LOOP/TOOL/GOV/CTX/ASM/EVENT/ERR/CONF/METRIC 深对照与适配裁定 |
| [03-M0治理底座落地方案.md](soforge/03-M0治理底座落地方案.md) | W1.1–W1.6：终止可验证与状态机、熔断、`ctx.policy` 与治理 bundle、四区压缩、审计 sink、计数预期与回滚 |
| [04-M1-M3能力与记忆观测落地方案.md](soforge/04-M1-M3能力与记忆观测落地方案.md) | W2.1–W2.6 风险四级/可见集/错误/硬约束/评测、W3.1–W3.5 记忆两进程、W4.1–W4.5 遥测/压缩查询/污染重置/脱敏/成本 |
| [05-批次排期与实施清单.md](soforge/05-批次排期与实施清单.md) | 建议占位号 1134–1154、依赖图、每批范围/文件/计数/测试/回滚、共享文件写者、开工与收口检查单 |
| [06-验收矩阵与风险待拍板.md](soforge/06-验收矩阵与风险待拍板.md) | AC-01…15 复算配方、16 条红线自检、风险 R-1…R-15、Q/P-Q/D-01…D-08 待拍板与建议默认 |
| [07-第二轮全面重构指令与方案修订.md](soforge/07-第二轮全面重构指令与方案修订.md) | 用户 2026-12-30 去兼容硬切授权；D-20…D-26 修订决策、预期计数表、对 03/05 的偏差登记、未执行与待验证 |

### 7.1 需求 1134 五件套（`02-需求/1134-M0治理底座/`）

| 文档 | 内容 |
| --- | --- |
| [1134-M0治理底座-需求清单.md](02-需求/1134-M0治理底座/1134-M0治理底座-需求清单.md) | R-01…R-10 需求拆解、口径与范围 |
| [1134-M0治理底座-方案评估.md](02-需求/1134-M0治理底座/1134-M0治理底座-方案评估.md) | 方案甲/乙/丙对比与 D-01…D-10 决策 |
| [1134-M0治理底座-实施方案.md](02-需求/1134-M0治理底座/1134-M0治理底座-实施方案.md) | I-01…I-12 变更总览、关键契约、流程、回滚 |
| [1134-M0治理底座-方案验收.md](02-需求/1134-M0治理底座/1134-M0治理底座-方案验收.md) | AC-01…AC-14 复算配方与实测状态 |
| [1134-M0治理底座-前端对接文档.md](02-需求/1134-M0治理底座/1134-M0治理底座-前端对接文档.md) | FE-01…FE-03 协议字段与消费规则 |
