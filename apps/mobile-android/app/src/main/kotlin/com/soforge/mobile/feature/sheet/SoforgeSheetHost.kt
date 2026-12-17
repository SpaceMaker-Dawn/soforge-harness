package com.soforge.mobile.feature.sheet

import androidx.activity.compose.BackHandler
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import com.soforge.mobile.R
import com.soforge.mobile.core.designsystem.component.EmptyState
import com.soforge.mobile.core.designsystem.component.SheetScaffold
import com.soforge.mobile.core.designsystem.theme.SoforgeTheme

/**
 * Sheet 宿主（§2.5 决策 / §6.1 行 654 / §9 Q-02）。
 *
 * 签名按规格字面：`SoforgeSheetHost(visible: Boolean, spec: SheetSpec)` + 清态回调。
 * 三条落码口径：
 * · **单实例覆盖层**：`spec` 变化只换内容，`ModalBottomSheet` 不重建——这正是 Q-02 要保住的
 *   「Sheet 退场不重建底层屏滚动 / 输入焦点」（蓝本 `js/core.js:350-364` 的 `renderSheet({keep})`）。
 * · **`skipPartiallyExpanded = true`**：否则 Material3 的半展开档会把 [SheetScaffold] 自己算的
 *   91% / 92% 高度吃掉（RISK-09 的两半，缺一半就白设）。
 * · **`containerColor = Transparent` + `dragHandle = null`**：底板、圆角、`border-top` 发丝线、
 *   `.sheet-grip` 都由 [SheetScaffold] 画（styles-pages.css:26-34），这里再画一层会出现
 *   双重圆角 / 双把手。遮罩色取 `colors.backdrop`（`--backdrop` 实测 dark `rgba(0,0,0,0.64)`
 *   / light `rgba(12,18,13,0.44)`，styles.css:88 / :148）——原型的 `backdrop-filter: blur(2px)`
 *   不移植（§7 RISK-07 近似口径）。
 *
 * 返回语义（RISK-10）：`BackHandler(enabled = open)` 让系统返回键**先关 Sheet**，
 * 与 js 的 `goBack()`（`js/core.js:330-332`）一致；栈的弹出交给
 * [com.soforge.mobile.navigation.SoforgeNav.goBack]（它在 Sheet 不可见时才 `popBackStack`）。
 * 注意 `ModalBottomSheet` 自身也会吃返回事件——`onDismissRequest` 与本 `BackHandler` 都指向
 * 同一个 [onDismiss]，所以两条路径的终态相同（不会出现「按返回键只关了一半」）。
 *
 * @param body 12 型的分派口。**A 组只给占位体**：C 组把 12 个 `XxxSheet.kt` 写完后，
 *   由接线那一棒新增 `SoforgeSheetBodies.kt`（一个 `when(spec.type)` 的分派函数）并从
 *   `MainActivity` 传进来——本文件不因新增 Sheet 而改动（§6.1「同文件唯一写者」）。
 *   分派表须逐型给 [SheetScaffold] 的 `tall`：实测**只有 `artifact` 与 `preset` 两型是 tall**
 *   （`js/sheets.js:79` / `:101` 的 `tall: true`），其余 10 枚常规档——别按直觉给审批卡加高。
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SoforgeSheetHost(
    visible: Boolean,
    spec: SheetSpec?,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    body: @Composable (SheetSpec) -> Unit = { placeholder -> SheetBodyPlaceholder(placeholder, onDismiss) }
) {
    val open = visible && spec != null
    BackHandler(enabled = open) { onDismiss() }
    // 判空写成两个原语而不是取 `open`：`!open` 推不出 `spec != null`，Smart cast 需要这里直接读 spec。
    if (!visible || spec == null) return

    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        modifier = modifier,
        sheetState = sheetState,
        shape = SoforgeTheme.shapes.sheet,
        containerColor = Color.Transparent,
        scrimColor = SoforgeTheme.colors.backdrop,
        dragHandle = null
    ) {
        body(spec)
    }
}

/**
 * 占位体：证明「宿主可达 + [SheetScaffold] 在覆盖层里可用」，不含任何 12 型的正文
 * （§6.1「有壳无肉」）。真分派落地后本函数即失去调用点，随接线那一棒一起删。
 *
 * ⚠ 底部留白待真机复核：`ModalBottomSheet` 会把窗口 inset 交给内容，而 [SheetScaffold] 的
 *   footer `padding-bottom: 24px` 原型里是给假设备 `home-indicator` 的（styles.css `.home-indicator`）。
 *   若 AS 侧出现双重底部留白，**改 SheetScaffold 的常量**，不要在这里再补 `navigationBarsPadding`
 *   （两处叠加就是 24dp + 系统栏高）。已登记在 README 的未验证面。
 */
@Composable
private fun SheetBodyPlaceholder(spec: SheetSpec, onDismiss: () -> Unit) {
    SheetScaffold(
        title = "Sheet · ${spec.type.wire}",
        onClose = onDismiss,
        closeDescription = stringResource(R.string.sheet_close_aria)
    ) {
        EmptyState(
            icon = "info",
            title = spec.type.wire,
            text = stringResource(R.string.shell_placeholder_body, "sheet:" + spec.type.wire)
        )
    }
}
