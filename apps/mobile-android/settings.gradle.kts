// Soforge 移动端（Android / Compose）工程外壳 — A 组
// 规格来源：design/mobile-android/ARCHITECTURE.md §2.1（单模块 :app，版本集中到 catalog）
//
// 【本环境事实】无 JDK / Gradle / Android SDK（ARCHITECTURE.md §0.3），本文件与全工程均未经编译验证。
// 首次用 Android Studio 打开时若 Sync 报版本不匹配，请按 §7 RISK-02 调整 gradle/libs.versions.toml。

pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "SoforgeMobile"
include(":app")
