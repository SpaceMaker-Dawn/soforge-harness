// app 模块构建脚本 — 规格来源：ARCHITECTURE.md §2.1 / §2.3 / §2.4
plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose) // Kotlin ≥2.0 的唯一 Compose 编译器接线（§7 RISK-01）
}

android {
    namespace = "com.soforge.mobile"
    compileSdk = 35 // §2.3：Material3 / AndroidX 当前稳定线，edge-to-edge 默认强约束

    defaultConfig {
        applicationId = "com.soforge.mobile" // §2.2：namespace 与 applicationId 同值
        minSdk = 26                         // §2.3：java.time 原生可用 ⇒ 骨架不需要 core library desugaring
        targetSdk = 35                      // §2.3：与 compileSdk 一致，避免骨架期引入兼容分支
        versionCode = 1
        versionName = "0.1.0-shell"         // 后缀 -shell 明示「有壳无肉」：B/C 组未落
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

    kotlinOptions {
        // 注：Kotlin 2.x 起官方写法是 kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }；
        // 这里沿用 Android Studio 模板仍接受的 kotlinOptions 字符串形式。若 AS 报弃用告警，按新写法替换即可。
        jvmTarget = libs.versions.jvmTarget.get()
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
// 依据 §2.1「不做」与 §2.4「不引入」：本环境无法编译，任何需要代码生成的依赖都是不可验证风险。
