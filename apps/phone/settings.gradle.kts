// Soforge 移动端（Android / Compose）工程外壳 — A 组
// 规格来源：design/mobile-android/ARCHITECTURE.md §2.1（单模块 :app，版本集中到 catalog）
//
// 【2026-12-18 实测】缓存 Gradle `9.8.2` + AGP `8.7.3` + JBR OpenJDK 25.0.3 + 本机 Android SDK 下
// `:app:assembleDebug` 退出码 0（读数见 README §3.1）。本文件与全工程已过真编译器。
// 原记「无 JDK / Gradle / Android SDK、全工程未经编译验证」是前几批落码环境的事实，按上述记录作废；
// 若换机器后 Sync 报版本不匹配，再按 §7 RISK-02 调整 gradle/libs.versions.toml。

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
