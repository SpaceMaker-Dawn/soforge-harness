# Soforge 移动端骨架（A 组 · 工程外壳）

> **状态四行**
> 1. 本目录承载 `design/mobile-android/ARCHITECTURE.md`（HEAD `7759425`）的落码：工程外壳、
>    9 屏路由、12 型 Sheet 宿主、Toast 宿主、主题 token、组件库、数据契约与演示仓库都在。
>    **B 组（9 屏正文）/ C 组（12 型 Sheet 正文）/ D 组（接线）已落**：`SoforgeNavHost` 注册 9 枚真屏、
>    `feature/sheet/SoforgeSheetBodies.kt` 分派 12 型，A 组的 `ShellPlaceholder` 已随接线删除。
> 2. **已编译过（2026-12-18 本机实测）**：Android Studio 自带 JBR（OpenJDK 25.0.3）+ 缓存 Gradle
>    `9.8.2` + 本机 Android SDK，`:app:assembleDebug` 退出码 0、`BUILD SUCCESSFUL`，产物
>    `app/build/outputs/apk/debug/app-debug.apk`（该产物的字节数逐次构建会变，读数见 §3.1）。§3 的版本号自此是**实测值**（见 §3.1）。
>    历史前提「落码环境是 Windows + Node，无 JDK / Android SDK / Gradle，也没有依赖缓存」只对前几批成立，
>    那几批注释里剩下的「本环境不可编译」字样按 §3.1 作废。
> 3. `app/build.gradle.kts` 的 `versionName = "0.1.0-shell"` 仍是 A 组「有壳无肉」期的字面，与现盘不符；
>    抬版本与改后缀属收口棒，本文件只登记。
> 4. Toast 的**接入**（屏侧调用 `showToast`）、真机安装与截图仍欠，见 §6。

## 1. 现在有什么

| 面 | 内容 | 位置 |
| --- | --- | --- |
| 工程 | 单模块 Kotlin DSL + version catalog，无 Hilt / KSP / Retrofit / Room / Coil / serialization | `build.gradle.kts` `settings.gradle.kts` `gradle.properties` `gradle/libs.versions.toml` |
| 宿主 | 单 Activity + 手写 DI 容器 | `kotlin/com/soforge/mobile/SoforgeApplication.kt` `MainActivity.kt` |
| 导航 | 9 枚路由（7 平铺 + `create/{presetId}` + `run/{runId}?focus={stepId}`）、4 枚 tab 根、`SoforgeNav` 五个动作（push / setTab / openRun / openCreate / goBack） | `navigation/Routes.kt` `TabRoots.kt` `SoforgeNavHost.kt` |
| Sheet | `SheetType` 12 枚 + `SheetSpec` 单实例 + `SoforgeSheetHolder` + `SoforgeSheetHost`（`ModalBottomSheet` + `BackHandler`） | `feature/sheet/SheetSpec.kt` `SoforgeSheetHost.kt` |
| 主题 | 四组 token（colors / shapes / typography / motion）+ `SoforgeInk` + 二态主题装配 | `core/designsystem/theme/` |
| 组件 | 15 个组件文件，导出 `AppScaffold` / `TopBar` / `HomeTopBar` / `KairoTabBar` / `ScrollRoot` / `Card` / `Btn` / `IconBtn` / `StatusPill` / `TierPill` / `ToolChip` / `AgentBadge` / `SectionHead` / `MetaRow` / `MiniSegment` / `SwitchRow` / `EmptyState` / `SheetScaffold` / `ToastHost` | `core/designsystem/component/` |
| 图标 | **70** 枚矢量 drawable（68 枚来自原型 sprite + 2 枚 App 侧自造 `monitor` / `smartphone`，见 §5 行 15）+ 字符串名注册表 | `core/designsystem/icon/SoforgeIcons.kt` `res/drawable/` |
| 数据 | `SoforgeRepository` 契约（**16 枚订阅** + 24 枚 `suspend` 命令）与 `DemoRepository` 唯一实现、`SettingsStore`（**五枚**持久化：第 4 枚 `modelApiKey` 见 §5 行 22、第 5 枚 `workspaceId` 见 §13）、seed（含新增 `ModelSeed`）。订阅枚数口径＝在契约文件内按 `fun <名>(…): (State)Flow<` 逐行匹配，2026-12-19 现读 16；抬版链＝HEAD `4ffabd9` 的 13 → 模型接入批 `models` 14 → 真实接入批 `longTask` 15 → 1130 批 `reconciliation` 16 | `core/data/` |
| 现场 | 手机本地工作区存储、运行归档与长任务执行面：`PhoneWorkspaceStore`（工作区目录／台账／归档文件与原子写）、`PhoneRunArchive`（1130 新增的归档 serde）、`LongTaskSpec`（四键策略与折叠投影）、`PhoneLongTaskRunner`、`ReconciliationSummary` | `core/longtask/` |
| 派生态 | `SoforgeUiState`(Holder) / `StatsCalculator` / `RunTicker` | `core/state/` |
| 文案 | chrome 串全在 `res/values/strings.xml`（枚数现扫 `grep -c "<string name=" app/src/main/res/values/strings.xml`，2026-12-18 UI 重构批加 `tab_mine` 后为 25）+ `values-en` 空壳 | `res/values/strings.xml` |

## 2. 在 Android Studio 里跑起来

1. **打开 `apps/phone/` 目录本身**（不是仓库根）：仓库根是 pnpm monorepo，
   **没有任何 Gradle 脚本**（实测根目录无 `settings.gradle*`），只能以本目录为 Gradle 工程根打开。
   （本目录 2026-12-18 前名 `apps/mobile-android`，那次只改**目录名**：包名 `com.soforge.mobile`、
   Gradle 坐标 `:app` 与 `settings.gradle.kts` 里的 `rootProject.name = "SoforgeMobile"` 均未动；
   下文各批读数里出现的旧目录名同指此处。）
2. **本工程现已带 Gradle wrapper**：`gradlew`、`gradlew.bat`、`gradle/wrapper/gradle-wrapper.jar`、
   `gradle/wrapper/gradle-wrapper.properties` 四件在 2026-12-19 现读均为 **tracked**
   （复算＝`git ls-files apps/phone | grep -iE "gradlew|wrapper"` 命中 5 行，含 `gradle/wrapper/README.md`），
   1130 批即直接用 `./gradlew :app:compileDebugKotlin --offline --no-build-cache --rerun-tasks` 与
   `./gradlew :app:assembleDebug --offline` 两条腿取数（读数见 §13）。
   〔原句「**本工程不放 `gradlew` / `gradle-wrapper.jar`**」的现在时随 wrapper 件入库而失效（登记见实施方案 §8 偏差 4），保留供对照；
   wrapper 的生成与版本对齐说明仍在 `gradle/wrapper/README.md`。〕
   下文那条用绝对路径直调缓存发行版的旧跑法仍然可用（无 wrapper 时的等价命令）：
   ```bat
   set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
   set "ANDROID_HOME=C:\Users\jsong\AppData\Local\Android\Sdk"
   "C:\Users\jsong\.gradle\wrapper\dists\gradle-9.8.2-bin\8wepis63pzuhrlfaiy04bagwu\gradle-9.8.2\bin\gradle.bat" ^
     -p apps\phone :app:assembleDebug --console=plain
   ```
   `local.properties` 只写 `sdk.dir`（**不入库**，且它属被忽略的本地产物，2026-12-18 的目录改名没把它搬过来 ⇒
   本目录现无此件）；缺它时 AGP 会按 `ANDROID_HOME` 回落——改名后首跑即在无 `local.properties` 下 `BUILD SUCCESSFUL`（§8.5）。
3. 下表已按本机 Sync/构建核验完毕，`gradle/libs.versions.toml` 顶部的「候选」字样已按原指示删除并换成实测记录。
4. Run `app`。**现盘是 9 枚真屏**（home / tasks / presets / artifacts / settings / create / run / notifications /
   inbox），`ShellPlaceholder` 已随 D 组接线删除；底部 tab 栏由各屏经 `AppScaffold(tabBar = …)` 自挂，
   所以冷启动即可见（`SoforgeTabBar` 4 枚 tab 根）。主题按 §5.3 取系统 `uiMode` 初值（亮色系统首启即亮底）。
   下列可验面**仍未真机执行**：12 型 Sheet 弹出与返回键三段语义、`SheetScaffold` / `ToastHost` 经宿主可达（§10 判据）。
   （「冷启动不崩」与「`SoforgeTheme` 二态生效」两枚已于 2026-12-18 的模拟器腿取证，读数见 §8。）
   （A 组原文「底部 tab 栏在 A 组不会出现／占位屏不套 `AppScaffold`」已随 B/D 组落码失效：
   现在每枚屏都套 `AppScaffold`，tab 栏常驻。）

## 3. 版本钉值（2026-12-18 本机 `:app:assembleDebug` 实测通过；解析结果见 §3.1）

| 项 | 取值 | 依据 |
| --- | --- | --- |
| AGP | `8.7.3` | §2.2 —— 实测可在 Gradle `9.8.2` + JDK 25 上跑通（官方矩阵只保证 Gradle 8.9~8.x，Gradle 9 属**未背书**，见 §3.1） |
| Gradle | 声明侧最低 `8.9`；**本机实跑 `9.8.2`**（现读 `gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl` 即 `gradle-9.8.2-bin.zip`，1130 批起走 `./gradlew --offline`；此前几批是直调缓存发行版，见 §2.2） | AGP 8.7 要求 ≥8.9，见 `gradle/wrapper/README.md` |
| Kotlin | `2.0.21` | §7 RISK-01：Compose 编译器只由 `org.jetbrains.kotlin.plugin.compose` 提供，**禁止**改回 `composeOptions.kotlinCompilerExtensionVersion` |
| Compose BOM | `2024.12.01` | §2.4：Compose 依赖一律走 BOM，不写传递版本（解析出 ui/foundation `1.7.6`、material3 `1.3.1`） |
| `androidx.core:core-ktx` | `1.15.0` | §2.2 |
| `androidx.activity:activity-compose` | `1.9.3` | `enableEdgeToEdge()`。**`LocalActivity` 在本版不存在**（实测该 AAR 的 `classes.jar` 只有 `LocalActivityResultRegistryOwner` / `LocalFullyDrawnReporterOwner` / `LocalOnBackPressedDispatcherOwner`）——RISK-13 的退出键改用 `MainActivity` 传入的 `onExit = ::finish`，不取 CompositionLocal |
| `androidx.lifecycle:*-compose` | `2.8.7` | `collectAsStateWithLifecycle()` |
| `androidx.navigation:navigation-compose` | `2.8.5` | §2.5 |
| `androidx.datastore:datastore-preferences` | `1.1.1` | §4.8 三键持久化（App 侧现为**四键**，第 4 枚是本批新增的 `modelApiKey`，见 §5 行 22；ARCHITECTURE.md 属他棒边界、未跟着改） |
| `kotlinx-coroutines-android` | `1.9.0` | §4.6 演示定时器 |
| compileSdk / targetSdk / minSdk | `35 / 35 / 26` | §2.3（minSdk 26 → `java.time` 原生可用，不需 desugaring）。本机原只有 `android-34` / `android-37.0`：**AGP 的 SDK 自动下载补齐了 `platforms/android-35` 与 `build-tools/34.0.0`**，故未改号（`android-37.0` 的 `ApiLevel=37.0` 属新的小版本 SDK 形制，AGP 8.7 读不了它的 `package.xml`） |
| JVM | 编译目标 `17`；**运行 JVM 是 JBR OpenJDK 25.0.3** | §2.3 |

### 3.1 实测记录（2026-12-18，Windows 11 + Android Studio JBR）

- 命令：`:app:assembleDebug`（缓存 Gradle `9.8.2`，`--console=plain`）→ 退出码 **0**、`BUILD SUCCESSFUL`。
- 产物：`app/build/outputs/apk/debug/app-debug.apk`。**大小与 md5 都不可复算**（同源码连跑三次实测）：
  `11,552,985` / `dbd4b70ce178240f641fb0a6edd77161`（首建）→ `11,552,985` / `400932899cb56ad7efd0fb3f80c3cf4b`
  （`:app:clean` 后一次）→ `11,700,749` / `bf86b36e0bb20746364771792b925966`（改注释后一次，仅 +2 行注释）。
  结构不变：ZIP 条目 **196** / `classes*.dex` **13** / `.so` **8** / `resources.arsc` 1。
  ⇒ 产物层判据用 `aapt dump badging` 的字段与条目数，**不要**把 md5 或字节数当锁。
- 复跑读数：`:app:clean :app:assembleDebug` → 退出码 **0**、`BUILD SUCCESSFUL in 6s`、`36 actionable tasks: 17 executed, 19 from cache`；
  改注释后的增量跑 → 退出码 **0**、`BUILD SUCCESSFUL in 4s`、`35 actionable tasks: 4 executed, 31 up-to-date`。
- 解析版本（`gradle :app:dependencies --configuration debugRuntimeClasspath` 实测）与声明逐条相等：
  activity-compose `1.9.3` / material3 `1.3.1` / ui 族 `1.7.6` / core-ktx `1.15.0` /
  navigation-compose `2.8.5` / datastore `1.1.1` / lifecycle `2.8.7` / coroutines `1.9.0` —— **未抬任何一枚**。
- 真编译器抓出并修掉的错误见本轮回报（30 条 `compileDebugKotlin` 错误 + 1 条 `mergeDebugResources` 的
  XML 注释非法 `--`）；两条编译告警（`kotlinOptions` 弃用、`SoforgeSheetHost` 恒假条件）已一并消除。
- 结论：**版本矩阵未动**（AGP/Kotlin/依赖全部原样跑通），需要抬的只是「Gradle / JDK」两条**运行环境**事实。

## 4. 接手时要动的三个点

> 2026-12-18 现况：前两点**已落**（B 组 9 屏 + C 组 12 Sheet + D 组接线），第三点仍是规划。
> 残留一件：`SoforgeSheetHost.kt` 的 `SheetBodyPlaceholder` 已成**不可达分支**（`MainActivity` 恒传
> `body = { SoforgeSheetBodies(…) }`），它引用的 `R.string.shell_placeholder_body` 因此也只剩这一处引用——
> 删这两枚属下一棒（D 组当时 `SoforgeSheetHost.kt` / `strings.xml` 不在写范围，只登记未自改）。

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
| 12 | 关于 Sheet 的 `VALUE_FONT` 仍念「Space Grotesk / Noto Sans SC / JetBrains Mono」，而按行 7 本包不携带字体 ⇒ 界面在宣称未打包的字族（真机实测落系统默认 + `FontFamily.Monospace`）。2026-12-18 真机腿复核后**按刻意的原型自述串保留**，改法（动态化或换文案）属收口棒 | `feature/sheet/AboutSheet.kt` 文件头 C-23 注 + §8 |
| 13 | 关于 Sheet 的 `VALUE_VERSION = "v0.9.4 · prototype"` 与 `VALUE_VIEWPORT = "390 × 844 · 移动端"` 对 App 为假（现盘是 `versionName 0.1.0-shell`、真机视口 984×2132），但与原型逐字一致；`BuildConfig` 在本模块源码里 **0 处引用**，故动态化得先开 `buildConfig` 特性 | `app/build.gradle.kts` `versionName` 注 + 状态行 3 |
| 14 | 首页**删掉**「快速开始」与「预设专家库」两条横向轨道（原型 `screens.js:154-157` 有），并把端切换分段开关从顶栏品牌组移到右侧动作组首位——右侧顺序＝switch → 铃铛 → 头像。用户 2026-12-18 反馈原话「首页不需要大篇幅的花费板块」+「switch 按钮放到右边」；`HomeTopBar` 的 `middle` 槽因此本屏不再使用，共享件未改 | `feature/home/HomeScreen.kt` 头注 + §8.1 |
| 15 | 同日第三批（用户反馈「两个分段项改为只显示图标（不要文字）」+ 附截图指「演示沙箱」chip 应贴右）：**a)** 顶栏端切换两项由文本换成语义图标，`HomeCopy.END_PC` / `END_MOBILE` 退为 `contentDescription`——原型 sprite 无显示器 / 手机语义件（现扫 `design/mobile/index.html` 的 68 个 `id`，`monitor` / `phone` / `desktop` **0 命中**），故手绘 `ic_monitor.xml` / `ic_smartphone.xml` 两枚（形制对齐 `ic_server.xml`：24dp / viewport 24 / 描边 1.8 / round cap，点状细节 2.6），注册表因此 **68 → 70** 枚；`SegOption` 加**默认 null** 的第三参 `icon`，发起页两处分段器与收件箱筛选器仍走文本档（未传第三参）。**b)** 问候区 `HomeGreeting` 的标题由 `weight(1f, fill = false)` 改 `weight(1f)` 且去掉 CSS 的 2dp 右内衬，使 chip 右缘与统计条 / 卡片右缘同列——两处都动了 §2.7 名义上禁改的 `core/designsystem`，由用户在本棒工单里显式授权，且都是向后兼容的加法 | `feature/home/HomeScreen.kt` `HomeSections.kt` 头注 + `MiniSegment.kt` + `SoforgeIcons.kt` + §8.2 |
| 16 | 同日第四批（用户反馈原话「去掉底部 tab bar 激活态的那枚高亮小圆点」）：`TabItem` 末尾那段 `if (active) { Box(align = BottomCenter, padding(bottom = 1.dp), size(TabBarMetrics.dot), clip(shapes.pill), background(tint, shapes.pill)) }` **整块删除**，激活态自此只靠 `colors.accentText` 给图标与文字着色表达；`TabBarMetrics.dot = 4.dp` 一并退场——现扫全模块 `dot` 标识符的其余命中分属 `NotifMetrics.dot`（6dp 未读点）、`StatusPill` 的 `dot` 形参、以及 `.stat-dot` / `.radio-dot` / `.status-dot` / `.unread-dot` 的 CSS 名注释，与该常量无关，故它**只服务被删的那一处**；`shapes.pill` 现扫仍有 **23 处引用 / 10 个文件**（`IconBtn` / `MetaRow` / `SectionHead` / `SheetScaffold` / `StatusPill` / `SwitchRow` / `TierPill` / `HomeSections` / `AccountSheet` / `EnvSheet`），未动。未激活项的图标 / 文字 / 按压缩暗（`alpha 0.65`）保持原样 | `core/designsystem/component/AppScaffold.kt` `KairoTabBar` 头注 + §8.3 |
| 17 | **F-1 端切换 Toast 落地**（同日第五批，为「真机可验」而补）：原型 `flows2.js:647-657` 在 `select-end` 末尾发 `K.toast(K.endLabel(next) + ' · ' + first.name, 'briefcase')`，此前只落前三步。现 `HomeScreen` 在 `repository.setEnd(next)` 返回后读回该端候选池首项（`repository.workspaces(next).first()`，与 `setEnd` 内部落 `workspaceId` 的是同一枚）并发 `ToastSpec`。**没有新增 `message: String` 通道**：`ToastSpec` 的 `args: List<Any>` 与 `stringResource(res, *args)` 早已就位，缺的只是一枚带 `%1$s · %2$s` 占位的资源，故动态内容走 `R.string.home_end_switch_toast` + `args = listOf(endLabelOf(next), first.name)`——静态面（分隔符）仍落 `strings.xml`，`ToastHost.kt` 与 `SoforgeUiState.kt` 的 `showToast` 都未因此改动，现有 `ToastSpec(messageRes = …)` 调用点零断点（现扫全模块此前 **0 处** `showToast`，本条是首例）。空池不发 Toast（`firstOrNull` 兜住；原型会在 `first.id` 上抛 TypeError） | `feature/home/HomeScreen.kt` 头注 + `res/values/strings.xml` 头注 + §8.4 |
| 18 | `ToastHost` 的容器由 `fillMaxWidth()` 改 **`fillMaxSize()`**：宿主 `MainActivity` 不传 modifier，而根 `Box` 的默认对齐是 `TopStart` ⇒ 容器高度只等于「内容 + 底部内衬」并贴顶，卡片实际落在**屏幕顶部**（出现帧与基帧在 y0..420 差 5,926 px、在 y1700..2132 差 0 px），CSS `.toast-root { bottom: 88px }` 与 `has-sheet` 的 96px 两档位移从未生效。这是「首例真实调用点才暴露」的位移缺陷，不是本批引入的回归；改后深色 / 浅色两态的卡带都落在 y1805..1900（§8.4）。铺满后容器仍无 `clickable` / `pointerInput`，不吞点击（Compose 只把指针事件路由给声明了输入修饰符的节点） | `core/designsystem/component/ToastHost.kt` 头注 + §8.4 |
| 19 | **第 4 枚 tab 显示「我的」而非「设置」**（2026-12-18 UI 重构批，用户原话「底部 tab 设置改名为我的」）：标签由 `R.string.tab_settings` 换 `R.string.tab_mine`，图标由 `"sliders"` 换 `"user"`。**图标是复用不是新绘**——`SoforgeIcons` 注册表早已含 `"user" to R.drawable.ic_user`（原型 `design/mobile/index.html` 的 `ic-user` symbol，与 `ic_sliders` 同形制：24dp / viewport 24 / 描边 1.8 / round cap+join），故工单「先查是否已有人形 / 账号图标」在第一步命中，注册表 **70 枚不变、`res/drawable` 零新增**；人形件现另有 3 处调用（`PROMPT_ICON`、两条 seed 的 `icon`），非本批专用。`TabRoot.Settings` 的枚举名、`Routes.SETTINGS` 路由、屏内容与动作链**一个都没动**（不新建个人中心）。两处代价按实登记：`tab_settings` 现扫 kotlin 侧引用归 **0**（`grep -rn "R.string.tab_settings" app/src/main/kotlin` 0 命中，仅 strings.xml 自身）——工单明确要求保留以免破坏引用，故它是**有意留的兼容位**而非漏删；`SoforgeIcons.TAB_ICONS` 里 `"settings" to "sliders"` 那条镜像（原型 `js/core.js` 的 tab 表）仍 0 读点、未随本批改值 | `navigation/TabRoots.kt` 头注 + `res/values/strings.xml` 头注 |
| 20 | **会话页输入区三处改动，原型逐字无对应**（同日 UI 重构批第 2 / 3 / 4 条）。**a)** footer 由「`.paused-banner` + `.composer-dock`」两件套（`screens.js:786-795`）变三件套：新增可折叠配置条 `RunConfigBar`（默认收起），且它**不复刻**选择器——`feature/create/CreateScreen.kt` 的 `AgentSelectCard` / `EnvOptionRow` / `AgentDetail` 由 `private` 提到 `internal` 后直接复用，段头 / 编号 / 摘要串走同一条 `FormSection` + `CreateCopy` + `createSummary`，每次编辑都过发起页的纯函数（`switchAgent` / `selectTier` / `toggleTool` / 渲染期 `resolveEnvId`）⇒ 配置真值只有一份。**代价**：这一处 import 跨了 §6.2「各屏包互不 import（并行安全）」，按工单授权，落差与理由逐字写在 `feature/create/CreateScreen.kt` 文件头。**b)** 契约里没有任何「改本次运行现场配置」的命令（`SoforgeRepository` 运行侧只有 `sendFollowup(runId, text)` 这一条腿），所以配置条编辑的是**该运行配置的一份副本**，唯一可执行出口是「按此配置新建会话」（屏侧 `createRun` + `SoforgeNav.openRun`，与发起页同一条链），且只在 `configDiverged(...)` 为真时连同作用域说明「改动只用于新建会话，本次运行不受影响」一起出现——不给「看起来改了就生效」的假象；初值由 `draftOfRun(run)` 从这次运行自己的记录播种，故收起态那行就是现场配置。**c)** `.composer-btn` 从输入框**外侧**左列移进输入卡**内侧**底部动作条左位（三态与图标全取 `composerMainOf`，44×44 / r14 / 18dp 一数值未动），输入卡由单行 44dp 换成「多行文本区在上 + 卡内动作条在下」，排版结构借桌面端 `apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx` 的 `.composer > textarea[rows=2] + .composer-bar`（`:991-1048` / `:1094-1290`）——**只借结构**，色 / 圆角 / 字阶 / 按压缩放仍全取本包 `SoforgeTheme` 与 CSS 原值，零新增视觉档位。高度算术：下限 `InputCardMinHeight = 132.dp`（44 ×3；最小态文本区实得 132 − 上下内距 14 − 动作条 50 = 68dp ≈ 3.4 行 @12sp），上限 `BoxWithConstraints` 现读 footer 可用高 × `INPUT_MAX_FRACTION = 0.40f`，且**文本区自身另设上限＝卡额度 − 卡内其余纵向实占 64dp**（只给卡设上限时，长草稿让文本区吃满卡额度、动作条被推到屏幕外——真机腿实测缺陷，§8.6）（配置面板 × `PANEL_MAX_FRACTION = 0.34f`，同批两条同时到顶约占 74%，内容列仍有约四分之一），可用高不足时 `coerceAtLeast` 停在 132dp 下限——宁可挤内容区，不给比 3×44dp 更矮的输入面。**两条限制按实登记**：IME 动作键仍是 `ImeAction.Send`（原型 `:791` 回车即发送）⇒ 软键盘上没有换行键，多出来的是**可视行**（长指令折行可读）而非多行编辑；本包 `imePadding()` 现扫 **0 处**，键盘弹起全靠 manifest 的 `adjustResize`——但 `enableEdgeToEdge()` 下窗口**不再被 `adjustResize` 压缩**，键盘是叠画的，故遮挡属既存缺口；×3 的卡高把它从「看不见」放大成「无法输入」，且工单第 3 条点名「键盘弹出」，故本批按最小面补上：`RunScreen` 的 footer 外壳统一吃 `imePadding()`（收起态 inset=0 ⇒ 逐字不变，`ComposerDock` 自己的 `navigationBarsPadding()` 保留）。真机腿同日读数见 §8.6 | `feature/run/RunConfigBar.kt`（新件）文件头 + `Composer.kt` `RunScreen.kt` `RunViewModel.kt` 头注 + `feature/create/CreateScreen.kt` 头注 |
| 21 | **输入卡动作条上的模型选择器 + 新增 `models()` 订阅面**（2026-12-18 模型接入批第 1 条）。**a)** 蓝本**无可切换模型清单**：`design/mobile/js/data.js` 只有 `ENVS` 里那枚 `model` **运行环境**（`EnvId.Model` 说的是「模型网关」这台环境在线与否，与本件不同轴、互不派生），故新增实体 `core/model/ModelProfile.kt`（`id` / `name` / `provider` / `short`）与清单 `core/data/seed/ModelSeed.kt`（4 枚演示模型，**首项即缺省**）。种子件**刻意不并入 `SoforgeData.kt`**——后者由 seed-extract + gen-seed-kotlin 从 `design/mobile` 生成，并入即会在下次重生成时被冲掉。**b)** 契约随之 **13 → 14 枚订阅**（`models()` 走 `staticFlow`，只读）；**命令面零新增**：本原型无推理后端，选中态只作用界面——不落 `AppSettings`、不写 `CreateDraft`、不随 `sendFollowup` 外发；宿主在 `RunScreen` 按 `run.id` 记忆（与 `draft` 同一条受控口径），未选过由 `selectedModelOf` 回落清单首项，**空清单整件不渲染**（不造占位模型名，免得占位串被读成真实模型）。**c)** 排版：选择器插在动作条「弹性空隙」与发送键之间（34dp / r11 / 10.5sp＝`.quick-reply` 档 + `widthIn(118.dp)` 与短名省略号，**不抬高行**——行高仍由 44dp 主键定），点击在文本区下方、动作条上方展开一行横向滚动的 `ToolChip` 单选（32dp 档，零新增行壳）；选**内联展开**而非 `DropdownMenu` / Sheet：本工程刻意不引 Material 弹层控件（唯一的 M3 弹层是 `feature/sheet` 的 `ModalBottomSheet`），且工单要求「紧邻 SendButton」。**d)** 图标全取**已在册**件：`sparkles`（正是注册表 `TOOL_ICONS["model"]` 的映射值）+ `chevron-down` 转 180°（无 `chevron-up`，与 `RunConfigBar` 同处理）⇒ **70 枚 drawable 不变、`res/drawable` 零新增**（新增 sprite 要动 `design/`，越界）。**e)** 高度算术补一条不变式：展开态「卡内除文本区以外的实占」64 → 102dp，文本区最小高同步 68 → 30dp，使两态都满足「文本区最小 + 其余实占 = `InputCardMinHeight` 132dp」⇒ 小屏 / 键盘弹起时动作条不可能被卡的 `clip` 裁掉（行 20 那条真机缺陷不复发）；**代价按实登记**：展开态文本区仅约 1.7 行可视高。**一条已知文案落差**：`ENVS` 的「已注册 2 个模型 · 1 个默认」是原型逐字、与本清单 4 枚不同源，登记不改写（改它要动 `design/` 或造 app 侧覆盖，均越界） | `core/model/ModelProfile.kt` `core/data/seed/ModelSeed.kt`（新件）+ `core/data/SoforgeRepository.kt` `DemoRepository.kt` + `feature/run/Composer.kt` `RunViewModel.kt` `RunScreen.kt` 头注 |
| 22 | **设置页第 4 枚持久化键 `modelApiKey` + 掩码输入行**（同日模型接入批第 2 条）。**a)** 蓝本 `buildSettings` 无此组（原型只写 `theme` / `motion` 两键，`end` 由首页顶栏写；§9 Q-08 裁定「其余偏好照抄这一不完整性、不落盘」），故这是**新增面**而非移植：`AppSettings.modelApiKey = ""`（**默认空串＝未设置，既不预置真实密钥也不放占位串**）→ `SettingsStore` 第 4 枚 `stringPreferencesKey("modelApiKey")`，`DemoRepository` 冷启动把它并入镜像（回流键集 3 → 4）。值**只存本机 DataStore**、不加密、不外发；本批**不**引入 `EncryptedSharedPreferences` / keystore（骨架无网络腿、不发起真实调用），这一代价按实登记：明文首选项文件在 root / 备份面上可读，真实接入时应换安全存储。**b)** 三条密钥红线的落点：输入侧 `ApiKeyRow` 挂 `PasswordVisualTransformation` + `KeyboardType.Password` + `imeAction = Done`，**永不预填已存值**（输入态由该件自持、提交即清空，**无「显示明文」开关**——开关本身就违反「不回显」）；展示侧 `apiKeyStatusOf` 只出三档（`未设置` / `已设置` / `已设置 · ••••` + 末 4 位），且 **Key 短于 8 位不给尾号**（4 位对短 Key 已是过半披露，掩码就失去意义）；日志侧现扫 `app/src/main` 的 175 个 `.kt` / `.xml`：`android.util.Log`、`Log.[dvwei](`、`println(`、`printStackTrace` **均 0 命中**（本模块不导入日志类；本批两条注释曾写作「全模块无 `android.util.Log`」——那句自身含被计数词形，已改为「无日志调用」的可复算口径），本件亦不进 Toast / 审计。**c)** 形制：`.srow` 行壳（32dp 行图标容器 + 标题 / 副行 / 行值三档照旧）下加第二行输入槽——`BasicTextField` 36dp / r10 / 11.5sp mono，聚焦把描边换 `lime-line`（同 `.composer-form:focus-within` 那一档），两颗动作复用现成 `Btn`（保存 `Primary`；清除 `Ghost` **仅在该键非空时出现**）；行图标取已在册的 `lock`（注册表头注列它为原型**无 `'name'` 字面引用**的 5 枚之一，本批是首例真实消费）⇒ 零新增视觉档位、零新增 sprite。**d)** 「重置演示数据」连带清 Key：`SettingsStore.clear()` 是整表 clear，故 `ResetCopy.LEAD` 增补「连同已配置的模型 API Key」——**这句偏离原型逐字**（`sheets.js:270` 无此半句），处置与 C-23 / C-35 同族：为现态真实性改文案并在 `ResetSheet.kt` 头注登记。**e)** 设置页滚动根补 `imePadding()`：掩码行是本页唯一会叫出键盘的控件，edge-to-edge 下不补这段 inset 键盘会直接盖住它（§5 行 20 的真机结论同族）；**同族隐患登记未动**——`feature/presets` 的搜索框同样会弹键盘，不属本批边界 | `core/model/AppSettings.kt` `core/data/SettingsStore.kt` `DemoRepository.kt` + `feature/settings/SettingsRows.kt`（`ApiKeyRow`）`SettingsViewModel.kt`（`apiKeyStatusOf`）`SettingsScreen.kt` + `feature/sheet/ResetSheet.kt` |
| 23 | **暂停横幅正文可读数据串**（1130 B1）：原型 `.paused-banner`（`screens.js:316-322`）的正文恒是那句静态串，Kotlin 侧给 `PausedBanner` 加了**默认 null** 的 `note` 形参，非空才顶掉静态串。数据源是 `Run.nextAction`（进程重启对账落 `paused`、以及 `pauseRun` 时写入的行动指引）。种子运行该字段**无赋值点**（2026-12-19 全模块现扫 `nextAction` 命中 8 件，逐件归类后＝`Run.kt` 默认值、归档 serde、`DemoRepository` 四处写入、横幅一处读）⇒ 既有屏的回落逐字不变，不构成对 §8 那些真机读数的改判 | `feature/run/Composer.kt` `PausedBanner` 注 + `feature/run/RunScreen.kt` + §13 |
| 24 | **工作区 Sheet 多一行「本机现场」**（1130 B1，文件头 **C-35**）：`sheets.js:250-265` 的正文没有这一行。渲染判据取 `ReconciliationSummary.scanned > 0` 而**不是** `at > 0`——后者会把「本机根本没有现场」投成「已经核对过」；文案只投数量（份／个／条），不投 `runId`、不投绝对路径；读数只来自 `repository.reconciliation()` 这一枚订阅，屏侧不累加、不缓存成第二份真值 | `feature/sheet/WorkspaceSheet.kt` 头注 + §13 |
| 25 | **单元边界确认门复用既有审批链，不新增 Sheet 型也不扩枚举**（1130 C1）：门的入站就是一条 `Approval`，`Approval.policy` 取固定串常量 `LONG_TASK_GATE_APPROVAL_POLICY`——它同时是卡上「来源策略」正文与 `approve`／`reject`／`modify` 三态分流的识别位（消费方不得自造该串变体）。手机侧没有「管道会话」主体，故门卡只有「允许这一次」，**无 `allowed-session` 等价档**；`SheetType` 仍 12 枚、`ApprovalStatus` 不扩集、`EnvStatus` 仍只有 online／limited。暂停／停止／运行收口／重置演示四处一律按 `Deny` 释放未裁决门，门裁决不跨进程复活 | `core/data/DemoRepository.kt`（`requestUnitGate`／`resolveGateLocked`／`releaseGatesLocked`）+ `core/longtask/LongTaskSpec.kt` + §13 |

## 6. 已知缺口与未验证面

- **编译面已闭合**（§3.1）：`:app:assembleDebug` 通过，语法 / API 名 / `@OptIn` 覆盖 / material3 `1.3.1`
  里各组件的参数形制都过了编译器。**运行时面已开六腿**（§8 首腿 + §8.1 首页精简批复测 + §8.2 顶栏图标与
  chip 右缘复测 + §8.3 tab 激活态圆点退场复测 + §8.4 端切换 Toast 与五屏滚动 / 空态取证 + §8.6 会话页输入区重构与配置条复测，同为 2026-12-18 模拟器），
  §8.5 是目录改名后的**构建**复验（非真机腿，故不计入这六腿），
  三条只在真机能暴的运行期缺陷（快捷卡叠压 / 出血只单边 / 状态栏不翻明暗）已修并复验；§8.6 又暴露两枚（动作条下
  50dp 死白 / 长草稿把动作条挤出屏外）也已修并复验，同腿把「键盘遮挡 footer」这条既存缺口按最小面补上（footer 外壳
  `imePadding()`）；
  其中「快捷卡叠压」与「首页轨道出血」两读的宿主构件（`HomeRail` / `QuickCard`）已在同日第二批随首页精简删除，读数转历史。
  第五腿另暴露并修掉一枚**只有真实调用点才会现形**的缺陷：`ToastHost` 容器没铺满整屏，卡片落在屏幕顶部
  （§5 行 18 与 §8.4）。
  **仍未证的运行期面**：12 型 Sheet 弹出与返回键三段语义、`SheetScaffold` 经宿主可达、
  导航栏与手势区留白、TalkBack 读屏表现；会话页输入区另欠三轴（浅色主题的键盘态、非 984×2132 档位、配置面板展开＋键盘
  同开），逐条见 §8.6 末条；2026-12-18 模型接入批的两件新面（动作条模型选择器与展开行、设置页掩码
  输入行）**未起模拟器**（工单明令截图留给验收棒），本棒只交付编译面：`:app:assembleDebug` 与
  `:app:compileDebugKotlin --rerun-tasks` 双 **RC=0**、**0 条 `w:`**，故展开态的实际高度落点、
  掩码行的键盘避让、`DataStore` 重启回读三轴**均未取真机证**；五屏滚动与空态已按 §8.4 收口，其中
  `tasks` / `notifications` / `artifacts` 三屏的空态在演示数据下**不可达**（筛选桶计数恒非空），
  `run` 屏空态只在 `runId` 未命中时出（界面无该入口），`create` 屏没有空态。
- **AGP 8.7.3 跑在 Gradle `9.8.2` 上是「实测可用」而非「官方背书」**：构建会打
  「Deprecated Gradle features were used … incompatible with Gradle 10」，即 Gradle 9 已把 AGP 8.7 用到的
  旧 API 标为弃用。要长期跟 Gradle 主线，得抬 AGP（本机缓存里有 `9.4.1` + Kotlin `2.4.21` 一套，
  连带要重解析 material3/ui 与 `compileSdk`，属独立一批，本棒未做）。
- **无 lint 配置、无测试**：`app/src/` 只有 `main` 一棵（无 `test` / `androidTest` 源集，§2.1 的「不做」）。
  「本环境跑不动」这一条前提已随 §3.1 失效——现在能跑 Gradle，只是工程里没有用例可跑；§10 的判据仍需 AS 侧或验收棒执行。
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

> 本节是 **A 组落码当轮**的静态探针读数，原样保留作历史；「未编译」的前提自 2026-12-18 起失效，
> 编译器实测见 §3.1。下面这些枚数/对账口径也可能已随 B/C/D 组漂移，引用前请按现盘复算。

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
- 本轮**未执行任何 git 命令**，也未在 `apps/phone/` 之外新建或修改文件
  （自检探针脚本落在 `~/.qoder/tmp`，不入库）。

## 8. 真机腿读数（2026-12-18，模拟器 `Medium_Phone_API_37.0`）

- 环境与换算：`wm size 984x2132` + `wm density 420` ⇒ density `2.625`，于是 `18.dp = 47px`、
  `144.dp = 378px`、`9.dp = 24px`，内容栏落在 `[47, 937]`。判据是 `adb exec-out screencap -p` 的 PNG
  按列颜色 runs（探针与截图在 `C:/Users/jsong/.qoder/tmp/1119-emulator/fix/`，**不入库**——
  `design-preview` 未被 gitignore，证据别往那儿写）。
  本节三条读数（V-1 / V-2 / V-3）末次取样件 = `app-debug.apk` `11,701,774` 字节 / md5
  `2cb4ba3ebe5e83e212bfea85d4ba9b65`（按 §3.1，这两枚只作装机件溯源，不作锁）。
- ⚠ **时效**：本节 V-1 与 V-2 的**首页**读数取样自上面那枚装机件，其宿主构件 `HomeRail` / `QuickCard`
  已在同日第二批随首页精简删除（§5 行 14）⇒ 这两条首页读数**转历史**，现态复测见 §8.1。
  V-2 的跨屏腿（预设页 chip 轨 / 产物页 chip 行）与 V-3 状态栏读数的构件都还在，仍为现态。
- **冷启动**：`am force-stop com.soforge.mobile` → `logcat -c` → `am start -W -n com.soforge.mobile/.MainActivity`
  → `logcat -d` 筛 `FATAL|AndroidRuntime` **0 行**（该次总行数 175）、`logcat -d -b crash` **0 行**、
  `pidof` 有值、`mCurrentFocus=com.soforge.mobile/.MainActivity`（两次取样的 logcat 总行数 175 / 141）。
  ⚠ 同一筛法在跑过 `uiautomator dump` 的会话里命中 45 行，那是 dump 自身 `app_process` 的
  `AndroidRuntime` 噪声（PID ≠ 应用 PID、无 `FATAL EXCEPTION`、无 `Process:` 行）⇒ 计数必须在无 dump 介入的冷启动上取。
- **V-1 快捷卡叠压**（`Card` 内容槽是 `BoxScope`，多子项直挂即共点堆叠）：改前三枚子项同起点，标题 `TextView`
  框高仅 **8px**、卡片可点击框 **317×126**、轨道节点高 **199px**；改后（内容自包 `Column`，
  加号留 `align(Alignment.TopEnd)` 覆层）文本节点 6 枚、两两交叠 **0** 对、高度集 `46,79,46,79,46,79`、
  轨道节点高 **332px**。全模块 `Card(` 内容槽调用点共 3 处（Node 扫 96 枚 `.kt` 得 4 命中，其中
  `AgentBadge.kt:33` 是注释里的字面），另两处（`feature/settings/SettingsRows.kt` 的 `SettingsCard`、
  `feature/create/CreateScreen.kt` 的 `PermissionSection` 内那张 `Plain` 卡）本已包容器。
- **V-2 gutter 像素读数**（`Modifier.screenBleed` 上报尺寸改回父级给宽）：

  | 状态 | 改前（HEAD `e00c6d7` 的 helper） | 改后 |
  | --- | --- | --- |
  | 静止 | 首卡面 `#fcfcf7` 画到 `x=3`（出血过头贴屏幕左界），`x=938` 起是页面底 ⇒ 右 gutter 卡面 **0%** | 首卡左缘回正 `x=50`（47 内边距 + 描边），卡面 runs `50-421 / 452-823 / 854-983` ⇒ 右 gutter **57.1%**、左 gutter **0%** |
  | 横滚 | 首卡左缘越过内容栏左界（可点框起 `x=29`），右侧永远出不了血 | 左 gutter **94.7%** / 右 **65.8%**（装机件复取样 94.2% / 71.4%，甩指距离不同），`x=0` 与 `x=938` 两点探到同一卡面色 |
  | 滚到底 | — | 左 **92.1%**、末卡右缘 **933–937** 回正 ⇒ 中间卡贴屏幕界、首尾卡贴内容界，与原型 `margin: 0 -18px` + `padding: 0 18px` 同形 |

  共用同一 helper 的另两轨：预设页分组 chip 轨节点由 `[47,937]` 变 `[0,984]`，静止末枚 chip 画到 **`x=956`**
  （右 gutter 非底色 23.1%）、横滚后首枚起于 **`x=27`**（左 gutter 26.6%）；产物页 chip 行内容未溢出视口
  （首枚 chip 仍在 `x=47`，无出血可测）⇒ 无回退。
  ⚠ 出血后 uiautomator 仍报节点 `[47,290][937,622]`（890 宽，父级裁剪口径）⇒ **节点框不能当出血判据**，只能读像素。
- **V-3 状态栏图标随主题**：取右侧字形带 `[700,6]–[983,64]` 的**消色差**近白像素计数（`sat ≤ 18 && luma ≥ 205`）——
  暗色改前（验收件 `shots/21-theme-深色.png`）**0**，改后 **3144**；同机翻回浅色 **0**（近黑字形 3174 / 3116 两次取样正常）
  ⇒ 双向跟随应用内主题而非系统夜间态。页面底色同步核对：暗 `#080b09` ↔ 亮 `#f1f3ea`。
  ⚠ 朴素亮度计数不可用：充电电池图标 `#18cc47`（luma 156）会把改前读数抬到「亮像素 13.46%」，须先筛掉彩色像素。
- 本腿**未覆盖**：12 型 Sheet 三段语义、`ToastHost` 调用、导航栏 / 手势区留白、TalkBack、
  `create` / `run` / `tasks` / `inbox` / `notifications` 五屏滚动与空态；字体回落与关于 Sheet 的
  版本 / 视口字面按 §5 行 7 / 12 / 13 是刻意取舍，本腿只登记不改。

### 8.1 首页精简批复测（同日第二批，装机件 `16485618a658918be7913ffb318e96c2` / 11,701,774 字节）

> ⚠ **时效**：本节的顶栏读数（`PC [522,557]` / `手机 [605,659]` 两枚**文本节点**）与「点 `PC` / 点回 `手机`」
> 的取样口径属第二批落码时的形态，同日第三批把这两项换成了图标（§5 行 15）⇒ 现盘上 `PC` / `手机` 只以
> `content-desc` 出现、`text` 形制 0 命中。其余读数（轨道删除 / 主题双向 / 冷启动筛法）构件未动，仍为现态。
> 现态复测见 §8.2。

- 构建：`:app:assembleDebug` **`GRADLE_RC=0`**（`35 actionable tasks: 4 executed, 31 up-to-date`，重跑的是
  `compileDebugKotlin` / `dexBuilderDebug` / `mergeProjectDexDebug` / `packageDebug`）；随后强制
  `:app:compileDebugKotlin --rerun` **`RERUN_RC=0`**，30 行日志里 `e:` / `w:` **各 0 行**。
- 装机件代次自证（不信 mtime）：解包 13 枚 `classes*.dex` 明文搜字面——已删的「快速开始」/「主角定妆」/「TEMPLATES」
  **0 次**，保留的「正在运行」/「待你处理」/「最近任务」/「切换端工作区」各 **1 次**；「预设专家库」剩 3 次与
  「浏览专家库」剩 1 次逐条归因后都是在用文案（预设页标题 `PresetsViewModel.TITLE`、设置页出口
  `SettingsViewModel.PRESETS_TITLE`、收件箱空态 `TasksViewModel.EMPTY_BODY`、`PresetSheet.BROWSE`）。
- 冷启动（**无 uiautomator 介入**）：`am force-stop` → `logcat -c` → `am start -W` → `logcat -d` 筛
  `FATAL|AndroidRuntime` **0 行**（该次总行数 141）、`logcat -d -b crash` **0 行**、
  `topResumedActivity=com.soforge.mobile/.MainActivity`、进程存活。同会话跑过 dump 之后同一筛法命中 90 行，
  按 §8 的判据属 dump 噪声，不计。
- **改动 1（开关移到右侧）**：顶栏节点按 x 升序＝品牌 `soforge [144,323]` → `PC [522,557]` → `手机 [605,659]` →
  铃铛 `[737,787]` → 头像 `L [832,937]`（屏宽 984，内容栏 `[47,937]`）⇒ 右侧次序 switch→铃铛→头像 **PASS**、
  品牌仍左对齐、开关落在屏幕右半。开关文本右缘→铃铛左缘 **78px**：`actionsGap` 是 7dp（18.4px），差额是
  `MiniSegment` 的容器内衬与描边盒（uiautomator 报的是**文本节点**而非容器框）⇒ 口径差，不是新间距缺陷。
- **改动 2 / 3（两条轨道删除）**：浅色首屏、浅色到底、暗色首屏三次 dump 里 `HorizontalScrollView` 节点数都 **0**
  （§8 取样时同一屏有 **2** 枚：`[47,290][937,622]` 与 `[47,777][937,1109]`，各 890×332，见 `fix/final-readings.log`）；
  被删的九条文案（快速开始 / 预设专家库 / 浏览专家库 / 主角定妆 / 续写下一章 /
  把章节拆成分镜 / 商品成套配图 / 从空白开始 / TEMPLATES）在 `text` 与 `content-desc` 上 **0 残留**。
  页面确实变紧凑：**一次向下滑动即到底**（第 2–4 次滑动「最近任务」头恒在 `y=1175`，读数不再前进），
  到底帧同时完整容「待你处理」3 行 + 「最近任务」4 行，末卡下缘与 tab 栏之间只剩留白。
- **换槽后端切换仍可达**：点 `PC` → 工作区无障碍名变「切换工作区（当前 ~/projects/dawn-forge · PC 端）」；
  点回 `手机` → 变「切换工作区（当前 「黎锻」IP 设定库 · 手机端）」⇒ `setEnd` 的换池 + 取该端池首项仍生效（§5.4）。
- **主题双向未回退**（V-3 同判据复测）：暗色 `pageBg=#080b09`、状态栏带 `[700,6]–[983,64]` 消色差近白像素
  **2988**；翻回浅色 `pageBg=#f1f3ea`、近白 **0**（同带近黑字形 2907）⇒ 与 §8 V-3 同结论。设备侧持久态已复原浅色。
- 证据件（**不入库**，`C:/Users/jsong/.qoder/tmp/1119-emulator/home-edit/shots/`）：`home-01-light-full.png`
  浅色整屏、`home-02-after-switch-pc.png`、`home-03-light-bottom.png` 到底帧、`home-04-dark-full.png` 暗色整屏、
  `home-05-light-restored.png` 复原浅色、`home-06-topbar-light-crop.png` 与 `home-07-topbar-dark-crop.png`
  顶栏特写（1888×240，肉眼核 switch→铃铛→头像）。
- 本腿**未证 / 未取**：端切换的动态 Toast（`HomeScreen.kt` 的 `TODO(F-1)` 仍未落，`ToastSpec` 要 `@StringRes`）；
  删除前两轨的「到底前」高度对照（旧装机件已被同路径覆盖，未回装）；`create` / `run` / `tasks` / `inbox` /
  `notifications` 五屏滚动与空态沿用 §8 的未覆盖清单。

### 8.2 顶栏图标档与 chip 右缘复测（同日第三批，装机件 `eb9e18445ed46e1199b11611aa2f5531` / 11,985,326 字节）

- 构建：`:app:assembleDebug` **`GRADLE_RC=0`**（`35 actionable tasks: 10 executed, 25 up-to-date`，本轮重跑含
  `mergeDebugResources` / `processDebugResources` ⇒ 两枚新 vector 过了 aapt2 校验）；随后
  `:app:compileDebugKotlin --rerun-tasks` **`RERUN_RC=0`**，日志里 `e:` / `w:` **各 0 行**。
- 冷启动两次（**无 uiautomator 介入**，`am force-stop` → `logcat -c` → `am start -W` → `logcat -d` 筛
  `FATAL|AndroidRuntime`）：**0 行**（总行数 164 / 231），`topResumedActivity=com.soforge.mobile/.MainActivity`、进程存活。
- **改动一（分段项改图标）**：顶栏 `content-desc` 节点 `PC [527,106][569,148]` / `手机 [617,106][659,148]`
  各 **42×42px = 16dp**，而 `text` 形制的 `PC` / `手机` 在浅色、深色、重启后三次 dump 里都 **0 命中**
  ⇒ 文案已退为无障碍名。顶栏顺序 `PC.cx=548 → 手机.cx=638 → 铃铛.cx=762 → 头像.cx=885`（屏宽 984）未回退。
- **图标确有落笔且色档随 active 切**（以该项**自身底色**为数基准、色差 >40 计数，避开「选中底算成墨」）：
  浅色·手机选中 PC=475px（26.9%，主笔 `#7c877d`＝`--text-3`）/ 手机=498px（28.2%，主笔 `#101711`＝`--text`）；
  浅色·PC 选中两值互换（478 / 490）；深色同理（主笔 `#708076` ↔ `#f2f5ef`）⇒ 四态两枚图标都画得出。
  同探针在铃铛盒给 508px（20.3%）⇒ 不是恒真读数。
- **选中药丸几何**（y=127 颜色游程）：容器盒 `[495,690]`（196px≈74.7dp，描边 `#d6dad0` / `#181c19`），
  选中档 `#e5e9dd`（浅）/ `#1c2721`（深）在 PC 态占 `[503,592]`、手机态占 `[593,682]` ⇒ 药丸宽 90px≈**34dp**，
  与 `MiniSegment.kt` 头注「16dp 图标 + 9dp×2 内衬」的推算吻合，且两态各自包住对应图标。
- **改动二（chip 推到行末）**：chip 节点 `[593,304][937,383]`（宽 344px 与改前同值，只位移）；改前同一节点在
  上一批的历史 dump（`1119-emulator/ui8-t2-home-tree.xml` 等 15 枚一致）里是 `[451,304][795,383]`
  ⇒ 右缘 **795 → 937**（+142px＝+54dp）。逐列像素对照（x 925..945）：浅色 chip 行卡面止于 `x=933`、描边
  `#e7e8e4` 占 `[934,936]`，统计条行同列 `#e7e8e4 [934,935]`；深色两行描边皆 `#222924 [934,936]`，
  运行 hero 卡 `[934,936] #323a35` ⇒ chip 右缘与卡片区域右缘**同列**（内容栏右界 937，§8 换算）；
  另在 y=600 / 640 / 660 三行复核统计条右界同值。PC 态（工作区名更长）chip 仍 `r=937`。
- **文本档未变样（向后兼容）**：`+` 发起页 dump 里分段项仍是文本节点 `逐次确认 [615,1849][707,1883]` /
  `full-access [747,1852][901,1880]`，该页 `PC` / `手机` 的 `text` 与 `content-desc` 命中都 **0**；
  源码侧 `CreateScreen.kt:633/634/650/651` 与 `InboxScreen.kt:235-237` 共七处 `SegOption` 全为二参形制。
- **持久态复原**：末次 `am force-stop` → `am start -W` 重启回读 `pageBg=#080b09`（深色＝`AppSettings.theme`
  默认档，本次开测首帧即此值）、手机端选中、chip `[593,304][937,383]`。
- 证据件（**不入库**，`C:/Users/jsong/.qoder/tmp/1119-emulator/home-edit2/`）：`00-home-default-dark.png`
  冷启动默认整屏、`01-home-light.png` 浅色整屏、`02-light-topbar.png` 与 `11-dark-topbar.png` 顶栏特写
  （1410×360 / 3×）、`03-light-greeting.png` 与 `12-dark-greeting.png` 问候区特写、
  `04-light-chip-vs-cards.png` 与 `13-dark-chip-vs-cards.png` 及 `06-light-pc-chip.png` chip↔卡片右缘同列、
  `05-light-pc-selected.png` / `07-light-mobile-selected.png` / `14-dark-pc-selected.png` 两态、
  `09-create-textsegment.png` 与 `09b` / `09c` 发起页文本档分段器、`16-final-restore-dark-mobile.png`、
  `17-restart-persistence.png`；同名 `ui-*.xml` 是节点 dump，`s1`–`s6.mjs` 是探针。
- 本腿**未证 / 未取**：TalkBack 实读（只核到 `content-desc` 字面进 dump）；端切换动态 Toast 仍未落
  （§5 行 14 的 `TODO(F-1)`）；两枚自造图标的**造型语义**只做了肉眼核图（`02` / `11` 特写里显示器与
  手机字形可辨），无设计侧签样。

### 8.3 tab 激活态圆点退场复测（同日第四批，装机件 `21003a5ed2c66bec45c3d91e3642a935` / 11,985,326 字节）

- 构建：`:app:assembleDebug` **`GRADLE_RC=0`**（`BUILD SUCCESSFUL in 4s`，`35 actionable tasks: 4 executed, 31 up-to-date`）；
  随后 `:app:compileDebugKotlin --rerun-tasks` **`RERUN_RC=0`**（`BUILD SUCCESSFUL in 12s`），日志里 `^e:` / `^w:`
  **各 0 行**——删块前已 grep 确认 `Box` / `Alignment` / `padding` / `size` / `clip` / `background` 在同文件他处仍被引用，
  故不留未用 import，`--rerun-tasks` 的 0 警告是坐实而非 up-to-date 假绿。
- 包件同源：本批 APK 与 §8.2 那件 **同字节数 11,985,326、md5 不同**（`eb9e1844…` → `21003a5e…`）
  ⇒ 改动确实进了包，且是纯删除、无体积位移。
- 冷启动（**无 uiautomator 介入**：`am force-stop` → `logcat -c` → `am start -W` → `logcat -d` 筛
  `FATAL|AndroidRuntime`）：**0 行**（`fix/logcat-tabdot.txt` 总 237 行＝`wc -l` 口径，按 `split('\n')` 是 238），
  `focus=com.soforge.mobile/.MainActivity`、进程存活。
- tab 栏节点几何（`ui-*.xml`，屏 984×2132 @420dpi）：`工作台 [76,2026][156,2063] cx=116` / `任务 cx=305` /
  `产物 cx=682` / `设置 cx=870`，四枚文字盒与上一批同值 ⇒ 删圆点未动列宽与基线。
- **圆点退场的决定性判据**（`t4.mjs` / `t5.mjs`，读像素不读节点框）：在列心 ±60px 内取 accent（深 `#D4F65B` /
  浅 `#405900`，曼哈顿色差 ≤60）的**连续游程**，形制＝宽 6–16px 且游程中心偏离列心 ≤8px，逐行扫 y2054..2068。
  改前（复用上一批同机件 `home-edit2/01-home-light.png` / `10-home-dark.png` 作对照，同 AVD 同密度同 tab）
  浅色、深色工作台激活列各 **9 行**命中，游程 `x[111,119]` 宽 9、中心偏移 −1.0；改后五帧（`05-home-light` /
  `01-home-dark` / `03-tasks-dark` / `07-tasks-light` / `09-final-dark-home`）形制命中**全 0 行**。
  - 带内总像素同步给出，避免只报一个口径：激活列 y2056..2066 由 **102（浅）/ 104（深）→ 26 / 28**，逐行差
    `2058:9→0 2059:9→0 2060:11→0 2061:9→0 2062:9→0 2063:9→0 2064:7→0 2065:1→0`；残留的 26 / 28 全在
    y2056–2057 两行，游程形制是 `x[134,149]`（宽 16、中心偏移 +25.5）与 `x[107,108]` / `x[117,118]`（宽 2）——
    即「台」字末笔与笔画断口，**改前改后同现**，故被形制判据排除。
  - 探针修正记录（防后人踩同坑）：首版把「圆点带」写成 y2065..2110，改前只捞到 1 个杂像素＝**假「本来就没有点」**；
    逐行打印才定位圆点实占 y2056..2064。反过来只看带内总像素也会读错：改后 `任务` 激活帧的 305 列带内有
    40（深）/ 36（浅）px，那是「务」字末笔而非点，**必须配「居中 + 宽度」的形制谓词**。
- **激活态本身没被顺手删掉**：图标带 y1968..2024 的 accent 像素数改前→改后**恒等**（浅 781→781、深 784→784）；
  文字带 y2025..2055 差 1 px（397→396、423→422），量级远小于点体量（8 行 × 9px ≈ 76px）⇒ 掉的是点、不是着色。
- **非激活列不变且判据不是恒真**：四列（116 / 305 / 682 / 870）× 七帧的矩阵里，带内像素与形制命中**只出现在
  当帧的激活列**——改前 home 帧只有 116 列非 0（305 / 682 / 870 两读数皆 0），改后 home 帧四列形制全 0；
  改后 tasks 帧的 116 / 682 / 870 三列带与形制**都 0**（连图标带也 0，即未选中项不着色），激活列换到 305 后
  其形制仍 0 ⇒ 退场对四枚 tab 一致生效，未误伤他列，也不是「探针只看激活列」的自证。
- 可见性核读：4 张 tabbar 特写（`02-home-dark-tabbar` / `04-tasks-dark-tabbar` / `06-home-light-tabbar` /
  `08-tasks-light-tabbar`，源帧裁 `0,1900,984,232` @2）肉眼复核——激活项图标与文字着色、下方无点，
  `+` FAB 与两侧留白未位移。
- 持久态复原：末帧 `09-final-dark-home.png` `pageBg=#080b09`（深色＝本批开测前态）、工作台激活。
- 证据件（**不入库**，`C:/Users/jsong/.qoder/tmp/1119-emulator/tabdot/`）：整屏 `01-home-dark.png` /
  `03-tasks-dark.png` / `05-home-light.png` / `07-tasks-light.png` / `09-final-dark-home.png`，特写 `02` / `04` /
  `06` / `08-*-tabbar.png`，节点 `ui-*.xml`，探针 `t1.mjs`（装机 + 冷启动 + 取帧）、`t2.mjs` / `t3.mjs`
  （带内计数与带界修正）、`t4.mjs`（圆点形制判据）、`t5.mjs`（四列 × 七帧的带 / 形制矩阵）。
- 本腿**未证 / 未执行**：按压缩暗 `alpha 0.65` 未复测（需按压态取帧，与 §8.2 同口径欠账）；TalkBack 读屏未实读
  （圆点本无 `contentDescription`，理论不影响朗读，未证）；本模块无 `test` / `androidTest` 源集（§6），
  **无可运行的聚焦用例**，判据只剩编译器 + 像素；仓级五闸与 `smoke:desktop` 本棒未跑（改动限
  `apps/phone/` 两文件，该目录无 `package.json`，故 `npm test` / `typecheck --workspaces --if-present` 也不解析它）。

### 8.4 端切换 Toast 与五屏滚动 / 空态取证（同日第五批，装机件 `eb564da83cc9b6b14e20dfe15a47d421` / 11,985,738 字节）

- 构建：`:app:assembleDebug` 两轮 **`GRADLE_RC=0`**（接线后 `35 actionable tasks: 10 executed, 25 up-to-date`
  含 `mergeDebugResources` ⇒ 新串过了 aapt2；`ToastHost` 修复后 `4 executed, 31 up-to-date`）；
  `:app:compileDebugKotlin --rerun-tasks` **`RERUN_RC=0`**（两轮），日志 `^e:` / `^w:` **各 0 行**。
- 冷启动（无 uiautomator 介入，口径同 §8.2）：**`FATAL|AndroidRuntime` 0 行**（`fix/logcat-vr.txt` 132 行
  ＝ `split('\n')` 口径、`wc -l` 131；`fix/logcat-vr2.txt` 159 行），`focus=com.soforge.mobile/.MainActivity`、进程存活。
  ⚠ **新增探针口径**：Toast 窗口里若夹跑 `uiautomator dump`，logcat 会多出 **5 行 `AndroidRuntime`**——
  pid 属 `com.android.commands.uiautomator.Launcher`（`START com.android.internal.os.RuntimeInit`），
  是 dump 工具自身的 VM 启动、**不是本 App 崩溃**。FATAL 计数只能在无 dump 窗口取；本批两个无 dump
  窗口的读数是 13 行 / 22 行，FATAL 均 **0**。
- **先红后绿（§5 行 18 的位移缺陷）**：首版装机件 `f0693079dca214f3141a9b8ff2936e1c` 下，浅色切 PC 的
  出现帧相对基帧在 **y0..420 差 5,926 px、y1700..2132 差 0 px**，且同帧 dump 里 `端 · ` **0 命中**
  ⇒ Toast 画在屏幕顶部（容器只 `fillMaxWidth()`，宿主不传 modifier，根 `Box` 默认 `TopStart`）。
  改 `fillMaxSize()` 后复测三态：卡带 y1780..1940 差 **50,064（浅·PC）/ 45,456（浅·手机）/ 42,812（深·手机）px**，
  包围盒恒 **y1805..1900**，节点 `[318,1831][724,1875]` / `[342,1831][700,1875]`。
- **文案逐字对原型**：`PC 端 · ~/projects/dawn-forge` / `手机端 · 「黎锻」IP 设定库`。`endLabelOf` 取的是
  `core.js:87` 的「PC 端 / 手机端」，**不是**分段按钮上的「PC / 手机」；后半与该端池首项、以及同帧 chip 的
  无障碍名 `切换工作区（当前 … · … 端）` 三处同源 ⇒ Toast 说的就是实际落点。
- **自动消失**：出现帧后 2.6–2.9s 再取帧，卡带差 **0**（`44-toast-pc-gone.png` / `47-toast-mobile-gone.png` /
  `95-toast-dark-gone.png`），`briefcase` 图标随卡一起退场 ⇒ 2400ms 计时器与 `dismissToast` 生效。
- **同值短路未被破坏**：已选 PC 时再点 PC，卡带差 **0**（`91-toast-dark.png`）⇒ `flows2.js:649` 的短路仍在前面。
- **五屏滚动**（浅色；`swipe 492,1600 → 492,620 @420ms`，判据＝首帧↔末帧内容带 y300..1860 的像素差，
  滚动到底的判据是**连续两帧差 < 400**）：

  | 屏 | 入口 | swipes | Δ(300..1860) | 滚动容器 / 最下内容 |
  | --- | --- | --- | --- | --- |
  | tasks | tab 任务 | 9 | 653,571 | `ScrollView [47,5][937,1832]`，最下文本底缘 **1800**（在容器内） |
  | inbox | 首页「收件箱」弱链 `[800,1378][890,1422]` | 2 | 495,359 | `ScrollView [47,199][937,2058]`，底缘 1890 |
  | notifications | 顶栏铃铛 `desc=通知中心，5 条未读` | 2 | 330,939 | 同上，底缘 1860 |
  | create | tab 栏 `+`（`desc=发起新任务` `[462,1943][525,2006]`） | 4 | 782,581 | `ScrollView [47,199][937,1751]`，其下是固定策略行（`逐次确认` / `full-access` 底缘 1883） |
  | run | 首页 hero 卡「续写第 3 章 · 雨夜来客」 | 2 | 591,769 | `View [47,359][937,1721]` + 一枚 `HorizontalScrollView`，其下是固定输入行（底缘 1877） |

  tasks 一屏另有细节：到底后连续 8 次 swipe 的帧间差恒为 **864 / 832**，那是 `StatusPill` 的 `softPulse`
  在动而列表不动 ⇒ 「帧间有差」不等于「还在滚」，判据要带阈值而非 `Δ>0`。
- **空态**（逐屏按可触发性分流，未伪造）：
  - **inbox 已证**：筛选「已处理」计数 **0** → 点进即出 `EmptyState`，节点 `这里还没有记录 [366,639][618,691]`
    + 正文 `[196,704][789,796]`，特写 `72b-inbox-empty-crop.png` 里 inbox 图标盒 / 标题 / 两行正文 /
    「+ 发起任务」CTA 齐。
  - **tasks 不可达**：四桶计数现读为 全部 **7** / 运行中 **2** / 待审批 **3** / 已完成 **2**，无 0 档
    ⇒ 该屏空态需条件「某筛选桶为空」，演示种子下不成立。
  - **artifacts 不可达**（同族旁证，非指派屏）：全部 **13** / 图 **5** / 文档 **5** / 数据 **3**，同样无 0 档。
  - **notifications 不可达**：判据是 `notifications.isEmpty()`，种子有 5 条且界面无清空入口（`markAllRead`
    只改已读位、不删行）。
  - **run 不可达**：该屏 `EmptyState` 挂在 `if (arrived)`（`runId` 未命中）分支，界面上没有通往不存在运行的入口。
  - **create 无空态**：`CreateScreen.kt` 现扫 **0 处** `EmptyState`（表单屏，无列表空态）。
- **深色补两屏**：tasks 与 create 的 top / bottom 四帧，Δ(300..1860) = **659,247** / **738,430**；
  末帧 `84-end-dark-home.png` `pageBg=#080b09`（深色＝本批开测前态，已复原）。
- 证据件（**不入库**，`C:/Users/jsong/.qoder/tmp/1119-emulator/verify-round/`）：
  Toast 三态 `42/45-toast-{pc,mobile}.png` 与 `43/46-*-crop.png`（修复前首版）、`50/52-toast-{pc,mobile}.png`
  与 `50b/52b-*-crop.png`（修复后浅色 3× 特写）、`54-toast-gone.png`、`91-toast-dark.png`（同值短路）、
  `94-toast-dark-mobile.png` + `94b-toast-dark-crop.png`（深色）、`95-toast-dark-gone.png`；
  五屏 `60-tasks` / `62-inbox` / `64-notif` / `66-create` / `68-run` 各 `-top.png` 与 `-bottom.png`，
  深色 `80/81-tasks-dark-*.png`、`82/83-create-dark-*.png`，空态 `72-inbox-empty-light.png` + 特写；
  节点 `ui-*.xml`、日志 `logcat-toast-window-clean.txt` / `logcat-toast-window-dark.txt`，
  探针 `v1`–`v7.mjs` 与 `d1`–`d4.mjs`。
- 本腿**未证 / 未执行**：TalkBack 实读（Toast 的 `liveRegion` 与 Sheet 让位仍未验）；`raised = true`
  的 96dp 上移**未取帧**——顶栏这条路会先 `sheets.close()`，无法让 Sheet 与 Toast 同场；
  logcat **没有** Toast 记录（本 Toast 是 Compose 自绘，不经 `NotificationManager`），故旁证只剩
  「无崩溃 + 像素 + 节点」三件；五屏只证「能滚 + 末项不被裁」，未证惯性滚动与回弹；
  `run/{runId}?focus={stepId}` 的深链定位未测；仓级五闸与 `smoke:desktop` 本棒未跑。

### 8.5 目录改名 `apps/mobile-android` → `apps/phone` 后的构建复验（2026-12-18 第六批，本批只改文本）

- 改名是**目录级**：包名 `com.soforge.mobile`、Gradle 坐标 `:app`、`settings.gradle.kts` 里
  `rootProject.name = "SoforgeMobile"` 均未动，故构建面**理论上无影响**——本节是把这句话变成读数。
- 命令（均 `-p D:\code\github\soforge-harness\apps\phone`，缓存 Gradle `9.8.2` + JBR OpenJDK 25.0.3 +
  `ANDROID_HOME` 指本机 SDK，`--offline --console=plain`）：
  1. `:app:assembleDebug` → **`BUILD SUCCESSFUL in 15s`**，`35 actionable tasks: 16 executed, 19 from cache`，
     包装器退出码 **0**。产物 `app/build/outputs/apk/debug/app-debug.apk` **11,554,754 字节 /
     md5 `e40a25a2fb96af172d3dbfbbf2ba0b20`**——比旧目录那枚（§8.4 的 `eb564da83cc9b6b14e20dfe15a47d421` /
     11,985,738 字节）少 430,984 字节，但**不是内容差**：`unzip -v` 逐条目对照两枚 APK，
     **198 条目 ↔ 198 条目**，按（条目名、未压缩字节、CRC-32）三元组比对**差异 0**（13 枚 `.dex` 两侧同），
     压缩后体积差属 deflate 排列。⇒ 改名没改变打包内容，§8.2–§8.4 的真机读数对这枚仍等价成立。
  2. `:app:compileDebugKotlin --rerun-tasks --no-build-cache` → **`BUILD SUCCESSFUL in 27s`**，
     `14 actionable tasks: 14 executed`（**全部真跑**，排除「1 里 `compileDebugKotlin FROM-CACHE` 才绿」这种解释），
     退出码 **0**，日志 `^e:` / `^w:` **各 0 行**。第 1 步的缓存命中本身也说明**构建缓存键不含绝对目录名**。
- **本目录没有 `local.properties`**（那件属被忽略的本地文件，改名时留在旧目录）⇒ 第 1 步是「缺它时 AGP 按
  `ANDROID_HOME` 回落」这句话的**直接证据**；日志里无 `sdk.dir` 相关告警。
- 产物没有污染 git 面：新目录下 `git status --porcelain -uall apps/phone` 现读 **`??` = 0**；不带 `-uall` 的
  `git status --porcelain --ignored apps/phone` 现读 `!!` = **3** 条（目录级 `.gradle/`、`build/`、`app/build/`）
  ⇒ 随目录搬走的 `.gitignore` 在新位置生效。
- ⚠ **旧目录节点仍在盘上，且里面有 16 件现在算「未跟踪」**（`git status --porcelain -uall apps/mobile-android`
  现读 `??` = 16）：15 件 `.gradle/**`（`.lock` / `.bin` / `gc.properties`）+ 1 件 `local.properties`。
  成因是**本目录的 `.gitignore` 已随改名移到 `apps/phone/`**，而根 `.gitignore:11` 只有 `build/` 一条挡得住
  `build` / `app/build`（那两棵确实仍被忽略）。⇒ 收口时**不要** `git add -A` / `git add apps`（会把这 16 件扫进
  暂存区）；要清理请**点名**这些路径，本批未进入也未删除该目录（外部进程持锁）。
- 本批**未做 / 未证**：**没有重新装机与真机复验**——本批只改文本（本文件 + `design/mobile-android/ARCHITECTURE.md`
  的路径名），且上面那组 (名, 字节, CRC-32) 三元组对照已证新旧两枚 APK 打包内容逐条目全等 ⇒ §8.2–§8.4 的
  真机读数按内容仍成立，但「新目录构建出的那枚 APK 在设备上的表现」这一臂**未实测**；APK 内单条目**正文字节**
  未逐一比对（判据是 CRC-32，非文件哈希）；仓级五闸与 `smoke:desktop` 未跑（本模块不在其扫描面，§6）。

### 8.6 会话页输入区重构与配置条复测（同日第七批，终版装机件 `3225210e5757a6bd7aee7dc0f15ce979` / 11,987,746 字节）

- 环境同 §8 首腿：AVD `Medium_Phone_API_37.0`，`wm size` 覆盖 **984×2132**、density **420**（1dp = 2.625px）。
  驱动脚本与逐条读数落 `~/.qoder/tmp/1119-emulator/`（`drive-q1..q13.mjs` / `out-q*.json` /
  `shots/*.png` / `ui[a-m]-*.xml` 节点转储），**不入库**。本模块无单测、无 lint 脚本（§6），故本节是这四项改动的
  **唯一**行为证据；构建面另见 §3.1（终版 `assembleDebug` 退出码 **0**，`:app:compileDebugKotlin` 真跑、`^e:` / `^w:` 各 0 行）。
- **四项的正面读数**：
  · **tab 换档**：第 4 枚显示「我的」，图标是人形（`T1d`：字形亮区 **14.9×15.2dp** / 465 亮像素，
    `shots/b-04-tab4-icon.png`），点进去仍是原设置页（`T2`），tab 栏可点项 4 + 中央新建 FAB（`T1b`）。
  · **配置条**：收起态摘要行就是发起页那条 `createSummary`（`T4a`：`小说创作智能体 · workspace · 2/2 个工具 ·
    逐次确认 · full-access`，5 段、无 pill、chevron 描述「展开运行配置」）；展开三段齐备（`W0`）、面板限高顶到额度
    （`U2c`：626px＝238.5dp ≈ 0.34 × 1,863px）；切专家出「已调整」且摘要换档（`W1`：`2/2 个工具` → `3/3 个工具`）；
    下滚到 03 / 04 段、作用域说明与再发起键齐备（`W2`）；「按此配置新建会话」起新会话、旧会话无残留 pill（`W3`）；
    档位分段器点 `ask` 后摘要末段由 `full-access` 变 `ask`（`W4`，同会话内与 `W1` 的 after 读数对照）。
  · **输入卡**：最小态 **348px＝132.6dp**（`G0` / `K0` / `M0` / `P0` 四跑同值），文本区节点 **68.2dp**；
    动作条两颗键按像素带量得 **41.9dp / 33.9dp** 且都在卡内（`U1c`；节点口径不可用——`uiautomator` 把可点节点抬到
    48dp 最小触控框，44dp 与 34dp 在节点里同形）；空草稿发送键 `#1c2721`（禁用档），有内容转 `#d4f65b`（`K5` / `L2`）。
- **两枚只有真机才会现形的缺陷（都已修并复验）**：
  1. **动作条下方 50dp 死白**：文本区挂 `weight(1f, fill = false)` 时 Column 只按**自然高**排它，132dp 下限由卡自身
     顶开、余量全落在动作条**下面**（改前实测卡 y1685..2031 / 动作条 y1770..1880 / 空带 **133px ≈ 50dp**）。改给文本区
     自身 `heightIn(min = 68.dp)` 后复测：空带只剩卡的下内距 **16px＝6.1dp**（`U1b`）。
  2. **长草稿把动作条挤出屏幕**：只给卡设上限时，1,443 字让文本区自然高吃满卡额度（节点 y1453..2079＝626px），
     动作条整条落到屏外 ⇒ **用户无法发送**（`shots/defect-actionbar-offscreen-c3.png`，卡描边画到 y≈2100；
     842 字时发送键底边 y2066 尚在屏内，故故障阈值在 0.8k～1.4k 字之间）。修法＝文本区上限＝卡额度 −
     `CardChromeHeight`（64dp）。终版复测（`out-q11.json` / `out-q12.json`）：229 字→179px、479 字→296px、
     759 字→**481px**、717 字→**481px**（两跑**异字数同高**＝平台期），此时发送键 y1896..2022 仍在屏内（`L4`），
     删到上限以下后回落到 179px（`N4`＝上限非粘滞）。
- **键盘态**（补 `imePadding` 后，`out-q13.json`）：IME 面板顶边 **y=1356**（高 776px＝295.6dp）。footer 四件
  **零覆盖**：配置条 687..842 / 快捷回复 507..606 / 文本区 984..1206 / 发送键 1174..1300，余量 **56px**（`P2`），
  时间线仍有 8 个可见节点（`P4`）。键盘把 footer 可用高压掉 ⇒ 卡的 0.40 额度跟着收紧（文本区从 68.2dp 涨到
  84.6dp 后停住）＝上限读数是活的。对照臂：未加 `imePadding` 的那版同样操作，整段 footer 在键盘之下
  （`shots/b-52-long-kbd.png`）。取数判据的更正记一笔：三列亮像素版会被卡内亮色文本污染（`q12` 据此得
  imeTop=1107 的假读数，把 PASS 误判成 `L1` FAIL），换「卡片外侧两列 x=20 / x=964」后三帧同读 **1350/1356** 才可用。
- **本批未做 / 未证**：`adb input text` 有丢字（请求 1,200 字实测落 302 字），超长草稿只到 ~1.4k 字一档；
  浅色主题下的键盘态未取（本 AVD 的 Gboard 是亮面板、app 走深色档）；只测 984×2132 / 420dpi 一档，小屏与
  折叠态未复算；**配置面板展开 + 键盘同开**这一格未取数；在线出图 / 真后端不属本模块（演示数据是内存态，
  `force-stop` 即复位，末腿已 force-stop 且 `ps` 现读进程不在 ⇒ 演示数据未留脏）。

## 12. 真实接入批（2026-12-18 晚）：手机本地工作区 + Agent Long Task Spec + 真模型

- **端切换语义**（顶栏 `pc` / `mobile` 分段开关）：
  - `mobile`＝**手机作为工作区**：任务内容与产出真实写入手机目录 `soforge-harness/projectN`
    （设备根目录；未授权「所有文件访问」时回落 `Android/data/com.soforge.mobile/files/soforge-harness/`，
    设置/工作区 Sheet 里可一键跳授权页）；新建工作区默认顺延 `project1/2/3…`，也可用户命名
    （`core/longtask/PhoneWorkspaceStore.kt`、`feature/sheet/WorkspaceSheet.kt`）。
  - `pc`＝**PC 作为工作区**：手机为遥控端（候选池仍是 PC 工作区种子；真实 PC 会话同步通道待下一批）。
- **预设锁定**：`mobile` 档下 `repository.presets()` 只暴露 `Preset.requiresComfy`（候选环境含 comfy /
  出图链 / 文生图工具）的预设；`pc` 档展示全部 15 枚。真机实测发起页在手机档只剩 9 枚出图类预设、
  设置页「预设专家库 9 位」。
  ⇒ **本条方向已于 1130 C3-① 翻正**：手机不集成 ComfyUI，故手机档现**排除** `requiresComfy` 的预设
  （`DemoRepository.presetsFor` 用 `filterNot { it.requiresComfy }`），`pc` 档仍全量。上面两句的现在时随该翻正失效，
  其「9 枚」读数只作**旧方向**的真机记录保留；新方向的手机档枚数若按该读数反推＝15 − 9＝**6 枚**
  （口径：`SoforgeData.PRESETS` 全量 15 枚（2026-12-19 Node 读盘，计数对象＝该属性段内的 `Preset(` 字面）
  减去 `requiresComfy` 命中的 9 枚；该属性是派生值，
  判据＝环境候选含 `comfy` ∥ 流程是出图链 ∥ 工具开关开了文生图），但本批**未起 App 取运行时读数**
  （欠账见 §13 与 `NX-05`）。
- **手机直连远端模型**：`core/llm/DeepSeekClient.kt` 用 JDK `HttpURLConnection` + `org.json` 直调
  `/chat/completions`，默认模型 `deepseek-flash`（DeepSeek-V4.1 Flash），密钥取 `SettingsStore.modelApiKey`
  （本机存储、掩码显示，不落日志）；`ModelSeed` 演示模型字面已退场。
- **Agent Long Task Spec（Kotlin 侧）**：`core/longtask/LongTaskSpec.kt`（四键策略 fail-closed、
  `unit`/`progress` 折叠投影、台账 `{version:1,runId,sessionId,units,updatedAt}` 严格解析）+
  `PhoneLongTaskRunner.kt`（JSON 调用信封、`plan` 预算预检、`report_unit`、`write_article`、
  `read_workspace` 白名单、`finish`、回合超限失败、同 key 续跑、done 带 artifactPath 产物核验）。
  图像类工具调用明确拒绝并引导写提示词文件（手机不集成 ComfyUI）。
- **运行页**：`RunScreen` 头部新增「长任务进度」卡（done/total + 当前单元 + 单元状态），数据来自
  `repository.longTask(runId)`；运行结束落产物（工作区文件）、总结卡与通知。
- **Logo**：`res/drawable/ic_mark.xml` 现为「圆弧 + 斜线 + 圆点」的原型样式（24dp 单色矢量，随调用方 tint；
  启动图标 `android:icon`、顶栏 `SoforgeIcons("mark")` 与关于页 `AboutSheet.ICON` 共用这一枚）。
  〔原句：「`res/drawable/ic_mark.xml` 重绘为『机器人手持锤子』（24dp 单色矢量，随调用方 tint）」〕
  该「机器人手持锤子」重绘（2026-12-18）已于 2026-12-23 按用户裁定整件还原：还原后的文件与
  `git rev-parse 1ecfc81~1:apps/phone/app/src/main/res/drawable/ic_mark.xml` 的 blob `9c9ec30` 逐字节同源
  （该次矢量改动被混编进 docs 提交，归因见 `f6097ca`），并与旧设计稿 `<symbol id="ic-mark">` 的 pathData 一致。
- **实测读数**（2026-12-18，Medium_Phone_API_37.0，984×2132）：
  - `:app:assembleDebug` 退出码 0（BUILD SUCCESSFUL）。
  - 真机操作：设置页保存 key → 显示「已设置 · ••••e3a2」；发起页选「角色智能体」写目标并启动 →
    21s 内完成，运行页显示「已完成 · 关键步骤 24/24」「长任务进度 2/2」与两个单元 done。
  - 落盘：`/sdcard/Android/data/com.soforge.mobile/files/soforge-harness/project1/outputs/{rain-core.md,rain-variants.md,rain.md}`；
    台账 `.soforge/long-task/a2f1e2936cc91a38/a2f1e2936cc91a38.json`（version 1、2 单元 done、artifactPath 齐备）。
  - 真模型协议冒烟（同提示词协议 + `config/config.local.yaml` 真实 key）：`deepseek-flash` 6 轮完成
    plan → report_unit(running) → write_article → report_unit(done) → 交付清单，落盘 5059 字节。
  - 未执行：PC 作为工作区时的真实会话同步（无宿主桥接）；`read_workspace` 非空白名单臂的真机复跑；
    真机新建工作区改名臂（Sheet UI 已见，未逐臂点）。

## 13. 1130 批（2026-12-19）：手机作为工作区的现场落码面（代码与文档随收口轮入库）

> 归口文档＝`docs/ULTIMATE.md` §5／§30（原 `docs/02-需求/1130-跨端工作区手机落码与PC登记/` 五件套已于 2026-12-30 归档至 `docs/archive/2026-12-30/docs/02-需求/1130-*`；该归档目录已于 2027-01-01 清空，判据与未执行臂以 `docs/ULTIMATE.md` 与 `docs/REFACTOR-ROADMAP.md` 的现读口径为准）。
> 「PC 作为工作区」与桌面同步腿**只登记未落码**（用户裁定），待办逐条见 `docs/ULTIMATE.md` §28.2
> 的 `NX-01`…`NX-08`。本节只记工程事实，不复述设计。
> **在册地位**：`apps/phone` 自 2026-12-19 经用户授权正式在册（`AGENTS.md`＝「在册客户端两枚」，判定收口见 `NX-08`）；在册＝路线地位，不等于已验收——真机臂与单元层本轮未执行。

- **新增落盘面**（都在会话绑定的工作区目录内，不进应用私有 DB、无 schema 迁移）：
  - 运行归档 `.soforge/runs/<sha16(runId)>.json`——`PHONE_RUN_ARCHIVE_VERSION = 1`、三枚键集闭包
    `ARCHIVE_TOP_KEYS`／`ARCHIVE_RUN_KEYS`／`APPROVAL_KEYS`（任一层未知键或版本不符 ⇒ 整份判 null）、
    `PHONE_RUN_ARCHIVE_MAX_BYTES = 1 MiB`（超限整份拒写）、`writeAtomic` 临时文件＋rename；
    扫描侧 `listArchives` 按 `lastModified` 新→旧取 `ARCHIVE_SCAN_MAX = 50` 份，坏文件跳过不整批失败。
  - 台账仍 `.soforge/long-task/<sha16(sessionId)>/<sha16(runId)>.json`（`LongTaskLedger.VERSION = 1`、
    `PhoneWorkspaceStore.MAX_LEDGER_BYTES = 256 KiB`），本批改的是 **`sessionId` 的取法**（见下条）。
  - **优先级口径＝产物为准、台账为镜像、归档只是重启恢复的列表快照**：三者不互为事实源，
    产物正文与预览一律从盘重建，归档里不复制正文。
- **第 5 枚持久化键** `AppSettings.workspaceId`：修的是上一批「当前工作区不落盘 ⇒ 重启回到池首枚、把上次现场
  读成另一个目录」的行为缺陷。冷启动回流键集 4 → 5；空串或越池由 `DemoRepository.ensureWorkspaceInPool`
  归一为该端池首枚（`SettingsStore` 本身看不到池，不做校验）。
- **契约订阅增量**：只多一枚 `reconciliation(): Flow<ReconciliationSummary>`（只读、`DemoRepository` 唯一实现），
  命令面本批零新增；订阅枚数 15 → 16（口径见 §1 数据行）。
- **三处界面新面**：运行页暂停横幅正文（§5 行 23）、工作区 Sheet 的「本机现场」行（§5 行 24）、
  审批 Sheet 承载的单元边界门三态（§5 行 25）；发起页另有一行「被端规则换了预设」提示
  （`CreateCopy.endFallbackNote`，只报名字不报 id）。
- **两条行为修正**（不是新增能力）：**a)** `presetsFor` 过滤方向翻正（§12「预设锁定」条末）；
  **b)** 台账命名空间从 `run.id` 改为 `phoneSessionId(workspaceId, presetId)`＝**工作区 × 预设**，
  否则每次运行都是新命名空间、跨运行接档结构上不可达。
  ⇒ 代价按实登记：改动前写下的 `.soforge/long-task/<sha16(runId)>/…` 目录**不被新代码读取**（哈希变了），
  成孤儿件——不删、不影响产物与归档，只是旧现场接不上档，要在真机上验接档须重跑一次。
  §12 那条台账路径读数（目录名与文件名同哈希）自此只属旧形制。
- **磁盘写不占主线程**：`core/longtask/PhoneDiskWriter.kt`——单线程 executor、待写按 key 覆盖合并、
  `draining` CAS、写失败只计数不抛；`awaitIdle` 与 `diskWriteStats()` 只供取证／测试线程，
  持锁处（`archivePhoneRunLocked`）只做序列化。
- **凭据与边界**：环境项只读「Key 是否为空」的布尔（`envsFor` 里 `modelApiKey.isBlank()`），值本身不经
  订阅面外流、不进归档正文；归档不含绝对路径与任何凭据字段；本批零 `android.util.Log` 面未变。
- **MCP 面零改动**：`report_unit`／`read_workspace`／门审批／归档都不进 MCP 四工具（1130 `R-13`）。
- **本批唯一执行的判据臂**（2026-12-19，Windows 11 + Android Studio JBR，`--offline`）：
  `./gradlew :app:compileDebugKotlin --offline --no-build-cache --rerun-tasks` → **RC=0**、
  `BUILD SUCCESSFUL in 12s`、`14 actionable tasks: 14 executed`；
  `./gradlew :app:assembleDebug --offline` → **RC=0**、`BUILD SUCCESSFUL in 10s`、
  `35 actionable tasks: 5 executed, 30 up-to-date`，产物 `app/build/outputs/apk/debug/app-debug.apk`
  11,987,746 B。第二腿的 `30 up-to-date` 已按盘核过是增量而非跳过（同刻另有 `packageDebug` 等 5 条 executed，
  且 APK mtime 落在该跑之后）；**判定编译真跑过必须带 `--no-build-cache --rerun-tasks`**，
  否则 `UP-TO-DATE`／`FROM-CACHE` 是跳过不是编译。
- **收口轮复跑（2026-12-19，同旗标）**：严格腿 `--offline --no-build-cache --rerun-tasks :app:compileDebugKotlin`
  → **RC=0**、`BUILD SUCCESSFUL in 46s`、`14 actionable tasks: 14 executed`（日志 `^e:`／`^w:` 各 0 行）。
  与上面 12s 那次相比只有耗时差、无改动差：该轮之后本目录仅 README 与 `docs/02-需求/1130-*` 被改写（该目录曾归档至仓内 `docs/archive/2026-12-30/`，归档已于 2027-01-01 清空），Kotlin 源面未动。
- **未执行臂（实名，一律不计入通过面）**：本批未起模拟器、未装 APK、无 `adb` 交互 ⇒ 冷启动真盘恢复读数、
  「删产物→重启→卡片消失」的产物为准臂、门卡三态实点、暂停／停止／收口／重置后的「待确认门数＝0」、
  跨运行接档（含 `artifact-present`／`artifact-missing` 两组）、两端预设条数、填／清 Key 两态、
  发起页提示行渲染、现场行渲染、慢速存储下的卡顿与 ANR、未授权回落全流程、读屏表现——
  逐条见 1130 方案验收 §4 的 12 项。加上 §6 那条「无 lint 配置、无测试」（现读 `app/src/` 只有 `main` 一棵），
  本批的回归网实际只剩编译与真机两臂，真机臂本轮未开。
- **提交状态**：立项至取证轮本批未 `git add`／未 `commit`／未 `push`（当时现读 HEAD 仍 `4ffabd9`）。同窗口另有并发批在本仓提交又回退（HEAD 一度到两枚 docs 提交、对象现不可解析），读数与归属见 1130 方案验收 §6。**收口轮（2026-12-19）**：用户授权「正式将移动端注册……提交并且推送」，本批手机代码与 1130 文档随收口提交入库（复算＝`git log --oneline -1 -- apps/phone`），该提交同时携带 2026-12-18 手机接入批的未入库面、不拆分；`apps/desktop`／`config`／1131 五件套等他批面本轮仍未 stage。`apps/phone` 相对 HEAD
  整体未入库、混有 2026-12-18 两批的未提交面 ⇒ **不存在「只含 1130 改动」的 diff**；归属探针＝`app/src/main` 下逐件
  `1130` 标记现扫＝**16 件**（口径必须限源集：同一条扫 `apps/phone` 整目录会连 `app/build/` 的合并资源中间件一起命中，
  那次实测 102 件、其中 86 件是构建产物里的 `1130` 字面，不是本批改动）＋文件头自述新增的两件 `core/longtask/PhoneRunArchive.kt`／`PhoneDiskWriter.kt`
  （`core/longtask/` 整目录未跟踪、五枚 `birthtime` 同落 13 分钟窗口，git 与时间戳都分不出本批新件，
  故只作线索——见需求清单 §1.3），不用行计数。
