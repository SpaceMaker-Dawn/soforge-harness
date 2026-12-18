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
| 数据 | `SoforgeRepository` 契约（13 订阅 + 命令面）与 `DemoRepository` 唯一实现、`SettingsStore`（三键持久化）、seed | `core/data/` |
| 派生态 | `SoforgeUiState`(Holder) / `StatsCalculator` / `RunTicker` | `core/state/` |
| 文案 | chrome 串全在 `res/values/strings.xml`（枚数现扫 `grep -c "<string name=" app/src/main/res/values/strings.xml`，2026-12-18 第五批后为 24）+ `values-en` 空壳 | `res/values/strings.xml` |

## 2. 在 Android Studio 里跑起来

1. **打开 `apps/phone/` 目录本身**（不是仓库根）：仓库根是 pnpm monorepo，
   **没有任何 Gradle 脚本**（实测根目录无 `settings.gradle*`），只能以本目录为 Gradle 工程根打开。
   （本目录 2026-12-18 前名 `apps/mobile-android`，那次只改**目录名**：包名 `com.soforge.mobile`、
   Gradle 坐标 `:app` 与 `settings.gradle.kts` 里的 `rootProject.name = "SoforgeMobile"` 均未动；
   下文各批读数里出现的旧目录名同指此处。）
2. **本工程不放 `gradlew` / `gradle-wrapper.jar`**（wrapper 的生成与版本对齐见 `gradle/wrapper/README.md`）。
   本机 2026-12-18 的实测跑法是直接用缓存的 Gradle 发行版（无需 wrapper）：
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
| Gradle | 声明侧最低 `8.9`；**本机实跑 `9.8.2`**（无 wrapper，直接用缓存发行版） | AGP 8.7 要求 ≥8.9，见 `gradle/wrapper/README.md` |
| Kotlin | `2.0.21` | §7 RISK-01：Compose 编译器只由 `org.jetbrains.kotlin.plugin.compose` 提供，**禁止**改回 `composeOptions.kotlinCompilerExtensionVersion` |
| Compose BOM | `2024.12.01` | §2.4：Compose 依赖一律走 BOM，不写传递版本（解析出 ui/foundation `1.7.6`、material3 `1.3.1`） |
| `androidx.core:core-ktx` | `1.15.0` | §2.2 |
| `androidx.activity:activity-compose` | `1.9.3` | `enableEdgeToEdge()`。**`LocalActivity` 在本版不存在**（实测该 AAR 的 `classes.jar` 只有 `LocalActivityResultRegistryOwner` / `LocalFullyDrawnReporterOwner` / `LocalOnBackPressedDispatcherOwner`）——RISK-13 的退出键改用 `MainActivity` 传入的 `onExit = ::finish`，不取 CompositionLocal |
| `androidx.lifecycle:*-compose` | `2.8.7` | `collectAsStateWithLifecycle()` |
| `androidx.navigation:navigation-compose` | `2.8.5` | §2.5 |
| `androidx.datastore:datastore-preferences` | `1.1.1` | §4.8 三键持久化 |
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

## 6. 已知缺口与未验证面

- **编译面已闭合**（§3.1）：`:app:assembleDebug` 通过，语法 / API 名 / `@OptIn` 覆盖 / material3 `1.3.1`
  里各组件的参数形制都过了编译器。**运行时面已开五腿**（§8 首腿 + §8.1 首页精简批复测 + §8.2 顶栏图标与
  chip 右缘复测 + §8.3 tab 激活态圆点退场复测 + §8.4 端切换 Toast 与五屏滚动 / 空态取证，同为 2026-12-18 模拟器），
  §8.5 是目录改名后的**构建**复验（非真机腿，故不计入这五腿），
  三条只在真机能暴的运行期缺陷（快捷卡叠压 / 出血只单边 / 状态栏不翻明暗）已修并复验；
  其中「快捷卡叠压」与「首页轨道出血」两读的宿主构件（`HomeRail` / `QuickCard`）已在同日第二批随首页精简删除，读数转历史。
  第五腿另暴露并修掉一枚**只有真实调用点才会现形**的缺陷：`ToastHost` 容器没铺满整屏，卡片落在屏幕顶部
  （§5 行 18 与 §8.4）。
  **仍未证的运行期面**：12 型 Sheet 弹出与返回键三段语义、`SheetScaffold` 经宿主可达、
  导航栏与手势区留白、TalkBack 读屏表现；五屏滚动与空态已按 §8.4 收口，其中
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
