# 预设投放目录（项目级装载根）

本目录是桌面应用**项目级预设装载根**（宿主 `presetRoots.project`）随包携带的那一棵树，两态解析到：

| 态 | 解析路径 | 由谁决定 |
| --- | --- | --- |
| 装机态 | `<安装目录>\resources\presets` | `host/src/main/index.ts` 的 `app.isPackaged ? join(process.resourcesPath, 'presets') : …` ＋ `apps/desktop/electron-builder.yml` 的 `extraResources` 映射 `resources/presets → presets` |
| 开发态 | `apps/desktop/resources/presets` | 同上的 `resourcePath('presets')` 分支 |

**本目录不放任何内置预设。** 内置预设的单一事实源是编译期清单 `packages/harness-agent/src/identity.ts` 的
`AGENT_IDENTITY_RECORDS`（现读 7 枚，复算：`node -e "import('./packages/harness-agent/src/identity.ts').then(m=>console.log(m.AGENT_IDENTITY_RECORDS.length))"`）。
把内置预设另抄一份进这棵树会造出第二份声明面，属明确禁止项。这里只承载**用户自供**的预设包。

## 投放格式

装载面在 `packages/harness-agent/src/preset-fs.ts`（`scanPresetRoot`），两种形制：

- 目录包：`presets/<id>/AGENT.md`（可随带资源文件，资源名会进内容哈希）；
- 扁平包：`presets/<name>.md`（无资源时用，`id` 缺省取文件名）。

`AGENT.md` 顶部必须是一段 YAML 风格的 frontmatter，键集是闭集，逐字为：
`kind`、`id`、`name`、`description`、`version`、`payloadRequired`、`carrier`、`skills`、`tools`、`longTask`。
`kind` 取 `agent`；`carrier` 只允许 `dedicated`；`longTask` 是缩进块（`maxTurns`／`unitChars`／`readScope`／`progressMode`）。
未知键、重复键、缩进错位、类型错误或 `longTask` 越界 ⇒ **整包无效**（该预设可见但不可用，带 `unavailableReason`），
不做「部分生效」。`sessionShape` 一类的历史键已整面除名，声明它的包按未知键拒收。

## 生效口径（默认全关，须显式启用）

1. **根启用** → 2. **包启用** → 3. 含可执行内容（脚本／二进制／可执行位／shebang）的包还须按**当前内容哈希**
   做一次显式信任确认。启停与信任态落 `userData/preset-packages.json`（不进数据库）；包内容一变，旧信任即失效
   （fail closed）。启动时每根一卷、每个目录包一行的对账日志会点名不可用原因——坏包不会被静默吞掉。

另外两个装载根在用户数据目录，与本项目根并列：`<userData>\presets\custom` 与 `<userData>\presets\user`
（根名闭集为 `project`／`custom`／`user`，见 `host/src/main/index.ts` 的 `presetRoots`）。

## 关于本说明件

装载侧按名跳过 `readme.md`（大小写不敏感）：本文件不会被当成一个扁平预设包。除 `README.md` 之外的根级
Markdown 仍按扁平包处理，解析失败即整包无效并点名——这条窄判据只退说明件，不是「扫不到的都当没看见」。
