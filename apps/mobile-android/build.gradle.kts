// 根构建脚本：只声明插件、不在此应用（ARCHITECTURE.md §2.1「只用 plugins { … apply false }」）
// 版本号单一来源 = gradle/libs.versions.toml（§7 RISK-02：不追新版本、不散落字面版本）
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
