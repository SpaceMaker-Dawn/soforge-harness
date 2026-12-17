# Soforge 移动端骨架（A 组 · 工程外壳）

> **状态三行**
> 1. 本目录是 `design/mobile-android/ARCHITECTURE.md`（HEAD `7759425`）的 **A 组落码**：工程外壳「有壳无肉」，
>    9 屏路由、12 型 Sheet 宿主、Toast 宿主、主题 token、组件库、数据契约与演示仓库都在，**屏与 Sheet 的正文是占位体**。
> 2. **未编译过**：落码环境是 Windows + Node，无 JDK / Android SDK / Gradle，也没有依赖缓存。
>    下面所有版本号是**候选钉值，不是已验证事实**（§9 Q-03）。
> 3. B 组（9 屏）与 C 组（12 型 Sheet 正文）**未落**：`app/build.gradle.kts` 的 `versionName = "0.1.0-shell"` 就是这一状态的标记。

## 1. 现在有什么

| 面 | 内容 | 位置 |
| --- | --- | --- |
| 工程 | 单模块 Kotlin DSL + version catalog，无 Hilt / KSP / Retrofit / Room / Coil / serialization | `build.gradle.kts` `settings.gradle.kts` `gradle.properties` `gradle/libs.versions.toml` |
| 宿主 | 单 Activity + 手写 DI 容器 | `kotlin/com/soforge/mobile/SoforgeApplication.kt` `MainActivity.kt` |
| 导航 | 9 枚路由（7 平铺 + `create/{presetId}` + `run/{runId}?focus={stepId}`）、4 枚 tab 根、`SoforgeNav` 五个动作（push / setTab / openRun / openCreate / goBack） | `navigation/Routes.kt` `TabRoots.kt` `SoforgeNavHost.kt` |
| Sheet | `SheetType` 12 枚 + `SheetSpec` 单实例 + `SoforgeSheetHolder` + `SoforgeSheetHost`（`ModalBottomSheet` + `BackHandler`） | `feature/sheet/SheetSpec.kt` `SoforgeSheetHost.kt` |
| 主题 | 四组 token（colors / shapes / typography / motion）+ `SoforgeInk` + 二态主题装配 | `core/designsystem/theme/` |
| 组件 | 15 个组件文件，导出 `AppScaffold` / `TopBar` / `HomeTopBar` / `KairoTabBar` / `ScrollRoot` / `Card` / `Btn` / `IconBtn` / `StatusPill` / `TierPill` / `ToolChip` / `AgentBadge` / `SectionHead` / `MetaRow` / `MiniSegment` / `SwitchRow` / `EmptyState` / `SheetScaffold` / `ToastHost` | `core/designsystem/component/` |
| 图标 | 68 枚矢量 drawable + 字符串名注册表 | `core/designsystem/icon/SoforgeIcons.kt` `res/drawable/` |
| 数据 | `SoforgeRepository` 契约（13 订阅 + 命令面）与 `DemoRepository` 唯一实现、`SettingsStore`（三键持久化）、seed | `core/data/` |
| 派生态 | `SoforgeUiState`(Holder) / `StatsCalculator` / `RunTicker` | `core/state/` |
| 文案 | 23 条 chrome（zh 默认面）+ `values-en` 空壳 | `res/values/strings.xml` |

## 2. 在 Android Studio 里跑起来

1. **打开 `apps/mobile-android/` 目录本身**（不是仓库根）：仓库根是 pnpm monorepo，
   **没有任何 Gradle 脚本**（实测根目录无 `settings.gradle*`），只能以本目录为 Gradle 工程根打开。
2. 首次打开会缺 wrapper：按 `gradle/wrapper/README.md` 生成（AS 自动补齐，或已装 Gradle 的机器上
   `gradle wrapper --gradle-version 8.9`）。本目录刻意不放 `gradlew` / `gradle-wrapper.jar`——二进制无法在本环境核验。
3. **Sync 之前**逐项核对下表（以 AS 当前稳定模板为准），核对完把
   `gradle/libs.versions.toml` 顶部注释里的「候选」二字删掉，并在 PR 说明里记录实测 Sync 结果。
4. Run `app`。**A 组的运行时面只有占位屏**：起进程后看到的是 home 路由的 `ShellPlaceholder`
   ——一张 `EmptyState` 卡，正文「home 屏待 B 组接入，本屏只证明路由已注册。」；
   主题按 §5.3 取系统 `uiMode` 初值（亮色系统首启即亮底）。
   **底部 tab 栏在 A 组不会出现**：`SoforgeTabBar` 是各屏经 `AppScaffold(tabBar = …)` 挂的，
   占位屏不套 `AppScaffold`（§6.1 把这条留给换入真屏那一棒）。因此可验的是：
   冷启动不崩、`SoforgeTheme` 二态生效、`SheetScaffold` / `ToastHost` 经宿主可达（B 组接入后回补 §10 判据）。

## 3. 版本钉值（**待 AS 核验**，勿当事实引用）

| 项 | 取值 | 依据 |
| --- | --- | --- |
| AGP | `8.7.3` | §2.2 |
| Gradle | `8.9`（最低） | AGP 8.7 要求，见 `gradle/wrapper/README.md` |
| Kotlin | `2.0.21` | §7 RISK-01：Compose 编译器只由 `org.jetbrains.kotlin.plugin.compose` 提供，**禁止**改回 `composeOptions.kotlinCompilerExtensionVersion` |
| Compose BOM | `2024.12.01` | §2.4：Compose 依赖一律走 BOM，不写传递版本 |
| `androidx.core:core-ktx` | `1.15.0` | §2.2 |
| `androidx.activity:activity-compose` | `1.9.3` | `enableEdgeToEdge()` / `LocalActivity`（RISK-13） |
| `androidx.lifecycle:*-compose` | `2.8.7` | `collectAsStateWithLifecycle()` |
| `androidx.navigation:navigation-compose` | `2.8.5` | §2.5 |
| `androidx.datastore:datastore-preferences` | `1.1.1` | §4.8 三键持久化 |
| `kotlinx-coroutines-android` | `1.9.0` | §4.6 演示定时器 |
| compileSdk / targetSdk / minSdk | `35 / 35 / 26` | §2.3（minSdk 26 → `java.time` 原生可用，不需 desugaring） |
| JVM | `17` | §2.3 |

## 4. 接手时要动的三个点

- **屏**：`navigation/SoforgeNavHost.kt` 里每枚路由的 `composable { ShellPlaceholder(...) }` 换成真屏调用，
  依赖（`repository` / `uiState` / `sheets` / `navController`）在该 lambda 内逐个传。
  路由名、参数表、返回栈语义**不动**（§6.1：本文件是共享文件，替换由 Leader 指定的那一棒单点改）。
- **Sheet 正文**：C 组写完 12 枚 `XxxSheet.kt` 后**新增** `feature/sheet/SoforgeSheetBodies.kt`
  （一个 `when(spec.type)` 分派函数，逐型给 `SheetScaffold(tall = …)`：实测只有 `artifact` / `preset` 是 tall），
  并从 `MainActivity` 传进 `SoforgeSheetHost(body = …)`；随后删掉本文件的占位体
  （`SoforgeSheetHost.kt` 的 `SheetBodyPlaceholder` 与 `SoforgeNavHost.kt` 的 `ShellPlaceholder`）
  以及 `res/values/strings.xml` 的 `shell_placeholder_body`。
- **数据**：换真接口只改 `SoforgeApplication.repository` 的一行构造（§4.10）。
  feature 一律依赖 `SoforgeRepository` 契约，不得引用 `DemoRepository` 具体类型（§2.7）。

## 5. 与原型的刻意偏差（逐条有出处，不是遗漏）

| # | 偏差 | 出处 |
| --- | --- | --- |
| 1 | 首页且返回栈空时按返回＝退出应用（js 是原地重渲） | `navigation/SoforgeNavHost.kt` `goBack` 注 |
| 2 | `settings()` 声明成 `StateFlow<AppSettings>`（§4.9 表格写的是 `Flow`），为了首帧就有主题值、免猜初值闪一下暗底；`StateFlow` 仍是 `Flow`，消费方不受影响 | `core/data/SoforgeRepository.kt` |
| 3 | 主题初值：首启按 `Configuration.uiMode` 取一次，之后一律显式值。**原型不读系统**（`js/core.js:23` 未持久化即 `dark`），这是 §5.3 表「主题初值」行的裁定，不是照抄 js | `core/data/SettingsStore.kt` `initialThemeOf` |
| 4 | js 的 `registerApproval(aprId, cfg)` 不保留这个名字，Kotlin 侧只暴露 `createApproval` | `core/data/SoforgeRepository.kt` KDoc |
| 5 | Sheet 的 `keep` 开关（就地重渲时 `animation:none`）无对应物：Compose 侧 spec 变化不重建 `ModalBottomSheet`，动画天然不重播、滚动天然保留 | `feature/sheet/SheetSpec.kt` KDoc |
| 6 | 不做 `backdrop-filter: blur(2px)` 与 `box-shadow`：遮罩只取 `--backdrop` 实色，Toast / Card / Sheet 一律不投影 | §7 RISK-07 近似口径 |
| 7 | 不打包字体（§9 Q-05）：字族走系统默认，`--mono` 落 `FontFamily.Monospace` | `core/designsystem/theme/Type.kt` |
| 8 | 只做 zh，`values-en` 留空壳（§9 Q-06）；英文环境回落默认面＝「未翻译」而非空串 | `res/values-en/strings.xml` |
| 9 | 导出只到「文件名 + mime + 正文」三件套，SAF 由 ui 侧发起（Q-10 先占位）；本工程**不**声明 FileProvider | `core/data/SoforgeRepository.kt` `ArtifactExport` |
| 10 | 演示的三张 `simulate*Run` 文案表、`SEED_CFG`、`createRunArtifacts` **未移植**：新发起的运行停在「任务指令」那一步，不假装推进；运行完成不新增产物 | `core/data/DemoRepository.kt` 文件头欠账 1–3 |
| 11 | 端切换的 UI（设置页 segmented + 「手机端 / PC 端」标签）属 B 组，A 组只落 `EndKind` / `workspacePool(end)` 过滤与 `SettingsStore.setEnd`，不留死键 | `res/values/strings.xml` 头注 |

## 6. 已知缺口与未验证面

- **零编译验证**：语法、API 名、`@OptIn` 覆盖面、以及 material3 具体版本里各组件的参数形制
  （BOM `2024.12.01` 对应的 material3 版本未在本环境解析过）都只经人工核对，未经编译器确认。
  已知易变点：`ModalBottomSheet` 的把手 / 手势参数在 material3 新版本里改名过，
  本工程只用 `dragHandle = null` 这一枚稳定形，AS 侧若报未知参数按当前版本文档替换。
- **无 lint 配置、无测试**：A 组未落 `androidTest` / `unitTest`（§2.1 的「不做」+ 本环境跑不动）。
  §10 的判据需要 AS 侧或验收棒执行。
- **边到边双留白**：`ModalBottomSheet` 会把窗口 inset 交给内容，而 `SheetScaffold` 的 footer
  `padding-bottom: 24dp` 对应原型假设备的 `home-indicator`。真机若出现双重底部留白，**改 `SheetScaffold` 的常量**，
  不要在宿主再补 `navigationBarsPadding`（见 `SoforgeSheetHost.kt` 占位体注）。
- **Sheet 高度用 `LocalConfiguration.screenHeightDp` 折算** 91% / 92%：小屏与折叠屏的裁切未实测（RISK-09）。
- **Toast 的 TalkBack `liveRegion`、tab 栏 `contentDescription` 的读屏表现**未验证。
- 原型的 `.btn[disabled]` 在 CSS 里没有定义（实测缺口），Kotlin 侧按 `alpha` + 不响应点击近似（RISK-08）。
- `ui.animatedSteps` / `ui.newCount` 两个原型态未移植（属屏内动效细节，落码那棒按需再加）。
- 演示定时器挂在应用级 scope：Activity 重建不掐断，但进程被杀后回种子态；**无后台服务**，
  切后台期间 js 的 `setInterval` 节流行为未复刻。

## 7. 本轮自检读数（Node 探针，未编译）

- 文件 **135** 件：`.kt` 53 / `.xml` 74（68 drawable + manifest + 5 资源）/ `.kts` 3 / `.toml` 1 / `.properties` 1 / `.md` 2 / `.gitignore` 1。
- **目录 ↔ package 一致**：53 / 53。
- **内部 import 解析**：除 `com.soforge.mobile.R`（AGP 由 `res/` 生成，源码里必然找不到）与 5 处
  `import com.soforge.mobile.core.model.*`（星号）之外，**悬空 0**。
- **未引用 import**：剩 8 枚全部是 `getValue` / `setValue`——它们是 `by` 委托的必需 import，
  文本扫描看不见用法，属探针盲区，不是死引用。
- **`R.string` 对账**：定义 23，代码引用 22，唯一未引用的 `app_name` 由 `AndroidManifest.xml` 使用；
  引用未定义 = 0。
- **`R.drawable` 对账**：文件 68 ↔ 引用 68，双向缺口 0；`SoforgeIcons.byName` 注册表 68 枚。
- **EOL / 编码**：135 件全 LF、无 BOM、无 lone CR、无空文件。
- 括号 / 圆括号平衡粗算：全部成对。
- 本轮**未执行任何 git 命令**，也未在 `apps/mobile-android/` 之外新建或修改文件
  （自检探针脚本落在 `~/.qoder/tmp`，不入库）。
