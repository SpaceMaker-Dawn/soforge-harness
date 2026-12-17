// app 模块构建脚本 — 规格来源：ARCHITECTURE.md §2.1 / §2.3 / §2.4
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose) // Kotlin ≥2.0 的唯一 Compose 编译器接线（§7 RISK-01）
}

android {
    namespace = "com.soforge.mobile"
    // §2.3：Material3 / AndroidX 当前稳定线，edge-to-edge 默认强约束。
    // 2026-12-18 本机原本只有 `android-34` / `android-37.0`，AGP 的 SDK 自动下载补齐了
    // `platforms/android-35` 与 `build-tools/34.0.0`（licenses 已接受），故 **35 未改号**；
    // 不选 37 是本棒的取舍而非实测：`android-37.0` 的 source.properties 写 `AndroidVersion.ApiLevel=37.0`
    // （新的小版本 SDK 形制），而构建期 AGP 8.7 探 SDK 时打过「This version only understands SDK XML
    // versions up to 3 but an SDK XML file of version 4 was encountered」；未验证 37 能否当 compileSdk，
    // 故选改动面最小的 35。抬到 36/37 属换 AGP 的那一批（README §6）。
    compileSdk = 35

    defaultConfig {
        applicationId = "com.soforge.mobile" // §2.2：namespace 与 applicationId 同值
        minSdk = 26                         // §2.3：java.time 原生可用 ⇒ 骨架不需要 core library desugaring
        targetSdk = 35                      // §2.3：与 compileSdk 一致，避免骨架期引入兼容分支
        versionCode = 1
        versionName = "0.1.0-shell"         // 后缀 -shell 是 A 组「有壳无肉」期的字面；B/C/D 已落码，改字面属收口棒（README 状态第 3 行）
        // 骨架不做多语言资源限定（§9 Q-06：只做 zh，values-en 留空壳）
    }

    buildTypes {
        release {
            // 骨架不配签名、不开混淆：minify 需要 proguard 规则文件，属不可验证面（§7 RISK-02）
            isMinifyEnabled = false
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true // §2.3：显式开关，不依赖插件默认值
    }

    // 源码目录用 src/main/kotlin（§2.6 目录树），因此显式挂进 AGP 的 main sourceSet
    sourceSets {
        getByName("main") {
            java.srcDirs("src/main/kotlin")
        }
    }
}

// Kotlin 编译器选项：AGP 8.7 起 `android { kotlinOptions { … } }` 已弃用（实测构建告警
// 「The kotlinOptions types are deprecated, please migrate to the compilerOptions types」），
// 改用 KGP 2.x 的顶层 `kotlin { compilerOptions { … } }`。jvmTarget 仍单点取自 catalog。
kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.valueOf("JVM_" + libs.versions.jvmTarget.get())
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.coroutines.android)

    debugImplementation(libs.androidx.compose.ui.tooling) // 只给 @Preview 用，不进 release
}

// 明确**不**引入：Hilt / KSP / Retrofit / OkHttp / Room / Coil / kotlinx-serialization
// 依据 §2.1「不做」与 §2.4「不引入」。前几批另有一条「本环境无法编译，代码生成类依赖不可验证」的理由，
// 该前提已随 2026-12-18 的实测（README §3.1）作废——现在能编译，但**不做**仍是 §2.1 的裁定，不是能力缺口。
// 本机还需要 `local.properties`（只写 `sdk.dir`，属机器本地文件、不入库）；缺它时 AGP 回落 `ANDROID_HOME`。
