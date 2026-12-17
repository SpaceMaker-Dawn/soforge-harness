# Gradle Wrapper 说明（为什么这里没有 `gradlew` / `gradle-wrapper.jar`）

落码环境是 Windows + Node，**无 JDK / Gradle**（见 `design/mobile-android/ARCHITECTURE.md` §0.3 实测），
而 wrapper 需要的 `gradle/wrapper/gradle-wrapper.jar` 是**二进制**、`gradlew` 是含 CRLF 约束的 shell 脚本，
在本环境手工拼装只能凭记忆伪造字节，风险高于收益。因此本目录**只留说明，不放占位文件**。

## 生成方式（任选其一，均为官方通道）

1. **Android Studio（推荐）**：用 AS 打开 `apps/mobile-android/` 目录 → 首次 Sync 会自动补齐 wrapper
   （`gradlew`、`gradlew.bat`、`gradle/wrapper/gradle-wrapper.jar`、`gradle/wrapper/gradle-wrapper.properties`）。
2. **命令行**：在已装 Gradle 的机器上 `cd apps/mobile-android && gradle wrapper --gradle-version 8.9`。

## 版本对齐要求

| 项 | 本骨架取值 | 说明 |
| --- | --- | --- |
| AGP | `8.7.3` | 见 `gradle/libs.versions.toml` 的 `[versions] agp` |
| Gradle | `8.9` 或更高 | AGP 8.7 的最低 Gradle 要求；AS 模板若给更高版本，以 AS 为准 |
| JDK | 17 | AGP 8.x 要求（§2.3「JVM 17」） |

> 上面三个版本号是**候选钉值、未在本环境核验**（§9 Q-03）。AS 里以当前稳定模板为准，核对后同步
> `gradle/libs.versions.toml` 与 `gradle-wrapper.properties` 两处，不要只改一处。
