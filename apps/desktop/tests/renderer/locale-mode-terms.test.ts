import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * 六语词条门禁：键集合一致（契约面）+ 退场词面不回流（1114 D-01 形态轴半边）。
 *
 * 1089 Q-02 立本文件时它叫「模式词条六语齐备」；1114 D-01 形态轴整体退场后，齐备的一侧只剩
 * 与形态无关的存活词条，其余改成**退场锁**。失去对象、照录在此的原断言——
 * - 「模式名与分析/创作两态说明齐全且非空」：`agents.form.analyze` / `agents.form.create` 与
 *   `agents.formHint.analyze` / `agents.formHint.create` 六语都是非空串；
 * - 「注册表每行的 labelKey / hintKey 六语齐备（表驱动，不点名形态）」：
 *   `[...selectableComposerModes(), ...defaultableComposerModes()]` 的 `labelKey` / `hintKey` 并集
 *   逐语取串（表驱动那半边随 `composerModes.ts` 整面删除，注册表已不存在）；
 * - 「Q-02 口径：zh-CN 叫「分析模式」，en 叫 Analysis mode」：六语 `agents.form.analyze` 的逐语定稿
 *   措辞（分析模式 / 分析模式 / Analysis mode / 分析モード / 분석 모드 / Analysemodus）；
 * - 「原报区域的字形口径不变：分析说明仍走繁体字形」：
 *   `dig(desktop, 'agents.formHint.analyze')` 逐字等于「貼上資料，智慧代理分析後出圖」；
 * - 「1094 帧 17：默认会话态词条齐备、带参且不硬编码形态名」：`settings.agents.defaultMode*` 12 枚
 *   非空、`{name}` / `{value}` 插值不丢，与 `composer.modeUndo.text` / `composer.toasts.unknownMode`
 *   两枚撤销条键带参——本节改成同面的**缺席锁**（1112 加注时这些键已是零消费孤儿，本批随轴删除）。
 */

const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const localeDir = (locale: string) => join(ROOT, 'apps/desktop/src/renderer/src/locales', locale)
const SRC = join(ROOT, 'apps/desktop/src/renderer/src')

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
}

function flatten(value: unknown, prefix = ''): string[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return prefix ? [prefix] : []
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  )
}

function dig(value: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (!acc || typeof acc !== 'object') return undefined
    return (acc as Record<string, unknown>)[key]
  }, value)
}

/** 只收可执行文本里的词条引用（注释与字符串体之外的东西不参与判定） */
function sourceTexts(): Array<[string, string]> {
  const files = [
    'apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx',
    'apps/desktop/src/renderer/src/components/WorkspaceView.tsx',
    'apps/desktop/src/renderer/src/components/workspace/WorkspacePromptDraftCard.tsx',
    'apps/desktop/src/renderer/src/workspace/agentRouting.ts',
    'apps/desktop/src/renderer/src/services/agent-context-prefs.ts',
  ]
  return files.map((file) => [file, readFileSync(join(ROOT, file), 'utf8')] as [string, string])
}

describe('六语键集合一致（契约面）与形态词条退场', () => {
  const files = new Map<string, Record<string, unknown>>(
    LOCALES.map((locale) => [locale, readJson(join(localeDir(locale), 'desktop.json'))]),
  )

  test('六语 desktop.json 键集合与数量一致', () => {
    const baseline = flatten(files.get('zh-CN')!).sort()
    expect(baseline.length).toBeGreaterThan(800)
    for (const locale of LOCALES) {
      const keys = flatten(files.get(locale)!).sort()
      expect(keys, `${locale} 键数与 zh-CN 不一致`).toEqual(baseline)
    }
  })

  /**
   * 1114 D-01 的词条半边：形态名、形态说明、撤销条与设置页默认会话态四组一次性缺席。
   * 逐语断言而不是只扫 zh-CN——漏删任何一语都会在这一节露出来。
   */
  test('形态轴词条六语全退：`agents.form*` / `composer.modeUndo` / `defaultMode*` / `unknownMode` 均不在场', () => {
    for (const locale of LOCALES) {
      const desktop = files.get(locale)!
      const workspace = readJson(join(localeDir(locale), 'workspace.json'))
      for (const key of ['agents.form', 'agents.formHint', 'agents.minimal', 'agents.mode']) {
        expect(dig(desktop, key), `${locale} 仍有退役的 ${key}`).toBeUndefined()
      }
      for (const key of [
        'defaultModeTitle',
        'defaultModeScope',
        'defaultModeLabel',
        'defaultModeNote',
        'defaultModeReset',
        'defaultModeEffective',
        'defaultModeSourceWorkspace',
        'defaultModeSourceBuiltin',
        'defaultModeSourceRegistry',
        'defaultModeStale',
        'defaultModeBuiltin',
        'defaultMode',
      ]) {
        const settingsAgents = (dig(desktop, 'settings.agents') ?? {}) as Record<string, unknown>
        expect(
          Object.keys(settingsAgents).filter((k) => k.startsWith('defaultMode')),
          `${locale} 复活了 settings.agents.${key}`,
        ).toEqual([])
      }
      expect(dig(workspace, 'composer.modeUndo'), `${locale} 仍有退役的 composer.modeUndo`).toBeUndefined()
      expect(dig(workspace, 'composer.toasts.unknownMode'), `${locale} 仍有退役的 unknownMode`).toBeUndefined()
      expect(dig(workspace, 'composer.modeForms'), `${locale} 复活了 composer.modeForms`).toBeUndefined()
    }
    // 源码侧同源：词条键字面量的引用集也必须为零（注释里描述退场的句子不算引用）
    const DEAD_KEY_PATTERNS = [
      /['"`]agents\.form(Hint)?\./,
      /['"`]composer\.modeUndo\./,
      /['"`]composer\.toasts\.unknownMode['"`]/,
      /['"`]settings\.agents\.defaultMode/,
      /['"`]agents\.error\.needChapter['"`]/,
    ]
    for (const [file, text] of sourceTexts()) {
      const code = text
        .split(/\r?\n/)
        .filter((line) => !line.trimStart().startsWith('//') && !line.trimStart().startsWith('*'))
        .join('\n')
      for (const pattern of DEAD_KEY_PATTERNS) {
        expect(code, `${file} 仍引用已退场的词条 ${pattern}`).not.toMatch(pattern)
      }
    }
  })

  test('档位轴退场词条继续缺席，存活侧只剩 `agents.free.organize`', () => {
    for (const locale of LOCALES) {
      const desktop = files.get(locale)!
      for (const key of ['agents.free.organizeTitle', 'agents.free.toolTitle']) {
        expect(dig(desktop, key), `${locale} 仍有已删的 ${key}`).toBeUndefined()
      }
      expect(
        typeof dig(desktop, 'agents.free.organize'),
        `${locale} 缺 agents.free.organize`,
      ).toBe('string')
    }
  })

  /**
   * 1094 路由提示条退场锁（行为修正批 2026-12-16 已翻正为反向锁，本批并入形态轴同一条链）：
   * 既防六语里词条复活，也防源码把提示条接回来。
   */
  test('1094 路由提示词条整组退场：六语无 `composer.routing`、源码零引用', () => {
    for (const locale of LOCALES) {
      const workspace = readJson(join(localeDir(locale), 'workspace.json'))
      expect(dig(workspace, 'composer.routing'), `${locale} 仍有已退场的 composer.routing`).toBeUndefined()
    }
    for (const [file, text] of sourceTexts()) {
      expect(text, `${file} 仍引用 composer.routing 词条`).not.toMatch(/['"`]composer\.routing\./)
    }
  })
})

/**
 * 1089 第三批（B4）：zh-TW 的极简说明原本是简体「不经智能体」。
 * 只钉改动过的区域（1094 起并入座位与「+」菜单两组；1114 D-01 起 `agents.form*`、
 * `composer.modeUndo` 与 `settings.agents.defaultMode*` 三组随形态轴退场、移出扫描面），
 * 口径是「繁简异形单字」黑名单——命中即视为泄漏；不做全量繁体验证（那是 1080 的存量面）。
 */
describe('1089 B4：zh-TW 存活区域不混入简体字形', () => {
  /**
   * 判据（2026-12-13 F 节复核后写死，避免下次又按「看着像简体」往里加）：
   * 只收「**规范繁体改用另一字形**」的单字（经→經、图→圖、确→確…），命中即视为简体泄漏。
   * 繁简同形（传承字）不得进表——它们在繁体正文里就是规范写法，收进来会把合法繁体措辞误判成泄漏。
   * 本表原有 7 枚属误收，已删：集 / 徽 / 久 / 及 / 泛 / 略 / 域。两路复核：
   * 一、CP950/Big5 实占码位 B6B0/C0B2/A45B/A4CE/AA78/B2A4/B0EC（Windows CP950 往返与 Node ICU
   * `big5` 全表解码一致）；集另经 Unihan 复核：无 kTraditionalVariant，kIRG_TSource=T1-6275
   * （台湾标准一级字），kBigFive=B6B0。
   * 二、本仓 zh-TW 现文就用这一字形——`archiveUpload.accessVip`「VIP 及以上」（及）、
   * `toasts.syncWorkspaceUnknown`「已略過同步」与 `boot.demoSkip`「略過啟動」（略）、
   * `settings.plugins.shellDesc`「工作台區域組合」与 `settings.connection.corsHint`「跨網域存取」（域）；
   * 集 / 徽 / 久 / 泛 在现文里 0 命中，属「将来写进去就会被误伤」的那一类。
   * 反例登记（勿据此再删）：于 / 与 / 确 / 据 / 后 / 复 / 准 / 离 同样能在 Big5 里编出码位，
   * 但那是同形异字（于＝姓於之於、后＝皇后、复＝往復之古字…），在界面取「於/與/確/據/後/復/準/離」义时
   * 仍是简体专用字形——所以「Big5 是否收录」不能当判据，「规范繁体是否用这一字形写该词」才是。
   * 其中「准」在本仓 zh-TW 现文有 4 处合法用例（`plan.chip.locked` / `plan.approve`「批准」、
   * `authTier.auto-approve.label`「自動核准」、`.announce` 同词，取「許可」义作 准，非「準確」之 準），
   * 「简」另有 1 处（`zh-TW/desktop.json:186` `account.languages.zh-CN` =「简体中文」，那是语言名的
   * 自指称、照抄简体形才对）——两枚留在表里只因本扫描面不覆盖这些键，扫描面一旦加宽即会误伤，
   * 属下一轮判据要处理的事（现登记不动表；2026-12-14 逐键现算）。
   */
  const SIMPLIFIED_ONLY_GLYPHS = [
    '经', '过', '于', '与', '确', '认', '档', '据', '关', '联', '简', '单', '图', '后', '个',
    '为', '说', '请', '运', '动', '变', '让', '从', '会', '线', '产', '亲', '启', '删', '复',
    '准', '滤', '离', '频', '标', '势', '实', '举',
  ]

  function entries(value: unknown, prefix = ''): Array<[string, unknown]> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return prefix ? [[prefix, value]] : []
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
      entries(child, prefix ? `${prefix}.${key}` : key),
    )
  }

  const desktop = readJson(join(localeDir('zh-TW'), 'desktop.json'))
  const workspace = readJson(join(localeDir('zh-TW'), 'workspace.json'))
  const areas: Array<[string, unknown]> = [
    ['agents.free', dig(desktop, 'agents.free')],
    ['workspace.draft', dig(workspace, 'draft')],
    // 1094 座位重构并入的组（同一台 face：workspace.json）
    ['composer.agentSeat', dig(workspace, 'composer.agentSeat')],
    // 行为修正批：路由提示条整组退场，改扫新挂载的参考图轮入口提示（裸串包成对象才过区域在场断言）
    ['composer.seatAttachTitle', { note: dig(workspace, 'composer.seatAttachTitle') }],
    ['composer.addMenu', dig(workspace, 'composer.addMenu')],
  ]

  test('逐条扫描存活区域的字符串值', () => {
    let checked = 0
    for (const [area, value] of areas) {
      expect(value, `${area} 区域不存在`).toBeTypeOf('object')
      for (const [key, leaf] of entries(value, area)) {
        if (typeof leaf !== 'string') continue
        checked += 1
        const hits = SIMPLIFIED_ONLY_GLYPHS.filter((glyph) => leaf.includes(glyph))
        expect(hits, `${key} 含简体字形：${leaf}`).toEqual([])
      }
    }
    /**
     * 断言扫描面本身没有缩水。口径＝把本节 `areas` 逐组数 zh-TW 的字符串叶子：
     * `agents.free=1 workspace.draft=49 composer.agentSeat=7 composer.seatAttachTitle=1 composer.addMenu=11`
     * 合计 **69**（1114 D-01 现读）。上一轮记的 92 含三组随形态轴退场的词条
     * （`agents.form` 2 + `agents.formHint` 2 + `composer.modeUndo` 2 + `settings.agents.defaultMode*` 12
     * 与 `composer.addMenu` 16 → 11 的差额），那半边已移入上面的缺席锁。
     * 下限取 65：容得下正常的词条增减，但整组被摘掉（`addMenu` 11 → 0 得 58、
     * `composer.agentSeat` 7 → 0 得 62）必拦；单枚词条消失由下面的双向对账拦。
     */
    expect(checked).toBeGreaterThanOrEqual(65)
  })

  /**
   * 2026-12-13 F 节：上表曾误收 7 枚**繁简同形**字（集 / 徽 / 久 / 及 / 泛 / 略 / 域）——它们不是
   * 「只出现在简体」，规范繁体照用这一字形（本仓繁体现文即证据：`archiveUpload.accessVip`
   * 「VIP 及以上」、`toasts.syncWorkspaceUnknown`「已略過同步」、`settings.plugins.shellDesc`
   * 「工作台區域組合」；七枚另经 CP950/Big5 码位实测：B6B0/C0B2/A45B/A4CE/AA78/B2A4/B0EC）。
   * 现文面上收着它们也不会红——上面那条扫描只覆盖本批改动的区域，实测把七枚加回字表套件仍全绿，
   * 所以这是**潜在假阳**：谁把「忽略／策略／區域／及以上」写进被扫描区域，闸门就误报一次繁体泄漏。
   * 本条把「删除本身」钉成可证伪的锁：任一枚回到黑名单即红。
   */
  test('F：繁简同形字不得回表（黑名单判据 = 只出现在简体、繁体不用同一字形）', () => {
    for (const glyph of ['集', '徽', '久', '及', '泛', '略', '域']) {
      expect(SIMPLIFIED_ONLY_GLYPHS, `${glyph} 是传承字，繁体正文用它不算泄漏`).not.toContain(glyph)
    }
    /**
     * 2026-12-14 必修 6b：上面那条只防「把误收的再加回来」，不防「把该收的继续删掉」——删到空表也全绿。
     * 反例登记那 8 枚是**真**简繁异形（於/與/確/據/後/復/準/離），摘掉任何一枚都会让对应简体字形
     * 在被扫描区域里静默过关，故给逐枚在场锁 + 表长下限（现值 38 枚，取「不得更少」而非相等，
     * 正常增表不该被拦）。
     */
    for (const glyph of ['于', '与', '确', '据', '后', '复', '准', '离']) {
      expect(SIMPLIFIED_ONLY_GLYPHS, `${glyph} 的繁体是异形字，摘掉即漏报`).toContain(glyph)
    }
    expect(SIMPLIFIED_ONLY_GLYPHS.length).toBeGreaterThanOrEqual(38)
    // 复核「繁体确实用它」的活证据取自本仓繁体现文（不再用字面量自证）
    expect(String(dig(workspace, 'archiveUpload.accessVip'))).toContain('及以上')
    expect(String(dig(workspace, 'toasts.syncWorkspaceUnknown'))).toContain('已略過同步')
  })
})

/**
 * 1089 第二批（O-A）：确认卡标题不再是硬编码英文。
 * 第五批收口：措辞按 O-E 定稿（卡片头是「草稿」这件事，不是「整理」这个动作）；
 * O-M 把失败态标题也收进词条；O-I 补完 zh-CN/zh-TW 的 `toasts.syncUnavailable`（1080 存量漂移）后，
 * 六语键集合一致**成为契约**——上一批把「唯一差异」钉死的断言随之作废（缺口已闭，钉差异等于钉 bug）。
 */
describe('1089 O-A/O-E/O-M/O-I：草稿词条六语齐备且键集合一致', () => {
  const workspace = new Map<string, Record<string, unknown>>(
    LOCALES.map((locale) => [locale, readJson(join(localeDir(locale), 'workspace.json'))]),
  )
  const desktop = new Map<string, Record<string, unknown>>(
    LOCALES.map((locale) => [locale, readJson(join(localeDir(locale), 'desktop.json'))]),
  )
  const DRAFT_TITLE: Record<(typeof LOCALES)[number], string> = {
    'zh-CN': '提示词草稿',
    'zh-TW': '提示詞草稿',
    'en-US': 'Prompt draft',
    'ja-JP': 'プロンプト草稿',
    'ko-KR': '프롬프트 초안',
    'de-DE': 'Prompt-Entwurf',
  }

  test('draft.title 六语齐备且与 O-E 定稿措辞一致', () => {
    for (const locale of LOCALES) {
      expect(dig(workspace.get(locale)!, 'draft.title'), `${locale} 缺 draft.title`).toBe(DRAFT_TITLE[locale])
    }
  })

  test('O-B 放行门禁与第五批守卫的提示词条六语齐备且非空', () => {
    for (const locale of LOCALES) {
      for (const key of ['draft.chainBlocked', 'draft.replaced', 'draft.emptyBlocked']) {
        const text = dig(workspace.get(locale)!, key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        expect((text as string).trim(), `${locale} 的 ${key} 为空`).not.toBe('')
      }
    }
  })

  test('卡片改用词条，硬编码英文标题已退出源码', () => {
    const card = readFileSync(
      join(ROOT, 'apps/desktop/src/renderer/src/components/workspace/WorkspacePromptDraftCard.tsx'),
      'utf8',
    )
    expect(card).toContain("t('workspace.draft.title')")
    // 卡片副题读的是技能位（`GenerationRequest.mode`，1114 保留轴），不是已退场的形态位
    expect(card).toContain('{t(\'workspace.draft.title\')} · {skillTitle(draft.request.mode)}')
    expect(card).not.toMatch(/PROMPT ORGANIZER/)
    // O-M：失败态标题不再是硬编码英文
    expect(card).toContain("<b>{t('workspace.draft.titleFailed')}</b>")
    expect(card).not.toMatch(/ORGANIZER FAILED/)
  })

  test('O-I：workspace.json 六语键集合一致（缺口已闭，不再钉"唯一差异"）', () => {
    const baseline = flatten(workspace.get('en-US')!).sort()
    for (const locale of LOCALES) {
      const keys = flatten(workspace.get(locale)!).sort()
      expect(keys, `${locale} 的 workspace.json 键集合与 en-US 不一致`).toEqual(baseline)
    }
  })

  /**
   * 原「O-F：六语 needChapter 不再出现退役模式名」的半边失去对象后改成退场锁：
   * `agents.error.needChapter`（zh-CN 现文「粘贴小说章节文本后才能开始分析」）的触发面是
   * 形态轴的资料位空值提示，1114 D-01 起全仓零消费点，六语同批删除。
   * 空框提示只剩 `agents.error.needInstruction` 一枚，其措辞仍要念出两个输入位。
   */
  test('O-F：`needChapter` 随资料位空值面退场，指令位空值文案六语齐备', () => {
    for (const locale of LOCALES) {
      const errors = (dig(desktop.get(locale)!, 'agents.error') ?? {}) as Record<string, unknown>
      expect(errors.needChapter, `${locale} 仍有零消费的 agents.error.needChapter`).toBeUndefined()
      const text = dig(desktop.get(locale)!, 'agents.error.needInstruction')
      expect(typeof text, `${locale} 缺 agents.error.needInstruction`).toBe('string')
      expect((text as string).trim(), `${locale} 的 needInstruction 为空`).not.toBe('')
    }
    expect(dig(desktop.get('zh-CN')!, 'agents.error.needInstruction')).toBe('请填写创作指令或章节文本')
    for (const [file, text] of sourceTexts()) {
      expect(text, `${file} 仍引用已删的 needChapter 词条`).not.toContain('needChapter')
    }
  })
})

/**
 * 1094 座位重构的词条门禁：hero 行座位 / 「+」菜单两组 + 挂载入口提示一枚。
 * 键集合六语一致由上一节 O-I 全局兜底，这里守三件 O-I 兜不到的事：
 * ① 新增键非空且带插值参数；② 源码引用集与词条集双向对账（少键=运行期露 key，多键=死词条）；
 * ③ 随面板/芯片/自动分派/撤销条退场的旧键不得回流。
 * 帧 16 时代扫描面还含 `composerModes.ts`（词条键是注册表的数据列），该文件随形态轴整面删除后
 * 键位只住两枚组件，扫描面对应收窄——本批「+」菜单与「会话态撤销条」两项键位同批退场。
 */
describe('1094 座位/「+」菜单词条六语齐备且与源码对账', () => {
  const GROUPS = ['agentSeat', 'addMenu'] as const
  const workspace = new Map<string, Record<string, unknown>>(
    LOCALES.map((locale) => [locale, readJson(join(localeDir(locale), 'workspace.json'))]),
  )
  const code = [
    readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx'), 'utf8'),
    readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx'), 'utf8'),
  ].join('\n')
  // 源码里出现过的两组键（带引号词条与拼接两种写法都收）
  const used = new Set<string>(
    [...code.matchAll(/['"`]composer\.(agentSeat|addMenu)\.([A-Za-z]+)['"`]/g)].map(
      (m) => `composer.${m[1]}.${m[2]}`,
    ),
  )
  const declared = GROUPS.flatMap((group) =>
    Object.keys((dig(workspace.get('zh-CN')!, `composer.${group}`) ?? {}) as Record<string, unknown>).map(
      (key) => `composer.${group}.${key}`,
    ),
  )
  const PLACEHOLDER: Record<string, string> = {
    'composer.addMenu.chapterDone': '{name}',
    // 行为修正批：参考图轮的单行说明要念出本轮归属的预设名
    'composer.agentSeat.directRound': '{name}',
  }

  test('源码引用集＝词条集（双向对账，且扫描面没有空转）', () => {
    /**
     * 现算下限（2026-12-17 形态轴退场批）：`addMenu 11 + agentSeat 7` = 18 枚，取「不得少于 16」。
     * 上一版阈值 24 含 `modeUndo`（2 枚）与随章节切档退场的 5 枚菜单项；整组被摘掉仍必红
     * （座位 7 → 0 得 11、菜单 11 → 0 得 7，都低于 16）。
     */
    expect(used.size).toBeGreaterThanOrEqual(16)
    expect([...used].sort()).toEqual([...declared].sort())
  })

  test('六语两组键齐备、非空且插值参数不丢', () => {
    for (const locale of LOCALES) {
      for (const key of declared) {
        const text = dig(workspace.get(locale)!, key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        expect((text as string).trim(), `${locale} 的 ${key} 为空`).not.toBe('')
      }
      for (const [key, param] of Object.entries(PLACEHOLDER)) {
        expect(dig(workspace.get(locale)!, key), `${locale} 的 ${key} 丢了 ${param}`).toContain(param)
      }
      // 挂载入口提示与本轮说明是两件事，不得共用整句；未落座与加载中也是两种不同状态
      const attachTitle = dig(workspace.get(locale)!, 'composer.seatAttachTitle') as string
      expect(attachTitle.trim(), `${locale} 的 composer.seatAttachTitle 为空`).not.toBe('')
      expect(attachTitle, `${locale} 的挂载入口提示与本轮说明同句`).not.toBe(
        dig(workspace.get(locale)!, 'composer.agentSeat.directRound'),
      )
      expect(dig(workspace.get(locale)!, 'composer.agentSeat.none'), `${locale} 空名单与加载中文案同句`).not.toBe(
        dig(workspace.get(locale)!, 'composer.agentSeat.catalogLoading'),
      )
    }
  })

  test('座位态措辞互不冒充：六语各句不同、zh 双语按本批口径定稿', () => {
    const KEYS = [
      'composer.agentSeat.none',
      'composer.agentSeat.pickManual',
      'composer.agentSeat.catalogLoading',
      'composer.agentSeat.catalogError',
      'composer.agentSeat.catalogRetry',
    ]
    for (const locale of LOCALES) {
      const texts = KEYS.map((key) => dig(workspace.get(locale)!, key) as string)
      expect(new Set(texts).size, `${locale} 的座位态措辞出现重复`).toBe(texts.length)
      const direct = dig(workspace.get(locale)!, 'composer.agentSeat.directRound') as string
      for (const text of texts) {
        expect(direct, `${locale} 的参考图轮说明与某枚座位态措辞同句`).not.toBe(text)
      }
    }
    expect(dig(workspace.get('zh-CN')!, 'composer.agentSeat.none')).toBe('暂无可落座的智能体')
    expect(dig(workspace.get('zh-CN')!, 'composer.agentSeat.pickManual')).toBe('手动指定该智能体')
    expect(dig(workspace.get('zh-TW')!, 'composer.agentSeat.none')).toBe('暫無可落座的智慧代理')
    expect(dig(workspace.get('zh-TW')!, 'composer.agentSeat.pickManual')).toBe('手動指定此智慧代理')
  })

  /**
   * 原「zh-CN 口径：徽章三态词条随自动腿退场」一节（行为修正批改写）继续成立，
   * 本批把「+」菜单里随切档退场的两项并入同一枚缺席面：撤销条一组与菜单内不存在的引用式键位。
   */
  test('退场词条不回流：徽章三态、面板 / 芯片 / 旧附件入口与撤销条都为零消费', () => {
    for (const key of [
      'badgeAuto',
      'badgeManual',
      'badgeUnassigned',
      'auto',
      'autoHint',
      'generate',
      'generateHint',
      'pending',
    ]) {
      expect(dig(workspace.get('zh-CN')!, `composer.agentSeat.${key}`), `zh-CN 仍有已退场的 ${key}`).toBeUndefined()
    }
    expect(dig(workspace.get('zh-CN')!, 'composer.addMenu.hint')).toContain('不改会话归属')
    expect(dig(workspace.get('zh-CN')!, 'composer.addMenu.pickAgentHint')).toContain('座位')
    for (const locale of LOCALES) {
      for (const key of ['composer.palette', 'composer.agentChip', 'composer.addReference']) {
        expect(dig(workspace.get(locale)!, key), `${locale} 仍有退役的 ${key}`).toBeUndefined()
      }
      // 1114 D-01：切档撤销条一组随形态轴退场（插值参数与文案都不应复活）
      expect(dig(workspace.get(locale)!, 'composer.modeUndo'), `${locale} 复活了 composer.modeUndo`).toBeUndefined()
    }
  })
})

/**
 * 六语「不得出现模式名硬编码」的存活半边（判据 C-18 的形态轴部分已随轴退场）：
 * 会话可见词条里不得再写「分析模式 / 创作模式 / 极简模式」，也不得出现已退役的模式 id 裸串。
 */
describe('1114 D-01：六语词条不再硬编码形态名', () => {
  const RETIRED_COPY = ['分析模式', '创作模式', '极简模式']
  const RETIRED_IDS = ['"analyze"', '"create"', '"extract"', '"minimal"']

  test('存活词条里零模式名，desktop.json 全量无退役模式 id 的字面量', () => {
    for (const locale of LOCALES) {
      const desktop = readJson(join(localeDir(locale), 'desktop.json'))
      const workspace = readJson(join(localeDir(locale), 'workspace.json'))
      for (const [face, value] of [
        ['desktop', desktop],
        ['workspace', workspace],
      ] as Array<[string, Record<string, unknown>]>) {
        const leaves = (v: unknown, prefix = ''): Array<[string, string]> => {
          if (typeof v === 'string') return prefix ? [[prefix, v]] : []
          if (!v || typeof v !== 'object' || Array.isArray(v)) return []
          return Object.entries(v as Record<string, unknown>).flatMap(([k, child]) =>
            leaves(child, prefix ? `${prefix}.${k}` : k),
          )
        }
        const rows = leaves(value)
        expect(rows.length, `${locale} 的 ${face}.json 一个叶子都没读到`).toBeGreaterThan(200)
        for (const [key, text] of rows) {
          for (const word of RETIRED_COPY) {
            expect(text, `${locale} 的 ${face}.${key} 写死了模式名「${word}」`).not.toContain(word)
          }
          for (const id of RETIRED_IDS) {
            expect(text, `${locale} 的 ${face}.${key} 含退役模式 id ${id}`).not.toContain(id)
          }
        }
      }
    }
  })
})
