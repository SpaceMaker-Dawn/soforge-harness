# 1098 本批独立验收 · 证据与复现（测试验收棒）

- 被测对象：工作树 `HEAD=6be4725`（本批代码全部在未提交改动里，`git diff --cached` 恒 0 字节）
- 开工／终态树况：`git status --porcelain` 99 条 → 99 条；`packages/harness-agent/src/` 13 条 → 13 条
- `node -v` = **v24.21.0**（门禁要求 ≥ 24.16.0）
- 本棒写入面：仅 `docs/test-evidence/`（本文件、`1098-acceptance-probe.test.ts`、两枚截图）与
  `1098-…-方案验收.md` 表格的「实际／证据／状态」三列。未提交、未推送、未改任何 `.ts`／`.mjs`／闸门脚本／业务文档。

## 探针清单

| 件 | 用途 | 复现命令 |
| --- | --- | --- |
| `D:/tmp/acc1098/p1-ac09-ac10.mjs` | AC-09／AC-10 自跑（node 直读包内 `src/loop.ts`，不经 vitest 与实现棒夹具） | `node D:/tmp/acc1098/p1-ac09-ac10.mjs` |
| `1098-acceptance-probe.test.ts` | AC-11…AC-14 运行期三臂＋判别臂＋效力臂 | `cd apps/desktop && npx vitest run --config D:/tmp/acc1098/probe.vitest.config.mjs` |
| `D:/tmp/acc1098/probe.vitest.config.mjs` | 上述探针的仓外 vitest 配置（root 指仓根，include 只指本目录） | 同上 |
| `D:/tmp/acc1098/ui-main.cjs`＋`ui-launch.mjs` | 真机座位下拉（两视口）＋截图 | `SOFORGE_UI_SHOTDIR="$PWD/docs/test-evidence" node D:/tmp/acc1098/ui-launch.mjs` |
| `seat-1320x860.png`／`seat-1024x700.png` | 真机截图（菜单展开态） | 上一行产出 |

`1098-acceptance-probe.test.ts` **不在任何检查链内**：`apps/desktop/vitest.config.ts` 的 include 是
`tests/**`＋`host/tests/**`＋`core/tests/**`，本目录不被发现，故 `npm run test` 不会跑它（已核）。

## 关键读数（本棒自取，非实现棒自述）

- 编译期三臂：注前 `node packages/harness-agent/scripts/check.mjs` RC=0 → 注 `agent-character` RC=1
  「agent-retail-ops: 可调集含本角色禁调的预设: agent-character」→ 注 `agent-nope` RC=1「含不在册的预设」
  → 注合法成员 `agent-retail-ops` 到 `agent-script` RC=0（成员 25）→ 还原 RC=0（成员 24）。
  还原只用注前 `cp` 副本：`retail-ops.ts` md5 `9f23a903b95dcea31851fea7c8feed06`、`script.ts` md5
  `2c8dd46d11125dbbd447644cf8a56073`（注前注后逐字节吻合，未用 `git checkout`／`restore`／`stash`）。
- 能力面 census：12 员中声明非空 4 员＝并入 `dispatch_agent` 4 员；缺省／空数组均不并入。
- 面外拒止：`AgentError`／`invalid_arguments`／「工具不在能力面内：dispatch_agent」，发射位置
  `packages/harness-agent/src/loop.ts:174`，`callTool` 触达 0 次；对照臂（声明集合的 `agent-script`）触达管道。
- 宿主三层：`host/src/main/harness-agent-host.ts:277` 的集合拒止串、`packages/harness-agent/src/registry.ts:33`
  的「智能体不存在: 」（半角冒号，先于集合判定）、深度串「子运行不可再调起智能体（调度深度上限 1）」
  （同臂去掉 `dispatchedByRunId` 即放行）。
- 效力臂：子 runId `10e28463-b24e-4732-8652-d722ba1d7070`（当时 `queued`），父 runId
  `2d0f816f-45e9-497d-b06f-d3978589146e`（终态 `succeeded`），审计行 `{"client":"agent","tool":"agents.dispatch","runId":"10e28463-…"}`。
- 真机 UI（临时档案、未登录、无工作区）：两视口座位下拉各 14 项＝自动＋12 员＋直接生成，四枚新角色名为
  工程名（剧本统筹／分镜统筹／原画／网店运营 智能体）；`innerWidth×innerHeight` 现读 1320×860 与 1024×702，dpr 1.5。
- 收尾复跑（本文三列写完后）：`npm run check:docs` RC=0、`node scripts/check-ai-constraints.mjs` RC=0、
  `npm run build -w @soforge/desktop` RC=0（「✓ built in 3.75s」，产物 `apps/desktop/out/main/index.js` 13:12:50）、
  `git status --porcelain` 仍 99 条；`docs/test-evidence/` 在开工时即为整目录未跟踪（`?? docs/test-evidence/`），
  本棒新增件落在该目录内，故条数不变。

## 本棒新立的两条事实（不在实现棒自述里）

1. **族别禁集只在编译期**：把 `agent-retail-ops` 的 `callablePresets` 在内存里放宽到含 `agent-character`，
   运行期宿主调度支照放（子运行入队）。`VISUAL_FAMILY_PRESET_IDS` 零运行期消费者。绕开 `check.mjs` 的预设
   来源（目录化预设或第三方 `registerSource`）可使 P-1 不再拒——按未验证面登记，不是本批回归。
2. **FE-08 的扫面与措辞轴**：`apps/desktop/src/renderer/src`＋locales 现读 14 处「自动分派」类措辞，其中
   `apps/desktop/src/renderer/src/locales/zh-CN/workspace.json:212` 的 `autoHint`、`:217` 的 `badgeAuto`、
   `:233` 的 `restoreAuto` 是用户可见词条，属 1094 座位归属轴而非 1098 父子调起轴。FE-08 现文（零出现）与
   AC-17 的 grep 面（不含渲染层）都需按轴限定。
