import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { defaultableComposerModes, selectableComposerModes } from '@/workspace/composerModes'

/**
 * 1089 Q-02：界面术语全量改口的词条门禁——六语必须同键同数，
 * 且「分析模式 / 极简模式」两枚新词条齐备、历史 `agents.form.extract` 退出界面。
 */

const LOCALES = ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'de-DE'] as const
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')
const localeDir = (locale: string) => join(ROOT, 'apps/desktop/src/renderer/src/locales', locale)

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

describe('1089 模式词条六语齐备', () => {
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

  test('模式名与分析/创作两态说明齐全且非空（1093 I-06 起用户面不再有极简形态）', () => {
    for (const locale of LOCALES) {
      for (const key of ['agents.form.analyze', 'agents.form.create']) {
        const text = dig(files.get(locale)!, key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        expect((text as string).trim(), `${locale} 的 ${key} 为空`).not.toBe('')
      }
      for (const key of ['agents.formHint.analyze', 'agents.formHint.create']) {
        const text = dig(files.get(locale)!, key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        expect((text as string).trim(), `${locale} 的 ${key} 为空`).not.toBe('')
      }
      // 极简形态词条随档位轴退场；`agents.free` 只剩「LLM 整理」一枚（1099 D-18 改名）
      for (const key of ['agents.form.minimal', 'agents.formHint.minimal']) {
        expect(dig(files.get(locale)!, key), `${locale} 仍有退役的 ${key}`).toBeUndefined()
      }
      expect(dig(files.get(locale)!, 'agents.minimal'), `${locale} 仍有退役的 agents.minimal`).toBeUndefined()
      expect(
        dig(files.get(locale)!, 'agents.free.organizeTitle'),
        `${locale} 仍有已删的 agents.free.organizeTitle`,
      ).toBeUndefined()
      expect(
        typeof dig(files.get(locale)!, 'agents.free.organize'),
        `${locale} 缺 agents.free.organize`,
      ).toBe('string')
      // 行为修正批（2026-12-16）：工具位下拉退场，本轮工具面改由附件给出，「出图工具」标题六语同删
      expect(
        dig(files.get(locale)!, 'agents.free.toolTitle'),
        `${locale} 仍有已删的 agents.free.toolTitle`,
      ).toBeUndefined()
    }
  })

  /**
   * 1094 C-18 的六语半边（帧 20 ① 第 8 步 designed symptom）：词条键是注册表的数据列，
   * 所以「齐备」必须按表复算——上面那节点名 analyze/create 两枚只能守住存量措辞，
   * 注入第三枚会话态而漏补某一语时，只有本节会红（界面症状＝菜单/下拉露出 `agents.form.probe` 裸键名）。
   * 判定对象：`selectable ∪ defaultable` 行的 `labelKey` / `hintKey` 在六语都是非空串。
   * 何时必须变：只有词条键的列名换了（`labelKey` 改名）才允许动这里，加形态不必动。
   */
  test('注册表每行的 labelKey / hintKey 六语齐备（表驱动，不点名形态）', () => {
    const rows = [...selectableComposerModes(), ...defaultableComposerModes()]
    const keys = [...new Set(rows.flatMap((row) => [row.labelKey, row.hintKey]).filter(Boolean))]
    expect(keys.length).toBeGreaterThanOrEqual(4)
    for (const locale of LOCALES) {
      for (const key of keys) {
        const text = dig(files.get(locale)!, key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        expect((text as string).trim(), `${locale} 的 ${key} 为空`).not.toBe('')
      }
    }
    // 历史别名不进用户面：它的词条键若被某行当 labelKey 用，六语会跟着复活退役措辞
    for (const locale of LOCALES) {
      expect(dig(files.get(locale)!, 'agents.form.extract'), `${locale} 仍在用 extract 词条`).toBeUndefined()
    }
  })

  test('Q-02 口径：zh-CN 叫「分析模式」，en 叫 Analysis mode，历史 extract 退出界面', () => {
    expect(dig(files.get('zh-CN')!, 'agents.form.analyze')).toBe('分析模式')
    expect(dig(files.get('zh-TW')!, 'agents.form.analyze')).toBe('分析模式')
    expect(dig(files.get('en-US')!, 'agents.form.analyze')).toBe('Analysis mode')
    expect(dig(files.get('ja-JP')!, 'agents.form.analyze')).toBe('分析モード')
    expect(dig(files.get('ko-KR')!, 'agents.form.analyze')).toBe('분석 모드')
    expect(dig(files.get('de-DE')!, 'agents.form.analyze')).toBe('Analysemodus')
    for (const locale of LOCALES) {
      expect(dig(files.get(locale)!, 'agents.form.extract'), `${locale} 仍在用 extract 词条`).toBeUndefined()
    }
  })

  /**
   * 行为修正批（用户 2026-12-16 拍板）翻正：原「1099 D-18 路由提示说『直接生成』、不说『纯生成』」
   * 那条判据的对象是路由提示条的三枚措辞，整组 `composer.routing` 已随关键词自动分派腿退场。
   * 保留为**退场锁**：既防六语里词条复活，也防源码把提示条接回来（复活即 `composer.routing` 重新有引用）。
   */
  test('1094 路由提示词条整组退场：六语无 `composer.routing`、源码零引用', () => {
    for (const locale of LOCALES) {
      const workspace = readJson(join(localeDir(locale), 'workspace.json'))
      expect(dig(workspace, 'composer.routing'), `${locale} 仍有已退场的 composer.routing`).toBeUndefined()
    }
    const sources = [
      'apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx',
      'apps/desktop/src/renderer/src/components/WorkspaceView.tsx',
      'apps/desktop/src/renderer/src/workspace/agentRouting.ts',
    ]
    for (const file of sources) {
      const text = readFileSync(join(ROOT, file), 'utf8')
      expect(text, `${file} 仍引用 composer.routing 词条`).not.toMatch(/['"`]composer\.routing\./)
    }
  })
})

/**
 * 1089 第三批（B4）：zh-TW 的极简说明原本是简体「不经智能体」。
 * 只钉改动过的区域（模式名 / 三态说明 / agents.free.* / workspace.draft.*，
 * 1094 起再并入座位、「+」菜单、会话态撤销条三组与 `settings.agents.defaultMode*`；
 * 行为修正批起 `composer.routing` 整组退场，改扫新加的挂载入口提示），
 * 口径是「繁简异形单字」黑名单——命中即视为泄漏；不做全量繁体验证（那是 1080 的存量面）。
 */
describe('1089 B4：zh-TW 模式区不混入简体字形', () => {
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
    ['agents.form', dig(desktop, 'agents.form')],
    ['agents.formHint', dig(desktop, 'agents.formHint')],
    ['agents.free', dig(desktop, 'agents.free')],
    ['workspace.draft', dig(workspace, 'draft')],
    // 1094 座位重构并入的组（同一台 face：workspace.json）
    ['composer.agentSeat', dig(workspace, 'composer.agentSeat')],
    // 行为修正批：路由提示条整组退场，改扫新挂载的参考图轮入口提示（裸串包成对象才过区域在场断言）
    ['composer.seatAttachTitle', { note: dig(workspace, 'composer.seatAttachTitle') }],
    ['composer.addMenu', dig(workspace, 'composer.addMenu')],
    // 1094 会话态可扩展轮：撤销条一组（同文件）
    ['composer.modeUndo', dig(workspace, 'composer.modeUndo')],
    // 1094 帧 17：设置页新增的 12 枚默认会话态键（整组 `settings.agents` 有 1070 存量简体串，只扫本批新增）
    [
      'settings.agents.defaultMode*',
      Object.fromEntries(
        Object.entries((dig(desktop, 'settings.agents') ?? {}) as Record<string, unknown>).filter(([key]) =>
          key.startsWith('defaultMode'),
        ),
      ),
    ],
  ]

  test('逐条扫描本批改动区域的字符串值', () => {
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
     * 断言扫描面本身没有缩水。**2026-12-16 行为修正批现算**（同一条临时换成读活值的探针断言，
     * 读数 `agents.form=2 agents.formHint=2 agents.free=2 workspace.draft=49 composer.agentSeat=7
     * composer.seatAttachTitle=1 composer.addMenu=16 composer.modeUndo=2 settings.agents.defaultMode*=12`，读罢即撤）：
     * 合计 **93**（`composer.routing` 整组 −13、`composer.agentSeat` 13 → 7、新入口提示 +1）。
     * 上一轮记的 102 里 `workspace.draft` 按 43 枚键计，本探针按字符串叶子计 49——两处口径都真，
     * 这里以探针实际累加的口径为准。
     * **同日收尾再算**：`agents.free.toolTitle` 随工具位下拉退场六语同删，该组 2 → 1、合计 93 → **92**
     * （复算式＝把本节 `areas` 逐组数 zh-TW 的字符串叶子，见 `git diff` 本文件该行）。
     * 下限取 90：容得下正常的词条增减，但整组被摘掉（座位 7 → 0 或草稿 49 → 0）必拦。
     */
    expect(checked).toBeGreaterThanOrEqual(90)
  })

  test('原报区域的字形口径不变：分析说明仍走繁体字形', () => {
    expect(dig(desktop, 'agents.formHint.analyze')).toBe('貼上資料，智慧代理分析後出圖')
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
 * 第五批收口：措辞按 O-E 定稿（卡片头是「草稿」这件事，不是「整理」这个动作，且不与模式名「分析模式」冲撞）；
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

  test('O-F：六语 needChapter 不再出现退役模式名（zh-CN 取「粘贴…后才能开始分析」口径）', () => {
    const RETIRED = ['提取', '抽取']
    for (const locale of LOCALES) {
      const text = dig(desktop.get(locale)!, 'agents.error.needChapter')
      expect(typeof text, `${locale} 缺 agents.error.needChapter`).toBe('string')
      for (const word of RETIRED) {
        expect(text as string, `${locale} 的 needChapter 仍含退役模式名「${word}」`).not.toContain(word)
      }
    }
    expect(dig(desktop.get('zh-CN')!, 'agents.error.needChapter')).toBe('粘贴小说章节文本后才能开始分析')
  })
})

/**
 * 1094 座位重构的词条门禁：hero 行座位 / 「+」菜单 / 会话态撤销条三组 + 挂载入口提示一枚。
 * 键集合六语一致由上一节 O-I 全局兜底，这里守三件 O-I 兜不到的事：
 * ① 新增键非空且带插值参数；② 源码引用集与词条集双向对账（少键=运行期露 key，多键=死词条）——
 *    帧 16 之后「+」菜单项的键位一部分住在注册表，故扫描面含 `composerModes.ts`；
 * ③ 随面板/芯片/自动分派退场的旧键不得回流。
 */
describe('1094 座位/「+」菜单词条六语齐备且与源码对账', () => {
  // 1094 会话态可扩展轮：撤销条一组并入，且「+」菜单的章节两项改由注册表持有（扫描面随之加一个文件）
  // 行为修正批（2026-12-16）：`routing` 一组随关键词自动分派腿整体退场，扫描面只剩三组
  const GROUPS = ['agentSeat', 'addMenu', 'modeUndo'] as const
  const workspace = new Map<string, Record<string, unknown>>(
    LOCALES.map((locale) => [locale, readJson(join(localeDir(locale), 'workspace.json'))]),
  )
  const code = [
    readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceComposer.tsx'), 'utf8'),
    readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/components/WorkspaceView.tsx'), 'utf8'),
    // 帧 16 之后词条键是注册表的数据列（`labelKey` / `hintKey` / `importAction.*`），不再是组件里的字面量
    readFileSync(join(ROOT, 'apps/desktop/src/renderer/src/workspace/composerModes.ts'), 'utf8'),
  ].join('\n')
  // 源码里出现过的三组键（带引号词条与拼接两种写法都收）
  const used = new Set<string>(
    [...code.matchAll(/['"`]composer\.(agentSeat|addMenu|modeUndo)\.([A-Za-z]+)['"`]/g)].map(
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
    // 1094 帧 19 ②：撤销条只说「切到了哪一态」，形态名是插值参数
    'composer.modeUndo.text': '{name}',
  }

  test('源码引用集＝词条集（双向对账，且扫描面没有空转）', () => {
    /**
     * 现算下限（2026-12-16 行为修正批）：`addMenu 16 + agentSeat 7 + modeUndo 2` = 25 枚，取「不得少于 24」。
     * 旧阈值 `> 25` 把四组时代的数钉死后已越界（本批 −13 枚 routing）；整组被摘掉仍必红
     * （座位退到 0 → 18，菜单退到 0 → 9）。
     */
    expect(used.size).toBeGreaterThanOrEqual(24)
    expect([...used].sort()).toEqual([...declared].sort())
  })

  test('六语三组键齐备、非空且插值参数不丢', () => {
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

  /**
   * 行为修正批改写：原「c+ 弱线索词条」一节钉的是路由提示条在一级/二级命中下的措辞分野，
   * 那组词条已随自动腿整组退场（见 `composer.routing` 退场锁）。这里改钉**存活面**的措辞分野：
   * 座位的几种可见态与参考图轮说明必须互不冒充，zh 双语按本批签字口径定稿。
   */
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
   * 原「徽章三态」一节钉的是 `badgeAuto/badgeManual/badgeUnassigned` 三句签字措辞；
   * 徽章是关键词自动分派的产物，随两腿整体退场，本条改为**退场锁** + 保留仍成立的两轴正交说明。
   */
  test('zh-CN 口径：徽章三态词条随自动腿退场，「+」菜单说明仍守两轴正交', () => {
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
  })

  test('退役键不回流：面板 / 芯片 / 旧附件入口的词条已清空', () => {
    for (const locale of LOCALES) {
      for (const key of ['composer.palette', 'composer.agentChip', 'composer.addReference']) {
        expect(dig(workspace.get(locale)!, key), `${locale} 仍有退役的 ${key}`).toBeUndefined()
      }
      // 三态说明只剩分析/创作两枚（极简形态词条随档位轴退场，见上一节）
      const forms = dig(workspace.get(locale)!, 'composer.modeForms')
      expect(forms, `${locale} 复活了 composer.modeForms`).toBeUndefined()
    }
  })
})

/**
 * 1094 帧 17：设置页「本工作区默认会话态」一节的 12 枚新键 + 撤销条两枚。
 * 1112 加注：上面「设置页…一节」是改前面孔——「本工作区默认会话态」整节已从 `SettingsAgentsPanel` 退场，
 * 这 12 枚键在盘上不再有界面消费点（`composer.modeUndo.text`／`composer.toasts.unknownMode` 两枚仍在 composer 现文），
 * 本组因此只剩**词条现形锁**：孤儿登记见 1112 实施方案，删除须另批。
 * 六语键集合一致由 O-I 全局兜底、繁简字形由 B4 黑名单兜底，这里只补两者都兜不到的一件：
 * **带插值参数的键不许丢参数**（少一枚花括号就是界面上露出 `{name}` 原文），
 * 且新增键不得含模式名硬编码（形态名一律由 `composerModeName` 插值进来，判据 C-18）。
 */
describe('1094 帧 17：默认会话态词条齐备、带参且不硬编码形态名', () => {
  const desktop = new Map<string, Record<string, unknown>>(
    LOCALES.map((locale) => [locale, readJson(join(localeDir(locale), 'desktop.json'))]),
  )
  const NEW_KEYS = [
    'defaultModeTitle',
    'defaultModeScope',
    'defaultModeScopeUnknown',
    'defaultModeLabel',
    'defaultModeNote',
    'defaultModeReset',
    'defaultModeEffective',
    'defaultModeSourceWorkspace',
    'defaultModeSourceBuiltin',
    'defaultModeSourceRegistry',
    'defaultModeStale',
    'defaultModeBuiltin',
  ]
  const PARAMS: Record<string, string[]> = {
    'settings.agents.defaultModeScope': ['{name}'],
    'settings.agents.defaultModeStale': ['{value}', '{name}'],
    'settings.agents.defaultModeBuiltin': ['{name}'],
    'composer.modeUndo.text': ['{name}'],
    'composer.toasts.unknownMode': ['{value}', '{name}'],
  }
  /** 界面全量用「会话态」这一称谓（帧 13 的口径），新词条不得回退成历史「模式」字样 */
  const RETIRED = ['分析模式', '创作模式', '极简模式']

  test('六语 14 枚键非空、插值参数齐备', () => {
    for (const locale of LOCALES) {
      const workspace = readJson(join(localeDir(locale), 'workspace.json'))
      for (const key of NEW_KEYS) {
        const text = dig(desktop.get(locale)!, `settings.agents.${key}`)
        expect(typeof text, `${locale} 缺 settings.agents.${key}`).toBe('string')
        expect((text as string).trim(), `${locale} 的 ${key} 为空`).not.toBe('')
      }
      for (const [key, params] of Object.entries(PARAMS)) {
        const source = key.startsWith('composer.') ? workspace : desktop.get(locale)!
        const text = dig(source, key)
        expect(typeof text, `${locale} 缺 ${key}`).toBe('string')
        for (const param of params) {
          expect(text as string, `${locale} 的 ${key} 丢了 ${param}`).toContain(param)
        }
      }
      for (const key of NEW_KEYS) {
        const text = dig(desktop.get(locale)!, `settings.agents.${key}`) as string
        for (const word of RETIRED) {
          expect(text, `${locale} 的 ${key} 写死了形态名「${word}」`).not.toContain(word)
        }
      }
    }
  })
})
