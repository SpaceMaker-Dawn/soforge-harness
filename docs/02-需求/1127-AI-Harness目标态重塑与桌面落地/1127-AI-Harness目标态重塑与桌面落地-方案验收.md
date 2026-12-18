# 1127 AI-Harness目标态重塑与桌面落地 — 方案验收

| 项 | 值 |
| --- | --- |
| 需求号 | 1127 |
| 名称 | AI-Harness目标态重塑与桌面落地 |
| 状态 | **验收完成（定点真机）＋差额复测轮已过＋C 档补测轮**（首轮 2026-12-18 12:41—12:52Z，复测轮 13:13—13:26Z 现读；AC-01…AC-18 全部回填＝16 项通过／2 项部分通过（AC-07 缺 compact 运行态子臂、AC-11 当时缺审计落库读数），通过项内另含 §3.5 列明的未执行面；复测轮未把任何未执行臂改成通过，只把 D-4 定判为非产品缺陷并追加差额轮 N-1…N-5 的独立判定（§4）；C 档补测轮（14:19—14:20Z，HEAD `eddd900` ＋ 脏面）取到预设信任审计行的真机落库读数＝§3.5 未执行面八条减为七条、D-3 闭环，AC-11 的改判待验收方复核；本批纪律＝不提交不推送，复测轮读数取自未提交工作树 HEAD `1f7ca90`／`git status --porcelain` 309 行） |
| 关联文档 | [需求清单](1127-AI-Harness目标态重塑与桌面落地-需求清单.md) · [方案评估](1127-AI-Harness目标态重塑与桌面落地-方案评估.md) · [实施方案](1127-AI-Harness目标态重塑与桌面落地-实施方案.md) · [前端对接文档](1127-AI-Harness目标态重塑与桌面落地-前端对接文档.md) |
| 环境基线 | HEAD `bd1ab89`；Windows；Node v24.21.0；npm 11.19.0；桌面 Electron 45.4.1＋React 19；真实模型端点与在线 ComfyUI 不在本机。复测轮 HEAD 已被外部批推到 `1f7ca90`（实测该提交只含 4 件 `apps/phone` Gradle wrapper，未裹进 1127 改动＝1127 全部改动仍在工作树未提交） |
| 对应上游 | 1119 三份目标态设计稿；需求清单 §4；方案评估 D-01…D-10；实施方案 I-01…I-14 |

## 1. 验收范围与不覆盖

- **覆盖**：R-01…R-13 的文档清理、B1 插件描述符／目录包统一、B2 `ctx.runs`／`ctx.checkpoints`／结论与摘要卡／预算估算与提示／资产→Skill／目录预设管理／父字段退场、B3 协议三语与 schema 8；静态门禁、单元／集成、构建、冒烟、DOM 用例与两视口真机走查。
- **不覆盖（未执行或另批）**：LT-14 真模型端到端；在线 ComfyUI 真实出图像素；安装态（打包后）签名与升级；B4a／B4b／B5；多形态（Web／CLI／phone）实点；完整两视口下的全部既有设置页视觉走查。
- **基线事实**：开工前 `npm run typecheck`／`npm run build`／`npm run check:docs`／`npm run check:ai`／`node scripts/contract-snapshot.mjs --check` 通过；`npm test --workspaces --if-present` 在 desktop 套件 3 failed／1697 passed／1 skipped 后退出 1（日志 `tmp/baseline-test.log`）。
- **证据口径**：命令退出码、DOM 用例名称、截图文路径与几何读数、归档 md5 清单；未执行的验证臂不计入通过面。真机臂一律 `--user-data-dir` 临时档案（用完即删），正式档案与真实工作区 `D:\stores\dawn-forge` 未被触发重建也未被清档（现读：43 条目、无 2026-12-18 mtime 文件、`workspace.db.enc` md5 `be31906108eb…` 与开工前一致）。

## 2. 判据映射表

| AC | 关联需求 | 场景／前置条件 | 操作或命令 | 预期结果 | 实际结果 | 证据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AC-01 | R-01／D-02 | 文档清理完成 | `npm run check:docs`；核对 `docs/README.md` 与归档清单 | 现行索引只描述现存文档；五段门禁 RC 0；旧代冲突稿已归档并留 md5 | 门禁 RC 0；归档 314 件（MANIFEST 310 条）逐件 sha256＋md5＋字节复核 310/310 相符、合计 19,305,880 字节；首轮 12:42Z 现读 309 件已不在工作树，复测轮 13:14Z 复算为 129 gone／181 present（`apps/phone` 被外部批按恢复配方取回，见 §3.4 现态更正） | `tmp/1127-accept-npmgates.log`（12:41:51Z）；`tmp/1127-accept-archive-verify.mjs` 读数；归档根 `D:/code/_docs-archive-2026-12-18`；`docs` 现存 46 份 .md | 通过（措辞见 §4 D-1） |
| AC-02 | R-02 | 描述符目录与装配 | `node --test packages/harness-core/test/plugin-descriptor.test.ts`；计数复算 | 描述符键集≡`HARNESS_PLUGIN_IDS`；kind／trustTier／source 闭集；非法描述符与未知 patch 键 fail-closed；`ctx.plugins` 只读投影 | 包内 6 用例、host 面 4 用例均 RC 0；键集全等与 10 值 kind 闭集、5 枚空槽未入任何 bundle、`resolveAssembly` 零 issue 逐条命中 | `tmp/1127-accept-acrun.log`；`tmp/1127-accept-vitrun2.log`；用例名「描述符键集 ≡ HARNESS_PLUGIN_IDS…」「内核装配遇到描述符非法时 fail-closed：issues 带 plugin_failed」 | 通过 |
| AC-03 | R-03 | 目录包统一 | 迁移判据计数；`host/tests/main/skill-*.test.ts`；技能管理页两视口真机 | `skillPackages`／`reconcileSkillRoots` 0 残留；`ctx.packages` 聚合两 provider；`skill:*` DTO 12／5 键锁 | `skillPackages` 在 `host/src` 60 件 0 命中；`reconcileSkillRoots` 标识符生产面 0（首轮仅剩一处注释提名，差额轮已改写＝复测轮生产面自扫 0 命中，见 §4 D-2）；`ctx.packages` 聚合 6 处＋`attach` 一缝；12／5 键锁用例通过；真机技能管理页 8 枚目录包、UI 开关生效、换根后热更新自动出第二枚包 | `tmp/1127-accept-static8.log` 形制读数；`tmp/1127-accept-vitrun.log`（skill 三件 15 用例、`packages-service.test.ts` 7 用例）；`tmp/1127-accept-machine8.json` A／B／C 段；截图 `tmp/1127-accept-shots/skill-face8-1320x860.png`、`skill-face8-1024x700.png` | 通过（徽章臂见 §3.5） |
| AC-04 | R-04 | 调度服务 | `node --test packages/harness-agent/test/run-scheduler.test.ts`；host 面用例；真机桥取 limits | 迁移对照 10 条通过；默认 limits 1／3；`maxQueuedPerAccount=0` 合法；取消／切换级联；`agents:run-limits` 只读通道 | 12 用例 RC 0（迁移 1…10 全覆盖＋estimateBudget＋服务面）；默认 `{maxOccupiedPerAccount:1, maxQueuedPerAccount:3}`；0 值合法分支在位；host 2 用例（两缝同供＋cancelOwner 级联）RC 0；真机 `agents:run-limits` 返回 1／3 | `tmp/1127-accept-acrun.log`；`tmp/1127-accept-vitrun2.log`；`tmp/1127-accept-static3.log`；默认常量 `DEFAULT_RUN_LIMITS`@`packages/harness-agent/src/run-scheduler.ts:46`；0 值合法 `maxQueuedPerAccount`@`packages/harness-agent/src/run-scheduler.ts:42`；入队判定 `needsQueue`@`packages/harness-agent/src/run-scheduler.ts:188`；`tmp/1127-accept-machine2.json` 桥段 | 通过 |
| AC-05 | R-05 | 检查点 | 台账三件与重启恢复用例；provide 接线复算 | `ctx.checkpoints` 提供且与网关同实例；台账 v1／256 KiB／原子写不变；回填不带 `conclusion` | `checkpoints-service.test.ts` 5 用例＋`agent-long-task-ledger.test.ts` 5 用例 RC 0；`if (longTaskLedger) ctx.provide('checkpoints', longTaskLedger)` 在位；台账「v1 / 256 KiB / 5 状态」常量用例绿；台账 v1 字段闭集不含 conclusion（用例名点名） | `tmp/1127-accept-vitrun2.log`；`host/tests/main/harness-agent-host.ts` 提供点读数见 `tmp/1127-accept-static3.log` | 通过 |
| AC-06 | R-06 | 结论契约与折叠 | `node --test packages/harness-agent/test/long-task-tools.test.ts`；host 事件两件 | `conclusion` 接受／超长拒／非串拒／空归一；`SESSION_EVENT_KINDS` 14；折叠幂等＋终态不回退 | 3 用例（可选／≤200 trim／非串与超长拒）RC 0；`session-events-db` 11＋`session-events-retention` 9 用例 RC 0；折叠幂等与终态不回退、2000 条滚动裁剪、1 MiB 整批拒写逐条命中 | `tmp/1127-accept-acrun.log`；`tmp/1127-accept-vitrun2.log`；`tmp/1127-accept-static3.log`（`SESSION_EVENT_KINDS` 14 枚复算） | 通过 |
| AC-07 | R-06／FE-01 | 终态摘要卡 | `long-task-card-dom.test.tsx`；两视口走查 | 终态出摘要区、非终态不出、逐单元结论命中、无结论不占位、compact 不出；真机在视口内不溢出 | DOM 10 用例 RC 0；真机三态唯一帧：含结论 `finished=true／summary=true／concl=3／emptySpans=0`；无结论 `summary=true／concl=0／emptySpans=0`（不占位）；非终态 `summary=false`；两视口 `overflowX=false`。compact 态需运行中，本机不可进入 ⇒ 该子臂未执行 | `tmp/1127-accept-machine9.json` cards 段；截图 `ac07-with-conclusion-1320x860.png`（md5 `db20483e…`）／`-1024x700.png`（`476b743e…`）／`ac07-no-conclusion-1320x860.png`（`ba5df537…`）／`ac07-non-terminal-1320x860.png`（`ee16634d…`）；六帧 md5 互不相同 | 部分通过 |
| AC-08 | R-07 | 预算估算纯函数与 IPC | `packages/harness-agent/test/long-task.test.ts`；调用点计数；host handler 用例 | 估算两臂＋退化×3＋组合优先序通过；调用点 2 处；`exit_plan_mode` 预检不回归 | 8 用例 RC 0（可估算／越界／三种退化与优先序／不新增第五键）；`longTaskBudgetProblem(` 生产面＝定义 1 ＋调用 2：`longTaskBudgetProblem`@`packages/harness-agent/src/long-task.ts:153`、`longTaskBudgetProblem`@`host/src/main/harness-agent-host.ts:445`；台账预算预检在写事件前拒绝（ledger 用例） | `tmp/1127-accept-acrun.log`；`tmp/1127-accept-static9.log` PROD 段 | 通过 |
| AC-09 | R-07／FE-02 | composer 预算提示 | 新增 DOM 用例；两视口走查 | 三态提示正确；`problem` 非空仍可提交；退化只显上限；桥缺失不阻断 | DOM 9 用例 RC 0（含「估算失败静默不阻断」「竞态防抖」）；真机空输入 `state=limit／degraded=empty-input` 且只显上限一行「本预设预算 24 轮 × 1200 字/单元 = 28800 字符」；31,680 字后 `state=over`＋`is-over` 类＋problem 非空＋`sendDisabled=false`（两视口）；桥缺失臂由 DOM 用例覆盖；复测轮真机补臂：切两次会话后向 `.composer textarea` 真键入 23,650 字 → `state=over`＋problem「需 20 个交付单元，超过本预设的回合预算 18 轮」＋`sendDisabled=false`，预算行随落地会话预设刷新（18 轮 vs 24 轮），清空后回落 `limit／empty-input`（`tmp/1127-retest-d4c.json`） | `tmp/1127-accept-machine6.json` budget 段；截图 `budget-over6-1320x860.png`（`6c75aa91…`）／`budget-over6-1024x700.png`（`569cd498…`）；`tmp/1127-accept-vitrun2.log`；复测轮 `tmp/1127-retest-d4c.json`＋截图 `tmp/1127-retest-shots/d4c-over-composer-after-switch.png`（md5 `66756c46…`）／`d4c-cleared.png`（`1aab09b9…`） | 通过（D-4 定判见 §4：非产品缺陷） |
| AC-10 | R-08 | 资产→Skill | `check-agent-keywords.mjs`；`npm run check:ai`；计数复算；smoke；真机桥 | 37→29、`agents` 16→8、`agents:list` 15→7、active 32→24；8 枚角色 Skill 无 `tool`；在册 7 枚均 `longTask` | `check:ai` RC 0 且明文「扫描 11 = 内置 3 ∪ 角色 8…角色技能 8 枚无 tool、字段清单对账通过」；`HARNESS_PLUGIN_IDS` 29（5 枚空槽）；`packages/harness-agent/agents` 8 目录；真机 `agents:list` 7 枚全 `carrier:'dedicated'` 全带 `longTask`；内核行 `plugins:24／active:24／issues:[]`；smoke RC 0；技能桥 8 枚 id＝character…weapon 且 `customWithTool=0` | `tmp/1127-accept-npmgates.log`；`tmp/1127-accept-machine2.json` 桥段；`tmp/1127-accept-machine7.json` B 段；`tmp/1127-accept-smoke.log`；真机 `agents:list` 出口证另见 §3.3 | 通过 |
| AC-11 | R-09 | 目录预设管理 | `preset:*` IPC 单测／桥接对齐；设置页 DOM；真机信任闭环 | 6 通道、DTO 键集与桥接逐键一致；确认／撤销写审计；坏包原因展示；内置不可启停 | 6 通道与三侧桥接逐键在位（`presetListPackages`@`packages/harness-protocol/src/desktop-ipc.ts:816-821`、preload、services）；`preset-ipc` 3＋`preset-packages-host` 2＋`preset-packages-dom` 3＋`settings-agent-presets-dom` 15 用例 RC 0；真机 pass-4 闭环：根 `user:false:3`→UI 开关→`user:true:3`、无脚本包直接启用、含 js 包弹 `preset-trust-dialog`→确认→行 `switch=true／revoke=true`→撤销→`switch=false／revoke=false`、坏包原因「kind 必须是 agent（预设目录包）」；审计写入已实现并接线：`confirmation`@`packages/harness-agent/src/preset-fs.ts:717-723`（确认）与 `confirmation`@`packages/harness-agent/src/preset-fs.ts:735-741`（撤销），宿主适配 `ctx.audit`@`host/src/main/harness-agent-host.ts:793-801`。C 档补测（14:19Z）：真机 `harness-audit.jsonl` 的 `presets.trust` 行键集已含 `presetId`，抽掉第三腿转写行即退化为四键＝审计臂已闭合，见 §3.5 与 §4 D-3。 | `tmp/1127-accept-machine4.json` presetTrust 段；截图 `preset-rows4-1320x860.png`／`preset-trusted4-1320x860.png`／`preset-trust-dialog.png`；`tmp/1127-accept-vitrun.log`；C 档补臂 `tmp/live-trust-arm3.log`／`tmp/live-trust-control.log` | 部分通过（判定属首轮＋复测轮；该子臂已由 C 档补测闭合＝改判待验收方复核） |
| AC-12 | R-10 | 父字段退场 | 生产面计数；相关测试负向断言 | `parentRunId`／`dispatchedByRunId`／`listAgentRunsByParent` 生产面 0；`SCHEMA_VERSION` 7 阶段仍无父键读写 | `host/src` 60 件＋`apps/desktop/src` 158 件三键各 0 命中；`packages/*` 13 命中全部落在 `packages/harness-agent/test/executor.test.ts` 与 `free-create-chain.test.ts` 的负向断言＝预期形态 | `tmp/1127-accept-static8.log` CENSUS 段 | 通过 |
| AC-13 | R-10 | schema 8 | `workspace-db-schema.test.ts`；键计数 | `SCHEMA_VERSION=8`；`parent_run_id` 与 `idx_agent_runs_parent` 0；表数 10；旧库隔离重建用例通过 | `SCHEMA_VERSION=8`；两键 0 命中；建表 10 张唯一（workspaces…session_events）；`workspace-db-rebuild.test.ts` 17 用例＋schema 3＋parent 3 RC 0 | `tmp/1127-accept-static8.log` SCHEMA 段；`tmp/1127-accept-vitrun.log` storage 四件 25 用例 | 通过 |
| AC-14 | R-11 | 三语与口径 | `locale-surface-retired.test.ts`；locale 目录复算；`check:docs`／`check:ai` | `APP_LOCALES` 3 值且退场锁翻正；`AGENTS.md` 五计数 24／29／5／23／24；MCP 快照不变 | locale 目录实存 3（en-US／ko-KR／zh-CN）；退场锁 6 用例 RC 0；`AGENTS.md` 计数行现读为「以 24 个插件实现由内核装配（编译期清单 29 个 id，其余 5 个已声明未实现；生产 desktop profile 23 个…」；契约快照一致 RC 0 | `tmp/1127-accept-vitrun.log`；`tmp/1127-accept-npmgates.log`；`tmp/1127-accept-static3.log` G4 段 | 通过 |
| AC-15 | R-12 | 基线 3 红 | 三个原失败用例改签／修复后定向复跑 | `agent-long-task-progress`／`agent-turn-leg`／`harness-plugin-history-leg` 通过；改前失败读数保留 | 定向 8 件 87 用例 RC 0，三枚原红文件逐一点名通过（progress 6／history-leg 7／turn-leg 在列）；改前基线 3 failed／1697 passed／1 skipped 保留在 `tmp/baseline-test.log` 与 `tmp/1127-baseline.md` | `tmp/1127-accept-focus-b.log`；`tmp/1127-baseline.md` | 通过 |
| AC-16 | R-12 | 全量门禁 | `npm run typecheck`；`npm test --workspaces --if-present`；`npm run build`；`npm run smoke:desktop` | 四命令 RC 0；无残留进程／插件装配计数符合 24（B2 后） | 四条同轮 RC 0（12:41:54—12:42:45Z）：typecheck／test＝175 files、1678 passed＋1 skipped，另 harness-agent 130、harness-core 18、harness-llm 42 全绿／build 三段 built in 1.92s·33ms·4.58s／smoke PASS；残留 electron 进程 0；真机与冒烟装配计数 `plugins:24／active:24` | `tmp/1127-accept-npmgates.log`＋`tmp/1127-accept-npmgates.json`；全量原始输出 `tmp/1127-accept-npmtest-full.log`；进程读数 tasklist 行数 0 与 PowerShell 计数 0。复测轮（13:13—13:15Z，HEAD `1f7ca90`／porcelain 309）四条同轮 RC 0，全量用例 1680 passed＋1 skipped／175 files（较首轮 +2＝差额轮新增两例），三包 `node --test` 130／18／42 全 0 失败（`tmp/1127-retest-gates.log`＋`tmp/1127-retest-fulltest.log`） | 通过 |
| AC-17 | R-01／R-11 | 静态门禁与契约 | `npm run check:docs`；`npm run check:ai`；`node scripts/contract-snapshot.mjs --check`；`node scripts/check-package-boundaries.mjs` | 全部 RC 0；契约快照一致；包边界 8 条通过 | 四条 RC 0；`check:docs` 实为四段链（five-piece→doc-refs→package-boundaries→agent-keywords）；边界脚本口径＝六层依赖矩阵＋秩＋全图环检测（非「8 条」，见 §4 D-1）；MCP 快照 4 工具 sha256 `4bff648958c6…`、`skills.list` 11 字段 sha256 `5e6eb34f8caa…` | `tmp/1127-accept-npmgates.log`；`tmp/1127-accept-gates2.log`（同轮第二取）；`scripts/check-package-boundaries.mjs` 结构读数 `tmp/1127-accept-static3.log` H6 段 | 通过（预期列措辞待改） |
| AC-18 | R-13 | 未执行面与归档 | 核对本件 §3／§4；归档清单 | 真模型／在线出图／安装态等明确未执行；归档逐件 md5 可复核；无计划写成实测 | §3.5 登记八臂、其中「预设信任审计行落库读数」已由 C 档补测转实测＝现余七臂未执行且未计入通过面；归档 310/310 md5＋sha256 可复核；本件全部通过项均带当轮实测读数，无「计划即结论」 | 本件 §3.5；`tmp/1127-accept.md` | 通过 |

## 3. 分层结果

### 3.1 静态检查与门禁（首轮，同轮 HEAD `bd1ab89`／porcelain 488；复测轮八闸见 §3.6）

| 时刻（UTC） | 命令 | RC | 关键输出 |
| --- | --- | --- | --- |
| 12:41:38 | `npm run typecheck` | 0 | 各 workspace `tsc --noEmit` 静默通过（无 error TS 行） |
| 12:41:51 | `npm run check:docs` | 0 | 五件套 6 目录 × 5 文档；文档引用 31 份、死路径 0、简写锚 0；智能体词表 7 条／7 枚 |
| 12:41:52 | `npm run check:ai` | 0 | 7 份 AGENT.md＋内置技能 11＝内置 3 ∪ 角色 8，角色技能 8 枚无 tool |
| 12:41:53 | `node scripts/check-package-boundaries.mjs` | 0 | 六层依赖矩阵、秩与全图环检测通过；渲染层与 core 无模板直连 |
| 12:41:53 | `node scripts/contract-snapshot.mjs --check` | 0 | MCP 契约快照一致（4 工具；`skills.list` 11 字段） |

- 第二轮独立取数（同轮稍后，`tmp/1127-accept-gates2.log`）：`check:ai`／`check-package-boundaries`／`contract-snapshot --check` 三条 RC 0，与上表一致。
- 探针自曝：同脚本另两条 RC=1 是我造命令错误（仓根无 `tsconfig.json`、无 `scripts/check-docs.mjs`），不构成产品读数，已由 §3.1 字面命令取代（登记 §4 D-5）。

### 3.2 单元／集成验证

- 定向 vitest（`apps/desktop` 的 `node`／`dom` project，日志 `tmp/1127-accept-vitrun.log`＋`tmp/1127-accept-vitrun2.log`，全部 RC 0）：
  - `plugin-descriptor.test.ts`（host 面 4）＋`packages/harness-core/test/plugin-descriptor.test.ts`（node --test 6）→ AC-02。
  - `agent-runs-service.test.ts` 2、`run-scheduler.test.ts` 12 → AC-04；`checkpoints-service.test.ts` 5、`agent-long-task-ledger.test.ts` 5 → AC-05。
  - `session-events-db.test.ts` 11、`session-events-retention.test.ts` 9、`long-task-tools.test.ts` 3 → AC-06；`long-task.test.ts` 8 → AC-08。
  - `skill-roots-reconcile` 4、`skill-symlink-escape` 2、`skill-packages` 9、`packages-service.test.ts` 7（含 12 键／5 键投影具名用例）→ AC-03。
  - `preset-ipc` 3、`preset-packages-host` 2、`preset-packages-dom` 3、`settings-agent-presets-dom` 15 → AC-11。
  - `workspace-db-rebuild` 17、`workspace-db-parent` 3、`workspace-db-schema` 3、`harness-agent-dispatch` 2 → AC-12／AC-13；`locale-surface-retired` 6 → AC-14。
  - DOM 面 `long-task-card-dom` 10、`composer-budget-hint-dom` 9（含「估算失败：静默无提示、不崩、不阻断提交」两臂与「防抖与竞态」臂）→ AC-07／AC-09。
- AC-15 对照：改前 3 failed／1697 passed／1 skipped（`tmp/baseline-test.log`）→ 改后定向 `tmp/1127-accept-focus-b.log` 8 files／87 passed，其中 `agent-long-task-progress.test.ts (6)`、`harness-plugin-history-leg.test.ts (7)`、`agent-turn-leg.test.ts` 全部通过。
- 全量 `npm test --workspaces --if-present`：RC 0；desktop 175 files／1678 passed＋1 skipped；harness-agent 130／130、harness-core 18／18、harness-llm 42／42（`tmp/1127-accept-npmtest-full.log`）。复测轮 13:13:29Z 重跑：RC 0，`Test Files 175 passed (175)`、`Tests 1680 passed＋1 skipped (1681)`（较首轮 +2＝差额轮在 `host/tests/main/preset-packages-host.test.ts` 新增两例），三包 `node --test` 汇总 `ℹ tests 130／18／42`、`fail 0`（`tmp/1127-retest-fulltest.log`）。

### 3.3 构建、冒烟与真机走查

- `npm run build` RC 0（12:42:34Z 起，三段产物 `built in 1.92s ／ 33ms ／ 4.58s`）；`npm run smoke:desktop` RC 0，尾行「PASS：启动、插件装配、界面加载与退出顺序均符合预期。」（`tmp/1127-accept-npmgates.log`）。
- 自起 dev 打桥（临时档案，smoke 不碰 `agents:list`）出口证：信封 `data.agents` **count=7**，逐枚 `carrier:'dedicated'` 且带 `longTask`；`plugins/active` 读数 `{"state":"running","plugins":24,"active":24,…}` 且 `"issues":[]`；`agents:run-limits` = 1／3。
- 定点走查（1320×860／1024×700，`Input.dispatchMouseEvent` 真点、`Emulation.setDeviceMetricsOverride` 换档）：
  - 终态摘要卡：三态六帧唯一命名，几何 `cardRect 910×217`、`overflowX=false`；无结论会话结论节点为 0（不占位），非终态摘要区未挂载。
  - 预算提示：`limit／degraded=empty-input` → `over`（31,680 字 > 28,800 上限）两视口同读，`sendDisabled=false`＝越界不阻断提交。
  - Agent 预设面：`agent-preset-grid` ＋ 7 枚 `agent-preset-row-*`（含 name／key／desc／shape／set-default 六位，共 43 个可见 testid 元素），两视口 `overflowX=false`；目录包面 pass-4 走通根开关→启用→信任确认→撤销全环。
  - 技能管理面：8 枚 `skill-package-custom-*`（组头计数 8）、1024×700 行数与几何一致、UI 开关落 `is-off`＋桥读 `enabled:false`、换根重开后写入第二枚包触发重载 1→2 行。
  - 座位下拉：两视口均恰 **7 项**（剧本统筹／分镜统筹／原画／网店运营／视频博主／广告创意／小说创作），截图 `seat-menu6-1320x860.png`／`seat-menu6-1024x700.png`。
- 截图目录：`tmp/1127-accept-shots/`（收口 12:50:44Z 现读 50 张 PNG／48 枚唯一 md5，共 8,051,610 字节）。仅两枚跨批重复且逐字节相同（`card--1024x700.png`＝`card2--1024x700.png`、`preset-packages-1024x700.png`＝`presets-face8-1024x700.png`）＝同状态可复算，其余各帧唯一；本批判据帧：`ac07-with-conclusion-1320x860.png`（`db20483e`）／`-1024x700.png`（`476b743e`）、`ac07-no-conclusion-1320x860.png`（`ba5df537`）、`ac07-non-terminal-1320x860.png`（`ee16634d`）、`budget-over6-1320x860.png`（`6c75aa91`）、`seat-menu6-1320x860.png`（`b97a7672`）、`skill-face8-1320x860.png`（`aec05a07`）／`-1024x700.png`（`44ae6934`）、`presets-face8-1320x860.png`（`d7838db4`）。

### 3.4 归档清单（D-02）

- 归档根：`D:/code/_docs-archive-2026-12-18`（314 件：310 归档件＋`MANIFEST.md`／`MANIFEST.tsv`／`MANIFEST.sha256`／1 份脚本）。
- 顶层分布：`apps` 目录 180 件（旧 phone 演示客户端与设计）、`design` 目录 39 件（2026-11-27 v0.2.0 旧桌面设计稿）、`docs` 目录 91 件、根级文档 4 件。
- 逐件复核：按 `MANIFEST.tsv`（`relpath | reason | bytes | sha256 | md5 | last commit`，311 行含表头）对每件重算三值，**310 件全等、0 失配、0 缺失**，累计 19,305,880 字节。
- 工作树侧（首轮 12:42Z）：310 条归档路径中 309 条已不在盘，仅 `docs/README.md` 仍存在（本批重写，旧快照留档）＝退场可复核。
- **现态更正（复测轮 13:14Z 复算）**：同一条 `MANIFEST.tsv` 逐路径 `existsSync` 复扫，结果变为 **129 gone／181 present**，present 的顶层分布是 `apps` 180 件＋`docs` 1 件。原因是外部批按归档登记里的恢复配方把移动端取回盘（`bd1ab89`@`docs/ARCHIVE-REGISTER.md:47` 那条 `git checkout` 命令），`apps/phone` 在 HEAD 已被跟踪 184 件（`bd1ab89` 时点 180 件）。归档件的三值指纹仍逐件全等（310/310），故本项判定不受影响；但「已归档＝已退场」在现树不成立，且归档登记的移动端行（第 25 行）仍写「`apps/phone/`（180 已跟踪）」为已归档、盘上却是 185 件＝文档与现状冲突，已按 §4 现态更正条回报 Leader 与文档所有者，不由验收棒代改。
- 门禁调整：`check:docs` 由五段降为四段（news 文案闸随 news 层退场）；`docs/README.md` 重建后 `check:docs` RC 0（§3.1）。

### 3.5 未执行／未覆盖

| 项 | 状态 | 说明 |
| --- | --- | --- |
| LT-14 真模型长任务端到端 | 未执行 | 本机无真实模型端点与密钥；不以 mock／DOM 冒充。结论链的运行态产出未取证 |
| 在线 ComfyUI 出图与像素比对 | 未执行 | 本机无在线引擎；图像能力变更不在本批核心路径 |
| 安装态（打包）签名／升级／权限 | 未执行 | 本批只跑开发构建与冒烟；不伪造安装态证据 |
| 正式档案 `SCHEMA_VERSION` 7→8 隔离重建与真实工作区会话可见性 | 未执行 | 依用户边界不碰 `D:\stores\dawn-forge`、不清档；真机臂全部走临时档案（用完即删） |
| 摘要卡 compact 态（运行中卡片不渲染摘要区） | 未执行 | 该分支只在 `running && longTask?.known` 下渲染，本机无模型跑动不可进入；未用 DOM 用例冒充真机运行态 |
| `skill-hot-updated`「已更新」徽章可见性 | 未执行 | 徽章 2,400 ms 自清，采样时刻已消退；热更新 reload 本身已证（行数 1→2） |
| 预设信任审计行落库读数 | 已实测（C 档补测轮） | 差额轮只把 host 侧转写键集钉成锁（`presets.trust`@`host/tests/main/preset-packages-host.test.ts:211`），落库读数仍未取——首轮失败原因是写侧只落文件、stdout 无 `[audit]` 行可采。C 档补臂：起正式构建＋临时档案（只拷 `Local State`＋`auth.bin`），走 renderer 桥 `presetConfirmTrust` 后直读 `<userData>/harness-audit.jsonl` ⇒ 新增 1 行键集 `["client","confirmation","presetId","time","tool"]`、`presetId="agent-live"`、`confirmation="allowed"`；对照臂抽掉 `toAppEntry` 的 `presetId` 转写行并重建，同一场景行退化为四键（`presetId` 缺位）＝归因确由第三腿承载。读数臂 `tmp/live-trust-arm.mjs`／对照臂 `tmp/live-trust-control.mjs`，日志 `tmp/live-trust-arm3.log`／`tmp/live-trust-control.log`；真实档案只读未写 |
| 完整两视口全量设置页走查 | 未执行／按实际收窄 | 仅对本批改动的摘要卡、预算位、Agent 预设面、技能包面定点走查；其余设置页保持既有记录 |

### 3.6 复测轮：差额后现树的八条门禁（同轮 HEAD `1f7ca90`／porcelain 309）

| 时刻（UTC） | 命令 | RC | 关键输出 |
| --- | --- | --- | --- |
| 13:13:17 | `npm run typecheck` | 0 | 各 workspace `tsc --noEmit` 静默通过 |
| 13:13:29 | `npm test --workspaces --if-present` | 0 | 175 files／1680 passed＋1 skipped；130／18／42 全绿 |
| 13:14:11 | `npm run build` | 0 | 三段 `built in 1.80s／28ms／4.29s` |
| 13:14:21 | `npm run check:docs` | 0 | 五件套 6 目录 × 5 文档；文档引用 31 份、死路径 0、简写锚 0；词表 7 条／7 枚 |
| 13:14:23 | `npm run check:ai` | 0 | 7 份 AGENT.md＋内置技能；`AGENT_PRESET_MANIFEST` 7 条通过 |
| 13:14:24 | `node scripts/contract-snapshot.mjs --check` | 0 | MCP 快照一致（4 工具；`skills.list` 11 字段） |
| 13:14:24 | `node scripts/check-package-boundaries.mjs` | 0 | 六层矩阵＋秩＋全图环检测通过 |
| 13:14:25 | `npm run smoke:desktop` | 0 | 尾行「PASS：启动、插件装配、界面加载与退出顺序均符合预期」；同轮 `llmTest` 返回 `unauthorized`（本机无密钥＝预期） |

- 取数方式：`tmp/1127-retest-gates.sh` 顺序执行，RC 紧跟命令取 `$?`，逐条打印时刻＋HEAD＋porcelain（日志 `tmp/1127-retest-gates.log`）。八条之间树未动（HEAD／porcelain 读数一致），故同轮成立。
- `check:docs` 链尾的 `node scripts/check-agent-keywords.mjs` 另作单跑复测：RC 0（首轮我曾把 RC 读成管道尾命令的退出码，故换重定向复取＝§4 D-5 补记）。仓内无 `check:agent-keywords` 这条 npm script，聚合入口只有 `check:docs` 与 `check:ai`。

## 4. 缺陷与复验

- **D-1（本批引入·文档措辞）**：本件预期列「五段门禁」（AC-01）与「包边界 8 条」（AC-17）与现状不符——`check:docs` 现为四段链，边界脚本口径是六层矩阵＋秩＋全图环检测。已在本件按实测改写，建议实施方在 `docs/ARCHIVE-REGISTER.md`／需求清单同口径核对一次。非阻塞。
- **D-2（本批引入·注释残留）**：首轮现读时 `reconcileSkillRoots` 标识符已退场，但 `packages/harness-skill/src/skill-provider.ts` 第 160—162 行注释仍以旧名解释日志形制。**复测轮已坐实修复**：13:14Z Node 自扫（340 件生产面＋23 件测试面＋docs 全目录）得 `reconcileSkillRoots` 与 `skillPackages` 的**生产面 0 命中**（前者另有测试注释 1 处、docs 2 处，后者 docs 2 处，均为叙述性提及而非在盘标识符）；注释已改写为描述对账日志本身（`reconcileLog`@`packages/harness-skill/src/skill-provider.ts:164` 起），新残留是测试侧注释提名 `reconcileAll`（中性、非旧标识符）。D-2 关闭。
- **D-3（本批引入·可归因性缺陷，已随 1127 C 档闭环）**：登记时点的现状是 `presets.trust` 审计行只转写 `time`／`client`／`tool`／`confirmation` 四键（宿主适配 `ctx.audit`@`host/src/main/harness-agent-host.ts:793-801`），`preset-fs.ts` 传入的 `presetId` 被逐键白名单丢弃（provider 侧实发 `presetId`@`packages/harness-agent/src/preset-fs.ts:721`）——`HarnessAuditEntry` 当时闭集 8 键（`packages/harness-runtime/src/contracts.ts`）无 `presetId`，结果审计行**无法归因到具体预设包**。差额轮先把转写键集钉成锁：`presets.trust`@`host/tests/main/preset-packages-host.test.ts:211` 走真实宿主适配器（`mountTrustPackage`@`host/tests/main/preset-packages-host.test.ts:318` 调生产 `createAgentHostPlugins`），它**不是恒真断言**（同文件 :223 的 denied 行用例另锁一路），故扩闭键必被逼出显式改判。用户 2026-12-18 拍板 C 档并按「三腿闭环」落码后：两处声明增可选 `presetId`（字段只增不删、不开自由文本位、缺键不写空串），生产写链的三处逐键转写（宿主适配器 → `toAppEntry` → 落盘白名单）全部列出该键，四键锁翻正为五键锁并逐腿带注入红证；真机读数臂已取（§3.5：现态行带 `presetId`，抽掉第三腿即退化为四键）。契约面写在 `docs/CONTRACTS.md`「预设信任审计行的归因位」条；台账 §3 的原挂账表行已随收口删除。D-3 关闭。
- **D-4（复测轮定判＝非产品缺陷，撤案）**：首轮疑点是 pass-9 切会话后输入 42,274 字而预算提示仍 `state=limit／degraded=empty-input`。定判过程（临时档案 `--user-data-dir`，用后即删并核残留）：
  - 根因＝**探针取错节点**。切会话后页面有两枚可见 `textarea`，`querySelectorAll('textarea')[0]` 是消息流里的计划编辑器（placeholder「# 计划标题…」，`closest('.composer')` 为 false），composer 本体是第二枚；首轮与复测第一轮（`tmp/1127-retest-d4.mjs` 的 B／C／D 臂）都写在错误节点上，那三臂读数作废。
  - 正确节点复测（`tmp/1127-retest-d4c.mjs`，13:21Z）：切两次会话后点进 `.composer textarea`、走 `Input.insertText` 真键入到 23,650 字 ⇒ 提示逐档刷新 `limit／empty-input` → `estimate`（预计 21,500 字 ≈ 18 单元）→ **`over`**，problem 行「预计总量 23650 字符按每单元约 1200 字需 20 个交付单元，超过本预设的回合预算 18 轮…」，`sendDisabled=false`（＝越界只提示不阻断，符合契约）；预算行本身也从落地前的 24 轮档变为落地会话的 18 轮档 ⇒ 跨会话不粘滞。真 Ctrl+A＋Backspace 清空后回落 `limit／empty-input`。截图 `d4c-over-composer-after-switch.png`（`66756c46…`）与 `d4c-cleared.png`（`1aab09b9…`）md5 互异＝非同一帧。
  - 对差额轮 jsdom 声称的复核（同一条棒的两臂，节点正确）：直赋 `ta.value` ＋ `new Event('input')` 确实**冻结**（domLen 24,000／state 仍 `limit／empty-input`）＝jsdom 结论在真机同形；换 React 兼容的 native setter ＋ `InputEvent` 则立刻 `over`。⇒ 冻结是**写值形制**造成的（React 19 跟踪 value，绕过原生 setter 不触发 onChange），产品输入路径不可达，因此不是缺陷。判据代码位：`budgetKey`@`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx:318` 以 `presetId＋value` 作键、`budgetState`@`apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx:685` 由 `problem` 判 `over`。
  - 结论：不写 P1、不派修复；改记为**验收棒探针缺陷**（选择器未限定 `.composer`），与 §4 D-5 同族，后续任何预算面复测必须用 `document.querySelector('.composer textarea')`。
- **D-5（验收棒自曝·探针缺陷）**：`tmp/1127-accept-gates2.mjs` 两条 RC=1 是我写错命令（仓根无 `tsconfig.json`、无 `scripts/check-docs.mjs`）；pass-5／6／7 早期「技能包面 UI 0 行」是设置入口选择器未命中（`button` 文本「设置」在图标按钮上 `innerText` 为空），pass-8 改用 `button.rail-user-action` 后全部读数正常；pass-4 的 `restore.presetRootOff:false` 是临时档案内 `presetSetRoot(..., path:"")` 被拒，档案随即删除，不影响判据。
- **差额轮独立复核（N-1…N-5，13:13—13:22Z 现读；判据全部走 Node 自扫而非 `git grep`，因未跟踪件不在 `git grep` 覆盖面）**：
  - **N-1 相符**：`payloadRequired`@`packages/harness-agent/agents/storyboard/AGENT.md:59` 现文已改为按 `payloadRequired` 表述，且调用链逐点现读成立——`validateInput`@`packages/harness-agent/src/executor.ts:194` 定义、`validateInput`@`packages/harness-agent/src/run-scheduler.ts:184` 由 `submit`（同文件 :167 起）在入队前调用、`runs`@`host/src/main/harness-agent-host.ts:852` 提供、`agent-ipc` 的 `agents:run` 调 `runs().submit`。补一条精度：执行侧抛的是 `PAYLOAD_REQUIRED_ERROR`@`packages/harness-agent/src/executor.ts:196`（`AgentError('invalid_arguments', …)`），全仓 648 件扫描 **0 处**叫 `agent_payload_required` 的标识符＝此前口头流传的错误码名不存在，`docs/CONTRACTS.md` 第 211 行的写法才是实测形制。
  - **N-2 相符**：七枚预设 `AGENT.md` 逐文件扫（`scanned=7`：storyboard／script／artist／retail-ops／video-blogger／ad-creative／novelist），「默认形态」与 `AGENT_RUN_MODE_SPECS` 各 **0 命中**；全仓 71 份 .md 里该符号只剩 `docs/ARCHIVE-P0-LEGACY-AGENT-ARTIFACTS.md` 与 `docs/ARCHIVE-MANIFEST.md` 两条归档登记；`packages/harness-agent/src/run-modes.ts` 盘上不存在。
  - **N-3 相符（C 档后已闭环）**：登记时点 `host/tests/main/preset-packages-host.test.ts` 现读 252 行／4 例；该件现为 370 行／6 例（裸 `test(` 计数会把 `.test(` 的正则调用算进来＝我踩过的形制坑，该文件实际用 `it(`）。差额轮新增的两例现位于 :211（转写键集锁）与 :223（denied 行锁），C 档再补两例：:240（落盘白名单腿＋缺键旧行形状）与 :271（`audit-jsonl` 插件腿转写锁＋缺键不补空串）。断言本体非恒真：`trustRows`@`host/tests/main/preset-packages-host.test.ts:307` 只筛 `tool === 'presets.trust'`，:211 例用 `expect(Object.keys(rows[0]).sort())` 锁键集，且 `mountTrustPackage` 经生产 `createAgentHostPlugins` 挂载（审计是替身，转写腿是真的）＝转写腿少列一枚键即红。四键→五键的改判随用户 C 档授权落码，逐腿「删掉该腿转写行⇒恰 1 红」的注入双臂读数在 `tmp/inject-C2b.log`。
  - **N-4 相符**：`reconcileSkillRoots` 与 `skillPackages` 两个词形在 340 件生产面、23 件测试面均 **0 命中**（判据＝Node 自扫非注释行，覆盖面已打印；docs 面剩 2 处叙述性提及，见 D-2 与 §3.4）；`packages/harness-skill/src/skill-provider.ts` 第 161 行的旧注释已改写为描述对账日志本身。
  - **N-5 相符**：`docs/CONTRACTS.md` 该节现读逐行＝第 207 行声明可选位 `payloadRequired?: boolean`、第 208 行「仅在记录声明 `true` 时投影入描述符」、第 209 行「四份身份记录设 true，其余 3 条缺省」、第 210—211 行给执行侧抛错形制与生产调用点、第 212 行点名未声明的三员。枚数复算：声明 `payloadRequired`@`packages/harness-agent/src/identity.ts:267`（另 :322／:476／:534 共四枚记录），:645 那枚是投影条件句不计声明（按字面直扫得 5 行、按记录口径得 4 行）⇒ 7−4=3 与第 209 行逐字吻合；`payloadRequired`@`packages/harness-agent/test/payload-required.test.ts:48` 的中文措辞同为「四员记录…其余 3 条缺省」。
- **差额腿自报与实物对照**：其点名的 12 件落盘 md5 逐件复核 **12/12 吻合**（含 `storyboard`／`script`／`retail-ops`／`video-blogger`／`ad-creative`／`novelist` 六份 `AGENT.md`、两件测试、`docs/CONTRACTS.md`、`docs/VERSION-NEXT-BACKLOG.md`）；五个注入靶（`harness-agent-host.ts`、`workspace-db.ts`、`agent-ipc.ts`、`run-scheduler.ts`、`executor.ts`）现读 md5 与其还原声称逐字节相同＝注入确已撤销；`tmp/1127-delta.md` 报「八闸 RC 全 0」与我 13:13—13:14Z 的独立复现一致（§3.6）。`tmp/1127-retest-numstat.mjs` 留读数。
- **现态更正（外部批，非 1127 改动）**：首轮登记的归档退场在现树被部分推翻——`apps/phone` 180 件已被恢复回盘（§3.4），`AGENTS.md` 的「旧 `apps/phone` 已归档」与归档登记的移动端行因此与现状不符。此面不由验收棒代改，已回报 Leader 转文档所有者处置；不影响 AC-01 的指纹复核结论。
- **基线 3 红定性**：属 1127 契约改签（事件谱／进度档位／插件历史腿）而非回归，改后定向 87 用例绿（AC-15）。
- **与自报对照**：B2／B3 自报「八闸 RC 0、vitest 1678 passed＋1 skipped」与盘一致；其「用例计数」与我在 `host/tests` 面的具名读数无冲突。未发现自报与实物不符项。差额腿自报「八闸 RC 0、用例 1678→1680」复测轮同样吻合（§3.6），其 N-1…N-5 五项声称经我独立读盘全部**相符**（见上），未发现虚报。

## 5. 结论与限制

- **结论：通过（定点验收，复测轮未改判）**。AC-01…AC-18 共 18 条：16 条通过、2 条部分通过（AC-07 缺 compact 运行态子臂、AC-11 缺审计落库读数＝后者已由 C 档补测闭合，改判待验收方复核），且通过项内仍有 §3.5 列明的未执行面按实登记（首轮八条，C 档补测「审计落库读数」一条后余七条）。首轮八条门禁与全量测试、构建、冒烟在同轮（HEAD `bd1ab89`／porcelain 488）全部 RC 0；**复测轮在差额后的现树（HEAD `1f7ca90`／porcelain 309）重跑同八条，仍全部 RC 0（§3.6）**，用例数 1678→1680 与差额腿自报相符。四处分叉的界面出口证（7 枚座位、24 装配、8 枚角色技能、信任闭环、越界不阻断）均为真机读数，且 D-4 定判补上「切会话后预算位随活动会话输入刷新」的真机正证据。
- **阻塞项**：无。复测轮后原残留三件，现余一件：§3.4 的归档退场被外部批部分复原＝文档与现状冲突，待文档所有者处置；D-2／D-3／D-4 已关闭（前者落码、D-3 随用户拍板的 C 档三腿转写＋真机读数闭环、后者定判为非缺陷）。
- **限制**：§3.5 现列七条未执行面（真模型端到端、在线出图、安装态、正式档案 v7→v8 隔离重建与真实工作区可见性、compact 运行态卡片、`skill-hot-updated` 徽章时刻、全量两视口设置页走查）均未取证，一律按实记为未执行，不计入通过面；原列第八条「预设信任审计行落库读数」已在 C 档补测轮（14:19—14:20Z，HEAD `eddd900` ＋ 本棒脏面）取到真机读数，改判为已实测，其对照臂读数同时证明归因由 `toAppEntry` 那一腿承载。
- **未提交声明**：本批纪律是不提交不推送，验收棒自身未执行任何 `git add`／commit／push／stash／checkout，只写本件与 `tmp/1127-accept*`／`tmp/1127-retest*`。首轮现读 HEAD `bd1ab89`、`git status --porcelain` 488 行（118 修改＋342 删除＋28 未跟踪），`git diff --numstat HEAD` 460 行合计 ＋2,841／−98,494。复测轮 13:26:03Z 现读：HEAD 已被外部批推到 `1f7ca90`（实测该提交只含 4 件 `apps/phone` Gradle wrapper，未裹进 1127 内容），porcelain **309 行＝119 修改＋162 删除＋28 未跟踪**，`git diff --numstat HEAD` **281 行合计 ＋2,944／−75,067**（首轮 −98,494 与本现读 −75,067 的差同向于 `apps/phone` 回盘：该目录在现 HEAD 已跟踪 184 件，不再计入删除行）；关键件逐条：`AGENTS.md` 43/44、`docs/README.md` 52/96、`docs/REQUIREMENTS.md` 108/405、`docs/CONTRACTS.md` 17/16、`docs/VERSION-NEXT-BACKLOG.md` 50/81、`host/src/main/harness-agent-host.ts` 76/32、`host/tests/main/preset-packages-host.test.ts` 107/6、`packages/harness-agent/agents/storyboard/AGENT.md` 6/6、`packages/harness-skill/src/skill-provider.ts` 43/17、`host/tests/main/skill-roots-reconcile.test.ts` 3/4、`packages/harness-agent/test/payload-required.test.ts` 5/5。**故本批 1127 全部改动仍在工作树未提交**，本件的八闸 RC／1680 用例／真机读数都属于「`1f7ca90` ＋ 309 行脏面」这一现态，提交后需按新 HEAD 复核门禁面。
