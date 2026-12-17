package com.soforge.mobile.feature.sheet

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.soforge.mobile.core.data.SoforgeRepository
import com.soforge.mobile.core.state.SoforgeUiState
import com.soforge.mobile.core.state.SoforgeUiStateHolder

/**
 * 12 型 Sheet 的分派体（§6.1 行 654 / §6.4 D 组；`SoforgeSheetHost.body` 的真实入参）。
 *
 * 这是「一个 `when(spec.type)` 的分派函数」——[SoforgeSheetHost] 的 `body` 形参就是为它留的口子，
 * 因此新增/删除 Sheet 都不需要改宿主文件（§6.1「同文件唯一写者」）。
 *
 * 穷尽性：[SheetType] 是闭集枚举，12 个分支逐一对应 `SheetType` 的声明序
 * （`approval` `modify` `artifact` `preset` `account` `pause` `policy` `env` `about`
 * `runinfo` `workspace` `reset`），与 `js/sheets.js` 的 `buildSheet()` 12 个 `case` 同数同序。
 * Kotlin 2.x 要求枚举 `when` 穷尽，故**不写 `else`**：将来加第 13 型时这里会编译失败，
 * 而不是静默走空态——这是刻意要的失败面（加 `else` 等于把漏接藏起来）。
 *
 * 三条落码口径（接线时现读 12 型签名，不是按 C 组回报背的）：
 * · **签名同形、类型有落差**：12 型都收 `uiState: SoforgeUiState`（数据快照），
 *   而本口按工单收 `SoforgeUiStateHolder`。故这里 `collect` 一次再把快照分发下去。
 *   实测 12 型**没有一处读 `uiState`**（全 `feature/sheet` 目录对 `uiState.` 的成员访问 0 命中，
 *   只在 KDoc 里说明「本型不消费」），所以这条订阅目前只为把类型对齐、并让未来的读点是活读数。
 *   快照随 `SoforgeUiState` 变化重组 Sheet 子树是安全的：Sheet 内的自持态
 *   （`ModifySheet` 的草稿、`EnvSheet` 的 `envTest`）都挂在 `remember` 上，重组不清零。
 * · **tall 不在这里给**：`tall = true` 由 `ArtifactSheet` / `PresetSheet` 自己传进
 *   `SheetScaffold`（§1.3 实测只有这两型 tall），分派层重复声明会变成两处真相。
 * · **不给共用空态兵底**（C2 点名的三型差异，逐型自查过）：
 *   `approval` / `modify` / `artifact` / `pause` / `runinfo` 五型是「数据到达后主体不存在 ⇒
 *   `LaunchedEffect` 里 `sheets.close()` + 渲染期 `return`」；`preset` 型只 `return` **不关层**；
 *   `account` / `policy` / `env` / `workspace` / `reset` / `about` 无主体 id，`about` 恒显示。
 *   套一层统一的「找不到就关层」会把 `preset` 的现态改成关层（与 C 组登记相反）。
 *
 * @param spec 当前 Sheet 描述（`type` + 可选 `id` / `focus`）；`id`/`focus` 由各型自己消费，
 *   分派层不解析、不校验（校验口径在 C 组各文件的实体查找里）。
 * @param sheets 同一个 holder：分派层把它传下去，屏内的开层/关层与
 *   [com.soforge.mobile.navigation.SoforgeNav] 的「进路由先关 Sheet」共用单实例。
 */
@Composable
fun SoforgeSheetBodies(
    spec: SheetSpec,
    repository: SoforgeRepository,
    uiState: SoforgeUiStateHolder,
    sheets: SoforgeSheetHolder,
    navController: NavHostController,
    modifier: Modifier = Modifier
) {
    val state: SoforgeUiState by uiState.state.collectAsStateWithLifecycle()

    when (spec.type) {
        // ---- 6 枚带主体的型（spec.id） ----
        SheetType.Approval -> ApprovalSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Modify -> ModifySheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Artifact -> ArtifactSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Preset -> PresetSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Pause -> PauseSheet(spec, repository, state, sheets, navController, modifier)
        // 枚举名 RunInfo（大写 I）与文件名 / 函数名 RuninfoSheet 不同形制，逐字对现盘
        SheetType.RunInfo -> RuninfoSheet(spec, repository, state, sheets, navController, modifier)

        // ---- 6 枚无主体的型（spec.id == null） ----
        SheetType.Account -> AccountSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Policy -> PolicySheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Env -> EnvSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Workspace -> WorkspaceSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.Reset -> ResetSheet(spec, repository, state, sheets, navController, modifier)
        SheetType.About -> AboutSheet(spec, repository, state, sheets, navController, modifier)
    }
}
