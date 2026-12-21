---
name: release-packaging
description: >-
  本仓发布包口径（由 Qoder skill release-packaging 安装到项目内）：产物命名
  <track>_<domain>_<os>_<arch>_<flavor>[_v<version>].<ext>，落 dist/<track>/，collect 轨永不重打包，
  配置与凭据不入发布面。出包、加档位、换容器、或核对发布面证据时使用。
---

# 本仓发布包口径（release-packaging）

本件是本仓的发布面台账：只记**本仓的档位与实测读数**。命名骨架、闭合表（os→arch、track/os/flavor→ext）、
`RUN.txt`/`SHA256SUMS.txt` 这些范式本体在打包脚本里，不在这里复刻一遍——两边写就一定会漂移。
范式怎么推出来的看脚本头部注释与全局 skill `release-packaging`；本件的 §1—§3 由该 skill 的 `init.cjs` 按
descriptor 读数生成（件内不含时间戳，descriptor 未变则重跑逐字节同文），§4／§5 是本仓手工补的实测读数与偏离表。
加档位后重跑 `init.cjs --apply` 会报「与本轮生成件不同」并**拒绝覆盖**本件；要按范式整面重生须显式加
`--refresh-project-skill`，那会连 §4／§5 一起冲掉——重生后须重跑一轮出包再把读数填回来。

## 1. 一条命令

```bash
node scripts/release-pack.cjs            # 全部轨出包（改名 + 形制核验 + 记账）
node scripts/release-pack.cjs --names    # 只看派生名，不编译不搬文件
node scripts/release-pack.cjs --no-build # 只校验上游产物在位，缺档记 MISSING 并非零退出
node scripts/release-pack.cjs --out build/rpack-probe   # 取证跑，不动交付面 dist/
```

同一批入口已登记在根 `package.json`：`npm run dist`／`npm run dist:client`／`npm run dist:desktop`
（三条都只是转调上面那枚脚本，全仓只有 `scripts/release-pack.cjs` 一处推产物名）。

配置 descriptor：`config/packaging.yml`（落工程既有配置目录，不新增第二处；`config` 与 `configs` 等价）。
全仓一枚 `domain = soforge`；`versionInPackage` = `false`。

## 2. 在册档位

| 轨／档位 | 产物名 | 上游落点 `from` |
| --- | --- | --- |
| `client/android/universal/debug` | `dist/client/client_soforge_android_universal_debug.apk` | `apps/phone/app/build/outputs/apk/**/app-debug.apk` |
| `desktop/windows/amd64/setup` | `dist/desktop/desktop_soforge_windows_amd64_setup.exe` | `build/desktop/* Setup *.exe` |

闭合表外的组合直接被脚本拒（不是这里能改的）；加档位先确认上游工具链真能产出该容器，
再确认包内架构证据与档位名一致（安卓非 universal 档要真有 `lib/<abi>/`）。

## 3. 版本源

`_v<version>` 是发布面上的公开宣称。本仓 descriptor 的口径：
`versionInPackage: false`，产物名不含版本段，同档发布即覆盖；工程的版本单点（如根 package.json／安卓 versionName）要与上游宣称一致，不一致就别拼进名。

有 `meta` 旁件的档位由脚本按上游 JSON 复核（`versionName`／`variantName`）；
没有旁件的档位脚本会留「未交叉核对」读数，不得在验收件里写成核过。

## 4. 本机不可证与未执行臂

脚本对无法本机取证的容器记在 `NO_LOCAL_PROOF`：`aab`／`ipa`／`hap`／`app`／`dmg`／`deb`／`rpm`／`msi`；本仓在册 collect 轨 2 条（client／desktop），两档产物容器分别是 `apk` 与 `exe`，都在可证面内。

**已执行并取到实物读数的臂**（2026-12-21 那一批，`node scripts/release-pack.cjs` 全套）：

- `client/android/universal/debug`：11.43 MiB，与上游 `apps/phone/.../app-debug.apk` 逐字节同源（sha256 `80b07a80…`／11 987 746 B，mtime 保留）；独立读者（bsdtar）列到 198 条目、`classes.dex`＋`AndroidManifest.xml`＋`resources.arsc` 三件齐、`lib/` 下 `arm64-v8a`／`armeabi-v7a`／`x86`／`x86_64` 四枚 ABI 各 2 条目 ⇒ universal 名副其实；容器内有 `APK Sig Block 42`。`meta` 旁件复核通过：`variantName=debug`、`versionName=0.1.0-shell`、`applicationId=com.soforge.mobile`。
- `desktop/windows/amd64/setup`：122.55 MiB，与上游 `build/desktop/SoForge Harness Setup 0.1.0.exe` 逐字节同源（sha256 `f75c6bc6…`／128 502 689 B，mtime 保留）；外层 PE `machine=0x14c`（NSIS stub 恒 32 位，不代表载荷），架构轴证据取同目录 `build/desktop/win-unpacked/SoForge Harness.exe` 的 PE `machine=0x8664`＝amd64。

**未执行的臂**（不计入通过面）：

- 安装/运行面：安装包未实装、未静默安装、未卸载复算；APK 未装机（手机侧真机臂本轮未执行，见 1130 方案验收 §4）。
- `desktop` 轨没有 `meta` 旁件（electron-builder 不产 Gradle 那种 `output-metadata.json`），版本与变体不可交叉核对——脚本已在读数里明写「未交叉核对」，人工不得补成「已核」；NSIS 容器内部结构未解包复算（本机无 makensis／7z 读者），证据停在「PE 头 + 逐字节同源 + win-unpacked 载荷」这一层。
- 未登记档位：`client` 的 `bundle`(aab) 与 release 变体（`apps/phone` 尚无签名与 R8 配置）、`desktop` 的 macos／linux（本机无对应工具链）、iOS／鸿蒙整轨。没有工具链不等于没有范式，但这些档位在本仓只有规则、没有实物。
- `scripts/release-pack-arms.cjs` 的 A1 真产物臂已跑（rc=0 且带载荷架构读数）；skill 自带 `arms-pack.cjs` 里 go 轨的真 PE／ELF 输入不在位（本仓无 server 轨），那几条臂降级为形制仿件，只验「非零退出」这一层。

## 5. 偏离范式的既有实现（有则点名，无则删本节）

| 偏离面 | 现状 | 为什么偏离 | 复位条件 |
| --- | --- | --- | --- |
| 版本源未闭合 | `versionInPackage: false`，两档产物名都不带 `_v<version>` | 现盘不同源：根 `package.json` 与 `apps/desktop/package.json` 都是 `0.1.0`，`apps/phone/app/build.gradle.kts:26` 的 `versionName` 是 `0.1.0-shell`（该行注已写明「改字面属收口棒」）。翻成 true 会让 client 轨按 `meta` 直接判 FAILED，或在名里写下与程序自报不一致的假陈述 | 版本单点同源（或手机侧落正式 `versionName`）后翻开关；client 轨届时按 `output-metadata.json` 复核 |
| desktop 轨没有 `meta` 旁件 | 读数里恒带「未交叉核对：该档无 meta 旁件（版本与变体不可证）」 | electron-builder 不产 Gradle 那种 `output-metadata.json`，安装包内的版本声明要解 NSIS 容器才拿得到，本机没有该读者。现盘在位的 `build/desktop/builder-debug.yml` 也当不了 `meta`：`meta` 只读 JSON 旁件，且该件含块标量（`script: |-`）与 `!include` 标签，descriptor 那套 YAML 子集会当场拒 | 接受容器层证据（保持现读数），或另落一枚真 JSON 台账（如自建 `{version, arch, installer}` 写入 `dist` 之外）并登记成 `meta` |
| Windows 安装包的架构轴不在外层容器里 | 脚本按 `win-unpacked/*.exe` 的 PE `machine` 判架构，外层 stub 只报不符 | electron-builder 的 NSIS 安装器外层 PE 恒是 32 位 stub（实测 `0x14c`），按外层判会把 amd64 档判成 x86；这条支路已上游化进打包脚本，反向臂见 `scripts/release-pack-arms.cjs` A2–A6 | 不是欠账，是范式对上游工具链现实的适配；换 portable/installer 容器时要重新判该轴落在哪一层 |
| `client` 只登记 `debug`／`universal` 一档 | 无 `release` 变体、无 `bundle`(aab) 档 | `apps/phone` 尚无签名与 R8 配置，本机产不出这两类容器；猜一条 `from` glob 等于埋一枚 CI 里静默 MISSING 的档 | 手机侧落签名＋R8 后补 `flavor: setup`／`bundle`，并确认非 universal 档真有 `lib/<abi>/` |
| desktop 上游落点 | `apps/desktop/electron-builder.yml:7` 的 `directories.output` 收在 `../../build/desktop` | 与发布面 `dist/desktop/` 分家：同目录会让 `from: build/desktop/* Setup *.exe` 又匹到改名件＝自产自销 | 永久纪律，见 §6；不复位 |

## 6. 上游落点纪律

- 上游工具链的中间产物与发布面**分家**：中间态落本仓构建目录，`dist/<track>/` 里只允许出现按范式改名的产物。
  两者同目录会让本轨的 `from` glob 又匹到改名件＝自产自销（改名后产物被再次收集）。
- descriptor 只放工程配置目录并被版本控制跟踪；发布面（`dist/`）不放 descriptor、不放配置、不放凭据。
  上游若把整个配置目录塞进安装包，须按上游工具链的排除面点名处理。
- 凭据永不进包：脚本的凭据自查只覆盖未压缩字节与 store 条目，deflate 体内扫不到，不等于「包内无凭据」。

## 7. 证据配方（收口前逐条复算）

```bash
node scripts/release-pack.cjs --names                            # 与实产文件逐字同名
node scripts/release-pack.cjs                                    # 出包（改名 + 形制核验 + 记账）
node scripts/release-pack.cjs --no-build                         # 只校验上游在位，缺档记 MISSING 并非零退出
node scripts/release-pack.cjs --out build/rpack-probe            # 取证跑，不动交付面 dist/
sha256sum -c dist/client/SHA256SUMS.txt && sha256sum -c dist/desktop/SHA256SUMS.txt
/c/Windows/System32/tar.exe -tf dist/client/client_soforge_android_universal_debug.apk | grep -c "^lib/arm64-v8a/"
node scripts/release-pack-arms.cjs                               # 本仓常驻 NSIS 载荷架构臂 A1–A6（只写 build/）
# 范式本体的对抗套件在全局技能根（下两行是 Qoder 缺省落点，装在别处就换路径；机器本地绝对路径不写进跟踪件）：
#   node "$HOME/.qoder/skills/release-packaging/scripts/arms/arms-pack.cjs" --repo .
#   node "$HOME/.qoder/skills/release-packaging/scripts/arms/arms-init.cjs"
```
