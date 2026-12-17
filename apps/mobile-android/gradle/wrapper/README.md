# Gradle Wrapper 说明（为什么这里没有 `gradlew` / `gradle-wrapper.jar`）

落码那几批的环境是 Windows + Node，**无 JDK / Gradle**（见 `design/mobile-android/ARCHITECTURE.md` §0.3 当时的实测），
而 wrapper 需要的 `gradle/wrapper/gradle-wrapper.jar` 是**二进制**、`gradlew` 是含 CRLF 约束的 shell 脚本，
在那种环境手工拼装只能凭记忆伪造字节，风险高于收益。因此本目录**只留说明，不放占位文件**。

> 2026-12-18 更新：本机现在有 JDK（Android Studio JBR，OpenJDK 25.0.3）与缓存 Gradle，**本棒仍未生成 wrapper**
> ——构建直接用缓存发行版的 `bin\gradle.bat` 跑通（命令见模块 `README.md` §2 第 2 条），补 wrapper 属可选清理项，
> 不是产出 APK 的前提。要补就在工程根执行
> `"<…>\gradle-9.8.2\bin\gradle.bat" wrapper --gradle-version 9.8.2`（会同时生成 `gradlew` / `gradlew.bat` / jar / properties）。

## 版本对齐要求（2026-12-18 本机实测值）

| 项 | 取值 | 说明 |
| --- | --- | --- |
| AGP | `8.7.3` | 见 `gradle/libs.versions.toml` 的 `[versions] agp`；未抬 |
| Gradle | **实跑 `9.8.2`**（缓存里有 `9.5.0` / `9.8.2`，无 8.x） | AGP 8.7 官方要求 ≥`8.9`；9.8.2 属「跑得通但矩阵未背书」，构建会打 Gradle 10 弃用告警 |
| JDK | **实跑 OpenJDK 25.0.3**（`C:\Program Files\Android\Android Studio\jbr`） | 编译目标仍是 `JavaVersion.VERSION_17` / `jvmTarget 17`，未改 |
| Android SDK | `compileSdk 35` | 本机原本只有 `android-34` / `android-37.0`，AGP 自动补齐了 `platforms/android-35` + `build-tools/34.0.0` |

> 上表已按真编译器核验（`:app:assembleDebug` 退出码 0，读数见模块 `README.md` §3.1），不再是候选钉值。

