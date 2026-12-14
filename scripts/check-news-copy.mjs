#!/usr/bin/env node
/**
 * 对外稿禁语门禁：复算 `docs/news/*.md` 里是否出现闭集禁语（10 §0.3 的禁写面），命中且未被豁免形制覆盖即红。
 *
 * 立项理由（产品负责人 2026-12-13 授权评估）：本目录的写法要求「禁语只能以引用形制出现」，
 * 此前只有人工抽查（40 §6 每周日项）。人工抽查的问题不是严不严，而是**不可复算**——同一份稿子隔一周
 * 再读，谁也说不清「一键」当时是被禁还是被引。本脚本把这件事变成可执行检查，与 `check-doc-refs.mjs`
 * 互不相干：那个管行锚与路径存在性，这个管用词。
 *
 * 判据（五条，缺一不可）：
 * - **不静默放过**：词表逐条全量匹配，命中就打印「文件:行 + 命中词 + 该行片段」。未豁免即非 0 退出；
 *   已豁免的命中**同样打印**并标注豁免理由，所以「绿」不等于「零命中」——输出里永远看得见命中数。
 * - **引用形制只认闭合引号**：命中落在同一行内成对出现的「」／『』／“”／"" 之内才算引用；
 *   同行找不到闭引号即**不豁免**（早先版本把未闭合引号一路豁免到行尾，等于给整行开了后门）。
 * - **引用豁免分层**：可直发三面（`20-`／`21-`／`30-`）**不享受引用豁免**——那里的句子会被读者整段
 *   复制去发布，包在「」里的「一键出整部设定集，必爆」仍是对外话术；口径层（`01-`／`02-`／`10-`／`40-`／
 *   `README`）写禁令时必须引用禁语，保留引用豁免。未列名的文件按可直发面从严处理。
 * - **三面通用的豁免只有三类**：``` 围栏代码块内（复算命令里 grep 这些词是命令不是文案）；
 *   逐行 `<!-- news-copy:ignore 原因 -->` 点名豁免；节级 `<!-- news-copy:section-ignore 原因 -->`
 *   从该行起豁免到**下一个 Markdown 标题行**为止（给 30 §11 这类整节待拍板的合法引用位用）。
 *   两种标记缺原因即判失败。**没有总闸，也没有目录级白名单**，节级标记越不出自己那一节。
 * - **词表是闭集**：新增禁语须先改进本文 `FORBIDDEN`，且每条都要给出 10 的小节与该节原文关键词，
 *   由脚本自检小节存在、关键词确在该节内（写条目号或行号即报错，因为加条目会让编号断言当场过期）。
 *   注意 `re` **只认列出的词形**：一条规则命中的是它自己的那几个词形，不是 sec／key 所指口径句的全部语义
 *   （`key` 是「为何禁」的出处关键词，不是匹配模式）。10 §0.3 里靠否定词或语境才能判的条目**明确不机检**，
 *   见 `MANUAL_FORMS` 与输出的口径提示行——「闸门绿」不等于「口径已复核」，脚本不做任何否定词识别。
 *
 * 取数口径（两条路径的流不同，别只 `| tail -1`）：通过时汇总行走 stdout、失败时走 stderr 且排在收尾提示
 * 之上，故统一用 `node scripts/check-news-copy.mjs 2>&1 | grep 禁语闭集` 取那一行（零命中时 stdout 还会多
 * 一行提醒，`tail -2 | head -1` 就取不到）。
 *
 * 会员态与资产档位是两层，别混（本脚本注释口径，实测见下）：
 * - 许可闭集只有 vip／svip：`host/src/main/workbench-license-core.ts` 的 `verifyWorkbenchLicense`
 *   内即 `if (vipLevel !== 'vip' && vipLevel !== 'svip')`，该文件全篇无 `free` 字面量。
 * - `free` 只存在于资产投稿的可见档位：`core/api/website.ts` 的 `SubmitWorkDto.access_tier` 与
 *   `MySubmissionItemDto.accessTier` 为 `'free' | 'vip' | 'svip'`，那是内容可见性，不是会员档。
 * 所以「免费额度／免费会员」在会员面**无承载位**，不是「现状有 free 档」。
 *
 * 用法：`node scripts/check-news-copy.mjs`（或 `npm run check:news-copy`；链内为 `npm run check:docs` 末段）。
 * 环境变量 `NEWS_COPY_DIR` 可换扫描目录（默认 `docs/news`），仅供注入红证与自查使用，不进检查链。
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIR = join(ROOT, process.env.NEWS_COPY_DIR || 'docs/news')

/**
 * 禁语闭集（条数即 `FORBIDDEN.length`，报告行按实打印）：label 是规则名，re 只认列出的词形，
 * sec／key 指向 10 的小节与该节原文关键词（＝为何禁），note 给理由。
 * 前 6 条是营销面，后 6 条是计费与权益面（10 §5 已拍定的口径此前不在词表内，属漏项）。
 * 词形扩展（2026-12-13 第 7 批）：`必爆` 收 保底效果／保底播放，`按次收费` 收 按次算／按张计费／按张买，
 * `词表单卖` 收 单独售卖／拆开卖，`全额退` 与 `无条件退` 收短形——只加不依赖语境的硬词形。
 */
const FORBIDDEN = [
  {
    label: '一键',
    re: /一键/g,
    sec: '0.2',
    key: '一键导出完整设定集',
    note: '跨运行的整包聚合未实现，「一键」把内测排期写成现成功能',
  },
  {
    label: '必爆',
    re: /必爆|保底效果|保底播放/g,
    sec: '7',
    key: '保底效果',
    note: '流量与效果不可验证，不写拿量承诺',
  },
  {
    label: '免费额度',
    re: /免费额度/g,
    sec: '0.3',
    key: '按额度计费',
    note: '许可闭集只有 vip／svip（`verifyWorkbenchLicense`），无免费额度可承诺',
  },
  {
    label: 'svip 解锁',
    re: /svip\s*解锁/gi,
    sec: '0.2',
    key: 'svip 解锁多智能体串联',
    note: '按角色划分的权益分级未实现，「解锁」把订阅写成产品功能',
  },
  {
    label: '过审',
    re: /过审|包过审|审核通过/g,
    sec: '5.4',
    key: '出图即过审',
    note: '平台审核结果不由本仓决定，不做合规与过审承诺',
  },
  {
    label: '不限张数',
    re: /不限张数|无限量|不限量/g,
    sec: '5.3',
    key: '本机出图不限张数',
    note: '数量承诺无承载位，额度与排队现状不可复算',
  },
  {
    label: '按次收费',
    re: /按次收费|按张收费|按条收费|按次算|按张计费|按张买/g,
    sec: '0.3',
    key: '按张计费',
    note: '出图在用户本机、无对应边际成本，许可闭集里没有计费位',
  },
  {
    label: '免费会员',
    re: /免费会员|会员免费/g,
    sec: '5.1',
    key: '免费档',
    note: '会员只有 vip／svip 两档，不存在免费会员档（`free` 只是资产可见档位）',
  },
  {
    label: '编排深度解锁',
    re: /编排深度解锁|解锁编排/g,
    sec: '0.3',
    key: '编排深度解锁',
    note: '编排是名额制内测，不属于任何档位的既得权益',
  },
  {
    label: '词表单卖',
    re: /词表单卖|类目包单卖|单卖词表|单卖类目|单独售卖|拆开卖/g,
    sec: '5.2',
    key: '不承诺词表',
    note: '词表是编译期常量、不是可下发资产，本期不得进入对外文案',
  },
  {
    label: '全额退款',
    re: /全额退|无条件退|不满意.{0,6}退款/g,
    sec: '0.3',
    key: '无条件退',
    note: '本仓无退款通道（`refund`／`invoice` 全零命中），只可说「跑不通先别付」',
  },
  {
    label: '承诺兑付',
    re: /承诺兑付|保证兑付/g,
    sec: '0.3',
    key: '兑付表述',
    note: '兑付与退款同属兑付表述，无工单与售后通道；退款口径待 40 §7 的 D-15',
  },
]

/**
 * 已裁定**不入词表**的口径项（结构性诚实，2026-12-13 第 7 批）：这些形制要靠否定词或语境才能区分
 * 「合规声明」与「对外承诺」——可直发面现有「不按张计费」「没有额度条」这类合规句，入表必假阳——
 * 故留给发布前人工抽查（40 §6 每周日项）。本表只用于打印口径提示，**不参与任何匹配**。
 */
const MANUAL_FORMS = [
  '免费档',
  '额度条',
  '按额度计费',
  '串联',
  '整部',
  '按角色分级',
  '自动编排',
  '首月 N 次',
  '排期上线时间',
  '裸「兑付」',
  '跑不通…类',
]

/** 可直发面（复制即发布）：引用豁免不生效 */
const PUBLISH_FACE_PREFIXES = ['20-', '21-', '30-']
/** 口径层（写禁令必须引用禁语）：保留引用豁免 */
const CALIBER_FACE_PREFIXES = ['01-', '02-', '10-', '40-', 'README']

const QUOTE_PAIRS = [
  ['「', '」'],
  ['『', '』'],
  ['“', '”'],
  ['"', '"'],
]

const IGNORE_RE = /<!--\s*news-copy:ignore\b(.*?)-->/
const SECTION_IGNORE_RE = /<!--\s*news-copy:section-ignore\b(.*?)-->/
const HEADING_RE = /^#{1,6}\s/

function whyOf(rule) {
  return `10 §${rule.sec}「${rule.key}」——${rule.note}`
}

/** 可直发面按前缀判定；未列名文件从严按可直发面（不享受引用豁免） */
function isPublishFace(name) {
  if (CALIBER_FACE_PREFIXES.some((p) => name.startsWith(p))) return false
  return true
}

/** 行内**成对**引号包住的字符区间；同行找不到闭引号即不产出区间（未闭合不豁免） */
function quotedRanges(line) {
  const ranges = []
  for (const [open, close] of QUOTE_PAIRS) {
    let from = -1
    for (let i = 0; i < line.length; i += 1) {
      if (line[i] === open && from < 0) from = i
      else if (line[i] === close && from >= 0) {
        ranges.push([from, i])
        from = -1
      }
    }
  }
  return ranges
}

function isQuoted(ranges, start, len) {
  return ranges.some(([a, b]) => start >= a && start + len - 1 <= b)
}

/** 词表出处自检：小节须存在于扫描目录内的 10 文档，关键词须逐字出现在该小节内 */
function checkVocab() {
  const problems = []
  const files = listMarkdown()
  const src = files.find((n) => n.startsWith('10-'))
  if (!src) {
    problems.push(`词表出处文档缺失：扫描目录内无 10-*.md（当前 ${DIR}），无法自检 why 的小节与关键词`)
    return problems
  }
  const lines = readFileSync(join(DIR, src), 'utf8').split(/\r?\n/)
  const sections = new Map()
  let cur = null
  for (const line of lines) {
    const m = /^#{2,6}\s+(\d+(?:\.\d+)?)\.\s/.exec(line) || /^#{2,6}\s+(\d+(?:\.\d+)?)[^\d]/.exec(line)
    if (m) {
      cur = m[1]
      sections.set(cur, [])
      continue
    }
    if (HEADING_RE.test(line)) cur = null
    else if (cur) sections.get(cur).push(line)
  }
  if (FORBIDDEN.length < 12) problems.push(`禁语闭集条数应 ≥12，实测 ${FORBIDDEN.length}`)
  for (const rule of FORBIDDEN) {
    if (!rule.label || !rule.re || !rule.note) problems.push(`规则 ${rule.label || '(无 label)'} 字段不全（label／re／note 缺一）`)
    if (!rule.sec || !rule.key) {
      problems.push(`规则「${rule.label}」缺 10 的小节或原文关键词（sec／key 缺一即 why 无处溯源）`)
      continue
    }
    const why = whyOf(rule)
    if (/第\s*\d+\s*[条项]/.test(why) || /[:：]\s*\d+/.test(why) || /\b\d{2,}\s*行/.test(why)) {
      problems.push(`规则「${rule.label}」的 why 写了条目号或行号，加条目即过期：${why}`)
      continue
    }
    if (!sections.has(rule.sec)) {
      problems.push(`规则「${rule.label}」的 why 指向不存在的小节 10 §${rule.sec}（实测小节：${[...sections.keys()].join('、')}）`)
      continue
    }
    if (!sections.get(rule.sec).join('\n').includes(rule.key)) {
      problems.push(`规则「${rule.label}」的关键词「${rule.key}」不在 10 §${rule.sec} 原文内——引用形制已过期`)
    }
  }
  return problems
}

function listMarkdown() {
  if (!existsSync(DIR)) return null
  return readdirSync(DIR)
    .filter((n) => n.endsWith('.md'))
    .sort()
}

const files = listMarkdown()
if (!files) {
  console.error(`对外稿禁语检查失败：扫描目录不存在 ${DIR}`)
  process.exit(1)
}

const vocabProblems = checkVocab()

const hits = []
const markErrors = []

for (const name of files) {
  const abs = join(DIR, name)
  const rel = relative(ROOT, abs).replace(/\\/g, '/')
  const publishFace = isPublishFace(name)
  const lines = readFileSync(abs, 'utf8').split(/\r?\n/)
  let fenced = false
  let sectionReason = null
  lines.forEach((line, idx) => {
    if (/^\s*```/.test(line)) {
      fenced = !fenced
      return
    }
    if (HEADING_RE.test(line)) sectionReason = null
    const sec = SECTION_IGNORE_RE.exec(line)
    if (sec) {
      const reason = sec[1].trim()
      if (!reason) markErrors.push({ rel, line: idx + 1, kind: '节级豁免', text: line.trim().slice(0, 90) })
      else sectionReason = reason
    }
    const ign = IGNORE_RE.exec(line)
    let markedReason = null
    if (ign) {
      const reason = ign[1].trim()
      if (!reason) markErrors.push({ rel, line: idx + 1, kind: '点名豁免', text: line.trim().slice(0, 90) })
      else markedReason = reason
    }
    const ranges = quotedRanges(line)
    for (const rule of FORBIDDEN) {
      rule.re.lastIndex = 0
      let m
      while ((m = rule.re.exec(line)) !== null) {
        let exempt = null
        if (fenced) exempt = '围栏代码块内'
        else if (sectionReason) exempt = '节级豁免'
        else if (markedReason) exempt = '同行点名豁免'
        else if (!publishFace && isQuoted(ranges, m.index, m[0].length)) exempt = '引用形制（口径层）'
        hits.push({
          rel,
          line: idx + 1,
          word: rule.label,
          form: m[0],
          why: whyOf(rule),
          face: publishFace ? '可直发面' : '口径层',
          exempt,
          text: line.trim().slice(0, 90),
        })
        if (m.index === rule.re.lastIndex) rule.re.lastIndex += 1
      }
    }
  })
}

const bad = hits.filter((h) => !h.exempt)
const ok = hits.filter((h) => h.exempt)
const count = (kind) => ok.filter((h) => h.exempt === kind).length
const counts = {
  命中: hits.length,
  判失败: bad.length + markErrors.length + vocabProblems.length,
  引用豁免: count('引用形制（口径层）'),
  围栏豁免: count('围栏代码块内'),
  节级豁免: count('节级豁免'),
  点名豁免: count('同行点名豁免'),
}

for (const p of vocabProblems) console.error(`  - 词表自检失败：${p}`)
for (const e of markErrors) {
  console.error(`  - ${e.rel}:${e.line} ${e.kind}标记缺原因（豁免须逐条写明理由，缺原因即失败）`)
  console.error(`      该行：${e.text}`)
}
for (const h of bad) {
  console.error(`  - ${h.rel}:${h.line} 命中禁语规则「${h.word}」词形「${h.form}」（${h.face}，非豁免形制）——${h.why}`)
  console.error(`      该行：${h.text}`)
}
for (const h of ok) {
  console.log(`  豁免 ${h.rel}:${h.line}「${h.word}」词形「${h.form}」（${h.face}）——${h.exempt}`)
}

const dirLabel = process.env.NEWS_COPY_DIR || 'docs/news'
const summary = `扫描 ${files.length} 份文档（${dirLabel}/*.md），禁语闭集 ${FORBIDDEN.length} 条：` + Object.entries(counts)
  .map(([k, v]) => `${k} ${v}`)
  .join('、')
// 口径提示打在汇总行**之前**，使汇总行在通过／失败两条路径上都稳居末两行的第一行
const coverageNote = `  口径提示：机检面仅覆盖列出的词形，10 §0.3 中标为人工的条目不机检（现登记 ${MANUAL_FORMS.length} 项：${MANUAL_FORMS.join('／')}）——这些形制要靠否定词或语境才能区分合规声明与对外承诺，入表必假阳，属发布前人工抽查项。`

if (bad.length || markErrors.length || vocabProblems.length) {
  console.error(coverageNote)
  console.error(summary)
  console.error(
    '对外稿禁语检查失败：改写成正面表述，或确属禁令引用时——口径层用「」包住（须同行闭合），' +
      '可直发面改用节级/点名豁免并写明原因。',
  )
  process.exit(1)
}

console.log(coverageNote)
console.log(summary)
console.log('对外稿禁语检查通过：全部命中均为豁免形制（引用仅限口径层／围栏／节级／点名）')
if (!hits.length) console.log('  注意：零命中意味着词表本轮没被任何句子触碰，不等于文案已逐句复核')
