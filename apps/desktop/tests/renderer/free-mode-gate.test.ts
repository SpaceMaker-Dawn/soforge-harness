import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { AGENT_RUN_MODES } from '@desktop/shared/ipc'
import {
  AGENT_RUN_MODE_SPECS,
  agentRunModeTableProblem,
} from '../../../../packages/harness-agent/src/run-modes'
import {
  BUILTIN_DEFAULT_MODE,
  COMPOSER_MODES,
  COMPOSER_MODE_MIN_COUNT,
  PROTOCOL_MODE_IDS,
  chainableComposerModeIds,
  composerDirectModeId,
  composerModeOf,
  composerModeTableProblem,
  defaultableComposerModes,
  selectableComposerModes,
} from '@/workspace/composerModes'

/**
 * 1099 D-18 起的 free 直调链代码级门禁（原 1089 门禁：AC-11 零泄漏 + Q-06 必过确认门 + Q-01 归一收口），
 * 其中 Q-03「模式芯片」一节按 1094 的座位重构重判为「芯片退场 + hero 座位就位」。
 * 1099 D-09：形态轴两值化，`extract` 删除、`minimal` 改名 `free` 且不再做别名归一；
 * 末节 T1/T2 是死名锁与两值注册表自检。用源码形状断言，与 host/tests 既有 readFileSync 做法一致，不依赖浏览器实点。
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

function source(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), 'utf8')
}

const TEST_DIR_SEGMENTS = new Set(['test', 'tests'])

function tsFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && TEST_DIR_SEGMENTS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) tsFiles(full, out)
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

/**
 * 取渲染层处理器（顶层组件内的函数固定 4 空格缩进）。
 * 形状断言的已知耦合，改动时注意：
 * 1) 收口判定取「首个 `\n    }`」，函数体内若有 4 空格缩进的独立 `}` 行会被提前截断；
 * 2) 只断言「不调用什么」时容易给出假阳性通过——同文件的**正向**锚点（如 `toContain('beginPromptDraft(')`）
 *    必须与本函数一起存在，否则整条断言等于空转；
 * 3) 本文件是源码形状门禁，真正的放行语义由 `composer-dispatch.test.ts` 的运行期用例承担。
 */
function functionBody(text: string, name: string): string {
  const start = text.search(new RegExp(`^ {4}(?:async )?function ${name}\\(`, 'm'))
  expect(start, `未找到函数 ${name}`).toBeGreaterThanOrEqual(0)
  const end = text.indexOf('\n    }', start)
  expect(end, `函数 ${name} 未闭合`).toBeGreaterThan(start)
  return text.slice(start, end)
}

/** 剥掉块注释与行注释（含尾随），保留字符串：用于判「契约值」形态 */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}

/** 再去掉字符串内容（含多行模板串）：剩下的命中必然是标识符，而不是文案里的英文单词 */
function codeOnly(text: string): string {
  return withoutComments(text)
    .replace(/`[\s\S]*?`/g, "''")
    .replace(/['"][^'"\n]*['"]/g, "''")
}

/**
 * 抓组件里每一枚 `<SoSelect` 的**可访问名表达式**（属性各占一行是本仓现有写法，故从开标签
 * 扫到该标签自己的 `>`/`/>` 即为一份属性表）。
 *
 * 1104：形制随包改名（`UiSelect` → `SoSelect`），抓取口径未变。
 *
 * 1095 B4 ③：替掉原来「`<UiSelect` 行号数 == 3」的写法——枚数会被无关的下拉增删打断，
 * 而真正要守的是「任何一枚下拉都必须带 `aria-label`」（读屏可达性）。返回数组只用于逐枚判空，
 * 不参与计数断言。
 */
function selectAriaLabels(text: string): string[] {
  const lines = text.split(/\r?\n/)
  const labels: string[] = []
  for (let index = 0; index < lines.length; index += 1) {
    if (!/<SoSelect\b/.test(lines[index] ?? '')) continue
    let openTag = ''
    for (let probe = index; probe < Math.min(index + 30, lines.length); probe += 1) {
      openTag += `${lines[probe] ?? ''}\n`
      if (/\/?>\s*$/.test(lines[probe] ?? '')) break
    }
    // 取 aria-label 之后的全部属性尾部（模板串会跨行），再把空白压平便于判形
    const at = openTag.indexOf('aria-label={')
    labels.push(at < 0 ? '' : openTag.slice(at).replace(/\s+/g, ' ').trim())
  }
  return labels
}

/**
 * 按选择器抓取 CSS 叶子规则块。外层 `@media (…) {` 的声明体里含花括号，不会被 `[^{}]*`
 * 命中，所以匹配到的必然是真正的规则——比「只挑含类名的那一行」能扫到声明里的颜色值。
 */
function cssBlocks(text: string, selectorPattern: RegExp): string[] {
  const blocks: string[] = []
  for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = (match[1] ?? '').trim()
    if (selectorPattern.test(selector)) blocks.push(`${selector}{${match[2] ?? ''}}`)
  }
  return blocks
}

/**
 * B5 收窄后的 AC-11 判定口径（原来对全部非渲染层源扫 `/\bminimal\b/i`，任何注释或
 * 文案里的英文单词 "minimal" 都会撑爆门禁）：只认两类真实泄漏形态——
 * ① 剥掉注释与字符串后仍然出现的**标识符**（`minimalMode` / `MINIMAL_*` / `minimal:` 键）；
 * ② 引号包裹的**契约值** `'minimal'`（枚举/联合取值的写法）。
 * 明确记录的代价：字符串里的英文短语（如 `'minimal setup'`）不再被拦——那是文案问题，不是协议泄漏。
 */
const CONTRACT_VALUE = /['"`]minimal['"`]/i
const IDENTIFIER = /[A-Za-z0-9_$]*minimal[A-Za-z0-9_$]*/i
const IDENTIFIER_ALL = new RegExp(IDENTIFIER.source, 'gi')

/** AC-11 扫描面：协议/领域/内核包、宿主、客户端核心、桌面的共享契约与预加载（1104：`ui/` 整包已删） */
const NON_RENDERER_TREES = [
  'packages',
  'host/src',
  'core',
  'apps/desktop/src/shared',
  'apps/desktop/src/preload',
]

describe('1099 D-09：minimal 只存在于渲染层运行上下文（非渲染层与契约值零残留）', () => {
  test('协议/领域/宿主/核心的非测试 TS 源没有 minimal 标识符或契约值', () => {
    const hits: string[] = []
    for (const dir of NON_RENDERER_TREES) {
      for (const file of tsFiles(join(ROOT, dir))) {
        const text = readFileSync(file, 'utf8')
        const identifiers = new Set([...codeOnly(text).matchAll(IDENTIFIER_ALL)].map((match) => match[0]))
        const contractValue = CONTRACT_VALUE.exec(withoutComments(text))?.[0]
        if (!identifiers.size && !contractValue) continue
        const rel = file.slice(ROOT.length + 1).split(sep).join('/')
        const tag = [
          identifiers.size && `[标识符 ${[...identifiers].join(', ')}]`,
          contractValue && `[取值 ${contractValue}]`,
        ]
          .filter(Boolean)
          .join(' ')
        hits.push(`${rel} ${tag}`)
      }
    }
    expect(hits).toEqual([])
  })

  test('1099 D-09／D-18：协议形态值域是两值闭集 analyze/create，字面量只剩元组一处', () => {
    // 1094 会话态可扩展轮改判：三值原先直接写在 `AgentRunInputMode` 的 union 行上，本批把值集
    // 收进唯一增员点 `AGENT_RUN_MODES` 元组、union 改为派生。断言对象随之从「union 行含三值」
    // 变成①元组恰两值 ②union 确由元组派生 ③全文件只有一处形态字面量声明
    // （第三件才是这条锁真正要守的：出现第二处＝又分叉出一个事实源，加形态会漏改）。
    const protocol = source('packages/harness-protocol/src/index.ts')
    const lines = protocol.split(/\r?\n/)
    const tuple = lines.find((item) => item.includes('AGENT_RUN_MODES = ['))
    expect(tuple, '未找到 AGENT_RUN_MODES 元组').toBeDefined()
    expect(tuple).toContain("'analyze'")
    expect(tuple).toContain("'create'")
    expect(tuple, '1099 D-09：extract 已删除、不做别名归一').not.toContain("'extract'")
    expect(tuple, '1099 D-18：内部直调标记 free 不进协议').not.toContain("'free'")
    expect(tuple, '1093 I-06 后形态轴不再有极简值').not.toContain("'minimal'")
    expect([...AGENT_RUN_MODES]).toEqual(['analyze', 'create'])
    const alias = lines.find((item) => item.includes('type AgentRunInputMode ='))
    expect(alias, '未找到 AgentRunInputMode 定义').toBeDefined()
    expect(alias).toContain('(typeof AGENT_RUN_MODES)[number]')
    const declared = lines.filter((item) => /^\s*(?:export\s+)?(?:const|type)\s.*['"]analyze['"]/.test(item))
    expect(declared.map((item) => item.trim()), '形态值域出现第二处字面量声明').toEqual([tuple.trim()])
    // 桌面侧共享契约整体复用协议，不含本地附加的形态值
    expect(source('apps/desktop/src/shared/ipc.ts')).toContain("export * from '@soforge/harness-protocol'")
  })

  test('渲染层发往 agents:run 的服务面与卡片映射不带旧极简值', () => {
    expect(source('apps/desktop/src/renderer/src/services/agents.ts')).not.toMatch(/\bminimal\b/)
    expect(source('apps/desktop/src/renderer/src/workspace/agentCard.ts')).not.toMatch(/\bminimal\b/)
  })
})

describe('1089 Q-06：自由模式直调链未确认不得发起生成调用', () => {
  const view = source('apps/desktop/src/renderer/src/components/WorkspaceView.tsx')

  test('composer 提交只开草稿，不直接起生成', () => {
    const body = functionBody(view, 'handleSubmit')
    expect(body).toContain('beginPromptDraft(request, organizePrompt, chain)')
    expect(body).not.toContain('startGeneration(')
    expect(body).not.toContain('runSkillInvocation(')
  })

  test('生成只在确认路径上启动，且确认前必须 ready', () => {
    const settle = functionBody(view, 'settleDraftGeneration')
    expect(settle).toContain('startGeneration(')
    expect(settle).toContain('draftsRef.current.remove')
    const confirm = functionBody(view, 'confirmDraft')
    expect(confirm).toContain("draft.status !== 'ready'")
    expect(confirm).toContain('settleDraftGeneration(draft,')
    // 1101a I-05：原「确认」与「直接生成」两个调用点；删除 directGenerateDraft 后调用点降为 1。
    // 判定对象：`WorkspaceView.tsx` 里对 `settleDraftGeneration(` 的**调用行**枚数（已排除函数声明行）。
    // 这是 Q-06 的结构不变量（放行点唯一），不是计数偏好：新增第二处调用＝新开一条绕过确认卡的通道。
    // 何时必须变：只有把「直接生成」并入确认路径（调用点降为 1）这类设计改动才允许改数字。
    const callSites = view
      .split(/\r?\n/)
      .filter((line) => line.includes('settleDraftGeneration(') && !line.includes('function settleDraftGeneration'))
    expect(callSites).toHaveLength(1)
    for (const line of callSites) expect(line.trim().startsWith('settleDraftGeneration(')).toBe(true)
  })

  test('LLM 关闭时草稿仍成型：seedDraftByRule 不调模型、不计用量（seedDraftFromSource 只服务重放链）', () => {
    const begin = functionBody(view, 'beginPromptDraft')
    expect(begin).toContain('if (organize) void organizeIntoDraft(draft)')
    // 原断言：`expect(begin).toContain('else seedDraftFromSource(draft)')`——2026-12-13 用户口径
    // 「即便关闭 LLM 也需要模拟回答」把它改成规则兑底；`seedDraftFromSource` 退成只服务重放链。
    expect(begin).toContain('else seedDraftByRule(draft)')
    // 断言精度（2026-12-14 任务 2）：原写法 `.not.toContain('seedDraftFromSource(')` 截的是
    // `functionBody`（到首个 `\n    }` 为止，**含注释**）——将来在函数体里写一句提到 `seedDraftFromSource(`
    // 的说明就会假红。收成完整调用串，与本用例末尾 `beginReplayDraft` 那条正向锁同形，只拦真调用。
    expect(begin, '提交面又回到「原文直发」= 关闭态不再给模拟回答').not.toContain('seedDraftFromSource(draft)')
    // 两条成型路径共用同一条红线：不调模型、不计用量
    for (const name of ['seedDraftByRule', 'seedDraftFromSource']) {
      const seed = functionBody(view, name)
      expect(seed, `${name} 丢了空模型行`).toContain("model: ''")
      expect(seed).toContain('draftsRef.current.succeed')
      expect(seed).not.toContain('organizePromptDraft(')
      expect(seed).not.toContain('recordAiUsage(')
    }
    // 重放链是本批最容易误伤的既有行为：逐字复刻，不清洗、不追加词、不给总结
    const replay = functionBody(view, 'seedDraftFromSource')
    expect(replay, '重放被顺手改成规则整理').not.toContain('ruleOrganizeDraft(')
    expect(replay).toContain('prompt: draft.request.prompt')
    expect(replay).toContain('summary: \'\'')
    expect(functionBody(view, 'beginReplayDraft')).toContain('seedDraftFromSource(draft)')
    // 卡片上的「重试整理」在关闭态与降级态分叉：只有自动降级才给重试入口
    expect(functionBody(view, 'retryDraft')).toContain('if (organizePrompt) void organizeIntoDraft(next)')
    expect(functionBody(view, 'retryDraft')).toContain('else seedDraftByRule(next)')
  })

  test('红线复核：渲染层不把 llm/comfy/secrets 交给智能体运行面', () => {
    const runner = functionBody(view, 'startAgentFromComposer')
    expect(runner).not.toMatch(/\bllm\b/)
    expect(runner).not.toMatch(/comfy/i)
    expect(runner).not.toMatch(/secret/i)
    // 形态只可能是可发往 agents:run 的值；载荷字段改判如下——
    // 1094 帧 15 ⑤ 第 5 行 / 帧 16 注册表：原先本行钉的是那条
    // `mode === 'analyze' ? { chapterText: input } : { instruction: input }` 三元，
    // 而三元正是「加形态要改的第 5 处」。现载荷由 `composerRunPayload(mode, input)` 按
    // `payloadField` 生成，锁的方向跟着翻：出现按形态名分支的三元即回潮。
    expect(runner).toContain('mode: AgentFormMode')
    expect(runner).toContain('composerRunPayload(mode, input)')
    // 1095 评审建议 2 改判：原判词 `composerWireMode(mode) ?? mode` 的右腿是「把表外值原样发出去」，
    // 宿主 `VALID_MODES` 收到只会整条拒——那不是兜底。现在锁的是「取值版」：查不到行就落内置层。
    expect(runner).toContain('mode: composerSubmitWireMode(mode)')
    expect(runner, '提交面又拿原始值当协议值').not.toMatch(/\?\?\s+mode/)
    expect(runner, '载荷映射又变成按形态名分支').not.toMatch(/mode === '/)
    expect(runner).not.toMatch(/['"](?:analyze|create|extract|minimal)['"]/)
    expect(source('apps/desktop/src/renderer/src/services/agents.ts')).not.toMatch(/secret/i)
  })
})

describe('1099 D-09：不做别名归一，宿主按两值白名单拒绝 extract', () => {
  test('渲染层不在任何分支判 extract：水合只取生效默认值', () => {
    // 1094 帧 17 改判：水合面的兜底从「恒为 analyze」换成「生效默认值」后，签名多了工作区一枚参数，
    // 整行串比对的原文此已变（判定对象不变：历史值不归一，视图不各写一份）。
    const view = source('apps/desktop/src/renderer/src/components/WorkspaceView.tsx')
    expect(view).toContain('mode: hydrateAgentMode(doc.mode, activeWorkspaceIdRef.current)')
    expect(view).not.toMatch(/===\s*'extract'/)
    expect(view).not.toMatch(/===\s*'minimal'/)
    const composer = source('apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx')
    expect(composer).not.toMatch(/'extract'/)
    expect(composer).not.toMatch(/'minimal'/)
  })

  test('宿主 agents:run 入口按协议两值白名单拒 extract，白名单由协议元组派生', () => {
    const ipc = source('host/src/main/bindings/ipc/agent-ipc.ts')
    // 1094 路线 (b) 改判：本行原写整行源码串比 `new Set(['analyze', 'create', 'extract'])`——
    // 那把「宿主自己抄了一份值集」当成了契约，恰恰是本批要消灭的副本。现断言**派生关系**：
    // 值集来自 `AGENT_RUN_MODES`，宿主侧不再出现形态字面量（协议增员即白名单自动跟随）。
    expect(ipc).toContain('const VALID_MODES = new Set<string>(AGENT_RUN_MODES)')
    expect(ipc).toContain("import { AGENT_RUN_MODES, IPC } from '@soforge/harness-protocol'")
    // `'create'` 在本文件只可能来自手抄值集（历史归一分支已随 1099 D-09 删除）：命中即副本回来了。
    expect(ipc, '宿主白名单仍在手抄形态值集').not.toContain("'create'")
    expect(ipc, '1099 D-09：extract 归一分支应已删除').not.toContain('normalizeRunInput')
    expect(ipc, '宿主入口不得再按形态名分支改写').not.toMatch(/input\.mode === '/)
    expect(ipc).toContain('运行输入形态不合法')
  })
})

describe('1094 Q-03：hero 行座位取代形态芯片（工具位与来源徽章随行为修正批退场）', () => {
  const composer = source('apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx')
  const css = [
    source('apps/desktop/src/renderer/src/styles/workspace.css'),
    source('apps/desktop/src/renderer/src/styles/desktop.css'),
  ].join('\n')

  test('旧形态芯片与并排胶囊彻底退场，座位改用同一枚 SoSelect', () => {
    expect(composer).toContain('<SoSelect')
    expect(composer).toContain('composer-seat-select')
    expect(composer).not.toContain('composer-mode-select')
    expect(composer).not.toContain('composer-mode-shell')
    expect(composer).not.toContain('composer-agent-modes')
    // 形态下拉的行内图标表随芯片一起退场（数据轴仍由 composerMode.ts 服务确认卡/审计）
    expect(composer).not.toContain('COMPOSER_RUN_MODE_ICONS')
    /**
     * 1094 帧 19 改判：本行原锁 `not.toContain('composerModeName')`。当年它是「芯片文案」的证据，
     * 但同一个函数一度是撤销条的唯一取名入口，点名函数名会误伤合法用法——
     * 芯片退场的真证据由上面三行类名锁 + 下一行 icon 锁承载。
     *
     * 1095 D-05 复位（按帧 12 C-08 的原判据）：撤销条改名后**不再需要**那个函数，
     * 所以本文件对 `composerModeName` 的计数回到 0；守的仍是「文案只能取表」——
     * 组件里出现拼出来的 `agents.form.*` 键即硬编码，撤销条必须喂注册表行的 `labelKey`。
     * 1095 D-02 的载体在同一条锁里：播报对象是 `switchedTo`（切后那档），不是 `mode`（切前那档）。
     */
    expect(composer).not.toContain('composerModeName')
    expect(composer).toContain('composerModeOf(modeUndo.switchedTo)')
    expect(composer).toContain("{ name: t(modeUndoRow.labelKey) }")
    expect(composer).not.toMatch(/['"]agents\.form\./)
    expect(composer).toContain('t(row.labelKey)')
    expect(css).not.toContain('.composer-agent-mode')
  })

  /**
   * 行为修正批（用户 2026-12-16 拍板「这里预期希望只出现预设智能体，其他都不需要了」）：
   * 原「座位取值域＝自动 + preset 名单 + 纯生成」三档收成一档——`AGENT_SEAT_AUTO`（关键词自动分派）
   * 与 `AGENT_SEAT_GENERATE`（手选纯生成）两枚哨兵常量、`autoHint`/`generateHint` 两枚词条整体退场，
   * 停用的预设也不进名单（同源 `selectableAgentEntries`）。哨兵与词条用「不存在」锁防回流。
   */
  test('座位取值域只剩可落座的 preset 名单，逐项带可截断的说明行（两枚哨兵行已退场）', () => {
    expect(composer).toContain('seatAgents.map((agent) => ({')
    expect(composer).not.toContain('AGENT_SEAT_AUTO')
    expect(composer).not.toContain('AGENT_SEAT_GENERATE')
    expect(composer).not.toContain("t('composer.agentSeat.autoHint')")
    expect(composer).not.toContain("t('composer.agentSeat.generateHint')")
    // 第二批 WP-UI（方案 A）：说明仍过 `seatOptionDesc`——它给说明节点挂 `title` 与两行截断的钩子类
    expect(composer).toContain('description: agent.description ? seatOptionDesc(agent.description) : undefined')
    // preset 行的说明是描述符现文，不是界面侧写死的那句「手动」；描述符没给这句话就不落第二行
    expect(composer).not.toContain("description: t('composer.agentSeat.pickManual')")
    // 名单外的历史 preset 补一枚只读项，保证受控值恒在表内（SoSelect 的 renderValue 前提）
    expect(composer).toContain('if (stale && !seatIds.includes(stale))')
    // 补行的说明仍取注册表：目录里有描述符就用现文，词条只作目录也没有时的兜底
    expect(composer).toContain('agentCatalog.find((item) => item.presetId === stale)?.description ??')
    // 浮层 Portal 到 body ⇒ 截断样式必须挂浮层自有的钩子类，且落不带 `.ws-page` 作用域的样式表
    expect(composer).toContain("classNames={{ menu: 'composer-seat-menu' }}")
    expect(css).toMatch(/\.composer-seat-desc\s*\{[^}]*-webkit-line-clamp:\s*2/)
  })

  /**
   * 1089 第四批（B3）的可访问名链路收口，1094 把「三枚芯片」换成「座位 / 工具位 / 模型」三枚下拉。
   *
   * 1095 B4 ③：本节不再数「`<SoSelect` 出现的行有几处」「模板串 aria-label 有几处」——
   * 那两类数字在下拉增删或属性换行时必然漂移，与被守的契约（每枚下拉都可读）无关。
   * 现在的判定对象是「**逐枚抓出的 aria-label 表达式**」：每枚必须有名、且每枚的身份
   * （座位派生常量 / 模型位词条）都能在对应用例里被认出来。
   *
   * 行为修正批（用户 2026-12-16 拍板「退场下拉，附件驱动参考图轮」）：工具位下拉整枚退场——
   * 直调链的技能位改由「附件驱动」（挂参考图即本轮走参考图编辑）与预设的描述符 forms 决定，
   * 所以本节的身份表只剩两枚，工具位那一枚改用「不存在」锁守退场。
   */
  test('B3 收口：composer 的两枚下拉都直传「用途 · 当前值」可访问名', () => {
    // 1104 换判据：本节原先还读 `ui/react-ui` 的 UiSelect 源码（类型白名单含 'aria-label'、
    // 解构后只落 `role="combobox"`）与 `ui/react-ui/dist/components/UiSelect.d.ts`。那两条锁的是
    // **上游组件的内部写法**，不是本仓契约，且从一开始就不是稳定锁：
    // ① 形制随上游重构漂移——包侧已把闭合的 `Pick<AriaAttributes, …>` 换成 `HTMLAttributes` 派生，
    //    旧正则必红，而可访问名链路本身完好（`SoSelect.js` 仍把 `aria-label` 落进触发按钮）；
    // ② `dist/` 是 gitignore 的构建产物，未构建即 `readFileSync` 抛错、构建过期则按旧代次判定，
    //    绿与红都不反映现态。照搬形制去指 `node_modules` 内部同样不取（包升级即失效）。
    // 现判据只落在 app 侧调用面：座位件确实来自框架，且每枚下拉都显式传 `aria-label`。
    // 「名字真落到触发节点」这一腿不在本文件证——既有挂载态用例已在 jsdom 现读
    // `workspace-view-hydrate-send-dom.test.tsx` 的 `D-06`（断 `[role=combobox]` 上的 `aria-label`
    // 「用途 · 当前值」形制），包侧若把可访问名挪出触发器，那条先红；静态串锁不再冒充运行时可达性。
    expect(composer).toMatch(/import\s*\{[^}]*\bSoSelect\b[^}]*\}\s*from\s*'soforge-design'/)
    // ③ composer 的每枚下拉都必须带可访问名（1095 B4 ③ 由「行号数 == 3」改判为逐枚判名）。
    //    座位走派生常量、模型位直写模板串——每枚的**身份**才是契约，枚数不是。
    const labels = selectAriaLabels(composer)
    expect(labels.length, '组件里已不存在 <SoSelect，本用例空转').toBeGreaterThan(0)
    for (const [index, label] of labels.entries()) {
      expect(label, `第 ${index + 1} 枚 <SoSelect 没有 aria-label`).not.toBe('')
      // 有名但 `aria-label={}` 这类空表达式不算通过（跨行模板串的收尾在属性尾部，故只判开头与闭合）
      expect(label, `第 ${index + 1} 枚 aria-label 表达式为空`).toMatch(/^aria-label=\{\s*[^}\s]/)
      expect(label, `第 ${index + 1} 枚 aria-label 未闭合`).toContain('}')
    }
    const joined = labels.join('\n')
    expect(joined, '座位下拉失去可访问名').toContain('seatAriaLabel')
    expect(joined, '模型位下拉失去可访问名').toContain("t('composer.model.label')")
    // 退场锁：工具位下拉与其词条、类名都不得回流（`FREE_SKILL_IDS` 仍由 `WorkspaceView` 的夹取面消费）
    expect(composer).not.toContain('agents.free.toolTitle')
    expect(composer).not.toContain('composer-tool-select')
    // 帧 9 改判 → 行为修正批：可访问名只剩「词条 · 当前值」两段——来源徽章两枚随关键词腿退场，
    // 段数不钉死，但缺当前值即红（受控值不可读等于下拉对读屏是无名件）
    expect(composer).toMatch(
      /const seatAriaLabel\s*=\s*`\$\{t\('composer\.agentSeat\.label'\)\} · \$\{seatLabel\}`/,
    )
    // 模板串里的「用途 · 当前值」分隔口径：新增的下拉若漏写当前值，上面逐枚判名会放它过去，
    // 故这里只要求**已识别的**直写站点带上 ` · ${` 插值，不再数站点枚数。
    for (const site of ['composer.model.label']) {
      expect(labels.some((label) => label.includes(site) && label.includes(' · ${')), `${site} 的下拉可访问名未带当前值`).toBe(
        true,
      )
    }
  })

  /**
   * 1108 I-05：「高级」入口与其抽屉整体退场，`workspace.css` 里那族样式同批删除。
   * 行为修正批（用户 2026-12-16 拍板）把「来源徽章」与「工具位」两族也一起收掉——
   * 前者随关键词自动分派腿退场，后者改由附件驱动，所以窄屏已无让位对象：
   * hero 行的每一枚都是唯一入口，一律不得折叠。原「高级文案 → 来源徽章」的两级折叠判据在此翻正。
   */
  test('窄屏无让位对象：座位、「+」与张数步进永不折叠（徽章与工具位族已随行为修正批退场）', () => {
    // 退场族用「不存在」锁：类名在组件与两份样式表里都归零，才不会有「CSS 0 规则的僵尸类名」
    for (const gone of ['composer-seat-badge', 'composer-tool-select', 'ComposerAdvancedDrawer']) {
      expect(composer, `组件里仍有 .${gone}`).not.toContain(gone)
      expect(css, `样式表里仍有 .${gone} 的残留规则`).not.toContain(gone)
    }
    expect(composer).not.toContain("t('composer.advanced')")
    expect(composer).not.toContain('composer-advanced-label')
    expect(css).not.toContain('ws-advanced-drawer')
    // 张数步进是输入区唯一保留的生成参数控件，且复用的类名在两份样式表里都真有规则
    // （防 `.settings-agents-callable*` 那类「类名有、CSS 0 规则」的零间距陷阱）
    expect(composer).toContain('<span className="ctl ctl-count"')
    expect(css).toMatch(/\.ws-page \.ctl-count\s*\{/)
    expect(css).toMatch(/\.app-window \.ctl-count button:disabled\s*\{/)
    // 工作区名已从 hero 行去重删除（只在底部 .composer-context 保留一处）
    expect(composer).not.toContain('composer-hero-workspace')
    expect(css).not.toContain('composer-hero-workspace')
    // 在场性下限：这族类名必须出现在**选择器**里（注释剥掉后再比，避免「只在注释里提到」蒙过去）；
    // 允许带祖先作用域与档名后缀——`.composer-seat-select` 就只有 `.is-soft` 一档修饰规则。
    const rules = withoutComments(css)
    for (const live of ['composer-agent-seat', 'composer-seat-select', 'composer-seat-label', 'composer-add']) {
      expect(rules, `.${live} 只剩类名没有规则（零间距陷阱）`).toMatch(
        new RegExp(`\\.${live}(\\s*[,{:]|\\.[A-Za-z-])`),
      )
    }
    for (const keep of [
      'composer-add',
      'composer-add-shell',
      'composer-agent-seat',
      'composer-seat-select',
      'composer-seat-label',
      'ctl-count',
    ]) {
      expect(css, `窄屏收掉了 .${keep}（唯一入口不能丢）`).not.toMatch(
        new RegExp(`\\.${keep}\\s*\\{[^}]*display:\\s*none`),
      )
    }
    // 附件入口已收进「+」菜单，旧按钮不再存在，也就不需要它的折叠规则
    expect(composer).not.toContain('attach-btn')
    expect(css).not.toContain('.attach-btn')
  })

  test('新增样式只用既有语义 token：颜色走 var()，数字 rgba 只允许落在阴影里', () => {
    // 行为修正批：`composer-routing` 与 `composer-tool-slot` 两族随自动腿、工具位下拉一起退场
    // （两份样式表复扫各 0 命中），选择器表随之收掉这两枚空分支。
    const blocks = cssBlocks(css, /composer-(hero|agent-seat|seat-|add)/)
    // 判定对象：本批新增选择器在两份样式表里命中的**规则块数**——只作防空转下限（扫不到块时
    // 后面三条断言全都会真空通过）。何时必须变：样式重构把规则合并进更少的块时才可下调，
    // 且必须仍覆盖 hero/座位/「+」菜单三族。
    expect(blocks.length).toBeGreaterThan(10)
    const joined = blocks.join('\n')
    expect(joined).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    // 允许 rgba(var(--cyan-rgb), 0.14) 这类「语义通道 + 透明度」；裸数字只留给 box-shadow（既有惯例）
    const rawColors = joined
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /rgba?\(\s*[\d.]/.test(line) && !line.startsWith('box-shadow'))
    expect(rawColors, `非阴影的裸色值：${rawColors.join(' | ')}`).toEqual([])
    expect(joined).toMatch(/var\(--/)
  })
})

describe('1099 D-18：自由模式直调链工具面收敛到 t2i / edit', () => {
  const composer = source('apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx')
  const view = source('apps/desktop/src/renderer/src/components/WorkspaceView.tsx')

  /**
   * 行为修正批（用户 2026-12-16 拍板「退场下拉，附件驱动参考图轮」）：座位右端的工具位下拉整枚退场——
   * 原「`FREE_SKILL_IDS.map` 逐枚成行 + 点击上抛 `onModeChange(target)`」的选人面改由附件给出：
   * 挂上参考图即本轮按 `edit` 直调提交（`roundEdit`），未挂图沿用描述符 `forms[0]` 与「+」菜单的会话态。
   * 「直调只开放 t2i/edit」这条收敛本身没变，仍由 `clampSkillSlot` 保证（下两条），故本例改判为退场锁。
   */
  test('工具位下拉退场：本轮工具面由附件给出，直调闭集仍是 t2i / edit', () => {
    expect(composer).not.toContain('FREE_SKILL_IDS')
    expect(composer).not.toContain('freeTool')
    expect(composer).not.toContain('onModeChange')
    expect(composer).not.toMatch(/MINIMAL_SKILL_IDS/)
    // 替代腿：附件在场 = 本轮走参考图编辑，提交面据此改 mode 与 references 取值
    expect(composer).toContain('const roundEdit = attachFiles.length > 0 && !isCustom && !isArchive')
    expect(composer).toContain("mode: roundEdit ? 'edit' : mode")
    // 闭集只在注册表一处定义，视图侧夹取按它判定（界面不再重复列举）
    expect(source('apps/desktop/src/renderer/src/workspace/composerMode.ts')).toContain(
      "FREE_SKILL_IDS = ['t2i', 'edit']",
    )
    expect(view).toContain('!isFreeSkillId(id)')
  })

  test('A2：技能位只有一个写入者，越界值在落位前被夹回 t2i', () => {
    // 判定对象：`WorkspaceView.tsx` 全部 `setMode(` 调用行的**文本集合**（排除 useState 声明行）。
    // 这是「技能位唯一写入者」不变量（Q-05 A2）：集合多出一行＝出现第二个绕过 clampSkillSlot 的写点。
    // 何时必须变：只有把夹取拆成两处、且两处各自先 clamp 时才允许扩集合；改措辞或换行位置都不该影响它。
    const callSites = view
      .split(/\r?\n/)
      .filter((line) => /setMode\(/.test(line) && !/const \[mode, setMode/.test(line))
      .map((line) => line.trim())
    expect(callSites).toEqual(['setMode(clamped)'])
    expect(functionBody(view, 'applySkillSlot')).toContain('clampSkillSlot(id)')
    expect(functionBody(view, 'clampSkillSlot')).toContain(
      "!activeAgentIdRef.current && !isFreeSkillId(id) ? 't2i' : id",
    )
    // 夹取封装之外不存在第二处裸写入
    expect(view).not.toMatch(/setMode\(\s*(?!clamped)/)
  })

  test('A2：所有技能位入口都经夹取（首个技能兜底 / 远端刷新 / 会话复原 / 两处重置）', () => {
    // selectMode 是「/」面板首个技能兜底的入口（工具下拉退场后它没有别的调用方），先 clamp 再写
    const select = functionBody(view, 'selectMode')
    expect(select).toContain('const clamped = clampSkillSlot(id)')
    expect(select).toContain('applySkillSlot(clamped)')
    // 行为修正批翻正：原「切到直调时的就地兜底」`if (!isFreeSkillId(modeRef.current)) selectMode('t2i')`
    // 随座位上的「直接生成」那枚取值一起退场（HEAD 里它在 `presetId` 为空的分支内）。
    // 退场不等于放开夹取：技能位的写入仍只有 `applySkillSlot` 一条（上例的集合锁），
    // 越界值在落位前就被 `clampSkillSlot` 拦下，所以不需要事后再拉一次。
    expect(view).not.toContain("if (!isFreeSkillId(modeRef.current)) selectMode('t2i')")
    // `/` 面板首个技能可能是 archive/custom-*，交由 selectMode 夹取
    expect(view).toContain('selectMode(entries[0]!.id)')
    // 会话复原与远端刷新都走 applySkillSlot，不再各自内联三元
    expect(view).toContain('applySkillSlot(current.mode)')
    expect(view).toContain('applySkillSlot(session.mode)')
    // 自查补上的两处：解除智能体归属（重置工作区 / 清空线程）后形态变直调，技能位必须同步夹取
    // 判定对象：`applySkillSlot(modeRef.current)` 这一**固定语句**的出现次数（不是任意 clamp 调用）。
    // 语义：解除智能体归属的两个出口（重置工作区 / 清空线程）都必须自愈技能位。
    // 何时必须变：两个出口合并成一个（降为 1）或再增一处「解除归属」出口（升为 3）时同步改数字。
    const selfReclamp = view.split('applySkillSlot(modeRef.current)').length - 1
    expect(selfReclamp, 'resetWorkspaceState 与 clearThreadState 各需一处自夹取').toBe(2)
    expect(functionBody(view, 'resetWorkspaceState')).toContain('applySkillSlot(modeRef.current)')
    expect(functionBody(view, 'clearThreadState')).toContain('applySkillSlot(modeRef.current)')
    expect(view).not.toMatch(/setMode\(\s*(current|session)\.mode/)
  })

  /**
   * 行为修正批改判：本例原先守的是「工具下拉的 handler 里不得有 `target === freeTool` 提前 return」，
   * 载体（下拉与 `onToolSelect`）随工具位退场整体删除，那条 A2 缺陷（越界态点不动）已无从复发。
   * 保留的是它真正在意的两件事：**越界态有自愈出口**，且**界面不再给用户一个能选到越界值的入口**。
   */
  test('A2：越界技能位仍可自愈（工具下拉退场后由夹取与两处重置承担）', () => {
    expect(composer).not.toContain('onToolSelect')
    // 自愈腿还在：解除智能体归属的两个出口各自重新夹一次（上例已数为 2）
    expect(functionBody(view, 'resetWorkspaceState')).toContain('applySkillSlot(modeRef.current)')
    expect(functionBody(view, 'clearThreadState')).toContain('applySkillSlot(modeRef.current)')
    // 入口面已收：界面不再枚举直调工具，越界值只能从历史投影/远端刷新进来，而那两个写点都在 clamp 之后
    expect(view).toContain('function clampSkillSlot(id: SkillId): SkillId')
  })
})

describe('1094 帧 4/8 + Q-08：`/` 面板取消链退场，来源记账接管座位', () => {
  const view = source('apps/desktop/src/renderer/src/components/WorkspaceView.tsx')
  const composer = source('apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx')

  test('两段式落形态的状态与回调整条退出源码', () => {
    for (const dead of [
      'pendingAgentMode',
      'setPendingAgentMode',
      'cancelAgentPalette',
      'planComposerMode',
      'agentModeAfterPick',
      'onAgentPaletteCancel',
      'onSelectAgent',
      'onAgentModeChange',
    ]) {
      expect(view, `视图仍留着 ${dead}`).not.toContain(dead)
      expect(composer, `组件仍留着 ${dead}`).not.toContain(dead)
    }
    // 1095 B4 ③ 改判：原先的 `expect(composer).not.toMatch(/palette/i)` 把注释与词条里的
    // 英文单词 "palette" 也算泄漏（一句说明就能假红）。改成只扫**剥掉注释与字符串后的代码**，
    // 命中面收窄为「标识符复生」这一件真事；面板退场的正向证据同时留在下面。
    const composerCode = codeOnly(composer)
    for (const dead of ['palette', 'Palette']) {
      expect(
        [...composerCode.matchAll(new RegExp(`[A-Za-z0-9_$]*${dead}[A-Za-z0-9_$]*`, 'g'))].map((m) => m[0]),
        `组件仍有 ${dead} 标识符`,
      ).toEqual([])
    }
    // 正向锚点：接管「+」菜单与座位的就是这两处，缺了它们上面三条等于空转
    expect(composer).toContain('className="composer-add-menu"')
    expect(composer).toContain('data-testid="agent-seat"')
  })

  test('键盘面：「+」菜单 Esc 关闭并把焦点还给按钮，不再抢 ↑/↓', () => {
    expect(composer).toContain("if (event.key !== 'Escape') return")
    expect(composer).toContain('addBtnRef.current?.focus()')
    expect(composer).toContain('if (!composerBox.current?.contains(event.target as Node | null)) setAddOpen(false)')
    // 判定用的 ref 必须真挂上（只声明不挂载＝点外即关的假动作）
    expect(composer).toContain('ref={composerBox}')
    expect(composer).toContain('ref={addBtnRef}')
    // 面板 ↑/↓/Enter 拦截随面板退场：契约是「输入框键盘面不抢方向键」，故只判 textarea 处理器。
    // 1095 B4 ③ 改判：原写法对**整份组件源码**扫 ArrowUp|ArrowDown，将来给「+」菜单补方向键
    // （合法的可访问性改进）也会转红，而真缺陷（textarea 又抢键）反而被淹没在措辞命中里。
    const textareaKeys = functionBody(composer, 'onTextareaKeydown')
    expect(textareaKeys).not.toMatch(/ArrowUp|ArrowDown/)
    // 正向锚点：Enter 发送仍在——否则「没有方向键」只是因为整个处理器被删了
    expect(textareaKeys).toContain("event.key === 'Enter'")
  })

  test('Q-08：来源随本轮上抛并落库；座位一动记 manual，解除归属才回到 auto', () => {
    expect(composer).toContain('source: seatSource')
    const runner = functionBody(view, 'startAgentFromComposer')
    expect(runner).toContain("source: AgentSeatSource = 'manual'")
    /**
     * 1094 帧 19 ③ 改判：原先整行串比 `writeAgentContext(session.id, { presetId, mode, source })`——
     * 本批给它加了第四个字段（`modeSource`）并换行，整行串必然断，而契约从来不是「写成一行」。
     * 现按落账对象的**字段集**校（多一字段少一字段都红），顺序与换行不再参与判定。
     */
    const writeAt = runner.indexOf('writeAgentContext(session.id, {')
    expect(writeAt, 'runner 里找不到 writeAgentContext 调用').toBeGreaterThanOrEqual(0)
    const written = runner.slice(writeAt, runner.indexOf('})', writeAt))
    expect(written.replace(/\s+/g, ' ')).toContain('presetId,')
    expect(written.replace(/\s+/g, ' ')).toContain('mode,')
    expect(written.replace(/\s+/g, ' ')).toContain('source,')
    // 提交不是用户改态：形态来源只能原样透传，不得在这里写 manual
    expect(written).toContain('modeSource: readAgentModeSource(session.id)')
    expect(written).not.toMatch(/modeSource:\s*'manual'/)
    /**
     * 1095 B1（必修 1）：**记账必须排在运行成功之后**。
     * 判定对象是同一函数体内两个语句的先后，不是文案——原先顺序相反，运行失败只弹提示直接 return，
     * 偏好里却已留下一条该会话从未采纳过的 `presetId`，水合出来的徽章与投影互相矛盾且不自愈。
     * 何时必须变：只有改成「失败也保留归属」这类有意的设计（须同时补回滚）才允许颠倒顺序。
     */
    const runAt = runner.indexOf('await startAgentRun(')
    expect(runAt, 'runner 里找不到 startAgentRun 调用').toBeGreaterThanOrEqual(0)
    expect(writeAt, 'runner 里找不到 writeAgentContext 调用').toBeGreaterThan(runAt)
    // 两者之间必须是失败出口：catch 里只提示、不改账
    const between = runner.slice(runAt, writeAt)
    const catchAt = runner.indexOf('catch (cause)', runAt)
    expect(catchAt, 'startAgentRun 之后没有 catch').toBeGreaterThan(runAt)
    expect(catchAt, 'catch 必须排在记账之前').toBeLessThan(writeAt)
    expect(between).toContain('catch (cause)')
    expect(between).toContain('showToast(describeError(cause))')
    expect(between).toContain('return')
    expect(between).not.toContain('writeAgentContext(')
    /**
     * 1095 B4 的回归替代面：`WorkspaceView` 没有挂载用例面（见 `session-lock-view.test.ts` 头注），
     * 所以「模拟运行失败后 `readAgentContext` 不得出现从未成功运行过的 presetId」这条只能按
     * **失败出口零副作用**守：catch 段内既不得记账，也不得落用户消息 / 触发投影刷新（那会让
     * `seatLocked` 与徽章同时指向一条没跑成的归属）。存储侧的等价行为断言见
     * `agent-context-prefs.test.ts` 的 Q-08 节；真实的失败注入留给测试工程师的挂载用例面。
     */
    const catchBlock = runner.slice(catchAt, runner.indexOf('\n      }', catchAt))
    expect(catchBlock, '未找到 startAgentRun 的 catch 段').not.toBe('')
    expect(catchBlock).toContain('setAgentRunStarting(null)')
    expect(catchBlock).toContain('showToast(describeError(cause))')
    expect(catchBlock).not.toMatch(/writeAgentContext|thread\.push|setPrompt\(|bump\(/)
    // 在途窗口（请求已发、首条用户消息未落）自我防重 + 供 seatLocked 读取
    expect(runner).toContain('if (agentRunStartingRef.current === session.id) {')
    expect(runner).toContain('setAgentRunStarting(session.id)')
    expect(runner).toContain('setAgentRunStarting(null)')
    expect(functionBody(view, 'selectAgent')).toContain("setSeatSource('manual')")
    /**
     * 行为修正批（用户 2026-12-16 拍板）翻正：原判据读的是 `pickSeat` 里 `value === AGENT_SEAT_AUTO`
     * 那一支（回「自动」只写归属轴、不清行）。座位下拉只剩 presetId 一种取值后该分支整体退场，
     * `pickSeat` 收敛成「失效直通 + 转交 selectAgent」两行；「把来源记回 auto」这件事现在只发生在
     * 解除归属的两处重置里（`resetWorkspaceState` / `clearThreadState` 各落一次 `setSeatSource('auto')`）。
     * 存储侧「auto + 空 presetId + 未手选形态才清行」的等价证据仍在 `agent-context-prefs.test.ts`。
     */
    const pick = functionBody(view, 'pickSeat')
    expect(pick, 'pickSeat 已不再把改选转交 selectAgent').toContain('selectAgent(')
    expect(pick).not.toContain('AGENT_SEAT_AUTO')
    expect(pick).not.toContain('clearAgentContext(')
    // 跨轴写仍然禁止：改座位只由 selectAgent 透传形态来源，不得在这里顺手写 manual
    expect(pick).not.toMatch(/modeSource:\s*'manual'/)
    expect(view, '解除归属后来源无处回到 auto').toContain("setSeatSource('auto')")
    // 水合面：历史记录缺 source 读成 manual，无记录才是 auto
    expect(source('apps/desktop/src/renderer/src/services/agent-context-prefs.ts')).toContain(
      'return entry ? seatSourceOf(entry) : \'auto\'',
    )
  })

  test('锁定标记改由消息流决定（首条用户消息即锁），不再由投影绑定推导', () => {
    const lines = view.split(/\r?\n/)
    const at = lines.findIndex((line) => line.includes('const seatLocked ='))
    // 判锁语句本身跨行，取声明起的三行当断言面（第四行起已是下一条语句）
    const lockLine = lines.slice(at, at + 3).join('\n')
    expect(lockLine).toContain("messages.some((item) => item.kind === 'user')")
    // 1095 B1（漏锁的那半秒）：`agents:run` 在途窗口里首条用户消息还没落库，
    // 只看消息流会让座位在「已发出、未回显」之间保持可编辑——改选或二次 Enter 即写假账。
    // 1095 D-07 改判：原判词只校 `agentRunStarting === activeSessionId`，等于把 D-01 的错误表达式
    // 锁死（欢迎态两侧同为 `null` → 恒真 → 首帧即锁）。现在两侧都必须在：在途比对 + null 排除。
    expect(lockLine).toContain('agentRunStarting === activeSessionId')
    expect(lockLine).toMatch(/agentRunStarting\s*!==\s*null/)
    expect(view).toContain('seatLocked={seatLocked}')
    // `lockedAgentOf()` 只留给「投影复原出已绑定 preset」那一条路（syncLockedAgent），
    // 它表达的是「绑定了谁」，表达不了「会话已开始」，不能拿来当座位锁。
    expect(lockLine).not.toContain('lockedAgentOf')
    expect(functionBody(view, 'syncLockedAgent')).toContain('const source = readAgentSeatSource(sessionId)')
    // 1094 帧 19 ③ 改判：原判词 `'source })'` 是把「归属轴单独落账」的写法当锚点，
    // 本批同一行加了 `modeSource` 透传（锁值水合只纠归属，不改形态来源），锚点随之失效。
    // 守的仍是那件事：来源来自记忆行，且形态来源不被这次写入改动。
    const lockedWrite = functionBody(view, 'syncLockedAgent').match(/writeAgentContext\(sessionId, \{[^}]*\}/)
    expect(lockedWrite, 'syncLockedAgent 不再写归属行').not.toBeNull()
    expect(lockedWrite![0]).toContain('source,')
    expect(lockedWrite![0]).toContain('modeSource: readAgentModeSource(sessionId)')
    expect(lockedWrite![0]).not.toMatch(/modeSource:\s*'manual'/)
  })
})

// 1093 I-06：档位轴退场后非渲染层不再有 minimal 的合法落点，1090 P-20 的「轴声明 + 符号白名单」
// 豁免面随之删除——任何一棵非渲染层树重新出现 minimal 标识符或契约值都直接转红。
// 自检口径：本文件自身不参与扫描（tsFiles 跳过 tests 目录）。

/**
 * 1099 D-09／D-18 · T1：死名锁。
 *
 * 判据公式（与 1099 拆批口径一致，只锁本轮删掉的形态轴旧名，不扫裸 `extract` 子串）：
 * ① 运行期值域：协议元组恰两值、声明表同集且无 extract、注册表无旧行、直调行只有 free；
 * ② 生产源码（排除 test/tests 目录）的**标识符**里零命中旧 helper/字段名；
 * ③ 生产源码的**词条键**里零命中 `agents.minimal`；
 * ④ 生产源码的**引号契约值** `'extract'` / `'minimal'` 零命中——唯一豁免是工作流计划步骤键
 *    `key: 'extract'`（`packages/harness-agent/src/preset-kit.ts`，与形态轴无关的合法残留；
 *    同族的 `extractSystem` / `extractInstruction` / `{{steps.extract.parsed}}` 不在本锁词表里）。
 */
describe('1099 D-09／D-18 · T1 死名锁', () => {
  test('协议元组恰两值，声明表同集且没有 extract 行', () => {
    expect([...AGENT_RUN_MODES]).toEqual(['analyze', 'create'])
    const specModes = AGENT_RUN_MODE_SPECS.map((spec) => String(spec.mode))
    expect(specModes).not.toContain('extract')
    expect(specModes.sort()).toEqual(['analyze', 'create'])
    expect(agentRunModeTableProblem()).toBeUndefined()
  })

  test('注册表无 extract/minimal 旧行；free 是唯一非智能体直调行且对用户面不可见', () => {
    const ids = COMPOSER_MODES.map((row) => String(row.id))
    expect(ids).not.toContain('extract')
    expect(ids).not.toContain('minimal')
    expect(ids).toContain('free')
    expect(composerModeOf('extract')).toBeNull()
    expect(composerModeOf('minimal')).toBeNull()
    expect([...PROTOCOL_MODE_IDS].map(String)).toEqual(['analyze', 'create', 'free'])
    expect(COMPOSER_MODES.filter((row) => !row.runsAgent).map((row) => String(row.id))).toEqual(['free'])
    expect(composerDirectModeId()).toBe('free')
    const free = composerModeOf('free')
    expect(free).toMatchObject({
      runsAgent: false,
      selectable: false,
      defaultable: false,
      requiresPayload: false,
    })
    expect(free?.emptyErrorKey).toBeUndefined()
    expect(selectableComposerModes().map((row) => String(row.id))).not.toContain('free')
    expect(defaultableComposerModes().map((row) => String(row.id))).not.toContain('free')
    expect(chainableComposerModeIds().map(String)).toContain('free')
  })

  test('生产源码旧名零残留（仅豁免工作流计划步骤键 key: \'extract\'）', () => {
    const DEAD_IDENTIFIER =
      /normalizesTo|normalizeRunInput|extractLabel|extractPlaceholder|extractEmptyError|MINIMAL_SKILL_IDS|MinimalSkillId|isMinimalSkillId|composeMinimalPrompt|composeMinimalNegative|minimalTool/g
    const DEAD_KEY = /agents\.minimal(?![A-Za-z0-9_])/
    const OLD_MODE_VALUE = /['"](?:extract|minimal)['"]/
    const PLAN_STEP_EXCEPTION = 'packages/harness-agent/src/preset-kit.ts'
    const hits: string[] = []
    const trees = [...NON_RENDERER_TREES, 'apps/desktop/src/renderer']
    for (const dir of trees) {
      for (const file of tsFiles(join(ROOT, dir))) {
        const rel = file.slice(ROOT.length + 1).split(sep).join('/')
        const text = readFileSync(file, 'utf8')
        for (const match of codeOnly(text).matchAll(DEAD_IDENTIFIER)) {
          hits.push(`${rel} 标识符 ${match[0]}`)
        }
        for (const line of withoutComments(text).split(/\r?\n/)) {
          const key = DEAD_KEY.exec(line)?.[0]
          if (key) hits.push(`${rel} 词条键 ${key}`)
          const value = OLD_MODE_VALUE.exec(line)?.[0]
          if (value) {
            const allowed = rel === PLAN_STEP_EXCEPTION && line.includes("key: 'extract'")
            if (!allowed) hits.push(`${rel} 契约值 ${value}`)
          }
        }
      }
    }
    expect(hits).toEqual([])
  })
})

/**
 * 1099 D-18 · T2：两值化后的注册表自检与下限。
 * 三件：行数下限仍是 2 且可选形态不少于 2；直调行恰一枚；表自检无问题。
 */
describe('1099 D-18 · T2 两值注册表自检', () => {
  test('COMPOSER_MODE_MIN_COUNT = 2、可选≥2、直调行恰一枚、自检通过', () => {
    expect(COMPOSER_MODE_MIN_COUNT).toBe(2)
    expect(selectableComposerModes().length).toBeGreaterThanOrEqual(COMPOSER_MODE_MIN_COUNT)
    expect(selectableComposerModes().length).toBeGreaterThanOrEqual(2)
    expect(COMPOSER_MODES.filter((row) => !row.runsAgent)).toHaveLength(1)
    expect(composerModeTableProblem()).toBeUndefined()
    expect(defaultableComposerModes().some((row) => row.id === BUILTIN_DEFAULT_MODE)).toBe(true)
  })
})
